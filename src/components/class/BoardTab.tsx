import { Calendar, Plus, Share2, Sparkles, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { createEvent, deleteEvent } from '../../lib/api';
import { buildWhatsAppShareUrl, sanitizeExternalUrl, shareOrCopyText } from '../../lib/code';
import { formatIstDateLabel } from '../../lib/time';
import type { ClassSnapshot, EventKind } from '../../types';
import { ModalSheet } from '../Sheets';

const KIND_META: Record<EventKind, { label: string; bg: string }> = {
  exam: { label: 'Exam', bg: 'var(--cp-danger-soft)' },
  opportunity: { label: 'Opportunity', bg: 'var(--cp-gold-soft)' },
  community: { label: 'Community', bg: 'var(--cp-success-soft)' },
};

export function BoardTab({
  snapshot,
  userId,
  canEdit,
  readOnly,
  onRefresh,
  onToast,
  onOpenAiDatesheet,
}: {
  snapshot: ClassSnapshot;
  userId: string | null;
  canEdit: boolean;
  readOnly: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
  onOpenAiDatesheet?: () => void;
}) {
  const [kindFilter, setKindFilter] = useState<'all' | EventKind>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [kind, setKind] = useState<EventKind>('exam');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [occursOn, setOccursOn] = useState('');
  const [remindOn, setRemindOn] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    return snapshot.events.filter((e) => (kindFilter === 'all' ? true : e.kind === kindFilter));
  }, [snapshot.events, kindFilter]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !title.trim() || !occursOn) return;
    if (linkUrl.trim() && !sanitizeExternalUrl(linkUrl)) {
      onToast('Only http:// or https:// links are allowed.');
      return;
    }
    setBusy(true);
    try {
      await createEvent({
        classId: snapshot.classRecord.id,
        userId,
        kind,
        title,
        details,
        occursOn,
        remindOn: remindOn || null,
        linkUrl,
      });
      setTitle('');
      setDetails('');
      setOccursOn('');
      setRemindOn('');
      setLinkUrl('');
      setShowAdd(false);
      await onRefresh();
      onToast('Event posted to Board.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not post event.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cp-screen-in space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold">Board</h2>
          <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
            Exams, scholarships &amp; Olympiads, and community drives
          </p>
        </div>
        {!readOnly && userId && (
          <div className="flex flex-wrap gap-2">
            {onOpenAiDatesheet && (
              <button type="button" onClick={onOpenAiDatesheet} className="cp-btn cp-btn-secondary min-h-[40px] px-3 text-xs">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> AI Datesheet
              </button>
            )}
            <button type="button" onClick={() => setShowAdd(true)} className="cp-btn cp-btn-primary min-h-[40px] px-3 text-sm">
              <Plus className="h-4 w-4" aria-hidden="true" /> Add event
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {(['all', 'exam', 'opportunity', 'community'] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKindFilter(k)}
            className="min-h-[38px] rounded-full border px-3.5 text-xs font-semibold capitalize"
            style={{
              background: kindFilter === k ? 'var(--cp-copper-strong)' : 'var(--cp-surface)',
              color: kindFilter === k ? 'var(--cp-on-accent)' : 'var(--cp-ink)',
              borderColor: kindFilter === k ? 'transparent' : 'var(--cp-border)',
            }}
          >
            {k === 'all' ? 'All' : KIND_META[k].label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="cp-card p-6 text-center text-sm" style={{ color: 'var(--cp-muted)' }}>
          No board events in this category yet.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((ev) => {
            const safeUrl = sanitizeExternalUrl(ev.link_url);
            const canDel = !readOnly && (ev.created_by === userId || canEdit);
            return (
              <article key={ev.id} className="cp-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span
                      className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide"
                      style={{ background: KIND_META[ev.kind].bg }}
                    >
                      {KIND_META[ev.kind].label}
                    </span>
                    <h3 className="mt-1.5 text-base font-bold">{ev.title}</h3>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--cp-copper-strong)' }}>
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatIstDateLabel(ev.occurs_on)}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      onClick={async () => {
                        const txt = `📌 ${KIND_META[ev.kind].label}: ${ev.title}\nDate: ${ev.occurs_on}${ev.details ? `\n${ev.details}` : ''}`;
                        const res = await shareOrCopyText(txt, ev.title);
                        if (res === 'copied') onToast('Event copied for WhatsApp!');
                        else if (res === 'failed') window.open(buildWhatsAppShareUrl(txt), '_blank', 'noopener,noreferrer');
                      }}
                      className="rounded-lg p-2"
                      style={{ color: 'var(--cp-muted)' }}
                      aria-label="Share event"
                    >
                      <Share2 className="h-4 w-4" />
                    </button>
                    {canDel && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteEvent(ev.id);
                          await onRefresh();
                          onToast('Event deleted.');
                        }}
                        className="rounded-lg p-2"
                        style={{ color: 'var(--cp-danger)' }}
                        aria-label="Delete event"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
                {ev.details && <p className="mt-2 text-sm" style={{ color: 'var(--cp-muted)' }}>{ev.details}</p>}
                {safeUrl && (
                  <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs font-semibold underline" style={{ color: 'var(--cp-copper-strong)' }}>
                    More details
                  </a>
                )}
              </article>
            );
          })}
        </div>
      )}

      <ModalSheet open={showAdd} title="Add board event" onClose={() => setShowAdd(false)}>
        <form onSubmit={handleAdd} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Category</label>
            <select className="cp-input" value={kind} onChange={(e) => setKind(e.target.value as EventKind)}>
              <option value="exam">Exam / Test</option>
              <option value="opportunity">Opportunity (Olympiad, Scholarship)</option>
              <option value="community">Community Drive</option>
            </select>
          </div>
          <input className="cp-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Event title" maxLength={160} required />
          <textarea className="cp-input min-h-[80px]" value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Syllabus, venue, or instructions..." maxLength={2000} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Date</label>
              <input type="date" className="cp-input" value={occursOn} onChange={(e) => setOccursOn(e.target.value)} required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Remind on (optional)</label>
              <input type="date" className="cp-input" value={remindOn} onChange={(e) => setRemindOn(e.target.value)} />
            </div>
          </div>
          <input className="cp-input" type="url" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://... (optional)" />
          <button type="submit" disabled={busy} className="cp-btn cp-btn-primary w-full">
            {busy ? 'Posting...' : 'Post event'}
          </button>
        </form>
      </ModalSheet>
    </div>
  );
}
