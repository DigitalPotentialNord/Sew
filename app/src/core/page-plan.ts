/**
 * Gemeinsame Seitenplanung für HTML-Druck und UI-PDF (#99).
 *
 * Vorher rechneten drei Stellen getrennt: `exportHtml.totalPages` zählte
 * Abschnitte, der Browser brach nach echtem Layout um, `pdf.ts` paginierte
 * seine Listen selbst. Ergebnis: drei verschiedene Seitenzahlen für dasselbe
 * Dokument.
 *
 * Hier gibt es genau EINE Paginierung: Der Inhalt (`ExportContent`) wird mit
 * derselben Metrik (`text-measure`) und derselben Satzfläche (`paper`) in
 * Blöcke zerlegt, deren Höhen gemessen sind. Beide Renderer zeichnen nur noch
 * die geplanten Seiten. `overflow:hidden` ist damit keine Kaschierung mehr,
 * sondern nirgends nötig: Was geplant ist, passt.
 *
 * Reine Funktion, kein DOM, keine Zeit, kein Zufall.
 */
import { BODY_HEIGHT_MM, HEADING_HEIGHT_MM } from './paper';
import { fitWidth, lineHeightPt, mmToPt, ptToMm, wrapText } from './text-measure';
import type { ContentTable, ExportContent } from './export-content';
import type { Tile } from './tiling';

export type PageKind =
  | 'cover'
  | 'errors'
  | 'warnings'
  | 'materials'
  | 'cut'
  | 'map'
  | 'tile'
  | 'notes'
  | 'instructions';

export type Tone = 'ink' | 'grey' | 'error';

export interface PlanCell {
  readonly text: string;
  readonly lines: readonly string[];
  readonly widthMm: number;
  readonly sizePt: number;
  readonly tone: Tone;
}

export interface PlanRow {
  readonly cells: readonly PlanCell[];
  readonly heightMm: number;
}

export interface PlanTable {
  readonly head: readonly string[];
  readonly widthsMm: readonly number[];
  readonly sizesPt: readonly number[];
  readonly rows: readonly PlanRow[];
}

export interface PlanBullet {
  /** Volltext — der HTML-Druck gibt ihn unverändert aus (keine künstlichen Umbrüche). */
  readonly text: string;
  readonly lines: readonly string[];
  readonly heightMm: number;
  readonly tone: Tone;
}

export interface PlanStep {
  readonly index: number;
  readonly phase: string;
  /** Volltext inkl. Phasenpräfix — unverändert für den HTML-Druck. */
  readonly text: string;
  readonly lines: readonly string[];
  readonly heightMm: number;
}

export interface PlanCover {
  readonly kicker: string;
  readonly titleLines: readonly string[];
  readonly titleSizePt: number;
  readonly titleHeightMm: number;
  readonly meta: readonly { readonly label: string; readonly value: string }[];
  readonly metaHeightMm: number;
  readonly calibration: { readonly label: string; readonly hintLines: readonly string[]; readonly heightMm: number };
  readonly summary: { readonly text: string; readonly tone: Tone };
  readonly summaryHeightMm: number;
  readonly totalHeightMm: number;
}

export interface PlanDiagram {
  readonly metaLines: readonly string[];
  readonly diagramHeightMm: number;
  readonly heightMm: number;
}

export interface PlanTile {
  readonly tile: Tile;
  readonly pieceId: string;
  readonly count: number;
}

export interface PlanPage {
  readonly kind: PageKind;
  /** 1-basiert innerhalb der Seitenart (Fortsetzungen zählen mit). */
  readonly ordinal: number;
  readonly continued: boolean;
  readonly title: string;
  readonly cover?: PlanCover;
  readonly table?: PlanTable;
  readonly bullets?: readonly PlanBullet[];
  readonly steps?: readonly PlanStep[];
  readonly diagram?: PlanDiagram;
  readonly tile?: PlanTile;
  /** Belegte Inhaltshöhe in mm — nie größer als `BODY_HEIGHT_MM`. */
  readonly usedHeightMm: number;
}

export interface PagePlan {
  readonly pages: readonly PlanPage[];
  readonly total: number;
}

// ─── Maße ───────────────────────────────────────────────────────────────────
const ROW_PAD_MM = 1.5;
const CELL_PAD_MM = 1.2;
const TABLE_HEAD_MM = 6;
const BULLET_GAP_MM = 1.4;
const STEP_GAP_MM = 2.2;
const COVER_KICKER_MM = 5;
const COVER_META_MM = 16;
const COVER_CALIBRATION_MM = 54;
const COVER_SUMMARY_MM = 8;
const DIAGRAM_MM = 46;
export const BODY_BULLET_SIZE_PT = 8.5;
export const STEP_SIZE_PT = 8.5;

const lineHeightMm = (sizePt: number): number => ptToMm(lineHeightPt(sizePt));

/** Höhe einer Tabellenzeile aus den gemessenen Zellen. */
function measureRow(cells: readonly { text: string; widthMm: number; sizePt: number }[], tone: Tone = 'ink'): PlanRow {
  const planned: PlanCell[] = cells.map((cell) => {
    const width = Math.max(4, cell.widthMm - 2 * CELL_PAD_MM);
    const lines = cell.text.length > 0 ? wrapText(cell.text, fitWidth(mmToPt(width)), cell.sizePt) : [];
    return { text: cell.text, lines, widthMm: cell.widthMm, sizePt: cell.sizePt, tone };
  });
  const maxLines = planned.reduce((n, c) => Math.max(n, c.lines.length), 1);
  return { cells: planned, heightMm: maxLines * lineHeightMm(Math.min(...cells.map((c) => c.sizePt))) + ROW_PAD_MM };
}

/** Plant eine Tabelle in Zeilen (Kopf separat gezeichnet). */
export function planTableRows(table: ContentTable): PlanRow[] {
  return table.rows.map((cells) =>
    measureRow(
      table.widthsMm.map((widthMm, i) => ({ text: cells[i] ?? '', widthMm, sizePt: table.sizesPt[i] ?? 8.5 })),
    ),
  );
}

/**
 * Verteilt Blöcke auf Seiten. `firstCapacityMm` gilt nur für die erste Seite
 * einer Seitenart (sie trägt ggf. den Deckkopf), danach `capacityMm`.
 */
function packRows<T extends { readonly heightMm: number }>(items: readonly T[], firstCapacityMm: number, capacityMm: number): T[][] {
  const pages: T[][] = [];
  let current: T[] = [];
  let remaining = firstCapacityMm;
  for (const item of items) {
    if (item.heightMm > remaining && current.length > 0) {
      pages.push(current);
      current = [];
      remaining = capacityMm;
    }
    current.push(item);
    remaining -= item.heightMm;
  }
  if (current.length > 0) pages.push(current);
  return pages;
}

/** Zerlegt eine zu hohe Warn-/Hinweiszeile, statt sie abzuschneiden. */
function splitBullet(bullet: PlanBullet, capacityMm: number): PlanBullet[] {
  if (bullet.heightMm <= capacityMm) return [bullet];
  const perLine = lineHeightMm(BODY_BULLET_SIZE_PT);
  const maxLines = Math.max(1, Math.floor((capacityMm - BULLET_GAP_MM) / perLine));
  const out: PlanBullet[] = [];
  for (let i = 0; i < bullet.lines.length; i += maxLines) {
    const lines = bullet.lines.slice(i, i + maxLines);
    out.push({ text: lines.join(' '), lines, tone: bullet.tone, heightMm: lines.length * perLine + BULLET_GAP_MM });
  }
  return out;
}

function packBullets(items: readonly PlanBullet[], firstCapacityMm: number, capacityMm: number): PlanBullet[][] {
  const flat = items.flatMap((b) => splitBullet(b, capacityMm - 1));
  return packRows(flat, firstCapacityMm, capacityMm);
}

/** Baut die Tabellenseite mit genau den zugeordneten Zeilen. */
function tablePage(kind: PageKind, ordinal: number, title: string, table: PlanTable, rows: readonly PlanRow[]): PlanPage {
  return {
    kind,
    ordinal,
    continued: ordinal > 1,
    title,
    table: { head: table.head, widthsMm: table.widthsMm, sizesPt: table.sizesPt, rows },
    usedHeightMm: HEADING_HEIGHT_MM + TABLE_HEAD_MM + rows.reduce((n, r) => n + r.heightMm, 0),
  };
}

/** Allgemeine Listen-Seiten (Material, Zuschnitt, Seitenübersicht). */
function planTableSection(
  kind: PageKind,
  title: string,
  content: ContentTable,
  opts: { readonly diagram?: PlanDiagram } = {},
): PlanPage[] {
  const rows = planTableRows(content);
  const table: PlanTable = { head: content.head, widthsMm: content.widthsMm, sizesPt: content.sizesPt, rows: [] };
  const diagram = opts.diagram ?? null;
  const capacity = BODY_HEIGHT_MM - HEADING_HEIGHT_MM - TABLE_HEAD_MM;
  const pages: PlanPage[] = [];

  if (diagram) {
    const available = capacity - diagram.heightMm;
    const first = rows[0];
    if (!first || available >= first.heightMm + capacity * 0.25) {
      const firstRows = packRows(rows, Math.max(first?.heightMm ?? 0, available), capacity)[0] ?? [];
      const page = tablePage(kind, 1, title, table, firstRows);
      pages.push({ ...page, diagram, usedHeightMm: page.usedHeightMm + diagram.heightMm });
      const rest = rows.slice(firstRows.length);
      packRows(rest, capacity, capacity).forEach((group, i) => {
        pages.push(tablePage(kind, i + 2, title, table, group));
      });
      return pages;
    }
    // Zu wenig Platz neben dem Plan: Diagramm bekommt eine eigene Seite,
    // die Tabelle beginnt vollständig auf der nächsten — nichts wird gequetscht.
    const solo = tablePage(kind, 1, title, table, []);
    pages.push({ ...solo, diagram, usedHeightMm: solo.usedHeightMm + diagram.heightMm });
    packRows(rows, capacity, capacity).forEach((group, i) => {
      pages.push(tablePage(kind, i + 2, title, table, group));
    });
    return pages;
  }

  const groups = packRows(rows, capacity, capacity);
  if (groups.length === 0) groups.push([]);
  groups.forEach((group, i) => pages.push(tablePage(kind, i + 1, title, table, group)));
  return pages;
}

/** Warn-/Fehler-/Hinweisseiten — vollständig, über so viele Seiten wie nötig (#153). */
function planLinesSection(kind: PageKind, title: string, lines: readonly string[]): PlanPage[] {
  if (lines.length === 0) return [];
  const bullets: PlanBullet[] = lines.map((text) => {
    const wrapped = wrapText(text, fitWidth(mmToPt(184)), BODY_BULLET_SIZE_PT);
    return {
      text,
      lines: wrapped,
      tone: kind === 'errors' ? 'error' : 'ink',
      heightMm: Math.max(1, wrapped.length) * lineHeightMm(BODY_BULLET_SIZE_PT) + BULLET_GAP_MM,
    };
  });
  const groups = packBullets(bullets, BODY_HEIGHT_MM - HEADING_HEIGHT_MM, BODY_HEIGHT_MM - HEADING_HEIGHT_MM);
  return groups.map((items, i) => ({
    kind,
    ordinal: i + 1,
    continued: i > 0,
    title,
    bullets: items,
    usedHeightMm: HEADING_HEIGHT_MM + items.reduce((n, b) => n + b.heightMm, 0),
  }));
}

/** Anleitungsseiten — Schritte bleiben zusammen, Fortsetzungen behalten den Titel. */
function planSteps(title: string, steps: readonly { index: number; phase: string; text: string }[]): PlanPage[] {
  const planned: PlanStep[] = steps.map((step) => {
    const text = `${step.phase ? `${step.phase}  ` : ''}${step.text ?? ''}`.trimEnd();
    const wrapped = wrapText(text, fitWidth(mmToPt(176)), STEP_SIZE_PT);
    const lines = wrapped.length > 0 ? wrapped : ['—'];
    return {
      index: step.index,
      phase: step.phase,
      text: text.length > 0 ? text : '—',
      lines,
      heightMm: Math.max(1, lines.length) * lineHeightMm(STEP_SIZE_PT) + STEP_GAP_MM,
    };
  });
  const capacity = BODY_HEIGHT_MM - HEADING_HEIGHT_MM;
  const groups = packRows(planned, capacity, capacity);
  if (groups.length === 0) groups.push([]);
  return groups.map((items, i) => ({
    kind: 'instructions',
    ordinal: i + 1,
    continued: i > 0,
    title,
    steps: items,
    usedHeightMm: HEADING_HEIGHT_MM + items.reduce((n, s) => n + s.heightMm, 0),
  }));
}

/** Deckblatt: fester Kopf (Titel, Maße, Kalibrierung, Prüfaussage) + Modultabelle. */
function planCover(content: ExportContent): PlanPage[] {
  const titleLines = wrapText(content.title, fitWidth(mmToPt(186)), 20);
  const titleHeightMm = Math.max(1, titleLines.length) * lineHeightMm(20) + 2;
  const hintLines = wrapText(content.calibration.hint, fitWidth(mmToPt(118)), 7.5);
  const calibrationHeightMm = Math.max(COVER_CALIBRATION_MM, 8 + hintLines.length * lineHeightMm(7.5));
  const metaHeightMm = content.meta.length > 0 ? COVER_META_MM : 0;
  const preamble: PlanCover = {
    kicker: content.kicker,
    titleLines,
    titleSizePt: 20,
    titleHeightMm,
    meta: content.meta,
    metaHeightMm,
    calibration: { label: content.calibration.label, hintLines, heightMm: calibrationHeightMm },
    summary: content.summary,
    summaryHeightMm: COVER_SUMMARY_MM,
    totalHeightMm: COVER_KICKER_MM + titleHeightMm + metaHeightMm + calibrationHeightMm + COVER_SUMMARY_MM,
  };

  const table = planTableRows(content.modules);
  const tableDesc: PlanTable = { head: content.modules.head, widthsMm: content.modules.widthsMm, sizesPt: content.modules.sizesPt, rows: [] };
  const headRoom = BODY_HEIGHT_MM - preamble.totalHeightMm - TABLE_HEAD_MM;
  const capacity = BODY_HEIGHT_MM - HEADING_HEIGHT_MM - TABLE_HEAD_MM;

  // Kein Platz mehr für eine Modulzeile unter dem Deckkopf: Der Kopf bleibt
  // allein auf Seite 1, die Modultabelle beginnt vollständig auf Seite 2.
  if (table.length > 0 && headRoom < table[0]!.heightMm) {
    const first: PlanPage = {
      kind: 'cover',
      ordinal: 1,
      continued: false,
      title: content.titles.modules,
      cover: preamble,
      usedHeightMm: preamble.totalHeightMm,
    };
    const rest = packRows(table, capacity, capacity).map((rows, i) => ({
      kind: 'cover' as const,
      ordinal: i + 2,
      continued: true,
      title: content.titles.modules,
      table: { ...tableDesc, rows },
      usedHeightMm: HEADING_HEIGHT_MM + TABLE_HEAD_MM + rows.reduce((n, r) => n + r.heightMm, 0),
    }));
    return [first, ...rest];
  }

  const groups = packRows(table, Math.max(headRoom, 0), capacity);

  if (groups.length === 0) {
    return [
      {
        kind: 'cover',
        ordinal: 1,
        continued: false,
        title: content.titles.modules,
        cover: preamble,
        usedHeightMm: preamble.totalHeightMm,
      },
    ];
  }

  return groups.map((rows, i) => {
    const page: PlanPage = {
      kind: 'cover',
      ordinal: i + 1,
      continued: i > 0,
      title: content.titles.modules,
      table: { ...tableDesc, rows },
      usedHeightMm:
        (i === 0 ? preamble.totalHeightMm : HEADING_HEIGHT_MM) + TABLE_HEAD_MM + rows.reduce((n, r) => n + r.heightMm, 0),
      ...(i === 0 ? { cover: preamble } : {}),
    };
    return page;
  });
}

/**
 * Plant alle Seiten. Reihenfolge (identisch für Druck und PDF):
 * Deckblatt · Fehler · Hinweise · Material · Zuschnitt · Seitenübersicht ·
 * Kacheln · Hinweise zu Längenmaterial · Anleitung.
 */
export function planPages(content: ExportContent): PagePlan {
  const pages: PlanPage[] = [];

  if (!content.instructionsOnly) {
    pages.push(...planCover(content));
    pages.push(...planLinesSection('errors', content.titles.errors, content.errors));
    pages.push(...planLinesSection('warnings', content.titles.warnings, content.warnings));

    const diagram: PlanDiagram | null = content.plan
      ? (() => {
          const metaLines = content.plan.meta;
          const wrapped = metaLines.flatMap((line) => wrapText(line, fitWidth(mmToPt(186)), 7.5));
          return {
            metaLines: wrapped,
            diagramHeightMm: DIAGRAM_MM,
            heightMm: DIAGRAM_MM + wrapped.length * lineHeightMm(7.5) + 2,
          };
        })()
      : null;

    pages.push(...planTableSection('materials', content.titles.materials, content.materials));
    pages.push(...planTableSection('cut', content.titles.cut, content.cut, { ...(diagram ? { diagram } : {}) }));
    pages.push(...planTableSection('map', content.titles.map, content.map));

    for (const item of content.tiles) {
      pages.push({
        kind: 'tile',
        ordinal: pages.length + 1,
        continued: false,
        title: content.titles.cut,
        tile: item,
        usedHeightMm: BODY_HEIGHT_MM,
      });
    }

    pages.push(...planLinesSection('notes', content.titles.notes, content.notes));
  }

  pages.push(...planSteps(content.titles.instructions, content.instructions));

  return { pages, total: pages.length };
}

/** Wie viele Zeilen passen auf eine Seite? (für Tests und Dokumentation) */
export function pageCapacityMm(): number {
  return BODY_HEIGHT_MM;
}
