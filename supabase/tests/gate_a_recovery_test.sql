-- Phase 0 Gate (a): Recovery Migration Prototype + Fixtures + FK-Coverage Test
-- Runs inside a single transaction and rolls back cleanly at the end (leaves zero test rows).
-- Tests:
--   1. FK-coverage: every public FK referencing auth.users has an explicit rule.
--   2. Recovery code creation: 12-char unambiguous code, stored hashed (not plaintext).
--   3. Collision fixture: target already member of class A (old=member) and class B (old=creator).
--   4. Role-transfer fixture: target promoted to creator in class B; no duplicate memberships.
--   5. Personal-row conflict fixture: assignment_done & quiz_attempts merge without duplicates.
--   6. Ownership reassignment across all content tables + remaining FK rules.
--   7. Zero dangling references to old_uid (except public.orphans, deleted first by Edge Function).
--   8. Single-use enforcement: reusing the same code fails cleanly.
--   9. Throttle enforcement: 5 failed attempts -> 'throttled'.

begin;

do $$
declare
  v_old_uid uuid := '11111111-1111-4111-8111-111111111111';
  v_target_uid uuid := '22222222-2222-4222-8222-222222222222';
  v_other_uid uuid := '33333333-3333-4333-8333-333333333333';
  v_class_a uuid;
  v_class_b uuid;
  v_class_c uuid;
  v_asgn_shared uuid;
  v_asgn_old uuid;
  v_quiz_b uuid;
  v_notice_b uuid;
  v_code text;
  v_res jsonb;
  v_uncovered text[];
  v_dangling_count integer := 0;
  v_tmp integer;
  v_role text;
  v_fk record;
  v_covered text[] := array[
    'assignment_done.user_id',
    'assignments.created_by',
    'change_log.changed_by',
    'class_members.user_id',
    'classes.created_by',
    'content_flags.reported_by',
    'day_overrides.edited_by',
    'demo_flags.owner_user_id',
    'events.created_by',
    'feedback.user_id',
    'join_requests.user_id',
    'note_files.uploaded_by',
    'notices.created_by',
    'orphans.user_id',
    'quiz_attempts.user_id',
    'quizzes.created_by',
    'rate_limits.user_id',
    'recovery_codes.user_id',
    'timetable_periods.edited_by'
  ];
begin
  -- Test 1: FK-coverage check
  select array_agg(cl.relname || '.' || att.attname order by cl.relname, att.attname)
    into v_uncovered
  from pg_constraint con
  join pg_class cl on cl.oid = con.conrelid
  join pg_namespace ns on ns.oid = cl.relnamespace
  join pg_attribute att on att.attrelid = con.conrelid and att.attnum = con.conkey[1]
  where con.contype = 'f'
    and con.confrelid = 'auth.users'::regclass
    and ns.nspname = 'public'
    and not ((cl.relname || '.' || att.attname) = any(v_covered));

  if v_uncovered is not null and array_length(v_uncovered, 1) > 0 then
    raise exception 'GATE_A_FAIL: Uncovered auth.users FKs: %', v_uncovered;
  end if;

  -- Seed 3 synthetic anonymous users
  insert into auth.users (id, instance_id, aud, role, is_anonymous, created_at, updated_at)
  values
    (v_old_uid,    '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', true, now(), now()),
    (v_target_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', true, now(), now()),
    (v_other_uid,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', true, now(), now());

  -- Create Class A (other is creator; old & target are BOTH members -> collision without promotion)
  insert into public.classes (code, name, created_by) values ('TESTA2', 'Class A', v_other_uid) returning id into v_class_a;
  insert into public.class_members (class_id, user_id, display_name, avatar_emoji, role) values
    (v_class_a, v_other_uid, 'OwnerA', '👑', 'creator'),
    (v_class_a, v_old_uid, 'OldA', '📘', 'member'),
    (v_class_a, v_target_uid, 'TargetA', '📗', 'member');

  -- Create Class B (old is CREATOR; target is member -> collision WITH creator promotion)
  insert into public.classes (code, name, created_by) values ('TESTB3', 'Class B', v_old_uid) returning id into v_class_b;
  insert into public.class_members (class_id, user_id, display_name, avatar_emoji, role) values
    (v_class_b, v_old_uid, 'OldCreatorB', '🔥', 'creator'),
    (v_class_b, v_target_uid, 'TargetMemberB', '⭐', 'member');

  -- Create Class C (old is member; target is NOT member -> pure move)
  insert into public.classes (code, name, created_by) values ('TESTC4', 'Class C', v_other_uid) returning id into v_class_c;
  insert into public.class_members (class_id, user_id, display_name, avatar_emoji, role) values
    (v_class_c, v_other_uid, 'OwnerC', '🏫', 'creator'),
    (v_class_c, v_old_uid, 'OldC', '🎯', 'teacher');

  -- Seed rows referencing v_old_uid across ALL remaining FK tables
  insert into public.join_requests (class_id, user_id, display_name, avatar_emoji, status)
    values (v_class_b, v_other_uid, 'PendingReq', '👋', 'pending');
  insert into public.join_requests (class_id, user_id, display_name, avatar_emoji, status)
    values (v_class_a, v_old_uid, 'StaleReq', '⌛', 'pending')
    on conflict do nothing;

  insert into public.timetable_periods (class_id, weekday, start_time, end_time, subject, edited_by)
    values (v_class_b, 1, '08:00', '08:45', 'Maths', v_old_uid);
  insert into public.day_overrides (class_id, date, kind, period_index, subject, edited_by)
    values (v_class_b, current_date, 'substitution', 0, 'Physics', v_old_uid);
  insert into public.assignments (class_id, created_by, subject, title, due_at)
    values (v_class_b, v_old_uid, 'Maths', 'Shared HW', now() + interval '1 day') returning id into v_asgn_shared;
  insert into public.assignments (class_id, created_by, subject, title, due_at)
    values (v_class_b, v_old_uid, 'Science', 'Old Only HW', now() + interval '2 days') returning id into v_asgn_old;

  -- Personal rows conflict fixture (both done shared; only old done old_only)
  insert into public.assignment_done (assignment_id, user_id) values
    (v_asgn_shared, v_old_uid),
    (v_asgn_shared, v_target_uid),
    (v_asgn_old, v_old_uid);

  insert into public.notices (class_id, created_by, title, body, pinned)
    values (v_class_b, v_old_uid, 'Test Notice', 'Hello class', true) returning id into v_notice_b;
  insert into public.note_files (class_id, uploaded_by, storage_path, title, kind, size_bytes)
    values (v_class_b, v_old_uid, v_class_b || '/note.txt', 'Note 1', 'text', 120);
  insert into public.events (class_id, created_by, kind, title, occurs_on)
    values (v_class_b, v_old_uid, 'community', 'Library Camp', current_date + 7);
  insert into public.quizzes (class_id, created_by, title)
    values (v_class_b, v_old_uid, 'Quiz 1') returning id into v_quiz_b;
  insert into public.quiz_attempts (quiz_id, user_id, score, total) values
    (v_quiz_b, v_old_uid, 4, 5),
    (v_quiz_b, v_target_uid, 5, 5);
  insert into public.feedback (class_id, user_id, message) values (v_class_b, v_old_uid, 'Great app');
  insert into public.content_flags (class_id, target_table, target_id, reported_by, reason)
    values (v_class_b, 'notices', v_notice_b, v_old_uid, 'Typo');
  insert into public.change_log (class_id, table_name, row_id, changed_by, change)
    values (v_class_b, 'notices', v_notice_b, v_old_uid, '{"action":"test"}'::jsonb);
  insert into public.demo_flags (class_id, is_demo, is_showcase, owner_user_id)
    values (v_class_b, true, false, v_old_uid);
  insert into public.rate_limits (user_id, action, failed) values (v_old_uid, 'join_class', true);

  -- Test 2: Generate recovery code as v_old_uid
  perform set_config('request.jwt.claims', json_build_object('sub', v_old_uid::text, 'role', 'authenticated')::text, true);
  v_code := public.create_recovery_code();
  if char_length(v_code) <> 12 or v_code !~ '^[A-HJ-NP-Z2-9]{12}$' then
    raise exception 'GATE_A_FAIL: Invalid recovery code format: %', v_code;
  end if;
  if exists (select 1 from public.recovery_codes where code_hash = v_code) then
    raise exception 'GATE_A_FAIL: Plaintext recovery code stored!';
  end if;

  -- Test 3–6: Run recover_access(v_code) as v_target_uid (simulating fresh browser session)
  perform set_config('request.jwt.claims', json_build_object('sub', v_target_uid::text, 'role', 'authenticated')::text, true);
  v_res := public.recover_access(v_code);

  if v_res->>'status' <> 'recovered'
     or (v_res->>'moved_classes')::int <> 1
     or (v_res->>'merged_classes')::int <> 2
     or (v_res->>'promoted_classes')::int <> 1 then
    raise exception 'GATE_A_FAIL: Unexpected recover_access result: %', v_res;
  end if;

  -- Verify role promotion in Class B
  select role into v_role from public.class_members where class_id = v_class_b and user_id = v_target_uid;
  if v_role <> 'creator' then
    raise exception 'GATE_A_FAIL: Target not promoted to creator in Class B (got %)', v_role;
  end if;

  -- Verify move to Class C kept teacher role
  select role into v_role from public.class_members where class_id = v_class_c and user_id = v_target_uid;
  if v_role <> 'teacher' then
    raise exception 'GATE_A_FAIL: Target did not receive teacher role in Class C (got %)', v_role;
  end if;

  -- Verify personal rows merged without duplicates (2 done rows, 1 quiz attempt keeping target's 5/5)
  select count(*) into v_tmp from public.assignment_done where user_id = v_target_uid;
  if v_tmp <> 2 then
    raise exception 'GATE_A_FAIL: Expected 2 assignment_done rows for target, got %', v_tmp;
  end if;
  select score into v_tmp from public.quiz_attempts where quiz_id = v_quiz_b and user_id = v_target_uid;
  if v_tmp <> 5 then
    raise exception 'GATE_A_FAIL: Target quiz score overwritten (got %)', v_tmp;
  end if;

  -- Verify v_old_uid marked orphaned
  if not exists (select 1 from public.orphans where user_id = v_old_uid) then
    raise exception 'GATE_A_FAIL: Old user not inserted into orphans!';
  end if;

  -- Test 7: Zero-dangling-reference check across EVERY auth.users FK (except orphans)
  for v_fk in
    select cl.relname as tbl, att.attname as col
    from pg_constraint con
    join pg_class cl on cl.oid = con.conrelid
    join pg_namespace ns on ns.oid = cl.relnamespace
    join pg_attribute att on att.attrelid = con.conrelid and att.attnum = con.conkey[1]
    where con.contype = 'f'
      and con.confrelid = 'auth.users'::regclass
      and ns.nspname = 'public'
      and cl.relname <> 'orphans'
  loop
    execute format('select count(*) from public.%I where %I = $1', v_fk.tbl, v_fk.col)
      into v_tmp using v_old_uid;
    if v_tmp > 0 then
      raise exception 'GATE_A_FAIL: Dangling reference to old_uid in %.% (% rows)', v_fk.tbl, v_fk.col, v_tmp;
    end if;
  end loop;

  -- Test 8: Single-use enforcement (reuse must fail)
  v_res := public.recover_access(v_code);
  if v_res->>'status' <> 'invalid' then
    raise exception 'GATE_A_FAIL: Reused code was accepted: %', v_res;
  end if;

  -- Test 9: Throttle check (4 more failures -> 5th hits throttle, next returns throttled)
  perform public.recover_access('BADCODE12345');
  perform public.recover_access('BADCODE12346');
  perform public.recover_access('BADCODE12347');
  perform public.recover_access('BADCODE12348');
  v_res := public.recover_access('BADCODE12349');
  if v_res->>'status' <> 'throttled' then
    raise exception 'GATE_A_FAIL: Expected throttled after 5 failed attempts, got %', v_res;
  end if;

  raise notice 'GATE_A_PASS: all 9 recovery + FK-coverage assertions passed';
end $$;

rollback;
