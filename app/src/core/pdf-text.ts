/**
 * Definierter Umgang mit Zeichen im PDF (#97 / M-17).
 *
 * pdf-lib zeichnet Standardfonts in WinAnsi (cp1252). Zeichen außerhalb dieser
 * Kodierung kann der Betrachter nicht darstellen. Die frühere Lösung warf
 * alles außerhalb von cp1252 pauschal auf `?` — und damit auch fachlich
 * bedeutsame Zeichen (π, ⌀, ≥, ↔). Das ist stiller Datenverlust.
 *
 * Die Regel hier ist dreistufig und in dieser Reihenfolge dokumentiert:
 *
 * 1. **Unverändert**, wenn WinAnsi das Zeichen kennt (Umlaute, ß, ×, ·, –, —,
 *    „ “, °, ±, ², ³, € …). Nichts wird mehr „vereinfacht“, nur weil ASCII
 *    bequemer wäre.
 * 2. **Bedeutungserhaltende Transliteration** über eine feste, getestete
 *    Tabelle (`≥` → `>=`, `⌀` → `Ø`, `→` → `->`, `π` → `Pi`, `✓` → `OK` …).
 *    Ergänzend: NFKC-Kompatibilitätszerlegung (㎜ → mm) und diakritische
 *    Reduktion (é → e) für Zeichen, die sonst verloren gingen.
 * 3. **Verworfene Zeichen werden gemeldet**, nie stillschweigend: Der Export
 *    zählt sie und druckt einen Hinweis auf das Deckblatt. Nur echte
 *    Darstellungs-Fremdkörper (Emoji, CJK, Private Use) fallen hierhin.
 *
 * Warum keine eingebettete Unicode-Schrift: Sie würde eine Binärschrift
 * (~700 kB) plus Fontkit in den Export-Chunk ziehen und die PDF-Erzeugung von
 * einer Datei abhängig machen. Die Transliteration ist stattdessen
 * deterministisch, testbar und offline verfügbar; sie ist als bewusste,
 * dokumentierte Entscheidung im Qualitätsbericht festgehalten.
 */

/** WinAnsi-Sonderzeichen in 0x80–0x9F, die cp1252 zusätzlich kennt. */
const WIN_ANSI_EXTRA = new Set<number>([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0x017d,
  0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178,
]);

/** Kann der WinAnsi-Standardfont das Zeichen darstellen? */
export function isWinAnsi(codePoint: number): boolean {
  if (codePoint >= 0x20 && codePoint <= 0x7e) return true;
  if (codePoint >= 0xa0 && codePoint <= 0xff) return true;
  return WIN_ANSI_EXTRA.has(codePoint);
}

/**
 * Bedeutungserhaltende Transliteration. Jeder Eintrag ist eine bewusste
 * fachliche Entscheidung, nicht ein Notbehelf — deshalb steht rechts immer
 * eine lesbare, eindeutige Form.
 */
export const TRANSLITERATIONS: Readonly<Record<string, string>> = {
  // Kreiszahl und Durchmesser: die beiden Zeichen, die die Verifikation
  // ausdrücklich als fehlend benannt hat.
  'π': 'Pi',
  'Π': 'Pi',
  '⌀': 'Ø',
  '∅': 'Ø',
  'ϕ': 'Ø',
  'φ': 'Ø',
  // Vergleiche und Toleranzen
  '≥': '>=',
  '≤': '<=',
  '≠': '!=',
  '≈': '~',
  '≙': '=',
  '≡': '=',
  '∓': '-/+',
  '−': '-',
  '∼': '~',
  // Pfeile und Richtungen
  '→': '->',
  '←': '<-',
  '↔': '<->',
  '⇒': '=>',
  '⇐': '<=',
  '⇔': '<=>',
  '↑': '^',
  '↓': 'v',
  '↗': '/',
  '↘': '\\',
  '↖': '\\',
  '↙': '/',
  '⟶': '->',
  '⟵': '<-',
  // Strichvarianten
  '‐': '-',
  '‑': '-',
  '‒': '-',
  '―': '-',
  '⁄': '/',
  '∕': '/',
  // Maßeinheiten und Typografie
  '′': "'",
  '″': '"',
  'ℓ': 'l',
  '⋯': '...',
  // Haken/Kreuze (Checklisten)
  '✓': 'OK',
  '✔': 'OK',
  '☑': 'OK',
  '✅': 'OK',
  '✗': 'X',
  '✘': 'X',
  '✕': 'X',
  '✖': 'X',
  '❌': 'X',
  '☐': '[ ]',
  '□': '[ ]',
  '☒': '[x]',
  '★': '*',
  '☆': '*',
  // Mathematik, die im Konstruktionskontext vorkommt
  '∞': 'unendlich',
  '∑': 'Summe',
  '√': 'Wurzel',
  '∆': 'Delta',
  'Δ': 'Delta',
  'α': 'alpha',
  'β': 'beta',
  'γ': 'gamma',
  'δ': 'delta',
  'ε': 'epsilon',
  'λ': 'lambda',
  'ρ': 'rho',
  'σ': 'sigma',
  'θ': 'theta',
  'ω': 'omega',
};

/** Unsichtbare Zeichen: entfernen, ohne sie als Verlust zu melden. */
const INVISIBLE = new Set<number>([0x200b, 0x200c, 0x200d, 0x2060, 0xfe0f, 0xfeff, 0xad]);

export interface DroppedChar {
  readonly codePoint: number;
  readonly char: string;
  readonly count: number;
}

export interface SanitizedText {
  /** Text, den der WinAnsi-Standardfont verlustfrei zeichnet. */
  readonly text: string;
  /** Zeichen, die nicht darstellbar waren (nach Häufigkeit sortiert). */
  readonly dropped: readonly DroppedChar[];
}

const isAllWinAnsi = (value: string): boolean => [...value].every((c) => isWinAnsi(c.codePointAt(0)!));

/**
 * Wandelt beliebigen Text in WinAnsi-darstellbaren Text um und berichtet, was
 * dabei verloren ging. `text` ist immer frei von Steuerzeichen.
 */
export function sanitizePdfText(input: string): SanitizedText {
  const dropped = new Map<number, { char: string; count: number }>();
  let out = '';

  const pushReplacement = (original: string, codePoint: number): void => {
    const direct = TRANSLITERATIONS[original];
    if (direct !== undefined) {
      out += direct;
      return;
    }
    // Kompatibilitätszerlegung: ㎜ → mm, ① → 1, ﬁ → fi
    const nfkc = original.normalize('NFKC');
    if (nfkc !== original && isAllWinAnsi(nfkc)) {
      out += nfkc;
      return;
    }
    // Diakritische Reduktion: é → e, ǎ → a
    const stripped = original.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    if (stripped.length > 0 && stripped !== original && isAllWinAnsi(stripped)) {
      out += stripped;
      return;
    }
    const entry = dropped.get(codePoint);
    if (entry) entry.count += 1;
    else dropped.set(codePoint, { char: original, count: 1 });
  };

  for (const ch of input) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x20 || cp === 0x7f) {
      out += ' '; // Steuerzeichen (Zeilenumbruch, Tab) → Leerzeichen
      continue;
    }
    if (INVISIBLE.has(cp)) continue;
    if (cp === 0xa0 || cp === 0x202f || cp === 0x2009) {
      out += ' ';
      continue;
    }
    if (isWinAnsi(cp)) {
      out += ch;
      continue;
    }
    pushReplacement(ch, cp);
  }

  return {
    text: out,
    dropped: [...dropped.entries()]
      .map(([codePoint, v]) => ({ codePoint, char: v.char, count: v.count }))
      .sort((a, b) => a.codePoint - b.codePoint),
  };
}

/** Kurzform für einen einzelnen Text — kompatibel zur bisherigen `safe()`. */
export function safe(text: string): string {
  return sanitizePdfText(text).text;
}

/** Sammelt Verwurf-Statistik über viele Texte (für den Deckblatt-Hinweis). */
export function mergeDropped(lists: readonly (readonly DroppedChar[])[]): DroppedChar[] {
  const map = new Map<number, DroppedChar>();
  for (const list of lists) {
    for (const d of list) {
      const prev = map.get(d.codePoint);
      map.set(d.codePoint, prev ? { ...prev, count: prev.count + d.count } : d);
    }
  }
  return [...map.values()].sort((a, b) => a.codePoint - b.codePoint);
}

/** Deutscher Hinweistext für verworfene Zeichen (Deckblatt). */
export function droppedNotice(dropped: readonly DroppedChar[]): string {
  const total = dropped.reduce((n, d) => n + d.count, 0);
  if (total === 0) return '';
  const samples = dropped
    .slice(0, 4)
    .map((d) => `U+${d.codePoint.toString(16).toUpperCase().padStart(4, '0')}`)
    .join(', ');
  return `${total} Zeichen ohne WinAnsi-Darstellung wurden im PDF weggelassen (${samples}${dropped.length > 4 ? ', …' : ''}).`;
}
