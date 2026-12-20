import { CheckCircle2, FileUp, Headphones, Layers, Pause, Play, Plus, RotateCw, Trash2, Wand2, XCircle } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createManualQuiz, deleteQuiz, submitQuizAttempt } from '../../lib/api';
import { buildMcqsFromCards, extractCardsFromNoteText } from '../../lib/noteToCards';
import type { ClassSnapshot, Quiz } from '../../types';
import { ModalSheet } from '../Sheets';

interface DraftQuestion {
  prompt: string;
  options: [string, string, string, string];
  correctIdx: number;
}

export function QuizTab({
  snapshot,
  userId,
  canModerate,
  readOnly,
  onRefresh,
  onOpenPdfQuiz,
  onToast,
}: {
  snapshot: ClassSnapshot;
  userId: string | null;
  canModerate: boolean;
  readOnly: boolean;
  onRefresh: () => Promise<void>;
  onOpenPdfQuiz?: () => void;
  onToast: (msg: string) => void;
}) {
  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [studyMode, setStudyMode] = useState<'mcq' | 'cards'>('mcq');
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<{ score: number; total: number } | null>(null);

  // Flashcard state
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [mastered, setMastered] = useState<number[]>([]);

  // Hands-free "Bus Ride" Audio Revision state
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioPhase, setAudioPhase] = useState<'idle' | 'question' | 'pause' | 'answer'>('idle');
  const [audioRate, setAudioRate] = useState<0.85 | 1 | 1.25>(1);
  const [audioLang, setAudioLang] = useState<'en-IN' | 'hi-IN'>('en-IN');
  const audioTimerRef = useRef<number | null>(null);
  const audioPlayingRef = useRef(false);

  const stopBusAudio = () => {
    audioPlayingRef.current = false;
    setAudioPlaying(false);
    setAudioPhase('idle');
    if (audioTimerRef.current) {
      window.clearTimeout(audioTimerRef.current);
      audioTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  useEffect(() => () => stopBusAudio(), []);

  // Builder & Smart Note Extractor sheets
  const [showBuild, setShowBuild] = useState(false);
  const [showExtract, setShowExtract] = useState(false);
  const [extractInput, setExtractInput] = useState(
    "Ohm's Law: V = I × R at constant temperature\nSeries resistors: R_eq = R1 + R2 + R3 (same current)\nParallel resistors: 1/R_eq = 1/R1 + 1/R2 (same voltage)\nElectric power: P = V × I = I²R = V²/R\nCommercial unit: 1 kWh = 3.6 × 10⁶ Joules",
  );
  const [extractTitle, setExtractTitle] = useState('Electricity Revision Deck');
  const [localDecks, setLocalDecks] = useState<
    { id: string; title: string; cards: { prompt: string; answer: string }[] }[]
  >([]);
  const [activeLocalDeck, setActiveLocalDeck] = useState<{ title: string; cards: { prompt: string; answer: string }[] } | null>(null);

  const [title, setTitle] = useState('');
  const [sourceExcerpt, setSourceExcerpt] = useState('');
  const [drafts, setDrafts] = useState<DraftQuestion[]>([
    { prompt: '', options: ['', '', '', ''], correctIdx: 0 },
  ]);
  const [busy, setBusy] = useState(false);

  const parsedPreview = useMemo(() => extractCardsFromNoteText(extractInput), [extractInput]);

  const openQuiz = (q: Quiz, mode: 'mcq' | 'cards') => {
    setActiveLocalDeck(null);
    setActiveQuiz(q);
    setStudyMode(mode);
    setAnswers({});
    setResult(null);
    setCardIdx(0);
    setFlipped(false);
    setMastered([]);
  };

  const openDeck = (deck: { title: string; cards: { prompt: string; answer: string }[] }) => {
    setActiveQuiz(null);
    setActiveLocalDeck(deck);
    setStudyMode('cards');
    setCardIdx(0);
    setFlipped(false);
    setMastered([]);
  };

  const activeCards = useMemo(() => {
    if (activeLocalDeck) return activeLocalDeck.cards;
    if (!activeQuiz) return [];
    const qs = snapshot.questionsByQuiz[activeQuiz.id] ?? [];
    return qs.map((q) => ({
      prompt: q.prompt,
      answer: q.options[q.correct_idx] ?? '',
    }));
  }, [activeQuiz, activeLocalDeck, snapshot.questionsByQuiz]);

  const speakCardAt = (index: number) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onToast('Audio revision is not supported in this browser.');
      stopBusAudio();
      return;
    }
    const card = activeCards[index];
    if (!card || !audioPlayingRef.current) {
      stopBusAudio();
      return;
    }

    setCardIdx(index);
    setFlipped(false);
    setAudioPhase('question');
    window.speechSynthesis.cancel();

    const qUtter = new SpeechSynthesisUtterance(card.prompt);
    qUtter.lang = audioLang;
    qUtter.rate = audioRate;
    qUtter.onend = () => {
      if (!audioPlayingRef.current) return;
      setAudioPhase('pause');
      audioTimerRef.current = window.setTimeout(() => {
        if (!audioPlayingRef.current) return;
        setFlipped(true);
        setAudioPhase('answer');
        const aUtter = new SpeechSynthesisUtterance(card.answer);
        aUtter.lang = audioLang;
        aUtter.rate = audioRate;
        aUtter.onend = () => {
          if (!audioPlayingRef.current) return;
          audioTimerRef.current = window.setTimeout(() => {
            if (!audioPlayingRef.current) return;
            speakCardAt((index + 1) % activeCards.length);
          }, 1200);
        };
        aUtter.onerror = () => stopBusAudio();
        window.speechSynthesis.speak(aUtter);
      }, 2800);
    };
    qUtter.onerror = () => stopBusAudio();
    window.speechSynthesis.speak(qUtter);
  };

  const toggleBusAudio = () => {
    if (audioPlaying) {
      stopBusAudio();
      return;
    }
    if (activeCards.length === 0) return;
    audioPlayingRef.current = true;
    setAudioPlaying(true);
    speakCardAt(cardIdx);
  };

  const submitRun = async () => {
    if (!activeQuiz) return;
    const qs = snapshot.questionsByQuiz[activeQuiz.id] ?? [];
    if (qs.length === 0) return;
    let score = 0;
    qs.forEach((q, idx) => {
      if (answers[idx] === q.correct_idx) score++;
    });
    setResult({ score, total: qs.length });

    if (!readOnly && userId) {
      try {
        await submitQuizAttempt({ quizId: activeQuiz.id, userId, score, total: qs.length, publicScore: false });
        await onRefresh();
      } catch {
        onToast('Scored locally — could not save attempt right now.');
      }
    }
  };

  const handleGenerateInstantDeck = async () => {
    if (parsedPreview.length === 0) {
      onToast('Write lines like "Term: Definition" to extract flashcards.');
      return;
    }
    const cleanTitle = extractTitle.trim() || 'Instant Revision Deck';

    // Save immediately as an interactive local deck (works offline & in showcase!)
    const mcqs = buildMcqsFromCards(parsedPreview);
    if (!readOnly && userId && mcqs.length >= 2) {
      setBusy(true);
      try {
        await createManualQuiz({
          classId: snapshot.classRecord.id,
          userId,
          title: cleanTitle,
          sourceExcerpt: 'Auto-extracted client-side from class notes',
          questions: mcqs.map((m) => ({ prompt: m.prompt, options: m.options, correctIdx: m.correctIdx })),
        });
        await onRefresh();
        setShowExtract(false);
        onToast(`Created "${cleanTitle}" (${mcqs.length} MCQs + flashcards)!`);
        return;
      } catch {
        // Fall through to local preview deck cleanly
      } finally {
        setBusy(false);
      }
    }

    const deck = { id: `local-${Date.now()}`, title: cleanTitle, cards: parsedPreview };
    setLocalDecks((prev) => [deck, ...prev]);
    setShowExtract(false);
    openDeck(deck);
    onToast(`Generated ${parsedPreview.length} flashcards instantly (₹0, offline)!`);
  };

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !title.trim()) return;
    const validQs = drafts.filter((d) => d.prompt.trim() && d.options.filter((o) => o.trim()).length >= 2);
    if (validQs.length === 0) {
      onToast('Add at least 1 question with 2+ options.');
      return;
    }
    setBusy(true);
    try {
      await createManualQuiz({
        classId: snapshot.classRecord.id,
        userId,
        title,
        sourceExcerpt,
        questions: validQs.map((d) => ({
          prompt: d.prompt.trim(),
          options: d.options.map((o) => o.trim()).filter(Boolean),
          correctIdx: Math.min(d.correctIdx, Math.max(0, d.options.filter((o) => o.trim()).length - 1)),
        })),
      });
      setTitle('');
      setSourceExcerpt('');
      setDrafts([{ prompt: '', options: ['', '', '', ''], correctIdx: 0 }]);
      setShowBuild(false);
      await onRefresh();
      onToast('Quiz created!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not create quiz.');
    } finally {
      setBusy(false);
    }
  };

  const currentCard = activeCards[cardIdx];

  return (
    <div className="cp-screen-in space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Revision &amp; Quiz Studio</h2>
          <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
            MCQ self-checks, 3D active-recall flashcards &amp; instant offline note converter
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {onOpenPdfQuiz && (
            <button type="button" onClick={onOpenPdfQuiz} className="cp-btn cp-btn-primary min-h-[40px] px-3 text-xs">
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" /> PDF → Quiz
            </button>
          )}
          <button type="button" onClick={() => setShowExtract(true)} className="cp-btn cp-btn-gold min-h-[40px] px-3 text-xs">
            <Wand2 className="h-3.5 w-3.5" aria-hidden="true" /> Notes → Cards
          </button>
          {!readOnly && userId && (
            <button type="button" onClick={() => setShowBuild(true)} className="cp-btn cp-btn-secondary min-h-[40px] px-3 text-xs">
              <Plus className="h-4 w-4" aria-hidden="true" /> Build quiz
            </button>
          )}
        </div>
      </div>

      {/* PDF Questionnaire Studio Hero Strip */}
      {onOpenPdfQuiz && (
        <section className="cp-card-elevated p-4" style={{ borderLeft: '4px solid var(--cp-copper)' }}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <span className="cp-pill">New · Offline (No API) or AI</span>
              <h3 className="text-sm font-extrabold">Upload any PDF → Perfect Practice Questionnaire</h3>
              <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
                Generates MCQs, Fill-in-the-Blanks, True/False &amp; Short Answer papers with Answer Keys &amp; Hints — read locally in browser memory, never uploaded to DB.
              </p>
            </div>
            <button type="button" onClick={onOpenPdfQuiz} className="cp-btn cp-btn-primary min-h-[40px] px-4 text-xs">
              <FileUp className="h-4 w-4" aria-hidden="true" /> Open PDF Studio
            </button>
          </div>
        </section>
      )}

      {/* Instant Note-to-Flashcard Hero Strip */}
      <section className="cp-card p-4" style={{ background: 'var(--cp-grad-soft)' }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="cp-pill mb-1.5">Instant · Offline · ₹0</span>
            <h3 className="text-sm font-bold">Turn any class note into 3D flashcards &amp; MCQs</h3>
            <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
              Zero paid AI API needed — parses <code>Term: Definition</code> notes right in your browser in under 50ms.
            </p>
          </div>
          <button type="button" onClick={() => setShowExtract(true)} className="cp-btn cp-btn-secondary min-h-[40px] px-3.5 text-xs">
            Try converter
          </button>
        </div>
      </section>

      {/* Local instant decks */}
      {localDecks.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>
            Quick Decks (this session)
          </h3>
          {localDecks.map((d) => (
            <article key={d.id} className="cp-card flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <h4 className="font-bold">{d.title}</h4>
                <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>{d.cards.length} flashcards</p>
              </div>
              <button type="button" onClick={() => openDeck(d)} className="cp-btn cp-btn-gold min-h-[38px] px-3 text-xs">
                <Layers className="h-3.5 w-3.5" aria-hidden="true" /> Flip cards
              </button>
            </article>
          ))}
        </div>
      )}

      {/* Class Quizzes */}
      {snapshot.quizzes.length === 0 ? (
        <div className="cp-card p-6 text-center text-sm" style={{ color: 'var(--cp-muted)' }}>
          No quizzes yet. Tap <strong>Notes → Cards</strong> to generate your first deck in seconds!
        </div>
      ) : (
        <div className="space-y-3">
          {snapshot.quizzes.map((qz) => {
            const qs = snapshot.questionsByQuiz[qz.id] ?? [];
            const myAttempts = snapshot.attemptsByQuiz[qz.id] ?? [];
            const best = myAttempts.length > 0 ? Math.max(...myAttempts.map((a) => Math.round((a.score / Math.max(1, a.total)) * 100))) : null;
            const canDel = !readOnly && (qz.created_by === userId || canModerate);
            return (
              <article key={qz.id} className="cp-card cp-card-interactive flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <h3 className="font-bold">{qz.title}</h3>
                  <p className="text-xs tabular-nums" style={{ color: 'var(--cp-muted)' }}>
                    {qs.length} questions · Private practice
                    {best !== null ? ` · Best: ${best}%` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => openQuiz(qz, 'cards')} className="cp-btn cp-btn-gold min-h-[38px] px-3 text-xs">
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" /> Cards
                  </button>
                  <button type="button" onClick={() => openQuiz(qz, 'mcq')} className="cp-btn cp-btn-primary min-h-[38px] px-3 text-xs">
                    <Play className="h-3.5 w-3.5" aria-hidden="true" /> MCQ
                  </button>
                  {canDel && (
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteQuiz(qz.id);
                        await onRefresh();
                        onToast('Quiz deleted.');
                      }}
                      className="rounded-lg p-2"
                      style={{ color: 'var(--cp-danger)' }}
                      aria-label="Delete quiz"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Study Runner Modal (MCQ OR 3D Flashcards) */}
      <ModalSheet
        open={Boolean(activeQuiz || activeLocalDeck)}
        title={activeLocalDeck?.title ?? activeQuiz?.title ?? 'Study'}
        onClose={() => { stopBusAudio(); setActiveQuiz(null); setActiveLocalDeck(null); }}
      >
        {activeQuiz && (
          <div className="mb-4 grid grid-cols-2 gap-2 rounded-lg p-1" style={{ background: 'var(--cp-surface-alt)' }}>
            <button
              type="button"
              onClick={() => setStudyMode('mcq')}
              className="min-h-[36px] rounded-md text-xs font-bold"
              style={{ background: studyMode === 'mcq' ? 'var(--cp-surface)' : 'transparent' }}
            >
              MCQ Quiz
            </button>
            <button
              type="button"
              onClick={() => { setStudyMode('cards'); setFlipped(false); }}
              className="min-h-[36px] rounded-md text-xs font-bold"
              style={{ background: studyMode === 'cards' ? 'var(--cp-surface)' : 'transparent' }}
            >
              3D Flashcards
            </button>
          </div>
        )}

        {studyMode === 'cards' && activeCards.length > 0 ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs font-semibold tabular-nums" style={{ color: 'var(--cp-muted)' }}>
              <span>Card {cardIdx + 1} / {activeCards.length}</span>
              <span style={{ color: 'var(--cp-success)' }}>{mastered.length} mastered</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: 'var(--cp-surface-alt)' }}>
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.round((mastered.length / Math.max(1, activeCards.length)) * 100)}%`,
                  background: 'var(--cp-success)',
                }}
              />
            </div>

            {currentCard && (
              <div className="cp-flip-scene">
                <button
                  type="button"
                  onClick={() => setFlipped((f) => !f)}
                  className="cp-flip-card w-full text-left"
                  data-flipped={flipped}
                  aria-label={flipped ? 'Show question' : 'Reveal answer'}
                >
                  <div className="cp-flip-face">
                    <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--cp-copper-strong)' }}>
                      Question
                    </span>
                    <p className="text-lg font-bold leading-snug">{currentCard.prompt}</p>
                    <span className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--cp-muted)' }}>
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" /> Tap to flip answer
                    </span>
                  </div>
                  <div className="cp-flip-face cp-flip-back">
                    <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--cp-copper-strong)' }}>
                      Answer
                    </span>
                    <p className="text-lg font-extrabold leading-snug">{currentCard.answer}</p>
                    <span className="text-xs" style={{ color: 'var(--cp-muted)' }}>Tap to see question</span>
                  </div>
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setFlipped(false);
                  setCardIdx((i) => (i + 1) % activeCards.length);
                }}
                className="cp-btn cp-btn-secondary text-xs"
              >
                Review again
              </button>
              <button
                type="button"
                onClick={() => {
                  setMastered((prev) => (prev.includes(cardIdx) ? prev : [...prev, cardIdx]));
                  setFlipped(false);
                  setCardIdx((i) => (i + 1) % activeCards.length);
                }}
                className="cp-btn cp-btn-primary text-xs"
              >
                Got it! →
              </button>
            </div>

            {/* Hands-Free "Bus Ride" Audio Revision Player */}
            <div
              className="rounded-xl border p-3.5"
              style={{
                background: 'var(--cp-grad-soft)',
                borderColor: 'color-mix(in srgb, var(--cp-gold) 32%, transparent)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Headphones className="h-4 w-4" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
                  <div>
                    <p className="text-xs font-bold">Bus Ride Audio Mode</p>
                    <p className="text-[11px]" style={{ color: 'var(--cp-muted)' }}>
                      {audioPhase === 'question'
                        ? 'Reading question...'
                        : audioPhase === 'pause'
                          ? 'Think for 3s...'
                          : audioPhase === 'answer'
                            ? 'Reading answer...'
                            : 'Hands-free Q → 3s pause → A loop'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {audioPlaying && (
                    <div className="mr-1 flex h-5 items-end gap-0.5" aria-hidden="true">
                      <span className="cp-wave-bar" style={{ animationDelay: '0ms' }} />
                      <span className="cp-wave-bar" style={{ animationDelay: '180ms' }} />
                      <span className="cp-wave-bar" style={{ animationDelay: '360ms' }} />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setAudioLang((l) => (l === 'en-IN' ? 'hi-IN' : 'en-IN'))}
                    className="rounded-md border px-2 py-1 text-[10px] font-bold"
                    style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface)' }}
                  >
                    {audioLang === 'en-IN' ? 'EN' : 'हिन्दी'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAudioRate((r) => (r === 1 ? 1.25 : r === 1.25 ? 0.85 : 1))}
                    className="rounded-md border px-2 py-1 font-mono text-[10px] font-bold tabular-nums"
                    style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface)' }}
                  >
                    {audioRate}x
                  </button>
                  <button
                    type="button"
                    onClick={toggleBusAudio}
                    className="cp-btn cp-btn-primary min-h-[34px] px-3 text-xs"
                  >
                    {audioPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {audioPlaying ? 'Stop' : 'Listen'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : activeQuiz ? (
          <div className="space-y-4">
            {(snapshot.questionsByQuiz[activeQuiz.id] ?? []).map((q, qi) => (
              <div key={q.id} className="rounded-xl border p-3.5" style={{ borderColor: 'var(--cp-border)' }}>
                <p className="mb-2 text-sm font-semibold">
                  {qi + 1}. {q.prompt}
                </p>
                <div className="space-y-1.5">
                  {q.options.map((opt, oi) => {
                    const picked = answers[qi] === oi;
                    const showCheck = Boolean(result);
                    const isRight = q.correct_idx === oi;
                    return (
                      <button
                        key={oi}
                        type="button"
                        disabled={showCheck}
                        onClick={() => setAnswers((prev) => ({ ...prev, [qi]: oi }))}
                        className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg border px-3 text-left text-sm"
                        style={{
                          borderColor:
                            showCheck && isRight
                              ? 'var(--cp-success)'
                              : showCheck && picked && !isRight
                                ? 'var(--cp-danger)'
                                : picked
                                  ? 'var(--cp-copper-strong)'
                                  : 'var(--cp-border)',
                          background:
                            showCheck && isRight
                              ? 'var(--cp-success-soft)'
                              : showCheck && picked && !isRight
                                ? 'var(--cp-danger-soft)'
                                : picked
                                  ? 'var(--cp-gold-soft)'
                                  : 'var(--cp-surface)',
                        }}
                      >
                        <span>{opt}</span>
                        {showCheck && isRight && <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--cp-success)' }} />}
                        {showCheck && picked && !isRight && <XCircle className="h-4 w-4 shrink-0" style={{ color: 'var(--cp-danger)' }} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {result ? (
              <div className="rounded-xl p-4 text-center" style={{ background: 'var(--cp-gold-soft)' }}>
                <p className="text-3xl font-extrabold tabular-nums">
                  {result.score} / {result.total}
                </p>
                <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
                  Saved privately to your session only.
                </p>
                <button type="button" onClick={() => setActiveQuiz(null)} className="cp-btn cp-btn-primary mt-3 w-full">
                  Done
                </button>
              </div>
            ) : (
              <button type="button" onClick={submitRun} className="cp-btn cp-btn-primary w-full">
                Check answers
              </button>
            )}
          </div>
        ) : null}
      </ModalSheet>

      {/* Instant Smart Notes -> Flashcards Extractor Modal */}
      <ModalSheet open={showExtract} title="Smart Notes → Flashcards & Quiz" onClose={() => setShowExtract(false)}>
        <div className="space-y-3">
          <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
            Paste notes formatted as <code>Term: Definition</code> (one per line). Works 100% offline with zero paid API!
          </p>
          <input
            className="cp-input"
            value={extractTitle}
            onChange={(e) => setExtractTitle(e.target.value)}
            placeholder="Deck title"
          />
          <textarea
            className="cp-input min-h-[140px] font-mono text-xs"
            value={extractInput}
            onChange={(e) => setExtractInput(e.target.value)}
          />
          <div className="rounded-lg p-3 text-xs" style={{ background: 'var(--cp-surface-alt)' }}>
            Detected <strong>{parsedPreview.length}</strong> study cards
            {parsedPreview.length >= 2 ? ' (auto-builds both 3D Flashcards + MCQs!)' : ''}
          </div>
          <button
            type="button"
            disabled={busy || parsedPreview.length === 0}
            onClick={() => void handleGenerateInstantDeck()}
            className="cp-btn cp-btn-primary w-full"
          >
            <Wand2 className="h-4 w-4" aria-hidden="true" />
            {busy ? 'Creating deck...' : `Generate ${parsedPreview.length} cards instantly`}
          </button>
        </div>
      </ModalSheet>

      {/* Manual Quiz Builder Sheet */}
      <ModalSheet open={showBuild} title="Build a class quiz" onClose={() => setShowBuild(false)}>
        <form onSubmit={handleCreateQuiz} className="space-y-4">
          <input className="cp-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Quiz title (e.g. Ch 12 Quick Check)" required />
          <input className="cp-input" value={sourceExcerpt} onChange={(e) => setSourceExcerpt(e.target.value)} placeholder="Topic / note source (optional)" />

          {drafts.map((d, di) => (
            <div key={di} className="space-y-2 rounded-xl border p-3" style={{ borderColor: 'var(--cp-border)' }}>
              <p className="text-xs font-bold uppercase" style={{ color: 'var(--cp-muted)' }}>Question {di + 1}</p>
              <input
                className="cp-input"
                value={d.prompt}
                onChange={(e) => {
                  const next = [...drafts];
                  next[di] = { ...d, prompt: e.target.value };
                  setDrafts(next);
                }}
                placeholder="Write question..."
                required
              />
              {d.options.map((opt, oi) => (
                <div key={oi} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={`correct-${di}`}
                    checked={d.correctIdx === oi}
                    onChange={() => {
                      const next = [...drafts];
                      next[di] = { ...d, correctIdx: oi };
                      setDrafts(next);
                    }}
                    aria-label={`Mark option ${oi + 1} correct`}
                  />
                  <input
                    className="cp-input min-h-[38px] py-1.5 text-sm"
                    value={opt}
                    onChange={(e) => {
                      const opts: [string, string, string, string] = [...d.options] as [string, string, string, string];
                      opts[oi] = e.target.value;
                      const next = [...drafts];
                      next[di] = { ...d, options: opts };
                      setDrafts(next);
                    }}
                    placeholder={`Option ${oi + 1}${oi < 2 ? '' : ' (optional)'}`}
                    required={oi < 2}
                  />
                </div>
              ))}
            </div>
          ))}

          {drafts.length < 10 && (
            <button
              type="button"
              onClick={() => setDrafts([...drafts, { prompt: '', options: ['', '', '', ''], correctIdx: 0 }])}
              className="cp-btn cp-btn-secondary w-full"
            >
              + Add another question
            </button>
          )}

          <button type="submit" disabled={busy} className="cp-btn cp-btn-primary w-full">
            {busy ? 'Saving...' : 'Save quiz'}
          </button>
        </form>
      </ModalSheet>
    </div>
  );
}
