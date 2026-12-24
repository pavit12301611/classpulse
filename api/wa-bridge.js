// ClassPulse /api/wa-bridge — Vercel Serverless Proxy
// Keeps WA_BRIDGE_SECRET strictly server-side and CSP connect-src locked to 'self'.
// Only the verified CLASS CREATOR (checked via Supabase get_class_join_code RPC) can link,
// list WhatsApp groups/contacts, send today's digest, or unlink their WhatsApp session.

const ALLOWED_ACTIONS = new Set(['status', 'connect', 'chats', 'send_now', 'disconnect']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JID_RE = /^[0-9a-zA-Z._-]+@(g\.us|s\.whatsapp\.net)$/;

function readBridgeConfig() {
  const rawUrl = (process.env.WA_BRIDGE_URL || '').trim().replace(/\/+$/, '');
  const secret = (process.env.WA_BRIDGE_SECRET || '').trim();
  if (!rawUrl || !secret) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return { baseUrl: parsed.origin + parsed.pathname.replace(/\/+$/, ''), secret };
  } catch {
    return null;
  }
}

function readSupabaseConfig() {
  const url = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const publishableKey = (
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();
  if (!url || !publishableKey) return null;
  return { url, publishableKey };
}

async function verifyClassCreator(sb, token, classId) {
  // 1) Verify caller JWT with Supabase Auth
  const userRes = await fetch(`${sb.url}/auth/v1/user`, {
    method: 'GET',
    headers: {
      apikey: sb.publishableKey,
      Authorization: `Bearer ${token}`,
    },
    signal: AbortSignal.timeout(6000),
  });
  if (!userRes.ok) return { ok: false, status: 401, error: 'Invalid or expired session.' };
  const user = await userRes.json().catch(() => null);
  if (!user?.id) return { ok: false, status: 401, error: 'Could not verify user.' };

  // 2) Verify caller is the creator of this class (get_class_join_code enforces is_class_creator!)
  const codeRes = await fetch(`${sb.url}/rest/v1/rpc/get_class_join_code`, {
    method: 'POST',
    headers: {
      apikey: sb.publishableKey,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_class_id: classId }),
    signal: AbortSignal.timeout(6000),
  });
  if (!codeRes.ok) {
    return { ok: false, status: 403, error: 'Only the class creator can link a WhatsApp account.' };
  }
  const joinCode = await codeRes.json().catch(() => null);
  return { ok: true, userId: user.id, joinCode: typeof joinCode === 'string' ? joinCode : null };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const action = String(body.action || '').trim();
  const classId = String(body.classId || '').trim();

  if (!ALLOWED_ACTIONS.has(action)) {
    return res.status(400).json({ error: 'Invalid action.' });
  }
  if (!UUID_RE.test(classId)) {
    return res.status(400).json({ error: 'Valid classId is required.' });
  }

  const authHeader = String(req.headers.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const sb = readSupabaseConfig();
  if (!sb) {
    return res.status(503).json({ error: 'Supabase configuration missing on server.' });
  }

  let creator;
  try {
    creator = await verifyClassCreator(sb, token, classId);
  } catch {
    return res.status(503).json({ error: 'Could not verify class ownership right now.' });
  }
  if (!creator.ok) {
    return res.status(creator.status).json({ error: creator.error });
  }

  const bridge = readBridgeConfig();
  if (!bridge) {
    return res.status(200).json({
      configured: false,
      state: 'unconfigured',
      error: 'WA_BRIDGE_URL / WA_BRIDGE_SECRET are not configured on Vercel yet.',
    });
  }

  const payload = { classId, ownerId: creator.userId };

  if (action === 'connect') {
    const mode = body.mode === 'pairing' ? 'pairing' : 'qr';
    payload.mode = mode;
    if (mode === 'pairing') {
      const digits = String(body.phone || '').replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 15) {
        return res.status(400).json({ error: 'Enter a valid WhatsApp phone number with country code.' });
      }
      payload.phone = digits.length === 10 ? `91${digits}` : digits;
    }
  } else if (action === 'send_now') {
    const targetJid = String(body.targetJid || '').trim();
    const text = String(body.text || '').trim();
    if (!JID_RE.test(targetJid)) {
      return res.status(400).json({ error: 'Pick a valid WhatsApp group or contact first.' });
    }
    if (!text || text.length > 4000) {
      return res.status(400).json({ error: 'Digest text must be between 1 and 4000 characters.' });
    }
    payload.targetJid = targetJid;
    payload.text = text;
  }

  const endpointMap = {
    status: '/v1/session/status',
    connect: '/v1/session/connect',
    chats: '/v1/session/chats',
    send_now: '/v1/session/send',
    disconnect: '/v1/session/disconnect',
  };

  const reqId = typeof crypto?.randomUUID === 'function' ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  const startedAt = Date.now();
  const logProxy = (level, event, extra = {}) => {
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      level,
      service: 'api-wa-bridge',
      reqId,
      event,
      action,
      durationMs: Date.now() - startedAt,
      ...extra,
    });
    if (level === 'error') console.error(line);
    else console.warn(line);
  };

  try {
    const upstream = await fetch(`${bridge.baseUrl}${endpointMap[action]}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-bridge-secret': bridge.secret,
        'x-request-id': reqId,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });

    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      logProxy('warn', 'upstream_error', { status: upstream.status });
      return res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
        configured: true,
        error: typeof data?.error === 'string' ? data.error : 'WhatsApp bridge request failed.',
      });
    }
    return res.status(200).json({ configured: true, ...data });
  } catch (err) {
    logProxy('error', 'upstream_unreachable', { code: err?.name || 'Error' });
    return res.status(502).json({
      configured: true,
      state: 'error',
      error: err instanceof Error ? err.message : 'Could not reach WhatsApp bridge server.',
    });
  }
}
