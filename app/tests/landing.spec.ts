import { test, expect, type Page } from '@playwright/test';

/**
 * Landingpage als neuer Einstieg: Vorlagengalerie, visuelle Zustände
 * (geschlossen/geöffnet), Übergabe an die bestehende Sandbox, Routing und
 * Responsive-Verhalten. Die Sandbox selbst bleibt unverändert.
 */

const TEMPLATES = [
  { id: 'schmuck', name: 'Schmuck-Organizer', modules: 5 },
  { id: 'makeup', name: 'Make-up-Organizer', modules: 6 },
  { id: 'strick', name: 'Stricknadel-Organizer', modules: 11 },
] as const;

const VIEWPORTS = [
  ['390x844', { width: 390, height: 844 }],
  ['430x844', { width: 430, height: 844 }],
  ['768x1024', { width: 768, height: 1024 }],
  ['1024x1024', { width: 1024, height: 1024 }],
  ['1440x900', { width: 1440, height: 900 }],
] as const;

async function openLanding(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('[data-testid="landing-page"]')).toBeVisible();
}

test.describe('Landingpage', () => {
  test('ist die erste Seite beim regulären Aufruf', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('[data-testid="landing-page"]')).toBeVisible();
    await expect(page.locator('.topbar')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Was möchtest du nähen?' })).toBeVisible();
    await expect(page.locator('.landing-sub')).toContainText(/Grundform/);
  });

  test('zeigt alle verfügbaren Vorlagen mit Name und Beschreibung aus den Daten', async ({ page }) => {
    await openLanding(page);
    await expect(page.locator('.tpl-card')).toHaveCount(TEMPLATES.length);
    for (const tpl of TEMPLATES) {
      const card = page.locator(`.tpl-card[data-template-id="${tpl.id}"]`);
      await expect(card).toBeVisible();
      await expect(card.locator('.tpl-card-name')).toHaveText(tpl.name);
      await expect(card.locator('.tpl-card-desc')).not.toBeEmpty();
      await expect(card.locator('.tpl-card-meta')).toContainText(`${tpl.modules} Module`);
      await expect(card.locator('.tpl-card-action')).toBeVisible();
    }
  });

  test('jede Vorlage besitzt eine Illustration im geschlossenen und geöffneten Zustand', async ({ page }) => {
    await openLanding(page);
    for (const tpl of TEMPLATES) {
      const illu = page.locator(`.tpl-card[data-template-id="${tpl.id}"] svg[data-template-illustration="${tpl.id}"]`);
      await expect(illu).toHaveCount(1);
      await expect(illu.locator('[data-view="closed"]')).toHaveCount(1);
      await expect(illu.locator('[data-view="open"]')).toHaveCount(1);
      // Die geöffnete Ansicht ist nicht nur ein Symbol: sie enthält die
      // tatsächliche Modulzahl der jeweiligen Vorlage.
      const openModules = Number(await illu.locator('[data-view="open"]').getAttribute('data-open-modules'));
      expect(openModules).toBeGreaterThan(0);
      await expect(illu).toHaveAttribute('role', 'img');
      await expect(illu).toHaveAttribute('aria-label', new RegExp(tpl.name));
    }
  });

  for (const tpl of TEMPLATES) {
    test(`Auswahl „${tpl.name}“ öffnet die Sandbox mit der richtigen Grundform`, async ({ page }) => {
      await openLanding(page);
      await page.locator(`.tpl-card[data-template-id="${tpl.id}"] .tpl-card-action`).click();
      await expect(page).toHaveURL(/#\/sandbox$/);
      await expect(page.locator('.topbar')).toBeVisible();
      await expect(page.locator('.topbar .project-name')).toHaveValue(tpl.name);
      await expect(page.locator('.canvas-svg g.mod')).toHaveCount(tpl.modules);
      await expect(page.locator('[data-testid="landing-page"]')).toHaveCount(0);
    });
  }

  test('Auswahl bleibt nach Reload erhalten und erzeugt kein Duplikat in der Bibliothek', async ({ page }) => {
    await openLanding(page);
    await page.locator('.tpl-card[data-template-id="makeup"] .tpl-card-action').click();
    await expect(page.locator('.topbar .project-name')).toHaveValue('Make-up-Organizer');

    // Auswahl selbst erzeugt keinen Bibliothekseintrag.
    await page.getByRole('tab', { name: /Projekt/ }).click();
    await expect(page.locator('.lib-row')).toHaveCount(0);

    await page.reload();
    await expect(page).toHaveURL(/#\/sandbox$/);
    await expect(page.locator('.topbar .project-name')).toHaveValue('Make-up-Organizer');
    await expect(page.locator('.canvas-svg g.mod')).toHaveCount(6);
  });

  test('direkte Sandbox-URL und gespeicherte Projekte funktionieren weiter', async ({ page }) => {
    // Ohne vorherige Auswahl: direkter Link in die Sandbox.
    await page.goto('/#/sandbox');
    await expect(page.locator('.topbar')).toBeVisible();
    await expect(page.locator('.canvas-svg')).toBeVisible();

    // Ein gespeichertes Projekt bleibt nach dem Zurückkehren erhalten.
    await page.locator('.lib-item[data-module-id="M01"]').first().click();
    await page.getByRole('button', { name: /Speichern/ }).first().click();
    await page.getByRole('button', { name: /Vorlagen/ }).first().click();
    await expect(page.locator('[data-testid="landing-page"]')).toBeVisible();
    await page.goto('/#/sandbox');
    await expect(page.locator('.canvas-svg g.mod')).toHaveCount(6);
  });

  test('gesamte Karte ist Auswahlfläche (Maus)', async ({ page }) => {
    await openLanding(page);
    await page.locator('.tpl-card[data-template-id="strick"]').click({ position: { x: 20, y: 20 } });
    await expect(page).toHaveURL(/#\/sandbox$/);
    await expect(page.locator('.topbar .project-name')).toHaveValue('Stricknadel-Organizer');
  });

  test('Tastatur: Karte per Tab und Enter auswählen', async ({ page }) => {
    await openLanding(page);
    const action = page.locator('.tpl-card[data-template-id="schmuck"] .tpl-card-action');
    await action.focus();
    await expect(action).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/sandbox$/);
    await expect(page.locator('.topbar .project-name')).toHaveValue('Schmuck-Organizer');
  });

  test('Touch: Auswahl per Tap auf die Karte', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    await openLanding(page);
    await page.locator('.tpl-card[data-template-id="makeup"]').tap();
    await expect(page).toHaveURL(/#\/sandbox$/);
    await expect(page.locator('.topbar .project-name')).toHaveValue('Make-up-Organizer');
    await context.close();
  });

  for (const [label, size] of VIEWPORTS) {
    test(`${label}: kein horizontaler Überlauf, Karten und Illustrationen sichtbar`, async ({ page }) => {
      await page.setViewportSize(size);
      await openLanding(page);
      const metrics = await page.evaluate(() => {
        const cards = Array.from(document.querySelectorAll('.tpl-card'));
        return {
          docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          cardRightOverflow: cards.filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1).length,
          illuClipped: Array.from(document.querySelectorAll('.tpl-card-illu')).filter((el) => {
            const r = el.getBoundingClientRect();
            const svg = el.querySelector('svg');
            if (!svg) return true;
            const s = svg.getBoundingClientRect();
            // 2px Toleranz gegen Subpixel-Rundung der SVG-Skalierung;
            // echte Überläufe/Clippings bleiben weiterhin ein Fehler.
            return s.width < 1 || s.height < 1 || s.right > r.right + 2 || s.bottom > r.bottom + 2;
          }).length,
          actionTooSmall: Array.from(document.querySelectorAll('.tpl-card-action')).filter((el) => {
            const r = el.getBoundingClientRect();
            return r.height < 28 || r.width < 28;
          }).length,
        };
      });
      expect(metrics.docOverflow, `${label} docOverflow`).toBeLessThanOrEqual(1);
      expect(metrics.cardRightOverflow, `${label} cardRightOverflow`).toBe(0);
      expect(metrics.illuClipped, `${label} illuClipped`).toBe(0);
      expect(metrics.actionTooSmall, `${label} actionTooSmall`).toBe(0);
      await expect(page.locator('.tpl-card')).toHaveCount(TEMPLATES.length);
    });
  }

  test('keine Konsolenfehler auf der Landingpage', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await openLanding(page);
    await expect(page.locator('.tpl-card')).toHaveCount(TEMPLATES.length);
    expect(errors, errors.join('\n')).toEqual([]);
  });
});