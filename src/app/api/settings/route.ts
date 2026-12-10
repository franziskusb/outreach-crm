import { settingsPatchSchema, settingsResponse } from '@/lib/settings';
import { getDb } from '@/server/db/client';
import { handle, readBody, respond } from '@/server/http';
import { getSettings, saveSettings, settingSources, twilioStatus } from '@/server/settings';

export const dynamic = 'force-dynamic';

function current() {
  const db = getDb();
  return respond(settingsResponse, { settings: getSettings(db), sources: settingSources(db), twilio: twilioStatus() });
}

export function GET() {
  return handle(current);
}

export function PATCH(req: Request) {
  return handle(async () => {
    saveSettings(getDb(), await readBody(req, settingsPatchSchema));
    return current();
  });
}
