import { openProjectFixture } from './support/projectFixture';
import type { TemplateId } from '../src/core/project';
import { expect, test } from '@playwright/test';

const templates = [
  { id: 'reise-schmuck-rolle', name: 'Schmuck-Roll-Etui', folds: 0 },
  { id: 'pinsel-rolle', name: 'Pinsel- & Make-up-Rolle', folds: 0 },
  { id: 'zahnpflege-rolle', name: 'Zahnbürsten- & Pflege-Rolle', folds: 0 },
  { id: 'kabel-rolle', name: 'Kabel- & Tech-Rolle', folds: 0 },
  { id: 'strick-falt-etui', name: 'Stricknadel-Falt-Etui', folds: 1 },
  { id: 'buch-cover', name: 'Buch-Cover / Buchschutz', folds: 2 },
  { id: 'naehset-etui', name: 'Reise-Nähset-Etui', folds: 1 },
  { id: 'reise-wallet', name: 'Reise-Dokumenten-Wallet', folds: 1 },
] as const;

for (const template of templates) {
  test(`Reisevorlage ${template.name} bleibt als Altprojekt ladbar und bearbeitbar`, async ({ page }) => {
    await page.goto('/');
    await expect(page.locator(`[data-project-template-id="${template.id}"]`)).toHaveCount(0);
    await openProjectFixture(page, template.id as TemplateId);
    await expect(page).toHaveURL(/#\/sandbox$/);
    await expect(page.locator('.topbar .project-name')).toHaveValue(template.name);
    await expect(page.locator('.canvas-svg g.mod').first()).toBeVisible();
    await expect(page.locator('.fold-line-group')).toHaveCount(template.folds);
  });
}
