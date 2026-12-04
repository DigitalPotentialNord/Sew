/**
 * Kanonische Modul-Geometriebausteine (Single Source of Truth).
 *
 * Diese Datei enthält ausschließlich reine, deterministische Ableitungen für
 * Größen, die von Layout, Zuschnitt, Parametrik und Validierung gemeinsam
 * verwendet werden. Sie verhindert die früheren Schattenformeln, bei denen
 * `width()/height()`, `pieces()` und `evaluateModuleParametrics()` für dieselbe
 * physikalische Größe unterschiedliche Werte lieferten.
 *
 * Kein React, kein DOM, keine Zeit, kein Zufall.
 */
import { mm, type Mm } from './geometry';
import { PRACTICE } from './practice';
import type { Params } from './types';

const num = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;

/** Auf ganze Millimeter normalisierte, nicht-negative Inhaltstiefe. */
export function contentDepthMm(p: Params, key = 'inhaltTiefe', fallback = 0): Mm {
  return mm(Math.max(0, Math.round(num(p[key], fallback))));
}


/**
 * M01 — nähtechnische Mindesthöhe ohne die zusätzliche Einschlag-Kante.
 *
 * Das Feldminimum von 25 mm ist nicht automatisch nähbar. Diese Untergrenze
 * ist eine harte Konstruktionsbedingung (V-M01-05); der noch größere
 * Einschlagbedarf wird separat über V-M01-04 geprüft, damit sich beide
 * Befunde nicht überlagern.
 */
export function pocketBaseFunctionalMinHeightMm(p: Params): Mm {
  const sb = Math.max(0, Math.round(num(p.saumbreite, 10)));
  return mm(Math.max(30, sb + 16));
}

/** M01 — funktionale Mindesthöhe inkl. der gewählten Oberkante. */
export function pocketFunctionalMinHeightMm(p: Params): Mm {
  const sb = Math.max(0, Math.round(num(p.saumbreite, 10)));
  const hemDouble = p.saum === 'einschlag' ? 2 * sb : 0;
  return mm(Math.max(pocketBaseFunctionalMinHeightMm(p), hemDouble));
}

/** M01 — funktionale Mindest-Frontbreite inkl. tiefenbedingtem Zuschnitt. */
export function pocketFunctionalMinWidthMm(p: Params): Mm {
  return mm(30 + contentDepthMm(p));
}

/**
 * Reservierte Layoutbreite eines tiefen Fachs.
 *
 * `breite` bezeichnet die nutzbare Frontbreite. Die Inhaltstiefe wird als
 * zusätzlicher Stoff für zwei Seitenfalten zugeschnitten; der flache Zuschnitt
 * ist deshalb `breite + inhaltTiefe` breit. Genau dieses Maß muss auch das
 * Layout reservieren, damit Zuschnitt und Kollisionsprüfung nicht divergieren.
 */
export function depthExpandedWidthMm(
  p: Params,
  widthKey = 'breite',
  widthFallback = 0,
  depthKey = 'inhaltTiefe',
  depthFallback = 0,
): Mm {
  const front = Math.max(0, Math.round(num(p[widthKey], widthFallback)));
  return mm(front + contentDepthMm(p, depthKey, depthFallback));
}

/** Mindestabstand zwischen zwei Elastikschlaufen (aus der bestehenden Regel V-M04-01). [H] */
export const ELASTIC_LOOP_CLEARANCE_MM = 8;

export interface ElasticCarrierGeometry {
  /** Breite des eingenähten Gummibands. */
  readonly bandWidthMm: Mm;
  /** Fertige/Netto-Trägerhöhe; gleichzeitig reservierte Layout-Höhe. */
  readonly netHeightMm: Mm;
  /** Zuschnitthöhe inklusive beidseitiger Nahtzugabe. */
  cutHeightMm(seamAllowanceMm: number): Mm;
}

/**
 * M04 — kanonische Trägergeometrie.
 *
 * Der frühere Footprint `max(26, bandbreite + 14)` war 14 mm niedriger als das
 * tatsächliche Schnittteil `max(40, bandbreite + 28)`. Der Zuschnitt ist die
 * konstruktive Untergrenze: zwei Lagen Trägerstoff plus beidseitiger
 * Wend-/Nahtraum. Dieselbe Funktion speist deshalb Footprint, Zuschnitt,
 * Parametrik und V-M04-04.
 */
export function elasticCarrierGeometry(p: Params): ElasticCarrierGeometry {
  const bandWidth = Math.max(0, Math.round(num(p.bandbreite, 12)));
  const netHeight = Math.max(40, bandWidth + 28);
  return {
    bandWidthMm: mm(bandWidth),
    netHeightMm: mm(netHeight),
    cutHeightMm: (seamAllowanceMm: number): Mm =>
      mm(netHeight + 2 * Math.max(0, Math.round(seamAllowanceMm))),
  };
}

export interface SectionLayout {
  /** Anzahl der Fächer nach Normalisierung. */
  readonly sections: number;
  /** Exakter, ungerundeter Fachpitch. */
  readonly pitchExactMm: number;
  /** Nur für die Anzeige gerundeter Fachpitch. */
  readonly pitchDisplayMm: number;
  /** Gesamtbreite des Moduls (Bezugsgröße für required/usable). */
  readonly usableWidthMm: number;
  /** Breite nach Abzug der Stege; Grundlage des Fachpitchs. */
  readonly netWidthMm: number;
  /** Benötigte Gesamtbreite für `sections` Fächer mit Mindestpitch. */
  readonly requiredWidthMm: number;
  /** Größte zulässige Fächerzahl bei der aktuellen Breite. */
  readonly maxSectionsAtWidth: number;
  /** Breitenbedingung; Höhen-/Kontextbedingungen werden separat geprüft. */
  readonly fitsWidth: boolean;
}

/**
 * Geteilte Fachgeometrie für M02 und M12.
 *
 * Die Validierung verwendet ausschließlich `pitchExactMm`. Gerundet wird nur
 * `pitchDisplayMm`. `requiredWidthMm` und `usableWidthMm` beziehen sich
 * beide auf die Gesamtbreite inklusive Stege, sodass gilt:
 *
 *   fitsWidth === requiredWidthMm <= usableWidthMm
 *               === pitchExactMm >= minPitchMm.
 *
 * Damit kann ein gerundeter Pitch von 15 mm bei exakt 14,5 mm nicht mehr
 * `fits=true` liefern, während die ungerundete Regel blockiert.
 */
export function dividedSectionLayout(input: {
  readonly widthMm: number;
  readonly sections: number;
  readonly gapMm?: number;
  readonly minPitchMm?: number;
  readonly minSections?: number;
  readonly maxSections?: number;
}): SectionLayout {
  const minPitch = Math.max(1, input.minPitchMm ?? PRACTICE.minSectionMm);
  const minSections = Math.max(1, Math.round(input.minSections ?? 1));
  const maxSections = Math.max(minSections, Math.round(input.maxSections ?? 12));
  const sections = Math.min(maxSections, Math.max(minSections, Math.round(input.sections)));
  const width = Math.max(0, input.widthMm);
  const gap = Math.max(0, input.gapMm ?? 0);
  const net = Math.max(0, width - (sections - 1) * gap);
  const pitchExact = net / sections;
  const required = sections * minPitch + (sections - 1) * gap;
  const maxAtWidth = Math.max(
    0,
    Math.floor((width + gap + 1e-9) / (minPitch + gap)),
  );
  return {
    sections,
    pitchExactMm: pitchExact,
    pitchDisplayMm: Math.round(pitchExact),
    usableWidthMm: width,
    netWidthMm: net,
    requiredWidthMm: required,
    maxSectionsAtWidth: Math.min(maxSections, maxAtWidth),
    fitsWidth: pitchExact + 1e-9 >= minPitch,
  };
}
