import { appointmentInput, leadIdParams, leadResponse } from '@/lib/api';
import { getDb } from '@/server/db/client';
import { handle, readBody, readParams, respond } from '@/server/http';
import { addAppointment } from '@/server/leads';

export const dynamic = 'force-dynamic';

export function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = readParams(await ctx.params, leadIdParams);
    const input = await readBody(req, appointmentInput);
    return respond(leadResponse, { lead: addAppointment(getDb(), id, input) });
  });
}
