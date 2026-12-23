import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildDigestText } from '../src/lib/code';
import {
  APK_DOWNLOAD_URL,
  buildClassJoinUrl,
  buildWhatsAppDirectUrl,
  DEFAULT_DAILY_DIGEST_CONFIG,
  filterItemsForSingleDate,
  sanitizeWhatsAppGroupLink,
  sanitizeWhatsAppPhone,
  shouldShowDailyDigestPrompt,
} from '../src/lib/whatsappDigest';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

describe('Single-Day WhatsApp Daily Digest & Class Join Link', () => {
  it('filters assignments strictly to one single IST date (excludes tomorrow & yesterday)', () => {
    const items = [
      { id: 'yday', due_at: '2026-12-22T18:00:00Z' }, // 2026-12-22 23:30 IST
      { id: 'today-early', due_at: '2026-12-22T19:00:00Z' }, // 2026-12-23 00:30 IST
      { id: 'today-late', due_at: '2026-12-23T17:00:00Z' }, // 2026-12-23 22:30 IST
      { id: 'tmrw', due_at: '2026-12-23T19:00:00Z' }, // 2026-12-24 00:30 IST
    ];
    const onlyToday = filterItemsForSingleDate(items, '2026-12-23');
    expect(onlyToday.map((x) => x.id)).toEqual(['today-early', 'today-late']);
  });

  it('builds direct class join URLs instead of the plain homepage URL', () => {
    expect(buildClassJoinUrl('https://classpulse-blond.vercel.app', 'cls-123', 'AB3K7P')).toBe(
      'https://classpulse-blond.vercel.app/join?code=AB3K7P',
    );
    expect(buildClassJoinUrl('https://classpulse-blond.vercel.app/', 'cls-demo', null, true)).toBe(
      'https://classpulse-blond.vercel.app/join?code=10-DEMO',
    );
    expect(buildClassJoinUrl('https://classpulse-blond.vercel.app', 'cls-123', null, false)).toBe(
      'https://classpulse-blond.vercel.app/c/cls-123',
    );
  });

  it('normalizes WhatsApp phone numbers and validates official group links only', () => {
    expect(sanitizeWhatsAppPhone('9876543210')).toBe('919876543210');
    expect(sanitizeWhatsAppPhone('09876543210')).toBe('919876543210');
    expect(sanitizeWhatsAppPhone('+91 98765-43210')).toBe('919876543210');
    expect(sanitizeWhatsAppPhone('')).toBe('');

    expect(sanitizeWhatsAppGroupLink('https://chat.whatsapp.com/AbC123XyZ')).toBe(
      'https://chat.whatsapp.com/AbC123XyZ',
    );
    expect(sanitizeWhatsAppGroupLink('https://evil.com/group')).toBeUndefined();
    expect(sanitizeWhatsAppGroupLink('javascript:alert(1)')).toBeUndefined();
  });

  it('builds direct wa.me links for contacts and picker links for groups', () => {
    const contactUrl = buildWhatsAppDirectUrl('Hello class!', {
      id: '1',
      label: 'Rohit CR',
      kind: 'contact',
      phone: '9876543210',
    });
    expect(contactUrl).toBe('https://wa.me/919876543210?text=Hello%20class!');

    const groupUrl = buildWhatsAppDirectUrl('Hello class!', {
      id: '2',
      label: 'Class 10-B',
      kind: 'group',
    });
    expect(groupUrl).toBe('https://wa.me/?text=Hello%20class!');
  });

  it('shows daily digest reminder only when enabled, time reached, and not sent today', () => {
    // 2026-12-23 02:15 UTC = 2026-12-23 07:45 IST
    const ist0745 = Date.parse('2026-12-23T02:15:00Z');
    // 2026-12-23 01:30 UTC = 2026-12-23 07:00 IST
    const ist0700 = Date.parse('2026-12-23T01:30:00Z');

    expect(shouldShowDailyDigestPrompt(DEFAULT_DAILY_DIGEST_CONFIG, ist0745)).toBe(false);
    expect(
      shouldShowDailyDigestPrompt({ ...DEFAULT_DAILY_DIGEST_CONFIG, enabled: true, sendTime: '07:30' }, ist0700),
    ).toBe(false);
    expect(
      shouldShowDailyDigestPrompt({ ...DEFAULT_DAILY_DIGEST_CONFIG, enabled: true, sendTime: '07:30' }, ist0745),
    ).toBe(true);
    expect(
      shouldShowDailyDigestPrompt(
        { ...DEFAULT_DAILY_DIGEST_CONFIG, enabled: true, sendTime: '07:30', lastSentDate: '2026-12-23' },
        ist0745,
      ),
    ).toBe(false);
  });

  it('includes direct join link, class code, single-day due label & events in digest text', () => {
    const text = buildDigestText({
      className: 'Class 10-B',
      dateLabel: 'Wed, 23 Dec',
      periods: [{ start: '8:00 AM', subject: 'Maths', room: 'Rm 12' }],
      dueTomorrow: [{ subject: 'Physics', title: 'Ray Diagram' }],
      dueLabel: 'Due today',
      events: [{ title: 'Science Quiz', kind: 'exam' }],
      notices: [{ title: 'Bring lab coat', pinned: true }],
      joinUrl: 'https://classpulse-blond.vercel.app/join?code=AB3K7P',
      joinCode: 'AB3K7P',
    });
    expect(text).toContain('Due today:');
    expect(text).toContain('Events today:');
    expect(text).toContain('[EXAM] Science Quiz');
    expect(text).toContain('Join our class: https://classpulse-blond.vercel.app/join?code=AB3K7P');
    expect(text).toContain('Class code: AB3K7P');
  });

  it('ships compact Android app download button in dashboard header and single-day digests', () => {
    const app = read('src/App.tsx');
    expect(app).toContain('!isInsideApk');
    expect(app).toContain('aria-label="Download Android app"');
    expect(app).toContain('APK_DOWNLOAD_URL');
    expect(APK_DOWNLOAD_URL).toContain('ClassPulse.apk');

    const digest = read('src/components/class/DigestTab.tsx');
    expect(digest).toContain('filterItemsForSingleDate');
    expect(digest).toContain('buildClassJoinUrl');
    expect(digest).toContain('WhatsAppLinkCard');
    expect(digest).not.toContain('tomorrowStr');

    const linkCard = read('src/components/class/WhatsAppLinkCard.tsx');
    expect(linkCard).toContain('Link Creator WhatsApp Account');
    expect(linkCard).toContain('Scan QR Code');
    expect(linkCard).toContain('8-Digit Code');
    expect(linkCard).toContain('group');
    expect(linkCard).toContain('Auto-send daily');

    const proxy = read('api/wa-bridge.js');
    expect(proxy).toContain('get_class_join_code');
    expect(proxy).toContain('WA_BRIDGE_SECRET');
    expect(proxy).toContain('x-bridge-secret');

    const worker = read('whatsapp-bridge/server.mjs');
    expect(worker).toContain('makeWASocket');
    expect(worker).toContain('requestPairingCode');
    expect(worker).toContain('groupFetchAllParticipating');
    expect(worker).toContain('runSchedulerTick');
    expect(worker).toContain('/join?code=');

    const mig = read('supabase/migrations/20261223100000_whatsapp_schedules.sql');
    expect(mig).toContain('class_whatsapp_schedules');
    expect(mig).toContain('is_class_creator(class_id)');
    expect(mig).toContain('REVOKE ALL ON TABLE public.class_whatsapp_schedules FROM PUBLIC, anon;');

    const home = read('src/components/class/HomeTab.tsx');
    expect(home).toContain('filterItemsForSingleDate');
    expect(home).toContain('buildClassJoinUrl');
    expect(home).toContain("Today&apos;s Digest");
    expect(home).not.toContain('tomorrowSched');
  });
});
