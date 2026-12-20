#!/usr/bin/env bash
set -euo pipefail

# Generate a permanent Android release signing keystore and upload the 4 GitHub
# Actions secrets required by .github/workflows/android-apk.yml.
#
# Run locally on your computer (needs Java keytool + authenticated `gh` CLI).
# NEVER commit the generated .jks file or paste its password in chat!

REPO="${1:-pavit12301611/classpulse}"
KEYSTORE_PATH="${KEYSTORE_PATH:-$HOME/classpulse-release.jks}"
KEY_ALIAS="${KEY_ALIAS:-classpulse}"

if ! command -v keytool >/dev/null 2>&1; then
  echo "Error: keytool not found. Install JDK 17+ first." >&2
  exit 1
fi
if ! command -v gh >/dev/null 2>&1; then
  echo "Error: gh CLI not found. Install GitHub CLI and run 'gh auth login'." >&2
  exit 1
fi

if [ -f "$KEYSTORE_PATH" ]; then
  echo "Using existing keystore: $KEYSTORE_PATH"
  read -r -s -p "Enter keystore password: " KS_PASS
  echo ""
else
  KS_PASS="$(openssl rand -base64 24 | tr -d '/+=\n' | cut -c1-24)"
  echo "Generating permanent 25-year RSA-2048 keystore at: $KEYSTORE_PATH"
  keytool -genkeypair -v \
    -keystore "$KEYSTORE_PATH" \
    -storetype PKCS12 \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass "$KS_PASS" \
    -keypass "$KS_PASS" \
    -dname "CN=ClassPulse, OU=Education, O=ClassPulse, L=Agra, S=UP, C=IN"
  echo "BACK UP $KEYSTORE_PATH and its password in a password manager (e.g. Bitwarden/Google Drive encrypted)."
fi

KS_B64="$(base64 < "$KEYSTORE_PATH" | tr -d '\n')"

printf '%s' "$KS_B64"   | gh secret set ANDROID_KEYSTORE_BASE64  --repo "$REPO"
printf '%s' "$KS_PASS"  | gh secret set ANDROID_KEYSTORE_PASSWORD --repo "$REPO"
printf '%s' "$KEY_ALIAS" | gh secret set ANDROID_KEY_ALIAS        --repo "$REPO"
printf '%s' "$KS_PASS"  | gh secret set ANDROID_KEY_PASSWORD     --repo "$REPO"

echo "Done! All 4 Android signing secrets are uploaded to $REPO."
echo "Next: trigger 'Build Android APK' from GitHub Actions -> Run workflow (future APKs will update in-place!)."
