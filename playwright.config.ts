import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
/** Second build, configured with a fake Supabase project, for the cloud flows. */
const CLOUD_PORT = 4174;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Block the PWA service worker so page.route mocks stay reliable.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium-desktop',
      testIgnore: 'cloud/**',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'chromium-mobile',
      testIgnore: 'cloud/**',
      use: { ...devices['Pixel 5'] },
    },
    {
      // The trip flows need Supabase to exist; every call to it is mocked.
      name: 'chromium-cloud',
      testMatch: 'cloud/**/*.spec.ts',
      use: { ...devices['Pixel 5'], baseURL: `http://localhost:${CLOUD_PORT}` },
    },
  ],
  webServer: [
    {
      command: `npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
      port: PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: {
        VITE_IMAGEKIT_PUBLIC_KEY: 'public_e2e_test',
        VITE_IMAGEKIT_URL_ENDPOINT: 'https://ik.imagekit.io/e2etest',
        VITE_IMAGEKIT_AUTH_ENDPOINT: 'https://auth.e2e.test/auth',
        // Build without Supabase so the auth gate is transparent — these specs
        // cover the local-first UI flows. (Magic-link login can't be automated.)
        VITE_SUPABASE_URL: '',
        VITE_SUPABASE_ANON_KEY: '',
      },
    },
    {
      command: `npx vite build --outDir dist-e2e-cloud && npx vite preview --outDir dist-e2e-cloud --port ${CLOUD_PORT} --strictPort`,
      port: CLOUD_PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: {
        VITE_IMAGEKIT_PUBLIC_KEY: 'public_e2e_test',
        VITE_IMAGEKIT_URL_ENDPOINT: 'https://ik.imagekit.io/e2etest',
        VITE_IMAGEKIT_AUTH_ENDPOINT: 'https://auth.e2e.test/auth',
        // A project that does not exist: the specs answer every request to it.
        VITE_SUPABASE_URL: 'https://supabase.e2e.test',
        VITE_SUPABASE_ANON_KEY: 'anon_e2e_test_key',
      },
    },
  ],
});
