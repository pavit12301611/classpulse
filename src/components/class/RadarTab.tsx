import { AlertCircle, Check, Clock, Plus, Share2, Sparkles, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { createAssignment, deleteAssignment, toggleAssignmentDone } from '../../lib/api';
import { buildWhatsAppShareUrl, shareOrCopyText } from '../../lib/code';
import { useI18n } from '../../lib/i18n';
import { formatIstDateTime, getTrustedNowMs, type ServerClock } from '../../lib/time';
import { findPossibleDuplicate, rankAssignments, type UrgencyLevel } from '../../lib/urgency';
import type { ClassSnapshot } from '../../types';
import { ModalSheet } from '../Sheets';

export function RadarTab({
  snapshot,
  clock,
  userId,
  canModerate,
  readOnly,
  onRefresh,
  onToast,
  onOfferUndo,
  onOpenAiDatesheet,
}: {
  snapshot: ClassSnapshot;
  clock: ServerClock;
  userId: string | null;
  canModerate: boolean;
  readOnly: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
  onOfferUndo?: (label: string, undo: () => Promise<void>) => void;
  onOpenAiDatesheet?: () => void;
}) {
  const { t } = useI18n();
  const [showAdd, setShowAdd] = useState(false);
  const [subject, setSubject] = useState('');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [dueLocal, setDueLocal] = useState(() => {
    const dt = new Date(Date.now() + 86_400_000);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}T08:00`;
  });
  const [busy, setBusy] = useState(false);
  const [localDone, setLocalDone] = useState<string[] | null>(null);

  const nowMs = getTrustedNowMs(clock);
  const effectiveDone = useMemo(() => new Set(localDone ?? snapshot.doneIds), [localDone, snapshot.doneIds]);
  const ranked = useMemo(() => rankAssignments(snapshot.assignments, effectiveDone, nowMs), [snapshot.assignments, effectiveDone, nowMs]);
  const duplicateHint = useMemo(() => findPossibleDuplicate(subject, title, snapshot.assignments), [subject, title, snapshot.assignments]);

  const urgencyColor = (u: UrgencyLevel) =>
    u === 'overdue'
      ? 'var(--cp-danger)'
      : u === 'due_soon'
        ? 'var(--cp-gold)'
        : u === 'upcoming'
          ? 'var(--cp-copper)'
          : u === 'done'
            ? 'var(--cp-success)'
            : 'var(--cp-border)';

  const handleToggle = async (assignmentId: string, wasDone: boolean) => {
    if (readOnly || !userId) {
      onToast(snapshot.classRecord.is_showcase ? 'Clone your own sandbox to check off items.' : 'Reconnect to save check-offs.');
      return;
    }
    const next = new Set(effectiveDone);
    if (wasDone) next.delete(assignmentId);
    else next.add(assignmentId);
    setLocalDone(Array.from(next));
    try {
      await toggleAssignmentDone(assignmentId, userId, !wasDone);
      await onRefresh();
    } catch {
      onToast('Could not update check-off — check your connection.');
    } finally {
      setLocalDone(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !subject.trim() || !title.trim()) return;
    setBusy(true);
    try {
      const dueIso = new Date(dueLocal).toISOString();
      await createAssignment({
        classId: snapshot.classRecord.id,
        userId,
        subject,
        title,
        details,
        dueAtIso: dueIso,
      });
      setSubject('');
      setTitle('');
      setDetails('');
      setShowAdd(false);
      await onRefresh();
      onToast('Added to Deadline Radar.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not add assignment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cp-screen-in space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold">Deadline Radar</h2>
          <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
            {clock.isStale ? 'Offline — times approximate' : 'Ranked by server time (IST)'}
          </p>
        </div>
        {!readOnly && userId && (
          <div className="flex flex-wrap gap-2">
            {onOpenAiDatesheet && (
              <button type="button" onClick={onOpenAiDatesheet} className="cp-btn cp-btn-secondary min-h-[40px] px-3 text-xs">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> AI Scan
              </button>
            )}
            <button type="button" onClick={() => setShowAdd(true)} className="cp-btn cp-btn-primary min-h-[40px] px-3 text-sm">
              <Plus className="h-4 w-4" aria-hidden="true" /> {t('addHomework')}
            </button>
          </div>
        )}
      </div>

      {clock.isStale && (
        <div className="flex items-center gap-2 rounded-lg p-3 text-xs font-medium" style={{ background: 'var(--cp-gold-soft)' }}>
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          Offline — urgency badges are estimates until connection resumes.
        </div>
      )}

      {ranked.length === 0 ? (
        <div className="cp-card p-6 text-center text-sm" style={{ color: 'var(--cp-muted)' }}>
          {t('noAssignments')}
        </div>
      ) : (
        <div className="space-y-2.5">
          {ranked.map(({ assignment, urgency, ringFraction, label }) => {
            const isDone = urgency === 'done';
            const color = urgencyColor(urgency);
            const deg = Math.round(ringFraction * 360);
            const canDelete = !readOnly && (assignment.created_by === userId || canModerate);

            return (
              <article
                key={assignment.id}
                className="cp-card flex items-start gap-3.5 p-4"
                style={{ opacity: isDone ? 0.72 : 1 }}
              >
                {/* Conic-gradient urgency ring + check-off button */}
                <button
                  type="button"
                  onClick={() => handleToggle(assignment.id, isDone)}
                  className={`relative mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${urgency === 'due_soon' ? 'cp-ring-soon' : ''} ${isDone ? 'cp-done-pop' : ''}`}
                  style={{
                    background: `conic-gradient(${color} ${deg}deg, var(--cp-surface-alt) ${deg}deg)`,
                    padding: '3px',
                  }}
                  aria-label={isDone ? `Mark "${assignment.title}" not done` : `Mark "${assignment.title}" done`}
                  aria-pressed={isDone}
                >
                  <span
                    className="flex h-full w-full items-center justify-center rounded-full"
                    style={{
                      background: isDone ? 'var(--cp-success)' : 'var(--cp-surface)',
                      color: isDone ? '#FFFFFF' : color,
                    }}
                  >
                    {isDone ? <Check className="h-4 w-4" strokeWidth={3} /> : <Clock className="h-4 w-4" />}
                  </span>
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wide">
                    <span style={{ color: urgency === 'overdue' ? 'var(--cp-danger)' : 'var(--cp-copper-strong)' }}>
                      {assignment.subject}
                    </span>
                    <span
                      className="rounded-full px-2 py-0.5 tabular-nums"
                      style={{
                        background:
                          urgency === 'overdue'
                            ? 'var(--cp-danger-soft)'
                            : urgency === 'due_soon'
                              ? 'var(--cp-gold-soft)'
                              : urgency === 'done'
                                ? 'var(--cp-success-soft)'
                                : 'var(--cp-surface-alt)',
                        color:
                          urgency === 'overdue'
                            ? 'var(--cp-danger)'
                            : urgency === 'done'
                              ? 'var(--cp-success)'
                              : 'var(--cp-ink)',
                      }}
                    >
                      {label}
                    </span>
                  </div>

                  <h3 className="mt-0.5 text-base font-bold">
                    <span className="cp-strike-text" data-done={isDone}>
                      {assignment.title}
                    </span>
                  </h3>
                  {assignment.details && (
                    <p className="mt-0.5 text-sm" style={{ color: 'var(--cp-muted)' }}>{assignment.details}</p>
                  )}
                  <p className="mt-1 text-xs tabular-nums" style={{ color: 'var(--cp-muted)' }}>
                    Due {formatIstDateTime(assignment.due_at)}
                  </p>
                </div>

                <div className="flex shrink-0 flex-col gap-1">
                  <button
                    type="button"
                    onClick={async () => {
                      const txt = `📚 ${assignment.subject}: ${assignment.title}\nDue: ${formatIstDateTime(assignment.due_at)}${assignment.details ? `\n${assignment.details}` : ''}`;
                      const res = await shareOrCopyText(txt, assignment.title);
                      if (res === 'copied') onToast('Copied for WhatsApp!');
                      else if (res === 'failed') window.open(buildWhatsAppShareUrl(txt), '_blank', 'noopener,noreferrer');
                    }}
                    className="rounded-lg p-2"
                    style={{ color: 'var(--cp-muted)' }}
                    aria-label="Share homework"
                  >
                    <Share2 className="h-4 w-4" />
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={async () => {
                        const backup = { ...assignment };
                        await deleteAssignment(assignment.id);
                        await onRefresh();
                        if (onOfferUndo && userId) {
                          onOfferUndo(`Removed "${backup.title}"`, async () => {
                            await createAssignment({
                              classId: snapshot.classRecord.id,
                              userId,
                              subject: backup.subject,
                              title: backup.title,
                              details: backup.details ?? '',
                              dueAtIso: backup.due_at,
                            });
                            await onRefresh();
                          });
                        } else {
                          onToast('Removed assignment.');
                        }
                      }}
                      className="rounded-lg p-2"
                      style={{ color: 'var(--cp-danger)' }}
                      aria-label="Delete assignment"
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

      <ModalSheet open={showAdd} title="Add homework / deadline" onClose={() => setShowAdd(false)}>
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Subject</label>
            <input className="cp-input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Physics" required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Title</label>
            <input className="cp-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ray Diagram Worksheet" required />
          </div>

          {/* Duplicate-homework hint (no shame, just helpful!) */}
          {duplicateHint && (
            <div className="rounded-lg p-2.5 text-xs" style={{ background: 'var(--cp-gold-soft)' }} role="status">
              Heads up: <strong>{duplicateHint.title}</strong> is already posted for {duplicateHint.subject}. Still post?
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold">Details (optional)</label>
            <textarea className="cp-input min-h-[76px]" value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Page numbers or notebook instructions..." />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Due date &amp; time</label>
            <input type="datetime-local" className="cp-input" value={dueLocal} onChange={(e) => setDueLocal(e.target.value)} required />
          </div>
          <button type="submit" disabled={busy} className="cp-btn cp-btn-primary w-full">
            {busy ? 'Posting...' : 'Post to radar'}
          </button>
        </form>
      </ModalSheet>
    </div>
  );
}
