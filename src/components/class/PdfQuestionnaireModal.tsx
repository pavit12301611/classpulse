import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  HelpCircle,
  Loader2,
  Printer,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createManualQuiz } from '../../lib/api';
import { extractTextFromStudyFile, type ExtractedDocument } from '../../lib/pdfExtract';
import {
  countByType,
  formatQuestionnaireAsText,
  generateOfflineQuestionnaire,
  normalizeAiQuestionnaire,
  type DifficultyChoice,
  type Questionnaire,
  type QuestionnaireItem,
  type QuestionType,
} from '../../lib/questionnaire';
import { getSupabase } from '../../lib/supabase';
import type { ClassSnapshot } from '../../types';
import { ModalSheet } from '../Sheets';

type GenMode = 'auto' | 'offline' | 'ai';

const SAMPLE_TEXT = `Electricity — Class 10 Quick Notes
Ohm's Law: States that the current flowing through a conductor is directly proportional to the potential difference across its ends at constant temperature, V = I × R.
Resistance: The property of a conductor to oppose the flow of electric charge. Its SI unit is ohm (Ω).
Series circuit: Total resistance equals the sum of individual resistances, R_eq = R1 + R2 + R3, and the current stays the same across each resistor.
Parallel circuit: Reciprocal of equivalent resistance equals the sum of reciprocals, 1/R_eq = 1/R1 + 1/R2, and voltage remains the same across every branch.
In a series circuit, adding more resistors increases the total resistance.
In a parallel circuit, adding more branches decreases the total resistance.
Electric Power: The rate at which electrical energy is consumed or dissipated in a circuit, P = V × I = I²R = V²/R. Its SI unit is watt (W).
Commercial unit of energy: 1 kilowatt-hour (kWh) equals 3.6 × 10^6 Joules.
Joule's Law of Heating: Heat produced in a resistor is H = I²Rt, directly proportional to the square of current, resistance, and time.`;

const TYPE_META: Record<QuestionType, { label: string; short: string }> = {
  mcq: { label: 'MCQ', short: 'MCQ' },
  blank: { label: 'Fill Blank', short: 'Blank' },
  true_false: { label: 'True / False', short: 'T/F' },
  short: { label: 'Short Answer', short: 'Short' },
};

const BYOK_SESSION_KEY = 'cp.session.byokKey';
const BYOK_PROVIDER_KEY = 'cp.session.byokProvider';
const BYOK_MODEL_KEY = 'cp.session.byokModel';

export function PdfQuestionnaireModal({
  open,
  onClose,
  snapshot,
  userId,
  readOnly,
  onRefresh,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  snapshot: ClassSnapshot;
  userId: string | null;
  readOnly: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState('');
  const [studyText, setStudyText] = useState('');
  const [docMeta, setDocMeta] = useState<ExtractedDocument | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState('');
  const [fromPage, setFromPage] = useState('1');
  const [toPage, setToPage] = useState('10');

  const [genMode, setGenMode] = useState<GenMode>('auto');
  const [count, setCount] = useState(10);
  const [difficulty, setDifficulty] = useState<DifficultyChoice>('mixed');
  const [types, setTypes] = useState<QuestionType[]>(['mcq', 'blank', 'true_false', 'short']);

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [questionnaire, setQuestionnaire] = useState<Questionnaire | null>(null);
  const [view, setView] = useState<'practice' | 'paper'>('practice');
  const [showAnswers, setShowAnswers] = useState(false);
  const [savingQuiz, setSavingQuiz] = useState(false);

  // Practice state
  const [selectedOpts, setSelectedOpts] = useState<Record<string, number>>({});
  const [blankDrafts, setBlankDrafts] = useState<Record<string, string>>({});
  const [blankChecked, setBlankChecked] = useState<Record<string, boolean>>({});
  const [shortRevealed, setShortRevealed] = useState<Record<string, boolean>>({});
  const [shortGrade, setShortGrade] = useState<Record<string, 'got' | 'review'>>({});
  const [hintsOpen, setHintsOpen] = useState<Record<string, boolean>>({});
  const [onlyMissedIds, setOnlyMissedIds] = useState<string[] | null>(null);

  // Detect class AI key presence softly when opened
  const [hasClassKey, setHasClassKey] = useState(false);
  useEffect(() => {
    if (!open || snapshot.classRecord.is_showcase) return;
    const sb = getSupabase();
    if (!sb || !userId) return;
    void sb.rpc('get_class_ai_status', { p_class_id: snapshot.classRecord.id }).then(({ data }) => {
      setHasClassKey(Boolean(data?.has_key));
    });
  }, [open, snapshot.classRecord.id, snapshot.classRecord.is_showcase, userId]);

  const wordCount = useMemo(() => (studyText.trim() ? studyText.trim().split(/\s+/).length : 0), [studyText]);

  const toggleType = (t: QuestionType) => {
    setTypes((prev) => {
      if (prev.includes(t)) {
        return prev.length > 1 ? prev.filter((x) => x !== t) : prev;
      }
      return [...prev, t];
    });
  };

  const resetPractice = () => {
    setSelectedOpts({});
    setBlankDrafts({});
    setBlankChecked({});
    setShortRevealed({});
    setShortGrade({});
    setHintsOpen({});
    setOnlyMissedIds(null);
  };

  const handleFilePick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setExtracting(true);
    setExtractProgress('Preparing file locally…');
    try {
      const from = Math.max(1, Number(fromPage) || 1);
      const to = Math.max(from, Number(toPage) || from + 9);
      const extracted = await extractTextFromStudyFile(file, {
        fromPage: from,
        toPage: to,
        onProgress: (lbl) => setExtractProgress(lbl),
      });
      setDocMeta(extracted);
      setStudyText(extracted.text);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.(pdf|txt|md)$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 60));
      }
      if (extracted.looksScanned) {
        setError('This PDF looks like scanned images with little selectable text. Paste chapter text or use ClassBrain AI Photo Scan instead.');
      } else {
        onToast(`Read ${extracted.wordCount.toLocaleString()} words locally (file discarded from memory).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read file.');
    } finally {
      setExtracting(false);
      setExtractProgress('');
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const tryGenerateWithAi = async (textForAi: string): Promise<Questionnaire | null> => {
    const sb = getSupabase();
    if (!sb) throw new Error('Sign in to use AI mode, or pick Offline (No API).');
    const { data: sessionData } = await sb.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) throw new Error('Sign in first to use AI mode, or pick Offline (No API).');

    const sessionByok = (() => {
      try {
        return window.sessionStorage.getItem(BYOK_SESSION_KEY) || '';
      } catch {
        return '';
      }
    })();
    const sessionProvider = (() => {
      try {
        const p = window.sessionStorage.getItem(BYOK_PROVIDER_KEY);
        return p === 'openai' || p === 'gemini' || p === 'groq' ? p : 'groq';
      } catch {
        return 'groq';
      }
    })();
    const sessionModel = (() => {
      try {
        return window.sessionStorage.getItem(BYOK_MODEL_KEY) || '';
      } catch {
        return '';
      }
    })();

    const mode = hasClassKey ? 'class' : sessionByok ? 'byok' : 'platform';
    const typeList = types.map((t) => TYPE_META[t].label).join(', ');
    const instruction = [
      `Create exactly ${count} balanced student questions (${typeList}).`,
      `Difficulty: ${difficulty}.`,
      title.trim() ? `Suggested title: ${title.trim()}.` : '',
      '--- STUDY TEXT ---',
      textForAi.slice(0, 14500),
    ]
      .filter(Boolean)
      .join('\n');

    const signal =
      typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(50_000)
        : undefined;
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      signal,
      body: JSON.stringify({
        action: 'ask',
        task: 'generate_questionnaire',
        mode,
        classId: snapshot.classRecord.id,
        className: snapshot.classRecord.name,
        provider: sessionProvider,
        apiKey: mode === 'byok' ? sessionByok : undefined,
        model: sessionModel || undefined,
        prompt: instruction,
      }),
    });

    const json = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      parsed?: unknown;
      model?: string | null;
    } | null;

    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || `AI request failed (HTTP ${res.status}).`);
    }
    const normalized = normalizeAiQuestionnaire(json.parsed, json.model ?? null, title.trim() || 'Study Questionnaire');
    if (!normalized) {
      throw new Error('AI returned an unreadable questionnaire format.');
    }
    return normalized;
  };

  const handleGenerate = async () => {
    setError(null);
    const cleaned = studyText.trim();
    if (cleaned.length < 30) {
      setError('Upload a PDF or paste at least a short paragraph of notes first.');
      return;
    }

    setGenerating(true);
    resetPractice();
    try {
      const canTryAi = genMode === 'ai' || (genMode === 'auto' && navigator.onLine && Boolean(userId) && !snapshot.classRecord.is_showcase);
      if (canTryAi) {
        try {
          const aiQ = await tryGenerateWithAi(cleaned);
          if (aiQ) {
            setQuestionnaire(aiQ);
            setView('practice');
            onToast(`AI crafted ${aiQ.questions.length} grounded questions!`);
            return;
          }
        } catch (aiErr) {
          if (genMode === 'ai') {
            setError(aiErr instanceof Error ? aiErr.message : 'AI mode unavailable right now.');
            return;
          }
          // In Auto mode, gracefully switch to instant offline engine!
          const offlineFallback = generateOfflineQuestionnaire(cleaned, { title, count, difficulty, types });
          offlineFallback.warnings.unshift('Used instant Offline mode automatically (AI key unavailable or quota reached).');
          setQuestionnaire(offlineFallback);
          setView('practice');
          onToast(`Built ${offlineFallback.questions.length} questions offline (instant & free)!`);
          return;
        }
      }

      const offlineQ = generateOfflineQuestionnaire(cleaned, { title, count, difficulty, types });
      setQuestionnaire(offlineQ);
      setView('practice');
      if (offlineQ.questions.length > 0) {
        onToast(`Built ${offlineQ.questions.length} questions offline (₹0, zero API)!`);
      }
    } finally {
      setGenerating(false);
    }
  };

  const visibleQuestions = useMemo(() => {
    if (!questionnaire) return [];
    if (!onlyMissedIds) return questionnaire.questions;
    return questionnaire.questions.filter((q) => onlyMissedIds.includes(q.id));
  }, [questionnaire, onlyMissedIds]);

  const isBlankCorrect = (item: QuestionnaireItem, val: string): boolean => {
    const a = val.trim().toLowerCase().replace(/\s+/g, ' ');
    const b = item.answer.trim().toLowerCase().replace(/\s+/g, ' ');
    return Boolean(a) && (a === b || (b.length >= 4 && b.includes(a) && a.length >= Math.max(4, Math.floor(b.length * 0.7))));
  };

  const scoreSummary = useMemo(() => {
    if (!questionnaire) return { answered: 0, correct: 0, total: 0, missedIds: [] as string[] };
    let answered = 0;
    let correct = 0;
    const missedIds: string[] = [];

    for (const q of questionnaire.questions) {
      if (q.type === 'mcq' || q.type === 'true_false') {
        const picked = selectedOpts[q.id];
        if (picked !== undefined) {
          answered += 1;
          if (picked === q.correctIdx) correct += 1;
          else missedIds.push(q.id);
        }
      } else if (q.type === 'blank') {
        if (blankChecked[q.id]) {
          answered += 1;
          if (isBlankCorrect(q, blankDrafts[q.id] ?? '')) correct += 1;
          else missedIds.push(q.id);
        }
      } else {
        const g = shortGrade[q.id];
        if (g) {
          answered += 1;
          if (g === 'got') correct += 1;
          else missedIds.push(q.id);
        }
      }
    }
    return { answered, correct, total: questionnaire.questions.length, missedIds };
  }, [questionnaire, selectedOpts, blankChecked, blankDrafts, shortGrade]);

  const handleCopyPaper = async () => {
    if (!questionnaire) return;
    const text = formatQuestionnaireAsText(questionnaire, showAnswers);
    try {
      await navigator.clipboard.writeText(text);
      onToast(showAnswers ? 'Copied questionnaire + answer key!' : 'Copied blank question paper!');
    } catch {
      onToast('Could not copy automatically.');
    }
  };

  const handleDownloadTxt = () => {
    if (!questionnaire) return;
    const text = formatQuestionnaireAsText(questionnaire, showAnswers);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(questionnaire.title || 'questionnaire').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 40)}.txt`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast('Downloaded questionnaire (.txt)!');
  };

  const handlePrintPaper = () => {
    if (!questionnaire) return;
    setView('paper');
    window.setTimeout(() => window.print(), 120);
  };

  const handleSaveToClassQuizzes = async () => {
    if (!questionnaire || !userId || readOnly) return;
    const savable = questionnaire.questions.filter(
      (q) => (q.type === 'mcq' || q.type === 'true_false') && q.options.length >= 2 && q.correctIdx !== null,
    );
    if (savable.length === 0) {
      onToast('Enable MCQ or True/False questions to save directly to Class Quizzes.');
      return;
    }
    setSavingQuiz(true);
    try {
      await createManualQuiz({
        classId: snapshot.classRecord.id,
        userId,
        title: questionnaire.title,
        sourceExcerpt: questionnaire.generatedBy === 'ai' ? `AI (${questionnaire.model || 'custom'}) from study text` : 'Offline PDF Questionnaire Studio',
        questions: savable.map((q) => ({
          prompt: q.prompt,
          options: q.options,
          correctIdx: q.correctIdx ?? 0,
        })),
      });
      await onRefresh();
      onToast(`Saved "${questionnaire.title}" (${savable.length} questions) to Class Quizzes!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save quiz.');
    } finally {
      setSavingQuiz(false);
    }
  };

  const breakdown = useMemo(() => (questionnaire ? countByType(questionnaire.questions) : null), [questionnaire]);

  return (
    <ModalSheet open={open} title="PDF → Questionnaire Studio" onClose={onClose} maxWidthClass="max-w-3xl">
      <div className="space-y-4">
        {/* Privacy & Calm Promise */}
        <div
          className="flex items-start gap-2.5 rounded-2xl border p-3 text-xs"
          style={{
            background: 'var(--cp-grad-soft)',
            borderColor: 'color-mix(in srgb, var(--cp-copper) 26%, transparent)',
          }}
        >
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
          <span>
            <strong>Private &amp; stress-free:</strong> PDFs are read locally inside your browser and{' '}
            <strong>never uploaded or saved</strong>. Pick <strong>Offline (No API)</strong> anytime for instant ₹0 practice, or <strong>With AI</strong> for deeper questions.
          </span>
        </div>

        {/* Upload / Source Section */}
        {!questionnaire ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <label htmlFor="pdfq-title" className="mb-1 block text-xs font-bold">Questionnaire Title</label>
                <input
                  id="pdfq-title"
                  className="cp-input text-sm"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Ch 12 Electricity Practice Set"
                  maxLength={80}
                />
              </div>
              <div className="grid grid-cols-2 gap-2 sm:col-span-5">
                <div>
                  <label htmlFor="pdfq-from" className="mb-1 block text-xs font-bold">From page</label>
                  <input
                    id="pdfq-from"
                    type="number"
                    min={1}
                    max={500}
                    className="cp-input text-sm"
                    value={fromPage}
                    onChange={(e) => setFromPage(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="pdfq-to" className="mb-1 block text-xs font-bold">To page</label>
                  <input
                    id="pdfq-to"
                    type="number"
                    min={1}
                    max={500}
                    className="cp-input text-sm"
                    value={toPage}
                    onChange={(e) => setToPage(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
                className="hidden"
                onChange={(e) => void handleFilePick(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={extracting}
                onClick={() => fileRef.current?.click()}
                className="cp-btn cp-btn-primary text-xs"
              >
                {extracting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}
                {extracting ? extractProgress || 'Reading PDF…' : 'Upload PDF / TXT / MD'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStudyText(SAMPLE_TEXT);
                  setTitle('Electricity Revision Paper');
                  setDocMeta(null);
                  setError(null);
                }}
                className="cp-btn cp-btn-secondary text-xs"
              >
                <FileText className="h-4 w-4" /> Load sample chapter
              </button>
              {studyText && (
                <button
                  type="button"
                  onClick={() => {
                    setStudyText('');
                    setDocMeta(null);
                    setError(null);
                  }}
                  className="cp-btn cp-btn-secondary text-xs"
                  aria-label="Clear extracted text"
                >
                  <Trash2 className="h-4 w-4" /> Clear
                </button>
              )}
            </div>

            {docMeta && (
              <p className="text-xs font-semibold" style={{ color: 'var(--cp-success)' }}>
                ✓ Read <strong>{docMeta.fileName}</strong> ({docMeta.pagesRead}/{docMeta.pageCount} pages, {docMeta.wordCount.toLocaleString()} words) — raw file discarded locally.
              </p>
            )}

            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <label htmlFor="pdfq-text" className="font-bold">Chapter text / notes</label>
                <span className="tabular-nums" style={{ color: 'var(--cp-muted)' }}>{wordCount.toLocaleString()} words</span>
              </div>
              <textarea
                id="pdfq-text"
                className="cp-input min-h-[135px] text-xs leading-relaxed"
                value={studyText}
                onChange={(e) => setStudyText(e.target.value)}
                placeholder="Upload a PDF above, or paste chapter text / key notes / formulas here…"
              />
            </div>

            {/* Mode choice: Auto / Offline / AI */}
            <div className="space-y-2">
              <p className="text-xs font-bold">How should we generate it?</p>
              <div className="grid gap-2 sm:grid-cols-3">
                {([
                  { id: 'auto', icon: Sparkles, label: 'Auto (Best)', desc: hasClassKey || userId ? 'AI if ready, else Offline' : 'Instant Offline' },
                  { id: 'offline', icon: WifiOff, label: 'Offline (No API)', desc: '₹0, private, instant' },
                  { id: 'ai', icon: Sparkles, label: 'With AI API', desc: hasClassKey ? 'Uses class key (1000/d)' : 'Uses Google / BYOK' },
                ] as const).map((opt) => {
                  const Icon = opt.icon;
                  const active = genMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setGenMode(opt.id)}
                      className="flex flex-col items-start gap-0.5 rounded-2xl border p-3 text-left transition"
                      style={{
                        background: active ? 'var(--cp-grad-soft)' : 'var(--cp-surface)',
                        borderColor: active ? 'var(--cp-copper)' : 'var(--cp-border)',
                        boxShadow: active ? 'var(--cp-shadow-inset)' : 'none',
                      }}
                    >
                      <span className="flex items-center gap-1.5 text-xs font-bold">
                        <Icon className="h-3.5 w-3.5" style={{ color: active ? 'var(--cp-copper-strong)' : 'var(--cp-muted)' }} />
                        {opt.label}
                      </span>
                      <span className="text-[11px]" style={{ color: 'var(--cp-muted)' }}>{opt.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Options Grid */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold">Question types</label>
                <div className="flex flex-wrap gap-1.5">
                  {(['mcq', 'blank', 'true_false', 'short'] as QuestionType[]).map((qt) => {
                    const active = types.includes(qt);
                    return (
                      <button
                        key={qt}
                        type="button"
                        onClick={() => toggleType(qt)}
                        className="rounded-full border px-3 py-1.5 text-xs font-semibold transition"
                        style={{
                          background: active ? 'var(--cp-copper-strong)' : 'var(--cp-surface)',
                          color: active ? 'var(--cp-on-accent)' : 'var(--cp-ink)',
                          borderColor: active ? 'transparent' : 'var(--cp-border)',
                        }}
                      >
                        {TYPE_META[qt].label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="pdfq-count" className="mb-1 block text-xs font-bold">Questions</label>
                  <select
                    id="pdfq-count"
                    className="cp-input text-xs"
                    value={count}
                    onChange={(e) => setCount(Number(e.target.value))}
                  >
                    {[5, 8, 10, 12, 15, 20, 25].map((n) => (
                      <option key={n} value={n}>{n} questions</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="pdfq-diff" className="mb-1 block text-xs font-bold">Difficulty</label>
                  <select
                    id="pdfq-diff"
                    className="cp-input text-xs"
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as DifficultyChoice)}
                  >
                    <option value="mixed">Mixed (Best)</option>
                    <option value="easy">Easy &amp; Gentle</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard / Exam</option>
                  </select>
                </div>
              </div>
            </div>

            {error && (
              <div
                className="flex items-start gap-2 rounded-xl p-3 text-xs font-medium"
                style={{ background: 'var(--cp-danger-soft)', color: 'var(--cp-danger)' }}
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              disabled={generating || extracting}
              onClick={() => void handleGenerate()}
              className="cp-btn cp-btn-primary w-full text-sm"
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {generating
                ? genMode === 'offline'
                  ? 'Building offline questionnaire…'
                  : 'Crafting your questionnaire…'
                : 'Generate Questionnaire'}
            </button>
          </div>
        ) : (
          /* Result View: Practice OR Printable Paper + Answer Key */
          <div className="space-y-4">
            <div className="cp-card space-y-2 p-4" style={{ background: 'var(--cp-grad-soft)' }}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="cp-pill">
                      {questionnaire.generatedBy === 'ai'
                        ? `AI · ${questionnaire.model || 'custom'}`
                        : 'Offline · Zero API'}
                    </span>
                    {breakdown && (
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--cp-muted)' }}>
                        {breakdown.mcq ? `${breakdown.mcq} MCQ · ` : ''}
                        {breakdown.blank ? `${breakdown.blank} Blank · ` : ''}
                        {breakdown.true_false ? `${breakdown.true_false} T/F · ` : ''}
                        {breakdown.short ? `${breakdown.short} Short` : ''}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 text-base font-extrabold">{questionnaire.title}</h3>
                  <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>{questionnaire.summary}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setQuestionnaire(null);
                    resetPractice();
                  }}
                  className="cp-btn cp-btn-secondary min-h-[36px] px-3 text-xs"
                >
                  New paper
                </button>
              </div>
              {questionnaire.warnings.map((w, i) => (
                <p key={i} className="rounded-lg px-2.5 py-1.5 text-[11px]" style={{ background: 'var(--cp-gold-soft)' }}>
                  ℹ {w}
                </p>
              ))}
            </div>

            {/* Action & View Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl border p-1" style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface)' }}>
                <button
                  type="button"
                  onClick={() => setView('practice')}
                  className="rounded-lg px-3 py-1.5 text-xs font-bold"
                  style={{
                    background: view === 'practice' ? 'var(--cp-copper-strong)' : 'transparent',
                    color: view === 'practice' ? 'var(--cp-on-accent)' : 'var(--cp-muted)',
                  }}
                >
                  Practice Mode
                </button>
                <button
                  type="button"
                  onClick={() => setView('paper')}
                  className="rounded-lg px-3 py-1.5 text-xs font-bold"
                  style={{
                    background: view === 'paper' ? 'var(--cp-copper-strong)' : 'transparent',
                    color: view === 'paper' ? 'var(--cp-on-accent)' : 'var(--cp-muted)',
                  }}
                >
                  Paper &amp; Key
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {view === 'paper' && (
                  <button
                    type="button"
                    onClick={() => setShowAnswers((s) => !s)}
                    className="cp-btn cp-btn-secondary min-h-[34px] px-2.5 text-xs"
                  >
                    {showAnswers ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showAnswers ? 'Hide Key' : 'Answer Key'}
                  </button>
                )}
                <button type="button" onClick={() => void handleCopyPaper()} className="cp-btn cp-btn-secondary min-h-[34px] px-2.5 text-xs">
                  <Copy className="h-3.5 w-3.5" /> Copy
                </button>
                <button type="button" onClick={handleDownloadTxt} className="cp-btn cp-btn-secondary min-h-[34px] px-2.5 text-xs">
                  <Download className="h-3.5 w-3.5" /> .txt
                </button>
                <button type="button" onClick={handlePrintPaper} className="cp-btn cp-btn-secondary min-h-[34px] px-2.5 text-xs">
                  <Printer className="h-3.5 w-3.5" /> Print
                </button>
                {!readOnly && userId && (
                  <button
                    type="button"
                    disabled={savingQuiz}
                    onClick={() => void handleSaveToClassQuizzes()}
                    className="cp-btn cp-btn-gold min-h-[34px] px-2.5 text-xs"
                  >
                    {savingQuiz ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    Save to Class
                  </button>
                )}
              </div>
            </div>

            {view === 'practice' && (
              <>
                {/* Score & Calm Encouragement Bar */}
                <div className="cp-card flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                  <span className="font-bold tabular-nums">
                    Progress: {scoreSummary.answered}/{scoreSummary.total} answered ·{' '}
                    <span style={{ color: 'var(--cp-success)' }}>{scoreSummary.correct} right</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {scoreSummary.missedIds.length > 0 && !onlyMissedIds && (
                      <button
                        type="button"
                        onClick={() => setOnlyMissedIds(scoreSummary.missedIds)}
                        className="rounded-full px-2.5 py-1 font-bold"
                        style={{ background: 'var(--cp-gold-soft)' }}
                      >
                        Review missed ({scoreSummary.missedIds.length})
                      </button>
                    )}
                    {onlyMissedIds && (
                      <button
                        type="button"
                        onClick={() => setOnlyMissedIds(null)}
                        className="rounded-full px-2.5 py-1 font-bold"
                        style={{ background: 'var(--cp-surface-alt)' }}
                      >
                        Show all
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={resetPractice}
                      className="inline-flex items-center gap-1 font-semibold underline"
                      style={{ color: 'var(--cp-muted)' }}
                    >
                      <RotateCcw className="h-3 w-3" /> Reset
                    </button>
                  </div>
                </div>

                {scoreSummary.answered === scoreSummary.total && scoreSummary.total > 0 && (
                  <div
                    className="rounded-2xl p-3.5 text-xs font-semibold"
                    style={{ background: 'var(--cp-success-soft)', color: 'var(--cp-success)' }}
                  >
                    You finished all {scoreSummary.total} questions ({Math.round((scoreSummary.correct / scoreSummary.total) * 100)}%)!{' '}
                    {scoreSummary.correct === scoreSummary.total
                      ? 'Spotless — take a calm sip of water and celebrate!'
                      : 'Every missed question shows exactly what to revisit. You are doing great!'}
                  </div>
                )}

                <div className="space-y-3">
                  {visibleQuestions.map((item, idx) => {
                    const picked = selectedOpts[item.id];
                    const isMcqAnswered = (item.type === 'mcq' || item.type === 'true_false') && picked !== undefined;
                    const blankDone = item.type === 'blank' && Boolean(blankChecked[item.id]);
                    const blankOk = blankDone && isBlankCorrect(item, blankDrafts[item.id] ?? '');
                    const revealed = Boolean(shortRevealed[item.id]);
                    const hintOn = Boolean(hintsOpen[item.id]);

                    return (
                      <article key={item.id} className="cp-card space-y-2.5 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-bold" style={{ color: 'var(--cp-copper-strong)' }}>
                              Q{idx + 1}
                            </span>
                            <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase" style={{ background: 'var(--cp-surface-alt)' }}>
                              {TYPE_META[item.type].short}
                            </span>
                            <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize" style={{ background: 'var(--cp-grad-soft)', color: 'var(--cp-muted)' }}>
                              {item.difficulty}
                            </span>
                          </div>
                          {item.hint && (
                            <button
                              type="button"
                              onClick={() => setHintsOpen((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold"
                              style={{ color: 'var(--cp-gold)' }}
                            >
                              <HelpCircle className="h-3.5 w-3.5" /> {hintOn ? 'Hide hint' : 'Hint'}
                            </button>
                          )}
                        </div>

                        <p className="text-sm font-bold leading-snug">{item.prompt}</p>

                        {hintOn && (
                          <p className="rounded-lg px-2.5 py-1.5 text-xs" style={{ background: 'var(--cp-gold-soft)' }}>
                            💡 {item.hint}
                          </p>
                        )}

                        {(item.type === 'mcq' || item.type === 'true_false') && (
                          <div className="grid gap-1.5 sm:grid-cols-2">
                            {item.options.map((opt, oi) => {
                              const isPicked = picked === oi;
                              const isCorrect = item.correctIdx === oi;
                              const showRight = isMcqAnswered && isCorrect;
                              const showWrong = isMcqAnswered && isPicked && !isCorrect;
                              return (
                                <button
                                  key={oi}
                                  type="button"
                                  disabled={isMcqAnswered}
                                  onClick={() => setSelectedOpts((prev) => ({ ...prev, [item.id]: oi }))}
                                  className="flex items-start gap-2 rounded-xl border p-2.5 text-left text-xs font-medium transition"
                                  style={{
                                    borderColor: showRight
                                      ? 'var(--cp-success)'
                                      : showWrong
                                        ? 'var(--cp-danger)'
                                        : isPicked
                                          ? 'var(--cp-copper)'
                                          : 'var(--cp-border)',
                                    background: showRight
                                      ? 'var(--cp-success-soft)'
                                      : showWrong
                                        ? 'var(--cp-danger-soft)'
                                        : 'var(--cp-surface)',
                                  }}
                                >
                                  <span className="font-mono font-bold">{String.fromCharCode(65 + oi)}.</span>
                                  <span className="flex-1">{opt}</span>
                                  {showRight && <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--cp-success)' }} />}
                                  {showWrong && <XCircle className="h-4 w-4 shrink-0" style={{ color: 'var(--cp-danger)' }} />}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {item.type === 'blank' && (
                          <div className="flex flex-wrap gap-2">
                            <input
                              className="cp-input flex-1 text-xs"
                              value={blankDrafts[item.id] ?? ''}
                              onChange={(e) => setBlankDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
                              placeholder="Type the missing word / value…"
                              disabled={blankDone}
                            />
                            {!blankDone && (
                              <button
                                type="button"
                                onClick={() => setBlankChecked((prev) => ({ ...prev, [item.id]: true }))}
                                className="cp-btn cp-btn-primary min-h-[38px] px-3.5 text-xs"
                              >
                                Check
                              </button>
                            )}
                          </div>
                        )}

                        {item.type === 'short' && (
                          <div className="flex flex-wrap items-center gap-2">
                            {!revealed ? (
                              <button
                                type="button"
                                onClick={() => setShortRevealed((prev) => ({ ...prev, [item.id]: true }))}
                                className="cp-btn cp-btn-secondary min-h-[36px] px-3 text-xs"
                              >
                                <Eye className="h-3.5 w-3.5" /> Show model answer
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setShortGrade((prev) => ({ ...prev, [item.id]: 'got' }))}
                                  className={`cp-btn min-h-[36px] px-3 text-xs ${shortGrade[item.id] === 'got' ? 'cp-btn-primary' : 'cp-btn-secondary'}`}
                                >
                                  ✓ Got it
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setShortGrade((prev) => ({ ...prev, [item.id]: 'review' }))}
                                  className={`cp-btn min-h-[36px] px-3 text-xs ${shortGrade[item.id] === 'review' ? 'cp-btn-gold' : 'cp-btn-secondary'}`}
                                >
                                  ↻ Review later
                                </button>
                              </>
                            )}
                          </div>
                        )}

                        {(isMcqAnswered || blankDone || revealed) && (
                          <div
                            className="space-y-1 rounded-xl p-2.5 text-xs"
                            style={{
                              background:
                                (item.type === 'blank' && blankOk) || (isMcqAnswered && picked === item.correctIdx)
                                  ? 'var(--cp-success-soft)'
                                  : 'var(--cp-surface-alt)',
                            }}
                          >
                            <p className="font-bold">
                              Answer: <span>{item.answer}</span>
                            </p>
                            {item.explanation && <p style={{ color: 'var(--cp-muted)' }}>{item.explanation}</p>}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </>
            )}

            {view === 'paper' && (
              <div className="cp-card space-y-4 p-5 print:border-0 print:shadow-none">
                <div className="border-b pb-3" style={{ borderColor: 'var(--cp-border)' }}>
                  <h4 className="text-lg font-extrabold">{questionnaire.title}</h4>
                  <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
                    {questionnaire.questions.length} questions · Generated by ClassPulse ({questionnaire.generatedBy === 'ai' ? 'AI' : 'Offline'})
                  </p>
                </div>
                <ol className="space-y-3 text-sm">
                  {questionnaire.questions.map((item, idx) => (
                    <li key={item.id} className="space-y-1">
                      <p className="font-semibold">
                        {idx + 1}. <span className="text-[11px] uppercase opacity-65">[{TYPE_META[item.type].short}]</span> {item.prompt}
                      </p>
                      {item.options.length > 0 && (
                        <ul className="grid gap-1 pl-5 text-xs sm:grid-cols-2">
                          {item.options.map((opt, oi) => (
                            <li key={oi}>
                              <strong>{String.fromCharCode(65 + oi)})</strong> {opt}
                            </li>
                          ))}
                        </ul>
                      )}
                      {item.type === 'short' && (
                        <div className="ml-5 h-7 border-b border-dashed opacity-45" />
                      )}
                    </li>
                  ))}
                </ol>

                {showAnswers && (
                  <div className="space-y-2 border-t pt-4" style={{ borderColor: 'var(--cp-border)' }}>
                    <h5 className="text-sm font-extrabold">Answer Key</h5>
                    <ol className="space-y-1.5 text-xs">
                      {questionnaire.questions.map((item, idx) => (
                        <li key={item.id}>
                          <strong>{idx + 1}.</strong>{' '}
                          {item.type === 'mcq' && item.correctIdx !== null ? `${String.fromCharCode(65 + item.correctIdx)}) ` : ''}
                          <span className="font-semibold">{item.answer}</span>
                          {item.explanation && <span style={{ color: 'var(--cp-muted)' }}> — {item.explanation}</span>}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
