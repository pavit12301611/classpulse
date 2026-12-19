-- ClassPulse Migration 0004: Least-privilege backup_reader role
-- SECURITY: No password is committed to Git. After applying migrations, the owner sets
-- the login password directly in Postgres (documented in RESTORE.md):
--   ALTER ROLE backup_reader LOGIN PASSWORD '<strong-random-password>';
--
-- RLS REALITY CHECK: Postgres enforces RLS on non-owner roles, so plain GRANT SELECT
-- without permissive SELECT policies would dump an EMPTY database. Every public table
-- gets an explicit SELECT-only policy FOR backup_reader (zero write power).

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'backup_reader') then
    create role backup_reader nologin noinherit nobypassrls;
  end if;
end $$;

grant usage on schema public to backup_reader;
grant select on all tables in schema public to backup_reader;
alter default privileges in schema public grant select on tables to backup_reader;

-- Explicitly ensure zero write privileges
revoke insert, update, delete, truncate on all tables in schema public from backup_reader;

-- Permissive SELECT-only RLS policies for backup_reader on EVERY public table
create policy backup_reader_select_classes on public.classes for select to backup_reader using (true);
create policy backup_reader_select_class_members on public.class_members for select to backup_reader using (true);
create policy backup_reader_select_join_requests on public.join_requests for select to backup_reader using (true);
create policy backup_reader_select_timetable_periods on public.timetable_periods for select to backup_reader using (true);
create policy backup_reader_select_day_overrides on public.day_overrides for select to backup_reader using (true);
create policy backup_reader_select_assignments on public.assignments for select to backup_reader using (true);
create policy backup_reader_select_assignment_done on public.assignment_done for select to backup_reader using (true);
create policy backup_reader_select_notices on public.notices for select to backup_reader using (true);
create policy backup_reader_select_note_files on public.note_files for select to backup_reader using (true);
create policy backup_reader_select_events on public.events for select to backup_reader using (true);
create policy backup_reader_select_quizzes on public.quizzes for select to backup_reader using (true);
create policy backup_reader_select_quiz_questions on public.quiz_questions for select to backup_reader using (true);
create policy backup_reader_select_quiz_attempts on public.quiz_attempts for select to backup_reader using (true);
create policy backup_reader_select_recovery_codes on public.recovery_codes for select to backup_reader using (true);
create policy backup_reader_select_orphans on public.orphans for select to backup_reader using (true);
create policy backup_reader_select_change_log on public.change_log for select to backup_reader using (true);
create policy backup_reader_select_feedback on public.feedback for select to backup_reader using (true);
create policy backup_reader_select_demo_flags on public.demo_flags for select to backup_reader using (true);
create policy backup_reader_select_app_config on public.app_config for select to backup_reader using (true);
create policy backup_reader_select_rate_limits on public.rate_limits for select to backup_reader using (true);
create policy backup_reader_select_content_flags on public.content_flags for select to backup_reader using (true);
