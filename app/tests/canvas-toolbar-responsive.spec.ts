import { openProjectFixture } from './support/projectFixture';
import { expect, test } from '@playwright/test';

for (const viewport of [{ width: 375, height: 812 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
  test(`Canvas-Werkzeuge überlappen nicht bei ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('/');
    await openProjectFixture(page, 'blank');
    const toolbar = page.locator('.canvas-tools');
    for (const mode of ['Einfach', 'Erweitert']) {
      await toolbar.getByRole('button', { name: new RegExp(mode) }).click();
      const boxes = await toolbar.locator('button').evaluateAll((buttons) => buttons.map((button) => {
        const r = button.getBoundingClientRect();
        return { x: r.x, y: r.y, right: r.right, bottom: r.bottom };
      }));
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!, b = boxes[j]!;
        expect(a.x < b.right - 0.1 && a.right > b.x + 0.1 && a.y < b.bottom - 0.1 && a.bottom > b.y + 0.1).toBe(false);
      }
      const bounds = await page.locator('.canvas-wrap').boundingBox();
      expect(boxes.every((box) => box.x >= bounds!.x && box.right <= bounds!.x + bounds!.width)).toBe(true);
      if (mode === 'Erweitert') await expect(toolbar.getByRole('button', { name: 'Einrasten' })).toBeVisible();
      expect(await toolbar.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    expect(errors).toEqual([]);
  });
}
