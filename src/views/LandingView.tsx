import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Flame,
  Layers,
  LogIn,
  LogOut,
  Moon,
  Printer,
  RotateCw,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Timer,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { PulseDivider } from '../components/PulseDivider';
import { PulseHeroCanvas } from '../components/PulseHero';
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
  onToast,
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
  const { t, lang, setLang } = useI18n();
  const [scrolled, setScrolled] = useState(false);

  // Interactive landing sandbox preview state (zero network calls!)
  const [demoDone, setDemoDone] = useState<string[]>(['trig']);
  const [demoFlipped, setDemoFlipped] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 32);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const lastProfile = savedProfiles[0];

  const toggleDemoTask = (id: string) => {
    setDemoDone((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const sampleTasks = [
    { id: 'ray', subject: 'Physics', title: 'Ray Diagram Worksheet', badge: 'Due 8 AM' },
    { id: 'letter', subject: 'English', title: 'Letter to the Editor (150w)', badge: 'In 2 days' },
    { id: 'trig', subject: 'Maths', title: 'Trigonometry Ex 8.4 (Q1–5)', badge: 'Done' },
  ];

  const digestSample = `📘 Class 10-B · Tomorrow\n• 08:00 CS Lab (SUBSTITUTION · Mr. Singh)\n• 08:50 Physics (Lab 1)\n• Due: Ray Diagram Worksheet\n• 📌 Bring signed practical file!`;

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Frosted Glass Sticky Header */}
      <header
        className="no-print sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          background: 'var(--cp-surface-glass)',
          borderColor: 'color-mix(in srgb, var(--cp-border) 75%, transparent)',
        }}
      >
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2.5 font-extrabold tracking-tight">
            <span
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-xs font-extrabold shadow-sm"
              style={{ background: 'var(--cp-grad-brand)', color: 'var(--cp-on-accent)' }}
              aria-hidden="true"
            >
              CP
            </span>
            <span className="text-base">{t('brand')}</span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="cp-btn cp-btn-secondary min-h-[38px] px-2.5 text-xs sm:px-3"
              aria-label="Toggle language"
            >
              {lang === 'en' ? 'हिन्दी' : 'EN'}
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border"
              style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface)' }}
              aria-label={`Switch to ${theme === 'dark' ? 'Paper light' : 'Ink dark'} theme`}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {userEmail ? (
              <button
                type="button"
                onClick={onSignOut}
                className="cp-btn cp-btn-secondary min-h-[38px] px-2.5 text-xs sm:px-3"
                title={`Signed in as ${userEmail}`}
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline max-w-[120px] truncate">{userEmail}</span>
                <span className="sm:hidden">Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="cp-btn cp-btn-primary min-h-[38px] px-3 text-xs sm:text-sm"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 pt-6 sm:pt-10">
        {/* Returning / Signed-In Classes Quick Bar */}
        {myClasses.length > 0 ? (
          <section className="cp-screen-in mb-7">
            <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>
              Your Classes ({myClasses.length})
            </h2>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {myClasses.map((cls) => (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => onOpenClass(cls.id)}
                  className="cp-card cp-card-interactive flex items-center justify-between gap-3 p-4 text-left"
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold">{cls.name}</div>
                    <div className="text-xs" style={{ color: 'var(--cp-muted)' }}>
                      {cls.my_role ?? 'member'} {cls.is_showcase ? '· showcase' : ''}
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0" style={{ color: 'var(--cp-copper-strong)' }} />
                </button>
              ))}
            </div>
          </section>
        ) : lastProfile?.lastClassId ? (
          <div className="cp-card mb-7 flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3">
              <span className="text-2xl" aria-hidden="true">{lastProfile.avatarEmoji}</span>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--cp-muted)' }}>
                  {t('continueAs')}
                </div>
                <div className="font-bold">
                  {lastProfile.displayName} in {lastProfile.lastClassName || 'your class'}
                </div>
              </div>
            </div>
            <button type="button" onClick={() => onResume(lastProfile)} className="cp-btn cp-btn-primary min-h-[40px] px-4 text-sm">
              Open class <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {/* HERO */}
        <section className="cp-screen-in text-center">
          <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
            <span className="cp-pill">
              <span className="cp-live-dot h-2 w-2 rounded-full" style={{ background: 'var(--cp-copper)' }} aria-hidden="true" />
              Cosmo Hacks 2026 · Middle / High School
            </span>
            <span
              className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider"
              style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface)', color: 'var(--cp-muted)' }}
            >
              ₹0 Free Forever · No Ads
            </span>
          </div>

          <h1 className="mx-auto max-w-3xl text-4xl font-extrabold leading-[1.08] tracking-[-0.035em] sm:text-6xl">
            {lang === 'hi' ? (
              t('heroTitle')
            ) : (
              <>
                One code for your{' '}
                <span className="cp-text-gradient">whole class OS.</span>
              </>
            )}
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-base sm:text-lg" style={{ color: 'var(--cp-muted)' }}>
            {t('heroSub')} Focus timer, 3D flashcards, smart note converter, blackboard enhance, and printable QR poster — all in one fast, calm workspace.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button type="button" onClick={onTryDemo} disabled={busyDemo} className="cp-btn cp-btn-primary px-6">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {busyDemo ? 'Opening live demo...' : t('tryDemo')}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button type="button" onClick={onCreate} className="cp-btn cp-btn-secondary">
              {t('createClass')}
            </button>
            <button type="button" onClick={onJoin} className="cp-btn cp-btn-gold">
              {t('joinClass')}
            </button>
          </div>

          <p className="mt-3 text-xs" style={{ color: 'var(--cp-muted)' }}>
            No sign-in needed to join with a code · Or{' '}
            <button type="button" onClick={onOpenAuth} className="font-semibold underline" style={{ color: 'var(--cp-copper-strong)' }}>
              sign in with Google, Apple, or Email
            </button>
          </p>

          {/* Animated Copper/Gold Pulse Wave */}
          <div className="mx-auto mt-2 max-w-3xl">
            <PulseHeroCanvas scrolled={scrolled} />
          </div>
        </section>

        {/* INTERACTIVE LIVE BENTO PREVIEW — Judges can click & play right on landing! */}
        <section aria-label="Interactive classroom preview" className="mt-2 grid gap-4 md:grid-cols-12">
          {/* Card 1: Live Adjusted Period */}
          <div className="cp-card-glass p-5 md:col-span-5 flex flex-col justify-between">
            <div>
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--cp-copper-strong)' }}>
                  <span className="cp-live-dot h-2 w-2 rounded-full" style={{ background: 'var(--cp-success)' }} />
                  Live · Class 10-B
                </span>
                <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase" style={{ background: 'var(--cp-gold-soft)' }}>
                  Substitution
                </span>
              </div>
              <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--cp-muted)' }}>Now · 08:00 – 08:45</p>
              <h2 className="mt-0.5 text-2xl font-extrabold tracking-tight">CS Practice Lab</h2>
              <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>Mr. Singh · Computer Lab 1</p>
            </div>
            <div className="mt-4 rounded-xl border p-3" style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface)' }}>
              <p className="text-[11px] font-bold uppercase" style={{ color: 'var(--cp-muted)' }}>Up Next · 08:50</p>
              <p className="font-bold">Physics — Electricity &amp; Circuits</p>
            </div>
          </div>

          {/* Card 2: Interactive Homework Radar (clickable!) */}
          <div className="cp-card-elevated p-5 md:col-span-7">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <BookOpen className="h-4 w-4" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
                Try ticking homework
              </h2>
              <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--cp-success)' }}>
                {demoDone.length} / {sampleTasks.length} done
              </span>
            </div>
            <div className="space-y-2">
              {sampleTasks.map((task) => {
                const done = demoDone.includes(task.id);
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => toggleDemoTask(task.id)}
                    className="flex w-full items-center gap-3 rounded-xl border p-3 text-left transition hover:opacity-95"
                    style={{
                      borderColor: done ? 'var(--cp-success)' : 'var(--cp-border)',
                      background: done ? 'var(--cp-success-soft)' : 'var(--cp-surface)',
                    }}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${done ? 'cp-done-pop' : ''}`}
                      style={{
                        borderColor: done ? 'var(--cp-success)' : 'var(--cp-copper)',
                        background: done ? 'var(--cp-success)' : 'transparent',
                        color: '#FFFFFF',
                      }}
                    >
                      {done && <Check className="h-4 w-4" strokeWidth={3} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-bold uppercase" style={{ color: done ? 'var(--cp-success)' : 'var(--cp-copper-strong)' }}>
                        {task.subject}
                      </div>
                      <div className="truncate text-sm font-bold">
                        <span className="cp-strike-text" data-done={done}>{task.title}</span>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: 'var(--cp-surface-alt)' }}>
                      {done ? 'Done' : task.badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card 3: Interactive 3D Flashcard Flip */}
          <div className="md:col-span-5">
            <div className="cp-flip-scene h-full">
              <button
                type="button"
                onClick={() => setDemoFlipped((f) => !f)}
                className="cp-flip-card h-full min-h-[195px] w-full text-left"
                data-flipped={demoFlipped}
                aria-label="Flip sample flashcard"
              >
                <div className="cp-flip-face">
                  <span className="cp-pill w-fit">3D Active Recall</span>
                  <p className="text-lg font-bold leading-snug">What happens to current if resistance stays constant and voltage doubles?</p>
                  <span className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--cp-copper-strong)' }}>
                    <RotateCw className="h-3.5 w-3.5" aria-hidden="true" /> Click to flip card
                  </span>
                </div>
                <div className="cp-flip-face cp-flip-back">
                  <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--cp-copper-strong)' }}>
                    Ohm&apos;s Law (V = I × R)
                  </span>
                  <p className="text-xl font-extrabold">Current doubles! (I ∝ V)</p>
                  <span className="text-xs" style={{ color: 'var(--cp-muted)' }}>Auto-built from class notes offline</span>
                </div>
              </button>
            </div>
          </div>

          {/* Card 4: One-tap WhatsApp Digest */}
          <div className="cp-card flex flex-col justify-between p-5 md:col-span-7">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <Share2 className="h-4 w-4" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
                  Feeds your existing WhatsApp group
                </h2>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard?.writeText(digestSample);
                    onToast('Sample digest copied — paste into WhatsApp!');
                  }}
                  className="cp-btn cp-btn-secondary min-h-[34px] px-2.5 text-xs"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy
                </button>
              </div>
              <pre
                className="whitespace-pre-wrap rounded-xl border p-3.5 font-sans text-xs leading-relaxed"
                style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-alt)' }}
              >
                {digestSample}
              </pre>
            </div>
          </div>
        </section>

        <PulseDivider />

        {/* WHY CLASSPULSE WINS — WhatsApp Chaos vs ClassPulse */}
        <section className="grid gap-4 md:grid-cols-2" aria-label="Comparison">
          <div className="cp-card p-6">
            <p className="mb-3 text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--cp-danger)' }}>
              Without ClassPulse (WhatsApp Chaos)
            </p>
            <ul className="space-y-2.5 text-sm" style={{ color: 'var(--cp-muted)' }}>
              <li className="flex gap-2.5"><X className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-danger)' }} /> Homework buried under 200 stickers &amp; voice notes</li>
              <li className="flex gap-2.5"><X className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-danger)' }} /> &ldquo;Bhai kal kaunsi copy laani hai?&rdquo; asked 14 times</li>
              <li className="flex gap-2.5"><X className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-danger)' }} /> Substitutions missed before morning bell</li>
              <li className="flex gap-2.5"><X className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-danger)' }} /> Blurry blackboard photos lost in gallery clutter</li>
            </ul>
          </div>

          <div className="cp-card p-6" style={{ borderColor: 'color-mix(in srgb, var(--cp-success) 45%, var(--cp-border))' }}>
            <p className="mb-3 text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--cp-success)' }}>
              With ClassPulse OS
            </p>
            <ul className="space-y-2.5 text-sm">
              <li className="flex gap-2.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-success)' }} /> <strong>One live brain:</strong> instant Now/Next &amp; deadline radar in IST</li>
              <li className="flex gap-2.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-success)' }} /> <strong>1-tap digest:</strong> WhatsApp stays the mouth, zero migration pain</li>
              <li className="flex gap-2.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-success)' }} /> <strong>Study studio built in:</strong> Focus timer, rain audio &amp; 3D flashcards</li>
              <li className="flex gap-2.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-success)' }} /> <strong>Security-first:</strong> 21/21 RLS tables, SVG ban &amp; Golden Rule recovery</li>
            </ul>
          </div>
        </section>

        {/* 6-TILE POWER FEATURES BENTO */}
        <section className="mt-8" aria-label="Features">
          <div className="mb-4 text-center">
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Everything a real class needs</h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
              Built for Indian schools &amp; coaching batches — fast even on 2 GB RAM phones &amp; slow 3G.
            </p>
          </div>
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { icon: CalendarClock, title: 'Smart Overrides + .ics', desc: 'Substitution, free period, holiday, or exam beats regular schedule automatically — export to Google Calendar.' },
              { icon: Timer, title: 'Focus Studio & Streak', desc: 'Pomodoro timer linked to real homework deadlines with Web Audio rain noise & gentle completion chime.' },
              { icon: Layers, title: 'Offline Notes → Flashcards', desc: 'Convert Term: Definition notes into 3D active-recall flashcards & MCQs in under 50ms. Zero paid AI.' },
              { icon: Flame, title: 'Blackboard Enhance', desc: 'Magic-byte checked uploads (SVG banned) with one-tap high-contrast filter compressed under 300 KB.' },
              { icon: Printer, title: 'Printable A4 QR Poster', desc: 'Pin a crisp zero-dependency QR code on the classroom wall — new students join in 2 taps.' },
              { icon: ShieldCheck, title: 'Flexible Identity & DPDP', desc: 'Join anonymously in 2 taps OR sign in with Email OTP / Google / Apple. Recovery code works without email.' },
            ].map((f) => {
              const Icon = f.icon;
              return (
                <article key={f.title} className="cp-card cp-card-interactive p-5">
                  <span
                    className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl"
                    style={{ background: 'var(--cp-grad-soft)', color: 'var(--cp-copper-strong)' }}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="text-base font-bold">{f.title}</h3>
                  <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>{f.desc}</p>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      <footer
        className="no-print border-t px-4 py-6"
        style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}
      >
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 text-xs">
          <span>ClassPulse · Open-source (MIT) · Built for Cosmo Hacks 2026</span>
          <nav className="flex flex-wrap gap-4" aria-label="Footer navigation">
            <button type="button" onClick={onOpenPrivacy} className="underline hover:opacity-80">{t('privacy')}</button>
            <button type="button" onClick={onOpenTerms} className="underline hover:opacity-80">{t('terms')}</button>
            <button type="button" onClick={onOpenFeedback} className="underline hover:opacity-80">{t('feedback')}</button>
            <button type="button" onClick={onOpenChangelog} className="underline hover:opacity-80">{t('whatsNew')}</button>
          </nav>
        </div>
      </footer>
    </div>
  );
}
