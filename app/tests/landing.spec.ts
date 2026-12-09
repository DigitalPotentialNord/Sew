import { test, expect, type Page } from '@playwright/test';

/**
 * Landingpage als kuratierter Einstieg in Organizer Studio.
 *
 * Die Einzelprüfung vom 09.12.2026 lässt nur die Schmuckrolle als Empfehlung
 * zu. Die übrigen elf Produkte und alle zwölf Bauformen bleiben in der
 * Registry und im Projekt-Tab verfügbar. Diese Tests prüfen die tatsächlich
 * empfohlene 2D-Konstruktion, ihre Auswahl und die unveränderten Hintergrund-
 * Vorlagen — bewusst ohne die frühere Zwölf-Karten-Erwartung.
 */

const tab = (page: Page, label: string) => page.getByRole('tab', { name: new RegExp(label) });
const landing = (page: Page) => page.locator('[data-testid="landing-page"]');
const curatedCard = (page: Page) => page.locator('.prod-card[data-template-id="jewelry-roll"]');

async function openLanding(page: Page): Promise<void> {
  await page.goto('/');
  await expect(landing(page)).toBeVisible();
}

/** Auswahl über die kuratierte Karte; der bestehende Projekt-Tab bleibt danach unverändert. */
async function openCurated(page: Page): Promise<void> {
  await page.locator('.prod-card[data-form-id="jewelry-roll"] .tpl-card-action').click();
  await expect(page).toHaveURL(/#\/sandbox$/);
  await expect(page.locator('.topbar .project-name')).toHaveValue('Schmuckrolle');
  await expect(page.locator('.canvas-svg')).toBeVisible();
  await expect(page.locator('.canvas-svg g.mod')).toHaveCount(5);
}

/** Die alten Abnahmetests arbeiten mit der Buch-Grundform; sie bleibt im Projekt-Tab erreichbar. */
async function openLegacyBase(page: Page): Promise<void> {
  await page.goto('/#/sandbox');
  await expect(page.locator('.canvas-svg')).toBeVisible();
  await tab(page, 'Projekt').click();
  await expect(page.locator('.form-picker-card[data-form-id]')).toHaveCount(24);
  await page.locator('.form-picker-card[data-form-id="book"]').click();
  await tab(page, 'Designen').click();
}

test.describe('Landingpage: kuratierte 2D-Bibliothek', () => {
  test('ist die erste Seite und zeigt ausschließlich die geprüfte Produktempfehlung', async ({ page }) => {
    await openLanding(page);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('.topbar')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Was möchtest du nähen?' })).toBeVisible();
    await expect(page.locator('.landing-sub')).toContainText(/1 vollständige Vorlage/);
    await expect(page.locator('.landing-section-hint')).toContainText('1 Produkt');
    await expect(page.locator('.prod-card')).toHaveCount(1);
    await expect(page.locator('.tpl-card')).toHaveCount(0);
    await expect(page.locator('[data-project-template-id]')).toHaveCount(0);
    await expect(page.locator('[data-hook-kind="base"]')).toHaveCount(0);
  });

  test('zeigt registrierte Texte und eine flache, konstruktionsgetreue Schnittteilvorschau', async ({ page }) => {
    await openLanding(page);
    const card = curatedCard(page);
    await expect(card.locator('.tpl-card-name')).toHaveText('Schmuckrolle');
    await expect(card.locator('.tpl-card-desc')).toContainText('Gepolsterte Matte');
    await expect(card.locator('.prod-card-feats')).toContainText('Ring- und Ohrringzone');
    await expect(card.locator('.tpl-card-meta')).toHaveText('260 × 40 × 40 mm');
    const illustration = card.locator('svg[data-template-illustration="jewelry-roll"]');
    await expect(illustration).toHaveAttribute('role', 'img');
    await expect(illustration).toHaveAttribute('aria-label', 'Schmuckrolle');
    await expect(illustration).toHaveAttribute('data-view', 'flat');
    await expect(illustration.locator('[data-view="closed"]')).toHaveCount(0);
    await expect(illustration.locator('[data-view="open"]')).toHaveCount(0);
    await expect(illustration.locator('[data-piece-id="panel-aussen"]')).toHaveAttribute('data-piece-size', '540x440');
    await expect(illustration.locator('[data-piece-id="rolle-polster"]')).toHaveAttribute('data-piece-size', '500x400');
    await expect(illustration.locator('[data-piece-id="panel-futter"]')).toHaveAttribute('data-piece-size', '540x440');
    await expect(illustration.locator('[data-piece-id="bindeband"]')).toHaveAttribute('data-piece-size', '60x426');
    await expect(illustration.locator('path[stroke-dasharray="5 2"]')).not.toHaveCount(0);
    for (const [id, label] of [
      ['M09', 'Ringhalter'],
      ['M10', 'Ohrringhalter'],
      ['M11', 'Kettenhalter'],
      ['M03', 'Reißverschlussfach'],
      ['M14', 'Zubehörfach'],
    ] as const) {
      await expect(illustration.locator(`rect[data-placement="${id}"] title`)).toHaveText(label);
    }
  });

  test('Auswahl öffnet die Schmuckrolle mit ihrem unveränderten Innenleben', async ({ page }) => {
    await openLanding(page);
    await openCurated(page);
    await tab(page, 'Projekt').click();
    await expect(page.locator('.form-picker-card[data-form-id]')).toHaveCount(24);
    await expect(page.locator('.form-picker-card[data-form-id="jewelry-roll"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.template-card')).toHaveCount(16);
    await expect(page.locator('.lib-row')).toHaveCount(0);
    await tab(page, 'Designen').click();
    await expect(page.locator('.canvas-svg g.mod')).toHaveCount(5);
  });

  test('alle elf entfernten Produkte bleiben im Projekt-Tab auswählbar', async ({ page }) => {
    await openLanding(page);
    await expect(page.locator('.prod-card')).toHaveCount(1);
    await page.getByRole('button', { name: /Direkt zur Sandbox/ }).click();
    await tab(page, 'Projekt').click();
    const picker = page.locator('.form-picker-card[data-form-id]');
    await expect(picker).toHaveCount(24);
    for (const id of [
      'toiletry-hang', 'makeup-case', 'tech-organizer', 'boxy-pouch', 'bag-insert', 'accordion',
      'roll-organizer', 'art-portfolio', 'craft-case', 'travel-wallet', 'lunch-bag',
      'book', 'rect-zip', 'flat-pouch', 'box-pouch', 'round', 'triangle', 'fold-multi',
      'roll-up', 'zip-around', 'flap-snap', 'cosmetic', 'compartment',
    ]) {
      await expect(page.locator(`.form-picker-card[data-form-id="${id}"]`), id).toHaveCount(1);
    }
  });

  test('gesamte Karte ist Auswahlfläche (Maus)', async ({ page }) => {
    await openLanding(page);
    await curatedCard(page).click({ position: { x: 20, y: 20 } });
    await expect(page).toHaveURL(/#\/sandbox$/);
    await expect(page.locator('.topbar .project-name')).toHaveValue('Schmuckrolle');
  });

  test('Tastatur: Produktknopf per Tab und Enter auswählen', async ({ page }) => {
    await openLanding(page);
    const action = curatedCard(page).locator('.tpl-card-action');
    await action.focus();
    await expect(action).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/sandbox$/);
    await expect(page.locator('.topbar .project-name')).toHaveValue('Schmuckrolle');
  });

  test('Touch: Auswahl per Tap auf die Karte', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await openLanding(page);
    await curatedCard(page).tap();
    await expect(page).toHaveURL(/#\/sandbox$/);
    await expect(page.locator('.topbar .project-name')).toHaveValue('Schmuckrolle');
    await context.close();
  });

  test('Auswahl bleibt nach Reload erhalten und erzeugt kein Bibliotheksduplikat', async ({ page }) => {
    await openLanding(page);
    await openCurated(page);
    await page.reload();
    await expect(page).toHaveURL(/#\/sandbox$/);
    await expect(page.locator('.topbar .project-name')).toHaveValue('Schmuckrolle');
    await tab(page, 'Projekt').click();
    await expect(page.locator('.form-picker-card[data-form-id="jewelry-roll"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.lib-row')).toHaveCount(0);
  });

  test('direkte Sandbox-URL und „Vorlagen“ funktionieren weiter', async ({ page }) => {
    await page.goto('/#/sandbox');
    await expect(page.locator('.topbar')).toBeVisible();
    await expect(page.locator('.canvas-svg')).toBeVisible();
    await page.getByRole('button', { name: /Vorlagen/ }).first().click();
    await expect(landing(page)).toBeVisible();
    await expect(curatedCard(page)).toBeVisible();
  });

  test('ungespeicherte Änderungen: Abbrechen bleibt auf der Landingpage, Verwerfen öffnet die Vorlage', async ({ page }) => {
    await page.goto('/#/sandbox');
    await page.locator('.topbar .project-name').fill('Ungespeicherter Test');
    await page.getByRole('button', { name: /Vorlagen/ }).first().click();
    await curatedCard(page).locator('.tpl-card-action').click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(curatedCard(page)).toBeVisible();
    await curatedCard(page).locator('.tpl-card-action').click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Verwerfen', exact: true }).click();
    await expect(page).toHaveURL(/#\/sandbox$/);
    await expect(page.locator('.topbar .project-name')).toHaveValue('Schmuckrolle');
    await expect(page.locator('.canvas-svg g.mod')).toHaveCount(5);
  });

  const viewports = [360, 390, 430, 768, 1024, 1440] as const;
  for (const width of viewports) {
    test(`${width}px: eine zentrierte Karte, lesbare Illustration, kein horizontaler Überlauf`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openLanding(page);
      const metrics = await page.evaluate(() => {
        const card = document.querySelector('.prod-card')!.getBoundingClientRect();
        const illu = document.querySelector('.tpl-card-illu')!.getBoundingClientRect();
        const svg = document.querySelector('.tpl-card-illu svg')!.getBoundingClientRect();
        const action = document.querySelector('.tpl-card-action')!.getBoundingClientRect();
        const name = document.querySelector('.tpl-card-name')!;
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          cardRight: card.right,
          cardLeft: card.left,
          cardWidth: card.width,
          cardHeight: card.height,
          illuWidth: illu.width,
          svgInside: svg.left >= illu.left - 2 && svg.right <= illu.right + 2 && svg.top >= illu.top - 2 && svg.bottom <= illu.bottom + 2,
          actionHeight: action.height,
          actionClipped: document.querySelector('.tpl-card-action')!.scrollWidth > document.querySelector('.tpl-card-action')!.clientWidth + 1,
          nameFont: parseFloat(getComputedStyle(name).fontSize),
        };
      });
      expect(metrics.overflow).toBeLessThanOrEqual(1);
      expect(metrics.cardLeft).toBeGreaterThanOrEqual(0);
      expect(metrics.cardRight).toBeLessThanOrEqual(width + 1);
      expect(metrics.cardWidth).toBeGreaterThanOrEqual(300);
      expect(metrics.cardWidth).toBeLessThanOrEqual(421);
      expect(metrics.cardHeight).toBeLessThanOrEqual(460);
      expect(metrics.illuWidth).toBeGreaterThan(250);
      expect(metrics.svgInside).toBe(true);
      expect(metrics.actionHeight).toBeGreaterThanOrEqual(30);
      expect(metrics.actionClipped).toBe(false);
      expect(metrics.nameFont).toBeGreaterThanOrEqual(14);
    });
  }

  test('keine Konsolenfehler auf der Landingpage', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await openLanding(page);
    await expect(curatedCard(page)).toBeVisible();
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('Legacy-Helfer: Buch-Grundform bleibt über den Projekt-Tab erreichbar', async ({ page }) => {
    await openLegacyBase(page);
    await expect(page.locator('.form-picker-card[data-form-id="book"]')).toHaveCount(0);
    await tab(page, 'Projekt').click();
    await expect(page.locator('.form-picker-card[data-form-id="book"]')).toHaveAttribute('aria-pressed', 'true');
    await tab(page, 'Designen').click();
    await expect(page.locator('.canvas-svg')).toBeVisible();
  });
});
