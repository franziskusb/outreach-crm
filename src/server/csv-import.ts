// Generic lead import from CSV: the main way to get leads in without the Google Sheet.
import { createHash } from 'node:crypto';
import { max } from 'drizzle-orm';
import { formatPhoneDisplay, normalizePhone } from '@/lib/phone';
import type { Db } from './db/client';
import { activities, leads } from './db/schema';

export const CSV_COLUMNS = ['name', 'owner', 'trade', 'city', 'phone', 'website', 'notes'] as const;
export const CSV_REQUIRED = ['name', 'phone'] as const;
type CsvColumn = (typeof CSV_COLUMNS)[number];

/** RFC 4180 style: quoted fields, doubled quotes, CRLF. Comma or semicolon, detected from the header line. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const sep = !firstLine.includes(',') && firstLine.includes(';') ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src.charAt(i);
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) rows.push([...row, field]);
  return rows.filter((r) => r.some((v) => v.trim()));
}

export class CsvError extends Error {}

export type CsvImportResult = { imported: number; skipped: { line: number; reason: string }[] };

/** Idempotent: a lead is keyed by its normalised phone, so re-importing the same file updates instead of duplicating. */
export function importCsv(db: Db, text: string): CsvImportResult {
  const [header, ...body] = parseCsv(text);
  if (!header) throw new CsvError('CSV is empty');
  const names = header.map((h) => h.trim().toLowerCase());
  const missing = CSV_REQUIRED.filter((c) => !names.includes(c));
  if (missing.length) throw new CsvError(`CSV is missing required column(s): ${missing.join(', ')}`);
  const col = (row: string[], c: CsvColumn) => {
    const i = names.indexOf(c);
    const v = i >= 0 ? row[i]?.trim() : '';
    return v ? v : null;
  };

  const result: CsvImportResult = { imported: 0, skipped: [] };
  db.transaction(() => {
    let sortOrder = (db.select({ n: max(leads.sortOrder) }).from(leads).get()?.n ?? 0) + 1;
    body.forEach((row, i) => {
      const line = i + 2;
      const name = col(row, 'name');
      const rawPhone = col(row, 'phone');
      const phone = normalizePhone(rawPhone);
      if (!name) {
        result.skipped.push({ line, reason: 'name is empty' });
        return;
      }
      if (!phone || !/^\+[1-9]\d{6,14}$/.test(phone)) {
        result.skipped.push({ line, reason: `invalid phone "${rawPhone ?? ''}"` });
        return;
      }
      const website = col(row, 'website');
      const data = {
        name,
        owner: col(row, 'owner'),
        trades: col(row, 'trade'),
        city: col(row, 'city'),
        phoneE164: phone,
        phoneDisplay: formatPhoneDisplay(phone),
        website: website ? `https://${website.replace(/^https?:\/\//, '')}` : null,
      };
      const placeId = `csv:${phone}`;
      const lead = db
        .insert(leads)
        .values({ placeId, sortOrder: sortOrder++, ...data })
        .onConflictDoUpdate({ target: leads.placeId, set: data })
        .returning({ id: leads.id })
        .get();
      const notes = col(row, 'notes');
      if (notes) {
        const key = createHash('sha1').update(notes).digest('hex').slice(0, 12);
        db.insert(activities)
          .values({ leadId: lead.id, type: 'note', body: notes, sourceKey: `csv-note:${placeId}:${key}` })
          .onConflictDoNothing()
          .run();
      }
      result.imported++;
    });
  });
  return result;
}
