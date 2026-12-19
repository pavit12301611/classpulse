# BUILD PLAN (extract from 01-MISSION.md — master wins on divergence)

All dates IST. Handoff prepared mid-December 2026 (Dec 14–18). **FIRST ACTION: verify
today's actual date/time.** Window opens **Dec 19, 9:30 PM IST** (10:00 AM CST) and
closes **Jan 18, 2027 4:00 PM CST** (= 3:30 AM IST Jan 19). Verify against the Devpost
countdown at build start.

## PRE-WINDOW (now → Dec 19, 9:30 PM IST)
- FIRST re-check official rules and CONFIRM pre-window planning commits to a public
  repo are allowed — labeling something "planning" is not permission.
- If allowed: planning artifacts ONLY in the new public repo `classpulse` — README plan,
  LICENSE (MIT), docs/ (copy 00–09 from this handoff package), .env.example, tool
  configs. NO application source, NO Supabase project, NO tables; commits labeled
  planning.
- If unclear/forbidden: keep planning artifacts LOCAL until the window opens; note the
  decision in the README. The application-code gate applies regardless.

## PHASE 0 — ARCHITECTURE VALIDATION (Dec 19, after window verification → Dec 21)
Create the Supabase project ("classpulse-prod", region ap-south-1/Mumbai) + all
migrations, then clear THREE GATES BEFORE any feature code:
(a) recovery migration prototype on a scratch schema with the RECOVERY SPEC fixtures;
(b) the two-user RLS harness running on ONE table end-to-end (then extended to ALL);
(c) backup drill script: pg_dump via backup_reader (with its permissive SELECT
policies) → age-encrypt → restore into a scratch project → verify restored row counts
equal the source → document the media gap.
All three green = architecture proven. THEN scaffold app, Supabase client + env, AUTH
CONFIG CHECKLIST verified on production, vercel.json headers + /api/healthz, routing,
design tokens (both themes), i18n scaffolding, pulse-hero canvas, README + PROGRESS.md.

## MILESTONES
- **By Dec 24:** anonymous auth + join/create RPC + class switcher + showcase read-only
  + personal sandbox + RLS suite green on ALL tables + two-device QR join test +
  Playwright golden path in CI.
- **By Dec 26:** timetable + overrides + deadline radar with server-time urgency
  (CORE MVP DEMOABLE — the must-ship scope).
- **By Dec 29:** G2 profile switcher (or honest single-session fallback) + G1
  recovery-code migration (or email-OTP-only fallback).
- **By Jan 3:** notices/notes (Enhance, Read aloud, storage meter) + offline-lite
  (cache core + G3 write queue if green) + npm run seed + keep-alive job + G4 encrypted
  backups live + Privacy/Terms + Lighthouse CI + polish pass #1.
- **By Jan 10:** Quiz Lab + Teacher quick view + Board + digest/WhatsApp share + Hindi
  toggle + Export + Archive + /poster + Feedback & changelog + Sentry (scrubbed).
  WINNER-EDGE gated features (G6–G8) start ONLY if all of the above are green by
  **Jan 6** — hard cut **Jan 14**; a polished core beats a half-built AI demo every time.
- **Jan 11–14:** feature freeze; final restore drill; device-lab pass #1 (WhatsApp
  browser, WebView, iOS Safari, standalone); pixel-perfect QA matrix walks; full test
  matrix (05-QA-TESTING.md); ₹0 statement finalized.
- **Jan 15–16:** device-lab pass #2 → record demo video (gate-honest) → submit on
  Devpost EARLY → test every public link.
- **Jan 17:** buffer. **HARD STOP: Jan 18, 4:00 PM CST (3:30 AM IST Jan 19).**

## SUBMISSION REQUIREMENTS (do not improvise)
- Devpost form: title, description, public repo URL, 2–3 min demo video, team members,
  AI-use disclosure, statement that all work was built inside the window.
- Video script (under 3 minutes, ONLY gate-passed features on screen):
  (1) FIRST LINE: "Middle/High School division, Cosmo Hacks 2026"
  (2) WhatsApp-chaos problem in 15s
  (3) live demo: open showcase → make it yours → create real class → join from second
      device via camera-app QR → adjust today → radar goes red → Enhance a blackboard
      photo → notice read aloud → quiz → WhatsApp digest → "two siblings, one phone"
      profile switch (only if G2 passed) → recovery: email OTP restore, or code
      migration "no email needed" (only if G1 passed) → anonymous doubt asked +
      answered (only if G8 passed) → focus session with live count (only if G7 passed)
  (4) one architecture slide (Supabase realtime + RLS-tested per table + conflict-aware
      offline queue + encrypted nightly backups + "no registration required — an
      anonymous session is created in the background; no premium tier — every student
      gets everything")
  (5) what's next: "this ships after the hackathon — open source, self-hostable, built
      by a student for students".
- README sections: what/why · features · screenshots/GIF · architecture · auth design
  (anonymous-first, Google optional, SMS rejected, both recovery models explained) ·
  recovery & data migration · security (RLS test suite, audited RPCs, XSS rules,
  server-side upload limits, CSP, token tradeoff) · privacy & DPDP posture with the
  retention table · production commitments (backups incl. the documented media gap,
  keep-alive verification, monitoring, CI, device-lab results) · equality-by-design ·
  sustainability · setup (.env.example) · live link + "Judge's tour: open the URL, tap
  Try the demo — no registration required; an anonymous session is created in the
  background" · self-hosting + contributing · AI-use disclosure · prior-work disclosure ·
  team · license (MIT).

## WORKING AGREEMENTS
- Commit small and often with clear messages. Commit history IS our integrity proof.
- Every feature ships with: loading, empty, error, offline states; mobile check;
  keyboard check; dark-theme check; RLS tests where authorization changed.
- npm run build must pass; CI (E2E + Lighthouse + bundle) must pass; unit tests where
  they pay (list in 05-QA-TESTING.md).
- Never touch the owner's other repositories or cloud projects.
- Priority near deadlines: working core demo > video > Devpost form complete.
- PROGRESS.md updated daily; remind the owner of workshop times in IST under 12h out.
- On the FIRST planning commit, split the docs exactly as this package maps them:
  docs/MISSION.md (master, verbatim) · SECURITY.md · AUTH-RECOVERY.md · OPERATIONS.md ·
  QA.md · DESIGN.md · PRODUCT-SCOPE.md · BUILD-PLAN.md · DECISIONS-LOG.md. Keep all in
  sync when a rule changes; MISSION.md stays the master.

## PLATFORM DECISION
Web app (PWA-lite), NOT a native app. Responsive web served from Vercel, opened by URL.
README states the reasoning: stores need fees, signing, review delays; a URL needs
nothing, updates instantly, runs on Android + iOS + school laptops + a judge's desktop
from one codebase. Manifest (name, copper/gold theme colors, maskable icon), "Install
ClassPulse" in Settings (hidden where unsupported), standalone mode; iOS Add-to-Home-
Screen must work (iOS standalone storage is a SEPARATE container — the
restore-or-recover flow handles first launch after install). Offline-lite read cache is
CORE; write queue is G3; full SW PWA is STRETCH (never cache auth/token/OTP requests;
version caches; sw.js no-cache; prompt-not-silent updates).
