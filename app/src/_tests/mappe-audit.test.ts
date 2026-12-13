/**
 * Regressionstests zur Mappe-Audit-Runde (Kapitel 1, 2, 3, 5 des Audits):
 * - Vorlagen belegen BEIDE Innenflächen, Verschlüsse rechts
 * - Hauptteil trägt Bund-/Falzlinien + Modul-Platzierungen in allen Exporten
 * - Deckblatt nennt das aufgeklappte Gesamtmaß inkl. Bund
 * - V-G-14 prüft gegen den Zeilenraum, nicht die Gesamt-Panelhöhe
 * - Resize-Griff-Felder: M07/M08 haben echte Griffe (bandbreite/laenge …)
 * - Zugeklappt-Vorschau prüft die echten Verschluss-Modultypen
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { construct, type Project } from '../core/construction';
import { buildPrintHtml, toSvg, type PrintStrings } from '../core/export';
import { applyFix } from '../core/fixes';
import { heightFieldKey, moduleDef, widthFieldKey } from '../core/modules';
import { buildPdf, type PdfStrings } from '../core/pdf';
import { PRACTICE } from '../core/practice';
import { blankProject, buildTemplate, makeInstance, LEGACY_TEMPLATES as TEMPLATES } from '../core/project';
import { chooseContextBarPlacement } from '../ui/contextBar';

const strings: PrintStrings = {
  title: 'T', projectLabel: 'P', materialLabel: 'M', cutLabel: 'Z', pageMapLabel: 'K', instructionsLabel: 'A',
  calibrationLabel: '50 mm', calibrationHint: 'messen', seamAllowance: 'NZ', piece: 'Teil', count: 'Anz',
  size: 'Maß', sizeOpen: 'Aufgeschlagen', sizeFlap: 'Innenfläche', grain: 'Fadenlauf', glue: 'kleben',
  warning: 'W', step: 'Schritt', materialExact: 'genau', materialEstimated: 'geschätzt', footer: 'F', legend: 'L',
};

describe('Vorlagen belegen beide Innenflächen (Audit Kap. 2)', () => {
  it.each(TEMPLATES)('Vorlage "$id": Module auf left UND right, Verschlüsse auf right', (tpl) => {
    const p = buildTemplate(tpl.id);
    if (p.base.constructionMode === 'roll') return;
    const left = p.modules.filter((m) => m.side === 'left');
    const right = p.modules.filter((m) => m.side === 'right');
    expect(left.length, `${tpl.id} linke Seite leer`).toBeGreaterThan(0);
    expect(right.length, `${tpl.id} rechte Seite leer`).toBeGreaterThan(0);
    for (const m of p.modules) {
      if (m.typeId === 'M07' || m.typeId === 'M08') {
        expect(m.side, `${tpl.id}: Verschluss ${m.typeId} muss rechts liegen`).toBe('right');
      }
    }
    // Konstruktion bleibt fehlerfrei
    const c = construct(p);
    expect(c.metrics.errorCount).toBe(0);
  });
});

describe('Hauptteil trägt Bund-Falzlinien und Modul-Platzierungen (Audit Kap. 3)', () => {
  it('panel-aussen: zwei Falzlinien am Bund + ein Aufnähfeld je Modul (Cut-Koords = Buch + NZ)', () => {
    const p = buildTemplate('schmuck');
    const c = construct(p);
    const nz = p.settings.seamAllowanceMm;
    const aussen = c.pieces.find((x) => x.id === 'panel-aussen')!;
    expect(aussen.spineLines).toEqual([nz + p.base.widthMm, nz + p.base.widthMm + p.base.spineWidthMm]);
    expect(aussen.placements).toHaveLength(c.modules.length);
    for (const m of c.modules) {
      const expectedX = (m.exterior && m.seamZone ? m.seamZone.x : m.rect.x) + nz;
      const mark = aussen.placements!.find((pl) => pl.label === m.typeId && Math.abs(pl.rect.x - expectedX) < 0.01);
      expect(mark, `Platzierung für ${m.typeId} fehlt oder sitzt falsch`).toBeDefined();
    }
    const futter = c.pieces.find((x) => x.id === 'panel-futter')!;
    expect(futter.spineLines).toEqual(aussen.spineLines);
    expect(futter.placements ?? []).toHaveLength(0); // Futter bleibt unmarkiert außer Falz
  });

  it('kein Bund (spineWidthMm = 0) → keine Falzlinien, aber Platzierungen', () => {
    const p: Project = { ...blankProject('OhneBund'), base: { ...blankProject('OhneBund').base, spineWidthMm: 0 } };
    const withMod = { ...p, modules: [makeInstance('M01', 'r1')] };
    const c = construct(withMod);
    const aussen = c.pieces.find((x) => x.id === 'panel-aussen')!;
    expect(aussen.spineLines ?? []).toHaveLength(0);
    expect(aussen.placements).toHaveLength(1);
  });

  it('SVG-Export zeichnet Falzlinien und Modul-Markierungen auf das Hauptteil', () => {
    const p = buildTemplate('schmuck');
    const c = construct(p);
    const svg = toSvg(c);
    // Falzlinien: vertikale Falz-Striche, deren Abstand = Bundbreite ist
    const foldXs = [...svg.matchAll(/<path d="M([\d.]+),\d+ V\d+" class="fold"/g)].map((m) => Number(m[1]));
    expect(foldXs.length).toBeGreaterThanOrEqual(2);
    const spine = p.base.spineWidthMm;
    const hasPair = foldXs.some((x) => foldXs.some((y) => Math.abs(y - x - spine) < 0.01));
    expect(hasPair, `keine zwei Falzlinien im Abstand ${spine} mm gefunden (${foldXs.join(',')})`).toBe(true);
    // Platzierungs-Rechteck mit Modul-Label
    expect(svg).toContain('stroke-dasharray="2 2"');
    expect(svg).toContain('>M07</text>');
  });

  it('Druck-HTML: Deckblatt nennt aufgeklapptes Gesamtmaß UND Innenfläche', () => {
    const p = buildTemplate('makeup');
    const c = construct(p);
    const html = buildPrintHtml(c, 'Test', strings, [], [], []);
    expect(html).toContain(`${c.book.w} × ${c.book.h} mm`);
    expect(html).toContain(`${c.flap.w} × ${c.flap.h} mm`);
    expect(html).toContain('Aufgeschlagen');
    expect(html).toContain('Innenfläche');
    // Kachelseiten zeichnen die Platzierungen mit
    expect(html).toContain('stroke-dasharray="2 2"');
  });
});

describe('V-G-14 prüft gegen den Zeilenraum (Audit Kap. 5.6)', () => {
  it('Modul höher als der verbleibende Zeilenraum (aber ≤ Panelhöhe) feuert V-G-14', () => {
    const base = blankProject('Zeilenraum');
    // Panel 240×200 → Nutzhöhe 180. Zeile r2 belegt 60 mm → r1 hat nur 120 mm Raum.
    const p: Project = {
      ...base,
      rows: [
        { id: 'r1', name: 'Oben' },
        { id: 'r2', name: 'Unten' },
      ],
      modules: [
        { ...makeInstance('M01', 'r1', { breite: 80, hoehe: 150 }) }, // 150 ≤ 180, aber > 120
        { ...makeInstance('M01', 'r2', { breite: 80, hoehe: 60 }) },
      ],
    };
    const c = construct(p);
    const v14 = c.findings.find((f) => f.ruleId === 'V-G-14');
    expect(v14, 'V-G-14 muss gegen den Zeilenraum feuern (150 > 120)').toBeDefined();
    expect(v14!.severity).toBe('error');
    expect(v14!.values.zeilenhoehe).toBe(120);
    expect(v14!.fix?.kind).toBe('growHeight');
    // Der Fix muss V-G-14 beseitigen
    const fixed = applyFix(p, v14!.fix!);
    expect(construct(fixed).findings.some((f) => f.ruleId === 'V-G-14')).toBe(false);
  });

  it('Modul, das in seinen Zeilenraum passt, feuert kein V-G-14', () => {
    const base = blankProject('Passt');
    const p: Project = {
      ...base,
      rows: [
        { id: 'r1', name: 'Oben' },
        { id: 'r2', name: 'Unten' },
      ],
      modules: [
        { ...makeInstance('M01', 'r1', { breite: 80, hoehe: 100 }) }, // rowRoom r1 = 180-60 = 120 ≥ 100
        { ...makeInstance('M01', 'r2', { breite: 80, hoehe: 60 }) },
      ],
    };
    expect(construct(p).findings.some((f) => f.ruleId === 'V-G-14')).toBe(false);
  });
});

describe('Resize-Griff-Felder je Modultyp (Audit Kap. 5.2)', () => {
  it('M07: Breite = bandbreite, Höhe = laenge mit Scale 2 (Höhe = laenge/2)', () => {
    const def = moduleDef('M07');
    expect(widthFieldKey(def)).toBe('bandbreite');
    expect(heightFieldKey(def)).toBe('laenge');
    expect(def.heightScale).toBe(2);
    expect(def.fields.find((f) => f.key === 'laenge')?.step).toBe(5);
  });

  it('M08: Breite = laschenBreite, Höhe = laschenLaenge (statt gar kein Griff)', () => {
    const def = moduleDef('M08');
    expect(widthFieldKey(def)).toBe('laschenBreite');
    expect(heightFieldKey(def)).toBe('laschenLaenge');
  });

  it('M01/M16: klassische breite/hoehe bzw. breite/laenge; M04 bleibt breite (nicht bandbreite)', () => {
    expect(widthFieldKey(moduleDef('M01'))).toBe('breite');
    expect(heightFieldKey(moduleDef('M01'))).toBe('hoehe');
    expect(widthFieldKey(moduleDef('M16'))).toBe('breite');
    expect(heightFieldKey(moduleDef('M16'))).toBe('laenge');
    expect(widthFieldKey(moduleDef('M04'))).toBe('breite');
  });
});

describe('Statische Verträge der UI-Fixes (Audit Kap. 1 & 5)', () => {
  const uiDir = join(__dirname, '..', 'ui');
  const folded = readFileSync(join(uiDir, 'FoldedPreview.tsx'), 'utf8');
  const canvas = readFileSync(join(uiDir, 'Canvas.tsx'), 'utf8');
  const projectView = readFileSync(join(uiDir, 'ProjectView.tsx'), 'utf8');

  it('FoldedPreview: echte Verschlüsse M07/M08/M03/M13 — nicht M11 (Kettenhalter) oder M16 (Scherenhalter)', () => {
    expect(folded).toContain("m.typeId === 'M07'");
    expect(folded).toContain("m.typeId === 'M08'");
    expect(folded).toContain("m.typeId === 'M03'");
    expect(folded).toContain("m.typeId === 'M13'");
    expect(folded).not.toContain("'M07' || m.typeId === 'M11'");
    expect(folded).not.toContain("'M03' || m.typeId === 'M16'");
  });

  it('Canvas: beide Innenflächen haben einen atelier-edge-Rahmen', () => {
    // Rahmen wird dynamisch JE FaceRect gerendert (links/rechts, bei Panels
    // jede Fläche) — daher eine Quellstelle in der faceRects-Schleife statt
    // zwei harter Rechtecke.
    const hits = canvas.match(/className="atelier-edge"/g) ?? [];
    expect(hits.length).toBeGreaterThanOrEqual(1);
    expect(canvas).toContain('faceRects.map');
    expect(canvas).toContain('key={`edge-${fr.key}`}');
    // Rechte Innenfläche (Legacy ohne Panels) liegt in der FaceRect-Liste:
    expect(canvas).toContain('x: rightOrigin');
  });

  it('Canvas: pointer-cancel räumt Drag/Resize auf; Auswahl liegt im Overlay über den Modulen', () => {
    expect(canvas).toContain('onPointerCancel={cancelModDrag}');
    expect(canvas).toContain('onPointerCancel={cancelResize}');
    expect(canvas).toContain('className="sel-overlay"');
    expect(canvas).toContain('modclip-'); // ClipPath für Modul-Texte
  });

  it('Canvas: Mehrfachauswahl hat eine eigene Kontextleiste (MultiContextBar)', () => {
    expect(canvas).toContain('MultiContextBar');
    expect(canvas).toContain('session.selection.length > 1');
  });

  it('TemplateThumb zeichnet Module beider Seiten (side wird ausgewertet)', () => {
    expect(projectView).toContain("perSide('right')");
    // Aufgeschlagenes Maß: panelbasiert ist `widthMm` schon die Gesamtbreite
    // (Bund = eigene Fläche), ohne Panels gilt 2 × Fläche + Bund.
    expect(projectView).toContain('panels.reduce((a, p) => a + p.widthMm, 0)');
    expect(projectView).toContain('project.base.widthMm + (project.base.spineWidthMm || 0) + project.base.widthMm');
  });
});

describe('PDF-Robustheit: safe() muss VOR der String-Methode greifen', () => {
  const ds: PdfStrings = {
    title: 'T', subtitle: 'App', calibration: '50 mm', calibrationHint: 'm',
    materials: [], cutList: [], instructions: [], footer: 'F', piece: 'Teil',
  };

  it('fehlendes subtitle crasht nicht (undefined.toUpperCase)', async () => {
    const c = construct(buildTemplate('schmuck'));
    const broken = { ...ds, subtitle: undefined } as unknown as PdfStrings;
    const { pages } = await buildPdf(c, broken);
    expect(pages).toBeGreaterThan(0);
  });

  it('Anleitungs-Schritt ohne phase/text crasht nicht', async () => {
    const c = construct(buildTemplate('makeup'));
    const broken = { ...ds, instructions: [{ index: 1 } as never] };
    const { pages } = await buildPdf(c, broken);
    expect(pages).toBeGreaterThan(0);
  });
});

describe('Kontextleiste: Sperrzonen (Dim-Label, HUD, Tools) werden mitbewertet', () => {
  it('ein Obstacle oberhalb der Auswahl lässt die Leiste nach unten ausweichen', () => {
    const anchor = { x: 100, y: 100, w: 60, h: 40 };
    // Riesige Sperrzone oberhalb → „above" wäre voll → unten gewinnt
    const pos = chooseContextBarPlacement(anchor, [], 800, [{ x: 0, y: 0, w: 800, h: 90 }]);
    expect(pos.side).toBe('below');
    // Ohne Sperrzone gewinnt „above" (bisheriges Verhalten)
    const posFree = chooseContextBarPlacement(anchor, [], 800);
    expect(posFree.side).toBe('above');
  });
});

// PRACTICE wird referenziert, damit der Import nicht als unused durchgeht (Edge-Margin-Doku)
void PRACTICE;
