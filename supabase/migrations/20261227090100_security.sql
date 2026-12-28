-- Capabilities, account triggers, Row Level Security and table privileges.

-- ---------- Capability model (must match src/lib/auth/permissions.ts) ----------
create function private.role_has_capability(p_role public.admin_role, p_capability text)
returns boolean language sql immutable set search_path = '' as $$
  select case p_role
    when 'super_admin' then p_capability in (
      'admin:access', 'reports:view', 'services:manage', 'attendance:view', 'attendance:export', 'attendance:correct',
      'members:view', 'members:merge', 'followup:manage', 'followup:work', 'announcements:manage', 'roles:manage')
    when 'attendance_admin' then p_capability in (
      'admin:access', 'reports:view', 'services:manage', 'attendance:view', 'attendance:export', 'attendance:correct',
      'members:view', 'members:merge', 'followup:manage', 'followup:work')
    when 'content_admin' then p_capability in ('admin:access', 'announcements:manage')
    when 'leadership_viewer' then p_capability in ('admin:access', 'reports:view')
    when 'follow_up_volunteer' then p_capability in ('admin:access', 'followup:work')
    else false
  end
$$;

-- SECURITY DEFINER so policies can consult admin_roles without recursing into its RLS.
create function private.has_capability(p_capability text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.admin_roles r
    where r.user_id = (select auth.uid()) and private.role_has_capability(r.role, p_capability)
  )
$$;

create function private.require_capability(p_capability text)
returns void language plpgsql stable set search_path = '' as $$
begin
  if not private.has_capability(p_capability) then
    raise exception 'You do not have permission to do that.' using errcode = 'PT403';
  end if;
end $$;

-- ---------- updated_at ----------
create function private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger people_updated_at before update on public.people for each row execute function private.set_updated_at();
create trigger service_schedules_updated_at before update on public.service_schedules for each row execute function private.set_updated_at();
create trigger services_updated_at before update on public.services for each row execute function private.set_updated_at();
create trigger follow_up_cases_updated_at before update on public.follow_up_cases for each row execute function private.set_updated_at();
create trigger announcements_updated_at before update on public.announcements for each row execute function private.set_updated_at();

-- ---------- Accounts ----------
-- A person record is created when the email address is confirmed, so unverified
-- sign-ups never reach the members directory. Sign-up metadata is supplied by the
-- client: it is trimmed and validated here, and roles are never read from it.
create function private.sync_person_from_auth(p_id uuid, p_email text, p_meta jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := p_meta ->> 'phone';
begin
  insert into public.people (id, auth_user_id, first_name, last_name, email, phone)
  values (
    p_id, p_id,
    coalesce(nullif(left(trim(p_meta ->> 'first_name'), 60), ''), 'Member'),
    coalesce(left(trim(p_meta ->> 'last_name'), 60), ''),
    lower(p_email),
    case when v_phone ~ '^\+[1-9][0-9]{7,14}$' then v_phone end
  )
  on conflict (id) do update set email = excluded.email;
end $$;

create function private.handle_auth_user_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null then
    perform private.sync_person_from_auth(new.id, new.email, coalesce(new.raw_user_meta_data, '{}'::jsonb));
  end if;
  return new;
end $$;

create trigger dominion_auth_user_created
  after insert on auth.users for each row execute function private.handle_auth_user_change();
create trigger dominion_auth_user_confirmed
  after update of email, email_confirmed_at on auth.users for each row
  when (old.email is distinct from new.email or old.email_confirmed_at is distinct from new.email_confirmed_at)
  execute function private.handle_auth_user_change();

-- Attendance history outlives a deleted account, admin access does not.
create function private.drop_roles_without_account()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.admin_roles where user_id = new.id;
  return new;
end $$;
create trigger people_account_removed
  after update of auth_user_id on public.people for each row
  when (old.auth_user_id is not null and new.auth_user_id is null)
  execute function private.drop_roles_without_account();

-- Accounts that were confirmed before this migration ran.
select private.sync_person_from_auth(u.id, u.email, coalesce(u.raw_user_meta_data, '{}'::jsonb))
from auth.users u
where u.email_confirmed_at is not null;

-- ---------- Row Level Security ----------
alter table public.people enable row level security;
alter table public.admin_roles enable row level security;
alter table public.service_schedules enable row level security;
alter table public.services enable row level security;
alter table public.service_qr_tokens enable row level security;
alter table public.attendance enable row level security;
alter table public.first_timer_details enable row level security;
alter table public.follow_up_cases enable row level security;
alter table public.follow_up_activities enable row level security;
alter table public.announcements enable row level security;
alter table public.audit_log enable row level security;
alter table private.rate_limits enable row level security;

-- There are intentionally no INSERT/UPDATE/DELETE policies: every write goes
-- through the functions in the next migration, which check capabilities,
-- validate, and write the audit log in one transaction.

create policy "Own record or members:view" on public.people for select to authenticated
  using (auth_user_id = (select auth.uid()) or (select private.has_capability('members:view')));

create policy "Own roles or roles:manage" on public.admin_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select private.has_capability('roles:manage')));

create policy "Signed-in users can read services" on public.services for select to authenticated using (true);

create policy "services:manage reads schedules" on public.service_schedules for select to authenticated
  using ((select private.has_capability('services:manage')));

create policy "services:manage reads QR token status" on public.service_qr_tokens for select to authenticated
  using ((select private.has_capability('services:manage')));

create policy "Own attendance or attendance:view" on public.attendance for select to authenticated
  using (person_id = (select auth.uid()) or (select private.has_capability('attendance:view')));

create policy "Own first-timer details or followup:manage" on public.first_timer_details for select to authenticated
  using (person_id = (select auth.uid()) or (select private.has_capability('followup:manage')));

create policy "Managers see all cases, volunteers their own" on public.follow_up_cases for select to authenticated
  using (
    (select private.has_capability('followup:manage'))
    or (assigned_to = (select auth.uid()) and (select private.has_capability('followup:work')))
  );

-- The subquery is itself filtered by the policy above.
create policy "Activities of visible cases" on public.follow_up_activities for select to authenticated
  using (exists (select 1 from public.follow_up_cases c where c.id = case_id));

create policy "Live announcements are public" on public.announcements for select to anon, authenticated
  using (status = 'published' and publish_at <= now() and (expires_at is null or expires_at > now()));

create policy "announcements:manage reads all" on public.announcements for select to authenticated
  using ((select private.has_capability('announcements:manage')));

create policy "roles:manage reads audit log" on public.audit_log for select to authenticated
  using ((select private.has_capability('roles:manage')));

-- ---------- Privileges ----------
-- Supabase grants ALL on new public tables to the API roles by default.
revoke all on
  public.people, public.admin_roles, public.service_schedules, public.services, public.service_qr_tokens,
  public.attendance, public.first_timer_details, public.follow_up_cases, public.follow_up_activities,
  public.announcements, public.audit_log
from public, anon, authenticated;

grant select on
  public.people, public.admin_roles, public.service_schedules, public.services,
  public.attendance, public.first_timer_details, public.follow_up_cases, public.follow_up_activities,
  public.announcements, public.audit_log
to authenticated;
grant select (id, service_id, created_at, expires_at, revoked_at) on public.service_qr_tokens to authenticated;
grant select on public.announcements to anon;

revoke all on schema private from public;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
-- Policies run as the caller, so signed-in users need this one helper.
grant usage on schema private to authenticated;
grant execute on function private.has_capability(text) to authenticated;
