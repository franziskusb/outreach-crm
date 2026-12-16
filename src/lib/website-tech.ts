/** Stored when the website was read but nothing matched; null means not checked (or unreachable). */
export const UNKNOWN_SYSTEM = 'Unbekannt';

export type WebsiteTech = { system: string; builder: string | null };

const GENERATORS: [RegExp, string][] = [
  [/wordpress|elementor|divi/i, 'WordPress'],
  [/typo3/i, 'TYPO3'],
  [/contao/i, 'Contao'],
  [/joomla/i, 'Joomla'],
  [/drupal/i, 'Drupal'],
  [/shopware/i, 'Shopware'],
  [/webflow/i, 'Webflow'],
  [/wix\.com/i, 'Wix'],
  [/squarespace/i, 'Squarespace'],
  [/jimdo/i, 'Jimdo'],
  [/ionos mywebsite/i, 'IONOS'],
  [/framer/i, 'Framer'],
];

// Asset paths and CDNs, most specific first. Next.js last: other systems can use it as a frontend.
const MARKERS: [RegExp, string][] = [
  [/typo3(?:conf|temp)\//i, 'TYPO3'],
  [/cdn\.shopify\.com/i, 'Shopify'],
  [/website-files\.com/i, 'Webflow'],
  [/static\.parastorage\.com|static\.wixstatic\.com/i, 'Wix'],
  [/static1\.squarespace\.com/i, 'Squarespace'],
  [/jimdo(?:static|free)?\.com/i, 'Jimdo'],
  [/onecdn\.io/i, 'Onepage'],
  [/website-start\.de|1and1-editor\.com/i, 'IONOS'],
  [/strato-editor\.com|\/\.cm4all\//i, 'Strato'],
  [/cdn-website\.com|website-editor\.net/i, 'Duda'],
  [/\/media\/(?:jui|system\/js|vendor\/joomla)/i, 'Joomla'],
  [/\/sites\/default\/files\//i, 'Drupal'],
  [/_next\/static\//i, 'Next.js'],
];

const BUILDERS: [RegExp, string][] = [
  [/themes\/divi\/|\bet_pb_section/i, 'Divi'],
  [/\bfusion-(?:fullwidth|builder-row|layout-column)/i, 'Avada'],
  [/themes\/enfold\//i, 'Enfold'],
  [/plugins\/oxygen\//i, 'Oxygen'],
  [/themes\/bricks\//i, 'Bricks'],
  [/data-elementor-type=/i, 'Elementor'],
  [/\bvc_row\b/i, 'WPBakery'],
  [/\bfl-builder-content/i, 'Beaver Builder'],
  [/\bwp-block-kadence-/i, 'Kadence'],
  [/\bclass="[^"]*\bwp-block-/i, 'Block-Editor'],
];

const bareHost = (host: string) => host.replace(/^www\./, '');

/** True when the page loads its own assets from wp-content; an embedded third-party WordPress does not count. */
function loadsOwnWordPress(html: string, pageUrl: string): boolean {
  const own = bareHost(new URL(pageUrl).hostname);
  for (const [, url] of html.matchAll(/(?:src|href)=["']([^"']*\/?wp-(?:content|includes)\/[^"']*)/gi)) {
    try {
      const host = bareHost(new URL(url ?? '', pageUrl).hostname);
      if (host === own || host.endsWith(`.${own}`)) return true;
    } catch {
      // Malformed asset URL: look at the next one.
    }
  }
  return false;
}

export function detectWebsiteTech(html: string, pageUrl: string): WebsiteTech {
  const generators = [...html.matchAll(/<meta\b[^>]*\bname=["']generator["'][^>]*>/gi)].map((m) => m[0]).join(' ');
  const system =
    GENERATORS.find(([re]) => re.test(generators))?.[1] ??
    (loadsOwnWordPress(html, pageUrl) ? 'WordPress' : undefined) ??
    MARKERS.find(([re]) => re.test(html))?.[1] ??
    UNKNOWN_SYSTEM;
  const builder = system === 'WordPress' ? (BUILDERS.find(([re]) => re.test(html))?.[1] ?? null) : null;
  return { system, builder };
}

/** "WordPress · Divi" for the lead header; null when not checked or not recognised. */
export function websiteTechLabel(lead: { websiteSystem: string | null; pageBuilder: string | null }): string | null {
  if (!lead.websiteSystem || lead.websiteSystem === UNKNOWN_SYSTEM) return null;
  return [lead.websiteSystem, lead.pageBuilder].filter(Boolean).join(' · ');
}

/** Distinct values with their counts, most frequent first. Empty values are left out. */
export function countValues(values: readonly (string | null)[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de'));
}
