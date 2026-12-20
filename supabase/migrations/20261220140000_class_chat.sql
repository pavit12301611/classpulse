-- ClassPulse Migration: Class Group Chat (channels, replies, reactions, pins)
-- Reuses existing RLS helpers (is_class_member, is_class_creator_or_teacher, is_class_writable, is_school_safe_text).
-- Strictly prevents author/moderator spoofing via column-level INSERT grants + BEFORE trigger.

alter table public.rate_limits
  drop constraint if exists rate_limits_action_check;

alter table public.rate_limits
  add constraint rate_limits_action_check
  check (action in ('join_class', 'recover_access', 'ai_quiz', 'post_doubt', 'post_doubt_answer', 'post_group_task', 'post_chat_message'));

create table if not exists public.class_messages (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default 'Classmate',
  author_emoji text not null default '🎓',
  author_is_mod boolean not null default false,
  channel text not null default 'general' check (channel in ('general', 'study', 'doubts', 'exam_prep')),
  reply_to_id uuid references public.class_messages(id) on delete set null,
  body text not null check (char_length(trim(body)) between 1 and 1000),
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_class_messages_class_created
  on public.class_messages (class_id, created_at desc);

create table if not exists public.class_message_reactions (
  message_id uuid not null references public.class_messages(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('👍', '❤️', '🙏', '💡', '✅', '🎉')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create index if not exists idx_class_message_reactions_class
  on public.class_message_reactions (class_id, message_id);

alter table public.class_messages enable row level security;
alter table public.class_message_reactions enable row level security;

revoke all on table public.class_messages from public, anon;
revoke insert, update on table public.class_messages from authenticated;
grant select, delete on table public.class_messages to authenticated;
grant insert (class_id, channel, reply_to_id, body) on table public.class_messages to authenticated;
grant update (pinned) on table public.class_messages to authenticated;

revoke all on table public.class_message_reactions from public, anon;
grant select, insert, delete on table public.class_message_reactions to authenticated;

-- RLS policies: class_messages
drop policy if exists class_messages_select on public.class_messages;
create policy class_messages_select on public.class_messages
  for select to authenticated
  using (public.is_class_member(class_id));

drop policy if exists class_messages_insert on public.class_messages;
create policy class_messages_insert on public.class_messages
  for insert to authenticated
  with check (
    public.is_class_member(class_id)
    and public.is_class_writable(class_id)
  );

drop policy if exists class_messages_update_pin on public.class_messages;
create policy class_messages_update_pin on public.class_messages
  for update to authenticated
  using (
    public.is_class_creator_or_teacher(class_id)
    and public.is_class_writable(class_id)
  )
  with check (
    public.is_class_creator_or_teacher(class_id)
    and public.is_class_writable(class_id)
  );

drop policy if exists class_messages_delete on public.class_messages;
create policy class_messages_delete on public.class_messages
  for delete to authenticated
  using (
    public.is_class_writable(class_id)
    and (
      (author_id = (select auth.uid()) and public.is_class_member(class_id))
      or public.is_class_creator_or_teacher(class_id)
    )
  );

drop policy if exists backup_reader_select_class_messages on public.class_messages;
create policy backup_reader_select_class_messages on public.class_messages
  for select to backup_reader using (true);

-- RLS policies: class_message_reactions
drop policy if exists class_message_reactions_select on public.class_message_reactions;
create policy class_message_reactions_select on public.class_message_reactions
  for select to authenticated
  using (public.is_class_member(class_id));

drop policy if exists class_message_reactions_insert on public.class_message_reactions;
create policy class_message_reactions_insert on public.class_message_reactions
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_class_member(class_id)
    and public.is_class_writable(class_id)
  );

drop policy if exists class_message_reactions_delete on public.class_message_reactions;
create policy class_message_reactions_delete on public.class_message_reactions
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    and public.is_class_writable(class_id)
  );

drop policy if exists backup_reader_select_class_message_reactions on public.class_message_reactions;
create policy backup_reader_select_class_message_reactions on public.class_message_reactions
  for select to backup_reader using (true);

-- Integrity trigger: derive author metadata from class_members, verify reply_to class match, safety & rate limit
create or replace function public.enforce_class_message_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_role text;
  v_name text;
  v_emoji text;
  v_reply_class uuid;
  v_recent integer;
begin
  if tg_op = 'UPDATE' then
    if current_setting('classpulse.in_recovery', true) = 'on'
       and new.id = old.id
       and new.class_id = old.class_id
       and new.body = old.body
       and new.channel = old.channel
       and new.pinned = old.pinned
       and new.author_name = old.author_name
       and new.author_emoji = old.author_emoji
       and new.author_is_mod = old.author_is_mod then
      return new;
    end if;
    if new.class_id <> old.class_id
       or new.author_id <> old.author_id
       or new.author_name <> old.author_name
       or new.author_emoji <> old.author_emoji
       or new.author_is_mod <> old.author_is_mod
       or new.channel <> old.channel
       or new.reply_to_id is distinct from old.reply_to_id
       or new.body <> old.body
       or new.created_at <> old.created_at then
      raise exception 'Only pin status of a chat message can be updated';
    end if;
    if not public.is_class_creator_or_teacher(old.class_id) then
      raise exception 'Only class teachers or creators can pin messages';
    end if;
    return new;
  end if;

  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select cm.role, cm.display_name, cm.avatar_emoji
    into v_role, v_name, v_emoji
  from public.class_members cm
  where cm.class_id = new.class_id and cm.user_id = v_uid;

  if v_role is null then
    raise exception 'You must be a member of this class to chat';
  end if;

  if not public.is_class_writable(new.class_id) then
    raise exception 'This class is read-only or archived';
  end if;

  new.body := trim(coalesce(new.body, ''));
  if char_length(new.body) < 1 or char_length(new.body) > 1000 then
    raise exception 'Message must be between 1 and 1000 characters';
  end if;

  if not public.is_school_safe_text(new.body) then
    raise exception 'Please keep class chat kind and school-safe.';
  end if;

  if new.reply_to_id is not null then
    select m.class_id into v_reply_class
    from public.class_messages m
    where m.id = new.reply_to_id;
    if v_reply_class is distinct from new.class_id then
      new.reply_to_id := null;
    end if;
  end if;

  select count(*) into v_recent
  from public.rate_limits rl
  where rl.user_id = v_uid
    and rl.action = 'post_chat_message'
    and rl.created_at > now() - interval '10 minutes';

  if v_recent >= 25 then
    raise exception 'Slow down — take a quick breath before sending more messages.';
  end if;

  insert into public.rate_limits (user_id, action, failed) values (v_uid, 'post_chat_message', false);

  new.author_id := v_uid;
  new.author_name := left(coalesce(nullif(trim(v_name), ''), 'Classmate'), 50);
  new.author_emoji := left(coalesce(nullif(trim(v_emoji), ''), '🎓'), 12);
  new.author_is_mod := (v_role in ('creator', 'teacher'));
  new.pinned := false;
  return new;
end;
$$;

drop trigger if exists trg_enforce_class_message_integrity on public.class_messages;
create trigger trg_enforce_class_message_integrity
  before insert or update on public.class_messages
  for each row execute function public.enforce_class_message_integrity();

create or replace function public.enforce_chat_reaction_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_msg_class uuid;
begin
  select m.class_id into v_msg_class
  from public.class_messages m
  where m.id = new.message_id;

  if v_msg_class is null then
    raise exception 'Message no longer exists';
  end if;

  new.class_id := v_msg_class;
  new.user_id := (select auth.uid());

  if new.user_id is null or not public.is_class_member(v_msg_class) then
    raise exception 'You must be a member of this class to react';
  end if;
  if not public.is_class_writable(v_msg_class) then
    raise exception 'This class is read-only or archived';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_chat_reaction_integrity on public.class_message_reactions;
create trigger trg_enforce_chat_reaction_integrity
  before insert on public.class_message_reactions
  for each row execute function public.enforce_chat_reaction_integrity();

-- Enable realtime for class_messages & class_message_reactions
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'class_messages'
  ) then
    alter publication supabase_realtime add table public.class_messages;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'class_message_reactions'
  ) then
    alter publication supabase_realtime add table public.class_message_reactions;
  end if;
end $$;

-- Update recover_access() to also migrate class_messages & class_message_reactions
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

  -- Narrow recovery-scoped trigger allowance (reset immediately after)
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
  update public.class_messages set author_id = v_target_uid where author_id = v_old_uid;
  insert into public.class_message_reactions (message_id, class_id, user_id, emoji, created_at)
  select r.message_id, r.class_id, v_target_uid, r.emoji, r.created_at
  from public.class_message_reactions r
  where r.user_id = v_old_uid
  on conflict (message_id, user_id, emoji) do nothing;
  delete from public.class_message_reactions where user_id = v_old_uid;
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
