import { Copy, Share2 } from 'lucide-react';
import { useMemo } from 'react';
import { buildDigestText, buildWhatsAppShareUrl, shareOrCopyText } from '../../lib/code';
import { formatIstDateLabel, formatTimeShort, getIstDateString, getIstWeekday, getTrustedNowMs, resolveDaySchedule, type ServerClock } from '../../lib/time';
import { rankAssignments } from '../../lib/urgency';
import type { ClassSnapshot } from '../../types';

export function DigestTab({
  snapshot,
  clock,
  onToast,
}: {
  snapshot: ClassSnapshot;
  clock: ServerClock;
  onToast: (msg: string) => void;
}) {
  const nowMs = getTrustedNowMs(clock);
  const tomorrowMs = nowMs + 86_400_000;
  const tomorrowStr = getIstDateString(tomorrowMs);
  const schedule = resolveDaySchedule(tomorrowStr, getIstWeekday(tomorrowMs), snapshot.periods, snapshot.overrides);

  const dueSoon = useMemo(() => {
    return rankAssignments(snapshot.assignments, new Set(), nowMs)
      .filter((r) => r.urgency === 'overdue' || r.urgency === 'due_soon' || r.urgency === 'upcoming')
      .slice(0, 5);
  }, [snapshot.assignments, nowMs]);

  const digestText = useMemo(() => {
    return buildDigestText({
      className: snapshot.classRecord.name,
      dateLabel: formatIstDateLabel(tomorrowStr),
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
      dueTomorrow: dueSoon.map((r) => ({ subject: r.assignment.subject, title: r.assignment.title })),
      notices: snapshot.notices.slice(0, 3).map((n) => ({ title: n.title, pinned: n.pinned })),
      joinUrl: window.location.origin,
    });
  }, [snapshot, tomorrowStr, schedule, dueSoon]);

  return (
    <div className="cp-screen-in space-y-4">
      <div>
        <h2 className="text-xl font-bold">Tomorrow&apos;s Digest</h2>
        <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
          WhatsApp stays the mouth — copy or share this clean summary once every evening.
        </p>
      </div>

      <article className="cp-card p-5">
        <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{digestText}</pre>
      </article>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={async () => {
            const res = await shareOrCopyText(digestText, `${snapshot.classRecord.name} Digest`);
            if (res === 'copied') onToast('Digest copied — paste into WhatsApp!');
            else if (res === 'failed') onToast('Select the text above and copy manually.');
          }}
          className="cp-btn cp-btn-secondary flex-1"
        >
          <Copy className="h-4 w-4" aria-hidden="true" /> Copy text
        </button>
        <a
          href={buildWhatsAppShareUrl(digestText)}
          target="_blank"
          rel="noopener noreferrer"
          className="cp-btn cp-btn-primary flex-1"
        >
          <Share2 className="h-4 w-4" aria-hidden="true" /> Share to WhatsApp
        </a>
      </div>
    </div>
  );
}
