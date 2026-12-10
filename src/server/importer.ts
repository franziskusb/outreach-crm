// One-time (idempotent) import of the Python-era data: sheet rows, places.jsonl and data/calls/**.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { count, eq, isNull, and } from 'drizzle-orm';
import { z } from 'zod';
import { LEGACY_PHASE_TO_STAGE, OUTCOME_LABEL, OUTCOMES, RECORDING_KINDS, type Outcome, type RecordingKind } from '@/lib/domain';
import { formatPhoneDisplay, normalizePhone } from '@/lib/phone';
import { GERMANY_TZ, normalizeTimestamp, wallTimeToUtc } from '@/lib/time';
import type { Db } from './db/client';
import { activities, calls, leads, recordings } from './db/schema';
import { findLeadByPhone } from './leads';
import { getSettings, syncTestLead } from './settings';

const SHEET_COLUMNS = {
  score: 'Score',
  phase: 'Phase',
  name: 'Betrieb',
  owner: 'Inhaber',
  trade: 'Gewerk',
  city: 'Ort',
  phone: 'Telefon',
  website: 'Website',
  reviews: 'Bewertungen',
  rating: 'Sterne',
  ads: 'Google Ads',
  meta: 'Meta',
  booking: 'Online-Termin',
  note: 'Notiz',
  next: 'Nächster Kontakt',
  placeId: 'Place ID',
} as const;
type SheetField = keyof typeof SHEET_COLUMNS;

const placeSchema = z.object({
  place: z.object({
    id: z.string(),
    internationalPhoneNumber: z.string().nullish(),
    websiteUri: z.string().nullish(),
    googleMapsUri: z.string().nullish(),
  }),
  site: z.object({ impressum_url: z.string().nullable().optional() }).nullable().optional(),
  gads: z.object({ status: z.string().nullable().optional() }).nullable().optional(),
});
type PlaceRecord = z.infer<typeof placeSchema>;

const legacyMetaSchema = z.object({
  call_sid: z.string(),
  recording_sid: z.string().optional(),
  place_id: z.string().optional().default(''),
  from: z.string().optional(),
  at: z.string().optional(),
  kind: z.enum(RECORDING_KINDS).optional(),
  seconds: z.union([z.string(), z.number()]).optional(),
  direction: z.string().optional(),
});
const callmapLineSchema = z.object({
  call_sid: z.string(),
  place_id: z.string().optional().default(''),
  direction: z.string().optional(),
  record: z.string().optional(),
  at: z.string(),
});
const outcomesSchema = z.record(z.string(), z.object({ outcome: z.string(), seconds: z.number().nullable().optional() }));
const resultLineSchema = z.object({
  place_id: z.string(),
  phase: z.string().optional(),
  note: z.string().optional(),
  next: z.string().optional(),
  saved_at: z.string(),
});

export type ImportCounts = { leads: number; calls: number; recordings: number; activities: number };

const toInt = (v: string | undefined) => {
  const n = Number.parseInt((v ?? '').replace(/\D/g, ''), 10);
  return Number.isFinite(n) ? n : null;
};
const toFloat = (v: string | undefined) => {
  const n = Number.parseFloat((v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const blank = (v: string | undefined) => (v?.trim() ? v.trim() : null);
const hash = (s: string) => createHash('sha1').update(s).digest('hex').slice(0, 12);

function readLines(file: string): unknown[] {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .filter((l) => l.trim())
    .map((l): unknown => JSON.parse(l));
}

export function loadPlaces(file: string): Map<string, PlaceRecord> {
  const out = new Map<string, PlaceRecord>();
  for (const raw of readLines(file)) {
    const rec = placeSchema.safeParse(raw);
    if (rec.success) out.set(rec.data.place.id, rec.data);
  }
  return out;
}

/** "11.12.2026 14:00" or "11.12.2026" (Germany time) -> UTC, else null. */
function parseGermanDate(v: string): string | null {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:,?\s+(\d{1,2}):(\d{2}))?/.exec(v.trim());
  if (!m) return null;
  const [, d, mo, y, h = '9', mi = '00'] = m;
  return wallTimeToUtc(`${y}-${mo?.padStart(2, '0')}-${d?.padStart(2, '0')}T${h.padStart(2, '0')}:${mi}`, GERMANY_TZ);
}

function importSheet(db: Db, rows: readonly (readonly string[])[], places: Map<string, PlaceRecord>) {
  const [header, ...body] = rows;
  if (!header) return;
  const index = (field: SheetField) => header.indexOf(SHEET_COLUMNS[field]);
  if (index('placeId') < 0 || index('name') < 0) throw new Error('Sheet header is missing "Place ID" or "Betrieb"');
  const cell = (row: readonly string[], field: SheetField) => {
    const i = index(field);
    return i >= 0 ? row[i] : undefined;
  };

  body.forEach((row, i) => {
    const placeId = blank(cell(row, 'placeId'));
    const name = blank(cell(row, 'name'));
    if (!placeId || !name) return;
    const place = places.get(placeId);
    const sheetPhone = blank(cell(row, 'phone'));
    const phoneE164 = normalizePhone(place?.place.internationalPhoneNumber) ?? normalizePhone(sheetPhone);
    const sheetWebsite = blank(cell(row, 'website'));
    const data = {
      sortOrder: i + 1,
      score: toInt(cell(row, 'score')),
      name,
      owner: blank(cell(row, 'owner')),
      trades: blank(cell(row, 'trade')),
      city: blank(cell(row, 'city')),
      phoneE164,
      phoneDisplay: sheetPhone ?? formatPhoneDisplay(phoneE164),
      website: place?.place.websiteUri ?? (sheetWebsite ? `https://${sheetWebsite.replace(/^https?:\/\//, '')}` : null),
      mapsUrl: place?.place.googleMapsUri ?? null,
      impressumUrl: place?.site?.impressum_url ?? null,
      reviews: toInt(cell(row, 'reviews')),
      rating: toFloat(cell(row, 'rating')),
      adsStatus: blank(cell(row, 'ads')) ?? place?.gads?.status ?? null,
      metaPixel: cell(row, 'meta') === 'ja',
      bookingTool: cell(row, 'booking') === 'ja',
    };
    const nextRaw = blank(cell(row, 'next'));
    const nextContactAt = nextRaw ? parseGermanDate(nextRaw) : null;
    // Stage and next contact only on first import; afterwards the CRM owns them.
    const lead = db
      .insert(leads)
      .values({
        placeId,
        ...data,
        stage: LEGACY_PHASE_TO_STAGE[cell(row, 'phase')?.trim() ?? ''] ?? 'recherchiert',
        nextContactAt,
      })
      .onConflictDoUpdate({ target: leads.placeId, set: data })
      .returning({ id: leads.id })
      .get();
    const note = blank(cell(row, 'note'));
    const texts = [note, nextRaw && !nextContactAt ? `Nächster Kontakt laut Sheet: ${nextRaw}` : null];
    for (const text of texts) {
      if (!text) continue;
      db.insert(activities)
        .values({ leadId: lead.id, type: 'note', body: text, sourceKey: `sheet-note:${placeId}:${hash(text)}` })
        .onConflictDoNothing()
        .run();
    }
  });
}

function leadIdByPlace(db: Db, placeId: string): number | null {
  if (!placeId) return null;
  return db.select({ id: leads.id }).from(leads).where(eq(leads.placeId, placeId)).get()?.id ?? null;
}

function importCallmap(db: Db, callsDir: string) {
  for (const raw of readLines(path.join(callsDir, 'callmap.jsonl'))) {
    const m = callmapLineSchema.safeParse(raw);
    if (!m.success) continue;
    const startedAt = normalizeTimestamp(m.data.at);
    if (!startedAt) continue;
    db.insert(calls)
      .values({
        callSid: m.data.call_sid,
        leadId: leadIdByPlace(db, m.data.place_id),
        direction: m.data.direction === 'inbound' ? 'inbound' : 'outbound',
        startedAt,
        recorded: m.data.record === '1',
      })
      .onConflictDoNothing()
      .run();
  }
}

function importOutcomes(db: Db, callsDir: string) {
  const file = path.join(callsDir, 'outcomes.json');
  if (!fs.existsSync(file)) return;
  const parsed = outcomesSchema.safeParse(JSON.parse(fs.readFileSync(file, 'utf8')));
  if (!parsed.success) return;
  const byLabel = new Map<string, Outcome>(OUTCOMES.map((o) => [OUTCOME_LABEL[o], o]));
  for (const [callSid, value] of Object.entries(parsed.data)) {
    const outcome = byLabel.get(value.outcome);
    if (!outcome) continue;
    db.update(calls)
      .set({ outcome, durationS: value.seconds ?? null })
      .where(and(eq(calls.callSid, callSid), isNull(calls.outcome)))
      .run();
  }
}

const RECORDING_FILE = /^(\d{6})_(anruf|rueckruf|mailbox)_(RE[0-9a-f]+)\.mp3$/;

function importRecordings(db: Db, callsDir: string) {
  if (!fs.existsSync(callsDir)) return;
  for (const day of fs.readdirSync(callsDir).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort()) {
    for (const file of fs.readdirSync(path.join(callsDir, day)).sort()) {
      const match = RECORDING_FILE.exec(file);
      if (!match) continue;
      const [, hhmmss = '', fileKind, recordingSid = ''] = match;
      const metaFile = path.join(callsDir, day, file.replace(/\.mp3$/, '.json'));
      if (!fs.existsSync(metaFile)) continue;
      const meta = legacyMetaSchema.safeParse(JSON.parse(fs.readFileSync(metaFile, 'utf8')));
      if (!meta.success) continue;
      const m = meta.data;
      const kind: RecordingKind = m.kind ?? (fileKind === 'anruf' || fileKind === 'rueckruf' ? fileKind : 'mailbox');
      // Old files without "at" were named in the Mac's local time.
      const createdAt =
        (m.at ? normalizeTimestamp(m.at) : null) ??
        normalizeTimestamp(`${day}T${hhmmss.slice(0, 2)}:${hhmmss.slice(2, 4)}:${hhmmss.slice(4, 6)}`);
      if (!createdAt) continue;
      const from = normalizePhone(m.from);
      const leadId = leadIdByPlace(db, m.place_id) ?? (from ? (findLeadByPhone(db, from)?.id ?? null) : null);
      const seconds = m.seconds === undefined ? null : Number(m.seconds) || null;
      db.insert(calls)
        .values({
          callSid: m.call_sid,
          leadId,
          direction: kind === 'anruf' ? 'outbound' : 'inbound',
          fromNumber: kind === 'anruf' ? null : from,
          startedAt: createdAt,
          outcome: kind === 'mailbox' ? null : 'angenommen',
          durationS: seconds,
          recorded: true,
        })
        .onConflictDoNothing()
        .run();
      const call = db.select().from(calls).where(eq(calls.callSid, m.call_sid)).get();
      if (!call) continue;
      if (call.leadId === null && leadId !== null) db.update(calls).set({ leadId }).where(eq(calls.id, call.id)).run();
      if (!call.recorded) db.update(calls).set({ recorded: true }).where(eq(calls.id, call.id)).run();
      const md = file.replace(/\.mp3$/, '.md');
      db.insert(recordings)
        .values({
          recordingSid: m.recording_sid ?? recordingSid,
          callSid: m.call_sid,
          callId: call.id,
          leadId: leadId ?? call.leadId,
          kind,
          path: `${day}/${file}`,
          seconds,
          channels: kind === 'mailbox' ? 1 : 2,
          transcriptPath: fs.existsSync(path.join(callsDir, day, md)) ? `${day}/${md}` : null,
          createdAt,
        })
        .onConflictDoNothing()
        .run();
    }
  }
}

function importResults(db: Db, callsDir: string) {
  if (!fs.existsSync(callsDir)) return;
  for (const day of fs.readdirSync(callsDir)) {
    for (const raw of readLines(path.join(callsDir, day, 'calls.jsonl'))) {
      const r = resultLineSchema.safeParse(raw);
      if (!r.success) continue;
      const leadId = leadIdByPlace(db, r.data.place_id);
      const createdAt = normalizeTimestamp(r.data.saved_at);
      if (!leadId || !createdAt) continue;
      const parts = [r.data.phase, r.data.note].filter(Boolean).join(': ');
      const body = `Ergebnis (alt): ${parts}${r.data.next ? ` · Nächster Kontakt: ${r.data.next}` : ''}`;
      db.insert(activities)
        .values({ leadId, type: 'note', body, createdAt, sourceKey: `legacy-result:${r.data.place_id}:${createdAt}` })
        .onConflictDoNothing()
        .run();
    }
  }
}

export function countRows(db: Db): ImportCounts {
  const n = (t: typeof leads | typeof calls | typeof recordings | typeof activities) =>
    db.select({ n: count() }).from(t).get()?.n ?? 0;
  return { leads: n(leads), calls: n(calls), recordings: n(recordings), activities: n(activities) };
}

export function importAll(
  db: Db,
  input: { sheetRows: readonly (readonly string[])[]; placesFile: string; callsDir: string },
): ImportCounts {
  const places = loadPlaces(input.placesFile);
  db.transaction(() => {
    syncTestLead(db, getSettings(db));
    importSheet(db, input.sheetRows, places);
    importCallmap(db, input.callsDir);
    importRecordings(db, input.callsDir);
    importOutcomes(db, input.callsDir);
    importResults(db, input.callsDir);
  });
  return countRows(db);
}
