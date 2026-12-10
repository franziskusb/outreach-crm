import { leadIdParams, leadResponse, updateLeadInput } from '@/lib/api';
import { getDb } from '@/server/db/client';
import { handle, readBody, readParams, respond } from '@/server/http';
import { getLead, updateLead } from '@/server/leads';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export function GET(_req: Request, ctx: Ctx) {
  return handle(async () => {
    const { id } = readParams(await ctx.params, leadIdParams);
    return respond(leadResponse, { lead: getLead(getDb(), id) });
  });
}

export function PATCH(req: Request, ctx: Ctx) {
  return handle(async () => {
    const { id } = readParams(await ctx.params, leadIdParams);
    const input = await readBody(req, updateLeadInput);
    return respond(leadResponse, { lead: updateLead(getDb(), id, input) });
  });
}
