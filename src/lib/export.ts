import type { ClassSnapshot } from '../types';
import { downloadTextFile } from './ics';

export function exportClassJson(snapshot: ClassSnapshot): void {
  const payload = {
    exportedAt: new Date().toISOString(),
    class: snapshot.classRecord,
    timetablePeriods: snapshot.periods,
    dayOverrides: snapshot.overrides,
    assignments: snapshot.assignments,
    notices: snapshot.notices,
    notes: snapshot.notes.map(({ id, title, kind, body_text, size_bytes, created_at }) => ({
      id,
      title,
      kind,
      body_text,
      size_bytes,
      created_at,
    })),
    events: snapshot.events,
  };
  const safeName = snapshot.classRecord.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'class';
  downloadTextFile(`classpulse-${safeName}.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
}

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportAssignmentsCsv(snapshot: ClassSnapshot): void {
  const rows = [
    ['Subject', 'Title', 'Details', 'Due At (UTC)', 'Done'],
    ...snapshot.assignments.map((a) => [
      a.subject,
      a.title,
      a.details ?? '',
      a.due_at,
      snapshot.doneIds.includes(a.id) ? 'yes' : 'no',
    ]),
  ];
  const csv = rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  const safeName = snapshot.classRecord.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'class';
  downloadTextFile(`classpulse-${safeName}-assignments.csv`, csv, 'text/csv;charset=utf-8');
}
