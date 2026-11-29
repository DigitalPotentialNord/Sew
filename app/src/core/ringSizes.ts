/**
 * Standardisierte Ringgrößen (Einzelquelle für den Ringhalter M09).
 *
 * Grundlage: ISO 8653 / EN 28653. Die DE/EU-Ringgröße IST der Innenumfang in
 * Millimetern (ganze Zahlen, 44…70 im Handel üblich). Der Innendurchmesser ist
 * keine eigene Normgröße, sondern folgt aus U = π · d; er wird hier auf 0,1 mm
 * gerundet ausgewiesen, weil in der Fertigung nur der Umfang genormt ist.
 *
 * Bewusst KEINE Zwischenwerte: 44,5 oder 53,7 sind keine handelsüblichen
 * Ringgrößen. Wer eine andere Größe braucht, wählt die nächste ganze Größe.
 *
 * Quelle der Tabelle: ISO-8653-Umrechnungstabellen (Umfang → Durchmesser);
 * der Durchmesser wird hier berechnet statt abgeschrieben, damit Tabelle und
 * Rechnung nie auseinanderlaufen.
 */

export interface RingSize {
  /** DE/EU-Ringgröße = Innenumfang in mm (44…70). */
  readonly size: number;
  /** Innenumfang in mm (= `size`). */
  readonly circumferenceMm: number;
  /** Innendurchmesser in mm, auf 0,1 mm gerundet. */
  readonly innerDiameterMm: number;
}

const SIZE_MIN = 44;
const SIZE_MAX = 70;

const round1 = (v: number): number => Math.round(v * 10) / 10;

export const RING_SIZES: readonly RingSize[] = Array.from(
  { length: SIZE_MAX - SIZE_MIN + 1 },
  (_, i) => {
    const size = SIZE_MIN + i;
    return { size, circumferenceMm: size, innerDiameterMm: round1(size / Math.PI) };
  },
);

export const RING_SIZE_MIN = SIZE_MIN;
export const RING_SIZE_MAX = SIZE_MAX;
/** Häufigste Damen-Ringgröße in DE (Innenumfang 54 mm, Ø 17,2 mm). */
export const DEFAULT_RING_SIZE = 54;

/** Akzeptiert die gespeicherte Form ('54') wie die Zahl (54). */
export function ringSizeByValue(value: string | number | undefined): RingSize | undefined {
  if (value === undefined) return undefined;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n)) return undefined;
  return RING_SIZES.find((s) => s.size === n);
}

/** Nur echte Katalogwerte — für Zod/Import und Tests. */
export const RING_SIZE_VALUES: readonly string[] = RING_SIZES.map((s) => String(s.size));
