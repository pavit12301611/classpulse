import {
  Activity,
  Archive,
  ArrowLeft,
  Check,
  Copy,
  Flag,
  LayoutDashboard,
  MessageSquareText,
  Moon,
  RefreshCw,
  RotateCcw,
  School,
  Search,
  Settings2,
  ShieldCheck,
  Sun,
  Trash2,
  Users,
} from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { ModalSheet } from '../components/Sheets';
import {
  ADMIN_SECRET_PATH,
  deleteAdminClass,
  fetchAdminActivity,
  fetchAdminClasses,
  fetchAdminConfig,
  fetchAdminFeedback,
  fetchAdminFlags,
  fetchAdminOverview,
  fetchAdminUsers,
  isAdminEmail,
  saveAdminConfig,
  setAdminClassArchived,
  updateAdminFeedbackStatus,
  updateAdminFlagStatus,
  type AdminActivityRow,
  type AdminClassRow,
  type AdminConfigRow,
  type AdminFeedbackRow,
  type AdminFlagRow,
  type AdminOverview,
  type AdminUserRow,
} from '../lib/admin';
import type { ThemeMode } from '../types';

type AdminTab = 'overview' | 'classes' | 'feedback' | 'flags' | 'users' | 'system';

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function fmtRel(iso: string | null): string {
  if (!iso) return 'Never';
  const diff = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diff) || diff < 0) return 'Just now';
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return fmtDate(iso);
}

export function AdminPanelView({
  authReady,
  userEmail,
  isAdminVerified,
  theme,
  onToggleTheme,
  onOpenAuth,
  onBackHome,
  onOpenClass,
  onToast,
}: {
  authReady: boolean;
  userEmail: string | null;
  isAdminVerified: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenAuth: () => void;
  onBackHome: () => void;
  onOpenClass: (classId: string) => void;
  onToast: (msg: string) => void;
}) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [classes, setClasses] = useState<AdminClassRow[]>([]);
  const [feedback, setFeedback] = useState<AdminFeedbackRow[]>([]);
  const [flags, setFlags] = useState<AdminFlagRow[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [activity, setActivity] = useState<AdminActivityRow[]>([]);
  const [configs, setConfigs] = useState<AdminConfigRow[]>([]);

  const [classSearch, setClassSearch] = useState('');
  const [classFilter, setClassFilter] = useState<'all' | 'active' | 'archived' | 'demo'>('all');
  const [feedbackFilter, setFeedbackFilter] = useState<'all' | 'open' | 'reviewed' | 'resolved'>('all');
  const [flagFilter, setFlagFilter] = useState<'all' | 'open' | 'resolved' | 'dismissed'>('all');
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'verified' | 'guest'>('all');

  const [deleteTarget, setDeleteTarget] = useState<AdminClassRow | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [cfgKey, setCfgKey] = useState('');
  const [cfgVal, setCfgVal] = useState('{}');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const canAccess = isAdminEmail(userEmail) && isAdminVerified && !forbidden;

  const loadAll = useCallback(async () => {
    if (!isAdminEmail(userEmail) || !isAdminVerified) return;
    setLoading(true);
    setError(null);
    try {
      const [ov, cls, fb, fl, usr, act, cfg] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminClasses('', 200),
        fetchAdminFeedback(null),
        fetchAdminFlags(null),
        fetchAdminUsers(200),
        fetchAdminActivity(60),
        fetchAdminConfig(),
      ]);
      setOverview(ov);
      setClasses(cls);
      setFeedback(fb);
      setFlags(fl);
      setUsers(usr);
      setActivity(act);
      setConfigs(cfg);
      setForbidden(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('forbidden') || msg.includes('42501')) {
        setForbidden(true);
      } else {
        setError(msg || 'Failed to load admin data.');
      }
    } finally {
      setLoading(false);
    }
  }, [userEmail, isAdminVerified]);

  useEffect(() => {
    if (canAccess) {
      void loadAll();
    }
  }, [canAccess, loadAll]);

  const deferredClassSearch = useDeferredValue(classSearch);
  const filteredClasses = useMemo(() => {
    const q = deferredClassSearch.trim().toLowerCase();
    return classes.filter((c) => {
      if (classFilter === 'active' && (c.archived_at || c.is_showcase)) return false;
      if (classFilter === 'archived' && !c.archived_at) return false;
      if (classFilter === 'demo' && !c.is_showcase && !c.is_demo) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.code.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [classes, deferredClassSearch, classFilter]);

  const filteredFeedback = useMemo(
    () => (feedbackFilter === 'all' ? feedback : feedback.filter((f) => f.status === feedbackFilter)),
    [feedback, feedbackFilter],
  );

  const filteredFlags = useMemo(
    () => (flagFilter === 'all' ? flags : flags.filter((f) => f.status === flagFilter)),
    [flags, flagFilter],
  );

  const deferredUserSearch = useDeferredValue(userSearch);
  const filteredUsers = useMemo(() => {
    const q = deferredUserSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === 'verified' && (u.is_anonymous || !u.email_confirmed_at)) return false;
      if (userFilter === 'guest' && !u.is_anonymous) return false;
      if (q) {
        const hit =
          (u.email?.toLowerCase().includes(q) ?? false) ||
          u.id.toLowerCase().includes(q) ||
          u.provider.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [users, deferredUserSearch, userFilter]);

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(label);
    } catch {
      onToast('Could not copy to clipboard.');
    }
  };

  const handleArchiveToggle = async (cls: AdminClassRow) => {
    setBusyAction(`arch-${cls.id}`);
    try {
      const next = !cls.archived_at;
      await setAdminClassArchived(cls.id, next);
      onToast(next ? `Archived "${cls.name}"` : `Restored "${cls.name}"`);
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleteConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setBusyAction(`del-${deleteTarget.id}`);
    try {
      await deleteAdminClass(deleteTarget.id);
      onToast(`Deleted "${deleteTarget.name}" permanently`);
      setDeleteTarget(null);
      setDeleteConfirmText('');
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleFeedbackStatus = async (id: string, status: 'open' | 'reviewed' | 'resolved') => {
    setBusyAction(`fb-${id}`);
    try {
      await updateAdminFeedbackStatus(id, status);
      setFeedback((prev) => prev.map((f) => (f.id === id ? { ...f, status } : f)));
      onToast(`Feedback marked ${status}`);
      const ov = await fetchAdminOverview();
      setOverview(ov);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleFlagStatus = async (id: string, status: 'open' | 'resolved' | 'dismissed') => {
    setBusyAction(`fl-${id}`);
    try {
      await updateAdminFlagStatus(id, status);
      setFlags((prev) => prev.map((f) => (f.id === id ? { ...f, status } : f)));
      onToast(`Flag marked ${status}`);
      const ov = await fetchAdminOverview();
      setOverview(ov);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = cfgKey.trim();
    if (!key) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(cfgVal);
    } catch {
      onToast('Value must be valid JSON (e.g. true, "hello", or {"enabled":true}).');
      return;
    }
    setBusyAction('cfg');
    try {
      await saveAdminConfig(key, parsed);
      onToast(`Saved config "${key}"`);
      setCfgKey('');
      setCfgVal('{}');
      const nextCfg = await fetchAdminConfig();
      setConfigs(nextCfg);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Config save failed.');
    } finally {
      setBusyAction(null);
    }
  };

  // Loading state while auth session hydrates
  if (!authReady) {
    return (
      <main id="main-content" className="flex min-h-dvh items-center justify-center p-4">
        <div className="cp-card w-full max-w-md space-y-3 p-6" aria-busy="true">
          <div className="cp-skeleton h-8 w-2/3" />
          <div className="cp-skeleton h-28 w-full" />
        </div>
      </main>
    );
  }

  // Stealth 404 for anyone signed in with a non-owner account (never reveals admin console exists)
  if (userEmail && (!isAdminEmail(userEmail) || forbidden || !isAdminVerified)) {
    return (
      <main id="main-content" className="flex min-h-dvh items-center justify-center p-4">
        <div className="cp-card-elevated max-w-md space-y-4 p-7 text-center" style={{ borderRadius: '32px 24px 32px 24px' }}>
          <span className="cp-pill mx-auto">404 · Page not found</span>
          <h1 className="text-2xl font-black tracking-tight">Oops! Wrong classroom door.</h1>
          <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
            We couldn’t find <code className="rounded px-1.5 py-0.5 text-xs" style={{ background: 'var(--cp-surface-alt)' }}>{ADMIN_SECRET_PATH}</code>. Let’s get you back to your desk!
          </p>
          <button type="button" onClick={onBackHome} className="cp-btn cp-btn-primary mx-auto">
            Go home
          </button>
        </div>
      </main>
    );
  }

  // Signed-out owner gate (minimal, zero leaked data)
  if (!userEmail) {
    return (
      <main id="main-content" className="flex min-h-dvh items-center justify-center p-4">
        <div className="cp-card-elevated w-full max-w-md space-y-4 p-7 text-center" style={{ borderRadius: '32px 24px 32px 24px' }}>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl" style={{ background: 'var(--cp-grad-soft)', color: 'var(--cp-copper-strong)' }}>
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-black tracking-tight">Private Access</h1>
          <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
            Sign in with the verified owner account to continue.
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            <button type="button" onClick={onOpenAuth} className="cp-btn cp-btn-primary">
              Sign in
            </button>
            <button type="button" onClick={onBackHome} className="cp-btn cp-btn-secondary">
              Home
            </button>
          </div>
        </div>
      </main>
    );
  }

  const secretUrl = `${window.location.origin}${ADMIN_SECRET_PATH}`;
  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'classes', label: 'Classes', icon: School, badge: overview?.classes_total },
    { id: 'feedback', label: 'Feedback', icon: MessageSquareText, badge: overview?.feedback_open || undefined },
    { id: 'flags', label: 'Flags', icon: Flag, badge: overview?.flags_open || undefined },
    { id: 'users', label: 'Users', icon: Users, badge: overview?.users_total },
    { id: 'system', label: 'System', icon: Settings2 },
  ];

  return (
    <div className="min-h-dvh pb-14">
      {/* Top Admin Header */}
      <header className="cp-glass sticky top-0 z-30 border-b" style={{ borderColor: 'var(--cp-border)' }}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3.5 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border"
              style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface)' }}
              aria-label="Back to ClassPulse"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0" style={{ color: 'var(--cp-copper-strong)' }} aria-hidden="true" />
                <h1 className="truncate text-sm font-black tracking-tight sm:text-base">ClassPulse Owner Console</h1>
                <span className="hidden rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider sm:inline" style={{ background: 'var(--cp-success-soft)', color: 'var(--cp-success)' }}>
                  Private
                </span>
              </div>
              <p className="truncate text-[11px]" style={{ color: 'var(--cp-muted)' }}>{userEmail}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                void handleCopy(secretUrl, 'Secret admin link copied!');
                setCopiedUrl(true);
                window.setTimeout(() => setCopiedUrl(false), 1800);
              }}
              className="cp-btn cp-btn-secondary min-h-[34px] gap-1.5 px-2.5 text-xs sm:px-3"
              title="Copy secret admin URL"
            >
              {copiedUrl ? <Check className="h-3.5 w-3.5" style={{ color: 'var(--cp-success)' }} /> : <Copy className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">Secret URL</span>
            </button>
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loading}
              className="cp-btn cp-btn-secondary h-[34px] min-h-0 w-[34px] p-0"
              aria-label="Refresh admin data"
              title="Refresh"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="cp-btn cp-btn-secondary h-[34px] min-h-0 w-[34px] p-0"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Scrollable Tab Bar */}
        <nav className="mx-auto flex max-w-6xl gap-1.5 overflow-x-auto px-3.5 pb-2.5 sm:px-6" aria-label="Admin sections">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-extrabold transition"
                style={{
                  borderColor: active ? 'var(--cp-copper-strong)' : 'var(--cp-border)',
                  background: active ? 'var(--cp-grad-brand)' : 'var(--cp-surface)',
                  color: active ? '#fff' : 'var(--cp-ink)',
                }}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{item.label}</span>
                {typeof item.badge === 'number' && (
                  <span
                    className="rounded-full px-1.5 py-0.5 text-[10px] font-black leading-none"
                    style={{
                      background: active ? 'rgba(255,255,255,0.22)' : 'var(--cp-surface-alt)',
                      color: active ? '#fff' : item.id === 'flags' || item.id === 'feedback' ? 'var(--cp-danger)' : 'var(--cp-muted)',
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl space-y-5 px-3.5 pt-5 sm:px-6">
        {error && (
          <div className="rounded-2xl border p-4 text-sm font-semibold" style={{ borderColor: 'var(--cp-danger)', background: 'var(--cp-danger-soft)', color: 'var(--cp-danger)' }}>
            {error}
          </div>
        )}

        {/* Secret URL reminder banner */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs"
          style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-grad-soft)' }}
        >
          <span className="min-w-0 truncate">
            <strong>Protected by Supabase RLS + Verified Email.</strong>{' '}
            <span style={{ color: 'var(--cp-muted)' }}>Secret path:</span>{' '}
            <code className="font-mono font-bold">{ADMIN_SECRET_PATH}</code>
          </span>
          <span className="text-[11px] font-bold" style={{ color: 'var(--cp-muted)' }}>
            {overview ? `Synced ${fmtDate(overview.server_time)}` : 'Loading…'}
          </span>
        </div>

        {/* OVERVIEW */}
        {tab === 'overview' && (
          <section className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: 'Active Classes', val: overview?.classes_active ?? '—', sub: `${overview?.classes_total ?? 0} total · ${overview?.classes_demo ?? 0} demo`, bg: 'var(--cp-clay-sky)' },
                { label: 'Memberships', val: overview?.memberships_total ?? '—', sub: `+${overview?.memberships_24h ?? 0} (24h) · +${overview?.memberships_7d ?? 0} (7d)`, bg: 'var(--cp-clay-mint)' },
                { label: 'Total Users', val: overview?.users_total ?? '—', sub: `${overview?.users_verified ?? 0} verified · ${overview?.users_anonymous ?? 0} guest`, bg: 'var(--cp-clay-lav)' },
                { label: 'Active (24h)', val: overview?.users_active_24h ?? '—', sub: 'Unique signed-in accounts', bg: 'var(--cp-clay-butter)' },
                { label: 'Homework & Notes', val: overview ? overview.assignments_total + overview.notes_total : '—', sub: `${overview?.assignments_total ?? 0} tasks · ${overview?.notes_total ?? 0} notes`, bg: 'var(--cp-clay-peach)' },
                { label: 'Doubts & Chat', val: overview ? overview.doubts_total + overview.messages_total : '—', sub: `${overview?.doubts_total ?? 0} doubts · ${overview?.messages_total ?? 0} msgs`, bg: 'var(--cp-clay-sky)' },
                { label: 'AI Requests', val: overview?.ai_calls_today ?? '—', sub: `${overview?.ai_calls_7d ?? 0} in last 7 days`, bg: 'var(--cp-clay-lav)' },
                { label: 'Needs Review', val: overview ? overview.feedback_open + overview.flags_open : '—', sub: `${overview?.feedback_open ?? 0} feedback · ${overview?.flags_open ?? 0} flags`, bg: (overview?.feedback_open ?? 0) + (overview?.flags_open ?? 0) > 0 ? 'var(--cp-danger-soft)' : 'var(--cp-clay-mint)' },
              ].map((k) => (
                <div key={k.label} className="cp-card p-4" style={{ background: k.bg, borderRadius: '24px' }}>
                  <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>{k.label}</p>
                  <p className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">{k.val}</p>
                  <p className="mt-1 text-[11px] font-semibold" style={{ color: 'var(--cp-muted)' }}>{k.sub}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="cp-card space-y-2.5 p-5">
                <h2 className="text-sm font-black uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>Content Breakdown</h2>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl p-2.5" style={{ background: 'var(--cp-surface-alt)' }}>Notices: <strong>{overview?.notices_total ?? 0}</strong></div>
                  <div className="rounded-xl p-2.5" style={{ background: 'var(--cp-surface-alt)' }}>Quizzes: <strong>{overview?.quizzes_total ?? 0}</strong></div>
                  <div className="rounded-xl p-2.5" style={{ background: 'var(--cp-surface-alt)' }}>Quiz Attempts: <strong>{overview?.quiz_attempts_total ?? 0}</strong></div>
                  <div className="rounded-xl p-2.5" style={{ background: 'var(--cp-surface-alt)' }}>Archived Classes: <strong>{overview?.classes_archived ?? 0}</strong></div>
                  <div className="rounded-xl p-2.5" style={{ background: 'var(--cp-surface-alt)' }}>Orphan Records: <strong>{overview?.orphans_total ?? 0}</strong></div>
                  <div className="rounded-xl p-2.5" style={{ background: 'var(--cp-surface-alt)' }}>Total Feedback: <strong>{overview?.feedback_total ?? 0}</strong></div>
                </div>
              </div>

              <div className="cp-card space-y-2.5 p-5">
                <h2 className="text-sm font-black uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>Quick Jump</h2>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setTab('classes')} className="cp-btn cp-btn-secondary justify-start text-xs">
                    <School className="h-3.5 w-3.5" /> Manage Classes
                  </button>
                  <button type="button" onClick={() => setTab('users')} className="cp-btn cp-btn-secondary justify-start text-xs">
                    <Users className="h-3.5 w-3.5" /> View Users
                  </button>
                  <button type="button" onClick={() => setTab('feedback')} className="cp-btn cp-btn-secondary justify-start text-xs">
                    <MessageSquareText className="h-3.5 w-3.5" /> Open Feedback ({overview?.feedback_open ?? 0})
                  </button>
                  <button type="button" onClick={() => setTab('flags')} className="cp-btn cp-btn-secondary justify-start text-xs">
                    <Flag className="h-3.5 w-3.5" /> Open Flags ({overview?.flags_open ?? 0})
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* CLASSES */}
        {tab === 'classes' && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: 'var(--cp-muted)' }} />
                <input
                  value={classSearch}
                  onChange={(e) => setClassSearch(e.target.value)}
                  placeholder="Search class name or join code…"
                  className="cp-input pl-9 text-sm"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'active', 'archived', 'demo'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setClassFilter(f)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-bold capitalize ${classFilter === f ? 'cp-btn-primary border-transparent' : ''}`}
                    style={classFilter === f ? undefined : { borderColor: 'var(--cp-border)', background: 'var(--cp-surface)' }}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              {filteredClasses.length === 0 ? (
                <div className="cp-card p-6 text-center text-sm" style={{ color: 'var(--cp-muted)' }}>No classes match this filter.</div>
              ) : (
                filteredClasses.map((c) => (
                  <div key={c.id} className="cp-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="truncate text-sm font-black sm:text-base">{c.name}</strong>
                        <button
                          type="button"
                          onClick={() => void handleCopy(c.code, `Copied code ${c.code}`)}
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold"
                          style={{ background: 'var(--cp-grad-soft)', color: 'var(--cp-copper-strong)' }}
                          title="Copy join code"
                        >
                          {c.code}
                          <Copy className="h-3 w-3" />
                        </button>
                        {c.is_showcase && (
                          <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase" style={{ background: 'var(--cp-gold-soft)', color: 'var(--cp-ink)' }}>
                            Showcase
                          </span>
                        )}
                        {c.archived_at && (
                          <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase" style={{ background: 'var(--cp-surface-alt)', color: 'var(--cp-muted)' }}>
                            Archived
                          </span>
                        )}
                      </div>
                      <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
                        <strong>{c.member_count}</strong> members · {c.assignment_count} tasks · {c.notice_count} notices · {c.note_count} notes · {c.doubt_count} doubts · {c.message_count} msgs
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--cp-muted)' }}>
                        Created {fmtDate(c.created_at)} · Last active {fmtRel(c.last_activity_at)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenClass(c.id)}
                        className="cp-btn cp-btn-secondary min-h-[34px] px-3 text-xs"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        disabled={busyAction === `arch-${c.id}`}
                        onClick={() => void handleArchiveToggle(c)}
                        className="cp-btn cp-btn-secondary min-h-[34px] gap-1 px-3 text-xs"
                      >
                        {c.archived_at ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                        {c.archived_at ? 'Restore' : 'Archive'}
                      </button>
                      {!c.is_showcase && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteTarget(c);
                            setDeleteConfirmText('');
                          }}
                          className="cp-btn min-h-[34px] gap-1 border px-3 text-xs font-bold"
                          style={{ borderColor: 'var(--cp-danger)', color: 'var(--cp-danger)', background: 'var(--cp-danger-soft)' }}
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {/* FEEDBACK */}
        {tab === 'feedback' && (
          <section className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'open', 'reviewed', 'resolved'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFeedbackFilter(f)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-bold capitalize ${feedbackFilter === f ? 'cp-btn-primary border-transparent' : ''}`}
                  style={feedbackFilter === f ? undefined : { borderColor: 'var(--cp-border)', background: 'var(--cp-surface)' }}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="space-y-2.5">
              {filteredFeedback.length === 0 ? (
                <div className="cp-card p-6 text-center text-sm" style={{ color: 'var(--cp-muted)' }}>No feedback items here yet!</div>
              ) : (
                filteredFeedback.map((fb) => (
                  <div key={fb.id} className="cp-card space-y-2.5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold" style={{ color: 'var(--cp-muted)' }}>
                        {fb.class_name ? `${fb.class_name} (${fb.class_code})` : 'General / Landing'} · {fmtDate(fb.created_at)}
                      </span>
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase"
                        style={{
                          background: fb.status === 'resolved' ? 'var(--cp-success-soft)' : fb.status === 'reviewed' ? 'var(--cp-gold-soft)' : 'var(--cp-danger-soft)',
                          color: fb.status === 'resolved' ? 'var(--cp-success)' : fb.status === 'reviewed' ? 'var(--cp-ink)' : 'var(--cp-danger)',
                        }}
                      >
                        {fb.status}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed">{fb.message}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(['open', 'reviewed', 'resolved'] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          disabled={fb.status === s || busyAction === `fb-${fb.id}`}
                          onClick={() => void handleFeedbackStatus(fb.id, s)}
                          className="cp-btn cp-btn-secondary min-h-[30px] px-2.5 text-[11px] capitalize disabled:opacity-45"
                        >
                          Mark {s}
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {/* CONTENT FLAGS */}
        {tab === 'flags' && (
          <section className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'open', 'resolved', 'dismissed'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFlagFilter(f)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-bold capitalize ${flagFilter === f ? 'cp-btn-primary border-transparent' : ''}`}
                  style={flagFilter === f ? undefined : { borderColor: 'var(--cp-border)', background: 'var(--cp-surface)' }}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="space-y-2.5">
              {filteredFlags.length === 0 ? (
                <div className="cp-card p-6 text-center text-sm" style={{ color: 'var(--cp-muted)' }}>Zero flagged items — classroom moderation looks spotless!</div>
              ) : (
                filteredFlags.map((fl) => (
                  <div key={fl.id} className="cp-card space-y-2 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold" style={{ color: 'var(--cp-muted)' }}>
                        <code className="rounded px-1.5 py-0.5 font-mono" style={{ background: 'var(--cp-surface-alt)' }}>{fl.target_table}</code>{' '}
                        in {fl.class_name ?? fl.class_id} ({fl.class_code ?? '—'}) · {fmtDate(fl.created_at)}
                      </div>
                      <span className="rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase" style={{ background: fl.status === 'open' ? 'var(--cp-danger-soft)' : 'var(--cp-success-soft)', color: fl.status === 'open' ? 'var(--cp-danger)' : 'var(--cp-success)' }}>
                        {fl.status}
                      </span>
                    </div>
                    <p className="text-sm">{fl.reason || 'No reason provided'}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(['open', 'resolved', 'dismissed'] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          disabled={fl.status === s || busyAction === `fl-${fl.id}`}
                          onClick={() => void handleFlagStatus(fl.id, s)}
                          className="cp-btn cp-btn-secondary min-h-[30px] px-2.5 text-[11px] capitalize disabled:opacity-45"
                        >
                          Mark {s}
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {/* USERS */}
        {tab === 'users' && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: 'var(--cp-muted)' }} />
                <input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search email, provider, or user ID…"
                  className="cp-input pl-9 text-sm"
                />
              </div>
              <div className="flex gap-1.5">
                {(['all', 'verified', 'guest'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setUserFilter(f)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-bold capitalize ${userFilter === f ? 'cp-btn-primary border-transparent' : ''}`}
                    style={userFilter === f ? undefined : { borderColor: 'var(--cp-border)', background: 'var(--cp-surface)' }}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="cp-card overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead>
                  <tr className="border-b text-[11px] font-extrabold uppercase tracking-wider" style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}>
                    <th className="px-4 py-3">Account</th>
                    <th className="px-3 py-3">Provider</th>
                    <th className="px-3 py-3">Classes</th>
                    <th className="px-3 py-3">Joined</th>
                    <th className="px-4 py-3">Last Active</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="border-b last:border-b-0" style={{ borderColor: 'var(--cp-border)' }}>
                      <td className="px-4 py-3">
                        <div className="font-bold">{u.email ?? `Guest · ${u.id.slice(0, 8)}…`}</div>
                        <div className="font-mono text-[10px]" style={{ color: 'var(--cp-muted)' }}>{u.id.slice(0, 12)}…</div>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-black uppercase"
                          style={{
                            background: u.is_anonymous ? 'var(--cp-surface-alt)' : 'var(--cp-success-soft)',
                            color: u.is_anonymous ? 'var(--cp-muted)' : 'var(--cp-success)',
                          }}
                        >
                          {u.is_anonymous ? 'Guest' : u.provider}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-bold">{u.class_count}</td>
                      <td className="px-3 py-3" style={{ color: 'var(--cp-muted)' }}>{fmtDate(u.created_at)}</td>
                      <td className="px-4 py-3" style={{ color: 'var(--cp-muted)' }}>{fmtRel(u.last_sign_in_at)}</td>
                    </tr>
                  ))}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center" style={{ color: 'var(--cp-muted)' }}>No users match this filter.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* SYSTEM: ACTIVITY & APP CONFIG */}
        {tab === 'system' && (
          <section className="grid gap-4 lg:grid-cols-2">
            <div className="cp-card space-y-3 p-5">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4" style={{ color: 'var(--cp-copper-strong)' }} />
                <h2 className="text-sm font-black uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>Recent Activity Log</h2>
              </div>
              <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {activity.length === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>No recent change_log entries.</p>
                ) : (
                  activity.map((a) => (
                    <div key={a.id} className="rounded-xl border px-3 py-2 text-xs" style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-alt)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <strong className="font-mono">{a.table_name}</strong>
                        <span className="text-[10px]" style={{ color: 'var(--cp-muted)' }}>{fmtRel(a.created_at)}</span>
                      </div>
                      <p className="mt-0.5 text-[11px]" style={{ color: 'var(--cp-muted)' }}>
                        {a.class_name ?? a.class_id.slice(0, 8)} {a.class_code ? `(${a.class_code})` : ''}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="cp-card space-y-3 p-5">
              <div className="flex items-center gap-2">
                <Settings2 className="h-4 w-4" style={{ color: 'var(--cp-copper-strong)' }} />
                <h2 className="text-sm font-black uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>Live App Config</h2>
              </div>
              <div className="space-y-2">
                {configs.map((c) => (
                  <div key={c.key} className="rounded-xl border p-2.5 text-xs" style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-alt)' }}>
                    <div className="flex items-center justify-between gap-2">
                      <code className="font-mono font-bold">{c.key}</code>
                      <button
                        type="button"
                        onClick={() => {
                          setCfgKey(c.key);
                          setCfgVal(JSON.stringify(c.value));
                        }}
                        className="text-[11px] font-bold underline"
                        style={{ color: 'var(--cp-copper-strong)' }}
                      >
                        Edit
                      </button>
                    </div>
                    <pre className="mt-1 overflow-x-auto font-mono text-[11px]" style={{ color: 'var(--cp-muted)' }}>
                      {JSON.stringify(c.value)}
                    </pre>
                  </div>
                ))}
                {configs.length === 0 && (
                  <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>No rows in app_config yet.</p>
                )}
              </div>

              <form onSubmit={(e) => void handleSaveConfig(e)} className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--cp-border)' }}>
                <input
                  value={cfgKey}
                  onChange={(e) => setCfgKey(e.target.value)}
                  placeholder="Config key (e.g. banner_message)"
                  className="cp-input font-mono text-xs"
                />
                <textarea
                  value={cfgVal}
                  onChange={(e) => setCfgVal(e.target.value)}
                  rows={2}
                  placeholder='JSON value (e.g. {"enabled":false})'
                  className="cp-input font-mono text-xs"
                />
                <button type="submit" disabled={busyAction === 'cfg'} className="cp-btn cp-btn-primary w-full justify-center text-xs">
                  Save Config Key
                </button>
              </form>
            </div>
          </section>
        )}
      </main>

      {/* Guarded Class Deletion Modal */}
      <ModalSheet
        open={Boolean(deleteTarget)}
        title="Permanently Delete Class"
        onClose={() => {
          setDeleteTarget(null);
          setDeleteConfirmText('');
        }}
      >
        {deleteTarget && (
          <div className="space-y-3 text-sm">
            <p style={{ color: 'var(--cp-muted)' }}>
              You are about to permanently delete <strong>{deleteTarget.name}</strong> (<code className="font-mono">{deleteTarget.code}</code>) and all its members, tasks, notices, notes, doubts, and chat messages. This cannot be undone.
            </p>
            <input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="Type DELETE to confirm"
              className="cp-input font-mono text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="cp-btn cp-btn-secondary text-xs">
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteConfirmText.trim().toUpperCase() !== 'DELETE' || busyAction === `del-${deleteTarget.id}`}
                onClick={() => void handleConfirmDelete()}
                className="cp-btn text-xs font-bold text-white disabled:opacity-40"
                style={{ background: 'var(--cp-danger)' }}
              >
                Delete Forever
              </button>
            </div>
          </div>
        )}
      </ModalSheet>
    </div>
  );
}
