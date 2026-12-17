import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openProjectFixture } from './support/projectFixture';

async function audit(page: Page, state: string): Promise<void> {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const details = result.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    nodes: violation.nodes.map((node) => ({ target: node.target, summary: node.failureSummary })),
  }));
  expect(details, `axe violations in ${state}`).toEqual([]);
}

for (const viewport of [
  { width: 360, height: 800 },
  { width: 1440, height: 900 },
]) {
  test.describe(`WCAG 2.2 AA audit ${viewport.width}px`, () => {
    test.use({ viewport });

    test('Landingpage', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('[data-testid="landing-page"]')).toBeVisible();
      await audit(page, 'landing');
    });

    test('Editor, Startdialog, Modul-Auswahl und Properties', async ({ page }) => {
      await openProjectFixture(page, 'schmuck');
      await expect(page.locator('.canvas-svg')).toBeVisible();
      await audit(page, 'editor and module selection');

      await page.getByRole('button', { name: 'Assistent' }).click();
      await expect(page.getByRole('dialog', { name: /Was möchtest du gestalten/ })).toBeVisible();
      await audit(page, 'start assistant dialog');
      await page.keyboard.press('Escape');

      if (viewport.width <= 1000) {
        await page.getByRole('button', { name: 'Bibliothek', exact: true }).click();
        const library = page.getByRole('dialog', { name: 'Bibliothek' });
        await expect(library).toBeVisible();
        await audit(page, 'module selection sheet');
        await library.getByRole('button', { name: 'Schließen' }).click();
      }

      await page.locator('.canvas-svg g.mod').first().click();
      if (viewport.width <= 1000) await expect(page.getByRole('dialog', { name: 'Eigenschaften' })).toBeVisible();
      await audit(page, 'properties');
    });

    test('PatternView-Detailmodal: Fokuszyklus, Escape und Rückkehr', async ({ page }) => {
      await openProjectFixture(page, 'schmuck');
      await page.getByRole('tab', { name: /Schnittmuster/ }).click();
      await audit(page, 'PatternView');

      const inspectButton = page.getByRole('button', { name: 'Details' }).first();
      await inspectButton.click();
      const detail = page.getByRole('dialog');
      await expect(detail).toBeVisible();
      await audit(page, 'PatternView detail dialog');
      await page.keyboard.press('Shift+Tab');
      await expect(detail.locator('button').last()).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(detail).toHaveCount(0);
      await expect(inspectButton).toBeFocused();
    });

    test('Warnungs-Sheet, Tastaturkürzel und Verwerfen-Rückfrage', async ({ page }) => {
      await openProjectFixture(page, 'schmuck');
      await page.getByRole('button', { name: 'Warnungen' }).first().click();
      const warnings = page.getByRole('dialog', { name: 'Warnungen' });
      await expect(warnings).toBeVisible();
      await audit(page, 'warnings dialog/sheet');
      await warnings.getByRole('button', { name: 'Schließen' }).click();

      await page.getByRole('button', { name: /Tastaturkürzel & Bedienung/ }).click();
      await expect(page.getByRole('dialog', { name: /Tastaturkürzel & Bedienung/ })).toBeVisible();
      await audit(page, 'shortcuts dialog');
      await page.keyboard.press('Escape');

      await page.locator('.topbar .project-name').fill('Änderung für Dialogprüfung');
      await page.getByRole('tab', { name: /Projekt/ }).click();
      await page.locator('.template-card').first().click();
      const discard = page.getByRole('alertdialog');
      await expect(discard).toBeVisible();
      await audit(page, 'discard confirmation alertdialog');
      await expect(discard.getByRole('button', { name: 'Abbrechen' })).toBeFocused();
      await discard.getByRole('button', { name: 'Abbrechen' }).click();
    });
  });
}
