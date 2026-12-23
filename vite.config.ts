/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Register the SW in `npm run dev` too so the install prompt can be
      // tested on localhost without building first.
      devOptions: { enabled: true },
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        name: 'Kivoy',
        short_name: 'Kivoy',
        description: 'Lưu nơi từng đến, xếp trọn hành trình.',
        theme_color: '#0F766E',
        background_color: '#FAF8F5',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        share_target: {
          action: '/add',
          method: 'GET',
          params: {
            title: 'title',
            text: 'text',
            url: 'url',
          },
        },
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,ico,woff2}'],
        // Leaflet is lazy-loaded by the trip map only; precaching its 150 kB
        // would charge every install for a screen most sessions never open,
        // and map tiles need the network anyway. It is cached at runtime below.
        // Same for exifr (~75 kB), loaded only when someone imports photos.
        globIgnores: ['**/leaflet-src-*.js', '**/leaflet-*.css', '**/full.esm-*.js'],
        navigateFallback: '/index.html',
        // Never serve the app shell for the Worker auth endpoint or
        // ImageKit API calls, and never precache-route them.
        // Links people send (invites, shared trips) need the network anyway, so
        // they skip the saved shell and always open in the newest release.
        navigateFallbackDenylist: [/^\/auth/, /^\/(?:invite|t)\//],
        runtimeCaching: [
          {
            // Lazy-loaded libraries (map, EXIF reader): fetched once, then cached.
            urlPattern: /\/assets\/(?:leaflet-|full\.esm-)[^/]*\.(?:js|css)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'leaflet-lib',
              expiration: { maxEntries: 6, maxAgeSeconds: 60 * 60 * 24 * 90 },
            },
          },
          {
            // OSM tiles: cached briefly so panning back doesn't refetch, with a
            // hard cap because tiles are many and small.
            urlPattern: /^https:\/\/tile\.openstreetmap\.org\/.*/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'osm-tiles',
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 14 },
            },
          },
          {
            urlPattern: /^https:\/\/ik\.imagekit\.io\/.*/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'imagekit-thumbnails',
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 30 * 24 * 60 * 60,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  test: {
    testTimeout: 15000,
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'worker/**/*.test.ts'],
    exclude: ['e2e/**', 'node_modules/**'],
    // Tests run as "Supabase not configured" so the auth gate is transparent
    // and the local-first flows render directly. Auth tests mock the client.
    env: {
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_ANON_KEY: '',
    },
  },
});
