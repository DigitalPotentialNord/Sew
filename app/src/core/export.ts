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
import {
  COLUMNS,
  allTiles,
  extraNoteLines,
  resolveNote,
  summarizeFindings,
  type ContentTable,
  type ExportContent,
  type ExportTitles,
} from './export-content';
import { PAGE } from './paper';
import { textWidth, wrapText } from './text-measure';
import { tilePiece } from './tiling';
import { planPages, type PageKind, type PagePlan, type PlanBullet, type PlanCell, type PlanPage, type PlanStep, type PlanTable } from './page-plan';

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

  // Der Hinweis (#113) stand früher auf `piece.h + 6` — bei kurzen Teilen lag
  // er damit außerhalb des viewBox und wurde abgeschnitten. Er wird jetzt
  // umbrochen in den unteren Rand gesetzt; reicht der Rand nicht, wächst das
  // viewBox mit, statt den Text zu beschneiden.
  const noteSize = 3.2;
  const noteLead = 4;
  const noteLines = noteText ? wrapText(noteText, Math.max(12, piece.w - 4), noteSize) : [];
  const baseBottom = piece.h + pad - 2;
  const firstBaseline = noteLines.length > 0 ? baseBottom - (noteLines.length - 1) * noteLead : baseBottom;
  const grow = noteLines.length > 0 ? Math.max(0, piece.h + 1 - firstBaseline) : 0;
  const noteTop = baseBottom + grow;
  const height = piece.h + pad * 2 + grow;

  // Der Teilename darf das Teil nicht überragen: Schriftgröße an die Breite
  // anpassen (Helvetica-Metrik aus text-measure, dieselbe wie im Druck).
  const labelSize = Math.min(5, Math.max(2.4, textWidth(name, 5) > 0 ? (5 * Math.max(8, piece.w - 2)) / textWidth(name, 5) : 5));

  const mark = (d: string, cls: string, extra = ''): string =>
    d ? `  <path d="${d}" class="${cls}" ${extra}/>` : '';
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${piece.w + pad * 2}mm" height="${height}mm" viewBox="${-pad} ${-pad} ${piece.w + pad * 2} ${height}">`,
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
    ...noteLines.map(
      (line, i) =>
        `  <text x="${piece.w / 2}" y="${noteTop - i * noteLead}" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="${noteSize}" fill="#555">${escapeHtml(line)}</text>`,
    ),
    `  <text x="${piece.w / 2}" y="${piece.h / 2}" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="${Number(labelSize.toFixed(2))}" fill="#111">${escapeHtml(
      `${name} (${piece.count}x, ${piece.w}x${piece.h} mm)`,
    )}</text>`,
    `</svg>`,
  ]
    .filter(Boolean)
    .join('\n');
}

// ─── A4-Tiling (eine Quelle: tiling.ts) ─────────────────────────────────────
export { PAGE } from './paper';
export { tilePiece } from './tiling';
export type { Tile } from './tiling';
export type { ContentTable, ExportContent, ExportTitles } from './export-content';

// ─── Inhaltsvertrag: EINE Beschreibung für Druck und PDF (#99/#100/#113) ────
export interface ExportInput {
  readonly title: string;
  readonly kicker: string;
  readonly calibration: { readonly label: string; readonly hint: string };
  readonly meta: readonly { readonly label: string; readonly value: string }[];
  readonly materials: readonly {
    readonly label: string;
    readonly amount: string;
    readonly certainty: string;
    readonly basis: string;
  }[];
  readonly instructions: readonly { readonly index: number; readonly phase: string; readonly text: string }[];
  /** Sichtbare (nicht quittierte) Warnungen als fertige Zeilen — Zahl und Liste sind dieselbe Quelle. */
  readonly warnings: readonly string[];
  /** Fehler sind nie quittierbar; sie werden ebenfalls gelistet, nie nur gezählt. */
  readonly errors: readonly string[];
  readonly footer: string;
  readonly titles?: Partial<ExportTitles>;
  readonly noteText?: (key: string) => string;
  readonly legend: string;
  readonly instructionsOnly?: boolean;
  /** Zählwort der Kachelseiten („Seiten“). */
  readonly pageWord?: string;
  /**
   * Zusätzliche druckbare Hinweise, die nicht aus der Konstruktion stammen —
   * z. B. die Meldung, dass Zeichen ohne WinAnsi-Darstellung entfernt wurden
   * (#97). Sie landen auf der Hinweisseite, nie nur in einer Konsole.
   */
  readonly notices?: readonly string[];
}

export const DEFAULT_TITLES: ExportTitles = {
  modules: 'Modul-Auslegung (Außenmaß · Nutzmaß · Kapazität)',
  errors: 'Fehler',
  warnings: 'Offene Hinweise',
  materials: 'Material',
  cut: 'Zuschnitt',
  map: 'Seitenübersicht',
  notes: 'Hinweise zur Verarbeitung',
  instructions: 'Anleitung',
};

const grainWord = (piece: ComputedPiece): string =>
  piece.grain === 'lengthwise' ? 'längs' : piece.grain === 'crosswise' ? 'quer' : '—';

/** Maßstabs-Metazeilen des Stoffplans (Druck und PDF drucken dieselben Zeilen). */
export function fabricPlanMeta(plan: FabricPlan | null | undefined): string[] {
  if (!plan || plan.pieces.length === 0) return [];
  if (!plan.valid) return ['Stoffplan ungültig — mindestens ein Teil passt auf diese Bahn nicht; keine Kaufmenge anzeigbar.'];
  const num = (v: number): string => v.toFixed(2).replace('.', ',');
  return [
    `Stoffbreite ${plan.fabricWidthMm} mm (Nutzbreite ${plan.usableWidthMm} mm) · Mindestabstand ${plan.gapMm} mm`,
    `Netto-Stoffhöhe: ${plan.usedHeightMm} mm (${num(plan.rawMeters)} m) · Kaufreserve (+${plan.wastePct} %): +${num(plan.reserveMeters)} m · Kaufempfehlung: ${num(plan.meters)} m · Ausnutzung: ${plan.utilizationPct.toFixed(1).replace('.', ',')} %`,
  ];
}

/**
 * Baut den gemeinsamen Inhalt aus der Konstruktion. Beide Renderer rufen
 * dieselbe Funktion auf; damit sind Zeilen, Spalten und Seiten identisch.
 */
export function buildExportContent(c: Construction, input: ExportInput): ExportContent {
  const titles: ExportTitles = { ...DEFAULT_TITLES, ...(input.titles ?? {}) };
  const pieces = c.pieces.filter((p) => p.kind === 'cut');
  const pageWord = input.pageWord ?? 'Seiten';

  const cutTable: ContentTable = {
    head: ['Teil', 'Anz.', 'Maße', 'Fadenlauf', 'Kacheln · Hinweis'],
    widthsMm: [...COLUMNS.cut.widthsMm],
    sizesPt: [...COLUMNS.cut.sizesPt],
    rows: pieces.map((p) => {
      const note = resolveNote(p, input.noteText);
      const tiles = `${tilePiece(p).length} ${pageWord}`;
      return [p.id, `${p.count}×`, `${p.w} × ${p.h} mm`, grainWord(p), note ? `${tiles} · ${note}` : tiles];
    }),
  };

  const mapTable: ContentTable = {
    head: ['Teil', 'Maße', 'Klebereihenfolge (Marken)'],
    widthsMm: [...COLUMNS.map.widthsMm],
    sizesPt: [...COLUMNS.map.sizesPt],
    rows: pieces.map((p) => [p.id, `${p.w} × ${p.h} mm`, tilePiece(p).map((t) => t.label).join(', ')]),
  };

  const moduleTable: ContentTable = {
    head: ['Modul', 'Auslegung', 'Außenmaß', 'Nutzmaß', 'Kapazität'],
    widthsMm: [...COLUMNS.modules.widthsMm],
    sizesPt: [...COLUMNS.modules.sizesPt],
    rows: c.modules.map((m) => [
      m.typeId,
      m.summary,
      `${m.parametric.outerWidthMm} × ${m.parametric.outerHeightMm} mm`,
      `${m.parametric.usableWidthMm} × ${m.parametric.usableHeightMm} mm`,
      `${m.parametric.capacity.current}/${m.parametric.capacity.maxAtCurrentSize}`,
    ]),
  };

  const materialTable: ContentTable = {
    head: ['Material', 'Menge', 'Sicherheit', 'Basis'],
    widthsMm: [...COLUMNS.materials.widthsMm],
    sizesPt: [...COLUMNS.materials.sizesPt],
    rows: input.materials.map((m) => [m.label, m.amount, m.certainty, m.basis]),
  };

  return {
    kicker: input.kicker,
    title: input.title,
    meta: input.meta,
    calibration: input.calibration,
    summary: summarizeFindings(input.errors.length, input.warnings.length),
    titles,
    modules: moduleTable,
    errors: input.errors,
    warnings: input.warnings,
    materials: materialTable,
    cut: cutTable,
    map: mapTable,
    notes: [...extraNoteLines(c, input.noteText), ...(input.notices ?? [])],
    instructions: input.instructions,
    tiles: allTiles(c),
    plan: c.fabricPlan && c.fabricPlan.pieces.length > 0 ? { meta: fabricPlanMeta(c.fabricPlan) } : null,
    legend: input.legend,
    footer: [input.footer],
    ...(input.instructionsOnly ? { instructionsOnly: true } : {}),
  };
}

/** Seitenplan des Drucks — die Zahl, die der Browser ausgibt. */
export function planPrint(c: Construction, input: ExportInput): PagePlan {
  return planPages(buildExportContent(c, input));
}

/** Tatsächliche Druckseitenzahl (identisch für Browser-Druck und UI-PDF). */
export function printPageCount(c: Construction, input: ExportInput): number {
  return planPrint(c, input).total;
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
  /** Überschrift der Hinweisseiten (#113). */
  readonly notesLabel?: string;
  /** Überschrift der Warnseiten (#100/#153). */
  readonly warningsLabel?: string;
  /** Überschrift der Fehlerseiten (#100). */
  readonly errorsLabel?: string;
  /** Überschrift der Modultabelle auf dem Deckblatt. */
  readonly modulesLabel?: string;
}

interface PrintLine {
  readonly label: string;
  readonly amount: string;
  readonly certainty: string;
  readonly basis: string;
}

/** Baut den Export-Input des Drucks aus den lokalisierten Strings. */
export function printInput(
  c: Construction,
  projectName: string,
  s: PrintStrings,
  materials: readonly PrintLine[],
  instructions: readonly { readonly index: number; readonly phase: string; readonly text: string }[],
  openWarnings: readonly string[],
  options: { readonly instructionsOnly?: boolean; readonly errors?: readonly string[] } = {},
): ExportInput {
  const cut = c.pieces.filter((p) => p.kind === 'cut');
  const seam = c.pieces[0] ? Math.round((c.pieces[0].w - c.pieces[0].netW) / 2) : 0;
  return {
    title: projectName,
    kicker: s.projectLabel,
    calibration: { label: s.calibrationLabel, hint: s.calibrationHint },
    meta: [
      { label: s.sizeOpen, value: `${c.book.w} × ${c.book.h} mm` },
      { label: s.sizeFlap, value: `${c.flap.w} × ${c.flap.h} mm` },
      { label: s.count, value: `${cut.length} ${s.piece}` },
      { label: s.seamAllowance, value: `${seam} mm` },
    ],
    materials,
    instructions,
    warnings: openWarnings,
    errors: options.errors ?? [],
    footer: s.footer,
    titles: {
      ...(s.modulesLabel ? { modules: s.modulesLabel } : {}),
      ...(s.materialLabel ? { materials: s.materialLabel } : {}),
      ...(s.cutLabel ? { cut: s.cutLabel } : {}),
      ...(s.pageMapLabel ? { map: s.pageMapLabel } : {}),
      ...(s.instructionsLabel ? { instructions: s.instructionsLabel } : {}),
      ...(s.warningsLabel ? { warnings: s.warningsLabel } : {}),
      ...(s.errorsLabel ? { errors: s.errorsLabel } : {}),
      ...(s.notesLabel ? { notes: s.notesLabel } : {}),
    },
    ...(s.noteText ? { noteText: s.noteText } : {}),
    legend: s.legend,
    ...(options.instructionsOnly ? { instructionsOnly: true } : {}),
  };
}

const esc = (value: string): string => escapeHtml(value);

/** Zelleninhalt: Volltext; der Browser bricht innerhalb der geplanten Zeilenhöhe um. */
const cellHtml = (cell: PlanCell): string => esc(cell.text);

function tableHtml(table: PlanTable, noteCol = false): string {
  const cols = table.widthsMm
    .map((w) => `<col style="width:${w.toFixed(2)}mm">`)
    .join('');
  const head = table.head.map((h) => `<th>${esc(h)}</th>`).join('');
  const rows = table.rows
    .map((row) => {
      const cells = row.cells
        .map(
          (cell) =>
            `<td style="font-size:${cell.sizePt}pt;line-height:${(cell.sizePt * 1.32).toFixed(2)}pt">${cellHtml(cell)}</td>`,
        )
        .join('');
      return `<tr style="height:${row.heightMm.toFixed(2)}mm">${cells}</tr>`;
    })
    .join('');
  return `<table class="cutlist${noteCol ? ' has-note' : ''}" style="table-layout:fixed"><colgroup>${cols}</colgroup><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

function bulletsHtml(bullets: readonly PlanBullet[]): string {
  const items = bullets
    .map(
      (b) =>
        `<li class="${b.tone === 'error' ? 'error' : ''}" style="min-height:${b.heightMm.toFixed(2)}mm">${esc(b.text)}</li>`,
    )
    .join('');
  return `<ul class="warning-list">${items}</ul>`;
}

function stepsHtml(steps: readonly PlanStep[]): string {
  const items = steps
    .map(
      (s) =>
        `<li style="min-height:${s.heightMm.toFixed(2)}mm"><b class="idx">${s.index}.</b> ${esc(s.text)}</li>`,
    )
    .join('');
  return `<ol class="steps">${items}</ol>`;
}

function planBoxHtml(c: Construction, diagramLines: readonly string[]): string {
  const plan = c.fabricPlan;
  const svg =
    plan && plan.pieces.length > 0
      ? renderFabricPlanSvgMarkup(plan, (pl) => c.pieces[pl.sourcePieceIndex]?.id ?? pl.pieceId)
      : '';
  return `<div class="plan-box" style="height:46mm">
      ${svg}
      <div class="plan-meta">${diagramLines.map((l) => esc(l)).join('<br>')}</div>
    </div>`;
}

function tileHtml(c: Construction, page: PlanPage, footerHtml: string): string {
  const payload = page.tile!;
  const piece = c.pieces.find((p) => p.id === payload.pieceId)!;
  const tile = payload.tile;
  const G = PAGE.A4.glue;
  const hasLeftGutter = tile.col > 0;
  const hasTopGutter = tile.row > 0;
  const win = {
    x: tile.srcRect.x - (hasLeftGutter ? G : 0),
    y: tile.srcRect.y - (hasTopGutter ? G : 0),
    w: tile.srcRect.w + (hasLeftGutter ? G : 0),
    h: tile.srcRect.h + (hasTopGutter ? G : 0),
  };
  const m = pieceVisualMarkings(piece);
  const mark = (d: string, cls: string, extra = ''): string => (d ? `<path d="${d}" class="${cls}" ${extra}/>` : '');
  return `<section class="page tile">
    <div class="tilehead"><b>${esc(piece.id)} (${piece.count}×)</b><span>${esc(tile.label)} · ${tile.cols}×${tile.rows} · ${piece.w} × ${piece.h} mm</span></div>
    <div class="tilebody">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="${win.x} ${win.y} ${win.w} ${win.h}" preserveAspectRatio="none" style="width:${win.w}mm;height:${win.h}mm">
        ${mark(m.cutPath, 'cut', STYLE.cut)}
        ${mark(m.sewPath, 'sew', STYLE.sew)}
        ${mark(m.foldPath, 'fold', STYLE.fold)}
        ${m.spinePaths.map((d) => mark(d, 'fold', STYLE.fold)).join('')}
        ${m.crossPaths.map((d) => mark(d, 'fold', STYLE.fold)).join('')}
        ${m.zipPaths.map((d) => mark(d, 'zip', `${STYLE.mark} stroke-dasharray="1.5 1.5"`)).join('')}
        ${mark(m.grainPath, 'grain', STYLE.grain)}
        ${m.placements
          .map(
            (pl) =>
              `<rect x="${pl.rect.x}" y="${pl.rect.y}" width="${pl.rect.w}" height="${pl.rect.h}" class="mark" ${STYLE.mark} stroke-dasharray="2 2"/>` +
              `<text x="${pl.rect.x + pl.rect.w / 2}" y="${pl.rect.y + pl.rect.h / 2 + 1.2}" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="3.2" fill="#555">${esc(pl.label)}</text>`,
          )
          .join('')}
      </svg>
    </div>
    <div class="tilefoot">
      <span>kleben: ${tile.row > 0 ? `↑ ${String.fromCharCode(65 + tile.col)}${tile.row}` : ''} ${tile.row < tile.rows - 1 ? `↓ ${String.fromCharCode(65 + tile.col)}${tile.row + 2}` : ''}</span>
      <span>${tile.col > 0 ? `← ${String.fromCharCode(64 + tile.col)}${tile.row + 1}` : ''} ${tile.col < tile.cols - 1 ? `→ ${String.fromCharCode(66 + tile.col)}${tile.row + 1}` : ''}</span>
    </div>
    ${footerHtml}
  </section>`;
}

/** Rendert den geplanten Druck. Der Renderer entscheidet nichts mehr über Seiten. */
export function renderPrintHtml(
  c: Construction,
  plan: PagePlan,
  content: ExportContent,
  s: PrintStrings,
  instructionsOnly = false,
): string {
  const total = plan.total;
  const footerOf = (index: number): string =>
    `<div class="footer">${esc(s.footer)}${s.footer ? ' · ' : ''}Seite ${index + 1} / ${total}</div>`;

  const pages = plan.pages.map((page, index) => {
    const footer = footerOf(index);
    if (page.kind === 'tile') return tileHtml(c, page, footer);

    const heading =
      page.kind === 'cover' && page.cover
        ? `<div class="kicker">${esc(page.cover.kicker)}</div>
           <h1>${page.cover.titleLines.map((l) => esc(l)).join('<br>')}</h1>
           <div class="meta">${page.cover.meta
             .map((m) => `<div><span>${esc(m.label)}</span><b>${esc(m.value)}</b></div>`)
             .join('')}</div>
           <div class="calibrate"><div class="cal-box"></div><div><b>${esc(
             page.cover.calibration.label,
           )}</b><p>${page.cover.calibration.hintLines.map((l) => esc(l)).join('<br>')}</p></div></div>
           <div class="summary ${page.cover.summary.tone}">${esc(page.cover.summary.text)}</div>`
        : `${index === 0 && instructionsOnly ? `<div class="kicker">${esc(content.kicker)}</div>` : ''}
           <h2>${esc(page.title)}${page.continued ? ` · ${page.ordinal}` : ''}</h2>`;

    const diagram = page.diagram ? planBoxHtml(c, page.diagram.metaLines) : '';
    const table =
      page.table && page.table.rows.length + page.table.head.length > 0 && (page.table.rows.length > 0 || page.cover)
        ? tableHtml(page.table, page.table.head.length === 5)
        : '';
    const body =
      page.bullets !== undefined
        ? bulletsHtml(page.bullets)
        : page.steps !== undefined
          ? stepsHtml(page.steps)
          : `${diagram}${table}`;
    const hint =
      page.kind === 'cut' && page.ordinal === 1 ? `<p class="hint">${esc(s.legend)}</p>` : '';
    const intro = page.kind === 'warnings' && page.ordinal === 1 ? `<p class="warn-intro">${esc(s.warning)}</p>` : '';

    const cls = `page ${pageClass(page.kind)}`;
    return `<section class="${cls}">
    ${heading}
    ${intro}
    ${body}
    ${hint}
    ${footer}
  </section>`;
  });

  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${esc(s.title)}</title>
<style>
  @page { size: A4; margin: ${PAGE.A4.margin}mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; color: #111; font-family: Helvetica, Arial, "Liberation Sans", sans-serif; }
  /* Höhe fest, kein overflow:hidden (#99): Was geplant ist, passt; was nicht
     passt, wird sichtbar und erzeugt eine Zusatzseite statt still zu verschwinden. */
  .page { position: relative; width: ${PAGE.A4.w - 2 * PAGE.A4.margin}mm; height: ${PAGE.A4.h - 2 * PAGE.A4.margin}mm; padding: 0; margin: 0; page-break-after: always; break-after: page; page-break-inside: avoid; }
  .page:last-child { page-break-after: auto; }
  h1 { font-size: 20pt; line-height: 1.32; margin: 0 0 2mm; letter-spacing: -0.02em; }
  h2 { font-size: 13pt; line-height: 11mm; height: 11mm; margin: 0; letter-spacing: -0.01em; }
  .kicker { font-size: 8pt; text-transform: uppercase; letter-spacing: .12em; color: #777; height: 5mm; margin: 0; }
  .meta { display: flex; gap: 5mm; height: 16mm; margin: 0 0 0; }
  .meta div { display: flex; flex-direction: column; font-size: 9pt; }
  .meta span { color: #777; font-size: 7.5pt; text-transform: uppercase; letter-spacing: .08em; }
  .meta b { font-size: 12pt; }
  .calibrate { display: flex; align-items: center; gap: 8mm; border: .3mm solid #111; padding: 2mm; height: 54mm; margin: 0; }
  .cal-box { width: 50mm; height: 50mm; border: .3mm solid #111; flex: none; }
  .calibrate p { font-size: 7.5pt; color: #444; margin: 1mm 0 0; }
  .summary { font-size: 9pt; height: 8mm; margin: 0; }
  .summary.error { color: #8c1b14; font-weight: 600; }
  .warn-intro { font-size: 8.5pt; color: #555; margin: 0 0 3mm; }
  .warning-list { margin: 0; padding-left: 6mm; font-size: 8.5pt; line-height: 1.32; }
  .warning-list li { margin: 0 0 1.4mm; overflow-wrap: anywhere; }
  .warning-list li.error { color: #8c1b14; }
  table { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
  th { text-align: left; border-bottom: .3mm solid #111; padding: 1mm 1.2mm; height: 6mm; font-size: 7.5pt; text-transform: uppercase; letter-spacing: .06em; }
  td { border-bottom: .15mm solid #ddd; padding: 0.7mm 1.2mm; vertical-align: top; overflow-wrap: anywhere; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .plan-box { border: .2mm solid #ccc; padding: 2mm; margin: 0 0 3mm; background: #fff; overflow: visible; }
  .plan-box svg { width: 100%; height: 33mm; display: block; }
  .plan-meta { font-size: 7.5pt; color: #333; margin-top: 1mm; border-top: .15mm solid #e5e5e5; padding-top: 1mm; }
  .hint { font-size: 8pt; color: #555; margin: 3mm 0 0; }
  .tilehead { display: flex; justify-content: space-between; font-size: 8pt; height: 5mm; margin-bottom: 3mm; }
  .tilebody { border: .2mm dashed #bbb; height: 258mm; overflow: hidden; }
  .tilefoot { display: flex; justify-content: space-between; font-size: 7pt; color: #666; margin-top: 2mm; }
  .footer { position: absolute; bottom: 0; left: 0; right: 0; font-size: 7pt; color: #888; border-top: .15mm solid #ddd; padding-top: 1.5mm; }
  .steps { font-size: 8.5pt; padding-left: 6mm; margin: 0; }
  .steps li { margin: 0 0 2.2mm; line-height: 1.32; }
  .steps li .idx { display: inline-block; min-width: 6mm; }
</style></head><body>${pages.join('\n')}</body></html>`;
}

function pageClass(kind: PageKind): string {
  switch (kind) {
    case 'cover':
      return 'cover';
    case 'warnings':
      return 'warning-page';
    case 'errors':
      return 'error-page';
    case 'notes':
      return 'note-page';
    case 'tile':
      return 'tile';
    default:
      return kind;
  }
}

export function buildPrintHtml(
  c: Construction,
  projectName: string,
  s: PrintStrings,
  materials: readonly PrintLine[],
  instructions: readonly { readonly index: number; readonly phase: string; readonly text: string }[],
  openWarnings: readonly string[],
  options: { readonly instructionsOnly?: boolean; readonly errors?: readonly string[] } = {},
): string {
  const input = printInput(c, projectName, s, materials, instructions, openWarnings, options);
  const content = buildExportContent(c, input);
  return renderPrintHtml(c, planPages(content), content, s, options.instructionsOnly === true);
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
