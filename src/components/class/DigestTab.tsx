import { Copy, Link2, Send } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getClassJoinCodeRpc } from '../../lib/api';
import { buildDigestText, shareOrCopyText } from '../../lib/code';
import {
  formatIstDateLabel,
  formatTimeShort,
  getIstDateString,
  getIstWeekday,
  getTrustedNowMs,
  resolveDaySchedule,
  type ServerClock,
} from '../../lib/time';
import {
  buildClassJoinUrl,
  buildWhatsAppDirectUrl,
  filterItemsForSingleDate,
  loadDailyDigestConfig,
  saveDailyDigestConfig,
  type DailyDigestConfig,
} from '../../lib/whatsappDigest';
import type { ClassSnapshot } from '../../types';
import { WhatsAppLinkCard } from './WhatsAppLinkCard';

function istDateWeekday(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return new Date().getDay();
  return getIstWeekday(Date.UTC(y, m - 1, d, 12, 0, 0));
}

export function DigestTab({
  snapshot,
  clock,
  canEdit,
  joinCode: propJoinCode,
  onToast,
}: {
  snapshot: ClassSnapshot;
  clock: ServerClock;
  canEdit?: boolean;
  joinCode?: string | null;
  onToast: (msg: string) => void;
}) {
  const nowMs = getTrustedNowMs(clock);
  const todayStr = getIstDateString(nowMs);
  const classId = snapshot.classRecord.id;
  const isCreator = snapshot.classRecord.my_role === 'creator';
  const showCreatorLink = Boolean(isCreator && !snapshot.classRecord.is_showcase && canEdit !== false);

  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [fetchedCode, setFetchedCode] = useState<string | null>(propJoinCode ?? null);
  const [cfg, setCfg] = useState<DailyDigestConfig>(() => loadDailyDigestConfig(classId));

  useEffect(() => {
    setCfg(loadDailyDigestConfig(classId));
  }, [classId]);

  useEffect(() => {
    if (propJoinCode) {
      setFetchedCode(propJoinCode);
      return;
    }
    if (!isCreator || snapshot.classRecord.is_showcase) return;
    let cancelled = false;
    void getClassJoinCodeRpc(classId)
      .then((c) => {
        if (!cancelled && c) setFetchedCode(c);
      })
      .catch(() => {
        // Fallback to /c/<classId> handled cleanly below
      });
    return () => {
      cancelled = true;
    };
  }, [classId, isCreator, propJoinCode, snapshot.classRecord.is_showcase]);

  const effectiveJoinCode = snapshot.classRecord.is_showcase ? '10-DEMO' : fetchedCode;
  const joinUrl = useMemo(
    () =>
      buildClassJoinUrl(
        window.location.origin,
        classId,
        effectiveJoinCode,
        Boolean(snapshot.classRecord.is_showcase),
      ),
    [classId, effectiveJoinCode, snapshot.classRecord.is_showcase],
  );

  // Strictly single-day schedule, homework & events for `selectedDate` ONLY
  const schedule = useMemo(
    () =>
      resolveDaySchedule(
        selectedDate,
        istDateWeekday(selectedDate),
        snapshot.periods,
        snapshot.overrides,
      ),
    [selectedDate, snapshot.periods, snapshot.overrides],
  );

  const dueThatDay = useMemo(
    () => filterItemsForSingleDate(snapshot.assignments, selectedDate),
    [snapshot.assignments, selectedDate],
  );

  const eventsThatDay = useMemo(
    () =>
      cfg.includeEvents
        ? snapshot.events.filter((ev) => ev.occurs_on === selectedDate)
        : [],
    [snapshot.events, selectedDate, cfg.includeEvents],
  );

  const pinnedNotices = useMemo(
    () =>
      cfg.includePinnedNotices
        ? snapshot.notices.filter((n) => n.pinned).slice(0, 3)
        : [],
    [snapshot.notices, cfg.includePinnedNotices],
  );

  const isTodaySelected = selectedDate === todayStr;
  const digestText = useMemo(
    () =>
      buildDigestText({
        className: snapshot.classRecord.name,
        dateLabel: formatIstDateLabel(selectedDate),
        wholeDayOverride: schedule.wholeDayOverride
          ? {
              kind: schedule.wholeDayOverride.kind as 'holiday' | 'exam',
              subject: schedule.wholeDayOverride.subject,
            }
          : null,
        periods: schedule.periods.map((p) => ({
          start: formatTimeShort(p.start_time),
          subject: p.subject,
          room: p.room,
          note: p.overrideKind ? p.overrideKind.toUpperCase() : null,
        })),
        dueTomorrow: dueThatDay.map((a) => ({ subject: a.subject, title: a.title })),
        dueLabel: isTodaySelected ? 'Due today' : `Due on ${formatIstDateLabel(selectedDate)}`,
        emptyDueText: isTodaySelected ? 'No homework due today 🎉' : 'No homework due this day 🎉',
        events: eventsThatDay.map((ev) => ({ title: ev.title, kind: ev.kind })),
        notices: pinnedNotices.map((n) => ({ title: n.title, pinned: n.pinned })),
        joinUrl,
        joinCode: effectiveJoinCode,
      }),
    [
      snapshot.classRecord.name,
      selectedDate,
      schedule,
      dueThatDay,
      isTodaySelected,
      eventsThatDay,
      pinnedNotices,
      joinUrl,
      effectiveJoinCode,
    ],
  );

  const updateCfg = (patch: Partial<DailyDigestConfig>) => {
    setCfg((prev) => {
      const next = { ...prev, ...patch };
      saveDailyDigestConfig(classId, next);
      return next;
    });
  };

  return (
    <div className="cp-screen-in space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold">
            {isTodaySelected ? "Today's Digest" : 'Single-Day Digest'}
          </h2>
          <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
            Strictly for <strong>{formatIstDateLabel(selectedDate)}</strong> only — never pulls tomorrow&apos;s classes or future homework.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {!isTodaySelected && (
            <button
              type="button"
              onClick={() => setSelectedDate(todayStr)}
              className="cp-btn cp-btn-secondary min-h-[34px] px-2.5 text-xs"
            >
              Today
            </button>
          )}
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) setSelectedDate(e.target.value);
            }}
            aria-label="Pick single digest date"
            className="cp-input min-h-[34px] w-auto px-2.5 py-1 text-xs font-bold"
          />
        </div>
      </div>

      {/* Real Creator WhatsApp Account Linking & Daily Auto-Send */}
      {showCreatorLink && (
        <WhatsAppLinkCard
          classId={classId}
          digestText={digestText}
          includeEvents={cfg.includeEvents}
          includePinnedNotices={cfg.includePinnedNotices}
          onToast={onToast}
        />
      )}

      {/* Direct Class Join Link Chip */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs"
        style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-grad-soft)' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Link2 className="h-4 w-4 shrink-0" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--cp-copper-strong)' }}>
              Direct Class Join Link included
            </p>
            <p className="truncate font-mono text-[11px] font-bold">{joinUrl}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={async () => {
            const res = await shareOrCopyText(joinUrl, `Join ${snapshot.classRecord.name}`);
            if (res === 'copied') onToast('Class join link copied!');
            else if (res === 'failed') onToast('Copy the link manually above.');
          }}
          className="cp-btn cp-btn-secondary min-h-[30px] gap-1 px-2.5 text-[11px]"
        >
          <Copy className="h-3 w-3" aria-hidden="true" /> Copy link
        </button>
      </div>

      {/* Live Single-Day Preview Card */}
      <article className="cp-card p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span
            className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider"
            style={{ background: 'var(--cp-success-soft)', color: 'var(--cp-success)' }}
          >
            Single Day · {selectedDate}
          </span>
          <div className="flex items-center gap-3 text-[11px] font-semibold" style={{ color: 'var(--cp-muted)' }}>
            <label className="inline-flex cursor-pointer items-center gap-1">
              <input
                type="checkbox"
                checked={cfg.includeEvents}
                onChange={(e) => updateCfg({ includeEvents: e.target.checked })}
              />
              Events
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1">
              <input
                type="checkbox"
                checked={cfg.includePinnedNotices}
                onChange={(e) => updateCfg({ includePinnedNotices: e.target.checked })}
              />
              Pinned notices
            </label>
          </div>
        </div>
        <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{digestText}</pre>
      </article>

      {/* Manual Copy / Quick Share */}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={async () => {
            const res = await shareOrCopyText(digestText, `${snapshot.classRecord.name} — ${selectedDate}`);
            if (res === 'copied') onToast('Single-day digest copied!');
            else if (res === 'failed') onToast('Select the text above and copy manually.');
          }}
          className="cp-btn cp-btn-secondary flex-1"
        >
          <Copy className="h-4 w-4" aria-hidden="true" /> Copy text
        </button>
        <a
          href={buildWhatsAppDirectUrl(digestText, null)}
          target="_blank"
          rel="noopener noreferrer"
          className="cp-btn cp-btn-secondary flex-1"
        >
          <Send className="h-4 w-4" aria-hidden="true" /> Quick share
        </a>
      </div>
    </div>
  );
}
