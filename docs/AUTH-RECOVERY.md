# AUTH & RECOVERY (extract from 01-MISSION.md — master wins on divergence)

## THE FACT THAT SHAPES EVERYTHING
A Supabase anonymous user is an UNLINKED identity. Once its session is lost, NO login
flow restores it — unless an identity (email/OTP or Google) was linked while the session
was alive. Two recovery mechanisms exist; they are NEVER mixed:
- **Email OTP = RESTORE-ORIGINAL-USER** (same user id comes back).
- **Recovery code = MIGRATE-TO-NEW-USER** (data moves to a fresh anonymous user; the old
  session is gone forever — an SQL RPC cannot mint GoTrue tokens; setSession() needs
  real Supabase tokens).

## IDENTITY LADDER (in order)
1. DEFAULT: `signInAnonymously()` on join/create. In-class identity = nickname + emoji.
   2 taps. No email, no Google, no birthdate (NEVER ask age).
2. OPTIONAL email via 6-digit OTP typed in-app (restore-original model).
3. OPTIONAL Google via `linkIdentity({ provider: 'google' })` — deliberately ABSENT
   from the landing page; lives only in Settings. No Google branding on public screens.
4. RECOVERY CODE for students with no email: one-time 12-char code, stored hashed,
   shown once, printable. Offered to EVERY member in the "Save my access" sheet;
   strongly recommended (skippable with explicit "I understand the risk" tap) on class
   creation. Works from a brand-new browser; requires NO existing session.
- CREATOR-ORPHAN MITIGATION: creator loses everything → class stays read-only working
  with no admin; manual maintainer-assisted transfer documented in README (owner email,
  proof = class code + creator nickname + creation date + member nicknames, one-off
  audited SQL transfer + change_log entry).

## OTP FLOW SPEC (two different Supabase flows — never confuse)
- "SAVE MY ACCESS" (upgrade CURRENT anon user): `auth.updateUser({ email })` → sends the
  EMAIL-CHANGE verification code → attaches to the SAME user id. Verify on production:
  user id identical before/after, memberships intact, no second user created.
- "RECOVER ACCESS" via email (fresh device): `auth.signInWithOtp({ email })` +
  `verifyOtp` → logs into the SAME identity. Must never be used for the upgrade path;
  never advertised as "returns your old session".
- EMAIL-CHANGE CONFIG TEST: where confirmation lands (old/new/both emails) depends on
  the "Secure email change" setting. Test the flow on a scratch project AND production
  under the SHIPPED configuration — template setup alone is not proof.
- AUTH CONFIG CHECKLIST (Day 1 of window, verified on production domain): Site URL =
  production domain; Redirect URLs = prod + localhost:5173 + Vercel previews; PKCE
  enabled; customized templates for BOTH sign-in OTP and email-change (separate
  templates, from-name "ClassPulse", code prominent); anonymous sign-ins enabled;
  MANUAL IDENTITY LINKING enabled (required to attach email/Google to an existing
  anonymous user); note auth rate limits.
- Rate limits: 3 OTP requests/hour/user client-side + Supabase server limits;
  plain-language errors. Never log/echo OTP content; never cache auth/token/OTP requests.
- Tier 1: Supabase built-in email (free). Tier 2 post-event: Resend SMTP ONLY if it
  remains free and optional. SMS OTP REJECTED (per-message cost + India DLT ≠ ₹0-MVP).

## RECOVERY SPEC — recover_access(p_code) = migrate-to-new-user (P0)
The RPC performs a DATA MIGRATION for the CURRENT session's user. NEVER returns a
session, NEVER touches tokens. Client flow on "Recover access with code" (brand-new
browser, no prior session):
1. If no session exists, explicitly `signInAnonymously()` — allowed ONLY because the
   user explicitly invoked recovery (not a silent recreation; ABSOLUTE RULE 3).
2. Call recover_access(p_code). On success: reload class data — memberships, roles,
   check-offs, attempts are now attached to the current user. Data IS the recovery.

RPC body (security definer, ONE transaction, explicit merge rules):
1. Look up code by hash (constant-time compare), single-use (used_at null), throttle
   5 failed attempts/hour/user. Wrong/used/expired → plain error.
2. Reattach memberships (per class_members row of the old user):
   - target NOT a member → move the row (keep role incl. creator, display name, avatar).
   - target ALREADY a member (collision) → drop old row, keep target's membership;
     if old was 'creator' and target 'member' → promote target (transfer). Never violate
     unique(class_id, user_id).
3. Personal rows: assignment_done + quiz_attempts move with
   ON CONFLICT (assignment_id, user_id) / (quiz_id, user_id) DO NOTHING.
4. Reassign ownership references created_by/edited_by/uploaded_by on classes,
   assignments, notices, note_files, events, quizzes, timetable_periods, day_overrides.
5. change_log entry (no sensitive values); mark code used_at.
6. Mark old auth user ORPHANED (orphans table). Do NOT delete the auth user here.
   FULL FK RULES so deletion can never fail or strand data:
   - join_requests.user_id → DELETE old user's rows (stale requests worthless).
   - feedback.user_id → REASSIGN to target (creator keeps feedback trail).
   - recovery_codes.user_id → REASSIGN to target (audit stays FK-valid).
   - change_log.changed_by → REASSIGN old→target (audit continuity; never delete history).
   - orphans.user_id → Edge Function deletes the orphan row FIRST, then the auth user,
     in one transaction.
   Rules run in ONE Edge-Function transaction after a dry-run re-check; if any table
   still references the user, deletion is SKIPPED — logged, visible orphan, never silent.
7. TESTS (G1 — block shipping until green): collision fixture (target member of one
   class, creator of another), role-transfer fixture, done/attempts conflict fixture,
   migrate after simulated storage wipe from a fresh browser context, orphan cleanup
   after 7 days, full two-user RLS pass, and FK-COVERAGE TEST (every auth.users FK has
   an explicit rule; a dry-run cleanup leaves zero dangling references).

## SHARED PHONE — PROFILE SWITCHER (gated G2)
- Local profiles: nickname + emoji chip, up to ~6 per device, own storage namespace +
  active-profile pointer.
- SWITCH CONCURRENCY GUARD (P0 — wrong-sibling writes happen here):
  * profileEpoch increments on every switch; every async op captures the epoch at start
    and MUST verify before committing a write or mutating cache; stale callbacks abort
    silently and return their queued write to the queue.
  * Switches serialized through one promise queue: await in-flight token refresh →
    unsubscribe ALL realtime channels BEFORE the session swap → setSession →
    re-subscribe → swap cache namespace.
  * TWO TABS: BroadcastChannel — another tab switches profile → this tab shows
    "Profile switched in another tab" and goes READ-ONLY until confirmed.
- Privacy: check-offs + quiz attempts per-user; no DMs; chips show nickname+emoji only;
  display names unique per class. Private-mode/storage-blocked → single-session mode.

## SESSION & STORAGE RESILIENCE
- TWO persistent caches: session cache (identity) + data cache (last-known class state).
  Queues + data caches in IndexedDB via `idb` wrapper (~1KB) — NOT localStorage (5MB
  cap, sync API). localStorage holds only tiny pointers. Isolated IndexedDB database
  name (never shared defaults like keyval-store).
- IndexedDB availability check on first access (ad blockers/privacy settings block it):
  if unavailable, set a flag, skip persistence, stay usable in-session. NEVER fall back
  to localStorage for large data.
- GOLDEN RULE: saved session fails to restore → NEVER silently create a fresh anon
  user. "Fix your access" screen, in order: (a) email OTP (same identity) — must work
  with session completely gone; (b) recovery code (explicit migrate — the ONLY place
  creating a new anon user is allowed, because the user explicitly asked); (c) "continue
  as a new student" only after explicit tap + one-line explanation of what is lost.
- Durability hint (universal, one-time, dismissible): "Your access is safe until the
  browser clears it — save it now with an email code or recovery code." (Mitigates
  Safari 7-day purge, manual clears, storage-pressure eviction.) Ask
  navigator.storage.persist() after first meaningful write; warn quietly on tight quota.
- Queued offline writes (gated G3) persist in IndexedDB per profile+class namespace,
  schema version in every queue item. Flush: online event, visibilitychange, app open.
- Cache keys versioned (cp.v1.*); stale namespaces cleared on boot.
- Return UX: one-tap resume card "Continue as <name> in <class>"; /join?code=X routes
  straight in if already a member; name conflicts → "Is that you? Recover access" +
  name variants — never block silently.

## ABUSE STRATEGY (say it honestly in the README)
Anonymous sign-ins can be abused; per-user throttles bypassable by creating new anon
users. Join throttle = first-line DETERRENCE, not a guarantee. Layers: Supabase's
built-in anon rate limits + join-RPC throttle + server-side cleanup of stale empty anon
users + monitoring join-failure rates in logs during first weeks. Escalation if abuse
appears: Cloudflare Turnstile (free) on join/create + document CSP additions. Do NOT
preemptively add CAPTCHA (friction harms the 2-tap promise). Record the decision.

## FIRST-RUN OFFLINE
Cold start, no network, no cache → cannot create/join; honest offline screen ("You need
one connection to join or create a class") + retry. If a cache exists, browse cached
content normally. Never fake a joined state.
