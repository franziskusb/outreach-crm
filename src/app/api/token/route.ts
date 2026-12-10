import { config, isTestRun } from '@/config';
import { tokenResponse } from '@/lib/api';
import { fail, handle, respond } from '@/server/http';
import { createTokens } from '@/server/twilio';

export const dynamic = 'force-dynamic';

export function GET() {
  if (isTestRun()) return fail('Im Testmodus gibt es kein Twilio-Token', 403);
  return handle(() => respond(tokenResponse, { ...createTokens(), edge: config.twilioEdge }));
}
