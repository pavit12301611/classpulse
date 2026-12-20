// ClassPulse /api/ai — Vercel Serverless Function
// Optional ClassBrain AI Helper powered by:
//   1) Class-Wide Shared Host Key (encrypted AES-256-GCM at rest in Supabase, usable by ALL class members, 1000 req/day default)
//   2) Platform Groq API (server-side GROQ_API_KEY env var, 20 req/day/Google account, NO hardcoded model limit)
//   3) Personal tab-only BYOK key (Groq, OpenAI, or Gemini — strict hostname allowlist, never persisted)
// Supports one-time transient image scanning for timetable, datesheet, syllabus, notices/homework, and doubts.
// Uploaded images are NEVER stored in the database, disk, or logs — forwarded once to the AI provider and discarded.

import crypto from 'node:crypto';

const ALLOWED_BYOK_PROVIDERS = {
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'openai/gpt-oss-120b',
    visionModel: 'qwen/qwen3.8-27b',
    label: 'Groq',
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-6-luna',
    visionModel: 'gpt-6-luna',
    label: 'OpenAI',
  },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-3.6-flash',
    visionModel: 'gemini-3.6-flash',
    label: 'Gemini',
  },
};

const VALID_TASKS = new Set(['chat', 'doubt', 'parse_timetable', 'parse_datesheet', 'parse_syllabus', 'parse_notices', 'generate_questionnaire']);
const IMAGE_DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_IMAGE_DATA_URL_LEN = 3_200_000; // ~2.4 MB decoded image, safely inside Vercel 4.5 MB body cap
const PLATFORM_DAILY_LIMIT = 20;
const CLASS_DEFAULT_DAILY_LIMIT = 1000;

function getEncKeyBytes() {
  const raw = (process.env.CLASS_AI_ENC_KEY || '').trim();
  if (!raw) return null;
  try {
    const buf = Buffer.from(raw, 'base64');
    if (buf.length !== 32) return null;
    return buf;
  } catch {
    return null;
  }
}

export function encryptApiKey(plainKey) {
  const key = getEncKeyBytes();
  if (!key) throw new Error('CLASS_AI_ENC_KEY missing');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(String(plainKey), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${ct.toString('base64')}`;
}

export function decryptApiKey(ciphertext) {
  const key = getEncKeyBytes();
  if (!key) throw new Error('CLASS_AI_ENC_KEY missing');
  if (typeof ciphertext !== 'string' || !ciphertext.startsWith('v1:')) {
    throw new Error('Invalid ciphertext format');
  }
  const parts = ciphertext.split(':');
  if (parts.length !== 4) throw new Error('Malformed ciphertext');
  const iv = Buffer.from(parts[1], 'base64');
  const tag = Buffer.from(parts[2], 'base64');
  const ct = Buffer.from(parts[3], 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}

function isGoogleUser(user) {
  if (!user || typeof user !== 'object') return false;
  if (user.app_metadata?.provider === 'google') return true;
  if (Array.isArray(user.app_metadata?.providers) && user.app_metadata.providers.includes('google')) {
    return true;
  }
  if (Array.isArray(user.identities) && user.identities.some((id) => id?.provider === 'google')) {
    return true;
  }
  return false;
}

function sanitizeModelId(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  // Permissive safe model ID check — NO model allowlist / limit!
  if (/^[a-zA-Z0-9._:/@-]{2,120}$/.test(trimmed)) return trimmed;
  return '';
}

function stripThinking(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

function tryExtractJson(raw) {
  const cleaned = stripThinking(raw);
  if (!cleaned) return null;
  const trimmed = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function fetchProviderModels(baseUrl, apiKey) {
  const res = await fetch(`${baseUrl}/models`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    return { ok: false, status: res.status, models: [] };
  }
  const json = await res.json().catch(() => null);
  const rawList = Array.isArray(json?.data) ? json.data : Array.isArray(json?.models) ? json.models : [];
  const models = Array.from(
    new Set(
      rawList
        .map((m) => (typeof m === 'string' ? m : m?.id || m?.name || ''))
        .map((id) => String(id).replace(/^models\//, '').trim())
        .filter((id) => /^[a-zA-Z0-9._:/@-]{2,120}$/.test(id))
        .filter((id) => !/(whisper|tts|audio|embed|rerank|guard|moderation|dall-e|imagen|veo)/i.test(id)),
    ),
  ).sort((a, b) => a.localeCompare(b));
  return { ok: true, status: 200, models };
}

function pickFallbackModel(models, hasImage) {
  if (!Array.isArray(models) || models.length === 0) return '';
  if (hasImage) {
    const visionPick = models.find((m) => /(vision|vl|scout|maverick|qwen3\.[68]|gemini-[23]|gpt-[456]|omni)/i.test(m));
    if (visionPick) return visionPick;
  }
  const chatPick = models.find((m) => /(gpt-oss-120b|gpt-6|gemini-3\.6|qwen3\.[68]|llama-3\.3|gpt-4o)/i.test(m));
  return chatPick || models[0] || '';
}

function buildSystemPrompt(task, className, todayIst, classContext, hasImage) {
  const sourceWord = hasImage ? 'the attached image and the user prompt' : 'the user prompt/text';

  if (task === 'parse_timetable') {
    return [
      'You are ClassBrain, a HIGH-ACCURACY school timetable transcriber.',
      `Target class: "${className}". Today (IST): ${todayIst}.`,
      `Read ${sourceWord} and return STRICT JSON ONLY (no markdown fences, no commentary outside JSON):`,
      '{"transcription":"Exact grid orientation + visible headers & rows you literally read","warnings":["any blurred, cut-off, missing-time, or ambiguous cell"],"periods":[{"weekday":1,"start_time":"08:00","end_time":"08:45","subject":"Exact Subject","teacher":"","room":""}],"notes":"short factual summary"}',
      'STRICT ANTI-HALLUCINATION RULES (ZERO GUESSING):',
      '1. FIRST write "transcription": identify orientation (Are days rows or columns?), copy the EXACT visible day labels and EXACT visible period numbers/times, then copy each row cell-by-cell.',
      '2. ONLY create period entries for cells that are LITERALLY visible in the image or explicitly stated in the user prompt.',
      '3. NEVER invent, guess, or autocomplete missing subjects, teachers, rooms, or times. Do NOT assume 45-minute slots or 08:00 start UNLESS the image shows them OR the user prompt explicitly tells you.',
      '4. If a cell is blank, free, break, recess, lunch, or assembly, skip it (unless user prompt asks to include it).',
      '5. If a cell is blurry or unreadable, SKIP it and add a specific entry in "warnings" (e.g. "Wednesday Period 4 blurry — please check"). NEVER fabricate a subject to fill a gap.',
      '6. weekday mapping: 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat. Double-check column/row alignment so Monday subjects NEVER shift into Tuesday!',
      '7. Keep exact subject spelling/abbreviations from the image (e.g. "P.E.", "S.St", "Bio", "Math").',
      '8. start_time and end_time must be 24h HH:MM when known, otherwise null (do NOT invent times!). If times are AM/PM, convert accurately (e.g. 1:15 PM -> 13:15).',
      '9. Follow the user prompt instructions carefully (e.g. which class/section to extract, what to ignore, custom timings or renames).',
      '10. If the image is not a timetable or cannot be read, return {"transcription":"","warnings":["Image could not be read clearly."],"periods":[],"notes":"I could not read clear timetable periods."}.',
    ].join('\n');
  }

  if (task === 'parse_datesheet') {
    return [
      'You are ClassBrain, a HIGH-ACCURACY exam datesheet transcriber.',
      `Target class: "${className}". Today (IST): ${todayIst}.`,
      `Extract ONLY exams, tests, or deadlines relevant to this class from ${sourceWord} into STRICT JSON ONLY (no markdown fences):`,
      '{"transcription":"Exact rows/dates you literally read","warnings":["any ambiguous year, blurred date, or multiple-class row"],"exams":[{"title":"Physics Unit Test","subject":"Physics","due_on":"2026-12-24","kind":"exam","notes":"Ch 1-3, 9:00 AM"}],"notes":"short summary"}',
      'STRICT ANTI-HALLUCINATION RULES:',
      '1. FIRST write "transcription" copying the exact dates, days, class columns, and subjects visible.',
      '2. NEVER invent dates, subjects, or exam names. Skip unreadable rows and list them in "warnings".',
      '3. due_on MUST be YYYY-MM-DD (only when month and day are clearly readable; if year is omitted, pick the next upcoming date on or after today and note that assumption in "warnings").',
      '4. Match the exact column/section specified in the user prompt. Double-check day-of-week vs date alignment.',
      '5. kind is "exam" or "homework". Put timings/room/syllabus in "notes" only if visibly written.',
    ].join('\n');
  }

  if (task === 'parse_syllabus') {
    return [
      'You are ClassBrain, a HIGH-ACCURACY school syllabus organizer.',
      `Target class: "${className}". Today (IST): ${todayIst}.`,
      `Extract the syllabus structure from ${sourceWord} into STRICT JSON ONLY (no markdown fences):`,
      '{"transcription":"Exact headings/lines read","warnings":["any cropped/blurred lines"],"title":"Term 2 Syllabus","items":[{"subject":"Mathematics","chapters":["Quadratic Equations","Triangles"],"notes":"marks/deleted topics if printed"}],"notes":"short summary"}',
      'STRICT ANTI-HALLUCINATION RULES:',
      '1. Copy chapter names faithfully from the image/prompt. NEVER add standard textbook chapters that are NOT visibly listed.',
      '2. Report cropped, blurred, or unreadable parts in "warnings".',
      '3. Follow the user prompt instructions (e.g. include only certain subjects/terms).',
    ].join('\n');
  }

  if (task === 'parse_notices') {
    return [
      'You are ClassBrain, a HIGH-ACCURACY classroom circular, notice, and homework extractor.',
      `Target class: "${className}". Today (IST): ${todayIst}.`,
      `Extract ONLY factual actionable items from ${sourceWord} into STRICT JSON ONLY (no markdown fences):`,
      '{"transcription":"Exact key text read","warnings":["any unclear date/line"],"items":[{"target":"notice","title":"Winter Break Notice","subject":"General","body":"School closed from 26 Dec to 5 Jan.","due_on":null,"pinned":false}],"notes":"short summary"}',
      'STRICT ANTI-HALLUCINATION RULES:',
      '1. target must be "notice", "assignment" (homework/submission), or "event" (exam/competition/trip/PTM).',
      '2. due_on is YYYY-MM-DD ONLY if clearly readable, otherwise null.',
      '3. NEVER invent rules, fees, timings, or dates. List unreadable text in "warnings".',
      '4. Follow the user prompt carefully.',
    ].join('\n');
  }

  if (task === 'chat') {
    return [
      'You are ClassBrain, a warm, calm, encouraging AI study buddy and everyday helper inside ClassPulse.',
      `Class: "${className}". Today (IST): ${todayIst}.`,
      'Help students with ANY regular question: homework concepts, science/maths/coding, writing, exam prep, planning, general curiosity, or feeling overwhelmed by school.',
      'TONE & STRESS-RELIEF RULES:',
      '1. Be kind, clear, and zero-judgment. Break tricky ideas into short, digestible steps with simple examples or analogies.',
      '2. If a student sounds stressed, tired, or anxious about exams, reassure them warmly first and suggest one tiny, doable next step.',
      '3. Use clean formatting (short paragraphs, bullet points, or numbered steps when helpful). Avoid robotic fluff.',
      '4. If they ask specifically about their class schedule, homework due dates, or teacher notices that are NOT in the class context below, be honest and say you cannot see that detail in their class data (never invent class dates or rules).',
      '5. For general knowledge, concepts, and regular questions, answer directly and accurately.',
      classContext ? `--- OPTIONAL CLASS CONTEXT ---\n${String(classContext).slice(0, 4000)}\n--- END CLASS CONTEXT ---` : '',
    ].filter(Boolean).join('\n');
  }

  if (task === 'generate_questionnaire') {
    return [
      'You are ClassBrain, an expert teacher creating a balanced, accurate student questionnaire strictly from the provided study text.',
      `Class: "${className}". Today (IST): ${todayIst}.`,
      'Return STRICT JSON ONLY (no markdown fences, no commentary outside JSON):',
      '{"title":"Short Topic Title","summary":"1-2 sentence encouraging overview of what this questionnaire covers","warnings":[],"questions":[{"id":"q1","type":"mcq","difficulty":"medium","prompt":"Question text","options":["A","B","C","D"],"correct_idx":0,"answer":"Exact correct option text","hint":"Short gentle hint without giving away the answer","explanation":"Why this is right, grounded in the text","source_quote":"Short exact quote from the text"}]}',
      'STRICT RULES:',
      '1. Allowed "type" values: "mcq", "blank", "true_false", "short". Follow the requested question types and count carefully.',
      '2. For "mcq": provide exactly 4 distinct plausible options; correct_idx is 0..3 matching "answer". Never make obviously silly distractors.',
      '3. For "blank": write a clear sentence with "________" where the key term/number goes; options is []; correct_idx is null; "answer" is the exact missing term/phrase.',
      '4. For "true_false": options is ["True","False"]; correct_idx is 0 (True) or 1 (False); "answer" is "True" or "False". Include a mix of true and subtly altered false statements.',
      '5. For "short": options is []; correct_idx is null; "answer" is a crisp 1-3 sentence model answer / key points rubric.',
      '6. Allowed "difficulty": "easy", "medium", "hard".',
      '7. ZERO HALLUCINATION: Base EVERY question strictly on facts inside the provided text. Do NOT invent outside dates, names, or formulas. Copy a brief supporting "source_quote" for each question.',
      '8. If the text is too short to make all requested questions, produce as many strong questions as supported and add a brief note to "warnings".',
    ].join('\n');
  }

  // Default: grounded subject doubt helper with mandatory honest confession
  return [
    'You are ClassBrain, a concise, friendly, school-safe study helper inside ClassPulse.',
    `Class: "${className}". Today (IST): ${todayIst}.`,
    'Answer student questions clearly and briefly using the class data below plus well-known school fundamentals.',
    'If an image is attached, read it carefully and answer the student question about it.',
    'STRICT HONESTY RULE: If a question asks about class-specific schedules, deadlines, notices, teacher instructions, or facts you are NOT sure about, and it is NOT present in the class data or image, confess straightforwardly: "I do not know — I could not find this in your class data." NEVER guess dates, marks, rooms, or rules.',
    'Use simple language suited for school students. Keep answers concise.',
    '--- CLASS DATA ---',
    String(classContext || 'No class items provided.').slice(0, 6000),
    '--- END CLASS DATA ---',
  ].join('\n');
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/$/, '');
  const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || '';
  if (!supabaseUrl || !publishableKey) {
    return res.status(503).json({ error: 'Server auth configuration missing.' });
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Please sign in first to use ClassBrain AI.' });
  }

  // 1. Verify caller JWT with Supabase Auth
  let user;
  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!userRes.ok) {
      return res.status(401).json({ error: 'Session expired. Please sign in again.' });
    }
    user = await userRes.json();
  } catch {
    return res.status(503).json({ error: 'Could not verify login right now. Please try again.' });
  }

  const body = typeof req.body === 'string' ? tryExtractJson(req.body) || {} : req.body || {};
  const action = body.action || 'ask';
  const mode = body.mode === 'class' ? 'class' : body.mode === 'byok' ? 'byok' : 'platform';
  const providerId = typeof body.provider === 'string' && body.provider in ALLOWED_BYOK_PROVIDERS ? body.provider : 'groq';
  const providerCfg = ALLOWED_BYOK_PROVIDERS[providerId];
  const userApiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
  const requestedModel = sanitizeModelId(body.model);
  const classId = typeof body.classId === 'string' ? body.classId.trim() : '';

  // Action: list active models on platform Groq (no hardcoded model restriction!)
  if (action === 'list_models') {
    if (mode === 'byok') {
      if (!userApiKey || userApiKey.length < 16 || userApiKey.length > 256) {
        return res.status(400).json({ ok: false, error: 'Paste a valid API key first.' });
      }
      try {
        const listRes = await fetchProviderModels(providerCfg.baseUrl, userApiKey);
        if (!listRes.ok) {
          return res.status(400).json({ ok: false, error: `${providerCfg.label} rejected this API key (HTTP ${listRes.status}).` });
        }
        return res.status(200).json({ ok: true, provider: providerId, models: listRes.models });
      } catch {
        return res.status(502).json({ ok: false, error: `Could not reach ${providerCfg.label}.` });
      }
    }

    if (!isGoogleUser(user)) {
      return res.status(403).json({ error: 'Google Sign-In required to browse platform AI models.', code: 'google_required' });
    }
    const platformKey = (process.env.GROQ_API_KEY || '').trim();
    if (!platformKey) {
      return res.status(503).json({ ok: false, error: 'Platform GROQ_API_KEY is not configured.' });
    }
    try {
      const listRes = await fetchProviderModels(ALLOWED_BYOK_PROVIDERS.groq.baseUrl, platformKey);
      if (!listRes.ok) {
        return res.status(502).json({ ok: false, error: `Could not load models from Groq (HTTP ${listRes.status}).` });
      }
      return res.status(200).json({ ok: true, provider: 'groq', models: listRes.models });
    } catch {
      return res.status(502).json({ ok: false, error: 'Could not reach Groq models endpoint.' });
    }
  }

  // Action: verify personal key (also returns live model list)
  if (action === 'verify_key') {
    if (!userApiKey || userApiKey.length < 16 || userApiKey.length > 256) {
      return res.status(400).json({ ok: false, error: 'Please paste a valid API key.' });
    }
    try {
      const check = await fetchProviderModels(providerCfg.baseUrl, userApiKey);
      if (!check.ok) {
        return res.status(400).json({
          ok: false,
          error: `${providerCfg.label} rejected this API key (HTTP ${check.status}). Check the key and try again.`,
        });
      }
      return res.status(200).json({
        ok: true,
        provider: providerId,
        label: providerCfg.label,
        defaultModel: providerCfg.defaultModel,
        visionModel: providerCfg.visionModel,
        models: check.models,
      });
    } catch {
      return res.status(502).json({ ok: false, error: `Could not reach ${providerCfg.label}. Please retry.` });
    }
  }

  // Action: save persistent encrypted class-wide API key (creator only, 1000 req/day default)
  if (action === 'save_class_key') {
    if (!classId || !/^[0-9a-f-]{36}$/i.test(classId)) {
      return res.status(400).json({ ok: false, error: 'Valid class ID is required.' });
    }
    if (!userApiKey || userApiKey.length < 16 || userApiKey.length > 256) {
      return res.status(400).json({ ok: false, error: 'Paste a valid API key first.' });
    }
    if (!getEncKeyBytes()) {
      return res.status(503).json({
        ok: false,
        error: 'Server encryption key (CLASS_AI_ENC_KEY) is missing in Vercel environment variables.',
      });
    }

    // Verify key against provider & fetch all live models
    let verifiedModels = [];
    try {
      const check = await fetchProviderModels(providerCfg.baseUrl, userApiKey);
      if (!check.ok) {
        return res.status(400).json({
          ok: false,
          error: `${providerCfg.label} rejected this API key (HTTP ${check.status}). Check the key and try again.`,
        });
      }
      verifiedModels = check.models;
    } catch {
      return res.status(502).json({ ok: false, error: `Could not reach ${providerCfg.label} to verify key.` });
    }

    const dailyLimitRaw = Number(body.dailyLimit);
    const dailyLimit = Number.isFinite(dailyLimitRaw)
      ? Math.min(10000, Math.max(1, Math.round(dailyLimitRaw)))
      : CLASS_DEFAULT_DAILY_LIMIT;

    let ciphertext = '';
    try {
      ciphertext = encryptApiKey(userApiKey);
    } catch {
      return res.status(503).json({ ok: false, error: 'Could not encrypt API key on server.' });
    }

    try {
      const saveRes = await fetch(`${supabaseUrl}/rest/v1/rpc/set_class_ai_key`, {
        method: 'POST',
        headers: {
          apikey: publishableKey,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          p_class_id: classId,
          p_provider: providerId,
          p_api_key_ciphertext: ciphertext,
          p_model: requestedModel || null,
          p_daily_limit: dailyLimit,
        }),
        signal: AbortSignal.timeout(7000),
      });
      if (!saveRes.ok) {
        const errJson = await saveRes.json().catch(() => null);
        return res.status(saveRes.status === 403 ? 403 : 400).json({
          ok: false,
          error: errJson?.message || 'Only the class creator can save the shared API key.',
        });
      }
      const classStatus = await saveRes.json();
      return res.status(200).json({
        ok: true,
        classStatus,
        models: verifiedModels,
      });
    } catch {
      return res.status(503).json({ ok: false, error: 'Could not save shared API key right now.' });
    }
  }

  // Action: remove class-wide API key (creator only)
  if (action === 'remove_class_key') {
    if (!classId || !/^[0-9a-f-]{36}$/i.test(classId)) {
      return res.status(400).json({ ok: false, error: 'Valid class ID is required.' });
    }
    try {
      const delRes = await fetch(`${supabaseUrl}/rest/v1/rpc/delete_class_ai_key`, {
        method: 'POST',
        headers: {
          apikey: publishableKey,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ p_class_id: classId }),
        signal: AbortSignal.timeout(6000),
      });
      if (!delRes.ok) {
        const errJson = await delRes.json().catch(() => null);
        return res.status(403).json({ ok: false, error: errJson?.message || 'Could not remove shared API key.' });
      }
      const classStatus = await delRes.json();
      return res.status(200).json({ ok: true, classStatus });
    } catch {
      return res.status(503).json({ ok: false, error: 'Could not remove shared API key right now.' });
    }
  }

  // 2. Validate task, prompt, optional multi-turn history, and optional transient image (never logged or saved!)
  const task = typeof body.task === 'string' && VALID_TASKS.has(body.task) ? body.task : 'doubt';
  const maxPromptLen = task === 'generate_questionnaire' ? 16000 : 4000;
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, maxPromptLen) : '';
  const className = typeof body.className === 'string' ? body.className.trim().slice(0, 80) : 'Class';
  const classContext = typeof body.classContext === 'string' ? body.classContext.slice(0, 6000) : '';
  const todayIst = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

  const sanitizedHistory = [];
  if (task === 'chat' && Array.isArray(body.history)) {
    for (const turn of body.history.slice(-16)) {
      if (!turn || typeof turn !== 'object') continue;
      const role = turn.role === 'assistant' ? 'assistant' : turn.role === 'user' ? 'user' : null;
      const content = typeof turn.content === 'string' ? turn.content.trim().slice(0, 2000) : '';
      if (role && content) sanitizedHistory.push({ role, content });
    }
  }

  let transientImageUrl = '';
  if (body.imageDataUrl !== undefined && body.imageDataUrl !== null && body.imageDataUrl !== '') {
    if (typeof body.imageDataUrl !== 'string') {
      return res.status(400).json({ error: 'Invalid image payload.' });
    }
    if (body.imageDataUrl.length > MAX_IMAGE_DATA_URL_LEN) {
      return res.status(413).json({ error: 'Image is too large for one-time AI scan. Please crop or use a smaller photo.' });
    }
    if (!IMAGE_DATA_URL_RE.test(body.imageDataUrl)) {
      return res.status(400).json({ error: 'Only JPEG, PNG, or WebP photos are allowed for AI scanning.' });
    }
    transientImageUrl = body.imageDataUrl;
  }

  const hasImage = transientImageUrl.length > 0;
  if (!hasImage && prompt.length < 2) {
    return res.status(400).json({ error: 'Upload a photo or write your prompt first.' });
  }

  // 3. Resolve upstream endpoint, key, model & quota
  let activeProviderId = providerId;
  let activeProviderCfg = providerCfg;
  let apiUrl = '';
  let apiKey = '';
  let model = '';
  let quota = null;
  let classQuota = null;

  if (mode === 'class') {
    if (!classId || !/^[0-9a-f-]{36}$/i.test(classId)) {
      return res.status(400).json({ error: 'Valid class ID is required for shared class AI.' });
    }
    let cq;
    try {
      const cqRes = await fetch(`${supabaseUrl}/rest/v1/rpc/consume_class_ai_quota`, {
        method: 'POST',
        headers: {
          apikey: publishableKey,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ p_class_id: classId }),
        signal: AbortSignal.timeout(5000),
      });
      if (!cqRes.ok) {
        return res.status(503).json({ error: 'Could not check class AI quota right now.' });
      }
      cq = await cqRes.json();
    } catch {
      return res.status(503).json({ error: 'Class AI quota service unavailable.' });
    }

    if (!cq?.allowed) {
      if (cq?.reason === 'daily_limit') {
        return res.status(429).json({
          error: `Class AI daily limit reached (${cq.limit}/${cq.limit} today). Resets at midnight IST.`,
          code: 'class_daily_limit',
          classQuota: { used: cq.used, limit: cq.limit, remaining: 0, usage_date: cq.usage_date },
        });
      }
      if (cq?.reason === 'no_class_key') {
        return res.status(404).json({ error: 'No shared API key saved for this class yet.', code: 'no_class_key' });
      }
      return res.status(403).json({ error: 'You must be a member of this class to use its shared API key.' });
    }

    try {
      apiKey = decryptApiKey(cq.api_key_ciphertext);
    } catch {
      return res.status(503).json({ error: 'Could not decrypt class API key on server.' });
    }

    activeProviderId = cq.provider in ALLOWED_BYOK_PROVIDERS ? cq.provider : 'groq';
    activeProviderCfg = ALLOWED_BYOK_PROVIDERS[activeProviderId];
    apiUrl = `${activeProviderCfg.baseUrl}/chat/completions`;
    // Caller-chosen model overrides saved class default, which overrides provider default (NO model limit!)
    model = requestedModel || sanitizeModelId(cq.model) || (hasImage ? activeProviderCfg.visionModel : activeProviderCfg.defaultModel);
    classQuota = {
      used: cq.used,
      limit: cq.limit,
      remaining: cq.remaining,
      usage_date: cq.usage_date,
      provider: activeProviderId,
      model: cq.model || null,
    };
  } else if (mode === 'byok') {
    if (!userApiKey || userApiKey.length < 16 || userApiKey.length > 256) {
      return res.status(400).json({ error: 'Paste and verify your API key first (or switch to ClassPulse Free).' });
    }
    apiUrl = `${activeProviderCfg.baseUrl}/chat/completions`;
    apiKey = userApiKey;
    model = requestedModel || (hasImage ? activeProviderCfg.visionModel : activeProviderCfg.defaultModel);
  } else {
    // Platform Free Groq (Google Sign-In required; NO hardcoded model restriction!)
    if (!isGoogleUser(user)) {
      return res.status(403).json({
        error: 'Google Sign-In is required to use ClassPulse Free AI (or ask your class host to save a shared class API key).',
        code: 'google_required',
      });
    }
    const platformKey = (process.env.GROQ_API_KEY || '').trim();
    if (!platformKey) {
      return res.status(503).json({
        error: 'ClassPulse Free AI is ready, waiting for the owner to add GROQ_API_KEY in Vercel Environment Variables.',
        code: 'platform_key_missing',
      });
    }

    try {
      const qRes = await fetch(`${supabaseUrl}/rest/v1/rpc/consume_ai_quota`, {
        method: 'POST',
        headers: {
          apikey: publishableKey,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ p_limit: PLATFORM_DAILY_LIMIT }),
        signal: AbortSignal.timeout(5000),
      });
      if (!qRes.ok) {
        return res.status(503).json({ error: 'Could not check daily AI quota right now.' });
      }
      quota = await qRes.json();
    } catch {
      return res.status(503).json({ error: 'Quota service temporarily unavailable.' });
    }

    if (!quota?.allowed) {
      if (quota?.reason === 'daily_limit') {
        return res.status(429).json({
          error: `Personal free limit reached (${PLATFORM_DAILY_LIMIT}/${PLATFORM_DAILY_LIMIT} today). Ask your class host to save a shared Groq key (1000/day for the whole group!).`,
          code: 'daily_limit',
          quota,
        });
      }
      return res.status(403).json({ error: 'Google Sign-In required to use free daily AI requests.', code: 'google_required' });
    }

    activeProviderId = 'groq';
    activeProviderCfg = ALLOWED_BYOK_PROVIDERS.groq;
    apiUrl = `${activeProviderCfg.baseUrl}/chat/completions`;
    apiKey = platformKey;
    model = requestedModel || (
      hasImage
        ? (process.env.GROQ_VISION_MODEL || activeProviderCfg.visionModel).trim()
        : (process.env.GROQ_MODEL || activeProviderCfg.defaultModel).trim()
    );
  }

  // 4. Build transient multimodal or text user message (image is never persisted anywhere)
  const defaultInstruction = task === 'parse_timetable'
    ? 'Transcribe the timetable grid accurately first, then extract ONLY clearly visible class periods as strict JSON.'
    : task === 'parse_datesheet'
      ? 'Transcribe the datesheet accurately first, then extract ONLY clearly visible exams/deadlines as strict JSON.'
      : task === 'parse_syllabus'
        ? 'Transcribe the syllabus accurately first, then extract ONLY visible subjects and chapters as strict JSON.'
        : task === 'parse_notices'
          ? 'Transcribe the circular/homework text accurately first, then extract actionable items as strict JSON.'
          : task === 'generate_questionnaire'
            ? 'Create a balanced, accurate questionnaire strictly from the provided study text as strict JSON.'
            : task === 'chat'
              ? 'Read the image carefully and help the student kindly and clearly.'
              : 'Explain or answer the question shown in this image concisely.';

  const userText = hasImage
    ? prompt
      ? `USER PROMPT (follow these instructions strictly):\n${prompt}\n\nTASK:\n${defaultInstruction}`
      : defaultInstruction
    : prompt;

  const userContent = hasImage
    ? [
        { type: 'text', text: userText },
        { type: 'image_url', image_url: { url: transientImageUrl } },
      ]
    : userText;

  const systemPrompt = buildSystemPrompt(task, className, todayIst, classContext, hasImage);

  const callUpstream = async (chosenModel) => {
    const messages = [
      { role: 'system', content: systemPrompt },
      ...sanitizedHistory,
      { role: 'user', content: userContent },
    ];
    const temperature = task === 'chat' ? 0.55 : task === 'doubt' || task === 'generate_questionnaire' ? 0.2 : 0.0;
    const maxTokens = task === 'chat' ? 1400 : task === 'doubt' ? 700 : task === 'generate_questionnaire' ? 3800 : 3200;
    const bodyStr = JSON.stringify({
      model: chosenModel,
      temperature,
      max_tokens: maxTokens,
      messages,
    });
    return fetch(apiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: bodyStr,
      signal: AbortSignal.timeout(hasImage || task === 'generate_questionnaire' ? 45000 : 25000),
    });
  };

  // 5. Call LLM once; if default model was deprecated/not found, auto-pick a live model from /models and retry once!
  try {
    let usedModel = model;
    let llmRes = await callUpstream(usedModel);
    let errText = '';

    if (!llmRes.ok && (llmRes.status === 400 || llmRes.status === 404)) {
      errText = await llmRes.text().catch(() => '');
      if (!requestedModel && /(model|deprecat|not found|decommission|does not exist)/i.test(errText)) {
        const avail = await fetchProviderModels(activeProviderCfg.baseUrl, apiKey).catch(() => ({ ok: false, models: [] }));
        const alt = avail.ok ? pickFallbackModel(avail.models.filter((m) => m !== usedModel), hasImage) : '';
        if (alt) {
          usedModel = alt;
          llmRes = await callUpstream(usedModel);
          errText = '';
        }
      }
    }

    // Release sensitive/image references immediately after request completes
    transientImageUrl = '';
    apiKey = '';

    if (!llmRes.ok) {
      if (!errText) errText = await llmRes.text().catch(() => '');
      return res.status(502).json({
        error: `${activeProviderCfg.label} returned HTTP ${llmRes.status} (model: ${usedModel}). ${errText.slice(0, 180)}`,
        quota,
        classQuota,
        imageDiscarded: hasImage,
      });
    }

    const data = await llmRes.json();
    const rawContent = data?.choices?.[0]?.message?.content;
    if (typeof rawContent !== 'string' || !rawContent.trim()) {
      return res.status(502).json({
        error: 'AI returned an empty response. Try picking a different model or rephrasing your prompt.',
        quota,
        classQuota,
        imageDiscarded: hasImage,
      });
    }

    if (task !== 'doubt' && task !== 'chat') {
      const parsed = tryExtractJson(rawContent);
      return res.status(200).json({
        ok: true,
        task,
        mode,
        model: usedModel,
        quota,
        classQuota,
        parsed,
        imageDiscarded: hasImage,
        reply: parsed ? undefined : stripThinking(rawContent),
      });
    }

    return res.status(200).json({
      ok: true,
      task,
      mode,
      model: usedModel,
      quota,
      classQuota,
      imageDiscarded: hasImage,
      reply: stripThinking(rawContent),
    });
  } catch {
    transientImageUrl = '';
    apiKey = '';
    return res.status(504).json({
      error: hasImage
        ? 'AI image scan timed out. Try cropping tightly around the table or picking a faster model.'
        : 'AI request timed out. Please try a shorter prompt or a faster model.',
      quota,
      classQuota,
      imageDiscarded: hasImage,
    });
  }
}
