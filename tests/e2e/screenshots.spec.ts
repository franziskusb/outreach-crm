import { expect, test, type Page } from '@playwright/test';
import { stubTwilio } from './helpers';

const OUT = 'screenshots';
// Let CSS transitions (tabs, popovers) settle before capturing.
const settle = (page: Page) => page.waitForTimeout(350);
const sizes = [
  { name: '1280', width: 1280, height: 800 },
  { name: '390', width: 390, height: 844 },
] as const;

async function open(page: Page, url: string, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await stubTwilio(page);
  await page.goto(url);
  await page.waitForLoadState('networkidle');
}

const pickLead = async (page: Page, name: RegExp) => {
  await page.getByTestId('lead-list').getByRole('option', { name }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  await expect(page.getByTestId('timeline').locator('[aria-busy]')).toHaveCount(0);
};

for (const s of sizes) {
  test(`list ${s.name}`, async ({ page }) => {
    await open(page, '/?f=all', s.width, s.height);
    await page.screenshot({ path: `${OUT}/list-${s.name}.png` });
  });

  test(`detail ${s.name}`, async ({ page }) => {
    await open(page, '/?f=all', s.width, s.height);
    await pickLead(page, /Testanruf/);
    await page.getByTestId('timeline').getByText('Mitschrift').first().click();
    await page.screenshot({ path: `${OUT}/detail-${s.name}.png`, fullPage: true });
  });

  test(`after call ${s.name}`, async ({ page }) => {
    await open(page, '/?f=all', s.width, s.height);
    await pickLead(page, /Bad und Fliese/);
    await page.getByTestId('call-bar').getByRole('button', { name: 'Anrufen' }).click();
    await expect(page.getByTestId('call-bar').getByRole('button', { name: 'Auflegen' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Leitfaden' })).toHaveAttribute('data-state', 'active');
    await settle(page);
    await page.screenshot({ path: `${OUT}/in-call-playbook-${s.name}.png`, fullPage: true });
    await page.getByTestId('call-bar').getByRole('button', { name: 'Auflegen' }).click();
    await expect(page.getByTestId('result-panel')).toContainText('Nach dem Anruf');
    await settle(page);
    await page.screenshot({ path: `${OUT}/after-call-${s.name}.png`, fullPage: true });
    await page.getByTestId('result-panel').getByRole('combobox', { name: 'Phase' }).click();
    await settle(page);
    await page.screenshot({ path: `${OUT}/stage-select-${s.name}.png` });
  });

  test(`preview ${s.name}`, async ({ page }) => {
    await open(page, '/?f=all', s.width, s.height);
    await pickLead(page, /Seeblick/);
    if (s.width < 768) {
      await page.getByRole('button', { name: 'Website' }).first().click();
      await expect(page.getByRole('dialog').locator('iframe')).toBeVisible();
    }
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/preview-${s.name}.png` });
  });

  test(`playbook editor ${s.name}`, async ({ page }) => {
    await open(page, '/playbooks', s.width, s.height);
    await expect(page.getByTestId('playbook-validation')).toContainText('Gültig');
    await page.screenshot({ path: `${OUT}/playbooks-${s.name}.png` });
  });
}

test('table 1280', async ({ page }) => {
  await open(page, '/?view=table', 1280, 800);
  await page.screenshot({ path: `${OUT}/table-1280.png` });
});

test('stats 1280', async ({ page }) => {
  await open(page, '/?view=stats', 1280, 800);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/stats-1280.png`, fullPage: true });
});
