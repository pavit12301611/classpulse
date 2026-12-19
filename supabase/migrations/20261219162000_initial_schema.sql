-- ClassPulse Migration 0001: Initial core schema
-- Note: Gated-feature tables (doubts, focus_sessions, pgvector embeddings) are NOT
-- pre-created here per docs/MISSION.md. They ship only when their gates start.

-- 1. Shared updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- 2. classes
create table public.classes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  join_approval boolean not null default false,
  archived_at timestamptz null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_classes_updated_at
  before update on public.classes
  for each row execute function public.set_updated_at();

create index idx_classes_created_by on public.classes (created_by);

-- 3. class_members
create table public.class_members (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  avatar_emoji text not null check (char_length(btrim(avatar_emoji)) between 1 and 16),
  role text not null check (role in ('creator', 'teacher', 'member')),
  joined_at timestamptz not null default now(),
  unique (class_id, user_id)
);

create unique index idx_class_members_unique_name
  on public.class_members (class_id, lower(btrim(display_name)));
create index idx_class_members_user_id on public.class_members (user_id);
create index idx_class_members_class_role on public.class_members (class_id, role);

-- 4. join_requests
create table public.join_requests (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  avatar_emoji text not null check (char_length(btrim(avatar_emoji)) between 1 and 16),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (class_id, user_id)
);

create trigger trg_join_requests_updated_at
  before update on public.join_requests
  for each row execute function public.set_updated_at();

create index idx_join_requests_class_status on public.join_requests (class_id, status);
create index idx_join_requests_user_id on public.join_requests (user_id);

-- 5. timetable_periods (editable)
create table public.timetable_periods (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  subject text not null check (char_length(btrim(subject)) between 1 and 80),
  teacher text null check (teacher is null or char_length(teacher) <= 80),
  room text null check (room is null or char_length(room) <= 40),
  flagged boolean not null default false,
  edited_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time > start_time),
  unique (class_id, weekday, start_time)
);

create trigger trg_timetable_periods_updated_at
  before update on public.timetable_periods
  for each row execute function public.set_updated_at();

create index idx_timetable_periods_class_weekday on public.timetable_periods (class_id, weekday);
create index idx_timetable_periods_edited_by on public.timetable_periods (edited_by);

-- 6. day_overrides (editable)
create table public.day_overrides (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('substitution', 'free', 'extra', 'holiday', 'exam')),
  period_index integer null,
  subject text not null default '' check (char_length(subject) <= 80),
  teacher text null check (teacher is null or char_length(teacher) <= 80),
  room text null check (room is null or char_length(room) <= 40),
  edited_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_day_overrides_kind_period check (
    (kind in ('holiday', 'exam') and period_index is null)
    or (kind in ('substitution', 'free', 'extra') and period_index is not null and period_index >= 0)
  ),
  unique (class_id, date, period_index)
);

-- Separate partial unique index for whole-day rows (NULLs are distinct in standard UNIQUE)
create unique index idx_day_overrides_whole_day
  on public.day_overrides (class_id, date)
  where period_index is null;

create trigger trg_day_overrides_updated_at
  before update on public.day_overrides
  for each row execute function public.set_updated_at();

create index idx_day_overrides_class_date on public.day_overrides (class_id, date);
create index idx_day_overrides_edited_by on public.day_overrides (edited_by);

-- 7. assignments (editable)
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  subject text not null check (char_length(btrim(subject)) between 1 and 80),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  details text null check (details is null or char_length(details) <= 2000),
  due_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_assignments_updated_at
  before update on public.assignments
  for each row execute function public.set_updated_at();

create index idx_assignments_class_due on public.assignments (class_id, due_at);
create index idx_assignments_created_by on public.assignments (created_by);

-- 8. assignment_done
create table public.assignment_done (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  done_at timestamptz not null default now(),
  unique (assignment_id, user_id)
);

create index idx_assignment_done_user_id on public.assignment_done (user_id);

-- 9. notices (editable)
create table public.notices (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  pinned boolean not null default false,
  link_url text null check (link_url is null or link_url ~* '^https?://[^\s]+$'),
  flagged boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_notices_updated_at
  before update on public.notices
  for each row execute function public.set_updated_at();

create index idx_notices_class_pinned_created on public.notices (class_id, pinned desc, created_at desc);
create index idx_notices_created_by on public.notices (created_by);

-- 10. note_files (IMMUTABLE — no updated_at, no edits)
create table public.note_files (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  uploaded_by uuid not null references auth.users(id),
  storage_path text not null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  kind text not null check (kind in ('image', 'pdf', 'text', 'other')),
  body_text text null check (body_text is null or char_length(body_text) <= 20000),
  size_bytes integer not null check (size_bytes >= 0 and size_bytes <= 5242880),
  flagged boolean not null default false,
  created_at timestamptz not null default now()
);

create index idx_note_files_class_created on public.note_files (class_id, created_at desc);
create index idx_note_files_uploaded_by on public.note_files (uploaded_by);

-- 11. events (editable; 'community' supports the Community Life half of the theme)
create table public.events (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  kind text not null check (kind in ('exam', 'opportunity', 'community')),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  details text null check (details is null or char_length(details) <= 2000),
  occurs_on date not null,
  remind_on date null,
  link_url text null check (link_url is null or link_url ~* '^https?://[^\s]+$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_events_updated_at
  before update on public.events
  for each row execute function public.set_updated_at();

create index idx_events_class_occurs on public.events (class_id, occurs_on);
create index idx_events_created_by on public.events (created_by);

-- 12. quizzes (editable)
create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  title text not null default 'Practice Quiz' check (char_length(btrim(title)) between 1 and 160),
  source_excerpt text not null default '' check (char_length(source_excerpt) <= 8000),
  model text null,
  generated_by_ai boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_quizzes_updated_at
  before update on public.quizzes
  for each row execute function public.set_updated_at();

create index idx_quizzes_class_created on public.quizzes (class_id, created_at desc);
create index idx_quizzes_created_by on public.quizzes (created_by);

-- 13. quiz_questions
create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  idx integer not null check (idx >= 0),
  prompt text not null check (char_length(btrim(prompt)) between 1 and 1000),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6),
  correct_idx integer not null check (correct_idx >= 0),
  unique (quiz_id, idx)
);

create index idx_quiz_questions_quiz_id on public.quiz_questions (quiz_id);

-- 14. quiz_attempts
create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  score integer not null check (score >= 0),
  total integer not null check (total > 0 and score <= total),
  public_score boolean not null default false,
  created_at timestamptz not null default now(),
  unique (quiz_id, user_id)
);

create index idx_quiz_attempts_user_id on public.quiz_attempts (user_id);
create index idx_quiz_attempts_quiz_public on public.quiz_attempts (quiz_id) where public_score = true;

-- 15. recovery_codes (only SHA-256 hash stored; plaintext shown once at generation)
create table public.recovery_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  code_hash text not null unique,
  used_at timestamptz null,
  created_at timestamptz not null default now()
);

create index idx_recovery_codes_user_id on public.recovery_codes (user_id);

-- 16. orphans (Edge Function deletes row FIRST, then auth user, after 7d + zero-ref re-check)
create table public.orphans (
  user_id uuid primary key references auth.users(id),
  marked_at timestamptz not null default now()
);

-- 17. change_log (creator-readable audit trail + 5-min undo source)
create table public.change_log (
  id uuid primary key default gen_random_uuid(),
  class_id uuid null references public.classes(id) on delete set null,
  table_name text not null,
  row_id uuid null,
  changed_by uuid not null references auth.users(id),
  change jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_change_log_class_created on public.change_log (class_id, created_at desc);
create index idx_change_log_changed_by on public.change_log (changed_by);

-- 18. feedback (deleted 90 days after creation per retention table)
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  class_id uuid null references public.classes(id) on delete set null,
  user_id uuid not null references auth.users(id),
  message text not null check (char_length(btrim(message)) between 1 and 2000),
  status text not null default 'open' check (status in ('open', 'reviewed', 'resolved')),
  created_at timestamptz not null default now()
);

create index idx_feedback_class_id on public.feedback (class_id);
create index idx_feedback_user_id on public.feedback (user_id);
create index idx_feedback_created_at on public.feedback (created_at);

-- 19. demo_flags (showcase read-only seed + 24h personal sandboxes)
create table public.demo_flags (
  class_id uuid primary key references public.classes(id) on delete cascade,
  is_demo boolean not null default false,
  is_showcase boolean not null default false,
  owner_user_id uuid null references auth.users(id),
  created_at timestamptz not null default now()
);

create index idx_demo_flags_owner on public.demo_flags (owner_user_id);
create index idx_demo_flags_expiry on public.demo_flags (created_at) where is_demo = true and is_showcase = false;

-- 20. app_config (production-gate flags for destructive jobs)
create table public.app_config (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.app_config (key, value)
values ('environment', '{"is_production": false}'::jsonb)
on conflict (key) do nothing;

-- 21. rate_limits (internal server-only table for join/recovery/AI throttling)
create table public.rate_limits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  action text not null check (action in ('join_class', 'recover_access', 'ai_quiz')),
  failed boolean not null default true,
  created_at timestamptz not null default now()
);

create index idx_rate_limits_user_action_created on public.rate_limits (user_id, action, created_at desc);

-- 22. content_flags (in-app flag-for-review queue — creator-visible)
create table public.content_flags (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  target_table text not null check (target_table in ('timetable_periods', 'day_overrides', 'notices', 'note_files', 'assignments', 'events')),
  target_id uuid not null,
  reported_by uuid not null references auth.users(id),
  reason text not null default '' check (char_length(reason) <= 500),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now()
);

create index idx_content_flags_class_status on public.content_flags (class_id, status);
create index idx_content_flags_reported_by on public.content_flags (reported_by);

-- 23. Enable Realtime on the 4 required tables
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.timetable_periods;
    alter publication supabase_realtime add table public.assignments;
    alter publication supabase_realtime add table public.notices;
    alter publication supabase_realtime add table public.events;
  end if;
end $$;
