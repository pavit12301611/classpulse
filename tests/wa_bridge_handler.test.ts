import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error ESM JS serverless function without .d.ts
import handler from '../api/wa-bridge.js';

const CLASS_ID = '11111111-1111-4111-8111-111111111111';

function createMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: unknown = null;
  const res = {
    setHeader(k: string, v: string) {
      headers[k] = v;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return res;
    },
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    },
    get headers() {
      return headers;
    },
  };
  return res;
}

describe('/api/wa-bridge handler integration tests', () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env.VITE_SUPABASE_URL = 'https://example.supabase.co';
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'pub-test-key';
    process.env.WA_BRIDGE_URL = 'https://bridge.example.com';
    process.env.WA_BRIDGE_SECRET = 'super-secret-bridge-value-1234';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('rejects non-POST methods with 405', async () => {
    const res = createMockRes();
    await handler({ method: 'GET', headers: {}, body: {} }, res);
    expect(res.statusCode).toBe(405);
  });

  it('rejects invalid action and invalid UUID with 400', async () => {
    const res1 = createMockRes();
    await handler({ method: 'POST', headers: { authorization: 'Bearer tok' }, body: { action: 'nuke', classId: CLASS_ID } }, res1);
    expect(res1.statusCode).toBe(400);

    const res2 = createMockRes();
    await handler({ method: 'POST', headers: { authorization: 'Bearer tok' }, body: { action: 'status', classId: 'not-a-uuid' } }, res2);
    expect(res2.statusCode).toBe(400);
  });

  it('rejects missing bearer token with 401', async () => {
    const res = createMockRes();
    await handler({ method: 'POST', headers: {}, body: { action: 'status', classId: CLASS_ID } }, res);
    expect(res.statusCode).toBe(401);
  });

  it('rejects non-creator callers with 403', async () => {
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: 'user-student' }), { status: 200 });
      }
      if (String(url).includes('/rpc/get_class_join_code')) {
        return new Response(JSON.stringify({ message: 'Forbidden' }), { status: 403 });
      }
      return new Response('{}', { status: 500 });
    }) as typeof fetch;

    const res = createMockRes();
    await handler(
      { method: 'POST', headers: { authorization: 'Bearer student-jwt' }, body: { action: 'status', classId: CLASS_ID } },
      res,
    );
    expect(res.statusCode).toBe(403);
  });

  it('returns unconfigured cleanly when bridge env vars are unset', async () => {
    delete process.env.WA_BRIDGE_URL;
    delete process.env.WA_BRIDGE_SECRET;

    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: 'user-creator' }), { status: 200 });
      }
      return new Response(JSON.stringify('AB12CD'), { status: 200 });
    }) as typeof fetch;

    const res = createMockRes();
    await handler(
      { method: 'POST', headers: { authorization: 'Bearer creator-jwt' }, body: { action: 'status', classId: CLASS_ID } },
      res,
    );
    expect(res.statusCode).toBe(200);
    expect((res.body as Record<string, unknown>).configured).toBe(false);
    expect((res.body as Record<string, unknown>).state).toBe('unconfigured');
  });

  it('validates JID and non-empty text on send_now', async () => {
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: 'user-creator' }), { status: 200 });
      }
      return new Response(JSON.stringify('AB12CD'), { status: 200 });
    }) as typeof fetch;

    const resBadJid = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer creator-jwt' },
        body: { action: 'send_now', classId: CLASS_ID, targetJid: 'bad-jid', text: 'Hi' },
      },
      resBadJid,
    );
    expect(resBadJid.statusCode).toBe(400);

    const resEmpty = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer creator-jwt' },
        body: { action: 'send_now', classId: CLASS_ID, targetJid: '123456@g.us', text: '   ' },
      },
      resEmpty,
    );
    expect(resEmpty.statusCode).toBe(400);
  });

  it('forwards verified creator requests with server-side x-bridge-secret and preserves 429', async () => {
    const fetchSpy = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: 'user-creator' }), { status: 200 });
      }
      if (String(url).includes('/rpc/get_class_join_code')) {
        return new Response(JSON.stringify('AB12CD'), { status: 200 });
      }
      const hdrs = (init?.headers || {}) as Record<string, string>;
      expect(hdrs['x-bridge-secret']).toBe('super-secret-bridge-value-1234');
      expect(hdrs['x-request-id']).toBeTruthy();
      return new Response(JSON.stringify({ error: 'Cooldown active' }), { status: 429 });
    });
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const res = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer creator-jwt' },
        body: { action: 'send_now', classId: CLASS_ID, targetJid: '123456@g.us', text: 'Today digest' },
      },
      res,
    );
    expect(res.statusCode).toBe(429);
    expect((res.body as Record<string, unknown>).error).toBe('Cooldown active');
  });

  it('returns 502 cleanly when bridge upstream throws/times out', async () => {
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: 'user-creator' }), { status: 200 });
      }
      if (String(url).includes('/rpc/get_class_join_code')) {
        return new Response(JSON.stringify('AB12CD'), { status: 200 });
      }
      throw new Error('Timeout');
    }) as typeof fetch;

    const res = createMockRes();
    await handler(
      { method: 'POST', headers: { authorization: 'Bearer creator-jwt' }, body: { action: 'status', classId: CLASS_ID } },
      res,
    );
    expect(res.statusCode).toBe(502);
    expect((res.body as Record<string, unknown>).state).toBe('error');
  });
});
