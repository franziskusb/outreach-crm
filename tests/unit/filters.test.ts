import { describe, expect, it } from 'vitest';
import type { Lead } from '@/lib/api';
import { applyFilters, countTags, matchesTags, nextLeadId, parseFilter, parseTags, serializeFilter, serializeTags, toggleTag } from '@/lib/filters';

const lead = (id: number, patch: Partial<Lead> = {}): Lead => ({
  id,
  placeId: `P${id}`,
  isTest: false,
  name: `Betrieb ${id}`,
  owner: null,
  trades: 'Küchen',
  city: 'München',
  phoneE164: `+4989${id}000000`,
  phoneDisplay: null,
  website: null,
  mapsUrl: null,
  impressumUrl: null,
  reviews: null,
  rating: null,
  adsStatus: null,
  metaPixel: false,
  bookingTool: false,
  websiteSystem: null,
  pageBuilder: null,
  balanceTotal: null,
  balanceYear: null,
  employees: null,
  openingHours: null,
  score: null,
  stage: 'recherchiert',
  stageChangedAt: null,
  nextContactAt: null,
  disqualifyReason: null,
  lastCallAt: null,
  nextAppointment: null,
  tags: [],
  ...patch,
});
const now = new Date('2026-12-10T12:00:00Z');

describe('list filters', () => {
  const leads = [
    lead(1),
    lead(2, { stage: 'sperrliste', city: 'Görlitz' }),
    lead(3, { stage: 'in_bearbeitung', nextContactAt: '2026-12-10T08:00:00Z' }),
    lead(4, { stage: 'setting_termin', nextAppointment: { kind: 'setting', startsAt: '2026-12-12T09:00:00Z' } }),
  ];
  it('parses and serializes filters', () => {
    expect(parseFilter('stage:qualifiziert')).toEqual({ kind: 'stage', stage: 'qualifiziert' });
    expect(parseFilter('stage:bogus')).toEqual({ kind: 'open' });
    expect(serializeFilter(parseFilter('due'))).toBe('due');
  });
  it('filters open, due, appointments and stage', () => {
    expect(applyFilters(leads, { kind: 'open' }, '', now).map((l) => l.id)).toEqual([1, 3]);
    expect(applyFilters(leads, { kind: 'due' }, '', now).map((l) => l.id)).toEqual([3]);
    expect(applyFilters(leads, { kind: 'appointments' }, '', now).map((l) => l.id)).toEqual([4]);
    expect(applyFilters(leads, { kind: 'stage', stage: 'sperrliste' }, '', now).map((l) => l.id)).toEqual([2]);
  });
  it('searches without accents and by phone digits', () => {
    expect(applyFilters(leads, { kind: 'all' }, 'gorlitz', now).map((l) => l.id)).toEqual([2]);
    expect(applyFilters(leads, { kind: 'all' }, '089 3000', now).map((l) => l.id)).toEqual([3]);
  });
  it('finds the next lead in the list before saving', () => {
    expect(nextLeadId(leads, 1)).toBe(2);
    expect(nextLeadId(leads, 4)).toBeNull();
  });
});

describe('tag filter', () => {
  const leads = [
    lead(1, { tags: ['Befragung'] }),
    lead(2, { tags: ['Befragung', 'Küche'] }),
    lead(3, { tags: ['Küche'], stage: 'verkauft' }),
    lead(4),
  ];

  it('parses the URL param, dropping blanks and case duplicates', () => {
    expect(parseTags(null)).toEqual([]);
    expect(parseTags(' Befragung , ,befragung,Küche')).toEqual(['Befragung', 'Küche']);
    expect(serializeTags([])).toBeNull();
    expect(serializeTags(['Befragung', 'Küche'])).toBe('Befragung,Küche');
  });

  it('toggles a tag in and out ignoring case', () => {
    expect(toggleTag([], 'Befragung')).toEqual(['Befragung']);
    expect(toggleTag(['Befragung', 'Küche'], 'befragung')).toEqual(['Küche']);
  });

  it('needs every selected tag, case-insensitive', () => {
    expect(matchesTags(lead(9), [])).toBe(true);
    expect(matchesTags(lead(9, { tags: ['Befragung', 'Küche'] }), ['befragung', 'KÜCHE'])).toBe(true);
    expect(matchesTags(lead(9, { tags: ['Befragung'] }), ['Befragung', 'Küche'])).toBe(false);
  });

  it('combines with the quick filter and search', () => {
    const ids = (tags: string[], q = '', kind: 'open' | 'all' = 'open') =>
      applyFilters(leads, { kind }, q, now, tags).map((l) => l.id);
    expect(ids(['Befragung'])).toEqual([1, 2]);
    expect(ids(['Küche'])).toEqual([2]);
    expect(ids(['Küche'], '', 'all')).toEqual([2, 3]);
    expect(ids(['Befragung'], 'Betrieb 2')).toEqual([2]);
  });

  it('counts leads per tag, sorted by name', () => {
    expect(countTags(leads)).toEqual([
      ['Befragung', 2],
      ['Küche', 2],
    ]);
  });
});
