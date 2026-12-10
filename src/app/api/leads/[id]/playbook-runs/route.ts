import { createRunInput, leadIdParams, playbookRunResponse, playbookRunsResponse } from '@/lib/api';
import { getDb } from '@/server/db/client';
import { handle, readBody, readParams, respond } from '@/server/http';
import { getLead } from '@/server/leads';
import { createRun, listRuns } from '@/server/playbooks';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export function GET(_req: Request, ctx: Ctx) {
  return handle(async () => {
    const { id } = readParams(await ctx.params, leadIdParams);
    const db = getDb();
    getLead(db, id);
    return respond(playbookRunsResponse, { runs: listRuns(db, id) });
  });
}

export function POST(req: Request, ctx: Ctx) {
  return handle(async () => {
    const { id } = readParams(await ctx.params, leadIdParams);
    const db = getDb();
    getLead(db, id);
    return respond(playbookRunResponse, { run: createRun(db, id, await readBody(req, createRunInput)) }, 201);
  });
}
