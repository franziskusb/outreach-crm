import { and, eq, gte, inArray, sql } from 'drizzle-orm';
import type { StatsResponse } from '@/lib/api';
import { DISPOSITIONS, OUTCOMES, STAGES } from '@/lib/domain';
import { GERMANY_TZ, toIsoUtc } from '@/lib/time';
import type { Db } from './db/client';
import { activities, appointments, calls, leads } from './db/schema';

const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: GERMANY_TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const germanDay = (iso: string) => dayFmt.format(new Date(iso));

type DayCounts = StatsResponse['callsPerDay'][number];
const emptyDay = (day: string): DayCounts => ({
  day,
  angenommen: 0,
  besetzt: 0,
  nicht_angenommen: 0,
  fehlgeschlagen: 0,
  aufgelegt: 0,
  offen: 0,
});

/** Share of `n` in `d`; null when there is nothing to divide by, so the UI shows "–" instead of 0 %. */
export function ratio(n: number, d: number): number | null {
  return d > 0 ? n / d : null;
}

/**
 * Sales funnel since `since`: bookings count by creation time, outcomes by meeting time,
 * sales by the stage change to "verkauft". Only the first consultation ("closing") counts as one.
 */
function salesFunnel(db: Db, since: string, calls: number, decisionMakers: number): StatsResponse['sales'] {
  const realSince = (col: typeof appointments.createdAt | typeof appointments.startsAt) => and(eq(leads.isTest, false), gte(col, since));
  const booked = db
    .select({ kind: appointments.kind })
    .from(appointments)
    .innerJoin(leads, eq(appointments.leadId, leads.id))
    .where(and(realSince(appointments.createdAt), inArray(appointments.kind, ['setting', 'closing'])))
    .all();
  const met = db
    .select({ kind: appointments.kind, outcome: appointments.outcome })
    .from(appointments)
    .innerJoin(leads, eq(appointments.leadId, leads.id))
    .where(and(realSince(appointments.startsAt), inArray(appointments.kind, ['setting', 'closing'])))
    .all();
  const soldRow = db
    .select({ n: sql<number>`count(distinct ${activities.leadId})` })
    .from(activities)
    .innerJoin(leads, eq(activities.leadId, leads.id))
    .where(
      and(
        eq(activities.type, 'stage_change'),
        sql`json_extract(${activities.meta}, '$.to') = 'verkauft'`,
        eq(leads.isTest, false),
        gte(activities.createdAt, since),
      ),
    )
    .get();
  const countMet = (kind: 'setting' | 'closing', outcome: 'stattgefunden' | 'nicht_erschienen') =>
    met.filter((m) => m.kind === kind && m.outcome === outcome).length;
  const settingsBooked = booked.filter((b) => b.kind === 'setting').length;
  const closingsBooked = booked.length - settingsBooked;
  const settingsHeld = countMet('setting', 'stattgefunden');
  const settingsNoShow = countMet('setting', 'nicht_erschienen');
  const closingsHeld = countMet('closing', 'stattgefunden');
  const sold = soldRow?.n ?? 0;
  return {
    calls,
    decisionMakers,
    reachRate: ratio(decisionMakers, calls),
    settingsBooked,
    settingsHeld,
    settingsNoShow,
    showRate: ratio(settingsHeld, settingsHeld + settingsNoShow),
    closingsBooked,
    schedulingRate: ratio(closingsBooked, settingsHeld),
    closingsHeld,
    sold,
    closeRate: ratio(sold, closingsHeld),
  };
}

/** Outbound calling stats of the last `days` days, test lead excluded, days in Germany time. */
export function computeStats(db: Db, days = 30): StatsResponse {
  const since = toIsoUtc(new Date(Date.now() - days * 86400_000));
  const rows = db
    .select({ startedAt: calls.startedAt, outcome: calls.outcome, disposition: calls.disposition })
    .from(calls)
    .innerJoin(leads, eq(calls.leadId, leads.id))
    .where(and(eq(calls.direction, 'outbound'), eq(leads.isTest, false), gte(calls.startedAt, since)))
    .all();
  const settingRows = db
    .select({ createdAt: appointments.createdAt })
    .from(appointments)
    .innerJoin(leads, eq(appointments.leadId, leads.id))
    .where(and(eq(appointments.kind, 'setting'), eq(leads.isTest, false), gte(appointments.createdAt, since)))
    .all();

  const perDay = new Map<string, DayCounts>();
  const decision = new Map<string, number>();
  const settings = new Map<string, number>();
  const dispositionCounts = new Map<string, number>();
  for (const r of rows) {
    const day = germanDay(r.startedAt);
    const bucket = perDay.get(day) ?? emptyDay(day);
    bucket[r.outcome ?? 'offen'] += 1;
    perDay.set(day, bucket);
    if (r.disposition) dispositionCounts.set(r.disposition, (dispositionCounts.get(r.disposition) ?? 0) + 1);
    if (r.disposition === 'entscheider') decision.set(day, (decision.get(day) ?? 0) + 1);
  }
  for (const s of settingRows) {
    const day = germanDay(s.createdAt);
    settings.set(day, (settings.get(day) ?? 0) + 1);
    if (!perDay.has(day)) perDay.set(day, emptyDay(day));
  }
  const callsPerDay = [...perDay.values()].sort((a, b) => a.day.localeCompare(b.day));
  const total = (d: DayCounts) => OUTCOMES.reduce((sum, o) => sum + d[o], d.offen);
  const daily = callsPerDay.map((d) => {
    const n = total(d);
    const dm = decision.get(d.day) ?? 0;
    return { day: d.day, calls: n, decisionMakers: dm, rate: n ? dm / n : 0, settings: settings.get(d.day) ?? 0 };
  });

  const stageCounts = new Map<string, number>();
  for (const l of db.select({ stage: leads.stage }).from(leads).where(eq(leads.isTest, false)).all()) {
    stageCounts.set(l.stage, (stageCounts.get(l.stage) ?? 0) + 1);
  }
  const decisionMakers = daily.reduce((s, d) => s + d.decisionMakers, 0);
  return {
    callsPerDay,
    dispositions: DISPOSITIONS.map((d) => ({ disposition: d, count: dispositionCounts.get(d) ?? 0 })),
    funnel: STAGES.map((s) => ({ stage: s, count: stageCounts.get(s) ?? 0 })),
    daily,
    totals: {
      calls: rows.length,
      decisionMakers,
      settings: settingRows.length,
    },
    sales: salesFunnel(db, since, rows.length, decisionMakers),
  };
}
