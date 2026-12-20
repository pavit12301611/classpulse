import { ArrowLeft, Printer } from 'lucide-react';
import { QrCode } from '../components/QrCode';
import { formatIstDateLabel, formatIstDateTime, formatTimeShort, getIstDateString, getIstWeekday, getTrustedNowMs, resolveDaySchedule, type ServerClock } from '../lib/time';
import { rankAssignments } from '../lib/urgency';
import type { ClassSnapshot } from '../types';

export function TeacherQuickView({
  snapshot,
  clock,
  onBack,
}: {
  snapshot: ClassSnapshot;
  clock: ServerClock;
  onBack: () => void;
}) {
  const nowMs = getTrustedNowMs(clock);
  const todayStr = getIstDateString(nowMs);
  const schedule = resolveDaySchedule(todayStr, getIstWeekday(nowMs), snapshot.periods, snapshot.overrides);
  const ranked = rankAssignments(snapshot.assignments, new Set(), nowMs).filter((r) => r.urgency !== 'calm').slice(0, 6);
  const pinned = snapshot.notices.slice(0, 4);

  return (
    <main id="main-content" className="mx-auto min-h-dvh w-full max-w-3xl px-4 py-6">
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onBack} className="cp-btn cp-btn-secondary min-h-[40px] px-3 text-sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to class
        </button>
        <button type="button" onClick={() => window.print()} className="cp-btn cp-btn-primary min-h-[40px] px-3 text-sm">
          <Printer className="h-4 w-4" aria-hidden="true" /> Print
        </button>
      </div>

      <header className="mb-6 border-b pb-4" style={{ borderColor: 'var(--cp-border)' }}>
        <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--cp-copper-strong)' }}>
          Teacher Quick View · Read-only · Members only
        </p>
        <h1 className="text-3xl font-extrabold">{snapshot.classRecord.name}</h1>
        <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>{formatIstDateLabel(todayStr)}</p>
        <p className="no-print mt-1 text-xs" style={{ color: 'var(--cp-muted)' }}>
          Protected by class RLS — non-members must join with the class code first (creator can mark them as <strong>teacher</strong> in Settings → Members).
        </p>
      </header>

      <section className="mb-6">
        <h2 className="mb-3 text-lg font-bold">Today&apos;s Schedule</h2>
        {schedule.wholeDayOverride ? (
          <div className="cp-card p-4 text-lg font-bold">
            [{schedule.wholeDayOverride.kind.toUpperCase()}] {schedule.wholeDayOverride.subject}
          </div>
        ) : schedule.periods.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>No periods scheduled today.</p>
        ) : (
          <div className="cp-card divide-y" style={{ borderColor: 'var(--cp-border)' }}>
            {schedule.periods.map((p) => (
              <div key={`${p.index}-${p.start_time}`} className="flex items-center justify-between gap-3 px-4 py-3 text-base">
                <div>
                  <span className="font-mono text-sm font-semibold tabular-nums" style={{ color: 'var(--cp-muted)' }}>
                    {formatTimeShort(p.start_time)}
                  </span>{' '}
                  <strong>{p.subject}</strong>
                  {p.overrideKind && (
                    <span className="ml-2 rounded-full px-2 py-0.5 text-xs font-bold uppercase" style={{ background: 'var(--cp-gold-soft)' }}>
                      {p.overrideKind}
                    </span>
                  )}
                </div>
                <span className="text-sm" style={{ color: 'var(--cp-muted)' }}>
                  {[p.teacher, p.room].filter(Boolean).join(' · ')}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-6 sm:grid-cols-2">
        <section>
          <h2 className="mb-3 text-lg font-bold">Upcoming Deadlines</h2>
          {ranked.length === 0 ? (
            <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>Nothing urgent right now.</p>
          ) : (
            <ul className="space-y-2">
              {ranked.map((r) => (
                <li key={r.assignment.id} className="cp-card p-3">
                  <div className="text-xs font-bold uppercase" style={{ color: r.urgency === 'overdue' ? 'var(--cp-danger)' : 'var(--cp-copper-strong)' }}>
                    {r.assignment.subject} · {r.label}
                  </div>
                  <div className="font-semibold">{r.assignment.title}</div>
                  <div className="text-xs" style={{ color: 'var(--cp-muted)' }}>{formatIstDateTime(r.assignment.due_at)}</div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-lg font-bold">Recent Notices</h2>
          {pinned.length === 0 ? (
            <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>No notices posted.</p>
          ) : (
            <ul className="space-y-2">
              {pinned.map((n) => (
                <li key={n.id} className="cp-card p-3">
                  <div className="font-semibold">{n.pinned ? '📌 ' : ''}{n.title}</div>
                  <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>{n.body}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

export function PosterView({
  className,
  joinCode,
  onBack,
}: {
  className: string;
  joinCode: string | null;
  onBack: () => void;
}) {
  const joinUrl = joinCode ? `${window.location.origin}/join?code=${joinCode}` : window.location.origin;

  return (
    <main id="main-content" className="mx-auto min-h-dvh w-full max-w-2xl px-4 py-6">
      <div className="no-print mb-5 flex items-center justify-between gap-2">
        <button type="button" onClick={onBack} className="cp-btn cp-btn-secondary min-h-[40px] px-3 text-sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
        </button>
        <button type="button" onClick={() => window.print()} className="cp-btn cp-btn-primary min-h-[40px] px-3 text-sm">
          <Printer className="h-4 w-4" aria-hidden="true" /> Print A4 Poster
        </button>
      </div>

      <section
        className="cp-card-elevated flex flex-col items-center p-8 text-center sm:p-12"
        style={{ borderTop: '8px solid var(--cp-copper-strong)' }}
      >
        <p className="text-sm font-bold uppercase tracking-widest" style={{ color: 'var(--cp-copper-strong)' }}>
          ClassPulse · One shared brain
        </p>
        <h1 className="mt-2 text-4xl font-extrabold tracking-tight sm:text-5xl">{className}</h1>
        <p className="mt-2 max-w-md text-base" style={{ color: 'var(--cp-muted)' }}>
          Scan with your phone camera to see today&apos;s timetable changes, homework radar, notices, and notes.
        </p>

        <div className="my-8">
          <QrCode value={joinUrl} size={230} label={`Join ${className}`} />
        </div>

        <div
          className="rounded-xl border-2 border-dashed px-6 py-3 font-mono text-3xl font-extrabold tracking-[0.22em]"
          style={{ borderColor: 'var(--cp-copper)', background: 'var(--cp-gold-soft)' }}
        >
          {joinCode ?? 'CREATOR ONLY'}
        </div>

        <p className="mt-4 break-all font-mono text-xs" style={{ color: 'var(--cp-muted)' }}>
          {joinUrl}
        </p>

        <p className="mt-6 text-xs" style={{ color: 'var(--cp-muted)' }}>
          2 taps to join · Nickname + emoji only · No email required · Free &amp; ad-free
        </p>
      </section>
    </main>
  );
}
