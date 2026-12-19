import {
  ArrowRight,
  Backpack,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Headphones,
  HeartHandshake,
  LogIn,
  LogOut,
  Moon,
  Printer,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { EnergyFibres } from '../components/EnergyFibres';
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

  // Interactive landing sandbox preview state (zero network calls!)
  const [packedDemo, setPackedDemo] = useState<string[]>(['geom']);
  const [demoFlipped, setDemoFlipped] = useState(false);

  const lastProfile = savedProfiles[0];

  const togglePack = (id: string) => {
    setPackedDemo((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const bagPreviewItems = [
    { id: 'lab', label: 'Lab coat + Practical file', meta: 'SUBSTITUTION · CS/Phy Lab' },
    { id: 'ray', label: 'Ray Diagram Worksheet', meta: 'Homework due 8:00 AM' },
    { id: 'geom', label: 'Geometry box & Maths copy', meta: 'Period 3 · Room 12' },
  ];

  const crunchBars = [
    { day: 'Mon', h: 24, label: '1', color: 'var(--cp-info)' },
    { day: 'Tue', h: 16, label: '—', color: 'var(--cp-success)' },
    { day: 'Wed', h: 48, label: '2', color: 'var(--cp-gold)' },
    { day: 'Thu', h: 92, label: '4', color: 'var(--cp-danger)' },
    { day: 'Fri', h: 32, label: '1', color: 'var(--cp-info)' },
    { day: 'Sat', h: 18, label: '—', color: 'var(--cp-success)' },
    { day: 'Sun', h: 20, label: '—', color: 'var(--cp-success)' },
  ];

  const digestSample = `Class 10-B · Tomorrow\n• 08:00 CS Lab (SUBSTITUTION)\n• 08:50 Physics (Lab 1)\n• Pack: Lab coat + Ray Diagram\n• Due: Ray Diagram Worksheet`;

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Hairline Frosted Glass Header */}
      <header
        className="no-print sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          background: 'var(--cp-surface-glass)',
          borderColor: 'var(--cp-border)',
        }}
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2.5 font-extrabold tracking-tight">
            <span
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-xs font-extrabold"
              style={{ background: 'var(--cp-grad-brand)', color: 'var(--cp-on-accent)' }}
              aria-hidden="true"
            >
              CP
            </span>
            <span className="text-base">{t('brand')}</span>
            <span className="hidden rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest sm:inline-block" style={{ borderColor: 'color-mix(in srgb, var(--cp-gold) 40%, transparent)', color: 'var(--cp-copper-strong)' }}>
              Grid OS
            </span>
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
              aria-label={`Switch to ${theme === 'dark' ? 'Daylight Grid' : 'Ambrel Obsidian'} theme`}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {userEmail ? (
              <button
                type="button"
                onClick={onSignOut}
                className="cp-btn cp-btn-secondary min-h-[38px] px-3 text-xs"
                title={`Signed in as ${userEmail}`}
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="cp-btn cp-btn-gold min-h-[38px] px-3 text-xs font-bold"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign in</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="w-full flex-1">
        {/* Ambrel Gold-Filament Hero */}
        <section className="relative overflow-hidden border-b" style={{ borderColor: 'var(--cp-border)' }}>
          <EnergyFibres theme={theme} />
          <div className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-12 pt-14 text-center sm:pb-16 sm:pt-20">
            <div className="mb-5 flex flex-wrap items-center justify-center gap-2">
              <span className="cp-pill">
                <span className="cp-live-dot h-2 w-2 rounded-full" style={{ background: 'var(--cp-gold)' }} />
                Cosmo Hacks 2026 · Free Forever
              </span>
              <span className="rounded-full border px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest" style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-glass)', color: 'var(--cp-muted)' }}>
                Google &amp; Email Sign-In Live
              </span>
            </div>

            <h1 className="mx-auto max-w-4xl text-4xl font-extrabold leading-[1.04] tracking-tight sm:text-6xl">
              Your whole class, running like a{' '}
              <span className="cp-text-gradient">smart grid.</span>
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed sm:text-lg" style={{ color: 'var(--cp-muted)' }}>
              One live brain replaces 200 buried WhatsApp messages. Auto-packs tomorrow&apos;s school bag,
              catches up absent days in one tap, flags exam crunch weeks early, and reads flashcards aloud on the bus ride.
            </p>

            {/* Primary CTA Stack */}
            <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <button type="button" onClick={onJoin} className="cp-btn cp-btn-primary px-6">
                {t('joinClass')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" onClick={onCreate} className="cp-btn cp-btn-secondary px-5">
                {t('createClass')}
              </button>
              <button
                type="button"
                onClick={onTryDemo}
                disabled={busyDemo}
                className="cp-btn cp-btn-gold px-5"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {busyDemo ? 'Loading demo...' : t('tryDemo')}
              </button>
            </div>

            <p className="mt-4 text-xs" style={{ color: 'var(--cp-muted)' }}>
              Students join in 2 taps with a code — no sign-in wall · Or{' '}
              <button
                type="button"
                onClick={onOpenAuth}
                className="font-semibold underline"
                style={{ color: 'var(--cp-copper-strong)' }}
              >
                {userEmail ? `Signed in (${userEmail})` : 'Continue with Google / Email'}
              </button>
            </p>

            {/* My Classes / Quick Resume Strip */}
            {(myClasses.length > 0 || lastProfile) && (
              <div className="mx-auto mt-8 max-w-3xl text-left">
                {myClasses.length > 0 ? (
                  <div className="cp-card-glass p-4">
                    <p className="mb-2.5 font-mono text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--cp-copper-strong)' }}>
                      My synced classes
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {myClasses.slice(0, 4).map((cls) => (
                        <button
                          key={cls.id}
                          type="button"
                          onClick={() => onOpenClass(cls.id)}
                          className="cp-card cp-card-interactive flex items-center justify-between gap-2 p-3 text-left"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold">{cls.name}</p>
                            <p className="font-mono text-[10px] uppercase" style={{ color: 'var(--cp-muted)' }}>
                              {cls.my_role ?? 'member'}
                            </p>
                          </div>
                          <ArrowRight className="h-4 w-4 shrink-0" style={{ color: 'var(--cp-gold)' }} />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : lastProfile ? (
                  <div className="cp-card-glass flex flex-wrap items-center justify-between gap-3 p-3.5">
                    <span className="text-sm">
                      {lastProfile.avatarEmoji} Continue as <strong>{lastProfile.displayName}</strong>
                      {lastProfile.lastClassName ? (
                        <> in <strong>{lastProfile.lastClassName}</strong></>
                      ) : null}
                    </span>
                    <button
                      type="button"
                      onClick={() => onResume(lastProfile)}
                      className="cp-btn cp-btn-secondary min-h-[36px] px-3 text-xs"
                    >
                      Open class →
                    </button>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </section>

        {/* Precision Telemetry Strip */}
        <section className="border-b" style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface)' }}>
          <div className="mx-auto grid max-w-6xl grid-cols-2 divide-x divide-y sm:grid-cols-4 sm:divide-y-0" style={{ borderColor: 'var(--cp-border)' }}>
            {[
              { k: '21 / 21', v: 'RLS tables locked' },
              { k: '0 ₹ / mo', v: 'Free-tier architecture' },
              { k: '2 taps', v: 'Zero-wall code join' },
              { k: 'EN · हिन्दी', v: 'Bilingual & bus audio' },
            ].map((m) => (
              <div key={m.k} className="px-4 py-4 text-center" style={{ borderColor: 'var(--cp-border)' }}>
                <p className="font-mono text-lg font-extrabold tabular-nums sm:text-xl" style={{ color: 'var(--cp-copper-strong)' }}>{m.k}</p>
                <p className="mt-0.5 text-[11px] font-medium" style={{ color: 'var(--cp-muted)' }}>{m.v}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Ambrel Hairline Bento: Try the Real-Life Student Solvers Live */}
        <section className="mx-auto w-full max-w-6xl px-4 py-12">
          <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <span className="cp-pill mb-2">Interactive Preview</span>
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                Built for real school mornings — try it right here.
              </h2>
            </div>
            <p className="font-mono text-[11px] uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>
              Zero sign-in required
            </p>
          </div>

          <div className="cp-grid-frame grid-cols-1 md:grid-cols-12">
            {/* Tile 1: Interactive Bag Packer Preview */}
            <div className="cp-grid-cell flex flex-col justify-between gap-4 p-6 md:col-span-6">
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--cp-copper-strong)' }}>
                    <Backpack className="h-4 w-4" aria-hidden="true" /> Smart Bag Packer
                  </span>
                  <span className="font-mono text-xs font-bold tabular-nums" style={{ color: packedDemo.length === 3 ? 'var(--cp-success)' : 'var(--cp-muted)' }}>
                    {packedDemo.length} / 3 packed
                  </span>
                </div>
                <h3 className="text-lg font-extrabold">Kal ka bag — auto-built from substitutions</h3>
                <p className="mt-1 text-xs" style={{ color: 'var(--cp-muted)' }}>
                  Tap an item below to pack it before bed:
                </p>
                <div className="mt-3.5 space-y-2">
                  {bagPreviewItems.map((item) => {
                    const done = packedDemo.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => togglePack(item.id)}
                        className="flex w-full items-center justify-between gap-2 rounded-xl border p-3 text-left transition"
                        style={{
                          borderColor: done ? 'var(--cp-success)' : 'var(--cp-border)',
                          background: done ? 'var(--cp-success-soft)' : 'var(--cp-surface-alt)',
                        }}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded border"
                            style={{
                              background: done ? 'var(--cp-success)' : 'transparent',
                              borderColor: done ? 'var(--cp-success)' : 'var(--cp-border-strong)',
                              color: '#0B0D12',
                            }}
                          >
                            {done && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                          </span>
                          <div className="min-w-0">
                            <p className="cp-strike-text truncate text-sm font-semibold" data-done={done}>{item.label}</p>
                            <p className="truncate text-[11px]" style={{ color: 'var(--cp-muted)' }}>{item.meta}</p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
              {packedDemo.length === 3 && (
                <p className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--cp-success)' }}>
                  <CheckCircle2 className="h-4 w-4" /> Morning Ready! Zero forgotten copies.
                </p>
              )}
            </div>

            {/* Tile 2: 7-Day Crunch Meter Preview */}
            <div className="cp-grid-cell flex flex-col justify-between gap-4 p-6 md:col-span-6">
              <div>
                <p className="mb-1 font-mono text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--cp-danger)' }}>
                  7-Day Crunch Meter
                </p>
                <h3 className="text-lg font-extrabold">Catch heavy exam weeks before Sunday panic</h3>
                <div className="mt-5 grid grid-cols-7 gap-2">
                  {crunchBars.map((b) => (
                    <div key={b.day} className="flex flex-col items-center gap-1.5 rounded-lg p-2" style={{ background: 'var(--cp-surface-alt)' }}>
                      <div className="flex h-20 w-full items-end justify-center">
                        <div className="w-full max-w-[22px] rounded-t-md" style={{ height: `${b.h}%`, background: b.color }} />
                      </div>
                      <span className="font-mono text-[10px] font-bold">{b.day}</span>
                      <span className="text-[10px] tabular-nums" style={{ color: 'var(--cp-muted)' }}>{b.label}</span>
                    </div>
                  ))}
                </div>
              </div>
              <p className="rounded-xl border p-3 text-xs leading-relaxed" style={{ background: 'var(--cp-grad-soft)', borderColor: 'color-mix(in srgb, var(--cp-gold) 30%, transparent)' }}>
                <strong>Smart nudge:</strong> Thursday is heavy (2 HW + Physics unit test) — knock out one sheet on light Tuesday tonight!
              </p>
            </div>

            {/* Tile 3: 3D Flip + Bus Ride Audio Preview */}
            <div className="cp-grid-cell p-6 md:col-span-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--cp-copper-strong)' }}>
                  <Headphones className="h-4 w-4" aria-hidden="true" /> Bus Ride Audio
                </span>
                <span className="text-[11px] font-semibold" style={{ color: 'var(--cp-muted)' }}>Tap to flip</span>
              </div>
              <div className="cp-flip-scene">
                <button
                  type="button"
                  onClick={() => setDemoFlipped((f) => !f)}
                  className="cp-flip-card w-full text-left"
                  data-flipped={demoFlipped}
                  aria-label="Flip sample flashcard"
                >
                  <div className="cp-flip-face">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--cp-copper-strong)' }}>
                      Q → 3s pause → A
                    </span>
                    <p className="text-base font-bold leading-snug">
                      If resistance stays constant and voltage doubles, what happens to electric current?
                    </p>
                    <span className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--cp-muted)' }}>
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" /> Flip answer
                    </span>
                  </div>
                  <div className="cp-flip-face cp-flip-back">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--cp-copper-strong)' }}>
                      Ohm&apos;s Law (V = I × R)
                    </span>
                    <p className="text-xl font-extrabold">Current doubles! (I ∝ V)</p>
                    <span className="text-xs" style={{ color: 'var(--cp-muted)' }}>Reads aloud in EN &amp; हिन्दी · ₹0 browser voice</span>
                  </div>
                </button>
              </div>
            </div>

            {/* Tile 4: WhatsApp Digest Preview */}
            <div className="cp-grid-cell flex flex-col justify-between gap-4 p-6 md:col-span-7">
              <div>
                <p className="mb-1 font-mono text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--cp-success)' }}>
                  WhatsApp stays the mouth
                </p>
                <h3 className="text-lg font-extrabold">1-tap morning digest for parents &amp; class group</h3>
                <pre
                  className="mt-3 overflow-x-auto rounded-xl border p-4 font-mono text-xs leading-relaxed"
                  style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-alt)', color: 'var(--cp-ink)' }}
                >
                  {digestSample}
                </pre>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard?.writeText(digestSample);
                  onToast('Sample digest copied — paste anywhere!');
                }}
                className="cp-btn cp-btn-secondary w-full text-xs sm:w-auto"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copy digest preview
              </button>
            </div>
          </div>
        </section>

        {/* WhatsApp Chaos vs ClassPulse Grid */}
        <section className="mx-auto w-full max-w-6xl px-4 pb-12">
          <div className="cp-grid-frame grid-cols-1 md:grid-cols-2">
            <div className="cp-grid-cell space-y-3 p-6">
              <p className="font-mono text-[11px] font-bold uppercase tracking-widest" style={{ color: 'var(--cp-danger)' }}>
                Without ClassPulse (WhatsApp Chaos)
              </p>
              <ul className="space-y-2.5 text-sm" style={{ color: 'var(--cp-muted)' }}>
                {[
                  '“Bhai kal kaunsi copy laani hai?” asked 14 times',
                  'Absent 1 day = scrolling through 200 stickers & voice notes',
                  '3 exams + 2 lab files ambush you Sunday night',
                  'Wrong textbook packed after a morning substitution',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <X className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-danger)' }} aria-hidden="true" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="cp-grid-cell space-y-3 p-6" style={{ background: 'linear-gradient(180deg, rgba(245, 185, 66, 0.06) 0%, transparent 100%)' }}>
              <p className="font-mono text-[11px] font-bold uppercase tracking-widest" style={{ color: 'var(--cp-success)' }}>
                With ClassPulse Grid OS
              </p>
              <ul className="space-y-2.5 text-sm">
                {[
                  'Smart Bag Packer builds tomorrow’s exact books & lab gear',
                  '1-tap “I Was Absent” Catch-Up Packet pulls every missed item',
                  '7-Day Crunch Meter warns before exams & homework collide',
                  'Bus Ride Audio reads flashcards hands-free in EN & हिन्दी',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-success)' }} aria-hidden="true" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* 6-Tile Capabilities Grid */}
        <section className="mx-auto w-full max-w-6xl px-4 pb-16">
          <div className="mb-6">
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Engineered for real Indian classrooms</h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
              Ultra-light PWA (&lt; 200 KB gzipped), instant on 2 GB RAM phones, ₹0 forever.
            </p>
          </div>
          <div className="cp-grid-frame grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { icon: Backpack, title: 'Smart School Bag Packer', body: 'Auto-reads tomorrow’s overrides, labs, PE & due homework so you never miss a book or uniform.' },
              { icon: HeartHandshake, title: '“I Was Absent” Catch-Up', body: 'Pick missed dates → one calm packet of periods, new homework, board photos & pinned notices.' },
              { icon: CalendarClock, title: '7-Day Crunch + Overrides', body: 'Spots heavy test clusters early and exports your timetable straight to Google Calendar (.ics).' },
              { icon: Headphones, title: 'Bus Ride Audio Revision', body: 'Hands-free Q → 3s pause → A spoken flashcard loop in EN or हिन्दी with zero paid AI APIs.' },
              { icon: Printer, title: 'Printable A4 QR Poster', body: 'Pin a crisp zero-dependency QR code on the classroom wall — new kids join in 2 taps.' },
              { icon: ShieldCheck, title: 'Google, Email OTP & RLS', body: '21/21 RLS-locked tables, SVG upload ban, Google OAuth, live Brevo OTP & recovery codes.' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <article key={item.title} className="cp-grid-cell p-6">
                  <span
                    className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl border"
                    style={{ background: 'var(--cp-grad-soft)', borderColor: 'color-mix(in srgb, var(--cp-gold) 30%, transparent)' }}
                  >
                    <Icon className="h-5 w-5" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
                  </span>
                  <h3 className="text-base font-bold">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed" style={{ color: 'var(--cp-muted)' }}>{item.body}</p>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="no-print border-t py-6 text-center text-xs" style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-5 gap-y-2 px-4">
          <button type="button" onClick={onOpenPrivacy} className="hover:underline">Privacy</button>
          <button type="button" onClick={onOpenTerms} className="hover:underline">Terms</button>
          <button type="button" onClick={onOpenFeedback} className="hover:underline">Feedback</button>
          <button type="button" onClick={onOpenChangelog} className="hover:underline">Changelog</button>
          <span>© 2026 ClassPulse · MIT License</span>
        </div>
      </footer>
    </div>
  );
}
