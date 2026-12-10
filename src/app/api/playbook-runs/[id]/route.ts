import { playbookIdParams, playbookRunResponse, updateRunInput } from '@/lib/api';
import { getDb } from '@/server/db/client';
import { handle, readBody, readParams, respond } from '@/server/http';
import { updateRun } from '@/server/playbooks';

export const dynamic = 'force-dynamic';

export function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = readParams(await ctx.params, playbookIdParams);
    return respond(playbookRunResponse, { run: updateRun(getDb(), id, await readBody(req, updateRunInput)) });
  });
}
