import {
  AlertCircle,
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  FileText,
  ImagePlus,
  KeyRound,
  Loader2,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyTimetablePeriodsBatch,
  createAssignment,
  createEvent,
  createNotice,
  createTextNote,
} from '../../lib/api';
import { signInWithOAuthProvider } from '../../lib/auth';
import { formatBytes, prepareImageForAiOnce } from '../../lib/compress';
import { getSupabase } from '../../lib/supabase';
import { getIstDateString, getTrustedNowMs, type ServerClock } from '../../lib/time';
import type { ClassSnapshot } from '../../types';
import { ModalSheet } from '../Sheets';

export type AiTask = 'doubt' | 'parse_timetable' | 'parse_datesheet' | 'parse_syllabus' | 'parse_notices';
type AiMode = 'platform' | 'byok';
type ByokProvider = 'groq' | 'openai' | 'gemini';
type DatesheetTarget = 'both' | 'board' | 'radar';

interface QuotaStatus {
  authenticated: boolean;
  is_google: boolean;
  used: number;
  limit: number;
  remaining: number;
}

interface ParsedPeriod {
  weekday: number;
  start_time: string | null;
  end_time: string | null;
  subject: string;
  teacher?: string | null;
  room?: string | null;
}

interface ParsedExam {
  title: string;
  subject: string;
  due_on: string;
  kind?: 'exam' | 'homework';
  notes?: string;
}

interface ParsedSyllabusGroup {
  subject: string;
  chapters: string[];
  notes?: string;
}

interface ParsedNoticeItem {
  target: 'notice' | 'assignment' | 'event';
  title: string;
  subject?: string;
  body?: string;
  due_on?: string | null;
  pinned?: boolean;
}

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const BYOK_SESSION_KEY = 'cp.session.byokKey';
const BYOK_PROVIDER_KEY = 'cp.session.byokProvider';
const BYOK_MODEL_KEY = 'cp.session.byokModel';

const PROVIDER_DEFAULTS: Record<ByokProvider, { label: string; text: string; vision: string }> = {
  groq: { label: 'Groq', text: 'openai/gpt-oss-120b', vision: 'qwen/qwen3.8-27b' },
  openai: { label: 'OpenAI', text: 'gpt-6-luna', vision: 'gpt-6-luna' },
  gemini: { label: 'Gemini', text: 'gemini-3.6-flash', vision: 'gemini-3.6-flash' },
};

function buildClassContext(snapshot: ClassSnapshot, todayIst: string): string {
  const lines: string[] = [];
  lines.push(`Class: ${snapshot.classRecord.name} | Today (IST): ${todayIst}`);

  if (snapshot.periods.length > 0) {
    lines.push('Timetable:');
    snapshot.periods.slice(0, 40).forEach((p) => {
      lines.push(`- ${WEEKDAY_NAMES[p.weekday] ?? `Day ${p.weekday}`} ${p.start_time.slice(0, 5)}-${p.end_time.slice(0, 5)}: ${p.subject}${p.room ? ` (${p.room})` : ''}`);
    });
  }
  if (snapshot.assignments.length > 0) {
    lines.push('Deadlines / Homework:');
    snapshot.assignments.slice(0, 20).forEach((a) => {
      lines.push(`- ${a.subject}: ${a.title} (due ${a.due_at.slice(0, 10)})`);
    });
  }
  if (snapshot.notices.length > 0) {
    lines.push('Recent Notices:');
    snapshot.notices.slice(0, 10).forEach((n) => {
      lines.push(`- ${n.title}: ${n.body.slice(0, 140)}`);
    });
  }
  if (snapshot.events.length > 0) {
    lines.push('Board Events:');
    snapshot.events.slice(0, 10).forEach((ev) => {
      lines.push(`- ${ev.title}${ev.occurs_on ? ` (${ev.occurs_on})` : ''}`);
    });
  }
  return lines.join('\n').slice(0, 5800);
}

function formatSyllabusNote(groups: ParsedSyllabusGroup[], note?: string | null): string {
  const parts: string[] = [];
  for (const g of groups) {
    parts.push(`## ${g.subject.trim()}`);
    for (const ch of g.chapters) {
      if (ch.trim()) parts.push(`- ${ch.trim()}`);
    }
    if (g.notes?.trim()) parts.push(`Note: ${g.notes.trim()}`);
    parts.push('');
  }
  if (note?.trim()) {
    parts.push(`(${note.trim()})`);
  }
  return parts.join('\n').trim().slice(0, 19500);
}

const TASK_PLACEHOLDERS: Record<AiTask, string> = {
  doubt: 'Ask a subject doubt or upload a question photo (e.g. "Explain Ohm’s Law simply")...',
  parse_timetable: 'Optional context (e.g. "Only Class 10-A row, ignore recess after period 4, Mon–Sat")...',
  parse_datesheet: 'Optional context (e.g. "Only Science stream Unit Test 2, year is 2027")...',
  parse_syllabus: 'Optional context (e.g. "Term 2 only, include marks weightage if visible")...',
  parse_notices: 'Optional context (e.g. "Turn homework lines into Radar tasks, holiday into Notice")...',
};

export default function ClassBrainModal({
  open,
  onClose,
  snapshot,
  clock,
  userId,
  canEdit,
  readOnly,
  initialTask = 'doubt',
  onRefresh,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  snapshot: ClassSnapshot;
  clock: ServerClock;
  userId: string | null;
  canEdit: boolean;
  readOnly: boolean;
  initialTask?: AiTask;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [task, setTask] = useState<AiTask>(initialTask);
  const [mode, setMode] = useState<AiMode>('platform');
  const [showKeyBox, setShowKeyBox] = useState(false);

  // BYOK kept strictly in sessionStorage (never DB, never shared across devices)
  const [byokProvider, setByokProvider] = useState<ByokProvider>(() => {
    try {
      const saved = sessionStorage.getItem(BYOK_PROVIDER_KEY);
      return saved === 'openai' || saved === 'gemini' ? saved : 'groq';
    } catch {
      return 'groq';
    }
  });
  const [byokKey, setByokKey] = useState(() => {
    try {
      return sessionStorage.getItem(BYOK_SESSION_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [byokModel, setByokModel] = useState(() => {
    try {
      return sessionStorage.getItem(BYOK_MODEL_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [byokVerified, setByokVerified] = useState(false);
  const [verifyingKey, setVerifyingKey] = useState(false);

  const [quota, setQuota] = useState<QuotaStatus | null>(null);
  const [loadingQuota, setLoadingQuota] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState<string | null>(null);

  // Transient in-memory image ONLY — NEVER stored in DB, Storage, localStorage, or sessionStorage
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageMeta, setImageMeta] = useState<{ name: string; approxBytes: number; width: number; height: number } | null>(null);
  const [preparingImg, setPreparingImg] = useState(false);
  const [imageClearedNotice, setImageClearedNotice] = useState(false);

  // Parsed previews
  const [parsedPeriods, setParsedPeriods] = useState<ParsedPeriod[]>([]);
  const [replaceTimetable, setReplaceTimetable] = useState(false);
  const [parsedExams, setParsedExams] = useState<ParsedExam[]>([]);
  const [datesheetTarget, setDatesheetTarget] = useState<DatesheetTarget>('both');
  const [syllabusTitle, setSyllabusTitle] = useState('');
  const [parsedSyllabus, setParsedSyllabus] = useState<ParsedSyllabusGroup[]>([]);
  const [parsedNotices, setParsedNotices] = useState<ParsedNoticeItem[]>([]);
  const [parseNote, setParseNote] = useState<string | null>(null);

  const todayIst = getIstDateString(getTrustedNowMs(clock));
  const classContext = useMemo(() => buildClassContext(snapshot, todayIst), [snapshot, todayIst]);
  const isShowcase = Boolean(snapshot.classRecord.is_showcase);

  const clearTransientImage = useCallback(() => {
    setImageDataUrl(null);
    setImageMeta(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  const clearPreviews = useCallback(() => {
    setError(null);
    setReply(null);
    setParsedPeriods([]);
    setParsedExams([]);
    setParsedSyllabus([]);
    setSyllabusTitle('');
    setParsedNotices([]);
    setParseNote(null);
  }, []);

  const fetchQuota = useCallback(async () => {
    const sb = getSupabase();
    if (!sb || !userId) {
      setQuota({ authenticated: false, is_google: false, used: 0, limit: 20, remaining: 0 });
      return;
    }
    setLoadingQuota(true);
    try {
      const { data } = await sb.rpc('get_ai_quota_status');
      if (data && typeof data === 'object') {
        setQuota(data as QuotaStatus);
      }
    } finally {
      setLoadingQuota(false);
    }
  }, [userId]);

  useEffect(() => {
    if (open) {
      setTask(initialTask);
      setError(null);
      setImageClearedNotice(false);
      void fetchQuota();
    } else {
      // Forget any staged photo immediately when closing modal
      clearTransientImage();
      setImageClearedNotice(false);
    }
  }, [open, initialTask, fetchQuota, clearTransientImage]);

  const getAccessToken = async (): Promise<string | null> => {
    const sb = getSupabase();
    if (!sb) return null;
    const { data } = await sb.auth.getSession();
    return data.session?.access_token ?? null;
  };

  const handleGoogleLogin = async () => {
    setError(null);
    const res = await signInWithOAuthProvider('google');
    if ('error' in res) setError(res.error);
  };

  const handlePickImage = async (file: File | null) => {
    setError(null);
    setImageClearedNotice(false);
    if (!file) return;
    setPreparingImg(true);
    try {
      const res = await prepareImageForAiOnce(file);
      if (!res.ok) {
        setError(res.error);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
      setImageDataUrl(res.dataUrl);
      setImageMeta({
        name: file.name,
        approxBytes: res.approxBytes,
        width: res.width,
        height: res.height,
      });
    } catch {
      setError('Could not read that photo. Please try a JPG or PNG image.');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } finally {
      setPreparingImg(false);
    }
  };

  const handleVerifyKey = async () => {
    setError(null);
    setByokVerified(false);
    if (byokKey.trim().length < 16) {
      setError('Paste a valid API key first.');
      return;
    }
    const token = await getAccessToken();
    if (!token) {
      setError('Sign in with Google first to verify and use a host API key.');
      return;
    }
    setVerifyingKey(true);
    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'verify_key',
          provider: byokProvider,
          apiKey: byokKey.trim(),
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; label?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Key verification failed.');
        return;
      }
      setByokVerified(true);
      setMode('byok');
      try {
        sessionStorage.setItem(BYOK_SESSION_KEY, byokKey.trim());
        sessionStorage.setItem(BYOK_PROVIDER_KEY, byokProvider);
        if (byokModel.trim()) sessionStorage.setItem(BYOK_MODEL_KEY, byokModel.trim());
        else sessionStorage.removeItem(BYOK_MODEL_KEY);
      } catch {
        // ignore storage errors
      }
      onToast(`${json.label ?? byokProvider} API key verified for this session!`);
    } catch {
      setError('Could not reach key verification service.');
    } finally {
      setVerifyingKey(false);
    }
  };

  const handleClearKey = () => {
    setByokKey('');
    setByokModel('');
    setByokVerified(false);
    setMode('platform');
    try {
      sessionStorage.removeItem(BYOK_SESSION_KEY);
      sessionStorage.removeItem(BYOK_PROVIDER_KEY);
      sessionStorage.removeItem(BYOK_MODEL_KEY);
    } catch {
      // ignore
    }
    onToast('Host API key cleared from this tab.');
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    clearPreviews();
    setImageClearedNotice(false);

    const sendingImage = Boolean(imageDataUrl);
    if (!sendingImage && prompt.trim().length < 2) {
      setError('Upload a photo or type your question/context first.');
      return;
    }
    const token = await getAccessToken();
    if (!token) {
      setError('Please sign in with Google to use ClassBrain AI.');
      return;
    }

    setBusy(true);
    const snapshotImage = imageDataUrl;
    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'ask',
          task,
          mode,
          provider: byokProvider,
          model: mode === 'byok' && byokModel.trim() ? byokModel.trim() : undefined,
          apiKey: mode === 'byok' ? byokKey.trim() : undefined,
          prompt: prompt.trim(),
          imageDataUrl: snapshotImage || undefined,
          className: snapshot.classRecord.name,
          classContext: task === 'doubt' ? classContext : '',
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        reply?: string;
        imageDiscarded?: boolean;
        quota?: QuotaStatus;
        parsed?: {
          title?: string;
          periods?: ParsedPeriod[];
          exams?: ParsedExam[];
          items?: Array<ParsedSyllabusGroup | ParsedNoticeItem>;
          notes?: string;
        } | null;
      };
      if (json.quota) {
        setQuota((prev) => ({
          ...(prev ?? { authenticated: true, is_google: true, used: 0, limit: 20, remaining: 20 }),
          ...json.quota,
        }));
      }

      if (!res.ok || !json.ok) {
        setError(json.error ?? 'AI could not answer right now.');
        return;
      }

      // Immediately forget the photo from browser memory after successful one-time scan
      if (sendingImage) {
        clearTransientImage();
        setImageClearedNotice(true);
      }

      if (task === 'parse_timetable') {
        const list = Array.isArray(json.parsed?.periods) ? json.parsed!.periods! : [];
        setParsedPeriods(list);
        setParseNote(json.parsed?.notes ?? (list.length === 0 ? 'I could not find clear timetable periods.' : null));
      } else if (task === 'parse_datesheet') {
        const list = Array.isArray(json.parsed?.exams) ? json.parsed!.exams! : [];
        setParsedExams(list);
        setParseNote(json.parsed?.notes ?? (list.length === 0 ? 'I could not find clear exam dates.' : null));
      } else if (task === 'parse_syllabus') {
        const groups = Array.isArray(json.parsed?.items)
          ? (json.parsed!.items! as ParsedSyllabusGroup[]).filter((g) => g?.subject && Array.isArray(g.chapters))
          : [];
        setSyllabusTitle(json.parsed?.title?.trim() || `${snapshot.classRecord.name} Syllabus`);
        setParsedSyllabus(groups);
        setParseNote(json.parsed?.notes ?? (groups.length === 0 ? 'I could not read clear syllabus chapters.' : null));
      } else if (task === 'parse_notices') {
        const items = Array.isArray(json.parsed?.items)
          ? (json.parsed!.items! as ParsedNoticeItem[]).filter((it) => it?.title?.trim())
          : [];
        setParsedNotices(items);
        setParseNote(json.parsed?.notes ?? (items.length === 0 ? 'I could not find clear notices or tasks.' : null));
      } else {
        setReply(json.reply ?? 'I do not know — please try rephrasing.');
      }
    } catch {
      setError('Network error reaching ClassBrain AI.');
    } finally {
      setBusy(false);
    }
  };

  const applyTimetable = async () => {
    if (!canEdit || readOnly || isShowcase || !userId) {
      onToast('Only the class creator/teacher can edit the timetable.');
      return;
    }
    setApplying(true);
    setError(null);
    try {
      const saved = await applyTimetablePeriodsBatch({
        classId: snapshot.classRecord.id,
        userId,
        replaceExisting: replaceTimetable,
        periods: parsedPeriods,
      });
      setParsedPeriods([]);
      setReplaceTimetable(false);
      setPrompt('');
      await onRefresh();
      onToast(`Saved ${saved} period(s) to ${snapshot.classRecord.name}!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save timetable.');
    } finally {
      setApplying(false);
    }
  };

  const applyDatesheet = async () => {
    if (readOnly || isShowcase || !userId) {
      onToast('Join or create your own class to add datesheet items.');
      return;
    }
    setApplying(true);
    setError(null);
    try {
      const valid = parsedExams.filter((ex) => ex.title?.trim() && /^\d{4}-\d{2}-\d{2}$/.test(ex.due_on));
      if (valid.length === 0) {
        setError('No valid exam dates to add.');
        return;
      }
      for (const ex of valid) {
        const subj = (ex.subject || 'Exam').trim().slice(0, 80);
        const title = ex.title.trim().slice(0, 160);
        const details = ex.notes?.trim() ? ex.notes.trim().slice(0, 500) : ex.kind === 'exam' ? 'Imported from datesheet' : '';
        if (datesheetTarget === 'board' || datesheetTarget === 'both') {
          await createEvent({
            classId: snapshot.classRecord.id,
            userId,
            kind: ex.kind === 'homework' ? 'community' : 'exam',
            title: `${subj}: ${title}`.slice(0, 160),
            details,
            occursOn: ex.due_on,
          });
        }
        if (datesheetTarget === 'radar' || datesheetTarget === 'both') {
          await createAssignment({
            classId: snapshot.classRecord.id,
            userId,
            subject: subj,
            title,
            details,
            dueAtIso: `${ex.due_on}T09:00:00+05:30`,
          });
        }
      }
      setParsedExams([]);
      setPrompt('');
      await onRefresh();
      onToast(`Added ${valid.length} exam/deadline(s)!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add datesheet items.');
    } finally {
      setApplying(false);
    }
  };

  const applySyllabus = async () => {
    if (readOnly || isShowcase || !userId) {
      onToast('Join or create your own class to save syllabus notes.');
      return;
    }
    const bodyText = formatSyllabusNote(parsedSyllabus, parseNote);
    if (!bodyText) {
      setError('No syllabus chapters to save.');
      return;
    }
    setApplying(true);
    setError(null);
    try {
      await createTextNote({
        classId: snapshot.classRecord.id,
        userId,
        title: (syllabusTitle.trim() || `${snapshot.classRecord.name} Syllabus`).slice(0, 160),
        bodyText,
      });
      setParsedSyllabus([]);
      setSyllabusTitle('');
      setPrompt('');
      await onRefresh();
      onToast('Syllabus saved as a text note (photo was NOT stored)!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save syllabus note.');
    } finally {
      setApplying(false);
    }
  };

  const applyNotices = async () => {
    if (readOnly || isShowcase || !userId) {
      onToast('Join or create your own class to save extracted items.');
      return;
    }
    const valid = parsedNotices.filter((it) => it.title?.trim());
    if (valid.length === 0) {
      setError('No items to apply.');
      return;
    }
    setApplying(true);
    setError(null);
    try {
      for (const it of valid) {
        const title = it.title.trim().slice(0, 160);
        const body = (it.body?.trim() || it.title.trim()).slice(0, 2000);
        const hasDate = Boolean(it.due_on && /^\d{4}-\d{2}-\d{2}$/.test(it.due_on));

        if (it.target === 'assignment' && hasDate) {
          await createAssignment({
            classId: snapshot.classRecord.id,
            userId,
            subject: (it.subject?.trim() || 'General').slice(0, 80),
            title,
            details: body,
            dueAtIso: `${it.due_on}T09:00:00+05:30`,
          });
        } else if (it.target === 'event' && hasDate) {
          await createEvent({
            classId: snapshot.classRecord.id,
            userId,
            kind: 'community',
            title,
            details: body,
            occursOn: it.due_on!,
          });
        } else {
          await createNotice({
            classId: snapshot.classRecord.id,
            userId,
            title,
            body: hasDate ? `${body}\nDate: ${it.due_on}` : body,
            pinned: canEdit ? Boolean(it.pinned) : false,
          });
        }
      }
      setParsedNotices([]);
      setPrompt('');
      await onRefresh();
      onToast(`Saved ${valid.length} item(s) — photo was NOT stored!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save extracted items.');
    } finally {
      setApplying(false);
    }
  };

  const needsGoogle = !loadingQuota && (!quota?.authenticated || !quota?.is_google);

  const taskTabs: Array<{ id: AiTask; label: string; icon: typeof Sparkles }> = [
    { id: 'doubt', label: 'Ask Doubt', icon: MessageSquareText },
    { id: 'parse_timetable', label: 'Timetable', icon: Table2 },
    { id: 'parse_datesheet', label: 'Datesheet', icon: CalendarPlus },
    { id: 'parse_syllabus', label: 'Syllabus', icon: BookOpen },
    { id: 'parse_notices', label: 'Circular / HW', icon: FileText },
  ];

  return (
    <ModalSheet open={open} title="ClassBrain AI Helper" onClose={onClose} maxWidthClass="max-w-xl">
      <div className="space-y-4">
        {/* Status bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs"
          style={{ background: 'var(--cp-surface-alt)', borderColor: 'var(--cp-border)' }}
        >
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--cp-copper-strong)' }} />
            {mode === 'byok' && byokVerified
              ? `Host Key (${PROVIDER_DEFAULTS[byokProvider].label})`
              : quota?.is_google
                ? `Free Groq · ${quota.remaining} / ${quota.limit} left today`
                : 'Free Groq (20/day) · Google login required'}
          </span>
          <button
            type="button"
            onClick={() => setShowKeyBox((v) => !v)}
            className="inline-flex items-center gap-1 font-bold underline-offset-2 hover:underline"
            style={{ color: 'var(--cp-copper-strong)' }}
          >
            <KeyRound className="h-3.5 w-3.5" /> {showKeyBox ? 'Hide Key' : 'Host API Key'}
          </button>
        </div>

        {/* Google Login Gate */}
        {needsGoogle && (
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 text-xs"
            style={{ background: 'var(--cp-gold-soft)', borderColor: 'color-mix(in srgb, var(--cp-gold) 45%, var(--cp-border))' }}
          >
            <div className="max-w-xs space-y-0.5">
              <strong className="block">Sign in with Google to use AI</strong>
              <span style={{ color: 'var(--cp-muted)' }}>
                Keeps the free 20 requests/day fair. Everything else works without login.
              </span>
            </div>
            <button type="button" onClick={() => void handleGoogleLogin()} className="cp-btn cp-btn-primary min-h-[38px] px-4 text-xs">
              Google Sign-In
            </button>
          </div>
        )}

        {/* Host BYOK Key Box */}
        {showKeyBox && (
          <div className="space-y-2.5 rounded-2xl border p-3.5 text-xs" style={{ background: 'var(--cp-surface)', borderColor: 'var(--cp-border-strong)' }}>
            <div className="flex flex-wrap items-center justify-between gap-1">
              <strong className="text-xs">Use your own verified API key</strong>
              <span style={{ color: 'var(--cp-muted)' }}>Tab-only · never saved to DB</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <select
                value={byokProvider}
                onChange={(e) => {
                  setByokProvider(e.target.value as ByokProvider);
                  setByokVerified(false);
                }}
                className="cp-input text-xs"
                aria-label="AI provider"
              >
                <option value="groq">Groq</option>
                <option value="openai">OpenAI</option>
                <option value="gemini">Gemini</option>
              </select>
              <input
                type="password"
                value={byokKey}
                onChange={(e) => {
                  setByokKey(e.target.value);
                  setByokVerified(false);
                }}
                placeholder="Paste API key..."
                className="cp-input text-xs sm:col-span-2"
                autoComplete="off"
              />
            </div>
            <input
              type="text"
              value={byokModel}
              onChange={(e) => setByokModel(e.target.value)}
              placeholder={`Optional model override (vision default: ${PROVIDER_DEFAULTS[byokProvider].vision})`}
              className="cp-input text-xs"
              autoComplete="off"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={verifyingKey || needsGoogle}
                onClick={() => void handleVerifyKey()}
                className="cp-btn cp-btn-secondary min-h-[36px] px-3 text-xs"
              >
                {verifyingKey ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                Verify &amp; use key
              </button>
              {byokVerified && (
                <button type="button" onClick={handleClearKey} className="text-xs font-semibold underline" style={{ color: 'var(--cp-muted)' }}>
                  Switch back to Free (20/day)
                </button>
              )}
            </div>
          </div>
        )}

        {/* 5-task selector (wraps neatly on narrow 320px phones) */}
        <div className="flex flex-wrap gap-1.5">
          {taskTabs.map((item) => {
            const Icon = item.icon;
            const active = task === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTask(item.id);
                  clearPreviews();
                }}
                className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-2xl border px-3 text-xs font-bold transition"
                style={{
                  background: active ? 'var(--cp-grad-brand)' : 'var(--cp-surface)',
                  color: active ? 'var(--cp-on-accent)' : 'var(--cp-ink)',
                  borderColor: active ? 'transparent' : 'var(--cp-border)',
                }}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* One-time ephemeral photo input */}
        <div
          className="space-y-2 rounded-2xl border border-dashed p-3"
          style={{ background: 'var(--cp-surface-alt)', borderColor: 'var(--cp-border-strong)' }}
        >
          {imageDataUrl && imageMeta ? (
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <img
                  src={imageDataUrl}
                  alt="Temporary preview for one-time AI scan"
                  className="h-12 w-12 shrink-0 rounded-xl border object-cover"
                  style={{ borderColor: 'var(--cp-border)' }}
                />
                <div className="min-w-0 text-xs">
                  <p className="truncate font-bold">{imageMeta.name}</p>
                  <p style={{ color: 'var(--cp-muted)' }}>
                    {formatBytes(imageMeta.approxBytes)} · {imageMeta.width}×{imageMeta.height} · RAM only
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={clearTransientImage}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
                style={{ background: 'var(--cp-surface)', borderColor: 'var(--cp-border)', color: 'var(--cp-danger)' }}
                aria-label="Remove temporary photo"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-2 font-bold" style={{ color: 'var(--cp-copper-strong)' }}>
                {preparingImg ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4 shrink-0" />}
                <span>
                  {preparingImg
                    ? 'Preparing photo in memory...'
                    : task === 'doubt'
                      ? 'Attach question photo (optional)'
                      : 'Upload photo (timetable / datesheet / syllabus)'}
                </span>
              </span>
              <span
                className="shrink-0 rounded-xl border px-2.5 py-1 text-[11px] font-bold"
                style={{ background: 'var(--cp-surface)', borderColor: 'var(--cp-border)' }}
              >
                Pick photo
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => void handlePickImage(e.target.files?.[0] ?? null)}
              />
            </label>
          )}
          <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--cp-muted)' }}>
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--cp-success)' }} />
            <span>Photo is NOT saved to database — sent once to AI &amp; immediately cleared.</span>
          </div>
        </div>

        {/* Immediate discard confirmation */}
        {imageClearedNotice && (
          <div
            className="flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-semibold"
            style={{ background: 'var(--cp-success-soft)', borderColor: 'color-mix(in srgb, var(--cp-success) 35%, transparent)', color: 'var(--cp-success)' }}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Photo sent once &amp; cleared from memory — nothing saved to database.</span>
          </div>
        )}

        {/* Context / Prompt form */}
        <form onSubmit={(e) => void handleAsk(e)} className="space-y-2.5">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={task === 'doubt' ? 3 : 3}
            maxLength={4000}
            className="cp-input w-full text-sm"
            placeholder={TASK_PLACEHOLDERS[task]}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px]" style={{ color: 'var(--cp-muted)' }}>
              {imageDataUrl ? 'Add optional context or tap Scan Photo.' : 'Upload a photo OR paste text above.'}
            </span>
            <button
              type="submit"
              disabled={busy || preparingImg || needsGoogle}
              className="cp-btn cp-btn-primary min-h-[40px] px-5 text-xs"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {busy
                ? imageDataUrl
                  ? 'Scanning & discarding...'
                  : 'Thinking...'
                : task === 'doubt'
                  ? 'Ask ClassBrain'
                  : imageDataUrl
                    ? 'Scan Photo'
                    : 'Parse Preview'}
            </button>
          </div>
        </form>

        {/* Error banner */}
        {error && (
          <div
            className="flex items-start gap-2 rounded-2xl border p-3 text-xs"
            style={{ background: 'var(--cp-danger-soft)', borderColor: 'color-mix(in srgb, var(--cp-danger) 30%, transparent)', color: 'var(--cp-danger)' }}
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Doubt answer */}
        {reply && (
          <div className="space-y-1.5 rounded-2xl border p-4 text-sm leading-relaxed" style={{ background: 'var(--cp-surface-alt)', borderColor: 'var(--cp-border)' }}>
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--cp-copper-strong)' }}>
              ClassBrain Reply
            </div>
            <p className="whitespace-pre-wrap">{reply}</p>
          </div>
        )}

        {/* Timetable preview */}
        {(parsedPeriods.length > 0 || (task === 'parse_timetable' && parseNote)) && (
          <div className="space-y-2.5 rounded-2xl border p-3.5 text-xs" style={{ background: 'var(--cp-surface-alt)', borderColor: 'var(--cp-border)' }}>
            {parseNote && <p style={{ color: 'var(--cp-muted)' }}>{parseNote}</p>}
            {parsedPeriods.length > 0 && (
              <>
                <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
                  {parsedPeriods.map((p, i) => (
                    <div key={`${p.weekday}-${p.subject}-${p.start_time}-${i}`} className="flex items-center justify-between gap-2 rounded-xl px-3 py-2" style={{ background: 'var(--cp-surface)' }}>
                      <div className="min-w-0">
                        <strong>{WEEKDAY_NAMES[p.weekday] ?? `Day ${p.weekday}`}</strong> · {p.subject}
                        {(p.teacher || p.room) && (
                          <span style={{ color: 'var(--cp-muted)' }}> ({[p.teacher, p.room].filter(Boolean).join(', ')})</span>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono text-[11px]" style={{ color: 'var(--cp-muted)' }}>
                          {p.start_time ?? '--:--'}–{p.end_time ?? '--:--'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setParsedPeriods((prev) => prev.filter((_, idx) => idx !== i))}
                          className="rounded p-1"
                          style={{ color: 'var(--cp-danger)' }}
                          aria-label="Remove period"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-[11px] font-semibold">
                  <input
                    type="checkbox"
                    checked={replaceTimetable}
                    onChange={(e) => setReplaceTimetable(e.target.checked)}
                    className="h-4 w-4 accent-[var(--cp-copper-strong)]"
                  />
                  <span>Replace existing timetable (off = merge &amp; update matching slots)</span>
                </label>
                {!canEdit && (
                  <p className="text-[11px]" style={{ color: 'var(--cp-muted)' }}>
                    Only class creator/teacher can save timetable edits.
                  </p>
                )}
                <div className="flex items-center justify-end gap-2">
                  <button type="button" onClick={() => setParsedPeriods([])} className="cp-btn cp-btn-secondary min-h-[36px] px-3 text-xs">
                    Discard
                  </button>
                  <button
                    type="button"
                    disabled={applying || !canEdit || readOnly || isShowcase}
                    onClick={() => void applyTimetable()}
                    className="cp-btn cp-btn-primary min-h-[36px] px-4 text-xs"
                  >
                    {applying ? 'Saving...' : `Apply ${parsedPeriods.length} Period(s)`}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Datesheet preview */}
        {(parsedExams.length > 0 || (task === 'parse_datesheet' && parseNote)) && (
          <div className="space-y-2.5 rounded-2xl border p-3.5 text-xs" style={{ background: 'var(--cp-surface-alt)', borderColor: 'var(--cp-border)' }}>
            {parseNote && <p style={{ color: 'var(--cp-muted)' }}>{parseNote}</p>}
            {parsedExams.length > 0 && (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">Add to:</span>
                  {([
                    { id: 'both', label: 'Board + Radar' },
                    { id: 'board', label: 'Board (Exams)' },
                    { id: 'radar', label: 'Deadline Radar' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDatesheetTarget(opt.id)}
                      className="rounded-full border px-2.5 py-1 text-[11px] font-bold"
                      style={{
                        background: datesheetTarget === opt.id ? 'var(--cp-copper-strong)' : 'var(--cp-surface)',
                        color: datesheetTarget === opt.id ? 'var(--cp-on-accent)' : 'var(--cp-ink)',
                        borderColor: datesheetTarget === opt.id ? 'transparent' : 'var(--cp-border)',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
                  {parsedExams.map((ex, i) => (
                    <div key={`${ex.due_on}-${ex.title}-${i}`} className="flex items-center justify-between gap-2 rounded-xl px-3 py-2" style={{ background: 'var(--cp-surface)' }}>
                      <div className="min-w-0">
                        <strong>{ex.title}</strong> · {ex.subject}
                        {ex.notes && <p className="truncate text-[11px]" style={{ color: 'var(--cp-muted)' }}>{ex.notes}</p>}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono text-[11px]" style={{ color: 'var(--cp-copper-strong)' }}>
                          {ex.due_on}
                        </span>
                        <button
                          type="button"
                          onClick={() => setParsedExams((prev) => prev.filter((_, idx) => idx !== i))}
                          className="rounded p-1"
                          style={{ color: 'var(--cp-danger)' }}
                          aria-label="Remove exam"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button type="button" onClick={() => setParsedExams([])} className="cp-btn cp-btn-secondary min-h-[36px] px-3 text-xs">
                    Discard
                  </button>
                  <button
                    type="button"
                    disabled={applying || readOnly || isShowcase || !userId}
                    onClick={() => void applyDatesheet()}
                    className="cp-btn cp-btn-primary min-h-[36px] px-4 text-xs"
                  >
                    {applying ? 'Adding...' : `Add ${parsedExams.length} Item(s)`}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Syllabus preview */}
        {(parsedSyllabus.length > 0 || (task === 'parse_syllabus' && parseNote)) && (
          <div className="space-y-2.5 rounded-2xl border p-3.5 text-xs" style={{ background: 'var(--cp-surface-alt)', borderColor: 'var(--cp-border)' }}>
            {parseNote && <p style={{ color: 'var(--cp-muted)' }}>{parseNote}</p>}
            {parsedSyllabus.length > 0 && (
              <>
                <input
                  className="cp-input text-xs font-bold"
                  value={syllabusTitle}
                  onChange={(e) => setSyllabusTitle(e.target.value)}
                  placeholder="Syllabus note title"
                  maxLength={160}
                />
                <div className="max-h-56 space-y-2 overflow-y-auto pr-0.5">
                  {parsedSyllabus.map((g, i) => (
                    <div key={`${g.subject}-${i}`} className="rounded-xl px-3 py-2" style={{ background: 'var(--cp-surface)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <strong>{g.subject}</strong>
                        <button
                          type="button"
                          onClick={() => setParsedSyllabus((prev) => prev.filter((_, idx) => idx !== i))}
                          className="rounded p-1"
                          style={{ color: 'var(--cp-danger)' }}
                          aria-label="Remove subject"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4" style={{ color: 'var(--cp-muted)' }}>
                        {g.chapters.map((ch, j) => (
                          <li key={`${ch}-${j}`}>{ch}</li>
                        ))}
                      </ul>
                      {g.notes && <p className="mt-1 text-[11px] italic" style={{ color: 'var(--cp-muted)' }}>{g.notes}</p>}
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button type="button" onClick={() => setParsedSyllabus([])} className="cp-btn cp-btn-secondary min-h-[36px] px-3 text-xs">
                    Discard
                  </button>
                  <button
                    type="button"
                    disabled={applying || readOnly || isShowcase || !userId}
                    onClick={() => void applySyllabus()}
                    className="cp-btn cp-btn-primary min-h-[36px] px-4 text-xs"
                  >
                    {applying ? 'Saving...' : 'Save Syllabus Note'}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Circular / Notice / Homework preview */}
        {(parsedNotices.length > 0 || (task === 'parse_notices' && parseNote)) && (
          <div className="space-y-2.5 rounded-2xl border p-3.5 text-xs" style={{ background: 'var(--cp-surface-alt)', borderColor: 'var(--cp-border)' }}>
            {parseNote && <p style={{ color: 'var(--cp-muted)' }}>{parseNote}</p>}
            {parsedNotices.length > 0 && (
              <>
                <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
                  {parsedNotices.map((it, i) => (
                    <div key={`${it.target}-${it.title}-${i}`} className="flex items-start justify-between gap-2 rounded-xl px-3 py-2" style={{ background: 'var(--cp-surface)' }}>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase"
                            style={{ background: it.target === 'assignment' ? 'var(--cp-gold-soft)' : 'var(--cp-surface-alt)', color: 'var(--cp-copper-strong)' }}
                          >
                            {it.target === 'assignment' ? 'Homework' : it.target}
                          </span>
                          <strong>{it.title}</strong>
                          {it.due_on && <span className="font-mono text-[11px]" style={{ color: 'var(--cp-muted)' }}>({it.due_on})</span>}
                        </div>
                        {it.body && <p className="text-[11px]" style={{ color: 'var(--cp-muted)' }}>{it.body}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => setParsedNotices((prev) => prev.filter((_, idx) => idx !== i))}
                        className="shrink-0 rounded p-1"
                        style={{ color: 'var(--cp-danger)' }}
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button type="button" onClick={() => setParsedNotices([])} className="cp-btn cp-btn-secondary min-h-[36px] px-3 text-xs">
                    Discard
                  </button>
                  <button
                    type="button"
                    disabled={applying || readOnly || isShowcase || !userId}
                    onClick={() => void applyNotices()}
                    className="cp-btn cp-btn-primary min-h-[36px] px-4 text-xs"
                  >
                    {applying ? 'Saving...' : `Apply ${parsedNotices.length} Item(s)`}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
