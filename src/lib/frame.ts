// Decide from response headers whether a site can be shown in our iframe.

export type FrameVerdict = { allowed: true } | { allowed: false; reason: string };

function frameAncestors(csp: string): string[] | null {
  for (const directive of csp.split(',').flatMap((p) => p.split(';'))) {
    const tokens = directive.trim().split(/\s+/);
    if (tokens[0]?.toLowerCase() === 'frame-ancestors') return tokens.slice(1).map((t) => t.toLowerCase());
  }
  return null;
}

function sourceMatches(source: string, origin: string): boolean {
  if (source === '*') return true;
  const o = new URL(origin);
  if (source === `${o.protocol}`) return true;
  const s = source.replace(/\/$/, '');
  if (s === origin.toLowerCase()) return true;
  const hostOnly = s.replace(/^\w+:\/\//, '');
  return hostOnly === o.host || hostOnly === o.hostname;
}

export function checkFrameHeaders(
  headers: { xFrameOptions: string | null; csp: string | null },
  embedderOrigin: string,
): FrameVerdict {
  const ancestors = headers.csp ? frameAncestors(headers.csp) : null;
  // CSP frame-ancestors overrides X-Frame-Options in modern browsers.
  if (ancestors) {
    if (ancestors.includes("'none'") || ancestors.length === 0) {
      return { allowed: false, reason: 'Die Website verbietet die Einbettung (CSP frame-ancestors).' };
    }
    if (ancestors.some((a) => sourceMatches(a, embedderOrigin))) return { allowed: true };
    return { allowed: false, reason: 'Die Website erlaubt die Einbettung nur auf eigenen Seiten (CSP).' };
  }
  const xfo = headers.xFrameOptions?.trim().toLowerCase();
  if (xfo && (xfo.startsWith('deny') || xfo.startsWith('sameorigin') || xfo.startsWith('allow-from'))) {
    return { allowed: false, reason: `Die Website verbietet die Einbettung (X-Frame-Options: ${xfo.toUpperCase()}).` };
  }
  return { allowed: true };
}
