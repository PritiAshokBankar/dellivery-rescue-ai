import { defineConfig, devices } from '@playwright/test';
// Runs against an already running stack: npx playwright test  (E2E_URL, E2E_PASSWORD)
export default defineConfig({
  testDir: './e2e', timeout: 60_000, workers: 1, reporter: 'list',
  use: { baseURL: process.env.E2E_URL ?? 'http://localhost:3000', trace: 'retain-on-failure', launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {} },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
});
