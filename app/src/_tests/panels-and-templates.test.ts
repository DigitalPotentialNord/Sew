import { describe, expect, it } from 'vitest';
import { construct } from '../core/construction';
import {
  addLinearPanelToBase,
  computeLinearPanelLayout,
  PANEL_LIMITS,
  removeLinearPanelFromBase,
  resizeLinearPanelInBase,
} from '../core/panels';
import { blankProject, buildTemplate, fromFile, toFile, type TemplateId } from '../core/project';

const NEW_TEMPLATE_IDS: readonly TemplateId[] = [
  'reise-schmuck-rolle',
  'pinsel-rolle',
  'zahnpflege-rolle',
  'kabel-rolle',
  'strick-falt-etui',
  'buch-cover',
  'naehset-etui',
  'reise-wallet',
];

describe('Lineare Panel-Konstruktion (Roll-Etui & Falt-Etui)', () => {
  it('Roll-Etui hat genau 1 rechteckiges Panel und 0 Falzkanten', () => {
    const layout = computeLinearPanelLayout([
      { id: 'p1', name: 'Grundfläche', widthMm: 260, heightMm: 220 },
    ]);
    expect(layout.mode).toBe('roll');
    expect(layout.panels).toHaveLength(1);
    expect(layout.foldLines).toHaveLength(0);
    expect(layout.totalWidthMm).toBe(260);
    expect(layout.maxHeightMm).toBe(220);
  });

  it('Falt-Etui mit N Panels erzeugt exakt N-1 automatische Falzkanten an den gemeinsamen Kanten', () => {
    const layout = computeLinearPanelLayout([
      { id: 'p1', name: 'Links', widthMm: 160, heightMm: 220 },
      { id: 'p2', name: 'Mitte', widthMm: 80, heightMm: 220 },
      { id: 'p3', name: 'Rechts', widthMm: 160, heightMm: 220 },
    ]);
    expect(layout.mode).toBe('fold');
    expect(layout.panels).toHaveLength(3);
    expect(layout.foldLines).toHaveLength(2);
    expect(layout.foldLines[0]?.xMm).toBe(160);
    expect(layout.foldLines[1]?.xMm).toBe(240);
    expect(layout.totalWidthMm).toBe(400);
  });

  it('Snap-on: addLinearPanelToBase fügt linear links/rechts an und wechselt auf fold', () => {
    const p = blankProject('Test');
    const afterRight = addLinearPanelToBase(p.base, 'right', { widthMm: 180, heightMm: 200 });
    expect(afterRight.constructionMode).toBe('fold');
    expect(afterRight.panels).toHaveLength(2);
    expect(afterRight.panels?.[1]?.widthMm).toBe(180);

    const afterLeft = addLinearPanelToBase(afterRight, 'left', { widthMm: 120, heightMm: 200 });
    expect(afterLeft.panels).toHaveLength(3);
    expect(afterLeft.panels?.[0]?.widthMm).toBe(120);
  });

  it('Snap-on: maximal PANEL_LIMITS.maxPanels Panels erlaubt', () => {
    let base = blankProject('Test').base;
    for (let i = 0; i < 10; i++) {
      base = addLinearPanelToBase(base, 'right');
    }
    expect(base.panels?.length).toBe(PANEL_LIMITS.maxPanels);
  });

  it('Entfernen bis auf 1 Panel wechselt zurück auf roll; 1 Panel bleibt immer erhalten', () => {
    let base = addLinearPanelToBase(blankProject('Test').base, 'right');
    expect(base.panels).toHaveLength(2);
    const secondId = base.panels![1]!.id;
    base = removeLinearPanelFromBase(base, secondId);
    expect(base.panels).toHaveLength(1);
    expect(base.constructionMode).toBe('roll');

    // Letztes Panel darf nicht entfernt werden
    const firstId = base.panels![0]!.id;
    const stillOne = removeLinearPanelFromBase(base, firstId);
    expect(stillOne.panels).toHaveLength(1);
  });

  it('resizeLinearPanelInBase klemmt Maße auf gültige Grenzen und aktualisiert Gesamtbreite', () => {
    const base = resizeLinearPanelInBase(blankProject('Test').base, 'panel-1', 300, 250);
    expect(base.widthMm).toBe(300);
    expect(base.heightMm).toBe(250);
  });
});

describe('Neue Reiseetui-Vorlagenbibliothek', () => {
  it.each(NEW_TEMPLATE_IDS)('Vorlage %s konstruiert fehlerfrei mit gültigem Panel-Layout und Export-Roundtrip', (id) => {
    const project = buildTemplate(id);
    const c = construct(project);

    expect(c.findings.filter((f) => f.severity === 'error')).toHaveLength(0);
    expect(c.pieces.length).toBeGreaterThan(0);
    expect(c.materials.length).toBeGreaterThan(0);
    expect(c.operations.length).toBeGreaterThan(0);
    expect(c.panelLayout.panels.length).toBeGreaterThanOrEqual(1);

    if (project.base.constructionMode === 'roll') {
      expect(c.panelLayout.mode).toBe('roll');
      expect(c.panelLayout.foldLines).toHaveLength(0);
    } else {
      expect(c.panelLayout.mode).toBe('fold');
      expect(c.panelLayout.foldLines.length).toBe(c.panelLayout.panels.length - 1);
    }

    // Export / Import Round-Trip
    const fileJson = JSON.parse(JSON.stringify(toFile(project)));
    const imported = fromFile(fileJson);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      const c2 = construct(imported.project);
      expect(c2.panelLayout.panels.length).toBe(c.panelLayout.panels.length);
    }
  });
});

describe('Panel-Referenzintegrität beim Dateiimport', () => {
  it('lehnt doppelte Flächen-IDs ab', () => {
    const p = buildTemplate('strick-falt-etui');
    const panels = p.base.panels!;
    const bad = { ...p, base: { ...p.base, panels: [panels[0]!, { ...panels[1]!, id: panels[0]!.id }] } };
    const result = fromFile(toFile(bad));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.some((issue) => issue.path === 'base.panels')).toBe(true);
  });

  it('lehnt eine Zuordnung zu einer fehlenden Fläche ab', () => {
    const p = buildTemplate('strick-falt-etui');
    const bad = { ...p, modules: p.modules.map((m, i) => i === 0 ? { ...m, panelId: 'missing' } : m) };
    const result = fromFile(toFile(bad));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.some((issue) => issue.path.endsWith('.panelId'))).toBe(true);
  });

  it('akzeptiert eine gültige explizite Panelzuordnung ohne Datenverlust', () => {
    const p = buildTemplate('strick-falt-etui');
    const assigned = { ...p, modules: p.modules.map((m, i) => i === 0 ? { ...m, panelId: 'panel-2' } : m) };
    const result = fromFile(toFile(assigned));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.project.modules[0]?.panelId).toBe('panel-2');
  });
});
