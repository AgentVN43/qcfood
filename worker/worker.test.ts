import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from './worker';

const ENV: Env = {
  IMAGEKIT_PRIVATE_KEY: 'private_test_key',
  ALLOWED_ORIGIN: 'https://food.example.com, http://localhost:5173',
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

  it('accepts the second origin of a comma-separated allowlist', async () => {
    const res = await call('GET', '/auth', 'http://localhost:5173');
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
  });

  it('returns 403 for a forbidden origin', async () => {
    const res = await call('GET', '/auth', 'https://evil.example.com');
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('forbidden_origin');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('allows requests without an Origin header (no CORS headers)', async () => {
    const res = await call('GET', '/auth', null);
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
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

  it('returns 500 server_misconfigured when env is missing', async () => {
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
