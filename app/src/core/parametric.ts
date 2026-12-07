/**
 * Einheitliches funktional-parametrisches Modulmodell (Single Source of Truth).
 *
 * Grundsatz: Funktionale Parametrik statt proportionaler Skalierung.
 * Alle Kapazitäts-, Nutzmaß-, Grenz-, Materialdicken- und Kompatibilitätsberechnungen
 * für M01–M21 liegen ausschließlich hier und werden von Konstruktion, Validierung,
 * Konfigurator, Vorschau, Zuschnitt und PDF-Export gemeinsam genutzt.
 *
 * Kein React, kein DOM, keine Zeit, kein Zufall.
 */
import { clamp, type Mm } from './geometry';
import {
  contentDepthMm,
  depthExpandedWidthMm,
  dividedSectionLayout,
  ELASTIC_LOOP_CLEARANCE_MM,
  elasticCarrierGeometry,
  pocketBaseFunctionalMinHeightMm,
  pocketFunctionalMinHeightMm,
  pocketFunctionalMinWidthMm,
} from './module-geometry';
import {
  handleFootprintMm,
  moduleFootprintMm,
  tieredPocketHeightMm,
} from './module-footprints';
import { PRACTICE } from './practice';
import { DEFAULT_RING_SIZE, RING_SIZES, ringSizeByValue, type RingSize } from './ringSizes';

// Öffentliche API beibehalten; die kanonischen Definitionen liegen in
// `module-footprints.ts`, damit Layout und Parametrik nicht divergieren.
export { handleFootprintMm, needleChannelWidthMm, tieredPocketHeightMm } from './module-footprints';
import type {
  LayoutContext,
  ModuleFunctionClass,
  ModuleTypeId,
  ParamRuleSpec,
  ParamValue,
  ParametricAdjustment,
  ParametricChangeResult,
  ParametricEvaluation,
  Params,
} from './types';

// Kanonisches Ganz-Millimeter-Raster wie in modules.ts/module-footprints.ts.
const num = (v: unknown, fb = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fb;
const bool = (v: unknown, fb = false): boolean => (typeof v === 'boolean' ? v : fb);
const str = (v: unknown, fb = ''): string => (typeof v === 'string' ? v : fb);

// ─── Einzel-Formeln (von modules.ts und evaluateModuleParametrics geteilt) ───

/**
 * Ringband M09 — komplette konstruktive Ableitung aus der genormten Ringgröße.
 *
 * Ein Ring wird über das gepolsterte Band gefädelt. Daraus folgen zwei getrennte
 * Maße, die nicht verwechselt werden dürfen:
 *  - Bandbreite (Querschnitt): muss mit Materialstärke durch die Ringöffnung
 *    passen → Wurzel aus (Innendurchmesser − Bewegungsspiel)² − Dicke².
 *  - Modulfläche (Länge × Höhe): Länge aus Ringzahl × Ringaußendurchmesser,
 *    Höhe aus dem Ringaußendurchmesser (die Ringe stehen über das Band hinaus).
 *
 * Es gibt bewusst keinen freien Längen-/Breitenparameter: Ringgröße und Ringzahl
 * bestimmen alle Maße, die Befestigung bestimmt die Randzonen.
 */
export interface RingBandMetrics {
  readonly ringSize: RingSize;
  readonly ringCount: number;
  readonly paddingMm: number;
  /** Dicke des Bandquerschnitts: Polsterung + zwei Stofflagen. */
  readonly thicknessMm: number;
  /** Bandbreite über dem Querschnitt (durch die Ringöffnung). */
  readonly bandWidthMm: number;
  /** Außendurchmesser des Rings (Innendurchmesser + 2 × Profilzuschlag). */
  readonly ringOuterDiameterMm: number;
  readonly slotPitchMm: number;
  readonly endZoneMm: number;
  readonly lengthMm: number;
  readonly usableLengthMm: number;
  /** Kapazität bei maximaler Bandlänge (Durchhängegrenze). */
  readonly maxRings: number;
  /** Größte Polsterdicke, bei der das Band noch durch die Ringöffnung passt. */
  readonly maxPaddingMm: number;
  readonly snapSpec: string | null;
  readonly snapCapMm: number | null;
  readonly bandFits: boolean;
  readonly snapFits: boolean;
  readonly fits: boolean;
}

export function ringEndZoneMm(befestigung: string): number {
  return befestigung === 'bindeband' ? PRACTICE.ringTieEndZoneMm : PRACTICE.ringSnapEndZoneMm;
}

/** Druckknopf-Spezifikation aus dem realen Kappendurchmesser (9,5 mm → 'druckknopf-9-5mm'). */
export function snapSpecForCap(capMm: number): string {
  return `druckknopf-${String(capMm).replace('.', '-')}mm`;
}

/** Länge des Bands für n Ringe (ohne Rundung), in mm. */
function ringBandLengthRaw(ringCount: number, outerMm: number, endZoneMm: number): number {
  const n = Math.max(1, ringCount);
  return 2 * endZoneMm + n * outerMm + (n - 1) * PRACTICE.ringSlotGapMm;
}

/** Bandbreite im Querschnitt: größte Breite, die noch durch die Ringöffnung passt. */
function bandWidthRaw(innerDiameterMm: number, paddingMm: number): number {
  const thickness = paddingMm + 2 * PRACTICE.fabricLayerMm;
  const free = innerDiameterMm - PRACTICE.ringSlidingClearanceMm;
  if (free <= thickness) return 0;
  return Math.sqrt(free * free - thickness * thickness);
}

function feasibleBand(innerDiameterMm: number, paddingMm: number): boolean {
  const bw = bandWidthRaw(innerDiameterMm, paddingMm);
  const thickness = paddingMm + 2 * PRACTICE.fabricLayerMm;
  return bw >= PRACTICE.ringMinBandWidthMm && thickness <= bw;
}

/**
 * Kleinste genormte Ringgröße, mit der eine gegebene Polsterung UND Befestigung
 * physisch funktionieren. Wird von der v3→v4-Migration gebraucht: der alte
 * „Ringtyp" war kein genormtes Maß, die Polsterung und der Verschluss waren es
 * aber sehr wohl — sie bleiben erhalten, die Ringgröße wird daraus bestimmt.
 */
export function minimumRingSizeFor(paddingMm: number, befestigung: string): RingSize {
  const pad = Math.round(clamp(paddingMm, 0, PRACTICE.ringMaxPaddingMm));
  const wantsSnap = befestigung !== 'bindeband';
  const minSnapBand = PRACTICE.snapCapMm[0] + 2 * PRACTICE.snapEdgeMarginMm;
  for (const size of RING_SIZES) {
    const band = Math.floor(bandWidthRaw(size.innerDiameterMm, pad));
    if (band < PRACTICE.ringMinBandWidthMm) continue;
    if (!feasibleBand(size.innerDiameterMm, pad)) continue;
    if (wantsSnap && band < minSnapBand) continue;
    return size;
  }
  return RING_SIZES[RING_SIZES.length - 1]!;
}

export function ringBandMetrics(p: Params): RingBandMetrics {
  const ringSize = ringSizeByValue(p.ringGroesse as string | number | undefined) ?? ringSizeByValue(DEFAULT_RING_SIZE)!;
  const ringCount = Math.max(1, Math.round(num(p.ringe, 6)));
  const paddingMm = Math.round(clamp(num(p.polsterung, 6), 0, PRACTICE.ringMaxPaddingMm));
  const befestigung = str(p.befestigung, 'druckknopf');

  const inner = ringSize.innerDiameterMm;
  const thicknessMm = Math.round((paddingMm + 2 * PRACTICE.fabricLayerMm) * 10) / 10;
  const ringOuterDiameterMm = Math.round((inner + 2 * PRACTICE.ringProfileAllowanceMm) * 10) / 10;
  const slotPitchMm = Math.round((ringOuterDiameterMm + PRACTICE.ringSlotGapMm) * 10) / 10;
  const endZoneMm = ringEndZoneMm(befestigung);

  // Nie 0 mm breit zeichnen: ein unmöglicher Querschnitt wird gemeldet (V-M09-04),
  // nicht stillschweigend als Nullbreite weiterverarbeitet.
  const bandWidthMm = Math.max(1, Math.floor(bandWidthRaw(inner, paddingMm)));

  let maxPaddingMm = 0;
  for (let pad = 0; pad <= PRACTICE.ringMaxPaddingMm; pad++) {
    if (feasibleBand(inner, pad)) maxPaddingMm = pad;
  }

  const lengthMm = Math.round(ringBandLengthRaw(ringCount, ringOuterDiameterMm, endZoneMm));
  const maxRings = Math.max(
    0,
    Math.floor(
      (PRACTICE.ringMaxFunctionalWidthMm - 2 * endZoneMm + PRACTICE.ringSlotGapMm) /
        (ringOuterDiameterMm + PRACTICE.ringSlotGapMm),
    ),
  );

  let snapCapMm: number | null = null;
  for (const cap of PRACTICE.snapCapMm) {
    if (cap + 2 * PRACTICE.snapEdgeMarginMm <= bandWidthMm) snapCapMm = cap;
  }
  const snapSpec = snapCapMm === null ? null : snapSpecForCap(snapCapMm);

  const bandFits = bandWidthMm >= PRACTICE.ringMinBandWidthMm && feasibleBand(inner, paddingMm);
  const snapFits = befestigung !== 'druckknopf' || snapSpec !== null;
  return {
    ringSize,
    ringCount,
    paddingMm,
    thicknessMm,
    bandWidthMm,
    ringOuterDiameterMm,
    slotPitchMm,
    endZoneMm,
    lengthMm,
    usableLengthMm: Math.max(0, lengthMm - 2 * endZoneMm),
    maxRings,
    maxPaddingMm,
    snapSpec,
    snapCapMm,
    bandFits,
    snapFits,
    fits: bandFits && snapFits && ringCount <= maxRings,
  };
}

export function earringPairGapMm(ohrringTyp: string): number {
  if (ohrringTyp === 'creolen') return 8;
  if (ohrringTyp === 'haenger') return 6;
  return 2;
}

export function earringEndZoneMm(befestigung: string): number {
  return befestigung === 'aufgesteppt' ? PRACTICE.earringStitchedEndZoneMm : PRACTICE.earringSnapEndZoneMm;
}

export function earringMaxHeightMm(ohrringTyp: string): number {
  return ohrringTyp === 'haenger' ? 68 : PRACTICE.earringMaxFunctionalHeightMm;
}

export function earringCapacity(breite: number, paare: number, lochAbstand: number, ohrringTyp: string, befestigung: string): {
  readonly endZone: number;
  readonly usableW: number;
  readonly pitch: number;
  readonly maxPairs: number;
  readonly requiredWidth: number;
} {
  const endZone = earringEndZoneMm(befestigung);
  const gap = earringPairGapMm(ohrringTyp);
  const pitch = lochAbstand + gap;
  const usableW = Math.max(0, breite - 2 * endZone);
  const maxPairs = usableW < lochAbstand ? 0 : 1 + Math.floor((usableW - lochAbstand) / Math.max(1, pitch));
  const requiredWidth = 2 * endZone + Math.max(1, paare) * lochAbstand + Math.max(0, paare - 1) * gap;
  return { endZone, usableW, pitch, maxPairs, requiredWidth };
}

export function elasticMetrics(p: Params): {
  /** Fertige Trägerhöhe; identisch mit dem reservierten Layout-Footprint. */
  readonly carrierHeightMm: Mm;
  /** Ungekürzte Schlaufenlänge vor dem Zug. */
  readonly loopRawMm: number;
  /** Tatsächliche Schlaufenlänge nach Abzug des Zugs (V-M04-05). */
  readonly effectiveLoopMm: number;
  readonly stretchPct: number;
  readonly usableW: number;
  readonly minPitchMm: number;
  readonly maxLoops: number;
  readonly requiredWidthMm: number;
  /** Effektive Schlaufe muss nähbar bleiben (entspricht V-M04-05). */
  readonly loopFits: boolean;
  /** Dehnung bleibt innerhalb der dokumentierten Konstruktionsgrenze. */
  readonly stretchFits: boolean;
} {
  const w = num(p.breite, 140);
  const loops = Math.max(1, Math.round(num(p.loops, 6)));
  const gw = num(p.gegenstandBreite, 12);
  const gd = num(p.gegenstandDicke, 10);
  const zug = num(p.zug, PRACTICE.elasticGripMm);
  const carrierHeightMm = elasticCarrierGeometry(p).netHeightMm;
  const loopRawMm = gw + 2 * gd;
  const effectiveLoopMm = loopRawMm - zug;
  const stretchPct = Math.round((zug / Math.max(1, loopRawMm)) * 100);
  const usableW = Math.max(0, w - 2 * PRACTICE.channelEdgeSeamMm);
  // Dieselbe 8-mm-Teilung wie V-M04-01 und die Zeichenlogik. Die frühere
  // 4-mm-Bar-Tack-Konstante erzeugte eine zweite, zu optimistische Kapazität.
  const minPitchMm = gw + ELASTIC_LOOP_CLEARANCE_MM;
  const maxLoops = usableW < gw ? 0 : 1 + Math.floor((usableW - gw) / Math.max(1, minPitchMm));
  // Benötigte Spannweite ZWISCHEN den Randnähten. `usableW` ist bereits
  // `breite − 2 × channelEdgeSeamMm`; die Randnähte werden nicht doppelt
  // abgezogen. Damit gilt: requiredWidthMm <= usableW ⇔ loops <= maxLoops.
  const requiredWidthMm =
    loops <= 1 ? gw : loops * gw + (loops - 1) * ELASTIC_LOOP_CLEARANCE_MM;
  const loopFits = effectiveLoopMm >= 6;
  const stretchFits = stretchPct <= PRACTICE.maxElasticStretchPct;
  return {
    carrierHeightMm,
    loopRawMm,
    effectiveLoopMm,
    stretchPct,
    usableW,
    minPitchMm,
    maxLoops,
    requiredWidthMm,
    loopFits,
    stretchFits,
  };
}

export function zipOpeningWidthMm(breite: number): number {
  return Math.max(0, Math.round(breite - 2 * PRACTICE.zipEndTabMm - PRACTICE.zipSliderParkingMm));
}

export function tieMinLengthMm(bindeArt: string, ctx: LayoutContext): number {
  if (bindeArt === 'wickeln') {
    return Math.min(620, Math.round(ctx.panelWidthMm * 2 + (ctx.spineWidthMm ?? 20) + 140));
  }
  return 180;
}

export function insertBulkMm(kernStaerke: string): number {
  if (kernStaerke === 'fest') return 13;
  if (kernStaerke === 'leicht') return 6;
  return 9;
}

// ─── Parameter-Regeln je Modultyp (Rolle, Grenzen, Begründung) ───────────────

export const PARAM_RULES: Readonly<Record<ModuleTypeId, readonly ParamRuleSpec[]>> = {
  M01: [
    { key: 'breite', role: 'free', reasonKey: 'prole.reason.pocketSize' },
    { key: 'hoehe', role: 'free', reasonKey: 'prole.reason.pocketSize' },
    { key: 'saum', role: 'stepped', reasonKey: 'prole.reason.edgeFinish' },
    { key: 'saumbreite', role: 'bounded', functionalMin: 6, functionalMax: 25, reasonKey: 'prole.reason.hemBound' },
    { key: 'inhaltTiefe', role: 'material', functionalMin: 0, functionalMax: 25, reasonKey: 'prole.reason.contentDepth' },
  ],
  M02: [
    { key: 'breite', role: 'dependent', reasonKey: 'prole.reason.sectionWidth' },
    { key: 'hoehe', role: 'free', reasonKey: 'prole.reason.pocketSize' },
    { key: 'sections', role: 'capacity', reasonKey: 'prole.reason.sectionCount' },
    { key: 'steg', role: 'bounded', functionalMin: 0, functionalMax: 20, reasonKey: 'prole.reason.dividerGap' },
  ],
  M03: [
    { key: 'breite', role: 'bounded', functionalMin: 90, functionalMax: 300, reasonKey: 'prole.reason.zipOpening' },
    { key: 'hoehe', role: 'free', reasonKey: 'prole.reason.pocketSize' },
    { key: 'ziptype', role: 'stepped', reasonKey: 'prole.reason.zipType' },
    { key: 'bauart', role: 'stepped', reasonKey: 'prole.reason.zipMount' },
    { key: 'inhaltTiefe', role: 'material', functionalMin: 0, functionalMax: 30, reasonKey: 'prole.reason.contentDepth' },
  ],
  M04: [
    { key: 'breite', role: 'dependent', reasonKey: 'prole.reason.elasticSpan' },
    { key: 'loops', role: 'capacity', reasonKey: 'prole.reason.elasticCount' },
    { key: 'gegenstandBreite', role: 'material', reasonKey: 'prole.reason.objectDim' },
    { key: 'gegenstandDicke', role: 'material', reasonKey: 'prole.reason.objectDim' },
    { key: 'bandbreite', role: 'material', reasonKey: 'prole.reason.elasticCarrier' },
    { key: 'zug', role: 'bounded', functionalMin: 0, functionalMax: 14, reasonKey: 'prole.reason.elasticStretch' },
  ],
  M05: [
    { key: 'anzahl', role: 'capacity', reasonKey: 'prole.reason.loopCount' },
    { key: 'umfang', role: 'material', reasonKey: 'prole.reason.objectCirc' },
    { key: 'bandbreite', role: 'material', reasonKey: 'prole.reason.webbingLoad' },
  ],
  M06: [
    { key: 'nadellaenge', role: 'material', reasonKey: 'prole.reason.needleLen' },
    { key: 'nadelstaerke', role: 'material', reasonKey: 'prole.reason.needleDia' },
    { key: 'paare', role: 'capacity', reasonKey: 'prole.reason.needleSets' },
    { key: 'buendel', role: 'stepped', reasonKey: 'prole.reason.needleBundle' },
    { key: 'zugabe', role: 'bounded', functionalMin: 4, functionalMax: 30, reasonKey: 'prole.reason.needleClearance' },
    { key: 'verstaerkung', role: 'material', reasonKey: 'prole.reason.reinforce' },
    { key: 'etikett', role: 'stepped', reasonKey: 'prole.reason.sizeLabel' },
  ],
  M07: [
    { key: 'anzahl', role: 'capacity', reasonKey: 'prole.reason.closureCount' },
    { key: 'bandbreite', role: 'material', reasonKey: 'prole.reason.webbingLoad' },
    { key: 'laenge', role: 'dependent', reasonKey: 'prole.reason.closureReach' },
    { key: 'ueberlappung', role: 'bounded', functionalMin: 20, functionalMax: 120, reasonKey: 'prole.reason.velcroGrip' },
  ],
  M08: [
    { key: 'knopfDurchmesser', role: 'material', reasonKey: 'prole.reason.buttonDia' },
    { key: 'laschenLaenge', role: 'dependent', reasonKey: 'prole.reason.closureReach' },
    { key: 'laschenBreite', role: 'bounded', reasonKey: 'prole.reason.buttonTabRatio' },
  ],
  M09: [
    { key: 'ringGroesse', role: 'stepped', reasonKey: 'prole.reason.ringSize' },
    { key: 'ringe', role: 'capacity', reasonKey: 'prole.reason.ringCount' },
    { key: 'befestigung', role: 'stepped', reasonKey: 'prole.reason.ringMount' },
    { key: 'polsterung', role: 'material', functionalMin: 0, functionalMax: PRACTICE.ringMaxPaddingMm, reasonKey: 'prole.reason.ringPadding' },
    { key: 'breite', role: 'dependent', functionalMax: PRACTICE.ringMaxFunctionalWidthMm, reasonKey: 'prole.reason.ringLength' },
    { key: 'hoehe', role: 'dependent', reasonKey: 'prole.reason.ringBandWidth' },
  ],
  M10: [
    { key: 'paare', role: 'capacity', reasonKey: 'prole.reason.earringCount' },
    { key: 'lochAbstand', role: 'bounded', functionalMin: 5, functionalMax: 24, reasonKey: 'prole.reason.holePitch' },
    { key: 'ohrringTyp', role: 'stepped', reasonKey: 'prole.reason.earringType' },
    { key: 'befestigung', role: 'stepped', reasonKey: 'prole.reason.earringMount' },
    { key: 'breite', role: 'dependent', functionalMax: PRACTICE.earringMaxFunctionalWidthMm, reasonKey: 'prole.reason.earringLength' },
    { key: 'hoehe', role: 'bounded', functionalMin: 22, functionalMax: PRACTICE.earringMaxFunctionalHeightMm, reasonKey: 'prole.reason.earringHeight' },
  ],
  M11: [
    { key: 'haken', role: 'capacity', reasonKey: 'prole.reason.chainCount' },
    { key: 'halterArt', role: 'stepped', reasonKey: 'prole.reason.chainMount' },
    { key: 'breite', role: 'dependent', reasonKey: 'prole.reason.chainSpacing' },
    { key: 'hoehe', role: 'bounded', functionalMin: 60, functionalMax: 300, reasonKey: 'prole.reason.chainDrop' },
  ],
  M12: [
    { key: 'breite', role: 'dependent', reasonKey: 'prole.reason.sectionWidth' },
    { key: 'hoehe', role: 'bounded', reasonKey: 'prole.reason.brushHeight' },
    { key: 'sections', role: 'capacity', reasonKey: 'prole.reason.sectionCount' },
    { key: 'schraeg', role: 'stepped', reasonKey: 'prole.reason.slantTop' },
  ],
  M13: [
    { key: 'breite', role: 'free', reasonKey: 'prole.reason.flapCover' },
    { key: 'hoehe', role: 'bounded', functionalMin: 35, functionalMax: 260, reasonKey: 'prole.reason.flapCover' },
    { key: 'knopf', role: 'stepped', reasonKey: 'prole.reason.snapFix' },
  ],
  M14: [
    { key: 'breite', role: 'free', reasonKey: 'prole.reason.pocketSize' },
    { key: 'hoehe', role: 'free', reasonKey: 'prole.reason.pocketSize' },
    { key: 'mitZug', role: 'stepped', reasonKey: 'prole.reason.drawstring' },
  ],
  M15: [
    { key: 'breite', role: 'bounded', reasonKey: 'prole.reason.roundRatio' },
    { key: 'hoehe', role: 'bounded', reasonKey: 'prole.reason.roundRatio' },
  ],
  M16: [
    { key: 'laenge', role: 'material', reasonKey: 'prole.reason.scissorLen' },
    { key: 'breite', role: 'bounded', functionalMin: 32, functionalMax: 110, reasonKey: 'prole.reason.scissorHandle' },
  ],
  M17: [
    { key: 'breite', role: 'bounded', functionalMin: 90, functionalMax: 300, reasonKey: 'prole.reason.zipOpening' },
    { key: 'hoehe', role: 'bounded', functionalMin: 60, functionalMax: 240, reasonKey: 'prole.reason.windowHeight' },
    { key: 'fensterMaterial', role: 'material', reasonKey: 'prole.reason.windowMat' },
    { key: 'blendenHoehe', role: 'bounded', functionalMin: 12, functionalMax: 35, reasonKey: 'prole.reason.trimBand' },
    { key: 'inhaltTiefe', role: 'material', functionalMin: 0, functionalMax: 25, reasonKey: 'prole.reason.contentDepth' },
  ],
  M18: [
    { key: 'breite', role: 'free', reasonKey: 'prole.reason.pocketSize' },
    { key: 'stufen', role: 'capacity', functionalMin: 2, functionalMax: 4, reasonKey: 'prole.reason.tierCount' },
    { key: 'vorderHoehe', role: 'bounded', functionalMin: 45, functionalMax: 160, reasonKey: 'prole.reason.tierFront' },
    { key: 'stufenVersatz', role: 'bounded', functionalMin: 15, functionalMax: 40, reasonKey: 'prole.reason.tierStep' },
  ],
  M19: [
    { key: 'bindeArt', role: 'stepped', reasonKey: 'prole.reason.tieMode' },
    { key: 'bandbreite', role: 'material', functionalMin: 10, functionalMax: 30, reasonKey: 'prole.reason.webbingLoad' },
    { key: 'laenge', role: 'dependent', reasonKey: 'prole.reason.tieLength' },
  ],
  M20: [
    { key: 'griffArt', role: 'stepped', reasonKey: 'prole.reason.handleMode' },
    { key: 'bandbreite', role: 'material', functionalMin: 12, functionalMax: 35, reasonKey: 'prole.reason.webbingLoad' },
    { key: 'bogenLaenge', role: 'bounded', reasonKey: 'prole.reason.handleArc' },
    { key: 'verstaerkt', role: 'material', reasonKey: 'prole.reason.reinforce' },
  ],
  M21: [
    { key: 'breite', role: 'bounded', reasonKey: 'prole.reason.insertFit' },
    { key: 'hoehe', role: 'bounded', reasonKey: 'prole.reason.insertFit' },
    { key: 'befestigung', role: 'stepped', reasonKey: 'prole.reason.insertMount' },
    { key: 'kernStaerke', role: 'material', reasonKey: 'prole.reason.insertCore' },
    { key: 'passformSpielMm', role: 'bounded', functionalMin: 4, functionalMax: 20, reasonKey: 'prole.reason.insertClearance' },
  ],
  M22: [
    { key: 'anzahl', role: 'capacity', reasonKey: 'prole.reason.closureCount' },
    { key: 'kappenDurchmesser', role: 'material', reasonKey: 'prole.reason.snapCap' },
    { key: 'laschenLaenge', role: 'dependent', reasonKey: 'prole.reason.closureReach' },
    { key: 'laschenBreite', role: 'bounded', reasonKey: 'prole.reason.snapEdge' },
  ],
  M23: [
    { key: 'bauart', role: 'stepped', reasonKey: 'prole.reason.magnetMount' },
    { key: 'magnetDurchmesser', role: 'material', reasonKey: 'prole.reason.magnetDia' },
    { key: 'laschenLaenge', role: 'dependent', reasonKey: 'prole.reason.closureReach' },
    { key: 'laschenBreite', role: 'bounded', reasonKey: 'prole.reason.snapEdge' },
  ],
  M24: [
    { key: 'materialArt', role: 'material', reasonKey: 'prole.reason.buckleMat' },
    { key: 'bandbreite', role: 'material', reasonKey: 'prole.reason.webbingLoad' },
    { key: 'laschenLaenge', role: 'dependent', reasonKey: 'prole.reason.closureReach' },
  ],
  M25: [
    { key: 'schnallenArt', role: 'stepped', reasonKey: 'prole.reason.buckleMode' },
    { key: 'riemenBreite', role: 'material', reasonKey: 'prole.reason.webbingLoad' },
    { key: 'riemenLaenge', role: 'dependent', reasonKey: 'prole.reason.closureReach' },
    { key: 'verstellweg', role: 'bounded', functionalMin: 15, functionalMax: 90, reasonKey: 'prole.reason.buckleAdjust' },
  ],
  M26: [
    { key: 'anzahl', role: 'capacity', reasonKey: 'prole.reason.closureCount' },
    { key: 'breite', role: 'bounded', functionalMin: 12, functionalMax: 30, reasonKey: 'prole.reason.zipPullGrip' },
    { key: 'laenge', role: 'bounded', functionalMin: 20, functionalMax: 65, reasonKey: 'prole.reason.zipPullGrip' },
  ],
  M27: [
    { key: 'verschlussArt', role: 'stepped', reasonKey: 'prole.reason.outerPocketMode' },
    { key: 'breite', role: 'free', reasonKey: 'prole.reason.pocketSize' },
    { key: 'hoehe', role: 'free', reasonKey: 'prole.reason.pocketSize' },
    { key: 'gefuettert', role: 'material', reasonKey: 'prole.reason.edgeFinish' },
  ],
};

export function paramRule(typeId: ModuleTypeId, key: string): ParamRuleSpec | undefined {
  return PARAM_RULES[typeId].find((r) => r.key === key);
}

// ─── Vollständige funktional-parametrische Bewertung pro Instanz ─────────────

export function evaluateModuleParametrics(
  typeId: ModuleTypeId,
  p: Params,
  ctx: LayoutContext,
): ParametricEvaluation {
  switch (typeId) {
    case 'M01': {
      const w = num(p.breite, 70);
      const h = num(p.hoehe, 70);
      const sb = num(p.saumbreite, 10);
      const depth = contentDepthMm(p);
      const footprintW = depthExpandedWidthMm(p, 'breite', 70);
      const usableW = Math.max(0, w - 8);
      const usableH = Math.max(0, h - sb - 4);
      const volumeCm3 = Math.round((usableW * usableH * Math.max(6, depth || 8)) / 1000);
      const bulk = 5 + Math.round(depth * 0.4);
      // V-M01-04 verlangt bei Einschlag mindestens zwei Saumbreiten Höhe.
      // Die Kapazität bildet diese Grenze in `requiredHeightMm` ab und darf
      // nicht gleichzeitig `fits=true` melden. Die rein funktionale
      // Mindesthöhe (V-M01-05) ist ebenfalls eine harte Untergrenze.
      const minHeight = pocketFunctionalMinHeightMm(p);
      const baseMinHeight = pocketBaseFunctionalMinHeightMm(p);
      const minWidth = pocketFunctionalMinWidthMm(p);
      const widthFits = footprintW <= ctx.channelFreeMm;
      const heightFits = h <= ctx.rowHeightMm;
      const hemFits = str(p.saum, 'saum') !== 'einschlag' || sb <= h / 2;
      const functionalHeightFits = h >= baseMinHeight;
      // Die bisherige Nutzbreiten-Schwelle bleibt maßgeblich: Ein schmales,
      // aber nähbares Fach ist eine Warnung (V-M01-02), kein Kapazitätsfehler.
      const fits =
        usableW >= 16 &&
        usableH >= 14 &&
        widthFits &&
        heightFits &&
        hemFits &&
        functionalHeightFits;
      return {
        typeId,
        functionClass: 'pocket',
        outerWidthMm: footprintW,
        outerHeightMm: h,
        usableWidthMm: usableW,
        usableHeightMm: usableH,
        attachmentZoneXMm: 4,
        attachmentZoneYMm: Math.round((sb + 4) / 2),
        minFunctionalWidthMm: minWidth,
        maxFunctionalWidthMm: 260 + depth,
        minFunctionalHeightMm: minHeight,
        maxFunctionalHeightMm: 400,
        capacity: {
          current: 1,
          maxAtCurrentSize: 1,
          absoluteMax: 1,
          unitKey: 'cap.unit.fach',
          requiredWidthMm: minWidth,
          requiredHeightMm: minHeight,
          openingWidthMm: usableW,
          volumeCm3,
          fits,
        },
        material: {
          layerCount: str(p.saum, 'saum') === 'saum' ? 2 : 1,
          effectiveBulkMm: bulk,
          requiresReinforcement: depth >= 12,
          hardwareSummaryKey: 'hw.none',
        },
        compatibility: {
          foldCrossable: false,
          accessClearanceTopMm: 10,
          detachable: false,
          hasHardHardware: false,
        },
        summaryKey: 'param.sum.pocket',
        summaryValues: { nutzB: usableW, nutzH: usableH, vol: volumeCm3 },
      };
    }

    case 'M02': {
      const w = num(p.breite, 120);
      const h = num(p.hoehe, 80);
      const rawSections = Math.round(num(p.sections, 3));
      const n = Math.max(2, rawSections);
      const steg = num(p.steg, 0);
      const layout = dividedSectionLayout({
        widthMm: w,
        sections: n,
        gapMm: steg,
        minPitchMm: PRACTICE.minSectionMm,
        minSections: 2,
        maxSections: 12,
      });
      const maxN = layout.maxSectionsAtWidth;
      const fits =
        rawSections >= 2 &&
        rawSections <= 12 &&
        layout.fitsWidth &&
        w <= ctx.channelFreeMm &&
        h <= ctx.rowHeightMm;
      return {
        typeId,
        functionClass: 'pocket',
        outerWidthMm: w,
        outerHeightMm: h,
        usableWidthMm: layout.usableWidthMm,
        usableHeightMm: Math.max(0, h - 14),
        attachmentZoneXMm: 3,
        attachmentZoneYMm: 7,
        minFunctionalWidthMm: layout.requiredWidthMm,
        maxFunctionalWidthMm: 300,
        minFunctionalHeightMm: 35,
        maxFunctionalHeightMm: 400,
        capacity: {
          current: n,
          maxAtCurrentSize: Math.min(12, maxN),
          absoluteMax: 12,
          unitKey: 'cap.unit.faecher',
          requiredWidthMm: layout.requiredWidthMm,
          requiredHeightMm: 35,
          slotPitchMm: layout.pitchDisplayMm,
          slotPitchExactMm: layout.pitchExactMm,
          openingWidthMm: Math.max(0, layout.pitchExactMm - 2),
          fits,
        },
        material: {
          layerCount: 2,
          effectiveBulkMm: 6,
          requiresReinforcement: false,
          hardwareSummaryKey: 'hw.none',
        },
        compatibility: {
          foldCrossable: false,
          accessClearanceTopMm: 10,
          detachable: false,
          hasHardHardware: false,
        },
        summaryKey: 'param.sum.sections',
        summaryValues: { anzahl: n, fachB: layout.pitchDisplayMm, max: Math.min(12, maxN) },
        ...(!fits ? { alternativeKey: 'param.alt.reduceSections', alternativeValues: { max: Math.min(12, maxN), reqW: layout.requiredWidthMm } } : {}),
      };
    }

    case 'M03': {
      const w = num(p.breite, 160);
      const h = num(p.hoehe, 90);
      const bauart = str(p.bauart, 'eingesetzt');
      const depth = contentDepthMm(p);
      const footprintW = depthExpandedWidthMm(p, 'breite', 160);
      const opening = zipOpeningWidthMm(w);
      const usableH = Math.max(0, h - 16);
      const volumeCm3 = Math.round((Math.max(0, w - 12) * usableH * Math.max(10, depth || 12)) / 1000);
      const minW = Math.max(PRACTICE.minZipMm, 2 * PRACTICE.zipEndTabMm + PRACTICE.zipSliderParkingMm + PRACTICE.minZipOpeningMm);
      const widthFits = footprintW <= ctx.channelFreeMm;
      const heightFits = h <= ctx.rowHeightMm;
      const zipFits = w >= PRACTICE.minZipMm && opening >= PRACTICE.minZipOpeningMm;
      const functionalWidthFits = footprintW >= minW + depth;
      const fits = zipFits && widthFits && heightFits && functionalWidthFits;
      const bulk = 9 + Math.round(depth * 0.45) + (bauart === 'aufgesetzt' ? 2 : 0);
      return {
        typeId,
        functionClass: 'pocket',
        outerWidthMm: footprintW,
        outerHeightMm: h,
        usableWidthMm: opening,
        usableHeightMm: usableH,
        attachmentZoneXMm: PRACTICE.zipEndTabMm,
        attachmentZoneYMm: 8,
        minFunctionalWidthMm: minW + depth,
        maxFunctionalWidthMm: 300 + depth,
        minFunctionalHeightMm: 40,
        maxFunctionalHeightMm: 300,
        capacity: {
          current: 1,
          maxAtCurrentSize: 1,
          absoluteMax: 1,
          unitKey: 'cap.unit.fach',
          requiredWidthMm: minW + depth,
          requiredHeightMm: 40,
          openingWidthMm: opening,
          volumeCm3,
          fits,
        },
        material: {
          layerCount: bauart === 'aufgesetzt' ? 3 : 2,
          effectiveBulkMm: bulk,
          requiresReinforcement: true,
          hardwareSummaryKey: 'hw.zipper',
        },
        compatibility: {
          foldCrossable: false,
          accessClearanceTopMm: 6,
          detachable: false,
          hasHardHardware: true,
        },
        summaryKey: 'param.sum.zip',
        summaryValues: { oeffnung: opening, nutzH: usableH, vol: volumeCm3 },
        ...(!fits ? { alternativeKey: 'param.alt.widenZip', alternativeValues: { minW: minW + depth } } : {}),
      };
    }

    case 'M04': {
      const w = num(p.breite, 140);
      const loops = Math.max(1, Math.round(num(p.loops, 6)));
      const em = elasticMetrics(p);
      const fits =
        loops <= em.maxLoops &&
        em.requiredWidthMm <= em.usableW &&
        em.loopFits &&
        em.stretchFits &&
        w <= ctx.channelFreeMm &&
        em.carrierHeightMm <= ctx.rowHeightMm;
      const gd = num(p.gegenstandDicke, 10);
      const bw = num(p.bandbreite, 12);
      return {
        typeId,
        functionClass: 'holder',
        outerWidthMm: w,
        outerHeightMm: em.carrierHeightMm,
        usableWidthMm: em.usableW,
        usableHeightMm: bw,
        attachmentZoneXMm: PRACTICE.channelEdgeSeamMm,
        attachmentZoneYMm: Math.round((em.carrierHeightMm - bw) / 2),
        minFunctionalWidthMm: em.requiredWidthMm + 2 * PRACTICE.channelEdgeSeamMm,
        maxFunctionalWidthMm: 300,
        minFunctionalHeightMm: em.carrierHeightMm,
        maxFunctionalHeightMm: em.carrierHeightMm,
        capacity: {
          current: loops,
          maxAtCurrentSize: Math.min(20, em.maxLoops),
          absoluteMax: 20,
          unitKey: 'cap.unit.schlaufen',
          requiredWidthMm: em.requiredWidthMm,
          requiredHeightMm: em.carrierHeightMm,
          slotPitchMm: em.minPitchMm,
          stretchPct: em.stretchPct,
          fits,
        },
        material: {
          layerCount: 2,
          effectiveBulkMm: 5 + Math.round(gd * 0.4),
          requiresReinforcement: bw >= 20,
          hardwareSummaryKey: 'hw.elastic',
        },
        compatibility: {
          foldCrossable: false,
          accessClearanceTopMm: 12,
          detachable: false,
          hasHardHardware: false,
        },
        summaryKey: 'param.sum.elastic',
        summaryValues: { loops, max: Math.min(20, em.maxLoops), dehnung: em.stretchPct },
        ...(!fits
          ? {
              alternativeKey: !em.stretchFits
                ? 'param.alt.reduceStretch'
                : !em.loopFits
                  ? 'param.alt.reduceStretch'
                  : 'param.alt.reduceLoops',
              alternativeValues: { max: Math.max(1, Math.min(20, em.maxLoops)), reqW: em.requiredWidthMm },
            }
          : {}),
      };
    }

    case 'M05': {
      const anzahl = Math.max(1, Math.round(num(p.anzahl, 1)));
      const umfang = num(p.umfang, 70);
      const bw = num(p.bandbreite, 20);
      const footprint = moduleFootprintMm('M05', p);
      const w = footprint.w;
      const h = footprint.h;
      const dia = Math.round(umfang / Math.PI);
      const fits = anzahl >= 1 && w <= ctx.channelFreeMm && h <= ctx.rowHeightMm && umfang >= 40;
      return {
        typeId,
        functionClass: 'holder',
        outerWidthMm: w,
        outerHeightMm: h,
        usableWidthMm: w - 16,
        usableHeightMm: h - 10,
        attachmentZoneXMm: 8,
        attachmentZoneYMm: 5,
        minFunctionalWidthMm: w,
        maxFunctionalWidthMm: 6 * (50 + 16) + 16,
        minFunctionalHeightMm: h,
        maxFunctionalHeightMm: h,
        capacity: {
          current: anzahl,
          maxAtCurrentSize: anzahl,
          absoluteMax: 6,
          unitKey: 'cap.unit.schlaufen',
          requiredWidthMm: w,
          requiredHeightMm: h,
          slotPitchMm: bw + 16,
          fits,
        },
        material: {
          layerCount: 2,
          effectiveBulkMm: Math.min(18, 6 + Math.round(dia * 0.25)),
          requiresReinforcement: true,
          hardwareSummaryKey: 'hw.webbing',
        },
        compatibility: {
          foldCrossable: false,
          accessClearanceTopMm: 10,
          detachable: false,
          hasHardHardware: false,
        },
        summaryKey: 'param.sum.webbingLoop',
        summaryValues: { anzahl, dia, umfang },
      };
    }

    case 'M06': {
      const footprint = moduleFootprintMm('M06', p);
      const w = footprint.w;
      const h = footprint.h;
      const paare = Math.max(1, Math.round(num(p.paare, 1)));
      const staerke = num(p.nadelstaerke, 4);
      const buendel = str(p.buendel, 'paar');
      const unitKey = buendel === 'nadelspiel' ? 'cap.unit.nadelspiele' : buendel === 'einzel' ? 'cap.unit.nadeln' : 'cap.unit.paare';
      return {
        typeId,
        functionClass: 'holder',
        outerWidthMm: w,
        outerHeightMm: h,
        usableWidthMm: Math.max(0, w - 2 * PRACTICE.channelEdgeSeamMm),
        usableHeightMm: num(p.nadellaenge, 200),
        attachmentZoneXMm: PRACTICE.channelEdgeSeamMm,
        attachmentZoneYMm: Math.round(num(p.zugabe, 14) / 2),
        minFunctionalWidthMm: w,
        maxFunctionalWidthMm: w,
        minFunctionalHeightMm: h,
        maxFunctionalHeightMm: h,
        capacity: {
          current: paare,
          maxAtCurrentSize: paare,
          absoluteMax: 6,
          unitKey,
          requiredWidthMm: w,
          requiredHeightMm: h,
          slotPitchMm: Math.round((w - 2 * PRACTICE.channelEdgeSeamMm) / paare),
          fits: w <= ctx.channelFreeMm && h <= ctx.rowHeightMm,
        },
        material: {
          layerCount: bool(p.verstaerkung, true) ? 3 : 2,
          effectiveBulkMm: 4 + Math.round(staerke * (buendel === 'nadelspiel' ? 0.7 : 0.45)),
          requiresReinforcement: bool(p.verstaerkung, true),
          hardwareSummaryKey: bool(p.etikett, false) ? 'hw.vinylLabel' : 'hw.none',
        },
        compatibility: {
          foldCrossable: false,
          accessClearanceTopMm: 16,
          detachable: false,
          hasHardHardware: false,
        },
        summaryKey: paare === 1 ? 'param.sum.needleOne' : 'param.sum.needle',
        summaryValues: { paare, staerke, breite: w },
      };
    }

    case 'M07': {
      const anzahl = Math.max(1, Math.round(num(p.anzahl, 2)));
      const bw = num(p.bandbreite, 25);
      const laenge = num(p.laenge, 220);
      const ov = num(p.ueberlappung, 40);
      const spine = ctx.spineWidthMm ?? 0;
      const minLen = spine + ov;
      const areaCm2 = Math.round((bw * ov) / 100);
      const footprint = moduleFootprintMm('M07', p);
      const w = footprint.w;
      const h = footprint.h;
      const fits =
        ov >= 20 &&
        laenge >= minLen &&
        w <= ctx.channelFreeMm &&
        h <= ctx.rowHeightMm;
      return {
        typeId,
        functionClass: 'closure',
        outerWidthMm: w,
        outerHeightMm: h,
        usableWidthMm: bw,
        usableHeightMm: ov,
        attachmentZoneXMm: 8,
        attachmentZoneYMm: 8,
        minFunctionalWidthMm: w,
        maxFunctionalWidthMm: w,
        minFunctionalHeightMm: h,
        maxFunctionalHeightMm: h,
        capacity: {
          current: anzahl,
          maxAtCurrentSize: 2,
          absoluteMax: 2,
          unitKey: 'cap.unit.laschen',
          requiredWidthMm: w,
          requiredHeightMm: h,
          volumeCm3: areaCm2,
          fits,
        },
        material: {
          layerCount: 2,
          effectiveBulkMm: 3,
          requiresReinforcement: true,
          hardwareSummaryKey: 'hw.velcro',
        },
        compatibility: {
          foldCrossable: true,
          accessClearanceTopMm: 0,
          detachable: false,
          hasHardHardware: false,
        },
        summaryKey: 'param.sum.velcro',
        summaryValues: { anzahl, laenge, haft: areaCm2 },
        ...(laenge < minLen ? { alternativeKey: 'param.alt.growStrap', alternativeValues: { minLen } } : {}),
      };
    }

    case 'M08': {
      const d = num(p.knopfDurchmesser, 18);
      const ll = num(p.laschenLaenge, 90);
      const lb = num(p.laschenBreite, 26);
      const spine = ctx.spineWidthMm ?? 0;
      const minW = d + 6;
      const maxW = Math.min(60, Math.round(d * 2.6));
      const minL = spine + d + PRACTICE.buttonTabMarginMm;
      const footprint = moduleFootprintMm('M08', p);
      const w = footprint.w;
      const h = footprint.h;
      const fits = lb >= minW && lb <= maxW && ll >= minL && w <= ctx.channelFreeMm && h <= ctx.rowHeightMm;
      return {
        typeId,
        functionClass: 'closure',
        outerWidthMm: w,
        outerHeightMm: h,
        usableWidthMm: lb,
        usableHeightMm: Math.max(0, ll - spine),
        attachmentZoneXMm: 8,
        attachmentZoneYMm: 10,
        minFunctionalWidthMm: minW + 10,
        maxFunctionalWidthMm: maxW + 10,
        minFunctionalHeightMm: minL,
        maxFunctionalHeightMm: 200,
        capacity: {
          current: 1,
          maxAtCurrentSize: 1,
          absoluteMax: 1,
          unitKey: 'cap.unit.verschluss',
          requiredWidthMm: minW + 10,
          requiredHeightMm: minL,
          fits,
        },
        material: {
          layerCount: 3,
          effectiveBulkMm: Math.max(4, Math.round(d * 0.28)),
          requiresReinforcement: true,
          hardwareSummaryKey: 'hw.button',
        },
        compatibility: {
          foldCrossable: true,
          accessClearanceTopMm: 0,
          detachable: false,
          hasHardHardware: true,
        },
        summaryKey: 'param.sum.button',
        summaryValues: { knopf: d, loch: d + 3, lasche: ll },
        ...(!fits ? { alternativeKey: 'param.alt.buttonTab', alternativeValues: { minW, maxW, minL } } : {}),
      };
    }

    case 'M09': {
      const g = ringBandMetrics(p);
      const maxW = PRACTICE.ringMaxFunctionalWidthMm;
      const footprintH = Math.ceil(g.ringOuterDiameterMm);
      const minLength = Math.round(2 * g.endZoneMm + g.ringOuterDiameterMm);
      const alternativeKey = !g.bandFits
        ? 'param.alt.ringPadding'
        : !g.snapFits
          ? 'param.alt.ringTie'
          : 'param.alt.ringCapacity';
      return {
        typeId,
        functionClass: 'jewelry',
        outerWidthMm: g.lengthMm,
        outerHeightMm: footprintH,
        usableWidthMm: g.usableLengthMm,
        usableHeightMm: g.bandWidthMm,
        attachmentZoneXMm: g.endZoneMm,
        attachmentZoneYMm: Math.max(0, Math.round((footprintH - g.bandWidthMm) / 2)),
        minFunctionalWidthMm: minLength,
        maxFunctionalWidthMm: maxW,
        // Höhe ist vollständig abgeleitet (Ringaußendurchmesser), nicht einstellbar.
        minFunctionalHeightMm: footprintH,
        maxFunctionalHeightMm: footprintH,
        capacity: {
          current: g.ringCount,
          maxAtCurrentSize: Math.min(16, g.maxRings),
          absoluteMax: 16,
          unitKey: 'cap.unit.ringe',
          requiredWidthMm: g.lengthMm,
          requiredHeightMm: footprintH,
          slotPitchMm: Math.round(g.slotPitchMm),
          fits:
            g.fits &&
            g.lengthMm <= ctx.channelFreeMm &&
            Math.ceil(g.ringOuterDiameterMm) <= ctx.rowHeightMm,
        },
        material: {
          layerCount: g.paddingMm > 0 ? 3 : 2,
          effectiveBulkMm: Math.round(g.thicknessMm),
          requiresReinforcement: g.snapSpec !== null,
          hardwareSummaryKey: g.snapSpec === null ? 'hw.tieRibbon' : 'hw.snaps2',
        },
        compatibility: {
          foldCrossable: false,
          accessClearanceTopMm: 8,
          detachable: true,
          hasHardHardware: g.snapSpec !== null,
        },
        summaryKey: 'param.sum.rings',
        summaryValues: {
          ringe: g.ringCount,
          max: Math.min(16, g.maxRings),
          groesse: g.ringSize.size,
          // Deutsche Schreibweise: 17,2 mm (der Wert steht so auch in den Optionstexten)
          durchmesser: String(g.ringSize.innerDiameterMm).replace('.', ','),
          band: g.bandWidthMm,
          laenge: g.lengthMm,
        },
        ...(!g.fits
          ? {
              alternativeKey,
              alternativeValues: {
                max: Math.max(1, Math.min(16, g.maxRings)),
                reqW: Math.min(maxW, g.lengthMm),
                maxH: footprintH,
                maxW,
                durchmesser: g.ringSize.innerDiameterMm,
                maxPolsterung: g.maxPaddingMm,
                snap: g.snapCapMm ?? 0,
              },
            }
          : {}),
      };
    }

    case 'M10': {
      const footprint = moduleFootprintMm('M10', p);
      const w = footprint.w;
      const h = footprint.h;
      const paare = Math.max(1, Math.round(num(p.paare, 6)));
      const lochAbstand = num(p.lochAbstand, 10);
      const ohrringTyp = str(p.ohrringTyp, 'stecker');
      const befestigung = str(p.befestigung, 'druckknopf');
      const ec = earringCapacity(w, paare, lochAbstand, ohrringTyp, befestigung);
      const maxH = earringMaxHeightMm(ohrringTyp);
      const maxW = PRACTICE.earringMaxFunctionalWidthMm;
      const fits =
        paare <= ec.maxPairs &&
        h <= maxH &&
        w <= maxW &&
        w <= ctx.channelFreeMm &&
        h <= ctx.rowHeightMm;
      return {
        typeId,
        functionClass: 'jewelry',
        outerWidthMm: w,
        outerHeightMm: h,
        usableWidthMm: ec.usableW,
        usableHeightMm: Math.min(h, maxH),
        attachmentZoneXMm: ec.endZone,
        attachmentZoneYMm: 6,
        minFunctionalWidthMm: ec.requiredWidth,
        maxFunctionalWidthMm: maxW,
        minFunctionalHeightMm: 22,
        maxFunctionalHeightMm: maxH,
        capacity: {
          current: paare,
          maxAtCurrentSize: Math.min(16, ec.maxPairs),
          absoluteMax: 16,
          unitKey: 'cap.unit.paare',
          requiredWidthMm: ec.requiredWidth,
          requiredHeightMm: Math.min(h, maxH),
          slotPitchMm: ec.pitch,
          fits,
        },
        material: {
          layerCount: 3,
          effectiveBulkMm: befestigung === 'druckknopf' ? 8 : 6,
          requiresReinforcement: true,
          hardwareSummaryKey: befestigung === 'druckknopf' ? 'hw.snaps2' : 'hw.none',
        },
        compatibility: {
          foldCrossable: false,
          accessClearanceTopMm: 6,
          detachable: befestigung === 'druckknopf',
          hasHardHardware: befestigung === 'druckknopf',
        },
        summaryKey: 'param.sum.earrings',
        summaryValues: { paare, max: Math.min(16, ec.maxPairs), nutzB: ec.usableW, rand: ec.endZone },
        ...(!fits
          ? {
              alternativeKey:
                h > maxH
                  ? 'param.alt.earringHeight'
                  : w > maxW
                    ? 'param.alt.splitEarringBar'
                    : 'param.alt.earringCapacity',
              alternativeValues: {
                max: Math.max(1, Math.min(16, ec.maxPairs)),
                reqW: Math.min(maxW, ec.requiredWidth),
                maxH,
                maxW,
              },
            }
          : {}),
      };
    }

    case 'M11': {
      const footprint = moduleFootprintMm('M11', p);
      const w = footprint.w;
      const h = footprint.h;
      const haken = Math.max(1, Math.round(num(p.haken, 5)));
      const halterArt = str(p.halterArt, 'haken');
      const endZone = PRACTICE.chainEndZoneMm;
      const usableW = Math.max(0, w - 2 * endZone);
      const pitch = Math.round(usableW / haken);
      const maxChains = Math.max(1, Math.min(9, Math.floor(usableW / PRACTICE.minChainPitchMm)));
      const reqW = 2 * endZone + haken * PRACTICE.minChainPitchMm;
      const catchH = Math.round(clamp(h * 0.38, 26, 65));
      const fits =
        haken <= maxChains &&
        h >= 60 &&
        w <= ctx.channelFreeMm &&
        h <= ctx.rowHeightMm;
      return {
        typeId,
        functionClass: 'jewelry',
        outerWidthMm: w,
        outerHeightMm: h,
        usableWidthMm: usableW,
        usableHeightMm: Math.max(0, h - 18),
        attachmentZoneXMm: endZone,
        attachmentZoneYMm: 12,
        minFunctionalWidthMm: reqW,
        maxFunctionalWidthMm: 260,
        minFunctionalHeightMm: 60,
        maxFunctionalHeightMm: 300,
        capacity: {
          current: haken,
          maxAtCurrentSize: maxChains,
          absoluteMax: 9,
          unitKey: 'cap.unit.ketten',
          requiredWidthMm: reqW,
          requiredHeightMm: 60,
          slotPitchMm: pitch,
          fits,
        },
        material: {
          layerCount: 2,
          effectiveBulkMm: halterArt === 'schlaufen' ? 8 : 10,
          requiresReinforcement: true,
          hardwareSummaryKey: halterArt === 'schlaufen' ? 'hw.loops' : 'hw.hooks',
        },
        compatibility: {
          foldCrossable: false,
          accessClearanceTopMm: 6,
          detachable: false,
          hasHardHardware: halterArt !== 'schlaufen',
        },
        summaryKey: 'param.sum.chains',
        summaryValues: { haken, max: maxChains, abstand: pitch, tasche: catchH },
        ...(!fits ? { alternativeKey: 'param.alt.chains', alternativeValues: { max: maxChains, reqW } } : {}),
      };
    }

    case 'M12': {
      const footprint = moduleFootprintMm('M12', p);
      const w = footprint.w;
      const h = footprint.h;
      const rawSections = Math.round(num(p.sections, 2));
      const n = Math.max(1, rawSections);
      const schraeg = bool(p.schraeg, true);
      const layout = dividedSectionLayout({
        widthMm: w,
        sections: n,
        gapMm: 0,
        minPitchMm: PRACTICE.minSectionMm,
        minSections: 1,
        maxSections: 6,
      });
      const maxN = layout.maxSectionsAtWidth;
      const minH = schraeg ? 55 : 40;
      const fits =
        rawSections >= 1 &&
        rawSections <= 6 &&
        layout.fitsWidth &&
        h >= minH &&
        w <= ctx.channelFreeMm &&
        h <= ctx.rowHeightMm;
      return {
        typeId,
        functionClass: 'holder',
        outerWidthMm: w,
        outerHeightMm: h,
        usableWidthMm: layout.usableWidthMm,
        usableHeightMm: schraeg ? Math.round(h * 0.72) : Math.max(0, h - 10),
        attachmentZoneXMm: 3,
        attachmentZoneYMm: 8,
        minFunctionalWidthMm: layout.requiredWidthMm,
        maxFunctionalWidthMm: 200,
        minFunctionalHeightMm: minH,
        maxFunctionalHeightMm: 300,
        capacity: {
          current: n,
          maxAtCurrentSize: maxN,
          absoluteMax: 6,
          unitKey: 'cap.unit.faecher',
          requiredWidthMm: layout.requiredWidthMm,
          requiredHeightMm: minH,
          slotPitchMm: layout.pitchDisplayMm,
          slotPitchExactMm: layout.pitchExactMm,
          fits,
        },
        material: {
          layerCount: 2,
          effectiveBulkMm: 7,
          requiresReinforcement: false,
          hardwareSummaryKey: 'hw.none',
        },
        compatibility: {
          foldCrossable: false,
          accessClearanceTopMm: 14,
          detachable: false,
          hasHardHardware: false,
        },
        summaryKey: 'param.sum.sections',
        summaryValues: { anzahl: n, fachB: layout.pitchDisplayMm, max: maxN },
        ...(!fits ? { alternativeKey: 'param.alt.reduceSections', alternativeValues: { max: maxN, reqW: layout.requiredWidthMm } } : {}),
      };
    }

    case 'M13': {
      const footprint = moduleFootprintMm('M13', p);
      const w = footprint.w;
      const h = footprint.h;
      const knopf = bool(p.knopf, true);
      const fits = h >= 35 && w <= ctx.channelFreeMm && h <= ctx.rowHeightMm;
      return {
        typeId,
        functionClass: 'flap',
        outerWidthMm: w,
        outerHeightMm: h,
        usableWidthMm: Math.max(0, w - 8),
        usableHeightMm: Math.max(0, h - 10),
        attachmentZoneXMm: 4,
        attachmentZoneYMm: 10,
        minFunctionalWidthMm: 60,
        maxFunctionalWidthMm: 300,
        minFunctionalHeightMm: 35,
        maxFunctionalHeightMm: 260,
        capacity: {
          current: 1,
          maxAtCurrentSize: 1,
          absoluteMax: 1,
          unitKey: 'cap.unit.klappe',
          requiredWidthMm: 60,
          requiredHeightMm: 35,
          fits,
        },
        material: {
          layerCount: 2,
          effectiveBulkMm: knopf ? 5 : 4,
          requiresReinforcement: true,
          hardwareSummaryKey: knopf ? 'hw.snap1' : 'hw.none',
        },
        compatibility: {
          foldCrossable: false,
          accessClearanceTopMm: 0,
          detachable: false,
          hasHardHardware: knopf,
        },
        summaryKey: 'param.sum.flap',
        summaryValues: { breite: w, hoehe: h },
      };
    }

    case 'M14': {
      const footprint = moduleFootprintMm('M14', p);
      const w = footprint.w;
      const h = footprint.h;
      const mitZug = bool(p.mitZug, true);
      const tunnel = mitZug ? 18 : 10;
      const usableH = Math.max(0, h - tunnel);
      const opening = mitZug ? Math.round(Math.max(0, w - 8) * 0.72) : Math.max(0, w - 8);
      const volumeCm3 = Math.round((Math.max(0, w - 8) * usableH * 14) / 1000);
      return {
        typeId,
        functionClass: 'pocket',
        outerWidthMm: w,
        outerHeightMm: h,
        usableWidthMm: Math.max(0, w - 8),
        usableHeightMm: usableH,
        attachmentZoneXMm: 4,
        attachmentZoneYMm: Math.round(tunnel / 2),
        minFunctionalWidthMm: 40,
        maxFunctionalWidthMm: 260,
        minFunctionalHeightMm: mitZug ? 38 : 30,
        maxFunctionalHeightMm: 260,
        capacity: {
          current: 1,
          maxAtCurrentSize: 1,
          absoluteMax: 1,
          unitKey: 'cap.unit.beutel',
          requiredWidthMm: 40,
          requiredHeightMm: mitZug ? 38 : 30,
          openingWidthMm: opening,
          volumeCm3,
          fits: usableH >= 18 && w <= ctx.channelFreeMm && h <= ctx.rowHeightMm,
        },
        material: {
          layerCount: 2,
          effectiveBulkMm: mitZug ? 10 : 8,
          requiresReinforcement: false,
          hardwareSummaryKey: mitZug ? 'hw.elastic' : 'hw.none',
        },
        compatibility: {
          foldCrossable: false,
          accessClearanceTopMm: 8,
          detachable: false,
          hasHardHardware: false,
        },
        summaryKey: 'param.sum.pouch',
        summaryValues: { oeffnung: opening, nutzH: usableH, vol: volumeCm3 },
      };
    }

    case 'M15': {
      const footprint = moduleFootprintMm('M15', p);
      const w = footprint.w;
      const h = footprint.h;
      const dia = Math.max(0, Math.min(w, h) - 8);
      const ratio = Math.max(w, h) / Math.max(1, Math.min(w, h));
      const fits = ratio <= 2.2 && dia >= 18 && w <= ctx.channelFreeMm && h <= ctx.rowHeightMm;
      return {
        typeId,
        functionClass: 'holder',
        outerWidthMm: w,
        outerHeightMm: h,
        usableWidthMm: Math.max(0, w - 8),
        usableHeightMm: Math.max(0, h - 8),
        attachmentZoneXMm: 4,
        attachmentZoneYMm: 4,
        minFunctionalWidthMm: 30,
        maxFunctionalWidthMm: 120,
        minFunctionalHeightMm: 25,
        maxFunctionalHeightMm: 100,
        capacity: {
          current: 1,
          maxAtCurrentSize: 1,
          absoluteMax: 1,
          unitKey: 'cap.unit.rolle',
          requiredWidthMm: 30,
          requiredHeightMm: 25,
          openingWidthMm: dia,
          fits,
        },
        material: {
          layerCount: 2,
          effectiveBulkMm: 14,
          requiresReinforcement: false,
          hardwareSummaryKey: 'hw.none',
        },
        compatibility: {
          foldCrossable: false,
          accessClearanceTopMm: 8,
          detachable: false,
          hasHardHardware: false,
        },
        summaryKey: 'param.sum.tape',
        summaryValues: { dia },
        ...(!fits ? { alternativeKey: 'param.alt.roundRatio', alternativeValues: { dia } } : {}),
      };
    }

    case 'M16': {
      const footprint = moduleFootprintMm('M16', p);
      const w = footprint.w;
      const l = footprint.h;
      const maxLen = Math.max(0, l - 15);
      const maxHandle = Math.max(0, w - 8);
      const fits = w >= 32 && l >= 80 && w <= ctx.channelFreeMm && l <= ctx.rowHeightMm;
      return {
        typeId,
        functionClass: 'holder',
        outerWidthMm: w,
        outerHeightMm: l,
        usableWidthMm: maxHandle,
        usableHeightMm: maxLen,
        attachmentZoneXMm: 4,
        attachmentZoneYMm: 10,
        minFunctionalWidthMm: 32,
        maxFunctionalWidthMm: 110,
        minFunctionalHeightMm: 80,
        maxFunctionalHeightMm: 260,
        capacity: {
          current: 1,
          maxAtCurrentSize: 1,
          absoluteMax: 1,
          unitKey: 'cap.unit.schere',
          requiredWidthMm: 32,
          requiredHeightMm: 80,
          openingWidthMm: maxHandle,
          fits,
        },
        material: {
          layerCount: 3,
          effectiveBulkMm: 9,
          requiresReinforcement: true,
          hardwareSummaryKey: 'hw.none',
        },
        compatibility: {
          foldCrossable: false,
          accessClearanceTopMm: 14,
          detachable: false,
          hasHardHardware: false,
        },
        summaryKey: 'param.sum.scissor',
        summaryValues: { laenge: maxLen, griff: maxHandle },
        ...(!fits ? { alternativeKey: 'param.alt.scissorWidth', alternativeValues: { minW: 32 } } : {}),
      };
    }

    case 'M17': {
      const footprint = moduleFootprintMm('M17', p);
      const w = num(p.breite, 150);
      const h = footprint.h;
      const blende = num(p.blendenHoehe, 18);
      const depth = contentDepthMm(p, 'inhaltTiefe', 8);
      const mat = str(p.fensterMaterial, 'vinyl');
      const opening = zipOpeningWidthMm(w);
      const winH = Math.max(0, h - 2 * blende - 8);
      const volumeCm3 = Math.round((Math.max(0, w - 12) * Math.max(0, h - 16) * Math.max(8, depth || 10)) / 1000);
      const minW = Math.max(PRACTICE.minZipMm, 2 * PRACTICE.zipEndTabMm + PRACTICE.zipSliderParkingMm + PRACTICE.minZipOpeningMm);
      const minH = 2 * blende + 32;
      const fits =
        w >= PRACTICE.minZipMm &&
        opening >= PRACTICE.minZipOpeningMm &&
        winH >= 24 &&
        footprint.w <= ctx.channelFreeMm &&
        h <= ctx.rowHeightMm;
      return {
        typeId,
        functionClass: 'pocket',
        outerWidthMm: footprint.w,
        outerHeightMm: h,
        usableWidthMm: opening,
        usableHeightMm: winH,
        attachmentZoneXMm: PRACTICE.zipEndTabMm,
        attachmentZoneYMm: blende,
        minFunctionalWidthMm: minW + depth,
        maxFunctionalWidthMm: 300 + depth,
        minFunctionalHeightMm: minH,
        maxFunctionalHeightMm: 240,
        capacity: {
          current: 1,
          maxAtCurrentSize: 1,
          absoluteMax: 1,
          unitKey: 'cap.unit.sichtfach',
          requiredWidthMm: minW + depth,
          requiredHeightMm: minH,
          openingWidthMm: opening,
          volumeCm3,
          fits,
        },
        material: {
          layerCount: 2,
          effectiveBulkMm: 8 + Math.round(depth * 0.4),
          requiresReinforcement: false,
          hardwareSummaryKey: mat === 'netz' ? 'hw.zipMesh' : 'hw.zipVinyl',
        },
        compatibility: {
          foldCrossable: false,
          accessClearanceTopMm: 6,
          detachable: false,
          hasHardHardware: true,
        },
        summaryKey: 'param.sum.windowZip',
        summaryValues: { oeffnung: opening, fensterH: winH, vol: volumeCm3 },
        ...(!fits ? { alternativeKey: 'param.alt.windowZip', alternativeValues: { minW, minH } } : {}),
      };
    }

    case 'M18': {
      const w = num(p.breite, 140);
      const stufen = Math.round(clamp(num(p.stufen, 3), 2, 4));
      const frontH = num(p.vorderHoehe, 68);
      const step = num(p.stufenVersatz, 24);
      const totalH = tieredPocketHeightMm(p);
      const usableW = Math.max(0, w - 10);
      const fits =
        usableW >= 40 &&
        step >= 15 &&
        stufen <= 4 &&
        w <= ctx.channelFreeMm &&
        totalH <= ctx.rowHeightMm;
      return {
        typeId,
        functionClass: 'pocket',
        outerWidthMm: w,
        outerHeightMm: totalH,
        usableWidthMm: usableW,
        usableHeightMm: frontH,
        attachmentZoneXMm: 5,
        attachmentZoneYMm: 6,
        minFunctionalWidthMm: 60,
        maxFunctionalWidthMm: 280,
        minFunctionalHeightMm: totalH,
        maxFunctionalHeightMm: totalH,
        capacity: {
          current: stufen,
          maxAtCurrentSize: 4,
          absoluteMax: 4,
          unitKey: 'cap.unit.stufen',
          requiredWidthMm: 60,
          requiredHeightMm: totalH,
          openingWidthMm: usableW,
          slotPitchMm: step,
          fits,
        },
        material: {
          layerCount: stufen + 1,
          effectiveBulkMm: 3 + Math.round(stufen * 2.5),
          requiresReinforcement: stufen >= 3,
          hardwareSummaryKey: 'hw.biasTrim',
        },
        compatibility: {
          foldCrossable: false,
          accessClearanceTopMm: 14,
          detachable: false,
          hasHardHardware: false,
        },
        summaryKey: 'param.sum.tiered',
        summaryValues: { stufen, versatz: step, hoehe: totalH },
      };
    }

    case 'M19': {
      const art = str(p.bindeArt, 'knoten');
      const bw = num(p.bandbreite, 16);
      const laenge = num(p.laenge, 240);
      const minLen = tieMinLengthMm(art, ctx);
      const count = art === 'knoten' ? 2 : 1;
      const w = 24;
      const h = Math.max(24, bw + 14);
      const fits = laenge >= minLen;
      return {
        typeId,
        functionClass: 'closure',
        outerWidthMm: w,
        outerHeightMm: h,
        usableWidthMm: bw,
        usableHeightMm: laenge,
        attachmentZoneXMm: 12,
        attachmentZoneYMm: 7,
        minFunctionalWidthMm: w,
        maxFunctionalWidthMm: w,
        minFunctionalHeightMm: h,
        maxFunctionalHeightMm: h,
        capacity: {
          current: count,
          maxAtCurrentSize: 2,
          absoluteMax: 2,
          unitKey: 'cap.unit.baender',
          requiredWidthMm: w,
          requiredHeightMm: h,
          fits,
        },
        material: {
          layerCount: 2,
          effectiveBulkMm: 2,
          requiresReinforcement: true,
          hardwareSummaryKey: 'hw.tieRibbon',
        },
        compatibility: {
          foldCrossable: true,
          accessClearanceTopMm: 0,
          detachable: false,
          hasHardHardware: false,
        },
        summaryKey: 'param.sum.tie',
        summaryValues: { anzahl: count, laenge, minLen },
        ...(!fits ? { alternativeKey: 'param.alt.tieLength', alternativeValues: { minLen } } : {}),
      };
    }

    case 'M20': {
      const art = str(p.griffArt, 'tragegriff');
      const bw = num(p.bandbreite, 22);
      const arc = num(p.bogenLaenge, 175);
      const fp = handleFootprintMm(p);
      const minArc = art === 'tragegriff' ? PRACTICE.minCarryHandleArcMm : 80;
      const maxArc = art === 'tragegriff' ? 260 : 140;
      const fits =
        arc >= minArc &&
        arc <= maxArc &&
        (art !== 'tragegriff' || bw >= 16) &&
        fp.w <= ctx.channelFreeMm &&
        fp.h <= ctx.rowHeightMm;
      return {
        typeId,
        functionClass: 'closure',
        outerWidthMm: fp.w,
        outerHeightMm: fp.h,
        usableWidthMm: fp.gripSpan,
        usableHeightMm: bw,
        attachmentZoneXMm: PRACTICE.handleAnchorTabMm,
        attachmentZoneYMm: 6,
        minFunctionalWidthMm: fp.w,
        maxFunctionalWidthMm: fp.w,
        minFunctionalHeightMm: fp.h,
        maxFunctionalHeightMm: fp.h,
        capacity: {
          current: 1,
          maxAtCurrentSize: 1,
          absoluteMax: 1,
          unitKey: 'cap.unit.griff',
          requiredWidthMm: fp.w,
          requiredHeightMm: fp.h,
          openingWidthMm: fp.gripSpan,
          fits,
        },
        material: {
          layerCount: bool(p.verstaerkt, true) ? 3 : 2,
          effectiveBulkMm: 4,
          requiresReinforcement: true,
          hardwareSummaryKey: 'hw.webbing',
        },
        compatibility: {
          foldCrossable: false,
          // #111: Der Freiraum über einem Griff folgt der tatsächlichen
          // Griffgeometrie. Ein Tragegriff braucht Platz für die Hand über der
          // Bogenhöhe, ein Aufhänger nur die halbe Bandbreite — vorher stand
          // hier pauschal 0, sodass die V-G-26-Prüfung den Griff ganz übersprang.
          accessClearanceTopMm:
            art === 'tragegriff'
              ? Math.max(PRACTICE.minInsertClearanceMm, Math.round(bw / 2 + 12))
              : Math.max(6, Math.round(bw / 2)),
          detachable: false,
          hasHardHardware: false,
        },
        summaryKey: 'param.sum.handle',
        summaryValues: { weite: fp.gripSpan, zuschnitt: fp.cutLen },
        ...(!fits ? { alternativeKey: 'param.alt.handleArc', alternativeValues: { minArc, maxArc } } : {}),
      };
    }

    case 'M21': {
      const footprint = moduleFootprintMm('M21', p);
      const w = footprint.w;
      const h = footprint.h;
      const befestigung = str(p.befestigung, 'druckknopf');
      const kern = str(p.kernStaerke, 'mittel');
      const spiel = num(p.passformSpielMm, 8);
      const maxW = Math.max(80, Math.round(ctx.panelWidthMm - 2 * spiel));
      const maxH = Math.max(80, Math.round(ctx.panelHeightMm - 2 * spiel));
      const areaCm2 = Math.round((2 * Math.max(0, w - 16) * Math.max(0, h - 16)) / 100);
      const bulk = insertBulkMm(kern);
      const fits =
        w <= maxW &&
        h <= maxH &&
        spiel >= PRACTICE.minInsertClearanceMm &&
        w <= ctx.channelFreeMm &&
        h <= ctx.rowHeightMm;
      return {
        typeId,
        functionClass: 'insert',
        outerWidthMm: w,
        outerHeightMm: h,
        usableWidthMm: Math.max(0, w - 16),
        usableHeightMm: Math.max(0, h - 16),
        attachmentZoneXMm: 12,
        attachmentZoneYMm: 8,
        minFunctionalWidthMm: 80,
        maxFunctionalWidthMm: maxW,
        minFunctionalHeightMm: 80,
        maxFunctionalHeightMm: maxH,
        capacity: {
          current: 2,
          maxAtCurrentSize: 2,
          absoluteMax: 2,
          unitKey: 'cap.unit.seiten',
          requiredWidthMm: 80,
          requiredHeightMm: 80,
          volumeCm3: areaCm2,
          fits,
        },
        material: {
          layerCount: 3,
          effectiveBulkMm: bulk,
          requiresReinforcement: true,
          hardwareSummaryKey: befestigung === 'klett' ? 'hw.velcro' : 'hw.snaps2',
        },
        compatibility: {
          foldCrossable: false,
          accessClearanceTopMm: 6,
          detachable: true,
          hasHardHardware: befestigung === 'druckknopf',
        },
        summaryKey: 'param.sum.insert',
        summaryValues: { flaeche: areaCm2, dicke: bulk, spiel },
        ...(!fits ? { alternativeKey: 'param.alt.insertFit', alternativeValues: { maxW, maxH } } : {}),
      };
    }

    case 'M22': {
      const count = Math.max(1, Math.round(num(p.anzahl, 1)));
      const dia = num(p.kappenDurchmesser, 12);
      const lw = num(p.laschenBreite, 26);
      const ll = num(p.laschenLaenge, 72);
      const spine = ctx.spineWidthMm ?? 0;
      const minW = Math.ceil(dia + 2 * PRACTICE.snapEdgeMarginMm + 6);
      const minReach = spine > 0 ? spine + dia + PRACTICE.buttonTabMarginMm : 35;
      const w = lw + PRACTICE.closureAnchorSeamMm;
      const fits = lw >= minW && ll >= minReach;
      return {
        typeId,
        functionClass: 'closure',
        outerWidthMm: w,
        outerHeightMm: ll,
        usableWidthMm: lw,
        usableHeightMm: ll,
        attachmentZoneXMm: PRACTICE.closureAnchorSeamMm,
        attachmentZoneYMm: 6,
        minFunctionalWidthMm: minW + PRACTICE.closureAnchorSeamMm,
        maxFunctionalWidthMm: 55 + PRACTICE.closureAnchorSeamMm,
        minFunctionalHeightMm: minReach,
        maxFunctionalHeightMm: 180,
        capacity: {
          current: count,
          maxAtCurrentSize: 2,
          absoluteMax: 2,
          unitKey: 'cap.unit.verschluss',
          requiredWidthMm: minW + PRACTICE.closureAnchorSeamMm,
          requiredHeightMm: minReach,
          fits,
        },
        material: {
          layerCount: 3,
          effectiveBulkMm: 3,
          requiresReinforcement: true,
          hardwareSummaryKey: count > 1 ? 'hw.snaps2' : 'hw.snap1',
        },
        compatibility: {
          foldCrossable: true,
          accessClearanceTopMm: 0,
          detachable: false,
          hasHardHardware: true,
        },
        summaryKey: 'param.sum.snapClosure',
        summaryValues: { anzahl: count, kappe: Math.round(dia), lasche: Math.round(ll) },
      };
    }

    case 'M23': {
      const dia = num(p.magnetDurchmesser, 14);
      const lw = num(p.laschenBreite, 30);
      const ll = num(p.laschenLaenge, 74);
      const spine = ctx.spineWidthMm ?? 0;
      const minW = Math.ceil(dia + 12);
      const minReach = spine > 0 ? spine + dia + 14 : 40;
      const w = lw + PRACTICE.closureAnchorSeamMm;
      const fits = lw >= minW && ll >= minReach;
      return {
        typeId,
        functionClass: 'closure',
        outerWidthMm: w,
        outerHeightMm: ll,
        usableWidthMm: lw,
        usableHeightMm: ll,
        attachmentZoneXMm: PRACTICE.closureAnchorSeamMm,
        attachmentZoneYMm: 8,
        minFunctionalWidthMm: minW + PRACTICE.closureAnchorSeamMm,
        maxFunctionalWidthMm: 56 + PRACTICE.closureAnchorSeamMm,
        minFunctionalHeightMm: minReach,
        maxFunctionalHeightMm: 180,
        capacity: {
          current: 1,
          maxAtCurrentSize: 1,
          absoluteMax: 1,
          unitKey: 'cap.unit.verschluss',
          requiredWidthMm: minW + PRACTICE.closureAnchorSeamMm,
          requiredHeightMm: minReach,
          fits,
        },
        material: {
          layerCount: 3,
          effectiveBulkMm: 4,
          requiresReinforcement: true,
          hardwareSummaryKey: 'hw.magnet',
        },
        compatibility: {
          foldCrossable: true,
          accessClearanceTopMm: 0,
          detachable: false,
          hasHardHardware: true,
        },
        summaryKey: 'param.sum.magnetClosure',
        summaryValues: { magnet: Math.round(dia), lasche: Math.round(ll) },
      };
    }

    case 'M24': {
      const bw = num(p.bandbreite, 20);
      const ll = num(p.laschenLaenge, 85);
      const spine = ctx.spineWidthMm ?? 0;
      const minReach = spine > 0 ? spine + 34 : 45;
      const w = bw + 12;
      const fits = bw >= 15 && ll >= minReach;
      return {
        typeId,
        functionClass: 'closure',
        outerWidthMm: w,
        outerHeightMm: ll,
        usableWidthMm: bw,
        usableHeightMm: ll,
        attachmentZoneXMm: 12,
        attachmentZoneYMm: 6,
        minFunctionalWidthMm: 27,
        maxFunctionalWidthMm: 44,
        minFunctionalHeightMm: minReach,
        maxFunctionalHeightMm: 200,
        capacity: {
          current: 1,
          maxAtCurrentSize: 1,
          absoluteMax: 1,
          unitKey: 'cap.unit.verschluss',
          requiredWidthMm: 27,
          requiredHeightMm: minReach,
          fits,
        },
        material: {
          layerCount: 2,
          effectiveBulkMm: 5,
          requiresReinforcement: true,
          hardwareSummaryKey: 'hw.toggleBuckle',
        },
        compatibility: {
          foldCrossable: true,
          accessClearanceTopMm: 0,
          detachable: false,
          hasHardHardware: true,
        },
        summaryKey: 'param.sum.toggleClosure',
        summaryValues: { breite: Math.round(bw), lasche: Math.round(ll) },
      };
    }

    case 'M25': {
      const bw = num(p.riemenBreite, 20);
      const rl = num(p.riemenLaenge, 120);
      const adj = num(p.verstellweg, 35);
      const spine = ctx.spineWidthMm ?? 0;
      const minReach = spine + adj + 35;
      const w = bw + 12;
      const h = Math.min(95, Math.max(32, Math.round(rl * 0.55)));
      const fits = rl >= minReach;
      return {
        typeId,
        functionClass: 'closure',
        outerWidthMm: w,
        outerHeightMm: h,
        usableWidthMm: bw,
        usableHeightMm: rl,
        attachmentZoneXMm: 12,
        attachmentZoneYMm: 8,
        minFunctionalWidthMm: 26,
        maxFunctionalWidthMm: 44,
        minFunctionalHeightMm: 32,
        maxFunctionalHeightMm: 95,
        capacity: {
          current: 1,
          maxAtCurrentSize: 1,
          absoluteMax: 1,
          unitKey: 'cap.unit.verschluss',
          requiredWidthMm: 26,
          requiredHeightMm: 32,
          fits,
        },
        material: {
          layerCount: 2,
          effectiveBulkMm: 5,
          requiresReinforcement: true,
          hardwareSummaryKey: 'hw.buckle',
        },
        compatibility: {
          foldCrossable: true,
          accessClearanceTopMm: 0,
          detachable: false,
          hasHardHardware: true,
        },
        summaryKey: 'param.sum.buckleClosure',
        summaryValues: { breite: Math.round(bw), laenge: Math.round(rl), verstellweg: Math.round(adj) },
      };
    }

    case 'M26': {
      const count = Math.max(1, Math.round(num(p.anzahl, 2)));
      const bw = num(p.breite, 18);
      const ll = num(p.laenge, 32);
      const w = bw + 8;
      const fits = bw >= 12 && ll >= 20;
      return {
        typeId,
        functionClass: 'closure',
        outerWidthMm: w,
        outerHeightMm: ll,
        usableWidthMm: bw,
        usableHeightMm: ll,
        attachmentZoneXMm: 8,
        attachmentZoneYMm: 6,
        minFunctionalWidthMm: 20,
        maxFunctionalWidthMm: 38,
        minFunctionalHeightMm: 20,
        maxFunctionalHeightMm: 65,
        capacity: {
          current: count,
          maxAtCurrentSize: 2,
          absoluteMax: 2,
          unitKey: 'cap.unit.laschen',
          requiredWidthMm: 20,
          requiredHeightMm: 20,
          fits,
        },
        material: {
          layerCount: 2,
          effectiveBulkMm: 2,
          requiresReinforcement: false,
          hardwareSummaryKey: 'hw.none',
        },
        compatibility: {
          foldCrossable: true,
          accessClearanceTopMm: 0,
          detachable: false,
          hasHardHardware: false,
        },
        summaryKey: 'param.sum.zipPull',
        summaryValues: { anzahl: count, laenge: Math.round(ll) },
      };
    }

    case 'M27': {
      const w = num(p.breite, 140);
      const h = num(p.hoehe, 90);
      const rv = str(p.verschlussArt, 'steck') === 'rv';
      const usableW = Math.max(0, w - (rv ? 2 * PRACTICE.zipEndTabMm : 8));
      const usableH = Math.max(0, h - (rv ? 18 : 10));
      const vol = Math.round((usableW * usableH * 8) / 1000);
      const fits =
        (!rv || w >= PRACTICE.minZipMm) &&
        w >= 70 &&
        h >= 50 &&
        w <= ctx.channelFreeMm &&
        h <= ctx.rowHeightMm;
      return {
        typeId,
        functionClass: 'pocket',
        outerWidthMm: w,
        outerHeightMm: h,
        usableWidthMm: usableW,
        usableHeightMm: usableH,
        attachmentZoneXMm: 5,
        attachmentZoneYMm: 8,
        minFunctionalWidthMm: rv ? PRACTICE.minZipMm : 70,
        maxFunctionalWidthMm: 320,
        minFunctionalHeightMm: 50,
        maxFunctionalHeightMm: 240,
        capacity: {
          current: 1,
          maxAtCurrentSize: 1,
          absoluteMax: 1,
          unitKey: 'cap.unit.fach',
          requiredWidthMm: rv ? PRACTICE.minZipMm : 70,
          requiredHeightMm: 50,
          openingWidthMm: usableW,
          volumeCm3: vol,
          fits,
        },
        material: {
          layerCount: bool(p.gefuettert, true) ? 2 : 1,
          effectiveBulkMm: rv ? 5 : 3,
          requiresReinforcement: false,
          hardwareSummaryKey: rv ? 'hw.zipper' : 'hw.none',
        },
        compatibility: {
          foldCrossable: false,
          accessClearanceTopMm: rv ? 8 : 16,
          detachable: false,
          hasHardHardware: rv,
        },
        summaryKey: 'param.sum.pocket',
        summaryValues: { nutzB: usableW, nutzH: usableH, vol },
      };
    }
  }
}

// ─── Intelligente Konfigurator-Kopplung (keine stumme Skalierung) ────────────

/**
 * Wertet eine Parameteränderung im Konfigurator funktional-parametrisch aus:
 * - Steigt ein Kapazitäts- oder Typ-Parameter (z. B. Ringe, Ohrringpaare,
 *   Schlaufen, Fächer, Ketten, Ringtyp, Bindeart, Griffart), wird das abhängige
 *   Funktionsmaß intelligent innerhalb der konstruktiven Grenzen und verfügbaren
 *   Breite nachgeführt, statt das Modul stumm unbrauchbar zu quetschen.
 * - Ist der verfügbare Platz oder die konstruktive Obergrenze erreicht, wird
 *   transparent gemeldet, welches Limit erreicht wurde — keine stille Degradation.
 */
export function resolveParametricChange(
  typeId: ModuleTypeId,
  currentParams: Params,
  key: string,
  value: ParamValue,
  ctx: LayoutContext,
  maxAvailableWidthMm?: number,
): ParametricChangeResult {
  const next: Record<string, ParamValue> = { ...currentParams, [key]: value };
  const adjustments: ParametricAdjustment[] = [];
  const availW = maxAvailableWidthMm ?? Math.max(80, ctx.panelWidthMm - 2 * PRACTICE.edgeMarginMm);

  const growWidthIfNeeded = (reqW: number, maxFunctionalW: number, reasonKey: string): ParametricChangeResult => {
    const curW = num(next.breite, 0);
    if (curW >= reqW) return { params: next, adjustments };
    const limit = Math.min(maxFunctionalW, availW);
    if (reqW <= limit) {
      next.breite = Math.round(reqW);
      adjustments.push({ key: 'breite', from: curW, to: next.breite, reasonKey });
      return { params: next, adjustments };
    }
    if (limit > curW) {
      next.breite = Math.round(limit);
      adjustments.push({ key: 'breite', from: curW, to: next.breite, reasonKey });
    }
    return {
      params: next,
      adjustments,
      limitNoteKey: reqW > maxFunctionalW ? 'param.limit.functionalMax' : 'param.limit.panelSpace',
      limitNoteValues: { benoetigt: Math.round(reqW), max: Math.round(limit) },
    };
  };

  if (typeId === 'M09' && (key === 'ringe' || key === 'ringGroesse' || key === 'polsterung' || key === 'befestigung')) {
    // Länge und Höhe sind abgeleitet — nachgeführt wird ausschließlich die
    // Ringzahl, wenn die neue Ringgröße/Befestigung nicht mehr in die Grenzen passt.
    const g = ringBandMetrics(next);
    const maxBySpace = Math.max(
      0,
      Math.floor(
        (Math.min(PRACTICE.ringMaxFunctionalWidthMm, availW) - 2 * g.endZoneMm + PRACTICE.ringSlotGapMm) /
          (g.ringOuterDiameterMm + PRACTICE.ringSlotGapMm),
      ),
    );
    const limit = Math.max(1, Math.min(g.maxRings, maxBySpace));
    const requested = Math.max(1, Math.round(num(next.ringe, 6)));
    let limitNoteKey: ParametricChangeResult['limitNoteKey'];
    if (requested > limit) {
      next.ringe = limit;
      adjustments.push({ key: 'ringe', from: requested, to: limit, reasonKey: 'param.adj.ringCount' });
      limitNoteKey = requested > g.maxRings ? 'param.limit.functionalMax' : 'param.limit.panelSpace';
    }
    if (limitNoteKey) {
      return {
        params: next,
        adjustments,
        limitNoteKey,
        limitNoteValues: { benoetigt: Math.round(g.lengthMm), max: Math.round(Math.min(PRACTICE.ringMaxFunctionalWidthMm, availW)) },
      };
    }
    return { params: next, adjustments };
  }

  if (typeId === 'M10' && (key === 'paare' || key === 'lochAbstand' || key === 'ohrringTyp' || key === 'befestigung')) {
    const ec = earringCapacity(
      num(next.breite, 106),
      Math.max(1, Math.round(num(next.paare, 6))),
      num(next.lochAbstand, 12),
      str(next.ohrringTyp, 'stecker'),
      str(next.befestigung, 'druckknopf'),
    );
    return growWidthIfNeeded(ec.requiredWidth, PRACTICE.earringMaxFunctionalWidthMm, 'param.adj.earringLength');
  }

  if (typeId === 'M04' && (key === 'loops' || key === 'gegenstandBreite')) {
    const em = elasticMetrics(next);
    // `requiredWidthMm` liegt zwischen den Randnähten; die Modulbreite muss
    // zusätzlich die beiden Randnähte aufnehmen.
    return growWidthIfNeeded(
      em.requiredWidthMm + 2 * PRACTICE.channelEdgeSeamMm,
      300,
      'param.adj.elasticLength',
    );
  }

  if (typeId === 'M02' && (key === 'sections' || key === 'steg')) {
    const n = Math.max(2, Math.round(num(next.sections, 3)));
    const steg = num(next.steg, 0);
    const layout = dividedSectionLayout({
      widthMm: num(next.breite, 120),
      sections: n,
      gapMm: steg,
      minPitchMm: PRACTICE.minSectionMm,
      minSections: 2,
      maxSections: 12,
    });
    return growWidthIfNeeded(layout.requiredWidthMm, 300, 'param.adj.sectionWidth');
  }

  if (typeId === 'M11' && key === 'haken') {
    const haken = Math.max(1, Math.round(num(next.haken, 4)));
    const reqW = 2 * PRACTICE.chainEndZoneMm + haken * PRACTICE.minChainPitchMm;
    return growWidthIfNeeded(reqW, 260, 'param.adj.chainWidth');
  }

  if (typeId === 'M12' && key === 'sections') {
    const n = Math.max(1, Math.round(num(next.sections, 3)));
    const layout = dividedSectionLayout({
      widthMm: num(next.breite, 90),
      sections: n,
      gapMm: 0,
      minPitchMm: PRACTICE.minSectionMm,
      minSections: 1,
      maxSections: 6,
    });
    return growWidthIfNeeded(layout.requiredWidthMm, 200, 'param.adj.sectionWidth');
  }

  if (typeId === 'M19' && key === 'bindeArt') {
    const minLen = tieMinLengthMm(str(next.bindeArt, 'knoten'), ctx);
    const curL = num(next.laenge, 240);
    if (curL < minLen) {
      next.laenge = minLen;
      adjustments.push({ key: 'laenge', from: curL, to: minLen, reasonKey: 'param.adj.tieLength' });
    }
    return { params: next, adjustments };
  }

  if (typeId === 'M20' && key === 'griffArt') {
    const art = str(next.griffArt, 'tragegriff');
    const curArc = num(next.bogenLaenge, 175);
    const curBw = num(next.bandbreite, 22);
    if (art === 'tragegriff') {
      if (curArc < PRACTICE.minCarryHandleArcMm) {
        next.bogenLaenge = 175;
        adjustments.push({ key: 'bogenLaenge', from: curArc, to: 175, reasonKey: 'param.adj.handleArc' });
      }
      if (curBw < 16) {
        next.bandbreite = 22;
        adjustments.push({ key: 'bandbreite', from: curBw, to: 22, reasonKey: 'param.adj.handleWidth' });
      }
    } else if (curArc > 140) {
      next.bogenLaenge = 100;
      adjustments.push({ key: 'bogenLaenge', from: curArc, to: 100, reasonKey: 'param.adj.handleArc' });
    }
    return { params: next, adjustments };
  }

  return { params: next, adjustments };
}

export function moduleFunctionClass(typeId: ModuleTypeId): ModuleFunctionClass {
  switch (typeId) {
    case 'M01':
    case 'M02':
    case 'M03':
    case 'M14':
    case 'M17':
    case 'M18':
    case 'M27':
      return 'pocket';
    case 'M09':
    case 'M10':
    case 'M11':
      return 'jewelry';
    case 'M07':
    case 'M08':
    case 'M19':
    case 'M20':
    case 'M22':
    case 'M23':
    case 'M24':
    case 'M25':
    case 'M26':
      return 'closure';
    case 'M13':
      return 'flap';
    case 'M21':
      return 'insert';
    default:
      return 'holder';
  }
}
