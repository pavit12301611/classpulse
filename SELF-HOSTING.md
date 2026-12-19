# Self-Hosting ClassPulse (Free Tier)

You can run your own independent ClassPulse instance in ~15 minutes on free tiers.

## 1. Create a Supabase Project (Free Tier)
1. Create a project in your nearest region (e.g., `ap-south-1` for India).
2. Run all SQL migrations in `supabase/migrations/` in filename order (`20261219162000` → `20261219162400`).
3. Optional: run `supabase/seed_showcase.sql` to populate the `10-DEMO` read-only showcase class.
4. In **Supabase Dashboard → Authentication**:
   - Enable **Anonymous sign-ins**
   - Enable **Manual linking**
   - Set **Email OTP length** to `6`
   - Update Magic Link / Email Change / Confirm Signup templates to display `{{ .Token }}`
   - Set **Site URL** to your deployed domain and add it to **Redirect URLs**

## 2. Deploy the Frontend to Vercel (Free Tier)
1. Connect your fork of `classpulse` in Vercel.
2. Add environment variables:
   - `VITE_SUPABASE_URL` — your Supabase project URL
   - `VITE_SUPABASE_PUBLISHABLE_KEY` — your `sb_publishable_...` key (never put `sb_secret_` in `VITE_*`!)
3. Update `connect-src` in `vercel.json` to match your Supabase project hostname.
4. Deploy — `api/healthz.js` automatically monitors database reachability via `public.ping()`.

## 3. Backups (Database-Only in v1)
See [`RESTORE.md`](./RESTORE.md) to configure nightly `pg_dump` → `age` encrypted backups and the scratch-DB restore drill via `.github/workflows/backup.yml`. Note: Storage media is **not** backed up in v1.
