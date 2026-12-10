// Machine-specific values. Defaults are neutral; personal values go into the gitignored .env.local.
import fs from 'node:fs';
import path from 'node:path';

const repoRoot = process.cwd();

/** Tests and e2e runs must never reach Twilio's calling path. */
export const isTestRun = () => process.env.NODE_ENV === 'test' || process.env.E2E === '1';

// Next loads .env.local itself; the tsx scripts need it too. Tests never read personal config.
const envLocal = path.join(repoRoot, '.env.local');
if (!isTestRun() && fs.existsSync(envLocal)) process.loadEnvFile(envLocal);

const env = (key: string, fallback: string) => process.env[key]?.trim() || fallback;

export const config = {
  repoRoot,
  /** Holds crm.sqlite, backups/, calls/ and leads/. */
  dataDir: path.resolve(repoRoot, env('DATA_DIR', './data')),
  /** Twilio secrets, colon-separated; the first file is the one deploy-twilio writes back to. */
  twilioEnvFiles: env('TWILIO_ENV_FILES', '.env.twilio')
    .split(':')
    .map((f) => path.resolve(repoRoot, f)),
  /** {{me.name}} in playbook scripts and the voicemail greeting. */
  meName: env('DIALER_ME_NAME', ''),
  /** Client identity both Twilio devices register as; deploy-twilio passes it to functions/incoming.js. */
  twilioIdentity: env('TWILIO_IDENTITY', 'dialer'),
  /** Media edge for the browser; IE1 processes outgoing calls, US1 holds the number. */
  /** Name of the Twilio Functions service, TwiML app and API keys that deploy-twilio creates or reuses. */
  twilioServiceName: env('TWILIO_SERVICE_NAME', 'outreach-crm'),
  twilioEdge: env('TWILIO_EDGE', 'frankfurt'),
  transcribePython: env('TRANSCRIBE_PYTHON', 'python3'),
  /** Google Sheet used by `pnpm run import` and `pnpm export:sheet` only; empty disables both. */
  sheetId: env('LEADS_SHEET_ID', ''),
  sheetRange: env('LEADS_SHEET_RANGE', 'Leads!A1:S5000'),
  gogAccount: env('GOG_ACCOUNT', ''),
  /** Without a phone there is no test lead. */
  testLead: {
    placeId: 'test',
    name: env('TEST_LEAD_NAME', 'Testanruf'),
    phone: env('TEST_LEAD_PHONE', ''),
    phoneDisplay: env('TEST_LEAD_DISPLAY', ''),
  },
  /** Background jobs; DIALER_DISABLE_JOBS=1 for tests. */
  jobsEnabled: process.env.DIALER_DISABLE_JOBS !== '1',
  syncIntervalMs: 60_000,
  backupIntervalMs: 60 * 60_000,
  backupKeepHourly: 48,
  backupKeepDaily: 30,
} as const;

export const paths = {
  db: path.join(config.dataDir, 'crm.sqlite'),
  backups: path.join(config.dataDir, 'backups'),
  calls: path.join(config.dataDir, 'calls'),
  places: path.join(config.dataDir, 'leads/places.jsonl'),
  migrations: path.join(repoRoot, 'drizzle'),
  transcribeScript: path.join(repoRoot, 'transcribe.py'),
};
