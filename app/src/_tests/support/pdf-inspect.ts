/**
 * PDF-Prüfwerkzeug für Abnahmetests (#97/#99/#100/#113/#153).
 *
 * Liest das erzeugte PDF BYTE-WEISE: Inhaltsströme werden dekomprimiert, die
 * Textoperatoren inklusive Position und Schriftgröße ausgewertet und über die
 * Fußzeilenmarke („Seite n / m“) den Seiten zugeordnet. Damit prüfen Tests die
 * tatsächlich gedruckte Datei — nicht den Renderer, der sie hätte erzeugen
 * sollen.
 */
import { inflateSync } from 'node:zlib';

/** cp1252-Sonderzeichen 0x80–0x9F (alles andere ist Latin-1). */
const CP1252_HIGH: Readonly<Record<number, string>> = {
  0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…', 0x86: '†', 0x87: '‡', 0x88: 'ˆ',
  0x89: '‰', 0x8a: 'Š', 0x8b: '‹', 0x8c: 'Œ', 0x8e: 'Ž', 0x91: '‘', 0x92: '’', 0x93: '“',
  0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—', 0x98: '˜', 0x99: '™', 0x9a: 'š', 0x9b: '›',
  0x9c: 'œ', 0x9e: 'ž', 0x9f: 'Ÿ',
};

/** WinAnsi-Bytes (cp1252) → Unicode-Text. */
export function winAnsiDecode(bytes: readonly number[]): string {
  return bytes
    .map((b) => {
      const special = CP1252_HIGH[b];
      if (special !== undefined) return special;
      return String.fromCharCode(b);
    })
    .join('');
}

export interface PdfTextRun {
  readonly text: string;
  /** Ursprung in PDF-Punkten (1 pt = 1/72 Zoll), Ursprung unten links. */
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

export interface PdfPageInspection {
  readonly pageNumber: number;
  readonly runs: readonly PdfTextRun[];
  readonly text: string;
  /** Höhe der Seite in Punkten (A4 = 841,89). */
  readonly height: number;
  readonly width: number;
}

export interface PdfInspection {
  readonly pages: readonly PdfPageInspection[];
  readonly pageCount: number;
  readonly text: string;
}

interface RawRun extends PdfTextRun {
  readonly streamIndex: number;
}

/** Textoperatoren eines entpackten Seiteninhalts lesen (Position + Größe). */
function parseRuns(stream: string, streamIndex: number): RawRun[] {
  const runs: RawRun[] = [];
  for (const block of stream.matchAll(/BT([\s\S]*?)ET/g)) {
    const body = block[1]!;
    const size = Number(/\/[^\s/]+ ([\d.]+) Tf/.exec(body)?.[1] ?? 0);
    const pos = /1 0 0 1 (-?[\d.]+) (-?[\d.]+) Tm/.exec(body);
    if (!pos) continue;
    const x = Number(pos[1]);
    const y = Number(pos[2]);
    for (const hex of body.matchAll(/<([0-9A-Fa-f\s]+)>\s*Tj/g)) {
      const digits = hex[1]!.replace(/\s+/g, '');
      const codes: number[] = [];
      for (let i = 0; i < digits.length; i += 2) codes.push(parseInt(digits.slice(i, i + 2), 16));
      runs.push({ text: winAnsiDecode(codes), x, y, size, streamIndex });
    }
  }
  return runs;
}

/**
 * Liest das PDF über seine Objektstruktur (pdf-lib): Seitenreihenfolge und
 * Inhaltsströme kommen aus dem Dokument selbst, nicht aus einer Textsuche in
 * den Rohbytes. (Eine Regex über `stream…endstream` verliert Seiten, sobald
 * komprimierte Daten zufällig dieselbe Bytefolge enthalten.)
 */
export async function inspectPdf(bytes: Uint8Array): Promise<PdfInspection> {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.load(bytes, { updateMetadata: false } as never);
  const pages: PdfPageInspection[] = [];

  const decodeStream = (entry: unknown): string => {
    if (!entry) return '';
    const target =
      typeof (entry as { objectNumber?: number }).objectNumber === 'number'
        ? doc.context.lookup(entry as never)
        : entry;
    const stream = target as { getUnencodedContents?: () => Uint8Array; getContents?: () => Uint8Array } | undefined;
    const data = stream?.getUnencodedContents?.() ?? stream?.getContents?.() ?? new Uint8Array();
    let text = Buffer.from(data).toString('latin1');
    if (text.charCodeAt(0) === 0x78) {
      try {
        text = inflateSync(Buffer.from(data)).toString('latin1');
      } catch {
        /* bereits entpackt */
      }
    }
    return text;
  };

  doc.getPages().forEach((page, index) => {
    const { width, height } = page.getSize();
    const contents = page.node.Contents() as unknown as { asArray?: () => unknown[] } | undefined;
    const entries = contents && typeof contents.asArray === 'function' ? contents.asArray() : [contents];
    const content = entries.map(decodeStream).join('\n');
    const runs = parseRuns(content, index);
    pages.push({
      pageNumber: index + 1,
      runs: runs.map(({ streamIndex: _ignored, ...run }) => run),
      text: runs.map((r) => r.text).join('\n'),
      width,
      height,
    });
  });

  return {
    pages,
    pageCount: doc.getPageCount(),
    text: pages.map((p) => p.text).join('\n'),
  };
}

/** Text einer Seite ohne Zeilenumbrüche (für Teilstring-Prüfungen). */
export function normalizedText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}
