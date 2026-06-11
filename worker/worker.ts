export interface Env {
  IMAGEKIT_PRIVATE_KEY?: string;
  ALLOWED_ORIGIN?: string;
}

interface ErrorBody {
  error: { code: string; message: string };
}

function parseAllowedOrigins(raw: string): string[] {
  return raw
    .split(',')
    .map((origin) => origin.trim())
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

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!env.IMAGEKIT_PRIVATE_KEY || !env.ALLOWED_ORIGIN) {
      return json(500, errorBody('server_misconfigured', 'Server is not configured'));
    }

    const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGIN);
    const origin = request.headers.get('Origin');
    if (origin && !allowedOrigins.includes(origin)) {
      return json(403, errorBody('forbidden_origin', 'Origin is not allowed'));
    }
    const cors = origin ? corsHeaders(origin) : {};

    const url = new URL(request.url);
    if (url.pathname !== '/auth') {
      return json(404, errorBody('not_found', 'Not found'), cors);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    if (request.method !== 'GET') {
      return json(405, errorBody('method_not_allowed', 'Method not allowed'), cors);
    }

    const token = crypto.randomUUID();
    // Unix seconds; ImageKit requires expire < 1 hour in the future.
    const expire = Math.floor(Date.now() / 1000) + 10 * 60;
    const signature = await hmacSha1Hex(env.IMAGEKIT_PRIVATE_KEY, `${token}${expire}`);

    return json(200, { token, expire, signature }, cors);
  },
};
