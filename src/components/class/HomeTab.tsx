import {
  AlertCircle,
  Backpack,
  CalendarClock,
  CheckCircle2,
  Copy,
  FileUp,
  Flag,
  HeartHandshake,
  Megaphone,
  MessageCircle,
  MessagesSquare,
  Search,
  Send,
  Share2,
  Sparkles,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { buildDigestText, shareOrCopyText } from '../../lib/code';
import {
  buildClassJoinUrl,
  buildWhatsAppDirectUrl,
  filterItemsForSingleDate,
  getDefaultRecipient,
  loadDailyDigestConfig,
  markDailyDigestSent,
  shouldShowDailyDigestPrompt,
  type DailyDigestConfig,
} from '../../lib/whatsappDigest';
import { useI18n } from '../../lib/i18n';
import { buildSevenDayCrunch } from '../../lib/studentTools';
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
  joinCode,
  onOpenTimetable,
  onOpenRadar,
  onOpenNotes,
  onOpenQuiz,
  onOpenBag,
  onOpenAbsent,
  onOpenChat,
  onOpenAiChat,
  onOpenPdfQuiz,
  onOpenFocus,
  onOpenDigest,
  onOpenSearch,
  onCloneSandbox,
  onToast,
}: {
  snapshot: ClassSnapshot;
  clock: ServerClock;
  canEdit: boolean;
  joinCode?: string | null;
  onOpenTimetable: () => void;
  onOpenRadar: () => void;
  onOpenNotes: () => void;
  onOpenQuiz: () => void;
  onOpenBag: () => void;
  onOpenAbsent: () => void;
  onOpenChat: () => void;
  onOpenAiChat: () => void;
  onOpenPdfQuiz: () => void;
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
  const calmNextStep = ranked.find((r) => r.urgency !== 'done') ?? null;
  const pinnedNotices = snapshot.notices.filter((n) => n.pinned).slice(0, 2);
  const crunch = buildSevenDayCrunch(snapshot.assignments, doneSet, snapshot.events, nowMs);
  const maxCrunchScore = Math.max(3, ...crunch.days.map((d) => d.score));

  const totalHomework = snapshot.assignments.length;
  const doneHomework = snapshot.assignments.filter((a) => doneSet.has(a.id)).length;
  const pctDone = totalHomework > 0 ? Math.round((doneHomework / totalHomework) * 100) : 100;
  const degDone = Math.round((pctDone / 100) * 360);

  const minsLeft = nowNext.now ? Math.max(0, parseTimeToMinutes(nowNext.now.end_time) - nowMinutes) : null;

  const classId = snapshot.classRecord.id;
  const [digestCfg, setDigestCfg] = useState<DailyDigestConfig>(() => loadDailyDigestConfig(classId));

  useEffect(() => {
    setDigestCfg(loadDailyDigestConfig(classId));
  }, [classId]);

  const effectiveJoinCode = snapshot.classRecord.is_showcase ? '10-DEMO' : (joinCode ?? null);
  const classJoinUrl = buildClassJoinUrl(
    typeof window !== 'undefined' ? window.location.origin : 'https://classpulse-blond.vercel.app',
    classId,
    effectiveJoinCode,
    Boolean(snapshot.classRecord.is_showcase),
  );
  const dueTodayOnly = filterItemsForSingleDate(snapshot.assignments, todayStr);
  const eventsTodayOnly = digestCfg.includeEvents
    ? snapshot.events.filter((ev) => ev.occurs_on === todayStr)
    : [];
  const todayDigestText = buildDigestText({
    className: snapshot.classRecord.name,
    dateLabel: formatIstDateLabel(todayStr),
    wholeDayOverride: todaySchedule.wholeDayOverride
      ? {
          kind: todaySchedule.wholeDayOverride.kind as 'holiday' | 'exam',
          subject: todaySchedule.wholeDayOverride.subject,
        }
      : null,
    periods: todaySchedule.periods.map((p) => ({
      start: formatTimeShort(p.start_time),
      subject: p.subject,
      room: p.room,
      note: p.overrideKind ? p.overrideKind.toUpperCase() : null,
    })),
    dueTomorrow: dueTodayOnly.map((a) => ({ subject: a.subject, title: a.title })),
    dueLabel: 'Due today',
    emptyDueText: 'No homework due today 🎉',
    events: eventsTodayOnly.map((ev) => ({ title: ev.title, kind: ev.kind })),
    notices: (digestCfg.includePinnedNotices ? pinnedNotices : []).map((n) => ({
      title: n.title,
      pinned: n.pinned,
    })),
    joinUrl: classJoinUrl,
    joinCode: effectiveJoinCode,
  });

  const defaultWaRecipient = getDefaultRecipient(digestCfg);
  const showDailyReminder = canEdit && shouldShowDailyDigestPrompt(digestCfg, nowMs);

  // Fire one gentle browser notification if already granted and due right now
  useEffect(() => {
    if (!showDailyReminder || typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    const notifKey = `cp.v1.digestNotif.${classId}.${todayStr}`;
    try {
      if (window.sessionStorage.getItem(notifKey)) return;
      window.sessionStorage.setItem(notifKey, '1');
      new Notification(`${snapshot.classRecord.name} — Today's Digest Ready`, {
        body: `Tap to send today's single-day digest${defaultWaRecipient ? ` to ${defaultWaRecipient.label}` : ''} on WhatsApp.`,
      });
    } catch {
      // Ignore notification errors in restricted contexts
    }
  }, [showDailyReminder, classId, todayStr, snapshot.classRecord.name, defaultWaRecipient]);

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
    const res = await shareOrCopyText(todayDigestText, `${snapshot.classRecord.name} — Today's Digest`);
    if (res === 'copied') onToast("Today's digest copied — paste into WhatsApp!");
    else if (res === 'failed') {
      window.open(buildWhatsAppDirectUrl(todayDigestText, defaultWaRecipient), '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="cp-screen-in space-y-5">
      {/* Creator Daily WhatsApp Digest Ready Prompt */}
      {showDailyReminder && (
        <section
          className="cp-card flex flex-wrap items-center justify-between gap-3 border p-3.5 sm:p-4"
          style={{
            borderColor: 'color-mix(in srgb, var(--cp-success) 45%, var(--cp-border))',
            background: 'var(--cp-success-soft)',
          }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <MessageCircle className="h-5 w-5 shrink-0" style={{ color: 'var(--cp-success)' }} aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-black" style={{ color: 'var(--cp-success)' }}>
                Today&apos;s WhatsApp Digest is ready ({digestCfg.sendTime} IST)
              </p>
              <p className="truncate text-[11px]" style={{ color: 'var(--cp-ink)' }}>
                {defaultWaRecipient ? `Target: ${defaultWaRecipient.label}` : 'Pick your group in WhatsApp'} · {todaySchedule.periods.length} periods · {dueTodayOnly.length} due today
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <a
              href={buildWhatsAppDirectUrl(todayDigestText, defaultWaRecipient)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setDigestCfg(markDailyDigestSent(classId, todayStr))}
              className="cp-btn cp-btn-primary min-h-[34px] gap-1 px-3 text-xs"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" /> Send
            </a>
            <button
              type="button"
              onClick={() => setDigestCfg(markDailyDigestSent(classId, todayStr))}
              className="cp-btn cp-btn-secondary min-h-[34px] px-2.5 text-xs"
            >
              Done
            </button>
            <button
              type="button"
              onClick={onOpenDigest}
              className="cp-btn cp-btn-secondary min-h-[34px] px-2.5 text-xs"
            >
              Setup
            </button>
          </div>
        </section>
      )}

      {/* Top Bento Row: Live Now/Next + Homework Completion Ring */}
      <div className="grid gap-3.5 sm:grid-cols-12">
        <section className="cp-card-elevated p-4 sm:col-span-8 sm:p-5" style={{ borderLeft: '4px solid var(--cp-copper)' }}>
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
          <p className="mt-2.5 text-[11px] tabular-nums" style={{ color: 'var(--cp-muted)' }}>
            Synced {new Date(snapshot.fetchedAtMs).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
            {snapshot.classRecord.is_showcase ? ' · Read-only demo' : ' · Spot a mistake? Flag in Timetable'}
          </p>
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

      {/* Real-Life Student Solvers Dock */}
      <div className="cp-grid-frame grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        <button type="button" onClick={onOpenChat} className="cp-grid-cell flex flex-col items-start gap-1.5 p-3.5 text-left">
          <MessagesSquare className="h-5 w-5" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
          <span className="text-xs font-bold">Class Chat</span>
          <span className="text-[11px]" style={{ color: 'var(--cp-muted)' }}>Channels &amp; replies</span>
        </button>
        <button type="button" onClick={onOpenAiChat} className="cp-grid-cell flex flex-col items-start gap-1.5 p-3.5 text-left">
          <Sparkles className="h-5 w-5" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
          <span className="text-xs font-bold">AI Chat</span>
          <span className="text-[11px]" style={{ color: 'var(--cp-muted)' }}>Ask anything</span>
        </button>
        <button type="button" onClick={onOpenPdfQuiz} className="cp-grid-cell flex flex-col items-start gap-1.5 p-3.5 text-left">
          <FileUp className="h-5 w-5" style={{ color: 'var(--cp-success)' }} aria-hidden="true" />
          <span className="text-xs font-bold">PDF → Quiz</span>
          <span className="text-[11px]" style={{ color: 'var(--cp-muted)' }}>Offline or AI</span>
        </button>
        <button type="button" onClick={onOpenBag} className="cp-grid-cell flex flex-col items-start gap-1.5 p-3.5 text-left">
          <Backpack className="h-5 w-5" style={{ color: 'var(--cp-gold)' }} aria-hidden="true" />
          <span className="text-xs font-bold">Pack Bag</span>
          <span className="text-[11px]" style={{ color: 'var(--cp-muted)' }}>Tomorrow&apos;s books</span>
        </button>
        <button type="button" onClick={onOpenAbsent} className="cp-grid-cell flex flex-col items-start gap-1.5 p-3.5 text-left">
          <HeartHandshake className="h-5 w-5" style={{ color: 'var(--cp-danger)' }} aria-hidden="true" />
          <span className="text-xs font-bold">I Was Absent</span>
          <span className="text-[11px]" style={{ color: 'var(--cp-muted)' }}>1-tap catch-up</span>
        </button>
        <button type="button" onClick={onOpenFocus} className="cp-grid-cell flex flex-col items-start gap-1.5 p-3.5 text-left">
          <Wind className="h-5 w-5" style={{ color: 'var(--cp-info)' }} aria-hidden="true" />
          <span className="text-xs font-bold">Calm Reset</span>
          <span className="text-[11px]" style={{ color: 'var(--cp-muted)' }}>Breath &amp; timer</span>
        </button>
      </div>

      {/* Gentle "One Calm Next Step" Anti-Overwhelm Card */}
      <section className="cp-card flex flex-wrap items-center justify-between gap-3 p-4" style={{ background: 'var(--cp-grad-soft)' }}>
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--cp-copper-strong)' }}>
            One Calm Next Step
          </p>
          {calmNextStep ? (
            <>
              <p className="truncate text-sm font-bold">{calmNextStep.assignment.title}</p>
              <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
                Ignore the big list for 10 minutes — start just with <strong>{calmNextStep.assignment.subject}</strong> ({calmNextStep.label}).
              </p>
            </>
          ) : (
            <p className="text-xs font-medium" style={{ color: 'var(--cp-muted)' }}>
              All caught up! Take a gentle break, try a quick PDF quiz, or breathe easy today.
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button type="button" onClick={onOpenFocus} className="cp-btn cp-btn-primary min-h-[36px] px-3 text-xs">
            <Wind className="h-3.5 w-3.5" aria-hidden="true" /> Just 10m Focus
          </button>
          <button type="button" onClick={onOpenQuiz} className="cp-btn cp-btn-secondary min-h-[36px] px-3 text-xs">
            Quizzes
          </button>
          <button type="button" onClick={onOpenSearch} className="cp-btn cp-btn-secondary min-h-[36px] px-3 text-xs" aria-label="Quick search">
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* 7-Day Crunch Meter (Panic Preventer) */}
      <section className="cp-card space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--cp-copper-strong)' }}>
              7-Day Crunch Meter
            </p>
            <h2 className="text-sm font-bold">Spot heavy exam &amp; homework weeks early</h2>
          </div>
          <button type="button" onClick={onOpenRadar} className="text-xs font-semibold underline" style={{ color: 'var(--cp-copper-strong)' }}>
            Open Radar
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 pt-1 sm:gap-1.5">
          {crunch.days.map((d) => {
            const pct = Math.max(14, Math.round((d.score / maxCrunchScore) * 100));
            const color =
              d.level === 'heavy'
                ? 'var(--cp-danger)'
                : d.level === 'medium'
                  ? 'var(--cp-gold)'
                  : d.level === 'light'
                    ? 'var(--cp-info)'
                    : 'var(--cp-success)';
            return (
              <button
                key={d.date}
                type="button"
                onClick={onOpenRadar}
                className="flex flex-col items-center gap-1.5 rounded-lg p-1.5 transition hover:opacity-90"
                style={{ background: 'var(--cp-surface-alt)' }}
                title={`${d.shortDay} ${d.dayNum}: ${d.assignmentsDue.length} HW, ${d.exams.length} exams`}
              >
                <div className="flex h-12 w-full items-end justify-center">
                  <div
                    className="w-full max-w-[20px] rounded-t-md transition-all"
                    style={{ height: `${pct}%`, background: color, opacity: d.score === 0 ? 0.35 : 0.92 }}
                  />
                </div>
                <span className="font-mono text-[10px] font-bold leading-none">{d.shortDay.slice(0, 3)}</span>
                <span className="text-[10px] tabular-nums leading-none" style={{ color: 'var(--cp-muted)' }}>
                  {d.score === 0 ? '—' : `${d.score}`}
                </span>
              </button>
            );
          })}
        </div>
        <p className="rounded-lg px-3 py-2 text-xs leading-relaxed" style={{ background: 'var(--cp-grad-soft)', color: 'var(--cp-ink)' }}>
          {crunch.nudge}
        </p>
      </section>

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

      {/* Today's Single-Day Digest shortcut */}
      <section className="cp-card flex flex-wrap items-center justify-between gap-3 p-4" style={{ background: 'var(--cp-grad-soft)' }}>
        <div>
          <h2 className="text-sm font-bold">Today&apos;s Digest</h2>
          <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
            {todaySchedule.wholeDayOverride
              ? `[${todaySchedule.wholeDayOverride.kind.toUpperCase()}] ${todaySchedule.wholeDayOverride.subject}`
              : `${todaySchedule.periods.length} periods · ${dueTodayOnly.length} due today`}
          </p>
        </div>
        <button type="button" onClick={onOpenDigest} className="cp-btn cp-btn-secondary min-h-[38px] px-3 text-xs">
          <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Preview &amp; WhatsApp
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
