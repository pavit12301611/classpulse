# Cosmo Hacks 2026 — 3-Minute Winning Pitch & Judge Defense Kit

> **Golden rule:** Do **NOT** list 16 features in a 3-minute pitch. Judges remember **one sharp thesis + one live magic moment + honest engineering maturity**.

---

## 1. The Sharp Thesis (10 seconds)
> *"School WhatsApp groups are chaos — homework, timetable swaps, and notices vanish under 200 messages. ClassPulse doesn't try to replace WhatsApp. One class monitor sets the timetable once, links WhatsApp via QR or 8-digit code, and ClassPulse **auto-sends today's clean single-day digest + direct join link** every morning — plus **1-tap Absent Catch-Up** and **browser-local PDF quizzes**."*

---

## 2. Exact 3-Minute Pitch Script (Memorize the Beats, Not Word-for-Word)

| Time | Beat | What You Show on Screen |
|---|---|---|
| **0:00 – 0:25** | **The Real Hook** | Hold up / show a real cluttered class WhatsApp chat: *"Every night in India, 50 students ask 'bhai kal ka HW kya hai?' and every CR types it manually. Most classroom apps fail because they ask the whole class to ditch WhatsApp."* |
| **0:25 – 1:15** | **Magic Moment #1: Real WhatsApp Auto-Digest** | Open **Digest → Link Creator WhatsApp Account** (show real QR / 8-digit pairing code + fetched real groups list + daily IST scheduler). Hit **Send Today's Digest Now** → show the single-day message landing live on WhatsApp with `/join?code=XXXXXX`. *(Keep a 45s real phone video backup in case Wi-Fi/WhatsApp acts up!)* |
| **1:15 – 1:50** | **Magic Moment #2: 1-Tap Absent Catch-Up** | Switch to **Home / `10-DEMO`** → tap **I Was Absent**. *"Missed school yesterday? Every note, task, and due date in 1 tap — zero begging classmates for photos."* |
| **1:50 – 2:20** | **Magic Moment #3: Offline PDF → Quiz Studio** | Drop a small chapter PDF → generate instant MCQs **locally inside browser memory** (`pdfjs-dist`, raw PDF never uploaded). Mention optional Groq/BYOK AI tier in 1 line. |
| **2:20 – 2:45** | **Architecture & Trust (30 sec flex)** | Flash the README architecture diagram: Browser → Vercel `/api/wa-bridge` (JWT + creator RPC check) → Railway always-on Baileys worker (`/data` volume) → WhatsApp, backed by **Supabase 31/31 RLS tables**, **76 Vitest tests + Playwright E2E**, and **`116.75 kB gz`** initial JS. |
| **2:45 – 3:00** | **Honest Close + Viral Loop** | *"1 creator auto-sends to 40 classmates every morning with a join link — zero ad spend. Our MVP uses Baileys strictly at 1 digest/day; v2 migrates to Meta's official WhatsApp Cloud API. Try it now with code **`10-DEMO`**."* |

---

## 3. Architecture Cheat Sheet (Be Able to Explain Every Arrow in 30 Seconds!)

```text
Browser (React 19 + Vite, 116.75 kB gz)
  ├─ Reads/writes class data ──────────► Supabase Postgres (31/31 tables RLS-locked)
  ├─ Optional AI / BYOK / Vision ──────► Vercel /api/ai (AES-256-GCM class keys + 20/day quota)
  └─ Creator WhatsApp linking/send ────► Vercel /api/wa-bridge (checks JWT + get_class_join_code RPC)
                                               │  x-bridge-secret (server-side ONLY, never in browser)
                                               ▼
                                         Railway Docker Worker (whatsapp-bridge/server.mjs)
                                           ├─ Baileys multi-device WebSocket (QR / 8-digit pairing)
                                           ├─ Persistent /data/sessions volume (survives redeploys)
                                           └─ 30s IST scheduler reads class_whatsapp_schedules (service_role)
                                               │
                                               ▼
                                         WhatsApp Group (1 daily single-day digest + /join?code=XXXXXX)
```

**Why couldn't Baileys run directly on Vercel?**
- Vercel serverless functions shut down right after returning an HTTP response. WhatsApp Multi-Device needs a persistent 24/7 WebSocket + local auth state (`creds.json`) + a 30-second scheduler tick. That's why we split it cleanly into a tiny Docker worker on Railway with a `/data` volume, while keeping `WA_BRIDGE_SECRET` strictly behind Vercel's `/api/wa-bridge` proxy so browser CSP stays locked to `'self'`.

**Why does `api/wa-bridge.js` call `get_class_join_code`?**
- That Postgres RPC enforces `public.is_class_creator(p_class_id)` inside the database. So even if a student steals a valid Supabase JWT and manually hits `POST /api/wa-bridge`, they get **`403 Forbidden`** — only the verified class creator can link, list groups, send, or unlink.

---

## 4. Answers to the 6 Toughest Judge Questions

### Q1: *"Baileys uses an unofficial WhatsApp protocol — won't Meta ban accounts?"*
> *"Great catch — we disclose that directly inside the linking card and README. We keep volume strictly to **1 daily opt-in digest to the creator's own class group** (never bulk DMs or scraping). For production school scale, our adapter boundary (`/api/wa-bridge`) lets us swap the Baileys worker for the **official Meta WhatsApp Business Cloud API** using pre-approved utility templates with zero frontend changes."*

### Q2: *"How is this different from Google Classroom, Notion, or Teachmint?"*
> *"All three assume teachers and students will migrate to a new platform and install notifications. In Indian schools, **WhatsApp already won**. ClassPulse is built around **shared phones** and **zero migration friction** — students don't even need an email or account to read the morning WhatsApp digest, and 1-tap `10-DEMO` / 6-char codes avoid login walls."*

### Q3: *"How do you protect underage student data and privacy?"*
> *"Minimal data by design: join with a nickname + 6-character code (no forced phone number or email). **31/31** Supabase tables enforce Row Level Security, creator-only tables revoke `PUBLIC`/`anon` completely, WhatsApp session creds never enter Supabase, PDF quizzes parse locally in browser memory, and Settings includes 5-minute Undo + self-service account/data deletion."*

### Q4: *"How do you prevent a student from spoofing teacher messages or reading someone else's class?"*
> *"Every privilege check lives in Postgres RLS and `SECURITY DEFINER` RPCs — never just hidden UI buttons. Column-level grants prevent spoofing `is_teacher`, `pinned`, or `author_label`, and `class_whatsapp_schedules` is strictly locked to `public.is_class_creator(class_id)`."*

### Q5: *"Did you use AI tools to build this?"*
> *"Yes — disclosed openly in our README. We used AI coding assistance for scaffolding, SQL/TypeScript drafting, automated test suites, and documentation inside the official build window, while making the architecture decisions, live Supabase/Railway/Vercel deployments, security hardening, and real WhatsApp integration tests ourselves."*

### Q6: *"Is anyone actually using it yet?"*
> *(Answer with **100% honesty** — never fake numbers!)* If you have live pilot classes, state the exact count of classes, students, and morning digests delivered. If not yet, say: *"The full pipeline is live in production and verified end-to-end on our test class group; our structured 7-day supervised pilot kit is ready in `docs/PILOT_KIT.md` for rollout across 2–3 sister sections next."*

---

## 5. Pre-Submission Demo Day Checklist (Before Jan 18, 2027)
- [ ] Verify **Cosmo Hacks 2026 rules**: confirm existing-vs-new repo policy & AI disclosure rules.
- [ ] Record a **45-second unedited phone backup video** of the real WhatsApp auto-digest arriving on a phone (insurance if live Wi-Fi fails!).
- [ ] Onboard **2–3 real classes** (even friends' sections or a tuition batch) and capture 1 real morning digest screenshot + 1 honest 1-line CR quote.
- [ ] Double-check Railway service + `/data` volume credits won't expire during judging week (`https://<worker>/healthz` returns `"ok":true,"configured":true,"supabaseConfigured":true`).
- [ ] Optional polish: buy a clean short custom domain (`.in` / `.app`) to replace `.vercel.app` on the Devpost link and inside WhatsApp digests.
- [ ] Rehearse the **3-minute script** out loud twice with a timer — **stop talking at 2:50!**
