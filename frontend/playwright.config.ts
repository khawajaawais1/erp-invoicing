import { defineConfig, devices } from '@playwright/test';

/**
 * E2E tests need a running local Supabase (`pnpm db:start`, seeded) and the app.
 * Locally: `pnpm db:start && pnpm test:e2e` (Playwright starts `next dev`).
 */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Optional: use an existing Chrome/Chromium instead of Playwright's download.
        ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE && {
          launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
        }),
      },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'pnpm dev',
        url: 'http://localhost:3000/login',
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
