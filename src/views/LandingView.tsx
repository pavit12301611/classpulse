import { ArrowRight, BookOpen, CalendarClock, Share2, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PulseDivider } from '../components/PulseDivider';
import { PulseHeroCanvas } from '../components/PulseHero';
import { useI18n } from '../lib/i18n';
import type { SavedProfile } from '../types';

export function LandingView({
  savedProfiles,
  onCreate,
  onJoin,
  onTryDemo,
  onResume,
  onOpenPrivacy,
  onOpenTerms,
  onOpenFeedback,
  onOpenChangelog,
  busyDemo,
}: {
  savedProfiles: SavedProfile[];
  onCreate: () => void;
  onJoin: () => void;
  onTryDemo: () => void;
  onResume: (profile: SavedProfile) => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
  onOpenFeedback: () => void;
  onOpenChangelog: () => void;
  busyDemo: boolean;
}) {
  const { t, lang, setLang } = useI18n();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 32);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const lastProfile = savedProfiles[0];

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="no-print mx-auto flex w-full max-w-4xl items-center justify-between px-4 py-4">
        <div className="flex items-center gap-2 font-bold tracking-tight">
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-sm font-extrabold"
            style={{ background: 'var(--cp-copper-strong)', color: 'var(--cp-on-accent)' }}
            aria-hidden="true"
          >
            CP
          </span>
          <span>{t('brand')}</span>
        </div>
        <button
          type="button"
          onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
          className="cp-btn cp-btn-secondary min-h-[40px] px-3 text-sm"
          aria-label="Toggle language"
        >
          {lang === 'en' ? 'हिन्दी' : 'English'}
        </button>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-4xl flex-1 px-4 pb-12 pt-4 sm:pt-8">
        {/* Returning visitor resume card */}
        {lastProfile?.lastClassId && (
          <div className="cp-card mb-6 flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3">
              <span className="text-2xl" aria-hidden="true">{lastProfile.avatarEmoji}</span>
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--cp-muted)' }}>
                  {t('continueAs')}
                </div>
                <div className="font-bold">
                  {lastProfile.displayName} in {lastProfile.lastClassName || 'your class'}
                </div>
              </div>
            </div>
            <button type="button" onClick={() => onResume(lastProfile)} className="cp-btn cp-btn-primary">
              Open <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Hero section with "The Pulse" Canvas 2D */}
        <section className="cp-screen-in">
          <p className="mb-2 text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--cp-copper-strong)' }}>
            Cosmo Hacks 2026 · Middle/High School
          </p>
          <h1 className="max-w-2xl text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            {t('heroTitle')}
          </h1>

          <div className="my-2">
            <PulseHeroCanvas scrolled={scrolled} />
          </div>

          <p className="mb-6 max-w-xl text-base sm:text-lg" style={{ color: 'var(--cp-muted)' }}>
            {t('heroSub')}
          </p>

          {/* Primary CTAs — NO sign-in wall on landing */}
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={onCreate} className="cp-btn cp-btn-primary">
              {t('createClass')}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button type="button" onClick={onJoin} className="cp-btn cp-btn-secondary">
              {t('joinClass')}
            </button>
            <button type="button" onClick={onTryDemo} disabled={busyDemo} className="cp-btn cp-btn-gold">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {busyDemo ? 'Opening demo...' : t('tryDemo')}
            </button>
          </div>

          <p className="mt-3 text-xs" style={{ color: 'var(--cp-muted)' }}>
            No email or password needed to start. Free MVP — no ads, no premium tier, same tools for every student.
          </p>
        </section>

        <PulseDivider />

        {/* Three focused value cards */}
        <section className="grid gap-4 sm:grid-cols-3" aria-label="How ClassPulse works">
          <article className="cp-card p-5">
            <CalendarClock className="mb-3 h-5 w-5" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
            <h2 className="mb-1 text-base font-bold">Adjusted timetable</h2>
            <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
              Substitution, free period, holiday, or exam — update today once; everyone sees now & next in IST.
            </p>
          </article>
          <article className="cp-card p-5">
            <BookOpen className="mb-3 h-5 w-5" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
            <h2 className="mb-1 text-base font-bold">Deadline radar</h2>
            <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
              Ranked urgency from server time with personal check-offs, duplicate hints, and blackboard photo Enhance.
            </p>
          </article>
          <article className="cp-card p-5">
            <Share2 className="mb-3 h-5 w-5" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
            <h2 className="mb-1 text-base font-bold">Feeds WhatsApp</h2>
            <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
              One tap copies or shares tomorrow&apos;s clean digest straight into your existing class group.
            </p>
          </article>
        </section>
      </main>

      <footer
        className="no-print border-t px-4 py-5"
        style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}
      >
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 text-xs">
          <span>ClassPulse · Open-source (MIT) · Built by a student, for students</span>
          <nav className="flex flex-wrap gap-4" aria-label="Footer navigation">
            <button type="button" onClick={onOpenPrivacy} className="underline hover:opacity-80">
              {t('privacy')}
            </button>
            <button type="button" onClick={onOpenTerms} className="underline hover:opacity-80">
              {t('terms')}
            </button>
            <button type="button" onClick={onOpenFeedback} className="underline hover:opacity-80">
              {t('feedback')}
            </button>
            <button type="button" onClick={onOpenChangelog} className="underline hover:opacity-80">
              {t('whatsNew')}
            </button>
          </nav>
        </div>
      </footer>
    </div>
  );
}
