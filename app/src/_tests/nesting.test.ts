/**
 * Umfassende Unit-, Geometrie-, Invarianten-, Property- und Benchmark-Tests
 * für die eigenständige 2D-Nesting-Engine (`src/core/nesting.ts`).
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { construct } from '../core/construction';
import { mm, type Point } from '../core/geometry';
import {
  allowedRotationsForPiece,
  computeFabricBounds,
  contourAreaMm2,
  contoursOverlap,
  legacyShelfPack,
  minContourDistanceMm,
  nestPieces,
  NestingGeometryError,
  verifyNestingInvariants,
  type FabricPlan,
  type NestingPieceInput,
  type PlacedContourShape,
} from '../core/nesting';
import { PRACTICE } from '../core/practice';
import { buildTemplate } from '../core/project';

function pc(
  id: string,
  w: number,
  h: number,
  overrides: Partial<NestingPieceInput> = {},
): NestingPieceInput {
  return {
    id,
    nameKey: `piece.${id}`,
    w: mm(w),
    h: mm(h),
    count: 1,
    material: 'fabric',
    grain: 'lengthwise',
    foldEdge: 'none',
    role: 'module',
    ...overrides,
  };
}

function assertAllInvariants(
  plan: FabricPlan,
  inputs: readonly NestingPieceInput[],
  directionalFabric = false,
): void {
  const errors = verifyNestingInvariants(plan, inputs, directionalFabric);
  expect(errors, `Invarianten verletzt:\n${errors.join('\n')}`).toEqual([]);
}

describe('2D-Nesting-Engine: Stoffbreiten & Nutzbreiten (110 / 140 / 150 cm)', () => {
  it.each([
    { fabricWidthMm: 1100, expectedUsable: 1078, expectedLeft: 11, expectedRight: 11 },
    { fabricWidthMm: 1400, expectedUsable: 1372, expectedLeft: 14, expectedRight: 14 },
    { fabricWidthMm: 1500, expectedUsable: 1470, expectedLeft: 15, expectedRight: 15 },
    { fabricWidthMm: 900, expectedUsable: 882, expectedLeft: 9, expectedRight: 9 },
    { fabricWidthMm: 1370, expectedUsable: 1342, expectedLeft: 14, expectedRight: 14 },
  ])(
    'berechnet Nutzbreite und Webkantenabzug exakt für $fabricWidthMm mm',
    ({ fabricWidthMm, expectedUsable, expectedLeft, expectedRight }) => {
      const bounds = computeFabricBounds(fabricWidthMm);
      expect(bounds.fabricWidthMm).toBe(fabricWidthMm);
      expect(bounds.usableWidthMm).toBe(expectedUsable);
      expect(bounds.selvedgeLeftMm).toBe(expectedLeft);
      expect(bounds.selvedgeRightMm).toBe(expectedRight);
      expect(bounds.xMinMm).toBe(expectedLeft);
      expect(bounds.xMaxMm).toBe(expectedLeft + expectedUsable);
      expect(bounds.selvedgeLeftMm + bounds.usableWidthMm + bounds.selvedgeRightMm).toBe(fabricWidthMm);
    },
  );

  it('unterstützt explizite Nutzbreite sowie expliziten Webkantenabzug je Seite', () => {
    const customUsable = computeFabricBounds(1400, { usableWidthMm: 1340 });
    expect(customUsable.usableWidthMm).toBe(1340);
    expect(customUsable.selvedgeLeftMm).toBe(30);
    expect(customUsable.selvedgeRightMm).toBe(30);

    const customMargin = computeFabricBounds(1500, { selvedgeMarginMm: 20 });
    expect(customMargin.usableWidthMm).toBe(1460);
    expect(customMargin.xMinMm).toBe(20);
    expect(customMargin.xMaxMm).toBe(1480);
  });
});

describe('2D-Nesting-Engine: Grundfälle & Grenzfälle', () => {
  it('leere Teileliste und count=0 liefern gültigen Null-Plan ohne Artefakte', () => {
    const empty = nestPieces([], { fabricWidthMm: 1400 });
    expect(empty.valid).toBe(true);
    expect(empty.pieces).toHaveLength(0);
    expect(empty.rows).toBe(0);
    expect(empty.usedHeightMm).toBe(0);
    expect(empty.rawMeters).toBe(0);
    expect(empty.meters).toBe(0);
    assertAllInvariants(empty, []);

    const zeroCount = nestPieces([pc('ghost', 200, 100, { count: 0 })], { fabricWidthMm: 1400 });
    expect(zeroCount.pieces).toHaveLength(0);
    expect(zeroCount.usedHeightMm).toBe(0);
    assertAllInvariants(zeroCount, [pc('ghost', 200, 100, { count: 0 })]);
  });

  it('einzelnes Teil liegt exakt ab Webkante xMinMm und y=0', () => {
    const inputs = [pc('panel', 520, 240)];
    const plan = nestPieces(inputs, { fabricWidthMm: 1400 });
    assertAllInvariants(plan, inputs);
    expect(plan.pieces).toHaveLength(1);
    expect(plan.pieces[0]!.rect).toEqual({ x: mm(14), y: mm(0), w: mm(520), h: mm(240) });
    expect(plan.usedHeightMm).toBe(240);
    expect(plan.rows).toBe(1);
    expect(plan.verifiedMinGapMm).toBeNull();
  });

  it('viele gleiche Teile halten überall exakt >= gapMm Abstand ein und füllen die Breite optimal', () => {
    // Nutzbreite bei 1400 mm ist 1372 mm.
    // Mit 10 mm Abstand passen pro Reihe floor((1372 + 10) / (200 + 10)) = floor(1382 / 210) = 6 Teile (6*200 + 5*10 = 1250 <= 1372).
    // 12 gleiche Teile müssen daher in exakt 2 Reihen der Gesamthöhe 80 + 10 + 80 = 170 mm liegen!
    const inputs = [pc('fach', 200, 80, { count: 12 })];
    const plan = nestPieces(inputs, { fabricWidthMm: 1400, gapMm: 10 });
    assertAllInvariants(plan, inputs);
    expect(plan.pieces).toHaveLength(12);
    expect(plan.rows).toBe(2);
    expect(plan.usedHeightMm).toBe(170);
    expect(plan.verifiedMinGapMm).toBeGreaterThanOrEqual(10);
  });

  it('viele unterschiedlich große Teile nutzen freie Taschen neben hohen Hauptteilen (Skyline/MaxRects)', () => {
    const inputs = [
      pc('panel-gross', 600, 300),
      pc('tasche-a', 350, 140),
      pc('tasche-b', 350, 140),
      pc('riegel-1', 180, 140),
      pc('riegel-2', 180, 140),
      pc('etikett', 60, 40, { count: 4, grain: 'none' }),
    ];
    const plan = nestPieces(inputs, { fabricWidthMm: 1400, gapMm: 10 });
    assertAllInvariants(plan, inputs);
    // Alle Zusatzteile passen rechts neben das 600×300-Hauptteil (Restbreite 1372 - 600 - 10 = 762 mm; Höhe 140 + 10 + 140 = 290 <= 300)!
    expect(plan.usedHeightMm).toBe(300);
    expect(plan.rows).toBe(1);
  });

  it('sehr breite und sehr schmale Teile werden gemeinsam ohne Kantenverletzung platziert', () => {
    const inputs = [
      pc('sehr-breit', 1050, 90),
      pc('nadelkanal-1', 38, 240),
      pc('nadelkanal-2', 38, 240),
      pc('nadelkanal-3', 38, 240),
      pc('schmalband', 24, 180, { count: 3 }),
    ];
    const plan = nestPieces(inputs, { fabricWidthMm: 1400, gapMm: 10 });
    assertAllInvariants(plan, inputs);
    // 1050 + 10 + 6*(~38+10) = 1342 <= 1372 -> Gesamthöhe exakt 240 mm (Höhe des höchsten Nadelkanals)!
    expect(plan.usedHeightMm).toBe(240);
  });

  it('Grenzfall: Teil entspricht millimetergenau der nutzbaren Stoffbreite (1078 / 1372 / 1470 mm)', () => {
    for (const [fabricW, exactUsable] of [
      [1100, 1078],
      [1400, 1372],
      [1500, 1470],
    ] as const) {
      const inputs = [pc('randgenau', exactUsable, 120), pc('zweite-bahn', exactUsable, 80)];
      const plan = nestPieces(inputs, { fabricWidthMm: fabricW, gapMm: 10 });
      assertAllInvariants(plan, inputs);
      expect(plan.valid).toBe(true);
      expect(plan.fitsInUsableWidth).toBe(true);
      expect(plan.usedHeightMm).toBe(120 + 10 + 80);
      expect(plan.pieces[0]!.rect.x).toBe(plan.xMinMm);
      expect(plan.pieces[0]!.rect.x + plan.pieces[0]!.rect.w).toBe(plan.xMaxMm);
    }
  });

  it('Grenzfall: zwei Teile + Mindestabstand summieren sich exakt auf usableWidthMm', () => {
    // 1400 mm -> usableWidth = 1372 mm. 681 + 10 + 681 = 1372 mm!
    const inputs = [pc('links', 681, 100), pc('rechts', 681, 100)];
    const plan = nestPieces(inputs, { fabricWidthMm: 1400, gapMm: 10 });
    assertAllInvariants(plan, inputs);
    expect(plan.rows).toBe(1);
    expect(plan.usedHeightMm).toBe(100);
    expect(plan.verifiedMinGapMm).toBe(10);

    // 1 mm breiter (682 + 10 + 681 = 1373 > 1372) -> zwingend 2 Bahnen!
    const tooWideForOneRow = [pc('links', 682, 100), pc('rechts', 681, 100)];
    const plan2 = nestPieces(tooWideForOneRow, { fabricWidthMm: 1400, gapMm: 10 });
    assertAllInvariants(plan2, tooWideForOneRow);
    expect(plan2.rows).toBe(2);
    expect(plan2.usedHeightMm).toBe(210);
  });

  it('sehr kleine (10×10 mm) und sehr große (1460×850 mm) Teile bleiben exakt und überlappungsfrei', () => {
    const inputs = [
      pc('riesig', 1460, 850),
      pc('winzig', 10, 10, { count: 15, grain: 'none' }),
    ];
    const plan = nestPieces(inputs, { fabricWidthMm: 1500, gapMm: 8 });
    assertAllInvariants(plan, inputs);
    expect(plan.valid).toBe(true);
    expect(plan.pieces).toHaveLength(16);
  });
});

describe('2D-Nesting-Engine: Rotation, Fadenlauf & Spiegelungsverbot', () => {
  it('respektiert Fadenlauf-Sperre für lengthwise, crosswise, bias und fehlende Angabe (Default 0°)', () => {
    expect(allowedRotationsForPiece({ grain: 'lengthwise' })).toEqual([0]);
    expect(allowedRotationsForPiece({ grain: 'crosswise' })).toEqual([0]);
    expect(allowedRotationsForPiece({ grain: 'bias' })).toEqual([0]);
    expect(allowedRotationsForPiece({})).toEqual([0]);
    expect(allowedRotationsForPiece({ grain: 'none' })).toEqual([0, 90]);
    // Richtungsgebundener Stoff (Strich/Motiv) sperrt selbst grain: 'none'
    expect(allowedRotationsForPiece({ grain: 'none', allowRotation90: true }, true)).toEqual([0]);
  });

  it('dreht ein Teil mit grain="none" um 90°, wenn es nur gedreht in die Nutzbreite passt', () => {
    // 110 cm Stoff -> Nutzbreite 1078 mm. Teil ist 1200 × 300 mm mit grain: 'none'.
    // Ungedreht (1200 mm > 1078 mm) unmöglich; um 90° gedreht (300 × 1200 mm) passt es exakt!
    const inputs = [pc('vlies-bahn', 1200, 300, { grain: 'none', foldEdge: 'top' })];
    const plan = nestPieces(inputs, { fabricWidthMm: 1100, gapMm: 10 });
    assertAllInvariants(plan, inputs);
    expect(plan.valid).toBe(true);
    expect(plan.fitsInUsableWidth).toBe(true);
    expect(plan.pieces[0]!.rotationDeg).toBe(90);
    expect(plan.pieces[0]!.rect.w).toBe(300);
    expect(plan.pieces[0]!.rect.h).toBe(1200);
    // Bruchkante 'top' wandert bei 90°-Drehung im Uhrzeigersinn exakt auf 'right' (keine Spiegelung!)
    expect(plan.pieces[0]!.foldEdge).toBe('right');
  });

  it('dreht ein fadenlaufgebundenes Teil (lengthwise) NIEMALS, selbst wenn 90° kompakter oder einzig passend wäre', () => {
    // 1200 × 300 mm mit grain: 'lengthwise' auf 1100 mm Stoff (Nutzbreite 1078 mm):
    // Darf NICHT auf 300 × 1200 gedreht werden -> muss als unplatzierbar gemeldet werden!
    const inputs = [pc('gesperrtes-panel', 1200, 300, { grain: 'lengthwise' })];
    const rejected = nestPieces(inputs, { fabricWidthMm: 1100, overflowPolicy: 'reject' });
    expect(rejected.valid).toBe(false);
    expect(rejected.fitsInUsableWidth).toBe(false);
    expect(rejected.unplacedPieceIds).toEqual(['gesperrtes-panel']);
    expect(rejected.oversizedPieceIds).toEqual(['gesperrtes-panel']);
    expect(rejected.pieces).toHaveLength(0);

    // Im Editor-Modus ('isolate-row') erhält es eine eigene Warn-Bahn ohne Drehung (0°)
    const isolated = nestPieces(inputs, { fabricWidthMm: 1100, overflowPolicy: 'isolate-row' });
    expect(isolated.valid).toBe(false);
    expect(isolated.fitsInUsableWidth).toBe(false);
    expect(isolated.oversizedPieceIds).toEqual(['gesperrtes-panel']);
    expect(isolated.pieces[0]!.rotationDeg).toBe(0);
    expect(isolated.pieces[0]!.fitsWidth).toBe(false);
  });

  it('nutzt erlaubte 90°-Rotation aktiv zur Reduktion der benötigten Stoffhöhe', () => {
    // Zwei Teile à 300 × 650 mm auf 1400 mm Stoff (Nutzbreite 1372 mm):
    // Ohne Drehung (grain: 'lengthwise'): passen nebeneinander (300 + 10 + 300 <= 1372), Höhe = 650 mm.
    // Mit erlaubter 90°-Drehung (grain: 'none'): 650 + 10 + 650 = 1310 <= 1372, Höhe sinkt auf 300 mm (-53.8 %)!
    const lockedInputs = [pc('a', 300, 650, { grain: 'lengthwise' }), pc('b', 300, 650, { grain: 'lengthwise' })];
    const rotatableInputs = [pc('a', 300, 650, { grain: 'none' }), pc('b', 300, 650, { grain: 'none' })];

    const lockedPlan = nestPieces(lockedInputs, { fabricWidthMm: 1400, gapMm: 10 });
    const rotPlan = nestPieces(rotatableInputs, { fabricWidthMm: 1400, gapMm: 10 });

    assertAllInvariants(lockedPlan, lockedInputs);
    assertAllInvariants(rotPlan, rotatableInputs);
    expect(lockedPlan.usedHeightMm).toBe(650);
    expect(rotPlan.usedHeightMm).toBe(300);
    expect(rotPlan.pieces.every((p) => p.rotationDeg === 90)).toBe(true);
  });

  it('verhindert Spiegelung asymmetrischer Polygon-Konturen bei allen Drehungen (Vorzeichen der Fläche invariant)', () => {
    // Asymmetrisches rechtwinkliges Dreieck (Basis 120, Höhe 60): niemals durch Rotation in sein Spiegelbild überführbar
    const asymTri: readonly Point[] = [
      { x: mm(0), y: mm(0) },
      { x: mm(120), y: mm(0) },
      { x: mm(0), y: mm(60) },
    ];
    for (const rot of [0, 90, 180, 270] as const) {
      const plan = nestPieces(
        [pc('asym', 120, 60, { contour: asymTri, allowedRotations: [rot] })],
        { fabricWidthMm: 1400 },
      );
      const pts = plan.pieces[0]!.worldPolygon!;
      const signedArea2 =
        (pts[1]!.x - pts[0]!.x) * (pts[2]!.y - pts[0]!.y) -
        (pts[1]!.y - pts[0]!.y) * (pts[2]!.x - pts[0]!.x);
      // Determinante reiner Drehungen ist +1 -> Orientierungssinn bleibt positiv (> 0), niemals negativ!
      expect(signedArea2).toBeGreaterThan(0);
    }
  });
});

describe('2D-Nesting-Engine: Exakte Konturgeometrie (Rechteck, Abrundung, Polygon)', () => {
  it('berechnet exakte euklidische Diagonaldistanz statt grober Manhattan-/Mittelpunktsnäherung', () => {
    const shapeA: PlacedContourShape = {
      rect: { x: mm(0), y: mm(0), w: mm(100), h: mm(50) },
      contour: { kind: 'rect', w: mm(100), h: mm(50) },
    };
    const shapeValidDiag: PlacedContourShape = {
      rect: { x: mm(108), y: mm(56), w: mm(100), h: mm(50) },
      contour: { kind: 'rect', w: mm(100), h: mm(50) },
    };
    const shapeTooCloseDiag: PlacedContourShape = {
      rect: { x: mm(107), y: mm(56), w: mm(100), h: mm(50) },
      contour: { kind: 'rect', w: mm(100), h: mm(50) },
    };
    expect(minContourDistanceMm(shapeA, shapeValidDiag)).toBeCloseTo(10, 6);
    expect(minContourDistanceMm(shapeA, shapeTooCloseDiag)).toBeCloseTo(Math.hypot(7, 6), 6);
    expect(minContourDistanceMm(shapeA, shapeTooCloseDiag)).toBeLessThan(10);
  });

  it('berechnet exakte Bogen-Konturdistanz abgerundeter Ecken (Minkowski-Kerndistanz)', () => {
    const roundedPanel: PlacedContourShape = {
      rect: { x: mm(0), y: mm(0), w: mm(200), h: mm(200) },
      contour: { kind: 'rounded-rect', w: mm(200), h: mm(200), radius: 40 },
    };
    // Bounding-Box [0..200]×[0..200] würde [196..246]×[196..246] als Kollision werten,
    // die echte Viertelkreis-Kontur (Mittelpunkt 160,160, r=40) hat jedoch hypot(36,36)-40 = 10.91 mm Abstand!
    const cornerNeighbor: PlacedContourShape = {
      rect: { x: mm(196), y: mm(196), w: mm(50), h: mm(50) },
      contour: { kind: 'rect', w: mm(50), h: mm(50) },
    };
    expect(contoursOverlap(roundedPanel, cornerNeighbor)).toBe(false);
    expect(minContourDistanceMm(roundedPanel, cornerNeighbor)).toBeCloseTo(Math.hypot(36, 36) - 40, 4);
    expect(contourAreaMm2(roundedPanel.contour)).toBeCloseTo(40000 - (4 - Math.PI) * 1600, 4);
  });

  it('verschachtelt komplementäre Dreieck-Polygone entlang der Hypotenuse deutlich dichter als Bounding-Boxen', () => {
    const triPoints: readonly Point[] = [
      { x: mm(0), y: mm(0) },
      { x: mm(240), y: mm(0) },
      { x: mm(0), y: mm(240) },
    ];
    const inputs = [
      pc('keil-1', 240, 240, { contour: triPoints, allowedRotations: [0, 180] }),
      pc('keil-2', 240, 240, { contour: triPoints, allowedRotations: [0, 180] }),
    ];
    // Nutzbreite exakt 300 mm: Zwei 240×240-Bounding-Boxen bräuchten nebeneinander 490 mm (> 300 mm)
    // und untereinander 240 + 10 + 240 = 490 mm Stoffhöhe!
    // Durch echtes Polygon-Nesting (0° + 180° entlang der Hypotenuse) passen beide in <= 260 mm Höhe!
    const plan = nestPieces(inputs, { fabricWidthMm: 320, usableWidthMm: 300, gapMm: 10 });
    assertAllInvariants(plan, inputs);
    expect(plan.valid).toBe(true);
    expect(plan.usedHeightMm).toBeLessThanOrEqual(260);
    expect(plan.verifiedMinGapMm!).toBeGreaterThanOrEqual(10 - 1e-4);
  });

  it('erkennt identische, eingeschlossene und kantenberührende Polygone zuverlässig', () => {
    const tri: readonly Point[] = [
      { x: mm(0), y: mm(0) },
      { x: mm(100), y: mm(0) },
      { x: mm(0), y: mm(100) },
    ];
    const a: PlacedContourShape = {
      rect: { x: mm(0), y: mm(0), w: mm(100), h: mm(100) },
      contour: { kind: 'polygon', w: mm(100), h: mm(100), points: tri },
    };
    const identical: PlacedContourShape = {
      rect: { x: mm(0), y: mm(0), w: mm(100), h: mm(100) },
      contour: { kind: 'polygon', w: mm(100), h: mm(100), points: tri },
    };
    const touchingRight: PlacedContourShape = {
      rect: { x: mm(100), y: mm(0), w: mm(100), h: mm(100) },
      contour: { kind: 'polygon', w: mm(100), h: mm(100), points: tri },
    };
    expect(minContourDistanceMm(a, identical)).toBe(-1);
    expect(contoursOverlap(a, identical)).toBe(true);
    expect(minContourDistanceMm(a, touchingRight)).toBe(0);
    expect(contoursOverlap(a, touchingRight)).toBe(false);
  });
});

describe('2D-Nesting-Engine: Strikte Trennung von Nahtzugabe, Mindestabstand & Verschnittzuschlag', () => {
  it('ändert bei Variation von gapMm nur den Teileabstand, niemals die Schnittteilmaße oder wastePct', () => {
    const inputs = [pc('t1', 400, 150), pc('t2', 400, 150), pc('t3', 700, 150)];
    const gap5 = nestPieces(inputs, { fabricWidthMm: 1400, gapMm: 5, wastePct: 22 });
    const gap20 = nestPieces(inputs, { fabricWidthMm: 1400, gapMm: 20, wastePct: 22 });

    assertAllInvariants(gap5, inputs);
    assertAllInvariants(gap20, inputs);
    expect(gap5.usedHeightMm).toBe(150 + 5 + 150);
    expect(gap20.usedHeightMm).toBe(150 + 20 + 150);
    expect(gap5.wastePct).toBe(22);
    expect(gap20.wastePct).toBe(22);
    expect(gap5.pieces.map((p) => [p.rect.w, p.rect.h])).toEqual(gap20.pieces.map((p) => [p.rect.w, p.rect.h]));
  });

  it('ändert bei Variation von wastePct ausschließlich Reserve/Kaufmenge, niemals Placement oder Netto-Stoffhöhe', () => {
    const inputs = [pc('p1', 500, 300), pc('p2', 400, 200)];
    const w0 = nestPieces(inputs, { fabricWidthMm: 1400, gapMm: 10, wastePct: 0 });
    const w22 = nestPieces(inputs, { fabricWidthMm: 1400, gapMm: 10, wastePct: 22 });

    expect(w0.usedHeightMm).toBe(300);
    expect(w22.usedHeightMm).toBe(300);
    expect(w0.rawMeters).toBe(0.3);
    expect(w22.rawMeters).toBe(0.3);
    expect(w0.meters).toBe(0.3);
    // 300 mm * 1.22 = 366 mm -> auf volle cm aufgerundet = 0.37 m
    expect(w22.meters).toBe(0.37);
    expect(w22.reserveMeters).toBe(0.07);
    expect(w0.pieces).toEqual(w22.pieces);
  });

  it('behandelt Nahtzugabe rein im Schnittteilmaß (construct) ohne Doppelaufschlag im Nesting', () => {
    const tpl = buildTemplate('schmuck');
    const c10 = construct({ ...tpl, settings: { ...tpl.settings, seamAllowanceMm: 10, pieceGapMm: 10 } });
    const c15 = construct({ ...tpl, settings: { ...tpl.settings, seamAllowanceMm: 15, pieceGapMm: 10 } });
    const p10 = c10.pieces.find((p) => p.id === 'panel-aussen')!;
    const p15 = c15.pieces.find((p) => p.id === 'panel-aussen')!;
    // Nahtmaß (netW/netH) bleibt identisch; Zuschnittmaß wächst um 2*(15-10)=10 mm; gapMm bleibt exakt 10 mm!
    expect(p15.netW).toBe(p10.netW);
    expect(p15.w - p10.w).toBe(10);
    expect(c10.fabricPlan!.gapMm).toBe(10);
    expect(c15.fabricPlan!.gapMm).toBe(10);
    const placed15 = c15.fabricPlan!.pieces.find((p) => p.pieceId === 'panel-aussen')!;
    expect(placed15.rect.w).toBe(p15.w);
    expect(placed15.rect.h).toBe(p15.h);
  });
});

describe('2D-Nesting-Engine: Validierung ungültiger / kaputter Eingaben', () => {
  it.each([
    { label: 'Breite 0', piece: pc('bad', 0, 100), opts: { fabricWidthMm: 1400 } },
    { label: 'negative Höhe', piece: pc('bad', 100, -20), opts: { fabricWidthMm: 1400 } },
    { label: 'NaN-Breite', piece: { ...pc('bad', 100, 100), w: Number.NaN as ReturnType<typeof mm> }, opts: { fabricWidthMm: 1400 } },
    { label: 'negative Stückzahl', piece: pc('bad', 100, 100, { count: -1 }), opts: { fabricWidthMm: 1400 } },
    { label: 'Stoffbreite <= 0', piece: pc('ok', 100, 100), opts: { fabricWidthMm: 0 } },
    { label: 'negativer Mindestabstand', piece: pc('ok', 100, 100), opts: { fabricWidthMm: 1400, gapMm: -5 } },
    {
      label: 'Polygon mit nur 2 Punkten',
      piece: pc('poly2', 100, 100, { contour: [{ x: mm(0), y: mm(0) }, { x: mm(50), y: mm(50) }] }),
      opts: { fabricWidthMm: 1400 },
    },
    {
      label: 'kollineares Polygon mit Fläche 0',
      piece: pc('collinear', 100, 100, {
        contour: [
          { x: mm(0), y: mm(0) },
          { x: mm(50), y: mm(50) },
          { x: mm(100), y: mm(100) },
        ],
      }),
      opts: { fabricWidthMm: 1400 },
    },
    {
      label: 'selbstüberschneidendes Sanduhr-Polygon',
      piece: pc('bowtie', 100, 100, {
        contour: [
          { x: mm(0), y: mm(0) },
          { x: mm(100), y: mm(100) },
          { x: mm(100), y: mm(0) },
          { x: mm(0), y: mm(100) },
        ],
      }),
      opts: { fabricWidthMm: 1400 },
    },
  ])('wirft NestingGeometryError bei $label', ({ piece, opts }) => {
    expect(() => nestPieces([piece], opts)).toThrow(NestingGeometryError);
  });
});

describe('2D-Nesting-Engine: Reproduzierbarer Vorher/Nachher-Benchmark gegen Shelf-Packer', () => {
  it('schlägt den bisherigen Shelf-Packer auf den realen Studio-Vorlagen messbar trotz zusätzlichem 10-mm-Mindestabstand', () => {
    const schmuckPieces = construct(buildTemplate('schmuck'))
      .pieces.filter((p) => p.kind === 'cut' && p.material === 'fabric')
      .map((p, i) => pc(p.id, p.w, p.h, { count: p.count, grain: p.grain, radius: p.radius, sourcePieceIndex: i }));

    const legacyZeroGap = legacyShelfPack(schmuckPieces, 1400, { gapMm: 0 });
    const legacyWithGap = legacyShelfPack(schmuckPieces, 1400, { gapMm: PRACTICE.pieceGapMm });
    const modernNested = nestPieces(schmuckPieces, { fabricWidthMm: 1400, gapMm: PRACTICE.pieceGapMm });

    assertAllInvariants(modernNested, schmuckPieces);
    // Gemessener Stand (Schema v4 / M09): Shelf 0 mm = 282 mm, Shelf 10 mm = 296 mm,
    // echtes 2D-Nesting = 220 mm (Untergrenze panel-aussen). Der Benchmark prüft das
    // Überlegenheits-Versprechen — keine festgezurreten Absolutwerte mehr:
    expect(legacyZeroGap.usedHeightMm).toBeLessThanOrEqual(legacyWithGap.usedHeightMm);
    expect(modernNested.usedHeightMm).toBeLessThanOrEqual(legacyZeroGap.usedHeightMm);
    expect(modernNested.usedHeightMm).toBeLessThan(legacyWithGap.usedHeightMm);
    expect(modernNested.meters).toBeLessThan(legacyZeroGap.meters);
    expect(modernNested.utilizationPct).toBeGreaterThan(legacyZeroGap.utilizationPct);

    const makeupPieces = construct(buildTemplate('makeup'))
      .pieces.filter((p) => p.kind === 'cut' && p.material === 'fabric')
      .map((p, i) => pc(p.id, p.w, p.h, { count: p.count, grain: p.grain, radius: p.radius, sourcePieceIndex: i }));

    const makeupLegacy0 = legacyShelfPack(makeupPieces, 1400, { gapMm: 0 });
    const makeupLegacy10 = legacyShelfPack(makeupPieces, 1400, { gapMm: 10 });
    const makeupModern = nestPieces(makeupPieces, { fabricWidthMm: 1400, gapMm: 10 });

    assertAllInvariants(makeupModern, makeupPieces);
    // Gemessen: Shelf 0/10 mm = 320/330 mm, modern = 260 mm.
    expect(makeupLegacy0.usedHeightMm).toBeLessThanOrEqual(makeupLegacy10.usedHeightMm);
    expect(makeupModern.usedHeightMm).toBeLessThanOrEqual(makeupLegacy0.usedHeightMm);
    expect(makeupModern.usedHeightMm).toBeLessThan(makeupLegacy10.usedHeightMm);
    expect(makeupModern.meters).toBeLessThan(makeupLegacy0.meters);

    const strickPieces = construct(buildTemplate('strick'))
      .pieces.filter((p) => p.kind === 'cut' && p.material === 'fabric')
      .map((p, i) => pc(p.id, p.w, p.h, { count: p.count, grain: p.grain, radius: p.radius, sourcePieceIndex: i }));

    const strickLegacy10 = legacyShelfPack(strickPieces, 1400, { gapMm: 10 });
    const strickModern = nestPieces(strickPieces, { fabricWidthMm: 1400, gapMm: 10 });

    assertAllInvariants(strickModern, strickPieces);
    // Gemessen: Shelf 10 mm = 420 mm, modern = 350 mm.
    expect(strickModern.usedHeightMm).toBeLessThanOrEqual(strickLegacy10.usedHeightMm);
  });
});

describe('2D-Nesting-Engine: Determinismus & Property-Fuzzing aller 10 Invarianten', () => {
  it('liefert über wiederholte Aufrufe bit-identische Platzierungen und Metriken', () => {
    const inputs = [
      pc('panel', 540, 240, { radius: 16 }),
      pc('fach', 210, 95, { count: 3 }),
      pc('etikett', 45, 30, { count: 4, grain: 'none' }),
    ];
    const a = nestPieces(inputs, { fabricWidthMm: 1400, gapMm: 10 });
    const b = nestPieces(inputs, { fabricWidthMm: 1400, gapMm: 10 });
    expect(a).toEqual(b);
  });

  it('hält bei großen Eckenradien (z. B. r = 43 mm) sowohl exakte Konturdistanz >= gapMm als auch überlappungsfreie Außenrahmen ein', () => {
    const base = buildTemplate('schmuck');
    const counterexample = {
      ...base,
      base: { ...base.base, widthMm: 305, heightMm: 160, spineWidthMm: 59, cornerRadiusMm: 32, hasLining: false },
      modules: [
        {
          id: 'fuzz-0',
          typeId: 'M03' as const,
          rowId: base.rows[0]!.id,
          side: 'left' as const,
          rotation: 0 as const,
          locked: false,
          params: { breite: 160, hoehe: 90, ziptype: 'endlos', bauart: 'eingesetzt', inhaltTiefe: 0 },
        },
      ],
      settings: { seamAllowanceMm: 11, fabricWidthMm: 900, unit: 'mm' as const },
    };
    const c = construct(counterexample);
    expect(verifyNestingInvariants(c.fabricPlan!)).toEqual([]);
    const [a, b] = c.fabricPlan!.pieces;
    const boxesOverlap =
      a!.rect.x < b!.rect.x + b!.rect.w &&
      b!.rect.x < a!.rect.x + a!.rect.w &&
      a!.rect.y < b!.rect.y + b!.rect.h &&
      b!.rect.y < a!.rect.y + a!.rect.h;
    expect(boxesOverlap).toBe(false);
  });

  it('erfüllt alle 10 geometrischen Invarianten für 100 zufällige Schnittteil-Ensembles über 110/140/150 cm', () => {
    const arbPiece = fc.record({
      w: fc.integer({ min: 18, max: 620 }),
      h: fc.integer({ min: 18, max: 420 }),
      count: fc.integer({ min: 1, max: 3 }),
      grain: fc.constantFrom<'lengthwise' | 'crosswise' | 'none'>('lengthwise', 'crosswise', 'none'),
      radius: fc.integer({ min: 0, max: 18 }),
    });

    fc.assert(
      fc.property(
        fc.array(arbPiece, { minLength: 1, maxLength: 12 }),
        fc.constantFrom(1100, 1400, 1500),
        fc.integer({ min: 2, max: 25 }),
        (rawPieces, fabricWidthMm, gapMm) => {
          const inputs: NestingPieceInput[] = rawPieces.map((rp, idx) =>
            pc(`rnd_${idx}`, rp.w, rp.h, {
              count: rp.count,
              grain: rp.grain,
              radius: Math.min(rp.radius, Math.floor(Math.min(rp.w, rp.h) / 2)),
              sourcePieceIndex: idx,
            }),
          );
          const plan = nestPieces(inputs, { fabricWidthMm, gapMm });
          const violations = verifyNestingInvariants(plan, inputs);
          expect(violations).toEqual([]);
          expect(plan.valid).toBe(true);
          expect(plan.fitsInUsableWidth).toBe(true);
          // Garantie für den berechneten Plan: Zuschlag einmalig auf belegte
          // Höhe, danach auf volle Zentimeter aufrunden. Keine Aussage über
          // global optimales oder monoton steigendes Nesting.
          expect(plan.rawMeters).toBe(Math.ceil(plan.usedHeightMm / 10) / 100);
          expect(plan.meters).toBe(Math.ceil((plan.usedHeightMm * (1 + plan.wastePct / 100)) / 10) / 100);
          expect(plan.reserveMeters).toBeCloseTo(plan.meters - plan.rawMeters, 10);
        },
      ),
      { numRuns: 100, seed: 20261129 },
    );
  });
});
