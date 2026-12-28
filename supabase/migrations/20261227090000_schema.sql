-- Dominion City Ado Road member app: core schema.
-- Mirrors src/lib/domain/types.ts. Plain CREATE statements are deliberate: if an
-- object with the same name already exists the migration stops instead of
-- silently adopting or altering it.

create type public.admin_role as enum
  ('follow_up_volunteer', 'attendance_admin', 'content_admin', 'leadership_viewer', 'super_admin');
create type public.gender as enum ('female', 'male', 'prefer_not_to_say');
create type public.referral_source as enum
  ('friend_family', 'invited_by_member', 'social_media', 'event_programme', 'online_search', 'walk_in', 'other');
create type public.contact_period as enum ('morning', 'afternoon', 'evening', 'anytime');
create type public.service_type as enum ('sunday', 'midweek', 'special');
create type public.service_status as enum ('scheduled', 'open', 'closed', 'cancelled');
create type public.checkin_method as enum ('qr', 'manual');
create type public.follow_up_status as enum
  ('new', 'pending_assignment', 'assigned', 'contact_attempted', 'contacted', 'completed', 'no_further_contact');
create type public.follow_up_context as enum ('first_visit', 'not_present');
create type public.follow_up_activity_type as enum ('call', 'sms', 'whatsapp', 'visit', 'email', 'note');
create type public.follow_up_outcome as enum
  ('reached', 'no_answer', 'call_back_requested', 'wrong_number', 'no_further_contact_requested', 'note_only');
create type public.announcement_status as enum ('draft', 'published', 'archived');

-- Everyone the church has a record of. People with a sign-in account have
-- id = auth_user_id = auth.users.id; imported records have auth_user_id null.
-- Email and phone are not unique: duplicates are found and merged by an admin.
create table public.people (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  first_name text not null check (char_length(first_name) between 1 and 60),
  last_name text not null check (char_length(last_name) <= 60),
  email text check (email = lower(email) and char_length(email) <= 320),
  phone text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  date_of_birth date,
  gender public.gender,
  first_timer_flag boolean not null default false,
  first_seen_at timestamptz,
  profile_complete boolean not null default false,
  merged_into_id uuid references public.people (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint people_account_id_matches check (auth_user_id is null or auth_user_id = id),
  constraint people_not_merged_into_self check (merged_into_id <> id)
);
create index people_email_idx on public.people (email) where merged_into_id is null;
create index people_phone_idx on public.people (phone) where merged_into_id is null;
create index people_name_idx on public.people (lower(first_name || ' ' || last_name)) where merged_into_id is null;
create index people_merged_into_idx on public.people (merged_into_id) where merged_into_id is not null;

create table public.admin_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.people (id) on delete cascade,
  role public.admin_role not null,
  assigned_by uuid references public.people (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
create index admin_roles_role_idx on public.admin_roles (role);
create index admin_roles_assigned_by_idx on public.admin_roles (assigned_by);

create table public.service_schedules (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 80),
  service_type public.service_type not null,
  weekday smallint not null check (weekday between 0 and 6), -- 0 = Sunday
  start_time time not null, -- church local time (Africa/Lagos)
  duration_minutes integer not null check (duration_minutes between 15 and 600),
  checkin_opens_minutes_before integer not null check (checkin_opens_minutes_before between 0 and 240),
  checkin_closes_minutes_after integer not null check (checkin_closes_minutes_after between 0 and 600),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint schedule_window_not_empty check (checkin_opens_minutes_before + checkin_closes_minutes_after > 0)
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 80),
  service_type public.service_type not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  checkin_opens_at timestamptz not null,
  checkin_closes_at timestamptz not null,
  status public.service_status not null default 'scheduled',
  schedule_id uuid references public.service_schedules (id) on delete set null,
  schedule_date date, -- church-local date this row was generated for
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_ends_after_start check (ends_at > starts_at),
  constraint service_checkin_window_valid check (checkin_closes_at > checkin_opens_at),
  -- One service per schedule and date, so generating twice is harmless.
  unique (schedule_id, schedule_date)
);
create index services_starts_at_idx on public.services (starts_at desc);
create index services_type_starts_at_idx on public.services (service_type, starts_at desc);
create index services_checkin_closes_at_idx on public.services (checkin_closes_at);

-- Only sha256(token) is stored; the token itself is derived from the row id
-- with QR_TOKEN_SECRET on the Next.js server.
create table public.service_qr_tokens (
  id uuid primary key,
  service_id uuid not null references public.services (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid references public.people (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz
);
create unique index service_qr_tokens_one_active_idx on public.service_qr_tokens (service_id) where revoked_at is null;
create index service_qr_tokens_service_idx on public.service_qr_tokens (service_id);
create index service_qr_tokens_created_by_idx on public.service_qr_tokens (created_by);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete restrict,
  checked_in_at timestamptz not null default now(),
  method public.checkin_method not null,
  recorded_by uuid references public.people (id) on delete set null,
  unique (person_id, service_id)
);
create index attendance_service_idx on public.attendance (service_id, checked_in_at);
create index attendance_person_time_idx on public.attendance (person_id, checked_in_at, id);
create index attendance_recorded_by_idx on public.attendance (recorded_by) where recorded_by is not null;

create table public.first_timer_details (
  person_id uuid primary key references public.people (id) on delete cascade,
  referral_source public.referral_source not null,
  referral_source_other text check (char_length(referral_source_other) <= 120),
  preferred_contact_period public.contact_period not null,
  first_visit_service_id uuid references public.services (id) on delete set null,
  created_at timestamptz not null default now()
);
create index first_timer_details_service_idx on public.first_timer_details (first_visit_service_id);

create table public.follow_up_cases (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people (id) on delete cascade,
  context public.follow_up_context not null,
  service_id uuid not null references public.services (id) on delete restrict,
  status public.follow_up_status not null default 'pending_assignment',
  assigned_to uuid references public.people (id) on delete set null,
  assigned_by uuid references public.people (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (person_id, service_id, context)
);
create unique index follow_up_one_first_visit_idx on public.follow_up_cases (person_id) where context = 'first_visit';
create index follow_up_cases_assigned_to_idx on public.follow_up_cases (assigned_to);
create index follow_up_cases_assigned_by_idx on public.follow_up_cases (assigned_by);
create index follow_up_cases_service_idx on public.follow_up_cases (service_id);
create index follow_up_cases_status_created_idx on public.follow_up_cases (status, created_at desc);

create table public.follow_up_activities (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.follow_up_cases (id) on delete cascade,
  actor_id uuid references public.people (id) on delete set null,
  activity_type public.follow_up_activity_type not null,
  outcome public.follow_up_outcome not null,
  note text check (char_length(note) <= 280),
  created_at timestamptz not null default now()
);
create index follow_up_activities_case_idx on public.follow_up_activities (case_id, created_at desc);
create index follow_up_activities_actor_idx on public.follow_up_activities (actor_id);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 120),
  description text not null check (char_length(description) between 1 and 2000),
  image_path text check (image_path ~ '^[0-9a-f-]{36}\.(jpg|png|webp)$'),
  publish_at timestamptz,
  expires_at timestamptz,
  status public.announcement_status not null default 'draft',
  created_by uuid references public.people (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint announcement_published_has_time check (status <> 'published' or publish_at is not null)
);
create index announcements_feed_idx on public.announcements (publish_at desc) where status = 'published';
create index announcements_created_by_idx on public.announcements (created_by);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.people (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  summary text not null,
  at timestamptz not null default now()
);
create index audit_log_at_idx on public.audit_log (at desc);
create index audit_log_actor_idx on public.audit_log (actor_id);

-- Not exposed through the Data API.
create schema private;

create table private.rate_limits (
  key text primary key,
  count integer not null,
  reset_at timestamptz not null
);
