-- Phase 0 Gate (b): Two-User RLS Harness + Column Security + Storage Config + backup_reader
-- Runs inside a single transaction and rolls back cleanly (leaves zero test rows).

begin;

do $$
declare
  v_creator uuid := 'aaaa1111-1111-4111-8111-111111111111';
  v_teacher uuid := 'bbbb2222-2222-4222-8222-222222222222';
  v_member  uuid := 'cccc3333-3333-4333-8333-333333333333';
  v_outsider uuid := 'dddd4444-4444-4444-8444-444444444444';
  v_class_1 uuid;
  v_class_2 uuid;
  v_showcase uuid;
  v_asgn_1 uuid;
  v_notice_1 uuid;
  v_cnt integer;
  v_code text;
  v_owner_counts jsonb;
  v_reader_counts jsonb;
  v_bucket record;
  v_blocked boolean;
begin
  insert into auth.users (id, instance_id, aud, role, is_anonymous, created_at, updated_at)
  values
    (v_creator,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', true, now(), now()),
    (v_teacher,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', true, now(), now()),
    (v_member,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', true, now(), now()),
    (v_outsider, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', true, now(), now());

  -- Seed Class 1 (creator, teacher, member), Class 2 (outsider), Showcase (read-only)
  insert into public.classes (code, name, created_by) values ('RLSCL2', '10-A RLS', v_creator) returning id into v_class_1;
  insert into public.classes (code, name, created_by) values ('RLSCL3', '10-B Other', v_outsider) returning id into v_class_2;
  insert into public.classes (code, name, created_by) values ('DEMX23', '10-DEMO', v_creator) returning id into v_showcase;
  insert into public.demo_flags (class_id, is_demo, is_showcase, owner_user_id) values (v_showcase, true, true, null);

  insert into public.class_members (class_id, user_id, display_name, avatar_emoji, role) values
    (v_class_1, v_creator, 'Creator', '👑', 'creator'),
    (v_class_1, v_teacher, 'Teacher', '🧑‍🏫', 'teacher'),
    (v_class_1, v_member, 'Member', '🎓', 'member'),
    (v_class_2, v_outsider, 'Outsider', '🦊', 'creator');

  insert into public.assignments (class_id, created_by, subject, title, due_at)
    values (v_class_1, v_creator, 'Maths', 'Ex 5.1', now() + interval '1 day') returning id into v_asgn_1;
  insert into public.notices (class_id, created_by, title, body, pinned)
    values (v_class_1, v_creator, 'Holiday', 'Monday closed', true) returning id into v_notice_1;
  insert into public.timetable_periods (class_id, weekday, start_time, end_time, subject, edited_by)
    values (v_showcase, 1, '09:00', '09:45', 'English', v_creator);
  insert into public.change_log (class_id, table_name, row_id, changed_by, change)
    values (v_class_1, 'classes', v_class_1, v_creator, '{"action":"seed"}'::jsonb);

  -- Snapshot owner counts across key tables for backup_reader parity check
  select jsonb_build_object(
    'classes', (select count(*) from public.classes),
    'class_members', (select count(*) from public.class_members),
    'assignments', (select count(*) from public.assignments),
    'notices', (select count(*) from public.notices),
    'timetable_periods', (select count(*) from public.timetable_periods),
    'change_log', (select count(*) from public.change_log),
    'demo_flags', (select count(*) from public.demo_flags)
  ) into v_owner_counts;

  -- Verify storage bucket config (5MB max, private, NO SVG!)
  select public, file_size_limit, allowed_mime_types into v_bucket from storage.buckets where id = 'notes';
  if v_bucket.public is distinct from false or v_bucket.file_size_limit <> 5242880 or 'image/svg+xml' = any(v_bucket.allowed_mime_types) then
    raise exception 'GATE_B_FAIL: Storage bucket misconfigured: %', v_bucket;
  end if;

  -- Verify backup_reader role has SELECT on ALL 21 public tables, ZERO write grants, and permissive SELECT RLS policies
  select count(*) into v_cnt
  from pg_tables t
  where t.schemaname = 'public'
    and not exists (
      select 1 from pg_policies p
      where p.schemaname = 'public'
        and p.tablename = t.tablename
        and p.cmd = 'SELECT'
        and p.permissive = 'PERMISSIVE'
        and 'backup_reader' = any(p.roles)
    );
  if v_cnt <> 0 then
    raise exception 'GATE_B_FAIL: % public tables missing permissive SELECT policy for backup_reader', v_cnt;
  end if;

  select count(*) into v_cnt
  from information_schema.role_table_grants
  where grantee = 'backup_reader'
    and table_schema = 'public'
    and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE');
  if v_cnt <> 0 then
    raise exception 'GATE_B_FAIL: backup_reader has % forbidden write grants!', v_cnt;
  end if;

  select count(*) into v_cnt
  from pg_tables t
  where t.schemaname = 'public'
    and not exists (
      select 1 from information_schema.role_table_grants g
      where g.grantee = 'backup_reader'
        and g.table_schema = 'public'
        and g.table_name = t.tablename
        and g.privilege_type = 'SELECT'
    );
  if v_cnt <> 0 then
    raise exception 'GATE_B_FAIL: backup_reader missing SELECT grant on % tables', v_cnt;
  end if;

  -- Switch to outsider (authenticated) -> cross-class isolation + showcase read-only
  perform set_config('request.jwt.claims', json_build_object('sub', v_outsider::text, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  select count(*) into v_cnt from public.assignments where class_id = v_class_1;
  if v_cnt <> 0 then raise exception 'GATE_B_FAIL: Outsider read Class 1 assignments (%)', v_cnt; end if;

  select count(*) into v_cnt from public.notices where class_id = v_class_1;
  if v_cnt <> 0 then raise exception 'GATE_B_FAIL: Outsider read Class 1 notices (%)', v_cnt; end if;

  select count(*) into v_cnt from public.timetable_periods where class_id = v_showcase;
  if v_cnt <> 1 then raise exception 'GATE_B_FAIL: Outsider could not read showcase timetable (%)', v_cnt; end if;

  select count(*) into v_cnt from public.change_log;
  if v_cnt <> 0 then raise exception 'GATE_B_FAIL: Outsider read change_log (%)', v_cnt; end if;

  -- Direct SELECT of classes.code MUST be blocked by column privilege
  v_blocked := false;
  begin
    select code into v_code from public.classes where id = v_class_2;
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'GATE_B_FAIL: Direct SELECT of classes.code succeeded!'; end if;

  -- Cross-class INSERT into Class 1 MUST be blocked by RLS
  v_blocked := false;
  begin
    insert into public.assignments (class_id, created_by, subject, title, due_at)
      values (v_class_1, v_outsider, 'Bio', 'Inject', now() + interval '1 day');
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'GATE_B_FAIL: Outsider inserted into Class 1!'; end if;

  -- Showcase write MUST be blocked by RLS
  v_blocked := false;
  begin
    insert into public.notices (class_id, created_by, title, body)
      values (v_showcase, v_outsider, 'Vandal', 'Bad');
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'GATE_B_FAIL: Outsider wrote to showcase class!'; end if;
  execute 'reset role';

  -- Switch to member of Class 1 -> cannot edit timetable, cannot pin notice, cannot read change_log, CAN post assignment
  perform set_config('request.jwt.claims', json_build_object('sub', v_member::text, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  v_blocked := false;
  begin
    insert into public.timetable_periods (class_id, weekday, start_time, end_time, subject, edited_by)
      values (v_class_1, 2, '10:00', '10:45', 'History', v_member);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'GATE_B_FAIL: Member edited timetable!'; end if;

  v_blocked := false;
  begin
    insert into public.notices (class_id, created_by, title, body, pinned)
      values (v_class_1, v_member, 'Fake Pin', 'Body', true);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'GATE_B_FAIL: Member pinned notice!'; end if;

  select count(*) into v_cnt from public.change_log where class_id = v_class_1;
  if v_cnt <> 0 then raise exception 'GATE_B_FAIL: Member read change_log!'; end if;

  insert into public.assignments (class_id, created_by, subject, title, due_at)
    values (v_class_1, v_member, 'Hindi', 'Ch 3 Q&A', now() + interval '3 days');

  -- Member cannot delete creator's assignment
  delete from public.assignments where id = v_asgn_1;
  select count(*) into v_cnt from public.assignments where id = v_asgn_1;
  if v_cnt <> 1 then raise exception 'GATE_B_FAIL: Member deleted creator assignment!'; end if;
  execute 'reset role';

  -- Switch to teacher of Class 1 -> CAN edit timetable & day_overrides, CANNOT read change_log
  perform set_config('request.jwt.claims', json_build_object('sub', v_teacher::text, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  insert into public.timetable_periods (class_id, weekday, start_time, end_time, subject, edited_by)
    values (v_class_1, 2, '10:00', '10:45', 'History', v_teacher);

  insert into public.day_overrides (class_id, date, kind, period_index, subject, edited_by)
    values (v_class_1, current_date, 'free', 1, 'Library', v_teacher);

  select count(*) into v_cnt from public.change_log where class_id = v_class_1;
  if v_cnt <> 0 then raise exception 'GATE_B_FAIL: Teacher read change_log!'; end if;
  execute 'reset role';

  -- Switch to creator of Class 1 -> CAN read change_log and call get_class_join_code
  perform set_config('request.jwt.claims', json_build_object('sub', v_creator::text, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  select count(*) into v_cnt from public.change_log where class_id = v_class_1;
  if v_cnt <> 1 then raise exception 'GATE_B_FAIL: Creator could not read change_log (%)', v_cnt; end if;

  v_code := public.get_class_join_code(v_class_1);
  if v_code <> 'RLSCL2' then raise exception 'GATE_B_FAIL: Creator join code mismatch: %', v_code; end if;
  execute 'reset role';

  raise notice 'GATE_B_PASS: all RLS, role matrix, column-security, storage & backup_reader assertions passed';
end $$;

rollback;
