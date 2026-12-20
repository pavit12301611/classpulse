# ClassPulse — Build Progress & Gate Honesty Log

> **Last updated:** Dec 20, 2026 (`main` `a082267` + audit-reconciliation PR)
> **Live production URL:** `https://classpulse-blond.vercel.app`
> **Honesty rule:** No gate, drill, security claim, store listing, or test is marked `PASS` / `COMPLETE` until actually executed and verified.

## Recent Shipped Releases (Dec 20, 2026)

| PR | Summary | Status |
|---|---|---|
| **PR #21–#23** | Auth/UI polish, `ModalSheet` focus-steal fix, ephemeral HD AI photo scanning (images never saved to DB/Storage), late-2026 model defaults + BYOK override | **MERGED & LIVE** (`main` `fe7fa57`, `6ac1046`, `9ee9c92`) |
| **PR #24** | Persistent encrypted class-wide AI keys (`class_ai_keys` AES-256-GCM `v1:` ciphertext via Vercel `CLASS_AI_ENC_KEY`, `1000/day` default IST shared across all members without Google gate, creator-only write RPC), unrestricted live `/models` discovery & auto-fallback, HD `2048px`/`900KB` RAM-only image prep, anti-hallucination prompts (`transcription` + `warnings`), prompt box, inline-editable timetable preview | **MERGED & LIVE** (`main` `6de8bba`) |
| **PR #25** | Creator-only **Remove** button for unwanted non-creator members in **Settings → Members** with confirmation modal, `class_id`-scoped `removeMember()`, and `try/catch` error toasts | **MERGED & LIVE** (`main` `80f12d8`) |
| **PR #26** | **Class Chat / Study Channels** (`class_messages`, `class_message_reactions` — topic channels, replies, reactions, mod-only pins, **Quiet Mode**, profanity filter, rate limit `25/10m`, zero 1:1 DMs, **Ask AI** shortcut), **Normal Multi-Turn AI Chat** (`task: 'chat'`, calm tutor prompt), **PDF → Questionnaire Studio** (lazy-loaded client-side `pdfjs-dist`, **Offline No-API** *or* **With AI API**, MCQ/Blank/T-F/Short Answer, Practice Mode + Paper & Answer Key + Save to Class), and **Stress-Reduction Upgrades** (1-min 4-4-4-4 Box Breathing Reset, **Just 10m** preset, **One Calm Next Step** Home card) | **MERGED & LIVE** (`main` `a082267`, Vercel `dpl_4LM8yPUo4YtQEoqzRWYtRny6mVuS` `READY`/`PROMOTED`) |

## Phase Status

| Phase | Status | Evidence |
|---|---|---|
| Phase 0 — Window & Repo Check | **DONE** | Public repo `pavit12301611/classpulse`; CI workflow `.github/workflows/ci.yml` passing on `main` |
| Phase 0 — Supabase Backend (`classpulse-prod`) | **DONE** | `arnlwcvlvdupdzioadyy` (`ap-south-1`, Postgres 17); **30/30** public tables RLS enabled; **30/30** `backup_reader` SELECT policies (`0` missing); `class_ai_keys` has **0** `anon`/`authenticated` table grants (live check: 1 encrypted row, `provider='groq'`, `daily_limit=800`, `v1:` AES-256-GCM ciphertext, `121` chars); `20261219190000_doubts_and_tasks.sql` reconciled from `is_class_archived` → `is_class_writable` for clean fresh replay |
| Phase 0 — Gate (a): Recovery-Code Migration Prototype | **PASS** | `supabase/tests/gate_a_recovery_test.sql` → `GATE_A_PASS`, 19/19 `auth.users` FKs covered; `recover_access()` updated to migrate `group_tasks`, `class_doubts`, `doubt_me_too`, `doubt_answers`, `class_messages`, and `class_message_reactions` |
| Phase 0 — Gate (b): Two-User RLS & Code Leak Harness | **PASS** | `supabase/tests/gate_b_rls_test.sql` → `GATE_B_PASS` (`classes.code` leak fixed via migration `0005`) |
| Phase 0 — Gate (c) / G4: Encrypted Backup & Restore Drill | **IN PROGRESS** | `scripts/backup.sh`, `scripts/restore-drill.sh`, `RESTORE.md`, `.github/workflows/backup.yml` ready; **backup restore drill NOT yet run — do not claim backups are operationally proven** |
| Phase 1–2 — Full UI & All Screens | **DONE** | Soft pastel clay UI (default light **Warm Study Desk**, matte dark **Night Lamp**), WAI-ARIA portal `ModalSheet`, 404 view, `/poster/:id` refresh fix, EN/HI toggle, Bag Packer, Absent Catch-Up, Flashcards + Bus Audio, Quiz Lab, **PDF → Questionnaire Studio (Offline/AI)**, **Class Study Channels + Quiet Mode**, **Multi-turn AI Chat**, **Calm Breathing + Focus Timer (solo)**, moderated Doubt Box |
| Phase 3 — Verification, Tests & CI | **DONE (CI + Playwright added)** | `tsc --noEmit` clean; Vitest `5.1.2` **58/58 passed** (`unit`, `api`, `questionnaire`, `a11y_theme`); `npm audit --omit=dev` **`0` vulnerabilities**; **`118.5 KB` initial JS gz** (`< 200 KB` budget, `pdfjs-dist` lazy-loaded); zero `innerHTML`/`dangerouslySetInnerHTML`; **Playwright E2E `e2e` job added to `.github/workflows/ci.yml`** (desktop + mobile Chromium smoke tests) |
| Phase 4 — SEO & Web Metadata | **DONE (basic)** | `og:*`, Twitter/X card, `canonical`, `robots.txt`, `sitemap.xml`, route-level `<title>`/`<meta name="robots">` (`noindex,nofollow` on private routes), PNG icons, `apple-touch-icon.png`. **SPA still serves HTTP `200` for unknown paths on Vercel**; Search Console verification remains owner-side |
| Phase 5 — Offline Service Worker PWA | **NOT IMPLEMENTED** | `manifest.webmanifest` + PNG icons exist, **no `public/sw.js` service worker yet** — offline PDF questionnaire & cached reads work, but do not advertise full offline-first PWA installability |
| Phase 6 — Android (`android/` dir) & Play Console | **PARKED (OPTIONAL APK ONLY)** | Web app is the **primary platform**. `android/` is an **optional sideload WebView APK wrapper** (`v1.2.0` release, deep-link Google OAuth `classpulse://auth/callback`) that loads the live site without reinstall. **Google Play Store TWA is PARKED / NOT READY** (no permanent signing keystore secrets, no signed `.aab`, no `/.well-known/assetlinks.json`, no 12-tester closed test or Families policy filing). |

## Feature Gates (G1–G8)

| Gate | Feature | Status | Notes |
|---|---|---|---|
| **G1** | Core identity, RLS & Golden Rule recovery | **PARTIAL** | DB/RLS/RPCs passed Gates (a) & (b) + `20261219200000` hardening + creator `removeMember()` (PR #25); real-phone Google Sign-In, Brevo OTP, & creator removal QA still owner-side |
| **G2** | Live Realtime & IndexedDB snapshot cache | **PARTIAL** | Implemented (`subscribeToClassChannel` incl. `class_messages`, `idb` cache); live multi-device testing still owner-side |
| **G3** | Offline write queue | **HELD** | Not built; offline writes intentionally blocked with honest message |
| **G4** | Encrypted nightly backup + verified restore drill | **IN PROGRESS** | Scripts, workflow, and **30/30** `backup_reader` SELECT policies ready (`0` tables missing); pending owner DB/`backup_reader` password rotation + `age` keypair/`AGE_RECIPIENT`/`BACKUP_DATABASE_URL` + real restore drill |
| **G5** | External uptime / health monitoring | **PARTIAL** | `https://classpulse-blond.vercel.app/api/healthz` responded `{"ok":true}` in prior check; manual `keep-alive.yml` run to verify `HEALTHZ_URL` still owner-side |
| **G6** | ClassBrain AI helper (Class Shared Key + Free Groq + BYOK + AI Chat + PDF Studio) | **PARTIAL** | **3 live tiers:** (1) Persistent AES-256-GCM encrypted class key (`class_ai_keys`, `1000/day` default IST, no Google gate, creator-only write), (2) Platform Free Groq (`GROQ_API_KEY` loaded on Vercel, `20/day/Google account`), (3) Tab-only `sessionStorage` BYOK — **no model limit** on Free/BYOK. Includes multi-turn AI Chat, HD ephemeral photo scan, and PDF Questionnaire Studio (Offline or AI). Pending live phone/Groq QA |
| **G7** | Focus Together rooms | **HELD** | **Multi-user rooms NOT built.** Solo browser-local Focus Timer + 1-min Box Breathing Reset live (`FocusTab`) |
| **G8** | Anonymous Doubt Box & Class Study Channels | **PARTIAL** | **DB hardened & verified live:** column-level INSERT grants on `doubt_answers` & `class_messages` prevent author/mod spoofing; flagged-only moderator trace; non-mod cannot unflag; server-side profanity filter & rate limits (5 doubts / 10 answers / 15 tasks / 25 chat msgs per 10m); **no 1:1 DMs**; Quiet Mode hides casual chatter. Pending multi-user browser QA & Sybil/anon-account abuse throttling |

## Design & Philosophy Check ("App = Brain, WhatsApp = Mouth")
- **No 1:1 DMs, no follower counts, no algorithmic scrolling feed.**
- **Class Chat** (`ClassChatPanel.tsx`) is structured as **topic-scoped study channels** (`#General`, `#Study Help`, `#Doubts`, `#Exam Prep`) with **Quiet Mode** (hides casual chatter during exam weeks), teacher/creator pins, and 1-tap `Ask AI` — **not** a WhatsApp replacement. WhatsApp remains the external ping/announcement mouth via 1-tap Digest.
- If you prefer **message-board-only** (no live chat thread), `ClassChatPanel.tsx` can be narrowed or hidden behind a per-class toggle anytime.

## Honest Verification Limits
- **Playwright E2E (`e2e/smoke.spec.ts`):** runs in **GitHub Actions** (`ci.yml` `e2e` job, desktop + mobile Chromium) against `vite preview` — covers landing, overflow, demo workspace, Class Chat Quiet Mode, Offline PDF Questionnaire Studio, Calm Box Breathing, and 404. Does **not** test live Supabase auth, real Groq API calls, or multi-account realtime sync.
- **No throttled low-end phone startup profiling yet** (budget `< 200 KB` gzip does not guarantee fast paint on slow 3G/older Androids).
- **No automated screen-reader audit** yet.
- **No automated penetration test** against production beyond `vercel.json` CSP review, live Supabase SQL/grant checks, and Vitest serverless handler tests.
- **Migration replay:** `20261219190000_doubts_and_tasks.sql` now uses `public.is_class_writable(class_id)` matching live `classpulse-prod`.

## Remaining Owner Actions (External Dashboards & Real Devices)
1. **Supabase / GitHub Actions:** rotate DB & `backup_reader` passwords, generate `age` keypair (`AGE_RECIPIENT` + `BACKUP_DATABASE_URL`), run `backup.yml` + `scripts/restore-drill.sh` to close G4, and manually run `keep-alive.yml` to verify `HEALTHZ_URL`.
2. **Real-phone smoke test:** test `320px`–desktop, light/dark themes, Google Sign-In, Brevo OTP, creator member removal, live Groq vision/AI Chat/class key, PDF upload (Offline + AI), Class Chat two-account realtime & Doubt Box moderation (G8).
3. **7-Day Class Pilot:** run [`docs/PILOT_KIT.md`](./docs/PILOT_KIT.md) before claiming adoption/time-saved metrics.
4. **Google Search Console (optional):** verify `https://classpulse-blond.vercel.app`, submit `sitemap.xml`, inspect `/` & `/c/...`.
5. **Android / Play Store (optional, currently parked):** run `scripts/setup-android-signing.sh` for permanent keystore if pursuing signed APK/Play Console TWA.
6. **Cosmo Hacks 2026 submission:** due Jan 18, 2027 4:00 PM CST.
