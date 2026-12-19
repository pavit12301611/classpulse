#!/usr/bin/env bash
set -euo pipefail

# ClassPulse Restore Drill Script
# Decrypts an age-encrypted backup dump, restores it into a SCRATCH Postgres database,
# and verifies row counts on every public table equal the SOURCE database.
#
# SAFETY: Never point TARGET_DATABASE_URL at production!
#
# Required env vars:
#   ENCRYPTED_BACKUP     - path to .dump.age file
#   AGE_IDENTITY_FILE    - path to age private key file (NEVER commit, NEVER put in CI)
#   SOURCE_DATABASE_URL  - read-only backup_reader URL for source row-count comparison
#   TARGET_DATABASE_URL  - SCRATCH database connection string (non-production!)

: "${ENCRYPTED_BACKUP:?ENCRYPTED_BACKUP path is required}"
: "${AGE_IDENTITY_FILE:?AGE_IDENTITY_FILE path is required}"
: "${SOURCE_DATABASE_URL:?SOURCE_DATABASE_URL is required}"
: "${TARGET_DATABASE_URL:?TARGET_DATABASE_URL is required}"

if [[ "$SOURCE_DATABASE_URL" == "$TARGET_DATABASE_URL" ]]; then
  echo "ERROR: TARGET_DATABASE_URL must be a separate scratch database, never the source!" >&2
  exit 1
fi

TMP_DUMP="$(mktemp /tmp/classpulse-restore-XXXXXX.dump)"
cleanup() {
  rm -f "$TMP_DUMP"
}
trap cleanup EXIT

echo "1/4 Decrypting backup..."
age --decrypt --identity "$AGE_IDENTITY_FILE" --output "$TMP_DUMP" "$ENCRYPTED_BACKUP"

echo "2/4 Restoring schema + data into scratch database..."
pg_restore \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --dbname="$TARGET_DATABASE_URL" \
  "$TMP_DUMP"

echo "3/4 Comparing row counts (source vs restored scratch)..."
COUNT_SQL="
SELECT table_name, (xpath('/row/cnt/text()', query_to_xml(format('SELECT count(*) AS cnt FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text::int AS row_count
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;
"

SRC_COUNTS="$(psql "$SOURCE_DATABASE_URL" -At -c "$COUNT_SQL")"
DST_COUNTS="$(psql "$TARGET_DATABASE_URL" -At -c "$COUNT_SQL")"

if [[ "$SRC_COUNTS" != "$DST_COUNTS" ]]; then
  echo "ERROR: Row count mismatch between source and restored scratch DB!" >&2
  diff -u <(printf '%s\n' "$SRC_COUNTS") <(printf '%s\n' "$DST_COUNTS") || true
  exit 1
fi

echo "4/4 Row counts MATCH across all public tables!"
printf '%s\n' "$DST_COUNTS"
echo ""
echo "MEDIA GAP NOTICE: This dump contains Postgres rows ONLY."
echo "Supabase Storage objects (uploaded note images/PDFs) are NOT included and must be re-uploaded after a restore."
