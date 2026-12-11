import { openProjectFixture } from './support/projectFixture';
import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) test(`Warnungen öffnen sofort in allen fünf Ansichten bei ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  await page.goto('/');
  await openProjectFixture(page, 'blank');
  for (const name of ['Designen', 'Schnittmuster', 'Materialien', 'Anleitung', 'Projekt']) {
    await page.getByRole('tab', { name: new RegExp(name) }).click();
    await page.locator(width === 390 ? '.topbar-group.mobile-only' : '.topbar-group.desktop-only').getByRole('button', { name: 'Warnungen' }).click();
    const sheet = page.getByRole('dialog', { name: 'Warnungen' });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: 'Schließen' }).click();
    await expect(sheet).toHaveCount(0);
  }
});
