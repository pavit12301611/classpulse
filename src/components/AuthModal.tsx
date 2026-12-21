import { CheckCircle2, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import {
  getOtpQuotaRemaining,
  isAndroidApkShell,
  sendEmailSignInOtp,
  signInWithOAuthProvider,
  verifyEmailSignInOtp,
} from '../lib/auth';
import { ModalSheet } from './Sheets';

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function AuthModal({
  open,
  onClose,
  onSignedIn,
  onOpenRecoveryCode,
  onOpenPrivacy,
  onOpenTerms,
}: {
  open: boolean;
  onClose: () => void;
  onSignedIn: (userId: string, email: string | null) => void;
  onOpenRecoveryCode: () => void;
  onOpenPrivacy?: () => void;
  onOpenTerms?: () => void;
}) {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [consent, setConsent] = useState(false);
  const [step, setStep] = useState<'choose' | 'otp'>('choose');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const resetAndClose = () => {
    setError(null);
    setInfo(null);
    setStep('choose');
    setOtp('');
    onClose();
  };

  const handleGoogle = async () => {
    setError(null);
    setInfo(null);
    if (!consent) {
      setError('Please confirm you are 18+ or have parent/guardian permission first.');
      return;
    }
    setBusy('google');
    try {
      const res = await signInWithOAuthProvider('google');
      if ('error' in res) setError(res.error);
    } finally {
      setBusy(null);
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!consent) {
      setError('Please confirm you are 18+ or have parent/guardian permission first.');
      return;
    }
    setBusy('email');
    try {
      const res = await sendEmailSignInOtp(email);
      if ('error' in res) {
        setError(res.error);
      } else {
        setStep('otp');
        setInfo(`6-digit login code sent to ${email.trim().toLowerCase()} (check inbox or spam).`);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy('verify');
    try {
      const res = await verifyEmailSignInOtp(email, otp);
      if ('error' in res) {
        setError(res.error);
      } else {
        onSignedIn(res.userId, res.email);
        resetAndClose();
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <ModalSheet open={open} title="Sign in to ClassPulse" onClose={resetAndClose}>
      <div className="space-y-4">
        <div
          className="flex items-start gap-2.5 rounded-xl border p-3 text-xs"
          style={{
            background: 'var(--cp-grad-soft)',
            borderColor: 'color-mix(in srgb, var(--cp-gold) 28%, transparent)',
            color: 'var(--cp-ink)',
          }}
        >
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
          <span>
            <strong>Optional for students:</strong> join any class in 2 taps with just a code.
            Sign in with Google or email to sync across devices and protect creator permissions.
          </span>
        </div>

        {step === 'choose' ? (
          <>
            <label
              htmlFor="auth-consent"
              className="flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs leading-snug"
              style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-alt)' }}
            >
              <input
                id="auth-consent"
                type="checkbox"
                checked={consent}
                onChange={(e) => {
                  setConsent(e.target.checked);
                  if (e.target.checked) setError(null);
                }}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--cp-copper-strong)]"
              />
              <span>
                I am <strong>18+</strong> or have <strong>parent/guardian permission</strong>, and agree to the{' '}
                {onOpenPrivacy ? (
                  <button type="button" onClick={onOpenPrivacy} className="font-semibold underline" style={{ color: 'var(--cp-copper-strong)' }}>
                    Privacy Policy
                  </button>
                ) : (
                  <a href="/privacy" className="font-semibold underline" style={{ color: 'var(--cp-copper-strong)' }}>
                    Privacy Policy
                  </a>
                )}{' '}
                &amp;{' '}
                {onOpenTerms ? (
                  <button type="button" onClick={onOpenTerms} className="font-semibold underline" style={{ color: 'var(--cp-copper-strong)' }}>
                    Terms
                  </button>
                ) : (
                  <a href="/terms" className="font-semibold underline" style={{ color: 'var(--cp-copper-strong)' }}>
                    Terms
                  </a>
                )}.
              </span>
            </label>

            <button
              type="button"
              disabled={busy !== null || !consent}
              onClick={() => void handleGoogle()}
              className="cp-btn cp-btn-oauth disabled:opacity-55"
            >
              <GoogleIcon />
              <span>{busy === 'google' ? 'Opening Google...' : 'Continue with Google'}</span>
            </button>
            {isAndroidApkShell() && (
              <p className="-mt-1 text-center text-[11px] leading-snug" style={{ color: 'var(--cp-muted)' }}>
                Opens your browser once to pick your Google account, then returns straight back to ClassPulse.
              </p>
            )}

            <div className="relative flex items-center py-1">
              <div className="flex-1 border-t" style={{ borderColor: 'var(--cp-border)' }} />
              <span className="px-3 font-mono text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--cp-muted)' }}>
                or 6-digit email code
              </span>
              <div className="flex-1 border-t" style={{ borderColor: 'var(--cp-border)' }} />
            </div>

            <form onSubmit={handleSendEmail} className="space-y-3">
              <div>
                <label htmlFor="auth-email" className="mb-1 block text-xs font-semibold">
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  className="cp-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                />
              </div>
              <button type="submit" disabled={busy !== null || !consent} className="cp-btn cp-btn-primary w-full disabled:opacity-55">
                <Mail className="h-4 w-4" aria-hidden="true" />
                {busy === 'email' ? 'Sending 6-digit code...' : 'Send 6-digit code'}
              </button>
              <p className="text-center text-[11px]" style={{ color: 'var(--cp-muted)' }}>
                No password · Transactional login code only (no marketing emails) · {getOtpQuotaRemaining()} left this hour
              </p>
            </form>
          </>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-3">
            <div className="flex items-center gap-2 rounded-lg p-3 text-xs font-medium" style={{ background: 'var(--cp-success-soft)', color: 'var(--cp-success)' }}>
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{info}</span>
            </div>
            <div>
              <label htmlFor="auth-otp" className="mb-1 block text-xs font-semibold">
                Enter 6-digit verification code
              </label>
              <input
                id="auth-otp"
                className="cp-input text-center font-mono text-2xl font-extrabold tracking-[0.42em]"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
              />
            </div>
            <button type="submit" disabled={busy !== null || otp.length < 6} className="cp-btn cp-btn-primary w-full">
              {busy === 'verify' ? 'Verifying...' : 'Verify & sign in'}
            </button>
            <button
              type="button"
              onClick={() => { setStep('choose'); setOtp(''); setError(null); }}
              className="cp-btn cp-btn-secondary w-full text-xs"
            >
              Use a different email
            </button>
          </form>
        )}

        {error && (
          <div
            className="rounded-xl p-3 text-xs leading-relaxed"
            style={{ background: 'var(--cp-danger-soft)', color: 'var(--cp-danger)' }}
            role="alert"
          >
            {error}
          </div>
        )}

        <div className="border-t pt-3 text-center text-xs" style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}>
          Have a 12-character recovery code?{' '}
          <button
            type="button"
            onClick={() => {
              resetAndClose();
              onOpenRecoveryCode();
            }}
            className="inline-flex items-center gap-1 font-semibold underline"
            style={{ color: 'var(--cp-copper-strong)' }}
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" /> Enter 12-char recovery code
          </button>
        </div>
      </div>
    </ModalSheet>
  );
}
