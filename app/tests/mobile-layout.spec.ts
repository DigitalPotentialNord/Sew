import { openProjectFixture } from './support/projectFixture';
import { expect, test } from '@playwright/test';

for (const viewport of [{ width: 375, height: 812 }, { width: 390, height: 844 }]) {
  test(`mobile Navigation und Projektaktionen bei ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('/');
    await openProjectFixture(page, 'blank');
    const inside = async (selector: string): Promise<void> => {
      const rect = await page.locator(selector).boundingBox();
      expect(rect).not.toBeNull();
      expect(rect!.x).toBeGreaterThanOrEqual(0);
      expect(rect!.x + rect!.width).toBeLessThanOrEqual(viewport.width);
    };
    for (const name of ['Designen', 'Schnittmuster', 'Materialien', 'Anleitung', 'Projekt']) {
      await page.getByRole('tab', { name: new RegExp(name) }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      await inside('.topbar [title="PDF herunterladen"]');
    }
    await page.getByRole('button', { name: 'Projekt speichern' }).click();
    const table = page.locator('.table-scroll').filter({ hasText: 'Gespeichert' });
    await table.locator('button[title="Projekt wirklich löschen?"]').first().click();
    await inside('.project-delete-confirm .btn.danger');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    expect(errors).toEqual([]);
  });
}
