import { expect, test } from '@playwright/test';

test('Materialliste zeigt lesbare Spezifikationen und Klettlänge', async ({ page }) => {
  await page.goto('/');
  await page.locator('.tpl-card[data-template-id="book"] .tpl-card-action').click();
  await page.getByRole('tab', { name: /Projekt/ }).click();
  await page.getByRole('button', { name: /Schmuck-Organizer/ }).first().click();
  await page.getByRole('tab', { name: /Materialien/ }).click();
  const table = page.locator('table.data').first();
  await expect(table).not.toContainText(/canvas-240g|druckknopf-9-5mm|allnadel-40/);
  await expect(table).toContainText('9,5 mm');
  await expect(table).toContainText('12 mm');
  await expect(table.locator('tr').filter({ hasText: 'Klettband' })).toContainText(/insgesamt \d+ mm/);
  await expect(page.locator('.doc')).toContainText('geschätzt. Garn ist immer geschätzt.');
});
