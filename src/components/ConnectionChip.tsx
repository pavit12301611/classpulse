import { AlertTriangle, CheckCircle2, Loader2, Lock, WifiOff } from 'lucide-react';
import type { RealtimeStatus } from '../types';

export function ConnectionChip({ status, staleTime }: { status: RealtimeStatus; staleTime?: boolean }) {
  const cfg = {
    live: { label: staleTime ? 'Live · approx' : 'Live', bg: 'var(--cp-success-soft)', fg: 'var(--cp-success)', icon: CheckCircle2 },
    connecting: { label: 'Syncing', bg: 'var(--cp-surface-alt)', fg: 'var(--cp-muted)', icon: Loader2 },
    error: { label: 'Slow poll', bg: 'var(--cp-gold-soft)', fg: 'var(--cp-ink)', icon: AlertTriangle },
    offline: { label: 'Offline', bg: 'var(--cp-danger-soft)', fg: 'var(--cp-danger)', icon: WifiOff },
    readonly: { label: 'Read-only', bg: 'var(--cp-gold-soft)', fg: 'var(--cp-ink)', icon: Lock },
  }[status];

  const Icon = cfg.icon;
  return (
    <span
      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-semibold tabular-nums sm:h-auto sm:py-1"
      style={{ background: cfg.bg, color: cfg.fg }}
      aria-label={`Sync status: ${cfg.label}`}
      title={status === 'offline' ? 'Showing saved board — times approximate' : cfg.label}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="hidden min-[420px]:inline">{cfg.label}</span>
    </span>
  );
}
