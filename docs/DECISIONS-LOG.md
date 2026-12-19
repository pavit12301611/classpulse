# DECISIONS LOG — why every hard rule exists
(Read this before changing any rule. These were fought for across 13 prompt revisions
+ external reviews + research; re-litigating them without NEW evidence wastes window.)

## Identity & recovery
1. **Two recovery models, never mixed** — Supabase anonymous users are UNLINKED
   identities; once the session is lost there is NO login that restores them. Email
   OTP (attached while alive) restores the SAME user id. A recovery code cannot mint
   tokens (SQL RPC ≠ GoTrue), so it migrates DATA to a fresh anonymous user. Earlier
   drafts said "RPC returns a session AND reattaches data" — that is impossible;
   a reviewer caught it; do not regress.
2. **Never silently recreate an anonymous user** (GOLDEN RULE) — silent recreation
   orphans the old user_id's memberships, check-offs, attempts. Recovery is always an
   explicit user action; the code path's explicit signInAnonymously() is the ONE
   sanctioned exception.
3. **Recovery code offered to EVERY member, not just creators** — shared phones and
   cleared browsers hit everyone; creators additionally get the strong-recommend
   screen. Creator-orphan manual transfer exists as the honest last resort.
4. **FULL FK rules on orphan deletion** — join_requests (delete), feedback /
   recovery_codes / change_log (reassign), orphans row deleted before the auth user.
   FK-COVERAGE TEST fails the build if any table adds an auth.users reference without
   a rule. Deletion skipped (visible, logged) when references remain.
5. **Manual identity linking must be enabled in Supabase config** — attaching
   email/Google to an existing anonymous user fails without it. Email-change
   confirmation behaviour depends on the "Secure email change" setting → test on
   scratch AND production under the shipped configuration.

## Data & backups
6. **API key ≠ database password** — pg_dump needs a Postgres connection; a dedicated
   least-privilege backup_reader role (with explicit permissive SELECT RLS policies —
   RLS applies to non-owner roles, plain grants dump an EMPTY database) does the dump;
   the service/secret key never enters GitHub. Public CI logs are readable by anyone.
7. **age-encrypted backups; private key NEVER in CI** — public-repo Actions artifacts/
   logs are a leak surface; an encrypted dump is inert without the key. Restore drill
   must verify row counts (RLS proof) AND document the media gap (SQL dump ≠ Storage
   files). Honest v1: database-only backups.
8. **Idempotency ≠ conflict resolution** — ON CONFLICT DO NOTHING only makes repeated
   INSERTs safe. Edits/deletes need the base_updated_at model with "keep mine / take
   the class version" UI. Until G3 passes, offline = read-only cache + honest message.
9. **Showcase read-only + personal sandboxes** — the earlier shared-write demo let any
   explorer alter the demo for everyone, and a nightly wipe raced with explorers.
   Personal 24h sandboxes make the race impossible by design.
10. **Admin/destructive jobs server-side only** — pg_cron (advisory lock, production
    gate) for DB cleanup; scheduled Edge Function (secret key as EF secret) for auth
    user deletion. NEVER GitHub Actions, NEVER preview code.

## Product philosophy
11. **No multiproject — SINGLE-PRODUCT FOCUS** — the owner explicitly locked this:
    judges reward depth in one job (2025 judge feedback: teams dilute their message by
    covering too much). No second products/verticals/modes; a feature that starts a
    second product is CUT however attractive.
12. **Anonymous-first, no account wall** — students join in 2 taps on any phone;
    Google/email/recovery are optional upgrades inside Settings, never on the landing.
    Never ask birthdate. Google deliberately absent from public screens.
13. **No shame mechanics** — quiz attempts private by default; opt-in ranged
    leaderboard only; duplicate-homework hint. Anonymous Doubt Box exists because shy
    students don't ask in public channels; identity never revealed (RLS-enforced).
14. **Equality without classification** — ONE tier, no premium/lite modes, no
    demographic labels; adaptations are AUTOMATIC (data saver) or UNIVERSAL (text
    size, dark, Hindi/English, read-aloud). Help rich and poor without sorting them.
15. **₹0-MVP HONESTY (not "₹0 forever")** — free tiers can change; the honest claim is
    "no paid tier required for anything we ship/demo" + self-hosting as the fallback.
    SMS OTP rejected (per-message cost + India DLT registration). Resend SMTP only
    if it remains free and optional.
16. **WhatsApp is the real entry point** — shared links open inside WhatsApp's
    in-app browser; desktop Playwright cannot prove that context. Device lab (manual,
    twice) is mandatory. Feed WhatsApp (share digests) instead of fighting it.

## Scope & process
17. **Feature gates G1–G8 with hard cuts** — ship nothing that hasn't passed its gate;
    demo only what shipped. G6–G8 (AI/edge extras) start only if core is green by
    Jan 6, hard cut Jan 14. A polished core beats a half-built AI demo every time.
18. **Phase-0 architecture validation before feature code** — recovery prototype + RLS
    harness + backup drill prove the architecture on Dec 19–21, so Dec 24–26 milestones
    stand on tested ground, not hope.
19. **Phase discipline at every session start** — identify current phase + gate in one
    line; implement only that phase. (The brief is long by design; this rule fights
    drift.)
20. **Docs split into a docs/ map on the first planning commit** — MISSION.md is the
    verbatim master; extracts (this package's 02–09) are for fast lookup; master wins
    on divergence.

## Where the 2025 winner-research features came from
- **ClassBrain (G6)** ← QuickNoteAI won Northland 2025 with "AI automates the boring
  thing" (notes → summary). Here: doubt → answer grounded in THIS class's notes, with
  source citations (trust + technical depth for judges).
- **Anonymous Doubt Box (G8)** ← winners like Prism (autism support) / Mindhaven
  (mental health): wellbeing + no-shame design.
- **Focus Together (G7)** ← community/gamification winners (Cosmic Compass; collective
  streaks) with zero new infra (presence count on the existing channel).
- **Timetable → Calendar (.ics)** ← automate-the-boring pattern; cheap, universal,
  judges "get it" in 5 seconds.
- **'community' event type** ← Community-impact winners; directly serves the theme
  "Tech for Student & Community Life".
- **Deliberately rejected** (multiproject drift or shame mechanics): DMs/chat, public
  community feed, marketplace, individual leaderboards, AR/VR, school/parent portals,
  Class Shelf (lend/borrow — cut Dec 14 as product drift).

## Known open risks (honest, do not hide)
- Brief is long — phase discipline + docs map mitigate; the owner should open each
  handoff session by naming the current phase.
- ClassBrain is the newest/riskiest piece (pgvector + free-tier model) — G6 gate with
  Jan 6 start / Jan 14 cut contains it; fallback = Quiz Lab carries the AI story.
- Presentation is historically the biggest score variance — script exists; owner must
  rehearse twice and record Jan 15–16.
- Owner-side tasks (registration, Discord before checkbox, rules re-check, calendar,
  Deployment Protection toggle) are human-only; remind, never do them silently.
