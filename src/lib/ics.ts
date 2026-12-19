import type { TimetablePeriod } from '../types';

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

const RRULE_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

function nextOccurrenceDate(weekday: number, refDate: Date): string {
  const dt = new Date(Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth(), refDate.getUTCDate()));
  const diff = (weekday - dt.getUTCDay() + 7) % 7;
  dt.setUTCDate(dt.getUTCDate() + diff);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function formatTimeIcs(timeStr: string): string {
  const [h = '08', m = '00'] = timeStr.split(':');
  return `${h.padStart(2, '0')}${m.padStart(2, '0')}00`;
}

/**
 * Generates an RFC 5545 .ics calendar file for weekly timetable periods (IST).
 * Pure client-side — zero backend required. Imports straight into Google Calendar.
 */
export function buildTimetableIcs(
  className: string,
  periods: TimetablePeriod[],
  refDate = new Date(),
): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ClassPulse//Timetable Export//EN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeIcsText(className)} Timetable`,
    'X-WR-TIMEZONE:Asia/Kolkata',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Kolkata',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0530',
    'TZOFFSETTO:+0530',
    'TZNAME:IST',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  const stamp = refDate.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  for (const p of periods) {
    const dayStr = nextOccurrenceDate(p.weekday, refDate);
    const byDay = RRULE_DAYS[p.weekday] ?? 'MO';
    const descParts = [];
    if (p.teacher) descParts.push(`Teacher: ${p.teacher}`);
    if (p.room) descParts.push(`Room: ${p.room}`);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${p.id}@classpulse.local`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART;TZID=Asia/Kolkata:${dayStr}T${formatTimeIcs(p.start_time)}`);
    lines.push(`DTEND;TZID=Asia/Kolkata:${dayStr}T${formatTimeIcs(p.end_time)}`);
    lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${byDay}`);
    lines.push(`SUMMARY:${escapeIcsText(p.subject)}`);
    if (p.room) lines.push(`LOCATION:${escapeIcsText(p.room)}`);
    if (descParts.length > 0) lines.push(`DESCRIPTION:${escapeIcsText(descParts.join(' · '))}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
