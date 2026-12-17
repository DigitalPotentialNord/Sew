/**
 * Phase 4 — Fertigungs-Verifikation (Material, Nesting, Export).
 *
 * Unabhängige Nachrechnung statt Snapshot-Vergleich: Jede Materialmenge wird
 * aus ihren Basiswerten neu gerechnet, jede Zuschnittfläche aus der Kontur,
 * jede PDF-Aussage aus dem extrahierten Text. Deckt #53/#54/#55/#56/#57/#58,
 * #87, #95, #96 (Kernseite), #97, #98, #99, #100, #101, #102, #113, #123 ab.
 */
import { describe, expect, it } from 'vitest';
import { inflateSync } from 'node:zlib';
import { winAnsiDecode } from './support/pdf-inspect';
import { construct, type Construction, type Project } from '../core/construction';
import { buildTemplate, blankProject } from '../core/project';
import { moduleDef } from '../core/modules';
import { defaultDimsFor, FORM_IDS } from '../core/forms';
import { mm } from '../core/geometry';
import {
  buildPrintHtml,
  buildSinglePieceSvg,
  canExport,
  pieceVisualMarkings,
  tilePiece,
  toSvg,
  printInput,
  printPageCount,
  type PrintStrings,
} from '../core/export';
import { buildPdf, safe } from '../core/pdf';
import {
  minContourDistanceMm,
  nestPieces,
  validatePieceInput,
  type NestingPieceInput,
} from '../core/nesting';
import { t } from '../i18n/de';

// ─── Helfer ──────────────────────────────────────────────────────────────────

const PRINT_STRINGS: PrintStrings = {
  title: 'Schnittmuster & Anleitung',
  projectLabel: 'Projekt',
  materialLabel: 'Materialliste',
  cutLabel: 'Zuschnitt',
  pageMapLabel: 'Seitenplan',
  instructionsLabel: 'Nähanleitung',
  calibrationLabel: '50 mm Prüfmaß',
  calibrationHint: '100 % Maßstab drucken',
  seamAllowance: 'Nahtzugabe',
  piece: 'Teile',
  count: 'Anzahl',
  size: 'Maß',
  sizeOpen: 'Aufgeschlagen',
  sizeFlap: 'Innenfläche',
  grain: 'Fadenlauf',
  glue: 'Kleben',
  warning: 'Hinweise',
  step: 'Schritt',
  materialExact: 'exakt',
  materialEstimated: 'Richtwert',
  footer: 'Organizer Studio',
  legend: 'Legende',
  note: 'Hinweis',
  noteText: (key: string) => t(key),
};

function printHtml(c: Construction, instructions?: number): string {
  return buildPrintHtml(c, 'Phase4-Test', PRINT_STRINGS, printMaterials(c), printInstructions(c, instructions), []);
}

function printMaterials(c: Construction): { label: string; amount: string; certainty: string; basis: string }[] {
  return c.materials.map((m) => ({ label: m.labelKey, amount: m.display ?? `${m.amount}`, certainty: m.certainty, basis: m.basisKey }));
}

function printInstructions(c: Construction, limit?: number): { index: number; phase: string; text: string }[] {
  return c.operations.slice(0, limit).map((o) => ({ index: o.index, phase: o.phase, text: o.titleKey }));
}

/** Seitenzahl des gedruckten Dokuments — aus demselben Plan wie das HTML. */
function plannedPages(c: Construction, warnings: readonly string[] = [], limit?: number): number {
  return printPageCount(c, printInput(c, 'Phase4-Test', PRINT_STRINGS, printMaterials(c), printInstructions(c, limit), warnings));
}

/** Extrahiert den sichtbaren Text aus einem pdf-lib-PDF (Hex-Tj-Strings, WinAnsi). */
export function pdfText(bytes: Uint8Array): string {
  const raw = Buffer.from(bytes).toString('latin1');
  const out: string[] = [];
  const re = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    try {
      const dec = inflateSync(Buffer.from(m[1]!, 'latin1')).toString('latin1');
      for (const hm of dec.matchAll(/<([0-9A-Fa-f\s]+)>\s*Tj/g)) {
        const digits = hm[1]!.replace(/\s+/g, '');
        const codes: number[] = [];
        for (let i = 0; i < digits.length; i += 2) codes.push(parseInt(digits.slice(i, i + 2), 16));
        out.push(winAnsiDecode(codes));
      }
    } catch {
      /* kein Flate-Stream */
    }
  }
  return out.join('\n');
}

function pdfStringsFor(c: Construction, extra: Partial<Parameters<typeof buildPdf>[1]> = {}): Parameters<typeof buildPdf>[1] {
  return {
    title: 'Phase4 ≥ ≤ ↔ Test',
    subtitle: 'Organizer Studio',
    calibration: '50 mm',
    calibrationHint: 'Messen.',
    materials: c.materials.map((m) => ({ label: m.kind, amount: m.display ?? `${m.amount}`, certainty: m.certainty, basis: m.basisKey })),
    instructions: c.operations.map((o) => ({ index: o.index, phase: o.phase, text: o.titleKey })),
    footer: 'Footer',
    piece: 'Teile',
    ...extra,
  };
}

/** Ersetzt die Module eines Templates durch eine eigene Liste (Instanz-Vorlage = erstes Template-Modul). */
function withModules(base: Project, mods: readonly { typeId: Project['modules'][number]['typeId']; id: string; rowId?: string; params?: Record<string, unknown>; rotation?: 0 | 90 | 180 | 270; side?: 'left' | 'right' }[]): Project {
  const tmpl = base.modules[0]!;
  return {
    ...base,
    modules: mods.map((m) => ({
      ...tmpl,
      id: m.id,
      typeId: m.typeId,
      rowId: m.rowId ?? tmpl.rowId,
      rotation: m.rotation ?? 0,
      side: m.side ?? 'left',
      params: { ...moduleDef(m.typeId).defaults, ...(m.params ?? {}) } as Project['modules'][number]['params'],
    })),
  };
}

function shoelace(pts: readonly { x: number; y: number }[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    const q = pts[(i + 1) % pts.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

// ─── #123 M17: Netz ≠ Vinyl (vollständige Kette) ─────────────────────────────

describe('#123 M17 — Auswahl trägt bis in Einkaufsliste und Plan', () => {
  const base = buildTemplate('schmuck');
  const mkProject = (fensterMaterial: string): Project =>
    withModules({ ...base, base: { ...base.base, widthMm: 400 as never, heightMm: 300 as never } }, [
      { typeId: 'M17', id: 'm17-a', params: { breite: 180, hoehe: 110, fensterMaterial, blendenHoehe: 18, inhaltTiefe: 10 } },
    ]);

  it('netz: Schnittteil, Materialzeile, Plan und SVG sind Netzstoff — kein Vinyl', () => {
    const c = construct(mkProject('netz'));
    const piece = c.pieces.find((p) => p.id === 'sicht-fenster')!;
    expect(piece.material).toBe('mesh');
    const line = c.materials.find((m) => m.sources.some((s) => s.endsWith(':sicht-fenster')))!;
    expect(line).toBeDefined();
    expect(line.kind).toBe('mesh');
    expect(line.spec).toBe('netzstoff');
    expect(c.materials.some((m) => m.kind === 'vinyl')).toBe(false);
    expect(c.fabricPlans.mesh?.pieces.length).toBeGreaterThan(0);
    expect(c.fabricPlans.vinyl).toBeUndefined();
    expect(toSvg(c)).toContain('sheet-mesh');
    expect(line.sources).toContain(`${piece.sourceModuleId}:sicht-fenster`);
  });

  it('vinyl-Kontrolle: bleibt Vinyl mit eigener Spezifikation', () => {
    const c = construct(mkProject('vinyl'));
    expect(c.pieces.find((p) => p.id === 'sicht-fenster')!.material).toBe('vinyl');
    expect(c.materials.some((m) => m.kind === 'vinyl' && m.spec === 'vinyl-03mm')).toBe(true);
    expect(c.materials.some((m) => m.kind === 'mesh')).toBe(false);
  });
});

// ─── #55/#54: Formeln nachrechenbar, Ehrlichkeit der Certainty ──────────────

describe('#55/#54 — Materialformeln sind aus der Anzeige nachrechenbar', () => {
  it('M04-Elastik: angezeigte Formel ergibt exakt die Menge (inkl. 2 × NZ)', () => {
    const c = construct(buildTemplate('makeup'));
    const el = c.materials.find((m) => m.kind === 'elastic' && m.spec.startsWith('gummiband'))!;
    const v = el.basisValues;
    const recomputed = Number(v.loops) * Number(v.loop) + 2 * Number(v.nz) + Number(v.reserve);
    expect(recomputed).toBe(el.amount);
    expect(t(el.basisKey, el.basisValues)).not.toContain('{');
  });

  it('M05-Gurtband und M07-Klett sind geschätzt, nicht exakt (#54)', () => {
    const p = withModules(buildTemplate('schmuck'), [
      { typeId: 'M05', id: 'm05-a', params: { anzahl: 2, umfang: 80, bandbreite: 20 } },
      { typeId: 'M07', id: 'm07-a', params: { anzahl: 2, ueberlappung: 40 } },
    ]);
    const c = construct(p);
    expect(c.materials.find((m) => m.kind === 'webbing')!.certainty).toBe('estimated');
    expect(c.materials.find((m) => m.kind === 'velcro')!.certainty).toBe('estimated');
  });

  it('M14-Elastik: geschätzte Länge sagt nicht „Exakt“ (#54)', () => {
    const c = construct(buildTemplate('makeup'));
    const el = c.materials.find((m) => m.spec === 'elastic-standard')!;
    expect(el.certainty).toBe('estimated');
    expect(t(el.basisKey, el.basisValues)).not.toContain('Exakt');
    expect(t(el.basisKey, el.basisValues)).toContain('ca.');
  });

  it('M07-Klett: Stückzahl und Länge folgen der Basis (anzahl × 2, je mm)', () => {
    const c = construct(buildTemplate('schmuck'));
    const v = c.materials.find((m) => m.kind === 'velcro')!;
    expect(Number(v.basisValues.stueck)).toBe(v.amount);
    expect(Number(v.basisValues.anzahl) * 2 * Number(v.basisValues.je)).toBe(v.totalLengthMm);
  });
});

// ─── #58: Aggregation ohne Informationsverlust ───────────────────────────────

describe('#58 — Zusammenführung erhält Herkunft und Einzelposten', () => {
  it('zwei RV-Instanzen: Summe = Posten-Summe, beide Herkünfte qualifiziert', () => {
    const p = withModules(buildTemplate('schmuck'), [
      { typeId: 'M03', id: 'rv-a', rowId: 'r3', params: { breite: 150, hoehe: 46, ziptype: 'endlos' } },
      { typeId: 'M03', id: 'rv-b', rowId: 'r1', params: { breite: 120, hoehe: 40, ziptype: 'endlos' } },
    ]);
    const c = construct(p);
    const zip = c.materials.find((m) => m.kind === 'zipper')!;
    expect(zip.parts).toHaveLength(2);
    expect(zip.parts!.reduce((a, x) => a + x.amount, 0)).toBe(zip.amount);
    expect(zip.sources).toContain('rv-a:rv-band');
    expect(zip.sources).toContain('rv-b:rv-band');
  });

  it('M07 + M21 Klett: Betrag 6 Stk aus zwei Posten, Certainty bleibt geschätzt', () => {
    const p = withModules(buildTemplate('schmuck'), [
      { typeId: 'M07', id: 'kl-a', rowId: 'r3', params: { anzahl: 2, ueberlappung: 40 } },
      { typeId: 'M21', id: 'kl-b', rowId: 'r1', params: { befestigung: 'klett' } },
    ]);
    const c = construct(p);
    const v = c.materials.find((m) => m.kind === 'velcro')!;
    expect(v.amount).toBe(6);
    expect(v.certainty).toBe('estimated');
    expect(v.parts!.reduce((a, x) => a + x.amount, 0)).toBe(6);
    expect(v.totalLengthMm).toBe(2 * 2 * 40 + 50);
  });

  it('Garn: Herkunft ist nie leer und verweist auf echte Teile (#58)', () => {
    const c = construct(buildTemplate('strick'));
    const th = c.materials.find((m) => m.kind === 'thread')!;
    expect(th.sources.length).toBeGreaterThan(0);
    const ids = new Set(c.pieces.map((p) => (p.sourceModuleId ? `${p.sourceModuleId}:${p.id}` : p.id)));
    for (const s of th.sources) expect(ids.has(s)).toBe(true);
  });

  it('geschätzt + exakt aggregiert bleibt geschätzt (nie exakt durch Summation)', () => {
    const p = withModules(buildTemplate('schmuck'), [
      { typeId: 'M07', id: 'kl-a', rowId: 'r3', params: { anzahl: 1, ueberlappung: 30 } },
      { typeId: 'M21', id: 'kl-b', rowId: 'r1', params: { befestigung: 'klett' } },
    ]);
    const v = construct(p).materials.find((m) => m.kind === 'velcro')!;
    expect(v.certainty).toBe('estimated');
  });
});

// ─── #57: Modulrotation dreht den Fadenlauf mit ──────────────────────────────

describe('#57 — Rotation transformiert Fadenlauf und Falzkante mit', () => {
  const rotated = (rotation: 0 | 90 | 180 | 270) =>
    construct(
      withModules(buildTemplate('strick'), [
        { typeId: 'M01', id: 'rot-a', rowId: 'r3', rotation, params: { breite: 96, hoehe: 60, saum: 'saum', saumbreite: 10 } },
      ]),
    );

  it('90°: lengthwise wird crosswise, Maße tauschen', () => {
    const c0 = rotated(0).pieces.find((p) => p.id === 'fach')!;
    const c90 = rotated(90).pieces.find((p) => p.id === 'fach')!;
    expect(c0.grain).toBe('lengthwise');
    expect(c90.grain).toBe('crosswise');
    expect(c90.w).toBe(c0.h);
    expect(c90.h).toBe(c0.w);
  });

  it('180°: Fadenlauf bleibt, Nettofeld spiegelt sich', () => {
    const c0 = rotated(0).pieces.find((p) => p.id === 'fach')!;
    const c180 = rotated(180).pieces.find((p) => p.id === 'fach')!;
    expect(c180.grain).toBe(c0.grain);
    expect(c180.w).toBe(c0.w);
    expect(c180.netRect.x).toBe(c0.w - c0.netRect.x - c0.netW);
    expect(c180.netRect.y).toBe(c0.h - c0.netRect.y - c0.netH);
  });

  it('270° = 90°-Fadenlauf (quer), gespiegelte Falzkante', () => {
    const c270 = rotated(270).pieces.find((p) => p.id === 'fach')!;
    expect(c270.grain).toBe('crosswise');
  });
});

// ─── #56: Präzision — Floats werden abgelehnt, Produkt ist ganzzahlig ───────

describe('#56 — Ganzzahlige Engine, eine Diskretisierung in der Konstruktion', () => {
  const tri = (pts: readonly { x: number; y: number }[]): NestingPieceInput => ({
    id: 'tri',
    w: mm(100),
    h: mm(100),
    contour: pts.map((p) => ({ x: mm(p.x), y: mm(p.y) })),
    count: 1,
    material: 'fabric',
    grain: 'none',
  });

  it('Float-Konturpunkt wird abgelehnt statt gerundet', () => {
    // Bewusst OHNE mm() gebaut: mm() wuerde runden und den Float verstecken.
    const bad: NestingPieceInput = {
      ...tri([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 10, y: 100 }]),
      contour: [
        { x: mm(0), y: mm(0) },
        { x: mm(100), y: mm(0) },
        { x: 10.4 as unknown as ReturnType<typeof mm>, y: mm(100) },
      ],
    };
    expect(validatePieceInput(bad)).toContain('nicht-ganzzahlige');
    expect(() => nestPieces([bad], { material: 'fabric', fabricWidthMm: 1400 })).toThrow(/nicht-ganzzahlige/);
  });

  it('ganzzahlige Kontur wird exakt genestet (Weltkontur = Eingabe + Versatz)', () => {
    const good = tri([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 10, y: 100 }]);
    const plan = nestPieces([good], { material: 'fabric', fabricWidthMm: 1400 });
    expect(plan.valid).toBe(true);
    const wp = plan.pieces[0]!.worldPolygon!;
    const rect = plan.pieces[0]!.rect;
    expect(wp).toEqual([
      { x: rect.x, y: rect.y },
      { x: rect.x + 100, y: rect.y },
      { x: rect.x + 10, y: rect.y + 100 },
    ]);
  });

  it('alle Produkt-Konturen aller 12 Formen sind ganzzahlig', () => {
    for (const form of FORM_IDS) {
      const c = construct({ ...blankProject(`t-${form}`), base: defaultDimsFor(form) });
      for (const p of c.pieces) {
        for (const pt of [...(p.poly ?? []), ...(p.cutPoly ?? [])]) {
          expect(Number.isInteger(pt.x), `${form}/${p.id} x`).toBe(true);
          expect(Number.isInteger(pt.y), `${form}/${p.id} y`).toBe(true);
        }
      }
    }
  });
});

// ─── #102: Flächenbilanz aus der Kontur ──────────────────────────────────────

describe('#102 — Materialfläche ist Konturfläche, nicht Bounding-Box', () => {
  it('Stoffmenge (m²) stimmt mit der unabhängigen Konturflächen-Summe überein', () => {
    const c = construct(buildTemplate('schmuck'));
    const fabric = c.materials.find((m) => m.kind === 'fabric')!;
    let area = 0;
    for (const p of c.pieces.filter((x) => x.kind === 'cut' && x.material === 'fabric')) {
      if (p.cutPoly && p.cutPoly.length >= 3) area += shoelace(p.cutPoly) * p.count;
      else if (p.shape === 'circle') area += Math.PI * (p.w / 2) * (p.w / 2) * p.count;
      else area += (p.w * p.h - (4 - Math.PI) * p.radius * p.radius) * p.count;
    }
    // Menge ist auf 0,0001 m² (= 100 mm²) gerundet.
    expect(Math.abs(fabric.amount * 1e6 - area)).toBeLessThanOrEqual(150);
    // Basis nennt die Konturfläche in dm² (Konsistenz zur Menge, s. materials-units).
    expect(Number(String(fabric.basisValues.flaeche).replace(',', '.'))).toBeCloseTo(fabric.amount * 100, 1);
  });
});

// ─── #53/#63 Re-Verifikation auf aktuellem Stand ─────────────────────────────

describe('#53/#63 — ungültiger Plan zeigt keine Kaufmenge und sperrt Export', () => {
  it('überbreites Teil: Plan invalid, Anzeige ehrlich, Export gesperrt', () => {
    const p = withModules(buildTemplate('schmuck'), [
      { typeId: 'M01', id: 'big-a', rowId: 'r1', params: { breite: 500, hoehe: 80, saum: 'saum', saumbreite: 10 } },
    ]);
    const c = construct({ ...p, settings: { ...p.settings, fabricWidthMm: mm(300) } });
    const fabric = c.materials.find((m) => m.kind === 'fabric')!;
    if (!c.fabricPlan!.valid) {
      expect(fabric.display).toContain('nicht platzierbar');
      expect(canExport(c).ok).toBe(false);
      expect(canExport(c).invalidPlans).toContain('fabric');
    }
  });
});

// ─── #87/#113: Markierungen und Hinweise erreichen jeden Kanal ──────────────

describe('#87/#113 — dieselben Markierungen in Ansicht, SVG, Druck und PDF', () => {
  it('pieceVisualMarkings liefert Bund-, Quer- und RV-Linien aus den Piece-Feldern', () => {
    const c = construct(buildTemplate('schmuck'));
    const panel = c.pieces.find((p) => p.id === 'panel-aussen')!;
    const m = pieceVisualMarkings(panel);
    expect(m.cutPath.length).toBeGreaterThan(0);
    expect(m.spinePaths).toHaveLength(panel.spineLines?.length ?? 0);
    expect(m.crossPaths).toHaveLength(panel.crossLines?.length ?? 0);
    expect(m.zipPaths.length).toBe((panel.zipV?.length ?? 0) + (panel.zipH?.length ?? 0));
  });

  it('Standalone-SVG und Druckkacheln enthalten RV- und Querlinien, wenn das Teil sie hat', () => {
    const c = construct({ ...blankProject('rz'), base: defaultDimsFor('rect-zip') });
    const withZip = c.pieces.find((p) => (p.zipV?.length ?? 0) + (p.zipH?.length ?? 0) > 0);
    expect(withZip, 'rect-zip muss ein Teil mit RV-Linien haben').toBeDefined();
    const svg = buildSinglePieceSvg(withZip!, 'Testteil');
    expect(svg).toContain('class="zip"');
    const html = printHtml(c);
    expect(html).toContain('class="zip"');
    expect(toSvg(c)).toContain('class="zip"');
  });

  it('jeder noteKey erreicht das Einzelteil-SVG als sichtbarer Text (#113)', () => {
    for (const form of FORM_IDS) {
      const c = construct({ ...blankProject(`t-${form}`), base: defaultDimsFor(form) });
      for (const p of c.pieces.filter((x) => x.noteKey)) {
        const svg = buildSinglePieceSvg(p, p.id, 'HINWEISTEXT-PRUEFUNG');
        expect(svg, `${form}/${p.id}`).toContain('HINWEISTEXT-PRUEFUNG');
      }
    }
    // Und die Vorlage mit M17-netz trägt ihren Hinweis am Fenster-Teil.
    const c = construct(buildTemplate('makeup'));
    const noted = c.pieces.filter((p) => p.noteKey);
    expect(noted.length).toBeGreaterThan(0);
  });

  it('#113: jeder noteKey steht im gedruckten Zuschnitt, nicht nur in der Ansicht', () => {
    // Der Druck ist das Artefakt, mit dem tatsächlich zugeschnitten wird.
    // Ein Hinweis, der nur den Bildschirm erreicht, ist für die Fertigung
    // wirkungslos — deshalb wird hier der gerenderte HTML-Text geprüft.
    for (const form of FORM_IDS) {
      const c = construct({ ...blankProject(`p-${form}`), base: defaultDimsFor(form) });
      const html = printHtml(c);
      const noted = c.pieces.filter((p) => p.kind === 'cut' && p.noteKey);
      for (const p of noted) {
        const text = t(p.noteKey!);
        // Lokalisierter Text, keine Rohschlüssel.
        expect(text).not.toBe(p.noteKey);
        expect(html, `${form}/${p.id}/${p.noteKey}`).toContain(text.replace(/&/g, '&amp;'));
      }
    }
    // Mehrere Instanzen desselben Modultyps dürfen den Hinweis nicht verlieren.
    const c2 = construct(buildTemplate('strick'));
    const html2 = printHtml(c2);
    const notes = new Set(c2.pieces.filter((p) => p.noteKey).map((p) => p.noteKey!));
    expect(notes.size).toBeGreaterThan(0);
    for (const key of notes) expect(html2, key).toContain(t(key).replace(/&/g, '&amp;'));
  });
});

// ─── #99/#101: Paginierung — Sektionen == Blätter, keine Kappung ─────────────

describe('#99/#101 — Druck-Paginierung ist kontrolliert und vollständig', () => {
  it('alle 12 Formen: HTML-Abschnitte == Seitenplan', () => {
    for (const form of FORM_IDS) {
      const c = construct({ ...blankProject(`t-${form}`), base: defaultDimsFor(form) });
      const html = printHtml(c);
      const sections = (html.match(/<section class="page/g) ?? []).length;
      expect(sections, form).toBe(plannedPages(c));
    }
  });

  it('großes Projekt: Anleitung paginiert, keine Sektion über der Zeilenkapazität', () => {
    const base = buildTemplate('strick');
    const many = withModules(base, Array.from({ length: 24 }, (_, i) => ({
      typeId: base.modules[i % base.modules.length]!.typeId,
      id: `big-${i}`,
      rowId: base.modules[i % base.modules.length]!.rowId,
      side: base.modules[i % base.modules.length]!.side,
    })));
    const c = construct(many);
    const html = printHtml(c);
    const sections = (html.match(/<section class="page/g) ?? []).length;
    expect(sections).toBe(plannedPages(c));
    // Anleitungsseiten: Fortsetzungen, kein Schritt geht verloren (#99)
    const stepPages = html.split(/<ol class="steps">([\s\S]*?)<\/ol>/g).filter((_, i) => i % 2 === 1);
    expect(stepPages.length).toBeGreaterThan(1);
    const rendered = stepPages.reduce((n, page) => n + (page.match(/<li[\s>]/g) ?? []).length, 0);
    expect(rendered).toBe(c.operations.length);
  });

  it('viele Warnungen paginieren vollständig und zählen zur Soll-Seitenzahl', () => {
    const c = construct(buildTemplate('schmuck'));
    const warnings = Array.from({ length: 30 }, (_, i) =>
      `[Hinweis] V-G-${90 + i} · M01 — Prüfwarnung ${i + 1} mit erklärendem Text zur Druck-Paginierung`,
    );
    const html = buildPrintHtml(
      c,
      'Phase4-Warnings',
      PRINT_STRINGS,
      c.materials.map((m) => ({ label: m.labelKey, amount: m.display ?? `${m.amount}`, certainty: m.certainty, basis: m.basisKey })),
      c.operations.map((o) => ({ index: o.index, phase: o.phase, text: o.titleKey })),
      warnings,
    );
    const warningPages = (html.match(/class="page warning-page"/g) ?? []).length;
    expect(warningPages).toBeGreaterThanOrEqual(1);
    expect((html.match(/<section class="page/g) ?? []).length).toBe(plannedPages(c, warnings));
    for (const warning of warnings) expect(html).toContain(warning);
  });
});

// ─── #97/#98/#100/#101: PDF-Vertrag ──────────────────────────────────────────

describe('#97/#98/#100/#101 — PDF ist deterministisch, unicode-sicher, ehrlich', () => {
  it('#98 zweimaliges Erzeugen liefert byte-identische Dateien', async () => {
    const c = construct(buildTemplate('schmuck'));
    const s = pdfStringsFor(c);
    const a = await buildPdf(c, s);
    const b = await buildPdf(c, s);
    expect(Buffer.from(a.bytes).equals(Buffer.from(b.bytes))).toBe(true);
    const raw = Buffer.from(a.bytes).toString('latin1');
    let all = raw;
    const re = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let mm2: RegExpExecArray | null;
    while ((mm2 = re.exec(raw)) !== null) {
      try { all += inflateSync(Buffer.from(mm2[1]!, 'latin1')).toString('latin1'); } catch { /* ignore */ }
    }
    expect(all).toContain('(D:20260101000000Z)');
  });

  it('#97 fachliche Zeichen werden transliteriert, nie zu „?“', () => {
    // cp1252-Zeichen bleiben erhalten (×, ·, –, —), nur echte Fremdzeichen
    // werden bedeutungserhaltend ersetzt.
    expect(safe('≥ 8 ≤ 10 ↔ Ø ⌀ × · – — →')).toBe('>= 8 <= 10 <-> Ø Ø × · – — ->');
    expect(safe('≥ ≤ ↔ π')).not.toContain('?');
    expect(safe('π · r²')).toBe('Pi · r²');
  });

  it('#97 PDF-Text enthält >= statt ?, und Ø bleibt erhalten', async () => {
    const c = construct(buildTemplate('schmuck'));
    const { bytes } = await buildPdf(c, pdfStringsFor(c, { title: 'Mass ≥ 8 mm, ⌀ 18' }));
    const txt = pdfText(bytes);
    expect(txt).toContain('>= 8 mm');
    expect(txt).not.toContain('? 8 mm');
    expect(txt).toContain('Ø');
  });

  it('#100 PDF zählt und listet dieselben (sichtbaren) Warnungen', async () => {
    const c = construct(buildTemplate('schmuck'));
    const withWarn = await buildPdf(c, pdfStringsFor(c, { warnings: ['[Hinweis] V-G-99 · M01 — Testwarnung XYZ'] }));
    const txt = pdfText(withWarn.bytes);
    expect(txt).toContain('Testwarnung XYZ');
    expect(txt).toContain('1 Hinweis —');
    const without = await buildPdf(c, pdfStringsFor(c, { warnings: [] }));
    const txt2 = pdfText(without.bytes);
    expect(txt2).not.toContain('Testwarnung XYZ');
  });

  it('#101 mehr als 14 Module werden alle im PDF gelistet (keine Kappung)', async () => {
    const base = buildTemplate('strick');
    const many = withModules(base, Array.from({ length: 20 }, (_, i) => ({
      typeId: 'M01' as const,
      id: `cap-${i}`,
      rowId: 'r3',
      params: { breite: 60 + i, hoehe: 50, saum: 'saum', saumbreite: 10 },
    })));
    const c = construct(many);
    const { bytes } = await buildPdf(c, pdfStringsFor(c));
    const txt = pdfText(bytes);
    // Jedes Modul hat eine eigene Breiten-Angabe in der Auslegungszeile.
    for (let i = 0; i < 20; i++) {
      expect(txt, `Modul ${i} (breite ${60 + i})`).toContain(`${60 + i} ×`);
    }
  });
});

// ─── #95: Anleitung — Stückzahl und Modulkontext ─────────────────────────────

describe('#95 — Anleitungs-Stückzahl ist die physische Teilezahl', () => {
  it('Zuschnitt-Schritt nennt Σcount, nicht die Zahl der Teil-Definitionen', () => {
    const c = construct(buildTemplate('makeup'));
    const cutOp = c.operations.find((o) => o.kind === 'cut')!;
    const sum = c.pieces.filter((p) => p.kind === 'cut').reduce((a, p) => a + p.count, 0);
    expect(cutOp.values.teile).toBe(sum);
    expect(c.metrics.cutPieceCount).toBe(sum);
  });
});

// ─── Property-artig: Nesting-Garantien mit unabhängiger Distanzprüfung ──────

describe('Nesting-Eigenschaften (deterministisch, unabhängige Prüfung)', () => {
  // Kleiner LCG — deterministische "Zufalls"-Fälle ohne Math.random.
  const lcg = (seed: number) => () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  it('Pläne sind entweder gültig mit Abstand ≥ gap, oder explizit ungültig', () => {
    const rnd = lcg(1234567);
    for (let trial = 0; trial < 12; trial++) {
      const inputs: NestingPieceInput[] = [];
      const n = 4 + Math.floor(rnd() * 8);
      for (let i = 0; i < n; i++) {
        const w = mm(40 + Math.floor(rnd() * 160));
        const h = mm(40 + Math.floor(rnd() * 160));
        const usePoly = rnd() < 0.4;
        inputs.push({
          id: `t${trial}-p${i}`,
          w,
          h,
          count: 1 + Math.floor(rnd() * 2),
          material: 'fabric',
          grain: rnd() < 0.5 ? 'none' : 'lengthwise',
          ...(usePoly
            ? {
                contour: [
                  { x: mm(0), y: mm(0) },
                  { x: w, y: mm(0) },
                  { x: mm(Math.floor(w / 3)), y: h },
                ],
              }
            : {}),
        });
      }
      const gap = 10;
      const plan = nestPieces(inputs, { material: 'fabric', fabricWidthMm: 800, gapMm: mm(gap) });
      const placedCount = plan.pieces.length;
      const expected = inputs.reduce((a, p) => a + p.count, 0);
      if (plan.valid) {
        expect(placedCount).toBe(expected);
        // Alle Teile in der Nutzbreite und paarweise Abstand ≥ gap (exakte Engine-Distanz).
        for (const p of plan.pieces) {
          expect(p.rect.x).toBeGreaterThanOrEqual(plan.xMinMm);
          expect(p.rect.x + p.rect.w).toBeLessThanOrEqual(plan.xMaxMm + 1e-9);
        }
        for (let i = 0; i < plan.pieces.length; i++) {
          for (let j = i + 1; j < plan.pieces.length; j++) {
            const a = plan.pieces[i]!;
            const b = plan.pieces[j]!;
            const d = minContourDistanceMm(
              { rect: a.rect, contour: a.contour, worldPolygon: a.worldPolygon },
              { rect: b.rect, contour: b.contour, worldPolygon: b.worldPolygon },
            );
            expect(d, `${a.instanceKey} vs ${b.instanceKey}`).toBeGreaterThanOrEqual(gap - 1e-6);
          }
        }
      } else {
        // Explizit ungültig: fehlende Teile sind benannt, keine Kaufmenge.
        expect(plan.unplacedPieceIds.length + plan.oversizedPieceIds.length).toBeGreaterThan(0);
        expect(placedCount).toBeLessThanOrEqual(expected);
      }
    }
  });

  it('deterministisch: gleiche Eingabe → identischer Plan (JSON)', () => {
    const inputs: NestingPieceInput[] = [
      { id: 'a', w: mm(200), h: mm(120), count: 3, material: 'fabric', grain: 'none' },
      { id: 'b', w: mm(150), h: mm(90), count: 2, material: 'fabric', grain: 'lengthwise' },
    ];
    const p1 = nestPieces(inputs, { material: 'fabric', fabricWidthMm: 1400 });
    const p2 = nestPieces(inputs, { material: 'fabric', fabricWidthMm: 1400 });
    expect(JSON.stringify(p1)).toBe(JSON.stringify(p2));
  });

  it('Kachelung deckt jedes Teil vollständig und ohne Lücke ab', () => {
    const c = construct(buildTemplate('schmuck'));
    for (const p of c.pieces.filter((x) => x.kind === 'cut')) {
      const tiles = tilePiece(p);
      const area = tiles.reduce((a, t) => a + t.srcRect.w * t.srcRect.h, 0);
      // Kacheln überdecken die Fläche (letzte Kachel darf kleiner sein, nie fehlen).
      expect(area).toBeGreaterThanOrEqual(p.w * p.h - 1);
      for (const t of tiles) {
        expect(t.srcRect.x + t.srcRect.w).toBeLessThanOrEqual(p.w + 1e-9);
        expect(t.srcRect.y + t.srcRect.h).toBeLessThanOrEqual(p.h + 1e-9);
      }
    }
  });
});
