import { openProjectFixture } from './support/projectFixture';
import { expect, test } from '@playwright/test';

test('geleertes Zahlenfeld behält seinen gültigen Wert und Rundung ist sichtbar', async ({ page }) => {
  await page.goto('/');
  await openProjectFixture(page, 'blank');
  await page.getByRole('tab', { name: /Projekt/ }).click();
  const field = page.getByRole('spinbutton', { name: 'Nahtzugabe', exact: true }).first();
  const before = await field.inputValue();
  await field.fill('');
  await field.blur();
  await expect(field).toHaveValue(before);
  await field.fill('7.5');
  await field.blur();
  await expect(field).toHaveValue('8');
  await expect(page.getByText('Auf ganze Millimeter gerundet.')).toBeVisible();
});
