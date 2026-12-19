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
import { ClaySkyBackdrop, CloudBuddyMascot, CloudWaveDivider } from '../components/ClayClouds';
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
    ['lab', 'Lab coat + Practical file', 'Moved to Physics Lab'],
    ['ray', 'Ray Diagram sheet', 'Due tomorrow 8 AM'],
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

  const cloudHelpers = [
    {
      title: 'Pack my bag',
      body: 'Auto-checks tomorrow’s classes & teacher changes so nothing stays at home.',
      icon: Backpack,
      bg: 'var(--cp-clay-peach)',
      badge: 'var(--cp-grad-brand)',
      shape: '42px 26px 38px 30px / 32px 42px 26px 36px',
    },
    {
      title: 'I missed school',
      body: 'One tap collects every note, homework & test added while you were away.',
      icon: HeartHandshake,
      bg: 'var(--cp-clay-mint)',
      badge: 'var(--cp-grad-mint)',
      shape: '28px 42px 30px 40px / 38px 28px 40px 30px',
    },
    {
      title: 'Ask a doubt',
      body: 'Hidden from classmates, checked by your teacher. Tap “Me too!” anytime.',
      icon: MessageCircle,
      bg: 'var(--cp-clay-lav)',
      badge: 'var(--cp-grad-lav)',
      shape: '36px 28px 42px 24px / 28px 38px 26px 40px',
    },
    {
      title: 'Team tasks',
      body: 'Cute To do, Doing & Done pills so group projects feel fair for everyone.',
      icon: Sparkles,
      bg: 'var(--cp-clay-sky)',
      badge: 'var(--cp-grad-sky)',
      shape: '26px 38px 28px 42px / 40px 26px 38px 28px',
    },
  ];

  return (
    <div className="relative min-h-dvh overflow-x-clip">
      {/* Real Floating Sculpted Clay Clouds & Matte Orbs */}
      <ClaySkyBackdrop />

      {/* Puffy Cloud Pill Header */}
      <header className="sticky top-0 z-30 mx-auto max-w-6xl px-3 pt-3 sm:px-6">
        <div
          className="cp-clay-pill flex items-center justify-between gap-2 rounded-full border px-3 py-2 backdrop-blur-md sm:px-4"
          style={{ background: 'var(--cp-surface-glass)', borderColor: 'var(--cp-border)' }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="cp-blob flex h-9 w-9 shrink-0 items-center justify-center text-xs font-black text-white"
              style={{ background: 'var(--cp-grad-brand)' }}
            >
              CP
            </span>
            <span className="truncate text-sm font-black tracking-tight sm:text-base">ClassPulse</span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button type="button" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')} className="cp-btn cp-btn-secondary min-h-[40px] px-3 text-xs">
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
              <button type="button" onClick={onSignOut} className="cp-btn cp-btn-secondary min-h-[40px] px-3 text-xs">Sign out</button>
            ) : (
              <button type="button" onClick={onOpenAuth} className="cp-btn cp-btn-primary min-h-[40px] px-3.5 text-xs">Sign in</button>
            )}
          </div>
        </div>
      </header>

      <main id="main-content">
        {/* SKY HERO: Open, airy, smiling Cloud-Buddy + fluffy sculpted clay pillow! */}
        <section className="mx-auto max-w-6xl px-4 pb-6 pt-8 sm:px-6 sm:pb-10 sm:pt-12">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-5 text-center lg:col-span-7 lg:text-left">
              <div className="flex items-center justify-center gap-3 lg:justify-start">
                <CloudBuddyMascot className="w-24 sm:w-28" />
                <span className="cp-pill">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Your soft school cloud
                </span>
              </div>

              <h1 className="text-4xl font-black leading-[1.08] tracking-tight sm:text-6xl">
                School feels <span className="cp-text-gradient">light as a cloud.</span>
              </h1>
              <p className="mx-auto max-w-xl text-base leading-relaxed sm:text-lg lg:mx-0" style={{ color: 'var(--cp-muted)' }}>
                One tiny class code holds your timetable, bag checklist, missed-school catch-up, group tasks, and safe doubts — zero messy chats.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1 lg:justify-start">
                <button type="button" onClick={onTryDemo} disabled={busyDemo} className="cp-btn cp-btn-primary min-h-[52px] px-7 text-sm sm:text-base">
                  {busyDemo ? 'Opening…' : 'Try Demo Class'} <ArrowRight className="h-4 w-4" />
                </button>
                <button type="button" onClick={onJoin} className="cp-btn cp-btn-secondary min-h-[52px] px-6 text-sm">
                  Join with code
                </button>
                <button type="button" onClick={onCreate} className="cp-btn cp-btn-gold min-h-[52px] px-6 text-sm">
                  Create class
                </button>
              </div>

              {(myClasses.length > 0 || lastProfile) && (
                <div className="flex flex-wrap justify-center gap-2 pt-1 lg:justify-start">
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

            {/* Interactive Pastel Clay Cloud Tray (soft organic shape, NOT a box!) */}
            <div className="relative lg:col-span-5">
              {/* Soft decorative cloud cushion peeking behind */}
              <div
                className="pointer-events-none absolute -inset-3 -z-10 opacity-75 blur-md"
                style={{
                  borderRadius: '44% 56% 48% 52% / 40% 44% 56% 60%',
                  background: 'var(--cp-clay-sky)',
                }}
                aria-hidden="true"
              />
              <div
                className="cp-clay-pill flex flex-col gap-4 border p-5 sm:p-6"
                style={{
                  background: 'var(--cp-clay-peach)',
                  borderColor: 'var(--cp-border)',
                  borderRadius: '46px 32px 44px 36px / 36px 46px 32px 44px',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-black">Tap to try: Pack my bag</span>
                  <span
                    className="rounded-full px-3 py-1 text-[11px] font-extrabold"
                    style={{ background: 'var(--cp-success-soft)', color: 'var(--cp-success)' }}
                  >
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
                        className="flex w-full items-center gap-3 rounded-full px-3.5 py-2.5 text-left transition active:scale-[0.98]"
                        style={{
                          background: done ? 'var(--cp-success-soft)' : 'var(--cp-surface)',
                          border: `1px solid ${done ? 'color-mix(in srgb, var(--cp-success) 38%, transparent)' : 'var(--cp-border)'}`,
                          boxShadow: done ? 'none' : 'var(--cp-shadow-1)',
                        }}
                      >
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2"
                          style={{
                            borderColor: done ? 'var(--cp-success)' : 'var(--cp-border-strong)',
                            background: done ? 'var(--cp-success)' : 'var(--cp-surface-alt)',
                            color: '#fff',
                          }}
                        >
                          {done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                        </span>
                        <span className="min-w-0">
                          <span className={`block text-sm font-extrabold ${done ? 'line-through opacity-75' : ''}`}>{label}</span>
                          <span className="block truncate text-xs" style={{ color: 'var(--cp-muted)' }}>{sub}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setFlipped((v) => !v)}
                  className="flex items-center justify-between gap-3 p-4 text-left transition active:scale-[0.98]"
                  style={{
                    background: 'var(--cp-clay-lav)',
                    borderRadius: '30px 18px 28px 22px',
                    boxShadow: 'var(--cp-shadow-1)',
                  }}
                >
                  <span className="min-w-0">
                    <span className="block text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--cp-lavender)' }}>
                      {flipped ? 'Answer · tap to flip back' : 'Flashcard · tap to flip'}
                    </span>
                    <span className="mt-0.5 block text-sm font-extrabold">
                      {flipped ? 'V = I × R (Voltage = Current × Resistance)' : 'What is Ohm’s Law formula?'}
                    </span>
                  </span>
                  <RotateCw className="h-4 w-4 shrink-0" style={{ color: 'var(--cp-lavender)' }} />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Smooth Scalloped Cloud Transition Band */}
        <CloudWaveDivider />
        <div style={{ background: 'var(--cp-cloud-band)' }}>
          <div className="mx-auto max-w-6xl space-y-12 px-4 py-10 sm:px-6 sm:py-14">
            {/* 4 Organic Puffy Cloud-Pebble Helper Cards (zero identical rectangles!) */}
            <section className="space-y-6">
              <div className="text-center">
                <span className="cp-pill">4 daily superpowers</span>
                <h2 className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">Soft, simple &amp; made for real kids</h2>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {cloudHelpers.map((h) => {
                  const Icon = h.icon;
                  return (
                    <article
                      key={h.title}
                      className="cp-clay-pill flex flex-col gap-3 p-6 transition hover:-translate-y-1"
                      style={{
                        background: h.bg,
                        borderRadius: h.shape,
                      }}
                    >
                      <span
                        className="cp-blob flex h-14 w-14 items-center justify-center text-white"
                        style={{ background: h.badge }}
                      >
                        <Icon className="h-6 w-6" aria-hidden="true" />
                      </span>
                      <h3 className="text-lg font-black tracking-tight">{h.title}</h3>
                      <p className="text-sm leading-relaxed" style={{ color: 'var(--cp-muted)' }}>{h.body}</p>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Sculpted Pastel Workload Cloud + Safety Cloud */}
            <section className="grid gap-6 lg:grid-cols-12">
              <div
                className="cp-clay-pill flex flex-col justify-between p-6 sm:p-7 lg:col-span-7"
                style={{
                  background: 'var(--cp-clay-butter)',
                  borderRadius: '44px 28px 40px 32px / 32px 42px 28px 40px',
                }}
              >
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--cp-gold)' }}>
                    7-day workload cloud
                  </span>
                  <h2 className="mt-1 text-2xl font-black">Spot heavy test days early</h2>
                  <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
                    Thursday looks packed (4 items) — start gently on Tuesday!
                  </p>
                </div>
                <div className="mt-6 flex h-36 items-end gap-2 sm:gap-3">
                  {weekLoad.map(([day, h, color]) => (
                    <div key={day} className="flex flex-1 flex-col items-center gap-2">
                      <div
                        className="flex h-28 w-full items-end overflow-hidden rounded-full p-1"
                        style={{ background: 'var(--cp-surface)', boxShadow: 'var(--cp-shadow-inset)' }}
                      >
                        <div className="w-full rounded-full transition-all" style={{ height: `${h}%`, background: color }} />
                      </div>
                      <span className="text-[11px] font-extrabold" style={{ color: 'var(--cp-muted)' }}>{day}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div
                className="cp-clay-pill flex flex-col justify-between gap-5 p-6 sm:p-7 lg:col-span-5"
                style={{
                  background: 'var(--cp-clay-sky)',
                  borderRadius: '30px 44px 32px 42px / 40px 30px 44px 32px',
                }}
              >
                <div className="space-y-3">
                  <span
                    className="cp-blob flex h-14 w-14 items-center justify-center text-white"
                    style={{ background: 'var(--cp-grad-mint)' }}
                  >
                    <ShieldCheck className="h-7 w-7" aria-hidden="true" />
                  </span>
                  <h2 className="text-2xl font-black">Calm, kind &amp; school-safe</h2>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--cp-muted)' }}>
                    No follower counts, no stranger DMs, no endless feeds. Anonymous doubts stay hidden from classmates while teachers keep things safe.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button type="button" onClick={onTryDemo} disabled={busyDemo} className="cp-btn cp-btn-primary">
                    Open demo class <ArrowRight className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={onCreate} className="cp-btn cp-btn-secondary">
                    Create yours
                  </button>
                </div>
              </div>
            </section>
          </div>
        </div>
        <CloudWaveDivider flip />
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-8 text-xs sm:px-6" style={{ color: 'var(--cp-muted)' }}>
        <span className="font-bold">ClassPulse · Soft classroom cloud</span>
        <div className="flex flex-wrap gap-4 font-extrabold">
          <button type="button" onClick={onOpenPrivacy} className="hover:underline">Privacy</button>
          <button type="button" onClick={onOpenTerms} className="hover:underline">Terms</button>
          <button type="button" onClick={onOpenFeedback} className="hover:underline">Feedback</button>
          <button type="button" onClick={onOpenChangelog} className="hover:underline">What’s new</button>
        </div>
      </footer>
    </div>
  );
}
