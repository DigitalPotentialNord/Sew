import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openProjectFixture } from './support/projectFixture';

async function audit(page: Page, state: string): Promise<void> {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  if (result.violations.length > 0) {
    const details = result.violations.map((violation) =>
      `${violation.id}: ${violation.nodes.map((node) => node.target.join(' > ')).join('; ')}`,
    );
    throw new Error(`axe violations in ${state}: ${details.join(' | ')}`);
  }
}

async function editor(page: Page): Promise<void> {
  await openProjectFixture(page, 'schmuck');
  await expect(page.locator('.canvas-svg')).toBeVisible();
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

    test('Editor und Modul-Auswahl', async ({ page }) => {
      await editor(page);
      await audit(page, 'editor and module selection');
    });

    test('Startdialog', async ({ page }) => {
      await editor(page);
      await page.getByRole('tab', { name: /Projekt/ }).click();
      await page.getByRole('button', { name: 'Assistent', exact: true }).click();
      await expect(page.getByRole('dialog', { name: /Was möchtest du gestalten/ })).toBeVisible();
      await audit(page, 'start assistant dialog');
    });

    test('Modul-Auswahl-Sheet auf Mobilgeräten', async ({ page }) => {
      test.skip(viewport.width > 1000, 'Die Modul-Auswahl ist am Desktop dauerhaft als Seitenbereich sichtbar.');
      await editor(page);
      await page.getByRole('button', { name: 'Bibliothek', exact: true }).click();
      const library = page.getByRole('dialog', { name: 'Bibliothek' });
      await expect(library).toBeVisible();
      await audit(page, 'module selection sheet');
    });

    test('Properties', async ({ page }) => {
      await editor(page);
      await page.locator('.canvas-svg g.mod').first().click();
      if (viewport.width <= 1000) await expect(page.getByRole('dialog', { name: 'Eigenschaften' })).toBeVisible();
      await audit(page, 'properties');
    });

    test('PatternView', async ({ page }) => {
      await editor(page);
      await page.getByRole('tab', { name: /Schnittmuster/ }).click();
      await audit(page, 'PatternView');
    });

    test('PatternView-Detailmodal: Fokuszyklus, Escape und Rückkehr', async ({ page }) => {
      await editor(page);
      await page.getByRole('tab', { name: /Schnittmuster/ }).click();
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

    test('Warnungs-Sheet/-Dialog', async ({ page }) => {
      await editor(page);
      await page.getByRole('button', { name: 'Warnungen' }).first().click();
      const warnings = page.getByRole('dialog', { name: 'Warnungen' });
      await expect(warnings).toBeVisible();
      await audit(page, 'warnings dialog/sheet');
    });

    test('Tastaturkürzel-Dialog', async ({ page }) => {
      await editor(page);
      await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      });
      await page.keyboard.press('?');
      await expect(page.getByRole('dialog', { name: /Tastaturkürzel & Bedienung/ })).toBeVisible();
      await audit(page, 'shortcuts dialog');
    });

    test('Verwerfen-Rückfrage und sichere Startaktion', async ({ page }) => {
      await editor(page);
      await page.locator('.topbar .project-name').fill('Änderung für Dialogprüfung');
      await page.getByRole('tab', { name: /Projekt/ }).click();
      await page.locator('.template-card').first().click();
      const discard = page.getByRole('alertdialog');
      await expect(discard).toBeVisible();
      await audit(page, 'discard confirmation alertdialog');
      const cancel = discard.getByRole('button', { name: 'Abbrechen' });
      await expect(cancel).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(discard).toHaveCount(0);
      await expect(page.locator('.topbar .project-name')).toHaveValue('Änderung für Dialogprüfung');
    });
  });
}
