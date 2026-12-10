import { expect, type Locator } from '@playwright/test';

/** Every chip lies fully inside the filter group (nothing clipped by overflow). */
export async function expectQuickFiltersFit(group: Locator) {
  await expect(group).toBeVisible();
  const box = await group.boundingBox();
  if (!box) throw new Error('quick filters not rendered');
  for (const chip of await group.getByRole('button').all()) {
    const c = await chip.boundingBox();
    expect(c, await chip.innerText()).not.toBeNull();
    if (!c) continue;
    expect(c.x).toBeGreaterThanOrEqual(box.x - 0.5);
    expect(c.x + c.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
    // Text must not overflow its own cell either.
    expect(await chip.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
}
