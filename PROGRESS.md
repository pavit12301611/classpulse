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
| Phase 3 — Verification, Tests & CI | **DONE** | GitHub Actions `CI` run `50516791295` **green in 25s** (`tsc --noEmit`, Vitest `12/12`, `vite build`, **173.8 KB gzipped JS**, zero `innerHTML`/`dangerouslySetInnerHTML`); PR #1 merged to `main` (`8fd4ccc`) |
| Phase 4 — Production Deploy & Healthz | **DONE** | Vercel `classpulse` (`prj_pM7zgK0EUuWpkNRYEpq2KqlnODh0`) live at **`https://classpulse-blond.vercel.app`** (`READY`, 21s); `/api/healthz` returned `{"ok":true,"db_time":"2026-12-19T17:24:01.534759+00:00"}`; Supabase Auth `site_url`, `uri_allow_list`, anon sign-ins, manual linking, OTP length `6`, Brevo SMTP (`smtp-relay.brevo.com:587`, 30/hr), and 3 `{{ .Token }}` templates verified live |

## Feature Gates (G1–G8)

| Gate | Feature | Status | Notes |
|---|---|---|---|
| **G1** | Core identity, RLS & Golden Rule recovery | **PARTIAL** | DB/RLS/RPCs passed Gates (a) & (b); Auth + Brevo SMTP + `{{ .Token }}` templates live; live browser OTP upgrade/restore check pending real-device smoke test |
| **G2** | Live Realtime & offline snapshot cache | **PARTIAL** | Implemented (`subscribeToClassChannel`, `idb` cache); live multi-tab test pending real-device smoke test |
| **G3** | Offline write queue | **HELD** | Not built; offline writes intentionally blocked with honest message |
| **G4** | Encrypted nightly backup + verified restore drill | **IN PROGRESS** | Scripts & workflow ready; pending owner `backup_reader` password + `age` keypair + live run |
| **G5** | External uptime / health monitoring | **PARTIAL** | Live `/api/healthz` verified HTTP 200 `{ok:true}`; pending `HEALTHZ_URL` repo variable (integration token gets HTTP 403 on Actions variables API) |
| **G6** | ClassBrain AI doubt bot / AI quiz gen | **HELD** | Disabled in UI; manual quiz builder works at ₹0 cost |
| **G7** | Focus Together rooms | **HELD** | Not enabled until G1–G5 pass |
| **G8** | Anonymous Doubt Box | **HELD** | Not enabled until moderation & retention drill pass |

## Pending Owner Actions (Cannot Be Done From Sandbox)
1. **GitHub Actions Variables/Secrets** (`pavit12301611/classpulse` → Settings → Secrets and variables → Actions):
   - Add **Variable** `HEALTHZ_URL` = `https://classpulse-blond.vercel.app/api/healthz`
   - Generate local `age` keypair (`age-keygen -o classpulse-backup-private.key`), keep private key offline, add **Variable** `AGE_RECIPIENT` = `age1...`
   - Add **Secret** `BACKUP_DATABASE_URL` = `backup_reader.arnlwcvlvdupdzioadyy` Session pooler URL
2. **Supabase Dashboard (`arnlwcvlvdupdzioadyy`):**
   - Rotate DB password (save in password manager)
   - Set `backup_reader` login password in SQL Editor (`ALTER ROLE backup_reader LOGIN PASSWORD '...';`)
3. **Run live G4 restore drill** from local machine against a temporary scratch Supabase project and delete scratch project.
4. **Real phone smoke test** (`docs/device-lab.md`) + **Cosmo Hacks 2026 demo video** (state *"Middle/High School division"* in first 5 seconds; deadline Jan 18, 2027 4:00 PM CST / Jan 19, 3:30 AM IST).
