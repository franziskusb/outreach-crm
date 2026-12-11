import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { appointmentIdParams, appointmentOutcomeInput } from '@/lib/api';
import { openDb } from '@/server/db/client';
import { appointments, leads } from '@/server/db/schema';
import { NotFoundError, setAppointmentOutcome } from '@/server/leads';
import { leadTimeline } from '@/server/timeline';

describe('appointment outcome input', () => {
  it('accepts the three outcomes and null', () => {
    for (const outcome of ['stattgefunden', 'nicht_erschienen', 'verschoben', null]) {
      expect(appointmentOutcomeInput.parse({ outcome })).toEqual({ outcome });
    }
  });

  it('rejects unknown, missing and English values', () => {
    for (const body of [{ outcome: 'held' }, { outcome: '' }, {}, { outcome: 1 }]) {
      expect(appointmentOutcomeInput.safeParse(body).success).toBe(false);
    }
  });

  it('needs a positive integer id', () => {
    expect(appointmentIdParams.parse({ id: '7' })).toEqual({ id: 7 });
    expect(appointmentIdParams.safeParse({ id: '0' }).success).toBe(false);
    expect(appointmentIdParams.safeParse({ id: 'x' }).success).toBe(false);
  });
});

describe('setAppointmentOutcome', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-appt-'));
  const { db } = openDb(path.join(dir, 'crm.sqlite'));
  const lead = db.insert(leads).values({ placeId: 'A', name: 'A' }).returning().get();
  const appt = db.insert(appointments).values({ leadId: lead.id, kind: 'setting', startsAt: '2026-12-01T10:00:00Z' }).returning().get();

  it('stores, shows in the timeline and clears the outcome', () => {
    const set = setAppointmentOutcome(db, appt.id, { outcome: 'nicht_erschienen' });
    expect(set).toMatchObject({ id: appt.id, leadId: lead.id, outcome: 'nicht_erschienen' });
    expect(set.updatedAt).toMatch(/Z$/);
    const item = leadTimeline(db, lead.id, dir).find((i) => i.type === 'appointment');
    expect(item).toMatchObject({ id: appt.id, outcome: 'nicht_erschienen' });
    expect(setAppointmentOutcome(db, appt.id, { outcome: null }).outcome).toBeNull();
  });

  it('throws NotFoundError for an unknown appointment', () => {
    expect(() => setAppointmentOutcome(db, 9999, { outcome: 'stattgefunden' })).toThrow(NotFoundError);
  });
});
