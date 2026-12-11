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
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
    acceptDownloads: true,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], ...(channel ? { channel } : {}), viewport: { width: 1440, height: 1000 } } },
    // Part 6.1: the isolation and policy checks also run in Firefox (`npx playwright test --project firefox`).
    { name: 'firefox', testMatch: /security\.spec\.ts|isolation\.spec\.ts/, use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 1000 } } },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
})
