import { leadIdParams, leadResponse, tagInput } from '@/lib/api';
import { getDb } from '@/server/db/client';
import { handle, readBody, readParams, respond } from '@/server/http';
import { addLeadTag, removeLeadTag } from '@/server/tags';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export function POST(req: Request, ctx: Ctx) {
  return handle(async () => {
    const { id } = readParams(await ctx.params, leadIdParams);
    const { name } = await readBody(req, tagInput);
    return respond(leadResponse, { lead: addLeadTag(getDb(), id, name) });
  });
}

export function DELETE(req: Request, ctx: Ctx) {
  return handle(async () => {
    const { id } = readParams(await ctx.params, leadIdParams);
    const { name } = await readBody(req, tagInput);
    return respond(leadResponse, { lead: removeLeadTag(getDb(), id, name) });
  });
}
