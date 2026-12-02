import { expect, test } from '@playwright/test';

test('Vorlage erhält erst beim Speichern ein Speicherdatum', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-07-15T12:00:00Z'));
  await page.goto('/');
  await page.locator('.tpl-card[data-template-id="book"] .tpl-card-action').click();
  await page.getByRole('tab', { name: /Projekt/ }).click();
  await page.getByRole('button', { name: /Schmuck-Organizer/ }).first().click();
  await page.getByRole('tab', { name: /Projekt/ }).click();
  const subtitle = page.locator('.doc-sub').first();
  await expect(subtitle).toContainText('Noch nicht gespeichert');
  await expect(subtitle).not.toContainText('1.1.2026');
  await page.getByRole('button', { name: 'Projekt speichern' }).click();
  await expect(subtitle).toContainText('15.7.2026');
});
