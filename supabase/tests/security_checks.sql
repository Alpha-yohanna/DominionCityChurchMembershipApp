-- Database security checks. Run after applying the migrations, in the Supabase
-- SQL editor or with: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/security_checks.sql
-- Creates temporary accounts, stops at the first failed check, and always rolls
-- back, so it leaves nothing behind.
begin;

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when p_user is null then '{"role":"anon"}' else json_build_object('sub', p_user, 'role', 'authenticated')::text end, true);
  perform set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
  perform set_config('role', case when p_user is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.expect(p_ok boolean, p_what text) returns void language plpgsql as $$
begin
  if p_ok is not true then raise exception 'FAILED: %', p_what; end if;
end $$;

create function pg_temp.expect_denied(p_sql text, p_what text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when insufficient_privilege or sqlstate 'PT403' or sqlstate 'PT404' then return;
  end;
  raise exception 'FAILED (was allowed): %', p_what;
end $$;

do $$
declare
  t record;
  member uuid := gen_random_uuid(); volunteer uuid := gen_random_uuid(); att_admin uuid := gen_random_uuid();
  viewer uuid := gen_random_uuid(); editor uuid := gen_random_uuid(); super uuid := gen_random_uuid(); unverified uuid := gen_random_uuid();
  svc uuid; svc_prev uuid; c_mine uuid; c_other uuid; other uuid; n integer; j jsonb;
begin
  -- Structure: RLS on, and no direct writes for API roles.
  for t in select c.oid, c.relname, c.relrowsecurity from pg_class c
           where c.relnamespace = 'public'::regnamespace and c.relname in (
             'people', 'admin_roles', 'service_schedules', 'services', 'service_qr_tokens', 'attendance', 'first_timer_details',
             'follow_up_cases', 'follow_up_activities', 'announcements', 'audit_log')
  loop
    perform pg_temp.expect(t.relrowsecurity, 'RLS enabled on ' || t.relname);
    perform pg_temp.expect(not has_table_privilege('authenticated', t.oid, 'INSERT, UPDATE, DELETE, TRUNCATE'), 'no direct writes on ' || t.relname);
    perform pg_temp.expect(not has_table_privilege('anon', t.oid, 'INSERT, UPDATE, DELETE, TRUNCATE'), 'no anon writes on ' || t.relname);
    perform pg_temp.expect(t.relname = 'announcements' or not has_table_privilege('anon', t.oid, 'SELECT'), 'no anon reads on ' || t.relname);
  end loop;
  perform pg_temp.expect(not has_column_privilege('authenticated', 'public.service_qr_tokens', 'token_hash', 'SELECT'), 'QR hashes unreadable');
  perform pg_temp.expect(not has_function_privilege('anon', 'public.check_in(text)', 'EXECUTE'), 'anon cannot check in');

  insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at)
  select u.id, u.id || '@check.invalid', '{"first_name":"Check","last_name":"Person","role":"super_admin"}'::jsonb, u.confirmed
  from (values (member, now()), (volunteer, now()), (att_admin, now()), (viewer, now()), (editor, now()), (super, now()), (unverified, null)) u (id, confirmed);
  perform pg_temp.expect((select count(*) = 1 from public.people where id = member), 'person created for confirmed account');
  perform pg_temp.expect(not exists (select 1 from public.people where id = unverified), 'no person for unverified account');
  perform pg_temp.expect(not exists (select 1 from public.admin_roles where user_id = member), 'sign-up metadata grants no role');
  insert into public.admin_roles (user_id, role) values (volunteer, 'follow_up_volunteer'), (att_admin, 'attendance_admin'),
    (viewer, 'leadership_viewer'), (editor, 'content_admin'), (super, 'super_admin');
  insert into public.services (title, service_type, starts_at, ends_at, checkin_opens_at, checkin_closes_at)
  values ('Security check A', 'special', now() - interval '9 days', now() - interval '8 days', now() - interval '9 days', now() - interval '8 days')
  returning id into svc_prev;
  insert into public.services (title, service_type, starts_at, ends_at, checkin_opens_at, checkin_closes_at)
  values ('Security check B', 'special', now() - interval '2 hours', now() + interval '1 hour', now() - interval '3 hours', now() + interval '1 hour')
  returning id into svc;
  insert into public.attendance (person_id, service_id, method) values (member, svc, 'qr'), (viewer, svc, 'qr');
  insert into public.follow_up_cases (person_id, context, service_id, status, assigned_to) values (member, 'first_visit', svc, 'assigned', volunteer) returning id into c_mine;
  insert into public.follow_up_cases (person_id, context, service_id, status, assigned_to) values (viewer, 'first_visit', svc, 'assigned', super) returning id into c_other;
  insert into public.announcements (title, description, status) values ('Security check draft', 'Draft text', 'draft');

  -- Signed out
  perform pg_temp.act_as(null);
  perform pg_temp.expect_denied('select 1 from public.people', 'anon reads people');
  perform pg_temp.expect_denied('select public.search_members('''')', 'anon searches members');
  perform pg_temp.expect(not exists (select 1 from public.announcements where title = 'Security check draft'), 'anon sees no drafts');
  perform pg_temp.expect(public.resolve_qr_token(repeat('0', 64)) ->> 'state' = 'invalid', 'anon can resolve a token');

  -- Member
  perform pg_temp.act_as(member);
  perform pg_temp.expect((select count(*) = 1 from public.people), 'member sees only own record');
  perform pg_temp.expect((select count(*) = 1 from public.attendance), 'member sees only own attendance');
  perform pg_temp.expect((select count(*) = 0 from public.follow_up_cases), 'member sees no cases, even about themselves');
  perform pg_temp.expect((select count(*) = 0 from public.audit_log), 'member sees no audit log');
  perform pg_temp.expect_denied('update public.people set profile_complete = true', 'member updates people directly');
  perform pg_temp.expect_denied(format('insert into public.admin_roles (user_id, role) values (%L, ''super_admin'')', member), 'member grants self a role');
  perform pg_temp.expect_denied(format('select public.assign_role(%L, ''super_admin'')', member || '@check.invalid'), 'member calls assign_role');
  perform pg_temp.expect_denied(format('select public.list_service_attendance(%L)', svc), 'member lists attendance');
  perform pg_temp.expect_denied(format('select public.issue_qr_token(%L, gen_random_uuid(), repeat(''a'', 64))', svc), 'member issues QR');
  perform pg_temp.expect_denied('select private.hit_rate_limit(''x'', 1, interval ''1 s'')', 'member calls private function');

  -- Volunteer
  perform pg_temp.act_as(volunteer);
  j := public.list_follow_up_cases();
  perform pg_temp.expect(jsonb_array_length(j) = 1 and j -> 0 ->> 'id' = c_mine::text, 'volunteer lists only own case');
  perform pg_temp.expect(j -> 0 ->> 'email' is null, 'volunteer does not get email');
  perform pg_temp.expect((select count(*) = 1 from public.people), 'volunteer cannot browse people');
  perform pg_temp.expect_denied(format('select public.list_follow_up_activities(%L)', c_other), 'volunteer reads another case');
  perform pg_temp.expect_denied(format('select public.complete_follow_up(%L)', c_other), 'volunteer closes another case');
  perform pg_temp.expect_denied(format('select public.assign_follow_up(%L, %L)', c_mine, volunteer), 'volunteer assigns');

  -- Leadership viewer: aggregates only
  perform pg_temp.act_as(viewer);
  perform pg_temp.expect((public.get_service_summary(svc) ->> 'totalCheckIns')::int = 2, 'viewer gets aggregates');
  perform pg_temp.expect((select count(*) = 1 from public.attendance), 'viewer sees only own attendance rows');
  perform pg_temp.expect_denied('select public.search_members('''')', 'viewer searches members');

  -- Content admin
  perform pg_temp.act_as(editor);
  perform pg_temp.expect(exists (select 1 from public.announcements where title = 'Security check draft'), 'content admin sees drafts');
  perform pg_temp.expect_denied(format('select public.get_service_summary(%L)', svc), 'content admin reads reports');

  -- Attendance admin
  perform pg_temp.act_as(att_admin);
  perform pg_temp.expect(jsonb_array_length(public.list_service_attendance(svc)) = 2, 'attendance admin lists attendance');
  perform pg_temp.expect_denied(format('select public.assign_role(%L, ''super_admin'')', att_admin || '@check.invalid'), 'attendance admin escalates');
  perform pg_temp.expect_denied('select public.create_announcement(''Title'', ''Text'', null, null, ''draft'')', 'attendance admin posts announcement');
  perform pg_temp.expect((select count(*) = 0 from public.audit_log), 'attendance admin sees no audit log');

  -- Admin member editing (only once 20261227090400_admin_update_member.sql is applied)
  if to_regprocedure('public.admin_update_member(uuid,text,text,text,date,public.gender)') is not null then
    perform public.admin_update_member(member, 'Edited', 'Person');
    perform pg_temp.expect((select first_name = 'Edited' from public.people where id = member), 'attendance admin edits a member');
    foreach other in array array[member, volunteer, viewer, editor] loop
      perform pg_temp.act_as(other);
      perform pg_temp.expect_denied(format('select public.admin_update_member(%L, ''X'', ''Y'')', other), 'edit without permission');
    end loop;
    perform pg_temp.act_as(null);
    perform pg_temp.expect_denied(format('select public.admin_update_member(%L, ''X'', ''Y'')', member), 'signed-out edit');
  end if;

  -- Super admin
  perform pg_temp.act_as(super);
  perform public.assign_role(member || '@check.invalid', 'content_admin');
  perform pg_temp.expect(exists (select 1 from public.audit_log where action = 'role.assigned' and actor_id = super), 'role change audited');

  perform set_config('role', 'none', true);
  delete from auth.users where id = member;
  perform pg_temp.expect(not exists (select 1 from public.admin_roles where user_id = member), 'deleted account loses roles');
  perform pg_temp.expect(exists (select 1 from public.attendance where person_id = member), 'attendance history kept');
  raise notice 'All security checks passed.';
end $$;

rollback;
