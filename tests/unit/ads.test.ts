import { describe, expect, it } from 'vitest';
import { adsCategory } from '@/lib/ads';

describe('adsCategory', () => {
  it('maps research statuses to categories', () => {
    expect(adsCategory('läuft (40)')).toBe('laeuft');
    expect(adsCategory(' bis 05/2026 (1)')).toBe('bis');
    expect(adsCategory('Tag')).toBe('tag');
    expect(adsCategory('keine')).toBe('keine');
    expect(adsCategory(null)).toBe('unbekannt');
    expect(adsCategory('???')).toBe('unbekannt');
  });
});
