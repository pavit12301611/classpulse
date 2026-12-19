import { CheckCircle2, Play, Plus, Trash2, XCircle } from 'lucide-react';
import { useState } from 'react';
import { createManualQuiz, deleteQuiz, submitQuizAttempt } from '../../lib/api';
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
  onToast,
}: {
  snapshot: ClassSnapshot;
  userId: string | null;
  canModerate: boolean;
  readOnly: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<{ score: number; total: number } | null>(null);
  const [showBuild, setShowBuild] = useState(false);

  // Builder state (manual quiz authoring — AI generation stays gated honestly behind G6)
  const [title, setTitle] = useState('');
  const [sourceExcerpt, setSourceExcerpt] = useState('');
  const [drafts, setDrafts] = useState<DraftQuestion[]>([
    { prompt: '', options: ['', '', '', ''], correctIdx: 0 },
  ]);
  const [busy, setBusy] = useState(false);

  const openQuiz = (q: Quiz) => {
    setActiveQuiz(q);
    setAnswers({});
    setResult(null);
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

  return (
    <div className="cp-screen-in space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold">Quiz Lab</h2>
          <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
            Private self-checks from class notes — no public rankings or raw scores
          </p>
        </div>
        {!readOnly && userId && (
          <button type="button" onClick={() => setShowBuild(true)} className="cp-btn cp-btn-primary min-h-[40px] px-3 text-sm">
            <Plus className="h-4 w-4" aria-hidden="true" /> Build quiz
          </button>
        )}
      </div>

      <p className="rounded-lg border px-3 py-2 text-xs" style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}>
        AI quiz generation is paused behind Gate G6 until the server proxy, cost cap, and prompt-injection tests are complete.
        Manual MCQ quizzes work right now with zero paid APIs.
      </p>

      {snapshot.quizzes.length === 0 ? (
        <div className="cp-card p-6 text-center text-sm" style={{ color: 'var(--cp-muted)' }}>
          No quizzes yet. Build one from your revision notes!
        </div>
      ) : (
        <div className="space-y-3">
          {snapshot.quizzes.map((qz) => {
            const qs = snapshot.questionsByQuiz[qz.id] ?? [];
            const myAttempts = snapshot.attemptsByQuiz[qz.id] ?? [];
            const best = myAttempts.length > 0 ? Math.max(...myAttempts.map((a) => Math.round((a.score / Math.max(1, a.total)) * 100))) : null;
            const canDel = !readOnly && (qz.created_by === userId || canModerate);
            return (
              <article key={qz.id} className="cp-card flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <h3 className="font-bold">{qz.title}</h3>
                  <p className="text-xs tabular-nums" style={{ color: 'var(--cp-muted)' }}>
                    {qs.length} questions · {qz.generated_by_ai ? 'AI draft' : 'Class-made'}
                    {best !== null ? ` · Your best: ${best}%` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => openQuiz(qz)} className="cp-btn cp-btn-primary min-h-[40px] px-3 text-xs">
                    <Play className="h-3.5 w-3.5" aria-hidden="true" /> Practice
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

      {/* Quiz Runner Sheet */}
      <ModalSheet open={Boolean(activeQuiz)} title={activeQuiz?.title ?? 'Quiz'} onClose={() => setActiveQuiz(null)}>
        {activeQuiz && (
          <div className="space-y-4">
            {(snapshot.questionsByQuiz[activeQuiz.id] ?? []).map((q, qi) => (
              <div key={q.id} className="rounded-lg border p-3.5" style={{ borderColor: 'var(--cp-border)' }}>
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
              <div className="rounded-lg p-4 text-center" style={{ background: 'var(--cp-gold-soft)' }}>
                <p className="text-2xl font-extrabold tabular-nums">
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
        )}
      </ModalSheet>

      {/* Manual Quiz Builder Sheet */}
      <ModalSheet open={showBuild} title="Build a class quiz" onClose={() => setShowBuild(false)}>
        <form onSubmit={handleCreateQuiz} className="space-y-4">
          <input className="cp-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Quiz title (e.g. Ch 12 Quick Check)" required />
          <input className="cp-input" value={sourceExcerpt} onChange={(e) => setSourceExcerpt(e.target.value)} placeholder="Topic / note source (optional)" />

          {drafts.map((d, di) => (
            <div key={di} className="space-y-2 rounded-lg border p-3" style={{ borderColor: 'var(--cp-border)' }}>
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
