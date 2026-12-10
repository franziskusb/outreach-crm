/**
 * Deploy the Twilio Functions (functions/*.js) with their env (caller ID, shared secret, client identity, voicemail
 * greeting), create API keys and the IE1 TwiML App, point our number at the incoming function.
 * Changes live Twilio config: run only on purpose, with --yes.
 *
 *   pnpm deploy:twilio +49301234567 --yes
 *
 * Inbound stays in US1, see README.
 */
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config, isTestRun } from '../src/config';
import { getDb } from '../src/server/db/client';
import { parseEnvFile, readEnvFiles } from '../src/server/secrets';
import { getSettings } from '../src/server/settings';

const arg = process.argv[2];
if (!arg?.startsWith('+') || !process.argv.includes('--yes')) {
  console.error('Aufruf: pnpm deploy:twilio +49… --yes');
  process.exit(1);
}
const number: string = arg;
if (isTestRun()) throw new Error('Kein Deploy im Testmodus');

// New keys are written back to the first env file; the others are only read.
const [firstEnvFile] = config.twilioEnvFiles;
if (!firstEnvFile) throw new Error('TWILIO_ENV_FILES ist leer');
const ENV_FILE: string = firstEnvFile;
const env: Record<string, string> = Object.fromEntries(parseEnvFile(fs.readFileSync(ENV_FILE, 'utf8')));
const all = Object.fromEntries(readEnvFiles(config.twilioEnvFiles));
const SID = required(all, 'TWILIO_ACCOUNT_SID');
const US1_AUTH = basic(SID, required(all, 'TWILIO_AUTH_TOKEN'));
const IE1_AUTH = basic(SID, required(all, 'TWILIO_IE1_AUTH_TOKEN'));
const settings = getSettings(getDb());
const greeting = settings.meName
  ? `Hallo, hier ist ${settings.meName}. Ich bin gerade im Gespräch. Bitte hinterlassen Sie Ihren Namen und Ihre Nummer, ich rufe Sie zurück.`
  : 'Hallo, ich bin gerade im Gespräch. Bitte hinterlassen Sie Ihren Namen und Ihre Nummer, ich rufe Sie zurück.';
const API = `https://api.twilio.com/2010-04-01/Accounts/${SID}`;
const IE_API = `https://api.dublin.ie1.twilio.com/2010-04-01/Accounts/${SID}`;
const SL = 'https://serverless.twilio.com/v1';

function required(vars: Record<string, string>, key: string): string {
  const v = vars[key]?.trim();
  if (!v) throw new Error(`${key} fehlt`);
  return v;
}
function basic(user: string, pass: string) {
  return `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`;
}

type Json = Record<string, unknown>;
async function call(method: 'GET' | 'POST', url: string, auth: string, body?: URLSearchParams | FormData): Promise<Json> {
  const res = await fetch(url, { method, headers: { Authorization: auth }, body: body ?? null });
  if (res.status >= 300) {
    // Status and a short body only; request headers carry the credentials.
    throw new Error(`${method} ${url}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  }
  const data: unknown = await res.json();
  if (typeof data !== 'object' || data === null) throw new Error(`${url}: unerwartete Antwort`);
  return Object.fromEntries(Object.entries(data));
}
const get = (url: string, auth = US1_AUTH) => call('GET', url, auth);
const post = (url: string, data: Record<string, string>, auth = US1_AUTH) => call('POST', url, auth, new URLSearchParams(data));
const list = (j: Json, key: string): Json[] => {
  const v = j[key];
  return Array.isArray(v) ? v.filter((x): x is Json => typeof x === 'object' && x !== null) : [];
};
const str = (j: Json | undefined, key: string): string => {
  const v = j?.[key];
  if (typeof v !== 'string') throw new Error(`Feld ${key} fehlt`);
  return v;
};

async function main() {
  const services = list(await get(`${SL}/Services`), 'services');
  const svc =
    services.find((s) => s.unique_name === config.twilioServiceName) ??
    (await post(`${SL}/Services`, { UniqueName: config.twilioServiceName, FriendlyName: config.twilioServiceName, IncludeCredentials: 'true' }));
  const S = str(svc, 'sid');
  const existing = new Map(list(await get(`${SL}/Services/${S}/Functions`), 'functions').map((f) => [str(f, 'friendly_name'), str(f, 'sid')]));
  const versions: string[] = [];
  for (const name of ['call', 'incoming', 'voicemail']) {
    const fsid = existing.get(name) ?? str(await post(`${SL}/Services/${S}/Functions`, { FriendlyName: name }), 'sid');
    const form = new FormData();
    form.append('Path', `/${name}`);
    form.append('Visibility', 'public');
    form.append('Content', new Blob([fs.readFileSync(path.join('functions', `${name}.js`))], { type: 'application/javascript' }), `${name}.js`);
    versions.push(str(await call('POST', `https://serverless-upload.twilio.com/v1/Services/${S}/Functions/${fsid}/Versions`, US1_AUTH, form), 'sid'));
  }
  const buildBody = new URLSearchParams({ Runtime: 'node22', Dependencies: JSON.stringify([{ name: 'twilio', version: '5.3.0' }]) });
  versions.forEach((v) => buildBody.append('FunctionVersions', v));
  const build = await call('POST', `${SL}/Services/${S}/Builds`, US1_AUTH, buildBody);
  let status = '';
  while (status !== 'completed' && status !== 'failed') {
    await new Promise((r) => setTimeout(r, 3000));
    status = str(await get(`${SL}/Services/${S}/Builds/${str(build, 'sid')}/Status`), 'status');
  }
  if (status === 'failed') throw new Error('Build fehlgeschlagen');

  const envs = list(await get(`${SL}/Services/${S}/Environments`), 'environments');
  const e = envs.find((x) => x.unique_name === 'prod') ?? (await post(`${SL}/Services/${S}/Environments`, { UniqueName: 'prod', DomainSuffix: 'prod' }));
  const E = str(e, 'sid');
  const vars = new Map(list(await get(`${SL}/Services/${S}/Environments/${E}/Variables`), 'variables').map((v) => [str(v, 'key'), str(v, 'sid')]));
  const secret = all.DIALER_SECRET || randomBytes(18).toString('base64url');
  env.DIALER_SECRET = secret;
  const functionVars = [
    ['CALLER_ID', number],
    ['DIALER_SECRET', secret],
    ['CLIENT_IDENTITY', settings.twilioIdentity],
    ['VOICEMAIL_GREETING', greeting],
  ] as const;
  for (const [key, value] of functionVars) {
    const vsid = vars.get(key);
    if (vsid) await post(`${SL}/Services/${S}/Environments/${E}/Variables/${vsid}`, { Value: value });
    else await post(`${SL}/Services/${S}/Environments/${E}/Variables`, { Key: key, Value: value });
  }
  await post(`${SL}/Services/${S}/Environments/${E}/Deployments`, { BuildSid: str(build, 'sid') });
  const base = `https://${str(e, 'domain_name')}`;

  // API key + TwiML App in IE1, so browser calls are processed in Ireland.
  if (!all.TWILIO_API_KEY) {
    const k = await post(`${IE_API}/Keys.json`, { FriendlyName: config.twilioServiceName }, IE1_AUTH);
    env.TWILIO_API_KEY = str(k, 'sid');
    env.TWILIO_API_SECRET = str(k, 'secret');
  }
  const apps = list(await get(`${IE_API}/Applications.json?FriendlyName=${encodeURIComponent(config.twilioServiceName)}`, IE1_AUTH), 'applications');
  const appData = { FriendlyName: config.twilioServiceName, VoiceUrl: `${base}/call`, VoiceMethod: 'POST' };
  const app = apps[0]
    ? await post(`${IE_API}/Applications/${str(apps[0], 'sid')}.json`, appData, IE1_AUTH)
    : await post(`${IE_API}/Applications.json`, appData, IE1_AUTH);
  env.TWILIO_TWIML_APP_SID = str(app, 'sid');

  // Our number: off the SIP trunk, onto the incoming function.
  const pn = list(await get(`${API}/IncomingPhoneNumbers.json?PhoneNumber=${encodeURIComponent(number)}`), 'incoming_phone_numbers')[0];
  if (!pn) throw new Error(`Nummer ${number} nicht gefunden`);
  console.log('Nummer vorher:', JSON.stringify({ sid: pn.sid, trunk_sid: pn.trunk_sid, voice_url: pn.voice_url, voice_application_sid: pn.voice_application_sid }));
  await post(`${API}/IncomingPhoneNumbers/${str(pn, 'sid')}.json`, { TrunkSid: '', VoiceApplicationSid: '', VoiceUrl: `${base}/incoming`, VoiceMethod: 'POST' });
  // Inbound stays in US1: with VoiceRegion=ie1 the carrier never delivered calls to this number (tested 10.12.).
  await post(`https://routes.twilio.com/v2/PhoneNumbers/${encodeURIComponent(number)}`, { VoiceRegion: 'us1', FriendlyName: config.twilioServiceName });
  if (!all.TWILIO_US1_API_KEY) {
    const k = await post(`${API}/Keys.json`, { FriendlyName: `${config.twilioServiceName}-incoming` });
    env.TWILIO_US1_API_KEY = str(k, 'sid');
    env.TWILIO_US1_API_SECRET = str(k, 'secret');
  }
  env.CALLER_ID = number;
  env.TWILIO_SERVICE_SID = S;
  fs.writeFileSync(ENV_FILE, Object.entries(env).map(([k, v]) => `${k}=${v.trim()}\n`).join(''), { mode: 0o600 });
  console.log('Deployt:', base);
}

void main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
