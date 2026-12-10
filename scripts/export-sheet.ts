/**
 * Write Phase, Anrufdatum, Notiz and Nächster Kontakt back to the Leads sheet.
 * Dry run by default (prints a diff summary); pass --write to change the sheet.
 */
import { execFileSync } from 'node:child_process';
import { getDb } from '../src/server/db/client';
import { buildSheetUpdates, exportState } from '../src/server/sheet-export';
import { getSettings } from '../src/server/settings';
import { readSheetRows } from './sheet';

const write = process.argv.includes('--write');
const db = getDb();
const settings = getSettings(db);
if (!settings.sheetId || !settings.gogAccount) {
  console.error('Google Sheet export is not configured: set the sheet id and gog account in /settings (or LEADS_SHEET_ID and GOG_ACCOUNT in .env.local).');
  process.exit(1);
}
const rows = readSheetRows(settings);
const updates = buildSheetUpdates(rows, exportState(db));
const header = rows[0] ?? [];
for (const u of updates) {
  const col = header.indexOf(u.column);
  const changed = u.values.filter((v, i) => (v[0] ?? '') !== (rows[i + 1]?.[col] ?? '')).length;
  console.log(`${u.column.padEnd(18)} ${u.range.padEnd(16)} ${changed} geänderte Zellen`);
}
if (!write) {
  console.log('Probelauf, nichts geschrieben. Mit --write schreiben.');
  process.exit(0);
}
for (const u of updates) {
  execFileSync('gog', ['sheets', 'update', '-a', settings.gogAccount, settings.sheetId, u.range, '--values-json', '@-', '--input', 'RAW', '--no-input'], {
    input: JSON.stringify(u.values),
    stdio: ['pipe', 'ignore', 'inherit'],
  });
}
console.log('Sheet aktualisiert.');
