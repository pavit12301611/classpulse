// ClassPulse WhatsApp Bridge — Real Multi-Device Linking (Baileys) + Daily IST Auto-Sender
// Host this on an always-on Node.js server (Railway / Render / Fly.io / VPS with persistent /data volume).
// Vercel serverless proxies authenticated creator calls via /api/wa-bridge using x-bridge-secret.

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';

const PORT = Number(process.env.PORT || 8080);
const BRIDGE_SECRET = (process.env.WA_BRIDGE_SECRET || '').trim();
const HAS_VALID_SECRET = BRIDGE_SECRET.length >= 16;
const SESSIONS_DIR = process.env.SESSIONS_DIR || path.join(process.cwd(), 'sessions');
const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const HAS_SUPABASE = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);
const APP_ORIGIN = (process.env.APP_ORIGIN || 'https://classpulse-blond.vercel.app').trim().replace(/\/+$/, '');
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function maskPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length > 4 ? `***${digits.slice(-4)}` : '***';
}

function maskJid(jid) {
  const str = String(jid || '');
  const [local = '', domain = ''] = str.split('@');
  const tail = local.length > 4 ? `***${local.slice(-4)}` : '***';
  return domain ? `${tail}@${domain}` : tail;
}

function logEvent(level, event, meta = {}) {
  const entry = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    service: 'wa-bridge',
    event,
    ...meta,
  });
  if (level === 'error') console.error(entry);
  else if (level === 'warn') console.warn(entry);
  else console.log(entry);
}

if (!HAS_VALID_SECRET) {
  logEvent('warn', 'missing_bridge_secret', { minLength: 16 });
}
try {
  fs.mkdirSync(SESSIONS_DIR, { recursive: true });
} catch (err) {
  logEvent('warn', 'sessions_dir_create_failed', { err: String(err?.message || err) });
}

const logger = pino({ level: process.env.LOG_LEVEL || 'warn' });

/** @type {Map<string, { sock: any, state: string, qrDataUrl: string|null, pairingCode: string|null, linkedPhone: string|null, linkedName: string|null, lastError: string|null, contacts: Map<string, { jid: string, name: string }> }>} */
const sessions = new Map();

// Lightweight per-class rate limits to prevent WhatsApp bans & accidental spam bursts.
const CONNECT_COOLDOWN_MS = 10_000;
const SEND_COOLDOWN_MS = 30_000;
const MAX_MANUAL_SENDS_PER_DAY = 5;
/** @type {Map<string, number>} */
const lastConnectMs = new Map();
/** @type {Map<string, number>} */
const lastSendMs = new Map();
/** @type {Map<string, { dateStr: string, count: number }>} */
const dailySendCounts = new Map();

function checkConnectCooldown(classId) {
  const now = Date.now();
  const prev = lastConnectMs.get(classId) || 0;
  const remaining = CONNECT_COOLDOWN_MS - (now - prev);
  if (remaining > 0) return Math.ceil(remaining / 1000);
  lastConnectMs.set(classId, now);
  return 0;
}

function checkSendLimit(classId, dateStr) {
  const now = Date.now();
  const prev = lastSendMs.get(classId) || 0;
  const remaining = SEND_COOLDOWN_MS - (now - prev);
  if (remaining > 0) {
    return { retryAfterSec: Math.ceil(remaining / 1000), error: 'Please wait before sending another digest.' };
  }
  const rec = dailySendCounts.get(classId);
  const count = rec && rec.dateStr === dateStr ? rec.count : 0;
  if (count >= MAX_MANUAL_SENDS_PER_DAY) {
    return { retryAfterSec: 3600, error: `Daily manual send limit (${MAX_MANUAL_SENDS_PER_DAY}/day) reached to protect your WhatsApp account.` };
  }
  return null;
}

function recordManualSend(classId, dateStr) {
  lastSendMs.set(classId, Date.now());
  const rec = dailySendCounts.get(classId);
  const count = rec && rec.dateStr === dateStr ? rec.count + 1 : 1;
  dailySendCounts.set(classId, { dateStr, count });
}

function timingSafeMatch(a, b) {
  const ab = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (ab.length !== bb.length || ab.length === 0) return false;
  return crypto.timingSafeEqual(ab, bb);
}

function sessionDir(classId) {
  return path.join(SESSIONS_DIR, classId);
}

function getIstParts(nowMs = Date.now()) {
  const d = new Date(nowMs + IST_OFFSET_MS);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  return {
    dateStr: `${yyyy}-${mm}-${dd}`,
    hhmm: `${hh}:${mi}`,
    weekday: d.getUTCDay(),
    dateLabel: new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'long',
      day: 'numeric',
      month: 'short',
    }).format(new Date(nowMs)),
  };
}

function formatTimeShort(t) {
  const [hRaw = '0', mRaw = '0'] = String(t || '').split(':');
  const h = Number(hRaw);
  const m = Number(mRaw);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

async function sbRest(relPath, options = {}) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not configured on bridge worker.');
  }
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${relPath}`, {
    ...options,
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Supabase REST ${res.status}: ${txt.slice(0, 200)}`);
  }
  return res.status === 204 ? null : res.json();
}

async function updateScheduleRow(classId, patch) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return;
  try {
    await sbRest(`class_whatsapp_schedules?class_id=eq.${encodeURIComponent(classId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
    });
  } catch (err) {
    logEvent('warn', 'schedule_update_failed', { classId, err: err?.message || 'unknown' });
  }
}

function publicStatus(classId) {
  const s = sessions.get(classId);
  if (!s) {
    return {
      state: 'disconnected',
      qrDataUrl: null,
      pairingCode: null,
      linkedPhone: null,
      linkedName: null,
      lastError: null,
    };
  }
  return {
    state: s.state,
    qrDataUrl: s.qrDataUrl,
    pairingCode: s.pairingCode,
    linkedPhone: s.linkedPhone,
    linkedName: s.linkedName,
    lastError: s.lastError,
  };
}

async function ensureSession(classId, opts = {}) {
  const existing = sessions.get(classId);
  if (existing && (existing.state === 'connected' || (existing.state === 'qr' && opts.mode !== 'pairing'))) {
    return existing;
  }

  // Tear down stale socket before reconnecting
  if (existing?.sock) {
    try {
      existing.sock.end(undefined);
    } catch {
      // ignore
    }
  }

  const dir = sessionDir(classId);
  fs.mkdirSync(dir, { recursive: true });
  const { state: authState, saveCreds } = await useMultiFileAuthState(dir);
  const { version } = await fetchLatestBaileysVersion();

  const rec = {
    sock: null,
    state: 'connecting',
    qrDataUrl: null,
    pairingCode: null,
    linkedPhone: null,
    linkedName: null,
    lastError: null,
    contacts: new Map(),
  };
  sessions.set(classId, rec);

  const sock = makeWASocket({
    version,
    logger,
    auth: authState,
    browser: Browsers.ubuntu('ClassPulse'),
    printQRInTerminal: false,
    syncFullHistory: false,
    markOnlineOnConnect: false,
  });
  rec.sock = sock;

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('contacts.upsert', (list) => {
    for (const c of list || []) {
      const jid = c?.id;
      const name = c?.name || c?.notify || c?.verifiedName;
      if (jid && jid.endsWith('@s.whatsapp.net') && name) {
        rec.contacts.set(jid, { jid, name });
      }
    }
  });

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      rec.state = 'qr';
      rec.lastError = null;
      try {
        rec.qrDataUrl = await QRCode.toDataURL(qr, { width: 280, margin: 2 });
      } catch {
        rec.qrDataUrl = null;
      }
    }

    if (connection === 'open') {
      rec.state = 'connected';
      rec.qrDataUrl = null;
      rec.pairingCode = null;
      rec.lastError = null;
      const rawId = sock.user?.id || '';
      rec.linkedPhone = rawId.split(':')[0].split('@')[0] || null;
      rec.linkedName = sock.user?.name || null;
      await updateScheduleRow(classId, {
        linked_phone: rec.linkedPhone,
        linked_name: rec.linkedName,
        last_error: null,
      });
      logEvent('info', 'session_connected', { classId, phone: maskPhone(rec.linkedPhone) });
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const loggedOut = statusCode === DisconnectReason.loggedOut;
      if (loggedOut) {
        rec.state = 'disconnected';
        rec.linkedPhone = null;
        rec.linkedName = null;
        rec.qrDataUrl = null;
        rec.pairingCode = null;
        rec.lastError = 'Device was logged out from WhatsApp.';
        fs.rmSync(dir, { recursive: true, force: true });
        await updateScheduleRow(classId, {
          linked_phone: null,
          linked_name: null,
          enabled: false,
          last_error: 'Logged out from WhatsApp',
        });
        sessions.delete(classId);
      } else {
        rec.state = 'connecting';
        rec.lastError = `Reconnecting (${statusCode || 'network'})`;
        setTimeout(() => {
          void ensureSession(classId);
        }, 4000);
      }
    }
  });

  if (opts.mode === 'pairing' && opts.phone && !authState.creds.registered) {
    setTimeout(async () => {
      try {
        const rawCode = await sock.requestPairingCode(String(opts.phone).replace(/\D/g, ''));
        rec.pairingCode = rawCode.match(/.{1,4}/g)?.join('-') || rawCode;
        rec.state = 'qr';
        rec.lastError = null;
      } catch (err) {
        rec.lastError = err?.message || 'Could not request pairing code.';
      }
    }, 1800);
  }

  return rec;
}

async function buildSingleDayDigestForClass(schedule) {
  const classId = schedule.class_id;
  const { dateStr, weekday, dateLabel } = getIstParts();

  const cid = encodeURIComponent(classId);
  const dueStartIso = new Date(`${dateStr}T00:00:00+05:30`).toISOString();
  const dueEndIso = new Date(`${dateStr}T23:59:59+05:30`).toISOString();
  const [classes, periods, overrides, assignments, events, notices] = await Promise.all([
    sbRest(`classes?id=eq.${cid}&select=id,name,code`),
    sbRest(`timetable_periods?class_id=eq.${cid}&weekday=eq.${weekday}&order=start_time.asc&limit=20`),
    sbRest(`day_overrides?class_id=eq.${cid}&date=eq.${dateStr}&order=period_index.asc&limit=20`),
    sbRest(
      `assignments?class_id=eq.${cid}&due_at=gte.${encodeURIComponent(dueStartIso)}&due_at=lte.${encodeURIComponent(dueEndIso)}&select=subject,title,due_at&order=due_at.asc&limit=50`,
    ),
    schedule.include_events
      ? sbRest(`events?class_id=eq.${cid}&occurs_on=eq.${dateStr}&select=title,kind&limit=20`)
      : Promise.resolve([]),
    schedule.include_pinned_notices
      ? sbRest(`notices?class_id=eq.${cid}&pinned=eq.true&select=title,pinned&limit=3`)
      : Promise.resolve([]),
  ]);

  const cls = classes?.[0];
  if (!cls) throw new Error('Class not found');

  const wholeDay = (overrides || []).find((o) => o.kind === 'holiday' || o.kind === 'exam');
  const lines = [`*${cls.name} — ${dateLabel}*`, ''];

  if (wholeDay) {
    lines.push(`[${wholeDay.kind === 'holiday' ? 'HOLIDAY' : 'EXAM DAY'}] ${wholeDay.subject || 'Schedule adjusted'}`);
    lines.push('');
  } else if ((periods || []).length > 0) {
    lines.push('Schedule:');
    const ovByIdx = new Map();
    for (const ov of overrides || []) {
      if (typeof ov.period_index === 'number') ovByIdx.set(ov.period_index, ov);
    }
    periods.slice(0, 8).forEach((p, idx) => {
      const ov = ovByIdx.get(idx + 1);
      const subj = ov?.subject || p.subject;
      const room = ov?.room || p.room;
      const note = ov?.kind ? ` — ${ov.kind.toUpperCase()}` : '';
      lines.push(`${idx + 1}. ${formatTimeShort(p.start_time)} ${subj}${room ? ` (${room})` : ''}${note}`);
    });
    lines.push('');
  }

  const dueToday = (assignments || []).filter((a) => {
    const ms = Date.parse(a.due_at);
    if (Number.isNaN(ms)) return false;
    return getIstParts(ms).dateStr === dateStr;
  });

  if (dueToday.length > 0) {
    lines.push('Due today:');
    dueToday.forEach((a) => lines.push(`• ${a.subject}: ${a.title}`));
    lines.push('');
  } else {
    lines.push('Due today: No homework due today 🎉');
    lines.push('');
  }

  if ((events || []).length > 0) {
    lines.push('Events today:');
    events.slice(0, 4).forEach((ev) => lines.push(`• [${String(ev.kind || 'EVENT').toUpperCase()}] ${ev.title}`));
    lines.push('');
  }

  if ((notices || []).length > 0) {
    lines.push('Notices:');
    notices.slice(0, 3).forEach((n) => lines.push(`${n.pinned ? '📌' : '•'} ${n.title}`));
    lines.push('');
  }

  const joinUrl = cls.code
    ? `${APP_ORIGIN}/join?code=${encodeURIComponent(cls.code)}`
    : `${APP_ORIGIN}/c/${encodeURIComponent(cls.id)}`;
  lines.push(`Join our class: ${joinUrl}`);
  if (cls.code) lines.push(`Class code: ${cls.code}`);

  return { text: lines.join('\n').trim(), dateStr };
}

// Background scheduler — ticks every 30s in IST and auto-sends due single-day digests
async function runSchedulerTick() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return;
  const { dateStr, hhmm } = getIstParts();
  let rows = [];
  try {
    rows = await sbRest(
      `class_whatsapp_schedules?enabled=eq.true&target_jid=not.is.null&select=*`,
    );
  } catch (err) {
    logEvent('warn', 'scheduler_query_failed', { err: err?.message || 'unknown' });
    return;
  }

  for (const row of rows || []) {
    if (row.last_sent_date === dateStr) continue;
    if (hhmm < String(row.send_time || '07:30')) continue;
    const sess = sessions.get(row.class_id);
    if (!sess || sess.state !== 'connected' || !sess.sock) continue;

    try {
      const { text } = await buildSingleDayDigestForClass(row);
      await sess.sock.sendMessage(row.target_jid, { text });
      await updateScheduleRow(row.class_id, {
        last_sent_date: dateStr,
        last_error: null,
      });
      logEvent('info', 'digest_auto_sent', { classId: row.class_id, target: maskJid(row.target_jid) });
    } catch (err) {
      await updateScheduleRow(row.class_id, {
        last_error: String(err?.message || 'Auto-send failed').slice(0, 350),
      });
    }
  }
}

function restoreSavedSessions() {
  try {
    for (const entry of fs.readdirSync(SESSIONS_DIR)) {
      if (UUID_RE.test(entry) && fs.existsSync(path.join(SESSIONS_DIR, entry, 'creds.json'))) {
        void ensureSession(entry);
      }
    }
  } catch (err) {
    logEvent('warn', 'sessions_dir_scan_failed', { err: String(err?.message || err) });
  }
}

setInterval(() => {
  void runSchedulerTick();
}, 30_000);

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

async function readJsonBody(req) {
  const chunks = [];
  let len = 0;
  for await (const chunk of req) {
    len += chunk.length;
    if (len > 256_000) throw new Error('Payload too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url || '/', 'http://localhost').pathname;

  if ((pathname === '/' || pathname === '/healthz') && (req.method === 'GET' || req.method === 'HEAD')) {
    const payload = {
      ok: true,
      configured: HAS_VALID_SECRET,
      supabaseConfigured: HAS_SUPABASE,
      activeSessions: sessions.size,
    };
    if (req.method === 'HEAD') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end();
    }
    return sendJson(res, 200, payload);
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  if (!HAS_VALID_SECRET) {
    return sendJson(res, 503, { error: 'Bridge worker is missing WA_BRIDGE_SECRET (min 16 chars).' });
  }

  if (!timingSafeMatch(req.headers['x-bridge-secret'], BRIDGE_SECRET)) {
    return sendJson(res, 401, { error: 'Unauthorized' });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }

  const classId = String(body.classId || '').trim();
  if (!UUID_RE.test(classId)) {
    return sendJson(res, 400, { error: 'Invalid classId' });
  }

  try {
    if (pathname === '/v1/session/status') {
      return sendJson(res, 200, publicStatus(classId));
    }

    if (pathname === '/v1/session/connect') {
      const waitSec = checkConnectCooldown(classId);
      if (waitSec > 0) {
        res.setHeader('Retry-After', String(waitSec));
        return sendJson(res, 429, { error: `Please wait ${waitSec}s before requesting another link code.` });
      }
      await ensureSession(classId, { mode: body.mode, phone: body.phone });
      // Wait briefly for QR/pairing code to populate
      await new Promise((r) => setTimeout(r, body.mode === 'pairing' ? 2600 : 1800));
      return sendJson(res, 200, publicStatus(classId));
    }

    if (pathname === '/v1/session/chats') {
      const s = sessions.get(classId);
      if (!s || s.state !== 'connected' || !s.sock) {
        return sendJson(res, 409, { error: 'WhatsApp is not linked yet.' });
      }
      const rawGroups = await s.sock.groupFetchAllParticipating();
      const groups = Object.values(rawGroups || {}).map((g) => ({
        jid: g.id,
        name: g.subject || 'Unnamed group',
        kind: 'group',
        memberCount: Array.isArray(g.participants) ? g.participants.length : null,
      }));
      const contacts = Array.from(s.contacts.values()).map((c) => ({
        jid: c.jid,
        name: c.name,
        kind: 'contact',
        memberCount: null,
      }));
      groups.sort((a, b) => a.name.localeCompare(b.name));
      contacts.sort((a, b) => a.name.localeCompare(b.name));
      return sendJson(res, 200, { groups, contacts });
    }

    if (pathname === '/v1/session/send') {
      const s = sessions.get(classId);
      if (!s || s.state !== 'connected' || !s.sock) {
        return sendJson(res, 409, { error: 'WhatsApp is not linked yet.' });
      }
      const targetJid = String(body.targetJid || '').trim();
      const text = String(body.text || '').trim();
      if (!targetJid || !text) {
        return sendJson(res, 400, { error: 'targetJid and text are required.' });
      }
      const { dateStr } = getIstParts();
      const limitErr = checkSendLimit(classId, dateStr);
      if (limitErr) {
        res.setHeader('Retry-After', String(limitErr.retryAfterSec));
        return sendJson(res, 429, { error: limitErr.error });
      }
      await s.sock.sendMessage(targetJid, { text });
      recordManualSend(classId, dateStr);
      await updateScheduleRow(classId, { last_sent_date: dateStr, last_error: null });
      return sendJson(res, 200, { ok: true, sentDate: dateStr });
    }

    if (pathname === '/v1/session/disconnect') {
      const s = sessions.get(classId);
      if (s?.sock) {
        try {
          await s.sock.logout();
        } catch {
          try {
            s.sock.end(undefined);
          } catch {
            // ignore
          }
        }
      }
      sessions.delete(classId);
      fs.rmSync(sessionDir(classId), { recursive: true, force: true });
      await updateScheduleRow(classId, {
        linked_phone: null,
        linked_name: null,
        enabled: false,
        last_error: null,
      });
      return sendJson(res, 200, { ok: true, state: 'disconnected' });
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    return sendJson(res, 500, { error: err?.message || 'Bridge error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  logEvent('info', 'server_listening', {
    port: PORT,
    secretConfigured: HAS_VALID_SECRET,
    supabaseConfigured: HAS_SUPABASE,
  });
  restoreSavedSessions();
});
