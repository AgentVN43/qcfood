/**
 * Resolves a Google Maps short link to its expanded URL via the Cloudflare
 * Worker `/resolve` endpoint (browsers can't follow the redirect themselves
 * due to CORS). Derives the endpoint from the ImageKit auth endpoint since
 * both live on the same Worker.
 */
export async function resolveMapsShortUrl(shortUrl: string): Promise<string | null> {
  const auth = import.meta.env.VITE_IMAGEKIT_AUTH_ENDPOINT as string | undefined;
  if (!auth) return null;
  const endpoint = getResolveEndpoint(auth);
  try {
    const res = await fetch(`${endpoint}?url=${encodeURIComponent(shortUrl)}`);
    if (!res.ok) return null;
    const body = (await res.json()) as { resolvedUrl?: string };
    return body.resolvedUrl ?? null;
  } catch {
    return null;
  }
}

export function getResolveEndpoint(authEndpoint: string): string {
  const url = new URL(authEndpoint);
  url.pathname = url.pathname.replace(/\/auth\/?$/, '/') || '/';
  url.pathname = url.pathname.replace(/\/?$/, '/resolve');
  url.search = '';
  url.hash = '';
  return url.toString();
}

/** Another endpoint of the same Worker, or null when none is configured. */
export function workerEndpoint(route: string): string | null {
  const auth = import.meta.env.VITE_IMAGEKIT_AUTH_ENDPOINT as string | undefined;
  // getResolveEndpoint already normalises "<worker>/auth" → "<worker>/resolve".
  return auth ? getResolveEndpoint(auth).replace(/\/resolve$/, route) : null;
}
