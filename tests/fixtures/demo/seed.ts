// Builds the fictitious demo data set for the README screenshots (`pnpm screenshots:readme`).
// Every business, person, domain and number here is invented. Phone numbers come from the
// ranges the Bundesnetzagentur keeps free for film and TV (030 23125, 040 66969, 069 90009, 089 99998).
import fs from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import type { AppointmentOutcome, Disposition, Outcome, Stage } from '../../../src/lib/domain';
import { formatPhoneDisplay, normalizePhone } from '../../../src/lib/phone';
import type { Answers } from '../../../src/lib/playbook';
import { GERMANY_TZ, toIsoUtc, wallTimeToUtc } from '../../../src/lib/time';
import { openDb } from '../../../src/server/db/client';
import { activities, appointments, calls, leads, playbookRuns, playbooks, recordings } from '../../../src/server/db/schema';
import { seedPlaybooks } from '../../../src/server/playbooks';

const dataDir = path.resolve('.e2e/readme-data');
// This script wipes the folder, so it must never follow DATA_DIR anywhere else.
if (process.env.DATA_DIR && path.resolve(process.env.DATA_DIR) !== dataDir) throw new Error(`demo seed refuses DATA_DIR ${process.env.DATA_DIR}`);
if (process.env.E2E !== '1') throw new Error('demo seed needs E2E=1');
fs.rmSync(dataDir, { recursive: true, force: true });
fs.mkdirSync(path.join(dataDir, 'calls'), { recursive: true });

// Dates are relative to today (Germany time) and skip weekends, so the screenshots always look current.
const berlinToday = new Intl.DateTimeFormat('en-CA', { timeZone: GERMANY_TZ }).format(new Date());
function workday(offset: number): string {
  const d = new Date(`${berlinToday}T12:00:00Z`);
  const step = offset < 0 ? 1 : -1;
  let left = Math.abs(offset);
  while (left > 0 || d.getUTCDay() === 0 || d.getUTCDay() === 6) {
    d.setUTCDate(d.getUTCDate() + step);
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) left--;
  }
  return d.toISOString().slice(0, 10);
}
/** `ago` workdays before today (negative = ahead) at hh:mm Germany time, as UTC ISO. */
const at = (ago: number, time: string) => wallTimeToUtc(`${workday(ago)}T${time}`, GERMANY_TZ) ?? '';

// Deterministic randomness, so every run produces the same pictures.
let seed = 20261210;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T>(first: [T, number], ...rest: [T, number][]): T => {
  const all = [first, ...rest];
  let r = rand() * all.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of all) if ((r -= w) <= 0) return v;
  return first[0];
};

type DemoLead = {
  key: string;
  name: string;
  owner: string;
  trades: string;
  city: string;
  phone: string;
  domain: string;
  stage: Stage;
  score: number;
  reviews: number;
  rating: number;
  ads: string;
  pixel?: boolean;
  booking?: boolean;
};

const LEADS: DemoLead[] = [
  { key: 'nordlicht', name: 'Poolbau Nordlicht GmbH', owner: 'Kai Petersen', trades: 'Pool', city: 'Hamburg-Bergedorf', phone: '040 66969101', domain: 'poolbau-nordlicht.example', stage: 'in_bearbeitung', score: 14, reviews: 87, rating: 4.8, ads: 'läuft (12)', pixel: true },
  { key: 'brenner', name: 'Dachwerk Brenner & Sohn', owner: 'Markus Brenner', trades: 'Dach', city: 'München-Pasing', phone: '089 99998102', domain: 'dachwerk-brenner.example', stage: 'geprueft', score: 13, reviews: 142, rating: 4.7, ads: 'läuft (4)' },
  { key: 'hansen', name: 'Küchenwerk Hansen', owner: 'Jonas Hansen', trades: 'Küchen', city: 'Hamburg-Ottensen', phone: '040 66969214', domain: 'www.kuechenwerk-hh.example', stage: 'setting_termin', score: 13, reviews: 212, rating: 4.9, ads: 'läuft (40)', pixel: true },
  { key: 'lindqvist', name: 'Bäderstudio Lindqvist', owner: 'Sara Lindqvist', trades: 'Bad und Sanitär', city: 'Berlin-Pankow', phone: '030 23125104', domain: 'baederstudio-lindqvist.example', stage: 'recherchiert', score: 12, reviews: 64, rating: 4.9, ads: 'bis 09/2026 (3)' },
  { key: 'adler', name: 'Holzmanufaktur Adler', owner: 'Thomas Adler', trades: 'Schreinerei', city: 'Frankfurt', phone: '069 90009105', domain: 'holzmanufaktur-adler.example', stage: 'follow_up', score: 12, reviews: 51, rating: 5, ads: 'Tag', booking: true },
  { key: 'farbwerk', name: 'Farbwerk Kühn Malerbetrieb', owner: 'Dennis Kühn', trades: 'Maler', city: 'Berlin-Neukölln', phone: '030 23125106', domain: 'farbwerk-kuehn.example', stage: 'in_bearbeitung', score: 11, reviews: 38, rating: 4.6, ads: 'läuft (2)' },
  { key: 'gruenform', name: 'Grünform Gartengestaltung', owner: 'Anja Wiese', trades: 'Garten- und Landschaftsbau', city: 'München-Trudering', phone: '089 99998107', domain: 'gruenform-garten.example', stage: 'qualifiziert', score: 11, reviews: 96, rating: 4.8, ads: 'läuft (7)', pixel: true },
  { key: 'klarsicht', name: 'Klarsicht Fensterbau', owner: 'Rolf Hartmann', trades: 'Fenster und Türen', city: 'Frankfurt-Sachsenhausen', phone: '069 90009108', domain: 'klarsicht-fensterbau.example', stage: 'recherchiert', score: 11, reviews: 23, rating: 4.4, ads: 'keine' },
  { key: 'stufenwerk', name: 'Stufenwerk Treppenbau', owner: 'Lukas Becker', trades: 'Treppen', city: 'Hamburg-Wandsbek', phone: '040 66969109', domain: 'stufenwerk-treppen.example', stage: 'closing_call', score: 10, reviews: 44, rating: 4.9, ads: 'läuft (5)' },
  { key: 'funkenwerk', name: 'Funkenwerk Elektrotechnik', owner: 'Stefan Funke', trades: 'Elektro', city: 'Berlin-Spandau', phone: '030 23125110', domain: 'funkenwerk-elektro.example', stage: 'geprueft', score: 10, reviews: 71, rating: 4.5, ads: 'keine', booking: true },
  { key: 'lichtraum', name: 'Lichtraum Wintergärten', owner: 'Claudia Neumann', trades: 'Wintergärten', city: 'München', phone: '089 99998111', domain: 'lichtraum-wintergarten.example', stage: 'setting_termin', score: 10, reviews: 58, rating: 4.7, ads: 'läuft (9)', pixel: true },
  { key: 'moser', name: 'Fliesenatelier Moser', owner: 'Peter Moser', trades: 'Fliesen', city: 'Frankfurt-Höchst', phone: '069 90009112', domain: 'fliesenatelier-moser.example', stage: 'recherchiert', score: 9, reviews: 19, rating: 4.8, ads: 'keine' },
  { key: 'sonnendach', name: 'Sonnendach Solartechnik', owner: 'Julia Krämer', trades: 'Photovoltaik', city: 'Hamburg-Harburg', phone: '040 66969113', domain: 'sonnendach-solar.example', stage: 'ungeeignet', score: 9, reviews: 230, rating: 4.3, ads: 'läuft (31)', pixel: true, booking: true },
  { key: 'waermewerk', name: 'Wärmewerk Schulte', owner: 'Frank Schulte', trades: 'Heizung und Sanitär', city: 'Berlin-Köpenick', phone: '030 23125114', domain: 'waermewerk-schulte.example', stage: 'verkauft', score: 9, reviews: 102, rating: 4.7, ads: 'läuft (3)' },
  { key: 'eichenhof', name: 'Parkett Eichenhof', owner: 'Nina Roth', trades: 'Bodenleger', city: 'München-Laim', phone: '089 99998115', domain: 'parkett-eichenhof.example', stage: 'recherchiert', score: 9, reviews: 33, rating: 4.9, ads: 'Tag' },
  { key: 'balkenhaus', name: 'Zimmerei Balkenhaus', owner: 'Jan Vogel', trades: 'Zimmerei', city: 'Frankfurt-Nordend', phone: '069 90009116', domain: 'zimmerei-balkenhaus.example', stage: 'in_bearbeitung', score: 8, reviews: 27, rating: 4.6, ads: 'keine' },
  { key: 'stahlform', name: 'Stahlform Metallbau', owner: 'Oliver Wagner', trades: 'Metallbau', city: 'Hamburg-Eidelstedt', phone: '040 66969117', domain: 'stahlform-metallbau.example', stage: 'nicht_verkauft', score: 8, reviews: 15, rating: 4.5, ads: 'bis 06/2026 (1)' },
  { key: 'markisa', name: 'Markisa Sonnenschutz', owner: 'Ines Lorenz', trades: 'Sonnenschutz', city: 'Berlin-Steglitz', phone: '030 23125118', domain: 'markisa-sonnenschutz.example', stage: 'recherchiert', score: 8, reviews: 41, rating: 4.7, ads: 'läuft (6)' },
  { key: 'weiss', name: 'Badmanufaktur Weißenfels', owner: 'Christian Weißenfels', trades: 'Bad und Sanitär', city: 'München-Schwabing', phone: '089 99998119', domain: 'badmanufaktur-weissenfels.example', stage: 'geprueft', score: 8, reviews: 66, rating: 4.8, ads: 'läuft (8)', pixel: true },
  { key: 'lindenhof', name: 'Gartenbau Am Lindenhof', owner: 'Susanne Brandl', trades: 'Gartenbau', city: 'Frankfurt-Bockenheim', phone: '069 90009120', domain: 'gartenbau-lindenhof.example', stage: 'sperrliste', score: 7, reviews: 12, rating: 4.2, ads: 'keine' },
  { key: 'hagen', name: 'Pool und Wellness Hagen', owner: 'Tobias Hagen', trades: 'Pool', city: 'Hamburg-Blankenese', phone: '040 66969121', domain: 'pool-wellness-hagen.example', stage: 'recherchiert', score: 7, reviews: 29, rating: 4.9, ads: 'läuft (14)' },
  { key: 'sommer', name: 'Küchenatelier Sommer', owner: 'Katrin Sommer', trades: 'Küchen', city: 'Berlin-Charlottenburg', phone: '030 23125122', domain: 'kuechenatelier-sommer.example', stage: 'follow_up', score: 7, reviews: 88, rating: 4.8, ads: 'läuft (11)' },
  { key: 'fuchs', name: 'Dachbau Fuchsberg', owner: 'Michael Fuchsberg', trades: 'Dach', city: 'München-Giesing', phone: '089 99998123', domain: 'dachbau-fuchsberg.example', stage: 'recherchiert', score: 6, reviews: 47, rating: 4.6, ads: 'keine' },
  { key: 'werkstueck', name: 'Tischlerei Werkstück', owner: 'Felix Schröder', trades: 'Tischlerei', city: 'Frankfurt-Riedberg', phone: '069 90009124', domain: 'tischlerei-werkstueck.example', stage: 'recherchiert', score: 6, reviews: 21, rating: 5, ads: 'Tag' },
  { key: 'glashaus', name: 'Glashaus Nord Wintergartenbau', owner: 'Birgit Janssen', trades: 'Wintergärten', city: 'Hamburg-Volksdorf', phone: '040 66969125', domain: 'glashaus-nord.example', stage: 'geprueft', score: 6, reviews: 74, rating: 4.7, ads: 'läuft (3)' },
];

const { db, close } = openDb(path.join(dataDir, 'crm.sqlite'));
seedPlaybooks(db);

const ids = new Map<string, number>();
LEADS.forEach((l, i) => {
  const e164 = normalizePhone(l.phone);
  const row = db
    .insert(leads)
    .values({
      placeId: `demo-${l.key}`,
      sortOrder: i + 1,
      score: l.score,
      name: l.name,
      owner: l.owner,
      trades: l.trades,
      city: l.city,
      phoneE164: e164,
      phoneDisplay: formatPhoneDisplay(e164),
      website: `https://${l.domain}/`,
      mapsUrl: `https://maps.example/?q=${encodeURIComponent(l.name)}`,
      impressumUrl: `https://${l.domain}/impressum`,
      reviews: l.reviews,
      rating: l.rating,
      adsStatus: l.ads,
      metaPixel: l.pixel ?? false,
      bookingTool: l.booking ?? false,
      stage: l.stage,
      stageChangedAt: at(3, '11:00'),
      disqualifyReason: l.stage === 'ungeeignet' ? 'Nur Großprojekte, keine Privatkunden' : null,
      createdAt: at(20, '09:00'),
    })
    .returning({ id: leads.id })
    .get();
  ids.set(l.key, row.id);
});
const id = (key: string) => {
  const v = ids.get(key);
  if (v === undefined) throw new Error(`unknown demo lead ${key}`);
  return v;
};

// Follow-ups: one overdue, the rest upcoming.
const nextContact: [string, number, string][] = [
  ['nordlicht', 1, '15:30'], ['farbwerk', -1, '09:00'], ['balkenhaus', -2, '10:30'], ['adler', -3, '08:00'], ['sommer', -4, '16:00'],
];
for (const [key, ago, time] of nextContact) db.update(leads).set({ nextContactAt: at(ago, time) }).where(eq(leads.id, id(key))).run();

// Appointments: when they were set (stats), when they take place (list) and what happened (sales funnel).
const appts: [string, 'setting' | 'closing' | 'closing2', number, string, number, string, AppointmentOutcome | null][] = [
  ['lichtraum', 'setting', 2, '11:20', -1, '14:00', null],
  ['gruenform', 'setting', 6, '10:05', 4, '15:00', 'stattgefunden'],
  ['stufenwerk', 'setting', 9, '13:40', 7, '10:00', 'stattgefunden'],
  ['stufenwerk', 'closing', 4, '11:10', -3, '11:00', null],
  ['waermewerk', 'setting', 13, '09:25', 11, '16:00', 'stattgefunden'],
  ['waermewerk', 'closing', 9, '16:20', 6, '10:00', 'stattgefunden'],
  ['stahlform', 'setting', 11, '14:15', 9, '09:00', 'stattgefunden'],
  ['stahlform', 'closing', 8, '17:05', 5, '14:00', 'stattgefunden'],
  ['adler', 'setting', 7, '15:50', 5, '13:00', 'nicht_erschienen'],
  ['sommer', 'setting', 5, '10:35', 3, '17:00', 'verschoben'],
];
for (const [key, kind, setAgo, setTime, ago, time, outcome] of appts) {
  db.insert(appointments)
    .values({ leadId: id(key), kind, startsAt: at(ago, time), createdAt: at(setAgo, setTime), outcome, updatedAt: outcome ? at(ago, '18:00') : null })
    .run();
}

// Background calling volume for the stats view: three weeks, slowly ramping up.
let sidCounter = 1;
const sid = (prefix: 'CA' | 'RE') => `${prefix}${(sidCounter++).toString(16).padStart(32, '0')}`;
const called = LEADS.filter((l) => !['recherchiert', 'sperrliste'].includes(l.stage) && l.key !== 'hansen').map((l) => id(l.key));
for (let ago = 15; ago >= 1; ago--) {
  const n = Math.round(9 + (15 - ago) * 0.9 + rand() * 6);
  for (let i = 0; i < n; i++) {
    const outcome = pick<Outcome>(['angenommen', 46], ['nicht_angenommen', 28], ['besetzt', 13], ['aufgelegt', 8], ['fehlgeschlagen', 5]);
    const disposition: Disposition | null =
      outcome === 'angenommen' ? pick<Disposition>(['entscheider', 48], ['sekretariat', 52]) : outcome === 'fehlgeschlagen' ? null : 'nicht_erreicht';
    const minute = 8 * 60 + Math.floor(rand() * 9 * 60);
    db.insert(calls)
      .values({
        callSid: sid('CA'),
        leadId: called[Math.floor(rand() * called.length)] ?? called[0],
        direction: 'outbound',
        startedAt: at(ago, `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`),
        outcome,
        durationS: outcome === 'angenommen' ? 35 + Math.floor(rand() * 380) : null,
        disposition,
      })
      .run();
  }
}

// Stage history for the sales leads.
const stageHistory: [string, Stage, Stage, number][] = [
  ['lichtraum', 'geprueft', 'setting_termin', 2], ['gruenform', 'setting_termin', 'qualifiziert', 4], ['stufenwerk', 'qualifiziert', 'closing_call', 4],
  ['waermewerk', 'closing_call', 'verkauft', 6], ['stahlform', 'closing_call', 'nicht_verkauft', 5], ['adler', 'setting_termin', 'follow_up', 5],
];
for (const [key, from, to, ago] of stageHistory) {
  db.insert(activities).values({ leadId: id(key), type: 'stage_change', meta: JSON.stringify({ from, to }), createdAt: at(ago, '16:30') }).run();
}

// The featured lead: a full story from research to a booked appointment.
const hansen = id('hansen');
const playbookId = (slug: string) => {
  const pb = db.select().from(playbooks).where(eq(playbooks.slug, slug)).get();
  if (!pb) throw new Error(`playbook ${slug} missing`);
  return pb;
};
const callsDir = path.join(dataDir, 'calls');
const audio = path.resolve('tests/fixtures/demo/recording.mp3');

function recording(callSid: string, callId: number | null, kind: 'anruf' | 'mailbox', startedAt: string, seconds: number, transcript: string) {
  const recordingSid = sid('RE');
  const wall = new Intl.DateTimeFormat('en-GB', { timeZone: GERMANY_TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .format(new Date(startedAt))
    .replaceAll(':', '');
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: GERMANY_TZ }).format(new Date(startedAt));
  const rel = `${day}/${wall}_${kind}_${recordingSid}.mp3`;
  fs.mkdirSync(path.join(callsDir, day), { recursive: true });
  fs.copyFileSync(audio, path.join(callsDir, rel));
  fs.writeFileSync(path.join(callsDir, rel.replace(/\.mp3$/, '.md')), `# Küchenwerk Hansen\n\n${transcript.trim()}\n`);
  db.insert(recordings)
    .values({
      recordingSid,
      callSid,
      callId,
      leadId: hansen,
      kind,
      region: kind === 'anruf' ? 'ie1' : 'us1',
      path: rel,
      seconds,
      channels: kind === 'anruf' ? 2 : 1,
      transcriptPath: rel.replace(/\.mp3$/, '.md'),
      createdAt: startedAt,
    })
    .run();
}

function call(startedAt: string, outcome: Outcome | null, durationS: number | null, disposition: Disposition | null, direction: 'outbound' | 'inbound' = 'outbound') {
  const callSid = sid('CA');
  const row = db
    .insert(calls)
    .values({ callSid, leadId: hansen, direction, startedAt, outcome, durationS, disposition, recorded: durationS !== null })
    .returning({ id: calls.id })
    .get();
  return { callSid, callId: row.id };
}

function run(slug: string, callId: number, createdAt: string, updatedAt: string, answers: Answers) {
  const pb = playbookId(slug);
  db.insert(playbookRuns)
    .values({ leadId: hansen, callId, playbookId: pb.id, playbookVersion: pb.version, answers: JSON.stringify(answers), createdAt, updatedAt })
    .run();
}

db.insert(activities).values({ leadId: hansen, type: 'stage_change', meta: JSON.stringify({ from: 'recherchiert', to: 'geprueft' }), createdAt: at(6, '10:15') }).run();
db.insert(activities)
  .values({ leadId: hansen, type: 'note', body: 'Google Ads laufen seit März. Anfragen nur über ein Kontaktformular, kein Online-Termin.', createdAt: at(6, '10:12') })
  .run();

call(at(4, '09:12'), 'nicht_angenommen', null, 'nicht_erreicht');

const gk = call(at(3, '14:05'), 'angenommen', 48, 'sekretariat');
recording(gk.callSid, gk.callId, 'anruf', at(3, '14:05'), 48, `
[0:00] **Lead:** Küchenwerk Hansen, Kröger, guten Tag.
[0:03] **Ich:** Guten Tag, hier ist Lena Vogt. Ich würde gern kurz mit Herrn Hansen sprechen.
[0:08] **Lead:** Der ist gerade auf einer Montage. Worum geht es denn?
[0:12] **Ich:** Um die Anfragen für Ihre Küchen. Das bespreche ich am besten direkt mit ihm. Wann erreiche ich ihn gut?
[0:21] **Lead:** Morgens ab halb acht ist er meistens im Studio, bevor die Teams rausfahren.
[0:27] **Ich:** Prima, dann melde ich mich morgen früh. Vielen Dank, Frau Kröger.
`);
run('gatekeeper', gk.callId, at(3, '14:05'), at(3, '14:07'), {
  gk_ton: true,
  gk_ergebnis: 'rueckrufzeit',
  gk_rueckruf_zeit: 'Morgens ab 7:30 Uhr im Studio',
  gk_name_vorzimmer: 'Frau Kröger, Büro',
});

const vm = call(at(3, '16:41'), null, 22, null, 'inbound');
recording(vm.callSid, vm.callId, 'mailbox', at(3, '16:41'), 22, `
[0:00] **Anrufer:** Ja, hallo, hier ist Kröger vom Küchenwerk Hansen. Sie hatten heute Mittag angerufen.
[0:06] **Anrufer:** Herr Hansen ist morgen ab halb acht im Studio, dann erreichen Sie ihn am besten direkt. Danke, tschüss.
`);

call(at(2, '07:34'), 'besetzt', null, 'nicht_erreicht');

const dm = call(at(1, '07:41'), 'angenommen', 372, 'entscheider');
recording(dm.callSid, dm.callId, 'anruf', at(1, '07:41'), 372, `
[0:00] **Lead:** Hansen.
[0:02] **Ich:** Guten Morgen Herr Hansen, Lena Vogt hier. Ich erwische Sie wahrscheinlich zwischen zwei Terminen, oder?
[0:11] **Ich:** Ich habe gesehen, dass Sie Google-Anzeigen für Ihre Maßküchen schalten. Kann es sein, dass von den Anfragen einiges nach dem Angebot einfach versandet?
[0:22] **Lead:** Ehrlich gesagt ja. Wir schreiben viele Angebote, und wer sich nicht meldet, bei dem fasse ich selten nach.
[0:31] **Ich:** Wer fasst nach, wenn auf ein Angebot zwei Wochen keine Antwort kommt?
[0:36] **Lead:** Ich selbst, wenn ich abends noch Zeit habe. Also eher selten.
[1:40] **Ich:** Genau da setze ich an: Anfrage, Terminbuchung und Nachfassen laufen automatisch. Haben Sie die Tage dreißig Minuten, dann zeige ich Ihnen, wie das bei Ihnen aussehen würde?
[1:52] **Lead:** Übermorgen früh ginge, halb zehn. Dann ist auch Frau Kröger aus dem Büro dabei.
[1:58] **Ich:** Perfekt, ich trage es ein und schicke Ihnen gleich die Bestätigung.
`);
run('opening', dm.callId, at(1, '07:41'), at(1, '07:48'), {
  op_aufhaenger: 'anzeigen',
  op_hook_antwort: 'ja',
  op_auftragswert: 28000,
  op_quote: 3,
  op_nachfassen: 'Er selbst, abends, eher selten',
  op_optional: 'Fast alles über Google Ads, ca. 1.500 € im Monat. Ausgelastet bis März.',
  op_luecke: { checked: true, note: 'Angebote über 25.000 € werden kaum nachgefasst' },
});

db.insert(appointments)
  .values({ leadId: hansen, kind: 'setting', startsAt: at(-2, '09:30'), createdAt: at(1, '07:49'), note: 'Video-Call mit Herrn Hansen und Frau Kröger: Anfragen, Termine, Nachfassen' })
  .run();
db.insert(activities)
  .values({ leadId: hansen, type: 'stage_change', meta: JSON.stringify({ from: 'geprueft', to: 'setting_termin' }), createdAt: at(1, '07:50') })
  .run();
db.update(leads).set({ stageChangedAt: at(1, '07:50') }).where(eq(leads.id, hansen)).run();
db.insert(activities)
  .values({
    leadId: hansen,
    type: 'note',
    body: 'Rund 40 Anfragen im Monat über Google Ads. Abschlussquote 3 von 10, Nachfassen fehlt. Frau Kröger im Büro ist beim Termin dabei.',
    createdAt: at(1, '07:52'),
  })
  .run();

close();
console.log(`seeded demo data in ${dataDir} (${toIsoUtc(new Date())})`);
