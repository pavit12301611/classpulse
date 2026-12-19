-- ClassPulse Migration 0008 (applied live as fix_doubts_security_recovery_backup + fix_recovery_trigger_bypass)
-- Fixes ALL 5 deep security/privacy/recovery/backup findings on Group Task Board & Anonymous Doubt Box:
--   1. Prevents student teacher/moderator spoofing on doubt_answers (column-level INSERT + BEFORE trigger).
--   2. Enforces flagged-only moderator traceability in list_class_doubts() + prevents non-mod unflagging.
--   3. Enforces server-side school-safe text check & rate limits (5 doubts / 10 answers / 15 tasks per 10m).
--   4. Adds explicit auth.users(id) ON DELETE CASCADE FKs & migrates all 4 tables in recover_access().
--   5. Adds SELECT-only backup_reader RLS policies for all 4 tables (25/25 public tables covered).

alter table public.group_tasks
  drop constraint if exists group_tasks_created_by_fkey,
  add constraint group_tasks_created_by_fkey foreign key (created_by) references auth.users(id) on delete cascade;

alter table public.class_doubts
  drop constraint if exists class_doubts_author_id_fkey,
  add constraint class_doubts_author_id_fkey foreign key (author_id) references auth.users(id) on delete cascade;

alter table public.doubt_me_too
  drop constraint if exists doubt_me_too_user_id_fkey,
  add constraint doubt_me_too_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;

alter table public.doubt_answers
  drop constraint if exists doubt_answers_author_id_fkey,
  add constraint doubt_answers_author_id_fkey foreign key (author_id) references auth.users(id) on delete cascade;

alter table public.rate_limits
  drop constraint if exists rate_limits_action_check;

alter table public.rate_limits
  add constraint rate_limits_action_check
  check (action in ('join_class', 'recover_access', 'ai_quiz', 'post_doubt', 'post_doubt_answer', 'post_group_task'));

create or replace function public.is_school_safe_text(p_text text)
returns boolean
language plpgsql
immutable
as $$
declare
  v_norm text := ' ' || lower(regexp_replace(coalesce(p_text, ''), '[^a-zA-Z0-9\s]+', ' ', 'g')) || ' ';
begin
  return not (
    v_norm ~ '\y(idiot|stupid|loser|dumbass|moron|kys|chutiya|madarchod|bhenchod|bc|mc|gaali|bakwas)\y'
    or v_norm like '% shut up %'
    or v_norm like '% kill yourself %'
    or v_norm like '% hate you %'
  );
end;
$$;

alter table public.doubt_answers alter column author_label set default 'Classmate';
alter table public.doubt_answers alter column is_teacher set default false;

revoke insert on public.doubt_answers from authenticated, anon;
grant insert (doubt_id, class_id, body) on public.doubt_answers to authenticated;

create or replace function public.enforce_doubt_answer_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_doubt_class_id uuid;
  v_role text;
  v_name text;
  v_recent integer;
begin
  if tg_op = 'UPDATE' then
    if current_setting('classpulse.in_recovery', true) = 'on'
       and new.id = old.id
       and new.doubt_id = old.doubt_id
       and new.class_id = old.class_id
       and new.body = old.body
       and new.is_teacher = old.is_teacher
       and new.author_label = old.author_label then
      return new;
    end if;
    raise exception 'Doubt answers cannot be edited once posted';
  end if;

  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select d.class_id into v_doubt_class_id from public.class_doubts d where d.id = new.doubt_id;
  if v_doubt_class_id is null then
    raise exception 'Target doubt does not exist';
  end if;

  new.class_id := v_doubt_class_id;
  new.author_id := v_uid;

  select cm.role, cm.display_name into v_role, v_name
  from public.class_members cm
  where cm.class_id = v_doubt_class_id and cm.user_id = v_uid;

  if v_role is null then
    raise exception 'You must be a member of this class to reply';
  end if;
  if not public.is_class_writable(v_doubt_class_id) then
    raise exception 'This class is read-only or archived';
  end if;
  if not public.is_school_safe_text(new.body) then
    raise exception 'Please keep posts respectful and school-safe.';
  end if;

  select count(*) into v_recent
  from public.rate_limits rl
  where rl.user_id = v_uid
    and rl.action = 'post_doubt_answer'
    and rl.created_at > now() - interval '10 minutes';

  if v_recent >= 10 then
    raise exception 'Slow down — too many replies in a short time. Try again in a few minutes.';
  end if;

  insert into public.rate_limits (user_id, action, failed) values (v_uid, 'post_doubt_answer', false);

  new.is_teacher := (v_role in ('creator', 'teacher'));
  if new.is_teacher then
    new.author_label := left(coalesce(nullif(trim(v_name), ''), 'Teacher') || ' (Mod)', 50);
  else
    new.author_label := left(coalesce(nullif(trim(v_name), ''), 'Classmate'), 50);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_doubt_answer_integrity on public.doubt_answers;
create trigger trg_enforce_doubt_answer_integrity
  before insert or update on public.doubt_answers
  for each row execute function public.enforce_doubt_answer_integrity();

create or replace function public.enforce_class_doubt_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_recent integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  new.author_id := v_uid;
  new.flagged := false;

  if not public.is_school_safe_text(new.question) or not public.is_school_safe_text(new.subject) then
    raise exception 'Please keep posts respectful and school-safe.';
  end if;

  select count(*) into v_recent
  from public.rate_limits rl
  where rl.user_id = v_uid
    and rl.action = 'post_doubt'
    and rl.created_at > now() - interval '10 minutes';

  if v_recent >= 5 then
    raise exception 'Slow down — you can post up to 5 doubts every 10 minutes.';
  end if;

  insert into public.rate_limits (user_id, action, failed) values (v_uid, 'post_doubt', false);
  return new;
end;
$$;

drop trigger if exists trg_enforce_class_doubt_insert on public.class_doubts;
create trigger trg_enforce_class_doubt_insert
  before insert on public.class_doubts
  for each row execute function public.enforce_class_doubt_insert();

create or replace function public.enforce_class_doubt_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_setting('classpulse.in_recovery', true) = 'on'
     and new.class_id = old.class_id
     and new.subject = old.subject
     and new.question = old.question
     and new.is_anonymous = old.is_anonymous
     and new.flagged = old.flagged
     and new.created_at = old.created_at then
    return new;
  end if;

  if new.class_id <> old.class_id
     or new.author_id <> old.author_id
     or new.subject <> old.subject
     or new.question <> old.question
     or new.is_anonymous <> old.is_anonymous
     or new.created_at <> old.created_at then
    raise exception 'Only the flag status of a doubt can be updated';
  end if;

  if old.flagged = true and new.flagged = false and not public.is_class_creator_or_teacher(old.class_id) then
    raise exception 'Only class moderators can clear a flag';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_class_doubt_update on public.class_doubts;
create trigger trg_enforce_class_doubt_update
  before update on public.class_doubts
  for each row execute function public.enforce_class_doubt_update();

create or replace function public.list_class_doubts(p_class_id uuid)
returns table (
  id uuid,
  class_id uuid,
  subject text,
  question text,
  is_anonymous boolean,
  flagged boolean,
  author_display text,
  me_too_count bigint,
  i_pressed_me_too boolean,
  is_mine boolean,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    d.id,
    d.class_id,
    d.subject,
    d.question,
    d.is_anonymous,
    d.flagged,
    case
      when not d.is_anonymous then coalesce(cm.display_name, 'Classmate')
      when d.flagged and public.is_class_creator_or_teacher(p_class_id)
        then coalesce(cm.display_name, 'Member') || ' (flagged — mod trace)'
      else 'Anonymous student'
    end as author_display,
    (select count(*) from public.doubt_me_too m where m.doubt_id = d.id) as me_too_count,
    exists (
      select 1 from public.doubt_me_too m
      where m.doubt_id = d.id and m.user_id = (select auth.uid())
    ) as i_pressed_me_too,
    (d.author_id = (select auth.uid())) as is_mine,
    d.created_at
  from public.class_doubts d
  left join public.class_members cm
    on cm.class_id = d.class_id and cm.user_id = d.author_id
  where d.class_id = p_class_id
    and (public.is_class_member(p_class_id) or public.is_showcase_class(p_class_id))
  order by d.created_at desc
  limit 100;
$$;

revoke execute on function public.list_class_doubts(uuid) from public, anon;
grant execute on function public.list_class_doubts(uuid) to authenticated;

create or replace function public.enforce_group_task_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_recent integer;
begin
  if tg_op = 'UPDATE'
     and current_setting('classpulse.in_recovery', true) = 'on'
     and new.class_id = old.class_id
     and new.title = old.title
     and new.subject = old.subject
     and new.owner_name = old.owner_name
     and new.status = old.status then
    return new;
  end if;

  if not public.is_school_safe_text(new.title)
     or not public.is_school_safe_text(new.owner_name)
     or not public.is_school_safe_text(new.subject) then
    raise exception 'Please keep tasks respectful and school-safe.';
  end if;

  if tg_op = 'INSERT' then
    if v_uid is null then
      raise exception 'Authentication required';
    end if;
    new.created_by := v_uid;

    select count(*) into v_recent
    from public.rate_limits rl
    where rl.user_id = v_uid
      and rl.action = 'post_group_task'
      and rl.created_at > now() - interval '10 minutes';

    if v_recent >= 15 then
      raise exception 'Slow down — too many tasks created quickly. Try again soon.';
    end if;

    insert into public.rate_limits (user_id, action, failed) values (v_uid, 'post_group_task', false);
  else
    if new.class_id <> old.class_id or new.created_by <> old.created_by then
      raise exception 'Task class and creator cannot be changed';
    end if;
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_group_task_integrity on public.group_tasks;
create trigger trg_enforce_group_task_integrity
  before insert or update on public.group_tasks
  for each row execute function public.enforce_group_task_integrity();

create or replace function public.enforce_doubt_me_too_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doubt_class_id uuid;
begin
  select d.class_id into v_doubt_class_id from public.class_doubts d where d.id = new.doubt_id;
  if v_doubt_class_id is null then
    raise exception 'Target doubt does not exist';
  end if;
  new.class_id := v_doubt_class_id;
  new.user_id := (select auth.uid());
  return new;
end;
$$;

drop trigger if exists trg_enforce_doubt_me_too_integrity on public.doubt_me_too;
create trigger trg_enforce_doubt_me_too_integrity
  before insert on public.doubt_me_too
  for each row execute function public.enforce_doubt_me_too_integrity();

create or replace function public.recover_access(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_target_uid uuid := (select auth.uid());
  v_norm_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_hash text;
  v_fails integer;
  v_code_row record;
  v_old_uid uuid;
  v_rec record;
  v_target_member record;
  v_moved_classes integer := 0;
  v_merged_classes integer := 0;
  v_promoted_classes integer := 0;
begin
  if v_target_uid is null then
    raise exception 'A current session is required to receive migrated data';
  end if;

  select count(*) into v_fails
  from public.rate_limits rl
  where rl.user_id = v_target_uid
    and rl.action = 'recover_access'
    and rl.failed = true
    and rl.created_at > now() - interval '1 hour';

  if v_fails >= 5 then
    return jsonb_build_object('status', 'throttled', 'message', 'Too many tries — try again later');
  end if;

  if char_length(v_norm_code) <> 12 then
    insert into public.rate_limits (user_id, action, failed) values (v_target_uid, 'recover_access', true);
    return jsonb_build_object('status', 'invalid', 'message', 'Recovery code must be 12 characters');
  end if;

  v_hash := encode(extensions.digest(v_norm_code, 'sha256'), 'hex');

  select rc.* into v_code_row
  from public.recovery_codes rc
  where rc.used_at is null
    and rc.code_hash = v_hash
  for update;

  if not found or not public.constant_time_eq(v_code_row.code_hash, v_hash) then
    insert into public.rate_limits (user_id, action, failed) values (v_target_uid, 'recover_access', true);
    return jsonb_build_object('status', 'invalid', 'message', 'Recovery code is invalid or already used');
  end if;

  v_old_uid := v_code_row.user_id;

  if v_old_uid = v_target_uid then
    return jsonb_build_object('status', 'same_user', 'message', 'This device already has access to that account');
  end if;

  for v_rec in
    select * from public.class_members where user_id = v_old_uid order by joined_at
  loop
    select * into v_target_member
    from public.class_members
    where class_id = v_rec.class_id and user_id = v_target_uid;

    if not found then
      update public.class_members set user_id = v_target_uid where id = v_rec.id;
      v_moved_classes := v_moved_classes + 1;
    else
      if v_rec.role = 'creator' and v_target_member.role <> 'creator' then
        update public.class_members set role = 'creator' where id = v_target_member.id;
        v_promoted_classes := v_promoted_classes + 1;
      end if;
      delete from public.class_members where id = v_rec.id;
      v_merged_classes := v_merged_classes + 1;
    end if;
  end loop;

  insert into public.assignment_done (assignment_id, user_id, done_at)
  select ad.assignment_id, v_target_uid, ad.done_at
  from public.assignment_done ad
  where ad.user_id = v_old_uid
  on conflict (assignment_id, user_id) do nothing;
  delete from public.assignment_done where user_id = v_old_uid;

  insert into public.quiz_attempts (quiz_id, user_id, score, total, public_score, created_at)
  select qa.quiz_id, v_target_uid, qa.score, qa.total, qa.public_score, qa.created_at
  from public.quiz_attempts qa
  where qa.user_id = v_old_uid
  on conflict (quiz_id, user_id) do nothing;
  delete from public.quiz_attempts where user_id = v_old_uid;

  perform set_config('classpulse.in_recovery', 'on', true);
  update public.group_tasks set created_by = v_target_uid where created_by = v_old_uid;
  update public.class_doubts set author_id = v_target_uid where author_id = v_old_uid;
  insert into public.doubt_me_too (doubt_id, class_id, user_id, created_at)
  select m.doubt_id, m.class_id, v_target_uid, m.created_at
  from public.doubt_me_too m
  where m.user_id = v_old_uid
  on conflict (doubt_id, user_id) do nothing;
  delete from public.doubt_me_too where user_id = v_old_uid;
  update public.doubt_answers set author_id = v_target_uid where author_id = v_old_uid;
  perform set_config('classpulse.in_recovery', 'off', true);

  update public.classes set created_by = v_target_uid where created_by = v_old_uid;
  update public.timetable_periods set edited_by = v_target_uid where edited_by = v_old_uid;
  update public.day_overrides set edited_by = v_target_uid where edited_by = v_old_uid;
  update public.assignments set created_by = v_target_uid where created_by = v_old_uid;
  update public.notices set created_by = v_target_uid where created_by = v_old_uid;
  update public.note_files set uploaded_by = v_target_uid where uploaded_by = v_old_uid;
  update public.events set created_by = v_target_uid where created_by = v_old_uid;
  update public.quizzes set created_by = v_target_uid where created_by = v_old_uid;
  update public.demo_flags set owner_user_id = v_target_uid where owner_user_id = v_old_uid;

  delete from public.join_requests where user_id = v_old_uid;
  delete from public.rate_limits where user_id = v_old_uid;
  update public.feedback set user_id = v_target_uid where user_id = v_old_uid;
  update public.content_flags set reported_by = v_target_uid where reported_by = v_old_uid;
  update public.change_log set changed_by = v_target_uid where changed_by = v_old_uid;
  update public.recovery_codes set user_id = v_target_uid where user_id = v_old_uid;

  update public.recovery_codes set used_at = now() where id = v_code_row.id;

  insert into public.change_log (class_id, table_name, row_id, changed_by, change)
  values (
    null,
    'recovery_codes',
    v_code_row.id,
    v_target_uid,
    jsonb_build_object(
      'action', 'recover_access_migrate',
      'moved_classes', v_moved_classes,
      'merged_classes', v_merged_classes,
      'promoted_classes', v_promoted_classes
    )
  );

  insert into public.orphans (user_id, marked_at)
  values (v_old_uid, now())
  on conflict (user_id) do update set marked_at = now();

  return jsonb_build_object(
    'status', 'recovered',
    'moved_classes', v_moved_classes,
    'merged_classes', v_merged_classes,
    'promoted_classes', v_promoted_classes
  );
end;
$$;

revoke all on function public.recover_access(text) from public;
grant execute on function public.recover_access(text) to authenticated;

drop policy if exists backup_reader_select_group_tasks on public.group_tasks;
create policy backup_reader_select_group_tasks on public.group_tasks for select to backup_reader using (true);

drop policy if exists backup_reader_select_class_doubts on public.class_doubts;
create policy backup_reader_select_class_doubts on public.class_doubts for select to backup_reader using (true);

drop policy if exists backup_reader_select_doubt_me_too on public.doubt_me_too;
create policy backup_reader_select_doubt_me_too on public.doubt_me_too for select to backup_reader using (true);

drop policy if exists backup_reader_select_doubt_answers on public.doubt_answers;
create policy backup_reader_select_doubt_answers on public.doubt_answers for select to backup_reader using (true);

revoke execute on function public.enforce_doubt_answer_integrity() from public, anon, authenticated;
revoke execute on function public.enforce_class_doubt_insert() from public, anon, authenticated;
revoke execute on function public.enforce_class_doubt_update() from public, anon, authenticated;
revoke execute on function public.enforce_group_task_integrity() from public, anon, authenticated;
revoke execute on function public.enforce_doubt_me_too_integrity() from public, anon, authenticated;
