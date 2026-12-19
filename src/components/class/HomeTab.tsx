import { AlertCircle, CalendarClock, Copy, Flag, Megaphone, Share2, Sparkles, Volume2, VolumeX } from 'lucide-react';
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
  onOpenDigest,
  onCloneSandbox,
  onToast,
}: {
  snapshot: ClassSnapshot;
  clock: ServerClock;
  canEdit: boolean;
  onOpenTimetable: () => void;
  onOpenRadar: () => void;
  onOpenNotes: () => void;
  onOpenDigest: () => void;
  onCloneSandbox: () => void;
  onToast: (msg: string) => void;
}) {
  const { t } = useI18n();
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const nowMs = getTrustedNowMs(clock);
  const todayStr = getIstDateString(nowMs);
  const todaySchedule = resolveDaySchedule(todayStr, getIstWeekday(nowMs), snapshot.periods, snapshot.overrides);
  const nowNext = getNowAndNext(todaySchedule, getIstMinutesOfDay(nowMs));

  const doneSet = new Set(snapshot.doneIds);
  const ranked = rankAssignments(snapshot.assignments, doneSet, nowMs);
  const urgent = ranked.filter((r) => r.urgency === 'overdue' || r.urgency === 'due_soon').slice(0, 3);
  const pinnedNotices = snapshot.notices.filter((n) => n.pinned).slice(0, 2);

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
      {/* Now / Next Hero Card */}
      <section className="cp-card p-5" style={{ borderLeft: '4px solid var(--cp-copper-strong)' }}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--cp-copper-strong)' }}>
            {formatIstDateLabel(todayStr)}
          </span>
          {clock.isStale && (
            <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: 'var(--cp-gold-soft)' }}>
              <AlertCircle className="h-3 w-3" aria-hidden="true" /> times approximate
            </span>
          )}
        </div>

        {nowNext.status === 'holiday' || nowNext.status === 'exam' ? (
          <div>
            <p className="text-xs font-bold uppercase" style={{ color: 'var(--cp-gold)' }}>
              {nowNext.status.toUpperCase()}
            </p>
            <h2 className="text-2xl font-extrabold">{todaySchedule.wholeDayOverride?.subject || 'Schedule adjusted'}</h2>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>
                {t('nowLabel')}
              </p>
              {nowNext.now ? (
                <>
                  <p className="text-xl font-extrabold">{nowNext.now.subject}</p>
                  <p className="text-sm tabular-nums" style={{ color: 'var(--cp-muted)' }}>
                    {formatTimeShort(nowNext.now.start_time)} – {formatTimeShort(nowNext.now.end_time)}
                    {nowNext.now.room ? ` · ${nowNext.now.room}` : ''}
                  </p>
                  {nowNext.now.overrideKind && (
                    <span className="mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold uppercase" style={{ background: 'var(--cp-gold-soft)' }}>
                      {nowNext.now.overrideKind}
                    </span>
                  )}
                </>
              ) : (
                <p className="text-base font-semibold" style={{ color: 'var(--cp-muted)' }}>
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
              <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>
                {t('nextLabel')}
              </p>
              {nowNext.next ? (
                <>
                  <p className="text-xl font-bold">{nowNext.next.subject}</p>
                  <p className="text-sm tabular-nums" style={{ color: 'var(--cp-muted)' }}>
                    {formatTimeShort(nowNext.next.start_time)}
                    {nowNext.next.room ? ` · ${nowNext.next.room}` : ''}
                  </p>
                </>
              ) : (
                <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
                  Check tomorrow&apos;s plan below.
                </p>
              )}
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={onOpenTimetable} className="cp-btn cp-btn-secondary min-h-[40px] px-3 text-sm">
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
            {canEdit ? t('adjustToday') : t('navTimetable')}
          </button>
          <button type="button" onClick={shareTodayDigest} className="cp-btn cp-btn-primary min-h-[40px] px-3 text-sm">
            <Share2 className="h-4 w-4" aria-hidden="true" /> {t('shareWhatsApp')}
          </button>
          {snapshot.classRecord.is_showcase && (
            <button type="button" onClick={onCloneSandbox} className="cp-btn cp-btn-gold min-h-[40px] px-3 text-sm">
              <Sparkles className="h-4 w-4" aria-hidden="true" /> {t('makeItYours')}
            </button>
          )}
        </div>
      </section>

      {/* Urgent Deadlines snapshot */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-base font-bold">Deadline Radar</h2>
          <button type="button" onClick={onOpenRadar} className="text-xs font-semibold underline" style={{ color: 'var(--cp-copper-strong)' }}>
            View all ({snapshot.assignments.length})
          </button>
        </div>
        {urgent.length === 0 ? (
          <div className="cp-card p-4 text-sm" style={{ color: 'var(--cp-muted)' }}>
            {t('noAssignments')}
          </div>
        ) : (
          <div className="space-y-2">
            {urgent.map((r) => (
              <button
                key={r.assignment.id}
                type="button"
                onClick={onOpenRadar}
                className="cp-card flex w-full items-center justify-between gap-3 p-3.5 text-left transition hover:opacity-95"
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

      {/* Pinned Notices with on-device Read Aloud */}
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
          <div className="cp-card p-4 text-sm" style={{ color: 'var(--cp-muted)' }}>
            {t('noNotices')}
          </div>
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
      <section className="cp-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="text-sm font-bold">Tomorrow&apos;s Digest</h2>
          <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
            {tomorrowSched.wholeDayOverride
              ? `[${tomorrowSched.wholeDayOverride.kind.toUpperCase()}] ${tomorrowSched.wholeDayOverride.subject}`
              : `${tomorrowSched.periods.length} periods · ${urgent.length} urgent items`}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onOpenDigest} className="cp-btn cp-btn-secondary min-h-[40px] px-3 text-xs">
            <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Preview
          </button>
        </div>
      </section>

      {todaySchedule.periods.some((p) => p.flagged) && (
        <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--cp-muted)' }}>
          <Flag className="h-3.5 w-3.5" aria-hidden="true" /> One or more timetable periods are flagged for review.
        </div>
      )}
    </div>
  );
}
