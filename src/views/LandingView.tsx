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
  X,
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

  const features = [
    {
      title: 'WhatsApp Auto-Digest',
      body: 'Link via QR or 8-digit code. Auto-sends today’s single-day classes, homework, and join link every morning.',
      icon: MessageCircle,
      iconColor: 'var(--cp-success)',
      iconBg: 'var(--cp-success-soft)',
      tag: 'AUTO',
    },
    {
      title: 'Absent Catch-Up',
      body: 'Missed a day? Pull every note, task, and deadline you missed in one tap — no chasing screenshots.',
      icon: HeartHandshake,
      iconColor: 'var(--cp-copper-strong)',
      iconBg: 'var(--cp-grad-soft)',
      tag: '1-TAP',
    },
    {
      title: 'PDF → Instant Quiz',
      body: 'Turn any chapter PDF into MCQs & flashcards directly in browser memory — zero raw uploads.',
      icon: Sparkles,
      iconColor: 'var(--cp-info)',
      iconBg: 'var(--cp-info-soft)',
      tag: 'LOCAL',
    },
    {
      title: 'Safe Doubt Box',
      body: 'Ask without awkwardness — hidden from peers, moderated by your teacher, zero random DMs.',
      icon: ShieldCheck,
      iconColor: 'var(--cp-lavender)',
      iconBg: 'var(--cp-lavender-soft)',
      tag: 'SAFE',
    },
  ];

  return (
    <div className="relative min-h-dvh pb-16">
      {/* Ultra-slim sticky top navigation bar — edge-to-edge on mobile, crisp hairline bar on desktop */}
      <header className="sticky top-0 z-30 w-full sm:mx-auto sm:max-w-6xl sm:px-6 sm:pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div
          className="cp-glass flex h-14 items-center justify-between gap-2 border-b px-4 sm:rounded-2xl sm:border sm:px-5 sm:shadow-[var(--cp-shadow-1)]"
          style={{ borderColor: 'var(--cp-border)' }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src="/logo-mark.webp"
              alt=""
              width={28}
              height={28}
              decoding="async"
              className="h-7 w-7 shrink-0 object-contain"
            />
            <span className="truncate text-[15px] font-bold tracking-tight">ClassPulse</span>
            {!isInsideApk && (
              <button
                type="button"
                onClick={() => setShowApkModal(true)}
                className="cp-btn cp-btn-secondary ml-1 inline-flex min-h-[32px] gap-1 px-2 text-xs font-bold"
                aria-label="Download Android app"
                title="Download Android app"
              >
                <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden min-[390px]:inline">App</span>
              </button>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="cp-btn cp-btn-secondary min-h-[32px] px-2.5 py-1 text-xs"
            >
              {lang === 'en' ? 'हिन्दी' : 'EN'}
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="cp-btn cp-btn-secondary h-8 min-h-0 w-8 p-0"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="cp-btn cp-btn-secondary min-h-[32px] gap-1 px-2.5 py-1 text-xs"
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
                className="cp-btn cp-btn-secondary min-h-[32px] gap-1.5 px-2.5 py-1 text-xs"
                aria-label={`Account status: signed in as ${userEmail}`}
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--cp-success)' }} aria-hidden="true" />
                <span>Account</span>
              </button>
            ) : (
              <button type="button" onClick={onOpenAuth} className="cp-btn cp-btn-primary min-h-[32px] px-3 py-1 text-xs">
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl space-y-12 px-4 pt-8 sm:space-y-16 sm:px-6 sm:pt-14">
        {authBanner && (
          <div
            className="flex items-center justify-between gap-3 rounded-[var(--cp-r-input)] border px-4 py-3 text-xs font-semibold sm:text-sm"
            style={{
              background: 'var(--cp-success-soft)',
              borderColor: 'color-mix(in srgb, var(--cp-success) 32%, transparent)',
              color: 'var(--cp-success)',
            }}
            role="status"
          >
            <span className="min-w-0 break-all">✓ {authBanner}</span>
            <button type="button" onClick={onDismissAuthBanner} className="shrink-0 underline">OK</button>
          </div>
        )}

        {/* HERO — Sharp asymmetric editorial split with interactive desk preview */}
        <section className="grid gap-8 lg:grid-cols-12 lg:items-center lg:gap-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="space-y-4">
              <span className="cp-pill">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--cp-copper)' }} aria-hidden="true" />
                Built for real class groups · Free forever
              </span>
              <h1 className="text-[clamp(2.15rem,5.4vw,3.55rem)] font-bold leading-[1.06] tracking-[-0.032em]">
                One timetable.{' '}
                <span className="cp-text-gradient">Auto-sent on WhatsApp.</span>
              </h1>
              <p className="max-w-xl text-[15px] leading-relaxed sm:text-[17px]" style={{ color: 'var(--cp-muted)' }}>
                Link your class WhatsApp once to auto-send today&apos;s single-day digest with a direct join link — plus 1-tap Absent Catch-Up and instant PDF quizzes. No signup wall.
              </p>
            </div>

            <div className="space-y-3.5">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={onTryDemo}
                  disabled={busyDemo}
                  className="cp-btn cp-btn-primary min-h-[44px] w-full px-5 text-sm sm:w-auto"
                >
                  {busyDemo ? 'Opening…' : 'Open Demo Class'} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <div className="grid grid-cols-2 gap-2.5 sm:flex">
                  <button type="button" onClick={onCreate} className="cp-btn cp-btn-gold min-h-[44px] px-4 text-sm">
                    Create class
                  </button>
                  <button type="button" onClick={onJoin} className="cp-btn cp-btn-secondary min-h-[44px] px-4 text-sm">
                    Have a link?
                  </button>
                </div>
              </div>

              {/* Clean inline class-code join */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = quickCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10);
                  if (clean.length >= 4) onJoinWithCode(clean);
                  else onJoin();
                }}
                className="flex w-full max-w-md items-center gap-2 rounded-[var(--cp-r-input)] border p-1"
                style={{
                  background: 'var(--cp-surface)',
                  borderColor: 'var(--cp-border-strong)',
                  boxShadow: 'var(--cp-shadow-1)',
                }}
              >
                <input
                  value={quickCode}
                  onChange={(e) => setQuickCode(e.target.value.toUpperCase().slice(0, 10))}
                  placeholder="Enter class code (e.g. AB12CD)"
                  aria-label="Enter class code to join instantly"
                  className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-sm font-semibold tracking-wider outline-none placeholder:font-sans placeholder:font-normal placeholder:tracking-normal"
                  style={{ color: 'var(--cp-ink)' }}
                />
                <button type="submit" className="cp-btn cp-btn-secondary min-h-[36px] shrink-0 px-3 text-xs font-semibold">
                  Join <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </form>

              {!isInsideApk && (
                <button
                  type="button"
                  onClick={() => setShowApkModal(true)}
                  className="cp-btn cp-btn-secondary min-h-[40px] w-full justify-center text-xs md:hidden"
                >
                  <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Download Android App (.apk)</span>
                </button>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs" style={{ color: 'var(--cp-muted)' }}>
                <button
                  type="button"
                  onClick={onOpenRecoveryCode}
                  className="font-medium underline underline-offset-4 hover:opacity-80"
                  style={{ color: 'var(--cp-ink)' }}
                >
                  Have a 12-char recovery code?
                </button>
                <span aria-hidden="true" className="opacity-30">·</span>
                <button type="button" onClick={onOpenAccount} className="font-medium underline underline-offset-4 hover:opacity-80">
                  {userEmail ? `Signed in (${userEmail.split('@')[0]})` : 'Account status'}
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
                      Resume {lastProfile.lastClassName} →
                    </button>
                  )}
                </div>
              )}

              <div
                className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t pt-4 text-xs font-medium"
                style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}
              >
                <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5" style={{ color: 'var(--cp-success)' }} /> Zero signup wall</span>
                <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5" style={{ color: 'var(--cp-success)' }} /> Shared-phone friendly</span>
                <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5" style={{ color: 'var(--cp-success)' }} /> WhatsApp digest</span>
                <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5" style={{ color: 'var(--cp-success)' }} /> WCAG AA/AAA</span>
              </div>
            </div>
          </div>

          {/* Crisp App Preview Frame */}
          <div className="cp-card-elevated overflow-hidden lg:col-span-5">
            <div
              className="flex items-center justify-between border-b px-4 py-3"
              style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-alt)' }}
            >
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ background: 'var(--cp-success)' }} aria-hidden="true" />
                <span className="text-xs font-semibold">Interactive Preview · Bag Check</span>
              </div>
              <span className="rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums" style={{ background: 'var(--cp-surface)', color: 'var(--cp-muted)', border: '1px solid var(--cp-border)' }}>
                {packed.length}/{bagItems.length}
              </span>
            </div>

            <div className="space-y-2 p-4 sm:p-5">
              {bagItems.map(([id, label, sub]) => {
                const done = packed.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => togglePack(id)}
                    className="flex w-full items-center gap-3 rounded-[var(--cp-r-tile)] border px-3.5 py-3 text-left transition active:scale-[0.99]"
                    style={{
                      background: done ? 'var(--cp-surface-alt)' : 'var(--cp-surface)',
                      borderColor: done ? 'var(--cp-border)' : 'var(--cp-border-strong)',
                    }}
                  >
                    <span
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border"
                      style={{
                        borderColor: done ? 'var(--cp-success)' : 'var(--cp-border-strong)',
                        background: done ? 'var(--cp-success)' : 'var(--cp-surface)',
                        color: 'var(--cp-on-accent)',
                      }}
                    >
                      {done && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-[13px] font-semibold ${done ? 'line-through opacity-55' : ''}`}>{label}</span>
                      <span className="block truncate text-xs" style={{ color: 'var(--cp-muted)' }}>{sub}</span>
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setFlipped((v) => !v)}
                className="mt-3 flex w-full items-center justify-between gap-3 rounded-[var(--cp-r-tile)] border p-3.5 text-left transition hover:opacity-95 active:scale-[0.99]"
                style={{
                  background: 'var(--cp-grad-soft)',
                  borderColor: 'color-mix(in srgb, var(--cp-copper) 22%, var(--cp-border))',
                }}
              >
                <span className="min-w-0">
                  <span className="block font-mono text-[10px] font-semibold uppercase tracking-[0.08em]" style={{ color: 'var(--cp-copper-strong)' }}>
                    {flipped ? 'Answer · tap to flip' : 'Flashcard · tap to flip'}
                  </span>
                  <span className="mt-1 block text-[13px] font-semibold">
                    {flipped ? 'V = I × R (Voltage = Current × Resistance)' : 'State Ohm’s Law formula'}
                  </span>
                </span>
                <RotateCw className="h-4 w-4 shrink-0" style={{ color: 'var(--cp-copper-strong)' }} />
              </button>
            </div>
          </div>
        </section>

        {/* Core Pillars — clean uniform grid, hairline cards */}
        <section className="cp-below-fold space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em]" style={{ color: 'var(--cp-copper-strong)' }}>
                Core Workflow
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">Everything a class actually needs</h2>
            </div>
          </div>
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <article key={f.title} className="cp-card flex flex-col gap-3 p-5">
                  <div className="flex items-center justify-between">
                    <span
                      className="cp-icon-badge"
                      style={{ background: f.iconBg, color: f.iconColor, borderColor: 'transparent' }}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span
                      className="rounded-[6px] px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider"
                      style={{ background: 'var(--cp-surface-alt)', color: 'var(--cp-muted)' }}
                    >
                      {f.tag}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-[15px] font-semibold tracking-tight">{f.title}</h3>
                    <p className="mt-1 text-[13px] leading-relaxed" style={{ color: 'var(--cp-muted)' }}>{f.body}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Before vs After — crisp split table feel */}
        <section className="cp-below-fold grid gap-4 md:grid-cols-2">
          <div className="cp-card p-5 sm:p-6">
            <span
              className="inline-flex items-center rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider"
              style={{ background: 'var(--cp-danger-soft)', color: 'var(--cp-danger)' }}
            >
              Before · WhatsApp only
            </span>
            <ul className="mt-4 space-y-2.5 text-[13px] leading-relaxed" style={{ color: 'var(--cp-muted)' }}>
              <li className="flex gap-2.5"><X className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-danger)' }} /> Homework buried under 200 &ldquo;present ma&apos;am&rdquo; &amp; sticker messages</li>
              <li className="flex gap-2.5"><X className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-danger)' }} /> Nobody knows which teacher swap or room change is actually final</li>
              <li className="flex gap-2.5"><X className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-danger)' }} /> Absent for one day? Ask 4 friends for photos &amp; still miss a deadline</li>
              <li className="flex gap-2.5"><X className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-danger)' }} /> Students stay silent because asking doubts publicly feels awkward</li>
            </ul>
          </div>
          <div
            className="cp-card p-5 sm:p-6"
            style={{ borderColor: 'color-mix(in srgb, var(--cp-success) 30%, var(--cp-border))' }}
          >
            <span
              className="inline-flex items-center rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider"
              style={{ background: 'var(--cp-success-soft)', color: 'var(--cp-success)' }}
            >
              With ClassPulse + WhatsApp
            </span>
            <ul className="mt-4 space-y-2.5 text-[13px] leading-relaxed" style={{ color: 'var(--cp-ink)' }}>
              <li className="flex gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-success)' }} /> One live link shows tomorrow&apos;s periods, homework &amp; pinned notices</li>
              <li className="flex gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-success)' }} /> 1-tap <strong>Share to WhatsApp</strong> sends a clean evening digest to the group</li>
              <li className="flex gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-success)' }} /> <strong>I Was Absent</strong> &amp; <strong>Pack Bag</strong> compute your exact catch-up automatically</li>
              <li className="flex gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-success)' }} /> Moderated Doubt Box hides names from classmates while staying safe</li>
            </ul>
          </div>
        </section>

        {/* Lower Bento: Workload Meter + Privacy */}
        <section className="cp-below-fold grid gap-4 lg:grid-cols-12">
          <div className="cp-card flex flex-col justify-between p-6 sm:p-7 lg:col-span-7">
            <div>
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em]" style={{ color: 'var(--cp-gold)' }}>
                7-Day Crunch Meter
              </span>
              <h2 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">See heavy test days before they hit</h2>
              <p className="mt-1.5 text-[13px]" style={{ color: 'var(--cp-muted)' }}>
                Thursday stacks up (4 items due) — get a head start on Tuesday.
              </p>
            </div>
            <div className="mt-6 flex h-32 items-end gap-2 sm:gap-3">
              {weekLoad.map(([day, h, color]) => (
                <div key={day} className="flex flex-1 flex-col items-center gap-2">
                  <div
                    className="flex h-24 w-full items-end overflow-hidden rounded-[8px] border p-1"
                    style={{ background: 'var(--cp-surface-alt)', borderColor: 'var(--cp-border)' }}
                  >
                    <div className="w-full rounded-[5px] transition-all" style={{ height: `${h}%`, background: color }} />
                  </div>
                  <span className="font-mono text-[11px] font-medium" style={{ color: 'var(--cp-muted)' }}>{day}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="cp-card flex flex-col justify-between gap-5 p-6 sm:p-7 lg:col-span-5">
            <div className="space-y-3">
              <span
                className="cp-icon-badge h-10 w-10"
                style={{ background: 'var(--cp-success-soft)', color: 'var(--cp-success)', borderColor: 'transparent' }}
              >
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="text-xl font-bold tracking-tight sm:text-2xl">Zero noise. Actually safe.</h2>
              <p className="text-[13px] leading-relaxed" style={{ color: 'var(--cp-muted)' }}>
                No follower counts, no random 1:1 DMs, no scrolling traps. Topic channels include Quiet Mode for exam focus, and the Doubt Box hides names from peers while teachers moderate flagged posts.
              </p>
              <button
                type="button"
                onClick={onOpenPrivacy}
                className="inline-flex flex-wrap items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition hover:opacity-85"
                style={{
                  borderColor: 'color-mix(in srgb, var(--cp-success) 28%, transparent)',
                  background: 'var(--cp-success-soft)',
                  color: 'var(--cp-success)',
                }}
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>DPDP-friendly · No ads · No session replay · No Google Fonts</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onTryDemo} disabled={busyDemo} className="cp-btn cp-btn-primary text-sm">
                Try it live <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" onClick={onCreate} className="cp-btn cp-btn-secondary text-sm">
                Create class
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer
        className="mx-auto mt-14 flex max-w-6xl flex-col items-center justify-between gap-3 border-t px-4 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center text-xs sm:flex-row sm:px-6 sm:text-left"
        style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}
      >
        <div className="flex items-center gap-2 font-medium">
          <img src="/logo-mark.webp" alt="" width={18} height={18} decoding="async" className="h-[18px] w-[18px] opacity-80" />
          <span>ClassPulse · Calm school workspace</span>
        </div>
        <div className="flex flex-wrap gap-5 font-medium">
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
          <div className="rounded-[var(--cp-r-tile)] border p-3 text-xs leading-relaxed" style={{ background: 'var(--cp-surface-alt)', borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}>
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
              className="font-semibold underline"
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
