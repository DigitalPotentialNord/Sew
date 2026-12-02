import { expect, test } from '@playwright/test';

for (const viewport of [{ width: 375, height: 812 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
  test(`Canvas-Beschriftungen bei ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.locator('.tpl-card[data-template-id="book"] .tpl-card-action').click();
    await page.getByRole('tab', { name: /Projekt/ }).click();
    await page.getByRole('button', { name: /Stricknadel-Organizer/ }).first().click();
    await page.getByRole('tab', { name: /Designen/ }).click();
    await page.locator('.canvas-tools').getByRole('button', { name: 'Erweitert' }).click();
    const pills = await page.locator('.design-chrome > *').evaluateAll((els) => els.map((el) => {
      const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom };
    }));
    expect(pills[0]!.l < pills[1]!.r && pills[0]!.r > pills[1]!.l && pills[0]!.t < pills[1]!.b && pills[0]!.b > pills[1]!.t).toBe(false);
    const row = await page.locator('.row-label').first().boundingBox();
    const canvas = await page.locator('.canvas-wrap').boundingBox();
    for (const label of await page.locator('.row-label').all()) {
      const box = await label.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(canvas!.x);
    }
    const dim = await page.locator('.dim-group .dim-line').nth(6).boundingBox();
    expect(row!.x + row!.width).toBeLessThan(dim!.x);
    const faces = await page.locator('.canvas-svg > g .face-title').all();
    if (faces.length >= 2) {
      const a = await faces[0]!.boundingBox(), b = await faces[1]!.boundingBox();
      expect(a!.x + a!.width).toBeLessThanOrEqual(b!.x);
    }
  });
}
