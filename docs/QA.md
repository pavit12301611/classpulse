# QA & TESTING (extract from 01-MISSION.md — master wins on divergence)

## FEATURE GATES — ship nothing that hasn't passed its gate; demo only what shipped
- **G1 RECOVERY-CODE MIGRATION:** Phase-0 prototype + collision/role-transfer/attempts
  fixtures all green → ship. Not green by Jan 3 → recovery = email OTP only; README and
  video drop the code-recovery claim.
- **G2 PROFILE SWITCHER (incl. two-tab guard):** rapid-switch + refresh-in-progress +
  two-tab + browser-restart tests green → ship. Not green by Dec 29 → single-session
  mode; no switcher in the demo.
- **G3 OFFLINE WRITE QUEUE + conflict resolution:** queue idempotency +
  base_updated_at conflict-compare tests green → ship. Until then: offline = read-only
  cache + honest "you're offline — changes need a connection" (never a fake saved state).
- **G4 ENCRYPTED BACKUPS:** restore drill green UNDER THE FULL GATE (backup_reader
  dumps all rows despite RLS, restored row counts verified, media gap documented) →
  enable + claim. Until then README says "backup pipeline in progress" — no backup claim.
- **G5 Web Push / service worker:** stretch; never before core quality.
- **G6 CLASSBRAIN (AI doubt bot):** grounding test (every answer cites a real class
  note), daily rate-limit proof, AI-disclosure text, "AI down → manual search still
  works" fallback green → ship. START only if core + Quiz Lab green by Jan 6; HARD CUT
  Jan 14.
- **G7 FOCUS TOGETHER:** presence count correct with 2+ devices, hidden-tab safe, zero
  extra connections beyond the class channel → ship. START only if core green by Jan 6;
  HARD CUT Jan 14.
- **G8 DOUBT BOX:** abuse tests (flag spam, moderation queue, no identity leak via RLS
  — the anonymous label must not be circumventable by any query) → ship. START only if
  core green by Jan 6; HARD CUT Jan 14.
- **WINNER-EDGE RULE:** G6–G8 are judges-proofed extras, never pre-work for core. The
  demo video shows them ONLY if their gates passed.
- **Demo-honesty rule:** the demo video only shows features whose gates passed.

## CI (every push, GitHub Actions, free — public repo: no secrets in logs)
- Playwright E2E golden path: open landing → explore showcase → create a test class →
  join from a second context via the QR URL → post assignment → tick it → digest text
  renders → sign out → recover via EMAIL OTP → memberships intact. Must pass before
  merge to main. Must NOT depend on any gated feature.
- Lighthouse CI budgets: a11y ≥ 95, performance ≥ 85 mobile, on landing + class home.
- Bundle size check (< 200 KB gzip initial), TypeScript strict + ESLint clean.

## RLS TEST SUITE (mandatory, blocks shipping)
For EVERY table, two different users attempt: cross-class read / insert / update /
delete; own-class per role (member vs teacher vs creator per the ROLE PERMISSION
MATRIX); showcase class (read yes / write no); Storage policies (upload into another
class's path must fail). Includes RECOVERY FIXTURES (03-AUTH-RECOVERY.md) and the
FK-COVERAGE TEST (every FK referencing auth.users enumerated via pg_constraint has an
explicit reassign/delete/retain rule; dry-run cleanup leaves zero dangling references).

## DEVICE LAB (docs/device-lab.md — the REAL entry point is WhatsApp's browser)
- Desktop Playwright does NOT prove WhatsApp in-app browser / Android WebView / iOS
  contexts work. Manual checklist per context (WhatsApp Android browser, Android
  WebView, iOS Safari, iOS standalone): viewport/keyboard resize, IndexedDB +
  persistence, navigator.share + clipboard fallback, camera-app QR handoff, install
  button visibility, storage restore flow.
- Execute the FULL lab twice: Jan 11–14 freeze AND before submitting Jan 15–16. Record
  results (pass / known-limitation) in the README — honest, not aspirational.

## PIXEL-PERFECT QA MATRIX (docs/qa.md, walked before every milestone)
Widths 320/360/390/768/1280/1920 · 200% zoom · max text-size · long Devanagari strings ·
landscape phones · dark Ink theme · both data-saver tiers · keyboard-only walkthrough ·
contrast both themes ≥ 4.5:1 · Lighthouse a11y ≥ 95.

## JAN 11–14 TEST MATRIX (feature freeze week)
400kbps throttle · real low-end Android · battery saver · airplane-mode offline ·
wrong device clock · two tabs · private mode · IndexedDB-blocked · profile-switch leak ·
rapid switching · refresh-in-progress · offline queue conflicts · RLS suite re-run ·
CSP-verified flows. Plus: final restore drill.

## UNIT TESTS where they pay
Code generator · urgency + midnight + clock skew + override precedence · digest builder ·
timetable now/next · compression helper · join throttle · profile epoch swap · queue
idempotency + conflict compare · recovery migration rules.

## PHASE DISCIPLINE
At the START of every working session: identify the CURRENT PHASE and its GATE from
BUILD ORDER, state it in one line, implement ONLY that phase's requirements. Never
claim or demo a feature whose gate has not passed.
