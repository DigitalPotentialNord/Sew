import { test, expect, type Page } from '@playwright/test';

/**
 * Landingpage als Einstieg: Galerie der zwölf Grundvorlagen, visuelle Zustände
 * (geschlossen/geöffnet), Übergabe der echten Vorlagen-ID an die bestehende
 * Sandbox, Routing und kompaktes Responsive-Verhalten.
 *
 * Die erwarteten Werte sind bewusst fest verdrahtet (nicht aus der App
 * gelesen): Der Test prüft, dass genau diese zwölf Vorlagen mit genau diesen
 * IDs, Namen, Maßen und Illustrationen erscheinen.
 */

interface FormExpectation {
  readonly id: string;
  readonly name: string;
  /** Fertigmaß geschlossen, wie es die Karte zeigt. */
  readonly size: string;
  /** Innenfläche (Breite × Höhe) — erscheint in der Sandbox als Maßanzeige. */
  readonly face: string;
  /** Aufgeschlagene Fläche (2 × Innenfläche + Mittelzone). */
  readonly book: string;
  readonly silhouette: string;
  readonly zip: string;
  readonly caps: number;
}

const FORMS: readonly FormExpectation[] = [
  { id: 'book', name: 'Klappmäppchen (Buch)', size: '240 × 200 × 40 mm', face: '240 × 200', book: '520x200', silhouette: 'book', zip: 'none', caps: 0 },
  { id: 'rect-zip', name: 'Klassisches RV-Federmäppchen', size: '220 × 110 × 6 mm', face: '110 × 220', book: '226x220', silhouette: 'flat', zip: 'fore', caps: 0 },
  { id: 'flat-pouch', name: 'Flaches Längs-Etui', size: '220 × 130 mm (flach)', face: '220 × 130', book: '440x130', silhouette: 'flat', zip: 'top', caps: 0 },
  { id: 'box-pouch', name: 'Volumen-Etui (Boden & Seitenfalten)', size: '220 × 180 × 50 mm', face: '220 × 130', book: '490x130', silhouette: 'box', zip: 'top', caps: 0 },
  { id: 'round', name: 'Rundes / Zylindrisches Mäppchen', size: '200 × 70 × 70 mm', face: '110 × 200', book: '220x200', silhouette: 'cylinder', zip: 'top', caps: 1 },
  { id: 'triangle', name: 'Dreiecks-Mäppchen (Prisma)', size: '200 × 60 × 80 mm', face: '72 × 200', book: '224x200', silhouette: 'prism', zip: 'spine-left', caps: 1 },
  { id: 'fold-multi', name: 'Klappbares Mehrfach-Mäppchen', size: '200 × 160 × 54 mm', face: '200 × 160', book: '430x160', silhouette: 'book', zip: 'none', caps: 0 },
  { id: 'roll-up', name: 'Rollmäppchen (Wickelrolle)', size: '300 × 45 × 45 mm', face: '150 × 300', book: '300x300', silhouette: 'roll', zip: 'none', caps: 0 },
  { id: 'zip-around', name: 'Rundum-RV-Etui', size: '220 × 140 mm (flach)', face: '220 × 140', book: '440x140', silhouette: 'flat', zip: 'fore,top', caps: 0 },
  { id: 'flap-snap', name: 'Überschlag-Etui (Klappe)', size: '200 × 162 mm (flach)', face: '200 × 140', book: '400x140', silhouette: 'envelope', zip: 'none', caps: 0 },
  { id: 'cosmetic', name: 'Kompaktes Kosmetik-/Universaletui', size: '180 × 160 × 50 mm', face: '180 × 110', book: '410x110', silhouette: 'box', zip: 'top', caps: 0 },
  { id: 'compartment', name: 'Mehrkammer-Etui mit Trennern', size: '260 × 210 × 60 mm', face: '260 × 150', book: '580x150', silhouette: 'box', zip: 'top', caps: 0 },
];

const tab = (page: Page, label: string) => page.getByRole('tab', { name: new RegExp(label) });

const VIEWPORTS = [
  { label: '390x844', size: { width: 390, height: 844 }, perRow: [2, 2], maxCardH: 300 },
  { label: '430x844', size: { width: 430, height: 844 }, perRow: [2, 2], maxCardH: 300 },
  { label: '768x1024', size: { width: 768, height: 1024 }, perRow: [2, 3], maxCardH: 340 },
  { label: '1024x1024', size: { width: 1024, height: 1024 }, perRow: [2, 3], maxCardH: 340 },
  { label: '1440x900', size: { width: 1440, height: 900 }, perRow: [3, 4], maxCardH: 340 },
] as const;

async function openLanding(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('[data-testid="landing-page"]')).toBeVisible();
}

/** Prüft in der Sandbox, dass genau die gewählte Grundform aktiv ist. */
async function expectActiveForm(page: Page, form: FormExpectation): Promise<void> {
  await expect(page).toHaveURL(/#\/sandbox$/);
  await expect(page.locator('.topbar')).toBeVisible();
  await expect(page.locator('.topbar .project-name')).toHaveValue(form.name);
  await expect(page.locator('[data-testid="landing-page"]')).toHaveCount(0);
  // Die Sandbox zeigt die Maße der gewählten Grundform.
  await expect(page.locator('.design-title-pill .pill-dim')).toContainText(`${form.face} mm`);
  // Die Formauswahl im Projekt-Tab bestätigt die aktive Grundform eindeutig.
  await tab(page, 'Projekt').click();
  // Produkt- und Bauformen stehen gemeinsam im Picker: 12 + 12.
  await expect(page.locator('.form-picker-card[data-form-id]')).toHaveCount(24);
  await expect(page.locator('.form-picker-card.active')).toHaveCount(1);
  await expect(page.locator(`.form-picker-card[data-form-id="${form.id}"]`)).toHaveAttribute('aria-pressed', 'true');
  await tab(page, 'Designen').click();
}

test.describe('Landingpage', () => {
  test('ist die erste Seite beim regulären Aufruf', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('[data-testid="landing-page"]')).toBeVisible();
    await expect(page.locator('.topbar')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Was möchtest du nähen?' })).toBeVisible();
    // Der Untertitel beschreibt jetzt zwölf durchkonstruierte Produkte.
    await expect(page.locator('.landing-sub')).toContainText(/Produkte/);
  });

  test('zeigt genau die zwölf Bauformen mit ID, Name, Beschreibung und Maßen', async ({ page }) => {
    await openLanding(page);
    await expect(page.locator('.tpl-card')).toHaveCount(12);

    const ids = await page.locator('.tpl-card').evaluateAll((els) => els.map((el) => el.getAttribute('data-template-id')));
    expect(ids).toEqual(FORMS.map((f) => f.id));
    // Keine zwei Karten tragen dieselbe Vorlagen-ID.
    expect(new Set(ids).size).toBe(12);

    for (const form of FORMS) {
      const card = page.locator(`.tpl-card[data-template-id="${form.id}"]`);
      await expect(card, form.id).toBeVisible();
      await expect(card.locator('.tpl-card-name'), form.id).toHaveText(form.name);
      await expect(card.locator('.tpl-card-desc'), form.id).not.toBeEmpty();
      await expect(card.locator('.tpl-card-meta'), form.id).toHaveText(form.size);
      await expect(card.locator('.tpl-card-action'), form.id).toBeVisible();
      await expect(card.locator('.tpl-card-action'), form.id).toContainText('Vorlage verwenden');
    }
  });

  test('jede Vorlage besitzt eine eigene Illustration im geschlossenen und geöffneten Zustand', async ({ page }) => {
    await openLanding(page);
    const seen = new Set<string>();
    for (const form of FORMS) {
      const card = page.locator(`.tpl-card[data-template-id="${form.id}"]`);
      // Die Illustration gehört eindeutig zu dieser Karte.
      const illu = card.locator(`svg[data-template-illustration="${form.id}"]`);
      await expect(illu, form.id).toHaveCount(1);
      await expect(card.locator('svg[data-template-illustration]'), form.id).toHaveCount(1);
      await expect(illu, form.id).toHaveAttribute('role', 'img');
      await expect(illu, form.id).toHaveAttribute('aria-label', new RegExp(form.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));

      const closed = illu.locator('[data-view="closed"]');
      const open = illu.locator('[data-view="open"]');
      await expect(closed, form.id).toHaveCount(1);
      await expect(open, form.id).toHaveCount(1);
      // Die Illustration trägt die echten Formmerkmale der Vorlage.
      await expect(closed, form.id).toHaveAttribute('data-silhouette', form.silhouette);
      await expect(open, form.id).toHaveAttribute('data-book-size', form.book);
      await expect(open, form.id).toHaveAttribute('data-zip-edges', form.zip);
      await expect(open, form.id).toHaveAttribute('data-caps', String(form.caps));
      // Beide Ansichten sind wirklich gezeichnet (nicht leer, nicht 0 × 0).
      for (const view of [closed, open]) {
        const box = await view.boundingBox();
        expect(box, form.id).not.toBeNull();
        expect(box!.width, form.id).toBeGreaterThan(20);
        expect(box!.height, form.id).toBeGreaterThan(20);
      }
      // Zwölf verschiedene Illustrationen — keine Karte teilt sich eine.
      seen.add((await illu.innerHTML()).replace(/aria-label="[^"]*"/g, ''));
    }
    expect(seen.size).toBe(12);
  });

  for (const form of FORMS) {
    test(`Auswahl „${form.name}“ öffnet die Sandbox mit genau dieser Bauform`, async ({ page }) => {
      await openLanding(page);
      await page.locator(`.tpl-card[data-template-id="${form.id}"] .tpl-card-action`).click();
      await expectActiveForm(page, form);

      // Der Nutzer kann mit der gewählten Grundform weiterarbeiten:
      // ein Modul aus der Bibliothek landet auf der Fläche.
      await expect(page.locator('.canvas-svg g.mod')).toHaveCount(0);
      await page.locator('.lib-item[data-module-id="M06"]').first().click();
      await expect(page.locator('.canvas-svg g.mod')).toHaveCount(1);
      // Die Grundform bleibt dabei aktiv.
      await expect(page.locator('.topbar .project-name')).toHaveValue(form.name);
    });
  }

  test('alle zwölf Karten hintereinander: jede Auswahl ersetzt den Stand, kein Duplikat in der Bibliothek', async ({ page }) => {
    await openLanding(page);
    for (const form of FORMS) {
      await page.locator(`.tpl-card[data-template-id="${form.id}"] .tpl-card-action`).click();
      await expect(page.locator('.topbar .project-name'), form.id).toHaveValue(form.name);
      await tab(page, 'Projekt').click();
      await expect(page.locator(`.form-picker-card[data-form-id="${form.id}"]`), form.id).toHaveAttribute('aria-pressed', 'true');
      // Kein gespeichertes Projekt entsteht allein durch die Auswahl.
      await expect(page.locator('.lib-row'), form.id).toHaveCount(0);
      await page.getByRole('button', { name: /Vorlagen/ }).first().click();
      await expect(page.locator('[data-testid="landing-page"]'), form.id).toBeVisible();
    }
  });

  test('Auswahl bleibt nach Reload erhalten und erzeugt kein Duplikat in der Bibliothek', async ({ page }) => {
    await openLanding(page);
    await page.locator('.tpl-card[data-template-id="round"] .tpl-card-action').click();
    await expect(page.locator('.topbar .project-name')).toHaveValue('Rundes / Zylindrisches Mäppchen');

    // Auswahl selbst erzeugt keinen Bibliothekseintrag.
    await tab(page, 'Projekt').click();
    await expect(page.locator('.lib-row')).toHaveCount(0);

    await page.reload();
    await expect(page).toHaveURL(/#\/sandbox$/);
    await expect(page.locator('.topbar .project-name')).toHaveValue('Rundes / Zylindrisches Mäppchen');
    await tab(page, 'Projekt').click();
    await expect(page.locator('.form-picker-card[data-form-id="round"]')).toHaveAttribute('aria-pressed', 'true');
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
    await page.locator('.tpl-card[data-template-id="triangle"]').click({ position: { x: 20, y: 20 } });
    await expect(page).toHaveURL(/#\/sandbox$/);
    await expect(page.locator('.topbar .project-name')).toHaveValue('Dreiecks-Mäppchen (Prisma)');
  });

  test('Tastatur: Karte per Tab und Enter auswählen', async ({ page }) => {
    await openLanding(page);
    const action = page.locator('.tpl-card[data-form-id="book"] .tpl-card-action');
    await action.focus();
    await expect(action).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/sandbox$/);
    await expect(page.locator('.topbar .project-name')).toHaveValue('Klappmäppchen (Buch)');
  });

  test('Touch: Auswahl per Tap auf die Karte', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    await openLanding(page);
    await page.locator('.tpl-card[data-template-id="cosmetic"]').tap();
    await expect(page).toHaveURL(/#\/sandbox$/);
    await expect(page.locator('.topbar .project-name')).toHaveValue('Kompaktes Kosmetik-/Universaletui');
    await context.close();
  });

  for (const vp of VIEWPORTS) {
    test(`${vp.label}: kompaktes Raster, gleichmäßige Karten, kein horizontaler Überlauf`, async ({ page }) => {
      await page.setViewportSize(vp.size);
      await openLanding(page);
      const metrics = await page.evaluate(() => {
        const cards = Array.from(document.querySelectorAll('.tpl-card'));
        const rects = cards.map((el) => el.getBoundingClientRect());
        const rows = new Map<number, number>();
        for (const r of rects) {
          const key = Math.round(r.top);
          rows.set(key, (rows.get(key) ?? 0) + 1);
        }
        const spread = (values: number[]): number => Math.max(...values) - Math.min(...values);
        // Nur die Illustrationen DIESES Rasters. Seit der Produktbibliothek
        // gibt es zwei Raster auf der Seite (12 Produkte in 3 Spalten, 12
        // Bauformen in 4); ein measure über beide mischt zwei Layouts.
        const ownGrid = cards[0]?.closest('.landing-grid');
        const illus = Array.from(ownGrid?.querySelectorAll('.tpl-card-illu') ?? []);
        const illuRects = illus.map((el) => el.getBoundingClientRect());
        return {
          docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          cardRightOverflow: rects.filter((r) => r.right > window.innerWidth + 1).length,
          perRow: [...rows.values()],
          cardW: Math.round(rects[0]!.width),
          cardH: Math.round(rects[0]!.height),
          cardWSpread: spread(rects.map((r) => Math.round(r.width))),
          cardHSpread: spread(rects.map((r) => Math.round(r.height))),
          illuWSpread: spread(illuRects.map((r) => Math.round(r.width))),
          illuHSpread: spread(illuRects.map((r) => Math.round(r.height))),
          illuShare: illuRects[0]!.height / rects[0]!.height,
          illuClipped: illus.filter((el) => {
            const r = el.getBoundingClientRect();
            const svg = el.querySelector('svg');
            if (!svg) return true;
            const s = svg.getBoundingClientRect();
            // 2px Toleranz gegen Subpixel-Rundung der SVG-Skalierung;
            // echte Überläufe/Clippings bleiben weiterhin ein Fehler.
            return s.width < 1 || s.height < 1 || s.right > r.right + 2 || s.bottom > r.bottom + 2;
          }).length,
          truncatedDescriptions: Array.from(document.querySelectorAll('.tpl-card-desc')).filter(
            (el) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1,
          ).length,
          actionTooSmall: Array.from(document.querySelectorAll('.tpl-card-action')).filter((el) => {
            const r = el.getBoundingClientRect();
            return r.height < 28 || r.width < 28;
          }).length,
          actionClipped: Array.from(document.querySelectorAll('.tpl-card-action')).filter(
            (el) => el.scrollWidth > el.clientWidth + 1,
          ).length,
          nameFontPx: parseFloat(getComputedStyle(document.querySelector('.tpl-card-name')!).fontSize),
        };
      });
      expect(metrics.docOverflow, `${vp.label} docOverflow`).toBeLessThanOrEqual(1);
      expect(metrics.cardRightOverflow, `${vp.label} cardRightOverflow`).toBe(0);
      expect(metrics.illuClipped, `${vp.label} illuClipped`).toBe(0);
      expect(metrics.truncatedDescriptions, `${vp.label} truncatedDescriptions`).toBe(0);
      expect(metrics.actionTooSmall, `${vp.label} actionTooSmall`).toBe(0);
      expect(metrics.actionClipped, `${vp.label} actionClipped`).toBe(0);
      await expect(page.locator('.tpl-card')).toHaveCount(12);

      // Karten pro Reihe: Desktop 3–4, Tablet 2–3, Smartphone 2.
      const [min, max] = vp.perRow;
      expect(metrics.perRow.length, `${vp.label} rows`).toBeGreaterThanOrEqual(3);
      const firstRow = metrics.perRow[0] ?? 0;
      for (const n of metrics.perRow) {
        expect(n, `${vp.label} perRow ${metrics.perRow.join('/')}`).toBeGreaterThanOrEqual(Math.min(min, firstRow));
        expect(n, `${vp.label} perRow ${metrics.perRow.join('/')}`).toBeLessThanOrEqual(max);
      }
      expect(firstRow, `${vp.label} first row`).toBeGreaterThanOrEqual(min);
      expect(firstRow, `${vp.label} first row`).toBeLessThanOrEqual(max);
      // Volle Reihen sind gleich breit besetzt (nur die letzte darf kürzer sein).
      for (const n of metrics.perRow.slice(0, -1)) {
        expect(n, `${vp.label} full rows`).toBe(firstRow);
      }

      // Gleichmäßige Karten und Illustrationsflächen.
      expect(metrics.cardWSpread, `${vp.label} cardWSpread`).toBeLessThanOrEqual(1);
      expect(metrics.cardHSpread, `${vp.label} cardHSpread`).toBeLessThanOrEqual(1);
      expect(metrics.illuWSpread, `${vp.label} illuWSpread`).toBeLessThanOrEqual(1);
      expect(metrics.illuHSpread, `${vp.label} illuHSpread`).toBeLessThanOrEqual(1);

      // Kompakt: die Illustration ist der größte Block der Karte.
      expect(metrics.cardH, `${vp.label} cardH`).toBeLessThanOrEqual(vp.maxCardH);
      expect(metrics.illuShare, `${vp.label} illuShare`).toBeGreaterThanOrEqual(0.3);
      // Lesbarkeit: der Vorlagenname bleibt mindestens 14 px groß.
      expect(metrics.nameFontPx, `${vp.label} nameFontPx`).toBeGreaterThanOrEqual(14);
    });
  }

  test('keine Konsolenfehler auf der Landingpage', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await openLanding(page);
    await expect(page.locator('.tpl-card')).toHaveCount(12);
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
