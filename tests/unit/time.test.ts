import { describe, expect, it } from 'vitest';
import { formatDateTime, isDue, normalizeTimestamp, utcToWallTime, wallTimeToUtc } from '@/lib/time';

describe('time helpers', () => {
  it('converts Germany wall time to UTC in winter and summer', () => {
    expect(wallTimeToUtc('2026-12-11T14:00', 'Europe/Berlin')).toBe('2026-12-11T13:00:00Z');
    expect(wallTimeToUtc('2026-07-01T14:00', 'Europe/Berlin')).toBe('2026-07-01T12:00:00Z');
    expect(wallTimeToUtc('2026-12-11T14:00', 'Asia/Bangkok')).toBe('2026-12-11T07:00:00Z');
    expect(wallTimeToUtc('morgen', 'Europe/Berlin')).toBeNull();
  });
  it('round-trips UTC to wall time', () => {
    expect(utcToWallTime('2026-12-11T13:00:00Z', 'Europe/Berlin')).toBe('2026-12-11T14:00');
    expect(utcToWallTime('2026-12-11T13:00:00Z', 'Asia/Bangkok')).toBe('2026-12-11T20:00');
  });
  it('normalizes offset and naive timestamps', () => {
    expect(normalizeTimestamp('2026-12-10T12:09:33+00:00')).toBe('2026-12-10T12:09:33Z');
    expect(normalizeTimestamp('2026-12-10T18:41:34', 'Asia/Bangkok')).toBe('2026-12-10T11:41:34Z');
  });
  it('formats in Germany time', () => {
    expect(formatDateTime('2026-12-10T11:41:34Z', 'de')).toBe('10.12.26, 12:41');
  });
  it('detects due contacts', () => {
    const now = new Date('2026-12-10T12:00:00Z');
    expect(isDue('2026-12-10T11:59:00Z', now)).toBe(true);
    expect(isDue('2026-12-10T12:01:00Z', now)).toBe(false);
    expect(isDue(null, now)).toBe(false);
  });
});
