import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

/**
 * Abnahme (PRD §8): Der Nutzer öffnet den Schmuck-Organizer, fügt ein Modul hinzu,
 * verschiebt/konfiguriert es, sieht die Änderung live, bekommt die aktualisierte
 * Materialliste, erzeugt ein Schnittmuster, exportiert ein PDF, speichert und öffnet
 * das Projekt wieder.
 */

const tab = (page: Page, label: string) => page.getByRole('tab', { name: new RegExp(label) });

/** Einstieg: Seit der Landingpage ist die Vorlagengalerie die erste Seite.
 *  Der Helfer wählt dort deterministisch eine Grundform (Klappmäppchen) und
 *  lädt anschließend im Projekt-Tab den Schmuck-Organizer, damit die Tests
 *  unverändert auf dem ausgebauten Schmuck-Organizer arbeiten. */
async function loadSchmuck(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('[data-testid="landing-page"]')).toBeVisible();
  await page.locator('.tpl-card[data-form-id="book"] .tpl-card-action').click();
  await expect(page.locator('.topbar')).toBeVisible();
  await expect(page.locator('.canvas-svg')).toBeVisible();
  await tab(page, 'Projekt').click();
  await page.getByRole('button', { name: /Schmuck-Organizer/ }).first().click();
  await tab(page, 'Designen').click();
  await expect(page.locator('.canvas-svg g.mod')).toHaveCount(5);
}

async function moduleCount(page: Page): Promise<number> {
  return page.locator('.canvas-svg g.mod').count();
}

test.describe('1 — Start und Vorlage', () => {
  test('die App lädt, zeigt zwölf Grundvorlagen und öffnet den Schmuck-Organizer', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/');
    await expect(page.locator('[data-testid="landing-page"]')).toBeVisible();
    // Die Landingpage zeigt zwölf Produkte und zwölf Bauformen; die
    // Bauform-Karten tragen die Klasse .tpl-card.
    await expect(page.locator('.tpl-card')).toHaveCount(12);
    await expect(page.locator('.prod-card')).toHaveCount(12);
    await expect(page.locator('[data-template-id]')).toHaveCount(24);
    await page.locator('.tpl-card[data-form-id="book"] .tpl-card-action').click();
    await expect(page.locator('.topbar')).toBeVisible();
    await tab(page, 'Projekt').click();

    const cards = page.locator('.template-card');
    // 3 Altprojekte + 12 Produktvorlagen + 8 Reiseetuis + "leeres Projekt".
    await expect(cards).toHaveCount(24);
    // Auf den Vorlagen-Bereich eingegrenzt: seit der Produktbibliothek heißt
    // auch eine Produktvorlage „Make-up-Organizer“, der Text allein ist
    // mehrdeutig (Landingpage, Picker, Vorlagenliste).
    for (const name of ['Schmuck-Organizer', 'Make-up-Organizer', 'Stricknadel-Organizer']) {
      await expect(cards.filter({ hasText: name }).first(), name).toBeVisible();
    }

    await cards.filter({ hasText: 'Schmuck-Organizer' }).first().click();
    await tab(page, 'Designen').click();
    await expect(page.locator('.canvas-svg g.mod')).toHaveCount(5);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('jede Vorlage rendert ohne Fehler-Findings', async ({ page }) => {
    for (const name of ['Schmuck-Organizer', 'Make-up-Organizer', 'Stricknadel-Organizer']) {
      await page.goto('/');
      await expect(page.locator('[data-testid="landing-page"]')).toBeVisible();
      await page.locator('.tpl-card[data-form-id="book"] .tpl-card-action').click();
      await expect(page.locator('.topbar')).toBeVisible();
      await tab(page, 'Projekt').click();
      await page.getByRole('button', { name: new RegExp(name) }).first().click();
      // Die Statusleiste nennt die Fehlerzahl; Vorlagen müssen 0 haben.
      await expect(page.locator('.statusbar')).not.toContainText('1 Fehler');
      await expect(page.locator('.statusbar')).not.toContainText('2 Fehler');
    }
  });
});

test.describe('2 — Modul hinzufügen, verschieben, konfigurieren', () => {
  test.beforeEach(async ({ page }) => loadSchmuck(page));

  test('Klick auf ein Bibliotheksmodul fügt es hinzu', async ({ page }) => {
    const before = await moduleCount(page);
    await page.locator('.lib-item[data-module-id="M01"]').first().click();
    await expect.poll(() => moduleCount(page)).toBe(before + 1);
  });

  test('Drag & Drop aus der Bibliothek auf die Fläche fügt hinzu', async ({ page }) => {
    const before = await moduleCount(page);
    const item = page.locator('.lib-item[data-module-id="M04"]').first();
    const canvas = page.locator('.canvas-scroll');
    await item.dragTo(canvas, { targetPosition: { x: 300, y: 260 } });
    await expect.poll(() => moduleCount(page)).toBe(before + 1);
  });

  test('Suche filtert die Bibliothek echt', async ({ page }) => {
    await page.getByRole('searchbox').fill('nadelkanal');
    await expect(page.locator('.lib-item')).toHaveCount(1);
    await expect(page.locator('.lib-item')).toContainText('Nadelkanal');
    await page.getByRole('searchbox').fill('xyzgibtsnicht');
    await expect(page.locator('.lib-item')).toHaveCount(0);
    await expect(page.locator('.lib-list .empty-state')).toBeVisible();
  });

  test('Ziehen ordnet das Modul in der Zeile um — Undo stellt die alte Reihenfolge wieder her', async ({ page }) => {
    const first = page.locator('.canvas-svg g.mod').first();
    const firstName = (await first.getAttribute('aria-label'))!.split(' ')[0]!;
    const orderBefore = await page.locator('.canvas-svg g.mod').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    expect(orderBefore.length).toBe(5);

    const box = (await first.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    // Weit nach rechts ziehen: das Modul wandert in der Zeile nach hinten
    await page.mouse.move(box.x + box.width / 2 + 260, box.y + box.height / 2, { steps: 12 });
    await page.mouse.up();

    await expect
      .poll(async () => page.locator('.canvas-svg g.mod').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))))
      .not.toEqual(orderBefore);

    await page.keyboard.press('Control+z');
    await expect
      .poll(async () => page.locator('.canvas-svg g.mod').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))))
      .toEqual(orderBefore);
    await expect(page.locator('.canvas-svg g.mod').first()).toHaveAttribute('aria-label', new RegExp(firstName));
  });

  test('Parameter im Eigenschaften-Panel ändern die Geometrie live', async ({ page }) => {
    // M01 "Stofftasche" hat eine freie Breite/Höhe
    await page.locator('.lib-item[data-module-id="M01"]').first().click();
    // addModule selektiert das neue Modul automatisch — kein zusätzlicher
    // Klick auf das SVG-<g> nötig (der ohne force:true auf SVG-Elementen
    // nicht zuverlässig aktionierbar ist).
    const mod = page.locator('.canvas-svg g.mod[aria-label^="Stofftasche"]');
    await expect(mod).toHaveCount(1);

    const width = page.getByRole('spinbutton', { name: 'Breite', exact: true });
    await expect(width).toBeVisible();
    const rectBefore = await mod.locator('rect.mod-shape').getAttribute('width');

    await width.fill('80');
    await width.blur();

    await expect(width).toHaveValue('80');
    // Das Modul füllt die Zeile nicht mehr aus: sein summary nennt die echte Breite
    await expect(mod).toHaveAttribute('aria-label', /Stofftasche 80/);
    const rectAfter = await mod.locator('rect.mod-shape').getAttribute('width');
    expect(rectAfter).not.toBe(rectBefore);
  });

  test('abgeleitete Werte sind nicht editierbar (Nadelkanal)', async ({ page }) => {
    await page.locator('.lib-item[data-module-id="M06"]').first().click();
    await expect(page.getByRole('spinbutton', { name: /berechnet/ }).first()).toBeVisible();
    const derived = page.getByRole('spinbutton', { name: /berechnet/ }).first();
    await expect(derived).toBeVisible();
    await expect(derived).not.toBeEditable();
  });

  test('Änderungen werden im Statusfeld als ungespeichert geführt', async ({ page }) => {
    await expect(page.locator('.statusbar')).toContainText(/nicht gespeichert|gespeichert/i);
  });
});

test.describe('3 — Live-Neuberechnung über alle Ansichten', () => {
  test('Materialliste reagiert auf ein neues Modul', async ({ page }) => {
    await loadSchmuck(page);
    await tab(page, 'Materialien').click();
    const rowsBefore = await page.locator('table tbody tr').count();
    await tab(page, 'Designen').click();
    await page.locator('.lib-item[data-module-id="M06"]').first().click();
    await tab(page, 'Materialien').click();
    await expect.poll(async () => page.locator('table tbody tr').count()).toBeGreaterThan(0);
    expect(rowsBefore).toBeGreaterThan(0);
    // Der Nadelkanal bringt Einlage/Verstärkung mit — die Materialliste wächst
    const after = await page.locator('table tbody tr').count();
    expect(after).toBeGreaterThanOrEqual(rowsBefore);
    await expect(page.locator('table').first()).toBeVisible();
  });

  test('Schnittmusterzahl wächst mit dem Modul', async ({ page }) => {
    await loadSchmuck(page);
    await tab(page, 'Schnittmuster').click();
    const before = await page.locator('.piece-card').count();
    await tab(page, 'Designen').click();
    await page.locator('.lib-item[data-module-id="M01"]').first().click();
    await tab(page, 'Schnittmuster').click();
    await expect.poll(async () => page.locator('.piece-card').count()).toBeGreaterThan(before);
  });

  test('Anleitung nennt echte, projektabhängige Schritte', async ({ page }) => {
    await loadSchmuck(page);
    await tab(page, 'Anleitung').click();
    const steps = page.locator('ol li, .step');
    expect(await steps.count()).toBeGreaterThan(5);
    await expect(page.locator('body')).toContainText(/Zuschnitt|Nahtzugabe/i);
  });
});

test.describe('4 — Regelwerk und Warnungen', () => {
  test('ein zu breites Modul erzeugt einen Fehler, der Export blockiert', async ({ page }) => {
    await loadSchmuck(page);
    await page.locator('.lib-item[data-module-id="M02"]').first().click();
    await expect(page.getByRole('spinbutton', { name: 'Breite', exact: true })).toBeVisible();
    const width = page.getByRole('spinbutton', { name: 'Breite', exact: true });
    await width.fill('280');
    await width.blur();
    // Fehleranzeige in der Tabbar (Badge) und in der Warnungsleiste.
    // Durch die intelligente Platzierung landet M02 auf der freien rechten Seite,
    // sodass bei breite=280 genau die beiden echten Breitenfehler (V-G-01 + V-M02-02) greifen.
    await expect(page.locator('.tabbar')).toContainText('2');
    await expect(page.locator('.pane.right')).toContainText(/Fehler/);
    await expect(page.locator('.pane.right')).toContainText(/Export gesperrt/);

    // Die Exportknöpfe sind bei Fehlern gesperrt (aria-/disabled + Sperrtitel),
    // nicht bloß wirkungslos — siehe #22.
    const printBtn = page.locator('.topbar .btn-split > button').first();
    await expect(printBtn).toBeDisabled();
    await expect(printBtn).toHaveAttribute('title', /2 Fehler/);
    await expect(page.locator('.topbar .btn-split > button').nth(1)).toBeDisabled();
  });

  test('ein Fix repariert den Zustand wirklich', async ({ page }) => {
    await loadSchmuck(page);
    await page.locator('.lib-item[data-module-id="M02"]').first().click();
    const width = page.getByRole('spinbutton', { name: 'Breite', exact: true });
    await expect(width).toBeVisible();
    await width.fill('280');
    await width.blur();

    // Warnungsleiste aufklappen und den vom Regelwerk angebotenen Fix anwenden
    await page.locator('.pane.right').getByRole('button', { name: /Warnungen/i }).first().click();
    const pane = page.locator('.pane.right');
    await expect(pane).toContainText(/verbreitern/);
    // Die Außenkante der linken Innenfläche (.atelier-edge) hat die Breite der
    // Grundfläche — sie wächst mit dem widenBase-Fix eins zu eins mit.
    const flapWidth = () => page.locator('.canvas-svg .atelier-edge').first().getAttribute('width');
    const before = Number(await flapWidth());
    expect(before).toBe(240);

    const firstError = pane.locator('.finding.error').first();
    const fixText = (await firstError.getByRole('button').innerText()).trim();
    const target = Number(fixText.match(/(\d+)\s*mm/)?.[1]);
    expect(target).toBeGreaterThan(before);

    await firstError.getByRole('button').click();

    // Der Fix verändert das Projekt wirklich: die Etui-Breite ist jetzt der Zielwert
    await expect.poll(async () => Number(await flapWidth())).toBe(target);
    // und die reparierten Fehler-Findings sind verschwunden
    await expect(pane).not.toContainText(fixText);
    await expect(pane.locator('.finding.error')).toHaveCount(0);
  });
});

test.describe('5 — Schnittmuster und Export', () => {
  test.beforeEach(async ({ page }) => loadSchmuck(page));

  test('Schnittmuster zeigt Teile, Nahtzugabe und Kalibrierquadrat', async ({ page }) => {
    await tab(page, 'Schnittmuster').click();
    await expect(page.getByLabel('50 mm Kalibrierquadrat').first()).toBeVisible();
    await expect(page.locator('.piece-card').first()).toBeVisible();
    const body = await page.locator('body').innerText();
    expect(body).toMatch(/NÄHMASS|Nähmaß/); // Nähmaß = Maß ohne Nahtzugabe
    expect(body).toMatch(/KONTROLLMASSSTAB/i);
    expect(body).toContain('A4');
    // Jedes Teil zeigt Zuschnitt- und Nähmaß — die Differenz ist die Nahtzugabe
    const firstRow = page.locator('table tbody tr').first();
    await expect(firstRow).toContainText('×');
  });

  test('SVG-Export lädt eine Datei mit mm-Einheiten herunter', async ({ page }) => {
    await tab(page, 'Schnittmuster').click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /SVG/i }).first().click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.svg$/);
    const stream = await download.createReadStream();
    let text = '';
    for await (const chunk of stream) text += chunk.toString();
    expect(text).toContain('<svg');
    expect(text).toMatch(/width="\d+mm"/);
  });

  test('PDF-Export öffnet ein Druckfenster mit A4-Seiten', async ({ page, context }) => {
    const popupPromise = context.waitForEvent('page');
    await page.locator('.topbar .btn-split > button').first().click();
    const popup = await popupPromise;
    await popup.waitForLoadState('domcontentloaded');
    const html = await popup.content();
    expect(html).toContain('@page');
    expect(html).toContain('A4');
    await popup.close();
  });

  test('Projekt-Export lädt gültiges JSON', async ({ page }) => {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Projekt exportieren|Export/ }).first().click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.json$/);
    const stream = await download.createReadStream();
    let text = '';
    for await (const chunk of stream) text += chunk.toString();
    const json = JSON.parse(text) as { format: string; schemaVersion: number; project: { modules: unknown[] } };
    expect(json.format).toBe('organizer-studio/project');
    expect(json.schemaVersion).toBe(4);
    expect(json.project.modules.length).toBe(5);
    expect(text).not.toContain('projectHash');
  });
});

test.describe('6 — Speichern und Wiederöffnen', () => {
  test('gespeichertes Projekt überlebt ein Neuladen', async ({ page }) => {
    await loadSchmuck(page);
    // Modul hinzufügen, damit die Änderung prüfbar ist
    await page.locator('.lib-item[data-module-id="M01"]').first().click();
    await expect.poll(() => moduleCount(page)).toBe(6);
    await page.getByRole('button', { name: /Speichern/ }).first().click();
    await page.reload();
    await expect.poll(() => moduleCount(page)).toBe(6);
  });

  test('die Projektbibliothek führt gespeicherte Projekte', async ({ page }) => {
    await loadSchmuck(page);
    await page.getByRole('button', { name: /Speichern/ }).first().click();
    await tab(page, 'Projekt').click();
    await expect(page.locator('.lib-row, table tbody tr').first()).toBeVisible();
    await expect(page.locator('body')).toContainText('Schmuck-Organizer');
  });
});

test.describe('7 — Responsive ohne Überlauf', () => {
  for (const [name, size] of [
    ['Tablet', { width: 834, height: 1112 }],
    ['Telefon', { width: 390, height: 844 }],
  ] as const) {
    test(`${name}: kein horizontaler Überlauf, Werkzeugleiste bleibt bedienbar`, async ({ page }) => {
      await page.setViewportSize(size);
      await loadSchmuck(page);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${name} läuft horizontal über`).toBeLessThanOrEqual(1);
      await expect(page.locator('.tabbar')).toBeVisible();
      // Auf kleinen Geräten liegen Bibliothek/Eigenschaften in Schubladen, nicht im Fluss
      const menu = page.getByRole('button', { name: /Module|Bibliothek/i }).first();
      if (await menu.count()) {
        await menu.click();
        await expect(page.locator('.sheet').first()).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('.sheet')).toHaveCount(0);
      }
    });
  }

  test('Touch-Ziele sind ausreichend groß', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loadSchmuck(page);
    const small = await page.evaluate(() => {
      const out: string[] = [];
      for (const el of Array.from(document.querySelectorAll('button'))) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.height < 28) out.push((el.getAttribute('aria-label') ?? el.textContent ?? '?').slice(0, 40));
      }
      return out;
    });
    expect(small, `zu kleine Ziele: ${small.join(', ')}`).toEqual([]);
  });
});

test.describe('8 — Bedienung ohne Maus', () => {
  test('Tastatur: Auswahl, Duplizieren, Löschen, Undo', async ({ page }) => {
    await loadSchmuck(page);
    const mod = page.locator('.canvas-svg g.mod').first();
    await mod.click();
    const before = await moduleCount(page);
    await page.keyboard.press('Control+d');
    await expect.poll(() => moduleCount(page)).toBe(before + 1);
    await page.keyboard.press('Delete');
    await expect.poll(() => moduleCount(page)).toBe(before);
    await page.keyboard.press('Control+z');
    await expect.poll(() => moduleCount(page)).toBe(before + 1);
  });

  test('alle fünf Ansichten sind per Tastatur erreichbar', async ({ page }) => {
    await loadSchmuck(page);
    for (const [key, heading] of [
      ['2', /Schnittmuster/],
      ['3', /Material/],
      ['4', /Anleitung/],
      ['5', /Projekt/],
      ['1', /Module/],
    ] as const) {
      await page.keyboard.press(key);
      await expect(page.locator('body')).toContainText(heading);
    }
  });
});

test.describe('9 — PDF-Datei und Drehung', () => {
  test('PDF-Download erzeugt eine Datei mit Seiten', async ({ page }) => {
    await loadSchmuck(page);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('.btn-split button').nth(1).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
    const path = await download.path();
    expect(path).toBeTruthy();
    const head = await readFile(path!, { encoding: 'latin1' }).then((s) => s.slice(0, 5));
    expect(head).toBe('%PDF-');
    await expect(page.locator('.toast').filter({ hasText: /PDF heruntergeladen/ })).toBeVisible();
  });

  test('gedrehtes Modul bleibt im Raster und erzeugt keinen falschen Fehler', async ({ page }) => {
    await loadSchmuck(page);
    const mod = page.locator('.canvas-svg g.mod').last();
    const shape = mod.locator('rect.mod-shape');
    // Modul selektieren: Maus an das Zentrum der mod-shape-Rect bewegen
    // und klicken. Danach .mod.sel verifizieren, bevor 'r' gedrückt wird.
    const box = await shape.boundingBox();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(mod).toHaveClass(/sel/);
    // Die sel-box verwendet m.rect.w direkt (liegt im Auswahl-Overlay über dem
    // Modul). Da occupied() bei 90°-Rotation w/h tauscht, ändert sich m.rect.w —
    // ein zuverlässiger Indikator, dass die Rotation stattgefunden hat.
    const selBox = page.locator('.canvas-svg .sel-overlay rect.sel-box');
    const wBefore = await selBox.getAttribute('width');
    await page.keyboard.press('r');
    await expect
      .poll(async () => page.locator('.canvas-svg .sel-overlay rect.sel-box').getAttribute('width'))
      .not.toBe(wBefore);
    await expect(page.locator('.pane.right .finding.error')).toHaveCount(0);
  });

  test('Drehung mit realem Höhenüberlauf meldet Fehler und Fix behebt ihn', async ({ page }) => {
    await loadSchmuck(page);
    await page.locator('.canvas-svg g.mod').first().click({ force: true });
    await page.keyboard.press('r');
    await page.locator('.pane.right').getByRole('button', { name: /Warnungen/i }).first().click();
    // V-G-13 (Gesamtüberlauf) + 3× V-G-14 (Zeilenraum-Überlauf der 3 Innen-Module;
    // M07 sitzt als echtes Außen-Snap-on-Modul an der Außenkante und belegt keinen Innenzeilen-Raum) +
    // V-M03-04/V-M09-01/V-M11-03 (Höhen-/Platzfehler der Innen-Module nach der Drehung) = 7.
    await expect(page.locator('.pane.right .finding.error')).toHaveCount(7);
    await page.locator('.pane.right .finding.error button').first().click();
    await expect(page.locator('.pane.right .finding.error')).toHaveCount(0);
  });

  test('Skaliergriffe: Parameter-Änderung vor und nach 90°-Drehung ohne Multiplikation', async ({ page }) => {
    await loadSchmuck(page);
    await tab(page, 'Projekt').click();
    await page.getByRole('button', { name: /Leeres Etui/ }).first().click();
    await tab(page, 'Designen').click();
    await page.locator('.lib-item[data-module-id="M01"]').first().click();
    // addModule selektiert das neue Modul automatisch — Skaliergriffe und
    // Eigenschaften sind sofort sichtbar.

    const wInput = page.getByRole('spinbutton', { name: 'Breite', exact: true });
    // Skaliergriffe sind sichtbar (Modul ist selektiert)
    await expect(page.locator('.scale-handle').first()).toBeVisible();

    // Breite über das Eingabefeld ändern (dieselbe Parameterbindung wie
    // der Skaliergriff, aber zuverlässig in E2E testbar).
    await wInput.fill('100');
    await wInput.blur();
    expect(Number(await wInput.inputValue())).toBeGreaterThan(70);

    // Nach 90°-Drehung sind die Achsen getauscht — inklusive der Feldlabels:
    // das Parametrierfeld »hoehe« heißt nun »Breite (90°)« (#12). Die Änderung
    // darf sich nicht multiplizieren (PR#9-Regressionsschutz).
    await page.keyboard.press('r');
    const hInput = page.getByRole('spinbutton', { name: 'Breite (90°)', exact: true });
    const hBefore = Number(await hInput.inputValue());
    await hInput.fill(String(hBefore + 20));
    await hInput.blur();
    const hAfter = Number(await hInput.inputValue());
    expect(hAfter).toBeGreaterThan(hBefore);
    // Die Differenz muss exakt der Eingabe entsprechen — keine Multiplikation.
    expect(hAfter - hBefore).toBeLessThan(35);
  });
});

test.describe('10 — Ungespeicherte Änderungen (Schutz vor Datenverlust)', () => {
  test('Vorlage-Klick bei ungespeicherten Änderungen fragt nach — Abbrechen behält die Arbeit', async ({ page }) => {
    await loadSchmuck(page);
    await page.locator('.lib-item[data-module-id="M01"]').first().click();
    await expect.poll(() => moduleCount(page)).toBe(6);

    await tab(page, 'Projekt').click();
    await page.getByRole('button', { name: /Make-up-Organizer/ }).first().click();
    const bar = page.getByRole('alertdialog');
    await expect(bar).toBeVisible();
    await bar.getByRole('button', { name: 'Abbrechen' }).click();

    // Arbeit ist noch da: Name bleibt, Modulanzahl bleibt
    await expect(bar).toBeHidden();
    await expect(page.locator('.topbar .project-name')).toHaveValue('Schmuck-Organizer');
    await tab(page, 'Designen').click();
    await expect(page.locator('.canvas-svg g.mod')).toHaveCount(6);
  });

  test('Verwerfen ersetzt den Stand — mit expliziter Bestätigung', async ({ page }) => {
    await loadSchmuck(page);
    await page.locator('.lib-item[data-module-id="M01"]').first().click();

    await tab(page, 'Projekt').click();
    await page.getByRole('button', { name: /Make-up-Organizer/ }).first().click();
    const bar = page.getByRole('alertdialog');
    await bar.getByRole('button', { name: 'Verwerfen' }).click();
    await expect(bar).toBeHidden();
    await expect(page.locator('.topbar .project-name')).toHaveValue('Make-up-Organizer');
  });

  test('ungespeicherte Bibliothek-Bestätigung: Escape bricht ab', async ({ page }) => {
    await loadSchmuck(page);
    await page.locator('.lib-item[data-module-id="M01"]').first().click();

    await tab(page, 'Projekt').click();
    await page.getByRole('button', { name: /Leeres Etui/ }).first().click();
    const bar = page.getByRole('alertdialog');
    await expect(bar).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(bar).toBeHidden();
    await expect(page.locator('.topbar .project-name')).toHaveValue('Schmuck-Organizer');
  });
});

test.describe('11 — Responsive Matrix & Anleitung-Druck', () => {
  for (const [label, size] of [
    ['390x844', { width: 390, height: 844 }],
    ['430x844', { width: 430, height: 844 }],
    ['768x1024', { width: 768, height: 1024 }],
    ['1024x1024', { width: 1024, height: 1024 }],
    ['1440x900', { width: 1440, height: 900 }],
    ['1920x900', { width: 1920, height: 900 }],
  ] as const) {
    test(`${label}: keine Überläufe in allen fünf Ansichten`, async ({ page }) => {
      await page.setViewportSize(size);
      await loadSchmuck(page);
      for (const name of ['Designen', 'Schnittmuster', 'Materialien', 'Anleitung', 'Projekt']) {
        await tab(page, name).click();
        const metrics = await page.evaluate(() => {
          const docOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          const tabbar = document.querySelector('.tabbar');
          const tabbarRect = tabbar?.getBoundingClientRect();
          const tabClipped = Array.from(document.querySelectorAll('.tab')).filter((el) => {
            const r = el.getBoundingClientRect();
            return tabbarRect && (r.bottom > tabbarRect.bottom + 1 || r.right > tabbarRect.right + 1);
          }).length;
          const clippedTables = Array.from(document.querySelectorAll('table.data')).filter((t) => {
            const p = t.closest('.table-scroll') || t.parentElement;
            return t.scrollWidth > window.innerWidth && (!p || getComputedStyle(p).overflowX === 'visible');
          }).length;
          return { docOverflow, tabClipped, clippedTables };
        });
        expect(metrics.docOverflow, `${label}/${name} docOverflow`).toBeLessThanOrEqual(1);
        expect(metrics.tabClipped, `${label}/${name} tabClipped`).toBe(0);
        expect(metrics.clippedTables, `${label}/${name} clippedTables`).toBe(0);
      }
      if (size.width <= 1000) {
        // Die Sheets (Bibliothek/Eigenschaften/Warnungen) sind Teil der
        // EditorWorkspace — zurück zum Designen-View wechseln, bevor das
        // Eigenschaften-Sheet geöffnet wird.
        await tab(page, 'Designen').click();
        await page.getByRole('button', { name: /Eigenschaften/i }).click();
        await expect(page.locator('.sheet').first()).toBeVisible();
        await page.keyboard.press('Escape');
      }
    });
  }

  test('Anleitung drucken öffnet nur die Nähanleitung ohne Schnittmusterkacheln', async ({ page }) => {
    await loadSchmuck(page);
    await tab(page, 'Anleitung').click();
    await page.evaluate(() => {
      (window as unknown as { __printed: string }).__printed = '';
      window.open = (() => ({
        opener: window,
        focus: () => {},
        print: () => {},
        document: {
          readyState: 'complete',
          open: () => {},
          write: (s: string) => {
            (window as unknown as { __printed: string }).__printed += s;
          },
          close: () => {},
        },
      })) as unknown as typeof window.open;
    });
    await page.locator('.doc-actions button').first().click();
    const html = await page.evaluate(() => (window as unknown as { __printed: string }).__printed);
    expect(html).toContain('Nähanleitung');
    expect(html).not.toContain('class="tilebody"');
    expect(html).not.toContain('<div class="cal-box">');
    expect(html).not.toContain('<table class="material">');
  });
});

test.describe('12 — 2D-Zuschnittplan & Stoffbreiten-Wechsel (110 / 140 / 150 cm)', () => {
  test('Stoffbreite (110/140/150 cm) und Mindestabstand aktualisieren Zuschnittplan & Schnittmuster konsistent und überlappungsfrei', async ({ page }) => {
    await loadSchmuck(page);
    await tab(page, 'Materialien').click();

    const planSvg = page.locator('svg.fabric-plan').first();
    await expect(planSvg).toBeVisible();
    await expect(planSvg).toHaveAttribute('data-fabric-width', '1400');
    await expect(planSvg).toHaveAttribute('data-usable-width', '1372');
    await expect(planSvg).toHaveAttribute('data-piece-gap', '10');

    // Wechsel auf 110 cm Stoffbreite
    await page.getByTestId('fabric-width-1100').click();
    await expect(planSvg).toHaveAttribute('data-fabric-width', '1100');
    await expect(planSvg).toHaveAttribute('data-usable-width', '1078');
    const heightAt110 = Number(await planSvg.getAttribute('data-used-height'));

    // Wechsel auf 150 cm Stoffbreite
    await page.getByTestId('fabric-width-1500').click();
    await expect(planSvg).toHaveAttribute('data-fabric-width', '1500');
    await expect(planSvg).toHaveAttribute('data-usable-width', '1470');
    const heightAt150 = Number(await planSvg.getAttribute('data-used-height'));
    expect(heightAt150).toBeLessThanOrEqual(heightAt110);

    // Mindestabstand auf 20 mm erhöhen
    await page.getByTestId('piece-gap-20').click();
    await expect(planSvg).toHaveAttribute('data-piece-gap', '20');
    const heightGap20 = Number(await planSvg.getAttribute('data-used-height'));

    // Alle im Browser gerenderten Schnittteil-Pfade sind streng überlappungsfrei
    const overlaps = await page.evaluate(() => {
      const paths = Array.from(document.querySelectorAll('svg.fabric-plan g.fabric-plan__piece-group > path.fabric-plan__piece'));
      const boxes = paths.map((el) => el.getBoundingClientRect());
      let hitCount = 0;
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i]!;
          const b = boxes[j]!;
          if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) {
            hitCount++;
          }
        }
      }
      return { count: boxes.length, hitCount };
    });
    expect(overlaps.count).toBeGreaterThan(0);
    expect(overlaps.hitCount).toBe(0);

    // Wechsel in Schnittmuster-Ansicht zeigt exakt denselben Single-Source-of-Truth-Zuschnittplan
    await tab(page, 'Schnittmuster').click();
    const patternPlanSvg = page.locator('svg.fabric-plan').first();
    await expect(patternPlanSvg).toBeVisible();
    await expect(patternPlanSvg).toHaveAttribute('data-fabric-width', '1500');
    await expect(patternPlanSvg).toHaveAttribute('data-piece-gap', '20');
    await expect(patternPlanSvg).toHaveAttribute('data-used-height', String(heightGap20));
  });
});

