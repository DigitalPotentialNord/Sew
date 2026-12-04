/**
 * Kanonische Layout-Fußabdrücke aller Modultypen.
 *
 * Die fertige, von einem Modul in der Design-Fläche belegte Fläche ist eine
 * eigenständige physikalische Größe. Sie darf weder aus dem Zuschnittteil noch
 * aus einer Kapazitätsformel ein zweites Mal abgeleitet werden. Dieses Modul
 * ist deshalb die einzige Quelle für `ModuleDef.width/height`,
 * `ParametricEvaluation.outerWidthMm/outerHeightMm` und alle Layoutprüfungen.
 *
 * Reine Funktionen — kein React, kein DOM, keine Zeit, kein Zufall.
 */
import { mm, type Mm } from './geometry';
import {
  contentDepthMm,
  depthExpandedWidthMm,
  elasticCarrierGeometry,
} from './module-geometry';
import { PRACTICE } from './practice';
import type { ModuleTypeId, Params } from './types';

const num = (p: Params, key: string, fallback = 0): number => {
  const v = p[key];
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
};
const str = (p: Params, key: string, fallback = ''): string => {
  const v = p[key];
  return typeof v === 'string' ? v : fallback;
};

/** Nadelkanalbreite nach Bündelart; früher in `modules.ts` und `parametric.ts` getrennt. */
export function needleChannelWidthMm(p: Params): Mm {
  const staerke = num(p, 'nadelstaerke', 4);
  const paare = Math.max(1, Math.round(num(p, 'paare', 1)));
  const buendel = str(p, 'buendel', 'paar');
  if (buendel === 'nadelspiel') {
    const perSet = Math.ceil(staerke * 2.2 + 2 * PRACTICE.needleClearanceMm + 2);
    return mm(Math.round(paare * perSet + 2 * PRACTICE.channelEdgeSeamMm));
  }
  if (buendel === 'einzel') {
    const perSingle = Math.ceil(staerke * 1.15 + 2 * PRACTICE.needleClearanceMm);
    return mm(Math.round(paare * perSingle + 2 * PRACTICE.channelEdgeSeamMm));
  }
  return mm(Math.round(paare * (staerke + 2 * PRACTICE.needleClearanceMm) + 2 * PRACTICE.channelEdgeSeamMm));
}

/** Nadelkanalhöhe = nutzbare Nadellänge + Einstecktiefe/Zugabe. */
export function needleChannelHeightMm(p: Params): Mm {
  return mm(Math.round(num(p, 'nadellaenge', 200) + num(p, 'zugabe', 14)));
}

/** M18 — Gesamthöhe der gestaffelten Fächer. */
export function tieredPocketHeightMm(p: Params): Mm {
  const stufen = Math.round(Math.min(4, Math.max(2, num(p, 'stufen', 3))));
  const frontH = num(p, 'vorderHoehe', 68);
  const step = num(p, 'stufenVersatz', 24);
  return mm(Math.round(frontH + (stufen - 1) * step));
}

/** M20 — Griff-Footprint an der Außenkante. */
export function handleFootprintMm(p: Params): {
  readonly w: Mm;
  readonly h: Mm;
  readonly cutLen: number;
  readonly gripSpan: number;
} {
  const art = str(p, 'griffArt', 'tragegriff');
  const bw = num(p, 'bandbreite', 22);
  const arc = num(p, 'bogenLaenge', 175);
  const gripSpan = Math.round(arc * 0.62);
  const cutLen = Math.round(arc + 2 * PRACTICE.handleAnchorTabMm);
  const w = art === 'tragegriff' ? mm(Math.round(Math.min(160, Math.max(85, arc * 0.6)))) : mm(Math.max(28, bw + 12));
  const h = mm(Math.max(26, bw + 12));
  return { w, h, cutLen, gripSpan };
}

/**
 * Fußabdruck in Design-Koordinaten. `null` bedeutet: Der Typ besitzt eine
 * spezialisierte Geometrie (M09 Ringband), deren kanonische Funktion bereits
 * von Layout und Parametrik gemeinsam verwendet wird.
 */
export function moduleFootprintMm(
  typeId: Exclude<ModuleTypeId, 'M09'>,
  p: Params,
): { readonly w: Mm; readonly h: Mm } {
  switch (typeId) {
    case 'M01':
      return { w: depthExpandedWidthMm(p, 'breite', 70), h: mm(num(p, 'hoehe', 70)) };
    case 'M02':
      return { w: mm(num(p, 'breite', 120)), h: mm(num(p, 'hoehe', 80)) };
    case 'M03':
      return { w: depthExpandedWidthMm(p, 'breite', 160), h: mm(num(p, 'hoehe', 90)) };
    case 'M04':
      return { w: mm(num(p, 'breite', 140)), h: elasticCarrierGeometry(p).netHeightMm };
    case 'M05':
      return {
        w: mm(Math.max(1, Math.round(num(p, 'anzahl', 1))) * (num(p, 'bandbreite', 20) + 16) + 16),
        h: mm(Math.max(46, Math.round(num(p, 'umfang', 70) * 0.4))),
      };
    case 'M06':
      return { w: needleChannelWidthMm(p), h: needleChannelHeightMm(p) };
    case 'M07':
      return {
        w: mm(num(p, 'bandbreite', 25) + 10),
        h: mm(Math.min(90, num(p, 'laenge', 220) / 2)),
      };
    case 'M08':
      return {
        w: mm(num(p, 'laschenBreite', 26) + 10),
        h: mm(num(p, 'laschenLaenge', 90)),
      };
    case 'M10':
      return { w: mm(num(p, 'breite', 120)), h: mm(num(p, 'hoehe', 42)) };
    case 'M11':
      return { w: mm(num(p, 'breite', 130)), h: mm(num(p, 'hoehe', 120)) };
    case 'M12':
      return { w: mm(num(p, 'breite', 90)), h: mm(num(p, 'hoehe', 120)) };
    case 'M13':
      return { w: mm(num(p, 'breite', 160)), h: mm(num(p, 'hoehe', 90)) };
    case 'M14':
      return { w: mm(num(p, 'breite', 110)), h: mm(num(p, 'hoehe', 90)) };
    case 'M15':
      return { w: mm(num(p, 'breite', 60)), h: mm(num(p, 'hoehe', 40)) };
    case 'M16':
      return { w: mm(num(p, 'breite', 60)), h: mm(num(p, 'laenge', 180)) };
    case 'M17':
      // Sichtfach: Die Tiefe wird wie bei M01/M03 als Seitenfaltenzuschnitt
      // berücksichtigt; die RV-Öffnung bleibt das Frontmaß `breite`.
      return { w: depthExpandedWidthMm(p, 'breite', 150, 'inhaltTiefe', 8), h: mm(num(p, 'hoehe', 100)) };
    case 'M18':
      return { w: mm(num(p, 'breite', 140)), h: tieredPocketHeightMm(p) };
    case 'M19':
      return {
        w: mm(24),
        h: mm(Math.max(24, num(p, 'bandbreite', 16) + 14)),
      };
    case 'M20':
      return handleFootprintMm(p);
    case 'M21':
      return { w: mm(num(p, 'breite', 150)), h: mm(num(p, 'hoehe', 130)) };
    case 'M22':
      return {
        w: mm(num(p, 'laschenBreite', 26) + PRACTICE.closureAnchorSeamMm),
        h: mm(num(p, 'laschenLaenge', 72)),
      };
    case 'M23':
      return {
        w: mm(num(p, 'laschenBreite', 30) + PRACTICE.closureAnchorSeamMm),
        h: mm(num(p, 'laschenLaenge', 74)),
      };
    case 'M24':
      return {
        w: mm(num(p, 'bandbreite', 20) + 12),
        h: mm(num(p, 'laschenLaenge', 85)),
      };
    case 'M25':
      return {
        w: mm(num(p, 'riemenBreite', 20) + 12),
        h: mm(Math.min(95, Math.max(32, Math.round(num(p, 'riemenLaenge', 120) * 0.55)))),
      };
    case 'M26':
      return {
        w: mm(num(p, 'breite', 18) + 8),
        h: mm(num(p, 'laenge', 32)),
      };
    case 'M27':
      return { w: mm(num(p, 'breite', 140)), h: mm(num(p, 'hoehe', 90)) };
  }
}

export function moduleFootprintWidthMm(
  typeId: Exclude<ModuleTypeId, 'M09'>,
  p: Params,
): Mm {
  return moduleFootprintMm(typeId, p).w;
}

export function moduleFootprintHeightMm(
  typeId: Exclude<ModuleTypeId, 'M09'>,
  p: Params,
): Mm {
  return moduleFootprintMm(typeId, p).h;
}

/** Hilfsgröße für die Zeichnung, damit Tiefe nicht als nutzbare Frontbreite erscheint. */
export function frontWidthExcludingDepthMm(p: Params, fallback: number): number {
  return Math.max(0, Math.round(num(p, 'breite', fallback)) - contentDepthMm(p));
}
