import { z } from 'zod';
import { GERMANY_TZ, toIsoUtc, utcToWallTime, wallTimeToUtc } from './time';

const clockTime = z.string().regex(/^\d{2}:\d{2}$/);
/** One opening period on one weekday (1 = Monday, 7 = Sunday), Germany time. Never crosses midnight; "24:00" ends a day. */
export const openingHoursSchema = z.array(z.object({ day: z.number().int().min(1).max(7), open: clockTime, close: clockTime }));
export type OpeningHours = z.infer<typeof openingHoursSchema>;

const googlePoint = z.object({ day: z.number().int(), hour: z.number().int(), minute: z.number().int() });
/** Google Places `regularOpeningHours.periods`: day 0 = Sunday, no `close` = always open. */
export const googlePeriodsSchema = z.array(z.object({ open: googlePoint, close: googlePoint.optional() }));

const DAY = 24 * 60;
const WEEK = 7 * DAY;
const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

export function fromGooglePeriods(periods: z.infer<typeof googlePeriodsSchema>): OpeningHours {
  const at = (p: z.infer<typeof googlePoint>) => p.day * DAY + p.hour * 60 + p.minute;
  const out: OpeningHours = [];
  for (const { open, close } of periods) {
    let start = at(open);
    let end = close ? at(close) : start + WEEK;
    if (end <= start) end += WEEK;
    while (start < end) {
      const midnight = (Math.floor(start / DAY) + 1) * DAY;
      const stop = Math.min(end, midnight);
      const day = Math.floor(start / DAY) % 7;
      out.push({ day: day === 0 ? 7 : day, open: clock(start % DAY), close: stop === midnight ? '24:00' : clock(stop % DAY) });
      start = stop;
    }
  }
  return out.sort((a, b) => a.day - b.day || a.open.localeCompare(b.open));
}

export type GermanClock = { day: number; time: string };

/** Weekday and time in Germany. Compute it once per list, then call isOpen per lead. */
export function germanClock(now: Date): GermanClock {
  const [date = '', time = ''] = utcToWallTime(toIsoUtc(now), GERMANY_TZ).split('T');
  return { day: new Date(`${date}T00:00:00Z`).getUTCDay() || 7, time };
}

/** null when the opening hours are unknown. */
export function isOpen(hours: OpeningHours | null, at: GermanClock): boolean | null {
  return hours && hours.some((p) => p.day === at.day && p.open <= at.time && at.time < p.close);
}

/** The next opening (when closed) or closing (when open) as UTC ISO; null when nothing changes within a week. */
export function nextChange(hours: OpeningHours, now: Date): string | null {
  const today = utcToWallTime(toIsoUtc(now), GERMANY_TZ).slice(0, 10);
  const spans: { start: string; end: string }[] = [];
  for (let offset = 0; offset <= 7; offset++) {
    const date = new Date(Date.parse(`${today}T00:00:00Z`) + offset * DAY * 60_000);
    const day = date.getUTCDay() || 7;
    for (const p of hours.filter((h) => h.day === day)) {
      const start = wallTimeToUtc(`${date.toISOString().slice(0, 10)}T${p.open}`, GERMANY_TZ);
      const end = wallTimeToUtc(`${date.toISOString().slice(0, 10)}T${p.close}`, GERMANY_TZ);
      if (!start || !end) continue;
      const last = spans.at(-1);
      if (last?.end === start) last.end = end;
      else spans.push({ start, end });
    }
  }
  const at = toIsoUtc(now);
  const span = spans.find((s) => s.end > at);
  if (!span) return null;
  const change = span.start <= at ? span.end : span.start;
  return Date.parse(change) - now.getTime() > WEEK * 60_000 ? null : change;
}

/** Days with the same hours in a row grouped: [{ from: 1, to: 5, times: "08:00–12:00, 14:00–17:30" }]. Closed days are left out. */
export function groupWeek(hours: OpeningHours): { from: number; to: number; times: string }[] {
  const out: { from: number; to: number; times: string }[] = [];
  for (let day = 1; day <= 7; day++) {
    const times = hours.filter((p) => p.day === day).map((p) => `${p.open}–${p.close}`).join(', ');
    if (!times) continue;
    const last = out.at(-1);
    if (last?.to === day - 1 && last.times === times) last.to = day;
    else out.push({ from: day, to: day, times });
  }
  return out;
}
