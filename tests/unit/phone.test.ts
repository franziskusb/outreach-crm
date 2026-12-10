import { describe, expect, it } from 'vitest';
import { formatPhoneDisplay, normalizePhone } from '@/lib/phone';

describe('normalizePhone', () => {
  it.each([
    ['+49 8153 123456', '+498153123456'],
    ['08153 123456', '+498153123456'],
    ['+49 (0)8153-12 34 56', '+498153123456'],
    ['0049 351 1234567', '+493511234567'],
    ['+4915112345678', '+4915112345678'],
  ])('%s -> %s', (raw, e164) => expect(normalizePhone(raw)).toBe(e164));
  it('returns null for junk', () => {
    expect(normalizePhone('')).toBeNull();
    expect(normalizePhone('abc')).toBeNull();
    expect(normalizePhone(undefined)).toBeNull();
  });
});

describe('formatPhoneDisplay', () => {
  it.each([
    ['+493511234567', '0351 1234567'],
    ['+4915112345678', '0151 12345678'],
    ['+498153123456', '08153 123456'],
    ['+49301234567', '030 1234567'],
  ])('%s -> %s', (e164, display) => expect(formatPhoneDisplay(e164)).toBe(display));
});
