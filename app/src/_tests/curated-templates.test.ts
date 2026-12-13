import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { construct } from '../core/construction';
import { editableForms } from '../core/forms';
import { computeLinearPanelLayout, PANEL_LIMITS } from '../core/panels';
import { TEMPLATES, LEGACY_TEMPLATES, buildTemplate, fromFile, prepareProject, toFile } from '../core/project';
import { t } from '../i18n/de';
import { useStore } from '../state/store';
import { selectProjectTemplate } from '../ui/LandingPage';
import { TemplateIllustration } from '../ui/TemplateIllustration';
import { installMemoryStorage } from './support/memoryStorage';

beforeEach(() => {
  installMemoryStorage();
  useStore.getState().newProject({ force: true });
});

const specs = [
  { id: 'roll-kompakt', widths: [280], h: 220, modules: 3 },
  { id: 'roll-lang', widths: [360], h: 340, modules: 4 },
  { id: 'falt-duo', widths: [160, 160], h: 210, modules: 3 },
  { id: 'falt-trio', widths: [180, 180, 180], h: 280, modules: 4 },
  { id: 'falt-atelier', widths: [170, 170, 170, 170, 170], h: 260, modules: 6 },
] as const;

describe('Kuratierte Kollektion: Daten, Darstellung, Bearbeitung und Persistenz', () => {
  it('bietet exakt fünf eigenständige Konstruktionen, ohne Altvorlagen zu verlieren', () => {
    expect(TEMPLATES.map(tpl => tpl.id)).toEqual(specs.map(spec => spec.id));
    expect(LEGACY_TEMPLATES).toHaveLength(23);
    const hashes = new Set(TEMPLATES.map(tpl => construct(tpl.build()).projectHash));
    expect(hashes.size).toBe(5);
    expect(editableForms('book').map(f => f.id)).toEqual(['book', 'roll-up']);
    expect(editableForms('round').map(f => f.id)).toEqual(['book', 'roll-up', 'round']);
    for (const tpl of [...TEMPLATES, ...LEGACY_TEMPLATES]) {
      expect(prepareProject(toFile(tpl.build()), { mode: 'strict', checkInvariants: true }).ok, tpl.id).toBe(true);
    }
  });

  for (const spec of specs) {
    it(`${spec.id}: explizite lineare Flächen, gültige Maße, keine Fehler oder Warnungen`, () => {
      const p = buildTemplate(spec.id);
      expect(p.base.panels?.map(panel => panel.widthMm)).toEqual(spec.widths);
      expect(p.base.panels?.every(panel => panel.heightMm === spec.h)).toBe(true);
      expect(p.base.panels!.length).toBeLessThanOrEqual(PANEL_LIMITS.maxPanels);
      expect(p.base.cornerRadiusMm).toBe(0);
      expect(p.base.widthMm).toBe(spec.widths.reduce<number>((sum, w) => sum + w, 0));
      expect(p.modules).toHaveLength(spec.modules);
      expect(p.modules.every(m => p.base.panels!.some(panel => panel.id === m.panelId))).toBe(true);
      const layout = computeLinearPanelLayout(p.base.panels!, p.base.constructionMode);
      expect(layout.mode).toBe(spec.widths.length === 1 ? 'roll' : 'fold');
      expect(layout.foldLines).toHaveLength(spec.widths.length - 1);
      layout.panels.forEach((panel, i) => {
        expect(panel.rect.y).toBe(0);
        expect(panel.rect.x).toBe(spec.widths.slice(0, i).reduce<number>((sum, w) => sum + w, 0));
      });
      const c = construct(p);
      expect(c.findings).toEqual([]);
      expect(c.modules).toHaveLength(spec.modules);
      expect(c.pieces.length).toBeGreaterThan(spec.modules);
      expect(c.operations.length).toBeGreaterThan(0);
      const parsed = fromFile(toFile(p));
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) throw new Error('Eigenes Exportformat abgelehnt');
      expect(construct(parsed.project).projectHash).toBe(c.projectHash);
    });

    it(`${spec.id}: Vorschau nutzt jede echte Fläche, Faltkante und jedes Modul`, () => {
      const p = buildTemplate(spec.id);
      const c = construct(p);
      const html = renderToStaticMarkup(createElement(TemplateIllustration, { templateId: spec.id, name: p.name }));
      expect(html).toContain(t('collection.closedPrinciple').toUpperCase());
      expect(html.match(/data-preview-panel=/g)).toHaveLength(spec.widths.length);
      expect(html.match(/data-preview-fold=/g) ?? []).toHaveLength(spec.widths.length - 1);
      for (const m of c.modules) expect(html).toContain(`translate(${m.rect.x} ${m.rect.y})`);
    });

    it(`${spec.id}: echter Auswahlpfad, Flächenmaß ändern, Modul ändern, Undo/Redo, speichern und wieder laden`, () => {
      expect(selectProjectTemplate(spec.id)).toBe(true);
      const original = useStore.getState().construction.projectHash;
      const p = useStore.getState().project;
      const panel = p.base.panels![0]!;
      useStore.getState().resizePanel(panel.id, panel.widthMm + 10, panel.heightMm);
      const first = p.modules[0]!;
      useStore.getState().setParam(first.id, 'hoehe', Number(first.params.hoehe) - 10);
      const changed = useStore.getState().construction.projectHash;
      expect(changed).not.toBe(original);
      useStore.getState().undo();
      expect(useStore.getState().construction.projectHash).not.toBe(changed);
      useStore.getState().redo();
      expect(useStore.getState().construction.projectHash).toBe(changed);
      expect(useStore.getState().construction.findings).toEqual([]);
      useStore.getState().save();
      expect(useStore.getState().library).toHaveLength(1);
      useStore.getState().newProject({ force: true });
      useStore.getState().loadStored(p.id, { force: true });
      expect(useStore.getState().construction.projectHash).toBe(changed);
      expect(useStore.getState().project.base.panels?.[0]?.widthMm).toBe(panel.widthMm + 10);
      expect(useStore.getState().project.modules.find(m => m.id === first.id)?.params.hoehe).toBe(Number(first.params.hoehe) - 10);
    });
  }
});
