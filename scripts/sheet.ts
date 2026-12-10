import { execFileSync } from 'node:child_process';
import { z } from 'zod';
import type { Settings } from '../src/lib/settings';

/** Read the Leads tab via the gog CLI (read-only). */
export function readSheetRows(s: Settings): string[][] {
  if (!s.sheetId || !s.gogAccount) {
    throw new Error('No Google Sheet configured: set the sheet id and gog account in /settings (or LEADS_SHEET_ID and GOG_ACCOUNT in .env.local), or use --sheet-json <file>.');
  }
  const out = execFileSync('gog', ['sheets', 'get', '-a', s.gogAccount, s.sheetId, s.sheetRange, '-j', '--results-only'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return z.array(z.array(z.string())).parse(JSON.parse(out));
}
