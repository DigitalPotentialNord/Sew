import { expect, test } from '@playwright/test';
import { openProjectFixture } from './support/projectFixture';

test('DiscardConfirm fokussiert Abbrechen; Enter verwirft nicht und Fokus kehrt zurück', async ({ page }) => {
  await page.goto('/');
  await openProjectFixture(page, 'blank');

  const name = page.locator('.topbar .project-name');
  await name.fill('Änderung, die erhalten bleiben muss');
  await page.getByRole('tab', { name: /Projekt/ }).click();
  const template = page.locator('.template-card').first();
  await template.click();

  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  const cancel = dialog.getByRole('button', { name: 'Abbrechen' });
  await expect(cancel).toBeFocused();

  // Enter darf die sichere Standardaktion auslösen, niemals „Verwerfen“.
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.topbar .project-name')).toHaveValue('Änderung, die erhalten bleiben muss');
  await expect(template).toBeFocused();
});
