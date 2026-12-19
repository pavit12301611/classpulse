# ClassPulse

> **One class, one shared brain. WhatsApp stays the mouth.**

Built for **Cosmo Hacks 2026** (**Middle/High School** division) by Pavit Singh.
Free, open-source (MIT), ad-free classroom coordination for `10-B`-style Indian school classrooms — zero sign-in wall, adjusted timetable with live IST overrides, ranked deadline radar, notices with Read Aloud, compressed blackboard notes, exams/opportunities/community board, private self-check quizzes, one-tap WhatsApp digest, `.ics` calendar export, Teacher Quick View, and printable A4 QR poster.

## Honest Build Status

- **Backend:** Supabase `ap-south-1` (`classpulse-prod`), Postgres 17, 5 applied migrations, **21/21 tables with RLS**, non-SVG 5 MB private `notes` bucket, `10-DEMO` showcase seeded live.
- **Security Gates:**
  - **Gate (a) Recovery-code migration:** `PASS` (`GATE_A_PASS`, 19/19 `auth.users` FKs covered)
  - **Gate (b) Two-user RLS + column leak check:** `PASS` (`GATE_B_PASS` — caught & fixed `classes.code` table-level SELECT leak via migration `0005`)
  - **Gate (c) / G4 Encrypted backup restore drill:** `IN PROGRESS` (scripts & workflow ready; awaiting owner `backup_reader` password + `age` keypair)
- **Frontend:** React 19 + Vite 6 + TypeScript (strict) + Tailwind CSS v4 + Canvas 2D **Paper Pulse** hero + zero-dependency QR encoder + IndexedDB offline cache + EN/HI + Paper/Ink themes.
- **Verification:** `tsc --noEmit` (0 errors) · Vitest `12/12` passed · **173.8 KB gzipped JS** (under `< 200 KB` budget) · zero `innerHTML`/`dangerouslySetInnerHTML`.
- **AI & Gated Features:** AI quiz generation (G6), offline write queue (G3), live backup restore drill (G4), and multi-user Focus Together rooms (G7) remain **disabled** until their gates pass. The built-in Focus Timer is a solo Pomodoro + rain-audio timer. The Class Doubt Box (`class_doubts`) runs with direct `SELECT` revoked from `anon`/`authenticated`, `list_class_doubts` restricted to `authenticated`, report flags, and a client-side safety filter — formal multi-user abuse/flag-spam testing (G8) remains pending.
- **Verification Honesty:** Local unit tests (`vitest@5.1.2`, 0 `npm audit` findings), TypeScript checks, production build, and unsafe-HTML grep pass automatically in CI. A live privilege check on `classpulse-prod` (`arnlwcvlvdupdzioadyy`) confirmed 25/25 RLS tables enabled and `anon` denied direct `SELECT` on `class_doubts` and `EXECUTE` on privileged helpers (`is_class_writable`, `is_class_member`, `is_class_creator`, `is_class_creator_or_teacher`, `list_class_doubts`). Automated Playwright browser golden-path tests are not yet configured in CI.

See [`PROGRESS.md`](./PROGRESS.md) for the full G1–G8 matrix and owner Dashboard checklist.

## Quick Start

```bash
npm install
cp .env.example .env   # add VITE_SUPABASE_URL & VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev
```

## Checks & Tests

```bash
npm run typecheck
npm test
npm run build
```

## Documentation

- [`PROGRESS.md`](./PROGRESS.md) — Gate honesty log & pending Dashboard toggles
- [`RESTORE.md`](./RESTORE.md) — Encrypted nightly backup & restore runbook (database-only in v1)
- [`SELF-HOSTING.md`](./SELF-HOSTING.md) — Free-tier Supabase + Vercel deployment guide
- [`CONTRIBUTING.md`](./CONTRIBUTING.md) · [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md)
- [`docs/`](./docs) — Complete architecture, security, design, QA, and scope specs

## AI Disclosure (Cosmo Hacks 2026)

ClassPulse was built inside the official build window (Dec 19, 2026 – Jan 18, 2027) with AI coding assistance for scaffolding, SQL/TypeScript drafting, RLS test harnesses, and documentation. All architectural decisions, security reviews (including catching the `classes.code` privilege leak and enforcing the Golden Rule for session recovery), and live verification are reviewed and tracked in `PROGRESS.md`.

## License

MIT © 2026 Pavit Singh
