import { appointmentIdParams, appointmentOutcomeInput, appointmentResponse } from '@/lib/api';
import { getDb } from '@/server/db/client';
import { handle, readBody, readParams, respond } from '@/server/http';
import { setAppointmentOutcome } from '@/server/leads';

export const dynamic = 'force-dynamic';

export function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = readParams(await ctx.params, appointmentIdParams);
    const input = await readBody(req, appointmentOutcomeInput);
    return respond(appointmentResponse, { appointment: setAppointmentOutcome(getDb(), id, input) });
  });
}
