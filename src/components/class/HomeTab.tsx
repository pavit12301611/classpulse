import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Copy,
  Flag,
  FlaskConical,
  Megaphone,
  Search,
  Share2,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useState } from 'react';
import { buildDigestText, buildWhatsAppShareUrl, shareOrCopyText } from '../../lib/code';
import { useI18n } from '../../lib/i18n';
import {
  formatIstDateLabel,
  formatTimeShort,
  getIstDateString,
  getIstMinutesOfDay,
  getIstWeekday,
  getNowAndNext,
  getTrustedNowMs,
  parseTimeToMinutes,
  resolveDaySchedule,
  type ServerClock,
} from '../../lib/time';
import { rankAssignments } from '../../lib/urgency';
import type { ClassSnapshot } from '../../types';

export function HomeTab({
  snapshot,
  clock,
  canEdit,
  onOpenTimetable,
  onOpenRadar,
  onOpenNotes,
  onOpenQuiz,
  onOpenFocus,
  onOpenDigest,
  onOpenSearch,
  onCloneSandbox,
  onToast,
}: {
  snapshot: ClassSnapshot;
  clock: ServerClock;
  canEdit: boolean;
  onOpenTimetable: () => void;
  onOpenRadar: () => void;
  onOpenNotes: () => void;
  onOpenQuiz: () => void;
  onOpenFocus: () => void;
  onOpenDigest: () => void;
  onOpenSearch: () => void;
  onCloneSandbox: () => void;
  onToast: (msg: string) => void;
}) {
  const { t } = useI18n();
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const nowMs = getTrustedNowMs(clock);
  const nowMinutes = getIstMinutesOfDay(nowMs);
  const todayStr = getIstDateString(nowMs);
  const todaySchedule = resolveDaySchedule(todayStr, getIstWeekday(nowMs), snapshot.periods, snapshot.overrides);
  const nowNext = getNowAndNext(todaySchedule, nowMinutes);

  const doneSet = new Set(snapshot.doneIds);
  const ranked = rankAssignments(snapshot.assignments, doneSet, nowMs);
  const urgent = ranked.filter((r) => r.urgency === 'overdue' || r.urgency === 'due_soon').slice(0, 3);
  const pinnedNotices = snapshot.notices.filter((n) => n.pinned).slice(0, 2);

  const totalHomework = snapshot.assignments.length;
  const doneHomework = snapshot.assignments.filter((a) => doneSet.has(a.id)).length;
  const pctDone = totalHomework > 0 ? Math.round((doneHomework / totalHomework) * 100) : 100;
  const degDone = Math.round((pctDone / 100) * 360);

  const minsLeft = nowNext.now ? Math.max(0, parseTimeToMinutes(nowNext.now.end_time) - nowMinutes) : null;

  const tomorrowMs = nowMs + 86_400_000;
  const tomorrowStr = getIstDateString(tomorrowMs);
  const tomorrowSched = resolveDaySchedule(tomorrowStr, getIstWeekday(tomorrowMs), snapshot.periods, snapshot.overrides);

  const speakNotice = (id: string, text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onToast('Read aloud is not supported on this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    if (speakingId === id) {
      setSpeakingId(null);
      return;
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.95;
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(id);
    window.speechSynthesis.speak(utter);
  };

  const shareTodayDigest = async () => {
    const text = buildDigestText({
      className: snapshot.classRecord.name,
      dateLabel: formatIstDateLabel(tomorrowStr),
      wholeDayOverride: tomorrowSched.wholeDayOverride
        ? {
            kind: tomorrowSched.wholeDayOverride.kind as 'holiday' | 'exam',
            subject: tomorrowSched.wholeDayOverride.subject,
          }
        : null,
      periods: tomorrowSched.periods.map((p) => ({
        start: formatTimeShort(p.start_time),
        subject: p.subject,
        room: p.room,
        note: p.overrideKind ? p.overrideKind.toUpperCase() : null,
      })),
      dueTomorrow: urgent.map((r) => ({ subject: r.assignment.subject, title: r.assignment.title })),
      notices: snapshot.notices.slice(0, 3).map((n) => ({ title: n.title, pinned: n.pinned })),
      joinUrl: window.location.origin,
    });
    const res = await shareOrCopyText(text, `${snapshot.classRecord.name} Digest`);
    if (res === 'copied') onToast('Digest copied — paste into WhatsApp!');
    else if (res === 'failed') window.open(buildWhatsAppShareUrl(text), '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="cp-screen-in space-y-5">
      {/* Top Bento Row: Live Now/Next + Homework Completion Ring */}
      <div className="grid gap-3.5 sm:grid-cols-12">
        <section className="cp-card-elevated p-5 sm:col-span-8" style={{ borderLeft: '4px solid var(--cp-copper)' }}>
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--cp-copper-strong)' }}>
              <span className="cp-live-dot h-2 w-2 rounded-full" style={{ background: 'var(--cp-success)' }} />
              {formatIstDateLabel(todayStr)}
            </span>
            {minsLeft !== null && (
              <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums" style={{ background: 'var(--cp-grad-soft)', color: 'var(--cp-copper-strong)' }}>
                {minsLeft}m left
              </span>
            )}
            {clock.isStale && (
              <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: 'var(--cp-gold-soft)' }}>
                <AlertCircle className="h-3 w-3" aria-hidden="true" /> times approx
              </span>
            )}
          </div>

          {nowNext.status === 'holiday' || nowNext.status === 'exam' ? (
            <div>
              <p className="text-xs font-bold uppercase" style={{ color: 'var(--cp-gold)' }}>{nowNext.status.toUpperCase()}</p>
              <h2 className="text-2xl font-extrabold">{todaySchedule.wholeDayOverride?.subject || 'Schedule adjusted'}</h2>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>{t('nowLabel')}</p>
                {nowNext.now ? (
                  <>
                    <p className="text-2xl font-extrabold tracking-tight">{nowNext.now.subject}</p>
                    <p className="text-xs font-medium tabular-nums" style={{ color: 'var(--cp-muted)' }}>
                      {formatTimeShort(nowNext.now.start_time)} – {formatTimeShort(nowNext.now.end_time)}
                      {nowNext.now.room ? ` · ${nowNext.now.room}` : ''}
                    </p>
                    {nowNext.now.overrideKind && (
                      <span className="mt-1.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase" style={{ background: 'var(--cp-gold-soft)' }}>
                        {nowNext.now.overrideKind}
                      </span>
                    )}
                  </>
                ) : (
                  <p className="text-base font-bold" style={{ color: 'var(--cp-muted)' }}>
                    {nowNext.status === 'before_school'
                      ? 'Before first bell'
                      : nowNext.status === 'break'
                        ? 'Short break'
                        : nowNext.status === 'after_school'
                          ? 'Classes done for today'
                          : 'No periods scheduled'}
                  </p>
                )}
              </div>

              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>{t('nextLabel')}</p>
                {nowNext.next ? (
                  <>
                    <p className="text-xl font-bold">{nowNext.next.subject}</p>
                    <p className="text-xs tabular-nums" style={{ color: 'var(--cp-muted)' }}>
                      {formatTimeShort(nowNext.next.start_time)}
                      {nowNext.next.room ? ` · ${nowNext.next.room}` : ''}
                    </p>
                  </>
                ) : (
                  <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>Check tomorrow&apos;s plan below.</p>
                )}
              </div>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={onOpenTimetable} className="cp-btn cp-btn-secondary min-h-[38px] px-3 text-xs">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              {canEdit ? t('adjustToday') : t('navTimetable')}
            </button>
            <button type="button" onClick={shareTodayDigest} className="cp-btn cp-btn-primary min-h-[38px] px-3 text-xs">
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" /> {t('shareWhatsApp')}
            </button>
            {snapshot.classRecord.is_showcase && (
              <button type="button" onClick={onCloneSandbox} className="cp-btn cp-btn-gold min-h-[38px] px-3 text-xs">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> {t('makeItYours')}
              </button>
            )}
          </div>
        </section>

        {/* Progress Ring Card */}
        <button
          type="button"
          onClick={onOpenRadar}
          className="cp-card cp-card-interactive flex flex-col items-center justify-center gap-2 p-5 text-center sm:col-span-4"
        >
          <div
            className="flex h-20 w-20 items-center justify-center rounded-full"
            style={{
              background: `conic-gradient(var(--cp-success) ${degDone}deg, var(--cp-surface-alt) ${degDone}deg)`,
              padding: '6px',
            }}
          >
            <div className="flex h-full w-full items-center justify-center rounded-full text-lg font-extrabold tabular-nums" style={{ background: 'var(--cp-surface)' }}>
              {pctDone}%
            </div>
          </div>
          <div>
            <p className="text-sm font-bold">Homework done</p>
            <p className="text-xs tabular-nums" style={{ color: 'var(--cp-muted)' }}>
              {doneHomework} of {totalHomework} completed
            </p>
          </div>
        </button>
      </div>

      {/* Quick Tools Action Dock */}
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
        <button type="button" onClick={onOpenFocus} className="cp-card cp-card-interactive flex flex-col items-center gap-1.5 p-3.5 text-center">
          <Timer className="h-5 w-5" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
          <span className="text-xs font-bold">Focus 25m</span>
        </button>
        <button type="button" onClick={onOpenQuiz} className="cp-card cp-card-interactive flex flex-col items-center gap-1.5 p-3.5 text-center">
          <FlaskConical className="h-5 w-5" style={{ color: 'var(--cp-gold)' }} aria-hidden="true" />
          <span className="text-xs font-bold">Flashcards</span>
        </button>
        <button type="button" onClick={onOpenSearch} className="cp-card cp-card-interactive flex flex-col items-center gap-1.5 p-3.5 text-center">
          <Search className="h-5 w-5" style={{ color: 'var(--cp-info)' }} aria-hidden="true" />
          <span className="text-xs font-bold">Search</span>
        </button>
        <button type="button" onClick={onOpenDigest} className="cp-card cp-card-interactive hidden flex-col items-center gap-1.5 p-3.5 text-center sm:flex">
          <Copy className="h-5 w-5" style={{ color: 'var(--cp-success)' }} aria-hidden="true" />
          <span className="text-xs font-bold">Digest</span>
        </button>
      </div>

      {/* Urgent Deadlines */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-base font-bold">Deadline Radar</h2>
          <button type="button" onClick={onOpenRadar} className="text-xs font-semibold underline" style={{ color: 'var(--cp-copper-strong)' }}>
            View all ({snapshot.assignments.length})
          </button>
        </div>
        {urgent.length === 0 ? (
          <div className="cp-card flex items-center gap-2.5 p-4 text-sm" style={{ color: 'var(--cp-success)', background: 'var(--cp-success-soft)' }}>
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {t('noAssignments')}
          </div>
        ) : (
          <div className="space-y-2">
            {urgent.map((r) => (
              <button
                key={r.assignment.id}
                type="button"
                onClick={onOpenRadar}
                className="cp-card cp-card-interactive flex w-full items-center justify-between gap-3 p-3.5 text-left"
              >
                <div>
                  <span
                    className="text-[11px] font-bold uppercase tracking-wide"
                    style={{ color: r.urgency === 'overdue' ? 'var(--cp-danger)' : 'var(--cp-copper-strong)' }}
                  >
                    {r.assignment.subject} · {r.label}
                  </span>
                  <div className="font-semibold">{r.assignment.title}</div>
                </div>
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ background: r.urgency === 'overdue' ? 'var(--cp-danger)' : 'var(--cp-gold)' }}
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Pinned Notices */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-base font-bold">
            <Megaphone className="h-4 w-4" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
            Pinned Notices
          </h2>
          <button type="button" onClick={onOpenNotes} className="text-xs font-semibold underline" style={{ color: 'var(--cp-copper-strong)' }}>
            Notes &amp; notices
          </button>
        </div>
        {pinnedNotices.length === 0 ? (
          <div className="cp-card p-4 text-sm" style={{ color: 'var(--cp-muted)' }}>{t('noNotices')}</div>
        ) : (
          <div className="space-y-2">
            {pinnedNotices.map((n) => (
              <article key={n.id} className="cp-card p-4">
                <div className="mb-1 flex items-start justify-between gap-2">
                  <h3 className="font-bold">📌 {n.title}</h3>
                  <button
                    type="button"
                    onClick={() => speakNotice(n.id, `${n.title}. ${n.body}`)}
                    className="cp-btn cp-btn-secondary min-h-[36px] shrink-0 px-2.5 text-xs"
                    aria-label={speakingId === n.id ? t('stopReading') : t('readAloud')}
                  >
                    {speakingId === n.id ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                    {speakingId === n.id ? t('stopReading') : t('readAloud')}
                  </button>
                </div>
                <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>{n.body}</p>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Tomorrow Digest shortcut */}
      <section className="cp-card flex flex-wrap items-center justify-between gap-3 p-4" style={{ background: 'var(--cp-grad-soft)' }}>
        <div>
          <h2 className="text-sm font-bold">Tomorrow&apos;s Digest</h2>
          <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
            {tomorrowSched.wholeDayOverride
              ? `[${tomorrowSched.wholeDayOverride.kind.toUpperCase()}] ${tomorrowSched.wholeDayOverride.subject}`
              : `${tomorrowSched.periods.length} periods · ${urgent.length} urgent items`}
          </p>
        </div>
        <button type="button" onClick={onOpenDigest} className="cp-btn cp-btn-secondary min-h-[38px] px-3 text-xs">
          <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Preview &amp; share
        </button>
      </section>

      {todaySchedule.periods.some((p) => p.flagged) && (
        <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--cp-muted)' }}>
          <Flag className="h-3.5 w-3.5" aria-hidden="true" /> One or more timetable periods are flagged for review.
        </div>
      )}
    </div>
  );
}
