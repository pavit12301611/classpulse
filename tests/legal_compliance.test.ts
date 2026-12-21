import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(process.cwd());
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

describe('4-law launch privacy & compliance checks (DPDP · GDPR · CIPA · CAN-SPAM)', () => {
  it('loads zero external Google Fonts or third-party session-replay scripts', () => {
    const html = read('index.html');
    const pkg = read('package.json');
    const main = read('src/main.tsx');

    for (const bad of [
      'fonts.googleapis.com',
      'fonts.gstatic.com',
      'hotjar',
      'clarity.ms',
      'posthog',
      'fullstory',
      'logrocket',
      'mixpanel',
      'googletagmanager',
    ]) {
      expect(html.toLowerCase()).not.toContain(bad);
      expect(pkg.toLowerCase()).not.toContain(bad);
      expect(main.toLowerCase()).not.toContain(bad);
    }
  });

  it('locks CSP to self for scripts and fonts in vercel.json', () => {
    const vercel = read('vercel.json');
    expect(vercel).toContain("script-src 'self'");
    expect(vercel).toContain("font-src 'self'");
  });

  it('discloses DPDP Act 2023 age/parental consent, GDPR fonts/IP, CIPA replay, and CAN-SPAM transactional emails', () => {
    const pages = read('src/views/StaticPages.tsx');
    expect(pages).toContain('DPDP Act 2023');
    expect(pages).toContain('parent/guardian permission');
    expect(pages).toContain('ap-south-1');
    expect(pages).toContain('Grievance & Data Protection contact');
    expect(pages).toContain('fonts.googleapis.com');
    expect(pages).toContain('session replay');
    expect(pages).toContain('Transactional Emails Only');
  });

  it('requires explicit 18+ or parent/guardian consent on optional Google/email sign-in', () => {
    const auth = read('src/components/AuthModal.tsx');
    expect(auth).toContain('id="auth-consent"');
    expect(auth).toContain('parent/guardian permission');
    expect(auth).toContain('disabled={busy !== null || !consent}');
    expect(auth).toContain('Transactional login code only');
  });

  it('surfaces the student-safe trust badge on LandingView and JoinView', () => {
    const landing = read('src/views/LandingView.tsx');
    const join = read('src/views/JoinView.tsx');
    expect(landing).toContain('DPDP-friendly');
    expect(landing).toContain('No session replay');
    expect(join).toContain('parent/guardian permission');
  });
});
