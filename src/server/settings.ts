// Effective settings: DB value (edited in the UI) > env var (.env.local) > neutral default.
import fs from 'node:fs';
import path from 'node:path';
import { config } from '@/config';
import { formatPhoneDisplay } from '@/lib/phone';
import { nowIso } from '@/lib/time';
import {
  SETTING_KEYS,
  settingsPatchSchema,
  settingsSchema,
  type SettingKey,
  type Settings,
  type SettingSource,
  type TwilioStatus,
} from '@/lib/settings';
import type { Db } from './db/client';
import { leads, settings as settingsTable } from './db/schema';
import { readEnvFiles, TWILIO_SECRET_KEYS } from './secrets';

const ENV_VARS: Record<SettingKey, string> = {
  meName: 'DIALER_ME_NAME',
  twilioIdentity: 'TWILIO_IDENTITY',
  testLeadName: 'TEST_LEAD_NAME',
  testLeadPhone: 'TEST_LEAD_PHONE',
  testLeadDisplay: 'TEST_LEAD_DISPLAY',
  sheetId: 'LEADS_SHEET_ID',
  sheetRange: 'LEADS_SHEET_RANGE',
  gogAccount: 'GOG_ACCOUNT',
  transcribePython: 'TRANSCRIBE_PYTHON',
  language: 'DIALER_LANGUAGE',
};

/** Env value or neutral default, as resolved by config.ts. */
export function envSettings(): Settings {
  const lang = process.env.DIALER_LANGUAGE?.trim();
  return {
    meName: config.meName,
    twilioIdentity: config.twilioIdentity,
    testLeadName: config.testLead.name,
    testLeadPhone: config.testLead.phone,
    testLeadDisplay: config.testLead.phoneDisplay,
    sheetId: config.sheetId,
    sheetRange: config.sheetRange,
    gogAccount: config.gogAccount,
    transcribePython: config.transcribePython,
    language: lang === 'de' || lang === 'en' ? lang : 'auto',
  };
}

function storedSettings(db: Db): Partial<Settings> {
  const out: Record<string, unknown> = {};
  for (const row of db.select().from(settingsTable).all()) {
    try {
      out[row.key] = JSON.parse(row.value);
    } catch {
      // A broken row falls back to env, like an unknown key.
    }
  }
  const valid: Partial<Settings> = {};
  for (const key of SETTING_KEYS) {
    const parsed = settingsSchema.shape[key].safeParse(out[key]);
    if (parsed.success) Object.assign(valid, { [key]: parsed.data });
  }
  return valid;
}

export function getSettings(db: Db): Settings {
  return { ...envSettings(), ...storedSettings(db) };
}

export function settingSources(db: Db): Record<SettingKey, SettingSource> {
  const stored = storedSettings(db);
  return Object.fromEntries(
    SETTING_KEYS.map((k) => [k, k in stored ? 'db' : process.env[ENV_VARS[k]]?.trim() ? 'env' : 'default']),
  ) as Record<SettingKey, SettingSource>;
}

/** Validates the changed fields, stores them and applies side effects (the test lead). */
export function saveSettings(db: Db, patch: unknown): Settings {
  const parsed = settingsPatchSchema.parse(patch);
  db.transaction(() => {
    for (const [key, value] of Object.entries(parsed)) {
      const json = JSON.stringify(value);
      db.insert(settingsTable)
        .values({ key, value: json })
        .onConflictDoUpdate({ target: settingsTable.key, set: { value: json, updatedAt: nowIso() } })
        .run();
    }
  });
  const next = getSettings(db);
  syncTestLead(db, next);
  return next;
}

export const TEST_PLACE_ID = 'test';

/** The test lead exists only while a test phone is set; without one it is hidden, not deleted (calls may point to it). */
export function syncTestLead(db: Db, s: Settings): void {
  if (!s.testLeadPhone) return;
  const values = {
    placeId: TEST_PLACE_ID,
    isTest: true,
    sortOrder: 0,
    name: s.testLeadName,
    trades: 'Test',
    phoneE164: s.testLeadPhone,
    phoneDisplay: s.testLeadDisplay || formatPhoneDisplay(s.testLeadPhone),
  };
  db.insert(leads).values(values).onConflictDoUpdate({ target: leads.placeId, set: values }).run();
}

/** What a new user still has to set up in the Twilio env files: key names and presence only, never values. */
export function twilioStatus(): TwilioStatus {
  const vars = readEnvFiles(config.twilioEnvFiles);
  const rel = (f: string) => {
    const r = path.relative(config.repoRoot, f);
    return r.startsWith('..') ? f : r;
  };
  return {
    callerId: vars.get('CALLER_ID') || null,
    envFiles: config.twilioEnvFiles.map((f) => ({ path: rel(f), exists: fs.existsSync(f) })),
    keys: TWILIO_SECRET_KEYS.map((name) => ({ name, present: Boolean(vars.get(name)) })),
  };
}
