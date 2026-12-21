import { ArrowLeft, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { createClassRpc, joinClassRpc } from '../lib/api';
import { ensureExplicitAnonymousSession, friendlyAuthError } from '../lib/auth';
import { isValidClassCode, normalizeCode } from '../lib/code';
import { useOnlineStatus } from '../lib/dataSaver';
import type { SavedProfile } from '../types';

const EMOJIS = ['📚', '🎓', '✏️', '🔬', '⚡', '🌱', '🦊', '🚀', '🎨', '🏏', '🎧', '🌟'];

export function JoinCreateView({
  initialMode,
  prefillCode,
  savedProfiles,
  onSuccess,
  onBack,
  onOpenRecover,
  onSwitchSavedProfile,
}: {
  initialMode: 'join' | 'create';
  prefillCode: string;
  savedProfiles: SavedProfile[];
  onSuccess: (info: { classId: string; className: string; displayName: string; emoji: string; createdCode?: string; userId: string }) => void;
  onBack: () => void;
  onOpenRecover: () => void;
  onSwitchSavedProfile: (profile: SavedProfile) => Promise<void>;
}) {
  const online = useOnlineStatus();
  const [mode, setMode] = useState<'join' | 'create'>(initialMode);
  const [code, setCode] = useState(normalizeCode(prefillCode));
  const [className, setClassName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [emoji, setEmoji] = useState('🎓');
  const [joinApproval, setJoinApproval] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingMsg, setPendingMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPendingMsg(null);

    if (!online) {
      setError('You need one internet connection to join or create a class.');
      return;
    }

    const nameClean = displayName.trim();
    if (!nameClean) {
      setError('Enter a nickname (how classmates will see you).');
      return;
    }

    if (mode === 'join' && !isValidClassCode(code)) {
      setError('Class code must be 6 characters (no 0, O, 1, or I).');
      return;
    }
    if (mode === 'create' && !className.trim()) {
      setError('Enter a class name, e.g. 10-B.');
      return;
    }

    setBusy(true);
    try {
      const authRes = await ensureExplicitAnonymousSession();
      if ('error' in authRes) {
        setError(authRes.error);
        return;
      }

      if (mode === 'create') {
        const res = await createClassRpc(className.trim(), nameClean, emoji, joinApproval);
        onSuccess({
          classId: res.class_id,
          className: res.name,
          displayName: nameClean,
          emoji,
          createdCode: res.code,
          userId: authRes.userId,
        });
      } else {
        const res = await joinClassRpc(code, nameClean, emoji);
        if (res.status === 'joined' || res.status === 'already_member') {
          onSuccess({
            classId: res.class_id!,
            className: res.class_name ?? 'Class',
            displayName: nameClean,
            emoji,
            userId: authRes.userId,
          });
        } else if (res.status === 'pending') {
          setPendingMsg(`Request sent to join ${res.class_name ?? 'this class'}. Ask the class creator to approve you.`);
        } else {
          setError(res.message ?? 'Could not join class.');
        }
      }
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main id="main-content" className="cp-screen-in mx-auto min-h-dvh w-full max-w-md px-4 pt-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
      <button type="button" onClick={onBack} className="cp-btn cp-btn-secondary mb-5 min-h-[40px] px-3 text-sm">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
      </button>

      {!online && (
        <div
          className="mb-4 flex items-start gap-3 rounded-lg border p-3 text-sm"
          style={{ background: 'var(--cp-danger-soft)', borderColor: 'var(--cp-danger)', color: 'var(--cp-danger)' }}
          role="alert"
        >
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>You need one connection to join or create a class. Saved classes stay browsable offline.</span>
        </div>
      )}

      <div className="cp-card p-5">
        <div className="mb-5 grid grid-cols-2 gap-2 rounded-lg p-1" style={{ background: 'var(--cp-surface-alt)' }}>
          <button
            type="button"
            onClick={() => { setMode('join'); setError(null); }}
            className="min-h-[40px] rounded-md text-sm font-semibold transition"
            style={{
              background: mode === 'join' ? 'var(--cp-surface)' : 'transparent',
              color: mode === 'join' ? 'var(--cp-ink)' : 'var(--cp-muted)',
              boxShadow: mode === 'join' ? 'var(--cp-shadow-1)' : 'none',
            }}
          >
            Join class
          </button>
          <button
            type="button"
            onClick={() => { setMode('create'); setError(null); }}
            className="min-h-[40px] rounded-md text-sm font-semibold transition"
            style={{
              background: mode === 'create' ? 'var(--cp-surface)' : 'transparent',
              color: mode === 'create' ? 'var(--cp-ink)' : 'var(--cp-muted)',
              boxShadow: mode === 'create' ? 'var(--cp-shadow-1)' : 'none',
            }}
          >
            Create class
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'join' ? (
            <div>
              <label htmlFor="cp-code" className="mb-1 block text-sm font-semibold">
                6-character class code
              </label>
              <input
                id="cp-code"
                className="cp-input font-mono text-lg font-bold tracking-widest uppercase"
                value={code}
                onChange={(e) => setCode(normalizeCode(e.target.value).slice(0, 6))}
                placeholder="ABC234"
                maxLength={6}
                autoComplete="off"
                required
              />
            </div>
          ) : (
            <div>
              <label htmlFor="cp-cname" className="mb-1 block text-sm font-semibold">
                Class name
              </label>
              <input
                id="cp-cname"
                className="cp-input"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="e.g. 10-B Science"
                maxLength={80}
                required
              />
            </div>
          )}

          <div>
            <label htmlFor="cp-nick" className="mb-1 block text-sm font-semibold">
              Your nickname
            </label>
            <input
              id="cp-nick"
              className="cp-input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Aarav"
              maxLength={40}
              required
            />
          </div>

          <div>
            <span className="mb-1.5 block text-sm font-semibold">Pick an avatar</span>
            <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label="Avatar emoji">
              {EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  role="radio"
                  aria-checked={emoji === em}
                  onClick={() => setEmoji(em)}
                  className="flex h-11 items-center justify-center rounded-lg border text-xl"
                  style={{
                    borderColor: emoji === em ? 'var(--cp-copper-strong)' : 'var(--cp-border)',
                    background: emoji === em ? 'var(--cp-gold-soft)' : 'var(--cp-surface)',
                  }}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          {mode === 'create' && (
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={joinApproval}
                onChange={(e) => setJoinApproval(e.target.checked)}
                className="h-4 w-4 accent-[var(--cp-copper-strong)]"
              />
              <span>Require my approval before new students join</span>
            </label>
          )}

          {error && (
            <div
              className="rounded-lg p-3 text-sm"
              style={{ background: 'var(--cp-danger-soft)', color: 'var(--cp-danger)' }}
              role="alert"
            >
              {error}
            </div>
          )}

          {pendingMsg && (
            <div
              className="rounded-lg p-3 text-sm"
              style={{ background: 'var(--cp-success-soft)', color: 'var(--cp-success)' }}
              role="status"
            >
              {pendingMsg}
            </div>
          )}

          <button type="submit" disabled={busy || !online} className="cp-btn cp-btn-primary w-full">
            {busy ? 'Please wait...' : mode === 'join' ? 'Join class' : 'Create class & get code'}
          </button>
          <p className="text-center text-[11px] leading-snug" style={{ color: 'var(--cp-muted)' }}>
            Nickname &amp; emoji only — no phone, birthdate, ads, or trackers. Under 18? Use with parent/guardian permission.
          </p>
        </form>

        <div className="mt-5 border-t pt-4 text-center text-sm" style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}>
          Lost your device or cleared browser?{' '}
          <button type="button" onClick={onOpenRecover} className="font-semibold underline" style={{ color: 'var(--cp-copper-strong)' }}>
            Recover access
          </button>
        </div>

        {savedProfiles.length > 0 && (
          <div className="mt-4 space-y-2 border-t pt-3" style={{ borderColor: 'var(--cp-border)' }}>
            <p className="text-xs font-bold" style={{ color: 'var(--cp-muted)' }}>
              Switch student / sibling saved on this phone:
            </p>
            <div className="space-y-1.5">
              {savedProfiles.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError(null);
                    try {
                      await onSwitchSavedProfile(p);
                    } catch (err) {
                      setError(friendlyAuthError(err));
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition hover:opacity-90"
                  style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-alt)' }}
                >
                  <span className="min-w-0 truncate">
                    <strong>{p.avatarEmoji} {p.displayName}</strong>
                    <span className="ml-1.5" style={{ color: 'var(--cp-muted)' }}>· {p.lastClassName}</span>
                  </span>
                  <span className="shrink-0 font-bold" style={{ color: 'var(--cp-copper-strong)' }}>Switch →</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
