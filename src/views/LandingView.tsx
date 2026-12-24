import {
  ArrowRight,
  Check,
  Download,
  HeartHandshake,
  MessageCircle,
  Moon,
  RotateCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useState } from 'react';
import { ModalSheet } from '../components/Sheets';
import { useI18n } from '../lib/i18n';
import type { ClassRecord, SavedProfile, ThemeMode } from '../types';

const APK_DOWNLOAD_URL = 'https://github.com/pavit12301611/classpulse/releases/latest/download/ClassPulse.apk';

export function LandingView({
  savedProfiles,
  userEmail,
  isAdmin = false,
  onOpenAdmin,
  authBanner,
  onDismissAuthBanner,
  myClasses,
  theme,
  onToggleTheme,
  onOpenAuth,
  onOpenAccount,
  onOpenRecoveryCode,
  onCreate,
  onJoin,
  onJoinWithCode,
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
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
  authBanner?: string | null;
  onDismissAuthBanner?: () => void;
  myClasses: ClassRecord[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenAuth: () => void;
  onOpenAccount: () => void;
  onOpenRecoveryCode: () => void;
  onSignOut: () => void;
  onCreate: () => void;
  onJoin: () => void;
  onJoinWithCode: (code: string) => void;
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
  const [quickCode, setQuickCode] = useState('');
  const [showApkModal, setShowApkModal] = useState(false);
  const isInsideApk = typeof navigator !== 'undefined' && navigator.userAgent.includes('ClassPulseAPK');
  const lastProfile = savedProfiles[0];

  const togglePack = (id: string) =>
    setPacked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const bagItems = [
    ['lab', 'Lab coat + Practical file', 'Switched to Physics Lab'],
    ['ray', 'Ray Diagram worksheet', 'Due tomorrow · 8:00 AM'],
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

  // Core sharp pillars — lead with the 3 unforgettable hooks + private safety
  const features = [
    {
      title: 'WhatsApp Auto-Digest',
      body: 'Link via QR or 8-digit code. Auto-sends today’s single-day classes, homework, and join link every morning.',
      icon: MessageCircle,
      bg: 'var(--cp-clay-mint)',
      badge: 'var(--cp-grad-mint)',
      radius: '34px 20px 30px 24px',
      tag: 'AUTO',
    },
    {
      title: 'Absent Catch-Up',
      body: 'Missed a day? Pull every note, task, and deadline you missed in one tap.',
      icon: HeartHandshake,
      bg: 'var(--cp-clay-peach)',
      badge: 'var(--cp-grad-brand)',
      radius: '20px 34px 24px 30px',
      tag: '1-TAP',
    },
    {
      title: 'PDF → Instant Quiz',
      body: 'Turn any chapter PDF into MCQs & flashcards in browser memory — zero raw uploads.',
      icon: Sparkles,
      bg: 'var(--cp-clay-sky)',
      badge: 'var(--cp-grad-sky)',
      radius: '30px 22px 34px 18px',
      tag: 'LOCAL',
    },
    {
      title: 'Safe Doubt Box',
      body: 'Ask without awkwardness — hidden from peers, moderated by your teacher, zero DMs.',
      icon: ShieldCheck,
      bg: 'var(--cp-clay-lav)',
      badge: 'var(--cp-grad-lav)',
      radius: '22px 30px 18px 34px',
      tag: 'SAFE',
    },
  ];

  return (
    <div className="relative min-h-dvh pb-12">
      {/* Zero-blur ambient colour washes (0ms mobile GPU cost — identical soft glow!) */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[640px] overflow-hidden"
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(360px 300px at 8% 12%, var(--cp-glow-a), transparent 72%), radial-gradient(400px 320px at 94% 18%, var(--cp-glow-b), transparent 72%), radial-gradient(340px 260px at 45% 88%, var(--cp-glow-c), transparent 74%)',
        }}
      />

      {/* Sleek Sticky Top Bar — clean edge-to-edge on mobile (no bulky oval), soft rounded-2xl on tablet/desktop */}
      <header className="sticky top-0 z-30 w-full sm:mx-auto sm:max-w-6xl sm:px-6 sm:pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div
          className="cp-glass flex items-center justify-between gap-1.5 border-b px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:rounded-2xl sm:border sm:px-4 sm:py-2 sm:shadow-[var(--cp-shadow-1)]"
          style={{ borderColor: 'var(--cp-border)' }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center sm:h-9 sm:w-9">
              <img src="/logo-mark.webp" alt="" width={36} height={36} decoding="async" className="h-8 w-8 object-contain drop-shadow-sm sm:h-9 sm:w-9" />
            </span>
            <span className="truncate text-[15px] font-black tracking-tight sm:text-base">ClassPulse</span>
            {!isInsideApk && (
              <button
                type="button"
                onClick={() => setShowApkModal(true)}
                className="cp-btn cp-btn-secondary ml-0.5 inline-flex min-h-[32px] gap-1 px-2 text-xs font-bold sm:ml-1 sm:min-h-[34px] sm:gap-1.5 sm:px-3"
                aria-label="Download Android app"
                title="Download Android app"
              >
                <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden min-[390px]:inline">App</span>
              </button>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button type="button" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')} className="cp-btn cp-btn-secondary min-h-[34px] px-2 text-xs sm:min-h-[38px] sm:px-3">
              {lang === 'en' ? 'हिन्दी' : 'EN'}
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="cp-btn cp-btn-secondary h-[34px] min-h-0 w-[34px] p-0 sm:h-[38px] sm:w-[38px]"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="cp-btn min-h-[34px] gap-1 px-2.5 text-xs font-extrabold text-white sm:min-h-[38px] sm:px-3"
                style={{ background: 'var(--cp-grad-brand)' }}
                aria-label="Open owner admin panel"
                title="Admin Panel"
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Admin</span>
              </button>
            )}
            {userEmail ? (
              <button
                type="button"
                onClick={onOpenAccount}
                className="cp-btn cp-btn-secondary min-h-[34px] gap-1.5 px-2.5 text-xs sm:min-h-[38px] sm:px-3"
                aria-label={`Account status: signed in as ${userEmail}`}
              >
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: 'var(--cp-success)' }} aria-hidden="true" />
                <span>Account</span>
              </button>
            ) : (
              <button type="button" onClick={onOpenAuth} className="cp-btn cp-btn-primary min-h-[34px] px-3 text-xs sm:min-h-[38px] sm:px-3.5">Sign in</button>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl space-y-5 px-3.5 pt-5 sm:space-y-8 sm:px-6 sm:pt-10">
        {authBanner && (
          <div
            className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-bold sm:text-sm"
            style={{
              background: 'var(--cp-success-soft)',
              borderColor: 'color-mix(in srgb, var(--cp-success) 38%, transparent)',
              color: 'var(--cp-success)',
            }}
            role="status"
          >
            <span className="min-w-0 break-all">✓ {authBanner}</span>
            <button type="button" onClick={onDismissAuthBanner} className="shrink-0 underline">OK</button>
          </div>
        )}
        {/* HERO BENTO — Airy, un-compressed across 320px phones to wide desktops */}
        <section className="grid gap-4 sm:gap-5 lg:grid-cols-12 lg:items-stretch">
          <div
            className="cp-clay-pill cp-clay-hero flex flex-col justify-between border p-5 sm:p-8 lg:col-span-7 lg:p-10"
            style={{
              background: 'var(--cp-surface)',
              borderColor: 'var(--cp-border)',
            }}
          >
            <div>
              <span className="cp-pill mb-4 sm:mb-5">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Built for real class groups
              </span>
              <h1 className="text-[clamp(1.95rem,7vw,3.15rem)] font-black leading-[1.08] tracking-tight">
                One timetable.{' '}
                <span className="cp-text-gradient">Auto-sent on WhatsApp.</span>
              </h1>
              <p className="mt-3.5 max-w-xl text-[15px] leading-relaxed sm:mt-4 sm:text-lg" style={{ color: 'var(--cp-muted)' }}>
                Link your class WhatsApp once to auto-send today&apos;s single-day digest with a direct join link — plus 1-tap Absent Catch-Up and instant PDF quizzes. No signup wall.
              </p>
            </div>

            <div className="mt-6 space-y-3 sm:mt-8">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                <button type="button" onClick={onTryDemo} disabled={busyDemo} className="cp-btn cp-btn-primary min-h-[48px] w-full px-6 text-sm sm:min-h-[50px] sm:w-auto sm:text-base">
                  {busyDemo ? 'Opening…' : 'Open Demo Class'} <ArrowRight className="h-4 w-4" />
                </button>
                <div className="grid grid-cols-2 gap-2.5 sm:flex">
                  <button type="button" onClick={onCreate} className="cp-btn cp-btn-gold min-h-[46px] px-4 text-sm sm:min-h-[50px] sm:px-5">
                    Create class
                  </button>
                  <button type="button" onClick={onJoin} className="cp-btn cp-btn-secondary min-h-[46px] px-4 text-sm sm:min-h-[50px]">
                    Have a link?
                  </button>
                </div>
              </div>

              {/* Zero-friction instant code jump */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = quickCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10);
                  if (clean.length >= 4) onJoinWithCode(clean);
                  else onJoin();
                }}
                className="flex w-full max-w-md items-center gap-2 rounded-2xl border p-1.5"
                style={{ background: 'var(--cp-surface-alt)', borderColor: 'var(--cp-border)' }}
              >
                <input
                  value={quickCode}
                  onChange={(e) => setQuickCode(e.target.value.toUpperCase().slice(0, 10))}
                  placeholder="Class code (e.g. AB12CD)"
                  aria-label="Enter class code to join instantly"
                  className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-sm font-bold tracking-widest outline-none placeholder:font-sans placeholder:font-medium placeholder:tracking-normal"
                  style={{ color: 'var(--cp-ink)' }}
                />
                <button type="submit" className="cp-btn cp-btn-secondary min-h-[38px] shrink-0 px-3.5 text-xs font-extrabold">
                  Join <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </form>

              {!isInsideApk && (
                <button
                  type="button"
                  onClick={() => setShowApkModal(true)}
                  className="cp-btn cp-btn-secondary min-h-[44px] w-full justify-center text-xs font-bold md:hidden"
                >
                  <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Download Android App (.apk)</span>
                </button>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[11px] font-bold" style={{ color: 'var(--cp-muted)' }}>
                <button
                  type="button"
                  onClick={onOpenRecoveryCode}
                  className="underline hover:opacity-80"
                  style={{ color: 'var(--cp-copper-strong)' }}
                >
                  Have a 12-char recovery code?
                </button>
                <button
                  type="button"
                  onClick={onOpenAccount}
                  className="underline hover:opacity-80"
                >
                  {userEmail ? `Signed in (${userEmail.split('@')[0]})` : 'Account status'}
                </button>
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-0.5 text-[11px] font-bold" style={{ color: 'var(--cp-muted)' }}>
                <span>✓ Zero signup wall</span>
                <span>✓ Shared-phone friendly</span>
                <span>✓ Works with WhatsApp</span>
                <span>✓ 22/22 WCAG AA/AAA</span>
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
                      Resume {lastProfile.lastClassName} →
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Soft Sculpted Interactive Preview Box (concentric inner pills!) */}
          <div
            className="cp-clay-pill cp-clay-alt flex flex-col justify-between gap-4 border p-4 sm:p-6 lg:col-span-5"
            style={{
              background: 'var(--cp-clay-peach)',
              borderColor: 'var(--cp-border)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-black tracking-tight">Try it · Bag Check</span>
              <span
                className="rounded-full px-3 py-1 text-[11px] font-extrabold"
                style={{ background: 'var(--cp-success-soft)', color: 'var(--cp-success)' }}
              >
                {packed.length}/{bagItems.length} packed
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
                    className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition active:scale-[0.98]"
                    style={{
                      borderRadius: '20px 14px 20px 14px',
                      background: done ? 'var(--cp-success-soft)' : 'var(--cp-surface)',
                      border: `1px solid ${done ? 'color-mix(in srgb, var(--cp-success) 35%, transparent)' : 'var(--cp-border)'}`,
                      boxShadow: done ? 'none' : 'var(--cp-shadow-1)',
                    }}
                  >
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2"
                      style={{
                        borderColor: done ? 'var(--cp-success)' : 'var(--cp-border-strong)',
                        background: done ? 'var(--cp-success)' : 'var(--cp-surface-alt)',
                        color: 'var(--cp-on-accent)',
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
                borderRadius: '18px 28px 18px 28px',
                boxShadow: 'var(--cp-shadow-1)',
              }}
            >
              <span className="min-w-0">
                <span className="block text-[10px] font-extrabold uppercase tracking-[0.14em]" style={{ color: 'var(--cp-lavender)' }}>
                  {flipped ? 'Answer · tap to flip' : 'Flashcard · tap to flip'}
                </span>
                <span className="mt-0.5 block text-sm font-extrabold">
                  {flipped ? 'V = I × R (Voltage = Current × Resistance)' : 'State Ohm’s Law formula'}
                </span>
              </span>
              <RotateCw className="h-4 w-4 shrink-0" style={{ color: 'var(--cp-lavender)' }} />
            </button>
          </div>
        </section>

        {/* 4 Cool Sculpted Feature Boxes — each with its own soft pillow silhouette & matte pastel tint! */}
        <section className="cp-below-fold grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <article
                key={f.title}
                className="cp-clay-pill cp-clay-feature flex flex-col gap-3 border p-5 transition hover:-translate-y-1"
                style={{
                  background: f.bg,
                  borderColor: 'var(--cp-border)',
                }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="flex h-12 w-12 items-center justify-center text-white"
                    style={{
                      background: f.badge,
                      borderRadius: '18px 14px 18px 12px',
                      boxShadow: '0 8px 18px rgba(0,0,0,0.14), inset 0 2px 3px rgba(255,255,255,0.45)',
                    }}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span
                    className="rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-widest"
                    style={{ background: 'var(--cp-surface)', color: 'var(--cp-muted)' }}
                  >
                    {f.tag}
                  </span>
                </div>
                <h2 className="text-base font-black tracking-tight">{f.title}</h2>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--cp-muted)' }}>{f.body}</p>
              </article>
            );
          })}
        </section>

        {/* Before vs After — 3-second judge & student clarity */}
        <section className="cp-below-fold grid gap-4 md:grid-cols-2">
          <div
            className="cp-clay-pill border p-5 sm:p-6"
            style={{
              background: 'var(--cp-surface)',
              borderColor: 'var(--cp-border)',
              borderRadius: '26px 18px 26px 18px',
            }}
          >
            <span className="rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest" style={{ background: 'var(--cp-danger-soft)', color: 'var(--cp-danger)' }}>
              Before · WhatsApp only
            </span>
            <ul className="mt-3 space-y-2 text-sm" style={{ color: 'var(--cp-muted)' }}>
              <li>✕ Homework buried under 200 &ldquo;present ma&apos;am&rdquo; &amp; sticker messages</li>
              <li>✕ Nobody knows which teacher swap or room change is actually final</li>
              <li>✕ Absent for one day? Ask 4 friends for photos &amp; still miss a deadline</li>
              <li>✕ Students stay silent because asking doubts publicly feels awkward</li>
            </ul>
          </div>
          <div
            className="cp-clay-pill border p-5 sm:p-6"
            style={{
              background: 'var(--cp-clay-mint)',
              borderColor: 'color-mix(in srgb, var(--cp-success) 30%, var(--cp-border))',
              borderRadius: '18px 26px 18px 26px',
            }}
          >
            <span className="rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest" style={{ background: 'var(--cp-success-soft)', color: 'var(--cp-success)' }}>
              With ClassPulse + WhatsApp
            </span>
            <ul className="mt-3 space-y-2 text-sm font-medium" style={{ color: 'var(--cp-ink)' }}>
              <li>✓ One live link shows tomorrow&apos;s periods, homework &amp; pinned notices</li>
              <li>✓ 1-tap <strong>Share to WhatsApp</strong> sends a clean evening digest to the group</li>
              <li>✓ <strong>I Was Absent</strong> &amp; <strong>Pack Bag</strong> compute your exact catch-up automatically</li>
              <li>✓ Moderated Doubt Box hides names from classmates while staying safe</li>
            </ul>
          </div>
        </section>

        {/* Lower Bento: Soft Workload Meter + Privacy/Safety Box */}
        <section className="cp-below-fold grid gap-5 lg:grid-cols-12">
          <div
            className="cp-clay-pill flex flex-col justify-between border p-6 sm:p-7 lg:col-span-7"
            style={{
              background: 'var(--cp-clay-butter)',
              borderColor: 'var(--cp-border)',
              borderRadius: '36px 22px 34px 26px',
            }}
          >
            <div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em]" style={{ color: 'var(--cp-gold)' }}>
                7-Day Crunch Meter
              </span>
              <h2 className="mt-1 text-xl font-black tracking-tight sm:text-2xl">See heavy test days before they hit</h2>
              <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
                Thursday stacks up (4 items due) — get a head start on Tuesday.
              </p>
            </div>
            <div className="mt-6 flex h-32 items-end gap-2 sm:gap-3">
              {weekLoad.map(([day, h, color]) => (
                <div key={day} className="flex flex-1 flex-col items-center gap-2">
                  <div
                    className="flex h-24 w-full items-end overflow-hidden rounded-full p-1"
                    style={{ background: 'var(--cp-surface)', boxShadow: 'var(--cp-shadow-inset)' }}
                  >
                    <div className="w-full rounded-full transition-all" style={{ height: `${h}%`, background: color }} />
                  </div>
                  <span className="text-[11px] font-bold" style={{ color: 'var(--cp-muted)' }}>{day}</span>
                </div>
              ))}
            </div>
          </div>

          <div
            className="cp-clay-pill flex flex-col justify-between gap-5 border p-6 sm:p-7 lg:col-span-5"
            style={{
              background: 'var(--cp-clay-sky)',
              borderColor: 'var(--cp-border)',
              borderRadius: '22px 36px 26px 34px',
            }}
          >
            <div className="space-y-3">
              <span
                className="flex h-12 w-12 items-center justify-center text-white"
                style={{
                  background: 'var(--cp-grad-mint)',
                  borderRadius: '14px 18px 14px 18px',
                  boxShadow: '0 8px 18px rgba(5,150,105,0.22), inset 0 2px 3px rgba(255,255,255,0.45)',
                }}
              >
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="text-xl font-black tracking-tight sm:text-2xl">Zero noise. Actually safe.</h2>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--cp-muted)' }}>
                No follower counts, no random 1:1 DMs, no scrolling traps. Group discussions live in topic channels with Quiet Mode for exam focus, and the Doubt Box hides names from classmates while teachers moderate flagged posts.
              </p>
              <button
                type="button"
                onClick={onOpenPrivacy}
                className="inline-flex flex-wrap items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold transition hover:opacity-85"
                style={{
                  borderColor: 'color-mix(in srgb, var(--cp-success) 38%, transparent)',
                  background: 'var(--cp-success-soft)',
                  color: 'var(--cp-success)',
                }}
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>DPDP-friendly · No ads · No session replay · No Google Fonts</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button type="button" onClick={onTryDemo} disabled={busyDemo} className="cp-btn cp-btn-primary">
                Try it live <ArrowRight className="h-4 w-4" />
              </button>
              <button type="button" onClick={onCreate} className="cp-btn cp-btn-secondary">
                Create class
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto mt-10 flex max-w-6xl flex-col items-center justify-between gap-3 border-t px-4 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center text-xs sm:flex-row sm:px-6 sm:text-left" style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}>
        <span className="font-bold">ClassPulse · Calm school workspace</span>
        <div className="flex flex-wrap gap-4 font-bold">
          <button type="button" onClick={onOpenPrivacy} className="hover:underline">Privacy</button>
          <button type="button" onClick={onOpenTerms} className="hover:underline">Terms</button>
          <button type="button" onClick={onOpenFeedback} className="hover:underline">Feedback</button>
          <button type="button" onClick={onOpenChangelog} className="hover:underline">What’s new</button>
        </div>
      </footer>

      <ModalSheet open={showApkModal} title="ClassPulse Android App (.apk)" onClose={() => setShowApkModal(false)}>
        <div className="space-y-3.5 text-sm">
          <p className="text-xs leading-relaxed" style={{ color: 'var(--cp-muted)' }}>
            Optional direct Android app — identical live features, timetable, homework, notes, Privacy Policy, and zero trackers or ads.
          </p>
          <a
            href={APK_DOWNLOAD_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="cp-btn cp-btn-primary w-full justify-center"
          >
            <Download className="h-4 w-4" aria-hidden="true" /> Download ClassPulse.apk
          </a>
          <div className="rounded-2xl p-3 text-xs leading-relaxed" style={{ background: 'var(--cp-surface-alt)', color: 'var(--cp-muted)' }}>
            <strong>How to install (30 seconds):</strong>
            <ol className="mt-1 list-decimal space-y-0.5 pl-4">
              <li>Tap Download above and open <code>ClassPulse.apk</code>.</li>
              <li>If Android asks, allow &ldquo;Install unknown apps&rdquo; once for your browser.</li>
              <li>Sign in with your class code or Email OTP (Google Sign-In works best in Chrome).</li>
            </ol>
          </div>
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--cp-muted)' }}>
            <span>Package: <code>app.classpulse.school</code></span>
            <button
              type="button"
              onClick={() => {
                setShowApkModal(false);
                onOpenPrivacy();
              }}
              className="font-bold underline"
              style={{ color: 'var(--cp-copper-strong)' }}
            >
              Privacy Policy
            </button>
          </div>
        </div>
      </ModalSheet>
    </div>
  );
}
