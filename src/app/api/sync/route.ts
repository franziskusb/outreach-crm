import { syncResponse } from '@/lib/api';
import { getDb } from '@/server/db/client';
import { handle, respond } from '@/server/http';
import { syncRecordings } from '@/server/sync';

export const dynamic = 'force-dynamic';

export function POST() {
  return handle(async () => respond(syncResponse, { new: await syncRecordings(getDb()) }));
}
