import { BookOpen, Calendar, CalendarClock, FileText, FlaskConical, Megaphone, Search } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { formatTimeShort } from '../lib/time';
import type { ClassSnapshot } from '../types';
import { ModalSheet } from './Sheets';

export type JumpTab = 'home' | 'timetable' | 'radar' | 'bag' | 'notes' | 'board' | 'hub' | 'quiz' | 'focus' | 'digest' | 'settings';

interface SearchHit {
  id: string;
  tab: JumpTab;
  kind: string;
  title: string;
  sub: string;
  icon: typeof Search;
}

export function CommandSearch({
  open,
  onClose,
  snapshot,
  onJump,
}: {
  open: boolean;
  onClose: () => void;
  snapshot: ClassSnapshot;
  onJump: (tab: JumpTab) => void;
}) {
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);

  const hits = useMemo<SearchHit[]>(() => {
    const q = deferredQuery.trim().toLowerCase();
    const out: SearchHit[] = [];

    snapshot.periods.forEach((p) => {
      const hay = `${p.subject} ${p.teacher ?? ''} ${p.room ?? ''}`.toLowerCase();
      if (!q || hay.includes(q)) {
        out.push({
          id: `p-${p.id}`,
          tab: 'timetable',
          kind: 'Period',
          title: p.subject,
          sub: `${formatTimeShort(p.start_time)}${p.room ? ` · ${p.room}` : ''}`,
          icon: CalendarClock,
        });
      }
    });

    snapshot.assignments.forEach((a) => {
      const hay = `${a.subject} ${a.title} ${a.details ?? ''}`.toLowerCase();
      if (!q || hay.includes(q)) {
        out.push({
          id: `a-${a.id}`,
          tab: 'radar',
          kind: 'Homework',
          title: a.title,
          sub: a.subject,
          icon: BookOpen,
        });
      }
    });

    snapshot.notices.forEach((n) => {
      const hay = `${n.title} ${n.body}`.toLowerCase();
      if (!q || hay.includes(q)) {
        out.push({
          id: `n-${n.id}`,
          tab: 'notes',
          kind: 'Notice',
          title: n.title,
          sub: n.body.slice(0, 72),
          icon: Megaphone,
        });
      }
    });

    snapshot.notes.forEach((nt) => {
      const hay = `${nt.title} ${nt.body_text ?? ''}`.toLowerCase();
      if (!q || hay.includes(q)) {
        out.push({
          id: `nt-${nt.id}`,
          tab: 'notes',
          kind: 'Note',
          title: nt.title,
          sub: nt.kind.toUpperCase(),
          icon: FileText,
        });
      }
    });

    snapshot.events.forEach((e) => {
      const hay = `${e.title} ${e.details ?? ''} ${e.kind}`.toLowerCase();
      if (!q || hay.includes(q)) {
        out.push({
          id: `e-${e.id}`,
          tab: 'board',
          kind: e.kind,
          title: e.title,
          sub: e.occurs_on,
          icon: Calendar,
        });
      }
    });

    snapshot.quizzes.forEach((qz) => {
      const hay = `${qz.title} ${qz.source_excerpt ?? ''}`.toLowerCase();
      if (!q || hay.includes(q)) {
        out.push({
          id: `qz-${qz.id}`,
          tab: 'quiz',
          kind: 'Quiz',
          title: qz.title,
          sub: 'Practice MCQ & flashcards',
          icon: FlaskConical,
        });
      }
    });

    return out.slice(0, 14);
  }, [deferredQuery, snapshot]);

  return (
    <ModalSheet open={open} title="Quick Search" onClose={onClose}>
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4" style={{ color: 'var(--cp-muted)' }} aria-hidden="true" />
          <input
            className="cp-input pl-10"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search subjects, homework, notices, notes, exams..."
            autoFocus
          />
        </div>

        {hits.length === 0 ? (
          <p className="py-6 text-center text-sm" style={{ color: 'var(--cp-muted)' }}>
            Nothing matched &ldquo;{query}&rdquo;.
          </p>
        ) : (
          <ul className="max-h-[55vh] space-y-1.5 overflow-y-auto">
            {hits.map((h) => {
              const Icon = h.icon;
              return (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onJump(h.tab);
                      setQuery('');
                      onClose();
                    }}
                    className="flex w-full items-center gap-3 rounded-xl border p-3 text-left transition hover:opacity-90"
                    style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface)' }}
                  >
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                      style={{ background: 'var(--cp-grad-soft)', color: 'var(--cp-copper-strong)' }}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold">{h.title}</div>
                      <div className="truncate text-xs" style={{ color: 'var(--cp-muted)' }}>{h.sub}</div>
                    </div>
                    <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase" style={{ background: 'var(--cp-surface-alt)' }}>
                      {h.kind}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </ModalSheet>
  );
}
