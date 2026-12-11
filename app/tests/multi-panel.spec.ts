import { openProjectFixture } from './support/projectFixture';
import { expect, test, type Page } from '@playwright/test';

/**
 * Mehrflächen-Konstruktion über die ECHTE Oberfläche (Abnahme PR #149).
 *
 * Warum diese Datei existiert: die Unit-Tests prüfen `construct()` und die
 * Store-Aktionen, aber nicht, ob eine Nutzerin die Flächen-Konstruktion
 * tatsächlich bedienen kann — Auswahl der Fläche, Einzelflächen-Maße,
 * Modul-Umzug, Grenze von fünf Flächen, Entfernen einer belegten Fläche und
 * Speichern/Wiederherstellen. Genau diese Wege laufen hier als echte
 * Maus-/Tastatur-Interaktion durch den Browser.
 *
 * Aufbau: alle Tests arbeiten auf der Vorlage „Buch-Cover / Buchschutz“
 * (drei Flächen: Umschlag links · Buchrücken · Umschlag rechts) — das ist die
 * kleinste mehrteilige Faltkonstruktion. Für die Ein-Flächen-Konstruktion dient
 * die Roll-Vorlage „Zahnbürsten- & Pflege-Rolle“.
 */

const tab = (page: Page, label: string) => page.getByRole('tab', { name: new RegExp(label) });

/** Öffnet die Sandbox und lädt eine Vorlage aus dem Projekt-Tab. */
async function openTemplate(page: Page, name: RegExp): Promise<void> {
  await page.goto('/');
  await expect(page.locator('[data-testid="landing-page"]')).toBeVisible();
  // Grundform wählen (Buch) und damit in den Editor wechseln.
  await openProjectFixture(page, 'blank');
  await expect(page.locator('.topbar')).toBeVisible();
  await tab(page, 'Projekt').click();
  await openProjectFixture(page, name);
  await tab(page, 'Designen').click();
  await expect(page.locator('.canvas-svg')).toBeVisible();
}

type Edge = { x: number; w: number; h: number };
type Mod = { transform: string };
type Fold = { x: number; y2: number };

/** Flächen-Rechtecke aus dem Canvas (eine Kante je Grundfläche). */
async function edges(page: Page): Promise<Edge[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('.canvas-svg rect.atelier-edge')].map((r) => ({
      x: Number(r.getAttribute('x')),
      w: Number(r.getAttribute('width')),
      h: Number(r.getAttribute('height')),
    })),
  );
}

/** Falzkanten aus dem Canvas (x-Position und gezeichnete Höhe). */
async function folds(page: Page): Promise<Fold[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('.canvas-svg .fold-line-group line')].map((l) => ({
      x: Number(l.getAttribute('x1')),
      y2: Number(l.getAttribute('y2')),
    })),
  );
}

/** Modulpositionen (Weltkoordinaten) aus dem Canvas. */
async function modules(page: Page): Promise<Mod[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('.canvas-svg g.mod')].map((g) => ({ transform: g.getAttribute('transform') ?? '' })),
  );
}

/** Überschriften der Flächen über dem Canvas. */
async function faceTitles(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('.canvas-svg text.face-title')].map((t) => (t.textContent ?? '').trim()),
  );
}

const panelSection = (page: Page) => page.locator('.panel-snap-section');
const panelInputs = (page: Page) => page.locator('.panel-snap-section input');
const addRight = (page: Page) => panelSection(page).getByRole('button', { name: /Fläche rechts/ });
const addLeft = (page: Page) => panelSection(page).getByRole('button', { name: /Fläche links/ });

/** Auswahl aufheben: Klick auf den leeren Canvas-Hintergrund. */
async function clearSelection(page: Page): Promise<void> {
  await page.locator('.canvas-svg').click({ position: { x: 4, y: 4 }, force: true });
  await expect(panelSection(page)).toBeVisible();
}

/** Wählt ein Modul über den Canvas an (force: dichte Vorlagen überdecken sich). */
async function selectModule(page: Page, index = 0): Promise<void> {
  await page.locator('.canvas-svg g.mod').nth(index).click({ force: true });
  await expect(page.locator('.pane.right .side-seg')).toBeVisible();
}

/** Aktuelle Fläche des ausgewählten Moduls laut Eigenschaften-Panel. */
async function activePanelName(page: Page): Promise<string> {
  const pressed = page.locator('.pane.right .side-seg button[aria-pressed="true"]');
  await expect(pressed).toHaveCount(1);
  return (await pressed.innerText()).trim();
}

const toasts = (page: Page) => page.locator('.toast');

/** Statusleiste ohne den reinen Modul-Zähler und ohne Speicher-Status. */
const statusText = (text: string): string =>
  text.replace(/\d+ Module?/g, '').replace(/(Nicht gespeichert|Gespeichert)/g, '');

// ─── 1. Ein- und Mehrflächen-Konstruktion öffnen ────────────────────────────

test.describe('1 — Vorlage öffnen: eine und mehrere Grundflächen', () => {
  test('Roll-Vorlage ist eine Fläche ohne Falzkante', async ({ page }) => {
    await openTemplate(page, /Zahnbürsten/);
    expect(await edges(page)).toHaveLength(1);
    expect(await folds(page)).toHaveLength(0);
    await expect(panelSection(page)).toContainText('Roll-Etui (1 Fläche)');
    // Eine einzelne Fläche lässt sich nicht entfernen.
    await expect(panelSection(page).getByRole('button', { name: /entfernen/i })).toBeDisabled();
  });

  test('Falt-Vorlage bringt drei Flächen mit zwei Falzkanten und passenden Maßen', async ({ page }) => {
    await openTemplate(page, /Buch-Cover/);
    expect(await edges(page)).toEqual([
      { x: 0, w: 160, h: 220 },
      { x: 160, w: 80, h: 220 },
      { x: 240, w: 160, h: 220 },
    ]);
    expect(await folds(page)).toEqual([
      { x: 160, y2: 216 },
      { x: 240, y2: 216 },
    ]);
    await expect(panelSection(page)).toContainText('Falt-Etui (3 Flächen)');
    await expect(page.locator('.statusbar')).toContainText('400 × 220 mm');
    const titles = await faceTitles(page);
    expect(titles).toHaveLength(3);
    expect(titles[0]).toContain('Umschlag links');
    expect(titles[1]).toContain('Buchrücken');
    expect(titles[2]).toContain('Umschlag rechts');
  });
});

// ─── 2. Flächen hinzufügen bis zur Grenze ───────────────────────────────────

test.describe('2 — Flächen hinzufügen und Grenze von fünf', () => {
  test('jede hinzugefügte Fläche erscheint linear mit Falzkante, die fünfte ist die letzte', async ({ page }) => {
    await openTemplate(page, /Buch-Cover/);
    await addRight(page).click();
    await expect.poll(async () => (await edges(page)).length).toBe(4);
    expect(await edges(page)).toEqual([
      { x: 0, w: 160, h: 220 },
      { x: 160, w: 80, h: 220 },
      { x: 240, w: 160, h: 220 },
      { x: 400, w: 160, h: 220 },
    ]);
    expect(await folds(page)).toHaveLength(3);
    await expect(page.locator('.statusbar')).toContainText('560 × 220 mm');

    // Fünfte Fläche — danach ist Schluss.
    await addRight(page).click();
    await expect.poll(async () => (await edges(page)).length).toBe(5);
    expect(await folds(page)).toHaveLength(4);
    await expect(addRight(page)).toBeDisabled();
    await expect(addLeft(page)).toBeDisabled();
    await expect(panelSection(page)).toContainText('Falt-Etui (5 Flächen)');
    await expect(page.locator('.statusbar')).toContainText('720 × 220 mm');
    // Keine Fehler: die Konstruktion bleibt nähbar.
    await expect(page.locator('.statusbar')).toContainText('Alles nähbar');
  });

  test('eine sechste Fläche kann nicht entstehen (kein UI-Weg, keine stillen Flächen)', async ({ page }) => {
    await openTemplate(page, /Buch-Cover/);
    await addRight(page).click();
    await addRight(page).click();
    await expect(addRight(page)).toBeDisabled();

    // Alle Flächen sind vollständig beschrieben: 5 Flächen × 2 Felder.
    await expect(panelInputs(page)).toHaveCount(10);
    // Und der gespeicherte Stand kennt ebenfalls höchstens fünf Flächen.
    const stored = () =>
      page.evaluate(() => {
        const raw = localStorage.getItem('os.current.v2');
        return raw ? (JSON.parse(raw) as { base: { panels?: unknown[] } }).base.panels?.length ?? 0 : 0;
      });
    await page.getByRole('button', { name: /Speichern/ }).first().click();
    await expect.poll(stored).toBe(5);
  });
});

// ─── 3./4. Fläche auswählen und Maße ändern ─────────────────────────────────

test.describe('3 — Fläche gezielt auswählen und Maße ändern', () => {
  test('einzelne Fläche wählen: Maße ändern nur diese Fläche und die Falzkante folgt', async ({ page }) => {
    await openTemplate(page, /Buch-Cover/);
    // Zweite Fläche (Buchrücken) von 80 auf 160 mm verbreitern.
    await panelInputs(page).nth(2).fill('160');
    await panelInputs(page).nth(2).press('Enter');
    await expect.poll(async () => (await edges(page))[1]?.w).toBe(160);
    expect(await edges(page)).toEqual([
      { x: 0, w: 160, h: 220 },
      { x: 160, w: 160, h: 220 },
      { x: 320, w: 160, h: 220 },
    ]);
    expect(await folds(page)).toEqual([
      { x: 160, y2: 216 },
      { x: 320, y2: 216 },
    ]);
    await expect(page.locator('.statusbar')).toContainText('480 × 220 mm');
    await expect(page.locator('.statusbar')).toContainText('Alles nähbar');

    // Höhe der ERSTEN Fläche: nur sie wird niedriger, die Falzkante endet dort.
    await panelInputs(page).nth(1).fill('150');
    await panelInputs(page).nth(1).press('Enter');
    await expect.poll(async () => (await edges(page))[0]?.h).toBe(150);
    expect(await edges(page)).toEqual([
      { x: 0, w: 160, h: 150 },
      { x: 160, w: 160, h: 220 },
      { x: 320, w: 160, h: 220 },
    ]);
    // Falzkante 1 liegt zwischen 150 und 220 mm hohen Flächen → 150 mm lang.
    expect((await folds(page))[0]).toEqual({ x: 160, y2: 146 });
  });

  test('unzulässige Flächenmaße werden geklemmt statt übernommen', async ({ page }) => {
    await openTemplate(page, /Buch-Cover/);
    await panelInputs(page).nth(0).fill('1000');
    await panelInputs(page).nth(0).press('Enter');
    // Obergrenze je Fläche: 450 mm.
    await expect.poll(async () => (await edges(page))[0]?.w).toBe(450);
    await expect(page.locator('.panel-snap-section')).toContainText('Falt-Etui');
  });
});

// ─── 5. Modul auf eine andere Grundfläche verschieben ───────────────────────

test.describe('5 — Modul auf eine andere Grundfläche verschieben', () => {
  test('Umzug auf die Mittelfläche ändert Position, Zuordnung und bleibt fehlerfrei', async ({ page }) => {
    await openTemplate(page, /Buch-Cover/);
    // Mittelfläche auf 160 mm bringen, damit das 120-mm-Modul hineinpasst.
    await panelInputs(page).nth(2).fill('160');
    await panelInputs(page).nth(2).press('Enter');
    await expect.poll(async () => (await edges(page))[1]?.w).toBe(160);

    await selectModule(page, 0);
    expect(await activePanelName(page)).toBe('Umschlag links');
    const before = (await modules(page)).map((m) => m.transform);
    expect(before).toContain('translate(10, 10)');

    await page.locator('.pane.right .side-seg button', { hasText: 'Buchrücken' }).click();
    await expect.poll(() => activePanelName(page)).toBe('Buchrücken');
    const after = (await modules(page)).map((m) => m.transform);
    // Flächenrelativ: 160 mm Ursprung der Mittelfläche + 10 mm Nahtrand.
    expect(after, 'Modul muss auf der Mittelfläche sitzen').toContain('translate(170, 10)');
    expect(after, 'die alte Position ist geräumt').not.toContain('translate(10, 10)');
    await expect(page.locator('.statusbar')).toContainText('Alles nähbar');
    await expect(toasts(page).filter({ hasText: 'blockiert' })).toHaveCount(0);

    // Zurück auf die erste Fläche.
    await page.locator('.pane.right .side-seg button', { hasText: 'Umschlag links' }).click();
    await expect.poll(() => activePanelName(page)).toBe('Umschlag links');
    expect((await modules(page)).map((m) => m.transform)).toContain('translate(10, 10)');
  });

  test('zu schmale Zielfläche wird ehrlich blockiert (kein stiller Umzug)', async ({ page }) => {
    await openTemplate(page, /Buch-Cover/);
    await selectModule(page, 0);
    await page.locator('.pane.right .side-seg button', { hasText: 'Buchrücken' }).click();
    // Der Buchrücken ist nur 80 mm breit — das 120-mm-Modul passt nicht.
    await expect(toasts(page).filter({ hasText: 'blockiert' }).first()).toBeVisible();
    expect(await activePanelName(page)).toBe('Umschlag links');
    expect((await modules(page))[0]!.transform).toBe('translate(10, 10)');
  });
});

// ─── 6. Konstruktion mit mindestens drei Flächen ────────────────────────────

test.describe('6 — Konstruktion mit vier Flächen bleibt konsistent', () => {
  test('vier Flächen: Module auf erster und letzter Fläche, Falzkanten und Schnittmaß stimmen', async ({ page }) => {
    await openTemplate(page, /Buch-Cover/);
    await addRight(page).click();
    await expect.poll(async () => (await edges(page)).length).toBe(4);
    // Keine automatische Umverteilung: die beiden Innenmodule bleiben auf
    // ihrer Fläche (nur der Außen-Verschluss folgt der neuen Öffnungskante).
    expect(await modules(page)).toEqual([
      { transform: 'translate(10, 10)' },
      { transform: 'translate(250, 10)' },
      { transform: 'translate(560, 90)' },
    ]);
    expect(await faceTitles(page)).toHaveLength(4);
    await expect(page.locator('.statusbar')).toContainText('560 × 220 mm');
    await expect(page.locator('.statusbar')).toContainText('Alles nähbar');
    await expect(page.locator('.statusbar')).toContainText('7 Teile');

    // Schnittmuster: die volle Flächen-Kette ist EIN Zuschnittteil.
    await tab(page, 'Schnittmuster').click();
    await expect(page.locator('.statusbar')).toContainText('560 × 220 mm');
    await expect(page.locator('.pattern-view, .piece-card').first()).toBeVisible();
    await tab(page, 'Designen').click();
    await expect(page.locator('.canvas-svg')).toBeVisible();
    await expect(page.locator('.statusbar')).toContainText('Alles nähbar');
  });
});

// ─── 7. Belegte Fläche entfernen ────────────────────────────────────────────

test.describe('7 — Flächen entfernen', () => {
  test('belegte Fläche lässt sich nicht entfernen und meldet den Grund', async ({ page }) => {
    await openTemplate(page, /Buch-Cover/);
    // „Umschlag rechts“ trägt ein Modul (Befestigungslasche ist außen, also
    // zählt die Stofftasche auf der rechten Fläche).
    await panelSection(page).getByRole('button', { name: /Fläche „Umschlag rechts“ entfernen/ }).click();
    await expect(toasts(page).filter({ hasText: 'Ihr sind Module zugeordnet' })).toBeVisible();
    expect(await edges(page)).toHaveLength(3);
    await expect(panelSection(page)).toContainText('Falt-Etui (3 Flächen)');
  });

  test('leere Mittelfläche lässt sich entfernen; Falzkanten und Maße folgen', async ({ page }) => {
    await openTemplate(page, /Buch-Cover/);
    await panelSection(page).getByRole('button', { name: /Fläche „Buchrücken“ entfernen/ }).click();
    await expect.poll(async () => (await edges(page)).length).toBe(2);
    expect(await edges(page)).toEqual([
      { x: 0, w: 160, h: 220 },
      { x: 160, w: 160, h: 220 },
    ]);
    expect(await folds(page)).toEqual([{ x: 160, y2: 216 }]);
    await expect(page.locator('.statusbar')).toContainText('320 × 220 mm');
    await expect(panelSection(page)).toContainText('Falt-Etui (2 Flächen)');
  });
});

// ─── 9./10. Speichern, Neuladen, unverändert weiterarbeiten ────────────────

test.describe('9 — Speichern und Wiederherstellen der ganzen Konstruktion', () => {
  test('fünf Flächen mit individuellen Maßen und Modul-Zuordnung überleben einen Reload', async ({ page }) => {
    await openTemplate(page, /Buch-Cover/);
    // Auf vier Flächen erweitern, Mittelfläche verbreitern, Modul umziehen.
    await addRight(page).click();
    await expect.poll(async () => (await edges(page)).length).toBe(4);
    await panelInputs(page).nth(2).fill('160');
    await panelInputs(page).nth(2).press('Enter');
    await expect.poll(async () => (await edges(page))[1]?.w).toBe(160);
    await selectModule(page, 0);
    await page.locator('.pane.right .side-seg button', { hasText: 'Buchrücken' }).click();
    await expect.poll(() => activePanelName(page)).toBe('Buchrücken');
    // Panel-Sektion liegt im Grundflächen-Bereich: Auswahl aufheben.
    await clearSelection(page);
    await addRight(page).click();
    await expect.poll(async () => (await edges(page)).length).toBe(5);

    const before = {
      edges: await edges(page),
      folds: await folds(page),
      modules: await modules(page),
      titles: await faceTitles(page),
      status: statusText((await page.locator('.statusbar').innerText())),
    };
    await page.getByRole('button', { name: /Speichern/ }).first().click();
    await expect(toasts(page).filter({ hasText: 'gespeichert' }).first()).toBeVisible();

    await page.reload();
    await expect(page.locator('.canvas-svg')).toBeVisible();
    // Die Ansicht startet im Designen-Tab; Flächen und Module sind unverändert.
    const after = {
      edges: await edges(page),
      folds: await folds(page),
      modules: await modules(page),
      titles: await faceTitles(page),
      status: statusText((await page.locator('.statusbar').innerText())),
    };
    expect(after).toEqual(before);
    await expect(panelSection(page)).toContainText('Falt-Etui (5 Flächen)');

    // Und die Konstruktion ist weiter bedienbar: dasselbe Modul (jetzt auf der
    // Mittelfläche) erneut umziehen.
    await page.locator('.canvas-svg g.mod[transform="translate(170, 10)"]').click({ force: true });
    await expect(page.locator('.pane.right .side-seg')).toBeVisible();
    expect(await activePanelName(page)).toBe('Buchrücken');
    await page.locator('.pane.right .side-seg button', { hasText: 'Umschlag links' }).click();
    await expect.poll(() => activePanelName(page)).toBe('Umschlag links');
    await expect(page.locator('.statusbar')).toContainText('Alles nähbar');
  });
});

// ─── Querschnitt: Formwechsel und Einzelflächen bleiben konsistent ─────────

test.describe('Querschnitt — Formwechsel und Flächen-Sektion', () => {
  test('Formen ohne Flächen-Kette zeigen keine Flächen-Sektion', async ({ page }) => {
    await openTemplate(page, /Buch-Cover/);
    await expect(panelSection(page)).toBeVisible();
    // Auf eine Bauform ohne Flächen-Kette wechseln (z. B. Kosmetik-Tasche).
    const formSelect = page.locator('.pane.right select').first();
    await expect(formSelect.locator('option[value="cosmetic"]')).toHaveCount(0);
    await openProjectFixture(page, 'blank', 'cosmetic');
    await expect(panelSection(page)).toHaveCount(0);
    // Kein halber Flächen-Zustand im Modell: gespeichert wird eine Basis ohne
    // Flächen-Liste (sonst widersprächen sich Form und Geometrie).
    await page.getByRole('button', { name: /Speichern/ }).first().click();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const raw = localStorage.getItem('os.current.v2');
          return raw ? Boolean((JSON.parse(raw) as { base: { panels?: unknown[] } }).base.panels?.length) : true;
        }),
      )
      .toBe(false);
    // Zurück zum Buch: Flächen-Sektion wieder da, aber ohne Altlasten.
    await formSelect.selectOption('book');
    await expect(panelSection(page)).toBeVisible();
    await expect(panelSection(page)).toContainText('Roll-Etui (1 Fläche)');
  });
});
