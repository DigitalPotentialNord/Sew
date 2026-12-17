/**
 * PDF-Export ohne Server und ohne Browser-Druckdialog.
 *
 * pdf-lib zeichnet die Seiten vektoriell: Rechtecke, Linien, Text in Punkten.
 * Maßstab: 1 mm = 72/25,4 pt — dadurch ist der Ausdruck maßhaltig, wenn der
 * Drucker auf »tatsächliche Größe« steht. Das Kalibrierquadrat auf Seite 1
 * prüft das, wie beim HTML-Druck.
 *
 * Bewusst KEIN SVG-Import: pdf-lib kann kein SVG einbetten. Was hier steht,
 * sind echte PDF-Zeichenbefehle aus derselben Konstruktion (drawTile).
 *
 * Seit #99 teilt sich das PDF die Seitenplanung mit dem HTML-Druck
 * (`page-plan.ts`): derselbe Inhalt, dieselben Umbrüche, dieselbe Seitenzahl.
 * Dieser Renderer entscheidet nichts mehr über Seiten — er zeichnet nur noch
 * den Plan und schreibt die echte Seitenzahl in die Fußzeile.
 */
import { PDFDocument, PageSizes, rgb } from 'pdf-lib';
import { buildExportContent, type ExportInput } from './export';
import { PAGE } from './paper';
import { buildFabricPlanVisualModel, type FabricPlan, type PlacedFabricPiece } from './nesting';
import type { Tile } from './tiling';
import { planPages, type PlanPage, type PlanTable } from './page-plan';
import { droppedNotice, mergeDropped, sanitizePdfText, safe, type DroppedChar } from './pdf-text';
import { lineHeightPt, ptToMm } from './text-measure';
import type { ComputedPiece, Construction } from './construction';
import type { ExportContent, ExportTitles } from './export-content';

export { safe } from './pdf-text';
export { wrapText } from './text-measure';

const PT = 72 / 25.4; // Punkte je Millimeter
const mm = (v: number): number => v * PT;

const INK = rgb(0.07, 0.07, 0.07);
const GREY = rgb(0.45, 0.45, 0.45);
const LIGHT = rgb(0.8, 0.8, 0.8);
const ERROR_INK = rgb(0.55, 0.1, 0.06);

export interface PdfStrings {
  readonly title: string;
  readonly subtitle: string;
  readonly calibration: string;
  readonly calibrationHint: string;
  /**
   * Materialzeilen mit Basis (#96) — identische Felder wie der HTML-Druck,
   * damit beide Ausgaben nicht unterschiedlich umbrechen (#99).
   */
  readonly materials: readonly { readonly label: string; readonly amount: string; readonly certainty: string; readonly basis?: string }[];
  readonly instructions: readonly { readonly index: number; readonly phase: string; readonly text: string }[];
  readonly footer: string;
  /** Zählwort für „{n} Teil(e)“ auf dem Deckblatt — Pluralwahl trifft der Aufrufer. */
  readonly piece: string;
  /**
   * Sichtbare (nicht quittierte) Warnungen als vollständig gerenderte Zeilen —
   * das PDF druckt exakt, was es zählt (#100/#153).
   */
  readonly warnings?: readonly string[];
  /** Fehlerzeilen (nie quittierbar) — ebenfalls Zahl UND Liste (#100). */
  readonly errors?: readonly string[];
  /** #113: löst den `noteKey` eines Teils in Text auf. */
  readonly noteText?: (noteKey: string) => string;
  readonly titles?: Partial<ExportTitles>;
  readonly legend?: string;
  /** Deckblatt-Kennzahlen; ohne Angabe werden sie aus der Konstruktion gebildet. */
  readonly meta?: readonly { readonly label: string; readonly value: string }[];
  /** Beschriftung der Seitenzahl in der Fußzeile. */
  readonly pageLabel?: string;
}

/** Ein Blatt Papier im PDF-Koordinatensystem (Ursprung unten links). */
interface Sheet {
  readonly page: ReturnType<PDFDocument['addPage']>;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

function newPage(doc: PDFDocument): Sheet {
  const [w, h] = PageSizes.A4;
  const page = doc.addPage([w, h]);
  const margin = mm(PAGE.A4.margin);
  return {
    page,
    left: margin,
    right: w - margin,
    top: h - margin,
    bottom: margin,
    width: w - 2 * margin,
    height: h - 2 * margin,
  };
}

/**
 * Zeichnet Text und merkt sich, welche Zeichen die WinAnsi-Schrift nicht
 * darstellen kann (#97): Der Deckblatt-Hinweis nennt die Zahl, statt Zeichen
 * still zu verschlucken.
 */
class TextPen {
  readonly dropped: (readonly DroppedChar[])[] = [];

  constructor(private readonly sheet: Sheet) {}

  private prepare(text: string): string {
    const result = sanitizePdfText(text);
    if (result.dropped.length > 0) this.dropped.push(result.dropped);
    return result.text;
  }

  draw(text: string, opts: { x: number; y: number; size: number; color: typeof INK; maxWidth?: number; lineHeight?: number }): void {
    this.sheet.page.drawText(this.prepare(text), opts);
  }

  lines(lines: readonly string[], opts: { x: number; y: number; size: number; color: typeof INK; step: number }): void {
    lines.forEach((line, i) => this.draw(line, { x: opts.x, y: opts.y - i * opts.step, size: opts.size, color: opts.color }));
  }
}

function footer(sheet: Sheet, text: string, pageNo: number, total: number): void {
  sheet.page.drawLine({
    start: { x: sheet.left, y: sheet.bottom + mm(6) },
    end: { x: sheet.right, y: sheet.bottom + mm(6) },
    thickness: 0.4,
    color: LIGHT,
  });
  const label = `${text}${text ? ' · ' : ''}Seite ${pageNo} / ${total}`;
  new TextPen(sheet).draw(label, { x: sheet.left, y: sheet.bottom + mm(2.5), size: 6, color: GREY });
}

export interface PdfProjectedPiece {
  readonly instanceKey: string;
  readonly pieceId: string;
  readonly rotationDeg: number;
  readonly sourceRectMm: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  readonly pdfRectPt: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  readonly pdfNetRectPt: { readonly x: number; readonly y: number; readonly width: number; readonly height: number } | null;
  readonly labelText: string;
}

export interface PdfProjectedPlan {
  readonly scale: number;
  readonly framePt: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  readonly usableLeftPt: number;
  readonly usableRightPt: number;
  readonly pieces: readonly PdfProjectedPiece[];
}

/**
 * Projiziert das zentrale `FabricPlanVisualModel` maßstabsgetreu (isotrope Skalierung)
 * in einen PDF-Zeichenbereich. Vorschau und PDF nutzen identische Ausgangsgeometrie.
 */
export function projectFabricPlanToPdf(
  plan: FabricPlan,
  resolvePieceName: (placed: PlacedFabricPiece) => string,
  originLeftPt: number,
  originTopPt: number,
  maxWidthPt: number,
  maxHeightPt: number,
): PdfProjectedPlan {
  const visual = buildFabricPlanVisualModel(plan, resolvePieceName);
  const totalWidthMm = Math.max(
    visual.canvasWidthMm,
    ...visual.pieces.map((vp) => vp.cutRect.x + vp.cutRect.w),
  );
  const rawW = mm(Math.max(1, totalWidthMm));
  const rawH = mm(Math.max(1, visual.canvasHeightMm));
  const scale = Math.min(maxWidthPt / rawW, maxHeightPt / rawH);

  const frameW = mm(visual.canvasWidthMm) * scale;
  const frameH = rawH * scale;
  const frameBottom = originTopPt - frameH;

  const pieces: PdfProjectedPiece[] = visual.pieces.map((vp) => {
    const r = vp.cutRect;
    const px = originLeftPt + mm(r.x) * scale;
    const py = originTopPt - mm(r.y + r.h) * scale;
    const pw = mm(r.w) * scale;
    const ph = mm(r.h) * scale;
    const net = vp.worldNetRect
      ? {
          x: originLeftPt + mm(vp.worldNetRect.x) * scale,
          y: originTopPt - mm(vp.worldNetRect.y + vp.worldNetRect.h) * scale,
          width: mm(vp.worldNetRect.w) * scale,
          height: mm(vp.worldNetRect.h) * scale,
        }
      : null;
    return {
      instanceKey: vp.placed.instanceKey,
      pieceId: vp.placed.pieceId,
      rotationDeg: vp.placed.rotationDeg,
      sourceRectMm: { x: r.x, y: r.y, w: r.w, h: r.h },
      pdfRectPt: { x: px, y: py, width: pw, height: ph },
      pdfNetRectPt: net,
      labelText: vp.label.primaryText,
    };
  });

  return {
    scale,
    framePt: { x: originLeftPt, y: frameBottom, width: frameW, height: frameH },
    usableLeftPt: originLeftPt + mm(plan.xMinMm) * scale,
    usableRightPt: originLeftPt + mm(plan.xMaxMm) * scale,
    pieces,
  };
}


// ─── Zeichnen des Seitenplans (#99) ─────────────────────────────────────────
const HEAD_MM = 6;
const CELL_PAD_MM = 1.2;

/** Zeichnet einen Zeilenblock (Baseline der ersten Zeile unterhalb von `top`). */
function drawLines(
  pen: TextPen,
  lines: readonly string[],
  opts: { x: number; top: number; size: number; color: typeof INK; stepMm: number },
): void {
  lines.forEach((line, i) => {
    pen.draw(line, {
      x: opts.x,
      y: opts.top - mm(i * opts.stepMm) - opts.size * 0.78,
      size: opts.size,
      color: opts.color,
    });
  });
}

function drawTable(sheet: Sheet, pen: TextPen, table: PlanTable, top: number): number {
  let x = sheet.left;
  table.head.forEach((label, i) => {
    const width = table.widthsMm[i] ?? 0;
    pen.draw(label.toUpperCase(), { x: x + mm(CELL_PAD_MM), y: top - HEAD_MM * PT + 2, size: 7, color: GREY });
    x += mm(width);
  });
  sheet.page.drawLine({
    start: { x: sheet.left, y: top - mm(HEAD_MM) },
    end: { x: sheet.right, y: top - mm(HEAD_MM) },
    thickness: 0.5,
    color: INK,
  });
  let y = top - mm(HEAD_MM);
  for (const row of table.rows) {
    let cx = sheet.left;
    row.cells.forEach((cell, i) => {
      const step = ptToMm(lineHeightPt(cell.sizePt));
      drawLines(pen, cell.lines, {
        x: cx + mm(CELL_PAD_MM),
        top: y - mm(0.7),
        size: cell.sizePt,
        color: cell.tone === 'grey' ? GREY : cell.tone === 'error' ? ERROR_INK : INK,
        stepMm: step,
      });
      cx += mm(table.widthsMm[i] ?? 0);
    });
    y -= mm(row.heightMm);
    sheet.page.drawLine({
      start: { x: sheet.left, y },
      end: { x: sheet.right, y },
      thickness: 0.25,
      color: LIGHT,
    });
  }
  return y;
}

function drawBullets(sheet: Sheet, pen: TextPen, page: PlanPage, top: number): number {
  let y = top;
  for (const bullet of page.bullets ?? []) {
    const step = ptToMm(lineHeightPt(8.5));
    pen.draw('•', { x: sheet.left + mm(1), y: y - 8.5 * 0.78, size: 8.5, color: bullet.tone === 'error' ? ERROR_INK : GREY });
    drawLines(pen, bullet.lines, {
      x: sheet.left + mm(5),
      top: y,
      size: 8.5,
      color: bullet.tone === 'error' ? ERROR_INK : INK,
      stepMm: step,
    });
    y -= mm(bullet.heightMm);
  }
  return y;
}

function drawSteps(sheet: Sheet, pen: TextPen, page: PlanPage, top: number): number {
  let y = top;
  for (const step of page.steps ?? []) {
    const stepLine = ptToMm(lineHeightPt(8.5));
    pen.draw(`${step.index}.`, { x: sheet.left, y: y - 8.5 * 0.78, size: 8.5, color: GREY });
    drawLines(pen, step.lines, { x: sheet.left + mm(7), top: y, size: 8.5, color: INK, stepMm: stepLine });
    y -= mm(step.heightMm);
  }
  return y;
}

function drawDiagram(sheet: Sheet, pen: TextPen, c: Construction, page: PlanPage, top: number): number {
  const diagram = page.diagram!;
  const boxTop = top;
  const boxHeight = 46;
  const metaTop = boxTop - mm(38);
  if (c.fabricPlan && c.fabricPlan.pieces.length > 0) {
    projectFabricPlanToPdf(
      c.fabricPlan,
      (pl) => c.pieces[pl.sourcePieceIndex]?.id ?? pl.pieceId,
      sheet.left,
      boxTop,
      sheet.width,
      mm(34),
    );
    sheet.page.drawRectangle({
      x: sheet.left,
      y: boxTop - mm(boxHeight),
      width: sheet.width,
      height: mm(boxHeight),
      borderColor: LIGHT,
      borderWidth: 0.4,
    });
  }
  drawLines(pen, diagram.metaLines, { x: sheet.left + mm(1.5), top: metaTop, size: 7.5, color: GREY, stepMm: ptToMm(lineHeightPt(7.5)) });
  return boxTop - mm(boxHeight);
}

function drawCoverHead(sheet: Sheet, pen: TextPen, page: PlanPage): number {
  const cover = page.cover!;
  let y = sheet.top;
  pen.draw(cover.kicker.toUpperCase(), { x: sheet.left, y: y - 2, size: 7, color: GREY });
  y -= mm(5);
  drawLines(pen, cover.titleLines, { x: sheet.left, top: y, size: cover.titleSizePt, color: INK, stepMm: ptToMm(lineHeightPt(cover.titleSizePt)) });
  y -= mm(cover.titleHeightMm);
  if (cover.meta.length > 0) {
    const colWidth = sheet.width / Math.max(1, cover.meta.length);
    cover.meta.forEach((item, i) => {
      pen.draw(item.label.toUpperCase(), { x: sheet.left + i * colWidth, y: y - 6, size: 6.5, color: GREY });
      pen.draw(item.value, { x: sheet.left + i * colWidth, y: y - mm(5), size: 10, color: INK });
    });
    y -= mm(cover.metaHeightMm);
  }
  // Kalibrierquadrat
  sheet.page.drawRectangle({ x: sheet.left, y: y - mm(50), width: mm(50), height: mm(50), borderColor: INK, borderWidth: 0.6 });
  pen.draw(cover.calibration.label, { x: sheet.left + mm(54), y: y - mm(4), size: 9, color: INK });
  drawLines(pen, cover.calibration.hintLines, {
    x: sheet.left + mm(54),
    top: y - mm(6.5),
    size: 7.5,
    color: GREY,
    stepMm: ptToMm(lineHeightPt(7.5)),
  });
  y -= mm(cover.calibration.heightMm);
  pen.draw(cover.summary.text, {
    x: sheet.left,
    y: y - mm(5.5),
    size: 9,
    color: cover.summary.tone === 'error' ? ERROR_INK : INK,
  });
  y -= mm(cover.summaryHeightMm);
  return y;
}

function drawPage(
  sheet: Sheet,
  pen: TextPen,
  page: PlanPage,
  content: ExportContent,
  c: Construction,
  instructionsOnly: boolean,
  index: number,
): void {
  let y = sheet.top;
  if (page.cover) {
    y = drawCoverHead(sheet, pen, page);
    if (page.table && page.table.rows.length > 0) return void drawTable(sheet, pen, page.table, y);
    return;
  }
  if (index === 0 && instructionsOnly) {
    pen.draw(content.kicker.toUpperCase(), { x: sheet.left, y: y - 2, size: 7, color: GREY });
  }
  const title = `${page.title}${page.continued ? ` · ${page.ordinal}` : ''}`;
  pen.draw(title, { x: sheet.left, y: y - mm(5), size: 13, color: INK });
  y -= mm(11);
  if (page.diagram) y = drawDiagram(sheet, pen, c, page, y);
  if (page.table) y = drawTable(sheet, pen, page.table, y);
  if (page.bullets) y = drawBullets(sheet, pen, page, y);
  if (page.steps) y = drawSteps(sheet, pen, page, y);
  if (page.kind === 'cut' && page.ordinal === 1 && content.legend) {
    pen.draw(content.legend, { x: sheet.left, y: y - mm(5), size: 7.5, color: GREY });
  }
}

/** Sammelt alle Textfelder des Inhalts (für die Zeichenprüfung vor dem Zeichnen). */
function contentStrings(content: ExportContent): string[] {
  const out: string[] = [content.kicker, content.title, content.calibration.label, content.calibration.hint, content.summary.text, content.legend];
  out.push(...content.meta.flatMap((m) => [m.label, m.value]));
  out.push(...content.errors, ...content.warnings, ...content.notes);
  out.push(...content.instructions.flatMap((i) => [i.phase, i.text]));
  out.push(...content.footer);
  out.push(...Object.values(content.titles));
  for (const table of [content.modules, content.materials, content.cut, content.map]) {
    out.push(...table.head, ...table.rows.flat());
  }
  return out.filter(Boolean);
}

/** Zeichen, die der WinAnsi-Font nicht zeichnen kann (#97) — vor dem Zeichnen ermittelt. */
function unsupportedInContent(content: ExportContent): DroppedChar[] {
  const dropped = contentStrings(content).map((text) => sanitizePdfText(text).dropped);
  return mergeDropped(dropped);
}

function pdfInput(c: Construction, s: PdfStrings): ExportInput {
  const cut = c.pieces.filter((p) => p.kind === 'cut');
  const seam = c.pieces[0] ? Math.round((c.pieces[0].w - c.pieces[0].netW) / 2) : 0;
  return {
    title: s.title,
    kicker: String(s.subtitle ?? ''),
    calibration: { label: String(s.calibration ?? ''), hint: String(s.calibrationHint ?? '') },
    meta:
      s.meta && s.meta.length > 0
        ? s.meta.map((item) => ({ label: item.label, value: item.value }))
        : [
            { label: 'Aufgeschlagen', value: `${c.book.w} × ${c.book.h} mm` },
            { label: 'Innenfläche', value: `${c.flap.w} × ${c.flap.h} mm` },
            { label: 'Teile', value: `${cut.length}` },
            { label: 'Nahtzugabe', value: `${seam} mm` },
          ],
    materials: s.materials.map((m) => ({ label: m.label, amount: m.amount, certainty: m.certainty, basis: m.basis ?? '' })),
    instructions: s.instructions.map((i) => ({ index: i.index, phase: String(i.phase ?? ''), text: String(i.text ?? '') })),
    warnings: s.warnings ?? [],
    // #100: Fehler nie nur zählen. Liefert der Aufrufer keine Zeilen, wird
    // wenigstens Regel und Modul genannt — nie eine Zahl ohne Belegzeile.
    errors:
      s.errors ??
      c.findings
        .filter((f) => f.severity === 'error')
        .map((f) => `[Fehler] ${f.ruleId}${f.subject.kind === 'module' ? ` · ${f.subject.id}` : ''}`),
    footer: s.footer,
    ...(s.titles ? { titles: s.titles } : {}),
    ...(s.noteText ? { noteText: s.noteText } : {}),
    legend: s.legend ?? 'Schnittlinie durchgezogen · Nählinie gestrichelt · Bund/Falz strichpunktiert · Modul-Aufnähfelder punktiert · Fadenlauf mit Pfeil.',
  };
}

export interface BuiltPdf {
  readonly bytes: Uint8Array;
  /** Tatsächliche Seitenzahl des erzeugten Dokuments (doc.getPageCount()). */
  readonly pages: number;
}

export async function buildPdf(c: Construction, s: PdfStrings): Promise<BuiltPdf> {
  const doc = await PDFDocument.create();
  doc.setTitle(safe(s.title));
  doc.setCreator('Organizer Studio');
  doc.setProducer('Organizer Studio');
  // Determinismus-Vertrag (#98): pdf-lib setzt bei `save()` ModDate = jetzt
  // (updateInfoDict überschreibt ModificationDate unbedingt). Ohne Fix wären
  // zwei Exporte desselben Projekts niemals bytegleich. Wir pinnen beide
  // Daten auf ein festes Datum — die Dateiidentität hängt dann nur am Inhalt.
  const FIXED_DATE = new Date(Date.UTC(2026, 0, 1, 0, 0, 0));
  doc.setCreationDate(FIXED_DATE);
  doc.setModificationDate(FIXED_DATE);

  const baseInput = pdfInput(c, s);
  let content = buildExportContent(c, baseInput);

  // #97: Zeichen, die WinAnsi nicht kennt, werden nicht still verschluckt —
  // sie erzeugen eine druckbare Notiz im PDF (und damit auch eine Seite im Plan).
  const unsupported = unsupportedInContent(content);
  if (unsupported.length > 0) {
    content = buildExportContent(c, { ...baseInput, notices: [droppedNotice(unsupported)] });
  }

  const plan = planPages(content);
  const instructionsOnly = content.instructionsOnly === true;
  plan.pages.forEach((page, index) => {
    if (page.kind === 'tile') {
      const sheet = newPage(doc);
      const piece = c.pieces.find((p) => p.id === page.tile!.pieceId)!;
      drawTile(sheet, piece, page.tile!.tile, index + 1, plan.total, s.footer);
      return;
    }
    const sheet = newPage(doc);
    const pen = new TextPen(sheet);
    drawPage(sheet, pen, page, content, c, instructionsOnly, index);
    footer(sheet, s.footer, index + 1, plan.total);
  });

  return { bytes: await doc.save(), pages: doc.getPageCount() };
}

/** Schneidet ein beliebiges Liniensegment auf ein Kachelfenster zu (Liang–Barsky). */
export function clipSegment(
  a: readonly [number, number],
  b: readonly [number, number],
  win: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
): [[number, number], [number, number]] | null {
  const [x0, y0] = a;
  const [x1, y1] = b;
  const dx = x1 - x0;
  const dy = y1 - y0;
  let t0 = 0;
  let t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [x0 - win.x, win.x + win.w - x0, y0 - win.y, win.y + win.h - y0];
  for (let i = 0; i < 4; i++) {
    if (p[i]! === 0) {
      if (q[i]! < 0) return null;
    } else {
      const r = q[i]! / p[i]!;
      if (p[i]! < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }
  return [
    [x0 + t0 * dx, y0 + t0 * dy],
    [x0 + t1 * dx, y0 + t1 * dy],
  ];
}

/**
 * Eine Kachel eines Schnittteils.
 *
 * Bewusst ohne PDF-Clipping: jeder Strich wird auf das Kachelfenster
 * zugeschnitten, bevor er gezeichnet wird. Das ist nachrechenbar (clipSegment)
 * und verhält sich in jedem PDF-Betrachter gleich — Clipping-Pfade tun das
 * erfahrungsgemäß nicht.
 */
function drawTile(p: Sheet, piece: ComputedPiece, tile: Tile, pageNo: number, totalPages: number, footerText: string): void {
  const G = PAGE.A4.glue; // Klebekante in mm
  const hasLeftGutter = tile.col > 0;
  const hasTopGutter = tile.row > 0;
  // Klebekante ist Teil des Drucks: der Streifen links (bzw. oben) zeigt das
  // Stück der Nachbarseite noch einmal, damit man exakt übereinanderkleben kann.
  const gutterLeft = hasLeftGutter ? G : 0;
  const gutterTop = hasTopGutter ? G : 0;

  const headY = p.top - mm(2);
  p.page.drawText(safe(piece.id), { x: p.left, y: headY, size: 8, color: INK });
  p.page.drawText(
    safe(`Kachel ${tile.label} · ${tile.col + 1}/${tile.cols} · ${tile.row + 1}/${tile.rows} · ${piece.count}× · ${piece.w} × ${piece.h} mm`),
    { x: p.left + mm(50), y: headY, size: 7, color: GREY },
  );
  // Kachelmarke klar im Kopf rechts, verdeckt keine Schnittlinie
  p.page.drawText(safe(tile.label), { x: p.right - mm(10), y: headY - mm(0.5), size: 11, color: GREY });

  // Fenster im Teil-Koordinatensystem, um die Klebekanten links/oben erweitert
  const win = {
    x: tile.srcRect.x - gutterLeft,
    y: tile.srcRect.y - gutterTop,
    w: tile.srcRect.w + gutterLeft,
    h: tile.srcRect.h + gutterTop,
  };
  const contentTop = headY - mm(5);
  const X = (px: number): number => p.left + mm(px - win.x);
  const Y = (py: number): number => contentTop - mm(py - win.y);

  const stroke = (
    a: readonly [number, number],
    b: readonly [number, number],
    opts: { color: typeof INK; width: number; dash?: number[] },
  ): void => {
    const seg = clipSegment(a, b, win);
    if (!seg) return;
    p.page.drawLine({
      start: { x: X(seg[0][0]), y: Y(seg[0][1]) },
      end: { x: X(seg[1][0]), y: Y(seg[1][1]) },
      thickness: opts.width,
      color: opts.color,
      ...(opts.dash ? { dashArray: opts.dash } : {}),
    });
  };

  const strokeRounded = (
    rx: number,
    ry: number,
    rw: number,
    rh: number,
    rad: number,
    opts: { color: typeof INK; width: number; dash?: number[] },
  ): void => {
    const r = Math.max(0, Math.min(rad, Math.min(rw, rh) / 2));
    stroke([rx + r, ry], [rx + rw - r, ry], opts);
    stroke([rx + rw, ry + r], [rx + rw, ry + rh - r], opts);
    stroke([rx + rw - r, ry + rh], [rx + r, ry + rh], opts);
    stroke([rx, ry + rh - r], [rx, ry + r], opts);
    if (r > 0) {
      const arc = (cx: number, cy: number, a0: number, a1: number) => {
        const steps = 10;
        let prev: [number, number] = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)];
        for (let i = 1; i <= steps; i++) {
          const ang = a0 + ((a1 - a0) * i) / steps;
          const next: [number, number] = [cx + r * Math.cos(ang), cy + r * Math.sin(ang)];
          stroke(prev, next, opts);
          prev = next;
        }
      };
      arc(rx + r, ry + r, Math.PI, Math.PI * 1.5);
      arc(rx + rw - r, ry + r, Math.PI * 1.5, Math.PI * 2);
      arc(rx + rw - r, ry + rh - r, 0, Math.PI * 0.5);
      arc(rx + r, ry + rh - r, Math.PI * 0.5, Math.PI);
    }
  };

  const strokePoly = (pts: readonly { readonly x: number; readonly y: number }[], opts: { color: typeof INK; width: number; dash?: number[] }): void => {
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      stroke([a.x, a.y], [b.x, b.y], opts);
    }
  };

  // Schnittkante
  if (piece.cutPoly && piece.cutPoly.length >= 3) {
    strokePoly(piece.cutPoly, { color: INK, width: 0.7 });
  } else {
    strokeRounded(0, 0, piece.w, piece.h, piece.radius, { color: INK, width: 0.7 });
  }

  // Nählinie (nur wenn Nahtzugabe vorhanden)
  const hasSA = piece.netW < piece.w || piece.netH < piece.h;
  if (hasSA) {
    if (piece.poly && piece.poly.length >= 3) {
      strokePoly(piece.poly, { color: GREY, width: 0.35, dash: [3, 2] });
    } else {
      const netRad = Math.max(0, piece.radius - Math.min(piece.netRect.x, piece.netRect.y));
      strokeRounded(piece.netRect.x, piece.netRect.y, piece.netW, piece.netH, netRad, {
        color: GREY,
        width: 0.35,
        dash: [3, 2],
      });
    }
  }

  // Bruchkante
  if (piece.foldEdge && piece.foldEdge !== 'none') {
    if (piece.foldEdge === 'top') stroke([2, 0], [piece.w - 2, 0], { color: GREY, width: 0.5, dash: [6, 2, 1, 2] });
    else if (piece.foldEdge === 'bottom') stroke([2, piece.h], [piece.w - 2, piece.h], { color: GREY, width: 0.5, dash: [6, 2, 1, 2] });
    else if (piece.foldEdge === 'left') stroke([0, 2], [0, piece.h - 2], { color: GREY, width: 0.5, dash: [6, 2, 1, 2] });
    else if (piece.foldEdge === 'right') stroke([piece.w, 2], [piece.w, piece.h - 2], { color: GREY, width: 0.5, dash: [6, 2, 1, 2] });
  }

  // Bund-/Falzlinien des Hauptteils (werden vom Kachel-Clipper mit zugeschnitten)
  for (const sx of piece.spineLines ?? []) {
    stroke([sx, 2], [sx, piece.h - 2], { color: GREY, width: 0.5, dash: [6, 2, 1, 2] });
  }
  for (const cy of piece.crossLines ?? []) {
    stroke([2, cy], [piece.w - 2, cy], { color: GREY, width: 0.5, dash: [6, 2, 1, 2] });
  }

  // Reißverschluss-Linien (#87) — identische Felder wie SVG/Druck/Ansicht
  for (const zx of piece.zipV ?? []) {
    stroke([zx, 2], [zx, piece.h - 2], { color: INK, width: 0.3, dash: [1.5, 1.5] });
  }
  for (const zy of piece.zipH ?? []) {
    stroke([2, zy], [piece.w - 2, zy], { color: INK, width: 0.3, dash: [1.5, 1.5] });
  }

  // Aufnäh-/Platzierungsfelder der Module auf dem Hauptteil
  for (const pl of piece.placements ?? []) {
    const r = pl.rect;
    const opts: { color: typeof INK; width: number; dash?: number[] } = { color: INK, width: 0.3, dash: [2, 2] };
    stroke([r.x, r.y], [r.x + r.w, r.y], opts);
    stroke([r.x + r.w, r.y], [r.x + r.w, r.y + r.h], opts);
    stroke([r.x + r.w, r.y + r.h], [r.x, r.y + r.h], opts);
    stroke([r.x, r.y + r.h], [r.x, r.y], opts);
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    if (cx >= win.x + 4 && cx <= win.x + win.w - 4 && cy >= win.y + 3 && cy <= win.y + win.h - 3) {
      p.page.drawText(safe(pl.label), { x: X(cx) - mm(2), y: Y(cy) - mm(1), size: 3.2, color: GREY });
    }
  }

  // Fadenlauf-Pfeil (längs oder quer)
  const padY = piece.netRect.y + 6;
  if (piece.grain === 'crosswise') {
    const midY = piece.h / 2;
    const leftX = piece.netRect.x + 6;
    const rightX = piece.netRect.x + piece.netW - 6;
    if (rightX - leftX > 12) {
      stroke([leftX, midY], [rightX, midY], { color: INK, width: 0.35 });
      stroke([rightX, midY], [rightX - 4, midY - 3], { color: INK, width: 0.35 });
      stroke([rightX, midY], [rightX - 4, midY + 3], { color: INK, width: 0.35 });
      if (midY >= win.y + 4 && midY <= win.y + win.h - 4 && (leftX + rightX) / 2 >= win.x && (leftX + rightX) / 2 <= win.x + win.w - 18) {
        p.page.drawText(safe('Fadenlauf quer'), { x: X((leftX + rightX) / 2) - mm(8), y: Y(midY) + mm(2), size: 5.5, color: GREY });
      }
    }
  } else if (piece.grain === 'lengthwise') {
    const midX = piece.w / 2;
    const top = Math.min(padY, piece.h * 0.2);
    const bot = Math.max(piece.h - padY, piece.h * 0.8);
    if (bot - top > 12) {
      stroke([midX, top], [midX, bot], { color: INK, width: 0.35 });
      stroke([midX, top], [midX - 3.5, top + 4], { color: INK, width: 0.35 });
      stroke([midX, top], [midX + 3.5, top + 4], { color: INK, width: 0.35 });
      if (midX >= win.x + 6 && midX <= win.x + win.w - 14 && (top + bot) / 2 >= win.y && (top + bot) / 2 <= win.y + win.h) {
        p.page.drawText(safe('Fadenlauf'), { x: X(midX) + mm(2), y: Y((top + bot) / 2), size: 5.5, color: GREY });
      }
    }
  }

  // ── Klebekanten ───────────────────────────────────────────────────────────
  if (hasLeftGutter) {
    const seamX = p.left + mm(G);
    p.page.drawLine({
      start: { x: seamX, y: contentTop },
      end: { x: seamX, y: contentTop - mm(win.h) },
      thickness: 0.3,
      color: LIGHT,
      dashArray: [2, 2],
    });
    p.page.drawText(safe(hasTopGutter ? 'Klebekante' : 'Klebekante links'), {
      x: p.left + mm(0.5),
      y: contentTop - mm(win.h) + mm(1.5),
      size: 6,
      color: GREY,
    });
  }
  if (hasTopGutter) {
    const seamY = contentTop - mm(G);
    p.page.drawLine({
      start: { x: p.left, y: seamY },
      end: { x: p.left + mm(win.w), y: seamY },
      thickness: 0.3,
      color: LIGHT,
      dashArray: [2, 2],
    });
    p.page.drawText(safe('Klebekante oben — überlappt mit vorheriger Seite'), {
      x: p.left + mm(G) + mm(2),
      y: seamY + mm(2.5),
      size: 6,
      color: GREY,
    });
  }

  footer(p, footerText, pageNo, totalPages);
}
