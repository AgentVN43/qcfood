import { afterEach, describe, expect, it, vi } from 'vitest';
import { getResolveEndpoint, resolveMapsShortUrl } from './mapsResolve';

describe('getResolveEndpoint', () => {
  it('derives /resolve from a Worker root auth endpoint', () => {
    expect(getResolveEndpoint('https://worker.example.com/')).toBe(
      'https://worker.example.com/resolve'
    );
  });

  it('derives /resolve from a /auth endpoint', () => {
    expect(getResolveEndpoint('https://worker.example.com/auth')).toBe(
      'https://worker.example.com/resolve'
    );
  });
});

describe('resolveMapsShortUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('calls the Worker /resolve endpoint with the encoded short URL', async () => {
    vi.stubEnv('VITE_IMAGEKIT_AUTH_ENDPOINT', 'https://worker.example.com/');
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ resolvedUrl: 'https://www.google.com/maps/place/Test' }))
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(resolveMapsShortUrl('https://maps.app.goo.gl/abc?x=1')).resolves.toBe(
      'https://www.google.com/maps/place/Test'
    );
    expect(fetchMock).toHaveBeenCalledWith(
      'https://worker.example.com/resolve?url=https%3A%2F%2Fmaps.app.goo.gl%2Fabc%3Fx%3D1'
    );
  });
});
