// README screenshots from the fictitious demo data set: `pnpm screenshots:readme`.
// Own port, data dir and build dir, so it never touches real data or the e2e run.
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const PORT = 4620;

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /readme\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
  },
  webServer: {
    command: `tsx tests/fixtures/demo/seed.ts && next dev -H 127.0.0.1 -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/api/leads`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATA_DIR: path.resolve('.e2e/readme-data'),
      NEXT_DIST_DIR: '.next-readme',
      E2E: '1',
      NEXT_PUBLIC_E2E: '1',
      TWILIO_ENV_FILES: '/nonexistent',
      DIALER_DISABLE_JOBS: '1',
      TRANSCRIBE_PYTHON: '/nonexistent',
      TZ: 'Europe/Berlin',
      // Next loads .env.local in dev too; these fixed values override any personal ones.
      TEST_LEAD_NAME: 'Testanruf',
      TEST_LEAD_PHONE: '',
      TEST_LEAD_DISPLAY: '',
      DIALER_ME_NAME: 'Lena Vogt',
      TWILIO_IDENTITY: 'dialer',
      DIALER_LANGUAGE: '',
      LEADS_SHEET_ID: '',
      GOG_ACCOUNT: '',
    },
  },
});
