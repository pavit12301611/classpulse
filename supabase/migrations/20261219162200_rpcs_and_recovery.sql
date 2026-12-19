-- ClassPulse Migration 0003: Audited SECURITY DEFINER RPCs & recovery migration
-- Every RPC uses fixed search_path, explicit input validation, internal authz checks,
-- minimal surface, and explicit REVOKE/GRANT EXECUTE.

-- 1. Health check ping() — returns only DB time, callable unauthenticated for /api/healthz
create or replace function public.ping()
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select now();
$$;

revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;

-- 2. Server time helper (alias kept explicit for client sync)
create or replace function public.server_now()
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select now();
$$;

revoke all on function public.server_now() from public;
grant execute on function public.server_now() to anon, authenticated;

-- 3. Internal unambiguous code generator (excludes 0, O, 1, I)
create or replace function public.generate_unambiguous_code(p_len integer)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_out text := '';
  v_i integer;
begin
  if p_len < 4 or p_len > 32 then
    raise exception 'Invalid code length';
  end if;
  v_bytes := extensions.gen_random_bytes(p_len);
  for v_i in 0..(p_len - 1) loop
    v_out := v_out || substr(v_alphabet, (get_byte(v_bytes, v_i) % length(v_alphabet)) + 1, 1);
  end loop;
  return v_out;
end;
$$;

revoke all on function public.generate_unambiguous_code(integer) from public, anon, authenticated;

-- 4. Constant-time string comparison (prevents timing oracle on code hashes)
create or replace function public.constant_time_eq(p_a text, p_b text)
returns boolean
language plpgsql
immutable
security definer
set search_path = public
as $$
declare
  v_diff integer := 0;
  v_i integer;
begin
  if p_a is null or p_b is null or length(p_a) <> length(p_b) then
    return false;
  end if;
  for v_i in 1..length(p_a) loop
    v_diff := v_diff | (ascii(substr(p_a, v_i, 1)) # ascii(substr(p_b, v_i, 1)));
  end loop;
  return v_diff = 0;
end;
$$;

revoke all on function public.constant_time_eq(text, text) from public, anon, authenticated;

-- 5. create_class
create or replace function public.create_class(
  p_name text,
  p_display_name text,
  p_avatar_emoji text default '📚',
  p_join_approval boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := (select auth.uid());
  v_class_id uuid;
  v_code text;
  v_tries integer := 0;
begin
  if v_uid is null then
    raise exception 'Sign in required';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 80 then
    raise exception 'Class name must be 1 to 80 characters';
  end if;
  if char_length(btrim(coalesce(p_display_name, ''))) not between 1 and 40 then
    raise exception 'Nickname must be 1 to 40 characters';
  end if;
  if char_length(btrim(coalesce(p_avatar_emoji, ''))) not between 1 and 16 then
    raise exception 'Choose an avatar emoji';
  end if;

  loop
    v_tries := v_tries + 1;
    v_code := public.generate_unambiguous_code(6);
    begin
      insert into public.classes (code, name, join_approval, created_by)
      values (v_code, btrim(p_name), coalesce(p_join_approval, false), v_uid)
      returning id into v_class_id;
      exit;
    exception when unique_violation then
      if v_tries >= 10 then
        raise exception 'Could not allocate class code, please retry';
      end if;
    end;
  end loop;

  insert into public.class_members (class_id, user_id, display_name, avatar_emoji, role)
  values (v_class_id, v_uid, btrim(p_display_name), btrim(p_avatar_emoji), 'creator');

  insert into public.change_log (class_id, table_name, row_id, changed_by, change)
  values (v_class_id, 'classes', v_class_id, v_uid, jsonb_build_object('action', 'create_class'));

  return jsonb_build_object('class_id', v_class_id, 'code', v_code, 'name', btrim(p_name));
end;
$$;

revoke all on function public.create_class(text, text, text, boolean) from public;
grant execute on function public.create_class(text, text, text, boolean) to authenticated;

-- 6. get_class_join_code (creator-only; code column is revoked from direct SELECT)
create or replace function public.get_class_join_code(p_class_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  if not public.is_class_creator(p_class_id) then
    raise exception 'Only the class creator can view the join code';
  end if;
  select c.code into v_code from public.classes c where c.id = p_class_id;
  return v_code;
end;
$$;

revoke all on function public.get_class_join_code(uuid) from public;
grant execute on function public.get_class_join_code(uuid) to authenticated;

-- 7. join_class (throttled: 10 failed attempts/hour/user — first-line deterrence)
create or replace function public.join_class(
  p_code text,
  p_display_name text,
  p_avatar_emoji text default '🎓'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_norm_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_fails integer;
  v_class record;
  v_existing_member record;
  v_name text := btrim(coalesce(p_display_name, ''));
  v_emoji text := btrim(coalesce(p_avatar_emoji, '🎓'));
begin
  if v_uid is null then
    raise exception 'Sign in required';
  end if;

  select count(*) into v_fails
  from public.rate_limits rl
  where rl.user_id = v_uid
    and rl.action = 'join_class'
    and rl.failed = true
    and rl.created_at > now() - interval '1 hour';

  if v_fails >= 10 then
    return jsonb_build_object('status', 'throttled', 'message', 'Too many attempts — try again later');
  end if;

  if char_length(v_norm_code) <> 6 then
    insert into public.rate_limits (user_id, action, failed) values (v_uid, 'join_class', true);
    return jsonb_build_object('status', 'invalid_code', 'message', 'Class code must be 6 characters');
  end if;

  select c.id, c.name, c.join_approval, c.archived_at,
         coalesce(df.is_showcase, false) as is_showcase
    into v_class
  from public.classes c
  left join public.demo_flags df on df.class_id = c.id
  where c.code = v_norm_code;

  if not found or v_class.is_showcase then
    insert into public.rate_limits (user_id, action, failed) values (v_uid, 'join_class', true);
    return jsonb_build_object('status', 'not_found', 'message', 'No active class matches that code');
  end if;

  if v_class.archived_at is not null then
    return jsonb_build_object('status', 'archived', 'message', 'This class is archived and read-only');
  end if;

  select * into v_existing_member
  from public.class_members cm
  where cm.class_id = v_class.id and cm.user_id = v_uid;

  if found then
    return jsonb_build_object('status', 'already_member', 'class_id', v_class.id, 'class_name', v_class.name);
  end if;

  if char_length(v_name) not between 1 and 40 then
    return jsonb_build_object('status', 'invalid_name', 'message', 'Nickname must be 1 to 40 characters');
  end if;

  if exists (
    select 1 from public.class_members cm
    where cm.class_id = v_class.id and lower(btrim(cm.display_name)) = lower(v_name)
  ) then
    return jsonb_build_object('status', 'name_taken', 'message', 'That nickname is already in this class — is that you? Recover access or pick a variant');
  end if;

  if v_class.join_approval then
    insert into public.join_requests (class_id, user_id, display_name, avatar_emoji, status)
    values (v_class.id, v_uid, v_name, v_emoji, 'pending')
    on conflict (class_id, user_id) do update
      set display_name = excluded.display_name,
          avatar_emoji = excluded.avatar_emoji,
          status = 'pending';

    return jsonb_build_object('status', 'pending', 'class_id', v_class.id, 'class_name', v_class.name);
  end if;

  insert into public.class_members (class_id, user_id, display_name, avatar_emoji, role)
  values (v_class.id, v_uid, v_name, v_emoji, 'member');

  return jsonb_build_object('status', 'joined', 'class_id', v_class.id, 'class_name', v_class.name);
end;
$$;

revoke all on function public.join_class(text, text, text) from public;
grant execute on function public.join_class(text, text, text) to authenticated;

-- 8. approve_join_request (creator-only atomic transaction)
create or replace function public.approve_join_request(p_request_id uuid, p_approve boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req record;
begin
  select * into v_req from public.join_requests where id = p_request_id for update;
  if not found then
    raise exception 'Join request not found';
  end if;
  if not public.is_class_creator(v_req.class_id) then
    raise exception 'Only the class creator can review join requests';
  end if;
  if v_req.status <> 'pending' then
    return jsonb_build_object('status', v_req.status);
  end if;

  if p_approve then
    insert into public.class_members (class_id, user_id, display_name, avatar_emoji, role)
    values (v_req.class_id, v_req.user_id, v_req.display_name, v_req.avatar_emoji, 'member')
    on conflict (class_id, user_id) do nothing;

    update public.join_requests set status = 'approved' where id = p_request_id;
    return jsonb_build_object('status', 'approved');
  else
    update public.join_requests set status = 'rejected' where id = p_request_id;
    return jsonb_build_object('status', 'rejected');
  end if;
end;
$$;

revoke all on function public.approve_join_request(uuid, boolean) from public;
grant execute on function public.approve_join_request(uuid, boolean) to authenticated;

-- 9. rotate_class_code (creator-only)
create or replace function public.rotate_class_code(p_class_id uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text;
  v_tries integer := 0;
begin
  if not public.is_class_creator(p_class_id) or public.is_showcase_class(p_class_id) then
    raise exception 'Only the class creator can rotate the code';
  end if;

  loop
    v_tries := v_tries + 1;
    v_code := public.generate_unambiguous_code(6);
    begin
      update public.classes set code = v_code where id = p_class_id;
      exit;
    exception when unique_violation then
      if v_tries >= 10 then
        raise exception 'Could not rotate code, please retry';
      end if;
    end;
  end loop;

  insert into public.change_log (class_id, table_name, row_id, changed_by, change)
  values (p_class_id, 'classes', p_class_id, (select auth.uid()), jsonb_build_object('action', 'rotate_code'));

  return v_code;
end;
$$;

revoke all on function public.rotate_class_code(uuid) from public;
grant execute on function public.rotate_class_code(uuid) to authenticated;

-- 10. transfer_creator (creator-only)
create or replace function public.transfer_creator(p_class_id uuid, p_new_creator_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if not public.is_class_creator(p_class_id) or public.is_showcase_class(p_class_id) then
    raise exception 'Only the class creator can transfer ownership';
  end if;
  if p_new_creator_user_id = v_uid then
    return;
  end if;
  if not exists (
    select 1 from public.class_members where class_id = p_class_id and user_id = p_new_creator_user_id
  ) then
    raise exception 'Target user must already be a class member';
  end if;

  update public.class_members set role = 'teacher' where class_id = p_class_id and user_id = v_uid;
  update public.class_members set role = 'creator' where class_id = p_class_id and user_id = p_new_creator_user_id;

  insert into public.change_log (class_id, table_name, row_id, changed_by, change)
  values (p_class_id, 'class_members', p_class_id, v_uid, jsonb_build_object('action', 'transfer_creator'));
end;
$$;

revoke all on function public.transfer_creator(uuid, uuid) from public;
grant execute on function public.transfer_creator(uuid, uuid) to authenticated;

-- 11. flag_content (members request timetable corrections or flag notices/notes)
create or replace function public.flag_content(
  p_target_table text,
  p_target_id uuid,
  p_reason text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_class_id uuid;
  v_flag_id uuid;
begin
  if v_uid is null then
    raise exception 'Sign in required';
  end if;
  if p_target_table not in ('timetable_periods', 'day_overrides', 'notices', 'note_files', 'assignments', 'events') then
    raise exception 'Invalid target table';
  end if;

  execute format('select class_id from public.%I where id = $1', p_target_table)
    into v_class_id using p_target_id;

  if v_class_id is null or not public.is_class_member(v_class_id) then
    raise exception 'Item not found or access denied';
  end if;

  insert into public.content_flags (class_id, target_table, target_id, reported_by, reason)
  values (v_class_id, p_target_table, p_target_id, v_uid, left(coalesce(p_reason, ''), 500))
  returning id into v_flag_id;

  if p_target_table in ('timetable_periods', 'notices', 'note_files') then
    execute format('update public.%I set flagged = true where id = $1', p_target_table)
      using p_target_id;
  end if;

  return v_flag_id;
end;
$$;

revoke all on function public.flag_content(text, uuid, text) from public;
grant execute on function public.flag_content(text, uuid, text) to authenticated;

-- 12. create_recovery_code (generates 12-char one-time code, stores SHA-256 hash, returns plaintext ONCE)
create or replace function public.create_recovery_code()
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text;
  v_hash text;
begin
  if v_uid is null then
    raise exception 'Sign in required';
  end if;

  v_code := public.generate_unambiguous_code(12);
  v_hash := encode(extensions.digest(v_code, 'sha256'), 'hex');

  insert into public.recovery_codes (user_id, code_hash)
  values (v_uid, v_hash);

  return v_code;
end;
$$;

revoke all on function public.create_recovery_code() from public;
grant execute on function public.create_recovery_code() to authenticated;

-- 13. recover_access(p_code) — MIGRATE-TO-NEW-USER in ONE transaction
-- NEVER returns a session, NEVER handles tokens.
-- Explicit FK cleanup rules cover EVERY table referencing auth.users.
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

  -- Throttle: 5 failed attempts / hour / user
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

  -- Find matching unused code using constant-time compare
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

  -- Step 2: Reattach class_members with explicit collision & role-transfer rules
  for v_rec in
    select * from public.class_members where user_id = v_old_uid order by joined_at
  loop
    select * into v_target_member
    from public.class_members
    where class_id = v_rec.class_id and user_id = v_target_uid;

    if not found then
      update public.class_members
      set user_id = v_target_uid
      where id = v_rec.id;
      v_moved_classes := v_moved_classes + 1;
    else
      -- Collision: promote target if old was creator and target was member/teacher
      if v_rec.role = 'creator' and v_target_member.role <> 'creator' then
        update public.class_members set role = 'creator' where id = v_target_member.id;
        v_promoted_classes := v_promoted_classes + 1;
      end if;
      delete from public.class_members where id = v_rec.id;
      v_merged_classes := v_merged_classes + 1;
    end if;
  end loop;

  -- Step 3: Reattach personal rows (assignment_done, quiz_attempts) with ON CONFLICT DO NOTHING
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

  -- Step 4: Reassign ownership references across all content tables
  update public.classes set created_by = v_target_uid where created_by = v_old_uid;
  update public.timetable_periods set edited_by = v_target_uid where edited_by = v_old_uid;
  update public.day_overrides set edited_by = v_target_uid where edited_by = v_old_uid;
  update public.assignments set created_by = v_target_uid where created_by = v_old_uid;
  update public.notices set created_by = v_target_uid where created_by = v_old_uid;
  update public.note_files set uploaded_by = v_target_uid where uploaded_by = v_old_uid;
  update public.events set created_by = v_target_uid where created_by = v_old_uid;
  update public.quizzes set created_by = v_target_uid where created_by = v_old_uid;
  update public.demo_flags set owner_user_id = v_target_uid where owner_user_id = v_old_uid;

  -- Step 5: Mark remaining FK tables per RECOVERY SPEC
  delete from public.join_requests where user_id = v_old_uid;
  delete from public.rate_limits where user_id = v_old_uid;
  update public.feedback set user_id = v_target_uid where user_id = v_old_uid;
  update public.content_flags set reported_by = v_target_uid where reported_by = v_old_uid;
  update public.change_log set changed_by = v_target_uid where changed_by = v_old_uid;
  update public.recovery_codes set user_id = v_target_uid where user_id = v_old_uid;

  -- Mark code as used & write audit entry (no sensitive values!)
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

  -- Step 6: Mark old auth user orphaned (Edge Function deletes after 7d + zero-ref check)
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

-- 14. clone_demo_class — creates a personal 24h sandbox copy of the read-only showcase
create or replace function public.clone_demo_class(
  p_display_name text default 'Explorer',
  p_avatar_emoji text default '✨'
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := (select auth.uid());
  v_showcase_id uuid;
  v_new_class_id uuid;
  v_code text;
  v_tries integer := 0;
begin
  if v_uid is null then
    raise exception 'Sign in required';
  end if;

  select df.class_id into v_showcase_id
  from public.demo_flags df
  where df.is_showcase = true
  limit 1;

  if v_showcase_id is null then
    raise exception 'Showcase class is not seeded yet';
  end if;

  loop
    v_tries := v_tries + 1;
    v_code := public.generate_unambiguous_code(6);
    begin
      insert into public.classes (code, name, join_approval, created_by)
      values (v_code, '10-DEMO (Your Sandbox)', false, v_uid)
      returning id into v_new_class_id;
      exit;
    exception when unique_violation then
      if v_tries >= 10 then
        raise exception 'Could not allocate sandbox code';
      end if;
    end;
  end loop;

  insert into public.demo_flags (class_id, is_demo, is_showcase, owner_user_id)
  values (v_new_class_id, true, false, v_uid);

  insert into public.class_members (class_id, user_id, display_name, avatar_emoji, role)
  values (v_new_class_id, v_uid, btrim(coalesce(nullif(p_display_name, ''), 'Explorer')), btrim(coalesce(nullif(p_avatar_emoji, ''), '✨')), 'creator');

  insert into public.timetable_periods (class_id, weekday, start_time, end_time, subject, teacher, room, edited_by)
  select v_new_class_id, weekday, start_time, end_time, subject, teacher, room, v_uid
  from public.timetable_periods
  where class_id = v_showcase_id;

  insert into public.day_overrides (class_id, date, kind, period_index, subject, teacher, room, edited_by)
  select v_new_class_id, date, kind, period_index, subject, teacher, room, v_uid
  from public.day_overrides
  where class_id = v_showcase_id;

  insert into public.assignments (class_id, created_by, subject, title, details, due_at)
  select v_new_class_id, v_uid, subject, title, details, due_at
  from public.assignments
  where class_id = v_showcase_id;

  insert into public.notices (class_id, created_by, title, body, pinned, link_url)
  select v_new_class_id, v_uid, title, body, pinned, link_url
  from public.notices
  where class_id = v_showcase_id;

  insert into public.events (class_id, created_by, kind, title, details, occurs_on, remind_on, link_url)
  select v_new_class_id, v_uid, kind, title, details, occurs_on, remind_on, link_url
  from public.events
  where class_id = v_showcase_id;

  return jsonb_build_object('class_id', v_new_class_id, 'code', v_code, 'is_demo', true);
end;
$$;

revoke all on function public.clone_demo_class(text, text) from public;
grant execute on function public.clone_demo_class(text, text) to authenticated;

-- 15. archive_and_clone_session (creator-only April school-year rollover)
create or replace function public.archive_and_clone_session(
  p_class_id uuid,
  p_new_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := (select auth.uid());
  v_old_name text;
  v_member record;
  v_new_class_id uuid;
  v_code text;
  v_tries integer := 0;
begin
  if not public.is_class_creator(p_class_id) or public.is_showcase_class(p_class_id) then
    raise exception 'Only the class creator can archive this class';
  end if;

  select name into v_old_name from public.classes where id = p_class_id;
  update public.classes set archived_at = now() where id = p_class_id;

  insert into public.change_log (class_id, table_name, row_id, changed_by, change)
  values (p_class_id, 'classes', p_class_id, v_uid, jsonb_build_object('action', 'archive_class'));

  if p_new_name is null or char_length(btrim(p_new_name)) = 0 then
    return jsonb_build_object('archived_class_id', p_class_id, 'new_class_id', null);
  end if;

  select display_name, avatar_emoji into v_member
  from public.class_members
  where class_id = p_class_id and user_id = v_uid;

  loop
    v_tries := v_tries + 1;
    v_code := public.generate_unambiguous_code(6);
    begin
      insert into public.classes (code, name, join_approval, created_by)
      values (v_code, btrim(p_new_name), false, v_uid)
      returning id into v_new_class_id;
      exit;
    exception when unique_violation then
      if v_tries >= 10 then
        raise exception 'Could not allocate code for new session';
      end if;
    end;
  end loop;

  insert into public.class_members (class_id, user_id, display_name, avatar_emoji, role)
  values (v_new_class_id, v_uid, v_member.display_name, v_member.avatar_emoji, 'creator');

  insert into public.timetable_periods (class_id, weekday, start_time, end_time, subject, teacher, room, edited_by)
  select v_new_class_id, weekday, start_time, end_time, subject, teacher, room, v_uid
  from public.timetable_periods
  where class_id = p_class_id;

  return jsonb_build_object('archived_class_id', p_class_id, 'new_class_id', v_new_class_id, 'code', v_code);
end;
$$;

revoke all on function public.archive_and_clone_session(uuid, text) from public;
grant execute on function public.archive_and_clone_session(uuid, text) to authenticated;

-- 16. cleanup_expired_sandboxes (server-side only, advisory-locked, production-gated)
create or replace function public.cleanup_expired_sandboxes()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_prod boolean := false;
  v_deleted integer := 0;
begin
  -- Refuse to run outside explicitly flagged production environment
  select coalesce((value->>'is_production')::boolean, false)
    into v_is_prod
  from public.app_config
  where key = 'environment';

  if not v_is_prod then
    raise notice 'Skipping sandbox cleanup: app_config.environment.is_production is false';
    return 0;
  end if;

  if not pg_try_advisory_xact_lock(hashtext('classpulse_cleanup_expired_sandboxes')) then
    return 0;
  end if;

  with deleted as (
    delete from public.classes c
    using public.demo_flags df
    where df.class_id = c.id
      and df.is_demo = true
      and df.is_showcase = false
      and df.created_at < now() - interval '24 hours'
    returning c.id
  )
  select count(*) into v_deleted from deleted;

  -- Retention table: feedback rows older than 90 days
  delete from public.feedback where created_at < now() - interval '90 days';
  -- Stale rate-limit rows older than 24 hours
  delete from public.rate_limits where created_at < now() - interval '24 hours';

  return v_deleted;
end;
$$;

revoke all on function public.cleanup_expired_sandboxes() from public, anon, authenticated;
