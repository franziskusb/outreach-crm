import { leadsResponse } from '@/lib/api';
import { getDb } from '@/server/db/client';
import { handle, respond } from '@/server/http';
import { listLeads } from '@/server/leads';

export const dynamic = 'force-dynamic';

export function GET() {
  return handle(() => respond(leadsResponse, { leads: listLeads(getDb()) }));
}
