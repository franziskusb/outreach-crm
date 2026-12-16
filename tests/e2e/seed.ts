// Builds a fresh data dir for e2e: fixture files, the import, plus pipeline and stats data.
import fs from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { seedPlaybooks } from '../../src/server/playbooks';
import { openDb } from '../../src/server/db/client';
import { activities, appointments, calls, leads } from '../../src/server/db/schema';
import { importAll } from '../../src/server/importer';
import type { Disposition, Outcome } from '../../src/lib/domain';
import { fromGooglePeriods } from '../../src/lib/opening-hours';
import { toIsoUtc } from '../../src/lib/time';

const fixture = path.resolve('tests/fixtures/data');
// Always the fixture copy: this script wipes the folder, so it must never follow DATA_DIR to real data.
const dataDir = path.resolve('.e2e/data');
if (process.env.DATA_DIR && path.resolve(process.env.DATA_DIR) !== dataDir) throw new Error(`e2e refuses DATA_DIR ${process.env.DATA_DIR}`);
if (process.env.E2E !== '1') throw new Error('e2e seed needs E2E=1');
fs.rmSync(dataDir, { recursive: true, force: true });
fs.mkdirSync(dataDir, { recursive: true });
fs.cpSync(path.join(fixture, 'calls'), path.join(dataDir, 'calls'), { recursive: true });
fs.cpSync(path.join(fixture, 'leads'), path.join(dataDir, 'leads'), { recursive: true });

const { db, close } = openDb(path.join(dataDir, 'crm.sqlite'));
seedPlaybooks(db);
const sheetRows = z.array(z.array(z.string())).parse(JSON.parse(fs.readFileSync(path.join(fixture, 'sheet.json'), 'utf8')));
importAll(db, { sheetRows, placesFile: path.join(dataDir, 'leads/places.jsonl'), callsDir: path.join(dataDir, 'calls') });

const id = (placeId: string) => db.select({ id: leads.id }).from(leads).where(eq(leads.placeId, placeId)).get()?.id ?? 0;
const daysAgo = (d: number, hour = 10) => {
  const t = new Date();
  t.setUTCDate(t.getUTCDate() - d);
  t.setUTCHours(hour, 0, 0, 0);
  return toIsoUtc(t);
};

// Due follow-up and an upcoming appointment.
db.update(leads).set({ stage: 'in_bearbeitung', nextContactAt: daysAgo(0, 6) }).where(eq(leads.placeId, 'P3')).run();
db.update(leads).set({ stage: 'setting_termin' }).where(eq(leads.placeId, 'P4')).run();
db.insert(appointments).values({ leadId: id('P4'), kind: 'setting', startsAt: daysAgo(-2, 9), createdAt: daysAgo(1), note: 'Website-Check besprechen' }).run();
db.insert(activities).values({ leadId: id('P4'), type: 'note', body: 'Will Angebot für Landingpage, Budget klären.', createdAt: daysAgo(1, 11) }).run();
db.insert(activities)
  .values({ leadId: id('P4'), type: 'stage_change', body: '', meta: JSON.stringify({ from: 'recherchiert', to: 'setting_termin' }), createdAt: daysAgo(1, 11) })
  .run();
db.update(leads).set({ stage: 'qualifiziert' }).where(eq(leads.placeId, 'P5')).run();
// P3 is always open and P4 never, so the test does not depend on the time of day.
db.update(leads).set({ openingHours: fromGooglePeriods([{ open: { day: 0, hour: 0, minute: 0 } }]) }).where(eq(leads.placeId, 'P3')).run();
db.update(leads).set({ openingHours: [] }).where(eq(leads.placeId, 'P4')).run();

// Outbound calls over five days for the stats view.
const plan: [number, Outcome, Disposition | null][] = [
  [4, 'angenommen', 'entscheider'], [4, 'nicht_angenommen', 'nicht_erreicht'], [4, 'besetzt', 'nicht_erreicht'],
  [3, 'angenommen', 'sekretariat'], [3, 'angenommen', 'entscheider'], [3, 'nicht_angenommen', 'nicht_erreicht'],
  [2, 'angenommen', 'entscheider'], [2, 'fehlgeschlagen', null], [2, 'aufgelegt', null], [2, 'angenommen', 'sekretariat'],
  [1, 'angenommen', 'entscheider'], [1, 'angenommen', 'entscheider'], [1, 'besetzt', 'nicht_erreicht'],
];
plan.forEach(([d, outcome, disposition], i) => {
  db.insert(calls)
    .values({
      callSid: `CA${String(100 + i).padStart(32, '0')}`,
      leadId: id(['P3', 'P4', 'P5', 'P6'][i % 4] ?? 'P3'),
      direction: 'outbound',
      startedAt: daysAgo(d, 9 + (i % 6)),
      outcome,
      durationS: outcome === 'angenommen' ? 60 + i * 10 : null,
      disposition,
    })
    .run();
});
db.insert(appointments).values({ leadId: id('P5'), kind: 'setting', startsAt: daysAgo(-3, 10), createdAt: daysAgo(3, 12) }).run();
close();
console.log(`seeded ${dataDir}`);
