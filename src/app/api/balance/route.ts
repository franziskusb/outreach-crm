import { balanceResponse } from '@/lib/api';
import { handle, respond } from '@/server/http';
import { balanceSchema, twilioJson } from '@/server/twilio';

export const dynamic = 'force-dynamic';

export function GET() {
  return handle(async () => {
    // The balance is account-wide and only served by US1.
    const b = await twilioJson('us1', 'Balance.json', balanceSchema);
    return respond(balanceResponse, { balance: Number(b.balance), currency: b.currency });
  });
}
