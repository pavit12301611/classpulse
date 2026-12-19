import type { DayOverride, TimetablePeriod } from '../types';

export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000; // UTC+5:30

/**
 * Monotonic server-clock tracker.
 * Stores server UTC epoch + performance.now() at sync time so device-clock skew never corrupts urgency.
 */
export interface ServerClock {
  serverEpochMs: number;
  perfAtSync: number;
  isStale: boolean;
}

export function createServerClock(serverIso: string | null | undefined, perfNow = performance.now()): ServerClock {
  if (!serverIso) {
    return { serverEpochMs: Date.now(), perfAtSync: perfNow, isStale: true };
  }
  const parsed = Date.parse(serverIso);
  if (Number.isNaN(parsed)) {
    return { serverEpochMs: Date.now(), perfAtSync: perfNow, isStale: true };
  }
  return { serverEpochMs: parsed, perfAtSync: perfNow, isStale: false };
}

export function getTrustedNowMs(clock: ServerClock, perfNow = performance.now()): number {
  const delta = Math.max(0, perfNow - clock.perfAtSync);
  return clock.serverEpochMs + delta;
}

/**
 * Returns YYYY-MM-DD in IST (UTC+5:30) for any UTC timestamp.
 */
export function getIstDateString(utcMs: number): string {
  const ist = new Date(utcMs + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns IST weekday (0 = Sunday .. 6 = Saturday) for any UTC timestamp.
 */
export function getIstWeekday(utcMs: number): number {
  return new Date(utcMs + IST_OFFSET_MS).getUTCDay();
}

/**
 * Returns minutes since IST midnight (0..1439) for any UTC timestamp.
 */
export function getIstMinutesOfDay(utcMs: number): number {
  const ist = new Date(utcMs + IST_OFFSET_MS);
  return ist.getUTCHours() * 60 + ist.getUTCMinutes();
}

/**
 * Parses HH:MM or HH:MM:SS into minutes since midnight.
 */
export function parseTimeToMinutes(timeStr: string): number {
  const parts = timeStr.split(':');
  const h = Number(parts[0] ?? 0);
  const m = Number(parts[1] ?? 0);
  return h * 60 + m;
}

export function formatTimeShort(timeStr: string): string {
  const parts = timeStr.split(':');
  const h = Number(parts[0] ?? 0);
  const m = Number(parts[1] ?? 0);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatIstDateTime(utcIso: string): string {
  const ms = Date.parse(utcIso);
  if (Number.isNaN(ms)) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ms));
}

export function formatIstDateLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  }).format(dt);
}

export interface EffectivePeriod {
  index: number;
  start_time: string;
  end_time: string;
  subject: string;
  teacher: string | null;
  room: string | null;
  overrideKind: DayOverride['kind'] | null;
  flagged: boolean;
  sourceId: string;
}

export interface ResolvedDaySchedule {
  date: string;
  weekday: number;
  wholeDayOverride: DayOverride | null;
  periods: EffectivePeriod[];
}

/**
 * Resolves a day's effective timetable applying day_overrides precedence:
 *   1. Whole-day override ('holiday' or 'exam', period_index === null) beats the entire base grid.
 *   2. Period-level overrides ('substitution', 'free', 'extra') beat matching base period index.
 */
export function resolveDaySchedule(
  dateStr: string,
  weekday: number,
  basePeriods: TimetablePeriod[],
  overrides: DayOverride[],
): ResolvedDaySchedule {
  const forDate = overrides.filter((o) => o.date === dateStr);
  const wholeDay =
    forDate.find((o) => o.period_index === null && (o.kind === 'holiday' || o.kind === 'exam')) ?? null;

  if (wholeDay) {
    return { date: dateStr, weekday, wholeDayOverride: wholeDay, periods: [] };
  }

  const sortedBase = basePeriods
    .filter((p) => p.weekday === weekday)
    .sort((a, b) => parseTimeToMinutes(a.start_time) - parseTimeToMinutes(b.start_time));

  const byIndex = new Map<number, DayOverride>();
  for (const ov of forDate) {
    if (ov.period_index !== null) {
      byIndex.set(ov.period_index, ov);
    }
  }

  const effective: EffectivePeriod[] = sortedBase.map((p, idx) => {
    const ov = byIndex.get(idx);
    if (ov) {
      byIndex.delete(idx);
      return {
        index: idx,
        start_time: p.start_time,
        end_time: p.end_time,
        subject: ov.kind === 'free' ? (ov.subject || 'Free Period') : ov.subject || p.subject,
        teacher: ov.kind === 'free' ? null : ov.teacher ?? p.teacher,
        room: ov.room ?? p.room,
        overrideKind: ov.kind,
        flagged: p.flagged,
        sourceId: p.id,
      };
    }
    return {
      index: idx,
      start_time: p.start_time,
      end_time: p.end_time,
      subject: p.subject,
      teacher: p.teacher,
      room: p.room,
      overrideKind: null,
      flagged: p.flagged,
      sourceId: p.id,
    };
  });

  // Append any extra periods whose period_index exceeds base length
  for (const [idx, ov] of Array.from(byIndex.entries()).sort((a, b) => a[0] - b[0])) {
    if (ov.kind === 'extra') {
      effective.push({
        index: idx,
        start_time: '13:00',
        end_time: '13:45',
        subject: ov.subject || 'Extra Class',
        teacher: ov.teacher,
        room: ov.room,
        overrideKind: 'extra',
        flagged: false,
        sourceId: ov.id,
      });
    }
  }

  return { date: dateStr, weekday, wholeDayOverride: null, periods: effective };
}

export interface NowNextResult {
  now: EffectivePeriod | null;
  next: EffectivePeriod | null;
  status: 'in_class' | 'before_school' | 'break' | 'after_school' | 'holiday' | 'exam' | 'no_periods';
}

export function getNowAndNext(schedule: ResolvedDaySchedule, nowMinutes: number): NowNextResult {
  if (schedule.wholeDayOverride) {
    return {
      now: null,
      next: null,
      status: schedule.wholeDayOverride.kind === 'holiday' ? 'holiday' : 'exam',
    };
  }
  if (schedule.periods.length === 0) {
    return { now: null, next: null, status: 'no_periods' };
  }

  let current: EffectivePeriod | null = null;
  let next: EffectivePeriod | null = null;

  for (const p of schedule.periods) {
    const start = parseTimeToMinutes(p.start_time);
    const end = parseTimeToMinutes(p.end_time);
    if (nowMinutes >= start && nowMinutes < end) {
      current = p;
    } else if (start > nowMinutes && next === null) {
      next = p;
    }
  }

  if (current) {
    return { now: current, next, status: 'in_class' };
  }
  const firstStart = parseTimeToMinutes(schedule.periods[0]!.start_time);
  if (nowMinutes < firstStart) {
    return { now: null, next: schedule.periods[0] ?? null, status: 'before_school' };
  }
  if (next) {
    return { now: null, next, status: 'break' };
  }
  return { now: null, next: null, status: 'after_school' };
}

export const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const WEEKDAY_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
