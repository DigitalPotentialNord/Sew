import { test, expect, type Page } from '@playwright/test';

const templates = [
  { id: 'roll-kompakt', name: 'Roll-Etui Kompakt', widths: [280], height: 220, modules: 3 },
  { id: 'roll-lang', name: 'Roll-Etui Lang', widths: [360], height: 340, modules: 4 },
  { id: 'falt-duo', name: 'Falt-Etui Duo', widths: [160, 160], height: 210, modules: 3 },
  { id: 'falt-trio', name: 'Falt-Etui Trio', widths: [180, 180, 180], height: 280, modules: 4 },
  { id: 'falt-atelier', name: 'Falt-Etui Atelier', widths: [170, 170, 170, 170, 170], height: 260, modules: 6 },
] as const;
const viewports = [
  { width: 390, height: 844, columns: 1 },
  { width: 430, height: 844, columns: 1 },
  { width: 768, height: 1024, columns: 2 },
  { width: 1024, height: 1024, columns: 3 },
  { width: 1440, height: 900, columns: 3 },
];
const tab = (page: Page, name: string) => page.getByRole('tab', { name: new RegExp(name) }).first();

test('klare Positionierung, fünf echte Vorlagen und keine allgemeinen Taschenformen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  await expect(page).toHaveTitle('SEW — Roll- und Faltetuis gestalten');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dein Etui. Deine Aufteilung.');
  await expect(page.locator('.landing-eyebrow')).toHaveText(/Roll- und Faltetuis/);
  await expect(page.locator('.landing-tile')).toHaveCount(5);
  for (const template of templates) {
    const card = page.locator(`[data-project-template-id="${template.id}"]`);
    await expect(card.locator('.tpl-card-name')).toHaveText(template.name);
    await expect(card.locator('.tpl-card-desc')).not.toBeEmpty();
    await expect(card.locator('.tpl-card-meta')).toHaveText(`${template.widths.reduce<number>((sum, w) => sum + w, 0)} × ${template.height} mm · geöffnet`);
    await expect(card.locator('[data-preview-panel]')).toHaveCount(template.widths.length);
    await expect(card.locator('[data-preview-fold]')).toHaveCount(template.widths.length - 1);
  }
  await expect(page.locator('.landing')).not.toContainText(/Boxy|Lunch|Taschen-Einsatz|Kulturbeutel/);
  expect(errors).toEqual([]);
});

test('Bauartfilter und Suche kombinieren sich, leere Suche lässt sich zurücksetzen', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-kind-filter="roll"]').click();
  await expect(page.locator('.landing-tile')).toHaveCount(2);
  await expect(page.locator('[data-kind-filter="roll"]')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('landing-search').fill('lang');
  await expect(page.locator('.landing-tile')).toHaveCount(1);
  await page.getByTestId('landing-search').fill('nicht-vorhanden');
  await expect(page.getByTestId('landing-empty')).toBeVisible();
  await expect(page.locator('.landing-tile')).toHaveCount(0);
  await page.getByRole('button', { name: 'Suche leeren' }).click();
  await page.locator('[data-kind-filter="fold"]').click();
  await expect(page.locator('.landing-tile')).toHaveCount(3);
  await page.locator('[data-kind-filter="all"]').click();
  await expect(page.locator('.landing-tile')).toHaveCount(5);
});

for (const width of [390, 768, 1440]) for (const template of templates) {
  test(`${template.id} bei ${width}px: öffnen, bemaßen, speichern, neu laden, Bibliothek öffnen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const card = page.locator(`[data-project-template-id="${template.id}"]`);
    await card.getByRole('button', { name: `Etui gestalten – ${template.name}` }).click();
    await expect(page).toHaveURL(/#\/sandbox$/);
    await expect(page.locator('.topbar .project-name')).toHaveValue(template.name);
    await expect(page.locator('.canvas-svg g.mod')).toHaveCount(template.modules);
    const edges = page.locator('.canvas-svg rect.atelier-edge');
    await expect(edges).toHaveCount(template.widths.length);
    await expect.poll(() => page.evaluate(() => {
      const canvas = document.querySelector('.canvas-wrap')!.getBoundingClientRect();
      return [...document.querySelectorAll('.canvas-svg rect.atelier-edge')].every(el => {
        const r = el.getBoundingClientRect();
        return r.left >= canvas.left && r.right <= canvas.right && r.top >= canvas.top && r.bottom <= canvas.bottom;
      });
    }), { message: 'Alle tatsächlichen Flächen sind vollständig eingepasst' }).toBe(true);
    await expect(page.locator('.fold-line-group')).toHaveCount(template.widths.length - 1);
    for (let i = 0; i < template.widths.length; i++) {
      await expect(edges.nth(i)).toHaveAttribute('width', String(template.widths[i]));
      await expect(edges.nth(i)).toHaveAttribute('height', String(template.height));
    }
    await tab(page, 'Projekt').click();
    const field = page.locator('.panel-snap-section input').first();
    await field.fill(String(template.widths[0] + 10));
    await field.blur();
    await expect(field).toHaveValue(String(template.widths[0] + 10));
    await page.getByRole('button', { name: 'Projekt speichern', exact: true }).click();
    await expect(page.locator('table.data tbody tr')).toHaveCount(1);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('os.current.v2')!) as { id: string });
    await page.reload();
    await tab(page, 'Projekt').click();
    await expect(page.locator('.panel-snap-section input').first()).toHaveValue(String(template.widths[0] + 10));
    await expect(page.locator('table.data tbody tr')).toHaveCount(1);
    // Gespeicherten Stand tatsächlich über den Öffnen-Knopf laden, nicht nur Current lesen.
    await page.locator('table.data tbody tr').getByRole('button', { name: 'Projekt öffnen', exact: true }).click();
    const loaded = await page.evaluate(() => JSON.parse(localStorage.getItem('os.current.v2')!) as { id: string; base: { panels: { widthMm: number }[] } });
    expect(loaded.id).toBe(saved.id);
    expect(loaded.base.panels[0]!.widthMm).toBe(template.widths[0] + 10);
    await tab(page, 'Designen').click();
    await expect(page.locator('.canvas-svg rect.atelier-edge').first()).toHaveAttribute('width', String(template.widths[0] + 10));
    await expect(page.locator('.canvas-svg g.mod')).toHaveCount(template.modules);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
}

test('Maus, Tastatur, Rückkehr und Schutz ungespeicherter Arbeit', async ({ page }) => {
  await page.goto('/');
  const action = page.locator('[data-project-template-id="falt-duo"] button');
  await action.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.topbar .project-name')).toHaveValue('Falt-Etui Duo');
  await page.locator('.topbar .project-name').fill('Meine Arbeit');
  await page.locator('.topbar .project-name').blur();
  await tab(page, 'Vorlagen').click();
  // Maus-Klick auf Bild, nicht auf den Knopf.
  await page.locator('[data-project-template-id="roll-lang"] .tpl-card-illu').click();
  await expect(page.locator('.discard-bar')).toBeVisible();
  await page.getByRole('button', { name: /Abbrechen/ }).click();
  await page.getByRole('button', { name: 'Aktuelles Projekt im Arbeitsbereich fortsetzen' }).click();
  await expect(page.locator('.topbar .project-name')).toHaveValue('Meine Arbeit');
});

test('Touch-Auswahl öffnet dasselbe echte Projekt', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto('/');
  await page.locator('[data-project-template-id="roll-kompakt"] .tpl-card-illu').tap();
  await expect(page.locator('.topbar .project-name')).toHaveValue('Roll-Etui Kompakt');
  await expect(page.locator('.canvas-svg rect.atelier-edge')).toHaveCount(1);
  await context.close();
});

for (const vp of viewports) test(`${vp.width}px: lesbares Raster, vollständige Vorschauen, 44px-Ziele, kein Überlauf`, async ({ page }) => {
  await page.setViewportSize(vp);
  await page.goto('/');
  const metrics = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.landing-tile')].map(el => el.getBoundingClientRect());
    const rows = new Map<number, number>();
    for (const r of cards) rows.set(Math.round(r.top), (rows.get(Math.round(r.top)) ?? 0) + 1);
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      columns: [...rows.values()],
      offscreen: cards.filter(r => r.right > innerWidth + 1).length,
      clipped: [...document.querySelectorAll('.tpl-card-name, .tpl-card-desc, .tpl-card-action')].filter(el => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1).length,
      illuClipped: [...document.querySelectorAll('.tpl-card-illu')].filter(el => {
        const r = el.getBoundingClientRect(); const svg = el.querySelector('svg')!.getBoundingClientRect();
        return svg.width < 1 || svg.height < 1 || svg.right > r.right + 1 || svg.bottom > r.bottom + 1;
      }).length,
      smallTargets: [...document.querySelectorAll('.tpl-card-action')].filter(el => el.getBoundingClientRect().height < 44).length,
      nameSize: parseFloat(getComputedStyle(document.querySelector('.tpl-card-name')!).fontSize),
    };
  });
  expect(metrics.overflow).toBe(0);
  expect(metrics.offscreen).toBe(0);
  expect(metrics.clipped).toBe(0);
  expect(metrics.illuClipped).toBe(0);
  expect(metrics.smallTargets).toBe(0);
  expect(metrics.nameSize).toBeGreaterThanOrEqual(14);
  expect(metrics.columns[0]).toBe(vp.columns);
  for (const columns of metrics.columns.slice(0, -1)) expect(columns).toBe(vp.columns);
});

for (const width of [390, 1440]) test(`${width}px: Assistent bietet dieselben fünf Etuis und lädt das gewählte Projekt`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/');
  await page.locator('[data-project-template-id="falt-duo"] button').click();
  await tab(page, 'Projekt').click();
  await page.getByRole('button', { name: 'Assistent', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.start-type')).toHaveCount(6);
  for (const template of templates) await expect(dialog.locator('.start-type').filter({ hasText: template.name })).toHaveCount(1);
  await expect(dialog).not.toContainText(/Taschen-Einsatz|Schmuck-Organizer|Lunch/);
  await dialog.locator('.start-type').filter({ hasText: 'Falt-Etui Trio' }).click();
  await dialog.getByRole('button', { name: 'Beginnen', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await tab(page, 'Designen').click();
  await expect(page.locator('.topbar .project-name')).toHaveValue('Falt-Etui Trio');
  await expect(page.locator('.canvas-svg rect.atelier-edge')).toHaveCount(3);
  await expect(page.locator('.fold-line-group')).toHaveCount(2);
});

test('direkte Sandbox ohne gespeicherten Stand verwendet den aktuellen Etui-Standard', async ({ page }) => {
  await page.goto('/#/sandbox');
  await expect(page.locator('.topbar .project-name')).toHaveValue('Roll-Etui Kompakt');
  await expect(page.locator('.canvas-svg rect.atelier-edge')).toHaveCount(1);
  await expect(page.locator('.canvas-svg g.mod')).toHaveCount(3);
});

test('Assistent startet ohne weitere Auswahl mit der aktuellen Standardvorlage', async ({ page }) => {
  await page.goto('/#/sandbox');
  await tab(page, 'Projekt').click();
  await page.getByRole('button', { name: 'Assistent', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.start-type').filter({ hasText: 'Roll-Etui Kompakt' })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.locator('.start-option').first()).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: 'Beginnen', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.topbar .project-name')).toHaveValue('Roll-Etui Kompakt');
  await tab(page, 'Designen').click();
  await expect(page.locator('.canvas-svg g.mod')).toHaveCount(3);
});
