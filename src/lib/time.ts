// All timestamps are stored as UTC ISO strings. The UI shows them in Germany time or the browser's zone.
import { activeLocale, tActive } from './i18n';

export const ZONE_MODES = ['de', 'local'] as const;
export type ZoneMode = (typeof ZONE_MODES)[number];
export const GERMANY_TZ = 'Europe/Berlin';

/** undefined = the runtime's own zone. */
export function zoneFor(mode: ZoneMode): string | undefined {
  return mode === 'de' ? GERMANY_TZ : undefined;
}

export function zoneLabel(mode: ZoneMode): string {
  return tActive(mode === 'de' ? 'zone.de' : 'zone.local');
}

/** Canonical UTC form: 2026-12-10T12:09:33Z. */
export function toIsoUtc(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function nowIso(): string {
  return toIsoUtc(new Date());
}

function wallParts(date: Date, tz: string | undefined): number[] {
  if (!tz) {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds()];
  }
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return [get('year'), get('month'), get('day'), get('hour'), get('minute'), get('second')];
}

/** Offset of tz against UTC at the given instant, in minutes (Berlin winter: 60). */
export function offsetMinutes(date: Date, tz: string | undefined): number {
  const [y = 0, mo = 1, d = 1, h = 0, mi = 0, s = 0] = wallParts(date, tz);
  const asUtc = Date.UTC(y, mo - 1, d, h, mi, s);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

const WALL = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;

/** "2026-12-11T14:00" as wall time in tz -> UTC ISO. Returns null for malformed input. */
export function wallTimeToUtc(value: string, tz: string | undefined): string | null {
  const m = WALL.exec(value.trim());
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map((x: string | undefined) => Number(x ?? 0));
  const guess = Date.UTC(y ?? 0, (mo ?? 1) - 1, d ?? 1, h ?? 0, mi ?? 0, s ?? 0);
  // Two passes settle the offset around DST switches.
  let ts = guess - offsetMinutes(new Date(guess), tz) * 60000;
  ts = guess - offsetMinutes(new Date(ts), tz) * 60000;
  return toIsoUtc(new Date(ts));
}

/** UTC ISO -> "2026-12-11T14:00" wall time in tz, for <input type="datetime-local">. */
export function utcToWallTime(iso: string, tz: string | undefined): string {
  const [y = 0, mo = 1, d = 1, h = 0, mi = 0] = wallParts(new Date(iso), tz);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${y}-${p(mo)}-${p(d)}T${p(h)}:${p(mi)}`;
}

/** Any ISO-ish timestamp to UTC. Naive values are wall time in `naiveTz` (old files were written in the Mac's zone). */
export function normalizeTimestamp(value: string, naiveTz?: string): string | null {
  const v = value.trim();
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(v)) {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : toIsoUtc(d);
  }
  return wallTimeToUtc(v, naiveTz);
}

export function formatDateTime(iso: string, mode: ZoneMode): string {
  return new Intl.DateTimeFormat(activeLocale(), {
    timeZone: zoneFor(mode),
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function formatTime(iso: string, mode: ZoneMode): string {
  return new Intl.DateTimeFormat(activeLocale(), { timeZone: zoneFor(mode), hour: '2-digit', minute: '2-digit' }).format(
    new Date(iso),
  );
}

export function isDue(nextContactAt: string | null, now: Date = new Date()): boolean {
  return nextContactAt !== null && new Date(nextContactAt).getTime() <= now.getTime();
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null) return '';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m ? `${m}:${String(s).padStart(2, '0')} min` : `${s} s`;
}
