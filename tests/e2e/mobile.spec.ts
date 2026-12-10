import { expect, test } from '@playwright/test';
import { stubTwilio } from './helpers';
import { expectQuickFiltersFit } from './layout';

test('mobile: list, detail, back, call button in view', async ({ page }) => {
  await stubTwilio(page);
  await page.goto('/?f=all');
  const list = page.getByTestId('lead-list');
  await expectQuickFiltersFit(page.getByTestId('quick-filters'));
  await list.getByRole('option', { name: /Küchenzentrum Lindner/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Lindner/);
  await expect(list).toBeHidden();
  const call = page.getByTestId('call-bar').getByRole('button', { name: 'Anrufen' });
  await expect(call).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Website' }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Liste' }).click();
  await page.getByRole('button', { name: 'Menü' }).click();
  await expect(page.getByRole('dialog')).toContainText('030 12345699');
  await page.getByRole('dialog').getByRole('button', { name: 'Auswertung' }).click();
  await expect(page.getByTestId('stats')).toBeVisible();
  await page.getByRole('button', { name: 'Menü' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Leads' }).click();
  await expect(list).toBeVisible();
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(390);
});

test('mobile: end of the detail page is readable above the call bar', async ({ page }) => {
  await stubTwilio(page);
  await page.goto('/?f=all');
  await page.getByTestId('lead-list').getByRole('option', { name: /Küchenzentrum Lindner/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Lindner/);
  const timelineEnd = page.locator('[data-testid="lead-detail"] section').last();
  await expect(timelineEnd.locator('[aria-busy]')).toHaveCount(0);
  await page.locator('main').evaluate((m) => m.scrollTo(0, m.scrollHeight));
  const end = await timelineEnd.boundingBox();
  const bar = await page.getByTestId('call-bar').boundingBox();
  if (!end || !bar) throw new Error('layout missing');
  expect(end.y + end.height).toBeLessThanOrEqual(bar.y);
  await expect(timelineEnd.getByText(/Noch kein Kontakt|Anruf|Notiz|Phase/).first()).toBeInViewport();
});
