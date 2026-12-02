import { expect, test } from '@playwright/test';

test('Anleitung zeigt eindeutige Schritte und korrekte Maße', async ({ page }) => {
  await page.goto('/');
  await page.locator('.tpl-card[data-template-id="book"] .tpl-card-action').click();
  await page.getByRole('tab', { name: /Projekt/ }).click();
  await page.getByRole('button', { name: /Stricknadel-Organizer/ }).first().click();
  await page.getByRole('tab', { name: /Anleitung/ }).click();
  await expect(page.locator('.steps')).not.toHaveCount(0);
  expect(await page.locator('.steps li').first().evaluate((el) => getComputedStyle(el, '::before').content)).toBe('none');
  await expect(page.locator('.doc')).toContainText('Höhe 44 mm');
  await expect(page.locator('.doc')).toContainText('2–3 mm');
  await expect(page.locator('.doc')).not.toContainText('Lasche(n)');
  const labels = await page.locator('.step-text').filter({ hasText: 'Nadelstärke' }).allTextContents();
  expect(new Set(labels.map((label) => label.match(/Modul \d+ · (?:Links|Rechts) · Nadelstärke \d+ mm/)?.[0])).size).toBe(6);
  await expect(page.getByRole('img', { name: /Kontrollmaßstab/ })).toBeVisible();
});
