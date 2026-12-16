import { describe, expect, it } from 'vitest';
import { countValues, detectWebsiteTech, websiteTechLabel } from '@/lib/website-tech';

const URL = 'https://www.beispiel.de/';
const wp = '<link href="https://beispiel.de/wp-content/themes/x/style.css">';

describe('detectWebsiteTech', () => {
  it.each([
    ['<meta name="generator" content="WordPress 7.2"><div class="et_pb_section">', 'WordPress', 'Divi'],
    [`${wp}<div class="fusion-fullwidth">`, 'WordPress', 'Avada'],
    [`${wp}<div data-elementor-type="wp-page">`, 'WordPress', 'Elementor'],
    ['<script src="/wp-includes/js/a.js"></script><div class="wp-block-group">', 'WordPress', 'Block-Editor'],
    [wp, 'WordPress', null],
    ['<meta name="generator" content="TYPO3 CMS">', 'TYPO3', null],
    ['<meta content="Contao Open Source CMS" name="generator">', 'Contao', null],
    ['<script src="https://onecdn.io/a.js"></script>', 'Onepage', null],
    ['<script src="/_next/static/chunks/a.js"></script>', 'Next.js', null],
    ['<link href="https://cdn.website-start.de/a.css">', 'IONOS', null],
    ['<script src="/.cm4all/e/a.js"></script>', 'Strato', null],
    ['<img src="https://de.cdn-website.com/a.png">', 'Duda', null],
    ['<meta name="generator" content="Framer aa1a99c">', 'Framer', null],
    ['<p>Hallo</p>', 'Unbekannt', null],
  ])('%s', (html, system, builder) => {
    expect(detectWebsiteTech(html, URL)).toEqual({ system, builder });
  });

  it('ignores an embedded third-party WordPress and broken asset URLs', () => {
    const html = '<iframe src="https://anbieter.de/wp-content/themes/x/"></iframe><img src="https://[/wp-content/a.png"><script src="https://onecdn.io/a.js"></script>';
    expect(detectWebsiteTech(html, URL).system).toBe('Onepage');
  });
});

it('websiteTechLabel joins system and builder, hides unknown', () => {
  expect(websiteTechLabel({ websiteSystem: 'WordPress', pageBuilder: 'Divi' })).toBe('WordPress · Divi');
  expect(websiteTechLabel({ websiteSystem: 'Joomla', pageBuilder: null })).toBe('Joomla');
  expect(websiteTechLabel({ websiteSystem: 'Unbekannt', pageBuilder: null })).toBeNull();
  expect(websiteTechLabel({ websiteSystem: null, pageBuilder: null })).toBeNull();
});

it('countValues sorts by frequency and skips empty values', () => {
  expect(countValues(['Divi', null, 'Avada', 'Divi', ''])).toEqual([['Divi', 2], ['Avada', 1]]);
});
