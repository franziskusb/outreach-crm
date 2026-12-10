import { and, eq, gte, isNull } from 'drizzle-orm';
import { TWILIO_STATUS_TO_OUTCOME } from '@/lib/domain';
import { toIsoUtc } from '@/lib/time';
import type { Db } from './db/client';
import { calls } from './db/schema';
import { callListSchema, twilioJson } from './twilio';

/** Status of the leg to the lead (child of our browser call in IE1). Stored once final. */
export async function resolveOutcome(db: Db, callSid: string): Promise<void> {
  const { calls: children } = await twilioJson('ie1', `Calls.json?ParentCallSid=${callSid}`, callListSchema);
  const child = children[0];
  const outcome = child ? TWILIO_STATUS_TO_OUTCOME[child.status] : undefined;
  if (!child || !outcome) return; // still ringing or unknown
  db.update(calls)
    .set({ outcome, durationS: child.duration || null })
    .where(eq(calls.callSid, callSid))
    .run();
}

/** Resolve open outbound calls of the last week; errors (offline, no Twilio env) are ignored. */
export async function resolvePendingOutcomes(db: Db, leadId?: number): Promise<void> {
  const since = toIsoUtc(new Date(Date.now() - 7 * 86400_000));
  const pending = db
    .select({ callSid: calls.callSid })
    .from(calls)
    .where(
      and(
        eq(calls.direction, 'outbound'),
        isNull(calls.outcome),
        gte(calls.startedAt, since),
        leadId === undefined ? undefined : eq(calls.leadId, leadId),
      ),
    )
    .all();
  await Promise.all(pending.map((p) => resolveOutcome(db, p.callSid).catch(() => undefined)));
}
