import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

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
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'chromium-mobile', use: { ...devices['Pixel 5'] } },
  ],
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      VITE_IMAGEKIT_PUBLIC_KEY: 'public_e2e_test',
      VITE_IMAGEKIT_URL_ENDPOINT: 'https://ik.imagekit.io/e2etest',
      VITE_IMAGEKIT_AUTH_ENDPOINT: 'https://auth.e2e.test/auth',
      // Build without Supabase so the auth gate is transparent — e2e covers
      // the local-first UI flows. (Magic-link login can't be automated here.)
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_ANON_KEY: '',
    },
  },
});
