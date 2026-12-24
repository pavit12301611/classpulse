import { getSupabase } from './supabase';

export type BridgeConnectionState =
  | 'unconfigured'
  | 'disconnected'
  | 'connecting'
  | 'qr'
  | 'connected'
  | 'error';

export interface WaBridgeStatus {
  configured: boolean;
  state: BridgeConnectionState;
  qrDataUrl?: string | null;
  pairingCode?: string | null;
  linkedPhone?: string | null;
  linkedName?: string | null;
  lastError?: string | null;
  error?: string | null;
}

export interface WaChatOption {
  jid: string;
  name: string;
  kind: 'group' | 'contact';
  memberCount: number | null;
}

export interface WaScheduleRecord {
  class_id: string;
  enabled: boolean;
  send_time: string;
  target_jid: string | null;
  target_name: string | null;
  target_kind: 'group' | 'contact' | null;
  include_events: boolean;
  include_pinned_notices: boolean;
  linked_phone: string | null;
  linked_name: string | null;
  last_sent_date: string | null;
  last_error: string | null;
  updated_at?: string;
}

async function getAccessToken(): Promise<string> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured.');
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sign in required to manage WhatsApp linking.');
  return token;
}

async function callBridge<T>(body: Record<string, unknown>): Promise<T> {
  const token = await getAccessToken();
  const signal =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(20_000)
      : undefined;
  const res = await fetch('/api/wa-bridge', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof json?.error === 'string' ? json.error : 'WhatsApp bridge request failed.');
  }
  return json as T;
}

export function fetchWaBridgeStatus(classId: string): Promise<WaBridgeStatus> {
  return callBridge<WaBridgeStatus>({ action: 'status', classId });
}

export function connectWaBridge(
  classId: string,
  mode: 'qr' | 'pairing',
  phone?: string,
): Promise<WaBridgeStatus> {
  return callBridge<WaBridgeStatus>({
    action: 'connect',
    classId,
    mode,
    ...(mode === 'pairing' ? { phone } : {}),
  });
}

export function fetchWaBridgeChats(
  classId: string,
): Promise<{ configured: boolean; groups: WaChatOption[]; contacts: WaChatOption[] }> {
  return callBridge({ action: 'chats', classId });
}

export function sendWaBridgeNow(
  classId: string,
  targetJid: string,
  text: string,
): Promise<{ ok: boolean; sentDate: string }> {
  return callBridge({ action: 'send_now', classId, targetJid, text });
}

export function disconnectWaBridge(classId: string): Promise<{ ok: boolean; state: string }> {
  return callBridge({ action: 'disconnect', classId });
}

const WA_SCHED_COLS =
  'class_id,enabled,send_time,target_jid,target_name,target_kind,include_events,include_pinned_notices,linked_phone,linked_name,last_sent_date,last_error,updated_at';

export async function fetchWaSchedule(classId: string): Promise<WaScheduleRecord | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb
    .from('class_whatsapp_schedules')
    .select(WA_SCHED_COLS)
    .eq('class_id', classId)
    .maybeSingle();
  if (error || !data) return null;
  return data as WaScheduleRecord;
}

export async function upsertWaSchedule(
  classId: string,
  patch: Partial<Omit<WaScheduleRecord, 'class_id' | 'updated_at'>>,
): Promise<WaScheduleRecord> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase is not configured.');
  const { data: sess } = await sb.auth.getSession();
  const row = {
    class_id: classId,
    ...patch,
    updated_by: sess.session?.user?.id ?? null,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await sb
    .from('class_whatsapp_schedules')
    .upsert(row, { onConflict: 'class_id' })
    .select(WA_SCHED_COLS)
    .single();
  if (error) throw new Error(error.message);
  return data as WaScheduleRecord;
}
