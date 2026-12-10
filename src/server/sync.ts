// Pull new recordings from both Twilio regions into <DATA_DIR>/calls/<day>/ and the DB.
import fs from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { paths } from '@/config';
import { REGIONS, type Region } from '@/lib/domain';
import { normalizePhone } from '@/lib/phone';
import { recordingFileName, recordingKind, shouldFetchRecording, SPEAKERS_BY_KIND } from '@/lib/recordings';
import { toIsoUtc } from '@/lib/time';
import type { Db } from './db/client';
import { calls, leads, recordings } from './db/schema';
import { findLeadByPhone } from './leads';
import { resolvePendingOutcomes } from './outcomes';
import { getSettings } from './settings';
import { transcribeAsync } from './transcribe';
import { callSchema, recordingListSchema, twilioGet, twilioJson, type TwilioRecording } from './twilio';

const p2 = (n: number) => String(n).padStart(2, '0');
/** Folder and file names use the Mac's local time, like the original Python version. */
function localParts(d: Date) {
  return {
    day: `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`,
    time: `${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`,
  };
}

async function ensureCall(db: Db, region: Region, rec: TwilioRecording, createdAt: string) {
  const known = db.select().from(calls).where(eq(calls.callSid, rec.call_sid)).get();
  if (known) return known;
  // Not in the callmap, so it came in from outside: a callback or a voicemail.
  const info = await twilioJson(region, `Calls/${rec.call_sid}.json`, callSchema);
  const from = normalizePhone(info.from ?? '');
  const lead = from ? findLeadByPhone(db, from) : undefined;
  return db
    .insert(calls)
    .values({
      callSid: rec.call_sid,
      leadId: lead?.id ?? null,
      direction: 'inbound',
      fromNumber: from,
      startedAt: createdAt,
      outcome: rec.channels === 2 ? 'angenommen' : null,
      recorded: true,
    })
    .returning()
    .get();
}

async function importRecording(db: Db, region: Region, rec: TwilioRecording): Promise<void> {
  const created = new Date(rec.date_created);
  const createdAt = toIsoUtc(created);
  const call = await ensureCall(db, region, rec, createdAt);
  // Calls from the browser callmap carry their direction; calls first seen here (fromNumber set) do not.
  const fromCallmap = call.fromNumber === null;
  const kind = recordingKind({ knownDirection: fromCallmap ? call.direction : null, channels: rec.channels });
  const { day, time } = localParts(created);
  const dir = path.join(paths.calls, day);
  fs.mkdirSync(dir, { recursive: true });
  const existing = fs.readdirSync(dir).find((f) => f.endsWith(`_${rec.sid}.mp3`));
  const fileName = existing ?? recordingFileName(time, kind, rec.sid);
  const file = path.join(dir, fileName);
  if (!existing) {
    const res = await twilioGet(region, `Recordings/${rec.sid}.mp3?RequestedChannels=${rec.channels || 1}`, 60_000);
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  const lead = call.leadId ? db.select().from(leads).where(eq(leads.id, call.leadId)).get() : undefined;
  // Sidecar for transcribe.py (title and channel speakers).
  fs.writeFileSync(
    file.replace(/\.mp3$/, '.json'),
    JSON.stringify({
      call_sid: rec.call_sid,
      recording_sid: rec.sid,
      place_id: lead?.placeId ?? '',
      name: lead?.name ?? call.fromNumber ?? '',
      from: call.fromNumber ?? '',
      at: createdAt,
      kind,
      speakers: SPEAKERS_BY_KIND[kind],
      seconds: rec.duration,
      region,
    }),
  );
  db.insert(recordings)
    .values({
      recordingSid: rec.sid,
      callSid: rec.call_sid,
      callId: call.id,
      leadId: call.leadId,
      kind,
      region,
      path: `${day}/${fileName}`,
      seconds: rec.duration,
      channels: rec.channels || 1,
      createdAt,
    })
    .onConflictDoNothing()
    .run();
  db.update(calls).set({ recorded: true }).where(eq(calls.id, call.id)).run();
  if (!fs.existsSync(file.replace(/\.mp3$/, '.md'))) transcribeAsync(file, getSettings(db).transcribePython);
}

let running: Promise<number> | null = null;

/** Returns the number of new recordings. Concurrent calls share one run. */
export function syncRecordings(db: Db): Promise<number> {
  running ??= (async () => {
    try {
      let added = 0;
      for (const region of REGIONS) {
        const { recordings: list } = await twilioJson(region, 'Recordings.json?PageSize=100', recordingListSchema);
        for (const rec of list) {
          if (!shouldFetchRecording(rec)) continue;
          if (db.select({ id: recordings.id }).from(recordings).where(eq(recordings.recordingSid, rec.sid)).get()) continue;
          await importRecording(db, region, rec);
          added += 1;
        }
      }
      await resolvePendingOutcomes(db);
      return added;
    } finally {
      running = null;
    }
  })();
  return running;
}
