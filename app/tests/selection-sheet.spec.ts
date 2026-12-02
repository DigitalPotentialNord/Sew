import { expect, test } from '@playwright/test';

test('Desktop-Auswahl und Verschieben lassen die Modulwerkzeuge zugänglich', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.locator('.tpl-card[data-template-id="book"] .tpl-card-action').click();
  await page.getByRole('tab', { name: /Projekt/ }).click();
  await page.getByRole('button', { name: /Schmuck-Organizer/ }).first().click();
  await page.getByRole('tab', { name: /Designen/ }).click();
  const mod = page.locator('.canvas-svg g.mod').first();
  await mod.click();
  const toolbar = page.getByRole('toolbar', { name: 'Modul', exact: true });
  await expect(toolbar).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Eigenschaften' })).toHaveCount(0);
  const box = await mod.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width / 2 + 10, box!.y + box!.height / 2 + 10, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByRole('dialog', { name: 'Eigenschaften' })).toHaveCount(0);
  await expect(toolbar).toBeVisible();
  await toolbar.getByRole('button', { name: 'Drehen' }).click();
});

test('mobiles Eigenschaften-Sheet schließen erhält die Auswahl', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('.tpl-card[data-template-id="book"] .tpl-card-action').click();
  await page.getByRole('tab', { name: /Projekt/ }).click();
  await page.getByRole('button', { name: /Schmuck-Organizer/ }).first().click();
  await page.getByRole('tab', { name: /Designen/ }).click();
  await page.locator('.canvas-svg g.mod').first().click();
  const sheet = page.getByRole('dialog', { name: 'Eigenschaften' });
  await sheet.getByRole('button', { name: 'Schließen' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('toolbar', { name: 'Modul', exact: true })).toBeVisible();
});
