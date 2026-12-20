import type {
  Assignment,
  BoardEvent,
  ClassMember,
  ClassRecord,
  ClassSnapshot,
  ContentFlag,
  DayOverride,
  EventKind,
  JoinRequest,
  NoteFile,
  Notice,
  OverrideKind,
  Quiz,
  QuizAttempt,
  QuizQuestion,
  Role,
  TimetablePeriod,
} from '../types';
import { sanitizeExternalUrl } from './code';
import { getSupabase } from './supabase';

export const SHOWCASE_CLASS_ID = '10de0000-0000-4000-8000-000000000001';

// Explicit column list for classes — `code` is privilege-revoked on Postgres
const CLASS_PUBLIC_COLS = 'id, name, join_approval, archived_at, created_by, created_at, updated_at';

export async function fetchServerTimeIso(): Promise<string | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb.rpc('server_now');
  if (error || typeof data !== 'string') return null;
  return data;
}

export async function fetchUserClasses(userId: string): Promise<ClassRecord[]> {
  const sb = getSupabase();
  if (!sb) return [];

  const { data: memberships, error: mErr } = await sb
    .from('class_members')
    .select('class_id, role, display_name, avatar_emoji')
    .eq('user_id', userId);

  if (mErr || !memberships || memberships.length === 0) return [];
  const ids = memberships.map((m) => m.class_id as string);

  const [{ data: classes }, { data: flags }] = await Promise.all([
    sb.from('classes').select(CLASS_PUBLIC_COLS).in('id', ids),
    sb.from('demo_flags').select('class_id, is_demo, is_showcase').in('class_id', ids),
  ]);

  const flagMap = new Map<string, { is_demo: boolean; is_showcase: boolean }>();
  for (const f of flags ?? []) {
    flagMap.set(f.class_id as string, {
      is_demo: Boolean(f.is_demo),
      is_showcase: Boolean(f.is_showcase),
    });
  }

  const memMap = new Map(memberships.map((m) => [m.class_id as string, m]));

  return (classes ?? []).map((c) => {
    const id = c.id as string;
    const m = memMap.get(id);
    const fl = flagMap.get(id);
    return {
      ...(c as Omit<ClassRecord, 'is_demo' | 'is_showcase' | 'my_role' | 'my_display_name' | 'my_avatar_emoji'>),
      is_demo: fl?.is_demo ?? false,
      is_showcase: fl?.is_showcase ?? false,
      my_role: m?.role as Role | undefined,
      my_display_name: m?.display_name as string | undefined,
      my_avatar_emoji: m?.avatar_emoji as string | undefined,
    };
  });
}

export async function fetchClassSnapshot(classId: string, currentUserId: string | null): Promise<ClassSnapshot> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');

  const [
    serverTimeIso,
    classRes,
    flagRes,
    membersRes,
    periodsRes,
    overridesRes,
    assignmentsRes,
    doneRes,
    noticesRes,
    notesRes,
    eventsRes,
    quizzesRes,
    joinReqRes,
    contentFlagsRes,
  ] = await Promise.all([
    fetchServerTimeIso(),
    sb.from('classes').select(CLASS_PUBLIC_COLS).eq('id', classId).single(),
    sb.from('demo_flags').select('is_demo, is_showcase').eq('class_id', classId).maybeSingle(),
    sb.from('class_members').select('id, class_id, user_id, display_name, avatar_emoji, role, joined_at').eq('class_id', classId).order('joined_at'),
    sb.from('timetable_periods').select('id, class_id, weekday, start_time, end_time, subject, teacher, room, flagged, edited_by, updated_at').eq('class_id', classId).order('weekday').order('start_time'),
    sb.from('day_overrides').select('id, class_id, date, kind, period_index, subject, teacher, room, edited_by, updated_at').eq('class_id', classId).order('date'),
    sb.from('assignments').select('id, class_id, created_by, subject, title, details, due_at, created_at, updated_at').eq('class_id', classId).order('due_at'),
    currentUserId ? sb.from('assignment_done').select('assignment_id').eq('user_id', currentUserId) : Promise.resolve({ data: [] }),
    sb.from('notices').select('id, class_id, created_by, title, body, pinned, link_url, flagged, created_at, updated_at').eq('class_id', classId).order('pinned', { ascending: false }).order('created_at', { ascending: false }),
    sb.from('note_files').select('id, class_id, uploaded_by, storage_path, title, kind, body_text, size_bytes, flagged, created_at').eq('class_id', classId).order('created_at', { ascending: false }),
    sb.from('events').select('id, class_id, created_by, kind, title, details, occurs_on, remind_on, link_url, updated_at').eq('class_id', classId).order('occurs_on'),
    sb.from('quizzes').select('id, class_id, created_by, title, source_excerpt, model, generated_by_ai, created_at, updated_at').eq('class_id', classId).order('created_at', { ascending: false }),
    sb.from('join_requests').select('id, class_id, user_id, display_name, avatar_emoji, status, created_at').eq('class_id', classId).eq('status', 'pending').order('created_at'),
    sb.from('content_flags').select('id, class_id, target_table, target_id, reported_by, reason, status, created_at').eq('class_id', classId).eq('status', 'open').order('created_at', { ascending: false }),
  ]);

  if (classRes.error || !classRes.data) {
    throw new Error(classRes.error?.message ?? 'Could not load class');
  }

  const members = (membersRes.data ?? []) as ClassMember[];
  const me = currentUserId ? members.find((m) => m.user_id === currentUserId) : undefined;
  const classRecord: ClassRecord = {
    ...(classRes.data as Omit<ClassRecord, 'is_demo' | 'is_showcase'>),
    is_demo: Boolean(flagRes.data?.is_demo),
    is_showcase: Boolean(flagRes.data?.is_showcase),
    my_role: me?.role,
    my_display_name: me?.display_name,
    my_avatar_emoji: me?.avatar_emoji,
  };

  const quizzes = (quizzesRes.data ?? []) as Quiz[];
  const quizIds = quizzes.map((q) => q.id);
  const questionsByQuiz: Record<string, QuizQuestion[]> = {};
  const attemptsByQuiz: Record<string, QuizAttempt[]> = {};

  if (quizIds.length > 0) {
    const [qRes, aRes] = await Promise.all([
      sb.from('quiz_questions').select('id, quiz_id, idx, prompt, options, correct_idx').in('quiz_id', quizIds).order('idx'),
      sb.from('quiz_attempts').select('id, quiz_id, user_id, score, total, public_score, created_at').in('quiz_id', quizIds),
    ]);
    for (const q of (qRes.data ?? []) as QuizQuestion[]) {
      (questionsByQuiz[q.quiz_id] ??= []).push(q);
    }
    for (const a of (aRes.data ?? []) as QuizAttempt[]) {
      (attemptsByQuiz[a.quiz_id] ??= []).push(a);
    }
  }

  const assignmentIds = new Set(((assignmentsRes.data ?? []) as Assignment[]).map((a) => a.id));
  const doneIds = ((doneRes.data ?? []) as { assignment_id: string }[])
    .map((d) => d.assignment_id)
    .filter((id) => assignmentIds.has(id));

  return {
    classRecord,
    members,
    periods: (periodsRes.data ?? []) as TimetablePeriod[],
    overrides: (overridesRes.data ?? []) as DayOverride[],
    assignments: (assignmentsRes.data ?? []) as Assignment[],
    doneIds,
    notices: (noticesRes.data ?? []) as Notice[],
    notes: (notesRes.data ?? []) as NoteFile[],
    events: (eventsRes.data ?? []) as BoardEvent[],
    quizzes,
    questionsByQuiz,
    attemptsByQuiz,
    joinRequests: (joinReqRes.data ?? []) as JoinRequest[],
    contentFlags: (contentFlagsRes.data ?? []) as ContentFlag[],
    fetchedAtMs: Date.now(),
    serverTimeIso,
  };
}

export async function createClassRpc(name: string, displayName: string, avatarEmoji: string, joinApproval = false) {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { data, error } = await sb.rpc('create_class', {
    p_name: name,
    p_display_name: displayName,
    p_avatar_emoji: avatarEmoji,
    p_join_approval: joinApproval,
  });
  if (error) throw new Error(error.message);
  return data as { class_id: string; code: string; name: string };
}

export async function joinClassRpc(code: string, displayName: string, avatarEmoji: string) {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { data, error } = await sb.rpc('join_class', {
    p_code: code,
    p_display_name: displayName,
    p_avatar_emoji: avatarEmoji,
  });
  if (error) throw new Error(error.message);
  return data as { status: string; class_id?: string; class_name?: string; message?: string };
}

export async function cloneDemoClassRpc(displayName = 'Explorer', avatarEmoji = '✨') {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { data, error } = await sb.rpc('clone_demo_class', {
    p_display_name: displayName,
    p_avatar_emoji: avatarEmoji,
  });
  if (error) throw new Error(error.message);
  return data as { class_id: string; code: string; is_demo: boolean };
}

export async function getClassJoinCodeRpc(classId: string): Promise<string> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { data, error } = await sb.rpc('get_class_join_code', { p_class_id: classId });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function rotateClassCodeRpc(classId: string): Promise<string> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { data, error } = await sb.rpc('rotate_class_code', { p_class_id: classId });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function createRecoveryCodeRpc(): Promise<string> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { data, error } = await sb.rpc('create_recovery_code');
  if (error) throw new Error(error.message);
  return data as string;
}

export async function recoverAccessRpc(code: string) {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { data, error } = await sb.rpc('recover_access', { p_code: code });
  if (error) throw new Error(error.message);
  return data as { status: string; message?: string; moved_classes?: number; merged_classes?: number; promoted_classes?: number };
}

export async function upsertTimetablePeriod(input: {
  classId: string;
  weekday: number;
  startTime: string;
  endTime: string;
  subject: string;
  teacher?: string;
  room?: string;
  userId: string;
}): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { error } = await sb.from('timetable_periods').upsert(
    {
      class_id: input.classId,
      weekday: input.weekday,
      start_time: input.startTime,
      end_time: input.endTime,
      subject: input.subject.trim(),
      teacher: input.teacher?.trim() || null,
      room: input.room?.trim() || null,
      edited_by: input.userId,
    },
    { onConflict: 'class_id,weekday,start_time' },
  );
  if (error) throw new Error(error.message);
}

export async function deleteTimetablePeriod(id: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { error } = await sb.from('timetable_periods').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

function normalizeTimeHHMM(raw: string | null | undefined, fallbackHour: number): string {
  if (typeof raw === 'string') {
    const m = raw.trim().match(/^(\d{1,2}):(\d{2})/);
    if (m) {
      const h = Math.min(23, Math.max(0, Number(m[1])));
      const min = Math.min(59, Math.max(0, Number(m[2])));
      return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    }
  }
  const h = Math.min(22, Math.max(0, fallbackHour));
  return `${String(h).padStart(2, '0')}:00`;
}

function bumpTimeMinutes(hhmm: string, addMinutes: number): string {
  const [hStr, mStr] = hhmm.split(':');
  const total = Math.min(23 * 60 + 59, (Number(hStr) || 0) * 60 + (Number(mStr) || 0) + addMinutes);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export async function applyTimetablePeriodsBatch(input: {
  classId: string;
  userId: string;
  replaceExisting: boolean;
  periods: Array<{
    weekday: number;
    start_time: string | null;
    end_time: string | null;
    subject: string;
    teacher?: string | null;
    room?: string | null;
  }>;
}): Promise<number> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');

  const dayCount = new Map<number, number>();
  const dedup = new Map<string, {
    class_id: string;
    weekday: number;
    start_time: string;
    end_time: string;
    subject: string;
    teacher: string | null;
    room: string | null;
    edited_by: string;
  }>();

  for (const p of input.periods) {
    const wd = Number(p.weekday);
    const subj = (p.subject || '').trim().slice(0, 80);
    if (!Number.isInteger(wd) || wd < 0 || wd > 6 || !subj) continue;
    const slotIdx = dayCount.get(wd) ?? 0;
    dayCount.set(wd, slotIdx + 1);

    let start = normalizeTimeHHMM(p.start_time, 8 + (slotIdx % 10));
    let end = p.end_time ? normalizeTimeHHMM(p.end_time, 9 + (slotIdx % 10)) : bumpTimeMinutes(start, 45);
    if (end <= start) end = bumpTimeMinutes(start, 45);
    if (end <= start) {
      start = '23:00';
      end = '23:45';
    }

    // Deduplicate (weekday, start_time) inside the batch so Postgres upsert never errors
    dedup.set(`${wd}|${start}`, {
      class_id: input.classId,
      weekday: wd,
      start_time: start,
      end_time: end,
      subject: subj,
      teacher: p.teacher?.trim() ? p.teacher.trim().slice(0, 80) : null,
      room: p.room?.trim() ? p.room.trim().slice(0, 40) : null,
      edited_by: input.userId,
    });
  }

  const rows = Array.from(dedup.values());
  if (rows.length === 0) throw new Error('No valid timetable periods to save.');

  if (input.replaceExisting) {
    const { error: delErr } = await sb.from('timetable_periods').delete().eq('class_id', input.classId);
    if (delErr) throw new Error(delErr.message);
  }

  const { error } = await sb.from('timetable_periods').upsert(rows, {
    onConflict: 'class_id,weekday,start_time',
  });
  if (error) throw new Error(error.message);
  return rows.length;
}

export async function createDayOverride(input: {
  classId: string;
  date: string;
  kind: OverrideKind;
  periodIndex: number | null;
  subject: string;
  teacher?: string;
  room?: string;
  userId: string;
}): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const isWholeDay = input.kind === 'holiday' || input.kind === 'exam';
  const { error } = await sb.from('day_overrides').insert({
    class_id: input.classId,
    date: input.date,
    kind: input.kind,
    period_index: isWholeDay ? null : (input.periodIndex ?? 0),
    subject: input.subject.trim(),
    teacher: input.teacher?.trim() || null,
    room: input.room?.trim() || null,
    edited_by: input.userId,
  });
  if (error) throw new Error(error.message);
}

export async function deleteDayOverride(id: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { error } = await sb.from('day_overrides').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function createAssignment(input: {
  classId: string;
  userId: string;
  subject: string;
  title: string;
  details?: string;
  dueAtIso: string;
}): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { error } = await sb.from('assignments').insert({
    class_id: input.classId,
    created_by: input.userId,
    subject: input.subject.trim(),
    title: input.title.trim(),
    details: input.details?.trim() || null,
    due_at: input.dueAtIso,
  });
  if (error) throw new Error(error.message);
}

export async function deleteAssignment(id: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { error } = await sb.from('assignments').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function toggleAssignmentDone(assignmentId: string, userId: string, done: boolean): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  if (done) {
    const { error } = await sb.from('assignment_done').upsert(
      { assignment_id: assignmentId, user_id: userId },
      { onConflict: 'assignment_id,user_id' },
    );
    if (error) throw new Error(error.message);
  } else {
    const { error } = await sb
      .from('assignment_done')
      .delete()
      .eq('assignment_id', assignmentId)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
  }
}

export async function createNotice(input: {
  classId: string;
  userId: string;
  title: string;
  body: string;
  pinned: boolean;
  linkUrl?: string;
}): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const safeLink = sanitizeExternalUrl(input.linkUrl);
  const { error } = await sb.from('notices').insert({
    class_id: input.classId,
    created_by: input.userId,
    title: input.title.trim(),
    body: input.body.trim(),
    pinned: input.pinned,
    link_url: safeLink,
  });
  if (error) throw new Error(error.message);
}

export async function deleteNotice(id: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { error } = await sb.from('notices').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function createTextNote(input: {
  classId: string;
  userId: string;
  title: string;
  bodyText: string;
}): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const body = input.bodyText.trim();
  const { error } = await sb.from('note_files').insert({
    class_id: input.classId,
    uploaded_by: input.userId,
    storage_path: `inline/${crypto.randomUUID()}.txt`,
    title: input.title.trim(),
    kind: 'text',
    body_text: body,
    size_bytes: new TextEncoder().encode(body).byteLength,
  });
  if (error) throw new Error(error.message);
}

export async function uploadNoteBinary(input: {
  classId: string;
  userId: string;
  title: string;
  blob: Blob;
  mime: string;
  ext: string;
}): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const storagePath = `${input.classId}/${crypto.randomUUID()}.${input.ext}`;
  const { error: upErr } = await sb.storage.from('notes').upload(storagePath, input.blob, {
    contentType: input.mime,
    upsert: false,
  });
  if (upErr) throw new Error(upErr.message);

  const kind = input.mime.startsWith('image/')
    ? 'image'
    : input.mime === 'application/pdf'
      ? 'pdf'
      : input.mime === 'text/plain'
        ? 'text'
        : 'other';

  const { error } = await sb.from('note_files').insert({
    class_id: input.classId,
    uploaded_by: input.userId,
    storage_path: storagePath,
    title: input.title.trim(),
    kind,
    size_bytes: input.blob.size,
  });
  if (error) throw new Error(error.message);
}

export async function getSignedNoteUrl(storagePath: string): Promise<string | null> {
  const sb = getSupabase();
  if (!sb || storagePath.startsWith('inline/')) return null;
  const { data } = await sb.storage.from('notes').createSignedUrl(storagePath, 300);
  return data?.signedUrl ?? null;
}

export async function deleteNoteFile(id: string, storagePath: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  if (!storagePath.startsWith('inline/')) {
    await sb.storage.from('notes').remove([storagePath]);
  }
  const { error } = await sb.from('note_files').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function createEvent(input: {
  classId: string;
  userId: string;
  kind: EventKind;
  title: string;
  details?: string;
  occursOn: string;
  remindOn?: string | null;
  linkUrl?: string;
}): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { error } = await sb.from('events').insert({
    class_id: input.classId,
    created_by: input.userId,
    kind: input.kind,
    title: input.title.trim(),
    details: input.details?.trim() || null,
    occurs_on: input.occursOn,
    remind_on: input.remindOn || null,
    link_url: sanitizeExternalUrl(input.linkUrl),
  });
  if (error) throw new Error(error.message);
}

export async function deleteEvent(id: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { error } = await sb.from('events').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function createManualQuiz(input: {
  classId: string;
  userId: string;
  title: string;
  sourceExcerpt: string;
  questions: { prompt: string; options: string[]; correctIdx: number }[];
}): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { data: quiz, error: qErr } = await sb
    .from('quizzes')
    .insert({
      class_id: input.classId,
      created_by: input.userId,
      title: input.title.trim(),
      source_excerpt: input.sourceExcerpt.slice(0, 8000),
      generated_by_ai: false,
    })
    .select('id')
    .single();
  if (qErr || !quiz) throw new Error(qErr?.message ?? 'Could not create quiz');

  const rows = input.questions.map((q, idx) => ({
    quiz_id: quiz.id,
    idx,
    prompt: q.prompt.trim(),
    options: q.options.map((o) => o.trim()),
    correct_idx: q.correctIdx,
  }));
  const { error } = await sb.from('quiz_questions').insert(rows);
  if (error) throw new Error(error.message);
}

export async function deleteQuiz(id: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured.');
  const { error } = await sb.from('quizzes').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function submitQuizAttempt(input: {
  quizId: string;
  userId: string;
  score: number;
  total: number;
  publicScore: boolean;
}): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { error } = await sb.from('quiz_attempts').upsert(
    {
      quiz_id: input.quizId,
      user_id: input.userId,
      score: input.score,
      total: input.total,
      public_score: input.publicScore,
    },
    { onConflict: 'quiz_id,user_id' },
  );
  if (error) throw new Error(error.message);
}

export async function flagContentRpc(targetTable: string, targetId: string, reason: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { error } = await sb.rpc('flag_content', {
    p_target_table: targetTable,
    p_target_id: targetId,
    p_reason: reason.trim(),
  });
  if (error) throw new Error(error.message);
}

export async function resolveContentFlag(flagId: string, status: 'resolved' | 'dismissed'): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { error } = await sb.from('content_flags').update({ status }).eq('id', flagId);
  if (error) throw new Error(error.message);
}

export async function approveJoinRequestRpc(requestId: string, approve: boolean): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { error } = await sb.rpc('approve_join_request', { p_request_id: requestId, p_approve: approve });
  if (error) throw new Error(error.message);
}

export async function toggleJoinApproval(classId: string, joinApproval: boolean): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { error } = await sb.from('classes').update({ join_approval: joinApproval }).eq('id', classId);
  if (error) throw new Error(error.message);
}

export async function updateMemberRoleOrName(memberId: string, patch: { display_name?: string; role?: Role }): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { error } = await sb.from('class_members').update(patch).eq('id', memberId);
  if (error) throw new Error(error.message);
}

export async function removeMember(classId: string, memberId: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { data, error } = await sb
    .from('class_members')
    .delete()
    .eq('id', memberId)
    .eq('class_id', classId)
    .select('id');
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) {
    throw new Error('Could not remove member. Only the class creator can remove non-creator members.');
  }
}

export async function transferCreatorRpc(classId: string, newCreatorUserId: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { error } = await sb.rpc('transfer_creator', {
    p_class_id: classId,
    p_new_creator_user_id: newCreatorUserId,
  });
  if (error) throw new Error(error.message);
}

export async function archiveAndCloneSessionRpc(classId: string, newName: string | null) {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { data, error } = await sb.rpc('archive_and_clone_session', {
    p_class_id: classId,
    p_new_name: newName,
  });
  if (error) throw new Error(error.message);
  return data as { archived_class_id: string; new_class_id: string | null; code?: string };
}

export async function submitFeedback(classId: string | null, userId: string, message: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { error } = await sb.from('feedback').insert({
    class_id: classId,
    user_id: userId,
    message: message.trim(),
  });
  if (error) throw new Error(error.message);
}

export async function destroyClassRpc(classId: string, confirmName: string): Promise<{ destroyed: boolean; name: string }> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { data, error } = await sb.rpc('destroy_class', {
    p_class_id: classId,
    p_confirm_name: confirmName.trim(),
  });
  if (error) throw new Error(error.message);
  const result = data as { destroyed?: boolean; name?: string; storage_paths?: string[] } | null;
  const paths = Array.isArray(result?.storage_paths)
    ? result.storage_paths.filter((p): p is string => typeof p === 'string' && p.length > 0)
    : [];
  if (paths.length > 0) {
    // Best-effort cleanup of binary blobs in the private notes bucket
    for (let i = 0; i < paths.length; i += 100) {
      await sb.storage.from('notes').remove(paths.slice(i, i + 100)).catch(() => {});
    }
  }
  return { destroyed: Boolean(result?.destroyed), name: result?.name ?? confirmName };
}

export async function leaveClassRpc(classId: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { error } = await sb.rpc('leave_class', { p_class_id: classId });
  if (error) throw new Error(error.message);
}

export async function deleteMyAccountDataRpc(): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured');
  const { error } = await sb.rpc('delete_my_account_data');
  if (error) throw new Error(error.message);
}
