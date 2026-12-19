import {
  ArrowRight,
  Backpack,
  Check,
  HeartHandshake,
  MessageCircle,
  Moon,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../lib/i18n';
import type { ClassRecord, SavedProfile, ThemeMode } from '../types';

export function LandingView({
  savedProfiles,
  userEmail,
  myClasses,
  theme,
  onToggleTheme,
  onOpenAuth,
  onSignOut,
  onCreate,
  onJoin,
  onTryDemo,
  onOpenClass,
  onResume,
  onOpenPrivacy,
  onOpenTerms,
  onOpenFeedback,
  onOpenChangelog,
  busyDemo,
}: {
  savedProfiles: SavedProfile[];
  userEmail: string | null;
  myClasses: ClassRecord[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onCreate: () => void;
  onJoin: () => void;
  onTryDemo: () => void;
  onOpenClass: (classId: string) => void;
  onResume: (profile: SavedProfile) => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
  onOpenFeedback: () => void;
  onOpenChangelog: () => void;
  onToast: (msg: string) => void;
  busyDemo: boolean;
}) {
  const { lang, setLang } = useI18n();
  const [packed, setPacked] = useState<string[]>(['geom']);
  const [flipped, setFlipped] = useState(false);
  const lastProfile = savedProfiles[0];

  const togglePack = (id: string) =>
    setPacked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const bagItems = [
    ['lab', 'Lab coat + Practical file', 'Room changed to Physics Lab'],
    ['ray', 'Ray Diagram sheet', 'Homework due tomorrow 8 AM'],
    ['geom', 'Geometry box + Maths book', 'Period 3 · Room 12'],
  ] as const;

  const weekLoad = [
    ['Mon', 28, 'var(--cp-info)'],
    ['Tue', 18, 'var(--cp-success)'],
    ['Wed', 54, 'var(--cp-gold)'],
    ['Thu', 92, 'var(--cp-danger)'],
    ['Fri', 34, 'var(--cp-info)'],
    ['Sat', 16, 'var(--cp-success)'],
    ['Sun', 20, 'var(--cp-success)'],
  ] as const;

  const helpers = [
    {
      title: 'Pack my bag',
      body: 'Auto-reads tomorrow’s timetable & teacher substitutions so you never forget a book.',
      icon: Backpack,
      grad: 'var(--cp-grad-brand)',
      radius: '30px 20px 28px 22px',
    },
    {
      title: 'I missed school',
      body: 'One tap collects every note, homework & test added while you were away.',
      icon: HeartHandshake,
      grad: 'var(--cp-grad-mint)',
      radius: '20px 30px 22px 28px',
    },
    {
      title: 'Ask a doubt safely',
      body: 'Hidden from classmates, moderated by your teacher. Tap “Me too!” if you’re stuck too.',
      icon: MessageCircle,
      grad: 'var(--cp-grad-lav)',
      radius: '26px 22px 30px 18px',
    },
    {
      title: 'Split team tasks',
      body: 'Simple To do, Doing & Done cards so group projects don’t fall on one kid.',
      icon: Sparkles,
      grad: 'var(--cp-grad-sky)',
      radius: '22px 28px 20px 30px',
    },
  ];

  return (
    <div className="min-h-dvh pb-14">
      {/* Friendly Sticky Pill Header */}
      <header className="sticky top-0 z-30 mx-auto max-w-6xl px-3 pt-3 sm:px-6">
        <div
          className="flex items-center justify-between gap-2 rounded-full border px-3 py-2 backdrop-blur-md sm:px-4"
          style={{
            background: 'var(--cp-surface-glass)',
            borderColor: 'var(--cp-border)',
            boxShadow: 'var(--cp-shadow-1)',
          }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="cp-blob flex h-9 w-9 shrink-0 items-center justify-center text-xs font-black text-white"
              style={{ background: 'var(--cp-grad-brand)' }}
            >
              CP
            </span>
            <span className="truncate text-sm font-extrabold tracking-tight sm:text-base">ClassPulse</span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="cp-btn cp-btn-secondary min-h-[40px] px-3 text-xs"
            >
              {lang === 'en' ? 'हिन्दी' : 'EN'}
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="cp-btn cp-btn-secondary h-10 min-h-0 w-10 p-0"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {userEmail ? (
              <button type="button" onClick={onSignOut} className="cp-btn cp-btn-secondary min-h-[40px] px-3 text-xs">
                Sign out
              </button>
            ) : (
              <button type="button" onClick={onOpenAuth} className="cp-btn cp-btn-primary min-h-[40px] px-3.5 text-xs">
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl space-y-8 px-4 pt-6 sm:space-y-12 sm:px-6 sm:pt-10">
        {/* Hero — Asymmetric Clay Bento (34px outer hero curve + 18px nested tiles) */}
        <section className="grid gap-5 lg:grid-cols-12 lg:items-stretch">
          <div
            className="cp-card-elevated flex flex-col justify-between p-6 sm:p-9 lg:col-span-7"
            style={{ borderRadius: '34px 26px 34px 26px' }}
          >
            <div>
              <span className="cp-pill mb-4">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Free for every school class
              </span>
              <h1 className="text-3xl font-black leading-[1.1] tracking-tight sm:text-5xl">
                School feels <span className="cp-text-gradient">lighter</span> when your class shares one desk.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed sm:text-lg" style={{ color: 'var(--cp-muted)' }}>
                One short code gives everyone today’s timetable, a smart bag checklist, missed-school catch-up, group tasks, and a safe doubt box — no messy chat groups.
              </p>
            </div>

            <div className="mt-7 space-y-3">
              <div className="flex flex-wrap gap-2.5">
                <button type="button" onClick={onTryDemo} disabled={busyDemo} className="cp-btn cp-btn-primary min-h-[50px] px-6 text-sm sm:text-base">
                  {busyDemo ? 'Opening…' : 'Try Demo Class'} <ArrowRight className="h-4 w-4" />
                </button>
                <button type="button" onClick={onJoin} className="cp-btn cp-btn-secondary min-h-[50px] px-5 text-sm">
                  Join with code
                </button>
                <button type="button" onClick={onCreate} className="cp-btn cp-btn-gold min-h-[50px] px-5 text-sm">
                  Create class
                </button>
              </div>

              {(myClasses.length > 0 || lastProfile) && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {myClasses.slice(0, 2).map((c) => (
                    <button key={c.id} type="button" onClick={() => onOpenClass(c.id)} className="cp-pill cursor-pointer">
                      Open {c.name} →
                    </button>
                  ))}
                  {myClasses.length === 0 && lastProfile && (
                    <button type="button" onClick={() => onResume(lastProfile)} className="cp-pill cursor-pointer">
                      Back to {lastProfile.lastClassName} →
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Interactive Live Preview Card — kids can tap it right away! */}
          <div
            className="cp-card-elevated flex flex-col gap-4 p-5 sm:p-6 lg:col-span-5"
            style={{ borderRadius: '26px 34px 26px 34px' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold">Tap to try: Pack my bag</span>
              <span className="rounded-full px-2.5 py-1 text-[11px] font-bold" style={{ background: 'var(--cp-success-soft)', color: 'var(--cp-success)' }}>
                {packed.length}/{bagItems.length} ready
              </span>
            </div>

            <div className="space-y-2.5">
              {bagItems.map(([id, label, sub]) => {
                const done = packed.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => togglePack(id)}
                    className="flex w-full items-center gap-3 p-3 text-left transition active:scale-[0.985]"
                    style={{
                      borderRadius: '16px',
                      background: done ? 'var(--cp-success-soft)' : 'var(--cp-surface-alt)',
                      border: `1px solid ${done ? 'color-mix(in srgb, var(--cp-success) 38%, transparent)' : 'var(--cp-border)'}`,
                      boxShadow: done ? 'none' : 'var(--cp-shadow-inset)',
                    }}
                  >
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center border-2"
                      style={{
                        borderRadius: '8px',
                        borderColor: done ? 'var(--cp-success)' : 'var(--cp-border-strong)',
                        background: done ? 'var(--cp-success)' : 'var(--cp-surface)',
                        color: '#fff',
                      }}
                    >
                      {done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0">
                      <span className={`block text-sm font-bold ${done ? 'line-through opacity-75' : ''}`}>{label}</span>
                      <span className="block truncate text-xs" style={{ color: 'var(--cp-muted)' }}>{sub}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Nested 16px Flip Card */}
            <button
              type="button"
              onClick={() => setFlipped((v) => !v)}
              className="mt-auto flex items-center justify-between gap-3 p-4 text-left transition hover:brightness-[1.02] active:scale-[0.985]"
              style={{
                borderRadius: '18px 14px 18px 14px',
                background: 'var(--cp-lavender-soft)',
                border: '1px solid color-mix(in srgb, var(--cp-lavender) 24%, transparent)',
              }}
            >
              <span className="min-w-0">
                <span className="block text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--cp-lavender)' }}>
                  {flipped ? 'Answer — tap to flip back' : 'Quick flashcard — tap to flip'}
                </span>
                <span className="mt-0.5 block text-sm font-extrabold">
                  {flipped ? 'V = I × R (Voltage = Current × Resistance)' : 'What is Ohm’s Law formula?'}
                </span>
              </span>
              <RotateCw className="h-4 w-4 shrink-0" style={{ color: 'var(--cp-lavender)' }} />
            </button>
          </div>
        </section>

        {/* 4 Student Helper Cards — each with subtle distinct clay curves! */}
        <section className="space-y-4">
          <h2 className="text-xl font-black tracking-tight sm:text-2xl">Everything students actually need</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {helpers.map((h) => {
              const Icon = h.icon;
              return (
                <article
                  key={h.title}
                  className="cp-card cp-card-interactive flex flex-col gap-3 p-5"
                  style={{ borderRadius: h.radius }}
                >
                  <span
                    className="cp-blob flex h-12 w-12 items-center justify-center text-white"
                    style={{ background: h.grad }}
                  >
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <h3 className="text-base font-extrabold">{h.title}</h3>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--cp-muted)' }}>{h.body}</p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Busy-Day Meter + Safety Promise */}
        <section className="grid gap-5 lg:grid-cols-12">
          <div className="cp-card flex flex-col justify-between p-6 lg:col-span-7" style={{ borderRadius: '28px 22px 28px 22px' }}>
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--cp-gold)' }}>
                7-day workload meter
              </span>
              <h2 className="mt-1 text-xl font-black">Spot heavy test days early</h2>
              <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
                Thursday has 4 items due — start studying on Tuesday so nothing feels scary!
              </p>
            </div>
            <div className="mt-6 flex h-32 items-end gap-2 sm:gap-3">
              {weekLoad.map(([day, h, color]) => (
                <div key={day} className="flex flex-1 flex-col items-center gap-2">
                  <div className="cp-tile flex h-24 w-full items-end overflow-hidden p-1" style={{ borderRadius: '12px' }}>
                    <div className="w-full transition-all" style={{ height: `${h}%`, background: color, borderRadius: '8px' }} />
                  </div>
                  <span className="text-[11px] font-bold" style={{ color: 'var(--cp-muted)' }}>{day}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="cp-card flex flex-col justify-between gap-4 p-6 lg:col-span-5" style={{ borderRadius: '22px 28px 22px 28px' }}>
            <div className="space-y-3">
              <span
                className="cp-blob flex h-12 w-12 items-center justify-center text-white"
                style={{ background: 'var(--cp-grad-mint)' }}
              >
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="text-xl font-black">Calm, safe &amp; school-ready</h2>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--cp-muted)' }}>
                No public follower counts, no DMs from strangers, no distracting feeds. Doubt box hides student names from classmates while teachers keep things kind.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onTryDemo} disabled={busyDemo} className="cp-btn cp-btn-primary">
                Open demo class <ArrowRight className="h-4 w-4" />
              </button>
              <button type="button" onClick={onCreate} className="cp-btn cp-btn-secondary">
                Create yours
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Honest Simple Footer */}
      <footer className="mx-auto mt-12 flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t px-4 pt-6 text-xs sm:px-6" style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}>
        <span>ClassPulse · Calm classroom companion</span>
        <div className="flex flex-wrap gap-4 font-bold">
          <button type="button" onClick={onOpenPrivacy} className="hover:underline">Privacy</button>
          <button type="button" onClick={onOpenTerms} className="hover:underline">Terms</button>
          <button type="button" onClick={onOpenFeedback} className="hover:underline">Feedback</button>
          <button type="button" onClick={onOpenChangelog} className="hover:underline">What’s new</button>
        </div>
      </footer>
    </div>
  );
}
