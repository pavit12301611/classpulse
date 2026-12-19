-- ClassPulse Migration 0005: Properly revoke table-level SELECT on public.classes
-- Caught by Phase 0 Gate (b) RLS harness: Postgres ignores column-level REVOKE when
-- a table-level GRANT SELECT exists. Replace with explicit column-level GRANTs so
-- classes.code is truly non-SELECTable by anon/authenticated (creator uses RPC).

revoke select on table public.classes from anon, authenticated;

grant select (id, name, join_approval, archived_at, created_by, created_at, updated_at)
  on table public.classes
  to authenticated;
