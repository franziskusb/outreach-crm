// README screenshots from the fictitious demo data (tests/fixtures/demo). Run with `pnpm screenshots:readme`.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { stubTwilio } from './helpers';

const OUT = 'docs/images';
const DEMO_SITE = fs.readFileSync(path.resolve('tests/fixtures/demo/site/index.html'), 'utf8');
const FEATURED = 'Küchenwerk Hansen';

test.beforeAll(() => fs.mkdirSync(OUT, { recursive: true }));

async function prepare(page: Page) {
  await stubTwilio(page);
  // Later routes win: a fictitious caller ID and balance instead of the helper defaults.
  await page.route('**/api/token', (r) =>
    r.fulfill({ json: { token: 'out', tokenIn: 'in', key: 'k', edge: 'frankfurt', callerId: '+493023125099' } }),
  );
  await page.route('**/api/balance', (r) => r.fulfill({ json: { balance: 48.2, currency: 'USD' } }));
  // The demo website is served from the fixture file; *.example never reaches the network.
  await page.route('https://www.kuechenwerk-hh.example/**', (r) => r.fulfill({ contentType: 'text/html', body: DEMO_SITE }));
}

async function featuredId(page: Page): Promise<number> {
  const res = await page.request.get('/api/leads');
  const { leads } = (await res.json()) as { leads: { id: number; name: string }[] };
  const lead = leads.find((l) => l.name === FEATURED);
  if (!lead) throw new Error('demo lead missing');
  return lead.id;
}

async function openLead(page: Page, query = '') {
  await prepare(page);
  await page.goto(`/?f=all&lead=${await featuredId(page)}${query}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(FEATURED);
  await expect(page.getByTestId('timeline')).toBeVisible();
  await expect(page.getByTestId('status')).toBeVisible();
}

/** Mouse out of the way, fonts loaded, transitions settled. */
async function settle(page: Page) {
  await page.mouse.move(0, page.viewportSize()?.height ?? 0);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
}

test.describe('desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });

  test('lead with website preview', async ({ page }) => {
    await openLead(page);
    const site = page.frameLocator('[data-testid=preview] iframe:visible');
    await expect(site.getByRole('heading', { level: 1 })).toContainText('Küchen');
    await settle(page);
    await page.screenshot({ path: `${OUT}/lead-preview.png` });
  });

  test('playbook mid-run', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 2000 });
    await openLead(page);
    await page.getByRole('tab', { name: 'Leitfaden' }).click();
    const panel = page.getByTestId('playbook-panel');
    await expect(panel.getByRole('combobox')).toContainText('Opening');
    await panel.getByRole('button', { name: '2 Bedarf: drei Fragen' }).click();
    await expect(panel.getByRole('spinbutton', { name: 'Typischer Auftragswert' })).toHaveValue('28000');
    // Bring the playbook up under the sticky lead header.
    await page.locator('main').evaluate((main) => {
      const tabs = main.querySelector('[role=tablist]');
      const sticky = main.querySelector('[data-testid=lead-detail] > div:nth-child(2)');
      if (!tabs || !sticky) return;
      main.scrollTop += tabs.getBoundingClientRect().top - sticky.getBoundingClientRect().bottom - 16;
    });
    // Crop right below the playbook card.
    const bottom = await panel.evaluate((el) => Math.ceil(el.getBoundingClientRect().bottom));
    await page.setViewportSize({ width: 1440, height: bottom + 40 });
    await settle(page);
    await page.screenshot({ path: `${OUT}/playbook.png` });
  });

  test('timeline with recordings', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 2400 });
    await openLead(page);
    const timeline = page.getByTestId('timeline');
    await timeline.getByText('Mitschrift').first().click();
    await expect(timeline.getByText('Übermorgen früh ginge')).toBeVisible();
    // Viewport height so that the history, from its title to the voicemail, fits right under the sticky header.
    const fit = () =>
      page.locator('main').evaluate((main) => {
        const title = main.querySelector('#timeline-title');
        const sticky = main.querySelector('[data-testid=lead-detail] > div:nth-child(2)');
        const voicemail = [...(main.querySelector('[data-testid=timeline]')?.children ?? [])].find((li) =>
          li.textContent.includes('Sie hatten heute Mittag'),
        );
        if (!title || !sticky || !voicemail) throw new Error('timeline not rendered');
        main.scrollTop += title.getBoundingClientRect().top - sticky.getBoundingClientRect().bottom - 20;
        return Math.ceil(voicemail.getBoundingClientRect().bottom - title.getBoundingClientRect().top + sticky.getBoundingClientRect().bottom + 20);
      });
    await page.setViewportSize({ width: 1440, height: (await fit()) - 10 });
    await fit();
    await settle(page);
    await page.screenshot({ path: `${OUT}/timeline.png` });
  });

  test('stats in English', async ({ page, context }) => {
    await context.addCookies([{ name: 'lang', value: 'en', url: 'http://127.0.0.1:4620' }]);
    await page.setViewportSize({ width: 1440, height: 2000 });
    await prepare(page);
    await page.goto('/?view=stats');
    await expect(page.getByText('Calls per day')).toBeVisible();
    await expect(page.locator('.recharts-bar-rectangle').first()).toBeVisible();
    const stats = page.getByTestId('stats');
    const height = await stats.evaluate((el) => Math.ceil(el.getBoundingClientRect().top + el.scrollHeight));
    await page.setViewportSize({ width: 1440, height });
    await settle(page);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/stats-en.png` });
  });
});

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });

  test('lead detail', async ({ page }) => {
    await openLead(page, '&m=detail');
    await settle(page);
    await page.screenshot({ path: `${OUT}/mobile-detail.png` });
  });
});
