# ClassPulse — Build Progress

**Hackathon:** Cosmo Hacks 2026 (Middle/High School division, India)  
**Build Window:** Dec 19, 2026 9:30 PM IST (10:00 AM CST) → Jan 18, 2027 4:00 PM CST (Jan 19, 3:30 AM IST)  
**Current Phase:** `PHASE 0 — ARCHITECTURE VALIDATION`

## Phase 0 Checklist (Dec 19 → Dec 21)
- [x] Verify official build window open on Devpost (`Sat Dec 19, 2026 21:47 IST` / `10:17 AM CST`, "30 more days to deadline")
- [x] Verify public repo `pavit12301611/classpulse` created inside window (`2026-12-19T16:13:17Z`)
- [x] Split master brief + extracts into `docs/` (`MISSION.md` master verbatim + 8 extracts)
- [x] Add `LICENSE` (MIT), `.gitignore`, `.env.example`
- [x] Provision Supabase project `classpulse-prod` (`ap-south-1` / Mumbai, free tier, ref `arnlwcvlvdupdzioadyy`) — new `sb_publishable_`/`sb_secret_` keys active
- [x] Commit & apply versioned SQL migrations (`0001`–`0005`): 21 core tables (no gated-feature tables), 100% RLS enabled, Realtime on 4 tables, `notes` Storage bucket (5 MB, NO SVG), least-privilege `backup_reader` role + permissive SELECT policies
- [x] **Gate (a) — Recovery migration prototype + FK-coverage test (`supabase/tests/gate_a_recovery_test.sql`):** `GATE_A_PASS` — 19/19 `auth.users` FKs covered, collision/role-transfer/personal-row merge/single-use/throttle/zero-dangling-refs all verified inside rolled-back transaction on Postgres 17
- [x] **Gate (b) — Two-user RLS harness (`supabase/tests/gate_b_rls_test.sql`):** `GATE_B_PASS` — **caught & fixed a real Postgres privilege bug** (`classes.code` table-level `SELECT` grant had shadowed column-level `REVOKE`; fixed in migration `0005`), verified outsider/member/teacher/creator isolation, showcase read-only, `change_log` creator-only, Storage bucket config, and `backup_reader` catalog invariants (21/21 SELECT policies & grants, 0 write grants)
- [ ] **Gate (c) / G4 — Live encrypted backup restore drill:** Scripts (`scripts/backup.sh`, `scripts/restore-drill.sh`), `RESTORE.md`, and `.github/workflows/backup.yml` are ready. **Pending:** owner sets `backup_reader` password + `age` keypair + runs live `pg_dump → age → decrypt → restore` into a scratch Supabase project (build sandbox blocks outbound Postgres connections)
- [x] Prepare `api/healthz.js`, `vercel.json` (CSP + security headers), `.github/workflows/keep-alive.yml`
- [ ] **Owner Auth Config Checklist (Supabase Dashboard):**
  - Enable Anonymous Sign-ins (`external_anonymous_users_enabled` is currently `false`)
  - Enable Manual Identity Linking (`security_manual_linking_enabled` is currently `false`)
  - Set OTP length to `6` (`mailer_otp_length` is currently `8`)
  - Customize both Sign-in OTP and Email-Change templates to show `{{ .Token }}` prominently (currently default link templates)
  - Update Site URL & Redirect URLs after Vercel production deploy

## Feature Gates Status
| Gate | Feature | Status |
|------|---------|--------|
| G1 | Recovery-code migration | Prototype SQL **PASS** (`GATE_A_PASS`); full browser E2E pending Phase 1 |
| G2 | Profile switcher (two-tab guard) | Not started (target Dec 29) |
| G3 | Offline write queue + conflicts | Not started (target Jan 3) |
| G4 | Encrypted nightly backups | **In progress** (scripts + `backup_reader` verified; live restore drill pending) |
| G5 | Web Push / service worker | Stretch |
| G6 | ClassBrain AI doubt bot | Gated (start only if core + Quiz Lab green by Jan 6) |
| G7 | Focus Together | Gated (start only if core green by Jan 6) |
| G8 | Anonymous Doubt Box | Gated (start only if core green by Jan 6) |

## Milestones
- **Dec 21:** Complete Gate (c) live drill + Phase 0 scaffold
- **Dec 24:** Anonymous auth + join/create RPC + class switcher + showcase + sandbox + Playwright golden path
- **Dec 26:** Timetable + overrides + deadline radar (CORE MVP DEMOABLE)
- **Dec 29:** G2 profile switcher + G1 E2E recovery code
- **Jan 3:** Notices/notes + offline-lite + seed + keep-alive + G4 backups + Privacy/Terms + Lighthouse CI
- **Jan 10:** Quiz Lab + Teacher view + Board + Digest + Hindi + Export + Archive + /poster
- **Jan 11–14:** Feature freeze + device lab pass #1 + QA matrix + final restore drill
- **Jan 15–16:** Device lab pass #2 + demo video + early Devpost submission
- **Jan 18, 4:00 PM CST (Jan 19, 3:30 AM IST):** Hard stop
