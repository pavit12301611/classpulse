# PRODUCT & SCOPE (extract from 01-MISSION.md — master wins on divergence)

## Product story
Indian school classes coordinate through chaotic WhatsApp groups: homework gets
forgotten, timetable changes get lost, nobody knows what's due tomorrow. ClassPulse
fixes it with ONE class code. One student creates "10-B", enters the timetable once,
classmates join in two taps — the whole class shares one live source of truth.
**The app is the brain; WhatsApp stays the mouth.**

## SINGLE-PRODUCT FOCUS (locked — no multiproject, ever)
ClassPulse does ONE job — one class, one shared brain, one kind of user (students, with
their teacher reading along via the quick view). It is NOT a platform for every
category, and it never spawns second products, modes, or verticals (no marketplace, no
public community feed, no separate portal for schools/parents/anyone else). Every
feature — core, combo, gated or stretch — must serve that same single class context. A
feature idea that starts a second product is CUT, however attractive it sounds. Depth
in one job beats breadth in ten.

## ADOPTION & EQUALITY PRINCIPLES (override feature ambition)
1. Never an empty app — showcase + one-tap personal sandbox = everyone sees a living
   product instantly.
2. Joining = 2 taps (code + nickname + emoji). No email, no password, no wall; upgrades
   never block or nag.
3. Feed WhatsApp, don't fight it — one-tap "Share to WhatsApp" on digests and cards.
4. Works on 2G and a shared phone — offline-lite + profile switcher; test at 400 kbps.
5. The timetable is a living lie — per-date overrides (substitution/free/extra/holiday/
   exam); creator/teachers change today in one tap; members flag corrections.
6. Trust model — last-edited-by on everything; creator one-tap undo (5-minute window via
   change_log); join-approval toggle; code rotation; flag-for-review.
7. No shame mechanics — quiz attempts private by default; opt-in ranged leaderboard;
   duplicate-homework hint.
8. EQUALITY BY DESIGN — one tier, no classification. No premium tier, no lite mode, no
   ads; every shipped feature runs on free tiers (honest ₹0-MVP claim). Adaptations are
   AUTOMATIC (data saver; hero pauses on battery saver) or UNIVERSAL (Hindi/English,
   text size, read-aloud, dark mode — settings every student sees). Never label a
   demographic mode.
9. Minimum personal data — nickname + emoji only; no DMs; no age asked; export JSON/CSV.

## CORE MVP — must be demoable end-to-end by Dec 26 (the must-ship scope)
1. Class codes — create class (name + 6-char join code + QR join URL) + join via
   throttled RPC; class switcher; showcase read-only + personal sandbox clone;
   email-OTP recovery (restore-original) working end-to-end.
2. Live shared timetable — weekday periods, creator/teacher editable with
   last-edited-by, member flag-for-review, per-date overrides incl. holidays/exams,
   "now / next" from SERVER time in IST (offline: visible "times approximate" badge).
3. Deadline radar — ranked urgency (calm → due soon → overdue), icons + text never
   color-only, personal check-off, duplicate hint, WhatsApp share.
4. Notices + notes shelf — pinned notices with on-device "Read aloud"; notes/photos
   (≤5 MB Storage-bucket-enforced, client compress ≤300 KB, one-tap canvas "Enhance"),
   plain-text notes as equal citizens, storage meter, pinned first.
5. Offline-lite — IndexedDB read cache, honest offline states, graceful when school
   WiFi blocks cloud domains. (Write queue = G3.)
Gated but core-track: PROFILE SWITCHER (G2), recovery-code migration (G1) — target Dec 29.

## COMBO FEATURES — weeks 3–4, ONLY if core is solid
6. AI Quiz Lab ⭐ — paste notes → MCQ quiz via Supabase Edge Function (key server-side
   only, model + prompt documented, per-class daily rate limit, generated once shared
   class-wide). Manual builder is a first-class fallback. Private attempts; opt-in
   ranged leaderboard.
7. Teacher quick view — minimal read-only view (timetable + radar + notices) from a
   share link; designed for a teacher with 4 minutes before the bell.
8. Exam & Opportunity board — events ('exam'|'opportunity'|'community'), occurs_on,
   remind_on, link, WhatsApp share ('community' = local events: library camp,
   scholarship deadline, blood-donation drive — the "Community Life" half of the theme).
9. Daily digest — "Tomorrow" card in-app AND as plain-text WhatsApp share.
10. Hindi/English toggle — key screens translated; i18n scaffolding from Day 1.
11. Export + Archive — JSON/CSV export; Archive + "Start new session" clone for April.
12. Anonymous Doubt Box (gated — G8) — any member asks a doubt WITHOUT showing their
    name (shy students finally ask); answers visible to the class; creator/teacher
    moderation + flag; no DMs, no identity reveal, ever.
13. Focus Together (gated — G7) — creator starts a 25-min class focus session; live
    participant COUNT via the existing realtime channel (presence only, never who is
    doing what); collective class streak ("6 sessions this week"). Zero new infra.
14. ClassBrain — AI Doubt Bot ⭐ (gated — G6) — ask a doubt, answered from THIS class's
    own notes/notices via pgvector + Edge Function (server-side key, free-tier model),
    every answer cites its source note; opt-in per class; strict daily rate limit; AI
    disclosure in README. Manual search stays first-class if the AI is down.
15. Timetable → Calendar (.ics) — one tap exports/subscribe URL puts the timetable
    into the phone's Google Calendar (client-generated .ics, no backend).

## STRETCH — only if ahead; never at the cost of core quality
Web Push (VAPID + service worker, excluding auth paths) · PWA install polish · custom
SMTP/Resend OTP tier (only if it remains free and optional) · more languages ·
dyslexia-friendly reading setting · optional GradBuddy API sponsor-track (skip if it
complicates the demo).

## DATABASE DESIGN (refine freely, then commit migrations + apply)
- classes: id uuid pk · code text unique (6-char unambiguous alphabet, retry on
  collision) · name · join_approval bool default false · archived_at null · created_by ·
  created_at
- class_members: id · class_id fk · user_id fk (auth.users) · display_name (unique per
  class) · avatar_emoji · role ('creator'|'teacher'|'member') · joined_at ·
  unique(class_id, user_id)
- join_requests: id · class_id fk · user_id fk · display_name · avatar_emoji · status
  ('pending'|'approved'|'rejected') · created_at · unique(class_id, user_id). Flow:
  join_class RPC returns 'pending' and inserts here when join_approval is on; members
  insert/update only their OWN request; creator approves/rejects (approve = insert
  class_members + mark request, one RPC transaction).
- timetable_periods: id · class_id fk · weekday smallint 0–6 · start_time · end_time ·
  subject · teacher null · room null · edited_by fk · updated_at ·
  unique(class_id, weekday, start_time)
- day_overrides: id · class_id fk · date · kind ('substitution'|'free'|'extra'|
  'holiday'|'exam') · period_index int null · subject · teacher null · room null ·
  edited_by fk · updated_at · unique(class_id, date, period_index) PLUS partial unique
  index ON day_overrides(class_id, date) WHERE period_index IS NULL (whole-day rows:
  holiday/exam must be period_index NULL; substitution/free/extra must be period-level
  — enforce kind/period_index pairing with a CHECK constraint).
- assignments: id · class_id fk · created_by fk · subject · title · details null ·
  due_at timestamptz (UTC) · created_at · updated_at (editable table)
- assignment_done: id · assignment_id fk · user_id fk · done_at ·
  unique(assignment_id, user_id)
- notices: id · class_id fk · created_by fk · title · body · pinned · link_url null
  (validated) · flagged default false · created_at · updated_at
- note_files: id · class_id fk · uploaded_by fk · storage_path · title · kind
  ('image'|'pdf'|'text'|'other') — SVG excluded server-side · size_bytes · flagged
  default false · created_at (immutable — no updated_at, no edits)
- events: id · class_id fk · created_by fk · kind ('exam'|'opportunity'|'community') ·
  title · occurs_on · remind_on null · link_url null (validated) · updated_at
- quizzes: id · class_id fk · created_by fk · source_excerpt · model null ·
  generated_by_ai · created_at · updated_at
- quiz_questions: id · quiz_id fk · idx · prompt · options jsonb · correct_idx
- quiz_attempts: id · quiz_id fk · user_id fk · score · total · public_score default
  false · created_at · unique(quiz_id, user_id)
- recovery_codes: id · user_id fk · code_hash · used_at null · created_at
- orphans: user_id uuid pk · marked_at (Edge Function deletes auth users after 7 days +
  zero-reference re-check; orphan row deleted FIRST)
- change_log: id · table_name · row_id uuid · changed_by fk · change jsonb · created_at
- feedback: id · class_id fk null · user_id fk · message · created_at · status default
  'open' (rows deleted after 90 days — matches the retention table)
- demo_flags: class_id fk · is_demo · is_showcase · owner_user_id null · created_at
  (showcase = read-only shared seed; personal sandboxes expire after 24h)
- app_config: key text pk · value jsonb (production-gate flag for destructive jobs)
- GATED-FEATURE TABLES (committed ONLY when their gate starts, never pre-created):
  doubts (id · class_id fk · user_id fk — never exposed via RLS/SELECT to non-admin
  except as "asked anonymously" · question text · answer text null · flagged ·
  created_at) · focus_sessions (id · class_id fk · started_by fk · started_at · ends_at ·
  participant_count derived from channel presence, not stored per-user) · quiz/notes
  embeddings live in a pgvector column added by the G6 migration.
- SHARED set_updated_at trigger function applied to every editable table (assignments,
  timetable_periods, day_overrides, notices, events, quizzes).
- RPCs (security definer, hardened per 02-SECURITY.md): join_class(p_code) throttled
  (handles direct join + join_requests); recover_access(p_code) = migrate-to-new-user
  transaction (NEVER returns a session); clone_demo_class(); archive_class +
  new_session clone; ping() for /healthz; server now() helper. Idempotent inserts via
  client-generated UUID PKs + ON CONFLICT DO NOTHING; updates/deletes via the
  base_updated_at conflict model (03/05 files).
- BACKUP ROLE: migration creates backup_reader (LOGIN, SELECT-only on schema public,
  ALTER DEFAULT PRIVILEGES + permissive SELECT RLS policies FOR backup_reader) — used
  exclusively by the nightly backup workflow.
- RLS + ROLE PERMISSION MATRIX: readable iff class_member (showcase = read-only SELECT
  for any signed-in user; personal sandboxes readable/writable ONLY by their owner);
  inserts require membership (joins only via RPC); updates/deletes exactly per the
  matrix; codes never SELECTable; Storage: notes bucket scoped by class_id path prefix,
  member-read, member-write, MIME allowlist + 5MB bucket limit enforced server-side.
  PERFORMANCE: wrap auth.uid() as (select auth.uid()); index every policy column.

## PRIVACY & RETENTION (DPDP Act 2023 posture — honest claim)
- MINIMUM personal data by design (NOT "zero data"): REQUIRED = nickname + emoji +
  internal user id. OPTIONAL = email (only if the student saves access). GENERATED =
  uploaded note content, notice text, feedback messages, minimal error telemetry. NEVER
  collected: phone numbers, photos of people, age/birthdate, trackers, ads, profiling
  analytics, cookies.
- RETENTION TABLE (internally consistent): live class content until the class is
  archived; archived classes browsable indefinitely but media files purged 30 days
  after archiving (text stays, read-only); personal sandboxes 24h; encrypted backups
  30 days; feedback rows deleted 90 days after creation; error telemetry excludes
  content and PII; auth emails deletable on request via the contact email. Deletion
  requests honored manually — process documented in README.
- Privacy Policy + Terms pages (EN + HI, student-readable, with the retention table);
  linked in the app footer.
- Flagged content → class creator IN-APP; abuse reports → same in-app review queue.
  NO automated email automation anywhere.
