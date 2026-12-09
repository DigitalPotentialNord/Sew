/**
 * UI- & Render-Vertragstests für die 12 Grundformen, benutzerdefinierten Maße,
 * Außen-Snap-on-Anker und den Kontraststoff-Zuschnittplan.
 *
 * Rendert echte React-Komponenten gegen den realen Zustand-Store (Zustand v5 nutzt in SSR
 * `getInitialState()`, daher synchronisiert `renderLive()` den Snapshot vor `renderToStaticMarkup`)
 * und prüft DOM-Struktur, E2E-Selektor-Kompatibilität sowie CSS-Regeln.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import type { StateCreator } from 'zustand';

vi.mock('zustand', async () => {
  const actual = await vi.importActual<typeof import('zustand')>('zustand');
  return {
    ...actual,
    create: <T,>(initializer: StateCreator<T, [], []>) => {
      const store = actual.create<T>(initializer);
      const liveHook = Object.assign(
        <U,>(selector?: (state: T) => U): U => (selector ? selector(store.getState()) : (store.getState() as unknown as U)),
        store,
      );
      return liveHook;
    },
  };
});

import { FORM_IDS, defaultDimsFor, normalizeBase } from '../core/forms';
import { useStore } from '../state/store';
import { Canvas } from '../ui/Canvas';
import { FabricPlanDiagram } from '../ui/FabricPlanDiagram';
import FoldedPreview from '../ui/FoldedPreview';
import { Library } from '../ui/Library';
import { MaterialsView } from '../ui/MaterialsView';
import { PatternView } from '../ui/PatternView';
import { ProjectView } from '../ui/ProjectView';
import { Properties } from '../ui/Properties';
import { StartScreen } from '../ui/StartScreen';

const CSS = readFileSync(join(__dirname, '..', 'ui', 'styles.css'), 'utf8');
const STARTSCREEN_SRC = readFileSync(join(__dirname, '..', 'ui', 'StartScreen.tsx'), 'utf8');

function renderLive(el: ReactElement): string {
  return renderToStaticMarkup(el);
}

describe('UI-Render-Verträge: 24 Formen, Maßsteuerung, Snap-on & Zuschnitt', () => {
  it('ProjectView rendert alle 15 Projektvorlagen als .template-card und alle 24 .form-picker-card', () => {
    useStore.getState().loadTemplate('schmuck', { force: true });
    const html = renderLive(createElement(ProjectView));
    const templateCards = html.match(/class="[^"]*\btemplate-card\b[^"]*"/g) ?? [];
    const formCards = html.match(/class="[^"]*\bform-picker-card\b[^"]*"/g) ?? [];
    // 3 klassische + 8 Reiseetui- + 12 Produktvorlagen + 1 leere Karte.
    expect(templateCards).toHaveLength(24);
    // 12 Bauformen + 12 Produktformen im Formwähler.
    expect(formCards).toHaveLength(24);
  });

  it('StartScreen rendert den Einstiegs-Dialog und bindet FORMS für den Bauart-Schritt ein', () => {
    const html = renderLive(createElement(StartScreen, { onDismiss: () => {} }));
    expect(html).toContain('start-overlay');
    expect(html).toContain('start-card');
    expect(STARTSCREEN_SRC).toContain('FORMS.map');
  });

  it('Properties rendert Formwahl, dynamische Maßfelder, Bauart-Optionen und Fertigmaß-Zeile', () => {
    const st = useStore.getState();
    st.newProject({ force: true });
    st.setBaseForm('box-pouch');
    st.select([]);

    const html = renderLive(createElement(Properties));
    expect(html).toContain('Volumen-Etui');
    expect(html).toContain('Boden');
    expect(html).toContain('Fertigmaß geschlossen');

    // Bei ausgewähltem Innenmodul werden keine Basis-Felder über das Modul gerendert, sodass
    // ein „Breite“-Spinbutton eindeutig dem Modul gehört (E2E-Vertrag aus acceptance.spec.ts).
    st.loadTemplate('schmuck', { force: true });
    const zipMod = useStore.getState().project.modules.find((m) => m.typeId === 'M03')!;
    st.select([zipMod.id]);
    const modHtml = renderLive(createElement(Properties));
    expect(modHtml).toContain('aria-label="Breite"');
    expect(modHtml).not.toContain('Fertigmaß geschlossen');
  });

  it('Properties zeigt Anker-Steuerung und Kompatibilitätsstatus für Außenverschluss', () => {
    const st = useStore.getState();
    st.newProject({ force: true });
    st.setBaseForm('flap-snap');
    const addedId = st.addModuleOnAnchor('M23', 'flap-tip:center');
    expect(addedId).toBeTruthy();
    const html = renderLive(createElement(Properties));
    expect(html).toContain('Magnetverschluss');
    expect(html).toContain('exterior-anchor-controls');
    expect(html).toContain('flap-tip:center');

    // Zeilen-Manager (Projektansicht ohne Selektion) listet keine Außenverschlüsse in Innenzeilen auf
    st.select([]);
    const projPropsHtml = renderLive(createElement(Properties));
    expect(projPropsHtml).not.toContain('>Magnetverschluss<');
  });

  it('#117: Ohne kompatiblen Anker werden KEINE Ankeroptionen angeboten, sondern erklärt', () => {
    const st = useStore.getState();
    st.newProject({ force: true });
    st.setBaseForm('book');
    // M26 (RV-Zuglasche) hat an der Buch-Grundform keinen kompatiblen Anker.
    // `addModule` legt die Instanz unabhängig von der Anchor-Kompatibilität an —
    // genau der Zustand, den #117 beschreibt (Modul vorhanden, Anker unbrauchbar).
    const rowId = st.project.rows[0]!.id;
    const addedId = st.addModule('M26', rowId, 'right', 'fore-right:center');
    expect(addedId).toBeTruthy();
    st.select([addedId]);
    const html = renderLive(createElement(Properties));
    expect(html).toContain('exterior-anchor-controls');
    expect(html).not.toContain('<select');
    expect(html).toContain('anchor-none');
    expect(html).toContain('keinen konstruktiv passenden Anker');
  });

  it('#106: X/Y-Felder verwenden Rand- und Nahtgrenzen statt 0 mm', () => {
    // Die Feldgrenzen werden aus `placed.edgeAllowances` und dem Rand abgeleitet.
    // Vorher stand dort `min={0}` und `max` ohne Nahtzugabe — 0 mm wurde vom
    // Modell angenommen und erst nachträglich als V-G-22 markiert.
    const src = readFileSync(join(__dirname, '../ui/Properties.tsx'), 'utf8');
    expect(src).toContain('const minX = Math.max(margin, Math.ceil(ea.left))');
    expect(src).toContain('const minY = Math.max(margin, Math.ceil(ea.top))');
    expect(src).toContain('d.faceW - Math.max(margin, ea.right) - placed.rect.w');
    expect(src).toContain('d.faceH - Math.max(margin, ea.bottom) - placed.rect.h');
    // Die Spinner dürfen nicht mehr die alten Pauschalwerte verwenden.
    expect(src).not.toMatch(/label=\{t\('props\.posX'\)\}[\s\S]{0,200}min=\{0\}/);
  });

  it('Library kennzeichnet Außen-Snap-on-Module mit Snap-on-Badge', () => {
    const st = useStore.getState();
    st.newProject({ force: true });
    st.setBaseForm('book');
    const html = renderLive(createElement(Library));
    expect(html).toContain('lib-snap-badge');
    expect(html).toContain('Snap-on');
  });

  it('Canvas rendert für schmuck exakt 5 g.mod / 5 rect.mod-seam sowie Snap-Anker im Snap-Modus', () => {
    const st = useStore.getState();
    st.loadTemplate('schmuck', { force: true });
    const html = renderLive(createElement(Canvas));
    const modGroups = html.match(/<g[^>]*\bclass="mod(\s|")/g) ?? [];
    const modSeams = html.match(/<rect[^>]*\bclass="mod-seam"/g) ?? [];
    expect(modGroups).toHaveLength(5);
    expect(modSeams).toHaveLength(5);

    // Im aktiven Snap-Modus erscheinen die klickbaren Außenkanten-Ankerpunkte
    st.toggleSnapTool(true);
    const snapHtml = renderLive(createElement(Canvas));
    expect(snapHtml).toContain('snap-anchors-layer');
    expect(snapHtml).toContain('snap-anchor-node');
    st.toggleSnapTool(false);
  });

  it('Canvas, FoldedPreview und PatternView rendern jede der 12 Grundformen fehlerfrei', () => {
    const st = useStore.getState();
    for (const formId of FORM_IDS) {
      st.newProject({ force: true });
      st.setBaseForm(formId);
      const canvasHtml = renderLive(createElement(Canvas));
      expect(canvasHtml).toContain('canvas-svg');
      expect(canvasHtml).toContain('atelier-edge');

      const previewHtml = renderLive(createElement(FoldedPreview));
      expect(previewHtml).toContain('<svg');

      const patternHtml = renderLive(
        createElement(PatternView, { onPrint: () => {}, onPrintInstructions: () => {} }),
      );
      expect(patternHtml).toContain('<svg');
    }
  });

  it('MaterialsView und FabricPlanDiagram rendern Kontraststoff-Position und Kontraststoff-Tab', () => {
    const st = useStore.getState();
    st.newProject({ force: true });
    st.setPar((p) => ({
      ...p,
      base: normalizeBase({ ...defaultDimsFor('cosmetic'), options: { kontrast: true } }),
    }));
    const c = useStore.getState().construction;
    expect(c.fabricPlan).toBeDefined();
    expect(c.fabricPlans?.contrast).toBeDefined();

    const diagHtml = renderLive(
      createElement(FabricPlanDiagram, {
        plan: c.fabricPlan!,
        allPlans: c.fabricPlans,
        pieces: c.pieces,
        unit: 'mm',
        seamAllowanceMm: 10,
      }),
    );
    expect(diagHtml).toContain('Kontraststoff');

    const matHtml = renderLive(createElement(MaterialsView));
    expect(matHtml).toContain('Kontraststoff');
  });

  it('styles.css definiert alle neuen Klassen für Form-Picker, Snap-on-Anker und Badges', () => {
    for (const selector of [
      '.form-picker-grid',
      '.form-picker-card',
      '.form-closed-readout',
      '.snap-anchor-node',
      '.mod-exterior',
      '.lib-snap-badge',
    ]) {
      expect(CSS, `CSS-Regel ${selector} fehlt`).toContain(selector);
    }
  });
});
