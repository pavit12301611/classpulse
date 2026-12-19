# ClassPulse Backup & Restore Runbook (`RESTORE.md`)

> **Status (Gate G4):** Scripts, `backup_reader` role, and permissive SELECT-only RLS
> policies are deployed and catalog-verified on `classpulse-prod`. The **live networked
> restore drill** (`pg_dump` → `age` → decrypt → restore into a scratch Supabase project)
> has NOT yet been executed because the build sandbox restricts outbound Postgres traffic.
> Until the drill passes and row counts are recorded here, README claims remain
> **"backup pipeline in progress"**.

## 1. Security Model
- **Database connection (not an API key):** `pg_dump` connects as the least-privilege
  Postgres role `backup_reader` (`NOLOGIN` by default in migration `0004`, zero write
  grants, explicit permissive `FOR SELECT TO backup_reader USING (true)` RLS policies on
  all 21 `public` tables).
- **No master credentials in CI:** GitHub Actions stores ONLY `BACKUP_DATABASE_URL`
  (the `backup_reader` connection URL, masked via `::add-mask::`). The master `postgres`
  password and `SUPABASE_SECRET_KEY` never enter GitHub.
- **Encryption at rest:** Every dump is encrypted with `age` (X25519). Only the **public**
  recipient key (`AGE_RECIPIENT`) is stored in repo/CI variables. The **private** key
  lives ONLY in the owner's password manager.

## 2. One-Time Owner Setup
1. Generate an `age` keypair locally:
   ```bash
   age-keygen -o classpulse-backup-private.key
   ```
   Store `classpulse-backup-private.key` in your password manager and delete the loose file.
   Copy the printed `age1...` **public** key.
2. Enable login with a strong password on `backup_reader` in Supabase SQL Editor
   (do NOT commit the password):
   ```sql
   ALTER ROLE backup_reader LOGIN PASSWORD '<strong-random-password>';
   ```
3. Add GitHub Actions secrets/variables on `pavit12301611/classpulse`:
   - Secret: `BACKUP_DATABASE_URL` = `postgresql://backup_reader.<ref>:<password>@<pooler-host>:5432/postgres?sslmode=require`
   - Variable: `AGE_RECIPIENT` = `age1...` (public key)

## 3. Running a Backup
```bash
chmod +x scripts/backup.sh
BACKUP_DATABASE_URL="..." AGE_RECIPIENT="age1..." ./scripts/backup.sh
```

## 4. Running the Restore Drill (Gate G4 Requirement)
1. Create a temporary **scratch** Supabase project (free tier, `ap-south-1`).
2. Run migrations `0001`–`0005` on the scratch project (or verify `auth.users` exists for FKs).
3. Run:
   ```bash
   chmod +x scripts/restore-drill.sh
   ENCRYPTED_BACKUP=./tmp/classpulse-YYYYMMDDTHHMMSSZ.dump.age \
   AGE_IDENTITY_FILE=~/secure/classpulse-backup-private.key \
   SOURCE_DATABASE_URL="postgresql://backup_reader..." \
   TARGET_DATABASE_URL="postgresql://postgres...<scratch>..." \
   ./scripts/restore-drill.sh
   ```
4. Confirm output prints `Row counts MATCH across all public tables!` and spot-check real
   rows (classes, assignments, notices, timetable_periods).
5. Record the date, row counts, and pass status in `README.md` and `PROGRESS.md`.
6. Delete the scratch project when finished.

## 5. Known Limitation — Media Gap (v1)
An SQL `pg_dump` does **NOT** back up Supabase Storage files (uploaded note images and
PDFs inside the `notes` bucket). v1 scope is **database-only backups**. After any real
disaster restore, Storage files must be re-uploaded. Automated Storage media sync is a
stretch item.
