/**
 * Umfassende Tests für die 12 Grundformen (Bauarten), benutzerdefinierte Maßänderungen
 * und das echte Außen-Snap-on-Verschlusssystem (M07, M08, M19, M20, M22–M27).
 *
 * Prüft:
 *  1. Alle 12 Grundformen starten fehlerfrei, halten sämtliche Konstruktions-Invarianten
 *     (INV-01..INV-20), exportieren SVG/Druck-HTML/PDF und überleben JSON-Roundtrips.
 *  2. Reale Schnittteil-Geometrie je Bauform:
 *     - `round`: Kreisböden (Polygon) + abgewickelter Mantel (width = π·d/2)
 *     - `triangle`: Dreiecks-Stirnwände + Prismen-Mantel (Pythagoras-Schenkel)
 *     - `box-pouch`: Eingenähter Faltenstreifen vs. abgenähte Eckquadrat-Cutouts
 *     - `cosmetic`: D-Form-Kontur + Rundungsstreifen
 *     - `flap-snap`: Gerade / runde / spitze Überschlagklappe + Klappenbeleg
 *     - `fold-multi`: Innen-Fachblätter + Ziehharmonika-Bundband mit Querfalzen
 *     - `compartment`: Verstärkte Innen-Trennwände + Querlinien im Bodenstreifen
 *     - `kontrast`-Option erzeugt echten separaten Zuschnittplan (`c.fabricPlans.contrast`)
 *  3. Benutzerdefinierte Maßänderungen (Breite, Höhe, Tiefe/Bund, Durchmesser, Eckenradius)
 *     wirken echt auf Flächen, Schnittteile, Materialbedarf, geschlossenes Fertigmaß und Validierung.
 *  4. Echte Snap-on-Außenkanten-Befestigung:
 *     - Verschlüsse (M07, M08, M19, M20, M22, M23, M24, M25, M26) liegen AUßERHALB der
 *       Innenfläche (`INV-20`), verbrauchen keinen Innenzeilen-Platz und kein Bund-Volumen.
 *     - Kompatibilitätsprüfung (`V-G-35`), Kantenüberlauf (`V-G-36`), Anker-Kollision (`V-G-37`)
 *       samt automatischer Reparatur (`applyFix`).
 *     - Store-Integration (`setBaseForm`, `setBaseDim`, `setBaseOption`, `addModuleOnAnchor`,
 *       `snapToAnchor`, Undo/Redo).
 */
import { describe, expect, it } from 'vitest';
import { construct, type Project } from '../core/construction';
import { buildPrintHtml, toSvg, type PrintStrings } from '../core/export';
import { applyFix } from '../core/fixes';
import {
  BASE_FORMS,
  FORM_IDS,
  FORMS,
  PRODUCT_FORMS_ALL,
  anchorsFor,
  defaultAnchorId,
  defaultDimsFor,
  designView,
  flapHeight,
  normalizeBase,
} from '../core/forms';
import { checkConstructionInvariants } from '../core/invariants';
import { MODULES, moduleDef } from '../core/modules';
import { buildPdf } from '../core/pdf';
import { compatibleAnchorsForModule, optimizeLayout, resolveAnchorDropTarget, snapModuleToAnchor, suggestRepairMove } from '../core/placement';
import { addRow, blankProject, buildTemplate, duplicateInstance, fromFile, makeInstance, moveToSide, removeRow, toFile, validateProject } from '../core/project';
import type { BaseFormId, ModuleTypeId } from '../core/types';
import { t } from '../i18n/de';
import { useStore } from '../state/store';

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
};

function makeFormProject(form: BaseFormId): Project {
  const base = blankProject(`Test-${form}`);
  return { ...base, base: defaultDimsFor(form) };
}

describe('24 Formen — Konstruktion, Schnittteile, Invarianten & Export', () => {
  it('enthält 12 Bauformen und 12 Produktformen mit eindeutigen IDs und deutschen Texten', () => {
    expect(FORMS).toHaveLength(24);
    expect(BASE_FORMS).toHaveLength(12);
    expect(PRODUCT_FORMS_ALL).toHaveLength(12);
    expect(new Set(FORM_IDS).size).toBe(24);
    for (const f of FORMS) {
      expect(t(f.nameKey)).not.toBe(f.nameKey);
      expect(t(f.descKey)).not.toBe(f.descKey);
    }
  });

  it.each(FORM_IDS)('Form "%s" startet fehlerfrei, erfüllt alle 20 Invarianten und exportiert SVG/HTML/PDF', async (formId) => {
    const p = makeFormProject(formId);
    const val = validateProject(p);
    expect(val.ok, `Zod/Schema-Validierung für ${formId}: ${!val.ok ? JSON.stringify(val.issues) : ''}`).toBe(true);

    const c = construct(p);
    expect(c.findings.filter((f) => f.severity === 'error'), `${formId} Fehler: ${JSON.stringify(c.findings)}`).toEqual([]);
    expect(checkConstructionInvariants(p, c), `Invarianten für ${formId}`).toEqual([]);
    expect(c.pieces.length).toBeGreaterThanOrEqual(2);
    expect(c.operations.length).toBeGreaterThanOrEqual(3);

    // JSON Round-Trip erhält exakt denselben Projekt-Hash
    const raw = JSON.parse(JSON.stringify(toFile(p)));
    const back = fromFile(raw);
    expect(back.ok).toBe(true);
    if (back.ok) {
      expect(construct(back.project).projectHash).toBe(c.projectHash);
    }

    // SVG + Druck-HTML + PDF laufen ohne Fehler durch
    const svg = toSvg(c);
    expect(svg).toContain('<svg');
    expect(svg).toContain('id="calibration"');
    const html = buildPrintHtml(c, p.name, PRINT_STRINGS, [], [], []);
    expect(html).toContain(`${c.book.w} × ${c.book.h} mm`);
    const pdf = await buildPdf(c, {
      title: p.name,
      subtitle: 'Schnittmuster & Anleitung',
      calibration: '50 mm Prüfmaß',
      calibrationHint: '100 % Maßstab drucken',
      materials: [],
      cutList: [],
      instructions: [],
      footer: 'Organizer Studio',
      piece: 'Teile',
    });
    expect(pdf.bytes.byteLength).toBeGreaterThan(800);
    expect(pdf.pages).toBeGreaterThanOrEqual(2);
  });

  it('bewahrt die Golden-Hashes der unveränderten Vorlagen und versioniert die korrigierte Strick-Geometrie', () => {
    // Die drei Projektvorlagen sind unverändert. Der Hash enthält aber
    // `PRACTICE.version`, und die ist mit den Produktformen auf 1.5.0
    // gestiegen (Produktkonstanten in `practice.ts`). Ein Hash-Wechsel ohne
    // Geometrieänderung ist genau dann korrekt, wenn sich die Zuschnittteile
    // und Module nicht bewegt haben — deshalb stehen hier beide Prüfungen:
    // fester Hash (Detektor für unbeabsichtigte Änderungen) und feste
    // Teilzahl/Maße (Beweis, dass nur die Version gestiegen ist).
    expect(construct(buildTemplate('schmuck')).projectHash).toBe('c164927b');
    expect(construct(buildTemplate('makeup')).projectHash).toBe('8c5a0706');
    // M04: Trägerhöhe 40 statt 26 mm. Die Strick-Vorlage wurde von 330 auf
    // 344 mm erhöht, damit die drei Zeilen ohne Überlappung passen (#61).
    // Der neue Hash ist damit eine beabsichtigte Geometriekorrektur.
    expect(construct(buildTemplate('strick')).projectHash).toBe('2da23ab1');

    const schmuck = construct(buildTemplate('schmuck'));
    expect(schmuck.design.bookW).toBe(512);
    expect(schmuck.design.bookH).toBe(200);
    // Die Zuschnittteile der unveränderten Vorlage — Beweis dafür, dass der
    // Hash-Wechsel allein aus `PRACTICE.version` folgt.
    expect(
      schmuck.pieces.map((x) => [x.id, x.w, x.h] as const).sort((a, b) => a[0].localeCompare(b[0])),
    ).toEqual([
      ['ketten-panel', 226, 90],
      ['ketten-tasche', 226, 47],
      ['lasche', 70, 110],
      ['ohrring-einlage', 106, 46],
      ['ohrring-leiste', 126, 66],
      ['panel-aussen', 532, 220],
      ['panel-futter', 532, 220],
      ['ring-band', 139, 62],
      ['ring-polster', 119, 14],
      ['rv-band', 170, 0],
      ['rv-beutel', 170, 66],
      ['rv-futter', 170, 66],
    ] as const);
  });

  it('Zylinder-Mäppchen (round) berechnet echten Mantelumfang π·d und kreisrunde Deckel-Polygone', () => {
    const base = normalizeBase({ ...defaultDimsFor('round'), depthMm: 80, heightMm: 210 });
    const d = designView(base);
    // Halber Mantelumfang = round(π * 80 / 2) = 126 mm
    expect(d.faceW).toBe(Math.round((Math.PI * 80) / 2));
    expect(d.closedW).toBe(210);
    expect(d.closedD).toBe(80);

    const p = { ...makeFormProject('round'), base };
    const c = construct(p);
    const cap = c.pieces.find((pc) => pc.id === 'boden-aussen')!;
    expect(cap).toBeDefined();
    expect(cap.count).toBe(2);
    expect(cap.poly?.length).toBeGreaterThanOrEqual(16);
    expect(cap.cutPoly?.length).toBeGreaterThanOrEqual(16);
    const nz = p.settings.seamAllowanceMm;
    expect(cap.w).toBeCloseTo(80 + 2 * nz, 0);
    expect(cap.h).toBeCloseTo(80 + 2 * nz, 0);
  });

  it('Dreiecks-Mäppchen (triangle) berechnet echte Pythagoras-Schenkellänge und Dreiecks-Stirnwände', () => {
    // Grundseite 60 mm (halbe Basis 30), Höhe 40 mm → Schenkel = sqrt(30² + 40²) = 50 mm
    const base = normalizeBase({ ...defaultDimsFor('triangle'), spineWidthMm: 60, depthMm: 40, heightMm: 200 });
    const d = designView(base);
    expect(d.faceW).toBe(50);
    expect(d.bookW).toBe(50 + 60 + 50);

    const p = { ...makeFormProject('triangle'), base };
    const c = construct(p);
    const cap = c.pieces.find((pc) => pc.id === 'deckel-aussen')!;
    expect(cap).toBeDefined();
    expect(cap.count).toBe(2);
    expect(cap.poly).toHaveLength(3);
    expect(cap.cutPoly?.length).toBeGreaterThanOrEqual(3);
  });

  it('Volumen-Etui (box-pouch) schaltet echt zwischen Faltenstreifen und abgenähten Bodenecken um', () => {
    const pStrip = makeFormProject('box-pouch');
    const cStrip = construct(pStrip);
    expect(cStrip.pieces.some((pc) => pc.id === 'faltenstreifen-aussen')).toBe(true);

    const pCorners: Project = {
      ...pStrip,
      base: normalizeBase({ ...pStrip.base, options: { ...pStrip.base.options, boden: 'ecken' } }),
    };
    const cCorners = construct(pCorners);
    expect(cCorners.pieces.some((pc) => pc.id === 'faltenstreifen-aussen')).toBe(false);
    const back = cCorners.pieces.find((pc) => pc.id === 'panel-aussen')!;
    // Mit abgenähten Ecken wächst das Hauptteil um die Faltentiefe und erhält reale Polygon-Eckaussparungen
    expect(back.netW).toBeGreaterThan(pStrip.base.widthMm);
    expect(back.cutPoly?.length).toBeGreaterThan(4);
    expect(checkConstructionInvariants(pCorners, cCorners)).toEqual([]);
  });

  it('Überschlag-Etui (flap-snap) ändert Schnittteil-Kontur bei gerader, runder und spitzer Klappe', () => {
    const shapes = (['gerade', 'rund', 'spitz'] as const).map((klappe) => {
      const base = normalizeBase({ ...defaultDimsFor('flap-snap'), options: { klappe } });
      const p: Project = { ...makeFormProject('flap-snap'), base };
      const c = construct(p);
      expect(checkConstructionInvariants(p, c)).toEqual([]);
      const back = c.pieces.find((pc) => pc.id === 'panel-aussen')!;
      return { klappe, polyLen: back.poly?.length ?? 4, h: back.h };
    });
    expect(shapes[0]!.polyLen).toBe(4); // gerade = Rechteck
    expect(shapes[1]!.polyLen).toBeGreaterThan(8); // rund = Bogenpolygon
    expect(shapes[2]!.polyLen).toBe(5); // spitz = Fünfeck-Kuvertklappe
  });

  it('Mehrfach-Klappmäppchen (fold-multi) und Mehrkammer-Etui (compartment) skalieren Innenteile mit Anzahl', () => {
    const fm1 = construct({
      ...makeFormProject('fold-multi'),
      base: normalizeBase({ ...defaultDimsFor('fold-multi'), options: { faecher: 1 } }),
    });
    const fm3 = construct({
      ...makeFormProject('fold-multi'),
      base: normalizeBase({ ...defaultDimsFor('fold-multi'), options: { faecher: 3 } }),
    });
    const leaf1 = fm1.pieces.find((pc) => pc.id === 'fachblatt-aussen')!;
    const leaf3 = fm3.pieces.find((pc) => pc.id === 'fachblatt-aussen')!;
    expect(leaf1.count).toBe(1);
    expect(leaf3.count).toBe(3);
    const band3 = fm3.pieces.find((pc) => pc.id === 'faltband')!;
    expect((band3.crossLines ?? []).length).toBeGreaterThan((fm1.pieces.find((pc) => pc.id === 'faltband')!.crossLines ?? []).length);

    const comp0 = construct({
      ...makeFormProject('compartment'),
      base: normalizeBase({ ...defaultDimsFor('compartment'), options: { trenner: 0 } }),
    });
    const comp3 = construct({
      ...makeFormProject('compartment'),
      base: normalizeBase({ ...defaultDimsFor('compartment'), options: { trenner: 3 } }),
    });
    expect(comp0.pieces.find((pc) => pc.id === 'trenner')).toBeUndefined();
    expect(comp3.pieces.find((pc) => pc.id === 'trenner')?.count).toBe(3);
  });

  it('Kontraststoff-Option erzeugt eigene Schnittteile auf Material "contrast" und separaten Zuschnittplan', () => {
    const base = normalizeBase({ ...defaultDimsFor('cosmetic'), options: { kontrast: true } });
    const p: Project = { ...makeFormProject('cosmetic'), base };
    const c = construct(p);
    expect(checkConstructionInvariants(p, c)).toEqual([]);
    expect(c.pieces.some((pc) => pc.material === 'contrast')).toBe(true);
    expect(c.fabricPlans?.contrast?.pieces.length).toBeGreaterThan(0);
    expect(c.materials.some((m) => m.kind === 'contrast')).toBe(true);
  });
});

describe('Benutzerdefinierte Maßänderungen — echte Durchwirkung auf Geometrie & Material', () => {
  it('ändert Breite, Höhe und Tiefe einer Grundform mit unmittelbarer Wirkung auf Schnittteile und Stofffläche', () => {
    const small: Project = {
      ...makeFormProject('box-pouch'),
      base: normalizeBase({ ...defaultDimsFor('box-pouch'), widthMm: 160, heightMm: 100, spineWidthMm: 36 }),
    };
    const large: Project = {
      ...makeFormProject('box-pouch'),
      base: normalizeBase({ ...defaultDimsFor('box-pouch'), widthMm: 280, heightMm: 180, spineWidthMm: 70 }),
    };
    const cSmall = construct(small);
    const cLarge = construct(large);

    expect(cLarge.design.closedW).toBe(280);
    expect(cLarge.design.closedH).toBe(180 + 70);
    expect(cLarge.design.closedD).toBe(70);
    expect(cLarge.metrics.fabricAreaM2).toBeGreaterThan(cSmall.metrics.fabricAreaM2);
    const stripSmall = cSmall.pieces.find((pc) => pc.id === 'faltenstreifen-aussen')!;
    const stripLarge = cLarge.pieces.find((pc) => pc.id === 'faltenstreifen-aussen')!;
    expect(stripLarge.w).toBeGreaterThan(stripSmall.w);
    expect(stripLarge.h).toBeGreaterThan(stripSmall.h);
  });

  it('erkennt unzulässige Kammerteilung (V-G-34) und Bodenecken-Überlauf (V-G-33) und repariert per Fix', () => {
    // Zu viele Trenner auf schmaler Mehrkammer-Breite -> V-G-34
    const narrowComp: Project = {
      ...makeFormProject('compartment'),
      base: normalizeBase({ ...defaultDimsFor('compartment'), widthMm: 140, options: { trenner: 5 } }),
    };
    const cNarrow = construct(narrowComp);
    const f34 = cNarrow.findings.find((f) => f.ruleId === 'V-G-34');
    expect(f34).toBeDefined();
    expect(f34?.fix).toBeDefined();
    const fixedComp = applyFix(narrowComp, f34!.fix!);
    expect(construct(fixedComp).findings.some((f) => f.ruleId === 'V-G-34')).toBe(false);

    // Zu tiefe Bodenecken bei niedriger Höhe -> V-G-33
    const deepCorners: Project = {
      ...makeFormProject('box-pouch'),
      base: normalizeBase({
        ...defaultDimsFor('box-pouch'),
        widthMm: 140,
        heightMm: 80,
        spineWidthMm: 80,
        options: { boden: 'ecken' },
      }),
    };
    const cDeep = construct(deepCorners);
    const f33 = cDeep.findings.find((f) => f.ruleId === 'V-G-33');
    expect(f33).toBeDefined();
    expect(f33?.fix).toBeDefined();
    const fixedCorners = applyFix(deepCorners, f33!.fix!);
    expect(construct(fixedCorners).findings.some((f) => f.ruleId === 'V-G-33')).toBe(false);
  });
});

describe('Echtes Snap-on-Außenverschluss-System (keine Platzierung im Innenfutter)', () => {
  const EXTERIOR_CLOSURE_IDS: readonly ModuleTypeId[] = [
    'M07',
    'M08',
    'M19',
    'M20',
    'M22',
    'M23',
    'M24',
    'M25',
    'M26',
  ];

  it('positioniert alle Kanten-Verschlussmodule echt AUßERHALB der Innenfläche (INV-20) ohne Innenplatz-Verbrauch', () => {
    for (const tid of EXTERIOR_CLOSURE_IDS) {
      const def = moduleDef(tid);
      expect(def.exterior).toBe(true);
      const form: BaseFormId = def.closureRole === 'zip-pull' ? 'rect-zip' : 'book';
      const base = defaultDimsFor(form);
      const anchors = anchorsFor(base);
      const aid = defaultAnchorId(form, def.closureRole, anchors)!;
      expect(aid, `Standardanker für ${tid} auf ${form}`).toBeTruthy();

      const inst = { ...makeInstance(tid, 'r1'), anchorId: aid };
      const p: Project = { ...makeFormProject(form), base, modules: [inst] };
      const c = construct(p);

      expect(c.findings.filter((f) => f.severity === 'error'), `${tid} auf ${form}`).toEqual([]);
      expect(checkConstructionInvariants(p, c), `INV-20 für ${tid}`).toEqual([]);

      const pm = c.modules[0]!;
      expect(pm.exterior).toBe(true);
      expect(pm.anchorId).toBe(aid);
      expect(pm.seamZone).toBeDefined();

      // Kantenmontierte Außenmodule liegen außerhalb des Innenrechtecks [0..bookW]×[0..bookH]
      expect(
        pm.rect.x + pm.rect.w <= 0.01 ||
          pm.rect.x >= c.book.w - 0.01 ||
          pm.rect.y + pm.rect.h <= 0.01 ||
          pm.rect.y >= c.book.h - 0.01,
        `${tid} ragt in Innenraum: ${JSON.stringify(pm.rect)} vs book ${JSON.stringify(c.book)}`,
      ).toBe(true);

      // Verbraucht keinen Platz in der Innenzeile r1!
      expect(c.rows[0]!.usedLeft).toBe(0);
      expect(c.rows[0]!.usedRight).toBe(0);
    }
  });

  it('Überschlag-Etui (flap-snap) montiert Druckknopf/Magnet/Steckschloss auf der äußeren Klappenspitze', () => {
    const base = defaultDimsFor('flap-snap');
    const anchors = anchorsFor(base);
    const aid = defaultAnchorId('flap-snap', 'magnet', anchors)!;
    expect(aid).toBe('flap-tip:center');

    const inst = { ...makeInstance('M23', 'r1'), anchorId: aid, side: 'right' as const };
    const p: Project = { ...makeFormProject('flap-snap'), base, modules: [inst] };
    const c = construct(p);
    expect(c.findings.filter((f) => f.severity === 'error')).toEqual([]);
    expect(checkConstructionInvariants(p, c)).toEqual([]);
    const pm = c.modules[0]!;
    expect(pm.anchorEdge).toBe('surface');
    expect(pm.rect.y).toBeLessThanOrEqual(flapHeight(c.design.faceW, c.design.faceH));
  });

  it('meldet V-G-35 bei inkompatiblem Verschluss/Anker und repariert per Fix (Umsetzen oder Entfernen)', () => {
    // 1) Buch-Etui hat keinen Haupt-RV -> RV-Zuglasche M26 ist mit Form inkompatibel -> Fix entfernt Modul
    const pBookZipPull: Project = {
      ...makeFormProject('book'),
      modules: [makeInstance('M26', 'r1')],
    };
    const c1 = construct(pBookZipPull);
    const f1 = c1.findings.find((f) => f.ruleId === 'V-G-35');
    expect(f1).toBeDefined();
    expect(f1?.fix?.kind).toBe('removeModule');
    const fixed1 = applyFix(pBookZipPull, f1!.fix!);
    expect(construct(fixed1).findings.filter((f) => f.severity === 'error')).toEqual([]);

    // 2) Klettlasche M07 auf dem Tragegriff-Anker `top:back` des Buch-Etuis -> Fix setzt auf `fore-right:center` um
    const pWrongAnchor: Project = {
      ...makeFormProject('book'),
      modules: [{ ...makeInstance('M07', 'r1'), anchorId: 'top:back' }],
    };
    const c2 = construct(pWrongAnchor);
    const f2 = c2.findings.find((f) => f.ruleId === 'V-G-35');
    expect(f2).toBeDefined();
    expect(f2?.fix?.kind).toBe('setAnchor');
    const fixed2 = applyFix(pWrongAnchor, f2!.fix!);
    expect(construct(fixed2).findings.filter((f) => f.severity === 'error')).toEqual([]);
    expect(fixed2.modules[0]!.anchorId).toBe('fore-right:center');
  });

  it('löst Anker-Dropziele (resolveAnchorDropTarget) und Snap-Umsetzen (snapModuleToAnchor) präzise auf', () => {
    const p = makeFormProject('book');
    const compat = compatibleAnchorsForModule(p, 'M22');
    expect(compat.length).toBeGreaterThanOrEqual(4);

    // Nahe der rechten Außenkante oben -> fore-right:upper
    const drop = resolveAnchorDropTarget(p, 'M22', cBookRight(p) + 15, 40);
    expect(drop).not.toBeNull();
    expect(drop!.compatible).toBe(true);
    expect(drop!.anchor.id).toBe('fore-right:upper');

    const withMod: Project = { ...p, modules: [{ ...makeInstance('M22', 'r1'), anchorId: 'fore-right:center', side: 'right' }] };
    const snapped = snapModuleToAnchor(withMod, withMod.modules[0]!.id, 'fore-left:lower');
    expect(snapped.modules[0]!.anchorId).toBe('fore-left:lower');
    expect(snapped.modules[0]!.side).toBe('left');
  });

  it('Store unterstützt Formwechsel, Maßänderung, Snap-on-Montage und vollständiges Undo/Redo', () => {
    const s = useStore.getState();
    s.newProject({ force: true });
    const startHash = useStore.getState().construction.projectHash;

    useStore.getState().setBaseForm('cosmetic');
    expect(useStore.getState().project.base.form).toBe('cosmetic');

    useStore.getState().setBaseDim('widthMm', 210);
    expect(useStore.getState().project.base.widthMm).toBe(210);

    useStore.getState().setBaseOption('kontrast', true);
    expect(useStore.getState().project.base.options?.kontrast).toBe(true);

    const addedId = useStore.getState().addModuleOnAnchor('M26', 'zip-pull:right');
    expect(addedId).not.toBeNull();
    const pm = useStore.getState().construction.modules.find((m) => m.instanceId === addedId);
    expect(pm?.exterior).toBe(true);
    expect(pm?.anchorId).toBe('zip-pull:right');

    const movedOk = useStore.getState().snapToAnchor(addedId!, 'zip-pull:left');
    expect(movedOk).toBe(true);
    expect(useStore.getState().project.modules.find((m) => m.id === addedId)?.anchorId).toBe('zip-pull:left');

    // 5× Undo stellt den Ausgangszustand exakt wieder her
    for (let i = 0; i < 5; i += 1) useStore.getState().undo();
    expect(useStore.getState().construction.projectHash).toBe(startHash);
  });

  it('alle 24 Formen × kompatible Außen-Module × kompatible Anker sind fehler- und invariantenfrei', () => {
    const extMods = MODULES.filter((m) => m.exterior);
    let checked = 0;
    for (const fid of FORM_IDS) {
      const base = defaultDimsFor(fid);
      const anchors = anchorsFor(base);
      for (const mod of extMods) {
        const compat = anchors.filter((a) => mod.closureRole && a.roles.includes(mod.closureRole));
        for (const a of compat) {
          checked += 1;
          const p0 = makeFormProject(fid);
          const inst = { ...makeInstance(mod.id, p0.rows[0]!.id), anchorId: a.id, side: 'right' as const };
          const p: Project = { ...p0, base, modules: [inst] };
          const c = construct(p);
          const errs = c.findings.filter((f) => f.severity === 'error');
          expect(errs, `${fid} + ${mod.id} @ ${a.id}: ${errs.map((e) => e.ruleId).join(',')}`).toEqual([]);
          expect(checkConstructionInvariants(p, c), `${fid} + ${mod.id} @ ${a.id}`).toEqual([]);
        }
      }
    }
    expect(checked).toBeGreaterThanOrEqual(130);
  });

  it('meldet V-G-37 bei mehreren Bauteilen am selben Anker und repariert per Fix auf freien Anker', () => {
    const p0 = makeFormProject('book');
    const m1 = { ...makeInstance('M22', p0.rows[0]!.id), anchorId: 'fore-right:center', side: 'right' as const };
    const m2 = { ...makeInstance('M22', p0.rows[0]!.id), anchorId: 'fore-right:center', side: 'right' as const };
    const stacked: Project = { ...p0, modules: [m1, m2] };
    const c = construct(stacked);
    const f37 = c.findings.find((f) => f.ruleId === 'V-G-37');
    expect(f37).toBeDefined();
    expect(f37?.fix?.kind).toBe('setAnchor');
    const fixed = applyFix(stacked, f37!.fix!);
    expect(fixed.modules[0]!.anchorId).not.toBe(fixed.modules[1]!.anchorId);
    expect(construct(fixed).findings.some((f) => f.ruleId === 'V-G-37')).toBe(false);
  });

  it('schützt Außen-Module beim Zeilen-Löschen, Layout-Optimierer, Seitenwechsel und Duplizieren', () => {
    let p = addRow(makeFormProject('book'));
    const r1 = p.rows[0]!.id;
    const r2 = p.rows[1]!.id;
    const interior = { ...makeInstance('M01', r1), side: 'left' as const };
    const closure = { ...makeInstance('M22', r1), anchorId: 'fore-right:center', side: 'right' as const };
    p = { ...p, modules: [interior, closure] };

    // 1) suggestRepairMove & optimizeLayout fassen Außen-Verschlüsse niemals an
    expect(suggestRepairMove(p, closure.id)).toBeNull();
    const opt = optimizeLayout(p);
    expect(opt.project.modules.find((m) => m.id === closure.id)?.anchorId).toBe('fore-right:center');

    // 2) moveToSide spiegelt den Außenkanten-Anker von fore-right:center auf fore-left:center
    const movedLeft = moveToSide(p, closure.id, 'left');
    expect(movedLeft.modules.find((m) => m.id === closure.id)?.anchorId).toBe('fore-left:center');
    expect(construct(movedLeft).modules.find((m) => m.instanceId === closure.id)?.rect.x).toBeLessThan(0);

    // 3) duplicateInstance wählt automatisch einen freien kompatiblen Anker statt V-G-37 zu erzeugen
    const duped = duplicateInstance(p, closure.id);
    const closures = duped.modules.filter((m) => m.typeId === 'M22');
    expect(closures).toHaveLength(2);
    expect(closures[0]!.anchorId).not.toBe(closures[1]!.anchorId);
    expect(construct(duped).findings.some((f) => f.ruleId === 'V-G-37')).toBe(false);

    // 4) removeRow löscht Innen-Module der gelöschten Zeile, behält aber Außen-Verschlüsse bei!
    const afterRowDel = removeRow(p, r1);
    expect(afterRowDel.rows).toHaveLength(1);
    expect(afterRowDel.modules.some((m) => m.id === interior.id)).toBe(false);
    const keptClosure = afterRowDel.modules.find((m) => m.id === closure.id);
    expect(keptClosure).toBeDefined();
    expect(keptClosure?.rowId).toBe(r2);
    expect(keptClosure?.anchorId).toBe('fore-right:center');
  });
});

function cBookRight(p: Project): number {
  return designView(normalizeBase(p.base)).bookW;
}
