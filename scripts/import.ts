// pnpm run import [-- --csv leads.csv] [-- --sheet-json file]: idempotent import into SQLite.
// Every source is optional: CSV file, Google Sheet (via gog), places.jsonl and <DATA_DIR>/calls/**.
import fs from 'node:fs';
import { z } from 'zod';
import { paths } from '../src/config';
import { CsvError, importCsv } from '../src/server/csv-import';
import { backupDb } from '../src/server/db/backup';
import { openDb } from '../src/server/db/client';
import { countRows, importAll } from '../src/server/importer';
import { seedPlaybooks } from '../src/server/playbooks';
import { getSettings, syncTestLead } from '../src/server/settings';
import { readSheetRows } from './sheet';

const arg = (flag: string) => {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const csvFile = arg('--csv');
const sheetFile = arg('--sheet-json');

const backup = backupDb(paths.db, paths.backups);
if (backup) console.log(`backup: ${backup}`);
const { db, close } = openDb(paths.db);
seedPlaybooks(db);
const settings = getSettings(db);
syncTestLead(db, settings);
const before = countRows(db);

if (csvFile) {
  try {
    const { imported, skipped } = importCsv(db, fs.readFileSync(csvFile, 'utf8'));
    console.log(`csv: ${imported} leads imported, ${skipped.length} rows skipped`);
    for (const s of skipped) console.log(`  line ${s.line}: ${s.reason}`);
  } catch (e) {
    if (!(e instanceof CsvError)) throw e;
    console.error(`csv: ${e.message}`);
    close();
    process.exit(1);
  }
}

let sheetRows: string[][] = [];
if (sheetFile) sheetRows = z.array(z.array(z.string())).parse(JSON.parse(fs.readFileSync(sheetFile, 'utf8')));
else if (settings.sheetId && settings.gogAccount) sheetRows = readSheetRows(settings);
else console.log('sheet: not configured, skipped');
if (sheetRows.length) console.log(`sheet: ${sheetRows.length - 1} rows`);
if (!fs.existsSync(paths.places)) console.log(`places: ${paths.places} not found, skipped`);
if (!fs.existsSync(paths.calls)) console.log(`calls: ${paths.calls} not found, skipped`);

const after = importAll(db, { sheetRows, placesFile: paths.places, callsDir: paths.calls });
close();
console.log('before:', before);
console.log('after: ', after);
