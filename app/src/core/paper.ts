/**
 * Papier- und Satzmaße — EINE Quelle für HTML-Druck und UI-PDF (#99).
 *
 * A4, 10 mm Rand, 10 mm Klebekante. `CONTENT` ist der Bereich, den beide
 * Ausgaben als bedruckbar ansehen; die Seitenplanung (`page-plan.ts`) füllt
 * genau diese Höhe, damit weder der Browser noch pdf-lib eine Zusatzseite
 * erzeugt.
 */
export const PAGE = {
  A4: { w: 210, h: 297, margin: 10, glue: 10 },
} as const;

/** Bedruckbare Fläche einer Seite (A4 minus Rand). */
export const CONTENT = {
  widthMm: PAGE.A4.w - 2 * PAGE.A4.margin,
  heightMm: PAGE.A4.h - 2 * PAGE.A4.margin,
} as const;

/**
 * Höhe, die die Seitenplanung pro Seite belegen darf: Inhaltshöhe minus
 * Fußzeile (Linie + Text) und einem kleinen Sicherheitsrand. Beide Renderer
 * halten diese Grenze ein — dadurch ist die Seitenzahl vorhersagbar.
 */
export const BODY_HEIGHT_MM = CONTENT.heightMm - 14;

/** Höhe einer Abschnittsüberschrift inkl. Abstand (erste Seite und Fortsetzung). */
export const HEADING_HEIGHT_MM = 11;
