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
  await expect(page.getByText(/Bitte eine gültige Zahl eingeben/)).toBeVisible();

  // Pfeiltasten arbeiten auf dem offenen Entwurf statt auf dem alten Storewert.
  await field.fill('15');
  await field.press('ArrowUp');
  await expect(field).toHaveValue('16');
  await field.press('ArrowDown');
  await expect(field).toHaveValue('15');
  await field.blur();
  await expect(field).toHaveValue('15');

  await field.fill('7.5');
  await field.blur();
  await expect(field).toHaveValue('8');
  await expect(page.getByText('Auf ganze Millimeter gerundet.')).toBeVisible();

  const max = Number(await field.getAttribute('max'));
  await field.fill(String(max + 10));
  await field.blur();
  await expect(field).toHaveValue(String(max));
  await expect(page.getByText(/Auf den zulässigen Grenzwert/)).toBeVisible();

  const min = Number(await field.getAttribute('min'));
  await field.fill(String(min - 10));
  await field.blur();
  await expect(field).toHaveValue(String(min));
  await expect(page.getByText(/Auf den zulässigen Grenzwert/)).toBeVisible();
});
