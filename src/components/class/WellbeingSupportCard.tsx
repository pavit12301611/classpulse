import { HeartHandshake, Phone, ShieldAlert } from 'lucide-react';

const HELPLINES = [
  {
    name: 'Tele-MANAS',
    number: '14416',
    detail: '24×7 free mental health & exam stress support (Govt. of India)',
  },
  {
    name: 'CHILDLINE',
    number: '1098',
    detail: '24×7 confidential help for bullying, safety & family crises',
  },
  {
    name: 'Cyber Crime',
    number: '1930',
    detail: '24×7 support for cyber-bullying & online harassment',
  },
] as const;

export function WellbeingSupportCard({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs"
        style={{
          borderColor: 'color-mix(in srgb, var(--cp-info) 30%, var(--cp-border))',
          background: 'var(--cp-info-soft)',
          color: 'var(--cp-ink)',
        }}
      >
        <span className="flex items-center gap-2 font-semibold">
          <ShieldAlert className="h-4 w-4 shrink-0" style={{ color: 'var(--cp-info)' }} aria-hidden="true" />
          Facing bullying, stress, or trouble at home? Free 24×7 confidential help:
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {HELPLINES.slice(0, 2).map((h) => (
            <a
              key={h.number}
              href={`tel:${h.number}`}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[11px] font-black transition hover:opacity-85"
              style={{ background: 'var(--cp-surface)', color: 'var(--cp-copper-strong)' }}
            >
              <Phone className="h-3 w-3" aria-hidden="true" />
              {h.name} {h.number}
            </a>
          ))}
        </div>
      </div>
    );
  }

  return (
    <section
      className="cp-card space-y-3 p-5"
      aria-label="Confidential student support and helplines"
      style={{ background: 'var(--cp-clay-sky)' }}
    >
      <div className="flex items-start gap-2.5">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
          style={{ background: 'var(--cp-grad-sky)' }}
        >
          <HeartHandshake className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h3 className="text-sm font-black">Need Someone to Talk To?</h3>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--cp-muted)' }}>
            Health issues, exam panic, bullying, or tough days at home are never your fault. Use{' '}
            <strong>Absent Catch-Up</strong> to stay on track with zero awkwardness — or call a free, confidential 24×7 helpline (India):
          </p>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        {HELPLINES.map((h) => (
          <a
            key={h.number}
            href={`tel:${h.number}`}
            className="flex flex-col justify-between gap-1.5 rounded-2xl border p-3 text-left transition hover:-translate-y-0.5"
            style={{ background: 'var(--cp-surface)', borderColor: 'var(--cp-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <strong className="text-xs font-black">{h.name}</strong>
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] font-black"
                style={{ background: 'var(--cp-info-soft)', color: 'var(--cp-info)' }}
              >
                <Phone className="h-2.5 w-2.5" aria-hidden="true" />
                {h.number}
              </span>
            </div>
            <span className="text-[11px] leading-snug" style={{ color: 'var(--cp-muted)' }}>
              {h.detail}
            </span>
          </a>
        ))}
      </div>

      <p className="text-[11px]" style={{ color: 'var(--cp-muted)' }}>
        ClassPulse is a study helper, not a doctor or counselor. These calls never touch ClassPulse servers — zero tracking, zero logs.
      </p>
    </section>
  );
}
