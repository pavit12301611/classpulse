import type { Assignment, BoardEvent, DayOverride, NoteFile, Notice, TimetablePeriod } from '../types';
import { getIstDateString, resolveDaySchedule, type EffectivePeriod } from './time';

export type BagItemCategory = 'book' | 'gear' | 'homework' | 'personal';

export interface BagChecklistItem {
  id: string;
  label: string;
  hint: string;
  category: BagItemCategory;
  urgent?: boolean;
}

/**
 * Pure, zero-cost Smart School Bag Packer engine.
 * Inspects tomorrow's effective timetable (including substitutions & exams!) + due homework
 * and recommends the exact books, lab/PE gear, and notebooks to pack the night before.
 */
export function buildBagChecklist(
  periods: EffectivePeriod[],
  dueTomorrow: Assignment[],
  wholeDayOverride: DayOverride | null,
): BagChecklistItem[] {
  const items: BagChecklistItem[] = [];
  const seen = new Set<string>();

  const push = (item: BagChecklistItem) => {
    const key = item.label.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    items.push(item);
  };

  if (wholeDayOverride?.kind === 'holiday') {
    return [
      {
        id: 'holiday-note',
        label: `Holiday tomorrow (${wholeDayOverride.subject})`,
        hint: 'No school bag needed — great day to finish upcoming crunch tasks!',
        category: 'personal',
      },
    ];
  }

  if (wholeDayOverride?.kind === 'exam') {
    push({
      id: 'exam-admit',
      label: `Exam Kit: ${wholeDayOverride.subject}`,
      hint: 'Transparent pouch, blue/black pens, pencil, eraser & admit/ID card',
      category: 'gear',
      urgent: true,
    });
  }

  const uniqueSubjects = new Set<string>();
  let needsLab = false;
  let needsGeometry = false;
  let needsSports = false;
  let needsArt = false;

  periods.forEach((p) => {
    if (p.overrideKind === 'free') return;
    const raw = p.subject.trim();
    if (!raw) return;
    const low = raw.toLowerCase();

    if (low.includes('lab') || low.includes('practical') || low.includes('chem') || low.includes('bio')) {
      needsLab = true;
    }
    if (low.includes('math') || low.includes('geom') || low.includes('trig')) {
      needsGeometry = true;
    }
    if (low.includes('pe ') || low === 'pe' || low === 'pt' || low.includes('sport') || low.includes('physical') || low.includes('yoga')) {
      needsSports = true;
    }
    if (low.includes('art') || low.includes('draw') || low.includes('craft') || low.includes('paint')) {
      needsArt = true;
    }

    const cleanSubject = raw.replace(/\s*\(.*?\)\s*/g, '').trim() || raw;
    if (!uniqueSubjects.has(cleanSubject.toLowerCase())) {
      uniqueSubjects.add(cleanSubject.toLowerCase());
      push({
        id: `book-${cleanSubject.toLowerCase().replace(/\s+/g, '-')}`,
        label: `${cleanSubject} book + notebook`,
        hint: p.overrideKind
          ? `${p.overrideKind.toUpperCase()}${p.room ? ` · ${p.room}` : ''}`
          : p.room
            ? `Room: ${p.room}`
            : 'Regular period',
        category: 'book',
        urgent: Boolean(p.overrideKind),
      });
    }
  });

  if (needsLab) {
    push({
      id: 'gear-lab',
      label: 'Lab coat + Practical record file',
      hint: 'Detected lab / practical period tomorrow',
      category: 'gear',
      urgent: true,
    });
  }
  if (needsGeometry) {
    push({
      id: 'gear-geometry',
      label: 'Geometry box & graph notebook',
      hint: 'Compass, ruler, protractor & sharpened pencils',
      category: 'gear',
    });
  }
  if (needsSports) {
    push({
      id: 'gear-sports',
      label: 'PT / Sports uniform & shoes',
      hint: 'Extra water bottle & handkerchief',
      category: 'gear',
      urgent: true,
    });
  }
  if (needsArt) {
    push({
      id: 'gear-art',
      label: 'Art sketchbook & colours',
      hint: 'Detected art / drawing period tomorrow',
      category: 'gear',
    });
  }

  dueTomorrow.forEach((a) => {
    push({
      id: `hw-${a.id}`,
      label: `Due: ${a.title}`,
      hint: `${a.subject} — signed / finished copy ready to submit`,
      category: 'homework',
      urgent: true,
    });
  });

  push({
    id: 'personal-essentials',
    label: 'ID card, diary & water bottle',
    hint: 'Daily school essentials',
    category: 'personal',
  });

  return items;
}

export interface AbsentDaySummary {
  date: string;
  weekday: number;
  wholeDayOverride: DayOverride | null;
  periods: EffectivePeriod[];
  homeworkAssigned: Assignment[];
  homeworkDue: Assignment[];
  notesUploaded: NoteFile[];
  noticesPosted: Notice[];
}

export interface CatchUpItem {
  id: string;
  date: string;
  kind: 'period' | 'homework' | 'note' | 'notice';
  title: string;
  detail: string;
}

/**
 * Pure "I Was Absent" Catch-Up Packet builder.
 * Aggregates every lesson, override, homework, blackboard photo/note, and notice
 * across one or more missed IST dates into a single calm recovery checklist.
 */
export function buildAbsentCatchUpPacket(
  missedDates: string[],
  periods: TimetablePeriod[],
  overrides: DayOverride[],
  assignments: Assignment[],
  notes: NoteFile[],
  notices: Notice[],
): { days: AbsentDaySummary[]; checklist: CatchUpItem[] } {
  const uniqueDates = [...new Set(missedDates)].sort();
  const checklist: CatchUpItem[] = [];

  const days = uniqueDates.map((date) => {
    const [y, m, d] = date.split('-').map(Number);
    const weekday = y && m && d ? new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay() : 1;
    const sched = resolveDaySchedule(date, weekday, periods, overrides);

    const homeworkAssigned = assignments.filter((a) => {
      const ms = Date.parse(a.created_at);
      return !Number.isNaN(ms) && getIstDateString(ms) === date;
    });
    const homeworkDue = assignments.filter((a) => {
      const ms = Date.parse(a.due_at);
      return !Number.isNaN(ms) && getIstDateString(ms) === date;
    });
    const notesUploaded = notes.filter((n) => {
      const ms = Date.parse(n.created_at);
      return !Number.isNaN(ms) && getIstDateString(ms) === date;
    });
    const noticesPosted = notices.filter((n) => {
      const ms = Date.parse(n.created_at);
      return !Number.isNaN(ms) && getIstDateString(ms) === date;
    });

    if (sched.wholeDayOverride) {
      checklist.push({
        id: `ov-${date}`,
        date,
        kind: 'period',
        title: `${sched.wholeDayOverride.kind.toUpperCase()}: ${sched.wholeDayOverride.subject}`,
        detail: `Whole-day update on ${date}`,
      });
    } else {
      sched.periods
        .filter((p) => p.overrideKind !== 'free')
        .forEach((p, idx) => {
          checklist.push({
            id: `per-${date}-${idx}`,
            date,
            kind: 'period',
            title: `Notes for ${p.subject}`,
            detail: p.overrideKind ? `Adjusted (${p.overrideKind}) on ${date}` : `Ask a friend for classwork covered on ${date}`,
          });
        });
    }

    homeworkAssigned.forEach((a) => {
      checklist.push({
        id: `hw-new-${a.id}`,
        date,
        kind: 'homework',
        title: `New HW: ${a.title}`,
        detail: `${a.subject} · assigned on ${date}`,
      });
    });
    notesUploaded.forEach((nt) => {
      checklist.push({
        id: `note-${nt.id}`,
        date,
        kind: 'note',
        title: `Read board/note: ${nt.title}`,
        detail: `${nt.kind.toUpperCase()} uploaded on ${date}`,
      });
    });
    noticesPosted.forEach((n) => {
      checklist.push({
        id: `notice-${n.id}`,
        date,
        kind: 'notice',
        title: `Notice: ${n.title}`,
        detail: n.body.slice(0, 90),
      });
    });

    return {
      date,
      weekday,
      wholeDayOverride: sched.wholeDayOverride,
      periods: sched.periods,
      homeworkAssigned,
      homeworkDue,
      notesUploaded,
      noticesPosted,
    };
  });

  return { days, checklist };
}

export type CrunchLevel = 'free' | 'light' | 'medium' | 'heavy';

export interface CrunchDay {
  date: string;
  shortDay: string;
  dayNum: string;
  assignmentsDue: Assignment[];
  exams: BoardEvent[];
  score: number; // weighted load: HW = 1, exam = 2
  level: CrunchLevel;
}

/**
 * Pure 7-Day "Crunch Meter" workload analyzer.
 * Spots heavy exam/homework cluster days early and recommends a light day to pull work forward.
 */
export function buildSevenDayCrunch(
  assignments: Assignment[],
  doneIds: Set<string>,
  events: BoardEvent[],
  nowMs: number,
): { days: CrunchDay[]; nudge: string } {
  const days: CrunchDay[] = [];
  const shortDayFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short' });
  const dayNumFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric' });

  for (let i = 0; i < 7; i++) {
    const ms = nowMs + i * 86_400_000;
    const date = getIstDateString(ms);
    const dt = new Date(ms);

    const assignmentsDue = assignments.filter((a) => {
      if (doneIds.has(a.id)) return false;
      const dueMs = Date.parse(a.due_at);
      return !Number.isNaN(dueMs) && getIstDateString(dueMs) === date;
    });
    const exams = events.filter((e) => e.occurs_on === date && e.kind === 'exam');

    const score = assignmentsDue.length + exams.length * 2;
    const level: CrunchLevel = score === 0 ? 'free' : score === 1 ? 'light' : score === 2 ? 'medium' : 'heavy';

    days.push({
      date,
      shortDay: i === 0 ? 'Today' : shortDayFmt.format(dt),
      dayNum: dayNumFmt.format(dt),
      assignmentsDue,
      exams,
      score,
      level,
    });
  }

  const heaviest = [...days].sort((a, b) => b.score - a.score)[0];
  const lightestBefore = heaviest
    ? days.slice(0, days.indexOf(heaviest)).find((d) => d.score <= 1)
    : undefined;

  let nudge = 'Balanced week ahead! Zero deadline pile-ups detected.';
  if (heaviest && heaviest.score >= 3) {
    if (lightestBefore) {
      nudge = `Crunch alert on ${heaviest.shortDay} (${heaviest.assignmentsDue.length} due${heaviest.exams.length ? `, ${heaviest.exams.length} exam` : ''}) — finish one item on ${lightestBefore.shortDay} to stay stress-free.`;
    } else {
      nudge = `Heavy load on ${heaviest.shortDay} (${heaviest.score} load pts). Start with the quickest task right now!`;
    }
  } else if (heaviest && heaviest.score === 2) {
    nudge = `Moderate day coming up on ${heaviest.shortDay} — knocking out one task early keeps your evening calm.`;
  }

  return { days, nudge };
}
