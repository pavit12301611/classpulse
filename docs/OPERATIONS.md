# OPERATIONS (extract from 01-MISSION.md — master wins on divergence)

## /healthz
- A VERCEL SERVERLESS FUNCTION (`api/healthz.js` — a Vite SPA alone cannot serve a
  server route): unauthenticated, calls a tiny security-definer RPC `ping()` returning
  only now(), responds `{ ok: true, db_time }` < 100 bytes, uses the publishable key
  only, no secrets.

## KEEP-ALIVE (Supabase free projects pause after ~7 days of inactivity)
- Daily GitHub Actions cron calls /healthz.
- HONESTY REQUIREMENT: "keeps the project alive" must be VERIFIED, not assumed — after
  the first 8 days, check the Supabase dashboard for no auto-pause and ping activity in
  logs; document the verification result in the README; if pausing still occurs, fall
  back to a scheduled Edge Function invocation (counts as project activity).

## BACKUPS (Supabase free has no PITR)
- Dump with pg_dump (or `supabase db dump`) over a POSTGRES CONNECTION — an API key is
  NOT a database password.
- Migration creates `backup_reader`: LOGIN, SELECT-only on schema public,
  ALTER DEFAULT PRIVILEGES for future tables — PLUS explicit permissive SELECT-only
  RLS policies FOR backup_reader on every public table (RLS applies to non-owner
  roles; without them the dump is EMPTY).
- CI stores ONLY backup_reader's connection URL (Actions secret, add-masked). Master
  postgres password and secret key NEVER enter GitHub.
- ENCRYPT the dump with age (X25519): PUBLIC key committed to repo; PRIVATE key only in
  owner's password manager — never in CI, never in the repo. Upload ONLY the encrypted
  artifact, 30-day retention. (Public-repo Actions artifacts/logs are a leak surface;
  an encrypted dump is inert without the key.)
- RESTORE DRILL GATE — a drill passes only when ALL three are proven + documented:
  (1) backup_reader's dump contains ALL rows despite RLS — restored row counts EQUAL
  the source, spot-checked real data; (2) exact tested command chain (pg_dump →
  age-encrypt → decrypt → restore) written in RESTORE.md and executed into a scratch
  Supabase project before Jan 14; (3) the MEDIA GAP stated plainly: an SQL dump does
  NOT contain Storage files (uploaded images/PDFs). v1 = DATABASE-ONLY backups with
  "media is not backed up — re-upload after a restore" in the README; a Storage media
  sync is a stretch item, not a silent omission.

## ADMIN/DESTRUCTIVE JOBS — SERVER-SIDE ONLY
- Pure-DB cleanup (expired personal sandboxes): pg_cron, inside
  pg_advisory_xact_lock, production-gated by an app_config flag.
- Auth-user deletion (orphans older than 7 days, zero-reference re-checked): scheduled
  Supabase Edge Function holding the secret key as an Edge Function secret; deletes the
  orphans row first, then the auth user, in one transaction.
- NEVER via GitHub Actions. NEVER from preview code. No workflow or preview-triggered
  code may ever run a destructive job. If references don't reach zero: SKIP that user —
  logged, visible orphan, never silent.

## DEMO MODEL — showcase + personal sandboxes
- Shared "10-DEMO" showcase class is READ-ONLY for everyone: any signed-in user SELECTs;
  nobody except the seed admin writes (RLS-enforced on every table incl. Storage).
- "Make it yours" clones the showcase into a PERSONAL SANDBOX owned by the current user
  (is_demo=true) — they can edit/destroy anything inside it; affects nobody else.
  Creation < 3s via security-definer RPC clone_demo_class().
- Sandboxes auto-expire after 24h (created_at on demo_flags) → nightly production-gated
  advisory-locked cleanup. No nightly wipe of shared data exists — the race between
  cleanup and explorers is impossible by design.
- `npm run seed` seeds the showcase + demo admin (idempotent, production-env gated).

## REALTIME & CONNECTION DISCIPLINE (free tier: ~200 concurrent connections, ~100 msg/s)
- ONE Supabase client per tab; ONE channel per class per tab; server-side filters
  (class_id) on every subscription.
- supabase-js ALREADY auto-reconnects with backoff — do NOT hand-roll reconnection
  loops. Drive UI state ONLY from subscription statuses (SUBSCRIBED / CHANNEL_ERROR /
  TIMED_OUT / CLOSED) → a quiet connection chip.
- Cleanup discipline: supabase.removeChannel() on every unmount, navigation, profile
  switch, modal close. Leaked channels = #1 cause of hitting connection limits.
- Hidden-tab without resync storms: disconnect after a grace period when
  document.hidden; on visible, reconnect + ONE debounced catch-up (max one per 30s)
  with a random 5–15s jitter stagger (a class of 40 returning from lunch must not
  stampede). Persistent CHANNEL_ERROR/TIMED_OUT → slow poll (30–60s while visible),
  report once.
- RLS performance: wrap auth.uid() as (select auth.uid()); index every policy column.

## MONITORING
- Sentry free tier for client errors: VITE_SENTRY_DSN, beforeSend scrubber active
  (strips messages, nicknames, emails, URL params), PII off.
- UptimeRobot free monitor on /healthz (owner signs up; agent prepares everything else).
- Status honesty: Settings shows connection chip state + last successful sync time.
- No automated email sending from any workflow, ever. Human contact only via the contact
  email on the Privacy page (people write to the owner; owner replies).
