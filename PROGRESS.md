# ClassPulse — Build Progress & Gate Honesty Log

> **Last updated:** Dec 19, 2026 (`main` + ClassPulse 5.3 SEO/PWA/honesty refresh)
> **Live production URL:** `https://classpulse-blond.vercel.app`
> **Honesty rule:** No gate, drill, security claim, store listing, or test is marked `PASS` / `COMPLETE` until actually executed and verified.

## Phase Status

| Phase | Status | Evidence |
|---|---|---|
| Phase 0 — Window & Repo Check | **DONE** | Public repo `pavit12301611/classpulse`; CI workflow `.github/workflows/ci.yml` passing on `main` |
| Phase 0 — Supabase Backend (`classpulse-prod`) | **DONE** | `arnlwcvlvdupdzioadyy` (`ap-south-1`, Postgres 17); **26/26** tables RLS enabled; **26/26** `backup_reader` SELECT policies (`0` missing); `auth.users` FKs + `recover_access()` cover all 4 Group/Doubt tables; helper RPC grants hardened (`20261219200000`); Doubt/Task security (`20261219210000`, **9/9 live adversarial checks**); server-side AI quota (`20261219220000`, **20/day/Google account verified live**) |
| Phase 0 — Gate (a): Recovery-Code Migration Prototype | **PASS** | `supabase/tests/gate_a_recovery_test.sql` → `GATE_A_PASS`, 19/19 `auth.users` FKs covered |
| Phase 0 — Gate (b): Two-User RLS & Code Leak Harness | **PASS** | `supabase/tests/gate_b_rls_test.sql` → `GATE_B_PASS` (`classes.code` leak fixed via migration `0005`) |
| Phase 0 — Gate (c) / G4: Encrypted Backup & Restore Drill | **IN PROGRESS** | `scripts/backup.sh`, `scripts/restore-drill.sh`, `RESTORE.md`, `.github/workflows/backup.yml` ready; **backup restore drill NOT yet run — do not claim backups are operationally proven** |
| Phase 1–2 — Full UI & All Screens | **DONE** | ClassPulse 5.2 soft pillowy pastel clay UI (default light **Warm Study Desk**, matte dark **Night Lamp**), WAI-ARIA `ModalSheet`, 404 `not-found` view, `/poster/:id` direct-link refresh fix, bilingual EN/HI, Bag Packer, Absent Catch-Up, Flashcards, Quiz Lab, Focus Timer (solo), moderated Doubt Box |
| Phase 3 — Verification, Tests & CI | **DONE (local + CI)** | `tsc --noEmit` clean; Vitest `5.1.2` `16/16` passed; `npm audit` `0` vulnerabilities; Vite builds clean with **zero empty chunk warnings**; total JS gzipped `< 200 KB` budget; zero `innerHTML`/`dangerouslySetInnerHTML` |
| Phase 4 — SEO & Web Metadata | **DONE (basic)** | `og:*`, Twitter/X card, `canonical`, `robots.txt`, `sitemap.xml`, route-level `<title>`/`<meta name="robots">` (`noindex,nofollow` on private `/c/*`, `/teacher/*`, `/poster/*`, `/fix-access`, and `404`), `192×192` / `512×512` / maskable PNG icons, `apple-touch-icon.png`, initial `<html lang>` & `cp_text_scale` first-paint sync. **SPA still serves `200` shell for unknown paths on Vercel static hosting**; Search Console ownership verification & URL Inspection remain owner-side |
| Phase 5 — Offline Service Worker PWA | **NOT IMPLEMENTED** | `manifest.webmanifest` + PNG icons exist, but **no `public/sw.js` service worker is bundled** — do not advertise full offline-first PWA installability yet |
| Phase 6 — Google Play Console / Android | **NOT READY** | Web app only (no Android/TWA project, signed `.aab`, or `/.well-known/assetlinks.json`). Personal Play accounts created after Nov 13, 2023 also require a closed test (12 testers opted in for 14 consecutive days) plus target-audience / Families policy disclosures before production |

## Feature Gates (G1–G8)

| Gate | Feature | Status | Notes |
|---|---|---|---|
| **G1** | Core identity, RLS & Golden Rule recovery | **PARTIAL** | DB/RLS/RPCs passed Gates (a) & (b) + `20261219200000` hardening; real-phone Google Sign-In & Brevo OTP smoke test still owner-side |
| **G2** | Live Realtime & IndexedDB snapshot cache | **PARTIAL** | Implemented (`subscribeToClassChannel`, `idb` cache); live multi-device testing still owner-side |
| **G3** | Offline write queue | **HELD** | Not built; offline writes intentionally blocked with honest message |
| **G4** | Encrypted nightly backup + verified restore drill | **IN PROGRESS** | Scripts, workflow, and **25/25** `backup_reader` SELECT policies ready (`0` tables missing); pending owner DB/`backup_reader` password rotation + `age` keypair/`AGE_RECIPIENT`/`BACKUP_DATABASE_URL` + real restore drill |
| **G5** | External uptime / health monitoring | **PARTIAL** | `https://classpulse-blond.vercel.app/api/healthz` responded `{"ok":true}` in prior check; manual `keep-alive.yml` run to verify `HEALTHZ_URL` still owner-side |
| **G6** | ClassBrain AI helper (Groq free 20/day + Host BYOK) | **PARTIAL** | Centered modal + `/api/ai` + `ai_usage` quota (`20/day/Google account` verified live) + Timetable/Datesheet preview parsing + grounded Doubt helper with honest confession prompt built & deployed. **Owner action:** add `GROQ_API_KEY` in Vercel Environment Variables to activate free platform tier; real browser E2E pending |
| **G7** | Focus Together rooms | **HELD** | **Multi-user rooms NOT built.** Only a solo browser-local Focus Timer (`FocusTab`) is live |
| **G8** | Anonymous Doubt Box | **PARTIAL** | DB hardening **verified live (9/9 adversarial SQL checks)**: server derives `is_teacher`/`author_label` (column INSERT revoked), flagged-only moderator trace, non-mod cannot unflag, server-side profanity check & rate limits (5 doubts / 10 answers / 15 tasks per 10m), `auth.users` FKs + `recover_access()` migration, `backup_reader` covered. Still **pending**: multi-user browser QA & Sybil/anonymous-account abuse throttling (per-user limits can be bypassed with fresh anon accounts) |

## Honest Verification Limits (Not Runnable in CI/Sandbox)
- No automated **Playwright / Chromium E2E** suite yet.
- No **throttled mobile startup profiling** (passing the `< 200 KB` gzip budget does not guarantee fast startup on slow phones).
- No automated **keyboard-only / screen-reader** verification of `ModalSheet`.
- No automated **HTTP security-header curl / penetration test** against production beyond reviewing `vercel.json` and live Supabase SQL checks.
- Note on clean replay: historical local migration file `20261219190000_doubts_and_tasks.sql` references `is_class_archived(class_id)`, while live `classpulse-prod` policies use `is_class_writable(class_id)`. Always reconcile before replaying migrations from scratch on a brand-new database.

## Remaining Owner Actions (External Dashboards & Real Devices)
1. **Supabase / GitHub Actions:** rotate DB & `backup_reader` passwords, generate `age` keypair (`AGE_RECIPIENT` + `BACKUP_DATABASE_URL`), run `backup.yml` + `scripts/restore-drill.sh` to close G4, and manually run `keep-alive.yml` to verify `HEALTHZ_URL`.
2. **Real-phone smoke test:** test `320px`–desktop, light/dark themes, Google Sign-In, Brevo OTP, Focus audio, 3D flashcards, keyboard `ModalSheet` flow, `/poster/:id` refresh, and multi-user Doubt Box abuse/moderation (G8).
3. **Google Search Console (optional):** verify `https://classpulse-blond.vercel.app`, submit `sitemap.xml`, and run URL Inspection on `/`, `/privacy`, `/terms`, and a private `/c/...` route (`noindex,nofollow`).
4. **Google Play Console (only if targeting Play Store):** build TWA/Android wrapper + signed `.aab` + `/.well-known/assetlinks.json`, declare target audience/Families data practices, and complete closed testing.
5. **Cosmo Hacks 2026 submission:** due Jan 18, 2027 4:00 PM CST.
