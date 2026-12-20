import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { RealtimeStatus } from '../types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

let clientInstance: SupabaseClient | null = null;

/**
 * Singleton Supabase client (ONE client per browser tab per docs/OPERATIONS.md).
 */
export function getSupabase(): SupabaseClient | null {
  if (!supabaseUrl || !supabaseKey) return null;
  if (!clientInstance) {
    clientInstance = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
      realtime: {
        params: {
          eventsPerSecond: 5,
        },
      },
    });
  }
  return clientInstance;
}

export interface ClassRealtimeOptions {
  classId: string;
  onStatus: (status: RealtimeStatus) => void;
  onChange: () => void;
}

/**
 * Subscribes ONE channel per class per tab with server-side class_id filters.
 * Drives UI status strictly from Supabase subscription events (no hand-rolled reconnect loops).
 * Disconnects after a grace period when document.hidden; on visible, reconnects and triggers
 * ONE debounced catch-up with 5-15s random jitter (max 1 per 30s) to avoid stampedes.
 */
export function subscribeToClassChannel(opts: ClassRealtimeOptions): () => void {
  const client = getSupabase();
  if (!client) {
    opts.onStatus('offline');
    return () => {};
  }

  let channel: RealtimeChannel | null = null;
  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  let jitterTimer: ReturnType<typeof setTimeout> | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let lastCatchUpAt = 0;
  let disposed = false;

  const stopPoll = () => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const startSlowPoll = () => {
    if (pollTimer || disposed) return;
    pollTimer = setInterval(() => {
      if (!document.hidden && navigator.onLine) {
        opts.onChange();
      }
    }, 45_000);
  };

  const attach = () => {
    if (disposed || channel) return;
    opts.onStatus('connecting');
    const filter = `class_id=eq.${opts.classId}`;
    channel = client
      .channel(`class:${opts.classId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'timetable_periods', filter }, opts.onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'assignments', filter }, opts.onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notices', filter }, opts.onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'events', filter }, opts.onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'class_messages', filter }, opts.onChange)
      .subscribe((status) => {
        if (disposed) return;
        if (status === 'SUBSCRIBED') {
          stopPoll();
          opts.onStatus('live');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          opts.onStatus('error');
          startSlowPoll();
        } else if (status === 'CLOSED') {
          opts.onStatus('offline');
        }
      });
  };

  const detach = () => {
    stopPoll();
    if (channel) {
      void client.removeChannel(channel);
      channel = null;
    }
  };

  const onVisibility = () => {
    if (disposed) return;
    if (document.hidden) {
      // Disconnect after 20s grace period to save free-tier realtime connections
      if (!hideTimer) {
        hideTimer = setTimeout(() => {
          hideTimer = null;
          detach();
        }, 20_000);
      }
    } else {
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
      if (!channel) {
        attach();
        const now = Date.now();
        if (now - lastCatchUpAt > 30_000 && !jitterTimer) {
          const jitterMs = 5000 + Math.random() * 10_000;
          jitterTimer = setTimeout(() => {
            jitterTimer = null;
            lastCatchUpAt = Date.now();
            if (!disposed) opts.onChange();
          }, jitterMs);
        }
      }
    }
  };

  const onOffline = () => {
    detach();
    opts.onStatus('offline');
  };

  const onOnline = () => {
    if (!document.hidden && !disposed) {
      attach();
      opts.onChange();
    }
  };

  attach();
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('offline', onOffline);
  window.addEventListener('online', onOnline);

  return () => {
    disposed = true;
    if (hideTimer) clearTimeout(hideTimer);
    if (jitterTimer) clearTimeout(jitterTimer);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('offline', onOffline);
    window.removeEventListener('online', onOnline);
    detach();
  };
}
