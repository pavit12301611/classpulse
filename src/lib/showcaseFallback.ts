import type { ClassSnapshot } from '../types';
import { SHOWCASE_CLASS_ID } from './api';
import { getIstDateString } from './time';

/**
 * Mirrors supabase/seed_showcase.sql strictly for read-only preview before anonymous
 * sign-ins are enabled in Supabase Dashboard. Clearly labeled in the UI.
 */
export function buildShowcasePreviewSnapshot(): ClassSnapshot {
  const nowMs = Date.now();
  const today = getIstDateString(nowMs);
  const futureDate = (days: number) => getIstDateString(nowMs + days * 86_400_000);
  const isoOffset = (hours: number) => new Date(nowMs + hours * 3_600_000).toISOString();
  const seedUid = '00000000-0000-4000-8000-00000000de00';
  const nowIso = new Date(nowMs).toISOString();

  return {
    classRecord: {
      id: SHOWCASE_CLASS_ID,
      name: '10-DEMO · Class 10 B',
      join_approval: false,
      archived_at: null,
      created_by: seedUid,
      created_at: nowIso,
      updated_at: nowIso,
      is_demo: true,
      is_showcase: true,
      my_role: 'member',
      my_display_name: 'Explorer',
      my_avatar_emoji: '✨',
    },
    members: [
      { id: 'm1', class_id: SHOWCASE_CLASS_ID, user_id: seedUid, display_name: 'ClassPulse Demo', avatar_emoji: '✨', role: 'creator', joined_at: nowIso },
    ],
    periods: [
      { id: 'p1', class_id: SHOWCASE_CLASS_ID, weekday: 1, start_time: '08:00', end_time: '08:45', subject: 'Mathematics', teacher: 'Mrs. Sharma', room: 'Rm 12', flagged: false, edited_by: seedUid, updated_at: nowIso },
      { id: 'p2', class_id: SHOWCASE_CLASS_ID, weekday: 1, start_time: '08:50', end_time: '09:35', subject: 'Physics', teacher: 'Mr. Verma', room: 'Lab 1', flagged: false, edited_by: seedUid, updated_at: nowIso },
      { id: 'p3', class_id: SHOWCASE_CLASS_ID, weekday: 1, start_time: '09:40', end_time: '10:25', subject: 'English', teacher: 'Ms. Nair', room: 'Rm 12', flagged: false, edited_by: seedUid, updated_at: nowIso },
      { id: 'p4', class_id: SHOWCASE_CLASS_ID, weekday: 1, start_time: '10:45', end_time: '11:30', subject: 'Hindi', teacher: 'Mr. Tiwari', room: 'Rm 12', flagged: false, edited_by: seedUid, updated_at: nowIso },
      { id: 'p5', class_id: SHOWCASE_CLASS_ID, weekday: 1, start_time: '11:35', end_time: '12:20', subject: 'Social Studies', teacher: 'Mrs. Gupta', room: 'Rm 12', flagged: false, edited_by: seedUid, updated_at: nowIso },
      { id: 'p6', class_id: SHOWCASE_CLASS_ID, weekday: 2, start_time: '08:00', end_time: '08:45', subject: 'Chemistry', teacher: 'Dr. Rao', room: 'Lab 2', flagged: false, edited_by: seedUid, updated_at: nowIso },
      { id: 'p7', class_id: SHOWCASE_CLASS_ID, weekday: 2, start_time: '08:50', end_time: '09:35', subject: 'Mathematics', teacher: 'Mrs. Sharma', room: 'Rm 12', flagged: false, edited_by: seedUid, updated_at: nowIso },
      { id: 'p8', class_id: SHOWCASE_CLASS_ID, weekday: 2, start_time: '09:40', end_time: '10:25', subject: 'Computer Science', teacher: 'Mr. Singh', room: 'CS Lab', flagged: false, edited_by: seedUid, updated_at: nowIso },
      { id: 'p9', class_id: SHOWCASE_CLASS_ID, weekday: 3, start_time: '08:00', end_time: '08:45', subject: 'Physics', teacher: 'Mr. Verma', room: 'Lab 1', flagged: false, edited_by: seedUid, updated_at: nowIso },
      { id: 'p10', class_id: SHOWCASE_CLASS_ID, weekday: 3, start_time: '08:50', end_time: '09:35', subject: 'Hindi', teacher: 'Mr. Tiwari', room: 'Rm 12', flagged: false, edited_by: seedUid, updated_at: nowIso },
      { id: 'p11', class_id: SHOWCASE_CLASS_ID, weekday: 4, start_time: '08:00', end_time: '08:45', subject: 'English', teacher: 'Ms. Nair', room: 'Rm 12', flagged: false, edited_by: seedUid, updated_at: nowIso },
      { id: 'p12', class_id: SHOWCASE_CLASS_ID, weekday: 4, start_time: '08:50', end_time: '09:35', subject: 'Chemistry', teacher: 'Dr. Rao', room: 'Lab 2', flagged: false, edited_by: seedUid, updated_at: nowIso },
      { id: 'p13', class_id: SHOWCASE_CLASS_ID, weekday: 5, start_time: '08:00', end_time: '08:45', subject: 'Computer Science', teacher: 'Mr. Singh', room: 'CS Lab', flagged: false, edited_by: seedUid, updated_at: nowIso },
      { id: 'p14', class_id: SHOWCASE_CLASS_ID, weekday: 5, start_time: '08:50', end_time: '09:35', subject: 'Physics', teacher: 'Mr. Verma', room: 'Lab 1', flagged: false, edited_by: seedUid, updated_at: nowIso },
      { id: 'p15', class_id: SHOWCASE_CLASS_ID, weekday: 6, start_time: '08:00', end_time: '08:45', subject: 'Mathematics', teacher: 'Mrs. Sharma', room: 'Rm 12', flagged: false, edited_by: seedUid, updated_at: nowIso },
      { id: 'p16', class_id: SHOWCASE_CLASS_ID, weekday: 6, start_time: '08:50', end_time: '09:35', subject: 'Science Lab', teacher: 'Mr. Verma', room: 'Lab 1', flagged: false, edited_by: seedUid, updated_at: nowIso },
      { id: 'p17', class_id: SHOWCASE_CLASS_ID, weekday: 6, start_time: '09:40', end_time: '10:25', subject: 'Sports / Games', teacher: 'Coach Khan', room: 'Ground', flagged: false, edited_by: seedUid, updated_at: nowIso },
    ],
    overrides: [
      { id: 'ov1', class_id: SHOWCASE_CLASS_ID, date: today, kind: 'substitution', period_index: 1, subject: 'CS Practice', teacher: 'Mr. Singh', room: 'CS Lab', edited_by: seedUid, updated_at: nowIso },
    ],
    assignments: [
      { id: 'a1', class_id: SHOWCASE_CLASS_ID, created_by: seedUid, subject: 'Mathematics', title: 'Trigonometry Ex 8.4 (Q1–Q5)', details: 'Show full step-by-step identity proofs in fair notebook.', due_at: isoOffset(-6), created_at: nowIso, updated_at: nowIso },
      { id: 'a2', class_id: SHOWCASE_CLASS_ID, created_by: seedUid, subject: 'Physics', title: 'Ray Diagram Worksheet', details: 'Concave mirror cases (6 diagrams) on graph sheet.', due_at: isoOffset(18), created_at: nowIso, updated_at: nowIso },
      { id: 'a3', class_id: SHOWCASE_CLASS_ID, created_by: seedUid, subject: 'English', title: 'Letter to the Editor (150 words)', details: 'Topic: Reducing single-use plastic near school campus.', due_at: isoOffset(72), created_at: nowIso, updated_at: nowIso },
      { id: 'a4', class_id: SHOWCASE_CLASS_ID, created_by: seedUid, subject: 'Social Studies', title: 'Map Work — Soil Types of India', details: 'Mark alluvial, black, red and laterite regions cleanly.', due_at: isoOffset(144), created_at: nowIso, updated_at: nowIso },
    ],
    doneIds: [],
    notices: [
      { id: 'n1', class_id: SHOWCASE_CLASS_ID, created_by: seedUid, title: 'Pre-Board Lab File Submission', body: 'Bring Physics & Chemistry practical files signed by Friday 8:00 AM. Missing index pages will be checked on Thursday.', pinned: true, link_url: null, flagged: false, created_at: nowIso, updated_at: nowIso },
      { id: 'n2', class_id: SHOWCASE_CLASS_ID, created_by: seedUid, title: 'Winter Timing Notice', body: 'Morning assembly shifts 10 minutes later from next Monday due to fog. First period starts at 8:10 AM.', pinned: false, link_url: null, flagged: false, created_at: nowIso, updated_at: nowIso },
    ],
    notes: [
      {
        id: 'nt1',
        class_id: SHOWCASE_CLASS_ID,
        uploaded_by: seedUid,
        storage_path: 'inline/ohm-law.txt',
        title: "Quick Revision — Ohm's Law & Circuits",
        kind: 'text',
        body_text: 'V = I * R (at constant temperature).\n\nSeries resistors: R_eq = R1 + R2 + R3 (same current).\nParallel resistors: 1/R_eq = 1/R1 + 1/R2 + 1/R3 (same voltage).\n\nPower formulas: P = V*I = I^2*R = V^2/R.\nCommercial unit: 1 kWh = 3.6 x 10^6 J.',
        size_bytes: 268,
        flagged: false,
        created_at: nowIso,
      },
    ],
    events: [
      { id: 'e1', class_id: SHOWCASE_CLASS_ID, created_by: seedUid, kind: 'exam', title: 'Unit Test — Electricity & Magnetism', details: 'Chapters 12–13, 40 marks, 90 minutes.', occurs_on: futureDate(9), remind_on: futureDate(6), link_url: null, updated_at: nowIso },
      { id: 'e2', class_id: SHOWCASE_CLASS_ID, created_by: seedUid, kind: 'opportunity', title: 'National Science Olympiad Registration', details: 'Submit interest form to Ms. Nair before month end.', occurs_on: futureDate(14), remind_on: futureDate(10), link_url: null, updated_at: nowIso },
      { id: 'e3', class_id: SHOWCASE_CLASS_ID, created_by: seedUid, kind: 'community', title: 'Community Library Book Drive', details: 'Bring gently used school books to Room 12 — shared with local reading center.', occurs_on: futureDate(18), remind_on: futureDate(15), link_url: null, updated_at: nowIso },
    ],
    quizzes: [
      { id: 'q1', class_id: SHOWCASE_CLASS_ID, created_by: seedUid, title: 'Electricity Quick Check', source_excerpt: 'V = I*R, Series & Parallel circuits, Electric Power.', model: null, generated_by_ai: false, created_at: nowIso, updated_at: nowIso },
    ],
    questionsByQuiz: {
      q1: [
        { id: 'qq1', quiz_id: 'q1', idx: 0, prompt: "According to Ohm's law, when resistance stays constant and voltage doubles, current...", options: ['Halves', 'Stays the same', 'Doubles', 'Quadruples'], correct_idx: 2 },
        { id: 'qq2', quiz_id: 'q1', idx: 1, prompt: 'In a parallel combination of two 6Ω resistors, the equivalent resistance is:', options: ['12Ω', '6Ω', '3Ω', '1.5Ω'], correct_idx: 2 },
        { id: 'qq3', quiz_id: 'q1', idx: 2, prompt: '1 kWh equals how many Joules?', options: ['3.6 × 10³ J', '3.6 × 10⁶ J', '1000 J', '60 × 10³ J'], correct_idx: 1 },
      ],
    },
    attemptsByQuiz: {},
    joinRequests: [],
    contentFlags: [],
    fetchedAtMs: nowMs,
    serverTimeIso: null,
  };
}
