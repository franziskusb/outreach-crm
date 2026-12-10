import { statsResponse } from '@/lib/api';
import { getDb } from '@/server/db/client';
import { handle, respond } from '@/server/http';
import { computeStats } from '@/server/stats';

export const dynamic = 'force-dynamic';

export function GET() {
  return handle(() => respond(statsResponse, computeStats(getDb())));
}
