import { defineConfig, devices } from '@playwright/test'

/**
 * Smoke tests against the production build served by `vite preview`.
 *
 * Locally they use an installed browser channel (Edge by default on Windows, set
 * PW_CHANNEL=chrome or PW_CHANNEL= to change it). CI installs Playwright's Chromium
 * and sets PW_CHANNEL to an empty string.
 */
const channel = process.env.PW_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : '')

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    // 127.0.0.1, not localhost: `vite preview` listens on one loopback address (::1 here), and Firefox
    // sometimes resolved localhost to 127.0.0.1 and got NS_ERROR_CONNECTION_REFUSED (docs/verification/part7d/flaky-tests.md).
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    acceptDownloads: true,
  },
  projects: [
    { name: 'chromium', testIgnore: /mobile\.spec\.ts/, use: { ...devices['Desktop Chrome'], ...(channel ? { channel } : {}), viewport: { width: 1440, height: 1000 } } },
    // Part 6.1: the isolation and policy checks also run in Firefox (`npx playwright test --project firefox`).
    { name: 'firefox', testMatch: /security\.spec\.ts|isolation\.spec\.ts/, use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 1000 } } },
    // Part 9A: the evidence pages on a phone-sized viewport (Chromium with the Pixel 7 profile).
    { name: 'mobile', testMatch: /mobile\.spec\.ts/, use: { ...devices['Pixel 7'], ...(channel ? { channel } : {}) } },
  ],
  webServer: {
    // PW_PREBUILT: serve the build an earlier step made (CI's check job builds once, Part 9B) instead of building again.
    command: `${process.env.PW_PREBUILT ? '' : 'npm run build && '}npx vite preview --host 127.0.0.1 --port 4173 --strictPort`,
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
})
