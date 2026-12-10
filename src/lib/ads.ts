export const ADS_CATEGORIES = ['laeuft', 'bis', 'tag', 'keine', 'unbekannt'] as const;
export type AdsCategory = (typeof ADS_CATEGORIES)[number];

/** Ads Transparency status from the research ("läuft (40)", "bis 05/2026 (1)", "Tag", "keine"). */
export function adsCategory(status: string | null): AdsCategory {
  const s = status?.trim() ?? '';
  if (s.startsWith('läuft')) return 'laeuft';
  if (s.startsWith('bis')) return 'bis';
  if (s === 'Tag') return 'tag';
  if (s === 'keine') return 'keine';
  return 'unbekannt';
}
