# ClassPulse

> **Tomorrow's timetable, homework, and important notices in one link — designed to work *with* WhatsApp, not replace it.**

**Live Demo:** [https://classpulse-blond.vercel.app](https://classpulse-blond.vercel.app) *(tap **Try 10-DEMO** — zero signup)*

Built for **Cosmo Hacks 2026** (**Middle/High School** division) by Pavit Singh. Free, open-source (MIT), and ad-free.

---

## Why ClassPulse Exists (Grounded in Reality)

WhatsApp already owns classroom messaging — **ClassPulse does not ask a whole class to abandon WhatsApp.** Instead, it fixes the one thing WhatsApp is terrible at: **keeping tomorrow's timetable, homework deadlines, and pinned notices in one clean, structured place instead of buried 200 messages deep.**

It is also designed around real **shared-phone constraints** highlighted by ASER 2024 (in rural India, **89.1%** of 14–16-year-olds reported a smartphone at home, yet only **31.4%** of smartphone users had their own phone):
- **Zero registration wall:** join with a 6-character class code and a nickname (no forced phone number or email).
- **1-tap WhatsApp Digest:** the monitor/teacher shares a clean formatted tomorrow-plan straight into the existing WhatsApp class group (no push-notification lock-in required).
- **Shared-phone awareness:** active avatar, nickname, and class name stay visible in the header; **real 1-tap sibling switcher** swaps the Supabase auth session through `enqueueProfileSwitch()` with a monotonic epoch guard (prevents wrong-sibling writes) plus **Forget from this phone**.
- **Honest update model (no push notifications yet):** when you open ClassPulse you always see the current live board; tap **Share to WhatsApp** to notify the class group manually.
- **Self-service safety & control:** creator **Remove member** (with confirm modal), 5-minute **Undo** on deletes, creator **Destroy class permanently** (exact-name confirm + storage purge), member **Leave class**, and **Delete my personal data & sign out** inside Settings → Danger Zone.
- **Lightweight & readable:** soft pastel clay design system (**22/22 WCAG AA/AAA contrast pairs**), light/dark themes, centered portal modals, EN/HI toggle, and **`118.5 KB` initial gzipped JS** (heavy modules & `pdfjs-dist` lazy-loaded).

---

## Core Daily Promise vs Optional Helpers

### Core Daily Desk (Start here)
- **Live Timetable + Overrides:** today's period-by-period schedule with IST server-clock sync, substitutions, and whole-day holiday overrides.
- **Deadline Radar:** ranked homework & exams (`Overdue` → `Due soon` → `Upcoming` → `Done`) + 7-day crunch meter + **One Calm Next Step** card.
- **Pinned Notices & Notes:** school notices with Read Aloud + compressed blackboard photos (5 MB limit, magic-byte validation, SVG/HTML uploads rejected).
- **1-Tap WhatsApp Digest & Printable A4 QR Poster:** bridges ClassPulse straight into the class WhatsApp group and classroom wall.
- **Freshness & Correction Trust:** shows last sync time on Home and lets students flag timetable mistakes for moderator review.

### Optional Helpers (Never replace the core desk)
- **PDF → Questionnaire Studio (Offline *or* AI):** reads PDF/TXT/MD **locally in browser memory** (lazy-loaded `pdfjs-dist`, raw PDF never uploaded or stored). Choose **Auto (Best)**, **Offline (No API, ₹0, instant)**, or **With AI API** to generate MCQs, Fill-in-the-Blanks, True/False & Short Answer sets with hints, answer keys, `.txt`/print export, and 1-tap **Save to Class Quizzes**.
- **Smart Bag Packer** & **I Was Absent Catch-Up**
- **Flashcards / Quiz Lab** (offline Term: Definition extractor + bus-ride audio Q&A)
- **Calm & Focus Studio** (solo browser-local Pomodoro + **Just 10m** gentle start + **1-Minute 4-4-4-4 Box Breathing Reset** + rain audio; multi-user rooms are **not** built)
- **Class Study Channels, Group Task Board & Moderated Doubt Box:** *no 1:1 DMs, no follower counts.* Topic channels (`#General`, `#Study Help`, `#Doubts`, `#Exam Prep`) with **Quiet Mode** (hides casual chatter during exams), teacher/creator pins, profanity filter, rate limits (`25/10m`), and anonymous-to-peers Doubt Box (creator/teacher can trace **flagged** doubts only).
- **ClassBrain AI Helper** *(optional — 3 tiers, no hardcoded model limit on Free/BYOK)*:
  1. **Class-Wide Shared Key (`class_ai_keys`, default `1000 req/day` IST):** creator saves a Groq/OpenAI/Gemini key encrypted **AES-256-GCM (`v1:`) at rest** via Vercel `CLASS_AI_ENC_KEY`. Usable by all class members without Google Sign-In; zero direct client table access.
  2. **Platform Free tier (Groq):** server-side `GROQ_API_KEY` env var with an atomic **20 requests/day per Google account** cap in PostgreSQL.
  3. **Personal BYOK (tab-only `sessionStorage`):** paste your own Groq / OpenAI / Gemini key (never persisted to DB).
  - **Modes:** Normal **multi-turn AI Chat** (calm tutor tone), **Ask Doubt**, and **ephemeral HD photo scanning** (timetable, datesheet, syllabus, notices — images sent once to AI & immediately discarded, never stored in DB/Storage).

---

## Platform Note: Web Primary, Android Wrapper Parked

- **Primary platform:** Web app (`https://classpulse-blond.vercel.app`).
- **`android/` directory (optional sideload APK wrapper):** ships a lightweight WebView APK (`v1.2.0` release, deep-link Google OAuth `classpulse://auth/callback`) that loads the live web app without reinstall. **Google Play Store TWA is PARKED / NOT READY** (no permanent signing keystore secrets, signed `.aab`, `assetlinks.json`, or Play closed test).

---

## Honest Verification & Readiness Matrix

| Area | Status | Evidence |
|---|---|---|
| **Database & RLS (`classpulse-prod`, `ap-south-1`)** | **VERIFIED** | **30/30** public tables RLS enabled · **30/30** `backup_reader` SELECT policies (`0` missing) |
| **Class AI Key Security (`20261220130000`)** | **VERIFIED (DB)** | `class_ai_keys` has **0** `anon`/`authenticated` grants; stores **AES-256-GCM `v1:` ciphertext only** (never raw keys) |
| **Doubt Box & Class Chat Security (`20261219210000`, `20261220140000`)** | **VERIFIED (DB)** | Column-level `INSERT` revokes spoofing of `is_teacher`/`author_label`/`author_name`/`author_is_mod`/`pinned`; flagged-only mod trace; server-side profanity filter & rate limits; `recover_access()` updated; migration replay `20261219190000` fixed to `is_class_writable()` |
| **AI Quota Enforcement (`20261219220000`)** | **VERIFIED (DB)** | `AI_QUOTA_ALL_CHECKS_PASSED`: non-Google rejected for platform free tier, `p_limit` clamped to `20`, 21st req rejected |
| **Automated CI Tests (`vitest@5.1.2` + Playwright)** | **58/58 + E2E** | 16 unit + 20 API (`/api/healthz`, `/api/ai`) + 5 questionnaire + 17 WCAG/SEO/security contract tests · `0` prod `npm audit` vulns · **`118.5 KB` initial JS gz** · **Playwright Chromium `e2e` job in `.github/workflows/ci.yml`** (desktop + mobile smoke tests) |
| **Color Accessibility** | **22/22 PASS** | Mathematically verified WCAG AA/AAA (`>= 4.5:1`) in both light & dark modes |
| **Live Production Hosting** | **LIVE** | [classpulse-blond.vercel.app](https://classpulse-blond.vercel.app) · `/api/healthz` returns `{"ok":true}` · `CLASS_AI_ENC_KEY` + `GROQ_API_KEY` set in Vercel · CSP locked to `'self'` + Supabase |
| **7-Day Real Class Pilot** | **NOT YET RUN** | Hypothesis only — run [`docs/PILOT_KIT.md`](./docs/PILOT_KIT.md) before claiming adoption or time saved |
| **Encrypted Backup Restore Drill (G4)** | **IN PROGRESS** | Scripts + `30/30` `backup_reader` policies ready; real restore drill pending owner keys |
| **Offline Service Worker (`sw.js`)** | **NOT BUILT** | Manifest + PNG icons exist; offline PDF tool & read cache work, no background sync or write queue |
| **Google Play Store (`.aab`)** | **PARKED / NOT READY** | Optional sideload APK only (`android/`); Play TWA not started |
| **Real-Phone / Multi-Account QA** | **PENDING** | CI Playwright covers smoke UI flows; real phones, Groq vision, creator removal & multi-user realtime need owner QA |
| **Hindi UX Coverage** | **PARTIAL** | Core labels + `<html lang>` sync work; secondary tabs still have English copy |
| **Anonymous Bot Rate Limits** | **CAVEAT** | Per-user DB limits do not stop fresh anonymous-account spam (needs edge/IP throttling or CAPTCHA for public scale) |

See [`PROGRESS.md`](./PROGRESS.md) and [`docs/PILOT_KIT.md`](./docs/PILOT_KIT.md) for details.

---

## Quick Start

```bash
npm install
cp .env.example .env   # add VITE_SUPABASE_URL & VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev
```

For optional ClassBrain AI on Vercel, set server-side `GROQ_API_KEY` (20/day free Google tier) and `CLASS_AI_ENC_KEY` (32-byte base64 key for encrypting persistent class-shared keys) — **never** prefix with `VITE_`.

## Automated Checks

```bash
npm run typecheck   # TypeScript strict
npm test            # 58 Vitest tests (unit + API + questionnaire + WCAG/security contract)
npm run build       # Clean build, 118.5 KB initial JS gz (< 200 KB budget)
npm run test:e2e    # Playwright Chromium smoke E2E (runs in GitHub Actions CI)
```

## Documentation

- [`docs/PILOT_KIT.md`](./docs/PILOT_KIT.md) — **7-Day Real Class Supervised Pilot Playbook**
- [`PROGRESS.md`](./PROGRESS.md) — Full G1–G8 gate honesty log & owner checklist
- [`RESTORE.md`](./RESTORE.md) — Encrypted backup & restore runbook
- [`SELF-HOSTING.md`](./SELF-HOSTING.md) — Free-tier Supabase + Vercel deployment guide
- [`CONTRIBUTING.md`](./CONTRIBUTING.md) · [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md)

## AI Disclosure (Cosmo Hacks 2026)

ClassPulse was built inside the official build window (Dec 19, 2026 – Jan 18, 2027) with AI coding assistance for scaffolding, SQL/TypeScript drafting, automated test suites, and documentation. Security controls, live adversarial SQL checks, WCAG contrast audits, and honesty tracking are documented directly in this repository.

## License

MIT © 2026 Pavit Singh
