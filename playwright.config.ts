import { defineConfig, devices } from '@playwright/test'

/**
 * Drives a *deployed* Splitsheet, so there is no `webServer` block: point
 * `E2E_BASE_URL` at a local dev server to run the same suite against localhost.
 */
export default defineConfig({
  testDir: 'e2e',
  // The suite writes to whatever it points at, and the API rate limits
  // registration per IP, so it never runs concurrently or retries blindly.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'https://trip.ethanhaque.ca',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
