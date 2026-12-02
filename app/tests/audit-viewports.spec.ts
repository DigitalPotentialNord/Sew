import { expect, test } from '@playwright/test';

for (const viewport of [{ width: 375, height: 812 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
  test(`Audit-Flows ohne Konsolenfehler bei ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto('/');
    await page.locator('.tpl-card[data-template-id="book"] .tpl-card-action').click();
    await page.getByRole('tab', { name: /Projekt/ }).click();
    await page.getByRole('button', { name: /Stricknadel-Organizer/ }).first().click();
    for (const name of ['Designen', 'Schnittmuster', 'Materialien', 'Anleitung', 'Projekt']) {
      await page.getByRole('tab', { name: new RegExp(name) }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      const warningButton = page.locator(viewport.width <= 1000 ? '.topbar-group.mobile-only' : '.topbar-group.desktop-only').getByRole('button', { name: 'Warnungen' });
      await warningButton.click();
      const dialog = page.getByRole('dialog', { name: 'Warnungen' });
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: 'Schließen' }).click();
    }
    expect(errors).toEqual([]);
  });
}
