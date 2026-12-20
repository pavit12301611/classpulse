import { ArrowRight, Check, KeyRound, Plus, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import type { ClassRecord, SavedProfile } from '../types';

export function AppWelcomeView({
  privacyAccepted,
  onAcceptPrivacy,
  onJoinWithCode,
  onJoin,
  onCreate,
  onTryDemo,
  onOpenAuth,
  onOpenAccount,
  onOpenRecover,
  onOpenPrivacy,
  onOpenTerms,
  userEmail,
  authBanner,
  onDismissAuthBanner,
  myClasses,
  savedProfiles,
  onOpenClass,
  onSwitchSavedProfile,
  busyDemo,
}: {
  privacyAccepted: boolean;
  onAcceptPrivacy: () => void;
  onJoinWithCode: (code: string) => void;
  onJoin: () => void;
  onCreate: () => void;
  onTryDemo: () => void;
  onOpenAuth?: () => void;
  onOpenAccount?: () => void;
  onOpenRecover: () => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
  userEmail?: string | null;
  authBanner?: string | null;
  onDismissAuthBanner?: () => void;
  myClasses: ClassRecord[];
  savedProfiles: SavedProfile[];
  onOpenClass: (classId: string) => void;
  onSwitchSavedProfile: (profile: SavedProfile) => Promise<void>;
  busyDemo: boolean;
}) {
  const [checked, setChecked] = useState(false);
  const [code, setCode] = useState('');
  const [switching, setSwitching] = useState(false);

  return (
    <main
      id="main-content"
      className="cp-screen-in mx-auto flex min-h-dvh w-full max-w-md flex-col justify-between px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]"
    >
      <div className="my-auto space-y-5">
        {authBanner && (
          <div
            className="flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-bold"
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

        {/* App Brand Mark + Account Status Pill */}
        <div className="flex flex-col items-center text-center">
          <span
            className="flex h-16 w-16 items-center justify-center overflow-hidden"
            style={{
              background: '#4A4DE6',
              borderRadius: '20px',
              boxShadow: 'var(--cp-shadow-glow)',
            }}
          >
            <img src="/logo-mark.png" alt="" className="h-[114%] w-[114%] max-w-none object-cover" />
          </span>
          <h1 className="mt-4 text-2xl font-black tracking-tight">ClassPulse</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
            {privacyAccepted
              ? 'Open your class or start a new one'
              : 'Your calm classroom desk'}
          </p>
          {onOpenAccount && (
            <button
              type="button"
              onClick={onOpenAccount}
              className="mt-3 inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold"
              style={{
                borderColor: userEmail
                  ? 'color-mix(in srgb, var(--cp-success) 35%, transparent)'
                  : 'var(--cp-border)',
                background: userEmail ? 'var(--cp-success-soft)' : 'var(--cp-surface)',
                color: userEmail ? 'var(--cp-success)' : 'var(--cp-muted)',
              }}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: userEmail ? 'var(--cp-success)' : 'var(--cp-border-strong)' }}
                aria-hidden="true"
              />
              <span className="truncate">{userEmail ? `Signed in: ${userEmail}` : 'Not signed in · Tap for account'}</span>
            </button>
          )}
        </div>

        {/* Step 1: One-time Privacy Policy Confirmation */}
        {!privacyAccepted ? (
          <section className="cp-card space-y-4 p-6">
            <div className="flex items-center gap-2.5">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center"
                style={{
                  background: 'var(--cp-success-soft)',
                  color: 'var(--cp-success)',
                  borderRadius: '14px',
                }}
              >
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-extrabold">Privacy first</h2>
                <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>Confirm once before you begin</p>
              </div>
            </div>

            <ul className="space-y-1.5 text-xs leading-relaxed" style={{ color: 'var(--cp-muted)' }}>
              <li>✓ Nickname only — no phone number or roll number needed</li>
              <li>✓ Zero ads, zero trackers, zero cookies for profiling</li>
              <li>✓ Leave, destroy your class, or delete your data anytime in Settings</li>
            </ul>

            <button
              type="button"
              onClick={onOpenPrivacy}
              className="text-xs font-extrabold underline"
              style={{ color: 'var(--cp-copper-strong)' }}
            >
              Read full Privacy Policy →
            </button>

            <label
              className="flex cursor-pointer items-start gap-3 rounded-2xl border p-3 text-xs leading-relaxed"
              style={{
                borderColor: checked ? 'var(--cp-copper-strong)' : 'var(--cp-border)',
                background: checked ? 'var(--cp-grad-soft)' : 'var(--cp-surface-alt)',
              }}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--cp-copper-strong)]"
              />
              <span>
                I have read and agree to the <strong>ClassPulse Privacy Policy</strong> and{' '}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenTerms();
                  }}
                  className="font-bold underline"
                >
                  Terms
                </button>
                .
              </span>
            </label>

            <button
              type="button"
              disabled={!checked}
              onClick={onAcceptPrivacy}
              className="cp-btn cp-btn-primary w-full justify-center"
            >
              <Check className="h-4 w-4" aria-hidden="true" /> Continue
            </button>
          </section>
        ) : (
          /* Step 2: Direct Join / Create / Switch (No Website Marketing!) */
          <div className="space-y-4">
            <section className="cp-card space-y-3.5 p-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10);
                  if (clean.length >= 4) onJoinWithCode(clean);
                  else onJoin();
                }}
                className="space-y-2.5"
              >
                <label htmlFor="app-quick-code" className="block text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>
                  Join with class code
                </label>
                <input
                  id="app-quick-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 10))}
                  placeholder="Enter 6-char code (e.g. AB12CD)"
                  className="cp-input text-center font-mono text-base font-extrabold tracking-[0.18em]"
                  autoComplete="off"
                />
                <button type="submit" className="cp-btn cp-btn-primary w-full justify-center">
                  Join a class <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>

              <div className="relative py-1 text-center text-[11px] font-bold uppercase tracking-widest" style={{ color: 'var(--cp-muted)' }}>
                or
              </div>

              <button type="button" onClick={onCreate} className="cp-btn cp-btn-gold w-full justify-center">
                <Plus className="h-4 w-4" aria-hidden="true" /> Create a new class
              </button>
              {onOpenAuth && (
                <button type="button" onClick={onOpenAuth} className="cp-btn cp-btn-secondary w-full justify-center text-xs font-bold">
                  Sign in with Google or Email
                </button>
              )}
            </section>

            {/* Saved classes on this account */}
            {myClasses.length > 0 && (
              <section className="cp-card space-y-2 p-4">
                <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>
                  Your classes
                </p>
                {myClasses.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onOpenClass(c.id)}
                    className="flex w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-sm"
                    style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-alt)' }}
                  >
                    <span className="truncate font-bold">{c.name}</span>
                    <span className="text-xs font-bold" style={{ color: 'var(--cp-copper-strong)' }}>Open →</span>
                  </button>
                ))}
              </section>
            )}

            {/* Shared-phone sibling switcher */}
            {savedProfiles.length > 0 && (
              <section className="cp-card space-y-2 p-4">
                <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>
                  Saved on this phone
                </p>
                {savedProfiles.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={switching}
                    onClick={async () => {
                      setSwitching(true);
                      try {
                        await onSwitchSavedProfile(p);
                      } finally {
                        setSwitching(false);
                      }
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-xs"
                    style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-alt)' }}
                  >
                    <span className="min-w-0 truncate">
                      <strong>{p.avatarEmoji} {p.displayName}</strong>
                      <span className="ml-1.5" style={{ color: 'var(--cp-muted)' }}>· {p.lastClassName}</span>
                    </span>
                    <span className="shrink-0 font-bold" style={{ color: 'var(--cp-copper-strong)' }}>Open →</span>
                  </button>
                ))}
              </section>
            )}

            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-bold" style={{ color: 'var(--cp-muted)' }}>
              <button type="button" onClick={onOpenRecover} className="inline-flex items-center gap-1 underline" style={{ color: 'var(--cp-copper-strong)' }}>
                <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Enter 12-char recovery code
              </button>
              <button type="button" onClick={onTryDemo} disabled={busyDemo} className="hover:underline">
                {busyDemo ? 'Opening…' : 'Try 10-DEMO'}
              </button>
            </div>
          </div>
        )}
      </div>

      <footer className="mt-8 flex items-center justify-center gap-4 text-[11px] font-bold" style={{ color: 'var(--cp-muted)' }}>
        <button type="button" onClick={onOpenPrivacy} className="hover:underline">Privacy Policy</button>
        <span>·</span>
        <button type="button" onClick={onOpenTerms} className="hover:underline">Terms</button>
      </footer>
    </main>
  );
}
