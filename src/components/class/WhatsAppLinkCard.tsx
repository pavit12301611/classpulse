import {
  AlertTriangle,
  Check,
  Copy,
  Link2,
  Loader2,
  LogOut,
  MessageCircle,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Smartphone,
  Users,
} from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  connectWaBridge,
  disconnectWaBridge,
  fetchWaBridgeChats,
  fetchWaBridgeStatus,
  fetchWaSchedule,
  sendWaBridgeNow,
  upsertWaSchedule,
  type WaBridgeStatus,
  type WaChatOption,
  type WaScheduleRecord,
} from '../../lib/whatsappBridge';
import { sanitizeWhatsAppPhone } from '../../lib/whatsappDigest';

export function WhatsAppLinkCard({
  classId,
  digestText,
  includeEvents,
  includePinnedNotices,
  onToast,
}: {
  classId: string;
  digestText: string;
  includeEvents: boolean;
  includePinnedNotices: boolean;
  onToast: (msg: string) => void;
}) {
  const [status, setStatus] = useState<WaBridgeStatus | null>(null);
  const [schedule, setSchedule] = useState<WaScheduleRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const [linkMode, setLinkMode] = useState<'qr' | 'pairing'>('qr');
  const [pairPhone, setPairPhone] = useState('');
  const [groups, setGroups] = useState<WaChatOption[]>([]);
  const [contacts, setContacts] = useState<WaChatOption[]>([]);
  const [chatSearch, setChatSearch] = useState('');
  const [sendTime, setSendTime] = useState('07:30');
  const [autoEnabled, setAutoEnabled] = useState(false);

  const loadChats = useCallback(async () => {
    setBusy('chats');
    try {
      const res = await fetchWaBridgeChats(classId);
      setGroups(res.groups ?? []);
      setContacts(res.contacts ?? []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not load WhatsApp chats.');
    } finally {
      setBusy(null);
    }
  }, [classId, onToast]);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [st, sched] = await Promise.all([
        fetchWaBridgeStatus(classId),
        fetchWaSchedule(classId),
      ]);
      setStatus(st);
      setSchedule(sched);
      if (sched) {
        setSendTime(sched.send_time || '07:30');
        setAutoEnabled(Boolean(sched.enabled));
      }
      if (st.configured && st.state === 'connected') {
        void loadChats();
      }
    } catch (err) {
      setStatus({
        configured: false,
        state: 'error',
        error: err instanceof Error ? err.message : 'Could not check WhatsApp link status.',
      });
    } finally {
      setLoading(false);
    }
  }, [classId, loadChats]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // Poll live while waiting for QR scan or pairing code completion
  useEffect(() => {
    if (!status?.configured || (status.state !== 'qr' && status.state !== 'connecting')) return;
    const timer = window.setInterval(async () => {
      try {
        const next = await fetchWaBridgeStatus(classId);
        setStatus(next);
        if (next.state === 'connected') {
          onToast(`WhatsApp linked (+${next.linkedPhone || 'connected'})!`);
          void loadChats();
        }
      } catch {
        // Keep polling gently
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [status?.configured, status?.state, classId, loadChats, onToast]);

  const handleConnect = async () => {
    if (linkMode === 'pairing') {
      const clean = sanitizeWhatsAppPhone(pairPhone);
      if (clean.length < 11) {
        onToast('Enter your WhatsApp number with country code (e.g. 9876543210).');
        return;
      }
    }
    setBusy('connect');
    try {
      const next = await connectWaBridge(
        classId,
        linkMode,
        linkMode === 'pairing' ? sanitizeWhatsAppPhone(pairPhone) : undefined,
      );
      setStatus(next);
      if (next.state === 'connected') {
        onToast('WhatsApp connected!');
        void loadChats();
      } else if (linkMode === 'pairing' && next.pairingCode) {
        onToast('Enter the 8-digit code in WhatsApp → Linked Devices.');
      } else if (next.qrDataUrl) {
        onToast('Scan the QR code with WhatsApp → Linked Devices.');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not start WhatsApp linking.');
    } finally {
      setBusy(null);
    }
  };

  const handleSelectTarget = async (opt: WaChatOption) => {
    setBusy(`pick-${opt.jid}`);
    try {
      const saved = await upsertWaSchedule(classId, {
        target_jid: opt.jid,
        target_name: opt.name,
        target_kind: opt.kind,
        send_time: sendTime,
        enabled: autoEnabled,
        include_events: includeEvents,
        include_pinned_notices: includePinnedNotices,
        linked_phone: status?.linkedPhone ?? null,
        linked_name: status?.linkedName ?? null,
      });
      setSchedule(saved);
      onToast(`Selected "${opt.name}" for daily auto-digest!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save target.');
    } finally {
      setBusy(null);
    }
  };

  const handleSaveSchedule = async (nextEnabled: boolean, nextTime: string) => {
    const prevEnabled = autoEnabled;
    const prevTime = sendTime;
    setAutoEnabled(nextEnabled);
    setSendTime(nextTime);
    setBusy('save');
    try {
      const saved = await upsertWaSchedule(classId, {
        enabled: nextEnabled,
        send_time: nextTime,
        include_events: includeEvents,
        include_pinned_notices: includePinnedNotices,
        target_jid: schedule?.target_jid ?? null,
        target_name: schedule?.target_name ?? null,
        target_kind: schedule?.target_kind ?? null,
        linked_phone: status?.linkedPhone ?? schedule?.linked_phone ?? null,
        linked_name: status?.linkedName ?? schedule?.linked_name ?? null,
      });
      setSchedule(saved);
      onToast(nextEnabled ? `Auto-send ON · daily at ${nextTime} IST` : 'Auto-send paused');
    } catch (err) {
      setAutoEnabled(prevEnabled);
      setSendTime(prevTime);
      onToast(err instanceof Error ? err.message : 'Could not save schedule. Reverted.');
    } finally {
      setBusy(null);
    }
  };

  const handleSendNow = async () => {
    if (!schedule?.target_jid) {
      onToast('Select a WhatsApp group or contact first.');
      return;
    }
    setBusy('send');
    try {
      const res = await sendWaBridgeNow(classId, schedule.target_jid, digestText);
      setSchedule((prev) => (prev ? { ...prev, last_sent_date: res.sentDate, last_error: null } : prev));
      onToast(`Sent directly to ${schedule.target_name || 'WhatsApp'}!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Send failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleDisconnect = async () => {
    setBusy('disconnect');
    try {
      await disconnectWaBridge(classId);
      setStatus({ configured: true, state: 'disconnected' });
      setGroups([]);
      setContacts([]);
      setAutoEnabled(false);
      setSchedule((prev) => (prev ? { ...prev, enabled: false, linked_phone: null, linked_name: null } : prev));
      onToast('WhatsApp account unlinked.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not unlink.');
    } finally {
      setBusy(null);
    }
  };

  const deferredChatSearch = useDeferredValue(chatSearch);
  const allTargets = useMemo(() => {
    const q = deferredChatSearch.trim().toLowerCase();
    const merged = [...groups, ...contacts];
    if (!q) return merged;
    return merged.filter((c) => c.name.toLowerCase().includes(q) || c.jid.toLowerCase().includes(q));
  }, [groups, contacts, deferredChatSearch]);

  if (loading) {
    return (
      <section className="cp-card space-y-2 p-5" aria-busy="true">
        <div className="cp-skeleton h-5 w-48" />
        <div className="cp-skeleton h-14 w-full" />
      </section>
    );
  }

  return (
    <section className="cp-card space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <MessageCircle className="h-4 w-4" style={{ color: 'var(--cp-success)' }} aria-hidden="true" />
            <h3 className="text-sm font-black">Link Creator WhatsApp Account</h3>
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-black uppercase"
              style={{
                background:
                  status?.state === 'connected'
                    ? 'var(--cp-success-soft)'
                    : status?.state === 'unconfigured'
                      ? 'var(--cp-gold-soft)'
                      : 'var(--cp-surface-alt)',
                color:
                  status?.state === 'connected'
                    ? 'var(--cp-success)'
                    : status?.state === 'unconfigured'
                      ? 'var(--cp-ink)'
                      : 'var(--cp-muted)',
              }}
            >
              {status?.state === 'connected'
                ? 'Linked'
                : status?.state === 'unconfigured'
                  ? 'Bridge Setup Needed'
                  : status?.state === 'qr'
                    ? 'Waiting Scan'
                    : status?.state === 'connecting'
                      ? 'Connecting'
                      : 'Not Linked'}
            </span>
          </div>
          <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
            Real WhatsApp Linked Devices (QR or 8-digit pairing code). Pick a real group or contact and auto-send today&apos;s single-day digest daily.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshAll()}
          className="cp-btn cp-btn-secondary h-8 min-h-0 w-8 p-0"
          aria-label="Refresh WhatsApp status"
          title="Refresh status"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Unofficial Multi-Device Risk Notice */}
      <div
        className="flex items-start gap-2 rounded-xl border p-3 text-[11px] leading-relaxed"
        style={{
          borderColor: 'color-mix(in srgb, var(--cp-gold) 45%, var(--cp-border))',
          background: 'var(--cp-gold-soft)',
          color: 'var(--cp-ink)',
        }}
      >
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Real account linking uses the <strong>WhatsApp Web multi-device protocol (Baileys)</strong> on your companion bridge worker. Keep it strictly to <strong>1 daily digest</strong> to your own class group to avoid account restrictions.
        </span>
      </div>

      {/* Case 1: Bridge server not deployed/configured on Vercel yet */}
      {!status?.configured && (
        <div
          className="space-y-2.5 rounded-2xl border p-4 text-xs"
          style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-alt)' }}
        >
          <p className="font-black">Deploy the included WhatsApp Bridge to activate live linking</p>
          <p className="leading-relaxed" style={{ color: 'var(--cp-muted)' }}>
            Vercel serverless cannot keep a 24/7 WhatsApp WebSocket open, so the real Baileys worker lives in{' '}
            <code className="rounded px-1 py-0.5 font-mono" style={{ background: 'var(--cp-surface)' }}>whatsapp-bridge/</code>{' '}
            in this repo (ready with <code className="font-mono">Dockerfile</code>).
          </p>
          <ol className="list-decimal space-y-1 pl-5" style={{ color: 'var(--cp-muted)' }}>
            <li>Deploy <code className="font-mono">whatsapp-bridge/</code> on <strong>Railway / Render / Fly.io</strong> with a persistent volume at <code className="font-mono">/data</code>.</li>
            <li>Set <code className="font-mono">WA_BRIDGE_SECRET</code>, <code className="font-mono">SUPABASE_URL</code> &amp; <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> on the worker.</li>
            <li>Add <code className="font-mono">WA_BRIDGE_URL</code> and <code className="font-mono">WA_BRIDGE_SECRET</code> to Vercel env vars and redeploy.</li>
          </ol>
          {status?.error && (
            <p className="text-[11px] font-semibold" style={{ color: 'var(--cp-muted)' }}>
              Status: {status.error}
            </p>
          )}
        </div>
      )}

      {/* Case 2: Bridge configured, not connected yet -> QR or Pairing Code */}
      {status?.configured && status.state !== 'connected' && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setLinkMode('qr')}
              className={`cp-btn min-h-[36px] flex-1 gap-1.5 text-xs ${linkMode === 'qr' ? 'cp-btn-primary' : 'cp-btn-secondary'}`}
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" /> Scan QR Code
            </button>
            <button
              type="button"
              onClick={() => setLinkMode('pairing')}
              className={`cp-btn min-h-[36px] flex-1 gap-1.5 text-xs ${linkMode === 'pairing' ? 'cp-btn-primary' : 'cp-btn-secondary'}`}
            >
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" /> 8-Digit Code (Same Phone)
            </button>
          </div>

          {linkMode === 'pairing' && (
            <input
              type="tel"
              value={pairPhone}
              onChange={(e) => setPairPhone(e.target.value)}
              placeholder="Your WhatsApp number (e.g. 9876543210)"
              className="cp-input font-mono text-sm"
            />
          )}

          <button
            type="button"
            disabled={busy === 'connect'}
            onClick={() => void handleConnect()}
            className="cp-btn cp-btn-primary w-full justify-center gap-2 text-xs"
          >
            {busy === 'connect' ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Link2 className="h-4 w-4" aria-hidden="true" />
            )}
            {linkMode === 'qr' ? 'Generate WhatsApp Link QR' : 'Get 8-Digit Pairing Code'}
          </button>

          {status.qrDataUrl && linkMode === 'qr' && (
            <div className="flex flex-col items-center gap-2 rounded-2xl border p-4" style={{ borderColor: 'var(--cp-border)', background: '#fff' }}>
              <img src={status.qrDataUrl} alt="WhatsApp Linked Devices QR code" width={224} height={224} decoding="async" className="h-56 w-56 rounded-lg object-contain" />
              <p className="text-center text-xs font-bold text-slate-700">
                Open WhatsApp → <strong>Linked Devices → Link a Device</strong> and scan
              </p>
            </div>
          )}

          {status.pairingCode && linkMode === 'pairing' && (
            <div className="flex flex-col items-center gap-2 rounded-2xl border p-4 text-center" style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-alt)' }}>
              <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>
                Enter in WhatsApp → Linked Devices → Link with phone number
              </p>
              <div className="flex items-center gap-2">
                <code className="rounded-xl px-4 py-2 font-mono text-2xl font-black tracking-widest" style={{ background: 'var(--cp-surface)' }}>
                  {status.pairingCode}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(status.pairingCode || '');
                    onToast('Pairing code copied!');
                  }}
                  className="cp-btn cp-btn-secondary h-10 min-h-0 w-10 p-0"
                  aria-label="Copy pairing code"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {(status.lastError || status.error) && (
            <p className="text-xs font-semibold" style={{ color: 'var(--cp-danger)' }}>
              {status.lastError || status.error}
            </p>
          )}
        </div>
      )}

      {/* Case 3: Actually Connected! Pick real group/contact & schedule daily auto-send */}
      {status?.configured && status.state === 'connected' && (
        <div className="space-y-4">
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs"
            style={{
              borderColor: 'color-mix(in srgb, var(--cp-success) 45%, var(--cp-border))',
              background: 'var(--cp-success-soft)',
            }}
          >
            <div>
              <strong style={{ color: 'var(--cp-success)' }}>
                Connected: +{status.linkedPhone || 'WhatsApp'}
              </strong>
              {status.linkedName && <span className="ml-1.5" style={{ color: 'var(--cp-ink)' }}>· {status.linkedName}</span>}
            </div>
            <button
              type="button"
              disabled={busy === 'disconnect'}
              onClick={() => void handleDisconnect()}
              className="cp-btn cp-btn-secondary min-h-[28px] gap-1 px-2.5 text-[11px]"
            >
              <LogOut className="h-3 w-3" aria-hidden="true" /> Unlink
            </button>
          </div>

          {/* Real Auto-Send Schedule */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 text-xs">
              <span className="block font-bold">Daily auto-send time (IST)</span>
              <input
                type="time"
                value={sendTime}
                onChange={(e) => void handleSaveSchedule(autoEnabled, e.target.value || '07:30')}
                className="cp-input font-mono text-xs"
              />
            </div>
            <div className="flex items-end justify-between gap-2 rounded-2xl border px-3 py-2.5 text-xs" style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-alt)' }}>
              <div>
                <p className="font-bold">Auto-send daily</p>
                <p className="text-[10px]" style={{ color: 'var(--cp-muted)' }}>
                  {schedule?.last_sent_date ? `Last sent: ${schedule.last_sent_date}` : 'Not sent yet'}
                </p>
              </div>
              <input
                type="checkbox"
                checked={autoEnabled}
                onChange={(e) => void handleSaveSchedule(e.target.checked, sendTime)}
                aria-label="Toggle daily WhatsApp auto-send"
                className="h-4 w-4 cursor-pointer"
              />
            </div>
          </div>

          {/* Pick real WhatsApp Group or Contact */}
          <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--cp-border)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--cp-muted)' }}>
                Pick Group or Contact ({groups.length} groups · {contacts.length} contacts)
              </p>
              <button
                type="button"
                disabled={busy === 'chats'}
                onClick={() => void loadChats()}
                className="cp-btn cp-btn-secondary min-h-[28px] gap-1 px-2.5 text-[11px]"
              >
                <RefreshCw className={`h-3 w-3 ${busy === 'chats' ? 'animate-spin' : ''}`} />
                Refresh list
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" style={{ color: 'var(--cp-muted)' }} />
              <input
                value={chatSearch}
                onChange={(e) => setChatSearch(e.target.value)}
                placeholder="Search your WhatsApp groups or contacts…"
                className="cp-input pl-8 text-xs"
              />
            </div>

            <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {allTargets.length === 0 ? (
                <p className="rounded-xl border p-3 text-center text-xs" style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}>
                  Tap <strong>Refresh list</strong> to load your WhatsApp groups &amp; contacts.
                </p>
              ) : (
                allTargets.map((opt) => {
                  const picked = schedule?.target_jid === opt.jid;
                  return (
                    <button
                      key={opt.jid}
                      type="button"
                      disabled={busy === `pick-${opt.jid}`}
                      onClick={() => void handleSelectTarget(opt)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition"
                      style={{
                        borderColor: picked ? 'var(--cp-copper-strong)' : 'var(--cp-border)',
                        background: picked ? 'var(--cp-grad-soft)' : 'var(--cp-surface-alt)',
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {opt.kind === 'group' ? (
                          <Users className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--cp-copper-strong)' }} />
                        ) : (
                          <Smartphone className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--cp-muted)' }} />
                        )}
                        <span className="min-w-0">
                          <strong className="block truncate">{opt.name}</strong>
                          <span className="block text-[10px]" style={{ color: 'var(--cp-muted)' }}>
                            {opt.kind === 'group' ? `Group${opt.memberCount ? ` · ${opt.memberCount} members` : ''}` : 'Contact'}
                          </span>
                        </span>
                      </span>
                      {picked && <Check className="h-4 w-4 shrink-0" style={{ color: 'var(--cp-success)' }} />}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={!schedule?.target_jid || busy === 'send'}
            onClick={() => void handleSendNow()}
            className="cp-btn cp-btn-primary w-full justify-center gap-2 text-xs disabled:opacity-50"
          >
            {busy === 'send' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {schedule?.target_name
              ? `Send Today's Digest Now to ${schedule.target_name}`
              : 'Select a group/contact above to send'}
          </button>

          {schedule?.last_error && (
            <p className="text-xs font-semibold" style={{ color: 'var(--cp-danger)' }}>
              Last error: {schedule.last_error}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
