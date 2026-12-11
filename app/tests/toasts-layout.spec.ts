import { openProjectFixture } from './support/projectFixture';
import { expect, test } from '@playwright/test';

test('Toasts verdecken keine Canvas-Werkzeuge oder Sheet-Schaltflächen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await openProjectFixture(page, 'blank');
  await page.getByRole('tab', { name: /Projekt/ }).click();
  await openProjectFixture(page, 'schmuck');
  await page.getByRole('tab', { name: /Designen/ }).click();
  await page.getByRole('button', { name: 'Speichern', exact: true }).first().click();
  await expect(page.locator('.toast').first()).toBeVisible();
  const toast = await page.locator('.toasts').boundingBox();
  const toolbar = await page.locator('.canvas-tools').boundingBox();
  expect(toast!.y + toast!.height).toBeLessThan(toolbar!.y);
  await page.locator('.canvas-tools').getByRole('button', { name: 'Erweitert' }).click();
  await expect(page.locator('.canvas-tools').getByRole('button', { name: 'Einrasten' })).toBeVisible();
});

test('Toasts blockieren ein mobiles Sheet nicht', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await openProjectFixture(page, 'blank');
  await page.getByRole('tab', { name: /Projekt/ }).click();
  await page.getByRole('button', { name: 'Projekt speichern' }).click();
  await page.getByRole('tab', { name: /Designen/ }).click();
  await page.locator('.topbar-group.mobile-only').getByRole('button', { name: 'Eigenschaften' }).click();
  const dialog = page.getByRole('dialog', { name: 'Eigenschaften' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Schließen' }).click();
  await expect(dialog).toHaveCount(0);
});
