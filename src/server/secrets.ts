// Twilio secrets, parsed from the env files on first use. Never logged, never sent to the client
// except the short-lived access tokens and the DIALER_SECRET that /call checks.
import fs from 'node:fs';
import { z } from 'zod';
import { config } from '@/config';

const secretsSchema = z.object({
  TWILIO_ACCOUNT_SID: z.string().startsWith('AC'),
  TWILIO_AUTH_TOKEN: z.string().min(1),
  TWILIO_IE1_AUTH_TOKEN: z.string().min(1),
  TWILIO_API_KEY: z.string().startsWith('SK'),
  TWILIO_API_SECRET: z.string().min(1),
  TWILIO_US1_API_KEY: z.string().startsWith('SK'),
  TWILIO_US1_API_SECRET: z.string().min(1),
  TWILIO_TWIML_APP_SID: z.string().startsWith('AP'),
  CALLER_ID: z.string().startsWith('+'),
  DIALER_SECRET: z.string().min(1),
});
export type TwilioSecrets = z.infer<typeof secretsSchema>;
export const TWILIO_SECRET_KEYS = Object.keys(secretsSchema.shape) as (keyof TwilioSecrets)[];

export function parseEnvFile(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i < 1) continue;
    out.set(t.slice(0, i).trim(), t.slice(i + 1).trim().replace(/^["']|["']$/g, ''));
  }
  return out;
}

export function readEnvFiles(files: readonly string[]): Map<string, string> {
  const merged = new Map<string, string>();
  for (const file of files) {
    if (!fs.existsSync(file)) continue;
    for (const [k, v] of parseEnvFile(fs.readFileSync(file, 'utf8'))) if (!merged.has(k)) merged.set(k, v);
  }
  return merged;
}

let cached: TwilioSecrets | null = null;

export function twilioSecrets(): TwilioSecrets {
  if (cached) return cached;
  const parsed = secretsSchema.safeParse(Object.fromEntries(readEnvFiles(config.twilioEnvFiles)));
  if (!parsed.success) {
    // Only key names, never values.
    const missing = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Twilio env incomplete: ${missing}`);
  }
  cached = parsed.data;
  return cached;
}
