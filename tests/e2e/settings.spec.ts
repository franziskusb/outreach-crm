import { expect, test, type Page } from '@playwright/test';
import { stubTwilio } from './helpers';
import { expectQuickFiltersFit } from './layout';

const list = (page: Page) => page.getByTestId('lead-list');

test.beforeEach(async ({ page }) => {
  await stubTwilio(page);
});

test.afterEach(async ({ request }) => {
  // Back to the env values the other specs expect.
  await request.patch('/api/settings', { data: { testLeadPhone: '+4915112345678' } });
});

test('language switch translates the UI and survives a reload', async ({ page }) => {
  await page.goto('/?f=all');
  await expect(page.getByRole('button', { name: /Nach Phase filtern/ })).toBeVisible();
  await page.getByTestId('language-toggle').getByRole('button', { name: 'en' }).click();
  await expect(page.getByRole('button', { name: /Filter by stage/ })).toBeVisible();
  await expect(page.getByLabel('Search leads')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Due today/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /Filter by stage/ })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByTestId('language-toggle').getByRole('button', { name: 'de' }).click();
  await expect(page.getByLabel('Leads suchen')).toBeVisible();
});

test('settings: invalid phone is rejected, a saved change applies to the lead list', async ({ page }) => {
  await page.goto('/?f=all');
  await expect(list(page).getByRole('option', { name: /Testanruf/ })).toBeVisible();

  await page.getByRole('link', { name: 'Einstellungen' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  const phone = page.getByLabel('Telefon (E.164)');
  await expect(phone).toHaveValue('+4915112345678');
  await expect(page.getByTestId('twilio-status')).toContainText('TWILIO_ACCOUNT_SID');

  await phone.fill('0151 123');
  await expect(page.getByText('Im Format +49301234567 oder leer')).toBeVisible();
  await expect(page.getByTestId('settings-save')).toBeDisabled();

  await phone.fill('');
  await page.getByTestId('settings-save').click();
  await expect(page.getByText('Einstellungen gespeichert')).toBeVisible();
  await expect(page.getByTestId('settings-save')).toBeDisabled();

  await page.goto('/?f=all');
  await expect(list(page).getByRole('option').first()).toBeVisible();
  await expect(list(page).getByRole('option', { name: /Testanruf/ })).toHaveCount(0);

  await page.goto('/settings');
  await page.getByLabel('Telefon (E.164)').fill('+4915199887766');
  await page.getByTestId('settings-save').click();
  await expect(page.getByText('Einstellungen gespeichert')).toBeVisible();
  await page.goto('/?f=all');
  await list(page).getByRole('option', { name: /Testanruf/ }).click();
  await expect(page.getByRole('main')).toContainText('0151 99887766');
});

test('the Google Sheet section is collapsed by default', async ({ page }) => {
  await page.goto('/settings');
  const sheet = page.getByTestId('sheet-settings');
  await expect(sheet).not.toHaveAttribute('open');
  await expect(page.getByLabel('Sheet-ID')).toBeHidden();
  await sheet.locator('summary').click();
  await expect(page.getByLabel('Sheet-ID')).toBeVisible();
});

for (const width of [390, 1280]) {
  for (const lang of ['de', 'en'] as const) {
    test(`layout at ${width}px in ${lang}: nothing overflows`, async ({ page, context }) => {
      await context.addCookies([{ name: 'lang', value: lang, url: 'http://127.0.0.1:4610' }]);
      await page.setViewportSize({ width, height: 844 });
      for (const url of ['/?f=all', '/settings', '/?view=table', '/?view=stats']) {
        await page.goto(url);
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await page.waitForLoadState('networkidle');
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, url).toBeLessThanOrEqual(0);
        if (url === '/?view=stats') {
          // The stats view scrolls in its own container, so the page check above cannot see its overflow.
          await expect(page.getByTestId('sales-funnel')).toBeVisible();
          const inner = await page.getByTestId('stats').evaluate((el) => el.scrollWidth - el.clientWidth);
          expect(inner, 'stats container').toBeLessThanOrEqual(0);
        }
        if (url === '/?f=all') await expectQuickFiltersFit(page.getByTestId('quick-filters'));
        await page.screenshot({ path: `test-results/layout/${width}-${lang}-${url.replace(/\W+/g, '_')}.png` });
      }
      if (width === 390) {
        await page.goto('/?f=all');
        await page.getByRole('button', { name: lang === 'de' ? 'Menü' : 'Menu' }).click();
        await expect(page.getByRole('dialog').getByTestId('language-toggle')).toBeInViewport();
        await expect(page.getByRole('dialog').getByRole('link', { name: lang === 'de' ? 'Einstellungen' : 'Settings' })).toBeVisible();
      } else {
        await expect(page.getByRole('banner').or(page.locator('header')).first().getByTestId('language-toggle')).toBeVisible();
      }
      await page.waitForTimeout(400); // sheet slide-in, for the screenshot only
      await page.screenshot({ path: `test-results/layout/${width}-${lang}-menu.png` });
    });
  }
}
