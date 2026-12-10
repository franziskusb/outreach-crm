// Twilio access: read-only REST calls per region and access tokens for the two browser devices.
// Region design (see README): outgoing calls are processed in IE1, the number and callbacks live in US1.
import twilio from 'twilio';
import { z } from 'zod';
import type { Region } from '@/lib/domain';
import { getDb } from './db/client';
import { twilioSecrets } from './secrets';
import { getSettings } from './settings';

const API_HOST: Record<Region, string> = {
  ie1: 'https://api.dublin.ie1.twilio.com',
  us1: 'https://api.twilio.com',
};

function authHeader(region: Region): string {
  const s = twilioSecrets();
  const token = region === 'ie1' ? s.TWILIO_IE1_AUTH_TOKEN : s.TWILIO_AUTH_TOKEN;
  return `Basic ${Buffer.from(`${s.TWILIO_ACCOUNT_SID}:${token}`).toString('base64')}`;
}

/** URL under /2010-04-01/Accounts/<sid>/ for the region. */
export function accountUrl(region: Region, rest: string): string {
  return `${API_HOST[region]}/2010-04-01/Accounts/${twilioSecrets().TWILIO_ACCOUNT_SID}/${rest}`;
}

export async function twilioGet(region: Region, rest: string, timeoutMs = 20_000): Promise<Response> {
  const res = await fetch(accountUrl(region, rest), {
    headers: { Authorization: authHeader(region) },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Twilio ${region} ${rest.split('?')[0]}: HTTP ${res.status}`);
  return res;
}

export async function twilioJson<S extends z.ZodType>(region: Region, rest: string, schema: S): Promise<z.output<S>> {
  const res = await twilioGet(region, rest);
  return schema.parse(await res.json()) as z.output<S>;
}

const numeric = z.union([z.string(), z.number(), z.null()]).transform((v) => (v === null ? 0 : Number(v) || 0));

export const recordingListSchema = z.object({
  recordings: z.array(
    z.object({
      sid: z.string(),
      call_sid: z.string(),
      status: z.string(),
      duration: numeric,
      channels: numeric,
      date_created: z.string(),
    }),
  ),
});
export type TwilioRecording = z.infer<typeof recordingListSchema>['recordings'][number];

export const callSchema = z.object({ from: z.string().nullable().optional(), status: z.string(), duration: numeric });
export const callListSchema = z.object({ calls: z.array(callSchema) });
export const balanceSchema = z.object({ balance: z.string(), currency: z.string() });

export function createTokens(): { token: string; tokenIn: string; key: string; callerId: string } {
  const s = twilioSecrets();
  const { AccessToken } = twilio.jwt;
  const ttl = 4 * 3600;
  const identity = getSettings(getDb()).twilioIdentity;
  const out = new AccessToken(s.TWILIO_ACCOUNT_SID, s.TWILIO_API_KEY, s.TWILIO_API_SECRET, {
    identity,
    ttl,
    region: 'ie1',
  });
  out.addGrant(new AccessToken.VoiceGrant({ outgoingApplicationSid: s.TWILIO_TWIML_APP_SID }));
  // Callbacks to our number arrive in US1, so a second token registers the incoming device there.
  const inbound = new AccessToken(s.TWILIO_ACCOUNT_SID, s.TWILIO_US1_API_KEY, s.TWILIO_US1_API_SECRET, {
    identity,
    ttl,
  });
  inbound.addGrant(new AccessToken.VoiceGrant({ incomingAllow: true }));
  return { token: out.toJwt(), tokenIn: inbound.toJwt(), key: s.DIALER_SECRET, callerId: s.CALLER_ID };
}
