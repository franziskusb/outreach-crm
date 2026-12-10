import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { openDb } from '@/server/db/client';
import { appointments, calls, leads } from '@/server/db/schema';
import { listLeads, saveResult, InputError } from '@/server/leads';

describe('lead queries', () => {
  const { db } = openDb(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'crm-leads-')), 'crm.sqlite'));
  const a = db.insert(leads).values({ placeId: 'A', name: 'A' }).returning().get();
  const b = db.insert(leads).values({ placeId: 'B', name: 'B' }).returning().get();
  // Ids chosen so a bare `id` in a subquery would match the wrong rows (regression).
  db.insert(calls).values({ callSid: 'CA1', leadId: b.id, direction: 'outbound', startedAt: '2026-12-01T10:00:00Z' }).run();
  db.insert(appointments).values({ leadId: b.id, kind: 'setting', startsAt: '2099-01-01T10:00:00Z' }).run();

  it('attaches last call and next appointment to the right lead', () => {
    const [la, lb] = listLeads(db);
    expect(la).toMatchObject({ id: a.id, lastCallAt: null, nextAppointment: null });
    expect(lb).toMatchObject({ id: b.id, lastCallAt: '2026-12-01T10:00:00Z', nextAppointment: { kind: 'setting' } });
  });

  it('enforces stage rules and records stage changes', () => {
    const base = { callSid: 'CA1', disposition: 'entscheider' as const, note: 'Chef will Angebot', disqualifyReason: null };
    expect(() => saveResult(db, b.id, { ...base, stage: 'in_bearbeitung', nextContactAt: null })).toThrow(InputError);
    const lead = saveResult(db, b.id, { ...base, stage: 'in_bearbeitung', nextContactAt: '2099-01-02T09:00:00Z' });
    expect(lead).toMatchObject({ stage: 'in_bearbeitung', nextContactAt: '2099-01-02T09:00:00Z' });
    expect(db.select().from(calls).all()[0]?.disposition).toBe('entscheider');
  });
});
