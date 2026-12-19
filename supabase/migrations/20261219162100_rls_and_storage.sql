-- ClassPulse Migration 0002: Helper functions, RLS policies, column restrictions & Storage bucket
-- Matches the ROLE PERMISSION MATRIX in docs/SECURITY.md and docs/MISSION.md exactly.
-- Performance discipline: auth.uid() is always wrapped as (select auth.uid()).

-- 1. Security-definer membership/role helpers (avoid recursive RLS on class_members)
create or replace function public.is_class_member(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.class_members cm
    where cm.class_id = p_class_id
      and cm.user_id = (select auth.uid())
  );
$$;

create or replace function public.get_class_role(p_class_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select cm.role
  from public.class_members cm
  where cm.class_id = p_class_id
    and cm.user_id = (select auth.uid())
  limit 1;
$$;

create or replace function public.is_class_creator(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.class_members cm
    where cm.class_id = p_class_id
      and cm.user_id = (select auth.uid())
      and cm.role = 'creator'
  );
$$;

create or replace function public.is_class_creator_or_teacher(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.class_members cm
    where cm.class_id = p_class_id
      and cm.user_id = (select auth.uid())
      and cm.role in ('creator', 'teacher')
  );
$$;

create or replace function public.is_showcase_class(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.demo_flags df
    where df.class_id = p_class_id
      and df.is_showcase = true
  );
$$;

create or replace function public.is_class_writable(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (
    select 1
    from public.classes c
    left join public.demo_flags df on df.class_id = c.id
    where c.id = p_class_id
      and (c.archived_at is not null or coalesce(df.is_showcase, false) = true)
  );
$$;

revoke all on function public.is_class_member(uuid) from public;
revoke all on function public.get_class_role(uuid) from public;
revoke all on function public.is_class_creator(uuid) from public;
revoke all on function public.is_class_creator_or_teacher(uuid) from public;
revoke all on function public.is_showcase_class(uuid) from public;
revoke all on function public.is_class_writable(uuid) from public;

grant execute on function public.is_class_member(uuid) to authenticated, anon;
grant execute on function public.get_class_role(uuid) to authenticated, anon;
grant execute on function public.is_class_creator(uuid) to authenticated, anon;
grant execute on function public.is_class_creator_or_teacher(uuid) to authenticated, anon;
grant execute on function public.is_showcase_class(uuid) to authenticated, anon;
grant execute on function public.is_class_writable(uuid) to authenticated, anon;

-- 2. Enable RLS on EVERY public table
alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table public.join_requests enable row level security;
alter table public.timetable_periods enable row level security;
alter table public.day_overrides enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_done enable row level security;
alter table public.notices enable row level security;
alter table public.note_files enable row level security;
alter table public.events enable row level security;
alter table public.quizzes enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.recovery_codes enable row level security;
alter table public.orphans enable row level security;
alter table public.change_log enable row level security;
alter table public.feedback enable row level security;
alter table public.demo_flags enable row level security;
alter table public.app_config enable row level security;
alter table public.rate_limits enable row level security;
alter table public.content_flags enable row level security;

-- 3. Column-level security: join codes are NEVER directly SELECTable by clients
revoke select (code) on public.classes from anon, authenticated;

-- 4. classes policies
-- Read: members OR showcase class (for signed-in users; anonymous sessions count as authenticated).
create policy classes_select on public.classes
  for select to authenticated
  using (public.is_class_member(id) or public.is_showcase_class(id));

-- Insert: via create_class / clone_demo_class RPCs only.
-- Update: creator only, non-showcase.
create policy classes_update_creator on public.classes
  for update to authenticated
  using (public.is_class_creator(id) and not public.is_showcase_class(id))
  with check (public.is_class_creator(id) and not public.is_showcase_class(id));

-- Delete: creator only, non-showcase.
create policy classes_delete_creator on public.classes
  for delete to authenticated
  using (public.is_class_creator(id) and not public.is_showcase_class(id));

-- 5. class_members policies
create policy class_members_select on public.class_members
  for select to authenticated
  using (public.is_class_member(class_id) or public.is_showcase_class(class_id));

-- Insert: via RPCs (create_class / join_class / approve_join_request / clone_demo_class) ONLY.
-- Update: creator can rename/update non-creator members in non-showcase class (role transfer via RPC).
create policy class_members_update_creator on public.class_members
  for update to authenticated
  using (public.is_class_creator(class_id) and not public.is_showcase_class(class_id))
  with check (
    public.is_class_creator(class_id)
    and not public.is_showcase_class(class_id)
    and role in ('teacher', 'member', 'creator')
  );

-- Delete: member can leave (if not creator) OR creator can remove non-creator members.
create policy class_members_delete on public.class_members
  for delete to authenticated
  using (
    not public.is_showcase_class(class_id)
    and (
      (user_id = (select auth.uid()) and role <> 'creator')
      or (public.is_class_creator(class_id) and role <> 'creator')
    )
  );

-- 6. join_requests policies
create policy join_requests_select on public.join_requests
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_class_creator(class_id));

create policy join_requests_insert_own on public.join_requests
  for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending' and not public.is_showcase_class(class_id));

create policy join_requests_update_own on public.join_requests
  for update to authenticated
  using (user_id = (select auth.uid()) and status = 'pending')
  with check (user_id = (select auth.uid()) and status = 'pending');

create policy join_requests_delete_own_or_creator on public.join_requests
  for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_class_creator(class_id));

-- 7. timetable_periods policies
-- View: all members + showcase. Write: creator + teacher ONLY (and class writable).
create policy timetable_periods_select on public.timetable_periods
  for select to authenticated
  using (public.is_class_member(class_id) or public.is_showcase_class(class_id));

create policy timetable_periods_insert on public.timetable_periods
  for insert to authenticated
  with check (
    public.is_class_creator_or_teacher(class_id)
    and public.is_class_writable(class_id)
    and edited_by = (select auth.uid())
  );

create policy timetable_periods_update on public.timetable_periods
  for update to authenticated
  using (public.is_class_creator_or_teacher(class_id) and public.is_class_writable(class_id))
  with check (
    public.is_class_creator_or_teacher(class_id)
    and public.is_class_writable(class_id)
    and edited_by = (select auth.uid())
  );

create policy timetable_periods_delete on public.timetable_periods
  for delete to authenticated
  using (public.is_class_creator_or_teacher(class_id) and public.is_class_writable(class_id));

-- 8. day_overrides policies
-- View: all members + showcase. Write: creator + teacher ONLY (and class writable).
create policy day_overrides_select on public.day_overrides
  for select to authenticated
  using (public.is_class_member(class_id) or public.is_showcase_class(class_id));

create policy day_overrides_insert on public.day_overrides
  for insert to authenticated
  with check (
    public.is_class_creator_or_teacher(class_id)
    and public.is_class_writable(class_id)
    and edited_by = (select auth.uid())
  );

create policy day_overrides_update on public.day_overrides
  for update to authenticated
  using (public.is_class_creator_or_teacher(class_id) and public.is_class_writable(class_id))
  with check (
    public.is_class_creator_or_teacher(class_id)
    and public.is_class_writable(class_id)
    and edited_by = (select auth.uid())
  );

create policy day_overrides_delete on public.day_overrides
  for delete to authenticated
  using (public.is_class_creator_or_teacher(class_id) and public.is_class_writable(class_id));

-- 9. assignments policies
-- Post: all members. Edit: own. Delete: own OR creator/teacher.
create policy assignments_select on public.assignments
  for select to authenticated
  using (public.is_class_member(class_id) or public.is_showcase_class(class_id));

create policy assignments_insert on public.assignments
  for insert to authenticated
  with check (
    public.is_class_member(class_id)
    and public.is_class_writable(class_id)
    and created_by = (select auth.uid())
  );

create policy assignments_update on public.assignments
  for update to authenticated
  using (
    public.is_class_member(class_id)
    and public.is_class_writable(class_id)
    and created_by = (select auth.uid())
  )
  with check (
    public.is_class_member(class_id)
    and public.is_class_writable(class_id)
    and created_by = (select auth.uid())
  );

create policy assignments_delete on public.assignments
  for delete to authenticated
  using (
    public.is_class_writable(class_id)
    and (
      created_by = (select auth.uid())
      or public.is_class_creator_or_teacher(class_id)
    )
  );

-- 10. assignment_done policies (own rows ONLY)
create policy assignment_done_select_own on public.assignment_done
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy assignment_done_insert_own on public.assignment_done
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.assignments a
      where a.id = assignment_id
        and public.is_class_member(a.class_id)
        and public.is_class_writable(a.class_id)
    )
  );

create policy assignment_done_delete_own on public.assignment_done
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- 11. notices policies
-- Post: all members (only creator/teacher may set pinned=true).
-- Edit: own (only creator/teacher may change pinned). Delete: own OR creator/teacher.
create policy notices_select on public.notices
  for select to authenticated
  using (public.is_class_member(class_id) or public.is_showcase_class(class_id));

create policy notices_insert on public.notices
  for insert to authenticated
  with check (
    public.is_class_member(class_id)
    and public.is_class_writable(class_id)
    and created_by = (select auth.uid())
    and (pinned = false or public.is_class_creator_or_teacher(class_id))
  );

create policy notices_update on public.notices
  for update to authenticated
  using (
    public.is_class_writable(class_id)
    and (
      created_by = (select auth.uid())
      or public.is_class_creator_or_teacher(class_id)
    )
  )
  with check (
    public.is_class_writable(class_id)
    and (
      (created_by = (select auth.uid()) and (pinned = false or public.is_class_creator_or_teacher(class_id)))
      or public.is_class_creator_or_teacher(class_id)
    )
  );

create policy notices_delete on public.notices
  for delete to authenticated
  using (
    public.is_class_writable(class_id)
    and (
      created_by = (select auth.uid())
      or public.is_class_creator_or_teacher(class_id)
    )
  );

-- 12. note_files policies (immutable: SELECT / INSERT / DELETE only)
create policy note_files_select on public.note_files
  for select to authenticated
  using (public.is_class_member(class_id) or public.is_showcase_class(class_id));

create policy note_files_insert on public.note_files
  for insert to authenticated
  with check (
    public.is_class_member(class_id)
    and public.is_class_writable(class_id)
    and uploaded_by = (select auth.uid())
  );

create policy note_files_delete on public.note_files
  for delete to authenticated
  using (
    public.is_class_writable(class_id)
    and (
      uploaded_by = (select auth.uid())
      or public.is_class_creator_or_teacher(class_id)
    )
  );

-- 13. events policies
-- Post: all members. Edit: own. Delete: own OR creator/teacher.
create policy events_select on public.events
  for select to authenticated
  using (public.is_class_member(class_id) or public.is_showcase_class(class_id));

create policy events_insert on public.events
  for insert to authenticated
  with check (
    public.is_class_member(class_id)
    and public.is_class_writable(class_id)
    and created_by = (select auth.uid())
  );

create policy events_update on public.events
  for update to authenticated
  using (
    public.is_class_member(class_id)
    and public.is_class_writable(class_id)
    and created_by = (select auth.uid())
  )
  with check (
    public.is_class_member(class_id)
    and public.is_class_writable(class_id)
    and created_by = (select auth.uid())
  );

create policy events_delete on public.events
  for delete to authenticated
  using (
    public.is_class_writable(class_id)
    and (
      created_by = (select auth.uid())
      or public.is_class_creator_or_teacher(class_id)
    )
  );

-- 14. quizzes policies
create policy quizzes_select on public.quizzes
  for select to authenticated
  using (public.is_class_member(class_id) or public.is_showcase_class(class_id));

create policy quizzes_insert on public.quizzes
  for insert to authenticated
  with check (
    public.is_class_member(class_id)
    and public.is_class_writable(class_id)
    and created_by = (select auth.uid())
  );

create policy quizzes_update on public.quizzes
  for update to authenticated
  using (
    public.is_class_writable(class_id)
    and created_by = (select auth.uid())
  )
  with check (
    public.is_class_writable(class_id)
    and created_by = (select auth.uid())
  );

create policy quizzes_delete on public.quizzes
  for delete to authenticated
  using (
    public.is_class_writable(class_id)
    and (
      created_by = (select auth.uid())
      or public.is_class_creator_or_teacher(class_id)
    )
  );

-- 15. quiz_questions policies
-- Editable by quiz creator ONLY until first attempt exists.
create policy quiz_questions_select on public.quiz_questions
  for select to authenticated
  using (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id
        and (public.is_class_member(q.class_id) or public.is_showcase_class(q.class_id))
    )
  );

create policy quiz_questions_insert on public.quiz_questions
  for insert to authenticated
  with check (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id
        and q.created_by = (select auth.uid())
        and public.is_class_writable(q.class_id)
        and not exists (select 1 from public.quiz_attempts qa where qa.quiz_id = q.id)
    )
  );

create policy quiz_questions_update on public.quiz_questions
  for update to authenticated
  using (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id
        and q.created_by = (select auth.uid())
        and public.is_class_writable(q.class_id)
        and not exists (select 1 from public.quiz_attempts qa where qa.quiz_id = q.id)
    )
  )
  with check (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id
        and q.created_by = (select auth.uid())
        and public.is_class_writable(q.class_id)
        and not exists (select 1 from public.quiz_attempts qa where qa.quiz_id = q.id)
    )
  );

create policy quiz_questions_delete on public.quiz_questions
  for delete to authenticated
  using (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id
        and q.created_by = (select auth.uid())
        and public.is_class_writable(q.class_id)
        and not exists (select 1 from public.quiz_attempts qa where qa.quiz_id = q.id)
    )
  );

-- 16. quiz_attempts policies
-- Own rows always visible; public_score=true rows visible to fellow class members (opt-in ranged leaderboard).
create policy quiz_attempts_select on public.quiz_attempts
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      public_score = true
      and exists (
        select 1 from public.quizzes q
        where q.id = quiz_id
          and public.is_class_member(q.class_id)
      )
    )
  );

create policy quiz_attempts_insert_own on public.quiz_attempts
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.quizzes q
      where q.id = quiz_id
        and public.is_class_member(q.class_id)
        and public.is_class_writable(q.class_id)
    )
  );

create policy quiz_attempts_update_own on public.quiz_attempts
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- 17. recovery_codes: NO direct client SELECT/INSERT/UPDATE/DELETE (managed via RPC only)
-- 18. orphans: NO direct client access (Edge Function / RPC only)
-- 19. rate_limits: NO direct client access (RPC only)
-- 20. app_config: NO direct client access (server-side only)

-- 21. change_log: creator read-only for their own class
create policy change_log_select_creator on public.change_log
  for select to authenticated
  using (class_id is not null and public.is_class_creator(class_id));

-- 22. feedback: insert own; read own OR creator of that class
create policy feedback_insert_own on public.feedback
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (class_id is null or public.is_class_member(class_id))
  );

create policy feedback_select on public.feedback
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (class_id is not null and public.is_class_creator(class_id))
  );

-- 23. demo_flags: readable by members or if showcase
create policy demo_flags_select on public.demo_flags
  for select to authenticated
  using (is_showcase = true or public.is_class_member(class_id) or owner_user_id = (select auth.uid()));

-- 24. content_flags: members insert via RPC (or own); creator reads & resolves
create policy content_flags_select_creator on public.content_flags
  for select to authenticated
  using (public.is_class_creator(class_id) or reported_by = (select auth.uid()));

create policy content_flags_update_creator on public.content_flags
  for update to authenticated
  using (public.is_class_creator(class_id))
  with check (public.is_class_creator(class_id));

-- 25. Storage bucket: notes (5 MB limit enforced server-side; NO SVG allowed!)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'notes',
  'notes',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain'];

-- Storage policies scoped by first path segment = class_id UUID
create policy notes_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'notes'
    and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and (
      public.is_class_member(((storage.foldername(name))[1])::uuid)
      or public.is_showcase_class(((storage.foldername(name))[1])::uuid)
    )
  );

create policy notes_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'notes'
    and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_class_member(((storage.foldername(name))[1])::uuid)
    and public.is_class_writable(((storage.foldername(name))[1])::uuid)
    and owner = (select auth.uid())
  );

create policy notes_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'notes'
    and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_class_writable(((storage.foldername(name))[1])::uuid)
    and (
      owner = (select auth.uid())
      or public.is_class_creator_or_teacher(((storage.foldername(name))[1])::uuid)
    )
  );
