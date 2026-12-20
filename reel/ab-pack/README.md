# ClassPulse — 4-Strategy Soft-Launch A/B Test Reels Pack

All 4 Reels are `1080×1920`, `30fps`, `H.264 yuv420p`, `AAC 48 kHz stereo`, ~`22–23s` (built specifically to cut the 50% skip rate of the 60s promo reel and trigger organic comments/saves/shares instead of hard-sell ad skips).

Same `en-IN` narrator voice across all 4 (controlled variable), with **4 completely different themes, layouts, typography, transitions, music beds, hooks, and interaction CTAs**.

| # | File | Theme & Visual Style | Font & Layout | Transition & Music | Hook (0–2s) | Soft-Launch CTA |
|---|---|---|---|---|---|---|
| **1** | `renders/r1-pov-11pm.mp4` (`22.0s`) | **Dark Neon Night** (`#090D1A`, amber→mint) | `JetBrains Mono` clock (`11:34 PM`) + WhatsApp spam pills | Mint flash cut · Lo-fi sub + chat pings → calm chime | *"POV: raat ke saade gyarah baje yaad aaya..."* | **DM keyword:** *"Comment `CLASS` — link bhej dunga"* |
| **2** | `renders/r2-topper-secret.mp4` (`22.8s`) | **Warm Light Editorial** (`#FFF9F0` cream paper, gold) | `DejaVu Serif` magazine frame + 3-segment story bar | Horizontal wipe · Sunlit kalimba/marimba pluck + sparkle | *"Har class mein ek ladka hai jo kabhi nahi puchta..."* | **Tag trigger:** *"Apne topper dost ko tag karo"* |
| **3** | `renders/r3-pdf-magic.mp4` (`22.1s`) | **Bold Pop Coral/Cream** (`#FF6B4A` + `#4A4DE6` + mint) | Huge kinetic slam captions + live MCQ card widget + timer ring | Bounce zoom cut · 122 BPM tick/pop + swoosh ding | *"40-page PDF exam se 1 raat pehle... WATCH THIS."* | **Save/Bio trigger:** *"Save for exams · Link in bio"* |
| **4** | `renders/r4-founder-2am.mp4` (`23.4s`) | **Cozy Twilight Polaroid** (`#14111D`, amber tape) | Polaroid diary card (`LOG #01 · 2:14 AM`) + timeline dots | Soft film crossfade · Rainy-night Rhodes chords + rain | *"Sacch bolun? Humare class WhatsApp group mein..."* | **Share trigger:** *"Apne class CR ko bhej dena"* |

---

## Suggested Captions (Soft Launch — Zero Ad Vibe)

### Reel 1 (`r1-pov-11pm.mp4`)
> `POV: 11:34 PM aur kal Chemistry record submission 😭`
> Group mein scroll karte karte neend ud jaati thi, ab bas 1 code se poori class sorted.
> Comment **`CLASS`** likh do, link DM kar dunga (free hai, login bhi zaroori nahi).
> `#studentlife #indianstudents #cbse #class11 #class12 #schoolmemes #timetable`

### Reel 2 (`r2-topper-secret.mp4`)
> `Har class mein ek aisa ladka hota hai… 👀`
> Topper secret nahi tha, bas sab ek jagah synced tha.
> Apne class ke sabse calm dost ko tag karo 👇
> `#topper #schoollife #indianstudents #studyhacks #examprep #cbse #classpulse`

### Reel 3 (`r3-pdf-magic.mp4`)
> `Exam se ek raat pehle 40-page PDF… try this instead ⚡`
> Bina upload hue, bina account banaye seedha MCQs ready.
> Exams ke liye save kar lo 🔖 (link bio mein hai).
> `#examprep #pdfquiz #studytips #cbseboard #icse #indianstudents #studygram`

### Reel 4 (`r4-founder-2am.mp4`)
> `2 AM side project log #01 ☕🌧️`
> Class WhatsApp pe sab kho jaata tha toh ek chhota sa experiment banaya — abhi bhi improve kar raha hoon.
> Kaam ka lage toh apne CR ko forward kar dena. Feedback comments mein batao!
> `#buildinpublic #studentfounder #indiehacker #edtech #schoollife #classpulse`

---

## How to Pick the Winner (After 48 Hours per Reel)
Post **1 Reel per day** (7:30 PM – 9:30 PM IST — peak student scroll window) and compare in **Instagram Insights**:
1. **Skip rate / 3-sec hold** (target: `< 30%` skip / `> 70%` hold) — tells you which **Hook + Theme** wins.
2. **Average watch time %** (target: `> 65%` on a 22s reel) — tells you which **Pacing + Visual Cut** wins.
3. **Interactions per 100 views** (`(Likes + Comments + Shares + Saves) / Reach × 100`) — Shares & Saves push Reels furthest on Insta's algorithm!

Replicate the **top 1–2 winning styles** for the next 10 Reels (e.g., if `r1-pov-11pm` wins on comments & `r3-pdf-magic` wins on saves, double down on dark-mode relatable hooks + fast transformation demos).

## Re-render
```bash
PYTHONPATH=/tmp/pylibs python3 reel/ab-pack/render_all.py
```
Visual preview sheet: `reel/ab-pack/contact-sheet-all-4.jpg`.
