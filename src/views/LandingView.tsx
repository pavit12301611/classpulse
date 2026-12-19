import {
  ArrowRight,
  Backpack,
  Check,
  HeartHandshake,
  MessageCircle,
  RotateCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { EnergyFibresWebGL, type FibresFrameState } from '../components/EnergyFibresWebGL';
import { clamp01, createMonoTrack, scrambleText } from '../lib/fibresMath';
import { useI18n } from '../lib/i18n';
import type { ClassRecord, SavedProfile, ThemeMode } from '../types';

const HERO_EYE = 'CLASSPULSE 4.0 · SCHOOL OS';
const HERO_TITLE_L1 = 'Your whole school day';
const HERO_TITLE_L2 = 'in calm gold flow.';
const SEC_B_TITLE = 'No missed books. Zero doubt left silent.';
const SEC_C_TITLE = 'Group tasks, crunch alerts & live notes.';
const DASH_TITLE = 'Built for real students. Free forever.';

// Smooth text envelope tracks (exact build brief timings!)
const T = {
  heroOut: createMonoTrack([[3.3, 1], [4.3, 0]]),
  secBIn: createMonoTrack([[5.15, 0], [5.85, 1]]),
  secBOut: createMonoTrack([[6.55, 1], [7.25, 0]]),
  secCIn: createMonoTrack([[10.65, 0], [11.35, 1]]),
  secCOut: createMonoTrack([[12.6, 1], [13.3, 0]]),
  dashIn: createMonoTrack([[18.85, 0], [19.8, 1]]),
  dashTilt: createMonoTrack([[18.85, 48], [21.2, 0]]),
  dashY: createMonoTrack([[18.85, 36], [21.4, 0]]),
  dashScale: createMonoTrack([[18.85, 0.86], [21.4, 1.0]]),
};

export function LandingView({
  savedProfiles,
  userEmail,
  myClasses,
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
  const [packedDemo, setPackedDemo] = useState<string[]>(['geom']);
  const [demoFlipped, setDemoFlipped] = useState(false);

  const heroWrapRef = useRef<HTMLDivElement | null>(null);
  const heroCueRef = useRef<HTMLDivElement | null>(null);
  const secBRef = useRef<HTMLDivElement | null>(null);
  const secCRef = useRef<HTMLDivElement | null>(null);
  const dashRef = useRef<HTMLDivElement | null>(null);
  const dashScrollRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const eyeTextRef = useRef<HTMLSpanElement | null>(null);
  const h1L1Ref = useRef<HTMLSpanElement | null>(null);
  const h1L2Ref = useRef<HTMLSpanElement | null>(null);
  const secBTitleRef = useRef<HTMLHeadingElement | null>(null);
  const secCTitleRef = useRef<HTMLHeadingElement | null>(null);
  const dashTitleRef = useRef<HTMLHeadingElement | null>(null);

  const lastScrRef = useRef<Record<string, string>>({});
  const setScr = (key: string, el: HTMLElement | null, target: string, progress01: number) => {
    if (!el) return;
    const next =
      progress01 >= 1
        ? target
        : (() => {
            const out = scrambleText(target, Math.max(0, progress01) * target.length * 0.028, 0.028);
            return out.resolved + out.scrambled;
          })();
    if (lastScrRef.current[key] !== next) {
      lastScrRef.current[key] = next;
      el.textContent = next;
    }
  };

  const onFrame = useCallback(({ s, tau, introSec }: FibresFrameState) => {
    if (progressBarRef.current) {
      progressBarRef.current.style.transform = `scaleX(${clamp01(s / 18)})`;
    }

    // Intro time-based scramble (Hero arrives 0.8s -> 2.1s, fades out tau 3.3 -> 4.3)
    const heroFade = T.heroOut.sample(tau);
    const heroIn = clamp01((introSec - 0.5) / 0.7);
    const hAlpha = heroIn * heroFade;
    if (heroWrapRef.current) {
      heroWrapRef.current.style.opacity = hAlpha.toFixed(3);
      heroWrapRef.current.style.transform = `translate3d(0, ${((1 - heroFade) * -28).toFixed(1)}px, 0)`;
      heroWrapRef.current.style.pointerEvents = hAlpha > 0.25 ? 'auto' : 'none';
    }
    if (heroCueRef.current) {
      heroCueRef.current.style.opacity = (clamp01((introSec - 1.4) / 0.7) * clamp01(1 - s * 0.9)).toFixed(3);
    }
    setScr('eye', eyeTextRef.current, HERO_EYE, clamp01((introSec - 0.55) / 0.65));
    setScr('h1a', h1L1Ref.current, HERO_TITLE_L1, clamp01((introSec - 0.8) / 0.85));
    setScr('h1b', h1L2Ref.current, HERO_TITLE_L2, clamp01((introSec - 1.05) / 0.85));

    // Section B (tau 5.15 -> 7.25)
    const bAlpha = T.secBIn.sample(tau) * T.secBOut.sample(tau);
    if (secBRef.current) {
      secBRef.current.style.opacity = bAlpha.toFixed(3);
      secBRef.current.style.transform = `translate3d(0, ${((1 - T.secBIn.sample(tau)) * 26 - (1 - T.secBOut.sample(tau)) * 20).toFixed(1)}px, 0)`;
      secBRef.current.style.pointerEvents = bAlpha > 0.25 ? 'auto' : 'none';
    }
    setScr('secB', secBTitleRef.current, SEC_B_TITLE, clamp01((tau - 5.15) / 0.65));

    // Section C (tau 10.65 -> 13.3)
    const cAlpha = T.secCIn.sample(tau) * T.secCOut.sample(tau);
    if (secCRef.current) {
      secCRef.current.style.opacity = cAlpha.toFixed(3);
      secCRef.current.style.transform = `translate3d(0, ${((1 - T.secCIn.sample(tau)) * 26 - (1 - T.secCOut.sample(tau)) * 20).toFixed(1)}px, 0)`;
      secCRef.current.style.pointerEvents = cAlpha > 0.25 ? 'auto' : 'none';
    }
    setScr('secC', secCTitleRef.current, SEC_C_TITLE, clamp01((tau - 10.65) / 0.65));

    // Rising Product Dashboard emerging from radial cone iris (48 deg -> 0 deg!)
    const dAlpha = T.dashIn.sample(tau);
    const tilt = T.dashTilt.sample(tau);
    const dY = T.dashY.sample(tau);
    const dScale = T.dashScale.sample(tau);
    if (dashRef.current) {
      dashRef.current.style.opacity = dAlpha.toFixed(3);
      dashRef.current.style.pointerEvents = dAlpha > 0.25 ? 'auto' : 'none';
    }
    if (dashScrollRef.current) {
      dashScrollRef.current.style.transform = `perspective(1400px) translate3d(0, ${dY.toFixed(1)}vh, 0) rotateX(${tilt.toFixed(2)}deg) scale(${dScale.toFixed(3)})`;
      dashScrollRef.current.style.transformOrigin = '50% 0%';
    }
    setScr('dash', dashTitleRef.current, DASH_TITLE, clamp01((tau - 19.0) / 0.8));
  }, []);

  const lastProfile = savedProfiles[0];
  const togglePack = (id: string) => setPackedDemo((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const bagPreviewItems = [
    ['lab', 'Lab coat + Practical file', 'SUBSTITUTION · Physics Lab'],
    ['ray', 'Ray Diagram Worksheet', 'Homework due 8:00 AM'],
    ['geom', 'Geometry box & Maths copy', 'Period 3 · Room 12'],
  ] as const;
  const crunchBars = [['Mon', 24, '#60a5fa'], ['Tue', 16, '#34d399'], ['Wed', 52, '#e7bd64'], ['Thu', 92, '#f87171'], ['Fri', 34, '#60a5fa'], ['Sat', 18, '#34d399'], ['Sun', 20, '#34d399']] as const;
  const serif = { fontFamily: "'Fraunces',Georgia,serif", color: '#f7e6c4' };
  const pill = 'rounded-full border backdrop-blur-md border-[#f7e6c4]/25 bg-[#0e0904]/60 text-[#f7e6c4]';
  const badge = 'inline-flex items-center gap-1.5 rounded-full border border-[#e7bd64]/30 bg-[#0e0904]/65 px-3 py-1.5 text-xs backdrop-blur-md';
  const ctaGold = 'inline-flex min-h-[42px] items-center gap-2 rounded-full bg-gradient-to-br from-[#f7e6c4] via-[#e7bd64] to-[#a56e36] px-5 text-xs font-bold uppercase tracking-wider text-[#0e0904]';

  return (
    <div className="relative min-h-screen" style={{ background: '#0e0904', color: '#f7e6c4' }}>
      {/* Live WebGL2 Energy Fibres Background Stage */}
      <EnergyFibresWebGL onFrame={onFrame} />

      {/* Ultra-thin scroll progress hairline */}
      <div className="fixed left-0 right-0 top-0 z-40 h-[2px]" style={{ background: 'rgba(231,189,100,0.12)' }}>
        <div
          ref={progressBarRef}
          className="h-full origin-left"
          style={{ background: 'linear-gradient(90deg, #a56e36, #e7bd64, #f7e6c4)', transform: 'scaleX(0)' }}
        />
      </div>

      {/* Fixed Minimal Corner Navigation (exact Ambrel framing) */}
      <header className="fixed left-0 right-0 top-0 z-30 flex items-center justify-between px-4 py-4 sm:px-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex items-center gap-2.5 text-sm font-bold tracking-wide"
          style={{ color: '#f7e6c4' }}
        >
          <span
            className="flex h-7 w-7 items-center justify-center rounded-lg border text-xs font-black"
            style={{
              borderColor: 'rgba(231,189,100,0.5)',
              background: 'rgba(14,9,4,0.65)',
              color: '#e7bd64',
              boxShadow: '0 0 18px rgba(231,189,100,0.2)',
            }}
          >
            CP
          </span>
          <span className="font-mono text-[11px] uppercase tracking-[0.2em]">ClassPulse</span>
        </a>

        <nav className="flex items-center gap-2 sm:gap-3" aria-label="Quick actions">
          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
            className="rounded-full border px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider backdrop-blur-md transition hover:border-[#e7bd64]"
            style={{ borderColor: 'rgba(247,230,196,0.2)', background: 'rgba(14,9,4,0.55)', color: '#f7e6c4' }}
          >
            {lang === 'en' ? 'हिन्दी' : 'EN'}
          </button>
          <button
            type="button"
            onClick={onJoin}
            className="hidden rounded-full border px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider backdrop-blur-md transition hover:border-[#e7bd64] sm:inline-flex"
            style={{ borderColor: 'rgba(247,230,196,0.22)', background: 'rgba(14,9,4,0.55)', color: '#f7e6c4' }}
          >
            Join Class
          </button>
          {userEmail ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1 rounded-full border px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider backdrop-blur-md"
              style={{ borderColor: 'rgba(231,189,100,0.45)', background: 'rgba(14,9,4,0.65)', color: '#e7bd64' }}
            >
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1 rounded-full border px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider backdrop-blur-md transition hover:border-[#e7bd64]"
              style={{ borderColor: 'rgba(231,189,100,0.45)', background: 'rgba(14,9,4,0.65)', color: '#e7bd64' }}
            >
              Sign In
            </button>
          )}
        </nav>
      </header>

      {/* Fixed Stage holding the 4 flowing scroll-synchronized story overlays */}
      <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center px-4 sm:px-10">
        {/* 1. HERO (0 -> 4.3) */}
        <div
          ref={heroWrapRef}
          className="pointer-events-auto absolute inset-x-4 top-[22vh] mx-auto max-w-2xl sm:inset-x-auto sm:left-[7vw] sm:top-[28vh] sm:mx-0"
          style={{ willChange: 'transform, opacity' }}
        >
          <p
            className="mb-3 inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.22em]"
            style={{
              borderColor: 'rgba(231,189,100,0.35)',
              background: 'rgba(14,9,4,0.6)',
              color: '#e7bd64',
            }}
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span ref={eyeTextRef}>{HERO_EYE}</span>
          </p>
          <h1
            className="text-4xl font-bold leading-[1.06] tracking-tight sm:text-6xl"
            style={{ ...serif, textShadow: '0 0 36px rgba(231,189,100,0.22)' }}
          >
            <span ref={h1L1Ref} className="block">{HERO_TITLE_L1}</span>
            <span ref={h1L2Ref} className="block text-[#e7bd64]">{HERO_TITLE_L2}</span>
          </h1>
          <p className="mt-4 max-w-lg text-sm leading-relaxed text-[#f7e6c4]/80 sm:text-base">
            Live timetable, Bag Packer, &ldquo;I Was Absent&rdquo; catch-up, Group Task Board &amp; Anonymous Doubt Box — one calm hub for students.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <button type="button" onClick={onTryDemo} disabled={busyDemo} className={`${ctaGold} min-h-[44px] shadow-lg transition hover:scale-[1.02]`}>
              {busyDemo ? 'Opening…' : 'Try Live Demo'} <ArrowRight className="h-4 w-4" />
            </button>
            <button type="button" onClick={onCreate} className={`${pill} inline-flex min-h-[44px] items-center px-5 text-xs font-bold uppercase tracking-wider hover:border-[#e7bd64]`}>
              Create Class
            </button>
            <button type="button" onClick={onJoin} className={`${pill} inline-flex min-h-[44px] items-center px-5 text-xs font-bold uppercase tracking-wider hover:border-[#e7bd64]`}>
              Join Code
            </button>
          </div>

          {(lastProfile || myClasses.length > 0) && (
            <div className="mt-4 flex flex-wrap gap-2">
              {myClasses.slice(0, 2).map((c) => (
                <button key={c.id} type="button" onClick={() => onOpenClass(c.id)} className={`${pill} px-3 py-1 text-[11px] font-semibold`}>
                  Open {c.name} →
                </button>
              ))}
              {lastProfile && myClasses.length === 0 && (
                <button type="button" onClick={() => onResume(lastProfile)} className={`${pill} px-3 py-1 text-[11px] font-semibold`}>
                  Resume {lastProfile.lastClassName} →
                </button>
              )}
            </div>
          )}
        </div>

        {/* Scroll Cue */}
        <div
          ref={heroCueRef}
          className="fixed bottom-7 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.25em] text-[#f7e6c4]/70"
        >
          <span>Scroll to explore</span>
          <span className="animate-bounce text-sm text-[#e7bd64]" aria-hidden="true">↓</span>
        </div>

        {/* 2. SECTION B (tau 5.15 -> 7.25) */}
        <div
          ref={secBRef}
          className="absolute inset-x-4 mx-auto max-w-2xl text-center opacity-0 sm:left-[7vw] sm:right-auto sm:text-left"
          style={{ willChange: 'transform, opacity' }}
        >
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-[#e7bd64]">01 · Daily Rescue</p>
          <h2 ref={secBTitleRef} className="mt-2 text-3xl font-bold leading-tight sm:text-5xl" style={{ ...serif, textShadow: '0 0 28px rgba(231,189,100,0.2)' }}>
            {SEC_B_TITLE}
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-[#f7e6c4]/80">
            Bag Packer reads tomorrow&apos;s substitutions automatically so you never forget your lab coat. Missed school? One tap bundles homework, notes &amp; new deadlines.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2 sm:justify-start">
            <span className={badge}><Backpack className="h-3.5 w-3.5 text-[#e7bd64]" /> Auto Bag Packer</span>
            <span className={badge}><HeartHandshake className="h-3.5 w-3.5 text-[#f87171]" /> I Was Absent</span>
            <span className={badge}><MessageCircle className="h-3.5 w-3.5 text-[#e7bd64]" /> Safe Doubt Box</span>
          </div>
        </div>

        {/* 3. SECTION C (tau 10.65 -> 13.3) */}
        <div
          ref={secCRef}
          className="absolute inset-x-4 mx-auto max-w-2xl text-center opacity-0 sm:left-auto sm:right-[7vw] sm:text-right"
          style={{ willChange: 'transform, opacity' }}
        >
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-[#e7bd64]">02 · Team &amp; Calm Focus</p>
          <h2 ref={secCTitleRef} className="mt-2 text-3xl font-bold leading-tight sm:text-5xl" style={{ ...serif, textShadow: '0 0 28px rgba(231,189,100,0.2)' }}>
            {SEC_C_TITLE}
          </h2>
          <p className="mt-3 ml-auto max-w-md text-sm leading-relaxed text-[#f7e6c4]/80">
            Split projects on a live To do / Doing / Done board. Spot overloaded exam days with the 7-Day Crunch Meter. Listen to flashcards on the school bus.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2 sm:justify-end">
            <span className={badge}>🎧 Bus Ride Audio</span>
            <span className={badge}><ShieldCheck className="h-3.5 w-3.5 text-[#34d399]" /> Abuse Filter + RLS</span>
          </div>
        </div>

        {/* 4. RISING PRODUCT DASHBOARD from Radial Cone Iris (48° -> 0°!) */}
        <div
          ref={dashRef}
          className="absolute inset-0 flex items-center justify-center overflow-y-auto px-4 pb-10 pt-20 opacity-0"
        >
          <div ref={dashScrollRef} className="my-auto w-full max-w-5xl" style={{ willChange: 'transform' }}>
            <div className="mb-4 text-center">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-[#e7bd64]">03 · Live Workspace Preview</p>
              <h2 ref={dashTitleRef} className="mt-1 text-2xl font-bold sm:text-4xl" style={serif}>{DASH_TITLE}</h2>
            </div>

            <div className="rounded-3xl border border-[#e7bd64]/30 bg-gradient-to-br from-[#160e07]/90 to-[#0e0904]/95 p-4 shadow-2xl backdrop-blur-xl sm:p-6">
              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-2xl border border-[#f7e6c4]/12 bg-[#f7e6c4]/[0.03] p-4">
                  <p className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-[#e7bd64]">
                    <Backpack className="h-3.5 w-3.5" /> Bag Packer
                  </p>
                  <div className="space-y-2">
                    {bagPreviewItems.map(([id, label, meta]) => {
                      const on = packedDemo.includes(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => togglePack(id)}
                          className={`flex w-full items-start gap-2 rounded-xl border p-2.5 text-left text-xs transition ${on ? 'border-emerald-400/45 bg-emerald-400/10' : 'border-[#f7e6c4]/12 bg-[#0e0904]/40'}`}
                        >
                          <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? 'border-emerald-400 bg-emerald-400 text-[#0e0904]' : 'border-[#f7e6c4]/30'}`}>
                            {on && <Check className="h-3 w-3" />}
                          </span>
                          <span>
                            <span className={on ? 'block font-semibold line-through opacity-75' : 'block font-semibold'}>{label}</span>
                            <span className="text-[10px] text-[#f7e6c4]/60">{meta}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-2xl border border-[#f7e6c4]/12 bg-[#f7e6c4]/[0.03] p-4">
                  <div>
                    <p className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-[#e7bd64]">7-Day Crunch Meter</p>
                    <p className="text-xs text-[#f7e6c4]/70">Thu looks packed (4 items). Start Wed!</p>
                  </div>
                  <div className="mt-4 flex h-28 items-end justify-between gap-2">
                    {crunchBars.map(([day, h, color]) => (
                      <div key={day} className="flex flex-1 flex-col items-center gap-1">
                        <div className="w-full rounded-t-md opacity-90" style={{ height: `${h}%`, background: color }} />
                        <span className="font-mono text-[9px] text-[#f7e6c4]/60">{day}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#f7e6c4]/12 bg-[#f7e6c4]/[0.03] p-4">
                  <button
                    type="button"
                    onClick={() => setDemoFlipped((v) => !v)}
                    className="flex flex-1 flex-col justify-between rounded-xl border border-[#e7bd64]/35 bg-[#e7bd64]/10 p-3 text-left"
                  >
                    <span className="flex items-center justify-between font-mono text-[9px] uppercase tracking-wider text-[#e7bd64]">
                      <span>{demoFlipped ? 'Answer' : 'Tap to flip'}</span>
                      <RotateCw className="h-3 w-3" />
                    </span>
                    <span className="mt-2 text-xs font-bold leading-snug">
                      {demoFlipped ? 'V = I × R (Voltage = Current × Resistance)' : 'What does Ohm’s Law state?'}
                    </span>
                  </button>
                  <div className="rounded-xl border border-[#f7e6c4]/12 bg-[#0e0904]/45 p-2.5 text-[11px]">
                    <p className="font-bold text-[#e7bd64]">Anon Doubt · 9 Me too!</p>
                    <p className="mt-0.5 truncate text-[#f7e6c4]/80">Why is parallel resistance smaller?</p>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#f7e6c4]/12 pt-4">
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={onTryDemo} disabled={busyDemo} className={ctaGold}>
                    Open Live Class <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={onCreate} className={`${pill} inline-flex min-h-[42px] items-center px-4 text-xs font-bold uppercase tracking-wider`}>
                    Create Your Class
                  </button>
                </div>
                <div className="flex flex-wrap gap-3 text-[11px] text-[#f7e6c4]/60">
                  <button type="button" onClick={onOpenPrivacy} className="hover:underline">Privacy</button>
                  <button type="button" onClick={onOpenTerms} className="hover:underline">Terms</button>
                  <button type="button" onClick={onOpenFeedback} className="hover:underline">Feedback</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Exact Scroll Track Height: 18 * 0.22 * vh + vh = 496vh */}
      <div id="top" className="relative z-10" style={{ height: '496vh' }} aria-hidden="true" />
    </div>
  );
}
