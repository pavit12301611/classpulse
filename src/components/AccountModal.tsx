import { CheckCircle2, KeyRound, LogOut, ShieldCheck, UserCircle2 } from 'lucide-react';
import type { ClassRecord, SavedProfile } from '../types';
import { ModalSheet } from './Sheets';

export function AccountModal({
  open,
  onClose,
  userId,
  userEmail,
  authProvider,
  isAdmin = false,
  onOpenAdmin,
  myClasses,
  savedProfiles,
  onOpenAuth,
  onOpenRecoveryCode,
  onOpenClass,
  onSwitchSavedProfile,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  userId: string | null;
  userEmail: string | null;
  authProvider: string | null;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
  myClasses: ClassRecord[];
  savedProfiles: SavedProfile[];
  onOpenAuth: () => void;
  onOpenRecoveryCode: () => void;
  onOpenClass: (classId: string) => void;
  onSwitchSavedProfile: (profile: SavedProfile) => Promise<void>;
  onSignOut: () => void;
}) {
  const isSignedIn = Boolean(userEmail);
  const providerLabel =
    authProvider === 'google'
      ? 'Google'
      : authProvider === 'email'
        ? 'Email OTP'
        : isSignedIn
          ? 'Linked account'
          : 'Guest (device only)';

  return (
    <ModalSheet open={open} title="Your Account" onClose={onClose}>
      <div className="space-y-4">
        {/* Status Card */}
        <section
          className="rounded-2xl border p-4"
          style={{
            borderColor: isSignedIn
              ? 'color-mix(in srgb, var(--cp-success) 38%, var(--cp-border))'
              : 'var(--cp-border)',
            background: isSignedIn ? 'var(--cp-success-soft)' : 'var(--cp-surface-alt)',
          }}
        >
          <div className="flex items-start gap-3">
            {isSignedIn ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--cp-success)' }} aria-hidden="true" />
            ) : (
              <UserCircle2 className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--cp-muted)' }} aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <strong className="text-sm font-extrabold" style={{ color: isSignedIn ? 'var(--cp-success)' : 'var(--cp-ink)' }}>
                  {isSignedIn ? 'Signed in' : 'Not signed in'}
                </strong>
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                  style={{ background: 'var(--cp-surface)', color: 'var(--cp-muted)' }}
                >
                  {providerLabel}
                </span>
              </div>
              {isSignedIn ? (
                <p className="mt-1 break-all text-sm font-semibold" style={{ color: 'var(--cp-ink)' }}>
                  {userEmail}
                </p>
              ) : (
                <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--cp-muted)' }}>
                  {userId
                    ? 'You are using a temporary guest session on this device. Sign in or save a 12-char recovery code so you never lose your classes.'
                    : 'Sign in with Google or Email OTP to sync across devices, or join a class directly with a code.'}
                </p>
              )}
              {userId && (
                <p className="mt-1.5 font-mono text-[10px]" style={{ color: 'var(--cp-muted)' }}>
                  ID: {userId.slice(0, 8)}…
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Primary Auth Action */}
        {!isSignedIn && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAuth();
            }}
            className="cp-btn cp-btn-primary w-full justify-center"
          >
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            Sign in with Google or Email
          </button>
        )}

        {/* Owner-Only Admin Entry (hidden for every other user) */}
        {isAdmin && onOpenAdmin && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAdmin();
            }}
            className="cp-btn w-full justify-center text-white"
            style={{ background: 'var(--cp-grad-brand)' }}
          >
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            Open Secret Admin Panel
          </button>
        )}

        {/* My Classes */}
        {myClasses.length > 0 && (
          <section className="space-y-2">
            <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>
              Your classes ({myClasses.length})
            </p>
            <div className="space-y-1.5">
              {myClasses.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenClass(c.id);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-sm"
                  style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-alt)' }}
                >
                  <span className="min-w-0 truncate font-bold">{c.name}</span>
                  <span className="shrink-0 text-xs font-bold" style={{ color: 'var(--cp-copper-strong)' }}>Open →</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Saved Sibling Profiles */}
        {savedProfiles.length > 0 && (
          <section className="space-y-2">
            <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>
              Saved on this phone
            </p>
            <div className="space-y-1.5">
              {savedProfiles.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    void onSwitchSavedProfile(p);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-xs"
                  style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-alt)' }}
                >
                  <span className="min-w-0 truncate">
                    <strong>{p.avatarEmoji} {p.displayName}</strong>
                    <span className="ml-1.5" style={{ color: 'var(--cp-muted)' }}>· {p.lastClassName}</span>
                  </span>
                  <span className="shrink-0 font-bold" style={{ color: 'var(--cp-copper-strong)' }}>
                    {p.userId === userId ? 'Active' : 'Switch →'}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 12-char Recovery Code Option */}
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenRecoveryCode();
          }}
          className="cp-btn cp-btn-gold w-full justify-center text-xs"
        >
          <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
          Enter 12-char recovery code
        </button>

        {/* Sign Out */}
        {userId && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onSignOut();
            }}
            className="cp-btn cp-btn-secondary w-full justify-center text-xs"
            style={{ color: 'var(--cp-danger)' }}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            {isSignedIn ? `Sign out (${userEmail})` : 'Clear guest session'}
          </button>
        )}
      </div>
    </ModalSheet>
  );
}
