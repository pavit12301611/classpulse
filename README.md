# ClassPulse

> **One timetable. Auto-sent on WhatsApp every morning.**
> Built *with* WhatsApp, not against it — turning chaotic class groups into a calm daily digest, 1-tap Absent Catch-Up, and browser-local PDF quizzes.

**Live Demo:** [https://classpulse-blond.vercel.app](https://classpulse-blond.vercel.app) *(tap **Open Demo Class** / code **`10-DEMO`** — zero signup)*
**Pitch & Judge Defense Kit:** [`docs/HACKATHON_PITCH.md`](./docs/HACKATHON_PITCH.md)
**Android Wrapper (optional sideload APK):** [Latest Release (`ClassPulse.apk`)](https://github.com/pavit12301611/classpulse/releases/latest/download/ClassPulse.apk)

Built for **Cosmo Hacks 2026** (**Middle/High School** division) by Pavit Singh. Free, open-source (MIT), and ad-free.

---

## The 3-Feature Wedge (Why Judges & Students Remember It)

Most classroom apps fail because they ask 50 students to ditch WhatsApp. **ClassPulse plugs straight into the WhatsApp group a class already uses:**

1. **Real WhatsApp Auto-Digest (Live Multi-Device Linking)**
   - The class creator links WhatsApp via **QR code** or **8-digit pairing code** (same-phone friendly).
   - Fetches **real WhatsApp groups & contacts** from the linked account.
   - Automatically sends **that single day's digest** (never tomorrow's) + the **direct `/join?code=XXXXXX` class link** every morning at the creator's chosen IST time.
   - *Natural viral loop:* 1 creator reaches 30–60 classmates every morning with zero ad spend.
2. **1-Tap Absent Catch-Up**
   - Missed a day? Pull every note, homework deadline, and timetable swap you missed in one tap.
3. **PDF → Instant Quiz Studio (Offline-First)**
   - Parses chapter PDF/TXT/MD **locally in browser memory** via lazy-loaded `pdfjs-dist` (raw PDF never uploaded or stored).
   - Choose **Offline (₹0, instant)** or **AI** to generate MCQs, Fill-in-the-Blanks, True/False, Short Answer, and flashcards.

> **Secondary Classroom Helpers (optional, never clutter the pitch):** Live Timetable Overrides, Deadline Radar, Smart Bag Packer, Pinned Notices & Compressed Blackboard Photos, Calm Focus Timer, Group Task Board, Moderated Doubt Box (no DMs), Class Chat with Quiet Mode, Printable A4 QR Poster, 1-tap Shared-Phone Sibling Switcher, and ClassBrain AI Helper.

---

## System Architecture

```mermaid
flowchart LR
  U[Browser / Android WebView\nReact 19 + Vite · 116.75 kB gz] -->|Supabase JS + JWT| SB[(Supabase Postgres\n31/31 tables RLS-locked\n15 SQL migrations)]
  U -->|POST /api/ai| AI[Vercel Serverless Proxy\nAES-256-GCM class keys\n20/day free quota]
  U -->|POST /api/wa-bridge\nBearer JWT| PX[Vercel Serverless Proxy\nVerifies JWT + creator RPC\nCSP stays 'self']
  PX -->|x-bridge-secret\nserver-side only| WA[Railway Docker Worker\nwhatsapp-bridge/server.mjs\nBaileys + /data volume]
  WA -->|30s IST scheduler\nservice_role| SB
  WA -->|Multi-device WS| WAPP((WhatsApp Group\n1 daily digest + join link))
```

**Why split Vercel + Railway?** Serverless functions stop after each HTTP request and cannot hold a 24/7 WhatsApp WebSocket, session auth state (`/data/sessions`), or a 30-second IST scheduler. Keeping `WA_BRIDGE_SECRET` strictly inside Vercel's `/api/wa-bridge` proxy keeps `vercel.json` CSP locked to `'self'`, and verifying `public.get_class_join_code(class_id)` inside Postgres blocks non-creators with `403`.

**Honest Protocol Tradeoff (Baileys → Official Cloud API):**
- MVP uses `@whiskeysockets/baileys` (WhatsApp Web's unofficial multi-device protocol) so any student CR can link their existing group in 10 seconds with zero business-verification delay. We disclose this warning directly in the UI and restrict usage to **1 daily digest** to the creator's own class group.
- **Migration path:** Because all WhatsApp calls sit behind `/api/wa-bridge`, production school scale can swap the worker for **Meta's Official WhatsApp Business Cloud API** (approved utility templates + explicit opt-in) with zero frontend changes.

---

## Built for Real Shared-Phone Constraints

Designed around **ASER 2024** realities (in rural India, **89.1%** of 14–16-year-olds report a smartphone at home, yet only **31.4%** of smartphone users own a personal phone):
- **Zero registration wall:** join with a 6-character code + nickname (no forced email or phone number).
- **1-tap sibling switcher:** active avatar, nickname, and class stay visible in the header; `enqueueProfileSwitch()` with a monotonic epoch guard prevents wrong-sibling writes.
- **Self-service safety & control:** creator remove member, 5-minute Undo on deletes, creator permanent class destroy, leave class, and personal data deletion inside Settings.
- **Lightweight & accessible:** soft pastel clay design system (**22/22 WCAG AA/AAA contrast pairs**), light/dark themes, EN/HI toggle, **`116.75 kB gz`** initial JS (`< 200 kB` budget).

---

## Verified Status vs Honest Gaps

| Area | Status | Evidence |
|---|---|---|
| **Database & RLS (`classpulse-prod`, `ap-south-1`)** | **VERIFIED LIVE** | **31/31** `public` tables with RLS enabled · **15** versioned SQL migrations |
| **Real WhatsApp Account Linking** | **LIVE END-TO-END** | Railway Docker worker (`whatsapp-bridge/`, `/healthz` + `/data` volume) + Vercel `/api/wa-bridge` + Supabase `class_whatsapp_schedules` creator-only RLS |
| **Creator Auth & AI Key Security** | **VERIFIED (DB)** | `class_whatsapp_schedules` revoked from `PUBLIC`/`anon`; `class_ai_keys` stores **AES-256-GCM `v1:` ciphertext only**; column-level grants block spoofing `is_teacher`/`pinned` |
| **Automated Tests & CI** | **76/76 + E2E** | 7 Vitest suites (`api`, `a11y_theme`, `unit`, `whatsapp_digest`, `questionnaire`, `admin_panel`, `legal_compliance`) + Playwright Chromium E2E in GitHub Actions |
| **Color Accessibility** | **22/22 PASS** | Mathematically verified WCAG AA/AAA (`>= 4.5:1`) in light & dark modes |
| **Bundle Performance** | **PASS** | **`116.75 kB gz`** initial JS · **`11.19 kB gz`** CSS (`pdfjs-dist` & heavy tabs lazy-loaded) |
| **Live Production Hosting** | **LIVE** | [classpulse-blond.vercel.app](https://classpulse-blond.vercel.app) · `/api/healthz` OK · CSP locked to `'self'` + Supabase |
| **Official Meta WhatsApp Cloud API** | **ROADMAP** | MVP uses Baileys multi-device (disclosed in UI); adapter boundary ready for Cloud API |
| **7-Day Supervised Class Pilot** | **KIT READY** | Playbook in [`docs/PILOT_KIT.md`](./docs/PILOT_KIT.md) — no fake adoption claims |
| **Google Play Store TWA (`.aab`)** | **PARKED** | Optional sideload APK only (`android/`); Play signing/listing not started |
| **Offline Service Worker (`sw.js`)** | **NOT BUILT** | Manifest, icons, and local PDF tool work; background write queue not built |
| **Hindi Coverage** | **PARTIAL** | Core navigation & `<html lang>` toggle work; secondary tabs remain partly English |

---

## Quick Start

```bash
npm install
cp .env.example .env   # add VITE_SUPABASE_URL & VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev
```

To enable the optional **WhatsApp Auto-Digest Bridge** (Railway / Render / Fly.io + Vercel proxy), follow [`whatsapp-bridge/README.md`](./whatsapp-bridge/README.md).
To enable optional **ClassBrain AI** on Vercel, set server-side `GROQ_API_KEY` and `CLASS_AI_ENC_KEY` (32-byte base64) — **never** prefix secrets with `VITE_`.

## Automated Checks

```bash
npm run typecheck   # TypeScript strict (0 errors)
npm test            # 76 Vitest tests across 7 files
npm run build       # Production build (116.75 kB gz initial JS)
npm run test:e2e    # Playwright Chromium smoke E2E (runs in CI)
```

## Documentation

- [`docs/HACKATHON_PITCH.md`](./docs/HACKATHON_PITCH.md) — **3-Minute Cosmo Hacks Pitch & Tough Judge Q&A**
- [`whatsapp-bridge/README.md`](./whatsapp-bridge/README.md) — **Deploy the Always-On WhatsApp Bridge**
- [`docs/PILOT_KIT.md`](./docs/PILOT_KIT.md) — **7-Day Real Class Pilot Playbook**
- [`PROGRESS.md`](./PROGRESS.md) · [`RESTORE.md`](./RESTORE.md) · [`SELF-HOSTING.md`](./SELF-HOSTING.md)
- [`CONTRIBUTING.md`](./CONTRIBUTING.md) · [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md)

## AI Disclosure (Cosmo Hacks 2026)

ClassPulse was built inside the official build window (Dec 19, 2026 – Jan 18, 2027) with AI coding assistance for scaffolding, SQL/TypeScript drafting, automated test suites, and documentation. System architecture, live Supabase/Railway/Vercel deployments, security hardening, and real WhatsApp multi-device testing are documented transparently in this repository.

## License

MIT © 2026 Pavit Singh
