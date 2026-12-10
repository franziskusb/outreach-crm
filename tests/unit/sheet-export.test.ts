import { expect, it } from 'vitest';
import { buildSheetUpdates, type LeadExport } from '@/server/sheet-export';

it('builds full-column writes and keeps rows unknown to the CRM', () => {
  const rows = [
    ['Betrieb', 'Phase', 'Anrufdatum', 'Notiz', 'Nächster Kontakt', 'Place ID'],
    ['A', 'recherchiert', '', '', '', 'P1'],
    ['B', 'Termin', '01.12.26', 'alt', '', 'P2'],
  ];
  const state = new Map<string, LeadExport>([
    ['P1', { stage: 'in_bearbeitung', lastCallAt: '2026-12-10T08:00:00Z', note: 'Chef ab Montag', nextContactAt: '2026-12-14T08:00:00Z' }],
  ]);
  const updates = buildSheetUpdates(rows, state);
  expect(updates.map((u) => u.range)).toEqual(['Leads!B2:B3', 'Leads!C2:C3', 'Leads!D2:D3', 'Leads!E2:E3']);
  expect(updates[0]?.values).toEqual([['In Bearbeitung'], ['Termin']]);
  expect(updates[1]?.values).toEqual([['10.12.26, 09:00'], ['01.12.26']]);
  expect(updates[3]?.values[0]).toEqual(['14.12.26, 09:00']);
  expect(() => buildSheetUpdates([['Betrieb']], state)).toThrow('Place ID');
});
