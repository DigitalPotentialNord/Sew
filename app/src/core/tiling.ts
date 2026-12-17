/**
 * A4-Kachelung eines Schnittteils — eine Quelle für Druck, PDF und Vorschau.
 *
 * Bewusst hier statt in `export.ts`: Die Seitenplanung (`page-plan.ts`) braucht
 * die Kachelzahl, ohne den HTML-Renderer zu importieren (kein Zyklus).
 */
import { asMm, type Rect } from './geometry';
import type { ComputedPiece } from './construction';
import { PAGE } from './paper';

export interface Tile {
  readonly pageIndex: number;
  readonly label: string;
  readonly pieceId: string;
  /** Ausschnitt im Teil-Koordinatensystem. */
  readonly srcRect: Rect;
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
