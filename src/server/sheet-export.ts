import { and, desc, eq, max } from 'drizzle-orm';
import type { Stage } from '@/lib/domain';
import { translate } from '@/lib/i18n';
import { formatDateTime } from '@/lib/time';
import type { Db } from './db/client';
import { activities, calls, leads } from './db/schema';

export const EXPORT_COLUMNS = ['Phase', 'Anrufdatum', 'Notiz', 'Nächster Kontakt'] as const;
export type ExportColumn = (typeof EXPORT_COLUMNS)[number];
export type LeadExport = { stage: Stage; lastCallAt: string | null; note: string | null; nextContactAt: string | null };
export type ColumnUpdate = { column: ExportColumn; range: string; values: string[][] };

const letter = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : letter(Math.floor(i / 26) - 1) + letter(i % 26));

/** CRM state per Place ID, test lead excluded. */
export function exportState(db: Db): Map<string, LeadExport> {
  const out = new Map<string, LeadExport>();
  for (const l of db.select().from(leads).where(eq(leads.isTest, false)).all()) {
    const lastCallAt = db.select({ at: max(calls.startedAt) }).from(calls).where(eq(calls.leadId, l.id)).get()?.at ?? null;
    const note =
      db
        .select({ body: activities.body })
        .from(activities)
        .where(and(eq(activities.leadId, l.id), eq(activities.type, 'note')))
        .orderBy(desc(activities.createdAt))
        .limit(1)
        .get()?.body ?? null;
    out.set(l.placeId, { stage: l.stage, lastCallAt, note, nextContactAt: l.nextContactAt });
  }
  return out;
}

function cell(column: ExportColumn, lead: LeadExport): string {
  switch (column) {
    case 'Phase':
      // The sheet is German, whatever the UI language.
      return translate('de', `stage.${lead.stage}`);
    case 'Anrufdatum':
      return lead.lastCallAt ? formatDateTime(lead.lastCallAt, 'de') : '';
    case 'Notiz':
      return lead.note ?? '';
    case 'Nächster Kontakt':
      return lead.nextContactAt ? formatDateTime(lead.nextContactAt, 'de') : '';
  }
}

/**
 * One full-column write per exported column. Rows without a CRM lead keep their current value,
 * so the export never blanks data it does not know about.
 */
export function buildSheetUpdates(rows: readonly (readonly string[])[], state: Map<string, LeadExport>, tab = 'Leads'): ColumnUpdate[] {
  const [header, ...body] = rows;
  if (!header) throw new Error('Sheet ist leer');
  const placeCol = header.indexOf('Place ID');
  if (placeCol < 0) throw new Error('Spalte "Place ID" fehlt');
  return EXPORT_COLUMNS.map((column) => {
    const col = header.indexOf(column);
    if (col < 0) throw new Error(`Spalte "${column}" fehlt`);
    const values = body.map((row) => {
      const lead = state.get(row[placeCol] ?? '');
      return [lead ? cell(column, lead) : (row[col] ?? '')];
    });
    return { column, range: `${tab}!${letter(col)}2:${letter(col)}${body.length + 1}`, values };
  });
}
