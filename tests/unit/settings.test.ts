import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { settingsSchema } from '@/lib/settings';
import { openDb } from '@/server/db/client';
import { leads } from '@/server/db/schema';
import { listLeads } from '@/server/leads';
import { envSettings, getSettings, saveSettings, settingSources, syncTestLead } from '@/server/settings';

const freshDb = () => openDb(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'crm-settings-')), 'crm.sqlite'));

describe('settings precedence', () => {
  it('uses env values, then neutral defaults', () => {
    const { db, close } = freshDb();
    const s = getSettings(db);
    expect(s.meName).toBe('Max Mustermann');
    expect(s.testLeadPhone).toBe('+4915112345678');
    expect(s.sheetId).toBe('');
    expect(s.twilioIdentity).toBe('dialer');
    expect(s.transcribePython).toBe('python3');
    expect(settingSources(db)).toMatchObject({ meName: 'env', sheetId: 'default', twilioIdentity: 'default' });
    close();
  });

  it('a saved DB value wins over env and only touches the saved keys', () => {
    const { db, close } = freshDb();
    saveSettings(db, { meName: 'Erika Beispiel' });
    expect(getSettings(db)).toMatchObject({ meName: 'Erika Beispiel', testLeadPhone: envSettings().testLeadPhone });
    expect(settingSources(db)).toMatchObject({ meName: 'db', testLeadPhone: 'env' });
    close();
  });
});

describe('settings validation', () => {
  it('rejects bad phones, emails, identities and unknown keys', () => {
    const { db, close } = freshDb();
    expect(() => saveSettings(db, { testLeadPhone: '0151 123' })).toThrow(ZodError);
    expect(() => saveSettings(db, { gogAccount: 'not-an-email' })).toThrow(ZodError);
    expect(() => saveSettings(db, { twilioIdentity: 'has space' })).toThrow(ZodError);
    expect(() => saveSettings(db, { bogus: 1 })).toThrow(ZodError);
    expect(getSettings(db).meName).toBe('Max Mustermann');
    close();
  });

  it('accepts E.164 or an empty phone, and messages are i18n keys', () => {
    expect(settingsSchema.shape.testLeadPhone.safeParse('+493012345678').success).toBe(true);
    expect(settingsSchema.shape.testLeadPhone.safeParse('').success).toBe(true);
    expect(settingsSchema.shape.testLeadPhone.safeParse('030 123').error?.issues[0]?.message).toBe('settings.error.phone');
  });
});

describe('test lead', () => {
  it('appears once a phone is set and hides when it is cleared', () => {
    const { db, close } = freshDb();
    syncTestLead(db, { ...getSettings(db), testLeadPhone: '' });
    saveSettings(db, { testLeadPhone: '' });
    expect(db.select().from(leads).where(eq(leads.isTest, true)).all()).toHaveLength(0);
    saveSettings(db, { testLeadPhone: '+493012345600', testLeadName: 'Probe' });
    expect(listLeads(db)[0]).toMatchObject({ isTest: true, name: 'Probe', phoneDisplay: '030 12345600' });
    saveSettings(db, { testLeadPhone: '' });
    expect(listLeads(db).some((l) => l.isTest)).toBe(false);
    close();
  });
});
