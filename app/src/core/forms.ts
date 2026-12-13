/**
 * Grundformen (Bauformen) des Mäppchens/Etuis.
 *
 * Jede Grundform ist eine eigenständige Schnittkonstruktion: sie beschreibt,
 * aus welchen Zuschnittteilen das Etui besteht, wie die drei Nutzermaße
 * (Länge/Breite/Höhe-Tiefe) auf die Innenflächen der Design-Ansicht wirken,
 * welche Mittelzone (Bund, Boden, Falz, Grundseite) die beiden Flächen trennt,
 * wo der Reißverschluss läuft, welche Verschlussrollen außen befestigt werden
 * dürfen und wie das geschlossene Etui aussieht.
 *
 * Reine Funktionen — kein React, keine Zeit, kein Zufall. Alle Maße in mm.
 *
 * Gemeinsames Modell der Design-Ansicht (für ALLE Formen identisch, damit
 * Layout, Platzierung und Canvas unverändert funktionieren):
 *
 *   x = 0            faceW        rightOrigin         bookW
 *   │◀── linke Fläche ──▶│◀ Mittelzone ▶│◀── rechte Fläche ──▶│
 *   Öffnungskante (Stirn-/RV-Kante)        Falz/Bund           Öffnungskante
 *
 * Die Außenkanten x = 0 und x = bookW sind die Öffnung; dort liegen die
 * Snap-on-Anker für Verschlüsse (siehe `anchors.ts`).
 */
import { mm, type Mm } from './geometry';
import { computeLinearPanelLayout, PANEL_LIMITS, type PanelSpec } from './panels';
import { LIMITS, PRACTICE } from './practice';
import type {
  BaseDimKey,
  BaseFormId,
  ClosureRole,
  Finding,
  LocalizedKey,
  PieceSpec,
  Pt,
  Side,
  SnapAnchor,
} from './types';
import type { ProjectBase } from './construction';
import {
  accentMat as accentMatOf,
  foreAnchor as partForeAnchor,
  foreSet as partForeSet,
  optNum,
  optStr,
  rangeFinding,
  wrapAnchor as partWrapAnchor,
  zipMaterial,
} from './form-parts';

export { optBool, optNum, optStr } from './form-parts';

// Produktformen: eigenes Modul (kein Zyklus, da es nur TYPEN aus
// `form-types.ts` zieht). Hier registriert, damit `FORMS` die eine Wahrheit
// für alle Vorlagen bleibt.
import { PRODUCT_FORMS } from './product-forms-a';
import { PRODUCT_FORMS_B } from './product-forms-b';
import { PRODUCT_FORMS_C } from './product-forms-c';

export type {
  BaseFormDef,
  DesignCap,
  DesignView,
  DimSpec,
  FormContext,
  FormPiece,
  Options,
  OptionSpec,
  OptionValue,
  Silhouette,
  ZipEdge,
} from './form-types';
import type {
  BaseFormDef,
  DesignView,
  DimSpec,
  FormContext,
  FormPiece,
  Options,
  OptionSpec,
  OptionValue,
} from './form-types';

// ─── Hilfen ──────────────────────────────────────────────────────────────────

const FORE_ROLES: readonly ClosureRole[] = ['strap', 'snap', 'magnet', 'toggle', 'button', 'buckle', 'tie'];
const WRAP_ROLES: readonly ClosureRole[] = ['tie', 'strap'];
const FLAP_ROLES: readonly ClosureRole[] = ['snap', 'magnet', 'toggle', 'button'];
const HANDLE_ROLE: readonly ClosureRole[] = ['handle'];
const ZIP_PULL_ROLE: readonly ClosureRole[] = ['zip-pull'];



import type { Mat } from './form-parts';

/** Rechteckiges Zuschnittteil mit allseitiger Nahtzugabe. */
const cutRect = (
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

const bboxOf = (pts: readonly Pt[]): { x: number; y: number; w: number; h: number } => {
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
  // y zeigt nach unten: bei positivem area2 (Uhrzeigersinn auf dem Schirm) zeigt (dy, -dx) nach innen, also außen = (-dy, dx) -> sign = +1.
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

/**
 * Nicht-rechteckiges Teil aus Nähmaß-Polygon: die Zuschnittkontur ist die um
 * `nz` nach außen versetzte Fläche; beide Konturen werden so verschoben, dass
 * die Zuschnitt-Bounding-Box bei (0,0) beginnt. `radiusMm` bleibt 0 — das
 * Nesting packt die Bounding-Box (konservativ, nie zu knapp).
 */
const cutPoly = (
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
const arc = (cx: number, cy: number, r: number, a0: number, a1: number): Pt[] => {
  const n = Math.min(8, Math.max(5, Math.ceil(Math.abs(a1 - a0) / 25)));
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return out;
};

const dedupe = (pts: readonly Pt[]): Pt[] => {
  const out: Pt[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 1e-6) out.push({ x: p.x, y: p.y });
  }
  if (out.length > 1 && Math.hypot(out[0]!.x - out[out.length - 1]!.x, out[0]!.y - out[out.length - 1]!.y) < 1e-6) out.pop();
  return out;
};





/** Konstruktionsteil (Faltenstreifen, Deckel, Trenner) — Stoff oder Kontraststoff. */
const accentMat = (ctx: FormContext): Mat => accentMatOf(ctx.kontrast);

// ─── Anker-Helfer ────────────────────────────────────────────────────────────

const foreAnchor: typeof partForeAnchor = (...args) => partForeAnchor(...args);

const topAnchor = (id: string, x: number, roles: readonly ClosureRole[], labelKey: LocalizedKey, zone: number): SnapAnchor => ({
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

const wrapAnchor: typeof partWrapAnchor = (...args) => partWrapAnchor(...args);

const surfaceAnchor = (id: string, x: number, y: number, roles: readonly ClosureRole[], labelKey: LocalizedKey, zone: number): SnapAnchor => ({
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

const foreSet: typeof partForeSet = (...args) => partForeSet(...args);

/** Reißverschluss-Enden oben (bei Formen mit RV in der Oberkante). */
const zipPullTop = (d: DesignView): SnapAnchor[] => [
  topAnchor('zip-pull:left', d.faceW * 0.08, ZIP_PULL_ROLE, 'anchor.zipPull.left', 24),
  topAnchor('zip-pull:right', d.rightOrigin + d.faceW * 0.92, ZIP_PULL_ROLE, 'anchor.zipPull.right', 24),
];

const handleTop = (d: DesignView): SnapAnchor => topAnchor('top:back', d.faceW / 2, HANDLE_ROLE, 'anchor.top.back', Math.round(d.faceW / 3));

const KONTRAST_OPTION: OptionSpec = {
  key: 'kontrast',
  labelKey: 'form.opt.kontrast',
  kind: 'bool',
  default: false,
  helpKey: 'form.opt.kontrast.help',
};

const dim = (key: BaseDimKey, labelKey: LocalizedKey, min: number, max: number, step = 1, extra: Partial<DimSpec> = {}): DimSpec => ({
  key,
  labelKey,
  min,
  max,
  step,
  ...extra,
});

/** Beide Flächen + Mittelzone als EIN Teil (Buch-, Streifen-, Mantelkonstruktion). */
const stripPiece = (
  d: DesignView,
  nz: number,
  id: string,
  nameKey: LocalizedKey,
  material: Mat,
  role: PieceSpec['role'],
  extra: Partial<PieceSpec> = {},
  /** Panel-Falzkanten (mm, netto) — setzen die Form-Falzkanten AB, wenn Panels die Geometrie bestimmen. */
  panelFoldLines?: readonly number[],
): FormPiece => ({
  spec: cutRect(id, nameKey, d.bookW, d.bookH, nz, material, role, {
    spineLines:
      panelFoldLines !== undefined
        ? panelFoldLines.map((x) => mm(nz + x))
        : d.spineW > 0
          ? [mm(nz + d.faceW), mm(nz + d.rightOrigin)]
          : [],
    ...extra,
  }),
  faces: role === 'lining' ? 'none' : 'both',
  toPiece: (x, y) => ({ x: x + nz, y: y + nz }),
});

/** Zwei getrennte Teile (Rücken-/Vorderseite), Fläche links/rechts. */
const twoPanelPieces = (
  d: DesignView,
  nz: number,
  ctx: FormContext,
  nameBack: LocalizedKey,
  nameFront: LocalizedKey,
  radius = 0,
  extraBack: Partial<PieceSpec> = {},
): FormPiece[] => {
  const W = d.faceW;
  const H = d.faceH;
  const mk = (id: string, nameKey: LocalizedKey, material: Mat, faces: 'left' | 'right', role: PieceSpec['role'], extra: Partial<PieceSpec> = {}): FormPiece => ({
    spec: cutRect(id, nameKey, W, H, nz, material, role, { radiusMm: radius, ...extra }),
    faces,
    toPiece: (x, y) => (faces === 'left' ? { x: x + nz, y: y + nz } : { x: x - d.rightOrigin + nz, y: y + nz }),
  });
  const out: FormPiece[] = [mk('panel-aussen', nameBack, 'fabric', 'left', 'panel', extraBack), mk('deckel-aussen', nameFront, 'fabric', 'right', 'construction')];
  if (ctx.hasLining) {
    out.push(mk('panel-futter', 'piece.panel-futter', 'lining', 'left', 'lining'));
    out.push(mk('deckel-futter', 'piece.deckel-futter', 'lining', 'right', 'lining'));
  }
  return out;
};

/** D-förmiges Teil (quadratische Oberkante, halbrunde Unterkante) als Polygon. */
const dShapePoly = (W: number, H: number, r: number): Pt[] => {
  const rr = Math.max(0, Math.min(r, W / 2, H));
  if (rr <= 0) return [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }];
  return dedupe([{ x: 0, y: 0 }, { x: W, y: 0 }, ...arc(W - rr, H - rr, rr, 0, 90), { x: rr, y: H }, ...arc(rr, H - rr, rr, 90, 180)]);
};

/** Zwei D-förmige Teile (Kosmetik-/Flachetui mit gerader RV-Kante und Rundung). */
const twoDShapePieces = (
  d: DesignView,
  nz: number,
  ctx: FormContext,
  nameBack: LocalizedKey,
  nameFront: LocalizedKey,
  radius: number,
): FormPiece[] => {
  const poly = dShapePoly(d.faceW, d.faceH, radius);
  const mk = (id: string, nameKey: LocalizedKey, material: Mat, faces: 'left' | 'right', role: PieceSpec['role'], extra: Partial<PieceSpec> = {}): FormPiece => {
    const spec = cutPoly(id, nameKey, poly, nz, material, role, { shape: 'd-shape', radiusMm: radius, ...extra });
    return {
      spec,
      faces,
      toPiece: (x, y) => { const nx0 = spec.netX ?? nz; const ny0 = spec.netY ?? nz; return faces === 'left' ? { x: x + nx0, y: y + ny0 } : { x: x - d.rightOrigin + nx0, y: y + ny0 }; },
    };
  };
  const out: FormPiece[] = [mk('panel-aussen', nameBack, 'fabric', 'left', 'panel'), mk('deckel-aussen', nameFront, 'fabric', 'right', 'construction')];
  if (ctx.hasLining) {
    out.push(mk('panel-futter', 'piece.panel-futter', 'lining', 'left', 'lining'));
    out.push(mk('deckel-futter', 'piece.deckel-futter', 'lining', 'right', 'lining'));
  }
  return out;
};

// ─── Grundformen ──────────────────────────────────────────────────────────────

// 1. Klappmäppchen (Buch) — bestehende Konstruktion: ein Panel, in der Mitte gefaltet.
const BOOK: BaseFormDef = {
  id: 'book',
  nameKey: 'form.book.name',
  descKey: 'form.book.desc',
  icon: 'book',
  dims: [
    dim('widthMm', 'form.book.dim.widthMm', LIMITS.baseWidthMm.min, LIMITS.baseWidthMm.max, 5),
    dim('heightMm', 'form.book.dim.heightMm', LIMITS.baseHeightMm.min, LIMITS.baseHeightMm.max, 5),
    // Buchform bleibt bei 90 mm Bund — darüber ist es kein Buch mehr.
    dim('spineWidthMm', 'form.book.dim.spineWidthMm', LIMITS.spineWidthMm.min, 90, 2),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', LIMITS.cornerRadiusMm.min, LIMITS.cornerRadiusMm.max, 2),
  ],
  options: [KONTRAST_OPTION],
  derive: (b) => b,
  design: (b) => ({
    form: 'book',
    faceW: b.widthMm,
    faceH: b.heightMm,
    spineW: b.spineWidthMm,
    bookW: 2 * b.widthMm + b.spineWidthMm,
    bookH: b.heightMm,
    rightOrigin: b.widthMm + b.spineWidthMm,
    closedW: b.widthMm,
    closedH: b.heightMm,
    closedD: b.spineWidthMm,
    faceLeftKey: 'form.book.faceLeft',
    faceRightKey: 'form.book.faceRight',
    spineKey: 'form.book.spine',
    zipEdges: ['none'],
    caps: [],
    silhouette: 'book',
    bulkAgainst: 'spine',
  }),
  pieces: (b, ctx) => {
    const d = designView(b);
    const pg = panelGeometry(b);
    const folds = pg?.mode === 'fold' ? pg.foldLines : pg ? [] : undefined;
    const out: FormPiece[] = [stripPiece(d, ctx.nz, 'panel-aussen', 'piece.panel-aussen', 'fabric', 'panel', { noteKey: 'note.panel-aussen' }, folds)];
    if (ctx.hasLining) out.push(stripPiece(d, ctx.nz, 'panel-futter', 'piece.panel-futter', 'lining', 'lining', { noteKey: 'note.panel-futter' }, folds));
    return out;
  },
  extraMaterials: () => [],
  operations: () => [],
  closeOp: { titleKey: 'op.close-panel', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < LIMITS.baseWidthMm.min || b.widthMm > LIMITS.baseWidthMm.max) out.push(rangeFinding('widthMm', b.widthMm, LIMITS.baseWidthMm.min, LIMITS.baseWidthMm.max, 'form.book.dim.widthMm'));
    if (b.heightMm < LIMITS.baseHeightMm.min || b.heightMm > LIMITS.baseHeightMm.max) out.push(rangeFinding('heightMm', b.heightMm, LIMITS.baseHeightMm.min, LIMITS.baseHeightMm.max, 'form.book.dim.heightMm'));
    if (b.spineWidthMm > 90) out.push(rangeFinding('spineWidthMm', b.spineWidthMm, LIMITS.spineWidthMm.min, 90, 'form.book.dim.spineWidthMm'));
    return out;
  },
  anchors: (d) => [...foreSet(d, FORE_ROLES), handleTop(d)],
  closureRoles: [...FORE_ROLES, 'handle'],
};

// 2. Klassisches Federmäppchen: EIN Körper, am Boden gefaltet, RV über die volle Länge.
const RECT_ZIP: BaseFormDef = {
  id: 'rect-zip',
  nameKey: 'form.rect-zip.name',
  descKey: 'form.rect-zip.desc',
  icon: 'zipper',
  dims: [
    dim('heightMm', 'form.rect-zip.dim.heightMm', 120, 400, 5),
    dim('widthMm', 'form.rect-zip.dim.widthMm', 60, 200, 5),
    dim('spineWidthMm', 'form.rect-zip.dim.spineWidthMm', 0, 15, 1),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 0, 30, 2),
  ],
  options: [KONTRAST_OPTION],
  derive: (b) => b,
  design: (b) => ({
    form: 'rect-zip',
    faceW: b.widthMm,
    faceH: b.heightMm,
    spineW: b.spineWidthMm,
    bookW: 2 * b.widthMm + b.spineWidthMm,
    bookH: b.heightMm,
    rightOrigin: b.widthMm + b.spineWidthMm,
    closedW: b.heightMm,
    closedH: b.widthMm,
    closedD: b.spineWidthMm,
    faceLeftKey: 'form.rect-zip.faceLeft',
    faceRightKey: 'form.rect-zip.faceRight',
    spineKey: 'form.rect-zip.spine',
    zipEdges: ['fore'],
    caps: [],
    silhouette: 'flat',
    bulkAgainst: 'none',
  }),
  pieces: (b, ctx) => {
    const d = RECT_ZIP.design(b);
    const nz = ctx.nz;
    // Körper liegend: Zuschnittbreite = Länge entlang RV, -höhe = 2·Höhe + Bodenfalze.
    const body = (id: string, nameKey: LocalizedKey, material: Mat, role: PieceSpec['role']): FormPiece => ({
      spec: cutRect(id, nameKey, d.faceH, d.bookW, nz, material, role, {
        grain: 'crosswise',
        crossLines: [mm(nz + d.faceW), mm(nz + d.rightOrigin)],
        zipV: [mm(nz), mm(nz + d.faceH)],
        noteKey: role === 'panel' ? 'note.rect-zip.body' : undefined,
      }),
      faces: role === 'lining' ? 'none' : 'both',
      // Design (x,y) → Körper (x = y entlang RV, y = x von der RV-Kante zur Falte)
      toPiece: (x, y) => ({ x: y + nz, y: x + nz }),
    });
    const out: FormPiece[] = [body('panel-aussen', 'form.rect-zip.piece.body', 'fabric', 'panel')];
    if (ctx.hasLining) out.push(body('panel-futter', 'piece.panel-futter', 'lining', 'lining'));
    return out;
  },
  extraMaterials: (b) => [zipMaterial(RECT_ZIP.design(b).faceH)],
  operations: (b) => [{ kind: 'install-zip', dependsOn: [], titleKey: 'form.rect-zip.op.zip', values: { laenge: RECT_ZIP.design(b).faceH } }],
  closeOp: { titleKey: 'form.rect-zip.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.heightMm < 120 || b.heightMm > 400) out.push(rangeFinding('heightMm', b.heightMm, 120, 400, 'form.rect-zip.dim.heightMm'));
    if (b.widthMm < 60 || b.widthMm > 200) out.push(rangeFinding('widthMm', b.widthMm, 60, 200, 'form.rect-zip.dim.widthMm'));
    if (b.spineWidthMm > 15) out.push(rangeFinding('spineWidthMm', b.spineWidthMm, 0, 15, 'form.rect-zip.dim.spineWidthMm'));
    if (b.cornerRadiusMm > 30) out.push(rangeFinding('cornerRadiusMm', b.cornerRadiusMm, 0, 30, 'form.dim.cornerRadiusMm'));
    return out;
  },
  anchors: (d) => [foreAnchor(d, 'fore-right', 'upper', ZIP_PULL_ROLE), foreAnchor(d, 'fore-left', 'upper', ZIP_PULL_ROLE), foreAnchor(d, 'fore-right', 'center', HANDLE_ROLE)],
  closureRoles: ['zip-pull', 'handle'],
};

// 3. Flaches, längliches Etui: zwei getrennte Teile, eingelassener RV in der Obernaht.
const FLAT_POUCH: BaseFormDef = {
  id: 'flat-pouch',
  nameKey: 'form.flat-pouch.name',
  descKey: 'form.flat-pouch.desc',
  icon: 'pouch',
  dims: [
    dim('widthMm', 'form.flat-pouch.dim.widthMm', 100, 400, 5),
    dim('heightMm', 'form.flat-pouch.dim.heightMm', 60, 260, 5),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 0, 60, 2),
  ],
  options: [KONTRAST_OPTION],
  derive: (b) => ({ ...b, spineWidthMm: 0 }),
  design: (b) => ({
    form: 'flat-pouch',
    faceW: b.widthMm,
    faceH: b.heightMm,
    spineW: 0,
    bookW: 2 * b.widthMm,
    bookH: b.heightMm,
    rightOrigin: b.widthMm,
    closedW: b.widthMm,
    closedH: b.heightMm,
    closedD: 0,
    faceLeftKey: 'form.flat-pouch.faceLeft',
    faceRightKey: 'form.flat-pouch.faceRight',
    spineKey: 'form.flat-pouch.spine',
    zipEdges: ['top'],
    caps: [],
    silhouette: 'flat',
    bulkAgainst: 'none',
  }),
  pieces: (b, ctx) => {
    const d = FLAT_POUCH.design(b);
    const r = Math.min(b.cornerRadiusMm, Math.floor(d.faceH / 2));
    return r > 0 ? twoDShapePieces(d, ctx.nz, ctx, 'form.flat-pouch.piece.back', 'form.flat-pouch.piece.front', r) : twoPanelPieces(d, ctx.nz, ctx, 'form.flat-pouch.piece.back', 'form.flat-pouch.piece.front');
  },
  extraMaterials: (b) => [zipMaterial(Math.max(PRACTICE.minZipMm, FLAT_POUCH.design(b).faceW - 40))],
  operations: (b) => [{ kind: 'install-zip', dependsOn: [], titleKey: 'form.flat-pouch.op.zip', values: { laenge: Math.max(PRACTICE.minZipMm, FLAT_POUCH.design(b).faceW - 40) } }],
  closeOp: { titleKey: 'form.flat-pouch.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 100 || b.widthMm > 400) out.push(rangeFinding('widthMm', b.widthMm, 100, 400, 'form.flat-pouch.dim.widthMm'));
    if (b.heightMm < 60 || b.heightMm > 260) out.push(rangeFinding('heightMm', b.heightMm, 60, 260, 'form.flat-pouch.dim.heightMm'));
    return out;
  },
  anchors: (d) => [...zipPullTop(d), handleTop(d)],
  closureRoles: ['zip-pull', 'handle'],
};

// 4. Voluminöses Etui mit Boden und Seitenfalten — entweder Faltenstreifen oder Bodenecken.
const BOX_POUCH: BaseFormDef = {
  id: 'box-pouch',
  nameKey: 'form.box-pouch.name',
  descKey: 'form.box-pouch.desc',
  icon: 'box',
  dims: [
    dim('widthMm', 'form.box-pouch.dim.widthMm', 100, 400, 5),
    dim('heightMm', 'form.box-pouch.dim.heightMm', 70, 300, 5),
    dim('spineWidthMm', 'form.box-pouch.dim.spineWidthMm', 20, 90, 2),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 0, 30, 2),
  ],
  options: [
    {
      key: 'boden',
      labelKey: 'form.opt.boden',
      kind: 'enum',
      default: 'streifen',
      options: [
        { value: 'streifen', labelKey: 'form.opt.boden.streifen' },
        { value: 'ecken', labelKey: 'form.opt.boden.ecken' },
      ],
      helpKey: 'form.opt.boden.help',
    },
    KONTRAST_OPTION,
  ],
  derive: (b) => b,
  design: (b) => {
    const ecken = optStr(b.options, 'boden', 'streifen') === 'ecken';
    return {
      form: 'box-pouch',
      faceW: b.widthMm,
      faceH: b.heightMm,
      spineW: b.spineWidthMm,
      bookW: 2 * b.widthMm + b.spineWidthMm,
      bookH: b.heightMm,
      rightOrigin: b.widthMm + b.spineWidthMm,
      closedW: ecken ? b.widthMm - 2 * b.spineWidthMm : b.widthMm,
      closedH: ecken ? b.heightMm - b.spineWidthMm : b.heightMm + b.spineWidthMm,
      closedD: b.spineWidthMm,
      faceLeftKey: 'form.box-pouch.faceLeft',
      faceRightKey: 'form.box-pouch.faceRight',
      spineKey: 'form.box-pouch.spine',
      zipEdges: ['top'],
      caps: [],
      silhouette: 'box',
      bulkAgainst: 'spine',
    };
  },
  pieces: (b, ctx) => {
    const d = BOX_POUCH.design(b);
    const nz = ctx.nz;
    const S = d.spineW;
    const W = d.faceW;
    const H = d.faceH;
    const ecken = optStr(ctx.options, 'boden', 'streifen') === 'ecken';
    if (ecken) {
      // Abgenähte Bodenecken: Breite wächst um S (je S/2 Seitenfalte), Höhe um S/2 (halber Boden);
      // unten links und rechts werden Quadrate cS×cS ausgespart.
      const halfS = Math.round(S / 2);
      const eW = W + S;
      const eH = H + halfS;
      const cutW = eW + 2 * nz;
      const cutH = eH + 2 * nz;
      const cS = Math.min(halfS, Math.floor(eW / 3), Math.floor(eH / 2));
      const cornerCut: PieceSpec['cutouts'] = [
        { x: 0, y: cutH - cS - nz, w: cS + nz, h: cS + nz },
        { x: cutW - cS - nz, y: cutH - cS - nz, w: cS + nz, h: cS + nz },
      ];
      const tCutPoly: Pt[] = [
        { x: 0, y: 0 },
        { x: cutW, y: 0 },
        { x: cutW, y: cutH - cS - nz },
        { x: cutW - cS, y: cutH - cS - nz },
        { x: cutW - cS, y: cutH },
        { x: cS, y: cutH },
        { x: cS, y: cutH - cS - nz },
        { x: 0, y: cutH - cS - nz },
      ];
      const panel = (id: string, nameKey: LocalizedKey, material: Mat, faces: 'left' | 'right', role: PieceSpec['role']): FormPiece => ({
        spec: cutRect(id, nameKey, eW, eH, nz, material, role, {
          cutouts: cornerCut,
          cutPoly: tCutPoly,
          noteKey: role === 'panel' ? 'note.box-pouch.corners' : undefined,
        }),
        faces,
        toPiece: (x, y) => (faces === 'left' ? { x: x + nz + halfS, y: y + nz } : { x: x - d.rightOrigin + nz + halfS, y: y + nz }),
      });
      const out = [panel('panel-aussen', 'form.box-pouch.piece.back', 'fabric', 'left', 'panel'), panel('deckel-aussen', 'form.box-pouch.piece.front', 'fabric', 'right', 'construction')];
      if (ctx.hasLining) {
        out.push(panel('panel-futter', 'piece.panel-futter', 'lining', 'left', 'lining'));
        out.push(panel('deckel-futter', 'piece.deckel-futter', 'lining', 'right', 'lining'));
      }
      return out;
    }
    const out = twoPanelPieces(d, nz, ctx, 'form.box-pouch.piece.back', 'form.box-pouch.piece.front');
    const strip = (id: string, nameKey: LocalizedKey, material: Mat, role: PieceSpec['role']): FormPiece => ({
      spec: cutRect(id, nameKey, W + 2 * H, S, nz, material, role, { spineLines: [mm(nz + H), mm(nz + H + W)], noteKey: role === 'construction' ? 'note.box-pouch.strip' : undefined }),
      faces: 'none',
    });
    out.push(strip('faltenstreifen-aussen', 'form.box-pouch.piece.strip', accentMat(ctx), 'construction'));
    if (ctx.hasLining) out.push(strip('faltenstreifen-futter', 'form.box-pouch.piece.stripLining', 'lining', 'lining'));
    return out;
  },
  extraMaterials: (b) => [zipMaterial(BOX_POUCH.design(b).faceW)],
  operations: (b, ctx) => [
    { kind: 'install-zip', dependsOn: [], titleKey: 'form.box-pouch.op.zip', values: { laenge: BOX_POUCH.design(b).faceW } },
    optStr(ctx.options, 'boden', 'streifen') === 'ecken'
      ? { kind: 'stitch', dependsOn: [], titleKey: 'form.box-pouch.op.corners', values: { ecke: BOX_POUCH.design(b).spineW } }
      : { kind: 'stitch', dependsOn: [], titleKey: 'form.box-pouch.op.strip', values: { tiefe: BOX_POUCH.design(b).spineW } },
  ],
  closeOp: { titleKey: 'form.box-pouch.op.close', values: {} },
  validate: (b, d) => {
    const out: Finding[] = [];
    if (b.widthMm < 100 || b.widthMm > 400) out.push(rangeFinding('widthMm', b.widthMm, 100, 400, 'form.box-pouch.dim.widthMm'));
    if (b.heightMm < 70 || b.heightMm > 300) out.push(rangeFinding('heightMm', b.heightMm, 70, 300, 'form.box-pouch.dim.heightMm'));
    if (b.spineWidthMm < 20 || b.spineWidthMm > 90) out.push(rangeFinding('spineWidthMm', b.spineWidthMm, 20, 90, 'form.box-pouch.dim.spineWidthMm'));
    if (optStr(b.options, 'boden', 'streifen') === 'ecken' && (d.faceW - 2 * d.spineW < 60 || d.faceH - d.spineW < 50)) {
      // Bodenecken: Nach Abzug der Eckquadrate bleibt keine nähbare Fläche.
      out.push({
        ruleId: 'V-G-33',
        severity: 'error',
        subject: { kind: 'panel' },
        values: { form: 'box-pouch', breite: Math.round(d.faceW), hoehe: Math.round(d.faceH), tiefe: Math.round(d.spineW) },
        fix: { kind: 'setBaseDim', key: 'spineWidthMm', toMm: Math.max(20, Math.min(90, Math.floor(Math.min((d.faceW - 60) / 2, d.faceH - 50)))) },
        dismissible: false,
      });
    }
    return out;
  },
  anchors: (d) => [...zipPullTop(d), handleTop(d)],
  closureRoles: ['zip-pull', 'handle'],
};

// 5. Rundes/zylindrisches Mäppchen: Mantelstreifen (Umfang) + zwei Kreisböden.
const ROUND: BaseFormDef = {
  id: 'round',
  nameKey: 'form.round.name',
  descKey: 'form.round.desc',
  icon: 'round',
  dims: [
    dim('heightMm', 'form.round.dim.heightMm', 120, 400, 5),
    dim('depthMm', 'form.round.dim.depthMm', 60, 140, 2),
    dim('widthMm', 'form.round.dim.widthMm', LIMITS.baseWidthMm.min, LIMITS.baseWidthMm.max, 1, { derived: true, helpKey: 'form.round.dim.widthMm.help' }),
  ],
  options: [
    {
      key: 'rvlage',
      labelKey: 'form.opt.rvlage',
      kind: 'enum',
      default: 'laengs',
      options: [
        { value: 'laengs', labelKey: 'form.opt.rvlage.laengs' },
        { value: 'umlauf', labelKey: 'form.opt.rvlage.umlauf' },
      ],
      helpKey: 'form.opt.rvlage.help',
    },
    KONTRAST_OPTION,
  ],
  derive: (b) => {
    const D = typeof b.depthMm === 'number' && Number.isFinite(b.depthMm) ? b.depthMm : 80;
    // Halber Umfang je Innenfläche — die Design-Ansicht IST der abgewickelte Mantel.
    const faceW = Math.max(LIMITS.baseWidthMm.min, Math.min(LIMITS.baseWidthMm.max, Math.round((Math.PI * D) / 2)));
    return { ...b, widthMm: faceW, spineWidthMm: 0, cornerRadiusMm: 0 };
  },
  design: (b) => {
    const D = b.depthMm ?? 80;
    const faceW = ROUND.derive(b).widthMm;
    return {
      form: 'round',
      faceW,
      faceH: b.heightMm,
      spineW: 0,
      bookW: 2 * faceW,
      bookH: b.heightMm,
      rightOrigin: faceW,
      closedW: b.heightMm,
      closedH: D,
      closedD: D,
      faceLeftKey: 'form.round.faceLeft',
      faceRightKey: 'form.round.faceRight',
      spineKey: 'form.round.spine',
      zipEdges: optStr(b.options, 'rvlage', 'laengs') === 'umlauf' ? ['none'] : ['top'],
      caps: [{ shape: 'circle', w: D, h: D, count: 2, labelKey: 'form.round.cap' }],
      silhouette: 'cylinder',
      bulkAgainst: 'depth',
    };
  },
  pieces: (b, ctx) => {
    const d = ROUND.design(b);
    const nz = ctx.nz;
    const D = b.depthMm ?? 80;
    const umlauf = optStr(ctx.options, 'rvlage', 'laengs') === 'umlauf';
    const mantle = (id: string, nameKey: LocalizedKey, material: Mat, role: PieceSpec['role']): FormPiece => ({
      spec: cutRect(id, nameKey, d.bookW, d.faceH, nz, material, role, {
        grain: 'crosswise',
        // Falzlinie = Mantelnaht unten (gegenüber dem RV)
        spineLines: [mm(nz + d.faceW)],
        zipH: umlauf ? [] : [mm(nz), mm(nz + d.faceH)],
        noteKey: role === 'panel' ? 'note.round.mantle' : undefined,
      }),
      faces: role === 'lining' ? 'none' : 'both',
      toPiece: (x, y) => ({ x: x + nz, y: y + nz }),
    });
    const rNet = D / 2;
    const rCut = rNet + nz;
    const circlePoly = (r: number): Pt[] =>
      Array.from({ length: 16 }, (_, i) => {
        const a = (i * 2 * Math.PI) / 16;
        return { x: rCut + r * Math.cos(a), y: rCut + r * Math.sin(a) };
      });
    const cap = (id: string, nameKey: LocalizedKey, material: Mat, role: PieceSpec['role']): FormPiece => ({
      spec: cutRect(id, nameKey, D, D, nz, material, role, {
        shape: 'circle',
        radiusMm: Math.round(rCut),
        poly: circlePoly(rNet),
        cutPoly: circlePoly(rCut),
        count: 2,
        grain: 'none',
        noteKey: role === 'construction' ? 'note.round.cap' : undefined,
      }),
      faces: 'none',
    });
    const out: FormPiece[] = [mantle('panel-aussen', 'form.round.piece.mantle', 'fabric', 'panel'), cap('boden-aussen', 'form.round.piece.cap', accentMat(ctx), 'construction')];
    if (ctx.hasLining) {
      out.push(mantle('panel-futter', 'piece.panel-futter', 'lining', 'lining'));
      out.push(cap('boden-futter', 'form.round.piece.capLining', 'lining', 'lining'));
    }
    return out;
  },
  extraMaterials: (b) => {
    const umlauf = optStr(b.options, 'rvlage', 'laengs') === 'umlauf';
    return [zipMaterial(umlauf ? Math.round(Math.PI * (b.depthMm ?? 80)) : ROUND.design(b).faceH)];
  },
  operations: (b, ctx) => [
    { kind: 'install-zip', dependsOn: [], titleKey: 'form.round.op.zip', values: { laenge: optStr(ctx.options, 'rvlage', 'laengs') === 'umlauf' ? Math.round(Math.PI * (b.depthMm ?? 80)) : ROUND.design(b).faceH } },
    { kind: 'stitch', dependsOn: [], titleKey: 'form.round.op.caps', values: { durchmesser: b.depthMm ?? 80 } },
  ],
  closeOp: { titleKey: 'form.round.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.heightMm < 120 || b.heightMm > 400) out.push(rangeFinding('heightMm', b.heightMm, 120, 400, 'form.round.dim.heightMm'));
    if ((b.depthMm ?? 80) < 60 || (b.depthMm ?? 80) > 140) out.push(rangeFinding('depthMm', b.depthMm ?? 80, 60, 140, 'form.round.dim.depthMm'));
    return out;
  },
  anchors: (d) => [wrapAnchor(d, 'center', WRAP_ROLES), wrapAnchor(d, 'upper', WRAP_ROLES), wrapAnchor(d, 'lower', WRAP_ROLES)],
  closureRoles: [...WRAP_ROLES],
};

// 6. Dreieckiges Mäppchen (Prisma): Mantel = Umfang, zwei dreieckige Deckel,
//    RV in der Falzkante zwischen linkem Schenkel und Grundseite.
const TRIANGLE: BaseFormDef = {
  id: 'triangle',
  nameKey: 'form.triangle.name',
  descKey: 'form.triangle.desc',
  icon: 'triangle',
  dims: [
    dim('heightMm', 'form.triangle.dim.heightMm', 120, 400, 5),
    dim('spineWidthMm', 'form.triangle.dim.spineWidthMm', 50, 90, 2),
    dim('depthMm', 'form.triangle.dim.depthMm', 30, 120, 2),
    dim('widthMm', 'form.triangle.dim.widthMm', LIMITS.baseWidthMm.min, LIMITS.baseWidthMm.max, 1, { derived: true, helpKey: 'form.triangle.dim.widthMm.help' }),
  ],
  options: [KONTRAST_OPTION],
  derive: (b) => {
    const base = b.spineWidthMm;
    const ht = b.depthMm ?? 60;
    const leg = Math.sqrt((base / 2) ** 2 + ht ** 2);
    return { ...b, widthMm: Math.max(1, Math.round(leg)), cornerRadiusMm: 0 };
  },
  design: (b) => {
    const faceW = TRIANGLE.derive(b).widthMm;
    return {
      form: 'triangle',
      faceW,
      faceH: b.heightMm,
      spineW: b.spineWidthMm,
      bookW: 2 * faceW + b.spineWidthMm,
      bookH: b.heightMm,
      rightOrigin: faceW + b.spineWidthMm,
      closedW: b.heightMm,
      closedH: b.depthMm ?? 60,
      closedD: b.spineWidthMm,
      faceLeftKey: 'form.triangle.faceLeft',
      faceRightKey: 'form.triangle.faceRight',
      spineKey: 'form.triangle.spine',
      zipEdges: ['spine-left'],
      caps: [{ shape: 'triangle', w: b.spineWidthMm, h: b.depthMm ?? 60, count: 2, labelKey: 'form.triangle.cap' }],
      silhouette: 'prism',
      bulkAgainst: 'none',
    };
  },
  pieces: (b, ctx) => {
    const d = TRIANGLE.design(b);
    const nz = ctx.nz;
    const B = d.spineW;
    const Ht = b.depthMm ?? 60;
    const mantle = (id: string, nameKey: LocalizedKey, material: Mat, role: PieceSpec['role']): FormPiece => ({
      spec: cutRect(id, nameKey, d.bookW, d.faceH, nz, material, role, {
        grain: 'crosswise',
        spineLines: [mm(nz + d.faceW), mm(nz + d.rightOrigin)],
        zipV: [mm(nz + d.faceW)],
        noteKey: role === 'panel' ? 'note.triangle.mantle' : undefined,
      }),
      faces: role === 'lining' ? 'none' : 'both',
      toPiece: (x, y) => ({ x: x + nz, y: y + nz }),
    });
    const capPoly: Pt[] = [{ x: 0, y: Ht }, { x: B / 2, y: 0 }, { x: B, y: Ht }];
    const cap = (id: string, nameKey: LocalizedKey, material: Mat, role: PieceSpec['role']): FormPiece => ({
      spec: cutPoly(id, nameKey, capPoly, nz, material, role, { shape: 'triangle', count: 2, grain: 'none', noteKey: role === 'construction' ? 'note.triangle.cap' : undefined }),
      faces: 'none',
    });
    const out: FormPiece[] = [mantle('panel-aussen', 'form.triangle.piece.mantle', 'fabric', 'panel'), cap('deckel-aussen', 'form.triangle.piece.cap', accentMat(ctx), 'construction')];
    if (ctx.hasLining) {
      out.push(mantle('panel-futter', 'piece.panel-futter', 'lining', 'lining'));
      out.push(cap('deckel-futter', 'form.triangle.piece.capLining', 'lining', 'lining'));
    }
    return out;
  },
  extraMaterials: (b) => [zipMaterial(TRIANGLE.design(b).faceH)],
  operations: (b) => [
    { kind: 'install-zip', dependsOn: [], titleKey: 'form.triangle.op.zip', values: { laenge: TRIANGLE.design(b).faceH } },
    { kind: 'stitch', dependsOn: [], titleKey: 'form.triangle.op.caps', values: {} },
  ],
  closeOp: { titleKey: 'form.triangle.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.heightMm < 120 || b.heightMm > 400) out.push(rangeFinding('heightMm', b.heightMm, 120, 400, 'form.triangle.dim.heightMm'));
    if (b.spineWidthMm < 50 || b.spineWidthMm > 90) out.push(rangeFinding('spineWidthMm', b.spineWidthMm, 50, 90, 'form.triangle.dim.spineWidthMm'));
    if ((b.depthMm ?? 60) < 30 || (b.depthMm ?? 60) > 120) out.push(rangeFinding('depthMm', b.depthMm ?? 60, 30, 120, 'form.triangle.dim.depthMm'));
    return out;
  },
  anchors: (d) => [wrapAnchor(d, 'center', WRAP_ROLES), wrapAnchor(d, 'upper', WRAP_ROLES), wrapAnchor(d, 'lower', WRAP_ROLES)],
  closureRoles: [...WRAP_ROLES],
};

/** Zahl der Fachblätter beim Klappmäppchen. */
const foldLeaves = (o: Options | undefined): number => Math.max(1, Math.min(4, Math.round(optNum(o, 'faecher', 2))));

// 7. Klappbares Mäppchen mit mehreren Fächern: Umschlag + Fachblätter + Faltenband.
const FOLD_MULTI: BaseFormDef = {
  id: 'fold-multi',
  nameKey: 'form.fold-multi.name',
  descKey: 'form.fold-multi.desc',
  icon: 'fold',
  dims: [
    dim('widthMm', 'form.fold-multi.dim.widthMm', 100, 400, 5),
    dim('heightMm', 'form.fold-multi.dim.heightMm', 80, 400, 5),
    dim('spineWidthMm', 'form.fold-multi.dim.spineWidthMm', 10, 90, 2),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 0, 30, 2),
  ],
  options: [
    { key: 'faecher', labelKey: 'form.opt.faecher', kind: 'count', default: 2, min: 1, max: 4, step: 1, helpKey: 'form.opt.faecher.help' },
    KONTRAST_OPTION,
  ],
  derive: (b) => b,
  design: (b) => ({
    form: 'fold-multi',
    faceW: b.widthMm,
    faceH: b.heightMm,
    spineW: b.spineWidthMm,
    bookW: 2 * b.widthMm + b.spineWidthMm,
    bookH: b.heightMm,
    rightOrigin: b.widthMm + b.spineWidthMm,
    closedW: b.widthMm,
    closedH: b.heightMm,
    closedD: b.spineWidthMm + foldLeaves(b.options) * PRACTICE.foldLeafPleatMm,
    faceLeftKey: 'form.fold-multi.faceLeft',
    faceRightKey: 'form.fold-multi.faceRight',
    spineKey: 'form.fold-multi.spine',
    zipEdges: ['none'],
    caps: [],
    silhouette: 'book',
    bulkAgainst: 'spine',
  }),
  pieces: (b, ctx) => {
    const d = FOLD_MULTI.design(b);
    const nz = ctx.nz;
    const k = foldLeaves(ctx.options);
    const out: FormPiece[] = [stripPiece(d, nz, 'panel-aussen', 'form.fold-multi.piece.cover', 'fabric', 'panel', { noteKey: 'note.fold-multi.cover' })];
    if (ctx.hasLining) out.push(stripPiece(d, nz, 'panel-futter', 'piece.panel-futter', 'lining', 'lining'));
    // Fachblätter: 10 mm kürzer als die Fläche, damit sie im Bund nicht spannen.
    const leafW = Math.max(40, d.faceW - 2 * PRACTICE.edgeMarginMm);
    const leafH = Math.max(40, d.faceH - 2 * PRACTICE.edgeMarginMm);
    out.push({ spec: cutRect('fachblatt-aussen', 'form.fold-multi.piece.leaf', leafW, leafH, nz, accentMat(ctx), 'construction', { count: k, noteKey: 'note.fold-multi.leaf' }), faces: 'none' });
    if (ctx.hasLining) out.push({ spec: cutRect('fachblatt-futter', 'form.fold-multi.piece.leafLining', leafW, leafH, nz, 'lining', 'lining', { count: k }), faces: 'none' });
    // Faltenband: deckt den Bund und je Fachblatt zwei Falten (eine je Seite).
    const bandH = d.spineW + 2 * k * PRACTICE.foldLeafPleatMm;
    const cross: Mm[] = [];
    let yy = nz;
    for (let i = 0; i < k; i++) {
      yy += PRACTICE.foldLeafPleatMm;
      cross.push(mm(yy));
      yy += PRACTICE.foldLeafPleatMm;
      cross.push(mm(yy));
    }
    out.push({ spec: cutRect('faltband', 'form.fold-multi.piece.band', leafW, bandH, nz, 'fabric', 'construction', { crossLines: cross, noteKey: 'note.fold-multi.band' }), faces: 'none' });
    return out;
  },
  extraMaterials: () => [],
  operations: (_b, ctx) => [{ kind: 'stitch', dependsOn: [], titleKey: 'form.fold-multi.op.leaves', values: { anzahl: foldLeaves(ctx.options) } }],
  closeOp: { titleKey: 'op.close-panel', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 100 || b.widthMm > 400) out.push(rangeFinding('widthMm', b.widthMm, 100, 400, 'form.fold-multi.dim.widthMm'));
    if (b.heightMm < 80 || b.heightMm > 400) out.push(rangeFinding('heightMm', b.heightMm, 80, 400, 'form.fold-multi.dim.heightMm'));
    if (b.spineWidthMm < 10 || b.spineWidthMm > 90) out.push(rangeFinding('spineWidthMm', b.spineWidthMm, 10, 90, 'form.fold-multi.dim.spineWidthMm'));
    return out;
  },
  anchors: (d) => [...foreSet(d, FORE_ROLES), handleTop(d)],
  closureRoles: [...FORE_ROLES, 'handle'],
};

/** Grobe Roll-Dicke der aufgerollten Matte (Vorschau) — Doppelte Lage ≈ 1,6 mm je Lage. */
const rollDiameter = (faceW: number): number => Math.max(40, Math.round(Math.sqrt((4 * faceW * 1.6) / Math.PI) * 2 + 10));

// 8. Rollmäppchen: eine Matte, in der Mitte gefaltet, mit Schlaufen; wird aufgerollt.
const ROLL_UP: BaseFormDef = {
  id: 'roll-up',
  nameKey: 'form.roll-up.name',
  descKey: 'form.roll-up.desc',
  icon: 'roll',
  dims: [
    dim('widthMm', 'form.roll-up.dim.widthMm', 80, 300, 5),
    dim('heightMm', 'form.roll-up.dim.heightMm', 150, 500, 5),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 0, 30, 2),
  ],
  options: [KONTRAST_OPTION],
  derive: (b) => ({ ...b, spineWidthMm: 0 }),
  // Eine Grundfläche = eine durchgehende Matte (KEINE „in der Mitte gefaltete"
  // Doppelbreite, keine Mittellinie — Regression A/D). `widthMm` ist die volle
  // Mattenbreite; bei expliziten Panels überschreibt `designView` mit der
  // Panel-Geometrie.
  design: (b) => ({
    form: 'roll-up',
    faceW: b.widthMm,
    faceH: b.heightMm,
    spineW: 0,
    bookW: b.widthMm,
    bookH: b.heightMm,
    rightOrigin: b.widthMm,
    closedW: b.heightMm,
    closedH: rollDiameter(b.widthMm),
    closedD: rollDiameter(b.widthMm),
    faceLeftKey: 'form.roll-up.faceLeft',
    faceRightKey: 'form.roll-up.faceRight',
    spineKey: 'form.roll-up.spine',
    zipEdges: ['none'],
    caps: [],
    silhouette: 'roll',
    bulkAgainst: 'none',
  }),
  pieces: (b, ctx) => {
    // Panelbasiert: Die Panel-Liste bestimmt Breite UND Falzkanten — die alte
    // „in der Mitte gefaltete Matte" (bookW = 2 × widthMm + Mittellinie) gilt
    // dann nicht mehr (Regression A/D). Legacy ohne explizite Panels behält
    // die bisherige Konstruktion, bis das Projekt Panels erhält.
    const d = designView(b);
    const pg = panelGeometry(b);
    const nz = ctx.nz;
    const r = Math.min(b.cornerRadiusMm, 30);
    const mat = (id: string, nameKey: LocalizedKey, material: Mat, role: PieceSpec['role']): FormPiece => ({
      spec: cutRect(id, nameKey, d.bookW, d.faceH, nz, material, role, {
        spineLines: pg ? (pg.mode === 'fold' ? pg.foldLines.map((x) => mm(nz + x)) : []) : [mm(nz + d.faceW)],
        radiusMm: r,
        noteKey: role === 'panel' ? 'note.roll-up.mat' : undefined,
      }),
      faces: role === 'lining' ? 'none' : 'both',
      toPiece: (x, y) => ({ x: x + nz, y: y + nz }),
    });
    const out: FormPiece[] = [mat('panel-aussen', 'form.roll-up.piece.mat', 'fabric', 'panel')];
    if (ctx.hasLining) out.push(mat('panel-futter', 'piece.panel-futter', 'lining', 'lining'));
    return out;
  },
  extraMaterials: () => [],
  operations: () => [{ kind: 'press', dependsOn: [], titleKey: 'form.roll-up.op.fold', values: {} }],
  closeOp: { titleKey: 'form.roll-up.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 80 || b.widthMm > 300) out.push(rangeFinding('widthMm', b.widthMm, 80, 300, 'form.roll-up.dim.widthMm'));
    if (b.heightMm < 150 || b.heightMm > 500) out.push(rangeFinding('heightMm', b.heightMm, 150, 500, 'form.roll-up.dim.heightMm'));
    return out;
  },
  anchors: (d) => [wrapAnchor(d, 'center', WRAP_ROLES), wrapAnchor(d, 'upper', WRAP_ROLES), wrapAnchor(d, 'lower', WRAP_ROLES)],
  closureRoles: [...WRAP_ROLES],
};

// 9. Etui mit umlaufendem Reißverschluss: zwei geformte Teile, RV rundherum.
const ZIP_AROUND: BaseFormDef = {
  id: 'zip-around',
  nameKey: 'form.zip-around.name',
  descKey: 'form.zip-around.desc',
  icon: 'zipper',
  dims: [
    dim('widthMm', 'form.zip-around.dim.widthMm', 100, 400, 5),
    dim('heightMm', 'form.zip-around.dim.heightMm', 80, 300, 5),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 10, 60, 2),
  ],
  options: [
    {
      key: 'umlauf',
      labelKey: 'form.opt.umlauf',
      kind: 'enum',
      default: 'dreiseitig',
      options: [
        { value: 'dreiseitig', labelKey: 'form.opt.umlauf.dreiseitig' },
        { value: 'voll', labelKey: 'form.opt.umlauf.voll' },
      ],
      helpKey: 'form.opt.umlauf.help',
    },
    KONTRAST_OPTION,
  ],
  derive: (b) => ({ ...b, spineWidthMm: 0 }),
  design: (b) => ({
    form: 'zip-around',
    faceW: b.widthMm,
    faceH: b.heightMm,
    spineW: 0,
    bookW: 2 * b.widthMm,
    bookH: b.heightMm,
    rightOrigin: b.widthMm,
    closedW: b.widthMm,
    closedH: b.heightMm,
    closedD: 0,
    faceLeftKey: 'form.zip-around.faceLeft',
    faceRightKey: 'form.zip-around.faceRight',
    spineKey: 'form.zip-around.spine',
    zipEdges: optStr(b.options, 'umlauf', 'dreiseitig') === 'voll' ? ['perimeter'] : ['fore', 'top'],
    caps: [],
    silhouette: 'flat',
    bulkAgainst: 'none',
  }),
  pieces: (b, ctx) => {
    const d = ZIP_AROUND.design(b);
    const r = Math.max(10, Math.min(b.cornerRadiusMm, Math.floor(Math.min(d.faceW, d.faceH) / 2)));
    const zipMarks: Partial<PieceSpec> = { zipV: [mm(ctx.nz), mm(ctx.nz + d.faceW)], zipH: [mm(ctx.nz)] };
    return twoPanelPieces(d, ctx.nz, ctx, 'form.zip-around.piece.back', 'form.zip-around.piece.front', r, zipMarks);
  },
  extraMaterials: (b) => {
    const d = ZIP_AROUND.design(b);
    const voll = optStr(b.options, 'umlauf', 'dreiseitig') === 'voll';
    return [zipMaterial(voll ? 2 * (d.faceW + d.faceH) : d.faceW + 2 * d.faceH)];
  },
  operations: (b) => {
    const d = ZIP_AROUND.design(b);
    const voll = optStr(b.options, 'umlauf', 'dreiseitig') === 'voll';
    const len = voll ? 2 * (d.faceW + d.faceH) : d.faceW + 2 * d.faceH;
    return [{ kind: 'install-zip', dependsOn: [], titleKey: 'form.zip-around.op.zip', values: { laenge: len } }];
  },
  closeOp: { titleKey: 'form.zip-around.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 100 || b.widthMm > 400) out.push(rangeFinding('widthMm', b.widthMm, 100, 400, 'form.zip-around.dim.widthMm'));
    if (b.heightMm < 80 || b.heightMm > 300) out.push(rangeFinding('heightMm', b.heightMm, 80, 300, 'form.zip-around.dim.heightMm'));
    if (b.cornerRadiusMm < 10) out.push(rangeFinding('cornerRadiusMm', b.cornerRadiusMm, 10, 60, 'form.dim.cornerRadiusMm'));
    return out;
  },
  anchors: (d) => zipPullTop(d),
  closureRoles: ['zip-pull'],
};

/** Kappenhöhe des Überschlags: 45 % der Höhe, gedeckelt auf 40–160 mm. */
export const flapHeight = (faceW: number, faceH: number): number => Math.max(40, Math.min(160, Math.round(faceH * 0.45), Math.round(faceW * 0.6)));

/** Nähmaß-Polygon des Rückenteils MIT Klappe (Klappe oben, Rücken unten). */
const flapBackPoly = (W: number, H: number, flapH: number, art: 'gerade' | 'rund' | 'spitz'): Pt[] => {
  if (art === 'gerade') return [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H + flapH }, { x: 0, y: H + flapH }];
  if (art === 'spitz') {
    const sh = Math.round(flapH * 0.3);
    return [{ x: 0, y: H + flapH }, { x: W, y: H + flapH }, { x: W, y: sh }, { x: W / 2, y: 0 }, { x: 0, y: sh }];
  }
  const r = Math.min(W / 2, flapH);
  return dedupe([{ x: 0, y: H + flapH }, { x: W, y: H + flapH }, ...arc(W / 2, r, r, 0, -180)]);
};

// 10. Etui mit Überschlag und Druckknopf: Rückenteil mit Klappe (ein Teil), Vorderteil.
const FLAP_SNAP: BaseFormDef = {
  id: 'flap-snap',
  nameKey: 'form.flap-snap.name',
  descKey: 'form.flap-snap.desc',
  icon: 'flap',
  dims: [
    dim('widthMm', 'form.flap-snap.dim.widthMm', 100, 400, 5),
    dim('heightMm', 'form.flap-snap.dim.heightMm', 80, 300, 5),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 0, 40, 2),
  ],
  options: [
    {
      key: 'klappe',
      labelKey: 'form.opt.klappe',
      kind: 'enum',
      default: 'rund',
      options: [
        { value: 'gerade', labelKey: 'form.opt.klappe.gerade' },
        { value: 'rund', labelKey: 'form.opt.klappe.rund' },
        { value: 'spitz', labelKey: 'form.opt.klappe.spitz' },
      ],
      helpKey: 'form.opt.klappe.help',
    },
    KONTRAST_OPTION,
  ],
  derive: (b) => ({ ...b, spineWidthMm: 0 }),
  design: (b) => ({
    form: 'flap-snap',
    faceW: b.widthMm,
    faceH: b.heightMm,
    spineW: 0,
    bookW: 2 * b.widthMm,
    bookH: b.heightMm,
    rightOrigin: b.widthMm,
    closedW: b.widthMm,
    closedH: b.heightMm + Math.round(flapHeight(b.widthMm, b.heightMm) * 0.35),
    closedD: 0,
    faceLeftKey: 'form.flap-snap.faceLeft',
    faceRightKey: 'form.flap-snap.faceRight',
    spineKey: 'form.flap-snap.spine',
    zipEdges: ['none'],
    caps: [],
    silhouette: 'envelope',
    bulkAgainst: 'none',
  }),
  pieces: (b, ctx) => {
    const d = FLAP_SNAP.design(b);
    const nz = ctx.nz;
    const W = d.faceW;
    const H = d.faceH;
    const flapH = flapHeight(W, H);
    const art = optStr(ctx.options, 'klappe', 'rund');
    const poly = flapBackPoly(W, H, flapH, art === 'gerade' || art === 'spitz' ? art : 'rund');
    const back = (id: string, nameKey: LocalizedKey, material: Mat, role: PieceSpec['role']): FormPiece => {
      const spec: PieceSpec =
        art === 'gerade'
          ? cutRect(id, nameKey, W, H + flapH, nz, material, role, { crossLines: [mm(nz + flapH)], noteKey: role === 'panel' ? 'note.flap-snap.back' : undefined })
          : cutPoly(id, nameKey, poly, nz, material, role, { shape: art === 'rund' ? 'flap-round' : 'flap-point', noteKey: role === 'panel' ? 'note.flap-snap.back' : undefined });
      // Die Fläche (Rücken) beginnt an der Falz — je Kontur um netY + Kappenhöhe versetzt.
      const hingeY = art === 'gerade' ? nz + flapH : (spec.netY ?? nz) + flapH;
      return { spec, faces: role === 'lining' ? 'none' : 'left', toPiece: (x, y) => ({ x: x + nz, y: y + hingeY }) };
    };
    const front = (id: string, nameKey: LocalizedKey, material: Mat, role: PieceSpec['role']): FormPiece => ({
      spec: cutRect(id, nameKey, W, H, nz, material, role, { radiusMm: Math.min(b.cornerRadiusMm, 40) }),
      faces: role === 'lining' ? 'none' : 'right',
      toPiece: (x, y) => ({ x: x - d.rightOrigin + nz, y: y + nz }),
    });
    const out: FormPiece[] = [
      back('panel-aussen', 'form.flap-snap.piece.back', 'fabric', 'panel'),
      front('deckel-aussen', 'form.flap-snap.piece.front', 'fabric', 'construction'),
      // Innenfutter der Klappe (Kontrast) — separates Konstruktionsteil
      { spec: cutRect('klappen-innen', 'form.flap-snap.piece.flapInner', Math.max(30, W - 4), flapH, nz, accentMat(ctx), 'construction', { noteKey: 'note.flap-snap.inner' }), faces: 'none' },
    ];
    if (ctx.hasLining) {
      out.push(back('panel-futter', 'piece.panel-futter', 'lining', 'lining'));
      out.push(front('deckel-futter', 'piece.deckel-futter', 'lining', 'lining'));
    }
    return out;
  },
  extraMaterials: () => [],
  operations: () => [{ kind: 'press', dependsOn: [], titleKey: 'form.flap-snap.op.flap', values: {} }],
  closeOp: { titleKey: 'form.flap-snap.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 100 || b.widthMm > 400) out.push(rangeFinding('widthMm', b.widthMm, 100, 400, 'form.flap-snap.dim.widthMm'));
    if (b.heightMm < 80 || b.heightMm > 300) out.push(rangeFinding('heightMm', b.heightMm, 80, 300, 'form.flap-snap.dim.heightMm'));
    return out;
  },
  anchors: (d) => {
    // Die Klappe fällt über die Vorderseite (rechte Fläche); der Verschluss sitzt
    // an der Kappenspitze auf deren AUßENSEITE — geometrisch innerhalb der
    // Fläche, aber auf der Außenseite (`surface`), nicht im Innenraum.
    const tipY = Math.max(12, Math.round(flapHeight(d.faceW, d.faceH) - 18));
    return [
      surfaceAnchor('flap-tip:center', d.rightOrigin + d.faceW / 2, tipY, FLAP_ROLES, 'anchor.flapTip.center', Math.round(d.faceW / 2)),
      surfaceAnchor('flap-tip:left', d.rightOrigin + d.faceW * 0.3, tipY, FLAP_ROLES, 'anchor.flapTip.left', Math.round(d.faceW / 2)),
      surfaceAnchor('flap-tip:right', d.rightOrigin + d.faceW * 0.7, tipY, FLAP_ROLES, 'anchor.flapTip.right', Math.round(d.faceW / 2)),
    ];
  },
  closureRoles: [...FLAP_ROLES],
};

// 11. Kompaktes Kosmetik-/Universaletui: D-förmige Teile, RV oben, Rundungsstreifen.
const COSMETIC: BaseFormDef = {
  id: 'cosmetic',
  nameKey: 'form.cosmetic.name',
  descKey: 'form.cosmetic.desc',
  icon: 'cosmetic',
  dims: [
    dim('widthMm', 'form.cosmetic.dim.widthMm', 100, 260, 5),
    dim('heightMm', 'form.cosmetic.dim.heightMm', 70, 200, 5),
    dim('spineWidthMm', 'form.cosmetic.dim.spineWidthMm', 20, 90, 2),
  ],
  options: [KONTRAST_OPTION],
  derive: (b) => ({ ...b, cornerRadiusMm: 0 }),
  design: (b) => ({
    form: 'cosmetic',
    faceW: b.widthMm,
    faceH: b.heightMm,
    spineW: b.spineWidthMm,
    bookW: 2 * b.widthMm + b.spineWidthMm,
    bookH: b.heightMm,
    rightOrigin: b.widthMm + b.spineWidthMm,
    closedW: b.widthMm,
    closedH: b.heightMm + b.spineWidthMm,
    closedD: b.spineWidthMm,
    faceLeftKey: 'form.cosmetic.faceLeft',
    faceRightKey: 'form.cosmetic.faceRight',
    spineKey: 'form.cosmetic.spine',
    zipEdges: ['top'],
    caps: [],
    silhouette: 'box',
    bulkAgainst: 'spine',
  }),
  pieces: (b, ctx) => {
    const d = COSMETIC.design(b);
    const nz = ctx.nz;
    const W = d.faceW;
    const H = d.faceH;
    const S = d.spineW;
    const Rb = Math.min(W / 2, H);
    const out = twoDShapePieces(d, nz, ctx, 'form.cosmetic.piece.back', 'form.cosmetic.piece.front', Rb).map((fp) =>
      fp.spec.id === 'panel-aussen'
        ? { ...fp, spec: { ...fp.spec, noteKey: 'note.cosmetic.panel', zipV: [mm(nz), mm(nz + W)], zipH: [mm(nz)] } }
        : fp,
    );
    // Rundungsstreifen entlang der unteren Rundung + beide geraden Seiten.
    const straight = Math.max(0, H - Rb);
    const stripLen = Math.round(Math.PI * Rb + 2 * straight);
    const strip = (id: string, nameKey: LocalizedKey, material: Mat, role: PieceSpec['role']): FormPiece => ({
      spec: cutRect(id, nameKey, stripLen, S, nz, material, role, {
        spineLines: [mm(nz + straight), mm(nz + straight + Math.round(Math.PI * Rb))],
        noteKey: role === 'construction' ? 'note.cosmetic.strip' : undefined,
      }),
      faces: 'none',
    });
    out.push(strip('rundstreifen-aussen', 'form.cosmetic.piece.strip', accentMat(ctx), 'construction'));
    if (ctx.hasLining) out.push(strip('rundstreifen-futter', 'form.cosmetic.piece.stripLining', 'lining', 'lining'));
    return out;
  },
  extraMaterials: (b) => [zipMaterial(COSMETIC.design(b).faceW)],
  operations: (b) => [
    { kind: 'stitch', dependsOn: [], titleKey: 'form.cosmetic.op.strip', values: { tiefe: COSMETIC.design(b).spineW } },
    { kind: 'install-zip', dependsOn: [], titleKey: 'form.cosmetic.op.zip', values: { laenge: COSMETIC.design(b).faceW } },
  ],
  closeOp: { titleKey: 'form.cosmetic.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 100 || b.widthMm > 260) out.push(rangeFinding('widthMm', b.widthMm, 100, 260, 'form.cosmetic.dim.widthMm'));
    if (b.heightMm < 70 || b.heightMm > 200) out.push(rangeFinding('heightMm', b.heightMm, 70, 200, 'form.cosmetic.dim.heightMm'));
    if (b.spineWidthMm < 20 || b.spineWidthMm > 90) out.push(rangeFinding('spineWidthMm', b.spineWidthMm, 20, 90, 'form.cosmetic.dim.spineWidthMm'));
    return out;
  },
  anchors: (d) => [...zipPullTop(d), handleTop(d), foreAnchor(d, 'fore-right', 'upper', ['strap'])],
  closureRoles: ['zip-pull', 'handle', 'strap'],
};

/** Zahl der Trenner beim Fach-Etui. */
const dividers = (o: Options | undefined): number => Math.max(0, Math.min(5, Math.round(optNum(o, 'trenner', 2))));

// 12. Etui mit mehreren Innenfächern: Box-Konstruktion mit Faltenstreifen + Trenner.
const COMPARTMENT: BaseFormDef = {
  id: 'compartment',
  nameKey: 'form.compartment.name',
  descKey: 'form.compartment.desc',
  icon: 'compartments',
  dims: [
    dim('widthMm', 'form.compartment.dim.widthMm', 120, 500, 5),
    dim('heightMm', 'form.compartment.dim.heightMm', 70, 300, 5),
    dim('spineWidthMm', 'form.compartment.dim.spineWidthMm', 25, 90, 2),
  ],
  options: [
    { key: 'trenner', labelKey: 'form.opt.trenner', kind: 'count', default: 2, min: 0, max: 5, step: 1, helpKey: 'form.opt.trenner.help' },
    KONTRAST_OPTION,
  ],
  derive: (b) => b,
  design: (b) => ({
    form: 'compartment',
    faceW: b.widthMm,
    faceH: b.heightMm,
    spineW: b.spineWidthMm,
    bookW: 2 * b.widthMm + b.spineWidthMm,
    bookH: b.heightMm,
    rightOrigin: b.widthMm + b.spineWidthMm,
    closedW: b.widthMm,
    closedH: b.heightMm + b.spineWidthMm,
    closedD: b.spineWidthMm,
    faceLeftKey: 'form.compartment.faceLeft',
    faceRightKey: 'form.compartment.faceRight',
    spineKey: 'form.compartment.spine',
    zipEdges: ['top'],
    caps: [],
    silhouette: 'box',
    bulkAgainst: 'spine',
  }),
  pieces: (b, ctx) => {
    const d = COMPARTMENT.design(b);
    const nz = ctx.nz;
    const W = d.faceW;
    const H = d.faceH;
    const S = d.spineW;
    const k = dividers(ctx.options);
    const out = twoPanelPieces(d, nz, ctx, 'form.compartment.piece.back', 'form.compartment.piece.front');
    // Boden-/Seitenstreifen mit Trenner-Markierungen im Bodenbereich.
    const marks: Mm[] = [mm(nz + H), mm(nz + H + W)];
    for (let i = 1; i <= k; i++) marks.push(mm(nz + H + Math.round((W * i) / (k + 1))));
    const strip = (id: string, nameKey: LocalizedKey, material: Mat, role: PieceSpec['role']): FormPiece => ({
      spec: cutRect(id, nameKey, W + 2 * H, S, nz, material, role, { spineLines: marks, noteKey: role === 'construction' ? 'note.compartment.strip' : undefined }),
      faces: 'none',
    });
    out.push(strip('faltenstreifen-aussen', 'form.compartment.piece.strip', accentMat(ctx), 'construction'));
    if (ctx.hasLining) out.push(strip('faltenstreifen-futter', 'form.compartment.piece.stripLining', 'lining', 'lining'));
    if (k > 0) {
      // Trenner: S breit (Tiefe), H−10 hoch, mit Einlage — daraus entstehen die Fächer.
      const divH = Math.max(30, H - 10);
      out.push({ spec: cutRect('trenner', 'form.compartment.piece.divider', S, divH, nz, accentMat(ctx), 'construction', { count: k, noteKey: 'note.compartment.divider' }), faces: 'none' });
      out.push({ spec: cutRect('trenner-einlage', 'form.compartment.piece.dividerInterfacing', S, divH, 0, 'interfacing', 'stabilizer', { count: k, certainty: 'estimated' }), faces: 'none' });
    }
    return out;
  },
  extraMaterials: (b) => [zipMaterial(COMPARTMENT.design(b).faceW)],
  operations: (b, ctx) => [
    { kind: 'stitch', dependsOn: [], titleKey: 'form.compartment.op.strip', values: { tiefe: COMPARTMENT.design(b).spineW } },
    ...(dividers(ctx.options) > 0 ? [{ kind: 'stitch-divider' as const, dependsOn: [], titleKey: 'form.compartment.op.dividers', values: { anzahl: dividers(ctx.options) } }] : []),
    { kind: 'install-zip', dependsOn: [], titleKey: 'form.compartment.op.zip', values: { laenge: COMPARTMENT.design(b).faceW } },
  ],
  closeOp: { titleKey: 'form.compartment.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 120 || b.widthMm > 500) out.push(rangeFinding('widthMm', b.widthMm, 120, 500, 'form.compartment.dim.widthMm'));
    if (b.heightMm < 70 || b.heightMm > 300) out.push(rangeFinding('heightMm', b.heightMm, 70, 300, 'form.compartment.dim.heightMm'));
    if (b.spineWidthMm < 25 || b.spineWidthMm > 90) out.push(rangeFinding('spineWidthMm', b.spineWidthMm, 25, 90, 'form.compartment.dim.spineWidthMm'));
    const k = dividers(b.options);
    // Jedes Fach braucht mindestens 45 mm Breite (ein Nadelkanal), sonst ist es nutzlos.
    if (k > 0 && b.widthMm / (k + 1) < 45) {
      out.push({
        ruleId: 'V-G-34',
        severity: 'error',
        subject: { kind: 'panel' },
        values: { trenner: k, breite: Math.round(b.widthMm), min: 45 },
        fix: { kind: 'setBaseDim', key: 'widthMm', toMm: Math.max(120, 45 * (k + 1)) },
        dismissible: false,
      });
    }
    return out;
  },
  anchors: (d) => [...zipPullTop(d), handleTop(d)],
  closureRoles: ['zip-pull', 'handle'],
};

// ─── Registry ────────────────────────────────────────────────────────────────

/**
 * Die zwölf allgemeinen Bauformen — unverändert seit Phase 3.
 *
 * Sie sind keine Produkte, sondern Konstruktions-Grundformen („Buch“,
 * „Zylinder“ …). `BASE_FORMS` ist die kanonische Liste; `FORMS` hängt die
 * Produktformen für bestehende Projekte an. Neue Formwahlen verwenden
 * ausschließlich `DESIGN_FORMS` bzw. `editableForms`.
 */
export const BASE_FORMS: readonly BaseFormDef[] = [
  BOOK,
  RECT_ZIP,
  FLAT_POUCH,
  BOX_POUCH,
  ROUND,
  TRIANGLE,
  FOLD_MULTI,
  ROLL_UP,
  ZIP_AROUND,
  FLAP_SNAP,
  COSMETIC,
  COMPARTMENT,
];

/** Produktformen (12 konkrete Produkte) — eigene Vorlagen mit eigener Geometrie. */
export const PRODUCT_FORMS_ALL: readonly BaseFormDef[] = [...PRODUCT_FORMS, ...PRODUCT_FORMS_B, ...PRODUCT_FORMS_C];

/** Alle Formen: erst Bauformen, dann Produkte (Reihenfolge = Registrierung). */
export const FORMS: readonly BaseFormDef[] = [...BASE_FORMS, ...PRODUCT_FORMS_ALL];

/** Neue Entwürfe: nur die beiden linearen Etui-Bauarten. Altformen bleiben im Register. */
export const DESIGN_FORMS: readonly BaseFormDef[] = [
  { ...BOOK, nameKey: 'collection.form.fold.name', descKey: 'collection.form.fold.desc' },
  { ...ROLL_UP, nameKey: 'collection.form.roll.name', descKey: 'collection.form.roll.desc' },
];
export function editableForms(current: BaseFormId): readonly BaseFormDef[] {
  return DESIGN_FORMS.some(f => f.id === current) ? DESIGN_FORMS : [...DESIGN_FORMS, formDef(current)];
}

const BY_ID = new Map<string, BaseFormDef>(FORMS.map((f) => [f.id, f]));

export const FORM_IDS: readonly BaseFormId[] = FORMS.map((f) => f.id);

export function formDef(id: BaseFormId): BaseFormDef {
  const f = BY_ID.get(id);
  if (!f) throw new Error(`Unbekannte Grundform: ${id}`);
  return f;
}

export function isBaseFormId(id: unknown): id is BaseFormId {
  return typeof id === 'string' && BY_ID.has(id);
}

/** Ist die Form ein konkretes Produkt (im Gegensatz zu einer Bauform)? */
const PRODUCT_BY_ID = new Map<string, BaseFormDef>(PRODUCT_FORMS_ALL.map((f) => [f.id, f]));

/**
 * Ist das eine Produktform (eine der zwölf konkreten Produkte)?
 *
 * ACHTUNG: gefragt wird gegen `PRODUCT_FORMS_ALL` — also gegen ALLE drei
 * Gruppen (A/B/C). `PRODUCT_FORM_IDS` aus `product-forms-a.ts` enthält nur
 * Gruppe A; wer dagegen prüft, hält acht der zwölf Produkte für Bauformen und
 * überspringt ihr Innenlayout.
 */
export function isProductFormId(id: unknown): id is BaseFormId {
  return typeof id === 'string' && PRODUCT_BY_ID.has(id);
}

/** Produktform-Definition oder `undefined` (Bauformen haben keine Kategorie). */
export function productFormDef(id: BaseFormId): BaseFormDef | undefined {
  return PRODUCT_BY_ID.get(id);
}

/** Optionen auf bekannte Schlüssel/Standardwerte normalisieren. */
export function normalizeOptions(form: BaseFormDef, raw: Options | undefined): Options {
  const out: Record<string, OptionValue> = {};
  for (const spec of form.options) {
    const v = raw?.[spec.key];
    if (spec.kind === 'enum') {
      out[spec.key] = typeof v === 'string' && spec.options?.some((o) => o.value === v) ? v : spec.default;
    } else if (spec.kind === 'count') {
      const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : Number(spec.default);
      out[spec.key] = Math.max(spec.min ?? 0, Math.min(spec.max ?? 99, n));
    } else {
      out[spec.key] = typeof v === 'boolean' ? v : Boolean(spec.default);
    }
  }
  return out;
}

/**
 * Basis normalisieren: unbekannte Form → 'book', Optionen gesichert, abgeleitete
 * Maße nachgezogen. Reine Funktion — `construct()` und der Store rufen sie.
 */
export function normalizeBase(base: ProjectBase): ProjectBase {
  const form = isBaseFormId(base.form) ? formDef(base.form) : BOOK;
  const options = normalizeOptions(form, base.options);
  const derived = form.derive({ ...base, form: form.id, options });
  return {
    form: form.id,
    widthMm: derived.widthMm,
    heightMm: derived.heightMm,
    spineWidthMm: derived.spineWidthMm,
    cornerRadiusMm: derived.cornerRadiusMm,
    hasLining: derived.hasLining,
    ...(derived.depthMm !== undefined ? { depthMm: derived.depthMm } : {}),
    ...(derived.options !== undefined ? { options: derived.options } : {}),
    // Datenvertrag (Phase 1): Panels/Konstruktionsart sind geometrieprägend und
    // dürfen bei der Normalisierung NICHT verloren gehen — sonst trennen sich
    // Konstruktion (ohne Panels) und Panel-Layout (mit Panels) wie zwei
    // parallele Geometrien (#Reiseetui-Regression A/B).
    ...(base.panels !== undefined ? { panels: base.panels } : {}),
    ...(base.constructionMode !== undefined ? { constructionMode: base.constructionMode } : {}),
  };
}

/**
 * Grundformen, deren Konstruktion eine lineare Flächen-Kette ist.
 *
 * NUR diese beiden Formen kennen `base.panels`; bei allen anderen Formen ist
 * `widthMm` weiterhin die halbe bzw. volle Fläche und eine Flächenliste würde
 * die Formgeometrie stillschweigend verdoppeln. Dieses Prädikat ist die EINZIGE
 * Stelle, an der die Panel-Fähigkeit einer Form entschieden wird — Geometrie
 * (`panelGeometry`), Kanäle (`panelChannels`), Layout (`construction.ts`),
 * Store-Aktionen und Persistenz fragen alle hier.
 */
const PANEL_FORMS: readonly BaseFormId[] = ['book', 'roll-up'];

export function formSupportsPanels(form: BaseFormId): boolean {
  return PANEL_FORMS.includes(form);
}

/**
 * Panel-Geometrie der Basis als Single Source of Truth.
 *
 * Ist `base.panels` gesetzt, beschreibt die lineare Panel-Liste die gesamte
 * Außenmaß-Geometrie: Gesamtbreite = Summe der Panels, Höhe = max. Panelhöhe,
 * Falzkanten an den gemeinsamen Kanten (nur im Falt-Modus). Das formbasierte
 * Halbierungsmodell (`bookW = 2 × widthMm` usw.) gilt dann NICHT mehr.
 *
 * Ohne Panels (Legacy-Projekte) gibt es keine Panel-Geometrie — die Form-Logik
 * von `design()` bleibt dort unverändert gültig.
 */
export interface PanelGeometry {
  readonly totalWidthMm: number;
  readonly maxHeightMm: number;
  readonly foldLines: readonly number[];
  readonly mode: 'roll' | 'fold';
}

export function panelGeometry(base: ProjectBase): PanelGeometry | null {
  if (!base.panels || base.panels.length === 0) return null;
  if (!formSupportsPanels(base.form)) return null;
  const layout = computeLinearPanelLayout(base.panels, base.constructionMode);
  return {
    totalWidthMm: layout.totalWidthMm,
    maxHeightMm: layout.maxHeightMm,
    foldLines: layout.foldLines.map((f) => f.xMm),
    mode: layout.mode,
  };
}

/** Flächen-Kanäle (Position in Weltkoordinaten) — Single Source für Placement/Canvas. */
export interface PanelChannel {
  readonly id: string;
  readonly xMm: number;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly name: string;
}

/**
 * Kanal-Schlüssel eines Moduls (Regression C): die EINZIGE Auflösungsquelle
 * für Slot-Bucketing, Reihenfolge und Zuordnung. Explizite `panelId`, sonst
 * Seitenableitung (erste/letzte Fläche), ohne Flächenliste `side`. Bei drei
 * oder mehr Flächen ist `side` allein nicht eindeutig.
 */
export function moduleChannelKey(
  channels: readonly { readonly id: string }[] | null,
  m: { readonly side: Side; readonly panelId?: string },
): string {
  if (!channels || channels.length === 0) return m.side;
  if (m.panelId && channels.some((ch) => ch.id === m.panelId)) return m.panelId;
  return channels[m.side === 'right' ? channels.length - 1 : 0]!.id;
}

export function panelChannels(base: ProjectBase): readonly PanelChannel[] | null {
  if (!base.panels || base.panels.length === 0) return null;
  if (!formSupportsPanels(base.form)) return null;
  const layout = computeLinearPanelLayout(base.panels, base.constructionMode);
  return layout.panels.map((pp) => ({
    id: pp.id,
    xMm: pp.rect.x,
    widthMm: pp.widthMm,
    heightMm: pp.heightMm,
    name: pp.name,
  }));
}

/**
 * Flächen, die die BISHERIGE (formabgeleitete) Geometrie 1:1 abbilden.
 *
 * Der Wechsel von formabgeleiteter zu flächenbasierter Konstruktion darf nichts
 * verschieben: `widthMm` ist bei `book` die halbe Fläche (`bookW = 2 × widthMm
 * + Bund`), bei `roll-up` die volle Mattenbreite. Wer daraus nur EIN Panel
 * ableitet, verliert beim ersten „Fläche hinzufügen" den Bund bzw. die halbe
 * Matte — Gesamtbreite und Modulpositionen ändern sich dann still.
 *
 * Deshalb wird 1:1 abgebildet:
 * - `roll-up`: [Matte]
 * - `book`: [Fläche links, Fläche rechts] — und der Bund NUR dann als eigene
 *   Fläche dazwischen, wenn er selbst die Mindestbreite einer Grundfläche
 *   erfüllt (`spineWidthMm >= PANEL_LIMITS.minWidthMm`). Sonst bleibt der Bund
 *   Kapazitätswert (`droppedSpineMm`), statt auf 80 mm aufgeblasen zu werden.
 *
 * `lossless` ist false, sobald ein Flächenmaß außerhalb der zulässigen
 * Flächen-Grenzen (`PANEL_LIMITS`) liegt: dann kann die Umstellung nicht
 * verlustfrei sein und der Aufrufer muss sie ablehnen, statt still zu klemmen.
 * `null` heißt: diese Form kennt keine Flächen-Konstruktion.
 */
export function seedPanelsFor(base: ProjectBase): {
  readonly panels: readonly PanelSpec[];
  readonly lossless: boolean;
  /**
   * Bund, der NICHT als eigene Fläche abgebildet werden konnte (mm). Grundflächen
   * sind mindestens `PANEL_LIMITS.minWidthMm` breit — ein 18–40 mm schmaler
   * Buchrücken passt nicht als Fläche. Der Wert bleibt in `spineWidthMm`
   * (dort prüft V-G-16 die Faltkapazität), die Geometrie führt ihn aber nicht.
   */
  readonly droppedSpineMm: number;
} | null {
  if (!formSupportsPanels(base.form)) return null;
  const existing = base.panels;
  if (existing && existing.length > 0) return { panels: existing, lossless: true, droppedSpineMm: 0 };
  const d = designView(base);
  const faceH = base.heightMm;
  const spineFits = base.spineWidthMm >= PANEL_LIMITS.minWidthMm;
  const widths =
    base.form === 'book'
      ? spineFits
        ? [d.faceW, base.spineWidthMm, d.faceW]
        : [d.faceW, d.faceW]
      : [d.faceW];
  const inRange = (w: number): boolean =>
    Math.round(w) >= PANEL_LIMITS.minWidthMm && Math.round(w) <= PANEL_LIMITS.maxWidthMm;
  const lossless =
    widths.every(inRange) &&
    Math.round(faceH) >= PANEL_LIMITS.minHeightMm &&
    Math.round(faceH) <= PANEL_LIMITS.maxHeightMm &&
    widths.length <= PANEL_LIMITS.maxPanels;
  return {
    panels: widths.map((w, i) => ({
      id: `panel-${i + 1}`,
      name: `Fläche ${i + 1}`,
      widthMm: Math.max(PANEL_LIMITS.minWidthMm, Math.min(PANEL_LIMITS.maxWidthMm, Math.round(w))),
      heightMm: Math.max(PANEL_LIMITS.minHeightMm, Math.min(PANEL_LIMITS.maxHeightMm, Math.round(faceH))),
    })),
    lossless,
    droppedSpineMm: base.form === 'book' && base.spineWidthMm > 0 && !spineFits ? Math.round(base.spineWidthMm) : 0,
  };
}

/** Design-Ansicht (aufgeschlagenes Mäppchen) einer normalisierten Basis. */
export function designView(base: ProjectBase): DesignView {
  const d = formDef(base.form).design(base);
  const pg = panelGeometry(base);
  if (!pg) return d;
  // Panelbasiert: die Panel-Liste ist die Geometrie. `bookW` ist die
  // Gesamtbreite des Streifens (NICHT verdoppelt), `faceW` die Breite der
  // ersten Fläche (Kanalbreite für linksseitige Module), `rightOrigin` der
  // Start der letzten Fläche. Die Falzkanten kommen ausschließlich aus den
  // Panel-Grenzen (`spineW = 0`).
  //
  // Gerechnet wird über DASSELBE Layout wie in `panelChannels` (inkl.
  // Klemmung auf die Flächen-Grenzen) — sonst könnten Design-Ansicht und
  // Kanäle bei ungewöhnlichen Flächenmaßen auseinanderlaufen.
  const layout = computeLinearPanelLayout(base.panels!, base.constructionMode);
  const computed = layout.panels;
  const first = computed[0]!;
  const last = computed[computed.length - 1]!;
  const rightOrigin = computed.length > 1 ? last.rect.x : layout.totalWidthMm;
  // Geschlossene Form:
  //  · Rolle (1 Fläche): Länge = Flächenhöhe, Durchmesser aus der Mattenbreite
  //    (wie in `ROLL_UP.design`, damit eine Fläche das Roll-Etui nicht ändert).
  //  · Falt-Kette: Referenzfläche × Höhe × Bund. Die Tiefe ist der Bund der
  //    Grundform — NICHT ein Roll-Durchmesser über die gesamte aufgeklappte
  //    Breite (das ergab für ein Buch „220 × 67 × 67 mm").
  const rolled = layout.mode === 'roll';
  return {
    ...d,
    faceW: first.widthMm,
    faceH: pg.maxHeightMm,
    bookW: pg.totalWidthMm,
    bookH: pg.maxHeightMm,
    rightOrigin,
    spineW: 0,
    closedW: rolled ? pg.maxHeightMm : first.widthMm,
    closedH: rolled ? rollDiameter(pg.totalWidthMm) : pg.maxHeightMm,
    closedD: rolled ? rollDiameter(pg.totalWidthMm) : base.spineWidthMm,
  };
}

/** Maß-Spezifikation eines Nutzermaßes (für UI/Grenzen). */
export function dimSpec(form: BaseFormId, key: BaseDimKey): DimSpec | undefined {
  return formDef(form).dims.find((d) => d.key === key);
}

/** Alle Snap-on-Anker einer Basis (deterministische Reihenfolge). */
export function anchorsFor(base: ProjectBase): readonly SnapAnchor[] {
  const f = formDef(base.form);
  // `designView` statt `f.design` — Anker (u. a. Wrap-Anker auf `bookW`)
  // müssen der Panel-Geometrie folgen, wenn Panels die Breite bestimmen.
  return f.anchors(designView(base));
}

/** Passt eine Verschlussrolle zur Grundform? */
export function roleCompatible(form: BaseFormId, role: ClosureRole | undefined): boolean {
  if (!role) return false;
  return formDef(form).closureRoles.includes(role);
}

/** Standard-Anker für eine Rolle: der erste Anker, der sie aufnimmt. */
export function defaultAnchorId(form: BaseFormId, role: ClosureRole | undefined, anchors?: readonly SnapAnchor[]): string | null {
  if (!role) return null;
  const list = anchors ?? anchorsFor(defaultDimsFor(form));
  return list.find((a) => a.roles.includes(role))?.id ?? null;
}

/** Eine Basis mit Standardmaßen je Form — für Anker-IDs (maßunabhängig) und Tests. */
export function defaultBaseFor(form: BaseFormId): ProjectBase {
  return defaultDimsFor(form);
}

/** Standardmaße je Form für „Neues Projekt“ (sinnvolle Startwerte). */
export function defaultDimsFor(form: BaseFormId): ProjectBase {
  const presets: Record<BaseFormId, Partial<ProjectBase>> = {
    book: { widthMm: 240, heightMm: 200, spineWidthMm: 40, cornerRadiusMm: 16 },
    'rect-zip': { widthMm: 110, heightMm: 220, spineWidthMm: 6, cornerRadiusMm: 0 },
    'flat-pouch': { widthMm: 220, heightMm: 130, spineWidthMm: 0, cornerRadiusMm: 16 },
    'box-pouch': { widthMm: 220, heightMm: 130, spineWidthMm: 50, cornerRadiusMm: 0 },
    round: { widthMm: 0, heightMm: 200, spineWidthMm: 0, depthMm: 70, cornerRadiusMm: 0 },
    triangle: { widthMm: 0, heightMm: 200, spineWidthMm: 80, depthMm: 60, cornerRadiusMm: 0 },
    'fold-multi': { widthMm: 200, heightMm: 160, spineWidthMm: 30, cornerRadiusMm: 16 },
    'roll-up': { widthMm: 150, heightMm: 300, spineWidthMm: 0, cornerRadiusMm: 16 },
    'zip-around': { widthMm: 220, heightMm: 140, spineWidthMm: 0, cornerRadiusMm: 24 },
    'flap-snap': { widthMm: 200, heightMm: 140, spineWidthMm: 0, cornerRadiusMm: 16 },
    cosmetic: { widthMm: 180, heightMm: 110, spineWidthMm: 50, cornerRadiusMm: 0 },
    compartment: { widthMm: 260, heightMm: 150, spineWidthMm: 60, cornerRadiusMm: 0 },
    // Produktformen — Startmaße entsprechen der beworbenen Produktgröße
    // (docs/product/template-library-redesign.md §4).
    'toiletry-hang': { widthMm: 240, heightMm: 220, spineWidthMm: 60, cornerRadiusMm: 20 },
    'jewelry-roll': { widthMm: 260, heightMm: 420, spineWidthMm: 0, cornerRadiusMm: 16 },
    'makeup-case': { widthMm: 240, heightMm: 170, spineWidthMm: 70, cornerRadiusMm: 12 },
    'tech-organizer': { widthMm: 220, heightMm: 300, spineWidthMm: 30, cornerRadiusMm: 16 },
    'boxy-pouch': { widthMm: 200, heightMm: 120, spineWidthMm: 80, cornerRadiusMm: 0 },
    'bag-insert': { widthMm: 280, heightMm: 160, spineWidthMm: 120, cornerRadiusMm: 0 },
    accordion: { widthMm: 260, heightMm: 160, spineWidthMm: 30, cornerRadiusMm: 12 },
    'roll-organizer': { widthMm: 280, heightMm: 480, spineWidthMm: 0, cornerRadiusMm: 16 },
    'art-portfolio': { widthMm: 300, heightMm: 400, spineWidthMm: 30, cornerRadiusMm: 16 },
    'craft-case': { widthMm: 260, heightMm: 350, spineWidthMm: 40, cornerRadiusMm: 16 },
    'travel-wallet': { widthMm: 230, heightMm: 190, spineWidthMm: 20, cornerRadiusMm: 12 },
    'lunch-bag': { widthMm: 240, heightMm: 200, spineWidthMm: 140, cornerRadiusMm: 16 },
  };
  return normalizeBase({
    form,
    hasLining: true,
    options: normalizeOptions(formDef(form), undefined),
    ...presets[form],
  } as ProjectBase);
}
