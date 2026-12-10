import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { openDb } from '@/server/db/client';
import { calls, leads, recordings } from '@/server/db/schema';
import { importAll } from '@/server/importer';
import { leadTimeline } from '@/server/timeline';

const fixture = path.resolve('tests/fixtures/data');
const sheetRows = z.array(z.array(z.string())).parse(JSON.parse(fs.readFileSync(path.join(fixture, 'sheet.json'), 'utf8')));
const input = { sheetRows, placesFile: path.join(fixture, 'leads/places.jsonl'), callsDir: path.join(fixture, 'calls') };

describe('import', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-import-'));
  const { db, close } = openDb(path.join(dir, 'crm.sqlite'));

  it('imports leads, calls and recordings and is idempotent', () => {
    const first = importAll(db, input);
    expect(first).toMatchObject({ leads: 7, calls: 3, recordings: 2 });
    db.update(leads).set({ stage: 'geprueft' }).where(eq(leads.placeId, 'P3')).run();
    const second = importAll(db, input);
    expect(second).toEqual(first);
    // CRM-owned fields survive a re-import.
    expect(db.select().from(leads).where(eq(leads.placeId, 'P3')).get()?.stage).toBe('geprueft');
  });

  it('keeps the sheet order and enriches from places.jsonl', () => {
    const rows = db.select().from(leads).all().sort((a, b) => a.sortOrder - b.sortOrder);
    expect(rows[0]?.isTest).toBe(true);
    expect(rows[1]).toMatchObject({ placeId: 'P1', phoneE164: '+493012345601', adsStatus: 'läuft (40)', metaPixel: true });
  });

  it('maps calls, outcomes and voicemails to leads', () => {
    const busy = db.select().from(calls).where(eq(calls.callSid, 'CA00000000000000000000000000000003')).get();
    expect(busy?.outcome).toBe('besetzt');
    const mailbox = db.select().from(recordings).where(eq(recordings.kind, 'mailbox')).get();
    const p1 = db.select().from(leads).where(eq(leads.placeId, 'P1')).get();
    expect(mailbox?.leadId).toBe(p1?.id);
  });

  it('builds the test lead timeline with audio and transcript', () => {
    const test = db.select().from(leads).where(eq(leads.placeId, 'test')).get();
    const items = leadTimeline(db, test?.id ?? -1, input.callsDir);
    const call = items.find((i) => i.type === 'call');
    expect(call?.type === 'call' && call.recordings[0]?.audioUrl).toMatch(/^\/api\/audio\/2026-12-10\/.*\.mp3$/);
    expect(call?.type === 'call' && call.recordings[0]?.transcript).toContain('Spreche ich mit dem Inhaber');
    close();
  });
});
