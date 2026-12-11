import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { openDb } from '@/server/db/client';
import { activities, appointments, calls, leads } from '@/server/db/schema';
import { computeStats, ratio } from '@/server/stats';

describe('computeStats', () => {
  const { db } = openDb(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'crm-stats-')), 'crm.sqlite'));
  const real = db.insert(leads).values({ placeId: 'R', name: 'Real', stage: 'geprueft' }).returning().get();
  const test = db.insert(leads).values({ placeId: 'T', name: 'Test', isTest: true }).returning().get();
  const day = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
  db.insert(calls)
    .values([
      { callSid: 'CA1', leadId: real.id, direction: 'outbound', startedAt: day(1), outcome: 'angenommen', disposition: 'entscheider' },
      { callSid: 'CA2', leadId: real.id, direction: 'outbound', startedAt: day(1), outcome: 'besetzt' },
      { callSid: 'CA3', leadId: real.id, direction: 'outbound', startedAt: day(1) },
      { callSid: 'CA4', leadId: real.id, direction: 'inbound', startedAt: day(1), outcome: 'angenommen' },
      { callSid: 'CA5', leadId: test.id, direction: 'outbound', startedAt: day(1), outcome: 'angenommen', disposition: 'entscheider' },
      { callSid: 'CA6', leadId: real.id, direction: 'outbound', startedAt: day(24 * 40), outcome: 'angenommen' },
    ])
    .run();
  db.insert(appointments).values({ leadId: real.id, kind: 'setting', startsAt: '2099-01-01T10:00:00Z' }).run();

  it('counts recent outbound calls of real leads only', () => {
    const s = computeStats(db);
    expect(s.totals).toEqual({ calls: 3, decisionMakers: 1, settings: 1 });
    const counted = s.callsPerDay.reduce((n, d) => n + d.angenommen + d.besetzt + d.offen, 0);
    expect(counted).toBe(3);
    expect(s.dispositions.find((d) => d.disposition === 'entscheider')?.count).toBe(1);
    expect(s.daily.reduce((n, d) => n + d.calls, 0)).toBe(3);
  });

  it('builds the funnel without the test lead', () => {
    const s = computeStats(db);
    expect(s.funnel.find((f) => f.stage === 'geprueft')?.count).toBe(1);
    expect(s.funnel.reduce((n, f) => n + f.count, 0)).toBe(1);
  });
});

describe('ratio', () => {
  it('divides and returns null for a zero denominator', () => {
    expect(ratio(1, 4)).toBe(0.25);
    expect(ratio(0, 4)).toBe(0);
    expect(ratio(0, 0)).toBeNull();
    expect(ratio(3, 0)).toBeNull();
  });
});

describe('sales funnel', () => {
  const fresh = () => openDb(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'crm-funnel-')), 'crm.sqlite')).db;
  const ago = (d: number) => new Date(Date.now() - d * 86400_000).toISOString().replace(/\.\d{3}Z$/, 'Z');

  it('has null rates when nothing happened yet', () => {
    const s = computeStats(fresh()).sales;
    expect(s).toMatchObject({ calls: 0, settingsBooked: 0, settingsHeld: 0, closingsHeld: 0, sold: 0 });
    expect([s.reachRate, s.showRate, s.schedulingRate, s.closeRate]).toEqual([null, null, null, null]);
  });

  it('counts bookings, outcomes and sales of the period without the test lead', () => {
    const db = fresh();
    const lead = (placeId: string, isTest = false) => db.insert(leads).values({ placeId, name: placeId, isTest }).returning().get().id;
    const [a, b, c, d, t] = [lead('A'), lead('B'), lead('C'), lead('D'), lead('T', true)];
    db.insert(calls)
      .values([
        { callSid: 'CA1', leadId: a, direction: 'outbound', startedAt: ago(1), disposition: 'entscheider' },
        { callSid: 'CA2', leadId: b, direction: 'outbound', startedAt: ago(1), disposition: 'nicht_erreicht' },
      ])
      .run();
    db.insert(appointments)
      .values([
        // Settings: 2 held, 1 no-show, 1 rescheduled (left out of the show rate), 1 unmarked, 1 old, 1 test.
        { leadId: a, kind: 'setting', createdAt: ago(10), startsAt: ago(8), outcome: 'stattgefunden' },
        { leadId: b, kind: 'setting', createdAt: ago(10), startsAt: ago(7), outcome: 'stattgefunden' },
        { leadId: c, kind: 'setting', createdAt: ago(9), startsAt: ago(6), outcome: 'nicht_erschienen' },
        { leadId: d, kind: 'setting', createdAt: ago(9), startsAt: ago(5), outcome: 'verschoben' },
        { leadId: d, kind: 'setting', createdAt: ago(4), startsAt: ago(-2) },
        { leadId: a, kind: 'setting', createdAt: ago(60), startsAt: ago(50), outcome: 'stattgefunden' },
        { leadId: t, kind: 'setting', createdAt: ago(3), startsAt: ago(2), outcome: 'stattgefunden' },
        // Consultations: one held, one no-show; the second closing does not count as a new consultation.
        { leadId: a, kind: 'closing', createdAt: ago(7), startsAt: ago(4), outcome: 'stattgefunden' },
        { leadId: b, kind: 'closing', createdAt: ago(6), startsAt: ago(3), outcome: 'nicht_erschienen' },
        { leadId: a, kind: 'closing2', createdAt: ago(3), startsAt: ago(2), outcome: 'stattgefunden' },
      ])
      .run();
    const toStage = (leadId: number, to: string, days: number) =>
      db.insert(activities).values({ leadId, type: 'stage_change', meta: JSON.stringify({ from: 'closing_call', to }), createdAt: ago(days) }).run();
    toStage(a, 'verkauft', 2);
    toStage(a, 'verkauft', 1);
    toStage(b, 'nicht_verkauft', 1);
    toStage(c, 'verkauft', 45);
    toStage(t, 'verkauft', 1);

    const s = computeStats(db).sales;
    expect(s).toEqual({
      calls: 2,
      decisionMakers: 1,
      reachRate: 0.5,
      settingsBooked: 5,
      settingsHeld: 2,
      settingsNoShow: 1,
      showRate: 2 / 3,
      closingsBooked: 2,
      schedulingRate: 1,
      closingsHeld: 1,
      sold: 1,
      closeRate: 1,
    });
  });
});
