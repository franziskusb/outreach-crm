import { playbookIdParams, playbookInput, playbookResponse } from '@/lib/api';
import { getDb } from '@/server/db/client';
import { handle, readBody, readParams, respond } from '@/server/http';
import { savePlaybook } from '@/server/playbooks';

export const dynamic = 'force-dynamic';

export function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = readParams(await ctx.params, playbookIdParams);
    return respond(playbookResponse, { playbook: savePlaybook(getDb(), id, await readBody(req, playbookInput)) });
  });
}
