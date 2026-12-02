import { expect, test } from '@playwright/test';

test('Nadelkanal und Schalter haben lesbare Beschriftungen und Abstand', async ({ page }) => {
  await page.goto('/');
  await page.locator('.tpl-card[data-template-id="book"] .tpl-card-action').click();
  await page.getByRole('tab', { name: /Projekt/ }).click();
  await page.getByRole('button', { name: /Stricknadel-Organizer/ }).first().click();
  await page.getByRole('tab', { name: /Designen/ }).click();
  await page.locator('.canvas-svg g.mod').first().click();
  await expect(page.locator('.param-summary').first()).toContainText('1 Kanal für');
  await page.getByRole('tab', { name: /Projekt/ }).click();
  const switches = page.locator('.doc .switch');
  expect(await switches.count()).toBeGreaterThan(1);
  for (const label of await switches.all()) {
    const track = await label.locator('.switch-track').boundingBox();
    const text = await label.locator('span').last().boundingBox();
    expect(text!.x - (track!.x + track!.width)).toBeGreaterThanOrEqual(8);
  }
  expect((await page.locator('button').allTextContents()).every((text) => !text.includes('f.laenge'))).toBe(true);
});
