import { leadIdParams, timelineResponse } from '@/lib/api';
import { getDb } from '@/server/db/client';
import { handle, readParams, respond } from '@/server/http';
import { getLead } from '@/server/leads';
import { resolvePendingOutcomes } from '@/server/outcomes';
import { leadTimeline } from '@/server/timeline';

export const dynamic = 'force-dynamic';

export function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = readParams(await ctx.params, leadIdParams);
    const db = getDb();
    getLead(db, id);
    await resolvePendingOutcomes(db, id);
    return respond(timelineResponse, { items: leadTimeline(db, id) });
  });
}
