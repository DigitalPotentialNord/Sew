/**
 * Textmetrik und Zeilenumbruch — EINE Quelle für PDF und HTML-Druck (#99/#97).
 *
 * Warum hier und nicht in `pdf.ts`: Die Druckseite (Browser) und das UI-PDF
 * müssen dieselben Zeilenumbrüche sehen, sonst planen sie unterschiedliche
 * Seitenhöhen. Die Tabelle bildet die Helvetica-/Arial-Breiten (Adobe AFM,
 * 1/1000 em) ab; Arial, Liberation Sans und Helvetica sind metrisch kompatibel,
 * deshalb gilt die Tabelle für beide Ausgaben.
 *
 * Kein DOM, keine Zeit, kein Zufall: reine Funktionen, im Kern erlaubt.
 */

/**
 * Breite in 1/1000 em (Helvetica/Arial AFM). Fehlt ein Zeichen, wird bewusst
 * BREIT geschätzt (600) — eine zu schmale Annahme schneidet Text ab, eine zu
 * breite kostet nur Platz.
 */
const WIDTHS: Readonly<Record<string, number>> = {
  ' ': 278, '!': 278, '"': 355, '#': 556, $: 556, '%': 889, '&': 667, "'": 191,
  '(': 333, ')': 333, '*': 389, '+': 584, ',': 278, '-': 333, '.': 278, '/': 278,
  '0': 556, '1': 556, '2': 556, '3': 556, '4': 556, '5': 556, '6': 556, '7': 556, '8': 556, '9': 556,
  ':': 278, ';': 278, '<': 584, '=': 584, '>': 584, '?': 556, '@': 1015,
  A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 500,
  K: 667, L: 556, M: 833, N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611,
  U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
  '[': 278, '\\': 278, ']': 278, '^': 469, _: 556, '`': 333,
  a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, g: 556, h: 556, i: 222, j: 222,
  k: 500, l: 222, m: 833, n: 556, o: 556, p: 556, q: 556, r: 333, s: 500, t: 278,
  u: 556, v: 500, w: 722, x: 500, y: 500, z: 500,
  '{': 334, '|': 260, '}': 334, '~': 584,
  // Latin-1 (WinAnsi), die im Deutschen und in Maßangaben vorkommen
  'Ä': 667, 'Ö': 778, 'Ü': 722, 'ä': 556, 'ö': 556, 'ü': 556, ß: 556,
  'À': 667, 'È': 667, 'É': 667, 'Ê': 667, 'Ë': 667, 'Ì': 278, 'Í': 278, 'Î': 278, 'Ï': 278,
  'Ò': 778, 'Ó': 778, 'Ô': 778, 'Õ': 778, 'Ù': 722, 'Ú': 722, 'Û': 722, 'Ý': 667,
  'à': 556, 'á': 556, 'â': 556, 'ã': 556, 'å': 556, 'æ': 889, 'ç': 500, 'è': 556,
  'é': 556, 'ê': 556, 'ë': 556, 'ì': 278, 'í': 278, 'î': 278, 'ï': 278, ð: 556,
  'ñ': 556, 'ò': 556, 'ó': 556, 'ô': 556, 'õ': 556, 'ø': 611, 'ù': 556, 'ú': 556,
  'û': 556, 'ý': 500, 'ÿ': 500, '°': 400, '±': 584, '²': 333, '³': 333, 'µ': 556,
  '·': 278, '×': 584, '÷': 584, '–': 556, '—': 1000, '‚': 222, '‘': 222, '’': 222,
  '„': 333, '“': 333, '”': 333, '†': 556, '‡': 556, '•': 350, '…': 1000, '‰': 1000,
  '€': 556, '©': 737, '®': 737, '™': 1000, '½': 834, '¼': 834, '¾': 834,
  '′': 191, '″': 355,
};

const DEFAULT_WIDTH = 600;

/** Breite eines Textes in Punkten. */
export function textWidth(text: string, sizePt: number): number {
  let units = 0;
  for (const ch of text) {
    const w = WIDTHS[ch];
    if (w !== undefined) {
      units += w;
      continue;
    }
    // Unbekannt (z. B. Latin-1-Extra): breit schätzen statt zu knapp.
    units += ch.codePointAt(0)! > 0xff ? 1000 : DEFAULT_WIDTH;
  }
  return (units / 1000) * sizePt;
}

/**
 * Sicherheitsabstand für den Umbruch (#99): Der Browser fällt notfalls auf eine
 * breitere Schrift (DejaVu Sans) zurück. Ein um 8 % früherer Umbruch kostet
 * etwas Platz, verhindert aber, dass eine geplante Zeile zur Überlaufzeile wird
 * und damit eine zusätzliche Druckseite erzeugt.
 */
export const LAYOUT_WIDTH_SAFETY = 0.92;

/** Umbruchbreite, die Layout (Plan) und Rendering gemeinsam verwenden. */
export function fitWidth(widthPt: number): number {
  return widthPt * LAYOUT_WIDTH_SAFETY;
}

/**
 * Bricht Text auf eine Breite um — Wörter bleiben heil, lange Wörter werden
 * hart getrennt. Es geht nie ein Zeichen verloren: `lines.join('')` enthält
 * bei einem Einzelwort alle Zeichen (Test).
 */
export function wrapText(text: string, maxWidth: number, size: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (textWidth(candidate, size) <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    if (textWidth(word, size) <= maxWidth) {
      line = word;
      continue;
    }
    // Einzelnes überlanges Wort: hart trennen
    let rest = word;
    while (textWidth(rest, size) > maxWidth && rest.length > 1) {
      let cut = rest.length - 1;
      while (cut > 1 && textWidth(rest.slice(0, cut), size) > maxWidth) cut -= 1;
      lines.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    line = rest;
  }
  if (line) lines.push(line);
  return lines;
}

/** Zeilenhöhe einer Schriftgröße in Punkten (1,32 Zeilen — ruhiger Blocksatz). */
export function lineHeightPt(sizePt: number): number {
  return sizePt * 1.32;
}

const PT_PER_MM = 72 / 25.4;

/** Millimeter in Punkte. */
export function mmToPt(valueMm: number): number {
  return valueMm * PT_PER_MM;
}

/** Punkte in Millimeter. */
export function ptToMm(valuePt: number): number {
  return valuePt / PT_PER_MM;
}
