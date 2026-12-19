#!/usr/bin/env bash
set -euo pipefail

# ClassPulse Nightly Encrypted Database Backup
# Uses least-privilege backup_reader role (SELECT-only + permissive RLS policies).
# Never echoes credentials, dumps, or row data.
#
# Required env vars:
#   BACKUP_DATABASE_URL  - Postgres connection string for backup_reader role
#   AGE_RECIPIENT        - age X25519 PUBLIC key (safe to commit in repo)
# Optional env vars:
#   OUT_DIR              - output directory (default: ./tmp)

: "${BACKUP_DATABASE_URL:?BACKUP_DATABASE_URL is required (backup_reader role ONLY)}"
: "${AGE_RECIPIENT:?AGE_RECIPIENT (age X25519 public key) is required}"

OUT_DIR="${OUT_DIR:-./tmp}"
mkdir -p "$OUT_DIR"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
PLAIN_DUMP="${OUT_DIR}/classpulse-${STAMP}.dump"
ENC_DUMP="${PLAIN_DUMP}.age"

# Ensure plaintext dump is removed even on failure
cleanup() {
  rm -f "$PLAIN_DUMP"
}
trap cleanup EXIT

echo "Starting pg_dump via backup_reader (schema: public)..."
pg_dump \
  --format=custom \
  --no-owner \
  --no-privileges \
  --schema=public \
  --file="$PLAIN_DUMP" \
  "$BACKUP_DATABASE_URL"

echo "Encrypting dump with age..."
age --recipient "$AGE_RECIPIENT" --output "$ENC_DUMP" "$PLAIN_DUMP"

# Verify encrypted artifact is non-empty
if [[ ! -s "$ENC_DUMP" ]]; then
  echo "ERROR: encrypted backup artifact is empty" >&2
  exit 1
fi

echo "Encrypted backup created: ${ENC_DUMP} ($(wc -c < "$ENC_DUMP") bytes)"
echo "REMINDER: This backup is DATABASE-ONLY. Supabase Storage media files are NOT included."
