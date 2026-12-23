# ClassPulse WhatsApp Bridge (Real Linked Devices + Auto-Send)

Companion **always-on Node.js worker** powered by `@whiskeysockets/baileys` so class creators can **actually link their WhatsApp account** (via QR code or 8-digit pairing code), pick a **real WhatsApp group or contact**, and **automatically send that single day's digest + `/join?code=XXXXXX`** every day at their chosen IST time.

> **Why a separate worker?** Vercel serverless functions stop after each HTTP request and cannot keep a persistent WhatsApp WebSocket open 24/7. Hosting this tiny Docker container on **Railway**, **Render**, **Fly.io**, or a free **Oracle VPS** keeps your linked sessions alive continuously while keeping `WA_BRIDGE_SECRET` off the frontend.

> **Protocol honesty:** Baileys uses WhatsApp Web's unofficial multi-device protocol (not endorsed by Meta). Keeping usage strictly to **1 daily digest to your own class group** is low volume, though unofficial clients always carry a small account-restriction risk.

---

## 3-Minute Deploy (Railway / Render / Fly.io)

1. **Deploy `whatsapp-bridge/`** using the included `Dockerfile` and mount a persistent volume at **`/data`** (so linked WhatsApp sessions survive restarts).
2. **Set these environment variables on the worker:**
   ```env
   WA_BRIDGE_SECRET=<generate-a-long-random-string-min-16-chars>
   SUPABASE_URL=https://arnlwcvlvdupdzioadyy.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=<your-supabase-service-role-key>
   APP_ORIGIN=https://classpulse-blond.vercel.app
   SESSIONS_DIR=/data/sessions
   ```
3. **Set these 2 environment variables on Vercel (Production) & Redeploy:**
   ```env
   WA_BRIDGE_URL=https://<your-deployed-bridge-domain>
   WA_BRIDGE_SECRET=<exact-same-secret-from-step-2>
   ```

Done! Creators can immediately open **Digest → Link WhatsApp Account**, scan the QR (or enter the 8-digit pairing code on the same phone), pick their real WhatsApp group from the fetched list, and turn on **Daily Auto-Send**.
