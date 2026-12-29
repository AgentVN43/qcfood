import { afterEach, describe, expect, it, vi } from 'vitest';
import { getFullUrl, getThumbnailUrl } from '../src/services/imageUrls';
import worker, { type Env } from './worker';

const ENV: Env = {
  IMAGEKIT_PRIVATE_KEY: 'private_test_key',
};

function call(
  method: string,
  path = '/auth',
  origin: string | null = 'https://food.example.com',
  env: Env = ENV
): Promise<Response> {
  const headers = new Headers();
  if (origin) headers.set('Origin', origin);
  return worker.fetch(new Request(`https://worker.test${path}`, { method, headers }), env);
}

describe('worker /auth', () => {
  it('returns 204 with CORS headers for OPTIONS', async () => {
    const res = await call('OPTIONS');
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://food.example.com');
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('GET');
  });

  it('returns token/expire/signature for GET', async () => {
    const res = await call('GET');
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://food.example.com');
    const body = (await res.json()) as { token: string; expire: number; signature: string };
    expect(body.token).toMatch(/^[0-9a-f-]{36}$/);
    expect(body.signature).toMatch(/^[0-9a-f]{40}$/);
    const now = Math.floor(Date.now() / 1000);
    expect(body.expire).toBeGreaterThan(now);
    expect(body.expire).toBeLessThanOrEqual(now + 3600);
  });

  it('keeps the Worker root endpoint compatible with ImageKit auth', async () => {
    const res = await call('GET', '/');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { token: string; expire: number; signature: string };
    expect(body.token).toMatch(/^[0-9a-f-]{36}$/);
    expect(body.signature).toMatch(/^[0-9a-f]{40}$/);
  });

  it('signs token+expire with HMAC-SHA1 of the private key', async () => {
    const res = await call('GET');
    const body = (await res.json()) as { token: string; expire: number; signature: string };
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(ENV.IMAGEKIT_PRIVATE_KEY as string),
      { name: 'HMAC', hash: 'SHA-1' },
      false,
      ['sign']
    );
    const expected = Array.from(
      new Uint8Array(
        await crypto.subtle.sign('HMAC', key, encoder.encode(`${body.token}${body.expire}`))
      )
    )
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    expect(body.signature).toBe(expected);
  });

  it('echoes any origin in CORS (no allowlist)', async () => {
    const res = await call('GET', '/auth', 'https://anything.example.com');
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://anything.example.com');
  });

  it('falls back to * when there is no Origin header', async () => {
    const res = await call('GET', '/auth', null);
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('returns 405 for non-GET methods on /auth', async () => {
    const res = await call('POST');
    expect(res.status).toBe(405);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('method_not_allowed');
  });

  it('returns 404 for other paths', async () => {
    const res = await call('GET', '/other');
    expect(res.status).toBe(404);
  });

  it('returns 500 server_misconfigured when the private key is missing', async () => {
    const res = await call('GET', '/auth', 'https://food.example.com', {});
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('server_misconfigured');
  });
});

describe('worker /resolve', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('resolves an allowed short link to its expanded URL', async () => {
    const longUrl = 'https://www.google.com/maps/place/B%C3%BAn+B%C3%B2/@12.24,109.19,17z';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ url: longUrl }) as Response)
    );
    const res = await call('GET', '/resolve?url=' + encodeURIComponent('https://maps.app.goo.gl/abc'));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { resolvedUrl: string };
    expect(body.resolvedUrl).toBe(longUrl);
  });

  it('rejects a non-allowed host (no SSRF)', async () => {
    const res = await call('GET', '/resolve?url=' + encodeURIComponent('https://evil.example.com/x'));
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('host_not_allowed');
  });

  it('returns 400 when url param is missing', async () => {
    const res = await call('GET', '/resolve');
    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// /extract
// ---------------------------------------------------------------------------

const AI_ENV: Env = {
  IMAGEKIT_PRIVATE_KEY: 'private_test_key',
  GEMINI_API_KEY: 'gemini_test_key',
  SUPABASE_URL: 'https://project.supabase.co',
  SUPABASE_ANON_KEY: 'anon_test_key',
};

const TINY_PNG = 'iVBORw0KGgoAAAANSUhEUg==';

function extract(
  body: unknown,
  { token = 'valid-token', env = AI_ENV }: { token?: string | null; env?: Env } = {}
): Promise<Response> {
  const headers = new Headers({ Origin: 'https://food.example.com' });
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return worker.fetch(
    new Request('https://worker.test/extract', {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    }),
    env
  );
}

/** Supabase says yes for 'valid-token', Gemini returns the given fields. */
function mockUpstream(fields: unknown, { geminiOk = true } = {}) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes('/auth/v1/user')) {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const auth =
        input instanceof Request
          ? (input.headers.get('Authorization') ?? '')
          : (headers['Authorization'] ?? '');
      return auth.includes('valid-token')
        ? new Response(JSON.stringify({ id: 'user-1' }), { status: 200 })
        : new Response('{}', { status: 401 });
    }
    if (url.includes('generativelanguage.googleapis.com')) {
      if (!geminiOk) return new Response('quota exceeded for key AIza-secret', { status: 429 });
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(fields) }] } }],
        }),
        { status: 200 }
      );
    }
    throw new Error(`unexpected fetch to ${url}`);
  });
}

describe('worker /extract', () => {
  afterEach(() => vi.restoreAllMocks());

  const good = { kind: 'place', image: TINY_PNG, mimeType: 'image/png' };

  it('refuses a caller with no token, without calling the AI', async () => {
    const fetchSpy = mockUpstream({});
    const res = await extract(good, { token: null });
    expect(res.status).toBe(401);
    expect(
      fetchSpy.mock.calls.some((c) => String(c[0]).includes('generativelanguage'))
    ).toBe(false);
  });

  it('refuses a token Supabase does not recognise', async () => {
    mockUpstream({});
    expect((await extract(good, { token: 'forged' })).status).toBe(401);
  });

  it('answers 503 when no API key is configured, so the app can fall back', async () => {
    const res = await extract(good, { env: { IMAGEKIT_PRIVATE_KEY: 'k' } });
    expect(res.status).toBe(503);
  });

  it('rejects anything but POST', async () => {
    const res = await worker.fetch(
      new Request('https://worker.test/extract', { method: 'GET' }),
      AI_ENV
    );
    expect(res.status).toBe(405);
  });

  it('rejects an oversized image before spending a call', async () => {
    const fetchSpy = mockUpstream({});
    const res = await extract({ ...good, image: 'A'.repeat(4_000_001) });
    expect(res.status).toBe(413);
    expect(
      fetchSpy.mock.calls.some((c) => String(c[0]).includes('generativelanguage'))
    ).toBe(false);
  });

  it('rejects a file type that is not an image', async () => {
    mockUpstream({});
    expect((await extract({ ...good, mimeType: 'application/pdf' })).status).toBe(415);
  });

  it('rejects an unknown kind', async () => {
    mockUpstream({});
    expect((await extract({ ...good, kind: 'anything' })).status).toBe(400);
  });

  it('returns the extracted fields for a screenshot', async () => {
    mockUpstream({ placeName: 'Bánh căn Nhà Chung', travelCategory: 'food' });
    const res = await extract(good);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { kind: string; fields: { placeName: string } };
    expect(body.kind).toBe('place');
    expect(body.fields.placeName).toBe('Bánh căn Nhà Chung');
  });

  it('strips a data: prefix from the image', async () => {
    const fetchSpy = mockUpstream({ placeName: 'X' });
    await extract({ ...good, image: `data:image/png;base64,${TINY_PNG}` });
    const call = fetchSpy.mock.calls.find((c) => String(c[0]).includes('generativelanguage'));
    const sent = JSON.parse(String(call![1]!.body)) as {
      contents: { parts: { inline_data?: { data: string } }[] }[];
    };
    expect(sent.contents[0]!.parts[1]!.inline_data!.data).toBe(TINY_PNG);
  });

  it('never leaks the provider error body to the client', async () => {
    mockUpstream({}, { geminiOk: false });
    const res = await extract(good);
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain('AIza');
  });

  it('sends the key as a header, never in the URL', async () => {
    const fetchSpy = mockUpstream({ placeName: 'X' });
    await extract(good);
    const call = fetchSpy.mock.calls.find((c) => String(c[0]).includes('generativelanguage'));
    expect(String(call![0])).not.toContain('gemini_test_key');
    expect((call![1]!.headers as Record<string, string>)['x-goog-api-key']).toBe(
      'gemini_test_key'
    );
  });

  it('stops a user who burns through the hourly limit', async () => {
    mockUpstream({ placeName: 'X' });
    const kv = new Map<string, string>();
    const env: Env = {
      ...AI_ENV,
      RATE_LIMIT: {
        get: async (key) => kv.get(key) ?? null,
        put: async (key, value) => void kv.set(key, value),
      },
    };
    let lastStatus = 0;
    for (let i = 0; i < 31; i++) lastStatus = (await extract(good, { env })).status;
    expect(lastStatus).toBe(429);
  });
});

// ---------------------------------------------------------------------------
// /delete-memory
// ---------------------------------------------------------------------------

describe('worker /delete-memory', () => {
  afterEach(() => vi.restoreAllMocks());

  const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';
  const URL_ = 'https://ik.imagekit.io/demo/food-notes/trip-t1/a.jpg';

  /** Supabase and ImageKit as they stand; every call that changes something is listed. */
  function upstream({
    rows = [{ trip_id: 't1', image: { fileId: 'f1', url: URL_ } }] as unknown[],
    filePath = '/food-notes/trip-t1/a.jpg',
    details = 200,
    remove = 204,
    purge = 201,
  } = {}) {
    const changes: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const auth = (init?.headers as Record<string, string>)['Authorization'] ?? '';
      if (method !== 'GET') changes.push(`${method} ${url} ${String(init?.body ?? '')}`.trim());
      if (url.includes('/auth/v1/user')) {
        return new Response('{"id":"user-1"}', { status: auth === 'Bearer valid-token' ? 200 : 401 });
      }
      if (url.includes('/rest/v1/trip_memories')) {
        // Read and deleted as the caller, never with more rights than theirs.
        expect(auth).toBe('Bearer valid-token');
        expect(url).toContain(`id=eq.${ID}&created_by=eq.user-1`);
        return method === 'DELETE'
          ? new Response(null, { status: 204 })
          : new Response(JSON.stringify(rows));
      }
      expect(auth).toBe(`Basic ${btoa('private_test_key:')}`);
      if (url.endsWith('/purge')) return new Response('{}', { status: purge });
      if (url.endsWith('/details')) {
        return new Response(JSON.stringify({ filePath }), { status: details });
      }
      return new Response(null, { status: remove });
    });
    return changes;
  }

  const send = (body: unknown = { memoryId: ID }, token = 'valid-token', env: Env = AI_ENV) =>
    worker.fetch(
      new Request('https://worker.test/delete-memory', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      }),
      env
    );

  it('deletes the file, the copies on the CDN, and only then the row', async () => {
    const changes = upstream();
    const res = await send();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ purged: true });
    expect(changes[0]).toBe('DELETE https://api.imagekit.io/v1/files/f1');
    const purges = changes.filter((c) => c.includes('/purge'));
    expect(purges).toHaveLength(3);
    expect(purges.join()).toContain(getThumbnailUrl(URL_));
    expect(purges.join()).toContain(getFullUrl(URL_));
    expect(changes[changes.length - 1]).toContain('DELETE https://project.supabase.co/rest');
  });

  it('changes nothing for a stranger, a bad id, or a photo that is not theirs', async () => {
    const changes = upstream({ rows: [] });
    expect((await send({ memoryId: ID }, 'forged')).status).toBe(401);
    expect((await send({ memoryId: `${ID}&or=(id.not.is.null)` })).status).toBe(400);
    expect((await send(null)).status).toBe(400);
    expect((await send()).status).toBe(404);
    expect((await send({ memoryId: ID }, 'valid-token', ENV)).status).toBe(503);
    expect(changes).toEqual([]);
  });

  it('refuses a row that points at a file outside its own trip', async () => {
    const changes = upstream({ filePath: '/food-notes/someone-else/b.jpg' });
    expect((await send()).status).toBe(403);
    expect(changes).toEqual([]);
  });

  it('keeps the row when the file could not be deleted, so it can be tried again', async () => {
    const changes = upstream({ remove: 500 });
    expect((await send()).status).toBe(502);
    expect(changes).toHaveLength(1);
  });

  it('finishes when the file is already gone, and says when a copy may linger', async () => {
    const changes = upstream({ details: 404, purge: 429 });
    const res = await send();
    expect(await res.json()).toEqual({ purged: false });
    expect(changes[changes.length - 1]).toContain('DELETE https://project.supabase.co/rest');
  });
});
