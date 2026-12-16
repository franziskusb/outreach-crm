import { describe, expect, it } from 'vitest';
import { fromGooglePeriods, germanClock, groupWeek, isOpen, nextChange, type OpeningHours } from '@/lib/opening-hours';

const p = (day: number, hour: number, minute = 0) => ({ day, hour, minute });
// Mon-Fri 08:00-12:00 and 14:00-17:30.
const week: OpeningHours = fromGooglePeriods(
  [1, 2, 3, 4, 5].flatMap((d) => [
    { open: p(d, 8), close: p(d, 12) },
    { open: p(d, 14), close: p(d, 17, 30) },
  ]),
);
const open = (iso: string, hours: OpeningHours | null = week) => isOpen(hours, germanClock(new Date(iso)));

describe('fromGooglePeriods', () => {
  it('maps Sunday to 7 and splits at midnight', () => {
    expect(fromGooglePeriods([{ open: p(0, 22), close: p(1, 2) }])).toEqual([
      { day: 1, open: '00:00', close: '02:00' },
      { day: 7, open: '22:00', close: '24:00' },
    ]);
    expect(fromGooglePeriods([{ open: p(6, 0), close: p(1, 0) }])).toEqual([
      { day: 6, open: '00:00', close: '24:00' },
      { day: 7, open: '00:00', close: '24:00' },
    ]);
  });
  it('reads a missing close as always open', () => {
    const always = fromGooglePeriods([{ open: p(0, 0) }]);
    expect(always).toHaveLength(7);
    expect(open('2026-12-13T23:30:00Z', always)).toBe(true);
    expect(nextChange(always, new Date('2026-12-14T10:00:00Z'))).toBeNull();
  });
});

describe('isOpen', () => {
  it('uses Germany time, not the zone of the browser', () => {
    expect(open('2026-12-14T06:59:00Z')).toBe(false);
    expect(open('2026-12-14T07:00:00Z')).toBe(true);
    expect(open('2026-07-06T06:00:00Z')).toBe(true);
  });
  it('is closed at lunch, at closing time and on Sunday', () => {
    expect(open('2026-12-14T11:00:00Z')).toBe(false);
    expect(open('2026-12-14T16:30:00Z')).toBe(false);
    expect(open('2026-12-13T10:00:00Z')).toBe(false);
  });
  it('is null without opening hours', () => {
    expect(open('2026-12-14T10:00:00Z', null)).toBeNull();
  });
});

describe('nextChange', () => {
  const next = (iso: string, hours = week) => nextChange(hours, new Date(iso));
  it('gives the closing time when open and the next opening when closed', () => {
    expect(next('2026-12-14T10:00:00Z')).toBe('2026-12-14T11:00:00Z');
    expect(next('2026-12-14T11:30:00Z')).toBe('2026-12-14T13:00:00Z');
    expect(next('2026-12-18T17:00:00Z')).toBe('2026-12-21T07:00:00Z');
  });
  it('joins periods across midnight', () => {
    expect(next('2026-12-13T22:00:00Z', fromGooglePeriods([{ open: p(0, 22), close: p(1, 2) }]))).toBe('2026-12-14T01:00:00Z');
  });
  it('is null when nothing is ever open', () => {
    expect(next('2026-12-14T10:00:00Z', [])).toBeNull();
  });
});

it('groups days with the same hours', () => {
  expect(groupWeek([...week, { day: 6, open: '09:00', close: '13:00' }])).toEqual([
    { from: 1, to: 5, times: '08:00–12:00, 14:00–17:30' },
    { from: 6, to: 6, times: '09:00–13:00' },
  ]);
});
