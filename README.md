# ClassPulse

> **One shared brain for every classroom.**  
> A Cosmo Hacks 2026 entry (**Middle/High School division**, India) — built inside the official window (Dec 19, 2026 10:00 AM CST → Jan 18, 2027 4:00 PM CST).

## Current Status
**Phase 0 — Architecture Validation** (no application feature code yet).  
See [`PROGRESS.md`](./PROGRESS.md) for live progress and [`docs/MISSION.md`](./docs/MISSION.md) for the master specification.

## Phase 0 Validation Summary
| Check | Status | Notes |
|---|---|---|
| Build window verified | ✅ Open | Verified `Sat Dec 19, 2026 21:47 IST` (`10:17 AM CST`) against Devpost (`30 more days to deadline`) |
| Supabase `classpulse-prod` | ✅ Created | Region `ap-south-1` (Mumbai), free tier, new `sb_publishable_`/`sb_secret_` API key scheme |
| Migrations `0001`–`0005` | ✅ Applied | 21 core tables (no gated tables), 100% RLS, Realtime on 4 tables, `notes` Storage bucket (5 MB, SVG banned) |
| Gate (a): Recovery migration | ✅ Passed | `supabase/tests/gate_a_recovery_test.sql` — 19/19 `auth.users` FKs covered, collision/role-transfer/merge/single-use/throttle verified |
| Gate (b): Two-user RLS harness | ✅ Passed | `supabase/tests/gate_b_rls_test.sql` — caught & fixed `classes.code` table-level SELECT leak (`0005`); all role rules verified |
| Gate (c) / G4: Encrypted backup drill | ⏳ Pending | **Backup pipeline in progress.** `backup_reader` role + RLS SELECT policies verified; `scripts/backup.sh`, `scripts/restore-drill.sh`, `RESTORE.md`, and `.github/workflows/backup.yml` committed. Live `pg_dump → age → restore` drill pending owner execution. |
| Auth Config Checklist | ⏳ Owner action | Enable Anonymous Sign-ins, Manual Identity Linking, 6-digit OTP, and OTP email templates in Supabase Dashboard |

## Architecture & Docs
All specifications live under [`docs/`](./docs/) (`docs/MISSION.md` is the verbatim master):
- [`docs/MISSION.md`](./docs/MISSION.md) — Master brief
- [`docs/SECURITY.md`](./docs/SECURITY.md) — Key naming, RLS + role matrix, RPC hardening, backup credentials
- [`docs/AUTH-RECOVERY.md`](./docs/AUTH-RECOVERY.md) — Anonymous-first auth, OTP flows, recovery-code migration
- [`docs/OPERATIONS.md`](./docs/OPERATIONS.md) — `/api/healthz`, keep-alive, backups, server-side admin jobs
- [`docs/QA.md`](./docs/QA.md) — CI gates, RLS suite, feature gates G1–G8, device lab
- [`docs/DESIGN.md`](./docs/DESIGN.md) — "Paper Pulse" design system & Canvas 2D hero
- [`docs/PRODUCT-SCOPE.md`](./docs/PRODUCT-SCOPE.md) — Product scope & equality principles
- [`docs/BUILD-PLAN.md`](./docs/BUILD-PLAN.md) — Phases, milestones, submission checklist
- [`docs/DECISIONS-LOG.md`](./docs/DECISIONS-LOG.md) — Rationale behind every hard rule
- [`RESTORE.md`](./RESTORE.md) — Backup & restore drill runbook (v1 database-only; media gap documented)

## Cost & Free-Tier Honesty (₹0-MVP)
No paid tier is required for anything shipped or demoed. All components run on free tiers (Vercel Hobby, Supabase Free, GitHub Actions on public repo). If any free-tier limit changes, the fallback is self-hosting. No ads, no premium tier, no SMS OTP.

## Known Limitation — Backup Media Gap (v1)
Database backups (`scripts/backup.sh`) dump the Postgres `public` schema via `backup_reader` and encrypt with `age`. They do **not** include Supabase Storage files (uploaded images/PDFs in the `notes` bucket), which must be re-uploaded after a restore.

## License
MIT — see [`LICENSE`](./LICENSE).
