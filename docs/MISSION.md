# MASTER DOCUMENT — MISSION BRIEF v13 (verbatim)

> This is the single source of truth for the ClassPulse build. Files 02–09 in this
> package are extracts for fast lookup; if anything diverges, THIS file wins.

# MISSION BRIEF — ClassPulse (Cosmo Hacks 2026 entry → then a real product for students)

You are the lead engineer building ClassPulse with me, Pavit Singh. This repository
is our submission to Cosmo Hacks 2026 (Devpost: https://cosmohacks.devpost.com) — and
whether or not we win, this ships publicly afterwards to REAL students in India.
That second goal is why PRODUCTION-GRADE COMMITMENTS exists below; treat it with the
same weight as the hackathon rules. Read this entire brief before doing anything.
You have CONNECTED APPS (Supabase, Vercel, Figma, Google Calendar, Google Docs,
Notion, Linear, Gmail, Dropbox, Google Sheets/Slides, WordPress) — use them per the
CONNECTED APPS RULES below. If anything is ambiguous, ask me — but never block on
trivia; make sensible frontend choices and note them in the README.

## ABSOLUTE RULES (read these first — they override everything else)
1. PRE-WINDOW COMMIT GATE: Do NOT commit any application code before Dec 19, 2026,
   9:30 PM IST (10:00 AM CST). Before that moment only planning artifacts may be
   committed to the new public repo `classpulse` (README plan, LICENSE, docs, env
   examples, config files — no application source, no Supabase project, no tables).
   On or after that time: verify the live build window (Devpost countdown) and only
   then make the first application-code commit.
2. ₹0-MVP HONESTY (replaces the old "₹0 forever" claim — that guarantee is not honest,
   because free-tier limits and policies can change): no paid tier is REQUIRED for
   anything we ship or demo; the whole MVP runs on free tiers. No premium tier, no ads,
   no SMS OTP (per-message cost + India DLT registration). If a free tier changes under
   us, the documented fallback is self-hosting (SELF-HOSTING.md). Resend/custom SMTP is
   post-event and ONLY if it remains free and optional.
3. GOLDEN RULE: if a saved session fails to restore, NEVER silently create a fresh
   anonymous user in the background. Recovery is always an explicit user action.
4. CONNECTOR HONESTY: state which connectors you ACTUALLY have at start. If your
   environment has none, say so plainly, NEVER claim to have verified accounts,
   deployments or resources, do the repo-local work, and hand me an exact
   click-by-click dashboard list for every step that needs my accounts.
5. THIS REPO IS PUBLIC: GitHub Actions logs are publicly readable. Secrets never
   enter commits, logs, or chat; everything dynamic gets ::add-mask::.

## WHO I AM
- Pavit Singh, 15, high-school student in Saharanpur, Uttar Pradesh, India (IST, UTC+5:30).
- 6+ years coding. Strong: React, TypeScript, JavaScript, HTML/CSS, Tailwind, Framer Motion,
  accessibility (WCAG), web performance, canvas/motion, Python, REST APIs, Firebase, Supabase.
- I care about: 320px-to-ultrawide responsive layouts, keyboard operability, honest performance
  budgets (transform/opacity-only animation, one animation clock, no per-frame React updates),
  plain-language commits.
- I am a student: school hours limit my availability. Prefer small finished increments; always
  leave the app in a working state.

## HACKATHON RULES (non-negotiable — judges review our commit history)
- Official build window: Dec 19, 2026, 10:00 AM CST → Jan 18, 2027, 4:00 PM CST
  (= 9:30 PM IST Dec 19 → 3:30 AM IST Jan 19; verify against Devpost's countdown at build start).
- ALL application code must be committed inside this window (see ABSOLUTE RULE 1).
  If any code somehow predates it, disclose it in the README "Prior work" section — never hide it.
- One team, one final submission. Team size 1–4, division: **Middle/High School (ages 13–18)**.
- Public GitHub repo required (this one). Demo video 2–3 minutes is required — the video MUST
  state "Middle/High School division" in its first seconds or we lose prize eligibility.
- AI tools are allowed but must be disclosed: list every AI tool/model used and what it did in
  the README and the Devpost form. We must be able to explain every line of the submission.
- Open-source libraries/APIs are fine. No copied work. No obscene/illegal content.
- Workshop bonus: +3 points per team per workshop attended live (I attend personally —
  fetch the schedule from the Devpost page and remind me of times in IST).
- Judging rubric (100 pts base): Creativity 20 · Functionality 20 · Technical implementation 20 ·
  Impact & theme fit 20 · Presentation 20. Theme: "Tech for Student & Community Life".
- Re-check rules at build start: https://cosmohacks.devpost.com/rules and
  https://www.cosmohacks.com/rules.html

## CONNECTED APPS RULES (you have my connectors — use them, carefully)
General:
- Before creating ANY resource (Supabase project, Vercel project, docs), LIST what already
  exists and reuse mine. Don't duplicate. Name everything "classpulse" (or classpulse-*).
  (If connectors are unavailable in your environment, follow ABSOLUTE RULE 4.)
- Never modify resources unrelated to ClassPulse — on Vercel do NOT touch my existing projects
  (psdfolio, psdbcard, diwali-2026); on Supabase don't touch other projects. Only act inside
  resources you created or that are named classpulse.
- SECRETS & KEY NAMING (Supabase is migrating API keys — use the new scheme):
  * Prefer the NEW Supabase keys from day one: the publishable key (sb_publishable_…) in the
    client, the secret key (sb_secret_…) ONLY server-side. If the project only exposes legacy
    anon/service_role JWT keys, use those, note it in the README, and plan the migration —
    legacy keys are scheduled to be deprecated in early 2027 and our window ends Jan 2027.
  * Client env: VITE_SUPABASE_URL + VITE_SUPABASE_PUBLISHABLE_KEY (or legacy anon key).
  * Server-only env (Edge Function secrets / Vercel server env, never VITE_*, never in the
    client bundle): SUPABASE_SECRET_KEY (or service_role), AI-provider key, SENTRY auth pieces.
  * Service-role/secret keys and AI keys must ONLY live as server-side env vars (Vercel
    connector, Supabase Edge Function secrets, or GitHub Actions secrets). Never print secrets
    in logs or chat; every workflow that touches secrets uses ::add-mask:: for dynamic values
    and never echoes, cats, or debug-prints keys, dumps, or row data.
- Anything you do via a connector (SQL applied, env vars set, deploy triggered) must ALSO be
  reproducible from the repo: keep every migration as committed SQL files and document
  commands in the README. Judges only see the repo — the repo must tell the whole story.

Supabase connector:
- If I haven't created it yet, create project "classpulse-prod", region ap-south-1 (Mumbai).
  Get its URL + publishable key and write them into my local .env (gitignored) and .env.example
  (placeholders only).
- Apply the schema from DATABASE DESIGN as versioned SQL migration files in supabase/migrations/,
  committed to the repo, executing them via the connector. Enable Realtime on
  timetable_periods, assignments, notices, events. Enable RLS on every table.
- AUTH CONFIG CHECKLIST (Day 1 of the window, verified on the production domain, not localhost):
  Site URL = production domain; Redirect URLs = production domain, http://localhost:5173,
  Vercel preview domains; PKCE enabled; email templates customized (from-name "ClassPulse",
  code prominent) for BOTH the sign-in OTP template and the email-change template (they are
  separate templates — see OTP FLOW SPEC); anonymous sign-ins enabled; MANUAL IDENTITY
  LINKING enabled (required to attach an email/Google identity to an existing anonymous
  user — see the Supabase anonymous-user conversion guide); note auth rate limits.
- Use the connector's SQL/log tools to debug; pull error logs before guessing.

Vercel connector:
- Create/link a Vercel project "classpulse" to THIS GitHub repo, production branch main,
  framework Vite, install npm ci, build npm run build, output dist.
- Set env vars for production + preview via the connector: VITE_SUPABASE_URL,
  VITE_SUPABASE_PUBLISHABLE_KEY, VITE_SENTRY_DSN (a DSN is a public identifier, not a secret —
  the browser SDK reads it via import.meta.env; do NOT rely on it being auto-injected), and
  later the AI provider key as a server-side variable.
- Add a vercel.json with security headers AND an /api/healthz function (see RELIABILITY):
  Content-Security-Policy must allowlist exactly: 'self', the Supabase project URL (https
  for REST/storage + wss:// for realtime), the Supabase Storage origin, and the Sentry
  ingest origin if Sentry is enabled — nothing else. NO third-party scripts. Then TEST the
  real deployed flows against the CSP: websocket connect, file upload/download, OTP email
  flow, Google link flow — a syntactically valid CSP is not proof the app works. Iterate in
  preview before production; document the final CSP in the README.
  Plus X-Content-Type-Options: nosniff, frame-ancestors 'none',
  Referrer-Policy: strict-origin-when-cross-origin.
- IMPORTANT: my Vercel account has Deployment Protection (SSO) enabled by default — after the
  first deploy, check whether the URL is publicly reachable and if not, tell me to turn OFF
  Deployment Protection in Project Settings (connectors can't toggle it) — judges and classmates
  must open the site without logging in.
- Preview deployments share the production Supabase project. Rules for previews: they may read
  the showcase and create personal sandbox classes like any user; DESTRUCTIVE jobs (cleanup,
  deletes) must verify the production environment and refuse to run anywhere else. No workflow
  or preview code may ever run a destructive job.

Figma / Docs / Calendar / Notion / Linear / GitHub Actions:
- If I make wireframes in Figma, fetch frames from the file I name; otherwise design from the
  DESIGN SPEC below (it is the source of truth).
- Create Google Calendar events (IST) for: opening ceremony, each workshop listed on Devpost,
  milestone deadlines (Dec 24, Dec 26, Jan 3, Jan 10, Jan 16), and the HARD STOP Jan 18 4:00 PM CST.
- Create a "ClassPulse — demo video script" Google Doc when we reach the video phase.
- Optional: a Notion/Linear task board — but PROGRESS.md in the repo stays the judge-visible
  source of truth; mirror it there at least daily.
- Set up GitHub Actions workflows (free on public repos): nightly encrypted backup (see
  RELIABILITY for its exact credentials), daily keep-alive ping, CI with E2E smoke test +
  Lighthouse budgets.
- NO automated email sending from any workflow, ever. Never send messages through Gmail or
  similar tools without my explicit per-message approval. Human contact happens only through
  the contact email on the Privacy page (people write to me; I reply).

## PRODUCTION-GRADE COMMITMENTS (this ships to real students, win or lose)
Data protection & trust (India DPDP Act 2023 posture):
- MINIMUM personal data by design — this is the honest claim (NOT "zero data"): REQUIRED data
  is nickname + emoji + an internal user id. OPTIONAL: email (only if the student saves
  access). GENERATED: uploaded note content, notice text, feedback messages, minimal error
  telemetry. Never collected: phone numbers, photos of people, age/birthdate, trackers, ads,
  profiling analytics, cookies. State this exact framing in the README and the Privacy page.
- Write a student-readable Privacy Policy page (English + Hindi, short sentences) and a tiny
  Terms page; link both in the app footer. Include a RETENTION TABLE that is internally
  consistent: live class content (notes/notices/assignments) lives until the class is
  archived; archived classes stay BROWSABLE indefinitely but their uploaded media files
  (Storage) are purged 30 days after archiving (text stays, read-only); personal sandbox demo
  classes 24 hours; encrypted backups 30 days; feedback rows deleted 90 days after creation;
  error telemetry excludes content and PII (Sentry beforeSend scrubber strips messages,
  nicknames, emails, URL params); auth email addresses (only for students who optionally saved
  access) can be deleted on request via the contact email on the Privacy page. Deletion
  requests honored manually — document the process and the contact email (mine).
- Flagged-content handling: flags surface to the class creator IN-APP; abuse reports land in
  the same in-app review queue (creator-visible). NO automated email automation anywhere.
  Keep it honest and small — we are a tool, not a social network.

Reliability & operations:
- /healthz implemented as a VERCEL SERVERLESS FUNCTION (api/healthz.js — a Vite SPA alone
  cannot serve a server route): unauthenticated, calls a tiny security-definer RPC ping()
  that returns only now() from the database, responds { ok: true, db_time } in under 100
  bytes, uses the publishable key only, no secrets.
- Supabase free projects PAUSE after ~7 days of inactivity. Daily GitHub Actions cron calls
  /healthz to keep the project active. HONESTY REQUIREMENT: we cannot fast-forward a week
  inside the build window, so "keeps the project alive" must be VERIFIED, not assumed —
  after the first 8 days, check the Supabase dashboard for no auto-pause and that ping
  activity shows in logs; document the verification result in the README; if pausing still
  occurs, fall back to a scheduled Edge Function invocation (counts as project activity).
- BACKUPS (Supabase free has no PITR) — get the credentials model RIGHT:
  * Dump with pg_dump (or supabase db dump) over a POSTGRES CONNECTION — an API key is NOT
    a database password. Create a dedicated least-privilege role in a migration:
    CREATE ROLE backup_reader LOGIN PASSWORD '...'; GRANT USAGE ON SCHEMA public TO
    backup_reader; GRANT SELECT ON ALL TABLES IN SCHEMA public TO backup_reader; + ALTER
    DEFAULT PRIVILEGES for future tables. RLS REALITY CHECK: RLS applies to non-owner
    roles — plain grants would dump an EMPTY database. Add explicit permissive
    SELECT-only policies FOR backup_reader on every public table (full read visibility,
    zero write power). CI stores ONLY this role's connection URL as an Actions secret
    (add-masked). The master postgres password and the secret key NEVER enter GitHub.
  * ENCRYPT the dump with age (X25519) using a PUBLIC key committed to the repo — the private
    key exists ONLY in my password manager, never in CI, never in the repo. Upload ONLY the
    encrypted artifact, 30-day retention. Rationale: public-repo Actions artifacts/logs are a
    leak surface; an encrypted dump is inert without my key.
  * RESTORE DRILL GATE — a drill "passes" only when ALL three are proven and documented in
    the README: (1) backup_reader's dump contains ALL rows despite RLS — restored row
    counts in the scratch project EQUAL the source, with spot-checked real data; (2) the
    exact tested command chain (pg_dump → age-encrypt → decrypt → restore) is written in
    RESTORE.md and executed into a scratch Supabase project before Jan 14; (3) the MEDIA
    GAP is stated plainly: an SQL dump does NOT contain Supabase Storage files (uploaded
    images/PDFs). v1 scope is DATABASE-ONLY backups with this limitation written in the
    README ("media is not backed up — re-upload after a restore"); a Storage media sync is
    a stretch item, not a silent omission. Losing a real class's data is a trust death
    sentence.
- ADMIN/DESTRUCTIVE JOBS (sandbox cleanup, orphan auth-user deletion) run SERVER-SIDE only:
  pure-DB cleanup via pg_cron (advisory-locked, production-gated by a config flag) and
  auth-user deletion via a scheduled Supabase Edge Function holding the secret key as an
  Edge Function secret. NEVER via GitHub Actions, NEVER from preview code. Orphan deletion
  follows the per-table FK rules in RECOVERY SPEC; any user whose references do not reach
  zero after re-check is SKIPPED and left as a logged, visible orphan — failed cleanup is
  a visible state, never a silent failure.
- Error tracking: Sentry free tier for client errors (VITE_SENTRY_DSN, beforeSend scrubber
  active, PII off). Uptime: a free UptimeRobot monitor on /healthz (I click the signup; you
  prepare everything else).
- Status honesty: an "App status" line in Settings shows the connection chip state and the
  last successful sync time.

Testing & quality gates (CI on every push, GitHub Actions, free):
- Playwright E2E golden path: open landing → explore showcase → create a test class → join
  from a second context via the QR URL → post assignment → tick it → digest text renders →
  sign out → recover via EMAIL OTP → memberships intact. Must pass before merge to main.
  The golden path must NOT depend on any gated feature (see FEATURE GATES).
- Lighthouse CI budgets: a11y ≥ 95, performance ≥ 85 mobile, on landing + class home.
- Bundle size check (< 200 KB gzip initial), TypeScript strict + ESLint clean.
- RLS TEST SUITE (mandatory): for EVERY table, sign in as two different users and attempt:
  cross-class read, cross-class insert, cross-class update, cross-class delete, own-class per
  role (member/teacher/creator per the ROLE PERMISSION MATRIX), showcase class (read yes /
  write no), and Storage policies (upload into another class's path must fail). Passes before
  any feature ships. Includes RECOVERY FIXTURES (see RECOVERY SPEC).

The REAL entry point — WhatsApp in-app browser & Android WebView:
- Students will open our shared link INSIDE WhatsApp's browser. Desktop Playwright does NOT
  prove those contexts work. Create docs/device-lab.md — a manual checklist per context
  (WhatsApp Android browser, Android WebView, iOS Safari, iOS standalone): viewport/keyboard
  resize, IndexedDB + persistence, navigator.share + clipboard fallback, camera-app QR
  handoff, install button visibility, storage restore flow. Execute the full lab twice:
  during Jan 11–14 freeze and once more before submitting on Jan 15–16. Record results
  (pass/known-limitation) in the README — honest, not aspirational.

School-year lifecycle (Indian academic calendar):
- April = new session. Class creator gets Archive: class becomes read-only, export prompt,
  then "Start new session" clones the timetable into a fresh class (new code, empty work).
  Archived classes stay browsable indefinitely (media purged 30 days after archive — see
  retention table). The keep-alive job + recovery flow mean a class returns in July exactly
  as it left.

Open source & contribution (the mission):
- MIT license; CONTRIBUTING.md (how a 15-year-old can ship their first PR here), Code of
  Conduct, SELF-HOSTING.md (run ClassPulse on your own Supabase instance or any Postgres —
  for schools whose policy forbids shared clouds). Sustainability paragraph in the README:
  current cost ₹0 (free tiers + keep-alive); what changes at scale (Supabase Pro triggers,
  self-host as the escape hatch, maintainer-funded) — honest, no promises we can't keep.

Feedback loop:
- In-app "Feedback" sheet (feedback table, creator-visible, deleted after 90 days) and an
  in-app "What's new" changelog sheet. Students stay when they see the app listening.

## PLATFORM DECISION — web app (PWA-lite), no native app
- ClassPulse is a responsive WEB APP served from Vercel and opened by URL. It is NOT a
  Play Store app. README states the reasoning: app stores need fees, signing and review
  delays; a URL needs nothing, updates instantly, and runs on Android + iOS + school
  laptops + a judge's desktop from one codebase.
- App-feel: web app manifest (name, copper/gold theme colors, maskable icon), "Install
  ClassPulse" in Settings (hidden in contexts that don't support it), standalone display
  mode. iOS "Add to Home Screen" must work. iOS standalone storage is SEPARATE from Safari
  storage (by design) — the restore-or-recover flow handles first launch after install.
- Offline: offline-lite read cache is CORE; the offline WRITE queue is a gated feature
  (G3). Full service-worker PWA is STRETCH. If/when a service worker lands: never cache
  auth/token/OTP requests; version caches and purge old ones on activate; sw.js served with
  Cache-Control: no-cache; on update, prompt ("New version ready — reload?") instead of
  silent skipWaiting.

## AUTH DESIGN — anonymous-first, Google-optional (read before building auth)
Supabase fact that shapes everything: an anonymous user is an UNLINKED identity. Once its
session is lost, there is NO login flow that restores it — unless an identity (email/OTP or
Google) was linked while the session was alive. Our two recovery mechanisms are built around
this fact and are NEVER mixed.

The identity ladder, in order:
1. **DEFAULT — anonymous session, zero external dependencies.** signInAnonymously() on
   join/create; identity inside the class = nickname + emoji avatar. 2 taps, works on any
   phone, any network, no email, no Google, no age question (never ask birthdate in-app).
2. **OPTIONAL — email via 6-digit OTP typed in-app** (RESTORE-ORIGINAL-USER model). See
   OTP FLOW SPEC. This is the ONLY mechanism that restores the SAME user id on a new device.
3. **OPTIONAL — Link Google identity** via linkIdentity({ provider: 'google' }) for students
   who have Gmail on a personal device. Deliberately ABSENT from the landing page; lives only
   inside Settings. No "Sign in with Google" branding on public screens.
4. **RECOVERY CODE (MIGRATE-TO-NEW-USER model)** — for students with no email at all. Offered
   to EVERY member (not just creators) inside the "Save my access" sheet, and strongly
   recommended (skippable with an explicit "I understand the risk" tap) on class creation.
   A one-time 12-char code, stored hashed, shown once, printable. On a new device it performs
   a DATA MIGRATION to a fresh anonymous user — it does NOT and CANNOT restore the old
   session (an SQL RPC cannot mint GoTrue tokens; setSession() needs real Supabase tokens).
   Exact flow in RECOVERY SPEC. The "Recover access" entry point on the join screen requires
   NO existing session and works from a brand-new browser.
   CREATOR-ORPHAN MITIGATION: if a creator loses everything (no email, code lost), the class
   keeps working read-only but has no admin. Document a manual maintainer-assisted process in
   the README: the person contacts my email, proves association (class code + creator nickname
   + approximate creation date + member nicknames), and I run a one-off audited SQL transfer
   with a change_log entry. Honest small-scale operation, better than a dead class.

OTP FLOW SPEC (two different Supabase flows — never confuse them):
- "SAVE MY ACCESS" (upgrading the CURRENT anonymous user with an email): use
  auth.updateUser({ email }). Supabase sends the EMAIL-CHANGE verification code; the user
  types it in-app; the email attaches to the SAME user id. Verify on the production domain
  that this updates the existing identity and does NOT create a second user, using the
  email-change template. Test: user id identical before/after, memberships intact.
- EMAIL-CHANGE CONFIG TEST: where the email-change confirmation lands (old email, new
  email, or both) depends on the "Secure email change" setting. Test the SAVE MY ACCESS
  flow on a scratch/preview project AND on the production domain under the SHIPPED
  configuration — template setup alone is not proof; assert same user id before/after.
- "RECOVER ACCESS" via email (fresh device, user previously saved an email): use
  auth.signInWithOtp({ email }) + verifyOtp. Because that email is attached to the original
  user, this logs back into the SAME identity (restore-original). Verify no duplicate user
  is created for an existing email. This flow must never be used for the upgrade path, and
  the code path must never be advertised as "returns your old session".
- Rate limits: OTP requests capped at 3/hour/user client-side; Supabase's server limits stay
  in place; plain-language errors ("Too many tries — try again after some time").
- Tier 1 (build window): Supabase built-in email (free). Tier 2 (post-event): custom SMTP via
  Resend (one verified sending domain; document setup). SMS OTP REJECTED deliberately:
  per-message cost + India DLT registration ≠ ₹0-forever. State this in the README.
- Never log or echo OTP content; never cache auth/token/OTP requests.
- ABUSE STRATEGY (anonymous sign-ins can be abused; per-user throttles can be bypassed by
  creating new anonymous users — say this honestly): our join throttle is a FIRST-LINE
  DETERRENCE, not a guarantee. Layers: Supabase's built-in anonymous sign-in rate limits +
  join-RPC throttling + server-side cleanup of stale empty anon users + monitoring of join
  failure rates in Supabase logs during the first weeks. Escalation path if abuse appears:
  add Cloudflare Turnstile (free) on join/create and document the CSP additions. Do NOT
  preemptively add CAPTCHA — friction harms the 2-tap promise. Record the decision.
- FIRST-RUN OFFLINE: cold start with no network and no cache cannot create an account or join
  — show an honest offline screen ("You need one connection to join or create a class") with
  retry; if a cache exists, browse cached content normally. Never fake a joined state.

SHARED PHONE — PROFILE SWITCHER (core feature, gated — G2):
- Each sibling saves their session as a LOCAL profile (nickname + emoji chip), up to ~6 per
  device, each in its own storage namespace + an active-profile pointer.
- SWITCH CONCURRENCY GUARD (this is where wrong-sibling writes happen — treat as P0):
  * A monotonically increasing profileEpoch increments on every switch. Every async
    operation captures the epoch at start and MUST verify it before committing a write or
    mutating cache; a stale callback aborts silently and its queued write is returned to
    the queue instead of being written as the wrong sibling.
  * Switches are serialized through a single promise queue: await any in-flight token
    refresh before swapping; unsubscribe ALL realtime channels BEFORE the session swap;
    swap session via setSession; then re-subscribe and swap the cache namespace.
  * TWO TABS: listen via BroadcastChannel — if another tab switches the active profile,
    this tab shows "Profile switched in another tab" and goes READ-ONLY until the user
    confirms. Never allow two tabs to write as different siblings simultaneously.
- Sibling-proof privacy: check-offs and quiz attempts are per-user; no DMs anywhere;
  chips show only nickname+emoji. Display names unique per class.
- Private-mode / storage-blocked: degrades to single-session mode; app stays usable.

SESSION & STORAGE RESILIENCE:
- Two distinct caches, BOTH persistent: the session cache (identity) and the data cache
  (last-known class state for offline). Store queues and data caches in IndexedDB via a
  thin promise wrapper (idb, ~1KB) — NOT localStorage (5MB cap, sync API blocks main
  thread). localStorage holds only tiny session/profile pointers. Use an isolated IndexedDB
  database name (never shared defaults like keyval-store — extensions collide with them).
- IndexedDB availability check on first access: ad blockers and privacy settings block it
  entirely — if unavailable, set a flag, skip all persistence, keep the app usable
  in-session. Never fall back to storing large data in localStorage.
- THE GOLDEN RULE (ABSOLUTE RULE 3): if a saved session fails to restore, NEVER silently
  create a fresh anonymous user. Show a "Fix your access" screen offering, in order:
  (a) Recover via email OTP (restores the SAME identity) if an email was saved — this path
  must work with the session completely gone, from a brand-new browser; (b) Recover via
  recovery code (explicit migrate-to-new-user — the ONLY place where creating a new
  anonymous user is allowed, because the user explicitly asked for it and the old data
  migrates); (c) "continue as a new student" only after an explicit tap with a one-line
  explanation of what is lost.
- Access durability hint (universal, one-time per device, dismissible): "Your access on
  this device is safe until the browser clears it — save it now with an email code or a
  recovery code." (Mitigates Safari's 7-day no-visit purge, manual clears, storage-pressure
  eviction.) Ask for navigator.storage.persist() after first meaningful write; check
  navigator.storage.estimate() and warn quietly when quota is tight.
- Queued offline writes (gated G3) persist in IndexedDB (per profile + class namespace)
  with a schema version in every queue item. Flush triggers: online event,
  visibilitychange, app open.
- Cache keys versioned (cp.v1.*); stale namespaces cleared on boot.
- Return path UX: remember last active profile + class. Next visit opens a one-tap
  "Continue as <name> in <class>" resume card. /join?code=X while already a member routes
  straight to the class. Join-screen name conflicts: "Is that you? Recover access" + name
  variants — never block silently.

## FEATURE GATES (ship nothing that hasn't passed its gate; demo only what shipped)
- G1 RECOVERY-CODE MIGRATION: Phase-0 prototype + collision/role-transfer/attempts fixtures
  all green → ship. If not green by Jan 3: recovery = email OTP only; README and video drop
  the code-recovery claim.
- G2 PROFILE SWITCHER (incl. two-tab guard): rapid-switch + refresh-in-progress + two-tab
  + browser-restart tests green → ship. If not green by Dec 29: single-session mode; no
  switcher in the demo.
- G3 OFFLINE WRITE QUEUE + conflict resolution: queue idempotency + base_updated_at
  conflict-compare tests green → ship. Until then: offline = read-only cache + honest
  "you're offline — changes need a connection" (never a fake saved state).
- G4 ENCRYPTED BACKUPS: restore drill green UNDER THE FULL GATE (backup_reader dumps all
  rows despite RLS, restored row counts verified against the source, media gap documented)
  → enable + claim. Until then the README says "backup pipeline in progress" — no backup
  claim.
- G5 Web Push / service worker: stretch; never before core quality.
- G6 CLASSBRAIN (AI doubt bot): grounding test (every answer cites a real class note),
  daily rate-limit proof, AI-disclosure text, and "AI down → manual search still works"
  fallback green → ship. START only if core + Quiz Lab are green by Jan 6; HARD CUT Jan 14.
- G7 FOCUS TOGETHER: realtime presence count correct with 2+ devices, hidden-tab safe,
  zero extra connections beyond the class channel → ship. START only if core green by
  Jan 6; HARD CUT Jan 14.
- G8 DOUBT BOX: abuse tests (flag spam, moderation queue, no identity leak via RLS —
  the anonymous label must not be circumventable by any query) → ship. START only if
  core green by Jan 6; HARD CUT Jan 14.
- WINNER-EDGE RULE: G6–G8 are judges-proofed extras (2025 winner patterns), never
  pre-work for core. The demo video shows them ONLY if their gates passed.
Demo-honesty rule: the demo video only shows features whose gates passed.

## RECOVERY SPEC — recover_access(p_code) = migrate-to-new-user (P0, one tested transaction)
This RPC performs a DATA MIGRATION for the CURRENT session's user. It NEVER returns a
session and NEVER handles tokens. Client flow on "Recover access with code" (works from a
brand-new browser, no prior session needed):
  1. If no session exists, explicitly signInAnonymously() — allowed here ONLY because the
     user explicitly invoked recovery (this is not a silent recreation; ABSOLUTE RULE 3).
  2. Call recover_access(p_code). On success: reload class data; memberships, roles,
     check-offs and attempts are now attached to the current user. The class experience is
     identical — data is the recovery.
RPC body (security definer, ONE transaction, explicit merge rules):
1. Look up the recovery code by hash (constant-time compare), enforce single-use (used_at
   null) and attempt throttling (5 failed attempts/hour/user). Wrong/used/expired → plain
   error.
2. Reattach memberships: for each class_members row of the old user (resolved via
   recovery_codes):
   - If the target (current) user is NOT a member of that class → move the row (keep role,
     including creator; keep display name/avatar).
   - If the target IS already a member (collision) → drop the old row, keep the target's
     membership; if the old row had role 'creator' and the target's is 'member', promote the
     target to creator (transfer). Never violate unique(class_id, user_id).
3. Reattach personal rows: assignment_done and quiz_attempts move with
   ON CONFLICT (assignment_id, user_id) / (quiz_id, user_id) DO NOTHING (never duplicate).
4. Reassign ownership references created_by/edited_by/uploaded_by on classes, assignments,
   notices, note_files, events, quizzes, timetable_periods, day_overrides from the old user
   to the target user (so later orphan deletion cannot leave dangling references or fail on
   foreign keys).
5. Write a change_log entry documenting the migration (no sensitive values); mark the code
   used_at.
6. Mark the old auth user ORPHANED (orphans table: user_id, marked_at). Do NOT delete the
   auth user here — auth-user deletion is admin-API work done by the scheduled Edge
   Function (see ADMIN/DESTRUCTIVE JOBS). EVERY table referencing auth.users needs an
   explicit rule so deletion cannot fail or strand data (ownership tables in steps 2–4
   are already covered; these are the rest):
   - join_requests.user_id → DELETE the old user's rows (stale pending requests have no
     value after migration).
   - feedback.user_id → REASSIGN to the target user (creator keeps the feedback trail).
   - recovery_codes.user_id → REASSIGN to the target user (audit trail stays FK-valid;
     the used code stays traceable).
   - change_log.changed_by → REASSIGN old→target (audit continuity; never delete history).
   - orphans.user_id → the orphan row itself FK-references the auth user: the Edge
     Function deletes the orphan row FIRST, then the auth user, in one transaction.
   Rules run in ONE Edge-Function transaction after a dry-run re-check; if any table
   still references the user, that user's deletion is SKIPPED (logged, visible orphan).
7. TESTS (G1 — block shipping until green): collision fixture (target already member of one
   class, creator of another), role-transfer fixture, done/attempts conflict fixture,
   migrate after a simulated storage wipe from a fresh browser context, orphan cleanup after
   7 days, a full two-user RLS pass again, and an FK-COVERAGE TEST: enumerate EVERY foreign
   key referencing auth.users (pg_constraint) and assert each one has an explicit
   reassign/delete/retain rule in the migration — the test FAILS if any table adds a user
   reference without a cleanup rule. A cleanup dry-run must leave zero dangling references.

## ROLE PERMISSION MATRIX (the single source for RLS + UI; no contradictions allowed)
- Timetable + day_overrides: view = all members; insert/update/delete = creator + teacher
  ONLY. Members request corrections via flag-for-review (creator sees the flag queue).
- Assignments: post = all members; edit/delete own; creator/teacher can delete any.
- Notices + events: post = all members; edit/delete own; creator/teacher can delete any;
  pin = creator + teacher.
- Note files: upload = all members; delete own; creator/teacher can delete any.
- assignment_done: own rows only. quiz attempts: own rows only; public_score opt-in.
- Quizzes: create = all members; questions editable by quiz creator until first attempt.
- Class admin (rotate code, approval toggle, rename members, transfer creator, export,
  archive, delete class): creator only. change_log read: creator only.
- RLS description text must match this matrix exactly; the two-user test suite verifies it.

## OFFLINE CONFLICT MODEL (idempotency ≠ conflict resolution — P0, gated G3)
- ON CONFLICT DO NOTHING only makes repeated INSERTs safe. It does NOT resolve competing
  edits, deletes, or stale updates. The explicit model:
  * Every EDITABLE table (assignments, timetable_periods, day_overrides, notices, events,
    quizzes) carries updated_at maintained by a shared set_updated_at trigger — verified in
    migrations (note_files is immutable: inserts and deletes only, no conflict surface).
  * Queue items carry: row uuid, op ('insert'|'update'|'delete'), full payload for
    insert/update, and base_updated_at (the row's updated_at the client last saw).
  * Server apply rules (via RPC or guarded writes): insert → ON CONFLICT DO NOTHING.
    update → apply ONLY if row.updated_at = base_updated_at (compare server-side);
    otherwise return a CONFLICT result. delete → succeed if row missing (idempotent);
    if row.updated_at > base_updated_at → CONFLICT result; else delete.
  * CONFLICT results surface the resolution UI: "Edited meanwhile — keep mine / take the
    class version". Resolution writes carry a fresh base_updated_at.
  * Class-admin toggles (approval, archive, code rotation) are creator-only and rare —
    excluded from the queue; they simply require connection.
  * Every flush logs queue depth + sync latency to the status line (observability).

## DEMO MODEL — showcase + personal sandboxes (no shared writes, no races)
- The shared "10-DEMO" showcase class is READ-ONLY for everyone: any signed-in user can
  SELECT its data; NOBODY except the seed admin can write. RLS enforces this explicitly
  (no writes via any table, Storage included).
- "Make it yours" clones the showcase into a PERSONAL SANDBOX: a full demo class (data
  copied) owned by the current user with is_demo=true — they can edit/destroy anything
  inside it, and it affects nobody else. Sandbox creation must be fast (< 3s) via a
  security-definer RPC clone_demo_class().
- Personal sandboxes auto-expire after 24 hours (created_at on demo_flags). Nightly cleanup
  deletes expired sandboxes inside pg_advisory_xact_lock, production-gated (config flag),
  server-side only (pg_cron / scheduled Edge Function) — never from Actions or preview.
- No nightly wipe of shared data exists — the race between cleanup and explorers is
  impossible by design.

## REALTIME & CONNECTION DISCIPLINE (Supabase free tier is tight — respect it)
- Free-tier limits: ~200 concurrent realtime connections, ~100 messages/second. Design for it.
- ONE Supabase client instance per browser tab; ONE channel per class per tab; server-side
  filters (class_id) on every subscription.
- supabase-js ALREADY auto-reconnects with backoff: do NOT hand-roll reconnection loops.
  Drive UI state ONLY from subscription statuses (SUBSCRIBED / CHANNEL_ERROR / TIMED_OUT /
  CLOSED) → a quiet connection chip.
- Cleanup discipline: supabase.removeChannel() on every unmount, navigation, profile switch
  and modal close. Leaked channels are the #1 cause of hitting connection limits.
- Hidden-tab handling without resync storms: disconnect realtime after a grace period when
  document.hidden; on visible, reconnect, then a SINGLE debounced cache catch-up (cap one
  catch-up per 30s) with a random 5–15s jitter stagger so a class of 40 returning from
  lunch doesn't stampede. Fallback: on persistent CHANNEL_ERROR/TIMED_OUT, slow poll
  (30–60s while visible) instead of silently dead updates; report once.
- RLS performance: wrap auth.uid() as (select auth.uid()) in policies; index every policy
  column; keep policies cheap (they run per subscriber per change).

## ADOPTION & EQUALITY PRINCIPLES (these override feature ambition)
1. **Never an empty app.** The showcase + one-tap personal sandbox = everyone sees a living
   product instantly.
2. **Joining = 2 taps.** Code + nickname + emoji. No email, no password, no wall; upgrades
   never block or nag.
3. **Feed WhatsApp, don't fight it.** One-tap "Share to WhatsApp" on digests and cards.
4. **Works on 2G and a shared phone.** Offline-lite + profile switcher are core. Test at
   400 kbps.
5. **The timetable is a living lie.** Per-date overrides (substitution/free/extra/holiday/
   exam) — creator/teachers change today in one tap; members flag corrections.
6. **Trust model.** Last-edited-by on everything; creator one-tap undo (5-minute window via
   change_log); join-approval toggle; code rotation; flag-for-review.
7. **No shame mechanics.** Quiz attempts private by default; opt-in ranged leaderboard;
   duplicate-homework hint.
8. **EQUALITY BY DESIGN — one tier, no classification.** No premium tier, no lite mode, no
   ads; every shipped feature runs on free tiers (honest ₹0-MVP claim — ABSOLUTE RULE 2).
   Adaptations are AUTOMATIC (data saver; hero pauses on battery saver) or
   UNIVERSAL (Hindi/English, text size, read-aloud, dark mode — settings every student sees).
   Never label a demographic mode.
9. **Minimum personal data.** Nickname + emoji only; no DMs; no age asked; export JSON/CSV.

## PRODUCT — ClassPulse 2.0: one shared brain for every classroom
Indian school classes coordinate through chaotic WhatsApp groups: homework gets forgotten,
timetable changes get lost, nobody knows what's due tomorrow. ClassPulse fixes it with ONE
class code. One student creates "10-B", enters the timetable once, classmates join in two
taps — the whole class shares one live source of truth. The app is the brain; WhatsApp
stays the mouth.

SINGLE-PRODUCT FOCUS (locked — no multiproject, ever): ClassPulse does ONE job — one
class, one shared brain, one kind of user (students, with their teacher reading along
via the quick view). It is NOT a platform for every category, and it never spawns
second products, modes, or verticals (no marketplace, no public community feed, no
separate portal for schools/parents/anyone else). Every feature — core, combo, gated
or stretch — must serve that same single class context. A feature idea that starts a
second product is CUT, however attractive it sounds. Depth in one job beats breadth
in ten.

### CORE MVP — must be demoable end-to-end by Dec 26 (the must-ship scope)
1. **Class codes** — create class (name + 6-char join code + QR join URL) + join via
   throttled RPC; class switcher; showcase read-only + personal sandbox clone;
   email-OTP recovery (restore-original) working end-to-end.
2. **Live shared timetable** — weekday periods, creator/teacher editable with
   last-edited-by, member flag-for-review, per-date overrides including holidays/exams,
   "now / next" from SERVER time in IST.
3. **Deadline radar** — ranked urgency (calm → due soon → overdue), icons + text never
   color-only, personal check-off, duplicate hint, WhatsApp share.
4. **Notices + notes shelf** — pinned notices with on-device "Read aloud"; notes/photos
   (≤5 MB enforced by Storage bucket limit, client-side compress to ≤300 KB, one-tap canvas
   "Enhance" filter), plain-text notes as equal citizens, storage meter, pinned first.
5. **Offline-lite** — IndexedDB read cache, honest offline states, graceful when school
   WiFi blocks cloud domains. (Write queue = G3.)
Gated but core-track: PROFILE SWITCHER (G2), recovery-code migration (G1) — target Dec 29.

### COMBO FEATURES — weeks 3–4, ONLY if core is solid
6. **AI Quiz Lab** ⭐ — paste notes → MCQ quiz via Supabase Edge Function (key server-side
   only, model + prompt documented, per-class daily rate limit, generated once shared
   class-wide). Manual builder is a first-class fallback. Private attempts; opt-in ranged
   leaderboard.
7. **Teacher quick view** — minimal read-only view (timetable + radar + notices) from a
   share link; designed for a teacher with 4 minutes before the bell.
8. **Exam & Opportunity board** — events ('exam'|'opportunity'|'community'), occurs_on,
   remind_on, link, WhatsApp share ('community' = local events: library camp, scholarship
   deadline, blood-donation drive — the "Community Life" half of the theme).
9. **Daily digest** — "Tomorrow" card in-app AND as plain-text WhatsApp share.
10. **Hindi/English toggle** — key screens translated; i18n scaffolding from Day 1.
11. **Export + Archive** — JSON/CSV export; Archive + "Start new session" clone for April.
12. **Anonymous Doubt Box** (gated — G8) — any member asks a doubt WITHOUT showing their
    name (shy students finally ask); answers visible to the class; creator/teacher
    moderation + flag; no DMs, no identity reveal, ever.
13. **Focus Together** (gated — G7) — creator starts a 25-min class focus session; live
    participant COUNT via the existing realtime channel (presence only, never who is
    doing what); collective class streak ("6 sessions this week"). Zero new infra.
14. **ClassBrain — AI Doubt Bot** ⭐ (gated — G6) — ask a doubt, answered from THIS class's
    own notes/notices via pgvector + Edge Function (server-side key, free-tier model),
    every answer cites its source note; opt-in per class; strict daily rate limit; AI
    disclosure in README. Manual search stays first-class if the AI is down.
15. **Timetable → Calendar (.ics)** — one tap exports/subscribe URL puts the timetable
    into the phone's Google Calendar (client-generated .ics, no backend).

### STRETCH — only if ahead; never at the cost of core quality
Web Push (VAPID + service worker, excluding auth paths) · PWA install polish · custom
SMTP/Resend OTP tier · more languages · dyslexia-friendly reading setting · optional
GradBuddy API sponsor-track (skip if it complicates the demo).

## TECH STACK (decided — do not swap without asking)
- Vite + React + TypeScript (strict), Tailwind CSS, Framer Motion (reduced-motion fallbacks).
- Supabase: Postgres, Auth (anonymous-first + OTP/Google upgrades + recovery codes + custom
  auth storage for local profiles), Realtime (per-class channels, status-driven UI),
  Storage (bucket-level size/type limits enforced server-side), Edge Functions, pg_cron,
  RLS everywhere, security-definer RPCs. Region ap-south-1. New publishable/secret key
  scheme preferred (see SECRETS & KEY NAMING). Timestamps stored UTC; user-facing times in
  IST via one date utility; unit tests around midnight boundaries, clock skew, and override
  precedence (day_overrides beat the base grid; never rank urgency from a device clock —
  server time fetched at load and kept monotonic via a performance.now() offset is the
  only truth. OFFLINE HONESTY: a cached server time goes stale — after it does, urgency
  is an ESTIMATE; the radar shows a visible "offline — times approximate" badge instead
  of pretending live accuracy, and exact urgency resumes on reconnect).
- IndexedDB via idb wrapper for caches/queues; localStorage for tiny pointers only.
- Hosting: Vercel + vercel.json security headers + /api/healthz function. No heavy deps:
  no Three.js/WebGL, no UI kits, no QR/scanner libraries (camera-app QR URLs), no
  moment/luxon. Icons: Lucide (MIT). Initial JS < 200 KB gzip. Hero canvas is Canvas 2D.
- Data saver: Network Information API applied automatically — compressed images only,
  static hero, no autoplay; pause hero + realtime on document.hidden and battery saver.
- npm run seed seeds the showcase class + demo admin (idempotent, production-env gated).
- Secrets via .env (gitignored) + .env.example placeholders.

## SECURITY HARDENING (OWASP-lite, sized to a student app)
- XSS: React's escaping is the default — ZERO dangerouslySetInnerHTML (audit on every PR).
  All user-generated content renders as text only. Link fields validate to http/https
  allowlist (javascript:, data:, vbscript: rejected). SVG uploads are BANNED; uploads
  validated by magic bytes client-side AND enforced server-side via the Storage bucket's
  allowed MIME types + 5MB file-size limit (client checks are UX, server limits are law).
  Uploaded files render via <img>/download from Storage URLs — never inline HTML execution.
- Authorization = RLS everywhere + AUDITED security-definer RPCs. Every RPC: SECURITY
  DEFINER, fixed search_path (SET search_path = public), explicit GRANT EXECUTE to exactly
  the intended roles (revoke from public where appropriate), full input validation, its own
  internal authorization checks, minimal surface, and coverage in the two-user test suite.
  An RPC is a deliberate, documented exception to RLS — never a convenience bypass.
- Joining only via security-definer RPC join_class(p_code): code validation, 10 failed
  attempts/hour/user (first-line deterrent, not a guarantee — see ABUSE STRATEGY), atomic
  insert, plain-language errors. Codes never SELECTable.
- Session tokens live in localStorage (supabase-js default) — an accepted, documented
  tradeoff for this threat model (anonymous identities, minimum personal data, no payments),
  mitigated by React escaping, CSP, no third-party scripts, no admin surface. Document
  honestly in the README security section.
- No verbose SQL/stack-trace errors in the UI; dev-only console logging that never includes
  row content, emails, tokens, or OTPs (public CI logs make this a hard rule).
- Validate payload shapes client-side; server truth is RLS + explicit column inserts.
- CSP + nosniff + frame-ancestors headers via vercel.json (Day 1) — then VERIFY against the
  real deployed flows (websocket, uploads, OTP, Google link) and iterate (see Vercel section).

## DESIGN SPEC — "Paper Pulse" (pixel-perfect, canvas-2D hero)
Concept line: A warm, focused app for school classes, carrying a living paper heartbeat —
a copper pulse line that travels the screen like a class's day, over warm paper, ink type
and a gold horizon.

Design tokens (CSS custom properties — the single source of visual truth):
- Light "Paper" theme: bg #FDFBF7 · surface #FFFFFF · ink #241B14 · muted #6B5D4F ·
  copper #C0714C · gold #D9A94E · radar red #D64541 · success #3E7C4F.
- Dark "Ink" theme: bg #17130F · surface #221B15 · text #F5EFE6 · same copper/gold accents;
  every pair re-verified for contrast ≥ 4.5:1. Default follows system; universal setting.
- 4px spacing grid; radius tokens (4/8/12/999); two elevation shadow tokens; motion tokens
  (160ms/300ms/spring) — no magic numbers. Type scale 1.25, 320px-safe, tabular numerals,
  system Devanagari fallback (do NOT ship a Hindi webfont). Universal text-size setting
  (85%–125%) that never breaks layout. Touch targets ≥ 44px; primary actions in bottom
  sheets on phones.
- Component state matrix (enforced in review): default, hover, focus-visible, active,
  disabled, loading, error, empty, offline. Loading = skeletons shaped like content (never
  spinners); empty states = one-line explanation + one inline-SVG illustration + the filling
  action; error = plain language + retry.

Landing hero — "the pulse" (Canvas 2D only):
- One canvas, DPR-capped (≤2), pixel area capped on small screens; ONE rAF clock for the
  whole page; IntersectionObserver pauses when off-screen; document.hidden and battery
  saver pause all; data saver renders the static tier immediately.
- A copper pulse line runs horizontally across the hero, drawn as a Catmull-Rom path whose
  y-offset is a composite of 2 sine harmonics: y(x,t) = A1·sin(0.9x + t·1.1) +
  A2·sin(2.3x − t·0.7), A1 = 6px, A2 = 3px. A gold "heartbeat" spike travels the line:
  spike(x,t) = 18px·exp(−((x − v·t mod W)²)/(2·28²)) where v ≈ 90px/s.
- Story beats (τ seconds, time-based intro, NOT scroll-locked):
  τ 0.0–0.3 · line grows from left with a soft 6% tip fade;
  τ 0.3–1.2 · heartbeat spike appears and makes its first full crossing;
  τ 1.2–2.0 · headline words scramble-in over the line (per-glyph, 20–40ms stagger) while
  the sub-line fades up 12px;
  τ 2.0+ · idle loop: line flows continuously; pointer proximity raises local amplitude ×2
  with ease-out decay (radius 120px, lerp 0.12/frame);
  scroll τ: amplitude tightens to 40% and a radar ring radiates from the CTA once
  (600ms, opacity 0.5→0).
- Frame budget: ≤16ms on a 2019-class Android; if the last 30-frame average exceeds 14ms,
  auto-degrade tier 1 (single harmonic, halved spike speed); tier 2: static line with a
  CSS-drawn gold dot. prefers-reduced-motion renders tier 2 immediately.

In-app motion (CSS transforms/opacity only — no JS animation loops on app screens):
- Section divider: a 2px pulse-line SVG that "beats" once when it scrolls into view.
- Radar cards: urgency ring (conic-gradient) animates stroke-dashoffset once on mount;
  due-soon cards get a slow 3s breathing ring; overdue uses radar red + clock icon.
- Done-toggle: 180ms spring scale 0.92→1 with ink strike-through wipe (left→right).
- Screen transitions: 160ms fade + 8px rise. Every animation has a reduced-motion static
  equivalent; nothing animates color/layout; zero per-frame React state updates.

Screens (mobile-first, 320px minimum, keyboard operable, visible focus, skip link):
1. Landing: pulse hero + "One code for your whole class" + Create / Join / **Try the demo**.
   NO sign-in buttons on the landing. Returning visitors get the resume card. Footer:
   privacy, terms, feedback, changelog.
2. Join screen: code (pre-filled from QR URL) + nickname + emoji picker; "Recover access"
   link; profile chips if this device has saved profiles; honest offline screen if cold and
   disconnected.
3. Class shell: header with class switcher + PROFILE SWITCHER (emoji chips, "Add profile")
   + settings sheet (theme Paper/Ink/system, language, text size, data saver status, Save
   my access — universal options).
4. Class home: today's adjusted timeline (now / next), quick actions, pinned notices
   (Read aloud), digest share.
5. Timetable: week grid + editor (creator/teachers) + "adjust today"
   (substitute/free/double/holiday/exam) + member "flag a correction" flow;
   last-edited-by chips; undo bar.
6. Deadline radar: ranked cards with urgency rings, done toggle, duplicate hint, share.
7. Notices & notes: two tabs, upload progress + Enhance filter + size guard, storage
   meter, flag-for-review.
8. Quiz Lab: paste → generate (shared class-wide) → private attempt → opt-in ranged
   leaderboard; manual builder always available.
9. Teacher quick view: read-only timetable/radar/notices, big type, printable.
10. Board: exam/opportunity list with month filter + WhatsApp share.
11. Digest: tomorrow card, in-app and WhatsApp text preview, share button.
12. Settings/creator: join code + QR + rotate, approval toggle, members (rename), export,
    leave class, transfer creator, recovery code (re-generate), archive + new session.
13. /poster: printable A4 poster (QR + join code + class name, Paper Pulse styling).
14. Privacy + Terms pages (EN/HI, with the retention table), Feedback sheet, "What's new".
Pixel-perfect QA matrix (docs/qa.md, walked before every milestone): widths
320/360/390/768/1280/1920 · 200% zoom · max text-size · long Devanagari strings ·
landscape phones · dark Ink theme · both data-saver tiers · keyboard-only walkthrough ·
contrast both themes ≥ 4.5:1 · Lighthouse a11y ≥ 95.

## DATABASE DESIGN (refine freely, then commit migrations + apply via connector)
- classes: id uuid pk · code text unique (6-char unambiguous alphabet, retry on collision) ·
  name text · join_approval bool default false · archived_at timestamptz null ·
  created_by uuid · created_at timestamptz
- class_members: id · class_id fk · user_id fk (auth.users) · display_name text
  (unique per class) · avatar_emoji text · role text ('creator'|'teacher'|'member') ·
  joined_at · unique(class_id, user_id)
- join_requests: id · class_id fk · user_id fk · display_name · avatar_emoji ·
  status text ('pending'|'approved'|'rejected') · created_at · unique(class_id, user_id).
  Flow: join_class RPC returns 'pending' and inserts here when join_approval is on;
  members may insert/update only their OWN request; creator approves/rejects (approve =
  insert class_members + mark request, in one RPC transaction).
- timetable_periods: id · class_id fk · weekday smallint 0–6 · start_time time · end_time
  time · subject text · teacher null · room null · edited_by fk · updated_at ·
  unique(class_id, weekday, start_time)
- day_overrides: id · class_id fk · date date · kind text ('substitution'|'free'|'extra'|
  'holiday'|'exam') · period_index int null · subject text · teacher null · room null ·
  edited_by fk · updated_at · unique(class_id, date, period_index) PLUS a partial unique
  index ON day_overrides(class_id, date) WHERE period_index IS NULL (whole-day rows:
  holiday/exam must be period_index NULL; substitution/free/extra must be period-level —
  enforce the kind/period_index pairing with a CHECK constraint).
- assignments: id · class_id fk · created_by fk · subject text · title text · details null ·
  due_at timestamptz (UTC) · created_at · updated_at (editable table)
- assignment_done: id · assignment_id fk · user_id fk · done_at · unique(assignment_id,
  user_id)
- notices: id · class_id fk · created_by fk · title text · body text · pinned bool ·
  link_url null (validated) · flagged bool default false · created_at · updated_at
- note_files: id · class_id fk · uploaded_by fk · storage_path text · title text ·
  kind text ('image'|'pdf'|'text'|'other') — SVG excluded server-side · size_bytes int ·
  flagged bool default false · created_at (immutable — no updated_at, no edits)
- events: id · class_id fk · created_by fk · kind text ('exam'|'opportunity') · title text ·
  occurs_on date · remind_on date null · link_url null (validated) · updated_at
- quizzes: id · class_id fk · created_by fk · source_excerpt text · model text null ·
  generated_by_ai bool · created_at · updated_at
- quiz_questions: id · quiz_id fk · idx int · prompt text · options jsonb · correct_idx int
- quiz_attempts: id · quiz_id fk · user_id fk · score int · total int · public_score bool
  default false · created_at · unique(quiz_id, user_id)
- recovery_codes: id · user_id fk · code_hash text · used_at null · created_at
- orphans: user_id uuid pk · marked_at timestamptz (Edge Function deletes auth users after
  7 days + zero-reference re-check)
- change_log: id · table_name text · row_id uuid · changed_by fk · change jsonb · created_at
- feedback: id · class_id fk null · user_id fk · message text · created_at · status text
  default 'open' (rows deleted after 90 days — matches the retention table)
- demo_flags: class_id fk · is_demo bool · is_showcase bool · owner_user_id uuid null ·
  created_at (showcase = read-only shared seed; personal sandboxes expire after 24h)
- app_config: key text pk · value jsonb (production-gate flag for destructive jobs)
- GATED-FEATURE TABLES (committed ONLY when their gate starts, never pre-created):
  doubts (id · class_id fk · user_id fk — never exposed via RLS/SELECT to non-admin
  except as "asked anonymously" · question text · answer text null · flagged bool ·
  created_at) · focus_sessions (id · class_id fk · started_by fk · started_at · ends_at ·
  participant_count derived from channel presence, not stored per-user) ·
  quiz/notes embeddings live in a pgvector column added by the G6 migration.
- SHARED set_updated_at trigger function applied to every editable table.
- RPCs (security definer, hardened per SECURITY HARDENING): join_class(p_code) throttled
  (handles both direct join and join_requests); recover_access(p_code) = migrate-to-new-user
  transaction (RECOVERY SPEC — never returns a session); clone_demo_class(); archive_class +
  new_session clone; ping() for /healthz; server now() helper. Idempotent inserts via
  client-generated UUID PKs + ON CONFLICT DO NOTHING; updates/deletes via the
  base_updated_at conflict model.
- BACKUP ROLE: migration creates backup_reader (LOGIN, SELECT-only on schema public, ALTER
  DEFAULT PRIVILEGES) — used exclusively by the nightly backup workflow.
- RLS + ROLE PERMISSION MATRIX: readable iff class_member (showcase = read-only SELECT for
  any signed-in user; personal sandboxes readable/writable ONLY by their owner); inserts
  require membership (joins only via RPC); updates/deletes exactly per the matrix; codes
  never SELECTable; Storage: notes bucket scoped by class_id path prefix, member-read,
  member-write, MIME allowlist + 5MB bucket limit enforced server-side. PERFORMANCE: wrap
  auth.uid() as (select auth.uid()); index every policy column.

## DOCUMENT MAP & PHASE DISCIPLINE (fight spec-length drift)
- This brief is long on purpose; on the FIRST planning commit, split it into committed
  docs so nothing gets lost mid-build: docs/MISSION.md (this brief, verbatim, master) ·
  docs/SECURITY.md (SECURITY HARDENING, RPC hardening rules, backup credentials model) ·
  docs/AUTH-RECOVERY.md (AUTH DESIGN, OTP FLOW SPEC, RECOVERY SPEC, PROFILE SWITCHER,
  session/storage resilience) · docs/OPERATIONS.md (healthz, keep-alive, backups, admin/
  destructive jobs, monitoring) · docs/QA.md (QA matrix, device lab, test matrix, gates).
  Keep all five in sync when a rule changes; docs/MISSION.md stays the master copy.
- At the START of every working session: identify the CURRENT PHASE and its GATE from
  BUILD ORDER, state it in one line, then implement ONLY that phase's requirements. Never
  claim or demo a feature whose gate has not passed (same rule as FEATURE GATES).

## BUILD ORDER & MILESTONES (IST dates)
- PRE-WINDOW (now → Dec 19, 9:30 PM IST): FIRST re-check the official rules and CONFIRM
  that pre-window planning commits to a public repo are allowed — labeling something
  "planning" is not permission. If allowed: planning artifacts ONLY in the new public
  repo `classpulse` — README plan, LICENSE (MIT), docs/ (DOCUMENT MAP below), .env.example,
  tool configs. No application source, no Supabase project, no tables; commits labeled
  planning. If the rules are silent or forbid pre-window commits: keep all planning
  artifacts LOCAL until the window opens and note that decision in the README. The
  application-code gate (ABSOLUTE RULE 1) applies regardless.
- PHASE 0 — ARCHITECTURE VALIDATION (Dec 19, after window verification → Dec 21): create
  the Supabase project + all migrations, then clear THREE GATES BEFORE any feature code:
  (a) recovery migration prototype on a scratch schema with the RECOVERY SPEC fixtures;
  (b) the two-user RLS harness running on ONE table end-to-end (then extended to ALL);
  (c) backup drill script: pg_dump via backup_reader (with its permissive SELECT policies)
  → age-encrypt → restore into a scratch project → verify restored row counts equal the
  source → document the media gap. All three green = architecture proven. Then scaffold app, Supabase client + env
  via connector, AUTH CONFIG CHECKLIST verified on production, vercel.json headers +
  /api/healthz, routing, design tokens (both themes), i18n scaffolding, pulse-hero canvas,
  README + PROGRESS.md.
- By Dec 24: anonymous auth + join/create RPC + class switcher + showcase read-only +
  personal sandbox + RLS suite green on ALL tables + two-device QR join test + Playwright
  golden path in CI.
- By Dec 26: timetable + overrides + deadline radar with server-time urgency (CORE MVP
  DEMOABLE — the must-ship scope).
- By Dec 29: G2 profile switcher (or honest single-session fallback) + G1 recovery-code
  migration (or email-OTP-only fallback).
- By Jan 3: notices/notes (Enhance, Read aloud, storage meter) + offline-lite (cache core +
  G3 write queue if green) + npm run seed + keep-alive job + G4 encrypted backups live +
  Privacy/Terms + Lighthouse CI + polish pass #1.
- By Jan 10: Quiz Lab + Teacher quick view + Board + digest/WhatsApp share + Hindi toggle +
  Export + Archive + /poster + Feedback & changelog + Sentry (scrubbed). WINNER-EDGE
  gated features (G6–G8) start ONLY if all of the above are green by Jan 6 — hard cut
  Jan 14; a polished core beats a half-built AI demo every time.
- Jan 11–14: feature freeze; final restore drill; device-lab pass #1 (WhatsApp browser,
  WebView, iOS Safari, standalone); pixel-perfect QA matrix walks; test matrix: 400kbps +
  real low-end Android + battery saver + airplane-mode offline + wrong device clock +
  two tabs + private mode + IndexedDB-blocked + profile-switch leak + rapid switching +
  refresh-in-progress + offline queue conflicts + RLS suite re-run + CSP-verified flows;
  ₹0 statement finalized.
- Jan 15–16: device-lab pass #2 → record demo video (gate-honest) → submit on Devpost EARLY
  → test every public link.
- Jan 17: buffer. HARD STOP: Jan 18, 4:00 PM CST (3:30 AM IST Jan 19).

## SUBMISSION REQUIREMENTS (do not improvise)
- Devpost form: title, description, public repo URL, 2–3 min demo video, team members,
  AI-use disclosure, statement that all work was built inside the window.
- Video script: (1) FIRST LINE: "Middle/High School division, Cosmo Hacks 2026" ·
  (2) WhatsApp-chaos problem in 15s · (3) live demo: open showcase → make it yours → create
  real class → join from second device via camera-app QR → adjust today → radar goes red →
  Enhance a blackboard photo → notice read aloud → quiz → WhatsApp digest → "two siblings,
  one phone" profile switch (only if G2 passed) → recovery: email OTP restore, or code
  migration "no email needed" (only if G1 passed) → anonymous doubt asked + answered
  (only if G8 passed) → focus session with live count (only if G7 passed) · (4) one
  architecture slide (Supabase
  realtime + RLS-tested per table + conflict-aware offline queue + encrypted nightly
  backups + "no registration required — an anonymous session is created in the background;
  no premium tier — every student gets everything") · (5) what's next: "this ships
  after the hackathon — open source, self-hostable, built by a student for students".
  Under 3 minutes. Only gate-passed features appear on screen.
- README sections: what/why · features · screenshots/GIF · architecture · auth design
  (anonymous-first, Google optional, SMS rejected, both recovery models explained) ·
  recovery & data migration · security (RLS test suite, audited RPCs, XSS rules,
  server-side upload limits, CSP, token tradeoff) · privacy & DPDP posture with the
  retention table · production commitments (backups incl. the documented media gap,
  keep-alive verification, monitoring, CI, device-lab results) · equality-by-design · sustainability · setup (.env.example) ·
  live link + "Judge's tour: open the URL, tap Try the demo — no registration required;
  an anonymous session is created in the background" · self-hosting + contributing ·
  AI-use disclosure · prior-work disclosure · team · license (MIT).

## WORKING AGREEMENTS
- Commit small and often with clear messages. Commit history IS our integrity proof.
- Every feature ships with: loading, empty, error, offline states; mobile check; keyboard
  check; dark-theme check; RLS tests where authorization changed.
- npm run build must pass; CI (E2E + Lighthouse + bundle) must pass; unit tests where they
  pay (code generator, urgency + midnight + clock skew + override precedence, digest
  builder, timetable now/next, compression helper, join throttle, profile epoch swap,
  queue idempotency + conflict compare, recovery migration rules).
- Never touch my other repositories or cloud projects.
- Priority near deadlines: working core demo > video > Devpost form complete.
- PROGRESS.md updated daily; remind me of workshop times in IST under 12 hours out.

Start by: (1) stating which connectors you actually have (if none, say so plainly and
follow ABSOLUTE RULE 4 throughout), (2) confirming this brief back in 10 bullet points,
(3) checking repo state and today's date against the milestones and the pre-window gate,
(4) proposing the next concrete step (pre-window planning now; Phase-0 validation plan for
Dec 19), then (5) build strictly in window order.
