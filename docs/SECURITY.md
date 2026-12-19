# SECURITY (extract from 01-MISSION.md — master wins on divergence)

## SECRETS & KEY NAMING (Supabase new key scheme)
- Prefer NEW keys day one: `sb_publishable_…` in the client, `sb_secret_…` ONLY
  server-side. If the project exposes legacy anon/service_role JWT keys, use those,
  note it in the README, plan migration (legacy keys deprecated early 2027; window
  ends Jan 2027).
- Client env: `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` (or legacy anon).
- Server-only env (Edge Function secrets / Vercel server env — never `VITE_*`, never
  in client bundle): `SUPABASE_SECRET_KEY` (or service_role), AI-provider key.
- SENTRY_DSN is a public identifier (browser SDK reads it via import.meta.env — do NOT
  assume auto-injection), not a secret. Secret keys NEVER enter GitHub in any form.
- Public CI logs: every workflow touching secrets uses ::add-mask:: for dynamic values;
  never echo/cat/debug-print keys, dumps, or row content.
- Reproducibility: anything done via connector (SQL, env vars, deploys) must also exist
  as committed SQL migrations + README docs. Judges only see the repo.

## XSS & CONTENT
- React escaping is the default; ZERO `dangerouslySetInnerHTML` (audit every PR).
- All user content renders as text. Link fields validate to http/https allowlist
  (javascript:, data:, vbscript: rejected).
- SVG uploads BANNED. Uploads validated client-side by magic bytes AND enforced
  server-side by Storage bucket MIME allowlist + 5MB file-size limit (client checks are
  UX; server limits are law). Files render via <img>/download from Storage URLs — never
  inline HTML execution.

## AUTHORIZATION
- RLS everywhere + AUDITED security-definer RPCs. Every RPC: SECURITY DEFINER, fixed
  search_path (SET search_path = public), explicit GRANT EXECUTE to intended roles only
  (revoke from public where appropriate), full input validation, its own internal
  authorization checks, minimal surface, coverage in the two-user test suite. An RPC is
  a deliberate, documented exception to RLS — never a convenience bypass.
- Joining ONLY via RPC join_class(p_code): code validation, 10 failed attempts/hour/user
  (a FIRST-LINE DETERRENCE, not a guarantee — new anon users can bypass per-user
  throttles; say this honestly), atomic insert, plain-language errors. Codes never
  SELECTable.
- ROLE PERMISSION MATRIX (single source for RLS + UI — no contradictions):
  * Timetable + day_overrides: view = all members; insert/update/delete = creator +
    teacher ONLY. Members request corrections via flag-for-review.
  * Assignments: post = all members; edit/delete own; creator/teacher delete any.
  * Notices + events: post = all members; edit/delete own; creator/teacher delete any;
    pin = creator + teacher.
  * Note files: upload = all members; delete own; creator/teacher delete any.
  * assignment_done / quiz_attempts: own rows only; public_score opt-in.
  * Quizzes: create = all members; questions editable by quiz creator until first attempt.
  * Class admin (rotate code, approval toggle, rename members, transfer creator, export,
    archive, delete class): creator only. change_log read: creator only.
- RLS performance: wrap auth.uid() as (select auth.uid()); index every policy column.
- Session tokens in localStorage (supabase-js default) — accepted, documented tradeoff
  for this threat model (anonymous identities, minimum personal data, no payments).
- No verbose SQL/stack traces in UI; dev console logging never includes row content,
  emails, tokens, OTPs.

## CSP (vercel.json, Day 1 — then verify against REAL flows)
- Allowlist exactly: 'self', the Supabase project URL (https for REST/storage + wss://
  for realtime), Storage origin, Sentry ingest if enabled — nothing else. NO
  third-party scripts. Plus X-Content-Type-Options: nosniff, frame-ancestors 'none',
  Referrer-Policy: strict-origin-when-cross-origin.
- Then TEST deployed flows against the CSP: websocket connect, file upload/download,
  OTP email flow, Google link flow. A syntactically valid CSP is not proof the app
  works. Iterate in preview; document the final CSP in the README.

## BACKUP CREDENTIALS MODEL (full ops detail in 04-OPERATIONS.md)
- pg_dump runs over a POSTGRES CONNECTION — an API key is NOT a database password.
- Dedicated least-privilege role `backup_reader` (LOGIN, SELECT-only on schema public,
  ALTER DEFAULT PRIVILEGES) created in a migration, WITH explicit permissive
  SELECT-only RLS policies FOR backup_reader on every public table (RLS applies to
  non-owner roles — without these the dump is EMPTY).
- CI stores ONLY backup_reader's connection URL as an Actions secret (add-masked).
  Master postgres password and secret key NEVER enter GitHub.
- age encryption: PUBLIC key committed to repo; PRIVATE key only in owner's password
  manager — never in CI, never in the repo.
- FK-COVERAGE TEST: enumerate EVERY FK referencing auth.users (pg_constraint); each
  must have an explicit reassign/delete/retain rule (see 03-AUTH-RECOVERY.md) or the
  test FAILS.
