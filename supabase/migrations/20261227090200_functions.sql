-- Application functions called by src/lib/data/supabase/repository.ts.
-- All are SECURITY DEFINER: each identifies the caller with auth.uid() and checks
-- capabilities itself. Expected failures use PTxxx codes, which PostgREST returns
-- as that HTTP status. JSON keys match the TypeScript domain types.

-- ---------- Internal helpers ----------
create function private.iso(p timestamptz) returns text language sql immutable set search_path = '' as $$
  select to_char(p at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;

create function private.full_name(p public.people) returns text language sql immutable set search_path = '' as $$
  select trim(p.first_name || ' ' || p.last_name)
$$;

create function private.audit(p_action text, p_entity_type text, p_entity_id uuid, p_summary text)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, action, entity_type, entity_id, summary)
  values ((select auth.uid()), p_action, p_entity_type, p_entity_id, p_summary)
$$;

-- Fixed-window limiter. False once the limit is exceeded.
create function private.hit_rate_limit(p_key text, p_max integer, p_window interval)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  insert into private.rate_limits as r (key, count, reset_at) values (p_key, 1, now() + p_window)
  on conflict (key) do update set
    count = case when r.reset_at <= now() then 1 else r.count + 1 end,
    reset_at = case when r.reset_at <= now() then now() + p_window else r.reset_at end
  returning count into v_count;
  return v_count <= p_max;
end $$;

create function private.service_json(s public.services) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'title', s.title, 'serviceType', s.service_type,
    'startsAt', private.iso(s.starts_at), 'endsAt', private.iso(s.ends_at),
    'checkinOpensAt', private.iso(s.checkin_opens_at), 'checkinClosesAt', private.iso(s.checkin_closes_at),
    'status', s.status, 'scheduleId', s.schedule_id, 'createdAt', private.iso(s.created_at))
$$;

create function private.is_first_visit(a public.attendance) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.attendance e
    where e.person_id = a.person_id and (e.checked_in_at, e.id) < (a.checked_in_at, a.id))
$$;

create function private.member_json(p public.people) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'name', private.full_name(p), 'email', p.email, 'phone', p.phone,
    'firstSeenAt', private.iso(p.first_seen_at), 'attendanceCount', count(a.id),
    'lastAttendedAt', private.iso(max(a.checked_in_at)), 'hasAccount', p.auth_user_id is not null)
  from public.attendance a where a.person_id = p.id
$$;

create function private.own_person() returns public.people
language plpgsql security definer set search_path = '' as $$
declare v public.people;
begin
  select * into v from public.people where auth_user_id = (select auth.uid()) for update;
  if v.id is null then raise exception 'Profile not found.' using errcode = 'PT404'; end if;
  return v;
end $$;

-- Locks the case and hides cases the caller may not see behind "not found".
create function private.visible_case(p_case_id uuid) returns public.follow_up_cases
language plpgsql security definer set search_path = '' as $$
declare v public.follow_up_cases;
begin
  select * into v from public.follow_up_cases
  where id = p_case_id and (private.has_capability('followup:manage')
    or (private.has_capability('followup:work') and assigned_to = (select auth.uid())))
  for update;
  if v.id is null then raise exception 'Case not found.' using errcode = 'PT404'; end if;
  return v;
end $$;

-- ---------- Profiles ----------
create function public.complete_profile(
  p_first_name text, p_last_name text, p_phone text, p_date_of_birth date, p_gender public.gender, p_first_timer boolean,
  p_referral_source public.referral_source default null, p_referral_source_other text default null,
  p_preferred_contact_period public.contact_period default null
) returns void language plpgsql security definer set search_path = '' as $$
declare v_person public.people := private.own_person();
begin
  if nullif(trim(p_first_name), '') is null or nullif(trim(p_last_name), '') is null or p_phone is null
     or p_date_of_birth is null or p_gender is null or p_first_timer is null then
    raise exception 'Please complete every required field.' using errcode = 'PT422';
  end if;
  if p_date_of_birth > current_date - interval '13 years' or p_date_of_birth < current_date - interval '121 years' then
    raise exception 'You must be at least 13 to register your own account.' using errcode = 'PT422';
  end if;
  update public.people set
    first_name = trim(p_first_name), last_name = trim(p_last_name), phone = p_phone,
    date_of_birth = p_date_of_birth, gender = p_gender, first_timer_flag = p_first_timer, profile_complete = true
  where id = v_person.id;
  if p_first_timer then
    if p_referral_source is null or p_preferred_contact_period is null then
      raise exception 'Tell us how you heard about us and when we can contact you.' using errcode = 'PT422';
    end if;
    insert into public.first_timer_details (person_id, referral_source, referral_source_other, preferred_contact_period)
    values (v_person.id, p_referral_source, p_referral_source_other, p_preferred_contact_period)
    on conflict (person_id) do update set
      referral_source = excluded.referral_source, referral_source_other = excluded.referral_source_other,
      preferred_contact_period = excluded.preferred_contact_period;
  end if;
  perform private.audit('profile.completed', 'profile', v_person.id, 'Profile completed');
end $$;

create function public.update_own_profile(p_first_name text, p_last_name text, p_phone text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_person public.people := private.own_person();
begin
  if nullif(trim(p_first_name), '') is null or nullif(trim(p_last_name), '') is null or p_phone is null then
    raise exception 'Please complete every required field.' using errcode = 'PT422';
  end if;
  update public.people set first_name = trim(p_first_name), last_name = trim(p_last_name), phone = p_phone
  where id = v_person.id;
  perform private.audit('profile.updated', 'profile', v_person.id, 'Updated name/phone');
end $$;

-- ---------- Services ----------
create function public.create_service(
  p_title text, p_service_type public.service_type, p_starts_at timestamptz, p_ends_at timestamptz,
  p_checkin_opens_at timestamptz, p_checkin_closes_at timestamptz
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.services;
begin
  perform private.require_capability('services:manage');
  insert into public.services (title, service_type, starts_at, ends_at, checkin_opens_at, checkin_closes_at)
  values (p_title, p_service_type, p_starts_at, p_ends_at, p_checkin_opens_at, p_checkin_closes_at)
  returning * into v;
  perform private.audit('service.created', 'service', v.id, format('Created "%s"', v.title));
  return private.service_json(v);
end $$;

create function public.update_service(
  p_id uuid, p_title text, p_service_type public.service_type, p_starts_at timestamptz, p_ends_at timestamptz,
  p_checkin_opens_at timestamptz, p_checkin_closes_at timestamptz
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.services;
begin
  perform private.require_capability('services:manage');
  update public.services set title = p_title, service_type = p_service_type, starts_at = p_starts_at, ends_at = p_ends_at,
    checkin_opens_at = p_checkin_opens_at, checkin_closes_at = p_checkin_closes_at
  where id = p_id returning * into v;
  if v.id is null then raise exception 'Service not found.' using errcode = 'PT404'; end if;
  -- A printed code must keep working when the check-in window moves.
  update public.service_qr_tokens set expires_at = v.checkin_closes_at where service_id = v.id and revoked_at is null;
  perform private.audit('service.updated', 'service', v.id, format('Updated "%s"', v.title));
  return private.service_json(v);
end $$;

create function public.set_service_status(p_id uuid, p_status public.service_status)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_capability('services:manage');
  update public.services set status = p_status where id = p_id;
  if not found then raise exception 'Service not found.' using errcode = 'PT404'; end if;
  perform private.audit('service.status', 'service', p_id, 'Status → ' || p_status);
end $$;

create function public.create_schedule(
  p_title text, p_service_type public.service_type, p_weekday integer, p_start_time time, p_duration_minutes integer,
  p_checkin_opens_minutes_before integer, p_checkin_closes_minutes_after integer
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.require_capability('services:manage');
  insert into public.service_schedules
    (title, service_type, weekday, start_time, duration_minutes, checkin_opens_minutes_before, checkin_closes_minutes_after)
  values (p_title, p_service_type, p_weekday, p_start_time, p_duration_minutes, p_checkin_opens_minutes_before, p_checkin_closes_minutes_after)
  returning id into v_id;
  perform private.audit('schedule.created', 'schedule', v_id, format('Created schedule "%s"', p_title));
  return v_id;
end $$;

create function public.set_schedule_active(p_id uuid, p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_capability('services:manage');
  update public.service_schedules set active = p_active where id = p_id;
  if not found then raise exception 'Schedule not found.' using errcode = 'PT404'; end if;
  perform private.audit('schedule.updated', 'schedule', p_id, case when p_active then 'Activated' else 'Paused' end);
end $$;

create function public.generate_services(p_weeks integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_created integer;
begin
  perform private.require_capability('services:manage');
  if p_weeks is null or p_weeks not between 1 and 12 then
    raise exception 'Choose between 1 and 12 weeks.' using errcode = 'PT422';
  end if;
  with planned as (
    select sc.*, d.day, (d.day + sc.start_time) at time zone 'Africa/Lagos' as starts_at
    from public.service_schedules sc
    cross join lateral (
      select (now() at time zone 'Africa/Lagos')::date + n as day from generate_series(0, p_weeks * 7 - 1) n
    ) d
    where sc.active and extract(dow from d.day) = sc.weekday
  )
  insert into public.services
    (title, service_type, starts_at, ends_at, checkin_opens_at, checkin_closes_at, schedule_id, schedule_date)
  select title, service_type, starts_at, starts_at + make_interval(mins => duration_minutes),
    starts_at - make_interval(mins => checkin_opens_minutes_before),
    starts_at + make_interval(mins => checkin_closes_minutes_after), id, day
  from planned
  where starts_at + make_interval(mins => checkin_closes_minutes_after) > now()
  on conflict (schedule_id, schedule_date) do nothing;
  get diagnostics v_created = row_count;
  perform private.audit('services.generated', 'service', null, format('Generated %s service(s)', v_created));
  return v_created;
end $$;

-- ---------- QR tokens ----------
create function public.issue_qr_token(p_service_id uuid, p_token_id uuid, p_token_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_service public.services; v public.service_qr_tokens;
begin
  perform private.require_capability('services:manage');
  select * into v_service from public.services where id = p_service_id for update; -- serialises concurrent issues
  if v_service.id is null then raise exception 'Service not found.' using errcode = 'PT404'; end if;
  update public.service_qr_tokens set revoked_at = now() where service_id = p_service_id and revoked_at is null;
  insert into public.service_qr_tokens (id, service_id, token_hash, created_by, expires_at)
  values (p_token_id, p_service_id, p_token_hash, (select auth.uid()), v_service.checkin_closes_at)
  returning * into v;
  perform private.audit('qr.issued', 'service', p_service_id, 'QR code issued (previous codes revoked)');
  return jsonb_build_object('id', v.id, 'serviceId', v.service_id, 'createdAt', private.iso(v.created_at),
    'expiresAt', private.iso(v.expires_at), 'revokedAt', null);
end $$;

create function public.revoke_qr_token(p_service_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_capability('services:manage');
  update public.service_qr_tokens set revoked_at = now() where service_id = p_service_id and revoked_at is null;
  perform private.audit('qr.revoked', 'service', p_service_id, 'QR code revoked');
end $$;

-- Callable before sign-in: reveals only the service behind a 256-bit token.
create function public.resolve_qr_token(p_token_hash text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_token public.service_qr_tokens; v_service public.services;
begin
  select * into v_token from public.service_qr_tokens where token_hash = p_token_hash;
  if v_token.id is null then return jsonb_build_object('state', 'invalid'); end if;
  if v_token.revoked_at is not null then return jsonb_build_object('state', 'revoked'); end if;
  if v_token.expires_at <= now() then return jsonb_build_object('state', 'expired'); end if;
  select * into v_service from public.services where id = v_token.service_id;
  return jsonb_build_object('state', 'valid', 'service', private.service_json(v_service));
end $$;

-- ---------- Attendance ----------
create function public.check_in(p_token_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_person public.people; v_resolution jsonb; v_service public.services; v_svc jsonb;
  v_at timestamptz; v_first boolean;
begin
  if (select auth.uid()) is null then raise exception 'Sign in to check in.' using errcode = 'PT403'; end if;
  if not private.hit_rate_limit('checkin:' || (select auth.uid()), 10, interval '1 minute') then
    return jsonb_build_object('outcome', 'rate_limited');
  end if;
  -- Locking the person serialises double taps, so "first visit" is decided once.
  v_person := private.own_person();
  if not v_person.profile_complete then return jsonb_build_object('outcome', 'profile_incomplete'); end if;

  v_resolution := public.resolve_qr_token(p_token_hash);
  if v_resolution ->> 'state' <> 'valid' then
    return jsonb_build_object('outcome', (v_resolution ->> 'state') || '_token');
  end if;
  select * into v_service from public.services where id = (v_resolution -> 'service' ->> 'id')::uuid;
  v_svc := jsonb_build_object('id', v_service.id, 'title', v_service.title, 'startsAt', private.iso(v_service.starts_at),
    'endsAt', private.iso(v_service.ends_at), 'serviceType', v_service.service_type);

  select checked_in_at into v_at from public.attendance where person_id = v_person.id and service_id = v_service.id;
  if found then
    return jsonb_build_object('outcome', 'already_checked_in', 'service', v_svc, 'checkedInAt', private.iso(v_at));
  end if;

  -- Same order as getCheckInWindowState() in src/lib/domain/rules.ts.
  if v_service.status = 'cancelled' then return jsonb_build_object('outcome', 'cancelled', 'service', v_svc); end if;
  if v_service.status = 'closed' or now() >= v_service.checkin_closes_at then
    return jsonb_build_object('outcome', 'closed', 'service', v_svc);
  end if;
  if v_service.status = 'scheduled' and now() < v_service.checkin_opens_at then
    return jsonb_build_object('outcome', 'not_open_yet', 'service', v_svc);
  end if;

  v_first := not exists (select 1 from public.attendance where person_id = v_person.id);
  insert into public.attendance (person_id, service_id, method) values (v_person.id, v_service.id, 'qr')
  returning checked_in_at into v_at;
  if v_first then
    update public.people set first_seen_at = v_at where id = v_person.id;
    update public.first_timer_details set first_visit_service_id = v_service.id
    where person_id = v_person.id and first_visit_service_id is null;
    insert into public.follow_up_cases (person_id, context, service_id) values (v_person.id, 'first_visit', v_service.id)
    on conflict do nothing;
  end if;
  perform private.audit('attendance.checked_in', 'attendance', v_service.id, 'QR check-in');
  return jsonb_build_object('outcome', 'checked_in', 'service', v_svc, 'checkedInAt', private.iso(v_at), 'firstVisit', v_first);
end $$;

create function public.list_service_attendance(p_service_id uuid, p_search text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_q text := lower(trim(coalesce(p_search, '')));
begin
  perform private.require_capability('attendance:view');
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'attendanceId', a.id, 'personId', p.id, 'name', private.full_name(p), 'phone', p.phone, 'email', p.email,
      'checkedInAt', private.iso(a.checked_in_at), 'method', a.method, 'firstVisit', private.is_first_visit(a)
    ) order by a.checked_in_at, a.id), '[]'::jsonb)
    from public.attendance a join public.people p on p.id = a.person_id
    where a.service_id = p_service_id
      and (v_q = '' or position(v_q in lower(private.full_name(p))) > 0
        or position(v_q in coalesce(p.phone, '')) > 0 or position(v_q in coalesce(p.email, '')) > 0)
  );
end $$;

create function public.record_manual_attendance(p_service_id uuid, p_person_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_person public.people; v_at timestamptz;
begin
  perform private.require_capability('attendance:correct');
  if not exists (select 1 from public.services where id = p_service_id) then
    raise exception 'Service not found.' using errcode = 'PT404';
  end if;
  select * into v_person from public.people where id = p_person_id and merged_into_id is null for update;
  if v_person.id is null then raise exception 'Member not found.' using errcode = 'PT404'; end if;
  insert into public.attendance (person_id, service_id, method, recorded_by)
  values (p_person_id, p_service_id, 'manual', (select auth.uid()))
  on conflict (person_id, service_id) do nothing returning checked_in_at into v_at;
  if v_at is null then
    raise exception '% is already recorded for this service.', private.full_name(v_person) using errcode = 'PT409';
  end if;
  update public.people set first_seen_at = least(first_seen_at, v_at) where id = p_person_id;
  perform private.audit('attendance.manual_added', 'attendance', p_service_id,
    'Manual attendance for ' || private.full_name(v_person));
end $$;

create function public.remove_attendance(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.attendance;
begin
  perform private.require_capability('attendance:correct');
  delete from public.attendance where id = p_id returning * into v;
  if v.id is null then raise exception 'Record not found.' using errcode = 'PT404'; end if;
  update public.people set first_seen_at = (select min(checked_in_at) from public.attendance where person_id = v.person_id)
  where id = v.person_id;
  perform private.audit('attendance.removed', 'attendance', v.service_id, 'Attendance record removed (correction)');
end $$;

-- ---------- Reporting (aggregates only, so reports:view never needs row access) ----------
create function public.get_service_summary(p_service_id uuid, p_comparison_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_service public.services; v_cmp public.services;
  v_total integer; v_first integer; v_prev integer; v_back integer; v_pending integer;
begin
  perform private.require_capability('reports:view');
  select * into v_service from public.services where id = p_service_id;
  if v_service.id is null then return null; end if;
  if p_comparison_id is not null then
    select * into v_cmp from public.services where id = p_comparison_id;
  else
    select * into v_cmp from public.services
    where service_type = v_service.service_type and starts_at < v_service.starts_at and status <> 'cancelled'
    order by starts_at desc limit 1;
  end if;
  select count(*), count(*) filter (where private.is_first_visit(a)) into v_total, v_first
  from public.attendance a where a.service_id = p_service_id;
  select count(*), count(c.id) into v_prev, v_back
  from public.attendance p
  left join public.attendance c on c.person_id = p.person_id and c.service_id = p_service_id
  where p.service_id = v_cmp.id;
  select count(*) into v_pending from public.follow_up_cases where status in ('new', 'pending_assignment');
  return jsonb_build_object(
    'service', private.service_json(v_service),
    'comparisonService', case when v_cmp.id is not null then private.service_json(v_cmp) end,
    'totalCheckIns', v_total, 'uniqueAttendees', v_total, -- unique (person, service) makes these equal
    'firstTimers', v_first, 'returningAttendees', v_total - v_first,
    'notPresentFromComparison', v_prev - v_back, 'comparisonAttendees', v_prev, 'followUpPending', v_pending,
    'returnRate', case when v_prev > 0 then v_back::float8 / v_prev end);
end $$;

create function public.get_attendance_trend(p_limit integer, p_service_type public.service_type default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_capability('reports:view');
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'serviceId', s.id, 'startsAt', private.iso(s.starts_at), 'attendees', t.attendees, 'firstTimers', t.first_timers
    ) order by s.starts_at), '[]'::jsonb)
    from (
      select id, starts_at from public.services
      where status <> 'cancelled' and starts_at <= now() and (p_service_type is null or service_type = p_service_type)
      order by starts_at desc limit least(greatest(p_limit, 0), 200)
    ) s
    cross join lateral (
      select count(*) as attendees, count(*) filter (where private.is_first_visit(a)) as first_timers
      from public.attendance a where a.service_id = s.id
    ) t
  );
end $$;

-- ---------- Follow-up ----------
create function public.list_follow_up_cases(
  p_context public.follow_up_context default null, p_status public.follow_up_status default null, p_open_only boolean default false,
  p_service_id uuid default null, p_assignee_id uuid default null, p_unassigned boolean default false, p_search text default null
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_manage boolean := private.has_capability('followup:manage');
  v_uid uuid := (select auth.uid());
  v_q text := lower(trim(coalesce(p_search, '')));
begin
  perform private.require_capability('followup:work');
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'personId', c.person_id, 'personName', private.full_name(p), 'phone', p.phone,
      'email', case when v_manage then p.email end,
      'context', c.context, 'serviceId', c.service_id, 'serviceTitle', s.title, 'serviceStartsAt', private.iso(s.starts_at),
      'referralSource', f.referral_source, 'preferredContactPeriod', f.preferred_contact_period, 'status', c.status,
      'assignedToId', c.assigned_to, 'assignedToName', case when w.id is not null then private.full_name(w) end,
      'lastActivityAt', (select private.iso(max(x.created_at)) from public.follow_up_activities x where x.case_id = c.id),
      'createdAt', private.iso(c.created_at)
    ) order by c.created_at desc, c.id), '[]'::jsonb)
    from public.follow_up_cases c
    join public.people p on p.id = c.person_id
    join public.services s on s.id = c.service_id
    left join public.first_timer_details f on f.person_id = c.person_id
    left join public.people w on w.id = c.assigned_to
    where (v_manage or c.assigned_to = v_uid)
      and (p_context is null or c.context = p_context)
      and (p_status is null or c.status = p_status)
      and (not p_open_only or c.status not in ('completed', 'no_further_contact'))
      and (p_service_id is null or c.service_id = p_service_id)
      and (p_assignee_id is null or c.assigned_to = p_assignee_id)
      and (not p_unassigned or c.assigned_to is null)
      and (v_q = '' or position(v_q in lower(private.full_name(p))) > 0 or position(v_q in coalesce(p.phone, '')) > 0)
  );
end $$;

create function public.list_follow_up_activities(p_case_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.visible_case(p_case_id);
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'caseId', a.case_id, 'actorName', coalesce(private.full_name(p), 'Unknown'), 'activityType', a.activity_type,
      'outcome', a.outcome, 'note', a.note, 'createdAt', private.iso(a.created_at)
    ) order by a.created_at desc, a.id), '[]'::jsonb)
    from public.follow_up_activities a left join public.people p on p.id = a.actor_id
    where a.case_id = p_case_id
  );
end $$;

create function public.assign_follow_up(p_case_id uuid, p_assignee_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_case public.follow_up_cases; v_name text;
begin
  perform private.require_capability('followup:manage');
  v_case := private.visible_case(p_case_id);
  select private.full_name(p) into v_name from public.people p
  where p.id = p_assignee_id and exists (
    select 1 from public.admin_roles r where r.user_id = p.id and private.role_has_capability(r.role, 'followup:work'));
  if v_name is null then raise exception 'That person is not on the follow-up team.' using errcode = 'PT422'; end if;
  update public.follow_up_cases set assigned_to = p_assignee_id, assigned_by = (select auth.uid()),
    status = case when status in ('new', 'pending_assignment') then 'assigned' else status end
  where id = v_case.id;
  perform private.audit('followup.assigned', 'follow_up', p_case_id, 'Assigned to ' || v_name);
end $$;

create function public.record_follow_up_activity(
  p_case_id uuid, p_activity_type public.follow_up_activity_type, p_outcome public.follow_up_outcome, p_note text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare v_case public.follow_up_cases;
begin
  perform private.require_capability('followup:work');
  v_case := private.visible_case(p_case_id);
  if v_case.status in ('completed', 'no_further_contact') then
    raise exception 'This follow-up is already closed.' using errcode = 'PT409';
  end if;
  insert into public.follow_up_activities (case_id, actor_id, activity_type, outcome, note)
  values (v_case.id, (select auth.uid()), p_activity_type, p_outcome, nullif(trim(p_note), ''));
  -- Same transitions as nextStatusAfterActivity() in src/lib/domain/rules.ts.
  update public.follow_up_cases set status = case
      when p_outcome = 'no_further_contact_requested' then 'no_further_contact'
      when p_outcome = 'reached' then 'contacted'
      when p_outcome = 'note_only' or status = 'contacted' then status
      else 'contact_attempted'
    end
  where id = v_case.id;
  perform private.audit('followup.activity', 'follow_up', v_case.id, format('Recorded %s (%s)', p_activity_type, p_outcome));
end $$;

create function public.complete_follow_up(p_case_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_case public.follow_up_cases;
begin
  perform private.require_capability('followup:work');
  v_case := private.visible_case(p_case_id);
  if v_case.status in ('completed', 'no_further_contact') then return; end if;
  update public.follow_up_cases set status = 'completed' where id = v_case.id;
  perform private.audit('followup.completed', 'follow_up', v_case.id, 'Marked complete');
end $$;

create function public.open_not_present_cases(p_service_id uuid, p_comparison_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_created integer;
begin
  perform private.require_capability('followup:manage');
  if (select count(*) from public.services where id in (p_service_id, p_comparison_id)) <> 2 then
    raise exception 'Service not found.' using errcode = 'PT404';
  end if;
  insert into public.follow_up_cases (person_id, context, service_id)
  select prev.person_id, 'not_present', p_service_id
  from public.attendance prev
  where prev.service_id = p_comparison_id and not exists (
    select 1 from public.attendance cur where cur.service_id = p_service_id and cur.person_id = prev.person_id)
  on conflict (person_id, service_id, context) do nothing;
  get diagnostics v_created = row_count;
  perform private.audit('followup.opened_not_present', 'follow_up', p_service_id, format('Opened %s case(s)', v_created));
  return v_created;
end $$;

create function public.list_follow_up_staff()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_capability('followup:manage');
  return (
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', private.full_name(p)) order by private.full_name(p)), '[]'::jsonb)
    from public.people p
    where exists (select 1 from public.admin_roles r where r.user_id = p.id and private.role_has_capability(r.role, 'followup:work'))
  );
end $$;

-- ---------- Members ----------
create function public.search_members(p_query text, p_phone text default null, p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_q text := lower(trim(coalesce(p_query, '')));
begin
  perform private.require_capability('members:view');
  return (
    select coalesce(jsonb_agg(private.member_json(m) order by private.full_name(m), m.id), '[]'::jsonb)
    from (
      select p.* from public.people p
      where p.merged_into_id is null and (v_q = '' or position(v_q in lower(private.full_name(p))) > 0
        or position(v_q in coalesce(p.email, '')) > 0 or p.phone = p_phone)
      order by private.full_name(p), p.id limit least(greatest(p_limit, 0), 200)
    ) m
  );
end $$;

create function public.list_duplicate_candidates()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_capability('members:merge');
  return (
    select coalesce(jsonb_agg(jsonb_build_object('matchOn', g.match_on, 'people', g.people) order by g.match_on, g.value), '[]'::jsonb)
    from (
      select k.match_on, k.value, jsonb_agg(private.member_json(p) order by p.created_at, p.id) as people
      from public.people p
      cross join lateral (values ('email', p.email), ('phone', p.phone)) as k (match_on, value)
      where p.merged_into_id is null and k.value is not null
      group by k.match_on, k.value having count(*) > 1
    ) g
  );
end $$;

create function public.merge_people(p_keep_id uuid, p_remove_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_keep public.people; v_remove public.people; v_dup record;
begin
  perform private.require_capability('members:merge');
  if p_keep_id = p_remove_id then raise exception 'Choose two different records.' using errcode = 'PT422'; end if;
  perform 1 from public.people where id in (p_keep_id, p_remove_id) order by id for update;
  select * into v_keep from public.people where id = p_keep_id and merged_into_id is null;
  select * into v_remove from public.people where id = p_remove_id and merged_into_id is null;
  if v_keep.id is null or v_remove.id is null then raise exception 'Record not found.' using errcode = 'PT404'; end if;
  if v_remove.auth_user_id is not null then
    raise exception 'The record being merged away has a sign-in account. Keep that record instead, or resolve manually.'
      using errcode = 'PT409';
  end if;

  -- Where both attended the same service, keep the earlier time on the surviving row.
  update public.attendance k set checked_in_at = least(k.checked_in_at, r.checked_in_at)
  from public.attendance r where k.person_id = p_keep_id and r.person_id = p_remove_id and r.service_id = k.service_id;
  delete from public.attendance r where r.person_id = p_remove_id and exists (
    select 1 from public.attendance k where k.person_id = p_keep_id and k.service_id = r.service_id);
  update public.attendance set person_id = p_keep_id where person_id = p_remove_id;

  -- Where both have the same case, move its history to the surviving one.
  for v_dup in
    select r.id as remove_id, k.id as keep_id
    from public.follow_up_cases r join public.follow_up_cases k on k.person_id = p_keep_id and k.context = r.context
      and (k.service_id = r.service_id or k.context = 'first_visit')
    where r.person_id = p_remove_id
  loop
    update public.follow_up_activities set case_id = v_dup.keep_id where case_id = v_dup.remove_id;
    delete from public.follow_up_cases where id = v_dup.remove_id;
  end loop;
  update public.follow_up_cases set person_id = p_keep_id where person_id = p_remove_id;

  update public.first_timer_details set person_id = p_keep_id
  where person_id = p_remove_id and not exists (select 1 from public.first_timer_details where person_id = p_keep_id);

  update public.people set
    first_seen_at = coalesce((select min(checked_in_at) from public.attendance where person_id = p_keep_id), first_seen_at),
    phone = coalesce(phone, v_remove.phone), email = coalesce(email, v_remove.email)
  where id = p_keep_id;
  update public.people set merged_into_id = p_keep_id where id = p_remove_id;
  perform private.audit('members.merged', 'profile', p_keep_id, 'Merged a duplicate record');
end $$;

-- ---------- Announcements ----------
create function public.create_announcement(
  p_title text, p_description text, p_publish_at timestamptz, p_expires_at timestamptz,
  p_status public.announcement_status, p_image_path text default null
) returns public.announcements language plpgsql security definer set search_path = '' as $$
declare v public.announcements;
begin
  perform private.require_capability('announcements:manage');
  insert into public.announcements (title, description, publish_at, expires_at, status, image_path, created_by)
  values (p_title, p_description, case when p_status = 'published' then coalesce(p_publish_at, now()) else p_publish_at end,
    p_expires_at, p_status, p_image_path, (select auth.uid()))
  returning * into v;
  perform private.audit('announcement.created', 'announcement', v.id, format('Created "%s"', v.title));
  return v;
end $$;

create function public.update_announcement(
  p_id uuid, p_title text, p_description text, p_publish_at timestamptz, p_expires_at timestamptz,
  p_status public.announcement_status, p_change_image boolean default false, p_image_path text default null
) returns public.announcements language plpgsql security definer set search_path = '' as $$
declare v public.announcements;
begin
  perform private.require_capability('announcements:manage');
  update public.announcements set title = p_title, description = p_description, expires_at = p_expires_at, status = p_status,
    publish_at = case when p_status = 'published' then coalesce(p_publish_at, now()) else p_publish_at end,
    image_path = case when p_change_image then p_image_path else image_path end
  where id = p_id returning * into v;
  if v.id is null then raise exception 'Announcement not found.' using errcode = 'PT404'; end if;
  perform private.audit('announcement.updated', 'announcement', v.id, format('Updated "%s"', v.title));
  return v;
end $$;

create function public.set_announcement_status(p_id uuid, p_status public.announcement_status)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_capability('announcements:manage');
  update public.announcements set status = p_status,
    publish_at = case when p_status = 'published' then coalesce(publish_at, now()) else publish_at end
  where id = p_id;
  if not found then raise exception 'Announcement not found.' using errcode = 'PT404'; end if;
  perform private.audit('announcement.status', 'announcement', p_id, 'Status → ' || p_status);
end $$;

-- ---------- Roles ----------
create function public.list_role_assignments()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_capability('roles:manage');
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'userId', r.user_id, 'userName', private.full_name(p), 'userEmail', p.email, 'role', r.role,
      'assignedByName', case when b.id is not null then private.full_name(b) end, 'createdAt', private.iso(r.created_at)
    ) order by private.full_name(p), r.role), '[]'::jsonb)
    from public.admin_roles r join public.people p on p.id = r.user_id left join public.people b on b.id = r.assigned_by
  );
end $$;

create function public.assign_role(p_email text, p_role public.admin_role)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  perform private.require_capability('roles:manage');
  select id into v_user from public.people where email = lower(trim(p_email)) and auth_user_id is not null;
  if v_user is null then
    raise exception 'No verified account uses that email. The person must register and verify first.' using errcode = 'PT404';
  end if;
  insert into public.admin_roles (user_id, role, assigned_by) values (v_user, p_role, (select auth.uid())) on conflict do nothing;
  if not found then raise exception 'That person already has this role.' using errcode = 'PT409'; end if;
  perform private.audit('role.assigned', 'admin_role', v_user, 'Assigned ' || p_role);
end $$;

create function public.revoke_role(p_assignment_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.admin_roles;
begin
  -- Serialised, and the caller re-checked after waiting, so two super admins
  -- removing each other at once cannot leave the church with none.
  perform pg_advisory_xact_lock(hashtext('dominion.admin_roles'));
  perform private.require_capability('roles:manage');
  select * into v from public.admin_roles where id = p_assignment_id;
  if v.id is null then raise exception 'Role assignment not found.' using errcode = 'PT404'; end if;
  if v.role = 'super_admin' then
    if v.user_id = (select auth.uid()) then
      raise exception 'You cannot remove your own super administrator role.' using errcode = 'PT409';
    end if;
    if (select count(*) from public.admin_roles where role = 'super_admin') <= 1 then
      raise exception 'At least one super administrator must remain.' using errcode = 'PT409';
    end if;
  end if;
  delete from public.admin_roles where id = v.id;
  perform private.audit('role.revoked', 'admin_role', v.user_id, 'Revoked ' || v.role);
end $$;

create function public.list_audit_log(p_limit integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_capability('roles:manage');
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', l.id::text, 'actorName', case when p.id is not null then private.full_name(p) end, 'action', l.action,
      'entityType', l.entity_type, 'at', private.iso(l.at), 'summary', l.summary
    ) order by l.at desc, l.id desc), '[]'::jsonb)
    from (select * from public.audit_log order by at desc, id desc limit least(greatest(p_limit, 0), 500)) l
    left join public.people p on p.id = l.actor_id
  );
end $$;

-- ---------- Privileges ----------
-- Functions are executable by everyone by default; allow only signed-in users,
-- plus anon for the one lookup needed before sign-in.
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.has_capability(text) to authenticated;

do $$
declare
  f regprocedure;
  names text[] := array[
    'complete_profile', 'update_own_profile', 'create_service', 'update_service', 'set_service_status', 'create_schedule',
    'set_schedule_active', 'generate_services', 'issue_qr_token', 'revoke_qr_token', 'resolve_qr_token', 'check_in',
    'list_service_attendance', 'record_manual_attendance', 'remove_attendance', 'get_service_summary', 'get_attendance_trend',
    'list_follow_up_cases', 'list_follow_up_activities', 'assign_follow_up', 'record_follow_up_activity', 'complete_follow_up',
    'open_not_present_cases', 'list_follow_up_staff', 'search_members', 'list_duplicate_candidates', 'merge_people',
    'create_announcement', 'update_announcement', 'set_announcement_status', 'list_role_assignments', 'assign_role',
    'revoke_role', 'list_audit_log'];
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname = any (names)
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
grant execute on function public.resolve_qr_token(text) to anon;
