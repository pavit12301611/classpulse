import { AlertCircle, CalendarPlus, CheckCircle2, KeyRound, Loader2, Sparkles, Table2, MessageSquareText } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { signInWithOAuthProvider } from '../../lib/auth';
import { getSupabase } from '../../lib/supabase';
import { getIstDateString, getTrustedNowMs, type ServerClock } from '../../lib/time';
import type { ClassSnapshot } from '../../types';
import { ModalSheet } from '../Sheets';

type AiTask = 'doubt' | 'parse_timetable' | 'parse_datesheet';
type AiMode = 'platform' | 'byok';
type ByokProvider = 'groq' | 'openai' | 'gemini';

interface QuotaStatus {
  authenticated: boolean;
  is_google: boolean;
  used: number;
  limit: number;
  remaining: number;
}

interface ParsedPeriod {
  weekday: number;
  slot?: number;
  subject: string;
  start_time: string | null;
  end_time: string | null;
  room?: string | null;
}

interface ParsedExam {
  title: string;
  subject: string;
  due_on: string;
  kind?: 'exam' | 'homework';
  notes?: string;
}

const WEEKDAY_NAMES = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const BYOK_SESSION_KEY = 'cp.session.byokKey';
const BYOK_PROVIDER_KEY = 'cp.session.byokProvider';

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

export default function ClassBrainModal({
  open,
  onClose,
  snapshot,
  clock,
  userId,
  canEdit,
  readOnly,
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
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [task, setTask] = useState<AiTask>('doubt');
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
  const [byokVerified, setByokVerified] = useState(false);
  const [verifyingKey, setVerifyingKey] = useState(false);

  const [quota, setQuota] = useState<QuotaStatus | null>(null);
  const [loadingQuota, setLoadingQuota] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState<string | null>(null);
  const [parsedPeriods, setParsedPeriods] = useState<ParsedPeriod[]>([]);
  const [parsedExams, setParsedExams] = useState<ParsedExam[]>([]);
  const [parseNote, setParseNote] = useState<string | null>(null);

  const todayIst = getIstDateString(getTrustedNowMs(clock));
  const classContext = useMemo(() => buildClassContext(snapshot, todayIst), [snapshot, todayIst]);
  const isShowcase = Boolean(snapshot.classRecord.is_showcase);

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
      setError(null);
      void fetchQuota();
    }
  }, [open, fetchQuota]);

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
    setByokVerified(false);
    setMode('platform');
    try {
      sessionStorage.removeItem(BYOK_SESSION_KEY);
      sessionStorage.removeItem(BYOK_PROVIDER_KEY);
    } catch {
      // ignore
    }
    onToast('Host API key cleared from this tab.');
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setReply(null);
    setParsedPeriods([]);
    setParsedExams([]);
    setParseNote(null);

    if (prompt.trim().length < 2) {
      setError('Write a question or paste your timetable/datesheet first.');
      return;
    }
    const token = await getAccessToken();
    if (!token) {
      setError('Please sign in with Google to use ClassBrain AI.');
      return;
    }

    setBusy(true);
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
          apiKey: mode === 'byok' ? byokKey.trim() : undefined,
          prompt: prompt.trim(),
          className: snapshot.classRecord.name,
          classContext: task === 'doubt' ? classContext : '',
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        reply?: string;
        quota?: QuotaStatus;
        parsed?: { periods?: ParsedPeriod[]; exams?: ParsedExam[]; notes?: string } | null;
      };
      if (json.quota) setQuota((prev) => ({ ...(prev ?? { authenticated: true, is_google: true, used: 0, limit: 20, remaining: 20 }), ...json.quota }));

      if (!res.ok || !json.ok) {
        setError(json.error ?? 'AI could not answer right now.');
        return;
      }

      if (task === 'parse_timetable') {
        const list = Array.isArray(json.parsed?.periods) ? json.parsed!.periods! : [];
        setParsedPeriods(list);
        setParseNote(json.parsed?.notes ?? (list.length === 0 ? 'I could not find clear timetable periods in that text.' : null));
      } else if (task === 'parse_datesheet') {
        const list = Array.isArray(json.parsed?.exams) ? json.parsed!.exams! : [];
        setParsedExams(list);
        setParseNote(json.parsed?.notes ?? (list.length === 0 ? 'I could not find clear exam dates in that text.' : null));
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
      onToast('Join or create your own class as host/editor to save timetable changes.');
      return;
    }
    const sb = getSupabase();
    if (!sb) return;
    setApplying(true);
    try {
      const rows = parsedPeriods
        .filter((p) => p.weekday >= 1 && p.weekday <= 6 && p.subject?.trim())
        .map((p, idx) => {
          const start = p.start_time && /^\d{1,2}:\d{2}$/.test(p.start_time) ? p.start_time.padStart(5, '0') : `${String(8 + (idx % 6)).padStart(2, '0')}:00`;
          const end = p.end_time && /^\d{1,2}:\d{2}$/.test(p.end_time) ? p.end_time.padStart(5, '0') : `${String(9 + (idx % 6)).padStart(2, '0')}:00`;
          return {
            class_id: snapshot.classRecord.id,
            weekday: p.weekday,
            start_time: start,
            end_time: end,
            subject: p.subject.trim().slice(0, 60),
            room: p.room ? p.room.trim().slice(0, 30) : null,
            edited_by: userId,
          };
        });
      if (rows.length === 0) {
        setError('No valid timetable rows to apply.');
        return;
      }
      const { error: insErr } = await sb.from('timetable_periods').insert(rows);
      if (insErr) {
        setError(insErr.message);
        return;
      }
      setParsedPeriods([]);
      setPrompt('');
      await onRefresh();
      onToast(`Added ${rows.length} period(s) to ${snapshot.classRecord.name}!`);
    } finally {
      setApplying(false);
    }
  };

  const applyDatesheet = async () => {
    if (!canEdit || readOnly || isShowcase || !userId) {
      onToast('Join or create your own class as host/editor to add exams to the radar.');
      return;
    }
    const sb = getSupabase();
    if (!sb) return;
    setApplying(true);
    try {
      const rows = parsedExams
        .filter((ex) => ex.title?.trim() && /^\d{4}-\d{2}-\d{2}$/.test(ex.due_on))
        .map((ex) => ({
          class_id: snapshot.classRecord.id,
          created_by: userId,
          subject: (ex.subject || 'Exam').trim().slice(0, 60),
          title: ex.title.trim().slice(0, 120),
          details: ex.notes?.trim() ? ex.notes.trim().slice(0, 300) : ex.kind === 'exam' ? 'Imported from datesheet' : '',
          due_at: `${ex.due_on}T09:00:00+05:30`,
        }));
      if (rows.length === 0) {
        setError('No valid exam dates to add.');
        return;
      }
      const { error: insErr } = await sb.from('assignments').insert(rows);
      if (insErr) {
        setError(insErr.message);
        return;
      }
      setParsedExams([]);
      setPrompt('');
      await onRefresh();
      onToast(`Added ${rows.length} exam/deadline(s) to Radar!`);
    } finally {
      setApplying(false);
    }
  };

  const needsGoogle = !loadingQuota && (!quota?.authenticated || !quota?.is_google);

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
              ? `Host Key (${byokProvider.toUpperCase()})`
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
            <div className="flex items-center justify-between">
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

        {/* Simple 3-chip task picker */}
        <div className="grid grid-cols-3 gap-2">
          {([
            { id: 'doubt', label: 'Ask Doubt', icon: MessageSquareText },
            { id: 'parse_timetable', label: 'Timetable', icon: Table2 },
            { id: 'parse_datesheet', label: 'Datesheet', icon: CalendarPlus },
          ] as const).map((item) => {
            const Icon = item.icon;
            const active = task === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTask(item.id);
                  setError(null);
                  setReply(null);
                  setParsedPeriods([]);
                  setParsedExams([]);
                  setParseNote(null);
                }}
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-2xl border px-2 text-xs font-bold transition"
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

        {/* Input form */}
        <form onSubmit={(e) => void handleAsk(e)} className="space-y-2.5">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={task === 'doubt' ? 3 : 4}
            maxLength={4000}
            className="cp-input w-full text-sm"
            placeholder={
              task === 'doubt'
                ? 'Ask a subject doubt or check class info (e.g. "When is Physics lab?" or "Explain Ohm’s Law simply")...'
                : task === 'parse_timetable'
                  ? 'Paste your messy WhatsApp timetable here (e.g. "Mon 8:00-8:45 Maths, 8:45-9:30 Physics Lab...")'
                  : 'Paste your exam datesheet here (e.g. "24 Dec Physics Unit Test, 27 Dec Maths Ch 1–4...")'
            }
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px]" style={{ color: 'var(--cp-muted)' }}>
              Optional helper — AI confesses honestly if it doesn&apos;t know.
            </span>
            <button
              type="submit"
              disabled={busy || needsGoogle}
              className="cp-btn cp-btn-primary min-h-[40px] px-5 text-xs"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {busy ? 'Thinking...' : task === 'doubt' ? 'Ask ClassBrain' : 'Parse Preview'}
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
                <div className="max-h-48 space-y-1.5 overflow-y-auto">
                  {parsedPeriods.map((p, i) => (
                    <div key={`${p.weekday}-${p.subject}-${i}`} className="flex items-center justify-between rounded-xl px-3 py-2" style={{ background: 'var(--cp-surface)' }}>
                      <span>
                        <strong>{WEEKDAY_NAMES[p.weekday] ?? `Day ${p.weekday}`}</strong> · {p.subject}
                        {p.room ? ` (${p.room})` : ''}
                      </span>
                      <span className="font-mono text-[11px]" style={{ color: 'var(--cp-muted)' }}>
                        {p.start_time ?? '--:--'}–{p.end_time ?? '--:--'}
                      </span>
                    </div>
                  ))}
                </div>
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
                <div className="max-h-48 space-y-1.5 overflow-y-auto">
                  {parsedExams.map((ex, i) => (
                    <div key={`${ex.due_on}-${ex.title}-${i}`} className="flex items-center justify-between rounded-xl px-3 py-2" style={{ background: 'var(--cp-surface)' }}>
                      <span>
                        <strong>{ex.title}</strong> · {ex.subject}
                      </span>
                      <span className="font-mono text-[11px]" style={{ color: 'var(--cp-copper-strong)' }}>
                        {ex.due_on}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button type="button" onClick={() => setParsedExams([])} className="cp-btn cp-btn-secondary min-h-[36px] px-3 text-xs">
                    Discard
                  </button>
                  <button
                    type="button"
                    disabled={applying || !canEdit || readOnly || isShowcase}
                    onClick={() => void applyDatesheet()}
                    className="cp-btn cp-btn-primary min-h-[36px] px-4 text-xs"
                  >
                    {applying ? 'Adding...' : `Add ${parsedExams.length} to Radar`}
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
