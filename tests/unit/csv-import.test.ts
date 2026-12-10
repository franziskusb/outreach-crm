import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { openDb } from '@/server/db/client';
import { activities, leads } from '@/server/db/schema';
import { CsvError, importCsv, parseCsv } from '@/server/csv-import';

const freshDb = () => openDb(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'crm-csv-')), 'crm.sqlite'));

describe('parseCsv', () => {
  it('handles quotes, doubled quotes, CRLF and semicolons', () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi"""\r\n')).toEqual([['a', 'b'], ['x, y', 'say "hi"']]);
    expect(parseCsv('name;phone\nA;030 1234567\n')).toEqual([['name', 'phone'], ['A', '030 1234567']]);
  });
});

describe('importCsv', () => {
  it('imports the example file and is idempotent', () => {
    const { db, close } = freshDb();
    const text = fs.readFileSync('examples/leads.example.csv', 'utf8');
    expect(importCsv(db, text)).toEqual({ imported: 3, skipped: [] });
    expect(importCsv(db, text).imported).toBe(3);
    const rows = db.select().from(leads).all();
    expect(rows).toHaveLength(3);
    const first = rows.find((r) => r.phoneE164 === '+493012345671');
    expect(first).toMatchObject({ name: 'Tischlerei Beispiel GmbH', owner: 'Erika Beispiel', city: 'Berlin', phoneDisplay: '030 12345671' });
    expect(first?.website).toBe('https://tischlerei-beispiel.example');
    expect(db.select().from(activities).where(eq(activities.leadId, first?.id ?? -1)).all()).toHaveLength(1);
    close();
  });

  it('rejects a file without a required column', () => {
    const { db, close } = freshDb();
    expect(() => importCsv(db, 'name,city\nA,Berlin\n')).toThrow(CsvError);
    expect(() => importCsv(db, 'name,city\nA,Berlin\n')).toThrow(/phone/);
    close();
  });

  it('skips rows with a bad phone or no name and keeps the rest', () => {
    const { db, close } = freshDb();
    const result = importCsv(db, 'Name,Phone\nGood,030 1234567\nBad,12\n,030 7654321\n');
    expect(result.imported).toBe(1);
    expect(result.skipped).toEqual([
      { line: 3, reason: 'invalid phone "12"' },
      { line: 4, reason: 'name is empty' },
    ]);
    close();
  });
});
