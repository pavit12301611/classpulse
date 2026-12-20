import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error ESM serverless JS handlers without .d.ts
import aiHandler from '../api/ai.js';
// @ts-expect-error ESM serverless JS handlers without .d.ts
import healthzHandler from '../api/healthz.js';

function createMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: unknown = null;
  return {
    setHeader: (k: string, v: string) => {
      headers[k.toLowerCase()] = v;
    },
    status: (code: number) => {
      statusCode = code;
      return {
        json: (payload: unknown) => {
          body = payload;
        },
      };
    },
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body as Record<string, unknown>;
    },
    get headers() {
      return headers;
    },
  };
}

describe('/api/healthz serverless handler', () => {
  const origEnv = { ...process.env };
  beforeEach(() => {
    process.env = { ...origEnv };
    vi.restoreAllMocks();
  });
  afterEach(() => {
    process.env = origEnv;
    vi.unstubAllGlobals();
  });

  it('rejects POST with 405', async () => {
    const res = createMockRes();
    await healthzHandler({ method: 'POST' }, res);
    expect(res.statusCode).toBe(405);
    expect(res.body.ok).toBe(false);
  });

  it('returns 503 cfg when Supabase env is missing', async () => {
    delete process.env.VITE_SUPABASE_URL;
    delete process.env.SUPABASE_URL;
    delete process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.SUPABASE_PUBLISHABLE_KEY;
    const res = createMockRes();
    await healthzHandler({ method: 'GET' }, res);
    expect(res.statusCode).toBe(503);
    expect(res.body.err).toBe('cfg');
  });

  it('returns 503 db when upstream fails', async () => {
    process.env.VITE_SUPABASE_URL = 'https://example.supabase.co';
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'pub_key';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    const res = createMockRes();
    await healthzHandler({ method: 'GET' }, res);
    expect(res.statusCode).toBe(503);
    expect(res.body.err).toBe('db');
  });

  it('returns 503 net when upstream returns malformed JSON', async () => {
    process.env.VITE_SUPABASE_URL = 'https://example.supabase.co';
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'pub_key';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: () => Promise.reject(new SyntaxError('bad json')) }),
    );
    const res = createMockRes();
    await healthzHandler({ method: 'GET' }, res);
    expect(res.statusCode).toBe(503);
    expect(res.body.err).toBe('net');
  });

  it('returns 200 ok with db_time and no-store header', async () => {
    process.env.VITE_SUPABASE_URL = 'https://example.supabase.co';
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'pub_key';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve('2026-12-19T19:00:00Z') }),
    );
    const res = createMockRes();
    await healthzHandler({ method: 'GET' }, res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ ok: true, db_time: '2026-12-19T19:00:00Z' });
    expect(res.headers['cache-control']).toBe('no-store');
  });
});

describe('/api/ai serverless handler', () => {
  const origEnv = { ...process.env };
  const googleUser = {
    id: 'u-google',
    app_metadata: { provider: 'google', providers: ['google'] },
    identities: [{ provider: 'google' }],
  };
  const emailUser = {
    id: 'u-email',
    app_metadata: { provider: 'email', providers: ['email'] },
    identities: [{ provider: 'email' }],
  };

  beforeEach(() => {
    process.env = {
      ...origEnv,
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'pub_key',
    };
    delete process.env.GROQ_API_KEY;
    vi.restoreAllMocks();
  });
  afterEach(() => {
    process.env = origEnv;
    vi.unstubAllGlobals();
  });

  it('rejects GET with 405 and missing token with 401', async () => {
    const res1 = createMockRes();
    await aiHandler({ method: 'GET', headers: {} }, res1);
    expect(res1.statusCode).toBe(405);

    const res2 = createMockRes();
    await aiHandler({ method: 'POST', headers: {}, body: {} }, res2);
    expect(res2.statusCode).toBe(401);
  });

  it('blocks non-Google accounts with 403 google_required', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => emailUser }));
    const res = createMockRes();
    await aiHandler(
      { method: 'POST', headers: { authorization: 'Bearer tok' }, body: { task: 'doubt', prompt: 'Hi?' } },
      res,
    );
    expect(res.statusCode).toBe(403);
    expect(res.body.code).toBe('google_required');
  });

  it('returns honest 503 when platform GROQ_API_KEY is missing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => googleUser }));
    const res = createMockRes();
    await aiHandler(
      { method: 'POST', headers: { authorization: 'Bearer tok' }, body: { task: 'doubt', mode: 'platform', prompt: 'When is Physics lab?' } },
      res,
    );
    expect(res.statusCode).toBe(503);
    expect(res.body.code).toBe('platform_key_missing');
  });

  it('enforces 20/day limit returning 429 daily_limit', async () => {
    process.env.GROQ_API_KEY = 'gsk_test_key_1234567890';
    vi.stubGlobal(
      'fetch',
      vi.fn()
        .mockResolvedValueOnce({ ok: true, json: async () => googleUser })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ allowed: false, reason: 'daily_limit', used: 20, limit: 20, remaining: 0 }),
        }),
    );
    const res = createMockRes();
    await aiHandler(
      { method: 'POST', headers: { authorization: 'Bearer tok' }, body: { task: 'doubt', mode: 'platform', prompt: 'Test?' } },
      res,
    );
    expect(res.statusCode).toBe(429);
    expect(res.body.code).toBe('daily_limit');
  });

  it('passes class context + honest-confession prompt to Groq for doubts', async () => {
    process.env.GROQ_API_KEY = 'gsk_test_key_1234567890';
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => googleUser })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ allowed: true, used: 1, limit: 20, remaining: 19 }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ choices: [{ message: { content: 'Physics lab is on Mon 08:50.' } }] }),
      });
    vi.stubGlobal('fetch', fetchMock);
    const res = createMockRes();
    await aiHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer tok' },
        body: {
          task: 'doubt',
          mode: 'platform',
          className: '10-B',
          classContext: 'Mon 08:50-09:35: Physics Lab',
          prompt: 'When is Physics lab?',
        },
      },
      res,
    );
    expect(res.statusCode).toBe(200);
    expect(res.body.reply).toBe('Physics lab is on Mon 08:50.');
    const llmCall = fetchMock.mock.calls[2]!;
    expect(llmCall[0]).toBe('https://api.groq.com/openai/v1/chat/completions');
    const llmBody = JSON.parse(llmCall[1].body as string);
    expect(llmBody.messages[0].content).toContain('I do not know');
    expect(llmBody.messages[0].content).toContain('Physics Lab');
  });

  it('parses markdown-fenced timetable JSON cleanly', async () => {
    process.env.GROQ_API_KEY = 'gsk_test_key_1234567890';
    vi.stubGlobal(
      'fetch',
      vi.fn()
        .mockResolvedValueOnce({ ok: true, json: async () => googleUser })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ allowed: true, used: 2, limit: 20, remaining: 18 }) })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            choices: [
              {
                message: {
                  content: '```json\n{"periods":[{"weekday":1,"slot":1,"subject":"Maths","start_time":"08:00","end_time":"08:45","room":"12"}],"notes":"ok"}\n```',
                },
              },
            ],
          }),
        }),
    );
    const res = createMockRes();
    await aiHandler(
      { method: 'POST', headers: { authorization: 'Bearer tok' }, body: { task: 'parse_timetable', mode: 'platform', prompt: 'Mon 8-8:45 Maths Rm 12' } },
      res,
    );
    expect(res.statusCode).toBe(200);
    expect((res.body.parsed as { periods: Array<{ subject: string }> }).periods[0]?.subject).toBe('Maths');
  });

  it('verifies BYOK keys and prevents SSRF via strict provider allowlist', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => googleUser })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ data: [] }) });
    vi.stubGlobal('fetch', fetchMock);
    const res = createMockRes();
    await aiHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer tok' },
        body: {
          action: 'verify_key',
          provider: 'https://evil.example.com',
          apiKey: 'sk-valid-length-key-123456789',
        },
      },
      res,
    );
    expect(res.statusCode).toBe(200);
    expect(res.body.provider).toBe('groq');
    expect(fetchMock.mock.calls[1]![0]).toBe('https://api.groq.com/openai/v1/models');
  });

  it('rejects SVG, remote URLs (SSRF), and oversized payloads in imageDataUrl', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => ({ ok: true, json: async () => googleUser })));

    const resSvg = createMockRes();
    await aiHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer tok' },
        body: { task: 'parse_timetable', imageDataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' },
      },
      resSvg,
    );
    expect(resSvg.statusCode).toBe(400);

    const resUrl = createMockRes();
    await aiHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer tok' },
        body: { task: 'parse_timetable', imageDataUrl: 'https://evil.example.com/pic.jpg' },
      },
      resUrl,
    );
    expect(resUrl.statusCode).toBe(400);

    const resBig = createMockRes();
    await aiHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer tok' },
        body: {
          task: 'parse_timetable',
          imageDataUrl: `data:image/jpeg;base64,${'A'.repeat(3_200_050)}`,
        },
      },
      resBig,
    );
    expect(resBig.statusCode).toBe(413);
  });

  it('routes one-time timetable photo scan to Groq vision model and sets imageDiscarded: true', async () => {
    process.env.GROQ_API_KEY = 'gsk_test_key_1234567890';
    const tinyJpegUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => googleUser })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ allowed: true, used: 3, limit: 20, remaining: 17 }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: '{"periods":[{"weekday":1,"start_time":"08:00","end_time":"08:45","subject":"Science","teacher":"Mr. Rao","room":"Lab 1"}],"notes":"parsed"}',
              },
            },
          ],
        }),
      });
    vi.stubGlobal('fetch', fetchMock);
    const res = createMockRes();
    await aiHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer tok' },
        body: {
          task: 'parse_timetable',
          mode: 'platform',
          prompt: 'Only Class 10-A row',
          imageDataUrl: tinyJpegUrl,
        },
      },
      res,
    );
    expect(res.statusCode).toBe(200);
    expect(res.body.imageDiscarded).toBe(true);
    expect(res.body.model).toBe('qwen/qwen3.8-27b');
    expect(JSON.stringify(res.body)).not.toContain(tinyJpegUrl);
    const llmBody = JSON.parse(fetchMock.mock.calls[2]![1].body as string);
    expect(llmBody.model).toBe('qwen/qwen3.8-27b');
    expect(llmBody.messages[1].content[0].text).toContain('Only Class 10-A row');
    expect(llmBody.messages[1].content[1].image_url.url).toBe(tinyJpegUrl);
  });

  it('parses syllabus and notices JSON with BYOK custom model override', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => googleUser })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: '{"title":"Term 2 Syllabus","items":[{"subject":"Maths","chapters":["Triangles","Circles"],"notes":"20 marks"}],"notes":"ok"}',
              },
            },
          ],
        }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => googleUser })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: '{"items":[{"target":"assignment","title":"Ch 4 Worksheet","subject":"Physics","body":"Q1-Q5","due_on":"2026-12-22","pinned":false}],"notes":"ok"}',
              },
            },
          ],
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const resSyl = createMockRes();
    await aiHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer tok' },
        body: {
          task: 'parse_syllabus',
          mode: 'byok',
          provider: 'gemini',
          model: 'gemini-3.6-flash',
          apiKey: 'AIzaSyValidTestKey1234567890',
          prompt: 'Maths chapters only',
        },
      },
      resSyl,
    );
    expect(resSyl.statusCode).toBe(200);
    expect(resSyl.body.model).toBe('gemini-3.6-flash');
    expect((resSyl.body.parsed as { title: string }).title).toBe('Term 2 Syllabus');

    const resNot = createMockRes();
    await aiHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer tok' },
        body: {
          task: 'parse_notices',
          mode: 'byok',
          provider: 'openai',
          apiKey: 'sk-valid-length-key-123456789',
          prompt: 'Physics Ch 4 Worksheet due 22 Dec',
        },
      },
      resNot,
    );
    expect(resNot.statusCode).toBe(200);
    expect(resNot.body.model).toBe('gpt-6-luna');
    expect((resNot.body.parsed as { items: Array<{ target: string }> }).items[0]?.target).toBe('assignment');
  });
});
