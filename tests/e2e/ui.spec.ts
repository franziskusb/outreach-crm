import { expect, test, type Page } from '@playwright/test';
import { stubTwilio } from './helpers';
import { expectQuickFiltersFit } from './layout';

const list = (page: Page) => page.getByTestId('lead-list');
const row = (page: Page, name: string | RegExp) => list(page).getByRole('option', { name });

test.beforeEach(async ({ page }) => {
  await stubTwilio(page);
});

test('list: search, stage filter and due filter', async ({ page }) => {
  await page.goto('/?f=all');
  await expect(list(page).getByRole('option')).toHaveCount(7);
  await expectQuickFiltersFit(page.getByTestId('quick-filters'));
  await page.getByLabel('Leads suchen').fill('lindner');
  await expect(list(page).getByRole('option')).toHaveCount(1);
  await page.getByLabel('Leads suchen').fill('');
  await page.getByRole('button', { name: /Nach Phase filtern/ }).click();
  await page.getByRole('button', { name: /^Qualifiziert/ }).click();
  await expect(list(page).getByRole('option')).toHaveCount(1);
  await expect(row(page, /Krause/)).toBeVisible();
  await page.getByRole('button', { name: /^Heute fällig/ }).click();
  await expect(page).toHaveURL(/f=due/);
  await expect(list(page).getByRole('option')).toHaveCount(1);
  await expect(row(page, /Lindner/)).toContainText('Fällig');
});

test('top bar shows the time in Germany and follows the clock', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-14T11:40:30Z') });
  await page.goto('/');
  await expect(page.getByTestId('german-time')).toContainText('12:40');
  await page.clock.runFor(31_000);
  await expect(page.getByTestId('german-time')).toContainText('12:41');
});

test('open now: list chip and table filter', async ({ page }) => {
  await page.goto('/?f=all');
  const rows = page.getByTestId('lead-list').getByRole('option');
  await expect(rows.nth(1)).toBeVisible();
  await expect(page.getByTestId('open-dot')).toHaveCount(1);
  await expect(row(page, /Lindner/).getByTestId('open-dot')).toBeVisible();
  await page.getByRole('button', { name: /^Jetzt geöffnet/ }).click();
  await expect(rows).toHaveCount(1);
  await rows.first().click();
  await expect(page.getByTestId('opening-status')).toHaveText('geöffnet');
  await page.goto('/?view=table&t_open=closed');
  await expect(page.locator('tbody tr')).toHaveCount(1);
});

test('detail: timeline with audio, transcript, notes and stage change', async ({ page }) => {
  await page.goto('/?f=all');
  await row(page, /Testanruf/).click();
  const timeline = page.getByTestId('timeline');
  await expect(timeline.locator('audio')).toHaveCount(1);
  await expect(timeline.getByRole('button', { name: 'Abspielen' })).toBeVisible();
  await timeline.getByRole('button', { name: 'Geschwindigkeit' }).click();
  await expect(timeline.getByRole('button', { name: 'Geschwindigkeit' })).toHaveText('1,5×');
  await timeline.getByText('Mitschrift').first().click();
  await expect(timeline.getByText('Spreche ich mit dem Inhaber?')).toBeVisible();

  await row(page, /Sonnenschein/).click();
  await expect(page.getByTestId('timeline')).toContainText('Website-Check besprechen');
  await expect(page.getByTestId('timeline')).toContainText('Recherchiert → Setting-Termin');
  await page.getByLabel('Notiz hinzufügen').fill('Rückruf vom Chef erwartet');
  await page.getByRole('button', { name: 'Hinzufügen' }).click();
  await expect(page.getByTestId('timeline')).toContainText('Rückruf vom Chef erwartet');
});

test('result: stage, note, next contact, save and next persists', async ({ page }) => {
  await page.goto('/?f=open');
  await row(page, /Seeblick/).click();
  const panel = page.getByTestId('result-panel');
  await panel.getByRole('combobox', { name: 'Phase' }).click();
  await page.getByRole('option', { name: /In Bearbeitung/ }).click();
  await panel.getByRole('button', { name: 'Speichern und weiter' }).click();
  await expect(panel.getByRole('alert')).toContainText('nächsten Kontakt');
  await panel.getByRole('button', { name: 'Morgen' }).click();
  await panel.getByLabel('Notiz').fill('Chef ab Donnerstag zurück');
  await panel.getByRole('button', { name: 'Speichern und weiter' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Ahorn/);

  await page.reload();
  await row(page, /Seeblick/).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Seeblick/);
  await expect(page.getByTestId('timeline')).toContainText('Chef ab Donnerstag zurück');
  await expect(page.getByTestId('timeline')).toContainText('Recherchiert → In Bearbeitung');
});

test('appointment shows in the timeline and the Termine filter', async ({ page }) => {
  await page.goto('/?f=all');
  await row(page, /Hofmann/).click();
  await page.getByRole('button', { name: 'Termin', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Closing', exact: true }).click();
  await dialog.getByLabel('Datum und Uhrzeit').click();
  await page.locator('[data-slot="popover-content"] button[data-day]').last().click();
  await page.getByRole('button', { name: 'Übernehmen' }).click();
  await dialog.getByRole('button', { name: 'Termin speichern' }).click();
  await expect(page.getByTestId('timeline')).toContainText('Closing-Termin');
  await page.getByRole('button', { name: /^Termine/ }).click();
  await expect(row(page, /Hofmann/)).toContainText('Termin');
});

test('website preview: desktop, mobile and blocked fallback', async ({ page }) => {
  await page.goto('/?f=all');
  await row(page, /Seeblick/).click();
  const preview = page.getByTestId('preview');
  const frame = preview.locator('iframe:visible');
  await expect(frame).toHaveAttribute('src', 'https://pool-example.test/');
  await expect(frame).toHaveCSS('width', '1280px');
  await preview.getByRole('tab', { name: 'Mobil' }).click();
  await expect(frame).toHaveCSS('width', '390px');
  await row(page, /Ahorn/).click();
  await expect(preview).toContainText('Vorschau nicht möglich');
  await expect(preview.getByRole('link', { name: 'In neuem Tab öffnen' })).toHaveAttribute('href', 'https://blocked-example.test/');
});

test('switching leads keeps visited websites loaded', async ({ page }) => {
  let loads = 0;
  page.on('request', (r) => {
    if (r.url() === 'https://pool-example.test/') loads += 1;
  });
  await page.goto('/?f=all');
  const frame = page.getByTestId('preview').locator('iframe:visible');
  await row(page, /Seeblick/).click();
  await expect(frame).toHaveAttribute('src', 'https://pool-example.test/');
  await row(page, /Ahorn/).click();
  await expect(page.getByTestId('preview')).toContainText('Vorschau nicht möglich');
  await row(page, /Seeblick/).click();
  await expect(frame).toHaveAttribute('src', 'https://pool-example.test/');
  await page.waitForTimeout(500);
  expect(loads).toBe(1);
});

test('call with stubbed Twilio, then the after-call panel', async ({ page }) => {
  await page.goto('/?f=all');
  await row(page, /Bad und Fliese/).click();
  const callmap = page.waitForRequest((r) => r.url().endsWith('/api/callmap') && r.method() === 'POST');
  await page.getByTestId('call-bar').getByRole('button', { name: 'Anrufen' }).click();
  expect((await callmap).postDataJSON()).toMatchObject({ direction: 'outbound', record: true });
  await expect(page.getByRole('tab', { name: 'Leitfaden' })).toHaveAttribute('data-state', 'active');
  await page.getByTestId('call-bar').getByRole('button', { name: 'Auflegen' }).click();
  await expect(page.getByTestId('result-panel')).toContainText('Nach dem Anruf');
});

test('playbook answers autosave and appear in the timeline', async ({ page }) => {
  await page.goto('/?f=all');
  await row(page, /Hofmann/).click();
  await page.getByRole('tab', { name: 'Leitfaden' }).click();
  const panel = page.getByTestId('playbook-panel');
  await expect(panel.getByLabel('Leitfaden wählen')).toContainText('Gatekeeper');
  const runner = panel.getByTestId('playbook-runner');
  const firstText = runner.locator('input:not([type]), input[type="text"], textarea').first();
  const steps = runner.getByRole('navigation', { name: 'Schritte' }).getByRole('button');
  const openTextStep = async () => {
    await expect(steps.first()).toBeVisible();
    for (let i = 0; i < (await steps.count()); i++) {
      await steps.nth(i).click();
      if (await firstText.count()) return;
    }
  };
  await openTextStep();
  await firstText.fill('Frau Hofmann, Büro');
  await expect(panel.getByTestId('playbook-save')).toHaveText('Gespeichert');
  await page.reload();
  await row(page, /Hofmann/).click();
  await expect(page.getByTestId('timeline').getByTestId('playbook-summary')).toContainText('Frau Hofmann, Büro');
  await page.getByRole('tab', { name: 'Leitfaden' }).click();
  await openTextStep();
  await expect(firstText).toHaveValue('Frau Hofmann, Büro');
});

test('table: sort by header, filter, open lead', async ({ page }) => {
  await page.goto('/?view=table');
  const table = page.getByTestId('lead-table');
  await table.getByRole('button', { name: /^Bewertungen/ }).click();
  await expect(page).toHaveURL(/ts=reviews\.desc/);
  await expect(table.locator('tbody tr').first()).toContainText('Seeblick');
  await table.getByRole('button', { name: /^Bewertungen/ }).click();
  await expect(table.locator('tbody tr').first()).toContainText('Hofmann');
  await table.getByLabel('Nach Phase filtern').click();
  await page.getByRole('option', { name: 'Qualifiziert', exact: true }).click();
  await expect(page).toHaveURL(/t_stage=qualifiziert/);
  await expect(page.getByTestId('table-count')).toContainText('1 von 6');
  await page.reload();
  await expect(page.getByTestId('table-count')).toContainText('1 von 6');
  await expect(table.getByLabel('Nach Website filtern')).toBeVisible();
  await expect(table.getByLabel('Nach Page Builder filtern')).toBeVisible();
  await table.getByRole('button', { name: 'Spalten' }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Bewertungen' }).click();
  await page.keyboard.press('Escape');
  await expect(table.getByRole('button', { name: /^Bewertungen/ })).toHaveCount(0);
  await table.locator('tbody tr').first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Krause/);
});

test('stats: charts render', async ({ page }) => {
  await page.goto('/?view=stats');
  const stats = page.getByTestId('stats');
  await expect(stats.locator('.recharts-surface').first()).toBeVisible();
  await expect(stats.locator('.recharts-bar-rectangle').first()).toBeVisible();
  await expect(stats).toContainText('Entscheider-Quote');
  // Pipeline stage labels stay on one line (recharts wraps into several tspans otherwise).
  const ticks = stats.locator('[data-slot="card"]', { hasText: 'Leads pro Phase' }).locator('text.recharts-cartesian-axis-tick-value');
  await expect(ticks.filter({ hasText: 'In Bearbeitung' })).toHaveCount(1);
  for (const t of await ticks.all()) expect(await t.locator('tspan').count(), await t.textContent() ?? '').toBe(1);
});

test('appointment outcome feeds the show rate in the stats', async ({ page }) => {
  await page.goto('/?view=stats');
  const funnel = page.getByTestId('sales-funnel');
  await expect(funnel).toContainText('Erscheinungsrate');
  await expect(funnel).toContainText('Abschlussquote–');

  await page.goto('/?f=all');
  await row(page, /Sonnenschein/).click();
  const outcome = page.getByTestId('timeline').getByRole('group', { name: 'Ergebnis des Termins' });
  await outcome.getByRole('button', { name: 'Nicht erschienen' }).click();
  await expect(page.getByTestId('timeline').locator('li[data-muted]')).toHaveCount(1);
  await outcome.getByRole('button', { name: 'Stattgefunden' }).click();
  await expect(outcome.getByRole('button', { name: 'Stattgefunden' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('timeline').locator('li[data-muted]')).toHaveCount(0);

  await page.goto('/?view=stats');
  await expect(funnel).toContainText(/Erscheinungsrate100\s%/);
});

test('playbook editor validates and previews', async ({ page }) => {
  await page.goto('/playbooks');
  await expect(page.getByTestId('playbook-validation')).toContainText('Gültig');
  const editor = page.getByLabel('Definition (JSON)');
  const text = await editor.inputValue();
  await editor.fill(text.replace(/"next": "[^"]+"|"goto": "[^"]+"/, '"goto": "fehlt"'));
  await expect(page.getByTestId('playbook-validation')).toContainText('fehlt');
  await expect(page.getByRole('button', { name: 'Als neue Version speichern' })).toBeDisabled();
});
