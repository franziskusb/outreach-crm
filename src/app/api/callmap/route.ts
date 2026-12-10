import { callmapInput, okSchema } from '@/lib/api';
import { getDb } from '@/server/db/client';
import { handle, readBody, respond } from '@/server/http';
import { mapCall } from '@/server/leads';

export const dynamic = 'force-dynamic';

export function POST(req: Request) {
  return handle(async () => {
    mapCall(getDb(), await readBody(req, callmapInput));
    return respond(okSchema, { ok: true });
  });
}
