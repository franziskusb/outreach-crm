import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { openDb } from '@/server/db/client';
import { appointments, calls, leads } from '@/server/db/schema';
import { computeStats } from '@/server/stats';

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
