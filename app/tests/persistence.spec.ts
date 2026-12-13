import { openProjectFixture } from './support/projectFixture';
import { expect, test, type Page } from '@playwright/test';

/**
 * Datenintegrität im echten Browser (Phase 3).
 *
 * Geprüft werden genau die Übergänge, die die Unit-Tests nicht abdecken:
 * echter Reload, echter Tab-Neustart, persistenter Speicher, ungültiger
 * Dateiimport über den echten Datei-Dialog und der `beforeunload`-Pfad.
 */

const CURRENT_KEY = 'os.current.v2';
const DRAFT_KEY = 'os.draft.v2';
const LIBRARY_KEY = 'os.projects.v2';

const tab = (page: Page, label: string) => page.getByRole('tab', { name: new RegExp(label) });

async function openSandboxWithBook(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('[data-testid="landing-page"]')).toBeVisible();
  await openProjectFixture(page, 'blank');
  await expect(page.locator('.topbar')).toBeVisible();
}

async function loadProjectTemplate(page: Page, name: RegExp): Promise<void> {
  await tab(page, 'Projekt').click();
  await openProjectFixture(page, name);
  await tab(page, 'Designen').click();
  await expect(page.locator('.canvas-svg')).toBeVisible();
}

test.describe('Beschädigter Speicher (#86)', () => {
  test('Landingpage bleibt erreichbar, Rohdaten werden quarantänisiert, kein Blank Screen', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((key) => {
      localStorage.setItem(key, '{"id":"kaputt","name":"Defekt"');
    }, CURRENT_KEY);

    await page.goto('/');
    await expect(page.locator('[data-testid="landing-page"]')).toBeVisible();
    await expect(page.locator('[data-testid="storage-banner"]')).toBeVisible();
    await expect(page.locator('[data-testid="storage-banner"]')).toContainText(/beschädigt/i);

    // Der defekte Datensatz bleibt erhalten (nichts wurde blind überschrieben).
    const stored = await page.evaluate((key) => localStorage.getItem(key), CURRENT_KEY);
    expect(stored).toBe('{"id":"kaputt","name":"Defekt"');

    // Quarantäne ist vorhanden und kann exportiert werden.
    const quarantine = await page.evaluate(() => localStorage.getItem('os.current.v2.quarantine'));
    expect(quarantine).toContain('kaputt');

    // Editor ebenfalls erreichbar — kein leerer Body.
    await page.goto('/#/sandbox');
    await expect(page.locator('.topbar')).toBeVisible();
    expect(await page.locator('body').innerText()).not.toBe('');
    expect(errors).toEqual([]);
  });

  test('fachlich ungültiger Datensatz (sections=2.5) rendert keinen leeren Bildschirm', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // Zuerst ein gültiges Projekt erzeugen, dann genau diesen Datensatz
    // fachlich beschädigen und neu laden.
    await openSandboxWithBook(page);
    await loadProjectTemplate(page, /Make-up-Organizer/);
    const broken = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const project = JSON.parse(raw) as { modules: { typeId: string; params: Record<string, unknown> }[] };
      for (const m of project.modules) if (m.typeId === 'M12') m.params['sections'] = 2.5;
      localStorage.setItem(key, JSON.stringify(project));
      localStorage.removeItem('os.draft.v2');
      return JSON.stringify(project);
    }, CURRENT_KEY);
    expect(broken).not.toBeNull();

    // Die Sandbox-Route bleibt beim Reload bestehen — entscheidend ist, dass
    // der Editor mit einer gültigen Vorlage startet und der Defekt gemeldet wird
    // (kein leerer Bildschirm, keine Übernahme des kaputten Datensatzes).
    await page.reload();
    await expect(page.locator('.topbar')).toBeVisible();
    await expect(page.locator('.canvas-svg')).toBeVisible();
    await expect(page.locator('[data-testid="storage-banner"]')).toBeVisible();
    await expect(page.locator('.topbar .project-name')).not.toHaveValue('Fractional');
    expect(await page.locator('body').innerText()).not.toBe('');
    expect(errors).toEqual([]);
  });
});

test.describe('Ungespeicherte Arbeit über Reload (#77)', () => {
  test('Arbeitsstand wird nach dem Neuladen wiederhergestellt und ehrlich markiert', async ({ page }) => {
    await openSandboxWithBook(page);
    await loadProjectTemplate(page, /Schmuck-Organizer/);

    const nameField = page.locator('.topbar .project-name');
    await nameField.fill('Arbeitsstand nach Reload');
    // Entprelltes Schreiben des Arbeitsstands abwarten.
    await page.waitForTimeout(450);

    const draft = await page.evaluate((key) => localStorage.getItem(key), DRAFT_KEY);
    expect(draft).toContain('Arbeitsstand nach Reload');

    await page.reload();
    await expect(page.locator('.topbar')).toBeVisible();
    await expect(page.locator('.topbar .project-name')).toHaveValue('Arbeitsstand nach Reload');
    await expect(page.locator('[data-testid="storage-banner"]')).toContainText(/Arbeitsstand wiederhergestellt/i);

    // „Gespeichert“ wäre gelogen: der Stand ist nur Arbeitsstand.
    await expect(page.locator('.topbar')).toContainText('Nicht gespeichert');

    // Wiederhergestellten Stand behalten → Hinweis verschwindet, Stand bleibt.
    await page.getByRole('button', { name: 'Arbeitsstand behalten' }).click();
    await expect(page.locator('[data-testid="storage-banner"]')).toHaveCount(0);
    await expect(page.locator('.topbar .project-name')).toHaveValue('Arbeitsstand nach Reload');
  });

  test('unverändertes gespeichertes Projekt erscheint nach dem Neuladen als gespeichert (#118)', async ({ page }) => {
    await openSandboxWithBook(page);
    await loadProjectTemplate(page, /Schmuck-Organizer/);
    await page.getByRole('button', { name: 'Speichern' }).first().click();
    await expect(page.locator('.topbar')).toContainText('Gespeichert');

    await page.reload();
    await expect(page.locator('.topbar')).toBeVisible();
    await expect(page.locator('.topbar .project-name')).toHaveValue('Schmuck-Organizer');
    await expect(page.locator('.topbar')).toContainText('Gespeichert');
    await expect(page.locator('[data-testid="storage-banner"]')).toHaveCount(0);
  });

  test('beforeunload wird bei ungespeicherter Arbeit abgefangen, sonst nicht', async ({ page }) => {
    await openSandboxWithBook(page);
    await loadProjectTemplate(page, /Schmuck-Organizer/);

    // Sauberer Zustand nach dem Laden: kein Schutz nötig.
    const cleanPrevented = await page.evaluate(() => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(cleanPrevented).toBe(false);

    await page.locator('.lib-item[data-module-id="M01"]').first().click();
    await expect(page.locator('.canvas-svg g.mod')).toHaveCount(6);
    await page.waitForTimeout(400);

    const dirtyPrevented = await page.evaluate(() => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(dirtyPrevented).toBe(true);
  });
});

test.describe('Projektbibliothek (#80)', () => {
  test('gelöschtes aktives Projekt kehrt nach dem Reload nicht zurück', async ({ page }) => {
    await openSandboxWithBook(page);
    await loadProjectTemplate(page, /Schmuck-Organizer/);
    await page.locator('.topbar .project-name').fill('Mein Etui');
    await page.getByRole('button', { name: 'Speichern' }).first().click();
    await expect(page.locator('.topbar')).toContainText('Gespeichert');
    // current existiert nur, weil gespeichert wurde.
    expect(await page.evaluate((key) => localStorage.getItem(key), CURRENT_KEY)).not.toBeNull();

    await tab(page, 'Projekt').click();
    const row = page.locator('table.data tbody tr', { hasText: 'Mein Etui' }).first();
    await row.getByRole('button', { name: 'Projekt wirklich löschen?' }).click();
    await page.locator('.project-delete-confirm').getByRole('button', { name: 'Projekt wirklich löschen?' }).click();
    await expect(page.locator('.toast', { hasText: 'Aktives Projekt gelöscht' })).toBeVisible();

    // Der Kern von #80: Current und Draft sind weg, nicht nur der Listeneintrag.
    expect(await page.evaluate((key) => localStorage.getItem(key), CURRENT_KEY)).toBeNull();
    expect(await page.evaluate((key) => localStorage.getItem(key), DRAFT_KEY)).toBeNull();
    expect(await page.evaluate((key) => localStorage.getItem(key), LIBRARY_KEY)).toBe('[]');

    await page.reload();
    await expect(page.locator('.topbar')).toBeVisible();
    await expect(page.locator('.topbar .project-name')).not.toHaveValue('Mein Etui');
    await expect(page.locator('.topbar')).toContainText('Nicht gespeichert');
  });
});

test.describe('Atomarer Import über den echten Datei-Dialog (#86)', () => {
  test('ein fachlich ungültiger Import verändert den gespeicherten Stand nicht', async ({ page }) => {
    await openSandboxWithBook(page);
    await loadProjectTemplate(page, /Make-up-Organizer/);
    await page.getByRole('button', { name: 'Speichern' }).first().click();
    await expect(page.locator('.topbar')).toContainText('Gespeichert');

    const before = await page.evaluate(
      ({ current, library }) => ({ current: localStorage.getItem(current), library: localStorage.getItem(library) }),
      { current: CURRENT_KEY, library: LIBRARY_KEY },
    );

    // Kandidat aus dem echten Current-Stand ableiten und fachlich beschädigen.
    const candidate = await page.evaluate((key) => {
      const project = JSON.parse(localStorage.getItem(key) ?? 'null') as {
        name: string;
        modules: { typeId: string; params: Record<string, unknown> }[];
      };
      project.name = 'Fractional import';
      for (const m of project.modules) if (m.typeId === 'M12') m.params['sections'] = 2.5;
      return { format: 'organizer-studio/project', schemaVersion: 4, project };
    }, CURRENT_KEY);

    await page.locator('input[type="file"]').first().setInputFiles({
      name: 'fraktional.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(candidate)),
    });

    // Ehrliche Fehlermeldung mit fachlichem Grund.
    await expect(page.locator('.toast.error')).toBeVisible({ timeout: 5000 });
    const toastText = await page.locator('.toast.error').first().innerText();
    expect(toastText).toMatch(/nicht gelesen|sections/i);

    // Bytegleich: weder Current noch Bibliothek wurden angefasst.
    const after = await page.evaluate(
      ({ current, library }) => ({ current: localStorage.getItem(current), library: localStorage.getItem(library) }),
      { current: CURRENT_KEY, library: LIBRARY_KEY },
    );
    expect(after.current).toBe(before.current);
    expect(after.library).toBe(before.library);

    // Nach Reload: unverändertes Projekt, kein leerer Bildschirm.
    await page.reload();
    await expect(page.locator('.topbar')).toBeVisible();
    await expect(page.locator('.topbar .project-name')).toHaveValue('Make-up-Organizer');
    await expect(page.locator('.canvas-svg g.mod').first()).toBeVisible();
  });
});
