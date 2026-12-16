import { tagsResponse } from '@/lib/api';
import { getDb } from '@/server/db/client';
import { handle, respond } from '@/server/http';
import { listTags } from '@/server/tags';

export const dynamic = 'force-dynamic';

export function GET() {
  return handle(() => respond(tagsResponse, { tags: listTags(getDb()) }));
}
