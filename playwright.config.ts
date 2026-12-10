import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const PORT = 4610;
// CI tests a production build: dev-mode on-demand compiling on slow runners remounts the page mid-test.
const server = process.env.CI
  ? `next build && next start -H 127.0.0.1 -p ${PORT}`
  : `next dev -H 127.0.0.1 -p ${PORT}`;
export const E2E_DATA_DIR = path.resolve('.e2e/data');

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 20_000,
  expect: { timeout: 5_000 },
  reporter: [['list']],
  // German UI by default; the settings spec switches languages itself.
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'retain-on-failure', locale: 'de-DE' },
  projects: [
    { name: 'api', testMatch: /api\.spec\.ts/ },
    { name: 'desktop', testMatch: /(ui|call-persistence|settings)\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', testMatch: /mobile\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: 'screenshots', testMatch: /screenshots\.spec\.ts/, use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: `tsx tests/e2e/seed.ts && ${server}`,
    url: `http://127.0.0.1:${PORT}/api/leads`,
    reuseExistingServer: false,
    timeout: process.env.CI ? 300_000 : 90_000,
    env: {
      DATA_DIR: E2E_DATA_DIR,
      NEXT_DIST_DIR: '.next-e2e',
      E2E: '1',
      NEXT_PUBLIC_E2E: '1',
      TWILIO_ENV_FILES: '/nonexistent',
      DIALER_DISABLE_JOBS: '1',
      TRANSCRIBE_PYTHON: '/nonexistent',
      TZ: 'Europe/Berlin',
      // Next loads .env.local in dev too; these fixed values override any personal ones.
      TEST_LEAD_NAME: 'Testanruf',
      TEST_LEAD_PHONE: '+4915112345678',
      TEST_LEAD_DISPLAY: '',
      DIALER_ME_NAME: 'Max Mustermann',
      TWILIO_IDENTITY: 'dialer',
      DIALER_LANGUAGE: '',
      LEADS_SHEET_ID: '',
      GOG_ACCOUNT: '',
    },
  },
});
