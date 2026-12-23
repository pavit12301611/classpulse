import {
  Archive,
  Check,
  Copy,
  Download,
  Flag,
  KeyRound,
  LogOut,
  Mail,
  Moon,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  approveJoinRequestRpc,
  archiveAndCloneSessionRpc,
  createRecoveryCodeRpc,
  deleteMyAccountDataRpc,
  destroyClassRpc,
  getClassJoinCodeRpc,
  leaveClassRpc,
  removeMember,
  resolveContentFlag,
  rotateClassCodeRpc,
  toggleJoinApproval,
  transferCreatorRpc,
  updateMemberRoleOrName,
} from '../../lib/api';
import { linkOAuthIdentity, sendUpgradeEmailOtp, signOutSession, verifyUpgradeEmailOtp } from '../../lib/auth';
import { exportAssignmentsCsv, exportClassJson } from '../../lib/export';
import { useI18n } from '../../lib/i18n';
import { formatBytes } from '../../lib/compress';
import { estimateStorageQuota } from '../../lib/storage';
import { getSupabase } from '../../lib/supabase';
import type { ClassMember, ClassSnapshot, RealtimeStatus, SavedProfile, ThemeMode } from '../../types';
import { QrCode } from '../QrCode';
import { ModalSheet } from '../Sheets';

export function SettingsTab({
  snapshot,
  userId,
  userEmail,
  realtimeStatus,
  theme,
  onSetTheme,
  textScale,
  onSetTextScale,
  readingComfort,
  onSetReadingComfort,
  reduceMotion,
  onSetReduceMotion,
  dataSaverOverride,
  onSetDataSaverOverride,
  savedProfiles,
  onOpenPoster,
  onOpenTeacher,
  onOpenPrivacy,
  onOpenFeedback,
  onRefresh,
  onSwitchProfile,
  onSwitchSavedProfile,
  onForgetSavedProfile,
  onLeftOrDestroyed,
  onDeletedMyData,
  onToast,
}: {
  snapshot: ClassSnapshot;
  userId: string | null;
  userEmail: string | null;
  realtimeStatus: RealtimeStatus;
  theme: ThemeMode;
  onSetTheme: (t: ThemeMode) => void;
  textScale: '100' | '112' | '125';
  onSetTextScale: (s: '100' | '112' | '125') => void;
  readingComfort: boolean;
  onSetReadingComfort: (v: boolean) => void;
  reduceMotion: boolean;
  onSetReduceMotion: (v: boolean) => void;
  dataSaverOverride: 'auto' | 'on' | 'off';
  onSetDataSaverOverride: (v: 'auto' | 'on' | 'off') => void;
  savedProfiles: SavedProfile[];
  onOpenPoster: (code: string | null) => void;
  onOpenTeacher: () => void;
  onOpenPrivacy: () => void;
  onOpenFeedback: () => void;
  onRefresh: () => Promise<void>;
  onSwitchProfile: () => void;
  onSwitchSavedProfile: (profile: SavedProfile) => Promise<void>;
  onForgetSavedProfile: (profileId: string) => void;
  onLeftOrDestroyed: (classId: string, msg: string) => void;
  onDeletedMyData: () => void;
  onToast: (msg: string) => void;
}) {
  const { t, lang, setLang } = useI18n();
  const isCreator = snapshot.classRecord.my_role === 'creator';
  const [joinCode, setJoinCode] = useState<string | null>(null);
  const [quotaLabel, setQuotaLabel] = useState<string>('Checking...');
  const [dbHealth, setDbHealth] = useState<string>('Untested');

  // Save my access (email OTP upgrade + recovery code)
  const [emailInput, setEmailInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [showDestroyModal, setShowDestroyModal] = useState(false);
  const [destroyConfirmText, setDestroyConfirmText] = useState('');
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showDeleteDataModal, setShowDeleteDataModal] = useState(false);
  const [showSwitchModal, setShowSwitchModal] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<ClassMember | null>(null);
  const [newSessionName, setNewSessionName] = useState(`${snapshot.classRecord.name} (New Term)`);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isCreator && !snapshot.classRecord.is_showcase) {
      void getClassJoinCodeRpc(snapshot.classRecord.id).then((c) => setJoinCode(c)).catch(() => setJoinCode(null));
    }
  }, [isCreator, snapshot.classRecord.id, snapshot.classRecord.is_showcase]);

  useEffect(() => {
    void estimateStorageQuota().then((q) => {
      if (q) setQuotaLabel(`${formatBytes(q.usageBytes)} used / ${formatBytes(q.quotaBytes)}`);
      else setQuotaLabel('Unavailable in this browser');
    });
  }, []);

  const joinUrl = joinCode ? `${window.location.origin}/join?code=${joinCode}` : '';

  const handleSaveEmailSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await sendUpgradeEmailOtp(emailInput);
      if ('error' in res) onToast(res.error);
      else {
        setOtpSent(true);
        onToast('Verification code sent — check your email!');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEmailVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await verifyUpgradeEmailOtp(emailInput, otpInput);
      if ('error' in res) onToast(res.error);
      else {
        setOtpSent(false);
        setOtpInput('');
        onToast('Access saved to your email! Same account ID kept.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateRecoveryCode = async () => {
    setBusy(true);
    try {
      const code = await createRecoveryCodeRpc();
      setRecoveryCode(code);
      onToast('One-time recovery code created — save it safely!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not create recovery code.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckHealth = async () => {
    const sb = getSupabase();
    if (!sb) {
      setDbHealth('Not configured');
      return;
    }
    const t0 = performance.now();
    const { error } = await sb.rpc('ping');
    if (!error) setDbHealth(`Healthy · ${Math.round(performance.now() - t0)} ms`);
    else setDbHealth('Unreachable');
  };

  return (
    <div className="cp-screen-in space-y-5">
      {/* Creator Share & Join Code */}
      {isCreator && !snapshot.classRecord.is_showcase && (
        <section className="cp-card space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">Class Join Code &amp; QR</h2>
            <button
              type="button"
              onClick={() => onOpenPoster(joinCode)}
              className="cp-btn cp-btn-secondary min-h-[38px] px-3 text-xs"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" /> A4 Poster
            </button>
          </div>
          {joinCode ? (
            <div className="flex flex-col items-center gap-3 sm:flex-row">
              <QrCode value={joinUrl} size={136} label={`Join ${snapshot.classRecord.name}`} />
              <div className="flex-1 space-y-2 text-center sm:text-left">
                <div className="font-mono text-2xl font-extrabold tracking-[0.2em]">{joinCode}</div>
                <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard?.writeText(joinUrl);
                      onToast('Join link copied!');
                    }}
                    className="cp-btn cp-btn-secondary min-h-[38px] px-3 text-xs"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy link
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = await rotateClassCodeRpc(snapshot.classRecord.id);
                      setJoinCode(next);
                      onToast(`Code rotated to ${next}.`);
                    }}
                    className="cp-btn cp-btn-secondary min-h-[38px] px-3 text-xs"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Rotate
                  </button>
                </div>
                <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 text-xs sm:justify-start">
                  <input
                    type="checkbox"
                    checked={snapshot.classRecord.join_approval}
                    onChange={async (e) => {
                      await toggleJoinApproval(snapshot.classRecord.id, e.target.checked);
                      await onRefresh();
                      onToast(e.target.checked ? 'Join approval turned ON.' : 'Instant join turned ON.');
                    }}
                    className="h-4 w-4 accent-[var(--cp-copper-strong)]"
                  />
                  Require creator approval for new joins
                </label>
              </div>
            </div>
          ) : (
            <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>Loading code...</p>
          )}
        </section>
      )}

      {/* Pending Join Requests (Creator only) */}
      {isCreator && snapshot.joinRequests.length > 0 && (
        <section className="cp-card space-y-3 p-5">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <UserCheck className="h-4 w-4" style={{ color: 'var(--cp-copper-strong)' }} />
            Pending Join Requests ({snapshot.joinRequests.length})
          </h2>
          {snapshot.joinRequests.map((rq) => (
            <div key={rq.id} className="flex items-center justify-between gap-2 text-sm">
              <span>{rq.avatar_emoji} <strong>{rq.display_name}</strong></span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await approveJoinRequestRpc(rq.id, true);
                    await onRefresh();
                    onToast(`${rq.display_name} approved.`);
                  }}
                  className="cp-btn cp-btn-primary min-h-[36px] px-3 text-xs"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await approveJoinRequestRpc(rq.id, false);
                    await onRefresh();
                    onToast('Request declined.');
                  }}
                  className="cp-btn cp-btn-secondary min-h-[36px] px-3 text-xs"
                >
                  Decline
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Flagged Content Review Queue (Creator only) */}
      {isCreator && snapshot.contentFlags.length > 0 && (
        <section className="cp-card space-y-2.5 p-5">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Flag className="h-4 w-4" style={{ color: 'var(--cp-danger)' }} />
            Flagged Queue ({snapshot.contentFlags.length})
          </h2>
          {snapshot.contentFlags.map((fl) => (
            <div key={fl.id} className="flex items-start justify-between gap-2 rounded-lg p-3 text-xs" style={{ background: 'var(--cp-danger-soft)' }}>
              <div>
                <strong className="uppercase">{fl.target_table}</strong>
                <p>{fl.reason}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await resolveContentFlag(fl.id, 'resolved');
                  await onRefresh();
                  onToast('Flag resolved.');
                }}
                className="cp-btn cp-btn-secondary min-h-[34px] px-2.5 text-xs"
              >
                <Check className="h-3.5 w-3.5" /> Resolve
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Save My Access (Email OTP upgrade OR Recovery Code) */}
      {!snapshot.classRecord.is_showcase && userId && (
        <section className="cp-card space-y-4 p-5">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <ShieldCheck className="h-4 w-4" style={{ color: 'var(--cp-copper-strong)' }} />
            {t('saveAccess')}
          </h2>
          {userEmail ? (
            <div className="rounded-xl p-3 text-sm" style={{ background: 'var(--cp-success-soft)', color: 'var(--cp-success)' }}>
              <p className="text-[11px] font-bold uppercase tracking-wider">Signed in</p>
              <p className="mt-0.5 break-all font-bold">{userEmail}</p>
            </div>
          ) : (
            <p className="rounded-xl p-3 text-xs font-semibold" style={{ background: 'var(--cp-surface-alt)', color: 'var(--cp-muted)' }}>
              Guest session (device only) — link an email or generate a 12-char recovery code below so you never lose your classes.
            </p>
          )}
          {userEmail ? null : otpSent ? (
            <form onSubmit={handleSaveEmailVerify} className="space-y-2.5">
              <input
                className="cp-input font-mono text-lg tracking-widest"
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="Enter 6-digit code"
                inputMode="numeric"
                required
              />
              <button type="submit" disabled={busy} className="cp-btn cp-btn-primary w-full">
                Confirm &amp; link email
              </button>
            </form>
          ) : (
            <form onSubmit={handleSaveEmailSend} className="space-y-2.5">
              <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
                Link an email later (optional) so you keep your exact identity if you switch phones. Never required for students.
              </p>
              <div className="flex gap-2">
                <input
                  type="email"
                  className="cp-input flex-1"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
                <button type="submit" disabled={busy} className="cp-btn cp-btn-primary shrink-0 px-4">
                  <Mail className="h-4 w-4" /> Save
                </button>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await linkOAuthIdentity('google');
                  if ('error' in res) onToast(res.error);
                }}
                className="cp-btn cp-btn-oauth text-xs"
              >
                Link Google account
              </button>
            </form>
          )}

          {userEmail && (
            <button
              type="button"
              onClick={async () => {
                await signOutSession();
                onToast('Signed out.');
              }}
              className="cp-btn cp-btn-secondary w-full text-xs"
            >
              Sign out of {userEmail}
            </button>
          )}

          <div className="space-y-2.5 border-t pt-3" style={{ borderColor: 'var(--cp-border)' }}>
            <button
              type="button"
              onClick={handleGenerateRecoveryCode}
              disabled={busy}
              className="cp-btn cp-btn-gold w-full justify-center py-2.5 text-xs leading-snug"
            >
              <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Generate 12-char recovery code</span>
            </button>
            {recoveryCode && (
              <div
                className="overflow-hidden rounded-2xl border-2 border-dashed p-3.5 text-center"
                style={{ borderColor: 'var(--cp-copper)', background: 'var(--cp-gold-soft)' }}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>
                  Write this down once — never shown again
                </p>
                <p className="mt-1.5 break-all font-mono text-lg font-extrabold tracking-widest sm:text-xl">
                  {recoveryCode}
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard?.writeText(recoveryCode);
                    onToast('Recovery code copied!');
                  }}
                  className="cp-btn cp-btn-secondary mt-2.5 min-h-[36px] px-3 text-xs"
                >
                  <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Copy code
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Members List */}
      <section className="cp-card space-y-2.5 p-5">
        <h2 className="flex items-center gap-2 text-base font-bold">
          <Users className="h-4 w-4" style={{ color: 'var(--cp-copper-strong)' }} />
          Members ({snapshot.members.length})
        </h2>
        {isCreator && (
          <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
            Tired of updating solo? Tap <strong>Make teacher</strong> on a class monitor or trusted friend to share updates.
          </p>
        )}
        <div className="divide-y" style={{ borderColor: 'var(--cp-border)' }}>
          {snapshot.members.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <span>
                {m.avatar_emoji} <strong>{m.display_name}</strong>{' '}
                <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase" style={{ background: 'var(--cp-surface-alt)' }}>
                  {m.role}
                </span>
              </span>
              {isCreator && m.user_id !== userId && m.role !== 'creator' && !snapshot.classRecord.is_showcase && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const next = m.role === 'teacher' ? 'member' : 'teacher';
                        await updateMemberRoleOrName(m.id, { role: next });
                        await onRefresh();
                        onToast(`Role set to ${next}.`);
                      } catch (err) {
                        onToast(err instanceof Error ? err.message : 'Could not update role.');
                      }
                    }}
                    className="cp-btn cp-btn-secondary min-h-[34px] px-2.5 text-xs"
                  >
                    {m.role === 'teacher' ? 'Make member' : 'Make teacher'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await transferCreatorRpc(snapshot.classRecord.id, m.user_id);
                        await onRefresh();
                        onToast(`Transferred creator to ${m.display_name}.`);
                      } catch (err) {
                        onToast(err instanceof Error ? err.message : 'Could not transfer creator.');
                      }
                    }}
                    className="cp-btn cp-btn-secondary min-h-[34px] px-2.5 text-xs"
                  >
                    Make creator
                  </button>
                  <button
                    type="button"
                    onClick={() => setRemoveTarget(m)}
                    className="cp-btn min-h-[34px] gap-1 px-2.5 text-xs font-bold"
                    style={{ background: 'var(--cp-danger-soft)', color: 'var(--cp-danger)' }}
                    aria-label={`Remove ${m.display_name}`}
                  >
                    <UserMinus className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Preferences: Paper/Ink, Language, Text Size, Data Saver */}
      <section className="cp-card space-y-4 p-5">
        <h2 className="text-base font-bold">Display &amp; Accessibility</h2>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onSetTheme(theme === 'dark' ? 'light' : 'dark')}
            className="cp-btn cp-btn-secondary justify-center text-xs"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            Theme: {theme === 'dark' ? 'Ink' : 'Paper'}
          </button>
          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
            className="cp-btn cp-btn-secondary justify-center text-xs"
          >
            {lang === 'en' ? 'Language: EN' : 'भाषा: हिन्दी'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold">Text size</label>
            <select className="cp-input min-h-[40px] text-xs" value={textScale} onChange={(e) => onSetTextScale(e.target.value as '100' | '112' | '125')}>
              <option value="100">Normal (100%)</option>
              <option value="112">Large (112%)</option>
              <option value="125">Extra Large (125%)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-semibold">Data saver</label>
            <select className="cp-input min-h-[40px] text-xs" value={dataSaverOverride} onChange={(e) => onSetDataSaverOverride(e.target.value as 'auto' | 'on' | 'off')}>
              <option value="auto">Auto</option>
              <option value="on">Always ON</option>
              <option value="off">OFF</option>
            </select>
          </div>
        </div>

        <div className="grid gap-2 pt-1 text-xs sm:grid-cols-2">
          <label
            className="flex cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3 py-2.5"
            style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-alt)' }}
          >
            <span>
              <strong className="block">Reading Comfort</strong>
              <span className="text-[11px]" style={{ color: 'var(--cp-muted)' }}>
                Wider spacing (dyslexia / ADHD friendly)
              </span>
            </span>
            <input
              type="checkbox"
              checked={readingComfort}
              onChange={(e) => onSetReadingComfort(e.target.checked)}
              className="h-4 w-4 shrink-0"
              aria-label="Toggle Reading Comfort spacing"
            />
          </label>
          <label
            className="flex cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3 py-2.5"
            style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-alt)' }}
          >
            <span>
              <strong className="block">Reduce Motion</strong>
              <span className="text-[11px]" style={{ color: 'var(--cp-muted)' }}>
                Calmer transitions &amp; fewer distractions
              </span>
            </span>
            <input
              type="checkbox"
              checked={reduceMotion}
              onChange={(e) => onSetReduceMotion(e.target.checked)}
              className="h-4 w-4 shrink-0"
              aria-label="Toggle Reduce Motion"
            />
          </label>
        </div>
      </section>

      {/* Quick Actions: Teacher view, Export, Archive, Privacy, Health */}
      <section className="cp-card space-y-2.5 p-5">
        <h2 className="text-base font-bold">Tools &amp; Export</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          <button type="button" onClick={onOpenTeacher} className="cp-btn cp-btn-secondary justify-start text-xs">
            Teacher Quick View
          </button>
          <button type="button" onClick={() => { exportClassJson(snapshot); onToast('Exported class JSON.'); }} className="cp-btn cp-btn-secondary justify-start text-xs">
            <Download className="h-3.5 w-3.5" /> Export JSON
          </button>
          <button type="button" onClick={() => { exportAssignmentsCsv(snapshot); onToast('Exported homework CSV.'); }} className="cp-btn cp-btn-secondary justify-start text-xs">
            <Download className="h-3.5 w-3.5" /> Export Homework CSV
          </button>
          <button type="button" onClick={onOpenFeedback} className="cp-btn cp-btn-secondary justify-start text-xs">
            Send feedback
          </button>
          <button type="button" onClick={onOpenPrivacy} className="cp-btn cp-btn-secondary justify-start text-xs">
            Privacy policy
          </button>
          {savedProfiles.length > 0 && (
            <button type="button" onClick={() => setShowSwitchModal(true)} className="cp-btn cp-btn-secondary justify-start text-xs">
              Switch student / sibling ({savedProfiles.length})
            </button>
          )}
        </div>
        <p className="rounded-xl px-3 py-2 text-[11px] leading-relaxed" style={{ background: 'var(--cp-surface-alt)', color: 'var(--cp-muted)' }}>
          <strong>Auto-updates ON:</strong> New features, timetable upgrades, and design fixes load automatically every time you open ClassPulse — no uninstall needed.{' '}
          <a
            href="https://github.com/pavit12301611/classpulse/releases/latest/download/ClassPulse.apk"
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold underline"
            style={{ color: 'var(--cp-copper-strong)' }}
          >
            Download latest Android APK
          </a>
        </p>

        {isCreator && !snapshot.classRecord.is_showcase && !snapshot.classRecord.archived_at && (
          <button type="button" onClick={() => setShowArchiveModal(true)} className="cp-btn cp-btn-secondary mt-2 w-full text-xs">
            <Archive className="h-3.5 w-3.5" /> Archive class &amp; start new session
          </button>
        )}
      </section>

      {/* Danger Zone: Leave or Permanently Destroy Class */}
      {!snapshot.classRecord.is_showcase && userId && (
        <section
          className="cp-card space-y-3 border p-5"
          style={{
            borderColor: 'color-mix(in srgb, var(--cp-danger) 40%, var(--cp-border))',
            background: 'color-mix(in srgb, var(--cp-danger-soft) 55%, var(--cp-surface))',
          }}
        >
          <div>
            <h2 className="text-base font-bold" style={{ color: 'var(--cp-danger)' }}>Danger Zone</h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--cp-muted)' }}>
              {isCreator
                ? 'Permanently delete this class and everything inside it — timetable, homework, notices, photos, doubts, quizzes, and members. This cannot be undone.'
                : 'Remove this class from your account. You can rejoin later if you still have the class code.'}
            </p>
          </div>
          {isCreator ? (
            <button
              type="button"
              onClick={() => {
                setDestroyConfirmText('');
                setShowDestroyModal(true);
              }}
              className="cp-btn w-full justify-center text-xs font-extrabold"
              style={{ background: 'var(--cp-danger)', color: 'var(--cp-on-accent)' }}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Destroy class permanently
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowLeaveModal(true)}
              className="cp-btn cp-btn-secondary w-full justify-center text-xs font-bold"
              style={{ color: 'var(--cp-danger)', borderColor: 'color-mix(in srgb, var(--cp-danger) 45%, var(--cp-border))' }}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" /> Leave this class
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowDeleteDataModal(true)}
            className="cp-btn cp-btn-secondary w-full justify-center text-xs font-bold"
            style={{ color: 'var(--cp-danger)' }}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete my personal data &amp; sign out
          </button>
        </section>
      )}

      {/* App Status (Honest Telemetry) */}
      <section className="cp-card space-y-2 p-5 text-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold">App Status</h2>
          <button type="button" onClick={handleCheckHealth} className="cp-btn cp-btn-secondary min-h-[34px] px-2.5 text-xs">
            Ping server
          </button>
        </div>
        <p style={{ color: 'var(--cp-muted)' }}>Realtime: <strong>{realtimeStatus}</strong> · DB check: <strong>{dbHealth}</strong></p>
        <p style={{ color: 'var(--cp-muted)' }}>Browser cache quota: {quotaLabel}</p>
        <p style={{ color: 'var(--cp-muted)' }}>Backup drill (G4): Pending owner keypair &amp; restore run · Database-only backups (Storage media not backed up in v1).</p>
      </section>

      <ModalSheet open={showArchiveModal} title="Archive & start new session" onClose={() => setShowArchiveModal(false)}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              const res = await archiveAndCloneSessionRpc(snapshot.classRecord.id, newSessionName.trim());
              setShowArchiveModal(false);
              onToast(`New class created! Code: ${res.code}`);
              await onRefresh();
            } catch (err) {
              onToast(err instanceof Error ? err.message : 'Could not archive class.');
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-3"
        >
          <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
            The current class becomes read-only forever. A fresh class is created with the timetable copied over.
          </p>
          <input className="cp-input" value={newSessionName} onChange={(e) => setNewSessionName(e.target.value)} required />
          <button type="submit" disabled={busy} className="cp-btn cp-btn-primary w-full">
            {busy ? 'Creating...' : 'Archive & create new'}
          </button>
        </form>
      </ModalSheet>

      <ModalSheet open={showDestroyModal} title="Destroy class permanently?" onClose={() => setShowDestroyModal(false)}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await destroyClassRpc(snapshot.classRecord.id, destroyConfirmText);
              setShowDestroyModal(false);
              onLeftOrDestroyed(snapshot.classRecord.id, `Class "${snapshot.classRecord.name}" destroyed permanently.`);
            } catch (err) {
              onToast(err instanceof Error ? err.message : 'Could not destroy class.');
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-3.5"
        >
          <div className="rounded-xl p-3 text-xs leading-relaxed" style={{ background: 'var(--cp-danger-soft)', color: 'var(--cp-danger)' }}>
            <strong>Permanent action:</strong> deletes timetable, homework, notices, uploaded note photos, exams, quizzes, doubts, tasks, and removes all {snapshot.members.length} members. Tip: use <strong>Export JSON</strong> first if you want a backup.
          </div>
          <div className="space-y-1.5">
            <label htmlFor="destroy-confirm" className="block text-xs font-bold">
              Type <span className="font-mono underline">{snapshot.classRecord.name}</span> to confirm:
            </label>
            <input
              id="destroy-confirm"
              className="cp-input"
              value={destroyConfirmText}
              onChange={(e) => setDestroyConfirmText(e.target.value)}
              placeholder={snapshot.classRecord.name}
              autoComplete="off"
              required
            />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setShowDestroyModal(false)} className="cp-btn cp-btn-secondary flex-1">
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || destroyConfirmText.trim().toLowerCase() !== snapshot.classRecord.name.trim().toLowerCase()}
              className="cp-btn flex-1 font-extrabold disabled:opacity-45"
              style={{ background: 'var(--cp-danger)', color: 'var(--cp-on-accent)' }}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {busy ? 'Destroying...' : 'Destroy forever'}
            </button>
          </div>
        </form>
      </ModalSheet>

      <ModalSheet open={showLeaveModal} title="Leave this class?" onClose={() => setShowLeaveModal(false)}>
        <div className="space-y-3.5">
          <p className="text-xs leading-relaxed" style={{ color: 'var(--cp-muted)' }}>
            You will leave <strong>{snapshot.classRecord.name}</strong>. Your access is removed immediately, and you can rejoin later if you still have the class code.
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setShowLeaveModal(false)} className="cp-btn cp-btn-secondary flex-1">
              Stay
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await leaveClassRpc(snapshot.classRecord.id);
                  setShowLeaveModal(false);
                  onLeftOrDestroyed(snapshot.classRecord.id, `Left "${snapshot.classRecord.name}".`);
                } catch (err) {
                  onToast(err instanceof Error ? err.message : 'Could not leave class.');
                } finally {
                  setBusy(false);
                }
              }}
              className="cp-btn flex-1 font-bold"
              style={{ background: 'var(--cp-danger)', color: 'var(--cp-on-accent)' }}
            >
              {busy ? 'Leaving...' : 'Leave class'}
            </button>
          </div>
        </div>
      </ModalSheet>
      <ModalSheet open={showSwitchModal} title="Switch student / sibling" onClose={() => setShowSwitchModal(false)}>
        <div className="space-y-2.5">
          <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
            Shared-phone switcher: switches your real login session safely and blocks the previous sibling&apos;s pending writes.
          </p>
          {savedProfiles.map((p) => {
            const active = p.userId === userId;
            return (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs"
                style={{
                  borderColor: active ? 'var(--cp-copper-strong)' : 'var(--cp-border)',
                  background: active ? 'var(--cp-grad-soft)' : 'var(--cp-surface-alt)',
                }}
              >
                <div className="min-w-0">
                  <strong className="block truncate">{p.avatarEmoji} {p.displayName}</strong>
                  <span className="block truncate" style={{ color: 'var(--cp-muted)' }}>{p.lastClassName}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {active ? (
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: 'var(--cp-success-soft)', color: 'var(--cp-success)' }}>
                      Active
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          setShowSwitchModal(false);
                          await onSwitchSavedProfile(p);
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="cp-btn cp-btn-primary min-h-[34px] px-3 text-xs"
                    >
                      Switch
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onForgetSavedProfile(p.id)}
                    className="rounded-lg p-1.5"
                    style={{ color: 'var(--cp-danger)' }}
                    aria-label={`Remove ${p.displayName} from this phone`}
                    title="Forget from this phone"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setShowSwitchModal(false);
              onSwitchProfile();
            }}
            className="cp-btn cp-btn-secondary w-full text-xs"
          >
            + Add / join as another student
          </button>
        </div>
      </ModalSheet>

      <ModalSheet open={showDeleteDataModal} title="Delete my personal data?" onClose={() => setShowDeleteDataModal(false)}>
        <div className="space-y-3.5">
          <p className="text-xs leading-relaxed" style={{ color: 'var(--cp-muted)' }}>
            Erases your non-creator class memberships, homework completions, quiz attempts, recovery codes, AI usage logs, doubt upvotes, and feedback rows, then signs you out on this device.
            {isCreator && ' Because you own this class, transfer ownership or destroy it first.'}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setShowDeleteDataModal(false)} className="cp-btn cp-btn-secondary flex-1">
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await deleteMyAccountDataRpc();
                  setShowDeleteDataModal(false);
                  onDeletedMyData();
                } catch (err) {
                  onToast(err instanceof Error ? err.message : 'Could not delete personal data.');
                } finally {
                  setBusy(false);
                }
              }}
              className="cp-btn flex-1 font-bold"
              style={{ background: 'var(--cp-danger)', color: 'var(--cp-on-accent)' }}
            >
              {busy ? 'Deleting...' : 'Delete & sign out'}
            </button>
          </div>
        </div>
      </ModalSheet>

      {/* Remove unwanted member confirmation (creator only) */}
      <ModalSheet open={Boolean(removeTarget)} title="Remove member?" onClose={() => setRemoveTarget(null)}>
        {removeTarget && (
          <div className="space-y-3">
            <p className="text-sm">
              Remove {removeTarget.avatar_emoji} <strong>{removeTarget.display_name}</strong> ({removeTarget.role}) from{' '}
              <strong>{snapshot.classRecord.name}</strong>?
            </p>
            <p className="rounded-xl p-3 text-xs leading-relaxed" style={{ background: 'var(--cp-gold-soft)' }}>
              They will immediately lose access to timetable, homework, notices, notes, doubts, quizzes, and the shared class AI key.
              To stop them from rejoining with the old code, turn on <strong>Join approval</strong> or tap <strong>Rotate</strong> above.
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setRemoveTarget(null)} className="cp-btn cp-btn-secondary flex-1">
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const target = removeTarget;
                  setBusy(true);
                  try {
                    await removeMember(snapshot.classRecord.id, target.id);
                    setRemoveTarget(null);
                    await onRefresh();
                    onToast(`Removed ${target.display_name} from ${snapshot.classRecord.name}.`);
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : 'Could not remove member.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="cp-btn flex-1 font-bold"
                style={{ background: 'var(--cp-danger)', color: 'var(--cp-on-accent)' }}
              >
                {busy ? 'Removing...' : 'Remove member'}
              </button>
            </div>
          </div>
        )}
      </ModalSheet>
    </div>
  );
}
