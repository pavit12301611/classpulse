import {
  Bell,
  Check,
  Copy,
  Link2,
  MessageCircle,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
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
  getDefaultRecipient,
  loadDailyDigestConfig,
  markDailyDigestSent,
  sanitizeWhatsAppGroupLink,
  sanitizeWhatsAppPhone,
  saveDailyDigestConfig,
  type DailyDigestConfig,
  type WhatsAppRecipient,
} from '../../lib/whatsappDigest';
import type { ClassSnapshot } from '../../types';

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
  const showSenderControls = Boolean(isCreator || canEdit);

  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [fetchedCode, setFetchedCode] = useState<string | null>(propJoinCode ?? null);
  const [cfg, setCfg] = useState<DailyDigestConfig>(() => loadDailyDigestConfig(classId));

  // Add recipient form state
  const [recKind, setRecKind] = useState<'group' | 'contact'>('group');
  const [recLabel, setRecLabel] = useState('');
  const [recValue, setRecValue] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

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

  const defaultRecipient = getDefaultRecipient(cfg);
  const waSendUrl = buildWhatsAppDirectUrl(digestText, defaultRecipient);
  const sentToday = cfg.lastSentDate === todayStr;

  const updateCfg = (patch: Partial<DailyDigestConfig>) => {
    setCfg((prev) => {
      const next = { ...prev, ...patch };
      saveDailyDigestConfig(classId, next);
      return next;
    });
  };

  const handleAddRecipient = (e: React.FormEvent) => {
    e.preventDefault();
    const label = recLabel.trim();
    if (!label) {
      onToast('Enter a name for this contact or group.');
      return;
    }
    let newRec: WhatsAppRecipient;
    if (recKind === 'contact') {
      const phone = sanitizeWhatsAppPhone(recValue);
      if (phone.length < 11) {
        onToast('Enter a valid WhatsApp number (e.g. 9876543210 or 919876543210).');
        return;
      }
      newRec = {
        id: `wa-${Date.now()}`,
        label,
        kind: 'contact',
        phone,
      };
    } else {
      const cleanedLink = recValue.trim() ? sanitizeWhatsAppGroupLink(recValue) : undefined;
      if (recValue.trim() && !cleanedLink) {
        onToast('Use an official https://chat.whatsapp.com/... group invite link or leave blank.');
        return;
      }
      newRec = {
        id: `wa-${Date.now()}`,
        label,
        kind: 'group',
        groupLink: cleanedLink,
      };
    }
    const nextRecipients = [...cfg.recipients, newRec];
    updateCfg({
      recipients: nextRecipients,
      defaultRecipientId: cfg.defaultRecipientId ?? newRec.id,
    });
    setRecLabel('');
    setRecValue('');
    setShowAddForm(false);
    onToast(`Saved "${newRec.label}" for daily digest!`);
  };

  const handleRemoveRecipient = (id: string) => {
    const nextRecipients = cfg.recipients.filter((r) => r.id !== id);
    updateCfg({
      recipients: nextRecipients,
      defaultRecipientId:
        cfg.defaultRecipientId === id ? (nextRecipients[0]?.id ?? null) : cfg.defaultRecipientId,
    });
  };

  const handleEnableNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      onToast('Browser notifications are not supported on this device.');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      onToast('Daily reminder notifications enabled!');
    } else {
      onToast('Notifications blocked — in-app reminder banner will still show.');
    }
  };

  const handleSendClick = () => {
    if (isTodaySelected) {
      setCfg(markDailyDigestSent(classId, todayStr));
    }
    onToast(
      defaultRecipient?.kind === 'contact'
        ? `Opening chat with ${defaultRecipient.label} on WhatsApp…`
        : defaultRecipient
          ? `Select "${defaultRecipient.label}" in WhatsApp & tap Send!`
          : 'Pick your class group in WhatsApp & tap Send!',
    );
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

      {/* Primary Send Actions */}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={async () => {
            const res = await shareOrCopyText(digestText, `${snapshot.classRecord.name} — ${selectedDate}`);
            if (res === 'copied') onToast('Single-day digest copied — paste into WhatsApp!');
            else if (res === 'failed') onToast('Select the text above and copy manually.');
          }}
          className="cp-btn cp-btn-secondary flex-1"
        >
          <Copy className="h-4 w-4" aria-hidden="true" /> Copy text
        </button>
        <a
          href={waSendUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleSendClick}
          className="cp-btn cp-btn-primary flex-1"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          {defaultRecipient ? `Send to ${defaultRecipient.label}` : 'Send on WhatsApp'}
        </a>
      </div>

      {/* Creator Phone WhatsApp Daily Sender Mode */}
      {showSenderControls && (
        <section className="cp-card space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <MessageCircle className="h-4 w-4" style={{ color: 'var(--cp-success)' }} aria-hidden="true" />
                <h3 className="text-sm font-black">Creator WhatsApp Daily Mode</h3>
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-black uppercase"
                  style={{
                    background: cfg.enabled ? 'var(--cp-success-soft)' : 'var(--cp-surface-alt)',
                    color: cfg.enabled ? 'var(--cp-success)' : 'var(--cp-muted)',
                  }}
                >
                  {cfg.enabled ? 'Active' : 'Off'}
                </span>
              </div>
              <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
                Save your WhatsApp number, choose a group or contact, and get a daily 1-tap send prompt from your phone.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-extrabold">
              <input
                type="checkbox"
                checked={cfg.enabled}
                onChange={(e) => {
                  const nextOn = e.target.checked;
                  updateCfg({ enabled: nextOn });
                  onToast(nextOn ? `Daily digest reminder ON for ${cfg.sendTime} IST` : 'Daily digest reminder paused');
                }}
              />
              Daily prompt
            </label>
          </div>

          {/* Honest WhatsApp Safety Notice */}
          <div
            className="flex items-start gap-2 rounded-xl border p-3 text-[11px] leading-relaxed"
            style={{
              borderColor: 'var(--cp-border)',
              background: 'var(--cp-surface-alt)',
              color: 'var(--cp-muted)',
            }}
          >
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-success)' }} aria-hidden="true" />
            <span>
              <strong>Safe official mode (zero ban risk):</strong> WhatsApp prohibits browsers from silently auto-sending into personal accounts or groups. ClassPulse stores your targets locally on this phone and opens official WhatsApp pre-filled with <strong>that single day&apos;s digest</strong> at your chosen time — just tap Send!
            </span>
          </div>

          {/* Creator WhatsApp Number + Daily Time */}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="font-bold">Your linked WhatsApp number (optional)</span>
              <input
                type="tel"
                value={cfg.linkedPhone}
                onChange={(e) => updateCfg({ linkedPhone: sanitizeWhatsAppPhone(e.target.value) })}
                placeholder="e.g. 919876543210"
                className="cp-input font-mono text-xs"
              />
              <span className="block text-[10px]" style={{ color: 'var(--cp-muted)' }}>
                Saved on this device only (not sent to our servers).
              </span>
            </label>
            <div className="space-y-1 text-xs">
              <span className="block font-bold">Daily send reminder time (IST)</span>
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={cfg.sendTime}
                  onChange={(e) => updateCfg({ sendTime: e.target.value || '07:30' })}
                  className="cp-input flex-1 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => void handleEnableNotifications()}
                  className="cp-btn cp-btn-secondary min-h-[38px] gap-1 px-2.5 text-[11px]"
                  title="Allow browser notification"
                >
                  <Bell className="h-3.5 w-3.5" aria-hidden="true" /> Alert
                </button>
              </div>
              {sentToday && (
                <div className="flex items-center justify-between text-[10px] font-bold" style={{ color: 'var(--cp-success)' }}>
                  <span className="inline-flex items-center gap-1">
                    <Check className="h-3 w-3" /> Sent today ({todayStr})
                  </span>
                  <button
                    type="button"
                    onClick={() => updateCfg({ lastSentDate: null })}
                    className="underline"
                    style={{ color: 'var(--cp-muted)' }}
                  >
                    Reset
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Saved Recipients / Groups */}
          <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--cp-border)' }}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>
                Send to (Group or Contact)
              </p>
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="cp-btn cp-btn-secondary min-h-[30px] gap-1 px-2.5 text-[11px]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add target
              </button>
            </div>

            {showAddForm && (
              <form onSubmit={handleAddRecipient} className="space-y-2 rounded-2xl border p-3" style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-alt)' }}>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setRecKind('group');
                      setRecValue('');
                    }}
                    className={`cp-btn min-h-[32px] flex-1 gap-1 text-xs ${recKind === 'group' ? 'cp-btn-primary' : 'cp-btn-secondary'}`}
                  >
                    <Users className="h-3.5 w-3.5" /> Group
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRecKind('contact');
                      setRecValue('');
                    }}
                    className={`cp-btn min-h-[32px] flex-1 gap-1 text-xs ${recKind === 'contact' ? 'cp-btn-primary' : 'cp-btn-secondary'}`}
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Contact
                  </button>
                </div>
                <input
                  value={recLabel}
                  onChange={(e) => setRecLabel(e.target.value)}
                  placeholder={recKind === 'group' ? 'Group name (e.g. Class 10-B Official)' : 'Contact name (e.g. Rohit CR)'}
                  className="cp-input text-xs"
                  required
                />
                <input
                  value={recValue}
                  onChange={(e) => setRecValue(e.target.value)}
                  placeholder={
                    recKind === 'group'
                      ? 'Optional invite link (https://chat.whatsapp.com/...)'
                      : 'WhatsApp number (e.g. 9876543210)'
                  }
                  className="cp-input font-mono text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowAddForm(false)} className="cp-btn cp-btn-secondary min-h-[32px] px-3 text-xs">
                    Cancel
                  </button>
                  <button type="submit" className="cp-btn cp-btn-primary min-h-[32px] px-3 text-xs">
                    Save target
                  </button>
                </div>
              </form>
            )}

            {cfg.recipients.length === 0 ? (
              <p className="rounded-xl border p-3 text-center text-xs" style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}>
                No saved group or contact yet — tap <strong>Add target</strong> above, or just tap <strong>Send on WhatsApp</strong> to pick any group.
              </p>
            ) : (
              <div className="space-y-1.5">
                {cfg.recipients.map((rec) => {
                  const selected = defaultRecipient?.id === rec.id;
                  const directHref = buildWhatsAppDirectUrl(digestText, rec);
                  return (
                    <div
                      key={rec.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-xs"
                      style={{
                        borderColor: selected ? 'var(--cp-copper-strong)' : 'var(--cp-border)',
                        background: selected ? 'var(--cp-grad-soft)' : 'var(--cp-surface-alt)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => updateCfg({ defaultRecipientId: rec.id })}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span
                          className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border"
                          style={{
                            borderColor: selected ? 'var(--cp-copper-strong)' : 'var(--cp-muted)',
                            background: selected ? 'var(--cp-copper-strong)' : 'transparent',
                          }}
                        >
                          {selected && <Check className="h-2.5 w-2.5 text-white" />}
                        </span>
                        <span className="min-w-0">
                          <strong className="block truncate">{rec.label}</strong>
                          <span className="block truncate text-[10px]" style={{ color: 'var(--cp-muted)' }}>
                            {rec.kind === 'contact' ? `Direct chat · +${rec.phone}` : 'Group picker · Official WhatsApp'}
                          </span>
                        </span>
                      </button>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <a
                          href={directHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            if (isTodaySelected) setCfg(markDailyDigestSent(classId, todayStr));
                          }}
                          className="cp-btn cp-btn-secondary min-h-[28px] px-2.5 text-[11px]"
                        >
                          Send
                        </a>
                        <button
                          type="button"
                          onClick={() => handleRemoveRecipient(rec.id)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full border"
                          style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-danger)' }}
                          aria-label={`Remove ${rec.label}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
