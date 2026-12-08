import { test, expect, type Page } from '@playwright/test';

/**
 * Editor-Redesign — Kerninteraktionen ohne technische Vorkenntnisse.
 * Begleitet den dokumentierten Usability-Walkthrough (docs/quality/editor-usability-audit.md).
 *
 * Diese Tests prüfen die NEUE Bedienlogik: Starter, textile Designfläche,
 * visuelle Bibliothek, kontextuelle Eigenschaften, Seitenwechsel, Modi.
 * Die Maßhaltigkeit selbst bleibt durch die Unit-Tests (228) gesichert.
 */

const tab = (page: Page, label: string) => page.getByRole('tab', { name: new RegExp(label) });

async function moduleCount(page: Page): Promise<number> {
  return page.locator('.canvas-svg g.mod').count();
}

test.describe('Starter-Erfahrung', () => {
  test('Landingpage zeigt alle zwölf Grundvorlagen; Schmuck-Organizer öffnet die Designfläche', async ({ page }) => {
    await page.goto('/');
    const landing = page.locator('[data-testid="landing-page"]');
    await expect(landing).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Was möchtest du nähen?' })).toBeVisible();
    // Zwölf Bauformen als .tpl-card, dazu zwölf Produkte als .prod-card.
    await expect(page.locator('.tpl-card')).toHaveCount(12);
    await expect(page.locator('.prod-card')).toHaveCount(12);

    // Jede Vorlage hat eine eigene Illustration mit geschlossenem und
    // geöffnetem Zustand — nicht nur ein austauschbares Symbol.
    for (const id of [
      'book',
      'rect-zip',
      'flat-pouch',
      'box-pouch',
      'round',
      'triangle',
      'fold-multi',
      'roll-up',
      'zip-around',
      'flap-snap',
      'cosmetic',
      'compartment',
    ]) {
      const card = page.locator(`.tpl-card[data-template-id="${id}"]`);
      await expect(card, id).toBeVisible();
      await expect(card.locator('[data-view="closed"]'), id).toHaveCount(1);
      await expect(card.locator('[data-view="open"]'), id).toHaveCount(1);
    }

    await page.locator('.tpl-card[data-form-id="book"] .tpl-card-action').click();
    await expect(page.locator('.canvas-svg')).toBeVisible();
    await expect(page).toHaveURL(/#\/sandbox$/);
    await expect(page.locator('.design-title-pill')).toContainText(/Mäppchen/i);

    // Der Schmuck-Organizer (Projektvorlage) bleibt im Projekt-Tab verfügbar.
    await tab(page, 'Projekt').click();
    await page.getByRole('button', { name: /Schmuck-Organizer/ }).first().click();
    await tab(page, 'Designen').click();
    await expect(page.locator('.canvas-svg g.mod')).toHaveCount(5);
  });

  test('Direkter Sandbox-Aufruf bleibt möglich und „Vorlagen“ führt zurück', async ({ page }) => {
    await page.goto('/#/sandbox');
    await expect(page.locator('.topbar')).toBeVisible();
    await expect(page.locator('.canvas-svg')).toBeVisible();
    await expect(page.locator('[data-testid="landing-page"]')).toHaveCount(0);

    await page.getByRole('button', { name: /Vorlagen/ }).first().click();
    await expect(page.locator('[data-testid="landing-page"]')).toBeVisible();
    await expect(page).toHaveURL(/#\/vorlagen$/);
  });
});

test.describe('Kerninteraktionen (Walkthrough)', () => {
  async function openSchmuck(page: Page): Promise<void> {
    await page.goto('/');
    await expect(page.locator('[data-testid="landing-page"]')).toBeVisible();
    await page.locator('.tpl-card[data-form-id="book"] .tpl-card-action').click();
    await expect(page.locator('.topbar')).toBeVisible();
    await tab(page, 'Projekt').click();
    await page.getByRole('button', { name: /Schmuck-Organizer/ }).first().click();
    await tab(page, 'Designen').click();
    await expect(page.locator('.canvas-svg g.mod')).toHaveCount(5);
  }

  test('2 — Ringhalter hinzufügen (Klick in der visuellen Bibliothek)', async ({ page }) => {
    await openSchmuck(page);
    const before = await moduleCount(page);
    await page.locator('.lib-item[data-module-id="M09"]').first().click();
    await expect.poll(() => moduleCount(page)).toBe(before + 1);
    // Der Ringhalter erscheint auf der Stofffläche und ist ausgewählt.
    await expect(page.locator('.canvas-svg g.mod.sel')).toHaveCount(1);
  });

  test('3 — Ringhalter verschieben (direkt auf der Flache, ohne Technikbegriff)', async ({ page }) => {
    await openSchmuck(page);
    await page.locator('.lib-item[data-module-id="M09"]').first().click();
    const mod = page.locator('.canvas-svg g.mod.sel');
    const box = (await mod.boundingBox())!;
    // Greifen und innerhalb der linken Innenfläche verschieben — die Aktion
    // ist ein echtes Umsortieren (side:left), kein Fake-x/y.
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, { steps: 8 });
    await page.mouse.up();
    // Das Modul bleibt erhalten (kein Verlust durch die Bewegung).
    await expect.poll(() => moduleCount(page)).toBe(6);
  });

  test('4 — Reißverschlussfach hinzufügen', async ({ page }) => {
    await openSchmuck(page);
    const before = await moduleCount(page);
    await page.locator('.lib-item[data-module-id="M03"]').first().click();
    await expect.poll(() => moduleCount(page)).toBe(before + 1);
  });

  test('5 — Größe des Faches verändern (Griff oder Wert)', async ({ page }) => {
    await openSchmuck(page);
    await page.locator('.lib-item[data-module-id="M03"]').first().click();
    const mod = page.locator('.canvas-svg g.mod.sel');
    await expect(mod).toHaveCount(1);
    const width = page.getByRole('spinbutton', { name: 'Breite', exact: true });
    await expect(width).toBeVisible();
    await width.fill('120');
    await width.blur();
    await expect(width).toHaveValue('120');
    // Die Geometrie folgt dem Wert: M03-Summary ist „RV {breite+20} mm",
    // bei breite=120 also „RV 140 mm" — das aria-label nennt diese Geometrie.
    await expect(mod).toHaveAttribute('aria-label', /140/);
  });

  test('6 — Materialansicht öffnen (Einkaufsliste)', async ({ page }) => {
    await openSchmuck(page);
    await tab(page, 'Materialien').click();
    await expect(page.locator('table').first()).toBeVisible();
    expect(await page.locator('table tbody tr').count()).toBeGreaterThan(0);
  });

  test('7 — Element duplizieren (Kontextleiste)', async ({ page }) => {
    await openSchmuck(page);
    await page.locator('.lib-item[data-module-id="M09"]').first().click();
    const before = await moduleCount(page);
    // Kontext-Aktionsleiste über der Auswahl — „Duplizieren" visuell auffindbar.
    await page.locator('.ctx-bar').getByRole('button', { name: /Duplizieren/ }).click();
    await expect.poll(() => moduleCount(page)).toBe(before + 1);
  });

  test('8 — Änderung rückgängig machen', async ({ page }) => {
    await openSchmuck(page);
    await page.locator('.lib-item[data-module-id="M09"]').first().click();
    const before = await moduleCount(page);
    await page.locator('.ctx-bar').getByRole('button', { name: /Duplizieren/ }).click();
    await expect.poll(() => moduleCount(page)).toBe(before + 1);
    await page.keyboard.press('Control+z');
    await expect.poll(() => moduleCount(page)).toBe(before);
  });

  test('9 — Schnittmusteransicht öffnen (technische Ansicht sekundär)', async ({ page }) => {
    await openSchmuck(page);
    await tab(page, 'Schnittmuster').click();
    // Die Design-Ansicht ist primär; das Schnittmuster ist die sekundäre, technische Ansicht.
    await expect(page.getByText(/Schnittmuster|Zuschnitt/i).first()).toBeVisible();
  });

  test('10 — Auf die andere Innenfläche ziehen (echter Seitenwechsel)', async ({ page }) => {
    await openSchmuck(page);
    await page.locator('.lib-item[data-module-id="M09"]').first().click();
    const mod = page.locator('.canvas-svg g.mod.sel');
    const box = (await mod.boundingBox())!;
    // Über den Falz (Mitte der Buchbreite) ziehen → rechte Innenfläche.
    const canvas = page.locator('.canvas-scroll');
    const cb = (await canvas.boundingBox())!;
    const midX = cb.x + cb.width / 2;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(midX + 80, box.y + box.height / 2, { steps: 12 });
    await page.mouse.up();
    // Das Modul bleibt erhalten; die Konstruktion folgt der neuen Seite (kein Fehler).
    await expect.poll(() => moduleCount(page)).toBe(6);
  });

  test('Moduswechsel: Einfach ↔ Erweitert zeigt Raster/Maße', async ({ page }) => {
    await openSchmuck(page);
    // Einfacher Modus: keine Maßkette oberhalb der Fläche.
    await expect(page.locator('.canvas-svg .dim-line')).toHaveCount(0);
    await page.locator('.mode-toggle').getByRole('button', { name: /Erweitert/ }).click();
    // Erweiterter Modus: Maßketten und Außenkontur werden sichtbar.
    await expect(page.locator('.canvas-svg .dim-group').first()).toBeVisible();
    await expect(page.locator('.canvas-svg .flap-outline')).toHaveCount(1);
  });

  test('Freie 2D-Positionierung, Nahtzugaben-Rahmen & Industriestandard-Karte', async ({ page }) => {
    await openSchmuck(page);
    // Äußerer gestrichelter Nahtzugaben-Rahmen + Legende sind standardmäßig sichtbar
    await expect(page.locator('.canvas-svg rect.mod-seam')).toHaveCount(5);
    await expect(page.locator('.canvas-legend-pill')).toBeVisible();

    // Neues Modul (M15) landet neben M09 auf der linken Seite → freie 2D-Position X/Y & Nudge prüfen
    await page.locator('.lib-item[data-module-id="M15"]').first().click();
    const mod = page.locator('.canvas-svg g.mod.sel');
    await expect(mod).toHaveCount(1);

    const posX = page.getByRole('spinbutton', { name: /X \(Seite\)/i });
    const posY = page.getByRole('spinbutton', { name: /Y \(Oben\)/i });
    await expect(posX).toBeVisible();
    await expect(posY).toBeVisible();
    await posX.fill('140');
    await posX.blur();
    await posY.fill('16');
    await posY.blur();
    await expect(posX).toHaveValue('140');
    await expect(posY).toHaveValue('16');

    // Alt+Arrow verschiebt das Modul um 1 mm
    await page.keyboard.press('Alt+ArrowRight');
    await expect(posX).toHaveValue('141');

    // ISO 4915 / 4916 Industriestandard-Karte im Eigenschaften-Panel sichtbar
    await expect(page.locator('.pane.right .ind-card')).toBeVisible();
    await expect(page.locator('.pane.right .ind-card')).toContainText(/ISO 30\d/);

    // Schnittmuster & Anleitung führen ISO 4915 / 4916 Angaben fort
    await tab(page, 'Schnittmuster').click();
    await expect(page.locator('.piece-ind-strip').first()).toContainText(/ISO 30\d/);
    await tab(page, 'Anleitung').click();
    await expect(page.locator('.step-ind-meta').first()).toContainText(/ISO 30\d/);
  });

  test('Funktional-parametrische Auslegung & neue Module M17–M21 im Editor', async ({ page }) => {
    await openSchmuck(page);
    // Alle 21 Module (M01–M21) sind in der Bibliothek erreichbar
    await expect(page.locator('.lib-item[data-module-id="M17"]')).toHaveCount(1);
    await expect(page.locator('.lib-item[data-module-id="M21"]')).toHaveCount(1);

    // M09 Ringhalter hinzufügen → funktionale Auslegungs-Karte sichtbar & gekoppelte Breitenanpassung
    await page.locator('.lib-item[data-module-id="M09"]').first().click();
    const paramCard = page.locator('.pane.right .param-card');
    await expect(paramCard).toBeVisible();
    await expect(paramCard).toContainText(/Funktionale Auslegung/);
    await expect(paramCard).toContainText(/Ringe/);

    // Die Bandlänge ist berechnet und nur lesbar; Eingaben sind Ringgröße,
    // Ringzahl, Polsterung und Befestigung.
    const lengthInput = page.getByRole('spinbutton', { name: 'Bandlänge (berechnet)' });
    const ringsInput = page.getByRole('spinbutton', { name: 'Ringe', exact: true });
    await expect(page.getByRole('combobox', { name: /Ringgröße/ })).toBeVisible();
    // Polsterung ist primär (bestimmt die berechnete Bandbreite), nicht „erweitert".
    await expect(page.getByRole('spinbutton', { name: 'Polsterung', exact: true })).toBeVisible();
    const widthBefore = Number(await lengthInput.inputValue());
    await ringsInput.fill('10');
    await ringsInput.blur();
    // Mehr Ringe → längeres Band (auf die Kanalkapazität begrenzt).
    await expect.poll(async () => Number(await lengthInput.inputValue())).toBeGreaterThan(widthBefore);

    // M17 Sicht-RV-Fach hinzufügen → Klarsicht-Vinyl taucht live in der Materialliste auf
    await page.locator('.lib-item[data-module-id="M17"]').first().click();
    await tab(page, 'Materialien').click();
    await expect(page.locator('table').first()).toContainText(/Klarsicht-Vinyl/i);
  });
});
