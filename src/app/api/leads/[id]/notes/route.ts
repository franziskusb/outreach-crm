import { leadIdParams, noteInput, okSchema } from '@/lib/api';
import { getDb } from '@/server/db/client';
import { handle, readBody, readParams, respond } from '@/server/http';
import { addNote } from '@/server/leads';

export const dynamic = 'force-dynamic';

export function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = readParams(await ctx.params, leadIdParams);
    const { body } = await readBody(req, noteInput);
    addNote(getDb(), id, body);
    return respond(okSchema, { ok: true });
  });
}
