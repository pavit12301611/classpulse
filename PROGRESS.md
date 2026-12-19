# ClassPulse — Build Progress & Gate Honesty Log

> **Last updated:** Dec 19, 2026 (`arena/3ee27ed4-classpulse`)
> **Honesty rule:** No gate, drill, or test is marked `PASS` until actually executed and verified.

## Phase Status

| Phase | Status | Evidence |
|---|---|---|
| Phase 0 — Window & Repo Check | **DONE** | Devpost window open (Dec 19, 2026 10:00 AM CST → Jan 18, 2027 4:00 PM CST); public repo `pavit12301611/classpulse` verified |
| Phase 0 — Supabase Backend (`classpulse-prod`) | **DONE** | `arnlwcvlvdupdzioadyy` (`ap-south-1`, Postgres 17, `ACTIVE_HEALTHY`); 5/5 migrations applied; 21/21 tables RLS enabled |
| Phase 0 — Gate (a): Recovery-Code Migration Prototype | **PASS** | `supabase/tests/gate_a_recovery_test.sql` → `GATE_A_PASS`, 19/19 `auth.users` FKs covered, 0 leftover rows |
| Phase 0 — Gate (b): Two-User RLS & Code Leak Harness | **PASS** | `supabase/tests/gate_b_rls_test.sql` → `GATE_B_PASS` (caught & fixed `classes.code` table-level SELECT leak via migration `0005`) |
| Phase 0 — Gate (c) / G4: Encrypted Backup & Restore Drill | **IN PROGRESS** | `scripts/backup.sh`, `scripts/restore-drill.sh`, `RESTORE.md`, `.github/workflows/backup.yml` ready; awaiting owner `backup_reader` password + `age` keypair + live run |
| Phase 1 — Design System & Core Utilities | **DONE** | Paper/Ink tokens (`src/index.css`), `src/types.ts`, 14 `src/lib/*` modules, live `10-DEMO` showcase seed (`supabase/seed_showcase.sql`) |
| Phase 2 — Full UI & All Screens | **DONE** | `PulseHero.tsx` (Canvas 2D), Landing, Join/Create, Fix Access (Golden Rule), Class Workspace (Home, Timetable + Overrides, Deadline Radar, Notices + Read Aloud, Notes + Enhance, Board, Quiz Lab, Tomorrow Digest, Settings/Creator), Teacher Quick View, Printable A4 `/poster`, Privacy EN/HI, Terms, Feedback & Changelog sheets |
| Phase 3 — Verification, Tests & CI | **DONE (local)** | `tsc --noEmit` clean; Vitest `12/12` passed; Vite build OK; **173.8 KB gzipped JS** (< 200 KB budget); zero `innerHTML`/`dangerouslySetInnerHTML`; `.github/workflows/ci.yml` added |

## Feature Gates (G1–G8)

| Gate | Feature | Status | Notes |
|---|---|---|---|
| **G1** | Core identity, RLS & Golden Rule recovery | **PARTIAL** | DB/RLS/RPCs passed Gates (a) & (b); live browser OTP upgrade/restore pending owner Dashboard toggles |
| **G2** | Live Realtime & offline snapshot cache | **PARTIAL** | Implemented (`subscribeToClassChannel`, `idb` cache); live multi-tab test pending anon sign-in toggle |
| **G3** | Offline write queue | **HELD** | Not built; offline writes intentionally blocked with honest message |
| **G4** | Encrypted nightly backup + verified restore drill | **IN PROGRESS** | Scripts & workflow ready; pending owner `age` keypair & `BACKUP_DATABASE_URL` |
| **G5** | External uptime / health monitoring | **READY** | `api/healthz.js` & `keep-alive.yml` ready; pending Vercel deploy + `HEALTHZ_URL` var |
| **G6** | ClassBrain AI doubt bot / AI quiz gen | **HELD** | Disabled in UI; manual quiz builder works at ₹0 cost |
| **G7** | Focus Together rooms | **HELD** | Not enabled until G1–G5 pass |
| **G8** | Anonymous Doubt Box | **HELD** | Not enabled until moderation & retention drill pass |

## Pending Owner Actions (External Dashboards)
1. **Supabase Dashboard (`arnlwcvlvdupdzioadyy`) → Auth:**
   - Enable **Anonymous sign-ins**
   - Enable **Manual linking**
   - Change **Email OTP length** from `8` → `6`
   - Update Auth email templates to show `{{ .Token }}`
   - Set **Site URL** + **Redirect URLs** after Vercel deploy
   - Rotate DB password & set `backup_reader` login password
2. **GitHub Actions (repo vars/secrets):**
   - Generate `age` keypair → add `AGE_RECIPIENT` variable (keep private key offline!)
   - Add `BACKUP_DATABASE_URL` secret
   - Run `backup.yml` & `scripts/restore-drill.sh` to close Gate (c)/G4
   - Add `HEALTHZ_URL` variable after Vercel deploy
3. **Vercel Deploy:**
   - Import `pavit12301611/classpulse` and set `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY`
