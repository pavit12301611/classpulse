# DESIGN SPEC — "Paper Pulse" (extract from 01-MISSION.md — master wins on divergence)

## Concept
A warm, focused app for school classes, carrying a living paper heartbeat — a copper
pulse line that travels the screen like a class's day, over warm paper, ink type and a
gold horizon.

## Design tokens (CSS custom properties — the single source of visual truth)
- Light "Paper": bg #FDFBF7 · surface #FFFFFF · ink #241B14 · muted #6B5D4F ·
  copper #C0714C · gold #D9A94E · radar red #D64541 · success #3E7C4F.
- Dark "Ink": bg #17130F · surface #221B15 · text #F5EFE6 · same copper/gold accents;
  every pair re-verified for contrast ≥ 4.5:1. Default follows system; universal setting.
- 4px spacing grid; radius tokens (4/8/12/999); two elevation shadow tokens; motion
  tokens (160ms/300ms/spring) — no magic numbers.
- Type scale 1.25, 320px-safe, tabular numerals, system Devanagari fallback (do NOT
  ship a Hindi webfont). Universal text-size setting (85%–125%) that never breaks
  layout. Touch targets ≥ 44px; primary actions in bottom sheets on phones.
- Component state matrix (enforced in review): default, hover, focus-visible, active,
  disabled, loading, error, empty, offline. Loading = skeletons shaped like content
  (never spinners); empty = one-line explanation + one inline-SVG illustration + the
  filling action; error = plain language + retry.

## Landing hero — "the pulse" (Canvas 2D ONLY, no WebGL)
- One canvas, DPR-capped (≤2), pixel area capped on small screens; ONE rAF clock for
  the whole page; IntersectionObserver pauses off-screen; document.hidden and battery
  saver pause all; data saver renders the static tier immediately.
- Copper pulse line: Catmull-Rom path, y-offset = 2 sine harmonics:
  y(x,t) = A1·sin(0.9x + t·1.1) + A2·sin(2.3x − t·0.7), A1 = 6px, A2 = 3px.
- Gold "heartbeat" spike travels the line:
  spike(x,t) = 18px·exp(−((x − v·t mod W)²)/(2·28²)), v ≈ 90px/s.
- Story beats (τ seconds, time-based intro, NOT scroll-locked):
  τ 0.0–0.3 · line grows from left with a soft 6% tip fade;
  τ 0.3–1.2 · heartbeat spike appears, first full crossing;
  τ 1.2–2.0 · headline words scramble-in over the line (per-glyph, 20–40ms stagger),
  sub-line fades up 12px;
  τ 2.0+ · idle loop; pointer proximity raises local amplitude ×2 with ease-out decay
  (radius 120px, lerp 0.12/frame);
  scroll τ: amplitude tightens to 40% + a radar ring radiates from the CTA once
  (600ms, opacity 0.5→0).
- Frame budget: ≤16ms on a 2019-class Android; if the last 30-frame average exceeds
  14ms, auto-degrade tier 1 (single harmonic, halved spike speed); tier 2: static line
  with a CSS-drawn gold dot. prefers-reduced-motion renders tier 2 immediately.

## In-app motion (CSS transforms/opacity ONLY — no JS animation loops on app screens)
- Section divider: 2px pulse-line SVG "beats" once on scroll into view.
- Radar cards: urgency ring (conic-gradient) animates stroke-dashoffset once on mount;
  due-soon = slow 3s breathing ring; overdue = radar red + clock icon.
- Done-toggle: 180ms spring scale 0.92→1 with ink strike-through wipe (left→right).
- Screen transitions: 160ms fade + 8px rise. Every animation has a reduced-motion
  static equivalent; nothing animates color/layout; zero per-frame React state updates.

## Screens (mobile-first, 320px min, keyboard operable, visible focus, skip link)
1. Landing: pulse hero + "One code for your whole class" + Create / Join / **Try the
   demo**. NO sign-in buttons on the landing. Returning visitors get the resume card.
   Footer: privacy, terms, feedback, changelog.
2. Join: code (pre-filled from QR URL) + nickname + emoji picker; "Recover access"
   link; profile chips if saved profiles exist; honest offline screen if cold and
   disconnected.
3. Class shell: class switcher + PROFILE SWITCHER (emoji chips, "Add profile") +
   settings sheet (theme Paper/Ink/system, language, text size, data saver status,
   Save my access — universal options).
4. Class home: today's adjusted timeline (now / next), quick actions, pinned notices
   (Read aloud), digest share.
5. Timetable: week grid + editor (creator/teachers) + "adjust today"
   (substitute/free/double/holiday/exam) + member "flag a correction" flow;
   last-edited-by chips; undo bar.
6. Deadline radar: ranked cards with urgency rings, done toggle, duplicate hint, share.
7. Notices & notes: two tabs, upload progress + Enhance filter + size guard, storage
   meter, flag-for-review.
8. Quiz Lab: paste → generate (shared class-wide) → private attempt → opt-in ranged
   leaderboard; manual builder always available.
9. Teacher quick view: read-only timetable/radar/notices, big type, printable.
10. Board: exam/opportunity/community list with month filter + WhatsApp share.
11. Digest: tomorrow card, in-app + WhatsApp text preview, share button.
12. Settings/creator: join code + QR + rotate, approval toggle, members (rename),
    export, leave class, transfer creator, recovery code (re-generate), archive +
    new session.
13. /poster: printable A4 poster (QR + join code + class name, Paper Pulse styling).
14. Privacy + Terms pages (EN/HI, with the retention table), Feedback sheet,
    "What's new".
- Gated screens appear only when their gates pass (Doubt Box G8, Focus Together G7,
  ClassBrain G6 — see 05-QA-TESTING.md).

## Data saver & i18n
- Network Information API applied automatically: compressed images only, static hero,
  no autoplay; pause hero + realtime on document.hidden and battery saver.
- Hindi/English toggle; key screens translated; i18n scaffolding from Day 1.
