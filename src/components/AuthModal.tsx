import { CheckCircle2, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import {
  getOtpQuotaRemaining,
  sendEmailSignInOtp,
  signInWithOAuthProvider,
  verifyEmailSignInOtp,
  type OAuthProvider,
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

function AppleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
    </svg>
  );
}

export function AuthModal({
  open,
  onClose,
  onSignedIn,
  onOpenRecoveryCode,
}: {
  open: boolean;
  onClose: () => void;
  onSignedIn: (userId: string, email: string | null) => void;
  onOpenRecoveryCode: () => void;
}) {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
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

  const handleOAuth = async (provider: OAuthProvider) => {
    setError(null);
    setInfo(null);
    setBusy(provider);
    try {
      const res = await signInWithOAuthProvider(provider);
      if ('error' in res) {
        if (provider === 'apple') {
          setError(
            `${res.error} (Note: Apple Sign-In requires a $99/yr Apple Developer account + Supabase Apple provider setup. Email 6-digit OTP is live & free right now!)`,
          );
        } else {
          setError(
            `${res.error} (To turn on Google Sign-In, add your free Google Cloud OAuth Client ID/Secret in Supabase → Authentication → Providers → Google. Email 6-digit OTP works right now!)`,
          );
        }
      }
    } finally {
      setBusy(null);
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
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
          className="flex items-start gap-2.5 rounded-xl p-3 text-xs"
          style={{ background: 'var(--cp-grad-soft)', color: 'var(--cp-ink)' }}
        >
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
          <span>
            <strong>Optional for students:</strong> you can still join any class in 2 taps with just a code.
            Sign in to sync your classes across devices and keep creator permissions safe.
          </span>
        </div>

        {step === 'choose' ? (
          <>
            {/* OAuth Providers: Google & Apple */}
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleOAuth('google')}
                className="cp-btn cp-btn-oauth"
              >
                <GoogleIcon />
                <span>{busy === 'google' ? 'Redirecting to Google...' : 'Continue with Google'}</span>
              </button>

              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleOAuth('apple')}
                className="cp-btn cp-btn-oauth"
              >
                <AppleIcon />
                <span>{busy === 'apple' ? 'Redirecting to Apple...' : 'Continue with Apple'}</span>
              </button>
            </div>

            <div className="relative flex items-center py-1">
              <div className="flex-1 border-t" style={{ borderColor: 'var(--cp-border)' }} />
              <span className="px-3 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>
                or email code (live)
              </span>
              <div className="flex-1 border-t" style={{ borderColor: 'var(--cp-border)' }} />
            </div>

            {/* Live Email 6-Digit OTP via Brevo SMTP */}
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
              <button type="submit" disabled={busy !== null} className="cp-btn cp-btn-primary w-full">
                <Mail className="h-4 w-4" aria-hidden="true" />
                {busy === 'email' ? 'Sending 6-digit code...' : 'Send 6-digit code'}
              </button>
              <p className="text-center text-[11px]" style={{ color: 'var(--cp-muted)' }}>
                No password required · {getOtpQuotaRemaining()} OTP sends left this hour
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
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" /> Migrate access
          </button>
        </div>
      </div>
    </ModalSheet>
  );
}
