/**
 * Inhaltsvertrag der Ausgaben (#99/#100/#113).
 *
 * HTML-Druck und UI-PDF bekommen dieselbe Beschreibung ihres Inhalts: gleiche
 * Zeilen, gleiche Spaltenbreiten, gleiche Warnliste, gleiche Hinweise. Der
 * Seitenplan (`page-plan.ts`) paginiert diesen Inhalt; beide Renderer zeichnen
 * nur noch. Damit kann die angekündigte Seitenzahl nicht mehr von der
 * gedruckten abweichen.
 *
 * Kein React, kein DOM, keine Zeit — reine Daten.
 */
import type { Construction, ComputedPiece } from './construction';
import { tilePiece, type Tile } from './tiling';

export interface ContentTable {
  readonly head: readonly string[];
  /** Spaltenbreiten in mm; die Summe bleibt innerhalb der Satzbreite. */
  readonly widthsMm: readonly number[];
  /** Schriftgrößen je Spalte in pt. */
  readonly sizesPt: readonly number[];
  /** Fertig aufgelöste Zeilen — kein Renderer formatiert Beträge selbst. */
  readonly rows: readonly (readonly string[])[];
}

export interface ContentTile {
  readonly tile: Tile;
  readonly pieceId: string;
  readonly count: number;
}

export interface ExportTitles {
  readonly modules: string;
  readonly errors: string;
  readonly warnings: string;
  readonly materials: string;
  readonly cut: string;
  readonly map: string;
  readonly notes: string;
  readonly instructions: string;
}

export interface ExportContent {
  readonly kicker: string;
  readonly title: string;
  readonly meta: readonly { readonly label: string; readonly value: string }[];
  readonly calibration: { readonly label: string; readonly hint: string };
  /** Deckblatt-Aussage über Fehler/Hinweise — Zahl und Liste stammen aus derselben Quelle. */
  readonly summary: { readonly text: string; readonly tone: 'ink' | 'error' };
  readonly titles: ExportTitles;
  readonly modules: ContentTable;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
  readonly materials: ContentTable;
  readonly cut: ContentTable;
  readonly map: ContentTable;
  readonly notes: readonly string[];
  readonly instructions: readonly { readonly index: number; readonly phase: string; readonly text: string }[];
  readonly tiles: readonly ContentTile[];
  readonly plan: { readonly meta: readonly string[] } | null;
  readonly legend: string;
  readonly footer: readonly string[];
  readonly instructionsOnly?: boolean;
}

/** Spaltenlayout der Tabellen — EINE Definition für Druck und PDF. */
export const COLUMNS = {
  modules: { widthsMm: [22, 52, 40, 40, 32], sizesPt: [8, 8, 8, 8, 8] },
  materials: { widthsMm: [64, 34, 30, 62], sizesPt: [8.5, 8.5, 7, 7.5] },
  cut: { widthsMm: [44, 14, 34, 20, 78], sizesPt: [8.5, 8.5, 8.5, 8.5, 7.5] },
  map: { widthsMm: [56, 40, 94], sizesPt: [8.5, 8.5, 8.5] },
} as const;

/**
 * Sichtbare Hinweise eines Teils (#113). Ein Resolver, der den Schlüssel
 * unverändert zurückgibt, liefert keinen Text — solche Einträge werden nicht
 * gedruckt (und erzeugen damit auch keine Seite).
 */
export function resolveNote(piece: ComputedPiece, resolve?: (key: string) => string): string {
  if (!piece.noteKey || !resolve) return '';
  const text = resolve(piece.noteKey);
  return text === piece.noteKey ? '' : text;
}

/** Modul-/Teilezuordnung eines Teils für Hinweiszeilen („M06 · Nadelkanal“). */
function pieceContext(c: Construction, piece: ComputedPiece): string {
  if (!piece.sourceModuleId) return piece.id;
  const mod = c.modules.find((m) => m.instanceId === piece.sourceModuleId);
  return mod ? `${mod.typeId} · ${mod.summary} · ${piece.id}` : `${piece.sourceModuleId} · ${piece.id}`;
}

/**
 * Hinweise, die NICHT schon in der Zuschnittliste stehen (#113): Teile ohne
 * Zuschnittfläche (Längenmaterial) sowie Hinweise, deren Träger nicht gedruckt
 * wird. Sie bekommen eine eigene, paginierte Hinweisseite — mit Teile- und
 * Modulbezug, damit der Hinweis zuordenbar bleibt.
 */
export function extraNoteLines(c: Construction, resolve?: (key: string) => string): string[] {
  if (!resolve) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const piece of c.pieces) {
    if (piece.kind === 'cut') continue;
    const text = resolveNote(piece, resolve);
    if (!text) continue;
    // Gleicher Hinweis an mehreren Längen teilen eines Moduls: einmal nennen,
    // aber alle Träger aufführen (Aggregation verwirft keinen Hinweis).
    const key = `${piece.noteKey}|${text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const carriers = c.pieces.filter((p) => p.kind !== 'cut' && p.noteKey === piece.noteKey).map((p) => pieceContext(c, p));
    out.push(`${text} — ${carriers.join(', ')}`);
  }
  return out;
}

/** Hinweiszeilen für Teile MIT Zuschnittliste (Spalte „Hinweis“). */
export function cutNoteLines(c: Construction, resolve?: (key: string) => string): string[] {
  return c.pieces.map((p) => resolveNote(p, resolve));
}

/** Sammelt alle Kachelseiten in Druckreihenfolge. */
export function allTiles(c: Construction): ContentTile[] {
  const out: ContentTile[] = [];
  for (const piece of c.pieces.filter((p) => p.kind === 'cut')) {
    for (const tile of tilePiece(piece)) out.push({ tile, pieceId: piece.id, count: piece.count });
  }
  return out;
}

/** Tabellenzeilen eines Zuschnitts — identisch für HTML und PDF (#99/#113). */
export function cutRows(
  c: Construction,
  opts: {
    readonly pieceLabel: (piece: ComputedPiece) => string;
    readonly sizeLabel: (piece: ComputedPiece) => string;
    readonly countLabel: (piece: ComputedPiece) => string;
    readonly grainLabel: (piece: ComputedPiece) => string;
    readonly tileLabel: (count: number) => string;
    readonly noteText?: (key: string) => string;
  },
): (readonly string[])[] {
  return c.pieces
    .filter((p) => p.kind === 'cut')
    .map((p) => [
      opts.pieceLabel(p),
      opts.countLabel(p),
      opts.sizeLabel(p),
      opts.grainLabel(p),
      `${opts.tileLabel(tilePiece(p).length)}${resolveNote(p, opts.noteText) ? ` · ${resolveNote(p, opts.noteText)}` : ''}`,
    ]);
}

/** Seitenübersicht/Klebematrix: je Teil die Kachelmarken. */
export function mapRows(
  c: Construction,
  opts: {
    readonly sizeLabel: (piece: ComputedPiece) => string;
    readonly tileLabel: (labels: readonly string[]) => string;
  },
): (readonly string[])[] {
  return c.pieces
    .filter((p) => p.kind === 'cut')
    .map((p) => [p.id, opts.sizeLabel(p), opts.tileLabel(tilePiece(p).map((t) => t.label))]);
}

/**
 * Deckblatt-Aussage über die Prüfungen. Die Zahlen stammen AUSSCHLIESSLICH aus
 * den Listen, die tatsächlich gedruckt werden (#100/#153) — nie aus
 * `construction.findings`.
 */
export function summarizeFindings(errors: number, warnings: number): { text: string; tone: 'ink' | 'error' } {
  if (errors === 0 && warnings === 0) return { text: 'Alle Prüfungen bestanden.', tone: 'ink' };
  const parts: string[] = [];
  if (errors > 0) parts.push(`${errors} ${errors === 1 ? 'Fehler' : 'Fehler'}`);
  if (warnings > 0) parts.push(`${warnings} ${warnings === 1 ? 'Hinweis' : 'Hinweise'}`);
  return { text: `${parts.join(' · ')} — vor dem Zuschnitt prüfen.`, tone: errors > 0 ? 'error' : 'ink' };
}
