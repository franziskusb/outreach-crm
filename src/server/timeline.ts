import fs from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { paths } from '@/config';
import type { RecordingItem, TimelineItem } from '@/lib/api';
import { STAGES } from '@/lib/domain';
import { transcriptBody } from '@/lib/recordings';
import type { Db } from './db/client';
import { activities, appointments, calls, recordings, type RecordingRow } from './db/schema';
import { audioUrl } from './paths';
import { runSummaries } from './playbooks';

const stageMeta = z.object({ from: z.enum(STAGES).nullable().catch(null), to: z.enum(STAGES) });

function transcriptFor(db: Db, rec: RecordingRow, callsDir: string): string | null {
  const rel = rec.transcriptPath ?? rec.path.replace(/\.mp3$/, '.md');
  const file = path.join(callsDir, rel);
  if (!fs.existsSync(file)) return null;
  if (!rec.transcriptPath) db.update(recordings).set({ transcriptPath: rel }).where(eq(recordings.id, rec.id)).run();
  return transcriptBody(fs.readFileSync(file, 'utf8'));
}

function toRecordingItem(db: Db, rec: RecordingRow, callsDir: string): RecordingItem {
  return {
    sid: rec.recordingSid,
    kind: rec.kind,
    seconds: rec.seconds,
    audioUrl: audioUrl(rec.path),
    transcript: transcriptFor(db, rec, callsDir),
  };
}

/** Everything we know about a lead, newest first. */
export function leadTimeline(db: Db, leadId: number, callsDir: string = paths.calls): TimelineItem[] {
  const recs = db.select().from(recordings).where(eq(recordings.leadId, leadId)).all();
  const byCall = new Map<string, RecordingRow[]>();
  for (const r of recs) byCall.set(r.callSid, [...(byCall.get(r.callSid) ?? []), r]);

  const summaries = runSummaries(db, leadId);
  const summariesFor = (callId: number) => summaries.filter((s) => s.callId === callId).map((s) => s.summary);
  const items: TimelineItem[] = [];
  for (const s of summaries) {
    if (s.callId === null) items.push({ type: 'playbook', key: `run-${s.summary.runId}`, at: s.at, summary: s.summary });
  }
  for (const c of db.select().from(calls).where(eq(calls.leadId, leadId)).all()) {
    const own = (byCall.get(c.callSid) ?? []).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    byCall.delete(c.callSid);
    items.push({
      type: 'call',
      key: `call-${c.id}`,
      at: c.startedAt,
      callSid: c.callSid,
      direction: c.direction,
      outcome: c.outcome ?? (own.length ? 'angenommen' : null),
      durationS: c.durationS ?? own[0]?.seconds ?? null,
      disposition: c.disposition,
      recordings: own.map((r) => toRecordingItem(db, r, callsDir)),
      playbooks: summariesFor(c.id),
    });
  }
  // Recordings whose call row belongs to no lead (e.g. voicemail matched by number later).
  for (const [callSid, own] of byCall) {
    const first = own[0];
    if (!first) continue;
    items.push({
      type: 'call',
      key: `rec-${first.id}`,
      at: first.createdAt,
      callSid,
      direction: 'inbound',
      outcome: 'angenommen',
      durationS: first.seconds,
      disposition: null,
      recordings: own.map((r) => toRecordingItem(db, r, callsDir)),
      playbooks: [],
    });
  }
  for (const a of db.select().from(activities).where(eq(activities.leadId, leadId)).all()) {
    if (a.type === 'note') items.push({ type: 'note', key: `act-${a.id}`, at: a.createdAt, body: a.body });
    if (a.type === 'stage_change') {
      const meta = stageMeta.safeParse(JSON.parse(a.meta ?? '{}'));
      if (meta.success) {
        items.push({ type: 'stage_change', key: `act-${a.id}`, at: a.createdAt, ...meta.data, reason: a.body || null });
      }
    }
  }
  for (const ap of db.select().from(appointments).where(eq(appointments.leadId, leadId)).all()) {
    items.push({
      type: 'appointment',
      key: `appt-${ap.id}`,
      at: ap.createdAt,
      id: ap.id,
      kind: ap.kind,
      startsAt: ap.startsAt,
      note: ap.note,
      outcome: ap.outcome,
    });
  }
  return items.sort((a, b) => b.at.localeCompare(a.at));
}
