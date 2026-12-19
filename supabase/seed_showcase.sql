-- ClassPulse Showcase Seed (idempotent)
-- Seeds the read-only shared "10-DEMO" showcase class.
-- No user can modify this class via RLS (enforced on every table + Storage).
-- Explorers click "Make it yours" -> clone_demo_class() creates a personal 24h sandbox.

do $$
declare
  v_seed_uid uuid := '00000000-0000-4000-8000-00000000de00';
  v_class_id uuid := '10de0000-0000-4000-8000-000000000001';
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_quiz_id uuid := '10de0000-0000-4000-8000-000000000099';
begin
  -- Seed owner user (no password, anonymous marker, never used to log in)
  insert into auth.users (id, instance_id, aud, role, is_anonymous, created_at, updated_at)
  values (v_seed_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', true, now(), now())
  on conflict (id) do nothing;

  -- Showcase class (unambiguous 6-char code: DEMX99 — not joinable via join_class)
  insert into public.classes (id, code, name, join_approval, created_by)
  values (v_class_id, 'DEMX99', '10-DEMO · Class 10 B', false, v_seed_uid)
  on conflict (id) do nothing;

  insert into public.demo_flags (class_id, is_demo, is_showcase, owner_user_id)
  values (v_class_id, true, true, null)
  on conflict (class_id) do update
    set is_demo = true, is_showcase = true, owner_user_id = null;

  insert into public.class_members (class_id, user_id, display_name, avatar_emoji, role)
  values (v_class_id, v_seed_uid, 'ClassPulse Demo', '✨', 'creator')
  on conflict (class_id, user_id) do nothing;

  -- Weekday timetable (Mon=1 .. Sat=6)
  insert into public.timetable_periods (class_id, weekday, start_time, end_time, subject, teacher, room, edited_by)
  values
    (v_class_id, 1, '08:00', '08:45', 'Mathematics', 'Mrs. Sharma', 'Rm 12', v_seed_uid),
    (v_class_id, 1, '08:50', '09:35', 'Physics', 'Mr. Verma', 'Lab 1', v_seed_uid),
    (v_class_id, 1, '09:40', '10:25', 'English', 'Ms. Nair', 'Rm 12', v_seed_uid),
    (v_class_id, 1, '10:45', '11:30', 'Hindi', 'Mr. Tiwari', 'Rm 12', v_seed_uid),
    (v_class_id, 1, '11:35', '12:20', 'Social Studies', 'Mrs. Gupta', 'Rm 12', v_seed_uid),
    (v_class_id, 2, '08:00', '08:45', 'Chemistry', 'Dr. Rao', 'Lab 2', v_seed_uid),
    (v_class_id, 2, '08:50', '09:35', 'Mathematics', 'Mrs. Sharma', 'Rm 12', v_seed_uid),
    (v_class_id, 2, '09:40', '10:25', 'Computer Science', 'Mr. Singh', 'CS Lab', v_seed_uid),
    (v_class_id, 2, '10:45', '11:30', 'English', 'Ms. Nair', 'Rm 12', v_seed_uid),
    (v_class_id, 2, '11:35', '12:20', 'Biology', 'Mrs. Joshi', 'Bio Lab', v_seed_uid),
    (v_class_id, 3, '08:00', '08:45', 'Physics', 'Mr. Verma', 'Lab 1', v_seed_uid),
    (v_class_id, 3, '08:50', '09:35', 'Hindi', 'Mr. Tiwari', 'Rm 12', v_seed_uid),
    (v_class_id, 3, '09:40', '10:25', 'Mathematics', 'Mrs. Sharma', 'Rm 12', v_seed_uid),
    (v_class_id, 3, '10:45', '11:30', 'Social Studies', 'Mrs. Gupta', 'Rm 12', v_seed_uid),
    (v_class_id, 4, '08:00', '08:45', 'English', 'Ms. Nair', 'Rm 12', v_seed_uid),
    (v_class_id, 4, '08:50', '09:35', 'Chemistry', 'Dr. Rao', 'Lab 2', v_seed_uid),
    (v_class_id, 4, '09:40', '10:25', 'Mathematics', 'Mrs. Sharma', 'Rm 12', v_seed_uid),
    (v_class_id, 4, '10:45', '11:30', 'Biology', 'Mrs. Joshi', 'Bio Lab', v_seed_uid),
    (v_class_id, 5, '08:00', '08:45', 'Computer Science', 'Mr. Singh', 'CS Lab', v_seed_uid),
    (v_class_id, 5, '08:50', '09:35', 'Physics', 'Mr. Verma', 'Lab 1', v_seed_uid),
    (v_class_id, 5, '09:40', '10:25', 'Hindi', 'Mr. Tiwari', 'Rm 12', v_seed_uid),
    (v_class_id, 5, '10:45', '11:30', 'Mathematics', 'Mrs. Sharma', 'Rm 12', v_seed_uid),
    (v_class_id, 6, '08:00', '08:45', 'Mathematics', 'Mrs. Sharma', 'Rm 12', v_seed_uid),
    (v_class_id, 6, '08:50', '09:35', 'Science Lab', 'Mr. Verma', 'Lab 1', v_seed_uid),
    (v_class_id, 6, '09:40', '10:25', 'Sports / Games', 'Coach Khan', 'Ground', v_seed_uid)
  on conflict (class_id, weekday, start_time) do nothing;

  -- Today's substitution override (so judges see "Adjust today" live immediately)
  insert into public.day_overrides (class_id, date, kind, period_index, subject, teacher, room, edited_by)
  values (v_class_id, v_today, 'substitution', 1, 'CS Practice', 'Mr. Singh', 'CS Lab', v_seed_uid)
  on conflict (class_id, date, period_index) do nothing;

  -- Assignments across calm / due soon / overdue buckets
  insert into public.assignments (id, class_id, created_by, subject, title, details, due_at)
  values
    ('10de0000-0000-4000-8000-000000000101', v_class_id, v_seed_uid, 'Mathematics', 'Trigonometry Ex 8.4 (Q1–Q5)', 'Show full step-by-step identity proofs in fair notebook.', now() - interval '6 hours'),
    ('10de0000-0000-4000-8000-000000000102', v_class_id, v_seed_uid, 'Physics', 'Ray Diagram Worksheet', 'Concave mirror cases (6 diagrams) on graph sheet.', now() + interval '18 hours'),
    ('10de0000-0000-4000-8000-000000000103', v_class_id, v_seed_uid, 'English', 'Letter to the Editor (150 words)', 'Topic: Reducing single-use plastic near school campus.', now() + interval '3 days'),
    ('10de0000-0000-4000-8000-000000000104', v_class_id, v_seed_uid, 'Social Studies', 'Map Work — Soil Types of India', 'Mark alluvial, black, red and laterite regions cleanly.', now() + interval '6 days')
  on conflict (id) do nothing;

  -- Notices (one pinned!)
  insert into public.notices (id, class_id, created_by, title, body, pinned)
  values
    ('10de0000-0000-4000-8000-000000000201', v_class_id, v_seed_uid, 'Pre-Board Lab File Submission', 'Bring Physics & Chemistry practical files signed by Friday 8:00 AM. Missing index pages will be checked on Thursday.', true),
    ('10de0000-0000-4000-8000-000000000202', v_class_id, v_seed_uid, 'Winter Timing Notice', 'Morning assembly shifts 10 minutes later from next Monday due to fog. First period starts at 8:10 AM.', false)
  on conflict (id) do nothing;

  -- Plain-text note (equal citizen alongside photos/PDFs)
  insert into public.note_files (id, class_id, uploaded_by, storage_path, title, kind, body_text, size_bytes)
  values
    ('10de0000-0000-4000-8000-000000000301', v_class_id, v_seed_uid, 'inline/ohm-law.txt', 'Quick Revision — Ohm''s Law & Circuits', 'text', E'V = I * R (at constant temperature).\n\nSeries resistors: R_eq = R1 + R2 + R3 (same current).\nParallel resistors: 1/R_eq = 1/R1 + 1/R2 + 1/R3 (same voltage).\n\nPower formulas: P = V*I = I^2*R = V^2/R.\nCommercial unit: 1 kWh = 3.6 x 10^6 J.', 268)
  on conflict (id) do nothing;

  -- Board events (exam + opportunity + community)
  insert into public.events (id, class_id, created_by, kind, title, details, occurs_on, remind_on)
  values
    ('10de0000-0000-4000-8000-000000000401', v_class_id, v_seed_uid, 'exam', 'Unit Test — Electricity & Magnetism', 'Chapters 12–13, 40 marks, 90 minutes.', v_today + 9, v_today + 6),
    ('10de0000-0000-4000-8000-000000000402', v_class_id, v_seed_uid, 'opportunity', 'National Science Olympiad Registration', 'Submit interest form to Ms. Nair before month end.', v_today + 14, v_today + 10),
    ('10de0000-0000-4000-8000-000000000403', v_class_id, v_seed_uid, 'community', 'Community Library Book Drive', 'Bring gently used school books to Room 12 — shared with local reading center.', v_today + 18, v_today + 15)
  on conflict (id) do nothing;

  -- Sample manual quiz
  insert into public.quizzes (id, class_id, created_by, title, source_excerpt, generated_by_ai)
  values (v_quiz_id, v_class_id, v_seed_uid, 'Electricity Quick Check', 'V = I*R, Series & Parallel circuits, Electric Power.', false)
  on conflict (id) do nothing;

  insert into public.quiz_questions (quiz_id, idx, prompt, options, correct_idx)
  values
    (v_quiz_id, 0, 'According to Ohm''s law, when resistance stays constant and voltage doubles, current...', '["Halves", "Stays the same", "Doubles", "Quadruples"]'::jsonb, 2),
    (v_quiz_id, 1, 'In a parallel combination of two 6Ω resistors, the equivalent resistance is:', '["12Ω", "6Ω", "3Ω", "1.5Ω"]'::jsonb, 2),
    (v_quiz_id, 2, '1 kWh equals how many Joules?', '["3.6 × 10³ J", "3.6 × 10⁶ J", "1000 J", "60 × 10³ J"]'::jsonb, 1)
  on conflict (quiz_id, idx) do nothing;
end $$;
