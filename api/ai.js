// ClassPulse /api/ai — Vercel Serverless Function
// Optional ClassBrain AI Helper powered by:
//   1) Platform Groq API (server-side GROQ_API_KEY env var, strict 20 req/day/Google account via Supabase RPC)
//   2) Host BYOK (Bring Your Own Verified Key: Groq, OpenAI, or Gemini — strict hostname allowlist, never persisted)
// Requires verified Google Sign-In via Supabase Auth JWT. Never fabricates data when unsure.

const ALLOWED_BYOK_PROVIDERS = {
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    label: 'Groq',
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    label: 'OpenAI',
  },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.0-flash',
    label: 'Gemini',
  },
};

const DAILY_LIMIT = 20;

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

function buildSystemPrompt(task, className, todayIst, classContext) {
  if (task === 'parse_timetable') {
    return [
      'You are ClassBrain, a helpful classroom timetable parser for students.',
      `Target class: "${className}". Today (IST): ${todayIst}.`,
      'Extract periods from the user text into STRICT JSON ONLY (no markdown fences, no commentary):',
      '{"periods":[{"weekday":1,"slot":1,"subject":"Maths","start_time":"08:00","end_time":"08:45","room":""}],"notes":"short note or warning"}',
      'weekday: 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat. slot starts at 1. Use 24h HH:MM times or null if not given.',
      'If the text is unclear or does not contain a timetable, return {"periods":[],"notes":"I could not find clear timetable periods in that text."}. NEVER invent subjects or times.',
    ].join('\n');
  }

  if (task === 'parse_datesheet') {
    return [
      'You are ClassBrain, a helpful exam datesheet parser for students.',
      `Target class: "${className}". Today (IST): ${todayIst}.`,
      'Extract exams/deadlines relevant to this class into STRICT JSON ONLY (no markdown fences, no commentary):',
      '{"exams":[{"title":"Physics Unit Test","subject":"Physics","due_on":"2026-12-24","kind":"exam","notes":""}],"notes":"short note"}',
      'due_on MUST be YYYY-MM-DD (if year omitted, assume the next upcoming date from today). kind is "exam" or "homework".',
      'If you cannot read clear dates/subjects, return {"exams":[],"notes":"I could not find clear exam dates for your class in that text."}. NEVER invent dates.',
    ].join('\n');
  }

  // Default: grounded subject doubt helper with mandatory honest confession
  return [
    'You are ClassBrain, a concise, friendly, school-safe study helper inside ClassPulse.',
    `Class: "${className}". Today (IST): ${todayIst}.`,
    'Answer student questions clearly and briefly using the class data below plus well-known school fundamentals.',
    'STRICT HONESTY RULE: If a question asks about class-specific schedules, deadlines, notices, teacher instructions, or facts you are NOT sure about, and it is NOT present in the class data below, confess straightforwardly: "I do not know — I could not find this in your class data." NEVER guess dates, marks, rooms, or rules.',
    'Use simple language suited for school students. Keep answers short (under 140 words unless steps are needed).',
    '--- CLASS DATA ---',
    String(classContext || 'No class items provided.').slice(0, 6000),
    '--- END CLASS DATA ---',
  ].join('\n');
}

function tryExtractJson(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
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
    return res.status(401).json({ error: 'Please sign in with Google to use ClassBrain AI.' });
  }

  // 1. Verify caller JWT with Supabase Auth & require Google Login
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
      return res.status(401).json({ error: 'Session expired. Please sign in with Google again.' });
    }
    user = await userRes.json();
  } catch {
    return res.status(503).json({ error: 'Could not verify login right now. Please try again.' });
  }

  if (!isGoogleUser(user)) {
    return res.status(403).json({
      error: 'Google Sign-In is required to use ClassBrain AI (protects the free daily quota).',
      code: 'google_required',
    });
  }

  const body = typeof req.body === 'string' ? tryExtractJson(req.body) || {} : req.body || {};
  const action = body.action || 'ask';
  const mode = body.mode === 'byok' ? 'byok' : 'platform';
  const providerId = typeof body.provider === 'string' && body.provider in ALLOWED_BYOK_PROVIDERS ? body.provider : 'groq';
  const providerCfg = ALLOWED_BYOK_PROVIDERS[providerId];
  const userApiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
  const requestedModel = typeof body.model === 'string' && /^[a-zA-Z0-9._:/-]{2,80}$/.test(body.model.trim())
    ? body.model.trim()
    : '';

  // Optional key-verification action for Host BYOK
  if (action === 'verify_key') {
    if (!userApiKey || userApiKey.length < 16 || userApiKey.length > 256) {
      return res.status(400).json({ ok: false, error: 'Please paste a valid API key.' });
    }
    try {
      const checkRes = await fetch(`${providerCfg.baseUrl}/models`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${userApiKey}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!checkRes.ok) {
        return res.status(400).json({
          ok: false,
          error: `${providerCfg.label} rejected this API key (HTTP ${checkRes.status}). Check the key and try again.`,
        });
      }
      return res.status(200).json({
        ok: true,
        provider: providerId,
        label: providerCfg.label,
        defaultModel: providerCfg.defaultModel,
      });
    } catch {
      return res.status(502).json({ ok: false, error: `Could not reach ${providerCfg.label}. Please retry.` });
    }
  }

  // 2. Validate prompt & task
  const task = body.task === 'parse_timetable' || body.task === 'parse_datesheet' ? body.task : 'doubt';
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 4000) : '';
  const className = typeof body.className === 'string' ? body.className.trim().slice(0, 80) : 'Class';
  const classContext = typeof body.classContext === 'string' ? body.classContext.slice(0, 6000) : '';
  const todayIst = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

  if (prompt.length < 2) {
    return res.status(400).json({ error: 'Please type a question or paste your timetable/datesheet.' });
  }

  // 3. Resolve upstream endpoint & key (Platform Groq w/ 20/day quota OR Host BYOK)
  let apiUrl = '';
  let apiKey = '';
  let model = '';
  let quota = null;

  if (mode === 'byok') {
    if (!userApiKey || userApiKey.length < 16 || userApiKey.length > 256) {
      return res.status(400).json({ error: 'Paste and verify your API key first (or switch to ClassPulse Free).' });
    }
    apiUrl = `${providerCfg.baseUrl}/chat/completions`;
    apiKey = userApiKey;
    model = requestedModel || providerCfg.defaultModel;
  } else {
    const platformKey = (process.env.GROQ_API_KEY || '').trim();
    if (!platformKey) {
      return res.status(503).json({
        error: 'ClassPulse Free AI is ready, waiting for the owner to add GROQ_API_KEY in Vercel Environment Variables. Hosts can use their own verified API key right now.',
        code: 'platform_key_missing',
      });
    }

    // Consume 1 of 20 daily requests atomically via Supabase RPC
    try {
      const qRes = await fetch(`${supabaseUrl}/rest/v1/rpc/consume_ai_quota`, {
        method: 'POST',
        headers: {
          apikey: publishableKey,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ p_limit: DAILY_LIMIT }),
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
          error: `Daily limit reached (${DAILY_LIMIT}/${DAILY_LIMIT} today). Resets at midnight IST — or your class host can use a verified API key.`,
          code: 'daily_limit',
          quota,
        });
      }
      return res.status(403).json({ error: 'Google Sign-In required to use free daily AI requests.', code: 'google_required' });
    }

    apiUrl = `${ALLOWED_BYOK_PROVIDERS.groq.baseUrl}/chat/completions`;
    apiKey = platformKey;
    model = (process.env.GROQ_MODEL || ALLOWED_BYOK_PROVIDERS.groq.defaultModel).trim();
  }

  // 4. Call LLM upstream
  try {
    const llmRes = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: task === 'doubt' ? 0.2 : 0.0,
        max_tokens: task === 'doubt' ? 450 : 1200,
        messages: [
          { role: 'system', content: buildSystemPrompt(task, className, todayIst, classContext) },
          { role: 'user', content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(25000),
    });

    if (!llmRes.ok) {
      const errText = await llmRes.text().catch(() => '');
      return res.status(502).json({
        error: `AI provider returned HTTP ${llmRes.status}. ${errText.slice(0, 140)}`,
        quota,
      });
    }

    const data = await llmRes.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      return res.status(502).json({ error: 'AI returned an empty response. Please try again.', quota });
    }

    if (task === 'parse_timetable' || task === 'parse_datesheet') {
      const parsed = tryExtractJson(content);
      return res.status(200).json({
        ok: true,
        task,
        mode,
        model,
        quota,
        parsed,
        reply: parsed ? undefined : content.trim(),
      });
    }

    return res.status(200).json({
      ok: true,
      task,
      mode,
      model,
      quota,
      reply: content.trim(),
    });
  } catch {
    return res.status(504).json({ error: 'AI request timed out. Please try a shorter prompt.', quota });
  }
}
