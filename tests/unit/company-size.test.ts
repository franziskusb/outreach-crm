import { expect, it } from 'vitest';
import { EURO } from '@/lib/company-size';

it('EURO keeps the currency sign below and above one million', () => {
  expect((277_410).toLocaleString('de-DE', EURO)).toMatch(/^277\.410\s€$/);
  expect((7_220_000).toLocaleString('de-DE', EURO)).toMatch(/^7\.220\.000\s€$/);
  expect((277_410).toLocaleString('en-GB', EURO)).toBe('€277,410');
});
