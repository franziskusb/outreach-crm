import { playbookInput, playbookResponse, playbooksResponse } from '@/lib/api';
import { getDb } from '@/server/db/client';
import { handle, readBody, respond } from '@/server/http';
import { createPlaybook, listPlaybooks } from '@/server/playbooks';
import { getSettings } from '@/server/settings';

export const dynamic = 'force-dynamic';

export function GET() {
  return handle(() => respond(playbooksResponse, { playbooks: listPlaybooks(getDb()), me: { name: getSettings(getDb()).meName } }));
}

export function POST(req: Request) {
  return handle(async () => respond(playbookResponse, { playbook: createPlaybook(getDb(), await readBody(req, playbookInput)) }, 201));
}
