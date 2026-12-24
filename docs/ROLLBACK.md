# Deployment & 1-Minute Rollback Runbook

Use this playbook if a deploy introduces a live bug in **ClassPulse**.

---

## 1. Frontend & Serverless API Rollback (Vercel)
1. Open **Vercel Dashboard → `classpulse` → Deployments**.
2. Find the last known-good **`Production`** deployment marked **`READY`**.
3. Click **`...` → Instant Rollback** *(or **Promote to Production**)*.
4. Verify live health:
   ```bash
   curl -fsS https://classpulse-blond.vercel.app/api/healthz
   ```
   Expected: `{"ok":true,"db_time":"..."}`.

*Note: Changing Vercel env vars (`WA_BRIDGE_URL`, `WA_BRIDGE_SECRET`, `GROQ_API_KEY`, `CLASS_AI_ENC_KEY`) takes effect only after a **Redeploy**.*

---

## 2. WhatsApp Bridge Rollback (Railway)
> **CRITICAL:** Never delete or unmount the **`/data`** volume during a rollback — `/data/sessions` holds linked WhatsApp sessions (`creds.json`).

1. Open **Railway → `whatsapp-bridge` service → Deployments**.
2. Click the previous **`Active` / `Success`** deployment → **`Redeploy` / `Rollback`**.
3. Confirm healthcheck:
   ```bash
   curl -fsS https://<your-railway-domain>/healthz
   ```
   Expected: `{"ok":true,"configured":true,"supabaseConfigured":true,"activeSessions":...}`.

---

## 3. Database Migration Rollback (Supabase)
- **Rule:** Prefer **forward-only, backward-compatible migrations** (add nullable columns first; never drop/rename live columns in the same PR as frontend changes).
- If a migration breaks production:
  1. Roll back the frontend/worker first (Sections 1–2) if it references the new schema.
  2. Write a small **new compensating migration** (do not rewrite applied migration files in `supabase/migrations/`).
  3. For catastrophic data loss, restore from an encrypted nightly backup following [`RESTORE.md`](./RESTORE.md).

---

## 4. Rotating `WA_BRIDGE_SECRET` Safely
1. Generate a new secret (`openssl rand -hex 24`).
2. Update `WA_BRIDGE_SECRET` in **Railway** → deploy.
3. Update `WA_BRIDGE_SECRET` in **Vercel** (`classpulse` → Settings → Environment Variables) → **Redeploy**.
4. Verify **Digest → Refresh status** succeeds inside a creator class.
