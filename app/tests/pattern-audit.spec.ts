import { expect, test } from '@playwright/test';

test('Schnittteil-Detail lässt sich zoomen ohne kollidierende Modulbeschriftungen', async ({ page }) => {
  await page.goto('/');
  await page.locator('.tpl-card[data-template-id="book"] .tpl-card-action').click();
  await page.getByRole('tab', { name: /Projekt/ }).click();
  await page.getByRole('button', { name: /Stricknadel-Organizer/ }).first().click();
  await page.getByRole('tab', { name: /Schnittmuster/ }).click();
  await page.locator('.piece-card').filter({ hasText: 'Panel außen' }).getByRole('button', { name: /Details/ }).click();
  const dialog = page.getByRole('dialog');
  const svg = dialog.locator('.piece-modal-svg svg');
  const before = (await svg.boundingBox())!.width;
  await dialog.getByRole('button', { name: 'Vergrößern' }).click();
  expect((await svg.boundingBox())!.width).toBeGreaterThan(before);
  await dialog.getByRole('button', { name: 'Verkleinern' }).click();
  expect((await svg.boundingBox())!.width).toBeCloseTo(before, 0);
  await expect(svg.locator('text').filter({ hasText: 'M06' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Schließen' }).first().click();
  expect((await page.locator('.fabric-plan__label-primary').allTextContents()).every((text) => !text.includes('…'))).toBe(true);
  const channels = page.locator('.piece-card').filter({ hasText: 'Nadelkanal' });
  expect(await channels.count()).toBeGreaterThan(1);
  const firstSize = await channels.first().locator('.piece-card-meta > span').textContent();
  const lastSize = await channels.last().locator('.piece-card-meta > span').textContent();
  expect(lastSize).not.toBe(firstSize);
  await channels.last().getByRole('button', { name: /Details/ }).click();
  await expect(page.getByRole('dialog')).toContainText(lastSize!);
});
