/**
 * Gemeinsame Form-Bausteine — reine Funktionen, kein React, keine Zeit, kein Zufall.
 *
 * Diese Datei enthält ausschließlich das, was MEHRERE Grundformen brauchen:
 * Rechteck-Zuschnitte mit Nahtzugabe, Polygon-Zuschnitte, Flächenkarten
 * (Design-Koordinaten → Zuschnitt-Koordinaten) und Anker-Helfer.
 *
 * Der Zweck ist nicht „Aufräumen“, sondern eine einzige Wahrheit für die
 * Nahtzugabe-Verschiebung: Zuschnitt, Modul-Mapping, Nesting und Export müssen
 * dieselbe Kante sehen. Formen, die ihre eigene Kopie dieser Rechnung tragen,
 * driften genau dort auseinander.
 */
import { mm } from './geometry';
import type { ProjectBase } from './construction';
import { PRACTICE } from './practice';
import type {
  ClosureRole,
  LocalizedKey,
  PieceSpec,
  Pt,
  SnapAnchor,
} from './types';
import type { DesignView, FormPiece, Options } from './forms';

// ─── Optionen ────────────────────────────────────────────────────────────────

export const optStr = (o: Options | undefined, key: string, fallback: string): string => {
  const v = o?.[key];
  return typeof v === 'string' ? v : fallback;
};
export const optNum = (o: Options | undefined, key: string, fallback: number): number => {
  const v = o?.[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
};
export const optBool = (o: Options | undefined, key: string, fallback: boolean): boolean => {
  const v = o?.[key];
  return typeof v === 'boolean' ? v : fallback;
};

export type Mat = PieceSpec['material'];

// ─── Geometrie ───────────────────────────────────────────────────────────────

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export const bboxOf = (pts: readonly Pt[]): Box => {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};

/** Versetzt ein KONVEXES Polygon um `d` mm nach AUßEN (d > 0): Schnitt der verschobenen Kanten. */
export function offsetOutward(pts: readonly Pt[], d: number): Pt[] {
  if (pts.length < 3 || d === 0) return pts.map((p) => ({ x: p.x, y: p.y }));
  let area2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    const q = pts[(i + 1) % pts.length]!;
    area2 += p.x * q.y - q.x * p.y;
  }
  const sign = area2 > 0 ? 1 : -1;
  const shifted = pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const len = Math.hypot(dx, dy) || 1;
    return { px: p.x + (sign * dy * d) / len, py: p.y + (-sign * dx * d) / len, dx, dy };
  });
  return pts.map((_, i) => {
    const a = shifted[(i - 1 + pts.length) % pts.length]!;
    const b = shifted[i]!;
    const den = a.dx * b.dy - a.dy * b.dx;
    if (Math.abs(den) < 1e-9) return { x: b.px, y: b.py };
    const s = ((b.px - a.px) * b.dy - (b.py - a.py) * b.dx) / den;
    return { x: a.px + s * a.dx, y: a.py + s * a.dy };
  });
}

// ─── Zuschnittteile ──────────────────────────────────────────────────────────

/** Rechteckiges Zuschnittteil mit allseitiger Nahtzugabe. */
export const cutRect = (
  id: string,
  nameKey: LocalizedKey,
  netW: number,
  netH: number,
  nz: number,
  material: Mat,
  role: PieceSpec['role'],
  extra: Partial<PieceSpec> = {},
): PieceSpec => ({
  id,
  nameKey,
  kind: 'cut',
  w: mm(netW + 2 * nz),
  h: mm(netH + 2 * nz),
  netW: mm(netW),
  netH: mm(netH),
  count: 1,
  material,
  grain: 'lengthwise',
  certainty: 'exact',
  role,
  foldEdge: 'none',
  ...extra,
});

/**
 * Nicht-rechteckiges Teil aus Nähmaß-Polygon: die Zuschnittkontur ist die um
 * `nz` nach außen versetzte Fläche; beide Konturen werden so verschoben, dass
 * die Zuschnitt-Bounding-Box bei (0,0) beginnt.
 */
export const cutPoly = (
  id: string,
  nameKey: LocalizedKey,
  netPoly: readonly Pt[],
  nz: number,
  material: Mat,
  role: PieceSpec['role'],
  extra: Partial<PieceSpec> = {},
): PieceSpec => {
  const outer = offsetOutward(netPoly, nz);
  const bb = bboxOf(outer);
  const outerS = outer.map((p) => ({ x: p.x - bb.x, y: p.y - bb.y }));
  const netS = netPoly.map((p) => ({ x: p.x - bb.x, y: p.y - bb.y }));
  const nb = bboxOf(netS);
  const netW = mm(Math.round(nb.w));
  const netH = mm(Math.round(nb.h));
  const netX = mm(Math.max(0, Math.round(nb.x)));
  const netY = mm(Math.max(0, Math.round(nb.y)));
  const w = mm(Math.max(netX + netW, Math.ceil(bb.w)));
  const h = mm(Math.max(netY + netH, Math.ceil(bb.h)));
  return {
    id,
    nameKey,
    kind: 'cut',
    w,
    h,
    netW,
    netH,
    netX,
    netY,
    count: 1,
    material,
    grain: 'lengthwise',
    certainty: 'exact',
    role,
    foldEdge: 'none',
    shape: 'rect',
    poly: netS,
    cutPoly: outerS,
    ...extra,
  };
};

/** Bogen von a0° bis a1° (Grad; 0 = rechts, 90 = unten, −90 = oben). */
export const arc = (cx: number, cy: number, r: number, a0: number, a1: number): Pt[] => {
  const n = Math.min(8, Math.max(5, Math.ceil(Math.abs(a1 - a0) / 25)));
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return out;
};

export const dedupe = (pts: readonly Pt[]): Pt[] => {
  const out: Pt[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 1e-6) out.push({ x: p.x, y: p.y });
  }
  if (out.length > 1 && Math.hypot(out[0]!.x - out[out.length - 1]!.x, out[0]!.y - out[out.length - 1]!.y) < 1e-6) out.pop();
  return out;
};

/** D-förmige Fläche: unten gerundet (Radius r), oben gerade. */
export const dShapePoly = (W: number, H: number, r: number): Pt[] => {
  const rb = Math.max(0, Math.min(r, Math.min(W / 2, H)));
  return dedupe([
    { x: 0, y: 0 },
    { x: W, y: 0 },
    { x: W, y: H - rb },
    ...arc(W / 2, H - rb, rb, 0, 180),
    { x: 0, y: H - rb },
  ]);
};

// ─── Stofflagen ──────────────────────────────────────────────────────────────

/**
 * Zuschnitt eines Flächenzuschnitts mit deklarierter Faltkante.
 *
 * Ein gefaltetes Panel (Buchform) ist EIN Teil mit einer Bruchkante; das
 * Nähfeld liegt zwischen Bruch und gegenüberliegender Nahtkante. Die
 * Nahtzugabe-Verschiebung übernimmt `buildPieces` aus `netX/netY`, deshalb
 * bleibt diese Funktion bei den reinen Maßen.
 */
export const foldedPanel = (
  id: string,
  nameKey: LocalizedKey,
  bookW: number,
  bookH: number,
  nz: number,
  material: Mat,
  role: PieceSpec['role'],
  spineLines: readonly number[],
  extra: Partial<PieceSpec> = {},
): PieceSpec =>
  cutRect(id, nameKey, bookW, bookH, nz, material, role, {
    spineLines: spineLines.map((x) => mm(x)),
    ...extra,
  });

// ─── Flächenkarten (Design → Zuschnitt) ──────────────────────────────────────

/**
 * Ein Zuschnittteil, das eine oder beide Design-Flächen trägt.
 *
 * `toPiece` ist die EINZIGE Stelle, an der Design-Koordinaten (aufgeschlagenes
 * Mäppchen, x = 0 … bookW) auf Zuschnitt-Koordinaten (Teilnetz ab 0) abgebildet
 * werden. Das Modul-Mapping (`mapPlacementToFormPiece`) nutzt dieselbe Funktion,
 * deshalb sitzt ein von Hand markiertes Rechteck exakt dort, wo das Modul liegt.
 */
export interface FacePieces {
  readonly pieces: readonly FormPiece[];
  /** Design → Zuschnitt; identisch für alle Teile dieser Fläche. */
  readonly toPiece: (x: number, y: number) => { x: number; y: number };
}

/** Eine Fläche (Design-Rechteck) als eigenes Zuschnittteil. */
export const facePiece = (
  spec: PieceSpec,
  face: 'left' | 'right' | 'both',
  d: DesignView,
  nz: number,
): FormPiece => ({
  spec,
  faces: spec.material === 'lining' ? 'none' : face,
  toPiece: face === 'right'
    ? (x, y) => ({ x: x - d.rightOrigin + nz, y: y + nz })
    : (x, y) => ({ x: x + nz, y: y + nz }),
});

/** Kürzt einen Fortschrittswert auf [min, max] — für Material- und Optionsablesung. */
export const clampInt = (v: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, Math.round(v)));

// ─── Anker-Helfer ────────────────────────────────────────────────────────────

export type AnchorKind = 'center' | 'upper' | 'lower';

const kindY = (d: DesignView, kind: AnchorKind): number =>
  kind === 'center' ? Math.round(d.bookH / 2) : kind === 'upper' ? Math.round(d.bookH * 0.3) : Math.round(d.bookH * 0.7);

/** Anker an der Öffnungskante (Stirnkante) des Mäppchens. */
export const foreAnchor = (
  d: DesignView,
  side: 'fore-left' | 'fore-right',
  kind: AnchorKind,
  roles: readonly ClosureRole[],
): SnapAnchor => ({
  id: `${side}:${kind}`,
  edge: side,
  x: side === 'fore-left' ? 0 : d.bookW,
  y: kindY(d, kind),
  nx: side === 'fore-left' ? -1 : 1,
  ny: 0,
  tx: 0,
  ty: 1,
  zoneLengthMm: Math.round(d.bookH / 3),
  roles,
  labelKey: `anchor.${side}.${kind}`,
  position: kind,
});

/** Anker an der oberen Kante (Buchrücken-Kante der aufgeschlagenen Fläche). */
export const topAnchor = (
  id: string,
  x: number,
  roles: readonly ClosureRole[],
  labelKey: LocalizedKey,
  zone: number,
): SnapAnchor => ({
  id,
  edge: 'top',
  x: Math.round(x),
  y: 0,
  nx: 0,
  ny: -1,
  tx: 1,
  ty: 0,
  zoneLengthMm: zone,
  roles,
  labelKey,
  position: 'center',
});

/** Anker an der Außenkante einer Wickel-/Rollform. */
export const wrapAnchor = (d: DesignView, kind: AnchorKind, roles: readonly ClosureRole[]): SnapAnchor => ({
  id: `wrap:${kind}`,
  edge: 'wrap',
  x: d.bookW,
  y: kindY(d, kind),
  nx: 1,
  ny: 0,
  tx: 0,
  ty: 1,
  zoneLengthMm: Math.round(d.bookH / 3),
  roles,
  labelKey: `anchor.wrap.${kind}`,
  position: kind,
});

/** Anker auf einer Fläche (Klappenspitze, Außentasche). */
export const surfaceAnchor = (
  id: string,
  x: number,
  y: number,
  roles: readonly ClosureRole[],
  labelKey: LocalizedKey,
  zone: number,
): SnapAnchor => ({
  id,
  edge: 'surface',
  x: Math.round(x),
  y: Math.round(y),
  nx: 0,
  ny: -1,
  tx: 1,
  ty: 0,
  zoneLengthMm: zone,
  roles,
  labelKey,
  position: 'center',
});

export const foreSet = (d: DesignView, roles: readonly ClosureRole[]): SnapAnchor[] => [
  foreAnchor(d, 'fore-right', 'center', roles),
  foreAnchor(d, 'fore-left', 'center', roles),
  foreAnchor(d, 'fore-right', 'upper', roles),
  foreAnchor(d, 'fore-left', 'upper', roles),
  foreAnchor(d, 'fore-right', 'lower', roles),
  foreAnchor(d, 'fore-left', 'lower', roles),
];

export const ROLE_SETS = {
  fore: ['strap', 'snap', 'magnet', 'toggle', 'button', 'buckle', 'tie'] as const,
  wrap: ['tie', 'strap'] as const,
  flap: ['snap', 'magnet', 'toggle', 'button'] as const,
  handle: ['handle'] as const,
  zipPull: ['zip-pull'] as const,
};

// ─── Material-Helfer ─────────────────────────────────────────────────────────

/** Reißverschluss-Materialzeile aus einer Öffnungslänge (incl. Endblenden). */
export const zipMaterial = (openingMm: number, spec = 'rv-spiral-5mm') => ({
  kind: 'zipper' as const,
  spec,
  labelKey: 'mat.zipper',
  amount: Math.round(openingMm + 2 * PRACTICE.zipEndTabMm),
  unit: 'mm' as const,
  certainty: 'exact' as const,
  basisKey: 'basis.formZip',
  basisValues: { oeffnung: Math.round(openingMm), blende: PRACTICE.zipEndTabMm },
  purchaseHintKey: 'hint.formZip',
});

/**
 * Nächstliegende handelsübliche Reißverschlusslänge.
 *
 * Ein RV wird in festen Längen gekauft. Eine Form, die 236 mm Öffnung
 * braucht, verlangt keinen 236-mm-RV, sondern rundet auf die nächste
 * lieferbare Länge AUF (`PRACTICE.zipStandardLängenMm`). Die Zahl steht in
 * `practice.ts`, damit Einkaufsliste und Anleitung dieselbe Länge nennen.
 */
export function standardZipLengthMm(openingMm: number): number {
  const need = Math.round(openingMm + 2 * PRACTICE.zipEndOverlapMm);
  return PRACTICE.zipStandardLängenMm.find((l) => l >= need) ?? Math.ceil(need / 50) * 50;
}

/** Gurtband-Materialzeile (Aufhängung, Griff, Bindeband). */
export const webbingMaterial = (lengthMm: number, widthMm: number) => ({
  kind: 'webbing' as const,
  spec: `gurtband-${Math.round(widthMm)}mm`,
  labelKey: 'mat.webbing',
  amount: Math.round(lengthMm),
  unit: 'mm' as const,
  certainty: 'exact' as const,
  basisKey: 'basis.webbingLen',
  basisValues: { laenge: Math.round(lengthMm), breite: Math.round(widthMm) },
  purchaseHintKey: 'hint.webbing',
});

/** Gummiband (Flaschenhalter, Ordnerbänder). */
export const elasticMaterial = (lengthMm: number, widthMm: number) => ({
  kind: 'elastic' as const,
  spec: `gummiband-${Math.round(widthMm)}mm`,
  labelKey: 'mat.elastic',
  amount: Math.round(lengthMm),
  unit: 'mm' as const,
  certainty: 'exact' as const,
  basisKey: 'basis.elasticLen',
  basisValues: { laenge: Math.round(lengthMm), breite: Math.round(widthMm) },
});

/** Kontraststoff, wenn die Formoption `kontrast` gesetzt ist — sonst Hauptstoff. */
export const accentMat = (kontrast: boolean): Mat => (kontrast ? 'contrast' : 'fabric');

// ─── Häufige Prüfungen ───────────────────────────────────────────────────────

/**
 * Ein Maßbereichs-Befund (V-G-32) für ein Grundform-Maß.
 *
 * `labelKey` ist der i18n-Schlüssel des Maßes, nicht der Text — `Finding.values`
 * trägt nur Zahlen und Schlüssel (Architekturregel K-05).
 */
export const rangeFinding = (
  key: 'widthMm' | 'heightMm' | 'spineWidthMm' | 'depthMm' | 'cornerRadiusMm',
  value: number,
  min: number,
  max: number,
  labelKey: LocalizedKey,
) => ({
  ruleId: 'V-G-32',
  severity: 'error' as const,
  subject: { kind: 'panel' as const },
  values: { mass: labelKey, wert: Math.round(value), min, max },
  fix: { kind: 'setBaseDim' as const, key, toMm: Math.round(value < min ? min : max) },
  dismissible: false,
});

/** Effektive Tiefe einer Form (Basis-Tiefe oder Rückfallwert). */
export const depthOf = (b: ProjectBase, fallback: number): number => {
  const v = b.depthMm;
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
};
