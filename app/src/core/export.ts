/**
 * Export: aus EINER Konstruktion werden SVG, Druckbögen und PDF.
 * Keine zweite Geometrie — siehe docs/engineering/export-system.md.
 */
import { mm, polygonPath, roundedRectPath, type Mm, type Rect } from './geometry';
import type { ComputedPiece, Construction } from './construction';
import type { BaseFormId, MaterialKind } from './types';
import {
  buildFabricPlanVisualModel,
  type FabricPlan,
  type PlacedFabricPiece,
} from './nesting';

export { buildFabricPlanVisualModel };

export interface ExportEligibility {
  readonly ok: boolean;
  readonly errorCount: number;
  readonly warnCount: number;
  readonly score: number;
  readonly grade: Construction['evaluation']['grade'];
  /** Materialarten, deren Stoffplan ungültig ist — eigene Sperrursache (#53/#63). */
  readonly invalidPlans: readonly MaterialKind[];
}

/**
 * Flächenpläne, in die kein vollständiges Set an Teilen platziert werden
 * konnte (`valid === false`). Ein solcher Plan ist kein herstellbarer
 * Fertigungsplan und darf den Export nicht freigeben (#53/#63).
 */
export function invalidSheetPlans(c: Construction): readonly MaterialKind[] {
  const out: MaterialKind[] = [];
  const seen = new Set<MaterialKind>();
  const consider = (plan: FabricPlan | null | undefined): void => {
    if (!plan || plan.pieces.length === 0 || plan.valid || seen.has(plan.material)) return;
    seen.add(plan.material);
    out.push(plan.material);
  };
  consider(c.fabricPlan);
  // bewusst über Object.values: ein Value-Import aus construction würde den
  // gesamten Konstruktions-Graphen in den lazy-geladenen PDF-Chunk ziehen.
  for (const plan of Object.values(c.fabricPlans ?? {})) consider(plan);
  return out;
}

/**
 * Zentrale, verbindliche Export-Freigabe — niemals mit Fehlern exportieren
 * und nie mit einem ungültigen Stoffplan (#63). Die Sperrung hängt an den
 * harten Fakten der Konstruktion, nicht an quittierbaren Warnungen.
 */
export function canExport(c: Construction): ExportEligibility {
  const invalidPlans = invalidSheetPlans(c);
  return {
    ok: c.metrics.errorCount === 0 && c.evaluation.verdict !== 'blocked' && invalidPlans.length === 0,
    errorCount: c.metrics.errorCount,
    warnCount: c.metrics.warnCount,
    score: c.evaluation.score,
    grade: c.evaluation.grade,
    invalidPlans,
  };
}

// ─── SVG (1 Einheit = 1 mm) ──────────────────────────────────────────────────
const STYLE: Record<string, string> = {
  cut: 'fill="none" stroke="#111" stroke-width="0.4"',
  sew: 'fill="none" stroke="#8a8a8a" stroke-width="0.25" stroke-dasharray="3 2"',
  fold: 'fill="none" stroke="#9a9a9a" stroke-width="0.3" stroke-dasharray="6 2 1 2"',
  grain: 'fill="none" stroke="#111" stroke-width="0.25"',
  mark: 'fill="none" stroke="#111" stroke-width="0.3"',
};

const asMm = (n: number): Mm => n as Mm;

function placedPieceSvgGroup(
  placed: PlacedFabricPiece,
  sourcePiece: ComputedPiece | undefined,
  sheetOffsetX: number,
  sheetOffsetY: number,
  usedIds: Set<string>,
): string {
  const x = sheetOffsetX + placed.rect.x;
  const y = sheetOffsetY + placed.rect.y;
  const w = placed.rect.w;
  const h = placed.rect.h;
  const r: Rect = { x: asMm(x), y: asMm(y), w, h };
  const nx = placed.netRect.x;
  const ny = placed.netRect.y;
  const hasSA = placed.netRect.w < w || placed.netRect.h < h;
  const net: Rect = { x: asMm(x + nx), y: asMm(y + ny), w: placed.netRect.w, h: placed.netRect.h };
  const netRadius = Math.max(0, placed.radius - Math.min(nx, ny));
  const parts: string[] = [];

  const rawId = sourcePiece?.id ?? placed.pieceId;
  const rawNameKey = sourcePiece?.nameKey ?? placed.nameKey;
  const label = escapeHtml(rawId);
  const instanceAttr = escapeHtml(placed.instanceKey);
  const baseId = `piece-${label}`;
  let groupId = baseId;
  if (usedIds.has(groupId)) {
    let suffix = Math.max(2, placed.copyIndex);
    while (usedIds.has(`${baseId}-${suffix}`)) suffix += 1;
    groupId = `${baseId}-${suffix}`;
  }
  usedIds.add(groupId);

  const totalCount = sourcePiece?.count ?? placed.totalCopies;
  parts.push(
    `<g id="${groupId}" data-piece="${label}" data-instance="${instanceAttr}" data-name-key="${escapeHtml(rawNameKey)}" data-count="${totalCount}" data-copy="${placed.copyIndex}" data-material="${placed.material}" data-rotation="${placed.rotationDeg}">`,
  );

  if (placed.contour.kind === 'polygon' && placed.worldPolygon) {
    const shifted = placed.worldPolygon.map((pt) => ({
      x: mm(pt.x + sheetOffsetX),
      y: mm(pt.y + sheetOffsetY),
    }));
    parts.push(`<path d="${polygonPath(shifted)}" class="cut" ${STYLE.cut}/>`);
  } else {
    parts.push(`<path d="${roundedRectPath(r, placed.radius)}" class="cut" ${STYLE.cut}/>`);
  }

  if (hasSA) {
    if (placed.rotationDeg === 0 && sourcePiece?.poly && sourcePiece.poly.length >= 3) {
      const shiftedNet = sourcePiece.poly.map((pt) => ({ x: mm(x + pt.x), y: mm(y + pt.y) }));
      parts.push(`<path d="${polygonPath(shiftedNet)}" class="sew" ${STYLE.sew}/>`);
    } else {
      parts.push(`<path d="${roundedRectPath(net, netRadius)}" class="sew" ${STYLE.sew}/>`);
    }
  }

  if (placed.grain === 'crosswise') {
    const gy = y + h / 2;
    const gx0 = x + Math.min(8, w * 0.15);
    const gx1 = x + w - Math.min(8, w * 0.15);
    if (gx1 > gx0 + 6) {
      parts.push(`<path d="M${gx0},${gy} H${gx1}" class="grain" ${STYLE.grain}/>`);
      parts.push(`<path d="M${gx1 - 4},${gy - 2.5} L${gx1},${gy} L${gx1 - 4},${gy + 2.5}" ${STYLE.grain}/>`);
    }
  } else if (placed.grain === 'lengthwise') {
    const grainX = x + w / 2;
    const gy0 = y + Math.min(8, h * 0.15);
    const gy1 = y + h - Math.min(8, h * 0.15);
    if (gy1 > gy0 + 6) {
      parts.push(`<path d="M${grainX},${gy0} V${gy1}" class="grain" ${STYLE.grain}/>`);
      parts.push(`<path d="M${grainX - 3},${gy0 + 5} L${grainX},${gy0} L${grainX + 3},${gy0 + 5}" ${STYLE.grain}/>`);
    }
  }

  if (placed.foldEdge && placed.foldEdge !== 'none') {
    if (placed.foldEdge === 'top' || placed.foldEdge === 'bottom') {
      const fy = placed.foldEdge === 'bottom' ? y + h : y;
      parts.push(`<path d="M${x + 2},${fy} H${x + w - 2}" class="fold" ${STYLE.fold}/>`);
    } else {
      const fx = placed.foldEdge === 'right' ? x + w : x;
      parts.push(`<path d="M${fx},${y + 2} V${y + h - 2}" class="fold" ${STYLE.fold}/>`);
    }
  }

  // Bund-/Falzlinien des Hauptteils in Stoff-Koordinaten.
  // Querlinien (crossLines) kommen aus der ROTIERTEN Quelle (`rotatedCrossLines`)
  // — die ungedrehte Quelle darf nur bei Rotation 0° verwendet werden (#57).
  const placedCross = placed.crossLines ?? (placed.rotationDeg === 0 ? sourcePiece?.crossLines : undefined);
  for (const sx of placed.spineLines ?? []) {
    parts.push(`<path d="M${x + sx},${y + 2} V${y + h - 2}" class="fold" ${STYLE.fold}/>`);
  }
  for (const cy of placedCross ?? []) {
    parts.push(`<path d="M${x + 2},${y + cy} H${x + w - 2}" class="fold" ${STYLE.fold}/>`);
  }

  // Reißverschluss-Linien (#87): dieselbe Klasse wie in den Druckkacheln.
  for (const zx of placed.zipV ?? []) {
    parts.push(`<path d="M${x + zx},${y + 2} V${y + h - 2}" class="zip" ${STYLE.mark} stroke-dasharray="1.5 1.5"/>`);
  }
  for (const zy of placed.zipH ?? []) {
    parts.push(`<path d="M${x + 2},${y + zy} H${x + w - 2}" class="zip" ${STYLE.mark} stroke-dasharray="1.5 1.5"/>`);
  }

  // Aufnäh-/Platzierungsfelder der Module auf dem Hauptteil (inkl. Escaping gegen feindliche Labels)
  const activePlacements =
    placed.rotationDeg === 0 && sourcePiece?.placements ? sourcePiece.placements : (placed.placements ?? []);
  for (const pl of activePlacements) {
    parts.push(
      `<rect x="${x + pl.rect.x}" y="${y + pl.rect.y}" width="${pl.rect.w}" height="${pl.rect.h}" class="mark" ${STYLE.mark} stroke-dasharray="2 2"/>`,
    );
    parts.push(
      `<text x="${x + pl.rect.x + pl.rect.w / 2}" y="${y + pl.rect.y + pl.rect.h / 2 + 1.6}" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="3.2" fill="#555">${escapeHtml(pl.label)}</text>`,
    );
  }

  const copyNote = placed.totalCopies > 1 ? ` (${placed.copyIndex}/${placed.totalCopies})` : '';
  const rotNote = placed.rotationDeg !== 0 ? ` · ${placed.rotationDeg}°` : '';
  parts.push(
    `<text x="${x + w / 2}" y="${y + h / 2}" class="label" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="5" fill="#111">${label}${copyNote} · ${w}×${h} mm${rotNote}</text>`,
  );
  parts.push('</g>');
  return parts.join('\n      ');
}

export function toSvg(c: Construction): string {
  const sheetMargin = 20;
  const sheetKinds = ['fabric', 'contrast', 'lining', 'interfacing', 'batting', 'vinyl', 'mesh'] as const;
  const activePlans: FabricPlan[] = [];
  for (const kind of sheetKinds) {
    const plan = c.fabricPlans?.[kind];
    if (plan && plan.pieces.length > 0) {
      activePlans.push(plan);
    }
  }
  if (activePlans.length === 0 && c.fabricPlan && c.fabricPlan.pieces.length > 0) {
    activePlans.push(c.fabricPlan);
  }

  // Kalibrierquadrat oben links (10..60 mm); Stoffbahnen starten darunter ab y = 75 mm
  let cursorY = 75;
  let maxRight = 100;
  const sheetGroups: string[] = [];
  const usedIds = new Set<string>();

  for (const plan of activePlans) {
    const sheetX = sheetMargin;
    const sheetY = cursorY;
    const sheetW = Math.max(
      plan.fabricWidthMm,
      ...plan.pieces.map((p) => p.rect.x + p.rect.w),
    );
    maxRight = Math.max(maxRight, sheetX + sheetW);

    const pieceMarkup = plan.pieces
      .map((placed) => placedPieceSvgGroup(placed, c.pieces[placed.sourcePieceIndex], sheetX, sheetY, usedIds))
      .join('\n      ');

    sheetGroups.push(
      `<g id="sheet-${plan.material}" data-material="${plan.material}" data-fabric-width="${plan.fabricWidthMm}" data-usable-width="${plan.usableWidthMm}" data-used-height="${plan.usedHeightMm}" data-gap="${plan.gapMm}">
      <rect x="${sheetX}" y="${sheetY}" width="${plan.fabricWidthMm}" height="${plan.usedHeightMm}" fill="none" stroke="#bbb" stroke-width="0.35"/>
      <line x1="${sheetX + plan.xMinMm}" y1="${sheetY}" x2="${sheetX + plan.xMinMm}" y2="${sheetY + plan.usedHeightMm}" stroke="#ccc" stroke-width="0.25" stroke-dasharray="4 3"/>
      <line x1="${sheetX + plan.xMaxMm}" y1="${sheetY}" x2="${sheetX + plan.xMaxMm}" y2="${sheetY + plan.usedHeightMm}" stroke="#ccc" stroke-width="0.25" stroke-dasharray="4 3"/>
      <text x="${sheetX}" y="${sheetY - 3}" font-family="Helvetica,Arial,sans-serif" font-size="4.5" fill="#444">${escapeHtml(plan.material)} · ${plan.fabricWidthMm} mm (Nutzbreite ${plan.usableWidthMm} mm · Abstand ${plan.gapMm} mm · Höhe ${plan.usedHeightMm} mm)</text>
      ${pieceMarkup}
    </g>`,
    );
    cursorY += plan.usedHeightMm + 28;
  }

  const width = Math.ceil(maxRight + sheetMargin);
  const height = Math.ceil(Math.max(cursorY, 80));
  const body = sheetGroups.join('\n    ');
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">
  <!-- Organizer Studio · Praxiswerte ${c.practiceVersion} · Hash ${c.projectHash} -->
  <g id="calibration"><path d="M10,10 h50 v50 h-50 Z" fill="none" stroke="#111" stroke-width="0.3"/>
    <text x="10" y="8" font-family="Helvetica,Arial,sans-serif" font-size="4" fill="#111">50 mm</text></g>
  <g id="pieces">
    ${body}
  </g>
</svg>`;
}

/**
 * Rendert das zentrale `FabricPlanVisualModel` als eigenständiges, maßstäbliches SVG-Diagramm
 * für Druckbogen (`buildPrintHtml`) und Export-Verifikation — ohne eigene Packlogik.
 */
export function renderFabricPlanSvgMarkup(
  plan: FabricPlan,
  resolvePieceName: (placed: PlacedFabricPiece) => string,
): string {
  if (plan.pieces.length === 0 || plan.usedHeightMm <= 0) {
    return '';
  }
  const visual = buildFabricPlanVisualModel(plan, resolvePieceName);
  const padTop = 26;
  const padLeft = 14;
  const padRight = 32;
  const padBottom = 14;
  const maxPieceRight = Math.max(visual.canvasWidthMm, ...visual.pieces.map((vp) => vp.cutRect.x + vp.cutRect.w));
  const vbW = padLeft + maxPieceRight + padRight;
  const vbH = padTop + visual.canvasHeightMm + padBottom;

  const pieceEls = visual.pieces.map((vp) => {
    const p = vp.placed;
    const fill = p.fitsWidth ? (p.role === 'panel' ? '#ede4d5' : '#f7f3ec') : '#fde8e8';
    const stroke = p.fitsWidth ? '#2d2620' : '#b42318';
    const cutShape =
      p.contour.kind === 'polygon' && p.worldPolygon
        ? `<path d="${polygonPath(p.worldPolygon)}" fill="${fill}" stroke="${stroke}" stroke-width="1.3"/>`
        : `<path d="${roundedRectPath(vp.cutRect, p.radius)}" fill="${fill}" stroke="${stroke}" stroke-width="1.3"/>`;
    const sewShape = vp.worldNetRect
      ? `<rect x="${vp.worldNetRect.x}" y="${vp.worldNetRect.y}" width="${vp.worldNetRect.w}" height="${vp.worldNetRect.h}" fill="none" stroke="#6f655b" stroke-width="0.8" stroke-dasharray="5 3"/>`
      : '';
    const foldShape = vp.foldLine
      ? `<line x1="${vp.foldLine.x1}" y1="${vp.foldLine.y1}" x2="${vp.foldLine.x2}" y2="${vp.foldLine.y2}" stroke="#8a5a2b" stroke-width="1.1" stroke-dasharray="7 3 2 3"/>`
      : '';
    const grainShape = vp.grainArrow
      ? `<g class="plan-grain" stroke="#5b5248" stroke-width="0.9" fill="none">
          <line x1="${vp.grainArrow.x1.toFixed(1)}" y1="${vp.grainArrow.y1.toFixed(1)}" x2="${vp.grainArrow.x2.toFixed(1)}" y2="${vp.grainArrow.y2.toFixed(1)}"/>
          <polyline points="${vp.grainArrow.headStartA[0].toFixed(1)},${vp.grainArrow.headStartA[1].toFixed(1)} ${vp.grainArrow.x1.toFixed(1)},${vp.grainArrow.y1.toFixed(1)} ${vp.grainArrow.headStartB[0].toFixed(1)},${vp.grainArrow.headStartB[1].toFixed(1)}"/>
          <polyline points="${vp.grainArrow.headEndA[0].toFixed(1)},${vp.grainArrow.headEndA[1].toFixed(1)} ${vp.grainArrow.x2.toFixed(1)},${vp.grainArrow.y2.toFixed(1)} ${vp.grainArrow.headEndB[0].toFixed(1)},${vp.grainArrow.headEndB[1].toFixed(1)}"/>
        </g>`
      : '';

    const lbl = vp.label;
    const rotTransform =
      lbl.orientation === 'vertical' ? ` transform="rotate(-90 ${lbl.centerX.toFixed(1)} ${lbl.centerY.toFixed(1)})"` : '';
    const primaryY = lbl.secondaryText ? lbl.centerY - lbl.secondaryFontSizeMm * 0.55 : lbl.centerY + lbl.fontSizeMm * 0.34;
    const secondaryEl = lbl.secondaryText
      ? `<text x="${lbl.centerX.toFixed(1)}" y="${(lbl.centerY + lbl.fontSizeMm * 0.78).toFixed(1)}" text-anchor="middle" font-size="${lbl.secondaryFontSizeMm}" fill="#5b5248">${escapeHtml(lbl.secondaryText)}</text>`
      : '';

    return `<g data-plan-piece="${escapeHtml(p.instanceKey)}" data-x="${p.rect.x}" data-y="${p.rect.y}" data-w="${p.rect.w}" data-h="${p.rect.h}" data-rot="${p.rotationDeg}">
      ${cutShape}
      ${sewShape}
      ${foldShape}
      ${grainShape}
      <g${rotTransform} font-family="Helvetica,Arial,sans-serif">
        <text x="${lbl.centerX.toFixed(1)}" y="${primaryY.toFixed(1)}" text-anchor="middle" font-size="${lbl.fontSizeMm}" font-weight="600" fill="#1f1a16">${escapeHtml(lbl.primaryText)}</text>
        ${secondaryEl}
      </g>
    </g>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" class="fabric-plan-svg" viewBox="0 0 ${vbW} ${vbH}" role="img" aria-label="Zuschnittplan ${plan.fabricWidthMm} mm">
    <g transform="translate(${padLeft}, ${padTop})">
      <rect x="0" y="0" width="${visual.canvasWidthMm}" height="${visual.canvasHeightMm}" fill="#fcfaf6" stroke="#8d8276" stroke-width="1.4"/>
      <rect x="0" y="0" width="${visual.leftSelvedgeRect.w}" height="${visual.canvasHeightMm}" fill="#efe9df"/>
      <rect x="${visual.rightSelvedgeRect.x}" y="0" width="${visual.rightSelvedgeRect.w}" height="${visual.canvasHeightMm}" fill="#efe9df"/>
      <line x1="${plan.xMinMm}" y1="0" x2="${plan.xMinMm}" y2="${visual.canvasHeightMm}" stroke="#9d9183" stroke-width="0.9" stroke-dasharray="6 4"/>
      <line x1="${plan.xMaxMm}" y1="0" x2="${plan.xMaxMm}" y2="${visual.canvasHeightMm}" stroke="#9d9183" stroke-width="0.9" stroke-dasharray="6 4"/>
      <text x="${visual.canvasWidthMm / 2}" y="-9" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="12" fill="#3b332c">Stoffbreite ${plan.fabricWidthMm} mm · Nutzbreite ${plan.usableWidthMm} mm · Mindestabstand ${plan.gapMm} mm</text>
      <text x="${visual.canvasWidthMm + 8}" y="${visual.canvasHeightMm / 2}" transform="rotate(90 ${visual.canvasWidthMm + 8} ${visual.canvasHeightMm / 2})" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="11" fill="#3b332c">${plan.usedHeightMm} mm</text>
      ${pieceEls.join('\n      ')}
    </g>
  </svg>`;
}

/**
 * Gemeinsame Schnittteil-Zeichnung (#87) — die EINZIGE Quelle für die
 * Markierungen eines Einzelteils: Schnittkante, Nählinie, Bruchkante,
 * Bund-/Querlinien, Reißverschluss-Linien, Platzierungsfelder und
 * Fadenlauf-Pfeil. Interaktive Ansicht (Karte + Modal), Einzelteil-SVG,
 * Standalone-SVG und Druckkacheln rendern exakt dieselben Elemente aus
 * denselben `ComputedPiece`-Feldern. Neue Markierungsfelder werden hier
 * einmal ergänzt und erscheinen überall.
 */
export interface PieceVisualMarkings {
  readonly cutPath: string;
  readonly sewPath: string;
  readonly foldPath: string;
  readonly spinePaths: readonly string[];
  readonly crossPaths: readonly string[];
  readonly zipPaths: readonly string[];
  readonly grainPath: string;
  readonly placements: readonly { readonly rect: Rect; readonly label: string }[];
}

export function pieceVisualMarkings(piece: ComputedPiece): PieceVisualMarkings {
  const w = piece.w;
  const h = piece.h;
  const hasSA = piece.netW < piece.w || piece.netH < piece.h;
  const netRadius = Math.max(0, piece.radius - Math.min(piece.netRect.x, piece.netRect.y));
  const cutPath =
    piece.cutPoly && piece.cutPoly.length >= 3
      ? polygonPath(piece.cutPoly.map((pt) => ({ x: asMm(pt.x), y: asMm(pt.y) })))
      : roundedRectPath({ x: asMm(0), y: asMm(0), w: piece.w, h: piece.h }, piece.radius);
  const sewPath = hasSA
    ? piece.poly && piece.poly.length >= 3
      ? polygonPath(piece.poly.map((pt) => ({ x: asMm(pt.x), y: asMm(pt.y) })))
      : roundedRectPath(piece.netRect, netRadius)
    : '';
  const foldPath =
    piece.foldEdge === 'top'
      ? `M2,0 H${w - 2}`
      : piece.foldEdge === 'bottom'
        ? `M2,${h} H${w - 2}`
        : piece.foldEdge === 'left'
          ? `M0,2 V${h - 2}`
          : piece.foldEdge === 'right'
            ? `M${w},2 V${h - 2}`
            : '';
  const spinePaths = (piece.spineLines ?? []).map((sx) => `M${sx},2 V${h - 2}`);
  const crossPaths = (piece.crossLines ?? []).map((cy) => `M2,${cy} H${w - 2}`);
  const zipPaths = [
    ...(piece.zipV ?? []).map((zx) => `M${zx},2 V${h - 2}`),
    ...(piece.zipH ?? []).map((zy) => `M2,${zy} H${w - 2}`),
  ];
  const grainPath =
    piece.grain === 'crosswise'
      ? `M6,${h / 2} H${Math.max(12, w - 6)} M${Math.max(12, w - 6) - 4},${h / 2 - 2.5} L${Math.max(12, w - 6)},${h / 2} L${Math.max(12, w - 6) - 4},${h / 2 + 2.5}`
      : piece.grain === 'lengthwise'
        ? `M${w / 2},6 V${Math.max(12, h - 6)} M${w / 2 - 2.5},10 L${w / 2},6 L${w / 2 + 2.5},10`
        : '';
  return {
    cutPath,
    sewPath,
    foldPath,
    spinePaths,
    crossPaths,
    zipPaths,
    grainPath,
    placements: piece.placements ?? [],
  };
}

/** Standalone-SVG eines einzelnen Schnittteils (1 Einheit = 1 mm) mit ALLEN Markierungen. */
export function buildSinglePieceSvg(piece: ComputedPiece, name: string, noteText?: string): string {
  const pad = 10;
  const safeName = escapeHtml(name);
  const m = pieceVisualMarkings(piece);
  const mark = (d: string, cls: string, extra = ''): string =>
    d ? `  <path d="${d}" class="${cls}" ${extra}/>` : '';
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${piece.w + pad * 2}mm" height="${piece.h + pad * 2}mm" viewBox="${-pad} ${-pad} ${piece.w + pad * 2} ${piece.h + pad * 2}">`,
    `  <title>${safeName}</title>`,
    mark(m.cutPath, 'cut', STYLE.cut),
    mark(m.sewPath, 'sew', STYLE.sew),
    mark(m.foldPath, 'fold', STYLE.fold),
    ...m.spinePaths.map((d) => mark(d, 'fold', STYLE.fold)),
    ...m.crossPaths.map((d) => mark(d, 'fold', STYLE.fold)),
    ...m.zipPaths.map((d) => mark(d, 'zip', `${STYLE.mark} stroke-dasharray="1.5 1.5"`)),
    ...m.placements.map(
      (pl) =>
        `  <rect x="${pl.rect.x}" y="${pl.rect.y}" width="${pl.rect.w}" height="${pl.rect.h}" class="mark" ${STYLE.mark} stroke-dasharray="2 2"/>` +
        `<text x="${pl.rect.x + pl.rect.w / 2}" y="${pl.rect.y + pl.rect.h / 2 + 1.2}" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="3.2" fill="#555">${escapeHtml(pl.label)}</text>`,
    ),
    mark(m.grainPath, 'grain', STYLE.grain),
    noteText
      ? `  <text x="${piece.w / 2}" y="${piece.h + 6}" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="3.5" fill="#555">${escapeHtml(noteText)}</text>`
      : '',
    `  <text x="${piece.w / 2}" y="${piece.h / 2}" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="5" fill="#111">${safeName} (${piece.count}x, ${piece.w}x${piece.h} mm)</text>`,
    `</svg>`,
  ]
    .filter(Boolean)
    .join('\n');
}

// ─── A4-Tiling ───────────────────────────────────────────────────────────────
export const PAGE = {
  A4: { w: 210, h: 297, margin: 10, glue: 10 },
} as const;

export interface Tile {
  readonly pageIndex: number;
  readonly label: string;
  readonly pieceId: string;
  readonly srcRect: Rect; // Ausschnitt im Teil-Koordinatensystem
  readonly col: number;
  readonly row: number;
  readonly cols: number;
  readonly rows: number;
}

export function tilePiece(piece: ComputedPiece): Tile[] {
  const usableW = PAGE.A4.w - 2 * PAGE.A4.margin - PAGE.A4.glue;
  // 17 mm Reserve für Seitenkopf, Fußzeile und ggf. 10-mm-Klebekante oben
  const usableH = PAGE.A4.h - 2 * PAGE.A4.margin - PAGE.A4.glue - 17;
  const cols = Math.max(1, Math.ceil(piece.w / usableW));
  const rows = Math.max(1, Math.ceil(piece.h / usableH));
  const out: Tile[] = [];
  for (let r = 0; r < rows; r++) {
    for (let cIdx = 0; cIdx < cols; cIdx++) {
      const w = Math.min(usableW, piece.w - cIdx * usableW);
      const h = Math.min(usableH, piece.h - r * usableH);
      out.push({
        pageIndex: out.length,
        label: `${String.fromCharCode(65 + cIdx)}${r + 1}`,
        pieceId: piece.id,
        srcRect: { x: asMm(cIdx * usableW), y: asMm(r * usableH), w: asMm(w), h: asMm(h) },
        col: cIdx,
        row: r,
        cols,
        rows,
      });
    }
  }
  return out;
}

/**
 * Seitenzahl des Druckbogens: Deckblatt, Material, Zuschnitt, Klebematrix,
 * alle Kacheln und die Anleitung (die Anleitung ist eine eigene Seite, s. buildPrintHtml).
 */
export function totalPages(c: Construction, warningCount = 0, noteResolver?: (k: string) => string): number {
  // Exakt dieselbe Paginierung wie `buildPrintHtml` (#99): Deckblatt
  // (Modul-Tabelle), Material, Zuschnitt, Klebematrix, Kacheln, Anleitung.
  const cut = c.pieces.filter((p) => p.kind === 'cut');
  const pages = (n: number, perPage: number): number => Math.max(1, Math.ceil(n / perPage));
  return (
    pages(c.modules.length, PRINT_PAGE_CAPS.coverModules) +
    (warningCount > 0 ? pages(warningCount, PRINT_PAGE_CAPS.warnings) : 0) +
    pages(c.materials.length, PRINT_PAGE_CAPS.materials) +
    pages(cut.length, PRINT_PAGE_CAPS.cutRows) +
    pages(cut.length, PRINT_PAGE_CAPS.mapRows) +
    cut.reduce((acc, p) => acc + tilePiece(p).length, 0) +
    // #113: Hinweise an Nicht-Zuschnitt-Teilen (Garn, Kanalteilung) eigene Seite.
    notePageCount(c, noteResolver) +
    pages(instructionCount(c), PRINT_PAGE_CAPS.instructions)
  );
}

/**
 * #113: Hinweise, die nicht schon am Zuschnitt stehen, bekommen eine eigene
 * Seite. Beide Stellen (`totalPages` und `buildPrintHtml`) nutzen dieselbe
 * Berechnung — sonst widersprechen sich deklarierte und echte Seitenzahl (#99).
 */
function extraNoteKeys(c: Construction, cut: readonly ComputedPiece[]): readonly string[] {
  const cutNoteKeys = new Set(cut.filter((p) => p.noteKey).map((p) => p.noteKey!));
  return [...new Set(c.pieces.filter((p) => p.noteKey && !cutNoteKeys.has(p.noteKey!)).map((p) => p.noteKey!))];
}

/**
 * #113: Hinweistexte, die tatsächlich gedruckt werden. Ein Resolver, der den
 * Schlüssel unverändert zurückgibt, liefert keinen Text — solche Einträge
 * dürfen weder eine Seite erzeugen noch in die Seitenzahl einfließen, sonst
 * widersprechen sich `totalPages` und das gerenderte Dokument (#99).
 */
function printableNoteTexts(c: Construction, cut: readonly ComputedPiece[], resolve?: (k: string) => string): readonly string[] {
  if (!resolve) return [];
  return extraNoteKeys(c, cut)
    .map((k) => resolve(k))
    .filter((txt) => !/^note\./.test(txt));
}

function notePageCount(c: Construction, resolve?: (k: string) => string): number {
  const cut = c.pieces.filter((p) => p.kind === 'cut');
  const n = printableNoteTexts(c, cut, resolve).length;
  return n > 0 ? Math.max(1, Math.ceil(n / PRINT_PAGE_CAPS.warnings)) : 0;
}

/** Arbeitskapazitäten der Druckseiten (#99) — eine `.page` = genau eine Blattseite. */
export const PRINT_PAGE_CAPS = {
  instructions: 16,
  materials: 10,
  cutRows: 9,
  mapRows: 18,
  coverModules: 8,
  warnings: 8,
} as const;

function instructionCount(c: Construction): number {
  return c.operations.length;
}

function chunk<T>(items: readonly T[], perPage: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += perPage) out.push(items.slice(i, i + perPage));
  return out.length > 0 ? out : [[]];
}

// ─── Druck-HTML (Pfad A: Browser druckt vektoriell, 100 % Maßstab) ───────────
export interface PrintStrings {
  readonly title: string;
  readonly projectLabel: string;
  readonly materialLabel: string;
  readonly cutLabel: string;
  readonly pageMapLabel: string;
  readonly instructionsLabel: string;
  readonly calibrationLabel: string;
  readonly calibrationHint: string;
  readonly seamAllowance: string;
  readonly piece: string;
  readonly count: string;
  readonly size: string;
  /** „Aufgeschlagen“ — Gesamtmaß inkl. Bund auf dem Deckblatt. */
  readonly sizeOpen: string;
  /** „Innenfläche“ — Maß einer einzelnen aufgeklappten Hälfte. */
  readonly sizeFlap: string;
  readonly grain: string;
  readonly glue: string;
  readonly warning: string;
  readonly step: string;
  readonly materialExact: string;
  readonly materialEstimated: string;
  readonly footer: string;
  readonly legend: string;
  /** Spaltenkopf der Bearbeitungshinweise (#113); ohne Label entfällt die Spalte. */
  readonly note?: string;
  /**
   * #113: löst den `noteKey` eines Teils in Text auf. Ohne Resolver bleiben die
   * Hinweise im Druck unsichtbar, obwohl das Modell sie trägt.
   */
  readonly noteText?: (noteKey: string) => string;
}

interface PrintLine {
  readonly label: string;
  readonly amount: string;
  readonly certainty: string;
  readonly basis: string;
}

export function buildPrintHtml(
  c: Construction,
  projectName: string,
  s: PrintStrings,
  materials: readonly PrintLine[],
  instructions: readonly { readonly index: number; readonly phase: string; readonly text: string }[],
  openWarnings: readonly string[],
  options: { readonly instructionsOnly?: boolean } = {},
): string {
  const cut = c.pieces.filter((p) => p.kind === 'cut');
  const pages: string[] = [];

  if (!options.instructionsOnly) {
    // Seite 1 — Deckblatt + Kalibrierung. Modul-Tabelle wird bei Bedarf
    // paginiert (#99): 1 `.page` = 1 Blatt, kein unkontrollierter Überlauf.
    const modRowHtml = (m: Construction['modules'][number]) =>
      `<tr><td>${escapeHtml(m.typeId)}</td><td>${escapeHtml(m.summary)}</td><td class="num">${m.parametric.outerWidthMm} × ${m.parametric.outerHeightMm} mm</td><td class="num">${m.parametric.usableWidthMm} × ${m.parametric.usableHeightMm} mm</td><td class="num">${m.parametric.capacity.current}/${m.parametric.capacity.maxAtCurrentSize}</td></tr>`;
    const modHead = `<table class="cutlist"><thead><tr><th>Modul</th><th>Auslegung</th><th>Außenmaß</th><th>Nutzmaß</th><th>Kapazität</th></tr></thead><tbody>`;
    const modChunks = chunk(c.modules, PRINT_PAGE_CAPS.coverModules);
    modChunks.forEach((mods, mi) => {
      const modRows = mods.map(modRowHtml).join('');
      pages.push(`<section class="page cover">
    <div class="kicker">${escapeHtml(s.projectLabel)}</div>
    <h1>${mi === 0 ? escapeHtml(projectName) : `${escapeHtml(projectName)} · ${mi + 1}`}</h1>
    ${mi === 0 ? `<div class="meta">
      <div><span>${escapeHtml(s.sizeOpen)}</span><b>${c.book.w} × ${c.book.h} mm</b></div>
      <div><span>${escapeHtml(s.sizeFlap)}</span><b>${c.flap.w} × ${c.flap.h} mm</b></div>
      <div><span>${escapeHtml(s.count)}</span><b>${cut.length} ${escapeHtml(s.piece)}</b></div>
      <div><span>${escapeHtml(s.seamAllowance)}</span><b>${c.pieces[0] ? Math.round((c.pieces[0].w - c.pieces[0].netW) / 2) : 0} mm</b></div>
    </div>
    <div class="calibrate">
      <div class="cal-box"></div>
      <div>
        <b>${escapeHtml(s.calibrationLabel)}</b>
        <p>${escapeHtml(s.calibrationHint)}</p>
      </div>
    </div>` : ''}
    ${modRows ? `${modHead}${modRows}</tbody></table>` : ''}
    <div class="footer">${escapeHtml(s.footer)}</div>
  </section>`);
    });

    // Hinweise erhalten eigene, kontrolliert paginierte Seiten. Eine lange
    // Warnung darf nie unbemerkt vom Deckblatt abgeschnitten werden (#99/#100).
    chunk(openWarnings, PRINT_PAGE_CAPS.warnings).forEach((part, wi) => {
      if (part.length === 0) return;
      pages.push(`<section class="page warning-page">
        <h2>${escapeHtml(s.warning)}${wi > 0 ? ` · ${wi + 1}` : ''}</h2>
        <ul class="warning-list">${part.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>
        <div class="footer">${escapeHtml(s.footer)}</div>
      </section>`);
    });

    // Materialliste — paginiert nach Zeilenkapazität (#99)
    const matHead = `<thead><tr><th>${escapeHtml(s.materialLabel)}</th><th>${escapeHtml(s.size)}</th><th></th><th>${escapeHtml(s.grain)}</th></tr></thead>`;
    for (const part of chunk(materials, PRINT_PAGE_CAPS.materials)) {
      pages.push(`<section class="page">
    <h2>${escapeHtml(s.materialLabel)}</h2>
    <table class="material">
      ${matHead}
      <tbody>
      ${part
        .map(
          (m) => `<tr>
          <td>${escapeHtml(m.label)}</td>
          <td class="num">${escapeHtml(m.amount)}</td>
          <td class="cert ${m.certainty === 'exact' ? 'exact' : 'est'}">${escapeHtml(m.certainty === 'exact' ? s.materialExact : s.materialEstimated)}</td>
          <td class="basis">${escapeHtml(m.basis)}</td>
        </tr>`,
        )
        .join('')}
      </tbody>
    </table>
  </section>`);
    }

    // Seite 3 — Zuschnittübersicht (inkl. maßstäblichem 2D-Zuschnittplan aus derselben Quelle)
    const planMarkup =
      c.fabricPlan && c.fabricPlan.pieces.length > 0
        ? `<div class="plan-box">
            ${renderFabricPlanSvgMarkup(c.fabricPlan, (pl) => c.pieces[pl.sourcePieceIndex]?.id ?? pl.pieceId)}
            <div class="plan-meta">
              ${c.fabricPlan.valid
                ? `Netto-Stoffhöhe: <b>${c.fabricPlan.usedHeightMm} mm (${c.fabricPlan.rawMeters.toFixed(2).replace('.', ',')} m)</b> ·
              Kaufreserve (+${c.fabricPlan.wastePct} %): <b>+${c.fabricPlan.reserveMeters.toFixed(2).replace('.', ',')} m</b> ·
              Kaufempfehlung: <b>${c.fabricPlan.meters.toFixed(2).replace('.', ',')} m</b> ·
              Ausnutzung: <b>${c.fabricPlan.utilizationPct.toFixed(1).replace('.', ',')} %</b>`
                : `<b>Stoffplan ungültig — mindestens ein Teil passt auf diese Bahn nicht; keine Kaufmenge anzeigbar.</b>`}
            </div>
          </div>`
        : '';
    // #113: Der Bearbeitungshinweis ist Teil der Zuschnittinformation — er wird
    // in derselben Zeile ausgegeben, damit er beim Zuschneiden ankommt und nicht
    // nur in der Bildschirmansicht existiert.
    const noteOf = (p: ComputedPiece): string => {
      if (!p.noteKey || !s.noteText) return '';
      const txt = s.noteText(p.noteKey);
      return txt === p.noteKey ? '' : txt;
    };
    const cutRowHtml = (p: ComputedPiece) => {
      const note = noteOf(p);
      return `<tr><td>${escapeHtml(p.id)}</td><td class="num">${p.count}×</td><td class="num">${p.w} × ${p.h} mm</td><td>${p.grain === 'lengthwise' ? 'längs' : p.grain === 'crosswise' ? 'quer' : '—'}</td>${note ? `<td class="note">${escapeHtml(note)}</td>` : '<td></td>'}</tr>`;
    };
    const cutHead = `<thead><tr><th>${escapeHtml(s.piece)}</th><th>${escapeHtml(s.count)}</th><th>${escapeHtml(s.size)}</th><th>${escapeHtml(s.grain)}</th>${s.note ? `<th>${escapeHtml(s.note)}</th>` : ''}</tr></thead>`;
    chunk(cut, PRINT_PAGE_CAPS.cutRows).forEach((part, ci) => {
      pages.push(`<section class="page">
      <h2>${escapeHtml(s.cutLabel)}</h2>
      ${ci === 0 ? planMarkup : ''}
      <table class="cutlist">
        ${cutHead}
        <tbody>${part.map(cutRowHtml).join('')}</tbody>
      </table>
      ${ci === 0 ? `<p class="hint">${escapeHtml(s.legend)}</p>` : ''}
    </section>`);
    });

    // Seitenübersicht / Klebematrix — paginiert (#99)
    const mapRowHtml = (p: ComputedPiece) => {
      const tiles = tilePiece(p);
      return `<tr><td>${escapeHtml(p.id)}</td><td class="num">${p.w} × ${p.h} mm</td><td class="num">${tiles.map((t) => t.label).join(', ')}</td></tr>`;
    };
    for (const part of chunk(cut, PRINT_PAGE_CAPS.mapRows)) {
      pages.push(`<section class="page">
      <h2>${escapeHtml(s.pageMapLabel)}</h2>
      <table class="cutlist"><thead><tr><th>${escapeHtml(s.piece)}</th><th>${escapeHtml(s.size)}</th><th>${escapeHtml(s.glue)}</th></tr></thead>
      <tbody>${part.map(mapRowHtml).join('')}</tbody></table>
    </section>`);
    }

    // Tiled pages
    for (const piece of cut) {
      const hasSA = piece.netW < piece.w || piece.netH < piece.h;
      const netRadius = Math.max(0, piece.radius - Math.min(piece.netRect.x, piece.netRect.y));
      const foldLine =
        piece.foldEdge === 'top'
          ? `<path d="M2,0 H${piece.w - 2}" fill="none" stroke="#9a9a9a" stroke-width="0.3" stroke-dasharray="6 2 1 2"/>`
          : piece.foldEdge === 'bottom'
            ? `<path d="M2,${piece.h} H${piece.w - 2}" fill="none" stroke="#9a9a9a" stroke-width="0.3" stroke-dasharray="6 2 1 2"/>`
            : piece.foldEdge === 'left'
              ? `<path d="M0,2 V${piece.h - 2}" fill="none" stroke="#9a9a9a" stroke-width="0.3" stroke-dasharray="6 2 1 2"/>`
              : piece.foldEdge === 'right'
                ? `<path d="M${piece.w},2 V${piece.h - 2}" fill="none" stroke="#9a9a9a" stroke-width="0.3" stroke-dasharray="6 2 1 2"/>`
                : '';
      const grainLine =
        piece.grain === 'crosswise'
          ? `<path d="M8,${piece.h / 2} H${Math.max(12, piece.w - 8)}" fill="none" stroke="#111" stroke-width="0.25"/>`
          : piece.grain === 'lengthwise'
            ? `<path d="M${piece.w / 2},4 V${Math.max(8, piece.h - 4)}" fill="none" stroke="#111" stroke-width="0.25"/>`
            : '';

      for (const tile of tilePiece(piece)) {
        // Vollständige Markierungen der Druckkachel (#87): Falz, Bund, Quer-,
        // RV- und Fadenlauf-Linien plus Platzierungsfelder — identisch zur
        // interaktiven Ansicht (gleiche Felder, gleiche Klassen).
        const markLines =
          foldLine +
          grainLine +
          (piece.spineLines ?? []).map((sx) => `<path d="M${sx},2 V${piece.h - 2}" class="fold" fill="none" stroke="#9a9a9a" stroke-width="0.3" stroke-dasharray="6 2 1 2"/>`).join('') +
          (piece.crossLines ?? []).map((cy) => `<path d="M2,${cy} H${piece.w - 2}" class="fold" fill="none" stroke="#9a9a9a" stroke-width="0.3" stroke-dasharray="6 2 1 2"/>`).join('') +
          (piece.zipV ?? []).map((zx) => `<path d="M${zx},2 V${piece.h - 2}" class="zip" fill="none" stroke="#111" stroke-width="0.3" stroke-dasharray="1.5 1.5"/>`).join('') +
          (piece.zipH ?? []).map((zy) => `<path d="M2,${zy} H${piece.w - 2}" class="zip" fill="none" stroke="#111" stroke-width="0.3" stroke-dasharray="1.5 1.5"/>`).join('');
        pages.push(`<section class="page tile">
          <div class="tilehead"><b>${escapeHtml(piece.id)} (${piece.count}×)</b><span>${tile.label} · ${tile.cols}×${tile.rows}</span></div>
          <div class="tilebody">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="${tile.srcRect.x} ${tile.srcRect.y} ${tile.srcRect.w} ${tile.srcRect.h}" preserveAspectRatio="none" style="width:${tile.srcRect.w}mm;height:${tile.srcRect.h}mm">
              <g transform="translate(0,0)">
                <path d="${piece.cutPoly && piece.cutPoly.length >= 3 ? polygonPath(piece.cutPoly.map((pt) => ({ x: asMm(pt.x), y: asMm(pt.y) }))) : roundedRectPath({ x: asMm(0), y: asMm(0), w: piece.w, h: piece.h }, piece.radius)}" fill="none" stroke="#111" stroke-width="0.4"/>
                ${hasSA ? `<path d="${piece.poly && piece.poly.length >= 3 ? polygonPath(piece.poly.map((pt) => ({ x: asMm(pt.x), y: asMm(pt.y) }))) : roundedRectPath(piece.netRect, netRadius)}" fill="none" stroke="#8a8a8a" stroke-width="0.25" stroke-dasharray="3 2"/>` : ''}
                ${markLines}
                ${(piece.placements ?? [])
                  .map(
                    (pl) =>
                      `<rect x="${pl.rect.x}" y="${pl.rect.y}" width="${pl.rect.w}" height="${pl.rect.h}" fill="none" stroke="#111" stroke-width="0.3" stroke-dasharray="2 2"/>` +
                      `<text x="${pl.rect.x + pl.rect.w / 2}" y="${pl.rect.y + pl.rect.h / 2 + 1.6}" text-anchor="middle" font-size="3.2" fill="#555">${escapeHtml(pl.label)}</text>`,
                  )
                  .join('')}
              </g>
            </svg>
          </div>
          <div class="tilefoot">
            <span>${escapeHtml(s.glue)}: ${tile.row > 0 ? `↑ ${String.fromCharCode(65 + tile.col)}${tile.row}` : ''} ${tile.row < tile.rows - 1 ? `↓ ${String.fromCharCode(65 + tile.col)}${tile.row + 2}` : ''}</span>
            <span>${tile.col > 0 ? `← ${String.fromCharCode(64 + tile.col)}${tile.row + 1}` : ''} ${tile.col < tile.cols - 1 ? `→ ${String.fromCharCode(66 + tile.col)}${tile.row + 1}` : ''}</span>
          </div>
          <div class="footer">${escapeHtml(s.footer)}</div>
        </section>`);
      }
    }
  }

  // Bearbeitungshinweise (#113): Hinweise an Teilen, die NICHT im Zuschnitt
  // stehen (Garnlängen, Kanalteilung usw.), hätten sonst keinen sichtbaren
  // Konsumenten im Druck. Sie erhalten eine eigene, paginierte Seite.
  if (!options.instructionsOnly && s.noteText && s.note) {
    const lines = printableNoteTexts(c, cut, s.noteText);
    chunk(lines, PRINT_PAGE_CAPS.warnings).forEach((part, ni) => {
      if (part.length === 0) return;
      pages.push(`<section class="page note-page">
    <h2>${escapeHtml(s.note ?? '')}${ni > 0 ? ` · ${ni + 1}` : ''}</h2>
    <ul class="warning-list">${part.map((txt) => `<li>${escapeHtml(txt)}</li>`).join('')}</ul>
    <div class="footer">${escapeHtml(s.footer)}</div>
  </section>`);
    });
  }

  // Anleitung — paginiert (#99): große Projekte erzeugen so viele
  // `.page`-Abschnitte wie Blattseiten, nie einen Überlauf.
  chunk(instructions, PRINT_PAGE_CAPS.instructions).forEach((part, ii) => {
    pages.push(`<section class="page">
    ${options.instructionsOnly && ii === 0 ? `<div class="kicker">${escapeHtml(projectName)}</div>` : ''}
    <h2>${escapeHtml(s.instructionsLabel)}${ii > 0 ? ` · ${ii + 1}` : ''}</h2>
    <ol class="steps">
      ${part.map((i) => `<li><span class="ph">${escapeHtml(i.phase)}</span> ${escapeHtml(i.text)}</li>`).join('')}
    </ol>
    <div class="footer">${escapeHtml(s.footer)}</div>
  </section>`);
  });

  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${escapeHtml(s.title)}</title>
<style>
  @page { size: A4; margin: ${PAGE.A4.margin}mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; color: #111; font-family: Helvetica, Arial, sans-serif; }
  .page { position: relative; width: ${PAGE.A4.w - 2 * PAGE.A4.margin}mm; min-height: ${PAGE.A4.h - 2 * PAGE.A4.margin}mm; padding: 0; page-break-after: always; break-after: page; }
  .page:last-child { page-break-after: auto; }
  h1 { font-size: 22pt; margin: 2mm 0 6mm; letter-spacing: -0.02em; }
  h2 { font-size: 13pt; margin: 0 0 5mm; letter-spacing: -0.01em; }
  .kicker { font-size: 8pt; text-transform: uppercase; letter-spacing: .12em; color: #777; margin-top: 8mm; }
  .meta { display: flex; gap: 12mm; margin-bottom: 14mm; }
  .meta div { display: flex; flex-direction: column; font-size: 9pt; }
  .meta span { color: #777; font-size: 7.5pt; text-transform: uppercase; letter-spacing: .08em; }
  .meta b { font-size: 12pt; }
  .calibrate { display: flex; align-items: center; gap: 8mm; border: .3mm solid #111; padding: 5mm; margin-bottom: 10mm; }
  .cal-box { width: 50mm; height: 50mm; border: .3mm solid #111; flex: none; }
  .calibrate p { font-size: 8pt; color: #444; margin: 2mm 0 0; max-width: 90mm; }
  .warning-list { margin: 0; padding-left: 6mm; font-size: 9pt; line-height: 1.4; }
  .warning-list li { margin: 0 0 3mm; overflow-wrap: anywhere; }
  table { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
  th { text-align: left; border-bottom: .3mm solid #111; padding: 2mm 1mm; font-size: 7.5pt; text-transform: uppercase; letter-spacing: .06em; }
  td { border-bottom: .15mm solid #ddd; padding: 2mm 1mm; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .cert { font-size: 7pt; text-transform: uppercase; letter-spacing: .06em; }
  .cert.est { color: #8a6d00; }
  .cert.exact { color: #0a6b3d; }
  .basis { color: #666; font-size: 7.5pt; }
  .plan-box { border: .2mm solid #ccc; padding: 2.5mm; margin-bottom: 4mm; background: #fff; }
  .plan-box svg { width: 100%; max-height: 82mm; height: auto; display: block; }
  .plan-meta { font-size: 7.5pt; color: #333; margin-top: 2mm; border-top: .15mm solid #e5e5e5; padding-top: 1.5mm; }
  .hint { font-size: 8pt; color: #555; margin-top: 6mm; }
  .page { overflow: hidden; }
  .tilehead { display: flex; justify-content: space-between; font-size: 8pt; margin-bottom: 3mm; }
  .tilebody { border: .2mm dashed #bbb; overflow: hidden; }
  .tilefoot { display: flex; justify-content: space-between; font-size: 7pt; color: #666; margin-top: 2mm; }
  .footer { position: absolute; bottom: 0; left: 0; right: 0; font-size: 7pt; color: #888; border-top: .15mm solid #ddd; padding-top: 1.5mm; }
  .steps { font-size: 9pt; padding-left: 6mm; }
  .steps li { margin-bottom: 3mm; line-height: 1.45; }
  .ph { display: inline-block; font-size: 6.5pt; text-transform: uppercase; letter-spacing: .08em; color: #fff; background: #111; padding: .6mm 1.6mm; margin-right: 2mm; }
</style></head><body>${pages.join('\n')}</body></html>`;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function downloadText(filename: string, mime: string, content: string | Uint8Array): void {
  const blob = new Blob([content as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function slugSegment(value: string): string {
  return value
    .replace(/[Ää]/g, 'ae')
    .replace(/[Öö]/g, 'oe')
    .replace(/[Üü]/g, 'ue')
    .replace(/[ẞß]/g, 'ss')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function fileName(projectName: string, base: string, ext: string, extra?: string): string {
  const project = slugSegment(projectName).slice(0, 80).replace(/-+$/g, '');
  const safeBase = slugSegment(base) || 'export';
  const safeExt = ext.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'bin';
  const extraSeg = extra ? `_${slugSegment(extra)}` : '';
  return `${project || 'organizer'}_${safeBase}${extraSeg}.${safeExt}`;
}

/**
 * Eindeutiger, deterministischer Name für maßhaltige Fertigungsdateien (#112).
 * Datum in UTC verhindert abhängig von Browser-Locale/Zeitzone wechselnde Namen.
 */
export function manufacturingFileName(
  projectName: string,
  base: string,
  ext: string,
  form: BaseFormId,
  widthMm: number,
  heightMm: number,
  date = new Date(),
): string {
  if (!Number.isFinite(widthMm) || widthMm <= 0 || !Number.isFinite(heightMm) || heightMm <= 0) {
    throw new RangeError('Exportmaße müssen positive, endliche Millimeterwerte sein.');
  }
  const dateSegment = date.toISOString().slice(0, 10);
  const mmSegment = (value: number): string => String(Number(value.toFixed(3))).replace('.', 'p');
  const dimensions = `${mmSegment(widthMm)}x${mmSegment(heightMm)}`;
  return fileName(projectName, base, ext, `${form}-${dimensions}-${dateSegment}`);
}

export function timestampForFile(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}`;
}
