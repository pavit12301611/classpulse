# Contributing to ClassPulse

Thank you for helping improve **ClassPulse**!

## Ground Rules
- Keep ClassPulse **free and ad-free** for students — no tracking pixels, no paid walls, no SMS OTP costs.
- Never commit secrets (`.env`, `sb_secret_*`, database passwords, or `age` private keys).
- Follow the **Golden Rule**: never silently recreate an anonymous user when a saved session fails to restore.
- Keep initial JS bundle **under 200 KB gzipped** — avoid heavy dependencies (no Three.js, no UI kits, no moment/luxon, no QR libraries).
- Zero `dangerouslySetInnerHTML` or `innerHTML`. Ban SVG uploads.

## Local Development
```bash
npm install
cp .env.example .env   # add your own Supabase URL & publishable key
npm run dev
```

## Before Opening a PR
```bash
npm run typecheck
npm test
npm run build
```

All PRs are checked automatically by `.github/workflows/ci.yml`.
