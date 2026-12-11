import { openProjectFixture } from './support/projectFixture';
import { expect, test } from '@playwright/test';

for (const viewport of [{ width: 375, height: 812 }, { width: 390, height: 844 }]) {
  test(`mobile Sheets bleiben bedienbar bei ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto('/');
    await openProjectFixture(page, 'blank');
    const noOverflow = async (): Promise<void> => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    };
    await noOverflow();
    for (const title of ['Bibliothek', 'Eigenschaften', 'Warnungen']) {
      await page.locator('.topbar-group.mobile-only').getByRole('button', { name: title }).click();
      const dialog = page.getByRole('dialog', { name: title });
      await expect(dialog).toBeVisible();
      const bounds = await dialog.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width);
      const close = dialog.getByRole('button', { name: 'Schließen' });
      await expect(close).toBeVisible();
      const closeBounds = await close.boundingBox();
      expect(closeBounds!.x + closeBounds!.width).toBeLessThanOrEqual(viewport.width);
      await noOverflow();
      await close.click();
      await expect(dialog).toBeHidden();
      await noOverflow();
    }
    expect(errors).toEqual([]);
  });
}
