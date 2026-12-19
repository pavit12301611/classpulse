import { Check, Copy, FileText, HeartHandshake, Megaphone, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { shareOrCopyText } from '../../lib/code';
import { safeGetLocal, safeSetLocal } from '../../lib/storage';
import { buildAbsentCatchUpPacket } from '../../lib/studentTools';
import { formatIstDateLabel, getIstDateString, getTrustedNowMs, type ServerClock } from '../../lib/time';
import type { ClassSnapshot } from '../../types';
import { ModalSheet } from '../Sheets';

export function AbsentCatchUpModal({
  open,
  onClose,
  snapshot,
  clock,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  snapshot: ClassSnapshot;
  clock: ServerClock;
  onToast: (msg: string) => void;
}) {
  const nowMs = getTrustedNowMs(clock);
  const presets = useMemo(
    () => [
      { id: 'yesterday', label: 'Yesterday', dates: [getIstDateString(nowMs - 86_400_000)] },
      {
        id: 'last2',
        label: 'Last 2 days',
        dates: [getIstDateString(nowMs - 2 * 86_400_000), getIstDateString(nowMs - 86_400_000)],
      },
      {
        id: 'last3',
        label: 'Last 3 days',
        dates: [
          getIstDateString(nowMs - 3 * 86_400_000),
          getIstDateString(nowMs - 2 * 86_400_000),
          getIstDateString(nowMs - 86_400_000),
        ],
      },
      { id: 'today', label: 'Today', dates: [getIstDateString(nowMs)] },
    ],
    [nowMs],
  );

  const [selectedPreset, setSelectedPreset] = useState('yesterday');
  const activeDates = presets.find((p) => p.id === selectedPreset)?.dates ?? [getIstDateString(nowMs - 86_400_000)];

  const storeKey = `cp.v1.catchup.${snapshot.classRecord.id}`;
  const [caughtUp, setCaughtUp] = useState<string[]>(() => {
    try {
      const raw = safeGetLocal(storeKey);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const packet = useMemo(
    () =>
      buildAbsentCatchUpPacket(
        activeDates,
        snapshot.periods,
        snapshot.overrides,
        snapshot.assignments,
        snapshot.notes,
        snapshot.notices,
      ),
    [activeDates, snapshot.periods, snapshot.overrides, snapshot.assignments, snapshot.notes, snapshot.notices],
  );

  const toggleItem = (id: string) => {
    setCaughtUp((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      safeSetLocal(storeKey, JSON.stringify(next));
      return next;
    });
  };

  const doneCount = packet.checklist.filter((c) => caughtUp.includes(c.id)).length;
  const pct = packet.checklist.length > 0 ? Math.round((doneCount / packet.checklist.length) * 100) : 100;

  const copySummary = async () => {
    const lines = [
      `📋 ${snapshot.classRecord.name} — Absent Catch-Up Packet`,
      `Dates: ${activeDates.map(formatIstDateLabel).join(', ')}`,
      '',
      ...packet.checklist.map((c) => `${caughtUp.includes(c.id) ? '✅' : '☐'} ${c.title} (${c.detail})`),
    ];
    const res = await shareOrCopyText(lines.join('\n'), 'Catch-Up Packet');
    if (res === 'copied') onToast('Catch-up list copied! Send to a friend or parent.');
  };

  return (
    <ModalSheet open={open} title="I Was Absent — Catch-Up Packet" onClose={onClose}>
      <div className="space-y-4">
        <div
          className="flex items-start gap-2.5 rounded-xl border p-3 text-xs"
          style={{
            background: 'var(--cp-grad-soft)',
            borderColor: 'color-mix(in srgb, var(--cp-gold) 28%, transparent)',
          }}
        >
          <HeartHandshake className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
          <span>
            Missed school? Pick the day(s) — we pull together every period, homework, blackboard photo, and notice into <strong>one calm checklist</strong>.
          </span>
        </div>

        {/* Date Preset Switcher */}
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedPreset(p.id)}
              className="min-h-[38px] rounded-lg border px-2 text-xs font-bold transition"
              style={{
                borderColor: selectedPreset === p.id ? 'var(--cp-gold)' : 'var(--cp-border)',
                background: selectedPreset === p.id ? 'var(--cp-gold-soft)' : 'var(--cp-surface-alt)',
                color: selectedPreset === p.id ? 'var(--cp-copper-strong)' : 'var(--cp-ink)',
              }}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Progress bar */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
            <span>Catch-up progress</span>
            <span style={{ color: pct === 100 ? 'var(--cp-success)' : 'var(--cp-copper-strong)' }}>
              {doneCount} / {packet.checklist.length} ({pct}%)
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: 'var(--cp-surface-alt)' }}>
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${pct}%`,
                background: pct === 100 ? 'var(--cp-success)' : 'var(--cp-grad-brand)',
              }}
            />
          </div>
        </div>

        {/* Items */}
        {packet.checklist.length === 0 ? (
          <div className="rounded-xl border p-5 text-center text-xs" style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}>
            Nothing missed on {activeDates.map(formatIstDateLabel).join(', ')}!
          </div>
        ) : (
          <div className="max-h-[42vh] space-y-2 overflow-y-auto pr-1">
            {packet.checklist.map((item) => {
              const checked = caughtUp.includes(item.id);
              const Icon =
                item.kind === 'notice'
                  ? Megaphone
                  : item.kind === 'note'
                    ? FileText
                    : Sparkles;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  className="flex w-full items-start gap-2.5 rounded-xl border p-3 text-left transition"
                  style={{
                    borderColor: checked ? 'var(--cp-success)' : 'var(--cp-border)',
                    background: checked ? 'var(--cp-success-soft)' : 'var(--cp-surface-alt)',
                    opacity: checked ? 0.72 : 1,
                  }}
                >
                  <span
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border"
                    style={{
                      background: checked ? 'var(--cp-success)' : 'transparent',
                      borderColor: checked ? 'var(--cp-success)' : 'var(--cp-border-strong)',
                      color: '#0B0D12',
                    }}
                  >
                    {checked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--cp-copper-strong)' }} />
                      <span className="truncate">{item.title}</span>
                    </div>
                    <p className="mt-0.5 text-[11px]" style={{ color: 'var(--cp-muted)' }}>{item.detail}</p>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <button type="button" onClick={copySummary} className="cp-btn cp-btn-secondary w-full text-xs">
          <Copy className="h-3.5 w-3.5" /> Copy catch-up list to share
        </button>
      </div>
    </ModalSheet>
  );
}
