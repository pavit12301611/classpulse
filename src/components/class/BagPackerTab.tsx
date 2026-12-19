import { Backpack, BookOpen, Check, CheckCircle2, Plus, RotateCcw, Shirt, Sparkles, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { safeGetLocal, safeSetLocal } from '../../lib/storage';
import { buildBagChecklist, type BagItemCategory } from '../../lib/studentTools';
import { formatIstDateLabel, getIstDateString, getIstWeekday, getTrustedNowMs, resolveDaySchedule, type ServerClock } from '../../lib/time';
import type { ClassSnapshot } from '../../types';

interface CustomBagItem {
  id: string;
  label: string;
}

const CATEGORY_META: Record<BagItemCategory, { label: string; color: string; bg: string; icon: typeof BookOpen }> = {
  book: { label: 'Books', color: 'var(--cp-info)', bg: 'var(--cp-info-soft)', icon: BookOpen },
  gear: { label: 'Uniform / Gear', color: 'var(--cp-copper-strong)', bg: 'var(--cp-gold-soft)', icon: Shirt },
  homework: { label: 'Due Copy', color: 'var(--cp-danger)', bg: 'var(--cp-danger-soft)', icon: Sparkles },
  personal: { label: 'Daily', color: 'var(--cp-success)', bg: 'var(--cp-success-soft)', icon: Backpack },
};

export function BagPackerTab({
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
  const tomorrowWeekday = getIstWeekday(tomorrowMs);
  const tomorrowSched = useMemo(
    () => resolveDaySchedule(tomorrowStr, tomorrowWeekday, snapshot.periods, snapshot.overrides),
    [tomorrowStr, tomorrowWeekday, snapshot.periods, snapshot.overrides],
  );

  const dueTomorrow = useMemo(
    () =>
      snapshot.assignments.filter((a) => {
        const ms = Date.parse(a.due_at);
        return !Number.isNaN(ms) && getIstDateString(ms) === tomorrowStr;
      }),
    [snapshot.assignments, tomorrowStr],
  );

  const autoItems = useMemo(
    () => buildBagChecklist(tomorrowSched.periods, dueTomorrow, tomorrowSched.wholeDayOverride),
    [tomorrowSched, dueTomorrow],
  );

  const packKey = `cp.v1.bag.${snapshot.classRecord.id}.${tomorrowStr}`;
  const customKey = `cp.v1.bagCustom.${snapshot.classRecord.id}`;

  const [packed, setPacked] = useState<string[]>(() => {
    try {
      const raw = safeGetLocal(packKey);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [customItems, setCustomItems] = useState<CustomBagItem[]>(() => {
    try {
      const raw = safeGetLocal(customKey);
      return raw ? (JSON.parse(raw) as CustomBagItem[]) : [];
    } catch {
      return [];
    }
  });
  const [newItem, setNewItem] = useState('');

  const allItems = [
    ...autoItems,
    ...customItems.map((c) => ({
      id: c.id,
      label: c.label,
      hint: 'Added by you',
      category: 'personal' as const,
      urgent: false,
    })),
  ];

  const toggle = (id: string) => {
    setPacked((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      safeSetLocal(packKey, JSON.stringify(next));
      if (next.length === allItems.length && allItems.length > 0 && !prev.includes(id)) {
        onToast('Bag 100% packed! Sleep peacefully — morning sorted.');
      }
      return next;
    });
  };

  const addCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newItem.trim();
    if (!clean) return;
    const next = [...customItems, { id: `custom-${Date.now()}`, label: clean }];
    setCustomItems(next);
    safeSetLocal(customKey, JSON.stringify(next));
    setNewItem('');
  };

  const removeCustom = (id: string) => {
    const next = customItems.filter((c) => c.id !== id);
    setCustomItems(next);
    safeSetLocal(customKey, JSON.stringify(next));
    const nextPacked = packed.filter((x) => x !== id);
    setPacked(nextPacked);
    safeSetLocal(packKey, JSON.stringify(nextPacked));
  };

  const resetAll = () => {
    setPacked([]);
    safeSetLocal(packKey, '[]');
  };

  const packedCount = allItems.filter((i) => packed.includes(i.id)).length;
  const pct = allItems.length > 0 ? Math.round((packedCount / allItems.length) * 100) : 0;
  const deg = Math.round((pct / 100) * 360);
  const allReady = allItems.length > 0 && packedCount === allItems.length;

  return (
    <div className="cp-screen-in space-y-5">
      {/* Header Bento */}
      <section className="cp-card-elevated flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <span className="cp-pill">
            <Backpack className="h-3.5 w-3.5" aria-hidden="true" /> Smart Bag Packer
          </span>
          <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
            Kal ka bag — <span className="cp-text-gradient">{formatIstDateLabel(tomorrowStr)}</span>
          </h2>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--cp-muted)' }}>
            Auto-built from tomorrow&apos;s live timetable (substitutions &amp; labs included!) + homework due tomorrow.
            No more &ldquo;bhai kal kaunsi copy laani hai?&rdquo; in WhatsApp.
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-center">
          <div
            className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full"
            style={{
              background: `conic-gradient(${allReady ? 'var(--cp-success)' : 'var(--cp-gold)'} ${deg}deg, var(--cp-surface-alt) ${deg}deg)`,
              padding: '6px',
            }}
          >
            <div className="flex h-full w-full items-center justify-center rounded-full text-base font-extrabold tabular-nums" style={{ background: 'var(--cp-surface)' }}>
              {pct}%
            </div>
          </div>
          <div className="text-xs">
            <p className="font-bold tabular-nums">{packedCount} / {allItems.length}</p>
            <p style={{ color: 'var(--cp-muted)' }}>packed</p>
            {packedCount > 0 && (
              <button type="button" onClick={resetAll} className="mt-1 inline-flex items-center gap-1 font-semibold underline" style={{ color: 'var(--cp-copper-strong)' }}>
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            )}
          </div>
        </div>
      </section>

      {allReady && (
        <div
          className="cp-done-pop flex items-center gap-2.5 rounded-xl border p-4 text-sm font-bold"
          style={{ background: 'var(--cp-success-soft)', borderColor: 'color-mix(in srgb, var(--cp-success) 45%, transparent)', color: 'var(--cp-success)' }}
        >
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
          Morning Ready! All books, gear, and homework copies are packed.
        </div>
      )}

      {/* Checklist */}
      <div className="space-y-2">
        {allItems.map((item) => {
          const isPacked = packed.includes(item.id);
          const meta = CATEGORY_META[item.category];
          const Icon = meta.icon;
          const isCustom = item.id.startsWith('custom-');

          return (
            <div
              key={item.id}
              className="cp-card flex items-center justify-between gap-3 p-3.5"
              style={{
                opacity: isPacked ? 0.65 : 1,
                borderColor: item.urgent && !isPacked ? 'color-mix(in srgb, var(--cp-gold) 45%, var(--cp-border))' : 'var(--cp-border)',
              }}
            >
              <button
                type="button"
                onClick={() => toggle(item.id)}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition"
                  style={{
                    background: isPacked ? 'var(--cp-success)' : 'transparent',
                    borderColor: isPacked ? 'var(--cp-success)' : 'var(--cp-border-strong)',
                    color: '#0B0D12',
                  }}
                >
                  {isPacked && <Check className="h-4 w-4 stroke-[3]" />}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="cp-strike-text truncate text-sm font-bold" data-done={isPacked}>
                      {item.label}
                    </span>
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase"
                      style={{ background: meta.bg, color: meta.color }}
                    >
                      <Icon className="h-2.5 w-2.5" aria-hidden="true" />
                      {meta.label}
                    </span>
                  </div>
                  <p className="truncate text-xs" style={{ color: 'var(--cp-muted)' }}>{item.hint}</p>
                </div>
              </button>

              {isCustom && (
                <button
                  type="button"
                  onClick={() => removeCustom(item.id)}
                  className="rounded-lg p-2"
                  style={{ color: 'var(--cp-danger)' }}
                  aria-label={`Remove ${item.label}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Personal Item */}
      <form onSubmit={addCustom} className="cp-card flex gap-2 p-3">
        <input
          className="cp-input flex-1 text-sm"
          value={newItem}
          onChange={(e) => setNewItem(e.target.value)}
          placeholder="Add personal item (e.g. Tiffin, signed slip, ₹50 trip fee)..."
          maxLength={80}
        />
        <button type="submit" className="cp-btn cp-btn-primary shrink-0 px-4 text-xs">
          <Plus className="h-4 w-4" /> Add
        </button>
      </form>
    </div>
  );
}
