import { describe, expect, it } from 'vitest';
import { de } from '@/lib/i18n/de';
import { en } from '@/lib/i18n/en';
import { isMessageKey, pickLanguage, translate, type MessageKey } from '@/lib/i18n';
import { settingsSchema } from '@/lib/settings';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('dictionaries', () => {
  const keys = Object.keys(de) as MessageKey[];
  it('every key exists and is non-empty in both languages', () => {
    expect(Object.keys(en).sort()).toEqual([...keys].sort());
    for (const k of keys) {
      expect(de[k].trim(), `de ${k}`).not.toBe('');
      expect(en[k].trim(), `en ${k}`).not.toBe('');
    }
  });
  it('both languages use the same placeholders', () => {
    for (const k of keys) expect(placeholders(en[k]), k).toEqual(placeholders(de[k]));
  });
  it('contains no em dashes', () => {
    for (const k of keys) {
      expect(de[k], k).not.toContain('\u2014');
      expect(en[k], k).not.toContain('\u2014');
    }
  });
  it('settings validation messages are dictionary keys', () => {
    const r = settingsSchema.safeParse({});
    expect(r.success).toBe(false);
    const bad = settingsSchema.safeParse({
      meName: 'x'.repeat(200), twilioIdentity: 'a b', testLeadName: '', testLeadPhone: '0151', testLeadDisplay: '',
      sheetId: 'a/b', sheetRange: '', gogAccount: 'nope', transcribePython: '', language: 'auto',
    });
    expect(bad.success).toBe(false);
    for (const issue of bad.error?.issues ?? []) expect(isMessageKey(issue.message), issue.message).toBe(true);
  });
});

describe('translate', () => {
  it('fills placeholders and keeps unknown ones', () => {
    expect(translate('de', 'list.countMany', { n: 3 })).toBe('3 Leads');
    expect(translate('en', 'table.page', { page: 2, pages: 5 })).toContain('2');
    expect(translate('en', 'table.page', {})).toContain('{page}');
  });
});

describe('pickLanguage', () => {
  it('cookie beats setting beats browser language', () => {
    expect(pickLanguage({ cookie: 'en', setting: 'de', acceptLanguage: 'de-DE' })).toBe('en');
    expect(pickLanguage({ cookie: null, setting: 'de', acceptLanguage: 'en-US' })).toBe('de');
    expect(pickLanguage({ setting: 'auto', acceptLanguage: 'de-AT,de;q=0.9' })).toBe('de');
  });
  it('falls back to English', () => {
    expect(pickLanguage({ acceptLanguage: 'fr-FR,fr' })).toBe('en');
    expect(pickLanguage({ cookie: 'xx' })).toBe('en');
    expect(pickLanguage({})).toBe('en');
  });
});
