import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  ImagePlus,
  KeyRound,
  Loader2,
  MessageCircle,
  MessageSquareText,
  RefreshCw,
  RotateCcw,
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

export type AiTask = 'chat' | 'doubt' | 'parse_timetable' | 'parse_datesheet' | 'parse_syllabus' | 'parse_notices';

interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
  model?: string | null;
}

const CHAT_STARTERS = [
  'Explain this topic simply like I am 12',
  'I feel stressed about exams — give me a calm 3-step plan',
  'Quiz me with 3 quick warm-up questions on Electricity',
  'Help me summarize a hard chapter in bullet points',
];
type AiMode = 'class' | 'platform' | 'byok';
type ByokProvider = 'groq' | 'openai' | 'gemini';
type DatesheetTarget = 'both' | 'board' | 'radar';

interface QuotaStatus {
  authenticated: boolean;
  is_google: boolean;
  used: number;
  limit: number;
  remaining: number;
}

interface ClassAiStatus {
  has_key: boolean;
  provider?: ByokProvider;
  model?: string | null;
  daily_limit?: number;
  used: number;
  limit: number;
  remaining: number;
  usage_date?: string;
  is_creator: boolean;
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

const PROVIDER_LABELS: Record<ByokProvider, string> = {
  groq: 'Groq',
  openai: 'OpenAI',
  gemini: 'Gemini',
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

const PROMPT_PLACEHOLDERS: Record<AiTask, string> = {
  chat: 'Ask anything — regular study questions, homework concepts, exam stress tips, coding, or planning…',
  doubt: 'Write your question clearly (e.g. "Solve question 3 from this photo step-by-step" or "When is Physics lab?")...',
  parse_timetable: 'Explain exactly what to read & add (e.g. "Read ONLY Class 10-A row Mon–Sat, skip lunch after period 4, timings start 8:00 AM with 40-min periods, rename S.St to Social Science")...',
  parse_datesheet: 'Explain which exams to add (e.g. "Add ONLY Science stream Unit Test 2 dates, year is 2027, include timings in notes")...',
  parse_syllabus: 'Explain what to extract (e.g. "Term 2 syllabus only, keep exact chapter numbers and marks weightage")...',
  parse_notices: 'Explain what to add (e.g. "Turn homework lines into Radar tasks, holiday notice as pinned notice")...',
};

export default function ClassBrainModal({
  open,
  onClose,
  snapshot,
  clock,
  userId,
  canEdit,
  readOnly,
  initialTask = 'chat',
  initialPrompt = '',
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
  initialPrompt?: string;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [task, setTask] = useState<AiTask>(initialTask);
  const [chatHistory, setChatHistory] = useState<ChatTurn[]>([]);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<AiMode>('platform');
  const [showKeyBox, setShowKeyBox] = useState(false);

  // Persistent class-wide shared key metadata (NEVER holds raw API key!)
  const [classAiStatus, setClassAiStatus] = useState<ClassAiStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [savingClassKey, setSavingClassKey] = useState(false);
  const [dailyLimitInput, setDailyLimitInput] = useState('1000');

  // Personal tab-only BYOK (optional fallback)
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
  const [selectedModel, setSelectedModel] = useState(() => {
    try {
      return sessionStorage.getItem(BYOK_MODEL_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [byokVerified, setByokVerified] = useState(false);
  const [verifyingKey, setVerifyingKey] = useState(false);

  const [quota, setQuota] = useState<QuotaStatus | null>(null);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState<string | null>(null);
  const [usedModelLabel, setUsedModelLabel] = useState<string | null>(null);

  // Transient in-memory image ONLY — NEVER stored in DB, Storage, localStorage, or sessionStorage
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageMeta, setImageMeta] = useState<{ name: string; approxBytes: number; width: number; height: number } | null>(null);
  const [preparingImg, setPreparingImg] = useState(false);
  const [imageClearedNotice, setImageClearedNotice] = useState(false);

  // Anti-hallucination transcription & warnings
  const [transcription, setTranscription] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [showTranscription, setShowTranscription] = useState(false);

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
  const isCreator = Boolean(classAiStatus?.is_creator || snapshot.classRecord.my_role === 'creator');

  const clearTransientImage = useCallback(() => {
    setImageDataUrl(null);
    setImageMeta(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  const clearPreviews = useCallback(() => {
    setError(null);
    setReply(null);
    setUsedModelLabel(null);
    setTranscription(null);
    setWarnings([]);
    setShowTranscription(false);
    setParsedPeriods([]);
    setParsedExams([]);
    setParsedSyllabus([]);
    setSyllabusTitle('');
    setParsedNotices([]);
    setParseNote(null);
  }, []);

  const fetchStatuses = useCallback(async () => {
    const sb = getSupabase();
    if (!sb || !userId) {
      setQuota({ authenticated: false, is_google: false, used: 0, limit: 20, remaining: 0 });
      setClassAiStatus({ has_key: false, is_creator: false, used: 0, limit: 1000, remaining: 0 });
      return;
    }
    setLoadingStatus(true);
    try {
      const [freeRes, classRes] = await Promise.all([
        sb.rpc('get_ai_quota_status'),
        isShowcase
          ? Promise.resolve({ data: { has_key: false, is_creator: false, used: 0, limit: 1000, remaining: 0 } })
          : sb.rpc('get_class_ai_status', { p_class_id: snapshot.classRecord.id }),
      ]);
      if (freeRes.data && typeof freeRes.data === 'object') {
        setQuota(freeRes.data as QuotaStatus);
      }
      if (classRes.data && typeof classRes.data === 'object') {
        const cs = classRes.data as ClassAiStatus;
        setClassAiStatus(cs);
        if (cs.has_key) {
          setMode('class');
          if (cs.provider) setByokProvider(cs.provider);
          if (cs.daily_limit) setDailyLimitInput(String(cs.daily_limit));
        } else if (byokVerified) {
          setMode('byok');
        } else {
          setMode('platform');
        }
      }
    } finally {
      setLoadingStatus(false);
    }
  }, [userId, isShowcase, snapshot.classRecord.id, byokVerified]);

  useEffect(() => {
    if (open) {
      setTask(initialTask);
      if (initialPrompt) setPrompt(initialPrompt);
      setError(null);
      setImageClearedNotice(false);
      void fetchStatuses();
    } else {
      clearTransientImage();
      setImageClearedNotice(false);
    }
  }, [open, initialTask, initialPrompt, fetchStatuses, clearTransientImage]);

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

  const handleLoadModels = async () => {
    setError(null);
    const token = await getAccessToken();
    if (!token) {
      setError('Please sign in first to load available models.');
      return;
    }
    setLoadingModels(true);
    try {
      const useByok = byokKey.trim().length >= 16;
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        signal:
          typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
            ? AbortSignal.timeout(12_000)
            : undefined,
        body: JSON.stringify({
          action: 'list_models',
          mode: useByok ? 'byok' : 'platform',
          provider: useByok ? byokProvider : 'groq',
          apiKey: useByok ? byokKey.trim() : undefined,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; models?: string[] };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Could not load model list.');
        return;
      }
      setAvailableModels(Array.isArray(json.models) ? json.models : []);
      onToast(`Loaded ${json.models?.length ?? 0} live models!`);
    } catch {
      setError('Network error loading model list.');
    } finally {
      setLoadingModels(false);
    }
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

  const handleSaveClassKey = async () => {
    setError(null);
    if (isShowcase || readOnly) {
      setError('Create your own class to save a shared class API key.');
      return;
    }
    if (byokKey.trim().length < 16) {
      setError('Paste a valid API key first.');
      return;
    }
    const token = await getAccessToken();
    if (!token) {
      setError('Sign in first to save a shared class API key.');
      return;
    }
    setSavingClassKey(true);
    try {
      const limitNum = Math.min(10000, Math.max(1, Math.round(Number(dailyLimitInput) || 1000)));
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'save_class_key',
          classId: snapshot.classRecord.id,
          provider: byokProvider,
          apiKey: byokKey.trim(),
          model: selectedModel.trim() || undefined,
          dailyLimit: limitNum,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; classStatus?: ClassAiStatus; models?: string[] };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Could not save shared API key.');
        return;
      }
      if (Array.isArray(json.models)) setAvailableModels(json.models);
      if (json.classStatus) setClassAiStatus(json.classStatus);
      setMode('class');
      // Wipe raw key from browser input & sessionStorage now that it lives encrypted on server
      setByokKey('');
      setByokVerified(false);
      try {
        sessionStorage.removeItem(BYOK_SESSION_KEY);
      } catch {
        // ignore
      }
      setShowKeyBox(false);
      onToast(`Shared ${PROVIDER_LABELS[byokProvider]} key saved for ALL class members (${limitNum}/day)!`);
    } catch {
      setError('Network error saving shared API key.');
    } finally {
      setSavingClassKey(false);
    }
  };

  const handleRemoveClassKey = async () => {
    setError(null);
    const token = await getAccessToken();
    if (!token) return;
    setSavingClassKey(true);
    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'remove_class_key',
          classId: snapshot.classRecord.id,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; classStatus?: ClassAiStatus };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Could not remove shared key.');
        return;
      }
      setClassAiStatus(json.classStatus ?? { has_key: false, is_creator: isCreator, used: 0, limit: 1000, remaining: 0 });
      setMode('platform');
      onToast('Shared class API key removed.');
    } catch {
      setError('Network error removing shared key.');
    } finally {
      setSavingClassKey(false);
    }
  };

  const handleVerifyPersonalKey = async () => {
    setError(null);
    setByokVerified(false);
    if (byokKey.trim().length < 16) {
      setError('Paste a valid API key first.');
      return;
    }
    const token = await getAccessToken();
    if (!token) {
      setError('Sign in first to verify a personal API key.');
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
      const json = (await res.json()) as { ok?: boolean; error?: string; label?: string; models?: string[] };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Key verification failed.');
        return;
      }
      if (Array.isArray(json.models)) setAvailableModels(json.models);
      setByokVerified(true);
      setMode('byok');
      try {
        sessionStorage.setItem(BYOK_SESSION_KEY, byokKey.trim());
        sessionStorage.setItem(BYOK_PROVIDER_KEY, byokProvider);
        if (selectedModel.trim()) sessionStorage.setItem(BYOK_MODEL_KEY, selectedModel.trim());
      } catch {
        // ignore
      }
      onToast(`${json.label ?? byokProvider} key verified for this tab!`);
    } catch {
      setError('Could not reach key verification service.');
    } finally {
      setVerifyingKey(false);
    }
  };

  const handleClearPersonalKey = () => {
    setByokKey('');
    setByokVerified(false);
    setMode(classAiStatus?.has_key ? 'class' : 'platform');
    try {
      sessionStorage.removeItem(BYOK_SESSION_KEY);
      sessionStorage.removeItem(BYOK_PROVIDER_KEY);
      sessionStorage.removeItem(BYOK_MODEL_KEY);
    } catch {
      // ignore
    }
    onToast('Personal key cleared from this tab.');
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    clearPreviews();
    setImageClearedNotice(false);

    const sendingImage = Boolean(imageDataUrl);
    const trimmedPrompt = prompt.trim();
    if (!sendingImage && trimmedPrompt.length < 2) {
      setError('Upload a photo or write your prompt first.');
      return;
    }
    const token = await getAccessToken();
    if (!token) {
      setError('Please sign in first to use ClassBrain AI.');
      return;
    }

    const isChat = task === 'chat';
    const historyToSend = isChat
      ? chatHistory.slice(-14).map((t) => ({ role: t.role, content: t.content }))
      : undefined;

    if (isChat) {
      setChatHistory((prev) => [
        ...prev,
        { role: 'user', content: trimmedPrompt || 'Help me with this attached photo.' },
      ]);
      setPrompt('');
      window.setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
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
        signal:
          typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
            ? AbortSignal.timeout(50_000)
            : undefined,
        body: JSON.stringify({
          action: 'ask',
          task,
          mode,
          classId: snapshot.classRecord.id,
          provider: byokProvider,
          model: selectedModel.trim() || undefined,
          apiKey: mode === 'byok' ? byokKey.trim() : undefined,
          prompt: trimmedPrompt,
          history: historyToSend,
          imageDataUrl: snapshotImage || undefined,
          className: snapshot.classRecord.name,
          classContext: task === 'doubt' || task === 'chat' ? classContext : '',
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        reply?: string;
        model?: string;
        quota?: QuotaStatus;
        classQuota?: { used: number; limit: number; remaining: number; usage_date?: string; provider?: ByokProvider; model?: string | null };
        parsed?: {
          title?: string;
          transcription?: string;
          warnings?: string[];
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
      if (json.classQuota) {
        setClassAiStatus((prev) => ({
          ...(prev ?? { has_key: true, is_creator: isCreator, used: 0, limit: 1000, remaining: 1000 }),
          has_key: true,
          used: json.classQuota!.used,
          limit: json.classQuota!.limit,
          remaining: json.classQuota!.remaining,
          provider: json.classQuota!.provider ?? prev?.provider,
        }));
      }

      if (!res.ok || !json.ok) {
        setError(json.error ?? 'AI could not answer right now.');
        return;
      }

      if (json.model) setUsedModelLabel(json.model);

      // Immediately forget photo from RAM after one-time scan completes
      if (sendingImage) {
        clearTransientImage();
        setImageClearedNotice(true);
      }

      if (json.parsed?.transcription) setTranscription(String(json.parsed.transcription));
      if (Array.isArray(json.parsed?.warnings)) {
        setWarnings(json.parsed!.warnings!.map((w) => String(w).trim()).filter(Boolean));
      }

      if (task === 'parse_timetable') {
        const list = Array.isArray(json.parsed?.periods) ? json.parsed!.periods! : [];
        setParsedPeriods(list);
        setParseNote(json.parsed?.notes ?? (list.length === 0 ? 'I could not read clear timetable periods. Try cropping closer or adding timings in the prompt.' : null));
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
      } else if (task === 'chat') {
        const answer = json.reply ?? 'I am not sure how to answer that — could you rephrase it slightly?';
        setChatHistory((prev) => [...prev, { role: 'assistant', content: answer, model: json.model ?? null }]);
        window.setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
      } else {
        setReply(json.reply ?? 'I do not know — please try rephrasing.');
      }
    } catch {
      setError('Network error reaching ClassBrain AI.');
    } finally {
      setBusy(false);
    }
  };

  const updatePeriod = (idx: number, patch: Partial<ParsedPeriod>) => {
    setParsedPeriods((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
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

  // Using the class's shared key works for ANY member (no Google gate needed!).
  // Only Platform Free Groq requires Google Sign-In.
  const needsGoogle = !loadingStatus && mode === 'platform' && !classAiStatus?.has_key && (!quota?.authenticated || !quota?.is_google);

  const taskTabs: Array<{ id: AiTask; label: string; icon: typeof Sparkles }> = [
    { id: 'chat', label: 'AI Chat', icon: MessageCircle },
    { id: 'doubt', label: 'Ask Doubt', icon: MessageSquareText },
    { id: 'parse_timetable', label: 'Timetable', icon: Table2 },
    { id: 'parse_datesheet', label: 'Datesheet', icon: CalendarPlus },
    { id: 'parse_syllabus', label: 'Syllabus', icon: BookOpen },
    { id: 'parse_notices', label: 'Circular / HW', icon: FileText },
  ];

  return (
    <ModalSheet open={open} title="ClassBrain AI Helper" onClose={onClose} maxWidthClass="max-w-2xl">
      <div className="space-y-4">
        {/* Status bar: shows shared class key (1000/day) OR free Groq OR personal tab key */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs"
          style={{ background: 'var(--cp-surface-alt)', borderColor: 'var(--cp-border)' }}
        >
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--cp-copper-strong)' }} />
            {mode === 'class' && classAiStatus?.has_key
              ? `Class Key (${PROVIDER_LABELS[classAiStatus.provider ?? 'groq']}) · ${classAiStatus.remaining} / ${classAiStatus.limit} left today`
              : mode === 'byok' && byokVerified
                ? `Personal Tab Key (${PROVIDER_LABELS[byokProvider]})`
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
            <KeyRound className="h-3.5 w-3.5" />
            {showKeyBox ? 'Hide API Setup' : classAiStatus?.has_key ? 'Class API Key' : 'Set Class API Key'}
          </button>
        </div>

        {/* Google Login Gate — only when NOT using a shared class key */}
        {needsGoogle && (
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 text-xs"
            style={{ background: 'var(--cp-gold-soft)', borderColor: 'color-mix(in srgb, var(--cp-gold) 45%, var(--cp-border))' }}
          >
            <div className="max-w-xs space-y-0.5">
              <strong className="block">Sign in with Google for Free AI</strong>
              <span style={{ color: 'var(--cp-muted)' }}>
                Protects free daily usage. If your class host sets a shared Groq key (1000/day), every member can use it without Google login.
              </span>
            </div>
            <button type="button" onClick={() => void handleGoogleLogin()} className="cp-btn cp-btn-primary min-h-[38px] px-4 text-xs">
              Google Sign-In
            </button>
          </div>
        )}

        {/* Persistent Class-Wide API Key + Free Model Picker Box */}
        {showKeyBox && (
          <div className="space-y-3 rounded-2xl border p-3.5 text-xs" style={{ background: 'var(--cp-surface)', borderColor: 'var(--cp-border-strong)' }}>
            {/* Mode switcher when class key exists */}
            {classAiStatus?.has_key && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl p-2.5" style={{ background: 'var(--cp-success-soft)', color: 'var(--cp-success)' }}>
                <span>
                  <strong>Shared class key active</strong> ({PROVIDER_LABELS[classAiStatus.provider ?? 'groq']} · {classAiStatus.remaining}/{classAiStatus.limit} left today · available to all members permanently)
                </span>
                {isCreator && !isShowcase && (
                  <button
                    type="button"
                    disabled={savingClassKey}
                    onClick={() => void handleRemoveClassKey()}
                    className="font-bold underline"
                    style={{ color: 'var(--cp-danger)' }}
                  >
                    Remove key
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-1">
              <strong className="text-xs">
                {isCreator && !isShowcase ? 'Save API key for ENTIRE class (all members, all time)' : 'Optional personal API key (this tab only)'}
              </strong>
              <span style={{ color: 'var(--cp-muted)' }}>Encrypted AES-256-GCM on server</span>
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
                <option value="groq">Groq (1000/day default)</option>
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
                placeholder="Paste API key (e.g. gsk_...)"
                className="cp-input text-xs sm:col-span-2"
                autoComplete="off"
              />
            </div>

            {isCreator && !isShowcase && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--cp-muted)' }}>
                    Daily limit for this class (default 1000/day)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={dailyLimitInput}
                    onChange={(e) => setDailyLimitInput(e.target.value)}
                    className="cp-input text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--cp-muted)' }}>
                    Default model (optional — blank = auto)
                  </label>
                  <input
                    type="text"
                    value={selectedModel}
                    onChange={(e) => setSelectedModel(e.target.value)}
                    placeholder="Any model ID or leave blank"
                    className="cp-input text-xs"
                    autoComplete="off"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {isCreator && !isShowcase && !readOnly && (
                <button
                  type="button"
                  disabled={savingClassKey || byokKey.trim().length < 16}
                  onClick={() => void handleSaveClassKey()}
                  className="cp-btn cp-btn-primary min-h-[36px] px-3.5 text-xs"
                >
                  {savingClassKey ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                  Verify &amp; Save for Class
                </button>
              )}
              <button
                type="button"
                disabled={verifyingKey || byokKey.trim().length < 16}
                onClick={() => void handleVerifyPersonalKey()}
                className="cp-btn cp-btn-secondary min-h-[36px] px-3 text-xs"
              >
                {verifyingKey ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                Use for this tab only
              </button>
              {byokVerified && (
                <button type="button" onClick={handleClearPersonalKey} className="text-xs font-semibold underline" style={{ color: 'var(--cp-muted)' }}>
                  Clear tab key
                </button>
              )}
            </div>
          </div>
        )}

        {/* Model selector — NO model limit on either Free API or Class API! */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            list="cp-ai-models"
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            placeholder="Model: Auto (pick or type ANY model ID)"
            className="cp-input min-w-[200px] flex-1 text-xs"
            aria-label="Choose or type any AI model"
          />
          <datalist id="cp-ai-models">
            {availableModels.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <button
            type="button"
            disabled={loadingModels || (needsGoogle && !byokKey.trim())}
            onClick={() => void handleLoadModels()}
            className="cp-btn cp-btn-secondary min-h-[38px] shrink-0 px-3 text-xs"
          >
            {loadingModels ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Load models
          </button>
        </div>

        {/* 5-task selector */}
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

        {/* One-time ephemeral photo input (high-res up to 2048px for sharp timetable text!) */}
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
                    {formatBytes(imageMeta.approxBytes)} · {imageMeta.width}×{imageMeta.height} HD · RAM only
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
                    ? 'Preparing HD photo in memory...'
                    : task === 'doubt'
                      ? 'Attach question photo (optional)'
                      : 'Upload photo (HD crop gives best accuracy)'}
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
            <span>
              Photo sent once &amp; cleared from memory{usedModelLabel ? ` (${usedModelLabel})` : ''} — nothing saved to database.
            </span>
          </div>
        )}

        {/* Multi-turn Normal AI Chat thread */}
        {task === 'chat' && (
          <div className="space-y-2.5 rounded-2xl border p-3.5" style={{ background: 'var(--cp-surface-alt)', borderColor: 'var(--cp-border)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold" style={{ color: 'var(--cp-copper-strong)' }}>
                Normal AI Chat · Ask any regular question
              </span>
              {chatHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => setChatHistory([])}
                  className="inline-flex items-center gap-1 font-semibold underline"
                  style={{ color: 'var(--cp-muted)' }}
                >
                  <RotateCcw className="h-3 w-3" /> New chat
                </button>
              )}
            </div>

            {chatHistory.length === 0 ? (
              <div className="space-y-2 py-2">
                <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
                  Ask anything — concepts, homework help, exam anxiety tips, coding, or study planning. Pick a starter or write below:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {CHAT_STARTERS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setPrompt(s)}
                      className="rounded-full border px-2.5 py-1 text-[11px] font-medium transition hover:opacity-85"
                      style={{ background: 'var(--cp-surface)', borderColor: 'var(--cp-border)' }}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {chatHistory.map((turn, idx) => (
                  <div
                    key={idx}
                    className={`rounded-2xl border p-3 text-xs leading-relaxed ${turn.role === 'user' ? 'ml-6' : 'mr-4'}`}
                    style={{
                      background: turn.role === 'user' ? 'var(--cp-grad-soft)' : 'var(--cp-surface)',
                      borderColor: turn.role === 'user' ? 'var(--cp-copper)' : 'var(--cp-border)',
                    }}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider" style={{ color: turn.role === 'user' ? 'var(--cp-copper-strong)' : 'var(--cp-muted)' }}>
                      <span>{turn.role === 'user' ? 'You' : `ClassBrain${turn.model ? ` · ${turn.model}` : ''}`}</span>
                      {turn.role === 'assistant' && (
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(turn.content).then(() => onToast('Copied AI reply!'));
                          }}
                          className="inline-flex items-center gap-0.5 normal-case hover:opacity-80"
                        >
                          <Copy className="h-3 w-3" /> Copy
                        </button>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap text-[13px]">{turn.content}</p>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
            )}
          </div>
        )}

        {/* Prominent PROMPT BOX (explain exactly what to read & add!) */}
        <form onSubmit={(e) => void handleAsk(e)} className="space-y-2.5">
          <div className="space-y-1">
            <label htmlFor="cp-ai-prompt" className="block text-xs font-bold">
              Prompt — Tell AI exactly what to read &amp; add
            </label>
            <textarea
              id="cp-ai-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={task === 'chat' ? 3 : 4}
              maxLength={4000}
              className="cp-input min-h-[84px] w-full text-sm"
              placeholder={PROMPT_PLACEHOLDERS[task]}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px]" style={{ color: 'var(--cp-muted)' }}>
              {task === 'chat'
                ? 'Kind, clear & judgment-free. History stays in this tab only.'
                : 'Zero guessing: blank or blurry cells are skipped & flagged for review.'}
            </span>
            <button
              type="submit"
              disabled={busy || preparingImg || needsGoogle}
              className="cp-btn cp-btn-primary min-h-[40px] px-5 text-xs"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {busy
                ? imageDataUrl
                  ? 'Reading & discarding photo...'
                  : 'Thinking...'
                : task === 'chat'
                  ? 'Send Message'
                  : task === 'doubt'
                    ? 'Send Prompt'
                    : imageDataUrl
                      ? 'Scan Photo with Prompt'
                      : 'Run Prompt'}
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

        {/* Anti-hallucination warnings */}
        {warnings.length > 0 && (
          <div
            className="space-y-1 rounded-2xl border p-3 text-xs"
            style={{ background: 'var(--cp-gold-soft)', borderColor: 'color-mix(in srgb, var(--cp-gold) 45%, var(--cp-border))' }}
          >
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--cp-gold)' }} />
              <span>Please double-check these items</span>
            </div>
            <ul className="list-disc space-y-0.5 pl-5" style={{ color: 'var(--cp-ink)' }}>
              {warnings.map((w, i) => (
                <li key={`${w}-${i}`}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Expandable raw transcription check */}
        {transcription && (
          <div className="rounded-2xl border text-xs" style={{ background: 'var(--cp-surface)', borderColor: 'var(--cp-border)' }}>
            <button
              type="button"
              onClick={() => setShowTranscription((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-left font-bold"
            >
              <span>What AI literally read (check accuracy)</span>
              {showTranscription ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {showTranscription && (
              <pre
                className="max-h-40 overflow-y-auto whitespace-pre-wrap border-t px-3.5 py-2.5 font-mono text-[11px]"
                style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}
              >
                {transcription}
              </pre>
            )}
          </div>
        )}

        {/* Doubt answer */}
        {reply && (
          <div className="space-y-1.5 rounded-2xl border p-4 text-sm leading-relaxed" style={{ background: 'var(--cp-surface-alt)', borderColor: 'var(--cp-border)' }}>
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--cp-copper-strong)' }}>
              <span>ClassBrain Reply</span>
              {usedModelLabel && <span className="font-mono normal-case" style={{ color: 'var(--cp-muted)' }}>{usedModelLabel}</span>}
            </div>
            <p className="whitespace-pre-wrap">{reply}</p>
          </div>
        )}

        {/* INLINE-EDITABLE Timetable preview */}
        {(parsedPeriods.length > 0 || (task === 'parse_timetable' && parseNote)) && (
          <div className="space-y-2.5 rounded-2xl border p-3.5 text-xs" style={{ background: 'var(--cp-surface-alt)', borderColor: 'var(--cp-border)' }}>
            {parseNote && <p style={{ color: 'var(--cp-muted)' }}>{parseNote}</p>}
            {parsedPeriods.length > 0 && (
              <>
                <p className="text-[11px] font-semibold" style={{ color: 'var(--cp-muted)' }}>
                  Review &amp; edit any cell below before applying to your timetable:
                </p>
                <div className="max-h-64 space-y-2 overflow-y-auto pr-0.5">
                  {parsedPeriods.map((p, i) => (
                    <div
                      key={i}
                      className="grid grid-cols-1 gap-1.5 rounded-xl p-2.5 sm:grid-cols-12 sm:items-center"
                      style={{ background: 'var(--cp-surface)' }}
                    >
                      <select
                        value={p.weekday}
                        onChange={(e) => updatePeriod(i, { weekday: Number(e.target.value) })}
                        className="cp-input py-1.5 text-xs sm:col-span-2"
                        aria-label="Day"
                      >
                        {WEEKDAY_NAMES.map((dName, wd) => (
                          <option key={wd} value={wd}>{dName}</option>
                        ))}
                      </select>
                      <input
                        type="time"
                        value={p.start_time ?? ''}
                        onChange={(e) => updatePeriod(i, { start_time: e.target.value || null })}
                        className="cp-input py-1.5 text-xs sm:col-span-2"
                        aria-label="Start time"
                      />
                      <input
                        type="time"
                        value={p.end_time ?? ''}
                        onChange={(e) => updatePeriod(i, { end_time: e.target.value || null })}
                        className="cp-input py-1.5 text-xs sm:col-span-2"
                        aria-label="End time"
                      />
                      <input
                        type="text"
                        value={p.subject}
                        onChange={(e) => updatePeriod(i, { subject: e.target.value })}
                        placeholder="Subject"
                        className="cp-input py-1.5 text-xs font-semibold sm:col-span-3"
                        aria-label="Subject"
                      />
                      <input
                        type="text"
                        value={p.room ?? ''}
                        onChange={(e) => updatePeriod(i, { room: e.target.value })}
                        placeholder="Room"
                        className="cp-input py-1.5 text-xs sm:col-span-2"
                        aria-label="Room"
                      />
                      <button
                        type="button"
                        onClick={() => setParsedPeriods((prev) => prev.filter((_, idx) => idx !== i))}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg sm:col-span-1"
                        style={{ color: 'var(--cp-danger)' }}
                        aria-label="Remove period"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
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
