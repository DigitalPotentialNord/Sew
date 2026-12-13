import { openProjectFixture } from './support/projectFixture';
import { expect, test } from '@playwright/test';

test('Projektvorlagen sind vollständig sichtbar und die Ansicht scrollt nur einmal', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await openProjectFixture(page, 'blank');
  await page.getByRole('tab', { name: /Projekt/ }).click();
  // Seit der Produktbibliothek hat jede der 23 Vorlagen (3 Altprojekte +
  // 12 Produkte + 8 Reiseetuis) eine echte Illustration — nicht mehr nur drei.
  const cards = page.locator('.template-thumb').filter({ has: page.locator('svg.tpl-illu') });
  await expect(cards).toHaveCount(5);
  for (const card of await cards.all()) {
    const box = await card.boundingBox(), svg = await card.locator('svg.tpl-illu').boundingBox();
    expect(svg!.y).toBeGreaterThanOrEqual(box!.y - 0.1);
    expect(svg!.y + svg!.height).toBeLessThanOrEqual(box!.y + box!.height + 0.1);
  }
  const scrolls = await page.locator('.workspace.full *').evaluateAll((els) => els.filter((el) => {
    const css = getComputedStyle(el);
    return ['auto', 'scroll'].includes(css.overflowY) && el.scrollHeight > el.clientHeight + 1;
  }).map((el) => el.className));
  expect(scrolls).toEqual(['view-scroll']);
});
