/**
 * Eigenständige, deterministische 2D-Nesting-Engine für den Zuschnittplan (src/core/nesting.ts).
 *
 * Reine Domänenlogik ohne React-, Browser-, Zufalls- oder Zeit-Abhängigkeiten.
 * Alle Längenangaben sind ganzzahlige Millimeter (`Mm`).
 *
 * Strikte Trennung der drei Fachgrößen:
 *  A. Nahtzugabe (`seamAllowanceMm`): bereits in den Schnittteilmaßen (`w`, `h`) gegenüber
 *     der Netto-Nählinie (`netRect`) enthalten – wird hier niemals verändert oder doppelt addiert.
 *  B. Physischer Sicherheitsabstand (`gapMm`, Standard `PRACTICE.pieceGapMm = 10 mm`):
 *     echter Kontur-Mindestabstand zwischen benachbarten Schnittteilen auf dem Stoff.
 *  C. Verschnittprozentsatz (`wastePct`, Standard `PRACTICE.fabricWastePct = 22 %`):
 *     einmaliger Reservezuschlag (Einlauf, Anschnittbegradigung, Verschnittreserve) auf die
 *     aus dem realen 2D-Placement abgeleitete Netto-Stoffhöhe (`usedHeightMm`).
 */

import { clamp, mm, polygonArea, type Mm, type Point, type Rect } from './geometry';
import { PRACTICE } from './practice';
import type { GrainDirection, MaterialKind, PieceSpec } from './types';

export type FoldEdge = NonNullable<PieceSpec['foldEdge']>;
export type PieceRole = PieceSpec['role'];
export type NestingRotation = 0 | 90 | 180 | 270;

export type PieceContour =
  | { readonly kind: 'rect'; readonly w: Mm; readonly h: Mm }
  | { readonly kind: 'rounded-rect'; readonly w: Mm; readonly h: Mm; readonly radius: number }
  | { readonly kind: 'polygon'; readonly w: Mm; readonly h: Mm; readonly points: readonly Point[] };

export interface NestingPieceInput {
  readonly id: string;
  readonly nameKey?: string;
  /** Zuschnittbreite inkl. Nahtzugabe (mm). */
  readonly w: Mm;
  /** Zuschnitthöhe inkl. Nahtzugabe (mm). */
  readonly h: Mm;
  /** Netto-Nählinie relativ zu (0, 0) des ungedrehten Schnittteils. */
  readonly netRect?: Rect;
  /** Eckenradius der Außenkontur (mm), falls abgerundet. */
  readonly radius?: number;
  /** Optionale echte Polygonkontur in lokalen Koordinaten [0..w] × [0..h]. */
  readonly contour?: readonly Point[];
  /** Anzahl identischer Zuschnitt-Kopien dieses Eintrags. */
  readonly count: number;
  readonly material: MaterialKind;
  /**
   * Fadenlauf-Bindung:
   * - `'lengthwise'` / `'crosswise'` / `'bias'` / `undefined`: Orientierung gesperrt (`0°`),
   *   sofern nicht explizit über `allowRotation90` oder `allowedRotations` freigegeben.
   * - `'none'`: richtungsunabhängiges Material/Teil -> `0°` und `90°` erlaubt (sofern `!directionalFabric`).
   */
  readonly grain?: GrainDirection;
  /** Explizite Freigabe/Sperre für 90°-Drehung. Spiegelung ist grundsätzlich verboten. */
  readonly allowRotation90?: boolean;
  /** Explizite Liste erlaubter Drehungen (Vielfache von 90°, ohne Spiegelung). */
  readonly allowedRotations?: readonly NestingRotation[];
  readonly foldEdge?: FoldEdge;
  readonly role?: PieceRole;
  readonly sourceModuleId?: string;
  readonly sourcePieceIndex?: number;
  readonly spineLines?: readonly Mm[];
  readonly crossLines?: readonly Mm[];
  readonly zipV?: readonly Mm[];
  readonly zipH?: readonly Mm[];
  readonly placements?: readonly { readonly rect: Rect; readonly label: string }[];
}

export interface NestingOptions {
  readonly material?: MaterialKind;
  readonly fabricWidthMm: number;
  /** Optionale explizite Nutzbreite (mm). Standard: `floor(fabricWidthMm * usableRatio)`. */
  readonly usableWidthMm?: number;
  /** Optionaler expliziter Webkantenabzug je Seite (mm). */
  readonly selvedgeMarginMm?: number;
  /** Nutzbreiten-Anteil (Standard `PRACTICE.usableFabricRatio = 0.98`). */
  readonly usableRatio?: number;
  /** Physischer Mindestabstand zwischen Schnittteilkonturen (Standard `PRACTICE.pieceGapMm = 10`). */
  readonly gapMm?: number;
  /** Einmaliger Kauf-/Verschnittreserve-Zuschlag in % (Standard `PRACTICE.fabricWastePct = 22`). */
  readonly wastePct?: number;
  /** Stoff mit Strich/Richtungsmuster: sperrt alle Drehungen außer `0°`. */
  readonly directionalFabric?: boolean;
  /**
   * Verhalten für Teile, die in keiner zulässigen Orientierung in `usableWidthMm` passen:
   * - `'reject'` (Standard für reine Engine-Aufrufe): Teil wird nicht illegal platziert, sondern in
   *   `unplacedPieceIds` gemeldet (`valid = false`, `fitsInUsableWidth = false`).
   * - `'isolate-row'` (für interaktives Live-Feedback im Editor): übergroßes Teil erhält eine
   *   isolierte eigene Bahn mit vollem `gapMm`-Abstand nach oben/unten (`fitsWidth = false`,
   *   `fitsInUsableWidth = false`, `oversizedPieceIds` gesetzt).
   */
  readonly overflowPolicy?: 'reject' | 'isolate-row';
  /** Deterministisches Auswertungslimit für konturbasierte Feinplatzierung. */
  readonly maxEvaluations?: number;
}

export interface FabricBounds {
  readonly fabricWidthMm: Mm;
  readonly usableWidthMm: Mm;
  readonly selvedgeLeftMm: Mm;
  readonly selvedgeRightMm: Mm;
  readonly xMinMm: Mm;
  readonly xMaxMm: Mm;
}

export interface FabricLayoutRow {
  readonly index: number;
  readonly yMm: Mm;
  readonly heightMm: Mm;
  readonly usedWidthMm: Mm;
  readonly pieceCount: number;
}

export interface PlacedFabricPiece {
  readonly instanceKey: string;
  readonly pieceId: string;
  readonly nameKey: string;
  readonly sourcePieceIndex: number;
  readonly sourceModuleId?: string;
  readonly material: MaterialKind;
  readonly role: PieceRole;
  readonly copyIndex: number;
  readonly totalCopies: number;
  /** Jede platzierte Kopie im Nesting repräsentiert exakt 1 physisches Schnittteil. */
  readonly count: 1;
  /** Platzierte Außen-Bounding-Box in Stoffkoordinaten (mm). */
  readonly rect: Rect;
  /** Netto-Nählinie relativ zu `(rect.x, rect.y)` in gedrehter Orientierung (mm). */
  readonly netRect: Rect;
  readonly sourceWidthMm: Mm;
  readonly sourceHeightMm: Mm;
  readonly radius: number;
  readonly rotationDeg: NestingRotation;
  /** Resultierender Fadenlauf im Stoffkoordinatensystem. */
  readonly grain: GrainDirection;
  /** Resultierende Bruchkante im Stoffkoordinatensystem. */
  readonly foldEdge: FoldEdge;
  /** Gedrehte lokale Teilekontur in `[0..rect.w] × [0..rect.h]`. */
  readonly contour: PieceContour;
  /** Exakte Weltkoordinaten der Polygonkontur, falls `contour.kind === 'polygon'`. */
  readonly worldPolygon?: readonly Point[];
  readonly spineLines?: readonly Mm[];
  readonly crossLines?: readonly Mm[];
  readonly zipV?: readonly Mm[];
  readonly zipH?: readonly Mm[];
  readonly placements?: readonly { readonly rect: Rect; readonly label: string }[];
  /** 0-basierter Index der horizontalen Zuschnittbahn. */
  readonly rowIndex: number;
  /** `true`, wenn das Teil vollständig innerhalb `[xMinMm, xMaxMm]` liegt. */
  readonly fitsWidth: boolean;
}

export interface FabricPlan {
  readonly material: MaterialKind;
  readonly fabricWidthMm: Mm;
  readonly usableWidthMm: Mm;
  readonly selvedgeLeftMm: Mm;
  readonly selvedgeRightMm: Mm;
  readonly xMinMm: Mm;
  readonly xMaxMm: Mm;
  readonly gapMm: Mm;
  readonly usedHeightMm: Mm;
  readonly rows: number;
  readonly layoutRows: readonly FabricLayoutRow[];
  readonly pieces: readonly PlacedFabricPiece[];
  readonly unplacedPieceIds: readonly string[];
  readonly oversizedPieceIds: readonly string[];
  readonly fitsInUsableWidth: boolean;
  readonly valid: boolean;
  /** Kleinster real gemessener Konturabstand aller Teilepaare (`null` bei < 2 Teilen). */
  readonly verifiedMinGapMm: number | null;
  /** Summe der echten Schnittteilflächen (mm², inkl. Nahtzugabe). */
  readonly pieceAreaMm2: number;
  /** Beanspruchte Nutzfläche `usableWidthMm * usedHeightMm` (mm²). */
  readonly usableAreaMm2: number;
  /** Beanspruchte Brutto-Stofffläche `fabricWidthMm * usedHeightMm` (mm²). */
  readonly grossAreaMm2: number;
  /** Flächenausnutzung bezogen auf die Nutzfläche in % (0..100). */
  readonly utilizationPct: number;
  /** Geometrischer Layout-Restanteil innerhalb der Nutzfläche in % (`100 - utilizationPct`). */
  readonly geometricWastePct: number;
  /** Netto-Stoffverbrauch direkt aus `usedHeightMm` (m, auf 0.01 m aufgerundet). */
  readonly rawMeters: number;
  /** Einmaliger Reservezuschlag in % (getrennt von `gapMm` und `geometricWastePct`). */
  readonly wastePct: number;
  /** Zusätzliche Reservehöhe aus `wastePct` (mm). */
  readonly reserveMm: Mm;
  /** Zusätzliche Reservemeter (`meters - rawMeters`, m). */
  readonly reserveMeters: number;
  /** Empfohlene Kaufmenge inkl. `wastePct` (m, auf 0.01 m aufgerundet). */
  readonly meters: number;
  /** Gewählte Gewinner-Strategie des deterministischen Turniers. */
  readonly strategy: string;
  /** Anzahl ausgewerteter Kandidatenpositionen. */
  readonly evaluations: number;
}

export class NestingGeometryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NestingGeometryError';
  }
}

export interface PlacedContourShape {
  readonly rect: Rect;
  readonly contour: PieceContour;
  readonly worldPolygon?: readonly Point[];
}

const EPS = 1e-7;
const DEFAULT_MAX_EVALUATIONS = 25_000;
const VALID_ROTATIONS: readonly NestingRotation[] = [0, 90, 180, 270];

function ceilCentimetersToMeters(heightMm: number): number {
  if (heightMm <= 0) return 0;
  return Math.ceil((heightMm / 1000) * 100 - 1e-9) / 100;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Berechnet Nutzbreite und beidseitigen Webkantenabzug deterministisch in ganzzahligen `Mm`.
 * Standardregel des Projekts: `usableWidthMm = floor(fabricWidthMm * 0.98)`.
 */
export function computeFabricBounds(
  fabricWidthMm: number,
  options?: Pick<NestingOptions, 'usableWidthMm' | 'selvedgeMarginMm' | 'usableRatio'>,
): FabricBounds {
  if (!Number.isFinite(fabricWidthMm) || fabricWidthMm <= 0) {
    throw new NestingGeometryError(`Ungültige Stoffbreite: ${String(fabricWidthMm)} mm.`);
  }
  const totalW = mm(fabricWidthMm);
  if (totalW <= 0) {
    throw new NestingGeometryError(`Ungültige Stoffbreite nach Rundung: ${totalW} mm.`);
  }

  let usable: number;
  let left: number;
  let right: number;

  if (options?.usableWidthMm !== undefined) {
    if (!Number.isFinite(options.usableWidthMm) || options.usableWidthMm <= 0 || options.usableWidthMm > totalW) {
      throw new NestingGeometryError(
        `Ungültige Nutzbreite ${String(options.usableWidthMm)} mm bei Stoffbreite ${totalW} mm.`,
      );
    }
    usable = Math.floor(options.usableWidthMm);
    const deduction = totalW - usable;
    left = Math.floor(deduction / 2);
    right = deduction - left;
  } else if (options?.selvedgeMarginMm !== undefined) {
    if (!Number.isFinite(options.selvedgeMarginMm) || options.selvedgeMarginMm < 0) {
      throw new NestingGeometryError(`Ungültiger Webkantenabzug: ${String(options.selvedgeMarginMm)} mm.`);
    }
    const margin = Math.round(options.selvedgeMarginMm);
    if (margin * 2 >= totalW) {
      throw new NestingGeometryError(`Webkantenabzug (2 × ${margin} mm) überschreitet Stoffbreite ${totalW} mm.`);
    }
    left = margin;
    right = margin;
    usable = totalW - left - right;
  } else {
    const ratio = options?.usableRatio ?? PRACTICE.usableFabricRatio;
    if (!Number.isFinite(ratio) || ratio <= 0 || ratio > 1) {
      throw new NestingGeometryError(`Ungültiger Nutzbreiten-Faktor: ${String(ratio)}.`);
    }
    usable = Math.floor(totalW * ratio);
    if (usable <= 0) {
      throw new NestingGeometryError(`Berechnete Nutzbreite ist 0 mm für Stoffbreite ${totalW} mm.`);
    }
    const deduction = totalW - usable;
    left = Math.floor(deduction / 2);
    right = deduction - left;
  }

  return {
    fabricWidthMm: totalW,
    usableWidthMm: mm(usable),
    selvedgeLeftMm: mm(left),
    selvedgeRightMm: mm(right),
    xMinMm: mm(left),
    xMaxMm: mm(left + usable),
  };
}

/**
 * Prüft ein einzelnes Schnittteil auf geometrische Gültigkeit (endliche positive Maße,
 * gültige Stückzahl, selbstüberschneidungsfreie Polygonkontur falls angegeben).
 */
/** Präzisionspolitik (#56): Maße/Konturpunkte sind ganzzahlige Mm; Floats werden abgelehnt statt gerundet. */
export const isIntegerMm = (v: number): boolean => Number.isInteger(v);

export function validatePieceInput(piece: NestingPieceInput): string | null {
  if (!piece.id || typeof piece.id !== 'string') {
    return 'Schnittteil benötigt eine nicht-leere ID.';
  }
  if (!Number.isFinite(piece.w) || !Number.isFinite(piece.h) || piece.w <= 0 || piece.h <= 0) {
    return `Schnittteil "${piece.id}" hat ungültige Maße (${String(piece.w)} × ${String(piece.h)} mm).`;
  }
  if (!isIntegerMm(piece.w) || !isIntegerMm(piece.h)) {
    return `Schnittteil "${piece.id}" hat nicht-ganzzahlige Maße (${String(piece.w)} × ${String(piece.h)} mm) — die Engine arbeitet in ganzzahligen Millimetern (#56).`;
  }
  if (!Number.isFinite(piece.count) || piece.count < 0 || Math.floor(piece.count) !== piece.count) {
    return `Schnittteil "${piece.id}" hat eine ungültige Stückzahl (${String(piece.count)}).`;
  }
  if (piece.radius !== undefined && (!Number.isFinite(piece.radius) || piece.radius < 0)) {
    return `Schnittteil "${piece.id}" hat einen ungültigen Eckenradius (${String(piece.radius)} mm).`;
  }
  if (piece.contour !== undefined) {
    if (piece.contour.length < 3) {
      return `Polygonkontur von "${piece.id}" benötigt mindestens 3 Eckpunkte.`;
    }
    for (const pt of piece.contour) {
      if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
        return `Polygonkontur von "${piece.id}" enthält nicht-endliche Koordinaten.`;
      }
      if (!isIntegerMm(pt.x) || !isIntegerMm(pt.y)) {
        return `Polygonkontur von "${piece.id}" enthält nicht-ganzzahlige Koordinaten (${String(pt.x)}, ${String(pt.y)}) — keine stille Rundung vor der Kollisionsprüfung (#56).`;
      }
      if (pt.x < -EPS || pt.x > piece.w + EPS || pt.y < -EPS || pt.y > piece.h + EPS) {
        return `Polygonkontur von "${piece.id}" liegt außerhalb der Bounding-Box [0..${piece.w}] × [0..${piece.h}].`;
      }
    }
    const area = polygonArea(piece.contour);
    if (!Number.isFinite(area) || area <= 1e-3) {
      return `Polygonkontur von "${piece.id}" ist entartet (Fläche ${area} mm²).`;
    }
    if (polygonSelfIntersects(piece.contour)) {
      return `Polygonkontur von "${piece.id}" überschneidet sich selbst.`;
    }
  }
  return null;
}

function orient2d(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function onSegment(ax: number, ay: number, bx: number, by: number, px: number, py: number): boolean {
  return (
    px >= Math.min(ax, bx) - EPS &&
    px <= Math.max(ax, bx) + EPS &&
    py >= Math.min(ay, by) - EPS &&
    py <= Math.max(ay, by) + EPS &&
    Math.abs(orient2d(ax, ay, bx, by, px, py)) <= 1e-6
  );
}

function segmentsIntersectAny(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  const o1 = orient2d(ax, ay, bx, by, cx, cy);
  const o2 = orient2d(ax, ay, bx, by, dx, dy);
  const o3 = orient2d(cx, cy, dx, dy, ax, ay);
  const o4 = orient2d(cx, cy, dx, dy, bx, by);
  if (((o1 > EPS && o2 < -EPS) || (o1 < -EPS && o2 > EPS)) && ((o3 > EPS && o4 < -EPS) || (o3 < -EPS && o4 > EPS))) {
    return true;
  }
  return (
    onSegment(ax, ay, bx, by, cx, cy) ||
    onSegment(ax, ay, bx, by, dx, dy) ||
    onSegment(cx, cy, dx, dy, ax, ay) ||
    onSegment(cx, cy, dx, dy, bx, by)
  );
}

function segmentsProperlyCross(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  const o1 = orient2d(ax, ay, bx, by, cx, cy);
  const o2 = orient2d(ax, ay, bx, by, dx, dy);
  const o3 = orient2d(cx, cy, dx, dy, ax, ay);
  const o4 = orient2d(cx, cy, dx, dy, bx, by);
  return ((o1 > EPS && o2 < -EPS) || (o1 < -EPS && o2 > EPS)) && ((o3 > EPS && o4 < -EPS) || (o3 < -EPS && o4 > EPS));
}

function polygonSelfIntersects(points: readonly Point[]): boolean {
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const a0 = points[i]!;
    const a1 = points[(i + 1) % n]!;
    if (Math.hypot(a1.x - a0.x, a1.y - a0.y) <= EPS) return true;
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) {
        // Benachbarte Kanten dürfen sich nur im gemeinsamen Eckpunkt treffen, nicht zurückklappen.
        continue;
      }
      const b0 = points[j]!;
      const b1 = points[(j + 1) % n]!;
      if (segmentsIntersectAny(a0.x, a0.y, a1.x, a1.y, b0.x, b0.y, b1.x, b1.y)) {
        return true;
      }
    }
  }
  return false;
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-12) {
    return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  }
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return (px - cx) * (px - cx) + (py - cy) * (py - cy);
}

function pointOnPolygonBoundary(px: number, py: number, poly: readonly Point[]): boolean {
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % n]!;
    if (pointToSegmentDistSq(px, py, a.x, a.y, b.x, b.y) <= 1e-10) {
      return true;
    }
  }
  return false;
}

function pointStrictlyInPolygon(px: number, py: number, poly: readonly Point[]): boolean {
  if (pointOnPolygonBoundary(px, py, poly)) return false;
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const pi = poly[i]!;
    const pj = poly[j]!;
    const xi = pi.x;
    const yi = pi.y;
    const xj = pj.x;
    const yj = pj.y;
    const intersects = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/**
 * Findet deterministisch einen garantiert strikt im Inneren liegenden Punkt eines einfachen Polygons
 * über den Schwerpunkt eines gültigen Ohr-Dreiecks (Zwei-Ohren-Satz).
 */
function findInteriorPoint(poly: readonly Point[]): { readonly x: number; readonly y: number } {
  const n = poly.length;
  let signedArea2 = 0;
  for (let i = 0; i < n; i++) {
    const p = poly[i]!;
    const q = poly[(i + 1) % n]!;
    signedArea2 += p.x * q.y - q.x * p.y;
  }
  const orientSign = signedArea2 >= 0 ? 1 : -1;

  for (let i = 0; i < n; i++) {
    const prev = poly[(i + n - 1) % n]!;
    const curr = poly[i]!;
    const next = poly[(i + 1) % n]!;
    const turn = orient2d(prev.x, prev.y, curr.x, curr.y, next.x, next.y) * orientSign;
    if (turn <= 1e-6) continue;
    const cx = (prev.x + curr.x + next.x) / 3;
    const cy = (prev.y + curr.y + next.y) / 3;
    if (pointStrictlyInPolygon(cx, cy, poly)) {
      return { x: cx, y: cy };
    }
  }

  // Numerischer Fallback für extrem schmale Polygone: Kantenmittelpunkt minimal nach innen versetzen.
  for (let i = 0; i < n; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % n]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len <= 1e-6) continue;
    const nx = (-dy / len) * orientSign * 1e-3;
    const ny = (dx / len) * orientSign * 1e-3;
    const mx = (a.x + b.x) / 2 + nx;
    const my = (a.y + b.y) / 2 + ny;
    if (pointStrictlyInPolygon(mx, my, poly)) {
      return { x: mx, y: my };
    }
  }
  const first = poly[0]!;
  return { x: first.x, y: first.y };
}

function polygonsSignedDistance(polyA: readonly Point[], polyB: readonly Point[]): number {
  const nA = polyA.length;
  const nB = polyB.length;

  // 1. Echte Kantenschnitte -> strikte Innenraum-Kollision
  for (let i = 0; i < nA; i++) {
    const a0 = polyA[i]!;
    const a1 = polyA[(i + 1) % nA]!;
    for (let j = 0; j < nB; j++) {
      const b0 = polyB[j]!;
      const b1 = polyB[(j + 1) % nB]!;
      if (segmentsProperlyCross(a0.x, a0.y, a1.x, a1.y, b0.x, b0.y, b1.x, b1.y)) {
        return -1;
      }
    }
  }

  // 2. Eckpunkte oder Kantenmittelpunkte strikt im anderen Polygon -> Innenraum-Kollision
  for (let i = 0; i < nA; i++) {
    const a0 = polyA[i]!;
    const a1 = polyA[(i + 1) % nA]!;
    if (pointStrictlyInPolygon(a0.x, a0.y, polyB)) return -1;
    if (pointStrictlyInPolygon((a0.x + a1.x) / 2, (a0.y + a1.y) / 2, polyB)) return -1;
  }
  for (let j = 0; j < nB; j++) {
    const b0 = polyB[j]!;
    const b1 = polyB[(j + 1) % nB]!;
    if (pointStrictlyInPolygon(b0.x, b0.y, polyA)) return -1;
    if (pointStrictlyInPolygon((b0.x + b1.x) / 2, (b0.y + b1.y) / 2, polyA)) return -1;
  }

  // 3. Deckungsgleiche oder eingeschlossene Polygone (alle Ecken auf dem Rand)
  const intA = findInteriorPoint(polyA);
  if (pointStrictlyInPolygon(intA.x, intA.y, polyB)) return -1;
  const intB = findInteriorPoint(polyB);
  if (pointStrictlyInPolygon(intB.x, intB.y, polyA)) return -1;

  // 4. Teilweise überlappende kollineare Kanten mit gleichem Innenraum-Halbraum prüfen
  for (let i = 0; i < nA; i++) {
    const a0 = polyA[i]!;
    const a1 = polyA[(i + 1) % nA]!;
    for (let j = 0; j < nB; j++) {
      const b0 = polyB[j]!;
      const b1 = polyB[(j + 1) % nB]!;
      if (Math.abs(orient2d(a0.x, a0.y, a1.x, a1.y, b0.x, b0.y)) > 1e-6) continue;
      if (Math.abs(orient2d(a0.x, a0.y, a1.x, a1.y, b1.x, b1.y)) > 1e-6) continue;
      const dx = a1.x - a0.x;
      const dy = a1.y - a0.y;
      const len = Math.hypot(dx, dy);
      if (len <= 1e-6) continue;
      const ux = dx / len;
      const uy = dy / len;
      const tB0 = (b0.x - a0.x) * ux + (b0.y - a0.y) * uy;
      const tB1 = (b1.x - a0.x) * ux + (b1.y - a0.y) * uy;
      const lo = Math.max(0, Math.min(tB0, tB1));
      const hi = Math.min(len, Math.max(tB0, tB1));
      if (hi - lo > 1e-4) {
        const midT = (lo + hi) / 2;
        const mx = a0.x + ux * midT;
        const my = a0.y + uy * midT;
        const nx = -uy * 1e-3;
        const ny = ux * 1e-3;
        const pPlusInA = pointStrictlyInPolygon(mx + nx, my + ny, polyA);
        const probeX = pPlusInA ? mx + nx : mx - nx;
        const probeY = pPlusInA ? my + ny : my - ny;
        if (pointStrictlyInPolygon(probeX, probeY, polyA) && pointStrictlyInPolygon(probeX, probeY, polyB)) {
          return -1;
        }
      }
    }
  }

  // 5. Kein Innenraumschnitt -> exakte minimale euklidische Distanz aller Ecke-Kante-Paare
  let minDistSq = Number.POSITIVE_INFINITY;
  for (let i = 0; i < nA; i++) {
    const p = polyA[i]!;
    for (let j = 0; j < nB; j++) {
      const b0 = polyB[j]!;
      const b1 = polyB[(j + 1) % nB]!;
      const dSq = pointToSegmentDistSq(p.x, p.y, b0.x, b0.y, b1.x, b1.y);
      if (dSq < minDistSq) minDistSq = dSq;
    }
  }
  for (let j = 0; j < nB; j++) {
    const p = polyB[j]!;
    for (let i = 0; i < nA; i++) {
      const a0 = polyA[i]!;
      const a1 = polyA[(i + 1) % nA]!;
      const dSq = pointToSegmentDistSq(p.x, p.y, a0.x, a0.y, a1.x, a1.y);
      if (dSq < minDistSq) minDistSq = dSq;
    }
  }

  const dist = Math.sqrt(Math.max(0, minDistSq));
  return dist <= EPS ? 0 : dist;
}

function rectCore(rect: Rect, radius: number): { x0: number; y0: number; x1: number; y1: number; r: number } {
  const r = clamp(radius, 0, Math.min(rect.w, rect.h) / 2);
  return {
    x0: rect.x + r,
    y0: rect.y + r,
    x1: rect.x + rect.w - r,
    y1: rect.y + rect.h - r,
    r,
  };
}

function rectToWorldPolygon(rect: Rect): readonly Point[] {
  return [
    { x: rect.x, y: rect.y },
    { x: (rect.x + rect.w) as Mm, y: rect.y },
    { x: (rect.x + rect.w) as Mm, y: (rect.y + rect.h) as Mm },
    { x: rect.x, y: mm(rect.y + rect.h) },
  ];
}

function coreRectAsFloatPolygon(c: { x0: number; y0: number; x1: number; y1: number }): readonly Point[] {
  // Für r = min(w,h)/2 kann ein Kern zu einer Strecke entarten; dann 4 Punkte mit leichtem Offset vermeiden:
  const x1 = Math.max(c.x0 + 1e-4, c.x1);
  const y1 = Math.max(c.y0 + 1e-4, c.y1);
  return [
    { x: c.x0 as Mm, y: c.y0 as Mm },
    { x: x1 as Mm, y: c.y0 as Mm },
    { x: x1 as Mm, y: y1 as Mm },
    { x: c.x0 as Mm, y: y1 as Mm },
  ];
}

function translatePolygon(points: readonly Point[], dx: Mm, dy: Mm): readonly Point[] {
  // Exakt, ohne Rundung (#56): validierte ganzzahlige Eingabe + Versatz.
  return points.map((pt) => ({ x: (pt.x + dx) as Mm, y: (pt.y + dy) as Mm }));
}

/**
 * Exakte vorzeichenbehaftete Konturdistanz zweier platzierter Schnittteile (mm):
 * - `< 0` (`-1`): echte Innenraum-Überlappung (Kollision)
 * - `0`: Kanten/Bögen berühren sich exakt ohne Abstand
 * - `> 0`: exakter euklidischer Mindestabstand zwischen den realen Konturen
 */
export function minContourDistanceMm(a: PlacedContourShape, b: PlacedContourShape): number {
  const aIsPoly = a.contour.kind === 'polygon';
  const bIsPoly = b.contour.kind === 'polygon';

  if (!aIsPoly && !bIsPoly) {
    const rA = a.contour.kind === 'rounded-rect' ? a.contour.radius : 0;
    const rB = b.contour.kind === 'rounded-rect' ? b.contour.radius : 0;
    const cA = rectCore(a.rect, rA);
    const cB = rectCore(b.rect, rB);

    if (cA.x0 < cB.x1 - EPS && cB.x0 < cA.x1 - EPS && cA.y0 < cB.y1 - EPS && cB.y0 < cA.y1 - EPS) {
      return -1;
    }
    const dx = Math.max(0, cA.x0 - cB.x1, cB.x0 - cA.x1);
    const dy = Math.max(0, cA.y0 - cB.y1, cB.y0 - cA.y1);
    const signed = Math.hypot(dx, dy) - cA.r - cB.r;
    if (signed < -EPS) return -1;
    if (signed <= EPS) return 0;
    return signed;
  }

  if (aIsPoly && bIsPoly) {
    const polyA =
      a.worldPolygon ?? translatePolygon((a.contour as Extract<PieceContour, { kind: 'polygon' }>).points, a.rect.x, a.rect.y);
    const polyB =
      b.worldPolygon ?? translatePolygon((b.contour as Extract<PieceContour, { kind: 'polygon' }>).points, b.rect.x, b.rect.y);
    return polygonsSignedDistance(polyA, polyB);
  }

  // Gemischt: (rect | rounded-rect) gegen polygon -> exakte Minkowski-Distanz Kern-Rechteck zu Polygon minus Radius
  const polySide = aIsPoly ? a : b;
  const rectSide = aIsPoly ? b : a;
  const polyWorld =
    polySide.worldPolygon ??
    translatePolygon(
      (polySide.contour as Extract<PieceContour, { kind: 'polygon' }>).points,
      polySide.rect.x,
      polySide.rect.y,
    );
  const rRect = rectSide.contour.kind === 'rounded-rect' ? rectSide.contour.radius : 0;
  if (rRect <= EPS) {
    return polygonsSignedDistance(rectToWorldPolygon(rectSide.rect), polyWorld);
  }
  const core = rectCore(rectSide.rect, rRect);
  const coreDist = polygonsSignedDistance(coreRectAsFloatPolygon(core), polyWorld);
  if (coreDist < 0) return -1;
  const signed = coreDist - core.r;
  if (signed < -EPS) return -1;
  if (signed <= EPS) return 0;
  return signed;
}

export function contoursOverlap(a: PlacedContourShape, b: PlacedContourShape): boolean {
  return minContourDistanceMm(a, b) < 0;
}

export function contourAreaMm2(contour: PieceContour): number {
  if (contour.kind === 'rect') {
    return contour.w * contour.h;
  }
  if (contour.kind === 'rounded-rect') {
    const r = clamp(contour.radius, 0, Math.min(contour.w, contour.h) / 2);
    return contour.w * contour.h - (4 - Math.PI) * r * r;
  }
  return polygonArea(contour.points);
}

/**
 * Bestimmt die fachlich zulässigen Drehungen eines Schnittteils im Uhrzeigersinn (ohne Spiegelung).
 * Sichere Standardregel: Ohne ausdrückliche Freigabe (`grain === 'none'`, `allowRotation90 === true`
 * oder `allowedRotations`) bleibt ein Schnittteil auf `0°` gesperrt.
 */
export function allowedRotationsForPiece(
  piece: Pick<NestingPieceInput, 'grain' | 'allowRotation90' | 'allowedRotations'>,
  directionalFabric = false,
): readonly NestingRotation[] {
  if (directionalFabric) {
    return [0];
  }
  if (piece.allowedRotations && piece.allowedRotations.length > 0) {
    const unique: NestingRotation[] = [];
    for (const r of piece.allowedRotations) {
      if (VALID_ROTATIONS.includes(r) && !unique.includes(r)) {
        unique.push(r);
      }
    }
    return unique.length > 0 ? unique : [0];
  }
  if (piece.allowRotation90 === true) {
    return [0, 90];
  }
  if (piece.allowRotation90 === false) {
    return [0];
  }
  if (piece.grain === 'none') {
    return [0, 90];
  }
  return [0];
}

function rotatePointInBox(pt: Point, w: Mm, h: Mm, rot: NestingRotation): Point {
  switch (rot) {
    case 0:
      return pt;
    case 90:
      return { x: (h - pt.y) as Mm, y: pt.x };
    case 180:
      return { x: (w - pt.x) as Mm, y: (h - pt.y) as Mm };
    case 270:
      return { x: pt.y, y: (w - pt.x) as Mm };
  }
}

function rotateLocalRectInBox(r: Rect, boxW: Mm, boxH: Mm, rot: NestingRotation): Rect {
  switch (rot) {
    case 0:
      return r;
    case 90:
      return { x: mm(boxH - (r.y + r.h)), y: r.x, w: r.h, h: r.w };
    case 180:
      return { x: mm(boxW - (r.x + r.w)), y: mm(boxH - (r.y + r.h)), w: r.w, h: r.h };
    case 270:
      return { x: r.y, y: mm(boxW - (r.x + r.w)), w: r.h, h: r.w };
  }
}

function rotateFoldEdge(edge: FoldEdge, rot: NestingRotation): FoldEdge {
  if (edge === 'none' || rot === 0) return edge;
  const order: readonly Exclude<FoldEdge, 'none'>[] = ['top', 'right', 'bottom', 'left'];
  const idx = order.indexOf(edge);
  const steps = rot / 90;
  return order[(idx + steps) % 4] ?? edge;
}

function rotateGrain(grain: GrainDirection, rot: NestingRotation): GrainDirection {
  if (rot % 180 === 0) return grain;
  if (grain === 'lengthwise') return 'crosswise';
  if (grain === 'crosswise') return 'lengthwise';
  return grain;
}

interface OrientedVariant {
  readonly rot: NestingRotation;
  readonly w: Mm;
  readonly h: Mm;
  readonly netRect: Rect;
  readonly radius: number;
  readonly grain: GrainDirection;
  readonly foldEdge: FoldEdge;
  readonly contour: PieceContour;
  readonly spineLines?: readonly Mm[];
  readonly crossLines?: readonly Mm[];
  readonly zipV?: readonly Mm[];
  readonly zipH?: readonly Mm[];
  readonly placements?: readonly { readonly rect: Rect; readonly label: string }[];
}

interface ExpandedItem {
  readonly instanceKey: string;
  readonly pieceId: string;
  readonly nameKey: string;
  readonly sourcePieceIndex: number;
  readonly sourceModuleId?: string;
  readonly material: MaterialKind;
  readonly role: PieceRole;
  readonly copyIndex: number;
  readonly totalCopies: number;
  readonly sourceWidthMm: Mm;
  readonly sourceHeightMm: Mm;
  readonly baseAreaMm2: number;
  readonly allowedRotations: readonly NestingRotation[];
  readonly variants: readonly OrientedVariant[];
  readonly fittingVariants: readonly OrientedVariant[];
}

function buildBaseContour(piece: NestingPieceInput, w: Mm, h: Mm): PieceContour {
  if (piece.contour && piece.contour.length >= 3) {
    return {
      kind: 'polygon',
      w,
      h,
      // Keine Rundung (#56): validatePieceInput garantiert ganzzahlige Punkte.
      points: piece.contour.map((pt) => ({ x: pt.x as Mm, y: pt.y as Mm })),
    };
  }
  const r = clamp(piece.radius ?? 0, 0, Math.min(w, h) / 2);
  if (r > 0) {
    return { kind: 'rounded-rect', w, h, radius: r };
  }
  return { kind: 'rect', w, h };
}

function rotateContour(base: PieceContour, rot: NestingRotation): PieceContour {
  if (rot === 0) return base;
  const rw = rot % 180 === 90 ? base.h : base.w;
  const rh = rot % 180 === 90 ? base.w : base.h;
  if (base.kind === 'rect') {
    return { kind: 'rect', w: rw, h: rh };
  }
  if (base.kind === 'rounded-rect') {
    return { kind: 'rounded-rect', w: rw, h: rh, radius: base.radius };
  }
  return {
    kind: 'polygon',
    w: rw,
    h: rh,
    points: base.points.map((pt) => rotatePointInBox(pt, base.w, base.h, rot)),
  };
}

function expandPieces(
  inputs: readonly NestingPieceInput[],
  bounds: FabricBounds,
  directionalFabric: boolean,
): ExpandedItem[] {
  const items: ExpandedItem[] = [];

  inputs.forEach((piece, idx) => {
    const err = validatePieceInput(piece);
    if (err) {
      throw new NestingGeometryError(err);
    }
    if (piece.count === 0) return;

    const w = mm(piece.w);
    const h = mm(piece.h);
    const baseNet: Rect = piece.netRect ?? { x: mm(0), y: mm(0), w, h };
    const baseGrain: GrainDirection = piece.grain ?? 'lengthwise';
    const baseFold: FoldEdge = piece.foldEdge ?? 'none';
    const baseContour = buildBaseContour(piece, w, h);
    const area = contourAreaMm2(baseContour);
    const allowed = allowedRotationsForPiece(piece, directionalFabric);
    const srcIdx = piece.sourcePieceIndex ?? idx;

    const variants: OrientedVariant[] = [];
    for (const rot of allowed) {
      const contour = rotateContour(baseContour, rot);
      // Redundante symmetrische Varianten vermeiden (z. B. Quadrat 0° vs. 90° ohne Polygon-Asymmetrie)
      if (
        contour.kind !== 'polygon' &&
        baseFold === 'none' &&
        !piece.spineLines?.length &&
        !piece.crossLines?.length &&
        !piece.zipV?.length &&
        !piece.zipH?.length &&
        !piece.placements?.length &&
        variants.some((v) => v.w === contour.w && v.h === contour.h)
      ) {
        continue;
      }
      // Linienfelder mit der Kontur rotieren (#57/#87): vertikale Linien
      // (spineLines/zipV) und horizontale (crossLines/zipH) tauschen bei
      // 90°/270° die Rolle und werden gespiegelt; bei 180° nur gespiegelt.
      const mapV = (xs: readonly Mm[] | undefined): { v?: readonly Mm[]; h?: readonly Mm[] } => {
        if (!xs || xs.length === 0) return {};
        if (rot === 90) return { h: xs.slice() };
        if (rot === 270) return { h: xs.map((sx) => mm(w - sx)).sort((a, b) => a - b) };
        if (rot === 180) return { v: xs.map((sx) => mm(w - sx)).sort((a, b) => a - b) };
        return { v: xs.slice() };
      };
      const mapH = (ys: readonly Mm[] | undefined): { v?: readonly Mm[]; h?: readonly Mm[] } => {
        if (!ys || ys.length === 0) return {};
        if (rot === 90) return { v: ys.map((cy) => mm(h - cy)).sort((a, b) => a - b) };
        if (rot === 270) return { v: ys.slice() };
        if (rot === 180) return { h: ys.map((cy) => mm(h - cy)).sort((a, b) => a - b) };
        return { h: ys.slice() };
      };
      const spine = mapV(piece.spineLines);
      const cross = mapH(piece.crossLines);
      const zipV = mapV(piece.zipV);
      const zipH = mapH(piece.zipH);
      const spineLines = spine.v ?? cross.v;
      const crossLines = spine.h ?? cross.h;
      const placements = piece.placements?.map((pl) => ({
        rect: rotateLocalRectInBox(pl.rect, w, h, rot),
        label: pl.label,
      }));
      variants.push({
        rot,
        w: contour.w,
        h: contour.h,
        netRect: rotateLocalRectInBox(baseNet, w, h, rot),
        radius: clamp(piece.radius ?? 0, 0, Math.min(w, h) / 2),
        grain: rotateGrain(baseGrain, rot),
        foldEdge: rotateFoldEdge(baseFold, rot),
        contour,
        spineLines,
        crossLines,
        zipV: zipV.v ?? zipH.v,
        zipH: zipV.h ?? zipH.h,
        placements,
      });
    }

    const fittingVariants = variants.filter((v) => v.w <= bounds.usableWidthMm);
    const fallbackName = piece.nameKey ?? 'piece.panelAussen';

    for (let copy = 1; copy <= piece.count; copy++) {
      items.push({
        instanceKey: `p${srcIdx}:${piece.id}#${copy}`,
        pieceId: piece.id,
        nameKey: fallbackName,
        sourcePieceIndex: srcIdx,
        sourceModuleId: piece.sourceModuleId,
        material: piece.material,
        role: piece.role ?? 'module',
        copyIndex: copy,
        totalCopies: piece.count,
        sourceWidthMm: w,
        sourceHeightMm: h,
        baseAreaMm2: area,
        allowedRotations: allowed,
        variants,
        fittingVariants,
      });
    }
  });

  return items;
}

interface WorkingPlacement extends PlacedContourShape {
  readonly item: ExpandedItem;
  readonly variant: OrientedVariant;
  rect: Rect;
  contour: PieceContour;
  worldPolygon?: readonly Point[];
  readonly fitsWidth: boolean;
}

function makeWorkingPlacement(
  item: ExpandedItem,
  variant: OrientedVariant,
  x: Mm,
  y: Mm,
  fitsWidth: boolean,
): WorkingPlacement {
  const rect: Rect = { x, y, w: variant.w, h: variant.h };
  const worldPolygon =
    variant.contour.kind === 'polygon' ? translatePolygon(variant.contour.points, x, y) : undefined;
  return {
    item,
    variant,
    rect,
    contour: variant.contour,
    worldPolygon,
    fitsWidth,
  };
}

function nonPolygonBoxesCollide(a: PlacedContourShape, b: PlacedContourShape, gapMm: number): boolean {
  if (a.contour.kind === 'polygon' || b.contour.kind === 'polygon') {
    return false;
  }
  const minSep = gapMm > 0 ? 1 : 0;
  return (
    a.rect.x < b.rect.x + b.rect.w + minSep &&
    b.rect.x < a.rect.x + a.rect.w + minSep &&
    a.rect.y < b.rect.y + b.rect.h + minSep &&
    b.rect.y < a.rect.y + a.rect.h + minSep
  );
}

/**
 * Prüft exakt, ob `cand` gegenüber allen bereits platzierten Teilen mindestens `gapMm`
 * echten Konturabstand einhält (und für Nicht-Polygone zusätzlich überlappungsfreie Außenrahmen wahrt).
 */
function isPlacementContourValid(
  cand: PlacedContourShape,
  placed: readonly WorkingPlacement[],
  gapMm: number,
  counter: { evaluations: number },
): boolean {
  const bx0 = cand.rect.x - gapMm;
  const bx1 = cand.rect.x + cand.rect.w + gapMm;
  const by0 = cand.rect.y - gapMm;
  const by1 = cand.rect.y + cand.rect.h + gapMm;

  for (let i = 0; i < placed.length; i++) {
    const other = placed[i]!;
    if (
      other.rect.x >= bx1 + EPS ||
      other.rect.x + other.rect.w <= bx0 - EPS ||
      other.rect.y >= by1 + EPS ||
      other.rect.y + other.rect.h <= by0 - EPS
    ) {
      continue;
    }
    counter.evaluations += 1;
    if (nonPolygonBoxesCollide(cand, other, gapMm)) {
      return false;
    }
    const dist = minContourDistanceMm(cand, other);
    if (gapMm === 0 ? dist < 0 : dist < gapMm - 1e-6) {
      return false;
    }
  }
  return true;
}

/**
 * Exakte geschlossene Untergrenze für `x` rechts von `obs` für `rect`/`rounded-rect`-Paare.
 */
function minRequiredXPastObstacle(
  candVariant: OrientedVariant,
  candY: Mm,
  obs: WorkingPlacement,
  gapMm: number,
): Mm {
  const minSep = gapMm > 0 ? 1 : 0;
  if (candVariant.contour.kind !== 'polygon' && obs.contour.kind !== 'polygon') {
    const yBoxesOverlap =
      candY < obs.rect.y + obs.rect.h + minSep && obs.rect.y < candY + candVariant.h + minSep;
    const boxSafeX = yBoxesOverlap ? obs.rect.x + obs.rect.w + minSep : obs.rect.x;
    const rA = clamp(candVariant.radius, 0, Math.min(candVariant.w, candVariant.h) / 2);
    const rB = clamp(obs.variant.radius, 0, Math.min(obs.rect.w, obs.rect.h) / 2);
    const ay0 = candY + rA;
    const ay1 = candY + candVariant.h - rA;
    const by0 = obs.rect.y + rB;
    const by1 = obs.rect.y + obs.rect.h - rB;
    const dy = Math.max(0, ay0 - by1, by0 - ay1);
    const reqDist = gapMm + rA + rB;
    if (dy >= reqDist - EPS) {
      return mm(boxSafeX);
    }
    const reqDx = Math.sqrt(Math.max(0, reqDist * reqDist - dy * dy));
    const bx1 = obs.rect.x + obs.rect.w - rB;
    return mm(Math.max(boxSafeX, Math.ceil(bx1 + reqDx - rA - 1e-9)));
  }
  return mm(obs.rect.x + obs.rect.w + gapMm);
}

/**
 * Exakte geschlossene Untergrenze für `y` unterhalb von `obs` für `rect`/`rounded-rect`-Paare.
 */
function minRequiredYPastObstacle(
  candVariant: OrientedVariant,
  candX: Mm,
  obs: WorkingPlacement,
  gapMm: number,
): Mm {
  const minSep = gapMm > 0 ? 1 : 0;
  if (candVariant.contour.kind !== 'polygon' && obs.contour.kind !== 'polygon') {
    const xBoxesOverlap =
      candX < obs.rect.x + obs.rect.w + minSep && obs.rect.x < candX + candVariant.w + minSep;
    const boxSafeY = xBoxesOverlap ? obs.rect.y + obs.rect.h + minSep : obs.rect.y;
    const rA = clamp(candVariant.radius, 0, Math.min(candVariant.w, candVariant.h) / 2);
    const rB = clamp(obs.variant.radius, 0, Math.min(obs.rect.w, obs.rect.h) / 2);
    const ax0 = candX + rA;
    const ax1 = candX + candVariant.w - rA;
    const bx0 = obs.rect.x + rB;
    const bx1 = obs.rect.x + obs.rect.w - rB;
    const dx = Math.max(0, ax0 - bx1, bx0 - ax1);
    const reqDist = gapMm + rA + rB;
    if (dx >= reqDist - EPS) {
      return mm(boxSafeY);
    }
    const reqDy = Math.sqrt(Math.max(0, reqDist * reqDist - dx * dx));
    const by1 = obs.rect.y + obs.rect.h - rB;
    return mm(Math.max(boxSafeY, Math.ceil(by1 + reqDy - rA - 1e-9)));
  }
  return mm(obs.rect.y + obs.rect.h + gapMm);
}

/**
 * Konturgetreue Nachverdichtung (Gravity Compaction nach oben, dann nach links):
 * Nutzt echte Eckenradien und Polygonkonturen, ohne jemals `gapMm` oder Nutzbreite zu verletzen.
 */
function compactPlacementsUpLeft(
  placements: WorkingPlacement[],
  bounds: FabricBounds,
  gapMm: number,
  counter: { evaluations: number },
  maxEvaluations: number,
): void {
  if (placements.length <= 1) return;
  const order = placements
    .map((_, idx) => idx)
    .sort((ia, ib) => placements[ia]!.rect.y - placements[ib]!.rect.y || placements[ia]!.rect.x - placements[ib]!.rect.x);

  for (const idx of order) {
    if (counter.evaluations >= maxEvaluations) break;
    const current = placements[idx]!;
    if (!current.fitsWidth) continue;
    const others = placements.filter((_, j) => j !== idx);

    // 1. Nach oben schieben (y minimieren)
    if (current.rect.y > 0) {
      let targetY = mm(0);
      const usesPoly =
        current.contour.kind === 'polygon' || others.some((o) => o.contour.kind === 'polygon');
      if (!usesPoly) {
        for (const o of others) {
          if (o.rect.y < current.rect.y) {
            const reqY = minRequiredYPastObstacle(current.variant, current.rect.x, o, gapMm);
            if (reqY > targetY) targetY = reqY;
          }
        }
        if (targetY < current.rect.y) {
          const moved = makeWorkingPlacement(current.item, current.variant, current.rect.x, targetY, true);
          if (isPlacementContourValid(moved, others, gapMm, counter)) {
            placements[idx] = moved;
          }
        }
      } else {
        // Schrittweise / binäre Suche für echte Polygonkonturen
        let lo = 0;
        let hi: number = current.rect.y;
        while (lo < hi && counter.evaluations < maxEvaluations) {
          const mid = Math.floor((lo + hi) / 2);
          const moved = makeWorkingPlacement(current.item, current.variant, current.rect.x, mm(mid), true);
          if (isPlacementContourValid(moved, others, gapMm, counter)) {
            hi = mid;
          } else {
            lo = mid + 1;
          }
        }
        if (hi < current.rect.y) {
          const moved = makeWorkingPlacement(current.item, current.variant, current.rect.x, mm(hi), true);
          if (isPlacementContourValid(moved, others, gapMm, counter)) {
            placements[idx] = moved;
          }
        }
      }
    }

    // 2. Nach links schieben (x minimieren Richtung xMinMm)
    const afterY = placements[idx]!;
    if (afterY.rect.x > bounds.xMinMm && counter.evaluations < maxEvaluations) {
      let targetX = bounds.xMinMm;
      const usesPoly =
        afterY.contour.kind === 'polygon' || others.some((o) => o.contour.kind === 'polygon');
      if (!usesPoly) {
        for (const o of others) {
          if (o.rect.x < afterY.rect.x) {
            const reqX = minRequiredXPastObstacle(afterY.variant, afterY.rect.y, o, gapMm);
            if (reqX > targetX) targetX = reqX;
          }
        }
        if (targetX < afterY.rect.x) {
          const moved = makeWorkingPlacement(afterY.item, afterY.variant, targetX, afterY.rect.y, true);
          if (isPlacementContourValid(moved, others, gapMm, counter)) {
            placements[idx] = moved;
          }
        }
      } else {
        let lo = bounds.xMinMm as number;
        let hi = afterY.rect.x as number;
        while (lo < hi && counter.evaluations < maxEvaluations) {
          const mid = Math.floor((lo + hi) / 2);
          const moved = makeWorkingPlacement(afterY.item, afterY.variant, mm(mid), afterY.rect.y, true);
          if (isPlacementContourValid(moved, others, gapMm, counter)) {
            hi = mid;
          } else {
            lo = mid + 1;
          }
        }
        if (hi < afterY.rect.x) {
          const moved = makeWorkingPlacement(afterY.item, afterY.variant, mm(hi), afterY.rect.y, true);
          if (isPlacementContourValid(moved, others, gapMm, counter)) {
            placements[idx] = moved;
          }
        }
      }
    }
  }
}

type OrderingId = 'height-desc' | 'area-desc' | 'width-desc' | 'perimeter-desc' | 'maxside-desc';

const ORDERINGS: readonly OrderingId[] = [
  'height-desc',
  'area-desc',
  'width-desc',
  'perimeter-desc',
  'maxside-desc',
];

function sortItemsDeterministic(items: readonly ExpandedItem[], ordering: OrderingId): ExpandedItem[] {
  const primaryVariant = (it: ExpandedItem): OrientedVariant => (it.fittingVariants[0] ?? it.variants[0])!;
  return [...items].sort((a, b) => {
    const va = primaryVariant(a);
    const vb = primaryVariant(b);
    let diff = 0;
    switch (ordering) {
      case 'height-desc':
        diff = vb.h - va.h || vb.w - va.w || b.baseAreaMm2 - a.baseAreaMm2;
        break;
      case 'area-desc':
        diff = b.baseAreaMm2 - a.baseAreaMm2 || Math.max(vb.w, vb.h) - Math.max(va.w, va.h) || vb.h - va.h;
        break;
      case 'width-desc':
        diff = vb.w - va.w || vb.h - va.h || b.baseAreaMm2 - a.baseAreaMm2;
        break;
      case 'perimeter-desc':
        diff = vb.w + vb.h - (va.w + va.h) || b.baseAreaMm2 - a.baseAreaMm2 || vb.h - va.h;
        break;
      case 'maxside-desc':
        diff =
          Math.max(vb.w, vb.h) - Math.max(va.w, va.h) ||
          Math.min(vb.w, vb.h) - Math.min(va.w, va.h) ||
          b.baseAreaMm2 - a.baseAreaMm2;
        break;
    }
    if (diff !== 0) return diff;
    return a.sourcePieceIndex - b.sourcePieceIndex || a.copyIndex - b.copyIndex || a.instanceKey.localeCompare(b.instanceKey);
  });
}

/**
 * Garantierter, schneller, 100 % gültiger Shelf-Best-Fit-Decreasing-Fallback
 * unter strikter Einhaltung von `usableWidthMm`, `gapMm` und erlaubten Drehungen.
 */
function runShelfBaseline(
  items: readonly ExpandedItem[],
  bounds: FabricBounds,
  gapMm: number,
  counter: { evaluations: number },
): WorkingPlacement[] {
  const ordered = sortItemsDeterministic(items, 'height-desc');
  interface Shelf {
    y: number;
    h: number;
    cursorX: number;
  }
  const shelves: Shelf[] = [];
  const placed: WorkingPlacement[] = [];
  let nextShelfY = 0;

  for (const item of ordered) {
    let bestShelfIdx = -1;
    let bestVariant: OrientedVariant = item.fittingVariants[0]!;
    let bestResidualW = Number.POSITIVE_INFINITY;
    let bestNewShelfH = Number.POSITIVE_INFINITY;

    for (let sIdx = 0; sIdx < shelves.length; sIdx++) {
      const sh = shelves[sIdx]!;
      for (const v of item.fittingVariants) {
        const x = sh.cursorX === bounds.xMinMm ? bounds.xMinMm : sh.cursorX + gapMm;
        if (x + v.w <= bounds.xMaxMm) {
          const newH = Math.max(sh.h, v.h);
          const heightGrowth = newH - sh.h;
          const residualW = bounds.xMaxMm - (x + v.w);
          // Bevorzuge Regale ohne Höhenwachstum, danach minimalen Restplatz
          if (
            heightGrowth === 0 &&
            (bestNewShelfH > 0 || residualW < bestResidualW)
          ) {
            bestShelfIdx = sIdx;
            bestVariant = v;
            bestResidualW = residualW;
            bestNewShelfH = 0;
          } else if (bestShelfIdx === -1 && heightGrowth < bestNewShelfH) {
            bestShelfIdx = sIdx;
            bestVariant = v;
            bestResidualW = residualW;
            bestNewShelfH = heightGrowth;
          }
        }
      }
    }

    if (bestShelfIdx >= 0 && bestNewShelfH === 0) {
      const sh = shelves[bestShelfIdx]!;
      const x = sh.cursorX === bounds.xMinMm ? bounds.xMinMm : sh.cursorX + gapMm;
      sh.cursorX = x + bestVariant.w;
      sh.h = Math.max(sh.h, bestVariant.h);
      placed.push(makeWorkingPlacement(item, bestVariant, mm(x), mm(sh.y), true));
      counter.evaluations += 1;
    } else {
      // Neues Regal eröffnen: wähle die erlaubte Variante mit minimaler Höhe (bei Gleichstand breitere Basis)
      const chosen = [...item.fittingVariants].sort((a, b) => a.h - b.h || b.w - a.w)[0]!;
      const y = nextShelfY;
      const sh: Shelf = { y, h: chosen.h, cursorX: bounds.xMinMm + chosen.w };
      shelves.push(sh);
      nextShelfY = y + chosen.h + gapMm;
      placed.push(makeWorkingPlacement(item, chosen, bounds.xMinMm, mm(y), true));
      counter.evaluations += 1;
    }
  }

  return placed;
}

interface FreeRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

type MaxRectsHeuristic = 'bl' | 'bssf' | 'cp';

function splitFreeRectangles(freeRects: FreeRect[], used: FreeRect): FreeRect[] {
  const untouched: FreeRect[] = [];
  const created: FreeRect[] = [];
  const ux1 = used.x + used.w;
  const uy1 = used.y + used.h;

  for (const fr of freeRects) {
    const fx1 = fr.x + fr.w;
    const fy1 = fr.y + fr.h;
    if (used.x >= fx1 || ux1 <= fr.x || used.y >= fy1 || uy1 <= fr.y) {
      untouched.push(fr);
      continue;
    }
    if (used.x > fr.x) {
      created.push({ x: fr.x, y: fr.y, w: used.x - fr.x, h: fr.h });
    }
    if (ux1 < fx1) {
      created.push({ x: ux1, y: fr.y, w: fx1 - ux1, h: fr.h });
    }
    if (used.y > fr.y) {
      created.push({ x: fr.x, y: fr.y, w: fr.w, h: used.y - fr.y });
    }
    if (uy1 < fy1) {
      created.push({ x: fr.x, y: uy1, w: fr.w, h: fy1 - uy1 });
    }
  }

  // Mathematische Invariante: Unberührte Rechtecke waren zuvor nicht dominiert und können
  // durch echte Teilrechtecke alter Freiflächen niemals neu dominiert werden. Es müssen nur
  // die neu entstandenen Teilrechtecke (`created`) geprüft werden -> O(k · F) statt O(F²).
  const keptCreated: FreeRect[] = [];
  for (let i = 0; i < created.length; i++) {
    const a = created[i]!;
    if (a.w <= 0 || a.h <= 0) continue;
    let dominated = false;
    for (let j = 0; j < untouched.length; j++) {
      const b = untouched[j]!;
      if (b.x <= a.x && b.y <= a.y && b.x + b.w >= a.x + a.w && b.y + b.h >= a.y + a.h) {
        dominated = true;
        break;
      }
    }
    if (!dominated) {
      for (let j = 0; j < created.length; j++) {
        if (i === j) continue;
        const b = created[j]!;
        if (b.x <= a.x && b.y <= a.y && b.x + b.w >= a.x + a.w && b.y + b.h >= a.y + a.h) {
          if (j < i || b.w > a.w || b.h > a.h) {
            dominated = true;
            break;
          }
        }
      }
    }
    if (!dominated) keptCreated.push(a);
  }
  return untouched.concat(keptCreated);
}

function overlapIntervalLen(a0: number, a1: number, b0: number, b1: number): number {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

function contactScore(
  x: number,
  y: number,
  w: number,
  h: number,
  bounds: FabricBounds,
  gapMm: number,
  placed: readonly WorkingPlacement[],
): number {
  let score = 0;
  if (x === bounds.xMinMm) score += h;
  if (x + w === bounds.xMaxMm) score += h;
  if (y === 0) score += w;
  for (const p of placed) {
    if (Math.abs(p.rect.x + p.rect.w + gapMm - x) <= 1 || Math.abs(x + w + gapMm - p.rect.x) <= 1) {
      score += overlapIntervalLen(y, y + h, p.rect.y, p.rect.y + p.rect.h);
    }
    if (Math.abs(p.rect.y + p.rect.h + gapMm - y) <= 1 || Math.abs(y + h + gapMm - p.rect.y) <= 1) {
      score += overlapIntervalLen(x, x + w, p.rect.x, p.rect.x + p.rect.w);
    }
  }
  return score;
}

/**
 * MaxRects-Strip-Packer mit 3 Komplementärheuristiken:
 * - `bl`   (Bottom-Left): minimiert direkt resultierende Strip-Höhe, dann `y`, dann `x`.
 * - `bssf` (Best-Short-Side-Fit innerhalb der aktuellen Strip-Höhe): füllt Seitentaschen neben großen Panels.
 * - `cp`   (Contact-Point): maximiert bündige Anlehnung an Kanten und Nachbarteile.
 */
function runMaxRects(
  ordered: readonly ExpandedItem[],
  bounds: FabricBounds,
  gapMm: number,
  heuristic: MaxRectsHeuristic,
  upperBoundH: number,
  counter: { evaluations: number },
  maxEvaluations: number,
): WorkingPlacement[] | null {
  const expandedStripW = bounds.usableWidthMm + gapMm;
  const maxStripH = Math.max(upperBoundH + gapMm + 2000, ordered.reduce((s, it) => s + Math.max(it.sourceWidthMm, it.sourceHeightMm) + gapMm, 0) + gapMm);
  let freeRects: FreeRect[] = [{ x: bounds.xMinMm, y: 0, w: expandedStripW, h: maxStripH }];
  const placed: WorkingPlacement[] = [];
  let currentMaxBottom = 0;

  for (const item of ordered) {
    let bestX = -1;
    let bestY = -1;
    let bestVariant: OrientedVariant | null = null;
    let bestTuple: readonly [number, number, number, number] | null = null;

    for (const fr of freeRects) {
      for (const v of item.fittingVariants) {
        const reqW = v.w + gapMm;
        const reqH = v.h + gapMm;
        if (reqW > fr.w || reqH > fr.h) continue;
        const x = fr.x;
        const y = fr.y;
        if (x < bounds.xMinMm || x + v.w > bounds.xMaxMm) continue;

        counter.evaluations += 1;
        const nextMaxBottom = Math.max(currentMaxBottom, y + v.h);
        let tuple: readonly [number, number, number, number];
        if (heuristic === 'bl') {
          tuple = [nextMaxBottom, y, x, v.h];
        } else if (heuristic === 'bssf') {
          const effectiveBoundH = Math.max(currentMaxBottom, y + v.h);
          const leftoverW = fr.w - reqW;
          const leftoverH = Math.max(0, effectiveBoundH + gapMm - fr.y - reqH);
          const shortSide = Math.min(leftoverW, leftoverH);
          tuple = [nextMaxBottom, shortSide, y, x];
        } else {
          const cp = contactScore(x, y, v.w, v.h, bounds, gapMm, placed);
          tuple = [nextMaxBottom, -cp, y, x];
        }

        if (
          bestTuple === null ||
          tuple[0] < bestTuple[0] ||
          (tuple[0] === bestTuple[0] && tuple[1] < bestTuple[1]) ||
          (tuple[0] === bestTuple[0] && tuple[1] === bestTuple[1] && tuple[2] < bestTuple[2]) ||
          (tuple[0] === bestTuple[0] && tuple[1] === bestTuple[1] && tuple[2] === bestTuple[2] && tuple[3] < bestTuple[3])
        ) {
          bestTuple = tuple;
          bestX = x;
          bestY = y;
          bestVariant = v;
        }
      }
    }

    if (!bestVariant || bestX < 0 || bestY < 0) {
      return null;
    }

    placed.push(makeWorkingPlacement(item, bestVariant, mm(bestX), mm(bestY), true));
    currentMaxBottom = Math.max(currentMaxBottom, bestY + bestVariant.h);
    freeRects = splitFreeRectangles(freeRects, {
      x: bestX,
      y: bestY,
      w: bestVariant.w + gapMm,
      h: bestVariant.h + gapMm,
    });
  }

  // Nachverdichtung nutzt echte Konturradien und Polygone
  compactPlacementsUpLeft(placed, bounds, gapMm, counter, maxEvaluations);
  return placed;
}

/**
 * Konturbasierter Critical-Point-Bottom-Left-Fill-Solver (`contour-blf`):
 * Platziert Teile direkt anhand ihrer wahren Geometrie (`minContourDistanceMm >= gapMm`),
 * sodass schräge Kanten (Dreiecke/Trapeze), Aussparungen und große Eckenradien real ineinander
 * greifen können, statt an reinen Achsen-Bounding-Boxen zu scheitern.
 */
function runContourBottomLeftFill(
  ordered: readonly ExpandedItem[],
  bounds: FabricBounds,
  gapMm: number,
  counter: { evaluations: number },
  maxEvaluations: number,
): WorkingPlacement[] | null {
  const placed: WorkingPlacement[] = [];
  let currentMaxBottom = 0;

  for (const item of ordered) {
    if (counter.evaluations >= maxEvaluations) return null;

    // Kandidaten-Y-Anker aus bestehenden Ober-/Unterkanten, Polygon-Eckpunkten und Zwischenstufen sammeln
    const ySet = new Set<number>([0]);
    for (const p of placed) {
      ySet.add(p.rect.y);
      ySet.add(p.rect.y + p.rect.h + gapMm);
      if (p.worldPolygon) {
        for (const pt of p.worldPolygon) {
          if (pt.y >= 0) ySet.add(pt.y);
          if (pt.y + gapMm >= 0) ySet.add(pt.y + gapMm);
        }
      } else if (p.variant.radius > 0) {
        const inset = Math.max(1, Math.floor(p.variant.radius * 0.35));
        if (p.rect.y + p.rect.h + gapMm - inset >= 0) {
          ySet.add(p.rect.y + p.rect.h + gapMm - inset);
        }
      }
    }
    const yAnchors = [...ySet].filter((y) => y >= 0).sort((a, b) => a - b);

    let bestPlacement: WorkingPlacement | null = null;
    let bestTuple: readonly [number, number, number] | null = null;

    for (const v of item.fittingVariants) {
      const maxX = bounds.xMaxMm - v.w;
      if (maxX < bounds.xMinMm) continue;

      for (const yAnchor of yAnchors) {
        if (counter.evaluations >= maxEvaluations) break;
        const optimisticBottom = Math.max(currentMaxBottom, yAnchor + v.h);
        if (bestTuple && optimisticBottom > bestTuple[0] && yAnchor > bestTuple[1]) {
          continue;
        }

        const foundX = findLeftmostValidX(item, v, mm(yAnchor), bounds, placed, gapMm, counter, maxEvaluations);
        if (foundX === null) continue;

        // Versuche von (foundX, yAnchor) aus noch fein nach oben zu gleiten
        let finalY = yAnchor;
        if (finalY > 0 && counter.evaluations < maxEvaluations) {
          let lo = 0;
          let hi = finalY;
          while (lo < hi && counter.evaluations < maxEvaluations) {
            const mid = Math.floor((lo + hi) / 2);
            const probe = makeWorkingPlacement(item, v, foundX, mm(mid), true);
            if (isPlacementContourValid(probe, placed, gapMm, counter)) {
              hi = mid;
            } else {
              lo = mid + 1;
            }
          }
          const refined = makeWorkingPlacement(item, v, foundX, mm(hi), true);
          if (isPlacementContourValid(refined, placed, gapMm, counter)) {
            finalY = hi;
          }
        }

        const cand = makeWorkingPlacement(item, v, foundX, mm(finalY), true);
        const nextBottom = Math.max(currentMaxBottom, finalY + v.h);
        const tuple: readonly [number, number, number] = [nextBottom, finalY, foundX];
        if (
          bestTuple === null ||
          tuple[0] < bestTuple[0] ||
          (tuple[0] === bestTuple[0] && tuple[1] < bestTuple[1]) ||
          (tuple[0] === bestTuple[0] && tuple[1] === bestTuple[1] && tuple[2] < bestTuple[2])
        ) {
          bestTuple = tuple;
          bestPlacement = cand;
        }
      }
    }

    if (!bestPlacement) return null;
    placed.push(bestPlacement);
    currentMaxBottom = Math.max(currentMaxBottom, bestPlacement.rect.y + bestPlacement.rect.h);
  }

  compactPlacementsUpLeft(placed, bounds, gapMm, counter, maxEvaluations);
  return placed;
}

function findLeftmostValidX(
  item: ExpandedItem,
  variant: OrientedVariant,
  y: Mm,
  bounds: FabricBounds,
  placed: readonly WorkingPlacement[],
  gapMm: number,
  counter: { evaluations: number },
  maxEvaluations: number,
): Mm | null {
  const maxX = bounds.xMaxMm - variant.w;
  let x: number = bounds.xMinMm;
  const candIsPoly = variant.contour.kind === 'polygon';

  while (x <= maxX && counter.evaluations < maxEvaluations) {
    const probe = makeWorkingPlacement(item, variant, mm(x), y, true);
    let blocker: WorkingPlacement | null = null;

    const bx0 = x - gapMm;
    const bx1 = x + variant.w + gapMm;
    const by0 = y - gapMm;
    const by1 = y + variant.h + gapMm;

    for (let i = 0; i < placed.length; i++) {
      const other = placed[i]!;
      if (
        other.rect.x >= bx1 + EPS ||
        other.rect.x + other.rect.w <= bx0 - EPS ||
        other.rect.y >= by1 + EPS ||
        other.rect.y + other.rect.h <= by0 - EPS
      ) {
        continue;
      }
      counter.evaluations += 1;
      if (nonPolygonBoxesCollide(probe, other, gapMm)) {
        blocker = other;
        break;
      }
      const dist = minContourDistanceMm(probe, other);
      if (gapMm === 0 ? dist < 0 : dist < gapMm - 1e-6) {
        blocker = other;
        break;
      }
    }

    if (!blocker) {
      return mm(x);
    }

    if (!candIsPoly && blocker.contour.kind !== 'polygon') {
      const jumpX = minRequiredXPastObstacle(variant, y, blocker, gapMm);
      x = Math.max(x + 1, jumpX);
    } else {
      // Für Polygone kann ein gültiger Einschub bereits innerhalb der Bounding-Box des Hindernisses liegen
      // (z. B. zwei komplementäre Dreiecke entlang ihrer Hypotenuse).
      const safeRight = blocker.rect.x + blocker.rect.w + gapMm;
      const step = Math.max(1, Math.min(8, Math.floor((safeRight - x) / 6)));
      let scanX = x + step;
      let hitX = -1;
      while (scanX <= Math.min(maxX, safeRight) && counter.evaluations < maxEvaluations) {
        const stepProbe = makeWorkingPlacement(item, variant, mm(scanX), y, true);
        counter.evaluations += 1;
        const d = minContourDistanceMm(stepProbe, blocker);
        if (gapMm === 0 ? d >= 0 : d >= gapMm - 1e-6) {
          hitX = scanX;
          break;
        }
        scanX += step;
      }
      if (hitX > 0) {
        // Feinauflösung auf 1 mm zwischen (hitX - step) und hitX
        let lo = Math.max(x + 1, hitX - step + 1);
        let hi = hitX;
        while (lo < hi && counter.evaluations < maxEvaluations) {
          const mid = Math.floor((lo + hi) / 2);
          const midProbe = makeWorkingPlacement(item, variant, mm(mid), y, true);
          counter.evaluations += 1;
          const d = minContourDistanceMm(midProbe, blocker);
          if (gapMm === 0 ? d >= 0 : d >= gapMm - 1e-6) {
            hi = mid;
          } else {
            lo = mid + 1;
          }
        }
        x = hi;
      } else {
        x = Math.max(x + 1, safeRight);
      }
    }
  }

  return null;
}

interface CandidateSolution {
  readonly strategy: string;
  readonly placements: WorkingPlacement[];
  readonly usedHeightMm: number;
  readonly rows: number;
  readonly gravityMoment: number;
  readonly maxRightMm: number;
}

function computeHorizontalBands(placements: readonly WorkingPlacement[], xMinMm: Mm): {
  rows: FabricLayoutRow[];
  pieceRowIndex: Map<WorkingPlacement, number>;
} {
  const pieceRowIndex = new Map<WorkingPlacement, number>();
  if (placements.length === 0) {
    return { rows: [], pieceRowIndex };
  }

  const sorted = [...placements].sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x);
  const firstItem = sorted[0]!;
  const groups: WorkingPlacement[][] = [];
  let currentGroup: WorkingPlacement[] = [firstItem];
  let bandEnd = firstItem.rect.y + firstItem.rect.h;

  for (let i = 1; i < sorted.length; i++) {
    const p = sorted[i]!;
    if (p.rect.y < bandEnd) {
      currentGroup.push(p);
      bandEnd = Math.max(bandEnd, p.rect.y + p.rect.h);
    } else {
      groups.push(currentGroup);
      currentGroup = [p];
      bandEnd = p.rect.y + p.rect.h;
    }
  }
  groups.push(currentGroup);

  const rows: FabricLayoutRow[] = groups.map((grp, idx) => {
    let minY = Number.POSITIVE_INFINITY;
    let maxY = 0;
    let minX = Number.POSITIVE_INFINITY;
    let maxX = 0;
    for (const p of grp) {
      pieceRowIndex.set(p, idx);
      if (p.rect.y < minY) minY = p.rect.y;
      if (p.rect.y + p.rect.h > maxY) maxY = p.rect.y + p.rect.h;
      if (p.rect.x < minX) minX = p.rect.x;
      if (p.rect.x + p.rect.w > maxX) maxX = p.rect.x + p.rect.w;
    }
    const baseMinX = Math.min(xMinMm, minX);
    return {
      index: idx,
      yMm: mm(minY),
      heightMm: mm(maxY - minY),
      usedWidthMm: mm(Math.max(0, maxX - baseMinX)),
      pieceCount: grp.length,
    };
  });

  return { rows, pieceRowIndex };
}

function verifyCandidateFast(
  placements: readonly WorkingPlacement[],
  bounds: FabricBounds,
  gapMm: number,
): boolean {
  for (let i = 0; i < placements.length; i++) {
    const a = placements[i]!;
    if (a.fitsWidth && (a.rect.x < bounds.xMinMm || a.rect.x + a.rect.w > bounds.xMaxMm)) {
      return false;
    }
    if (a.rect.y < 0) return false;
    for (let j = i + 1; j < placements.length; j++) {
      const b = placements[j]!;
      if (
        b.rect.x >= a.rect.x + a.rect.w + gapMm + EPS ||
        b.rect.x + b.rect.w <= a.rect.x - gapMm - EPS ||
        b.rect.y >= a.rect.y + a.rect.h + gapMm + EPS ||
        b.rect.y + b.rect.h <= a.rect.y - gapMm - EPS
      ) {
        continue;
      }
      if (nonPolygonBoxesCollide(a, b, gapMm)) {
        return false;
      }
      const dist = minContourDistanceMm(a, b);
      if (gapMm === 0 ? dist < 0 : dist < gapMm - 1e-6) {
        return false;
      }
    }
  }
  return true;
}

function scoreCandidate(
  strategy: string,
  placements: WorkingPlacement[],
  bounds: FabricBounds,
): CandidateSolution {
  let usedHeightMm = 0;
  let maxRightMm = 0;
  let gravityMoment = 0;
  for (const p of placements) {
    usedHeightMm = Math.max(usedHeightMm, p.rect.y + p.rect.h);
    maxRightMm = Math.max(maxRightMm, p.rect.x + p.rect.w);
    const area = Math.max(1, p.item.baseAreaMm2);
    gravityMoment += area * (p.rect.y * 4 + (p.rect.x - bounds.xMinMm));
  }
  const { rows } = computeHorizontalBands(placements, bounds.xMinMm);
  return {
    strategy,
    placements,
    usedHeightMm,
    rows: rows.length,
    gravityMoment,
    maxRightMm,
  };
}

function isBetterCandidate(cand: CandidateSolution, incumbent: CandidateSolution): boolean {
  if (cand.usedHeightMm !== incumbent.usedHeightMm) {
    return cand.usedHeightMm < incumbent.usedHeightMm;
  }
  if (cand.rows !== incumbent.rows) {
    return cand.rows < incumbent.rows;
  }
  if (Math.abs(cand.gravityMoment - incumbent.gravityMoment) > 1e-3) {
    return cand.gravityMoment < incumbent.gravityMoment;
  }
  return cand.maxRightMm < incumbent.maxRightMm;
}

function measureMinPairwiseGap(placements: readonly WorkingPlacement[]): number | null {
  if (placements.length < 2) return null;
  let minDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < placements.length; i++) {
    for (let j = i + 1; j < placements.length; j++) {
      const a = placements[i]!;
      const b = placements[j]!;
      const dxBox = Math.max(0, a.rect.x - (b.rect.x + b.rect.w), b.rect.x - (a.rect.x + a.rect.w));
      const dyBox = Math.max(0, a.rect.y - (b.rect.y + b.rect.h), b.rect.y - (a.rect.y + a.rect.h));
      if (Math.hypot(dxBox, dyBox) >= minDist) continue;
      const d = minContourDistanceMm(a, b);
      if (d < minDist) minDist = d;
    }
  }
  return Number.isFinite(minDist) ? Math.round(minDist * 1000) / 1000 : null;
}

/**
 * Hauptfunktion der eigenständigen 2D-Nesting-Engine.
 * Führt für regulär platzierbare Teile ein deterministisches Multi-Strategie-Turnier aus
 * (`shelf-bfd`, `maxrects-bl`, `maxrects-bssf`, `maxrects-cp`, `contour-blf`) und prüft
 * jeden Kandidaten hart gegen Konturdistanz, Nutzbreite und Fadenlaufregeln.
 */
export function nestPieces(inputs: readonly NestingPieceInput[], options: NestingOptions): FabricPlan {
  const gapRaw = options.gapMm ?? PRACTICE.pieceGapMm;
  if (!Number.isFinite(gapRaw) || gapRaw < 0) {
    throw new NestingGeometryError(`Ungültiger Mindestabstand: ${String(gapRaw)} mm.`);
  }
  const gapMm = mm(gapRaw);

  const wastePct = options.wastePct ?? PRACTICE.fabricWastePct;
  if (!Number.isFinite(wastePct) || wastePct < 0) {
    throw new NestingGeometryError(`Ungültiger Verschnittprozentsatz: ${String(wastePct)} %.`);
  }

  const material: MaterialKind = options.material ?? inputs[0]?.material ?? 'fabric';
  const directionalFabric = options.directionalFabric ?? false;
  const overflowPolicy = options.overflowPolicy ?? 'reject';
  const maxEvaluations = Math.max(500, options.maxEvaluations ?? DEFAULT_MAX_EVALUATIONS);
  const bounds = computeFabricBounds(options.fabricWidthMm, options);

  const expanded = expandPieces(inputs, bounds, directionalFabric);
  if (expanded.length === 0) {
    return {
      material,
      ...bounds,
      gapMm,
      usedHeightMm: mm(0),
      rows: 0,
      layoutRows: [],
      pieces: [],
      unplacedPieceIds: [],
      oversizedPieceIds: [],
      fitsInUsableWidth: true,
      valid: true,
      verifiedMinGapMm: null,
      pieceAreaMm2: 0,
      usableAreaMm2: 0,
      grossAreaMm2: 0,
      utilizationPct: 0,
      geometricWastePct: 0,
      rawMeters: 0,
      wastePct,
      reserveMm: mm(0),
      reserveMeters: 0,
      meters: 0,
      strategy: 'empty',
      evaluations: 0,
    };
  }

  const fittingItems = expanded.filter((it) => it.fittingVariants.length > 0);
  const oversizedItems = expanded.filter((it) => it.fittingVariants.length === 0);
  const oversizedPieceIds = [...new Set(oversizedItems.map((it) => it.pieceId))];
  const counter = { evaluations: 0 };

  let bestSolution: CandidateSolution = {
    strategy: 'none',
    placements: [],
    usedHeightMm: 0,
    rows: 0,
    gravityMoment: 0,
    maxRightMm: bounds.xMinMm,
  };

  if (fittingItems.length > 0) {
    // 1. Garantierter Baseline-Fallback (immer gültig)
    const baselinePlacements = runShelfBaseline(fittingItems, bounds, gapMm, counter);
    compactPlacementsUpLeft(baselinePlacements, bounds, gapMm, counter, maxEvaluations);
    bestSolution = scoreCandidate('shelf-bfd', baselinePlacements, bounds);

    // 2. MaxRects-Turnier über deterministische Sortierreihenfolgen × Komplementärheuristiken
    const activeOrderings: readonly OrderingId[] =
      fittingItems.length > 45 ? ['height-desc', 'area-desc', 'maxside-desc'] : ORDERINGS;
    const mrHeuristics: readonly MaxRectsHeuristic[] =
      fittingItems.length > 45 ? ['bssf', 'bl'] : ['bssf', 'bl', 'cp'];
    for (const ordering of activeOrderings) {
      const ordered = sortItemsDeterministic(fittingItems, ordering);
      for (const h of mrHeuristics) {
        if (counter.evaluations >= maxEvaluations) break;
        const mrPlacements = runMaxRects(
          ordered,
          bounds,
          gapMm,
          h,
          bestSolution.usedHeightMm,
          counter,
          maxEvaluations,
        );
        if (mrPlacements && verifyCandidateFast(mrPlacements, bounds, gapMm)) {
          const cand = scoreCandidate(`maxrects-${h}:${ordering}`, mrPlacements, bounds);
          if (isBetterCandidate(cand, bestSolution)) {
            bestSolution = cand;
          }
        }
      }
    }

    // 3. Konturbasierter Critical-Point-Solver (besonders stark bei Polygonen, Schrägen und großen Radien)
    const hasNonRectContours = fittingItems.some((it) =>
      it.fittingVariants.some((v) => v.contour.kind === 'polygon' || v.radius >= 8),
    );
    const contourOrderings: readonly OrderingId[] = hasNonRectContours
      ? ['area-desc', 'height-desc', 'maxside-desc']
      : fittingItems.length <= 28
        ? ['area-desc', 'height-desc']
        : [];
    for (const ordering of contourOrderings) {
      if (counter.evaluations >= maxEvaluations) break;
      const ordered = sortItemsDeterministic(fittingItems, ordering);
      const cPlacements = runContourBottomLeftFill(ordered, bounds, gapMm, counter, maxEvaluations);
      if (cPlacements && verifyCandidateFast(cPlacements, bounds, gapMm)) {
        const cand = scoreCandidate(`contour-blf:${ordering}`, cPlacements, bounds);
        if (isBetterCandidate(cand, bestSolution)) {
          bestSolution = cand;
        }
      }
    }
  }

  const finalPlacements: WorkingPlacement[] = [...bestSolution.placements];
  const unplacedPieceIds: string[] = [];

  if (oversizedItems.length > 0) {
    if (overflowPolicy === 'isolate-row') {
      let cursorY =
        finalPlacements.length > 0
          ? Math.max(...finalPlacements.map((p) => p.rect.y + p.rect.h)) + gapMm
          : 0;
      for (const ov of oversizedItems) {
        // Wähle die am wenigsten überstehende fachlich erlaubte Orientierung
        const chosen = [...ov.variants].sort((a, b) => a.w - b.w || a.h - b.h)[0]!;
        const x = chosen.w <= bounds.fabricWidthMm ? mm(Math.floor((bounds.fabricWidthMm - chosen.w) / 2)) : mm(0);
        finalPlacements.push(makeWorkingPlacement(ov, chosen, x, mm(cursorY), false));
        cursorY += chosen.h + gapMm;
      }
    } else {
      for (const ov of oversizedItems) {
        unplacedPieceIds.push(ov.pieceId);
      }
    }
  }

  // Deterministische Ausgabereihenfolge: von oben nach unten, dann links nach rechts
  finalPlacements.sort(
    (a, b) =>
      a.rect.y - b.rect.y ||
      a.rect.x - b.rect.x ||
      a.item.sourcePieceIndex - b.item.sourcePieceIndex ||
      a.item.copyIndex - b.item.copyIndex,
  );

  const { rows: layoutRows, pieceRowIndex } = computeHorizontalBands(finalPlacements, bounds.xMinMm);
  const placedPieces: PlacedFabricPiece[] = finalPlacements.map((wp) => ({
    instanceKey: wp.item.instanceKey,
    pieceId: wp.item.pieceId,
    nameKey: wp.item.nameKey,
    sourcePieceIndex: wp.item.sourcePieceIndex,
    sourceModuleId: wp.item.sourceModuleId,
    material: wp.item.material,
    role: wp.item.role,
    copyIndex: wp.item.copyIndex,
    totalCopies: wp.item.totalCopies,
    count: 1,
    rect: wp.rect,
    netRect: wp.variant.netRect,
    sourceWidthMm: wp.item.sourceWidthMm,
    sourceHeightMm: wp.item.sourceHeightMm,
    radius: wp.variant.radius,
    rotationDeg: wp.variant.rot,
    grain: wp.variant.grain,
    foldEdge: wp.variant.foldEdge,
    contour: wp.contour,
    worldPolygon: wp.worldPolygon,
    spineLines: wp.variant.spineLines,
    crossLines: wp.variant.crossLines,
    zipV: wp.variant.zipV,
    zipH: wp.variant.zipH,
    placements: wp.variant.placements,
    rowIndex: pieceRowIndex.get(wp) ?? 0,
    fitsWidth: wp.fitsWidth,
  }));

  const usedHeightRaw = placedPieces.reduce((maxB, p) => Math.max(maxB, p.rect.y + p.rect.h), 0);
  const usedHeightMm = mm(usedHeightRaw);
  const pieceAreaMm2 = Math.round(placedPieces.reduce((sum, p) => sum + contourAreaMm2(p.contour), 0) * 100) / 100;
  const usableAreaMm2 = bounds.usableWidthMm * usedHeightMm;
  const grossAreaMm2 = bounds.fabricWidthMm * usedHeightMm;
  const utilizationPct =
    usableAreaMm2 > 0 ? clamp(round2((pieceAreaMm2 / usableAreaMm2) * 100), 0, 100) : 0;
  const geometricWastePct = usableAreaMm2 > 0 ? round2(Math.max(0, 100 - utilizationPct)) : 0;

  const rawMeters = ceilCentimetersToMeters(usedHeightMm);
  const grossHeightWithReserveMm = usedHeightMm * (1 + wastePct / 100);
  const reserveMm = mm(usedHeightMm * (wastePct / 100));
  const meters = ceilCentimetersToMeters(grossHeightWithReserveMm);
  const reserveMeters = round2(Math.max(0, meters - rawMeters));

  const verifiedMinGapMm = measureMinPairwiseGap(finalPlacements);
  const fitsInUsableWidth = oversizedItems.length === 0;
  const valid =
    unplacedPieceIds.length === 0 &&
    fitsInUsableWidth &&
    (verifiedMinGapMm === null || (gapMm === 0 ? verifiedMinGapMm >= 0 : verifiedMinGapMm >= gapMm - 1e-6));

  return {
    material,
    ...bounds,
    gapMm,
    usedHeightMm,
    rows: layoutRows.length,
    layoutRows,
    pieces: placedPieces,
    unplacedPieceIds,
    oversizedPieceIds,
    fitsInUsableWidth,
    valid,
    verifiedMinGapMm,
    pieceAreaMm2,
    usableAreaMm2,
    grossAreaMm2,
    utilizationPct,
    geometricWastePct,
    rawMeters,
    wastePct,
    reserveMm,
    reserveMeters,
    meters,
    strategy: bestSolution.strategy,
    evaluations: counter.evaluations,
  };
}

/**
 * Reproduzierbare Referenz-Implementierung des historischen Shelf-Packers (v1.3)
 * ausschließlich für transparente Vorher-/Nachher-Vergleichs- und Benchmark-Tests.
 */
export function legacyShelfPack(
  inputs: readonly NestingPieceInput[],
  fabricWidthMm: number,
  options?: { readonly gapMm?: number; readonly wastePct?: number },
): {
  readonly usedHeightMm: Mm;
  readonly rows: number;
  readonly rawMeters: number;
  readonly meters: number;
  readonly utilizationPct: number;
} {
  const bounds = computeFabricBounds(fabricWidthMm);
  const gap = options?.gapMm ?? 0;
  const wastePct = options?.wastePct ?? PRACTICE.fabricWastePct;
  const expanded: { w: number; h: number; area: number; idx: number }[] = [];
  inputs.forEach((p, idx) => {
    for (let c = 0; c < p.count; c++) {
      expanded.push({ w: p.w, h: p.h, area: p.w * p.h, idx });
    }
  });
  expanded.sort((a, b) => b.h - a.h || b.w - a.w || a.idx - b.idx);

  interface Shelf {
    y: number;
    h: number;
    usedW: number;
  }
  const shelves: Shelf[] = [];
  let cursorY = 0;
  let extraRows = 0;

  for (const pc of expanded) {
    if (pc.w > bounds.usableWidthMm) {
      cursorY += (cursorY > 0 ? gap : 0) + pc.h;
      extraRows += 1;
      continue;
    }
    let best: Shelf | null = null;
    for (const sh of shelves) {
      const reqW = sh.usedW === 0 ? pc.w : sh.usedW + gap + pc.w;
      if (reqW <= bounds.usableWidthMm) {
        if (!best || bounds.usableWidthMm - reqW < bounds.usableWidthMm - (best.usedW + gap + pc.w)) {
          best = sh;
        }
      }
    }
    if (!best) {
      const y = cursorY === 0 ? 0 : cursorY + gap;
      best = { y, h: pc.h, usedW: pc.w };
      shelves.push(best);
      cursorY = y + pc.h;
    } else {
      best.usedW = best.usedW === 0 ? pc.w : best.usedW + gap + pc.w;
      if (pc.h > best.h) {
        cursorY += pc.h - best.h;
        best.h = pc.h;
      }
    }
  }

  const usedHeightMm = mm(cursorY);
  const totalArea = expanded.reduce((s, p) => s + p.area, 0);
  const usableArea = bounds.usableWidthMm * usedHeightMm;
  const utilizationPct = usableArea > 0 ? round2((totalArea / usableArea) * 100) : 0;
  return {
    usedHeightMm,
    rows: shelves.length + extraRows,
    rawMeters: ceilCentimetersToMeters(usedHeightMm),
    meters: ceilCentimetersToMeters(usedHeightMm * (1 + wastePct / 100)),
    utilizationPct,
  };
}

/**
 * Automatisierter geometrischer Invarianten-Prüfer für jeden `FabricPlan`.
 * Liefert eine leere Liste (`[]`), wenn alle 10 geometrischen und fachlichen Garantien erfüllt sind.
 */
export function verifyNestingInvariants(
  plan: FabricPlan,
  expectedInputs?: readonly NestingPieceInput[],
  directionalFabric = false,
): readonly string[] {
  const errors: string[] = [];

  if (plan.usableWidthMm <= 0 || plan.usableWidthMm > plan.fabricWidthMm) {
    errors.push(`Ungültige Nutzbreite ${plan.usableWidthMm} mm für Stoffbreite ${plan.fabricWidthMm} mm.`);
  }
  if (plan.selvedgeLeftMm + plan.usableWidthMm + plan.selvedgeRightMm !== plan.fabricWidthMm) {
    errors.push('Webkanten + Nutzbreite summieren sich nicht exakt auf fabricWidthMm.');
  }
  if (plan.xMinMm !== plan.selvedgeLeftMm || plan.xMaxMm !== plan.selvedgeLeftMm + plan.usableWidthMm) {
    errors.push('xMinMm/xMaxMm stimmen nicht mit Webkante und Nutzbreite überein.');
  }

  // 1-3. Vollständigkeit, keine fehlenden und keine doppelten Teile
  const seenKeys = new Set<string>();
  for (const p of plan.pieces) {
    if (seenKeys.has(p.instanceKey)) {
      errors.push(`Doppeltes Schnittteil-Exemplar "${p.instanceKey}".`);
    }
    seenKeys.add(p.instanceKey);
  }

  if (expectedInputs) {
    const expectedTotal = expectedInputs.reduce((s, p) => s + p.count, 0);
    if (plan.unplacedPieceIds.length === 0 && plan.pieces.length !== expectedTotal) {
      errors.push(`Erwartet ${expectedTotal} platzierte Teile, erhalten ${plan.pieces.length}.`);
    }
    expectedInputs.forEach((inp, idx) => {
      const srcIdx = inp.sourcePieceIndex ?? idx;
      const matching = plan.pieces.filter((p) => p.sourcePieceIndex === srcIdx && p.pieceId === inp.id);
      if (!plan.unplacedPieceIds.includes(inp.id) && matching.length !== inp.count) {
        errors.push(`Teil "${inp.id}" (Index ${srcIdx}): erwartet ${inp.count} Kopien, platziert ${matching.length}.`);
      }
      const allowed = allowedRotationsForPiece(inp, directionalFabric);
      for (const m of matching) {
        if (!allowed.includes(m.rotationDeg)) {
          errors.push(`Teil "${inp.id}" hat unzulässige Rotation ${m.rotationDeg}° (erlaubt: ${allowed.join(', ')}°).`);
        }
        const expectedW = m.rotationDeg % 180 === 90 ? inp.h : inp.w;
        const expectedH = m.rotationDeg % 180 === 90 ? inp.w : inp.h;
        if (m.rect.w !== expectedW || m.rect.h !== expectedH) {
          errors.push(`Teil "${inp.id}" hat inkonsistente Rotationsmaße ${m.rect.w}×${m.rect.h} statt ${expectedW}×${expectedH}.`);
        }
      }
    });
  }

  // 4-5. Exakte Breiten- und Höhengrenzen
  let computedMaxBottom = 0;
  for (const p of plan.pieces) {
    if (p.rect.w <= 0 || p.rect.h <= 0) {
      errors.push(`Teil "${p.instanceKey}" hat nicht-positive Maße.`);
    }
    if (p.fitsWidth) {
      if (p.rect.x < plan.xMinMm || p.rect.x + p.rect.w > plan.xMaxMm) {
        errors.push(
          `Teil "${p.instanceKey}" verletzt Nutzbreite [${plan.xMinMm}, ${plan.xMaxMm}]: [${p.rect.x}, ${p.rect.x + p.rect.w}].`,
        );
      }
    } else if (!plan.oversizedPieceIds.includes(p.pieceId)) {
      errors.push(`Teil "${p.instanceKey}" überschreitet Nutzbreite, fehlt aber in oversizedPieceIds.`);
    }
    if (p.rect.y < 0 || p.rect.y + p.rect.h > plan.usedHeightMm) {
      errors.push(
        `Teil "${p.instanceKey}" liegt außerhalb [0, ${plan.usedHeightMm}]: [${p.rect.y}, ${p.rect.y + p.rect.h}].`,
      );
    }
    computedMaxBottom = Math.max(computedMaxBottom, p.rect.y + p.rect.h);
  }
  if (computedMaxBottom !== plan.usedHeightMm) {
    errors.push(`usedHeightMm (${plan.usedHeightMm}) != max(y + h) (${computedMaxBottom}).`);
  }

  // 6-7. Null Überlappungen und exakter Kontur-Mindestabstand >= gapMm für alle Teilepaare
  for (let i = 0; i < plan.pieces.length; i++) {
    for (let j = i + 1; j < plan.pieces.length; j++) {
      const a = plan.pieces[i]!;
      const b = plan.pieces[j]!;
      const dist = minContourDistanceMm(a, b);
      if (dist < 0) {
        errors.push(`Überlappung zwischen "${a.instanceKey}" und "${b.instanceKey}".`);
      } else if (plan.gapMm > 0 && dist < plan.gapMm - 1e-5) {
        errors.push(
          `Mindestabstand unterschritten zwischen "${a.instanceKey}" und "${b.instanceKey}": ${dist.toFixed(3)} mm < ${plan.gapMm} mm.`,
        );
      }
    }
  }

  // 9. Konsistenz des Verbrauchs
  const expectedRawMeters = ceilCentimetersToMeters(plan.usedHeightMm);
  const expectedMeters = ceilCentimetersToMeters(plan.usedHeightMm * (1 + plan.wastePct / 100));
  if (Math.abs(plan.rawMeters - expectedRawMeters) > 1e-9) {
    errors.push(`rawMeters (${plan.rawMeters}) widerspricht usedHeightMm (${plan.usedHeightMm} -> ${expectedRawMeters}).`);
  }
  if (Math.abs(plan.meters - expectedMeters) > 1e-9) {
    errors.push(`meters (${plan.meters}) widerspricht usedHeightMm + wastePct (${expectedMeters}).`);
  }

  return errors;
}

// ============================================================================
// Zentrales visuelles Layout-Modell (Single Source of Truth für Preview, HTML, SVG, PDF)
// ============================================================================

export interface VisualGrainArrow {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly headStartA: readonly [number, number];
  readonly headStartB: readonly [number, number];
  readonly headEndA: readonly [number, number];
  readonly headEndB: readonly [number, number];
}

export interface VisualPieceLabel {
  readonly mode: 'full' | 'compact' | 'badge';
  readonly orientation: 'horizontal' | 'vertical';
  /** Ankerpunkt in Stoff-Weltkoordinaten (mm), zentriert im sicheren Innenbereich des Schnittteils. */
  readonly centerX: number;
  readonly centerY: number;
  readonly primaryText: string;
  readonly secondaryText: string | null;
  readonly fontSizeMm: number;
  readonly secondaryFontSizeMm: number;
  readonly badgeNumber: number;
}

export interface VisualPlacedPiece {
  readonly badgeNumber: number;
  readonly placed: PlacedFabricPiece;
  readonly title: string;
  readonly dimensionLabel: string;
  readonly cutRect: Rect;
  readonly worldNetRect: Rect | null;
  readonly foldLine: { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number } | null;
  readonly grainArrow: VisualGrainArrow | null;
  readonly label: VisualPieceLabel;
}

export interface FabricPlanVisualModel {
  readonly plan: FabricPlan;
  readonly canvasWidthMm: Mm;
  readonly canvasHeightMm: Mm;
  readonly leftSelvedgeRect: Rect;
  readonly rightSelvedgeRect: Rect;
  readonly usableRect: Rect;
  readonly pieces: readonly VisualPlacedPiece[];
}

function computeGrainArrow(box: Rect, grain: GrainDirection): VisualGrainArrow | null {
  if (grain === 'none') return null;
  const padX = Math.max(6, Math.min(18, box.w * 0.16));
  const padY = Math.max(6, Math.min(18, box.h * 0.16));
  if (box.w <= 18 || box.h <= 18) return null;

  let x1: number;
  let y1: number;
  let x2: number;
  let y2: number;

  if (grain === 'lengthwise') {
    // Fadenlauf parallel zur Webkante (Y-Achse). Leicht seitlich versetzt, damit die mittige Beschriftung frei bleibt.
    const arrowX = box.w >= 70 ? box.x + Math.max(padX, Math.min(22, box.w * 0.14)) : box.x + box.w * 0.22;
    x1 = arrowX;
    y1 = box.y + padY;
    x2 = arrowX;
    y2 = box.y + box.h - padY;
  } else if (grain === 'crosswise') {
    const arrowY = box.h >= 60 ? box.y + box.h - Math.max(padY, Math.min(18, box.h * 0.16)) : box.y + box.h * 0.78;
    x1 = box.x + padX;
    y1 = arrowY;
    x2 = box.x + box.w - padX;
    y2 = arrowY;
  } else {
    const span = Math.min(box.w - 2 * padX, box.h - 2 * padY) * 0.55;
    if (span < 10) return null;
    x1 = box.x + padX;
    y1 = box.y + box.h - padY;
    x2 = x1 + span;
    y2 = y1 - span;
  }

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 12) return null;

  const headLen = clamp(len * 0.12, 3, 6);
  const headHalf = headLen * 0.55;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  return {
    x1,
    y1,
    x2,
    y2,
    headStartA: [x1 + ux * headLen + nx * headHalf, y1 + uy * headLen + ny * headHalf],
    headStartB: [x1 + ux * headLen - nx * headHalf, y1 + uy * headLen - ny * headHalf],
    headEndA: [x2 - ux * headLen + nx * headHalf, y2 - uy * headLen + ny * headHalf],
    headEndB: [x2 - ux * headLen - nx * headHalf, y2 - uy * headLen - ny * headHalf],
  };
}

function computeFoldSegment(
  rect: Rect,
  foldEdge: FoldEdge,
): { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number } | null {
  switch (foldEdge) {
    case 'top':
      return { x1: rect.x, y1: rect.y, x2: rect.x + rect.w, y2: rect.y };
    case 'bottom':
      return { x1: rect.x, y1: rect.y + rect.h, x2: rect.x + rect.w, y2: rect.y + rect.h };
    case 'left':
      return { x1: rect.x, y1: rect.y, x2: rect.x, y2: rect.y + rect.h };
    case 'right':
      return { x1: rect.x + rect.w, y1: rect.y, x2: rect.x + rect.w, y2: rect.y + rect.h };
    case 'none':
    default:
      return null;
  }
}

function computeSafePieceLabel(
  placed: PlacedFabricPiece,
  badgeNumber: number,
  title: string,
  dimensionLabel: string,
  safeBox: Rect,
): VisualPieceLabel {
  const copySuffix = placed.totalCopies > 1 ? ` (${placed.copyIndex}/${placed.totalCopies})` : '';
  const rotSuffix = placed.rotationDeg !== 0 ? ` · ${placed.rotationDeg}°` : '';
  const fullName = `${badgeNumber}. ${title}${copySuffix}`;
  const fullDims = `${dimensionLabel}${rotSuffix}`;

  const centerX = safeBox.x + safeBox.w / 2;
  const centerY = safeBox.y + safeBox.h / 2;

  const preferVertical = safeBox.h > safeBox.w * 1.45 && safeBox.w < 95 && safeBox.h >= 56;
  const spanAlong = preferVertical ? safeBox.h - 8 : safeBox.w - 8;
  const spanAcross = preferVertical ? safeBox.w - 6 : safeBox.h - 6;
  const orientation: 'horizontal' | 'vertical' = preferVertical ? 'vertical' : 'horizontal';

  if (spanAlong >= 52 && spanAcross >= 22) {
    const fontSizeMm = clamp(Math.min(spanAcross * 0.28, spanAlong / Math.max(10, Math.min(20, fullName.length * 0.62))), 7.5, 16);
    const maxChars = Math.max(6, Math.floor(spanAlong / (fontSizeMm * 0.58)));
    const secondaryFontSizeMm = clamp(fontSizeMm * 0.82, 6.5, 12.5);
    const maxDimChars = Math.max(6, Math.floor(spanAlong / (secondaryFontSizeMm * 0.56)));
    return {
      mode: 'full',
      orientation,
      centerX,
      centerY,
      primaryText: fullName.length <= maxChars ? fullName : String(badgeNumber),
      secondaryText: spanAcross >= fontSizeMm * 2.35 && fullDims.length <= maxDimChars ? fullDims : null,
      fontSizeMm: round2(fontSizeMm),
      secondaryFontSizeMm: round2(secondaryFontSizeMm),
      badgeNumber,
    };
  }

  if (spanAlong >= 26 && spanAcross >= 12) {
    const fontSizeMm = clamp(Math.min(spanAcross * 0.48, spanAlong * 0.24), 6.5, 11);
    const maxChars = Math.max(3, Math.floor(spanAlong / (fontSizeMm * 0.6)));
    return {
      mode: 'compact',
      orientation,
      centerX,
      centerY,
      primaryText: `${badgeNumber}. ${title}`.length <= maxChars ? `${badgeNumber}. ${title}` : String(badgeNumber),
      secondaryText: null,
      fontSizeMm: round2(fontSizeMm),
      secondaryFontSizeMm: round2(fontSizeMm * 0.85),
      badgeNumber,
    };
  }

  const badgeFont = clamp(Math.min(safeBox.w, safeBox.h) * 0.48, 5, 10);
  return {
    mode: 'badge',
    orientation: 'horizontal',
    centerX,
    centerY,
    primaryText: String(badgeNumber),
    secondaryText: null,
    fontSizeMm: round2(badgeFont),
    secondaryFontSizeMm: round2(badgeFont),
    badgeNumber,
  };
}

/**
 * Erzeugt aus einem zentralen `FabricPlan` das exakte visuelle Beschreibungsmodell.
 * Vorschau (`MaterialsView`/`PatternView`), Druckbogen (`buildPrintHtml`), SVG (`toSvg`)
 * und PDF (`buildPdf`) konsumieren exakt diese Koordinaten ohne eigene Layoutlogik.
 */
export function buildFabricPlanVisualModel(
  plan: FabricPlan,
  resolvePieceName: (placed: PlacedFabricPiece) => string,
): FabricPlanVisualModel {
  const canvasWidthMm = plan.fabricWidthMm;
  const canvasHeightMm = mm(Math.max(plan.usedHeightMm, 1));

  const visualPieces: VisualPlacedPiece[] = plan.pieces.map((placed, i) => {
    const badgeNumber = i + 1;
    const title = resolvePieceName(placed);
    const cutRect = placed.rect;
    const hasNetInset =
      placed.netRect.x > 0 ||
      placed.netRect.y > 0 ||
      placed.netRect.w < cutRect.w ||
      placed.netRect.h < cutRect.h;
    const worldNetRect: Rect | null = hasNetInset
      ? {
          x: mm(cutRect.x + placed.netRect.x),
          y: mm(cutRect.y + placed.netRect.y),
          w: placed.netRect.w,
          h: placed.netRect.h,
        }
      : null;

    const interiorBox = worldNetRect && worldNetRect.w >= 14 && worldNetRect.h >= 14 ? worldNetRect : cutRect;
    const grainArrow = computeGrainArrow(interiorBox, placed.grain);
    const foldLine = computeFoldSegment(cutRect, placed.foldEdge);
    const dimensionLabel = `${cutRect.w}×${cutRect.h} mm`;
    const label = computeSafePieceLabel(placed, badgeNumber, title, dimensionLabel, interiorBox);

    return {
      badgeNumber,
      placed,
      title,
      dimensionLabel,
      cutRect,
      worldNetRect,
      foldLine,
      grainArrow,
      label,
    };
  });

  return {
    plan,
    canvasWidthMm,
    canvasHeightMm,
    leftSelvedgeRect: { x: mm(0), y: mm(0), w: plan.selvedgeLeftMm, h: plan.usedHeightMm },
    rightSelvedgeRect: { x: plan.xMaxMm, y: mm(0), w: plan.selvedgeRightMm, h: plan.usedHeightMm },
    usableRect: { x: plan.xMinMm, y: mm(0), w: plan.usableWidthMm, h: plan.usedHeightMm },
    pieces: visualPieces,
  };
}
