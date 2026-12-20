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
- **Self-service safety & control:** 5-minute **Undo** on timetable/override/homework/notice deletes, creator **Destroy class permanently** (with exact-name confirm + storage purge), member **Leave class**, and **Delete my personal data & sign out** inside Settings → Danger Zone.
- **Lightweight & readable:** **Indigo Studio** design system (**22/22 WCAG AA/AAA contrast pairs**), light/dark themes, centered portal modals, EN/HI toggle, and **`170 KB` initial gzipped JS** (lazy-loaded tabs).

---

## Core Daily Promise vs Optional Helpers

### Core Daily Desk (Start here)
- **Live Timetable + Overrides:** today's period-by-period schedule with IST server-clock sync, substitutions, and whole-day holiday overrides.
- **Deadline Radar:** ranked homework & exams (`Overdue` → `Due soon` → `Upcoming` → `Done`) + 7-day crunch meter.
- **Pinned Notices & Notes:** school notices with Read Aloud + compressed blackboard photos (5 MB limit, magic-byte validation, SVG/HTML uploads rejected).
- **1-Tap WhatsApp Digest & Printable A4 QR Poster:** bridges ClassPulse straight into the class WhatsApp group and classroom wall.
- **Freshness & Correction Trust:** shows last sync time on Home and lets students flag timetable mistakes for moderator review.

### Optional Helpers (Never replace the core desk)
- **Smart Bag Packer** & **I Was Absent Catch-Up**
- **Flashcards / Quiz Lab** (offline Term: Definition extractor + bus-ride audio Q&A)
- **Solo Focus Timer** (browser-local Pomodoro + rain audio; multi-user rooms are **not** built)
- **Group Task Board & Moderated Doubt Box** (anonymous to classmates; creator/teacher can trace **flagged** doubts only)
- **ClassBrain AI Helper** *(optional, Google Sign-In required)*:
  - **Platform Free tier (Groq):** server-side `GROQ_API_KEY` env var with an atomic **20 requests/day per Google account** cap in PostgreSQL.
  - **Host BYOK:** class host can verify their own **Groq / OpenAI / Gemini** key (tab-only `sessionStorage`, strict hostname allowlist — never saved to DB).
  - **3 jobs:** Parse messy timetable text → preview & apply · Parse datesheet → preview & add to Radar · Answer subject doubts grounded in live class data (explicitly instructed to confess honestly when unsure).

---

## Honest Verification & Readiness Matrix

| Area | Status | Evidence |
|---|---|---|
| **Database & RLS (`classpulse-prod`, `ap-south-1`)** | **VERIFIED** | **26/26** public tables RLS enabled · **26/26** `backup_reader` SELECT policies (`0` missing) |
| **Doubt Box Security (`20261219210000`)** | **VERIFIED (DB)** | **9/9 live adversarial SQL checks passed**: column-level `INSERT` blocks `is_teacher`/`author_label` spoofing; unflagged anonymous doubts stay `'Anonymous student'` even to moderators; flagged-only trace; non-mod cannot unflag; server-side profanity filter & rate limits; `auth.users` FKs + `recover_access()` migrate all 4 tables |
| **AI Quota Enforcement (`20261219220000`)** | **VERIFIED (DB)** | `AI_QUOTA_ALL_CHECKS_PASSED`: non-Google rejected, `p_limit` clamped to `20`, 21st req rejected (`daily_limit`) |
| **Automated CI Tests (`vitest@5.1.2`)** | **33/33 PASS** | 16 unit + 12 serverless API (`/api/healthz`, `/api/ai`) + 5 WCAG AA/SEO/PWA/portal-modal tests · `0` `npm audit` vulnerabilities · `0` `innerHTML`/`dangerouslySetInnerHTML` |
| **Color Accessibility** | **22/22 PASS** | Mathematically verified WCAG AA/AAA (`>= 4.5:1`) in both light & dark modes |
| **Live Production Hosting** | **LIVE** | [classpulse-blond.vercel.app](https://classpulse-blond.vercel.app) · `/api/healthz` returns `{"ok":true}` · `robots.txt` & `sitemap.xml` live · CSP locked to Supabase |
| **Free Groq AI Tier (`GROQ_API_KEY`)** | **OWNER SETUP** | Add `GROQ_API_KEY` in Vercel Environment Variables to enable platform 20/day free tier (returns honest `503` until set) |
| **7-Day Real Class Pilot** | **NOT YET RUN** | Hypothesis only — run [`docs/PILOT_KIT.md`](./docs/PILOT_KIT.md) before claiming adoption or time saved |
| **Encrypted Backup Restore Drill (G4)** | **IN PROGRESS** | Scripts + `26/26` `backup_reader` policies ready; real restore drill pending owner keys |
| **Offline Service Worker (`sw.js`)** | **NOT BUILT** | Manifest + PNG icons exist; offline read cache only (no background sync or write queue) |
| **Playwright E2E / Real-Phone QA** | **PENDING** | Not runnable in this CI sandbox; needs owner/pilot device testing |
| **Google Play Store (`.aab`)** | **NOT READY** | Web app only (no Android/TWA wrapper, `assetlinks.json`, or Families policy filing) |
| **Hindi UX Coverage** | **PARTIAL** | Core labels + `<html lang>` sync work; several secondary tabs still have English copy |
| **Anonymous Bot Rate Limits** | **CAVEAT** | Per-user DB limits do not stop fresh anonymous-account spam (needs edge/IP throttling or CAPTCHA for public scale) |

See [`PROGRESS.md`](./PROGRESS.md) and [`docs/PILOT_KIT.md`](./docs/PILOT_KIT.md) for details.

---

## Quick Start

```bash
npm install
cp .env.example .env   # add VITE_SUPABASE_URL & VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev
```

For optional ClassBrain AI on Vercel, set server-side `GROQ_API_KEY` (and optional `GROQ_MODEL=llama-3.3-70b-versatile`) — **never** prefix with `VITE_`.

## Automated Checks

```bash
npm run typecheck   # TypeScript strict
npm test            # 33 tests (unit + API handlers + WCAG/SEO/modal contract)
npm run build       # Zero empty chunk warnings, < 200 KB gzip JS budget
```

## Documentation

- [`docs/PILOT_KIT.md`](./docs/PILOT_KIT.md) — **7-Day Real Class Supervised Pilot Playbook** (zero-PII, metrics sheet, WhatsApp scripts)
- [`PROGRESS.md`](./PROGRESS.md) — Full G1–G8 gate honesty log & owner checklist
- [`RESTORE.md`](./RESTORE.md) — Encrypted backup & restore runbook
- [`SELF-HOSTING.md`](./SELF-HOSTING.md) — Free-tier Supabase + Vercel deployment guide
- [`CONTRIBUTING.md`](./CONTRIBUTING.md) · [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md)

## AI Disclosure (Cosmo Hacks 2026)

ClassPulse was built inside the official build window (Dec 19, 2026 – Jan 18, 2027) with AI coding assistance for scaffolding, SQL/TypeScript drafting, automated test suites, and documentation. Security controls, live adversarial SQL checks, WCAG contrast audits, and honesty tracking are documented directly in this repository.

## License

MIT © 2026 Pavit Singh
