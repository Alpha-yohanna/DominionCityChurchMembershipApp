-- Lets authorised administrators correct a member's name, phone, date of birth
-- and gender from the admin dashboard.
--
-- Additive only: creates one new function. No table, column, policy, existing
-- function or existing row is changed. To undo:
--   drop function public.admin_update_member(uuid, text, text, text, date, public.gender);
--
-- Email is deliberately not editable here, because it is the sign-in address.
-- Uses the existing members:merge capability (attendance_admin, super_admin),
-- which already allows changing member records.
create function public.admin_update_member(
  p_id uuid, p_first_name text, p_last_name text, p_phone text default null,
  p_date_of_birth date default null, p_gender public.gender default null
) returns void language plpgsql security definer set search_path = '' as $$
declare v public.people;
begin
  perform private.require_capability('members:merge');
  if nullif(trim(p_first_name), '') is null or nullif(trim(p_last_name), '') is null then
    raise exception 'First and last name are required.' using errcode = 'PT422';
  end if;
  if p_date_of_birth > current_date or p_date_of_birth < current_date - interval '121 years' then
    raise exception 'Check the date of birth.' using errcode = 'PT422';
  end if;
  select * into v from public.people where id = p_id and merged_into_id is null for update;
  if v.id is null then raise exception 'Member not found.' using errcode = 'PT404'; end if;
  update public.people set
    first_name = trim(p_first_name), last_name = trim(p_last_name), phone = p_phone,
    date_of_birth = p_date_of_birth, gender = p_gender
  where id = p_id returning * into v;
  perform private.audit('member.updated', 'profile', p_id, 'Edited member details for ' || private.full_name(v));
end $$;

revoke all on function public.admin_update_member(uuid, text, text, text, date, public.gender) from public, anon, authenticated;
grant execute on function public.admin_update_member(uuid, text, text, text, date, public.gender) to authenticated;
