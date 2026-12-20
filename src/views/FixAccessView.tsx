import { ArrowLeft, KeyRound, Mail, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { recoverAccessRpc } from '../lib/api';
import { ensureExplicitAnonymousSession, friendlyAuthError, sendRecoverEmailOtp, verifyRecoverEmailOtp } from '../lib/auth';
import { formatRecoveryCode, isValidRecoveryCode } from '../lib/code';

/**
 * GOLDEN RULE recovery screen:
 * Never silently creates an anonymous user when a saved session fails to restore.
 * Offers in exact order:
 *   (a) Email OTP (RESTORE-ORIGINAL-USER — same user id)
 *   (b) Recovery code (MIGRATE-TO-NEW-USER — explicit new anon session allowed here ONLY)
 *   (c) Continue as new student (explicit tap with clear warning of what is lost)
 */
export function FixAccessView({
  reason,
  initialTab = 'code',
  onRecovered,
  onContinueFresh,
  onBack,
}: {
  reason?: string;
  initialTab?: 'email' | 'code';
  onRecovered: (userId: string, msg: string) => void;
  onContinueFresh: () => void;
  onBack: () => void;
}) {
  const [tab, setTab] = useState<'email' | 'code'>(initialTab);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [recCode, setRecCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await sendRecoverEmailOtp(email);
      if ('error' in res) setError(res.error);
      else setOtpSent(true);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await verifyRecoverEmailOtp(email, otp);
      if ('error' in res) setError(res.error);
      else onRecovered(res.userId, 'Welcome back! Your original identity and classes are restored.');
    } finally {
      setBusy(false);
    }
  };

  const handleCodeRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isValidRecoveryCode(recCode)) {
      setError('Enter your 12-character recovery code (format XXXX-XXXX-XXXX).');
      return;
    }
    setBusy(true);
    try {
      // Explicitly allowed per ABSOLUTE RULE 3 because user explicitly asked for code migration
      const authRes = await ensureExplicitAnonymousSession();
      if ('error' in authRes) {
        setError(authRes.error);
        return;
      }
      const res = await recoverAccessRpc(recCode);
      if (res.status !== 'recovered') {
        setError(res.message ?? 'Could not migrate access with that code.');
        return;
      }
      onRecovered(
        authRes.userId,
        `Access migrated! (${res.moved_classes ?? 0} moved, ${res.merged_classes ?? 0} merged, ${res.promoted_classes ?? 0} creator restored.)`,
      );
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main id="main-content" className="cp-screen-in mx-auto min-h-dvh w-full max-w-md px-4 py-6">
      <button type="button" onClick={onBack} className="cp-btn cp-btn-secondary mb-5 min-h-[40px] px-3 text-sm">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
      </button>

      <div className="cp-card p-5">
        <div className="mb-4 flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
          <div>
            <h1 className="text-xl font-bold tracking-tight">Fix your access</h1>
            <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
              {reason ?? 'We never silently replace your account. Choose how you want to recover your classes.'}
            </p>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-2 rounded-lg p-1" style={{ background: 'var(--cp-surface-alt)' }}>
          <button
            type="button"
            onClick={() => { setTab('email'); setError(null); }}
            className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-md px-2 text-xs font-semibold sm:text-sm"
            style={{
              background: tab === 'email' ? 'var(--cp-surface)' : 'transparent',
              color: tab === 'email' ? 'var(--cp-ink)' : 'var(--cp-muted)',
            }}
          >
            <Mail className="h-4 w-4 shrink-0" aria-hidden="true" /> Email OTP
          </button>
          <button
            type="button"
            onClick={() => { setTab('code'); setError(null); }}
            className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-md px-2 text-xs font-semibold sm:text-sm"
            style={{
              background: tab === 'code' ? 'var(--cp-surface)' : 'transparent',
              color: tab === 'code' ? 'var(--cp-ink)' : 'var(--cp-muted)',
            }}
          >
            <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" /> 12-char code
          </button>
        </div>

        {tab === 'email' ? (
          otpSent ? (
            <form onSubmit={handleVerifyOtp} className="space-y-3">
              <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
                Enter the verification code sent to <strong>{email}</strong>. This restores your original identity.
              </p>
              <input
                className="cp-input font-mono text-lg tracking-widest"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="123456"
                inputMode="numeric"
                required
              />
              <button type="submit" disabled={busy} className="cp-btn cp-btn-primary w-full">
                {busy ? 'Verifying...' : 'Verify & restore'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSendOtp} className="space-y-3">
              <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
                Best if you previously saved your access with an email — brings back the exact same account ID.
              </p>
              <input
                type="email"
                className="cp-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
              <button type="submit" disabled={busy} className="cp-btn cp-btn-primary w-full">
                {busy ? 'Sending...' : 'Send login code'}
              </button>
            </form>
          )
        ) : (
          <form onSubmit={handleCodeRecover} className="space-y-3">
            <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
              No email? Enter your one-time 12-character recovery code. This <strong>migrates</strong> your classes,
              roles, check-offs, and quiz attempts to this browser session.
            </p>
            <input
              className="cp-input font-mono text-base font-bold tracking-wider uppercase"
              value={recCode}
              onChange={(e) => setRecCode(formatRecoveryCode(e.target.value))}
              placeholder="XXXX-XXXX-XXXX"
              required
            />
            <button type="submit" disabled={busy} className="cp-btn cp-btn-primary w-full">
              {busy ? 'Migrating...' : 'Migrate my access'}
            </button>
          </form>
        )}

        {error && (
          <div className="mt-4 rounded-lg p-3 text-sm" style={{ background: 'var(--cp-danger-soft)', color: 'var(--cp-danger)' }} role="alert">
            {error}
          </div>
        )}

        <div className="mt-6 border-t pt-4" style={{ borderColor: 'var(--cp-border)' }}>
          <button
            type="button"
            onClick={onContinueFresh}
            className="w-full rounded-lg border p-3 text-left text-xs transition hover:opacity-90"
            style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}
          >
            <strong className="block text-sm" style={{ color: 'var(--cp-ink)' }}>Continue as a new student</strong>
            Only tap if you understand previous unlinked memberships on this browser will not carry over.
          </button>
        </div>
      </div>
    </main>
  );
}
