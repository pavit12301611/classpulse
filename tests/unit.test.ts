import { describe, expect, it } from 'vitest';
import {
  buildDigestText,
  formatRecoveryCode,
  isValidClassCode,
  isValidRecoveryCode,
  normalizeCode,
  sanitizeExternalUrl,
} from '../src/lib/code';
import { detectMimeFromMagicBytes } from '../src/lib/compress';
import { createMonoTrack, scrambleText, scrollToTau, smoothFollow } from '../src/lib/fibresMath';
import { buildTimetableIcs } from '../src/lib/ics';
import { buildMcqsFromCards, extractCardsFromNoteText } from '../src/lib/noteToCards';
import { checkTextSafety } from '../src/lib/safety';
import { buildAbsentCatchUpPacket, buildBagChecklist, buildSevenDayCrunch } from '../src/lib/studentTools';
import { encodeQrMatrix } from '../src/lib/qr';
import {
  createServerClock,
  getIstDateString,
  getNowAndNext,
  getTrustedNowMs,
  resolveDaySchedule,
} from '../src/lib/time';
import { findPossibleDuplicate, rankAssignments } from '../src/lib/urgency';
import type { Assignment, DayOverride, TimetablePeriod } from '../src/types';

describe('code & URL security helpers', () => {
  it('validates unambiguous 6-char class codes and excludes 0/O/1/I', () => {
    expect(isValidClassCode('ABC234')).toBe(true);
    expect(isValidClassCode('DEMX99')).toBe(true);
    expect(isValidClassCode('DEMO23')).toBe(false); // contains O
    expect(isValidClassCode('AB1234')).toBe(false); // contains 1
    expect(isValidClassCode('AB0234')).toBe(false); // contains 0
    expect(normalizeCode('  abc-234 ')).toBe('ABC234');
  });

  it('formats and validates 12-char recovery codes', () => {
    expect(formatRecoveryCode('abcd2345efgh')).toBe('ABCD-2345-EFGH');
    expect(isValidRecoveryCode('ABCD-2345-EFGH')).toBe(true);
    expect(isValidRecoveryCode('ABCD-2345-EFG')).toBe(false);
    expect(isValidRecoveryCode('ABCO-2345-EFGH')).toBe(false); // contains O
  });

  it('allows only http/https external URLs', () => {
    expect(sanitizeExternalUrl('https://cosmohacks.devpost.com')).toBe('https://cosmohacks.devpost.com/');
    expect(sanitizeExternalUrl('http://example.com/path')).toBe('http://example.com/path');
    expect(sanitizeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeExternalUrl('ftp://example.com')).toBeNull();
    expect(sanitizeExternalUrl('')).toBeNull();
  });

  it('builds a clean WhatsApp digest string', () => {
    const text = buildDigestText({
      className: '10-B',
      dateLabel: 'Mon, 21 Dec',
      wholeDayOverride: null,
      periods: [{ start: '08:00', subject: 'Maths', room: 'Rm 12', note: null }],
      dueTomorrow: [{ subject: 'Physics', title: 'Ray Diagrams' }],
      notices: [{ title: 'Lab File', pinned: true }],
      joinUrl: 'https://classpulse.example',
    });
    expect(text).toContain('10-B');
    expect(text).toContain('Maths');
    expect(text).toContain('Ray Diagrams');
    expect(text).toContain('Lab File');
  });
});

describe('time, server clock & override precedence', () => {
  it('computes monotonic server clock without jumping backwards', () => {
    const clock = createServerClock('2026-12-19T16:30:00.000Z', 1000);
    expect(clock.isStale).toBe(false);
    expect(getTrustedNowMs(clock, 6000) - getTrustedNowMs(clock, 1000)).toBe(5000);
    const stale = createServerClock(null, 1000);
    expect(stale.isStale).toBe(true);
  });

  it('formats IST dates correctly across UTC midnight boundary', () => {
    // 2026-12-19 20:00 UTC = 2026-12-20 01:30 IST
    expect(getIstDateString(Date.parse('2026-12-19T20:00:00Z'))).toBe('2026-12-20');
  });

  it('applies override precedence: whole-day holiday beats substitution', () => {
    const periods: TimetablePeriod[] = [
      { id: 'p1', class_id: 'c1', weekday: 1, start_time: '08:00', end_time: '08:45', subject: 'Maths', teacher: null, room: 'Rm 12', flagged: false, edited_by: 'u1', updated_at: '' },
      { id: 'p2', class_id: 'c1', weekday: 1, start_time: '08:50', end_time: '09:35', subject: 'Physics', teacher: null, room: 'Lab 1', flagged: false, edited_by: 'u1', updated_at: '' },
    ];
    const subOnly: DayOverride[] = [
      { id: 'o1', class_id: 'c1', date: '2026-12-21', kind: 'substitution', period_index: 0, subject: 'CS', teacher: 'Mr. S', room: 'Lab', edited_by: 'u1', updated_at: '' },
    ];
    const resolvedSub = resolveDaySchedule('2026-12-21', 1, periods, subOnly);
    expect(resolvedSub.periods[0]?.subject).toBe('CS');
    expect(resolvedSub.periods[0]?.overrideKind).toBe('substitution');

    const nowNext = getNowAndNext(resolvedSub, 8 * 60 + 15);
    expect(nowNext.now?.subject).toBe('CS');
    expect(nowNext.next?.subject).toBe('Physics');

    const withHoliday: DayOverride[] = [
      ...subOnly,
      { id: 'o2', class_id: 'c1', date: '2026-12-21', kind: 'holiday', period_index: null, subject: 'Winter Break', teacher: null, room: null, edited_by: 'u1', updated_at: '' },
    ];
    const resolvedHol = resolveDaySchedule('2026-12-21', 1, periods, withHoliday);
    expect(resolvedHol.wholeDayOverride?.kind).toBe('holiday');
    expect(getNowAndNext(resolvedHol, 8 * 60 + 15).status).toBe('holiday');
  });
});

describe('urgency ranking & duplicate detection', () => {
  const now = Date.parse('2026-12-19T12:00:00Z');
  const makeA = (id: string, subject: string, title: string, offsetHours: number): Assignment => ({
    id,
    class_id: 'c1',
    created_by: 'u1',
    subject,
    title,
    details: null,
    due_at: new Date(now + offsetHours * 3_600_000).toISOString(),
    created_at: '',
    updated_at: '',
  });

  it('ranks overdue > due_soon > upcoming > done', () => {
    const list = [
      makeA('1', 'History', 'Map', 200),
      makeA('2', 'Maths', 'Ex 8.4', -4),
      makeA('3', 'Physics', 'Worksheet', 10),
      makeA('4', 'English', 'Essay', -10),
    ];
    const ranked = rankAssignments(list, new Set(['4']), now);
    expect(ranked.map((r) => r.assignment.id)).toEqual(['2', '3', '1', '4']);
    expect(ranked[0]?.urgency).toBe('overdue');
    expect(ranked[1]?.urgency).toBe('due_soon');
    expect(ranked[3]?.urgency).toBe('done');
  });

  it('detects possible duplicate homework', () => {
    const existing = [makeA('1', 'Physics', 'Ray Diagram Worksheet', 18)];
    expect(findPossibleDuplicate('physics', 'ray diagram worksheet', existing)?.id).toBe('1');
    expect(findPossibleDuplicate('Chemistry', 'Organic Lab', existing)).toBeNull();
  });
});

describe('file magic bytes, ICS export & QR encoder', () => {
  it('recognizes safe magic bytes and rejects SVG/HTML/unknown', () => {
    expect(detectMimeFromMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(detectMimeFromMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
    expect(detectMimeFromMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBe('application/pdf');
    // SVG payload must NEVER be accepted as image
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(detectMimeFromMagicBytes(svg)).toBeNull();
  });

  it('generates valid RFC 5545 .ics calendar file', () => {
    const ics = buildTimetableIcs('10-B', [
      { id: 'p1', class_id: 'c1', weekday: 1, start_time: '08:00', end_time: '08:45', subject: 'Maths', teacher: 'Mrs. S', room: 'Rm 12', flagged: false, edited_by: 'u1', updated_at: '' },
    ]);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO');
    expect(ics).toContain('SUMMARY:Maths');
    expect(ics).toContain('END:VCALENDAR');
  });

  it('encodes a valid compact QR matrix', () => {
    const qr = encodeQrMatrix('https://classpulse.app/join?code=DEMX99');
    expect(qr).not.toBeNull();
    expect(qr!.size).toBeGreaterThanOrEqual(21);
    expect(qr!.modules.length).toBe(qr!.size);
    // Top-left finder corner must be dark
    expect(qr!.modules[0]![0]).toBe(true);
    expect(qr!.modules[0]![6]).toBe(true);
  });

  it('extracts flashcards & MCQs offline from Term: Definition notes', () => {
    const cards = extractCardsFromNoteText(
      "Ohm's Law: V = I * R\n- Power: P = V * I\n1. Energy: E = P * t\nRandom heading line",
    );
    expect(cards.length).toBe(3);
    expect(cards[0]?.prompt).toBe("What is Ohm's Law?");
    expect(cards[0]?.answer).toBe('V = I * R');
    const mcqs = buildMcqsFromCards(cards);
    expect(mcqs.length).toBe(3);
    expect(mcqs[0]!.options[mcqs[0]!.correctIdx]).toBe('V = I * R');
  });

  it('builds Smart Bag Packer items including lab gear & due homework', () => {
    const items = buildBagChecklist(
      [
        { start_time: '08:00', end_time: '08:45', subject: 'Physics Lab', teacher: 'Mr. Rao', room: 'Lab 1', overrideKind: 'substitution', flagged: false, sourcePeriodId: 'p1' },
        { start_time: '08:50', end_time: '09:35', subject: 'Maths', teacher: 'Ms. Verma', room: '12', overrideKind: null, flagged: false, sourcePeriodId: 'p2' },
        { start_time: '09:40', end_time: '10:25', subject: 'PE', teacher: 'Coach', room: 'Ground', overrideKind: null, flagged: false, sourcePeriodId: 'p3' },
      ],
      [
        {
          id: 'hw1',
          class_id: 'c1',
          created_by: 'u1',
          subject: 'Physics',
          title: 'Ray Diagram Sheet',
          details: null,
          due_at: '2026-12-20T03:00:00Z',
          created_at: '2026-12-19T03:00:00Z',
          updated_at: '2026-12-19T03:00:00Z',
        },
      ],
      null,
    );
    const labels = items.map((i) => i.label.toLowerCase());
    expect(labels.some((l) => l.includes('lab coat'))).toBe(true);
    expect(labels.some((l) => l.includes('geometry box'))).toBe(true);
    expect(labels.some((l) => l.includes('pt / sports uniform'))).toBe(true);
    expect(labels.some((l) => l.includes('ray diagram sheet'))).toBe(true);
  });

  it('aggregates Absent Catch-Up Packet and detects 7-day crunch cluster', () => {
    const nowMs = Date.parse('2026-12-19T06:00:00Z');
    const hw = [
      {
        id: 'hw-1',
        class_id: 'c1',
        created_by: 'u1',
        subject: 'Physics',
        title: 'Circuit Numericals',
        details: null,
        due_at: '2026-12-22T06:00:00Z',
        created_at: '2026-12-18T06:00:00Z',
        updated_at: '2026-12-18T06:00:00Z',
      },
      {
        id: 'hw-2',
        class_id: 'c1',
        created_by: 'u1',
        subject: 'Maths',
        title: 'Ex 8.4',
        details: null,
        due_at: '2026-12-22T08:00:00Z',
        created_at: '2026-12-18T07:00:00Z',
        updated_at: '2026-12-18T07:00:00Z',
      },
    ];
    const packet = buildAbsentCatchUpPacket(
      ['2026-12-18'],
      [],
      [],
      hw,
      [],
      [
        {
          id: 'n1',
          class_id: 'c1',
          created_by: 'u1',
          title: 'Lab file check',
          body: 'Bring signed file Monday.',
          pinned: true,
          link_url: null,
          flagged: false,
          created_at: '2026-12-18T08:00:00Z',
          updated_at: '2026-12-18T08:00:00Z',
        },
      ],
    );
    expect(packet.checklist.length).toBe(3);

    const crunch = buildSevenDayCrunch(
      hw,
      new Set(),
      [
        {
          id: 'ev1',
          class_id: 'c1',
          created_by: 'u1',
          kind: 'exam',
          title: 'Physics Unit Test',
          details: null,
          occurs_on: '2026-12-22',
          remind_on: null,
          link_url: null,
          updated_at: '2026-12-19T06:00:00Z',
        },
      ],
      nowMs,
    );
    expect(crunch.days.length).toBe(7);
    const dec22 = crunch.days.find((d) => d.date === '2026-12-22');
    expect(dec22?.level).toBe('heavy');
    expect(dec22?.score).toBe(4);
    expect(crunch.nudge).toContain('Crunch alert');
  });
});

describe('ClassPulse 4.0 WebGL2 fibresMath & safety filter', () => {
  it('maps scroll units s (0..18) piecewise linearly to story time tau (3.2..22.6)', () => {
    expect(scrollToTau(0)).toBeCloseTo(3.2, 5);
    expect(scrollToTau(2.5)).toBeCloseTo(5.7, 5);
    expect(scrollToTau(3.0)).toBeCloseTo(7.0, 5);
    expect(scrollToTau(10.5)).toBeCloseTo(14.5, 5);
    expect(scrollToTau(11.1)).toBeCloseTo(15.7, 5);
    expect(scrollToTau(18.0)).toBeCloseTo(22.6, 5);
    expect(scrollToTau(-4)).toBeCloseTo(3.2, 5);
    expect(scrollToTau(99)).toBeCloseTo(22.6, 5);
  });

  it('guarantees monotone interpolation with zero overshoot and smooth follow', () => {
    const tr = createMonoTrack([
      [0, 0],
      [1, 1],
      [2, 1],
      [3, 0],
    ]);
    for (let t = 0; t <= 3; t += 0.1) {
      const v = tr.sample(t);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(smoothFollow(0, 10, 150, 150)).toBeCloseTo(10 * (1 - Math.exp(-1)), 4);
    const s0 = scrambleText('ClassPulse', 0, 0.028);
    expect((s0.resolved + s0.scrambled).length).toBe('ClassPulse'.length);
    const s1 = scrambleText('ClassPulse', 1.0, 0.028);
    expect(s1.resolved).toBe('ClassPulse');
    expect(s1.scrambled).toBe('');
  });

  it('blocks abusive terms while allowing respectful school questions', () => {
    expect(checkTextSafety('Why is resistance smaller in parallel circuits?').safe).toBe(true);
    expect(checkTextSafety('You are such an idiot').safe).toBe(false);
    expect(checkTextSafety('shut up loser').safe).toBe(false);
    expect(checkTextSafety('total bakwas topic').safe).toBe(false);
  });
});
