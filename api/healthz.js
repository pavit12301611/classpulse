// ClassPulse /api/healthz — Vercel Serverless Function
// Calls the unauthenticated SECURITY DEFINER RPC ping() returning only DB now().
// Uses ONLY the public publishable key; never holds secrets. Response < 100 bytes.

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ ok: false });
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const publishableKey =
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !publishableKey) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({ ok: false, err: 'cfg' });
  }

  try {
    const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/ping`, {
      method: 'POST',
      headers: {
        apikey: publishableKey,
        'Content-Type': 'application/json',
      },
      body: '{}',
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(503).json({ ok: false, err: 'db' });
    }

    const dbTime = await response.json();
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).json({ ok: true, db_time: dbTime });
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({ ok: false, err: 'net' });
  }
}
