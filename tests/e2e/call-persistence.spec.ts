import { expect, test } from '@playwright/test';
import { dialerStats, stubTwilio } from './helpers';

test('a running call survives every in-app navigation', async ({ page }) => {
  await stubTwilio(page);
  const callmaps: unknown[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/api/callmap') && r.method() === 'POST') callmaps.push(r.postDataJSON());
  });
  await page.goto('/?f=all');
  const list = page.getByTestId('lead-list');
  await list.getByRole('option', { name: /Bad und Fliese/ }).click();
  const leadId = await list.getByRole('option', { name: /Bad und Fliese/ }).getAttribute('data-lead-id');
  await page.getByTestId('call-bar').getByRole('button', { name: 'Anrufen' }).click();
  const strip = page.getByTestId('active-call');
  await expect(strip).toContainText('Bad und Fliese Krause');
  await expect(strip).toContainText(/\d:\d\d/);

  // Other leads, preview toggle, all views, the playbook editor and back.
  await list.getByRole('option', { name: /Hofmann/ }).click();
  await list.getByRole('option', { name: /Seeblick/ }).click();
  await page.getByRole('button', { name: 'Vorschau einklappen' }).click();
  await page.getByRole('button', { name: 'Tabelle' }).click();
  await expect(page.getByTestId('lead-table')).toBeVisible();
  await page.getByRole('button', { name: 'Auswertung' }).click();
  await expect(page.getByTestId('stats')).toBeVisible();
  await page.getByRole('link', { name: 'Leitfäden' }).click();
  await expect(page).toHaveURL(/\/playbooks/);
  await expect(strip).toBeVisible();
  await strip.getByRole('link', { name: 'Zum Lead' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Bad und Fliese/);

  expect(await dialerStats(page)).toEqual({ devices: 2, destroyed: 0, connects: 1, disconnects: 0 });
  await expect(strip).toBeVisible();
  expect(callmaps).toEqual([{ callSid: expect.stringMatching(/^CA/), leadId: Number(leadId), direction: 'outbound', record: true }]);

  await strip.getByRole('button', { name: 'Auflegen' }).click();
  await expect(strip).toBeHidden();
  expect((await dialerStats(page)).disconnects).toBe(1);
});
