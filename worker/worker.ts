export interface Env {
  IMAGEKIT_PRIVATE_KEY?: string;
  ALLOWED_ORIGIN?: string;
}

interface ErrorBody {
  error: { code: string; message: string };
}

// Only these short-link hosts may be resolved (prevents SSRF / open proxy).
const RESOLVABLE_HOSTS = ['maps.app.goo.gl', 'goo.gl', 'g.co', 'maps.google.com'];

/** Normalize for comparison: trim, drop trailing slash(es), lowercase. */
function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '').toLowerCase();
}

function parseAllowedOrigins(raw: string): string[] {
  return raw
    .split(',')
    .map(normalizeOrigin)
    .filter((origin) => origin.length > 0);
}

function corsHeaders(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function errorBody(code: string, message: string): ErrorBody {
  return { error: { code, message } };
}

async function hmacSha1Hex(key: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(key),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message));
  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

async function handleAuth(env: Env, cors: Record<string, string>): Promise<Response> {
  if (!env.IMAGEKIT_PRIVATE_KEY) {
    return json(500, errorBody('server_misconfigured', 'Server is not configured'), cors);
  }
  const token = crypto.randomUUID();
  // Unix seconds; ImageKit requires expire < 1 hour in the future.
  const expire = Math.floor(Date.now() / 1000) + 10 * 60;
  const signature = await hmacSha1Hex(env.IMAGEKIT_PRIVATE_KEY, `${token}${expire}`);
  return json(200, { token, expire, signature }, cors);
}

/** Follows a Google Maps short link server-side and returns the expanded URL. */
async function handleResolve(
  requestUrl: URL,
  cors: Record<string, string>
): Promise<Response> {
  const target = requestUrl.searchParams.get('url');
  if (!target) {
    return json(400, errorBody('missing_url', 'Missing url parameter'), cors);
  }
  let parsed: URL;
  try {
    parsed = new URL(target);
  } catch {
    return json(400, errorBody('invalid_url', 'Invalid url'), cors);
  }
  if (!RESOLVABLE_HOSTS.includes(parsed.hostname.toLowerCase())) {
    return json(400, errorBody('host_not_allowed', 'Only Google Maps short links are allowed'), cors);
  }
  try {
    // redirect: 'follow' lets the runtime chase the chain; response.url is final.
    const res = await fetch(parsed.toString(), {
      method: 'GET',
      redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; FoodNotebook/1.0)' },
    });
    return json(200, { resolvedUrl: res.url }, cors);
  } catch {
    return json(502, errorBody('resolve_failed', 'Could not resolve the link'), cors);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // CORS needs the allowlist; without it we cannot safely respond.
    if (!env.ALLOWED_ORIGIN) {
      return json(500, errorBody('server_misconfigured', 'Server is not configured'));
    }
    const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGIN);
    const origin = request.headers.get('Origin');
    if (origin && !allowedOrigins.includes(normalizeOrigin(origin))) {
      return json(403, errorBody('forbidden_origin', 'Origin is not allowed'));
    }
    const cors = origin ? corsHeaders(origin) : {};

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    const route = url.pathname;

    if (route !== '/' && route !== '/auth' && route !== '/resolve') {
      return json(404, errorBody('not_found', 'Not found'), cors);
    }
    if (request.method !== 'GET') {
      return json(405, errorBody('method_not_allowed', 'Method not allowed'), cors);
    }

    return route === '/resolve' ? handleResolve(url, cors) : handleAuth(env, cors);
  },
};
