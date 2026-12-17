/**
 * Konstruktion: Project → Construction.
 * Reine Funktion, deterministisch, ohne React/Zeit/Zufall.
 * Siehe docs/engineering/system-architecture.md §4 und construction-rules.md.
 */
import { clamp, hashString, mm, rect, type Mm, type Rect } from './geometry';
import { industrialSpec, rotateEdgeAllowances } from './industrial';
import { moduleDef } from './modules';
import { evaluateModuleParametrics } from './parametric';
import { LIMITS, PRACTICE } from './practice';
import { applyFix, findingKey, fixIsClamped, isSameFixTarget } from './fixes';
import {
  anchorsFor,
  defaultAnchorId,
  designView,
  formDef,
  formSupportsPanels,
  normalizeBase,
  optBool,
  roleCompatible,
  type DesignView,
  type FormPiece,
  type Options,
} from './forms';
import { computeSpineBulk, evaluateConstruction, type ConstructionEvaluation } from './evaluation';
import {
  allowedRotationsForPiece,
  nestPieces,
  type FabricPlan,
  type NestingOptions,
  type NestingPieceInput,
  type PlacedFabricPiece,
} from './nesting';
import type {
  BaseFormId,
  Certainty,
  EdgeAllowances,
  ExtraMaterial,
  Finding,
  LayoutContext,
  MaterialKind,
  ModuleTypeId,
  ParametricEvaluation,
  Params,
  PieceSpec,
  Prim,
  Pt,
  SewingOperation,
  Side,
  SnapAnchor,
  SnapEdge,
} from './types';

import {
  computeLinearPanelLayout,
  resolveProjectPanels,
  type ConstructionMode,
  type FoldLine,
  type LinearPanelLayout,
  type PanelSpec,
} from './panels';

// ─── Projektmodell (Eingabe) ─────────────────────────────────────────────────
// v3: `Instance.side` — auf welcher Innenfläche ein Modul sitzt. Siehe
// docs/architecture/positioning-model-decision.md. Migration v2→v3 vergibt
// 'left' (nicht-destruktiv: ein v2-Projekt sieht danach genauso aus wie vorher).
export const SCHEMA_VERSION = 4;

export type { Side, ConstructionEvaluation, ConstructionMode, PanelSpec, FoldLine, LinearPanelLayout };

export interface ProjectBase {
  readonly form: BaseFormId;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly spineWidthMm: number;
  readonly cornerRadiusMm: number;
  readonly hasLining: boolean;
  /** Optionale Tiefe / Durchmesser für 3D-Bauformen (z. B. Rundetui, Dreiecketui). */
  readonly depthMm?: number;
  /** Formspezifische Konstruktions-Optionen (z. B. Bodenart, Trennerzahl, Klappenform, Kontrast). */
  readonly options?: Options;
  /** Konstruktionsart: Roll-Etui (1 Fläche) oder Falt-Etui (mehrere lineare Flächen). */
  readonly constructionMode?: ConstructionMode;
  /** Lineare Liste rechteckiger Grundflächen (1 bei Roll-Etui, ≥2 bei Falt-Etui). */
  readonly panels?: readonly PanelSpec[];
}

export interface Instance {
  readonly id: string;
  readonly typeId: ModuleTypeId;
  readonly rowId: string;
  readonly params: Params;
  readonly rotation: 0 | 90 | 180 | 270;
  readonly locked: boolean;
  /** Auf welcher Innenfläche das Modul genäht wird (v3). */
  readonly side: Side;
  /** Optionale Zuordnung zu einer bestimmten Grundfläche (Panel-ID). */
  readonly panelId?: string;
  /** Optionale freie X-Koordinate (mm, relativ zum linken Rand der eigenen Innenfläche). */
  readonly xMm?: number;
  /** Optionale freie Y-Koordinate (mm, relativ zum oberen Panelrand). */
  readonly yMm?: number;
  /** Optionaler Snap-on-Anker an der Außenkante für Außen-/Verschluss-Module. */
  readonly anchorId?: string;
}

export interface RowSpec {
  readonly id: string;
  readonly name: string;
}

export interface ProjectSettings {
  readonly seamAllowanceMm: number;
  readonly fabricWidthMm: number;
  readonly unit: 'mm' | 'cm';
  /**
   * Optionaler physischer Mindestabstand zwischen Schnittteilkonturen auf dem Stoff (mm).
   * Nicht gesetzt -> `PRACTICE.pieceGapMm` (10 mm). Gilt zusätzlich zur Nahtzugabe.
   */
  readonly pieceGapMm?: number;
}

export interface Project {
  readonly schemaVersion: number;
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly base: ProjectBase;
  readonly rows: readonly RowSpec[];
  readonly modules: readonly Instance[];
  readonly settings: ProjectSettings;
}

// ─── Ausgabe ─────────────────────────────────────────────────────────────────
export interface PlacedModule {
  readonly instanceId: string;
  readonly typeId: ModuleTypeId;
  readonly rowId: string;
  readonly side: Side;
  /** Ziel-Fläche bei panelbasierten Projekten (flächenrelative Platzierung). */
  readonly panelId?: string;
  readonly rect: Rect;
  /** Äußere Nahtzugaben-Kontur (Fertigmaß + Kanten-Nahtzugaben). */
  readonly seamRect: Rect;
  /** Welt-orientierte Kanten-Nahtzugaben (nach Rotation) in mm. */
  readonly edgeAllowances: EdgeAllowances;
  /** True, wenn das Modul eine freie 2D-Position (xMm/yMm) trägt. */
  readonly freePositioned: boolean;
  /** True, wenn das Modul ein Außen-/Snap-on-Bauteil außerhalb des Innenraums ist. */
  readonly exterior?: boolean;
  /** Aktiver Snap-on-Anker (nur für `exterior: true`). */
  readonly anchorId?: string;
  /** Außenkante des aktiven Ankers (nur für `exterior: true`). */
  readonly anchorEdge?: SnapEdge;
  /** Einnähzone auf der Kantennaht des Hauptteils in Buch-Koordinaten (für Zuschnitt-Markierung). */
  readonly seamZone?: Rect;
  readonly rotation: number;
  readonly params: Params;
  readonly locked: boolean;
  readonly prims: readonly Prim[];
  readonly summary: string;
  /** Funktional-parametrische Auswertung (Single Source of Truth für Kapazität, Grenzen, Kompatibilität). */
  readonly parametric: ParametricEvaluation;
}

/** Kanal-Füllstand einer Zeile: belegte und verfügbare Breite je FLÄCHE
 *  (Regression C) — Grundlage der Flächen-Visualisierung; `fillLeft/Right`
 *  bilden nur die erste/letzte Fläche ab und täuschen bei drei oder mehr
 *  Flächen über eine volle Mittelfläche hinweg. */
export interface ChannelFill {
  readonly key: string;
  readonly label: string;
  readonly usedMm: Mm;
  readonly availMm: Mm;
  readonly fillPct: number;
}

export interface PlacedRow {
  readonly id: string;
  readonly name: string;
  readonly rect: Rect;
  readonly fillPct: number;
  readonly fillLeftPct: number;
  readonly fillRightPct: number;
  readonly usedMm: Mm;
  /** Belegte Breite je Innenfläche (v3) — die Budgetregel gilt pro Seite. */
  readonly usedLeft: Mm;
  readonly usedRight: Mm;
  /** Nutzbare Breite je Kanal (erste/letzte Fläche) — panelbasiert unterschiedlich. */
  readonly availLeft: Mm;
  readonly availRight: Mm;
  /** Füllstand je FLÄCHE — alle Kanäle, inkl. mittlerer Flächen. */
  readonly channelFills: readonly ChannelFill[];
}

export interface ComputedPiece extends PieceSpec {
  readonly netRect: Rect;
  readonly cutRect: Rect;
  readonly radius: number;
  readonly sourceModuleId?: string;
  /** Äußeres Zuschnitt-Polygon (verschoben auf cutRect-Ursprung), wenn `poly` gesetzt ist. */
  readonly cutPoly?: readonly Pt[];
  /**
   * Falz-/Bundlinien in CUT-Koordinaten des Teils (x-Position vertikaler
   * Linien). Nur am Hauptteil (panel-aussen/panel-futter) — dort, wo der
   * Bund auf dem Stoff angezeichnet werden muss.
   */
  readonly spineLines?: readonly Mm[];
  /**
   * Aufnäh-/Platzierungsfelder der Module in CUT-Koordinaten des Hauptteils
   * (Buch-Koordinaten + Nahtzugabe-Offset), damit das Schnittmuster nicht
   * von Hand neu eingemessen werden muss.
   */
  readonly placements?: readonly { readonly rect: Rect; readonly label: string }[];
}

/** Einzelherkunft einer zusammengeführten Materialzeile (#58). */
export interface MaterialBasisPart {
  readonly amount: number;
  readonly unit: MaterialLine['unit'];
  readonly certainty: Certainty;
  readonly basisKey: string;
  readonly basisValues: Readonly<Record<string, number | string>>;
  readonly sources: readonly string[];
}

export interface MaterialLine {
  readonly kind: MaterialKind;
  readonly spec: string;
  readonly labelKey: string;
  /** Verbrauchte Menge in der Einheit von `unit`. */
  readonly amount: number;
  /** Einheit der Anzeige: Länge (mm), Fläche (m2) oder Stück (stk). */
  readonly unit: 'mm' | 'm2' | 'stk';
  /**
   * Klartext der Menge mit Einheit — EINE Stelle, damit Tabelle, Druck und
   * Export nie unterschiedlich runden. Bei Flächenmaterial steht hier die
   * Meterware („0,39 m“), nicht eine Zahl mit falscher Einheit.
   */
  readonly display?: string;
  /** Gesamtlänge bei stückweise ausgewiesener Meterware. */
  readonly totalLengthMm?: number;
  /** Kaufhinweis in Metern bei Meterware (Fläche ÷ Stoffbreite). */
  readonly meters?: number;
  readonly certainty: Certainty;
  readonly basisKey: string;
  readonly basisValues: Readonly<Record<string, number | string>>;
  readonly purchaseHintKey?: string;
  /**
   * Instanzqualifizierte Herkunft (`<modulId>:<teilId>` bzw. `<teilId>` für
   * Formteile). Gleiche Teil-IDs aus verschiedenen Modulinstanzen bleiben so
   * unterscheidbar — Aggregation darf Herkunft nie still verschlucken (#58).
   */
  readonly sources: readonly string[];
  /**
   * Einzelposten, aus denen eine zusammengeführte Zeile besteht (nur gesetzt,
   * wenn ≥ 2 Herkunftsposten zusammengeführt wurden). Die Summe ist die
   * Summe dieser Posten; Certainty ist das Minimum (estimated gewinnt).
   */
  readonly parts?: readonly MaterialBasisPart[];
}

export type { FabricPlan, PlacedFabricPiece };

export interface Construction {
  readonly projectHash: string;
  readonly practiceVersion: string;
  /** Formspezifische Design-Ansicht (Flächen, Mittelzone, Fertigmaße, RV-Kanten, Silhouette). */
  readonly design: DesignView;
  /** Lineare Panel-Konstruktion (Roll-Etui = 1 Panel, Falt-Etui = ≥2 Panels + automatische Falzkanten). */
  readonly panelLayout: LinearPanelLayout;
  /** Verfügbare Snap-on-Anker auf den Außenkanten der aktuellen Grundform. */
  readonly anchors: readonly SnapAnchor[];
  /** Einzelne Innenfläche (width × height) — Referenzmaß für Export/PDF-Label. */
  readonly flap: Rect;
  /** Volles aufgeschlagenes Mäppchen ((2·width + spine) × height) — Design-Ansicht. */
  readonly book: Rect;
  readonly rows: readonly PlacedRow[];
  readonly modules: readonly PlacedModule[];
  readonly pieces: readonly ComputedPiece[];
  readonly materials: readonly MaterialLine[];
  /** Zentraler 2D-Zuschnittplan des Hauptstoffs (Single Source of Truth für Vorschau & Export). */
  readonly fabricPlan: FabricPlan | null;
  /** Zentrale 2D-Zuschnittpläne aller Flächenmaterialien (`fabric`, `lining`, `interfacing`, `batting`, `vinyl`, `contrast`). */
  readonly fabricPlans: Readonly<Partial<Record<MaterialKind, FabricPlan>>>;
  readonly operations: readonly SewingOperation[];
  readonly findings: readonly Finding[];
  readonly evaluation: ConstructionEvaluation;
  readonly metrics: {
    readonly moduleCount: number;
    readonly pieceCount: number;
    readonly cutPieceCount: number;
    readonly fabricAreaM2: number;
    readonly seamLengthMm: number;
    readonly channelFillPct: number;
    readonly errorCount: number;
    readonly warnCount: number;
  };
}

// ─── Hilfen ──────────────────────────────────────────────────────────────────
export function effectiveSeamAllowance(p: Project): Mm {
  return mm(p.settings.seamAllowanceMm);
}

/** Ist ein Modultyp ein Außen-/Snap-on-Bauteil? */
export function isExteriorModule(typeId: ModuleTypeId): boolean {
  return Boolean(moduleDef(typeId).exterior);
}

/** Belegte Maße eines Moduls (Rotation 90/270 tauscht Breite und Höhe). */
export function occupied(inst: Instance, ctx: LayoutContext): { w: Mm; h: Mm } {
  const def = moduleDef(inst.typeId);
  const w = def.width(inst.params, ctx);
  const h = def.height(inst.params, ctx);
  return inst.rotation % 180 === 90 ? { w: h, h: w } : { w, h };
}

function baseContext(p: Project, d?: DesignView): LayoutContext {
  const dv = d ?? designView(normalizeBase(p.base));
  const availW = dv.faceW - 2 * PRACTICE.edgeMarginMm;
  return {
    channelFreeMm: mm(Math.max(0, availW)),
    panelWidthMm: mm(dv.faceW),
    panelHeightMm: mm(dv.faceH),
    rowHeightMm: mm(Math.max(0, dv.faceH - 2 * PRACTICE.edgeMarginMm)),
    seamAllowanceMm: effectiveSeamAllowance(p),
    fabricWidthMm: mm(p.settings.fabricWidthMm),
    spineWidthMm: mm(dv.spineW),
  };
}

/**
 * Prüfkontext für ein Modul: freier Platz in seiner Zeichenrichtung.
 * `drawWide` = das Modul steht quer (90°/270°), die Achsen sind getauscht.
 */
function checkContext(p: Project, d: DesignView, drawWide: boolean, freeAlongRow: number, rowRoom: number): LayoutContext {
  const base = baseContext(p, d);
  // Quer stehende Module prüfen gegen die ZEILE als Ganzes: ihre 214 mm Inhalt
  // laufen waagerecht, ihre 18 mm Dicke senkrecht. Die Restplatz-Rechnung der
  // Zeile ist Sache von V-G-01, nicht die eines einzelnen Moduls.
  const availW = Math.max(0, d.faceW - 2 * PRACTICE.edgeMarginMm);
  return drawWide
    ? { ...base, channelFreeMm: mm(rowRoom), rowHeightMm: mm(availW), rotated: true }
    : { ...base, channelFreeMm: mm(freeAlongRow), rowHeightMm: mm(rowRoom), rotated: false };
}

/** Bei 90°/270°-Drehung werden Höhen- und Breiten-Fixes vertauscht:
 *  „Mäppchen breiter machen" wird zu „Mäppchen höher machen" und umgekehrt,
 *  damit der angebotene Fix zur gedrehten Geometrie passt. */
function orientFinding(f: Finding, swap: boolean, d: DesignView): Finding {
  if (!swap || !f.fix) return f;
  if (f.fix.kind === 'widenBase') {
    const delta = Math.max(1, f.fix.toMm - d.faceW);
    return { ...f, fix: { kind: 'growHeight', toMm: Math.round(d.faceH + delta) } };
  }
  if (f.fix.kind === 'growHeight') {
    const delta = Math.max(1, f.fix.toMm - d.faceH);
    return { ...f, fix: { kind: 'widenBase', toMm: Math.round(d.faceW + delta) } };
  }
  return f;
}

/** Prüft, ob eine Instanz eine gültige freie 2D-Position (xMm/yMm) trägt (nur Innen-Module). */
export function isFreePositioned(inst: Instance): inst is Instance & { readonly xMm: number; readonly yMm: number } {
  if (moduleDef(inst.typeId).exterior) return false;
  return (
    typeof inst.xMm === 'number' &&
    Number.isFinite(inst.xMm) &&
    typeof inst.yMm === 'number' &&
    Number.isFinite(inst.yMm)
  );
}

function rectOverlap(a: Rect, b: Rect): { readonly ow: number; readonly oh: number } {
  const ow = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const oh = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return ow > 0 && oh > 0 ? { ow, oh } : { ow: 0, oh: 0 };
}

/**
 * #107/M-45: Memo für `findNonOverlappingSpot` innerhalb EINER Konstruktion.
 *
 * Die V-G-23-Schleife sucht pro verletztem Modulpaar einen Ausweichplatz für
 * dasselbe Modul. Bei 24 freien Modulen sind das 68 Aufrufe für nur 23
 * verschiedene Module — derselbe Suchlauf (bis zu ~1.100 Kandidaten ×
 * Nachbarn) lief also bis zu 4× identisch. Der Parameterraum eines Aufrufs
 * ist (Modul, dasselbe unveränderte `placedInterior`, `flapW`, `flapH`,
 * `rightOrigin`, `nz`, zwei Flags); das Ergebnis ist eine reine Funktion
 * dieser Werte. Ein Cache mit diesem Schlüssel liefert bit-identische
 * Resultate und spart den Löwenanteil der Drag-Zeit.
 */
function spotKey(
  target: PlacedModule,
  flapW: number,
  flapH: number,
  rightOrigin: number,
  nz: number,
  preferSeamClear: boolean,
  requireSeamInBounds: boolean,
  channelKey?: string,
): string {
  return `${target.instanceId}|${flapW}|${flapH}|${rightOrigin}|${nz}|${preferSeamClear ? 1 : 0}|${requireSeamInBounds ? 1 : 0}|${channelKey ?? ''}`;
}

interface SpotSearch {
  readonly cache: Map<string, { readonly side: Side; readonly xMm: number; readonly yMm: number } | null>;
}

/** Suchbereich der Ausweichplatzierung: eine Fläche (panelbasiert) oder eine Innenfläche (Legacy). */
interface SpotChannel {
  readonly key: string;
  readonly originX: number;
  readonly width: number;
  readonly height: number;
}

function findNonOverlappingSpot(
  target: PlacedModule,
  all: readonly PlacedModule[],
  flapW: number,
  flapH: number,
  rightOrigin: number,
  nz: number,
  preferSeamClear: boolean,
  requireSeamInBounds: boolean,
  search?: SpotSearch,
  channel?: SpotChannel,
): { readonly side: Side; readonly xMm: number; readonly yMm: number } | null {
  if (search) {
    const key = spotKey(target, flapW, flapH, rightOrigin, nz, preferSeamClear, requireSeamInBounds, channel?.key);
    const hit = search.cache.get(key);
    if (hit !== undefined || search.cache.has(key)) return hit ?? null;
    const value = findNonOverlappingSpotImpl(target, all, flapW, flapH, rightOrigin, nz, preferSeamClear, requireSeamInBounds, channel);
    search.cache.set(key, value);
    return value;
  }
  return findNonOverlappingSpotImpl(target, all, flapW, flapH, rightOrigin, nz, preferSeamClear, requireSeamInBounds, channel);
}

function findNonOverlappingSpotImpl(
  target: PlacedModule,
  all: readonly PlacedModule[],
  flapW: number,
  flapH: number,
  rightOrigin: number,
  nz: number,
  preferSeamClear: boolean,
  requireSeamInBounds: boolean,
  channel?: SpotChannel,
): { readonly side: Side; readonly xMm: number; readonly yMm: number } | null {
  // Panelbasiert: EIN Suchbereich — die Fläche des Targets (`channel`),
  // vorbelegt durch den Aufrufer auf gleichkanalige Module. Legacy: beide
  // Innenflächen wie bisher.
  const areas: readonly { readonly side: Side; readonly origin: number; readonly width: number; readonly height: number }[] =
    channel
      ? [{ side: target.side, origin: channel.originX, width: channel.width, height: channel.height }]
      : (target.side === 'left' ? (['left', 'right'] as const) : (['right', 'left'] as const)).map((side) => ({
          side,
          origin: side === 'right' ? rightOrigin : 0,
          width: flapW,
          height: flapH,
        }));
  const curLocalX = target.rect.x - (channel ? channel.originX : target.side === 'right' ? rightOrigin : 0);
  const curLocalY = target.rect.y;
  const ea = target.edgeAllowances;

  for (const area of areas) {
    const side = area.side;
    const origin = area.origin;
    const faceW = area.width;
    const faceH = area.height;
    const minX = requireSeamInBounds ? Math.max(PRACTICE.edgeMarginMm, ea.left) : PRACTICE.edgeMarginMm;
    const maxX = faceW - (requireSeamInBounds ? Math.max(PRACTICE.edgeMarginMm, ea.right) : PRACTICE.edgeMarginMm) - target.rect.w;
    const minY = requireSeamInBounds ? Math.max(PRACTICE.edgeMarginMm, ea.top) : PRACTICE.edgeMarginMm;
    const maxY = faceH - (requireSeamInBounds ? Math.max(PRACTICE.edgeMarginMm, ea.bottom) : PRACTICE.edgeMarginMm) - target.rect.h;
    if (maxX < minX - 0.01 || maxY < minY - 0.01) continue;

    // Im Kanal-Modus ist `all` bereits gleichkanalig vorbelegt.
    const others = channel
      ? all.filter((m) => !m.exterior && m.instanceId !== target.instanceId)
      : all.filter((m) => !m.exterior && m.side === side && m.instanceId !== target.instanceId);
    const seen = new Set<string>();
    const candidates: { x: number; y: number }[] = [];
    const push = (x: number, y: number): void => {
      const cx = Math.round(clamp(x, minX, maxX));
      const cy = Math.round(clamp(y, minY, maxY));
      const k = `${cx},${cy}`;
      if (!seen.has(k)) {
        seen.add(k);
        candidates.push({ x: cx, y: cy });
      }
    };

    push(curLocalX, curLocalY);
    push(minX, minY);
    push(maxX, minY);
    push(minX, maxY);
    push(maxX, maxY);

    // Ausweichpunkte direkt neben bestehenden Modulen (mit & ohne NZ-Puffer)
    for (const o of others) {
      const ox = o.rect.x - origin;
      const oy = o.rect.y;
      for (const pad of [nz, 2, 0]) {
        push(ox + o.rect.w + pad, curLocalY);
        push(ox - target.rect.w - pad, curLocalY);
        push(curLocalX, oy + o.rect.h + pad);
        push(curLocalX, oy - target.rect.h - pad);
        push(ox + o.rect.w + pad, oy);
        push(ox, oy + o.rect.h + pad);
      }
    }

    // Deterministisches Raster als Fallback
    const step = 12;
    for (let gy = minY; gy <= maxY; gy += step) {
      for (let gx = minX; gx <= maxX; gx += step) {
        push(gx, gy);
      }
    }

    let bestClean: { x: number; y: number; dist: number } | null = null;
    let bestAny: { x: number; y: number; dist: number } | null = null;

    // #107/M-45: Die Auswahl ist distanzbasiert (`<`-Vergleich). Ein Kandidat
    // kann also nur gewinnen, wenn seine Distanz kleiner ist als die beste
    // bisher gefundene. Sortiert man die Kandidaten aufsteigend nach Distanz
    // (bei Gleichstand in Einfügereihenfolge — dann gewinnt wie bisher der
    // zuerst gepushte Punkt, weil `<` einen späteren Gleichstand verwirft),
    // ist der ERSTE gefundene netzfreie Kandidat zwingend `bestAny`, und der
    // erste zusätzlich nahtfreie zwingend `bestClean`. Danach darf die Suche
    // abbrechen. Kein anderer Kandidat kann die Auswahl noch ändern.
    //
    // Vorher lief die Prüfung über alle ~1.100 Rasterpunkte, obwohl der
    // nächste freie Platz meist in den ersten Dutzend liegt.
    const distOf = (x: number, y: number): number =>
      side === target.side ? Math.hypot(x - curLocalX, y - curLocalY) : 10000 + y * 10 + x;
    const ordered = candidates
      .map((c, i) => ({ x: c.x, y: c.y, dist: distOf(c.x, c.y), i }))
      .sort((a, b) => a.dist - b.dist || a.i - b.i);

    for (const c of ordered) {
      if (preferSeamClear) {
        // Ohne nahtfreien Treffer bleibt `bestClean` null; die Suche muss
        // dann alle Kandidaten sehen.
        if (bestClean) break;
      } else if (bestAny) {
        break;
      }

      const worldX = origin + c.x;
      const x2 = worldX + target.rect.w;
      const y2 = c.y + target.rect.h;
      let netHit = false;
      for (const o of others) {
        // Allokationsfreier, semantisch identischer Test zu
        // `rectOverlap(...).ow > 0.5 && ...oh > 0.5`.
        const ox = o.rect.x;
        if (ox >= x2 || ox + o.rect.w <= worldX) continue;
        const oy = o.rect.y;
        if (oy >= y2 || oy + o.rect.h <= c.y) continue;
        if (Math.min(x2, ox + o.rect.w) - Math.max(worldX, ox) > 0.5 && Math.min(y2, oy + o.rect.h) - Math.max(c.y, oy) > 0.5) {
          netHit = true;
          break;
        }
      }
      if (netHit) continue;

      if (!bestAny) bestAny = { x: c.x, y: c.y, dist: c.dist };

      if (preferSeamClear) {
        const sx = worldX - ea.left;
        const sy = c.y - ea.top;
        const sx2 = sx + target.rect.w + ea.left + ea.right;
        const sy2 = sy + target.rect.h + ea.top + ea.bottom;
        let heavySeam = false;
        for (const o of others) {
          const ox = o.seamRect.x;
          if (ox >= sx2 || ox + o.seamRect.w <= sx) continue;
          const oy = o.seamRect.y;
          if (oy >= sy2 || oy + o.seamRect.h <= sy) continue;
          if (
            Math.min(Math.min(sx2, ox + o.seamRect.w) - Math.max(sx, ox), Math.min(sy2, oy + o.seamRect.h) - Math.max(sy, oy)) >
            nz + 0.5
          ) {
            heavySeam = true;
            break;
          }
        }
        if (!heavySeam && !bestClean) {
          bestClean = { x: c.x, y: c.y, dist: c.dist };
        }
      }
    }

    const pick = bestClean ?? bestAny;
    if (pick) return { side, xMm: pick.x, yMm: pick.y };
  }
  return null;
}

// ─── Außenkanten-Snap-on (Geometrie) ─────────────────────────────────────────

/**
 * Wählt für ein Außen-Modul den aktiven Snap-on-Anker:
 * 1. explizit gesetzte `inst.anchorId`, wenn an der Grundform vorhanden,
 * 2. sonst kompatibler Anker passend zu `inst.side` (rechts → fore-right / rechts, links → fore-left / links),
 * 3. sonst erster kompatibler Anker, sonst erster Anker der Form.
 */
export function resolveModuleAnchor(
  inst: Instance,
  anchors: readonly SnapAnchor[],
  d: DesignView,
): { readonly anchor: SnapAnchor | null; readonly roleMatchesAnchor: boolean; readonly formSupportsRole: boolean } {
  const def = moduleDef(inst.typeId);
  const role = def.closureRole;
  const formSupportsRole = roleCompatible(d.form, role);
  if (anchors.length === 0) {
    return { anchor: null, roleMatchesAnchor: false, formSupportsRole };
  }
  if (inst.anchorId) {
    const explicit = anchors.find((a) => a.id === inst.anchorId);
    if (explicit) {
      return {
        anchor: explicit,
        roleMatchesAnchor: Boolean(role && explicit.roles.includes(role)),
        formSupportsRole,
      };
    }
  }
  const compat = role ? anchors.filter((a) => a.roles.includes(role)) : [];
  if (compat.length > 0) {
    const wantRight = inst.side === 'right';
    const sideMatch = compat.find((a) =>
      wantRight
        ? a.edge === 'fore-right' || (a.edge === 'top' && a.x >= d.rightOrigin)
        : a.edge === 'fore-left' || (a.edge === 'top' && a.x < d.faceW),
    );
    return { anchor: sideMatch ?? compat[0]!, roleMatchesAnchor: true, formSupportsRole: true };
  }
  return { anchor: anchors[0]!, roleMatchesAnchor: false, formSupportsRole };
}

/**
 * Berechnet das echte Außen-Rechteck und die Kantennaht-Ankerzone eines
 * Außen-Moduls an `anchor`. Kein Außenkanten-Bauteil ragt in den Innenraum
 * `[0..bookW] × [0..bookH]` hinein: seine innere Kante küsst exakt die Nahtlinie.
 */
export function computeExteriorPlacement(
  anchor: SnapAnchor,
  dim: { readonly w: Mm; readonly h: Mm },
  d: DesignView,
  stackOffsetMm = 0,
): { readonly placedRect: Rect; readonly seamZone: Rect; readonly effectiveSide: Side; readonly alongEdgeMm: number } {
  const w = Number(dim.w);
  const h = Number(dim.h);
  const anchorTab = Math.min(PRACTICE.closureAnchorSeamMm, d.faceW, d.faceH);

  if (anchor.edge === 'fore-right' || anchor.edge === 'wrap') {
    const cy = clamp(anchor.y + stackOffsetMm, h / 2, Math.max(h / 2, d.bookH - h / 2));
    const y = Math.round(cy - h / 2);
    return {
      placedRect: rect(d.bookW, y, w, h),
      seamZone: rect(Math.max(d.rightOrigin, d.bookW - anchorTab), clamp(y, 0, Math.max(0, d.bookH - h)), anchorTab, Math.min(h, d.bookH)),
      effectiveSide: 'right',
      alongEdgeMm: h,
    };
  }
  if (anchor.edge === 'fore-left') {
    const cy = clamp(anchor.y + stackOffsetMm, h / 2, Math.max(h / 2, d.bookH - h / 2));
    const y = Math.round(cy - h / 2);
    return {
      placedRect: rect(-w, y, w, h),
      seamZone: rect(0, clamp(y, 0, Math.max(0, d.bookH - h)), anchorTab, Math.min(h, d.bookH)),
      effectiveSide: 'left',
      alongEdgeMm: h,
    };
  }
  if (anchor.edge === 'top') {
    // Oberkanten-Anker liegen an y = 0 mit Außennormale (0, -1):
    // das Bauteil ragt nach oben (-h .. 0) aus der Außenkante heraus.
    const cx = clamp(anchor.x + stackOffsetMm, w / 2, Math.max(w / 2, d.bookW - w / 2));
    const x = Math.round(cx - w / 2);
    const side: Side = cx >= d.rightOrigin ? 'right' : 'left';
    return {
      placedRect: rect(x, -h, w, h),
      seamZone: rect(clamp(x, 0, Math.max(0, d.bookW - w)), 0, Math.min(w, d.bookW), anchorTab),
      effectiveSide: side,
      alongEdgeMm: w,
    };
  }
  if (anchor.edge === 'bottom') {
    const cx = clamp(anchor.x + stackOffsetMm, w / 2, Math.max(w / 2, d.bookW - w / 2));
    const x = Math.round(cx - w / 2);
    const side: Side = cx >= d.rightOrigin ? 'right' : 'left';
    return {
      placedRect: rect(x, d.bookH, w, h),
      seamZone: rect(clamp(x, 0, Math.max(0, d.bookW - w)), Math.max(0, d.bookH - anchorTab), Math.min(w, d.bookW), anchorTab),
      effectiveSide: side,
      alongEdgeMm: w,
    };
  }
  // `surface` (Überschlagklappe auf der Außenseite der Vorderfläche):
  // Der Verschluss sitzt mittig an der Klappenspitze auf der Außenseite, nicht im Innenfutter.
  const cx = clamp(anchor.x + stackOffsetMm, d.rightOrigin + w / 2, Math.max(d.rightOrigin + w / 2, d.bookW - w / 2));
  const cy = clamp(anchor.y, h / 2, Math.max(h / 2, d.bookH - h / 2));
  const x = Math.round(cx - w / 2);
  const y = Math.round(cy - h / 2);
  return {
    placedRect: rect(x, y, w, h),
    seamZone: rect(x, y, w, h),
    effectiveSide: cx >= d.rightOrigin ? 'right' : 'left',
    alongEdgeMm: w,
  };
}

/**
 * Die Parametrik rechnet in lokalen Modulachsen (Kapazität/Fit), die Anzeige
 * soll dagegen das platzierte Außenmaß beschreiben. Bei 90°/270° werden nur
 * die beiden Außenmaße getauscht; Kapazitäts- und Regelwerte bleiben in ihrer
 * jeweiligen fachlichen Achse.
 */
function orientParametricOuter(pe: ParametricEvaluation, rotation: number): ParametricEvaluation {
  return rotation % 180 === 90
    ? { ...pe, outerWidthMm: pe.outerHeightMm, outerHeightMm: pe.outerWidthMm }
    : pe;
}

// ─── Layout ──────────────────────────────────────────────────────────────────
// Innen-Module werden je Innenfläche (`side`) platziert: linke Module auf [0, faceW],
// rechte auf [rightOrigin, bookW]. Außen-Module (`def.exterior`) werden an den
// geometrischen Snap-on-Ankern (`anchorsFor(base)`) außerhalb des Innenraums montiert.
function layout(
  p: Project,
  normBase: ProjectBase,
  d: DesignView,
  anchors: readonly SnapAnchor[],
): { rows: PlacedRow[]; modules: PlacedModule[]; findings: Finding[] } {
  const findings: Finding[] = [];
  const fDef = formDef(normBase.form);
  const formFindings = fDef.validate(normBase, d);
  // Panelbasiert: `widthMm`/`heightMm` sind die Panel-Summe bzw. max. Höhe —
  // die Einzelmaß-Prüfung der Form (z. B. Roll-Breite 80–300) greift nicht auf
  // die Summe. Panel-Grenzen prüft `panelSpecSchema` beim Import.
  if (normBase.panels && normBase.panels.length > 0) {
    findings.push(
      ...formFindings.filter(
        (f) =>
          !(
            f.ruleId === 'V-G-32' &&
            f.fix !== undefined &&
            f.fix.kind === 'setBaseDim' &&
            (f.fix.key === 'widthMm' || f.fix.key === 'heightMm')
          ),
      ),
    );
  } else {
    findings.push(...formFindings);
  }

  const availW = Math.max(0, d.faceW - 2 * PRACTICE.edgeMarginMm);
  const availH = Math.max(0, d.faceH - 2 * PRACTICE.edgeMarginMm);
  const nz = effectiveSeamAllowance(p);
  const flapW = d.faceW;
  const flapH = d.faceH;
  const rightOrigin = d.rightOrigin;

  // ── Platzierungskanäle (Regression C: flächenrelative Modulposition) ──────
  // Bei expliziten Panels ist JEDES Panel ein eigener Kanal: `panelId` hat
  // Vorrang, sonst leitet `side` die Ziel-Fläche ab (links → erste, rechts →
  // letzte; bei einer Fläche beide auf dasselbe Panel). Ohne Panels gelten die
  // beiden Innenflächen links/rechts wie bisher — aber nur, wenn es über-
  // haupt eine rechte Hälfte gibt (neues Roll-Etui: eine Matte, kein rechter
  // Kanal).
  // Ein Prädikat für alle (forms.ts) — sonst trennen sich Geometrie
  // (`designView`) und Kanäle bei Formen, die keine Flächen-Kette kennen.
  const panelCapable = formSupportsPanels(normBase.form);
  const panelRects =
    panelCapable && normBase.panels && normBase.panels.length > 0
      ? computeLinearPanelLayout(normBase.panels, normBase.constructionMode).panels
      : null;
  const rightHalfExists = rightOrigin < d.bookW - 0.5;

  interface LayoutChannel {
    readonly key: string;
    readonly originX: number;
    readonly width: number;
    readonly height: number;
    readonly panelId?: string;
    readonly label: string;
  }
  const channelOf = (inst: { readonly side: Side; readonly panelId?: string }): LayoutChannel => {
    if (panelRects) {
      if (inst.panelId) {
        const hit = panelRects.find((pp) => pp.id === inst.panelId);
        if (hit) {
          return {
            key: hit.id,
            originX: hit.rect.x,
            width: hit.widthMm,
            height: hit.heightMm,
            panelId: hit.id,
            label: hit.name,
          };
        }
      }
      const idx = inst.side === 'right' ? panelRects.length - 1 : 0;
      const p0 = panelRects[idx]!;
      return {
        key: p0.id,
        originX: p0.rect.x,
        width: p0.widthMm,
        height: p0.heightMm,
        panelId: p0.id,
        label: p0.name,
      };
    }
    if (inst.side === 'right' && rightHalfExists) {
      return { key: 'right', originX: rightOrigin, width: d.faceW, height: d.faceH, label: 'rechts' };
    }
    return { key: 'left', originX: 0, width: d.faceW, height: d.faceH, label: 'links' };
  };
  const channelOfPlaced = (pm: { readonly side: Side; readonly panelId?: string }): LayoutChannel =>
    channelOf(pm);

  const ctx0 = baseContext(p, d);

  const interiorModules = p.modules.filter((m) => !moduleDef(m.typeId).exterior);
  const exteriorModules = p.modules.filter((m) => Boolean(moduleDef(m.typeId).exterior));

  // 1. Rohe Modulmaße je Zeile (ausschließlich Innen-Module!)
  const raw = p.rows.map((row) => {
    const insts = interiorModules.filter((m) => m.rowId === row.id);
    const dims = insts.map((inst) => ({ inst, dim: occupied(inst, ctx0), free: isFreePositioned(inst) }));
    const rowDims = dims.filter((x) => !x.free);
    const freeDims = dims.filter((x) => x.free);
    const height = rowDims.reduce((acc, x) => Math.max(acc, x.dim.h), 0);
    return { row, insts, dims, rowDims, freeDims, height };
  });

  const totalHeight = raw.reduce((acc, r) => acc + r.height, 0);
  const overflowH = Math.max(0, totalHeight - availH);

  // 2. Innen-Module platzieren
  let y = PRACTICE.edgeMarginMm;
  const placedRows: PlacedRow[] = [];
  const placedModules: PlacedModule[] = [];
  let hasAnyFree = false;

  const placeInterior = (
    inst: Instance,
    dim: { w: Mm; h: Mm },
    rowId: string,
    rowName: string,
    worldX: number,
    worldY: number,
    free: boolean,
    freeAlongRow: number,
    rowRoom: number,
    panelId?: string,
  ): void => {
    const def = moduleDef(inst.typeId);
    const swap = inst.rotation % 180 === 90;
    const checkCtx = checkContext(p, d, swap, freeAlongRow, rowRoom);
    const rectPlaced = rect(worldX, worldY, dim.w, dim.h);
    const localAllowances = industrialSpec(inst.typeId).edgeAllowances(inst.params, nz);
    const worldAllowances = rotateEdgeAllowances(localAllowances, inst.rotation);
    const seamRect = rect(
      rectPlaced.x - worldAllowances.left,
      rectPlaced.y - worldAllowances.top,
      rectPlaced.w + worldAllowances.left + worldAllowances.right,
      rectPlaced.h + worldAllowances.top + worldAllowances.bottom,
    );

    const drawW = swap ? dim.h : dim.w;
    const drawH = swap ? dim.w : dim.h;
    placedModules.push({
      instanceId: inst.id,
      typeId: inst.typeId,
      rowId,
      side: inst.side,
      ...(panelId !== undefined ? { panelId } : {}),
      rect: rectPlaced,
      seamRect,
      edgeAllowances: worldAllowances,
      freePositioned: free,
      exterior: false,
      rotation: inst.rotation,
      params: inst.params,
      locked: inst.locked,
      prims: def.draw(inst.params, drawW, drawH),
      summary: def.summary(inst.params),
      parametric: orientParametricOuter(
        evaluateModuleParametrics(inst.typeId, inst.params, checkCtx),
        inst.rotation,
      ),
    });

    findings.push(...def.validate(inst.params, checkCtx, inst.id).map((f) => orientFinding(f, swap, d)));

    if (swap && def.grainSensitive) {
      findings.push({
        ruleId: 'V-G-11',
        severity: 'error',
        subject: { kind: 'module', id: inst.id },
        values: { typ: inst.typeId, winkel: inst.rotation },
        fix: { kind: 'setRotation', moduleId: inst.id, rotation: 0 },
        dismissible: false,
      });
    }

    if (dim.h > rowRoom) {
      findings.push({
        ruleId: 'V-G-14',
        severity: 'error',
        subject: { kind: 'module', id: inst.id },
        values: {
          typ: inst.typeId,
          hoehe: Math.round(dim.h),
          zeile: rowName,
          zeilenhoehe: Math.round(rowRoom),
          ueberhang: Math.round(dim.h - rowRoom),
        },
        fix: { kind: 'growHeight', toMm: Math.round(flapH + (dim.h - rowRoom)) },
        dismissible: false,
      });
    } else if (panelId !== undefined) {
      // Flächen-Höhe (Regression C/E): Die Zeile ist global, die Fläche nicht.
      // Ein Modul auf einer niedrigeren Fläche darf deren Unterkante nicht
      // überschreiten — sonst stille Überschneidung ohne Finding (INV-17).
      const panelH = allChannels.find((x) => x.key === panelId)?.height ?? d.faceH;
      const bottom = panelH - PRACTICE.edgeMarginMm;
      if (panelH < d.faceH && worldY + dim.h > bottom + 0.5) {
        findings.push({
          ruleId: 'V-G-14',
          severity: 'error',
          subject: { kind: 'module', id: inst.id },
          values: {
            typ: inst.typeId,
            hoehe: Math.round(dim.h),
            zeile: rowName,
            zeilenhoehe: Math.round(Math.max(0, panelH - 2 * PRACTICE.edgeMarginMm)),
            ueberhang: Math.round(worldY + dim.h - bottom),
          },
          fix: { kind: 'growHeight', toMm: Math.round(Math.min(450, worldY + dim.h + PRACTICE.edgeMarginMm)) },
          dismissible: false,
        });
      }
    }
  };

  // Kanalbelegung je Zeile — Grundlage für V-G-01 (Budgetregel pro Fläche).
  const rowChannelUsage: {
    readonly rowId: string;
    readonly rowName: string;
    readonly usedByChannel: ReadonlyMap<string, number>;
  }[] = [];
  const allChannels: readonly LayoutChannel[] = panelRects
    ? panelRects.map((pp) => ({
        key: pp.id,
        originX: pp.rect.x,
        width: pp.widthMm,
        height: pp.heightMm,
        panelId: pp.id,
        label: pp.name,
      }))
    : rightHalfExists
      ? [
          { key: 'left', originX: 0, width: d.faceW, height: d.faceH, label: 'links' },
          { key: 'right', originX: rightOrigin, width: d.faceW, height: d.faceH, label: 'rechts' },
        ]
      : [{ key: 'left', originX: 0, width: d.faceW, height: d.faceH, label: 'links' }];
  const firstChannel = allChannels[0]!;
  const lastChannel = allChannels[allChannels.length - 1]!;

  for (const r of raw) {
    const othersH = totalHeight - r.height;
    const rowRoom = Math.max(0, availH - othersH);

    // Belegung je Kanal aus den zeilengepackten Modulen (freie Module zählen
    // nicht in die Einfügereihenfolge — wie bisher side-basiert).
    const usedByChannel = new Map<string, number>();
    for (const { inst, dim } of r.rowDims) {
      const ch = channelOf(inst);
      usedByChannel.set(ch.key, (usedByChannel.get(ch.key) ?? 0) + dim.w);
    }
    rowChannelUsage.push({ rowId: r.row.id, rowName: r.row.name, usedByChannel });
    const cursorByChannel = new Map<string, number>();

    for (const { inst, dim, free } of r.dims) {
      const ch = channelOf(inst);
      const chanAvail = Math.max(0, ch.width - 2 * PRACTICE.edgeMarginMm);
      if (free && isFreePositioned(inst)) {
        hasAnyFree = true;
        // Flächenrelativ (Regression C): xMm bezieht sich auf den linken
        // Rand des eigenen Panels — nicht auf ein globales rightOrigin.
        const worldX = ch.originX + inst.xMm;
        placeInterior(inst, dim, r.row.id, r.row.name, worldX, inst.yMm, true, chanAvail, availH, ch.panelId);
      } else {
        const usedCh = usedByChannel.get(ch.key) ?? 0;
        const freeAlongRow = Math.max(0, chanAvail - (usedCh - dim.w));
        let cursor = cursorByChannel.get(ch.key);
        if (cursor === undefined) cursor = ch.originX + PRACTICE.edgeMarginMm;
        placeInterior(inst, dim, r.row.id, r.row.name, cursor, y, false, freeAlongRow, rowRoom, ch.panelId);
        cursorByChannel.set(ch.key, cursor + dim.w);
      }
    }

    // Belegung der ersten/letzten Fläche (UI-Füllung, Evaluation, Drop).
    // Bei nur EINEM Kanal (Roll-Etui) gibt es keine zweite Hälfte: usedRight = 0.
    const usedLeft = usedByChannel.get(firstChannel.key) ?? 0;
    const usedRight = lastChannel.key !== firstChannel.key ? (usedByChannel.get(lastChannel.key) ?? 0) : 0;
    const usedMm = mm(Math.max(0, ...allChannels.map((ch) => usedByChannel.get(ch.key) ?? 0)));
    let fillPct = 0;
    for (const ch of allChannels) {
      const used = usedByChannel.get(ch.key) ?? 0;
      const avail = Math.max(0, ch.width - 2 * PRACTICE.edgeMarginMm);
      if (avail > 0) fillPct = Math.max(fillPct, Math.round((used / avail) * 100));
    }
    const fillLeftPct = availW > 0 ? Math.round((usedLeft / availW) * 100) : 0;
    const fillRightPct = availW > 0 ? Math.round((usedRight / availW) * 100) : 0;
    placedRows.push({
      id: r.row.id,
      name: r.row.name,
      rect: rect(PRACTICE.edgeMarginMm, y, availW, Math.max(r.height, 1)),
      fillPct,
      fillLeftPct,
      fillRightPct,
      usedMm,
      usedLeft: mm(usedLeft),
      usedRight: mm(usedRight),
      availLeft: mm(Math.max(0, firstChannel.width - 2 * PRACTICE.edgeMarginMm)),
      availRight: mm(Math.max(0, lastChannel.width - 2 * PRACTICE.edgeMarginMm)),
      // Regression C: vollständige Flächen-Liste (auch Mittelflächen).
      channelFills: allChannels.map((ch) => {
        const avail = Math.max(0, ch.width - 2 * PRACTICE.edgeMarginMm);
        const used = usedByChannel.get(ch.key) ?? 0;
        return {
          key: ch.key,
          label: ch.label,
          usedMm: mm(used),
          availMm: mm(avail),
          fillPct: avail > 0 ? Math.round((used / avail) * 100) : 0,
        };
      }),
    });
    y += r.height;
  }

  if (hasAnyFree) {
    placedModules.sort(
      (a, b) =>
        (a.side === b.side ? 0 : a.side === 'left' ? -1 : 1) ||
        Math.round(a.rect.y / 14) - Math.round(b.rect.y / 14) ||
        a.rect.x - b.rect.x ||
        a.instanceId.localeCompare(b.instanceId),
    );
  }

  // 2b. Außen-/Snap-on-Module an den Außenkanten-Ankern platzieren
  const byAnchor = new Map<string, { inst: Instance; anchor: SnapAnchor; dim: { w: Mm; h: Mm }; roleOk: boolean; formOk: boolean }[]>();
  for (const inst of exteriorModules) {
    const dim = occupied(inst, ctx0);
    const resolved = resolveModuleAnchor(inst, anchors, d);
    if (!resolved.anchor) {
      findings.push({
        ruleId: 'V-G-35',
        severity: 'error',
        subject: { kind: 'module', id: inst.id },
        values: { typ: inst.typeId, form: fDef.nameKey, anker: 0 },
        fix: { kind: 'removeModule', moduleId: inst.id },
        dismissible: false,
      });
      continue;
    }
    const list = byAnchor.get(resolved.anchor.id) ?? [];
    list.push({ inst, anchor: resolved.anchor, dim, roleOk: resolved.roleMatchesAnchor, formOk: resolved.formSupportsRole });
    byAnchor.set(resolved.anchor.id, list);
  }

  for (const [, group] of byAnchor) {
    const anchorEdge = group[0]!.anchor.edge;
    const isVerticalEdge = anchorEdge === 'fore-left' || anchorEdge === 'fore-right' || anchorEdge === 'wrap';
    const gap = 8;
    const orientedDims = group.map((g) => {
      // M20 (Tragegriff) hat `w` als Spannweite entlang der Kante und `h` als Bogenhöhe;
      // an einer senkrechten Außenkante verläuft die Griff-Spannweite entlang Y (`h`) und ragt entlang X (`w`) aus.
      const autoTranspose = g.inst.typeId === 'M20' && isVerticalEdge && g.inst.rotation % 180 === 0;
      const effDim = autoTranspose ? { w: g.dim.h, h: g.dim.w } : g.dim;
      const effRot = (autoTranspose ? ((g.inst.rotation + 90) % 360) : g.inst.rotation) as 0 | 90 | 180 | 270;
      return { ...g, effDim, effRot };
    });
    const totalSpan = orientedDims.reduce((s, g) => s + (isVerticalEdge ? g.effDim.h : g.effDim.w), 0) + Math.max(0, orientedDims.length - 1) * gap;
    const cornerSafeForGroup = Math.max(PRACTICE.edgeMarginMm, normBase.cornerRadiusMm);
    const maxEdgeSpan = Math.max(0, (isVerticalEdge ? d.bookH : flapW) - 2 * cornerSafeForGroup);

    if (orientedDims.length > 1) {
      const overflowGroup = totalSpan > maxEdgeSpan + 0.5;
      const extraEntry = orientedDims[orientedDims.length - 1]!;
      const extraDef = moduleDef(extraEntry.inst.typeId);
      const usedAnchorIds = new Set(exteriorModules.map((m) => resolveModuleAnchor(m, anchors, d).anchor?.id).filter(Boolean));
      const freeCompat = extraDef.closureRole
        ? anchors.find((a) => a.id !== extraEntry.anchor.id && a.roles.includes(extraDef.closureRole!) && !usedAnchorIds.has(a.id))
        : undefined;
      findings.push({
        ruleId: 'V-G-37',
        severity: overflowGroup ? 'error' : 'warn',
        subject: { kind: 'module', id: extraEntry.inst.id },
        values: {
          mass: Math.round(totalSpan),
          kante: Math.round(maxEdgeSpan),
        },
        fix: freeCompat ? { kind: 'setAnchor', moduleId: extraEntry.inst.id, anchorId: freeCompat.id } : { kind: 'removeModule', moduleId: extraEntry.inst.id },
        dismissible: !overflowGroup,
      });
    }

    let cursor = -totalSpan / 2;

    for (const { inst, anchor, effDim, effRot, roleOk, formOk } of orientedDims) {
      const def = moduleDef(inst.typeId);
      const swap = effRot % 180 === 90;
      const span = isVerticalEdge ? effDim.h : effDim.w;
      const centerOffset = orientedDims.length > 1 ? cursor + span / 2 : 0;
      cursor += span + gap;

      const ext = computeExteriorPlacement(anchor, effDim, d, centerOffset);
      const localAllowances = industrialSpec(inst.typeId).edgeAllowances(inst.params, nz);
      const worldAllowances = rotateEdgeAllowances(localAllowances, effRot);
      const seamRect = rect(
        ext.placedRect.x - worldAllowances.left,
        ext.placedRect.y - worldAllowances.top,
        ext.placedRect.w + worldAllowances.left + worldAllowances.right,
        ext.placedRect.h + worldAllowances.top + worldAllowances.bottom,
      );

      // Außen-Module haben volle Kantenfreiheit in ihrer Auskragungsrichtung;
      // entlang der Kante begrenzt die Kantenlänge (Höhe bzw. Breite) die Baugröße.
      const edgeLimitMm = isVerticalEdge ? Math.max(0, flapH - 2 * PRACTICE.edgeMarginMm) : Math.max(0, flapW - 2 * PRACTICE.edgeMarginMm);
      const extCtx: LayoutContext = {
        ...ctx0,
        channelFreeMm: mm(Math.max(effDim.w, effDim.h, availW)),
        rowHeightMm: mm(Math.max(edgeLimitMm, anchorEdge === 'surface' ? Math.max(effDim.h, flapH - 2 * PRACTICE.edgeMarginMm) : 20)),
      };

      const drawW = swap ? effDim.h : effDim.w;
      const drawH = swap ? effDim.w : effDim.h;
      placedModules.push({
        instanceId: inst.id,
        typeId: inst.typeId,
        rowId: inst.rowId,
        side: ext.effectiveSide,
        rect: ext.placedRect,
        seamRect,
        edgeAllowances: worldAllowances,
        freePositioned: false,
        exterior: true,
        anchorId: anchor.id,
        anchorEdge: anchor.edge,
        seamZone: ext.seamZone,
        rotation: effRot,
        params: inst.params,
        locked: inst.locked,
        prims: def.draw(inst.params, drawW, drawH),
        summary: def.summary(inst.params),
        parametric: orientParametricOuter(
          evaluateModuleParametrics(inst.typeId, inst.params, extCtx),
          effRot,
        ),
      });

      findings.push(...def.validate(inst.params, extCtx, inst.id).map((f) => orientFinding(f, swap, d)));

      // V-G-35: Verschlusstyp ist mit dieser Grundform oder diesem Anker inkompatibel
      if (!roleOk) {
        const compatAnchor = defaultAnchorId(normBase.form, def.closureRole, anchors);
        const fix: Finding['fix'] =
          formOk && compatAnchor
            ? { kind: 'setAnchor', moduleId: inst.id, anchorId: compatAnchor }
            : { kind: 'removeModule', moduleId: inst.id };
        findings.push({
          ruleId: 'V-G-35',
          severity: 'error',
          subject: { kind: 'module', id: inst.id },
          values: { typ: inst.typeId, form: fDef.nameKey, anker: anchors.length },
          fix,
          dismissible: false,
        });
      }

      // V-G-36: Außen-Bauteil breiter/höher als die tragende Außenkante (inkl. Eckenradius)
      const cornerSafe = Math.max(PRACTICE.edgeMarginMm, normBase.cornerRadiusMm);
      const maxAlongEdge = Math.max(0, (isVerticalEdge ? d.bookH : flapW) - 2 * cornerSafe);
      if (ext.alongEdgeMm > maxAlongEdge + 0.5) {
        const needed = Math.ceil(ext.alongEdgeMm + 2 * cornerSafe);
        findings.push({
          ruleId: 'V-G-36',
          severity: 'error',
          subject: { kind: 'module', id: inst.id },
          values: {
            typ: inst.typeId,
            mass: Math.round(ext.alongEdgeMm),
            kante: Math.round(maxAlongEdge),
          },
          fix: isVerticalEdge ? { kind: 'growHeight', toMm: needed } : { kind: 'widenBase', toMm: needed },
          dismissible: false,
        });
      }
    }
  }

  // 3. Globale Regeln — Kanalüberlauf PRO FLÄCHE (V-G-01) für zeilengepackte
  // Innen-Module. Panelbasiert prüft jeder Kanal seine eigene Breite; ohne
  // Panels gelten weiterhin die beiden Innenflächen.
  const rowOverflowSide = new Set<string>();
  for (const rc of rowChannelUsage) {
    for (const ch of allChannels) {
      const usedSide = rc.usedByChannel.get(ch.key) ?? 0;
      const chanAvail = Math.max(0, ch.width - 2 * PRACTICE.edgeMarginMm);
      if (usedSide > chanAvail) {
        rowOverflowSide.add(`${rc.rowId}:${ch.key}`);
        findings.push({
          ruleId: 'V-G-01',
          severity: 'error',
          subject: { kind: 'panel' },
          values: {
            zeile: rc.rowName,
            seite: ch.label,
            belegt: Math.round(usedSide),
            verfuegbar: Math.round(chanAvail),
            fehlt: Math.round(usedSide - chanAvail),
          },
          // Panelbasiert: die Fläche selbst wächst (widthMm = Σ panels bleibt
          // erhalten); ohne Panels wie bisher die Formbreite.
          fix: ch.panelId
            ? { kind: 'widenBase', toMm: Math.round(ch.width + (usedSide - chanAvail)), panelId: ch.panelId }
            : { kind: 'widenBase', toMm: Math.round(flapW + (usedSide - availW)) },
          dismissible: false,
        });
      }
    }
  }

  if (overflowH > 0) {
    findings.push({
      ruleId: 'V-G-13',
      severity: 'error',
      subject: { kind: 'panel' },
      values: {
        benoetigt: Math.round(totalHeight),
        verfuegbar: Math.round(availH),
        fehlt: Math.round(overflowH),
      },
      fix: { kind: 'growHeight', toMm: Math.round(flapH + overflowH) },
      dismissible: false,
    });
  }

  // 3b. Freie 2D- & Nahtzugaben-Regeln (V-G-21 .. V-G-24) für Innen-Module
  const placedInterior = placedModules.filter((m) => !m.exterior);
  const spotSearch: SpotSearch = { cache: new Map() };
  const outOfBoundsIds = new Set<string>();

  // Kanal-Helper: Suchbereich und Nachbarschaft sind bei panelbasierten
  // Projekten die FLÄCHE des Moduls (flächenrelativ), sonst die Innenfläche.
  const spotChannelOf = (pm: PlacedModule): SpotChannel | undefined => {
    if (!panelRects) return undefined;
    const ch = channelOfPlaced(pm);
    return { key: ch.key, originX: ch.originX, width: ch.width, height: ch.height };
  };
  const sameChannelModules = (pm: PlacedModule): readonly PlacedModule[] =>
    panelRects ? placedInterior.filter((m) => channelOfPlaced(m).key === channelOfPlaced(pm).key) : placedInterior;
  /** widenBase-Fix: panelbasiert wächst DIE Fläche des Moduls, sonst die Form. */
  const widenFixFor = (pm: PlacedModule, extraMm: number): Finding['fix'] => {
    const ch = channelOfPlaced(pm);
    return ch.panelId
      ? { kind: 'widenBase', toMm: Math.round(ch.width + extraMm), panelId: ch.panelId }
      : { kind: 'widenBase', toMm: Math.round(flapW + extraMm) };
  };

  for (const pm of placedInterior) {
    if (!pm.freePositioned) continue;
    const ch = channelOfPlaced(pm);
    const origin = ch.originX;
    const minX = origin + PRACTICE.edgeMarginMm;
    const maxX = origin + ch.width - PRACTICE.edgeMarginMm;
    const minY = PRACTICE.edgeMarginMm;
    const maxY = ch.height - PRACTICE.edgeMarginMm;

    const overLeft = Math.max(0, minX - pm.rect.x);
    const overRight = Math.max(0, pm.rect.x + pm.rect.w - maxX);
    const overTop = Math.max(0, minY - pm.rect.y);
    const overBottom = Math.max(0, pm.rect.y + pm.rect.h - maxY);
    const maxOver = Math.max(overLeft, overRight, overTop, overBottom);
    if (maxOver <= 0.5) continue;

    outOfBoundsIds.add(pm.instanceId);
    let fix: Finding['fix'];
    const chAvail = Math.max(0, ch.width - 2 * PRACTICE.edgeMarginMm);
    if (pm.rect.w > chAvail) {
      fix = ch.panelId
        ? { kind: 'widenBase', toMm: Math.round(pm.rect.w + 2 * PRACTICE.edgeMarginMm), panelId: ch.panelId }
        : { kind: 'widenBase', toMm: Math.round(pm.rect.w + 2 * PRACTICE.edgeMarginMm) };
    } else if (pm.rect.h > ch.height - 2 * PRACTICE.edgeMarginMm) {
      fix = { kind: 'growHeight', toMm: Math.round(pm.rect.h + 2 * PRACTICE.edgeMarginMm) };
    } else {
      const spot = findNonOverlappingSpot(
        pm,
        sameChannelModules(pm),
        flapW,
        flapH,
        rightOrigin,
        nz,
        false,
        false,
        spotSearch,
        spotChannelOf(pm),
      );
      const clampedX = Math.round(clamp(pm.rect.x - origin, PRACTICE.edgeMarginMm, ch.width - PRACTICE.edgeMarginMm - pm.rect.w));
      const clampedY = Math.round(clamp(pm.rect.y, PRACTICE.edgeMarginMm, ch.height - PRACTICE.edgeMarginMm - pm.rect.h));
      fix = spot
        ? { kind: 'moveModuleFree', moduleId: pm.instanceId, side: spot.side, xMm: spot.xMm, yMm: spot.yMm }
        : { kind: 'moveModuleFree', moduleId: pm.instanceId, side: pm.side, xMm: clampedX, yMm: clampedY };
    }

    findings.push({
      ruleId: 'V-G-22',
      severity: 'error',
      subject: { kind: 'module', id: pm.instanceId },
      values: {
        typ: pm.typeId,
        ueberstand: Math.ceil(maxOver),
        rand: PRACTICE.edgeMarginMm,
      },
      fix,
      dismissible: false,
    });
  }

  for (let i = 0; i < placedInterior.length; i++) {
    const a = placedInterior[i]!;
    for (let j = i + 1; j < placedInterior.length; j++) {
      const b = placedInterior[j]!;
      // Legacy: nur gleiche Seite prüfen (Kanäle sind disjunkt). Panelbasiert:
      // ALLE Paare — ein Überlauf über die Flächengrenze hinaus ist ein Fehler.
      if (!panelRects && a.side !== b.side) continue;

      const netOv = rectOverlap(a.rect, b.rect);
      if (netOv.ow > 0.5 && netOv.oh > 0.5) {
        const mover = b.locked && !a.locked ? a : b;
        const spot = findNonOverlappingSpot(
          mover,
          sameChannelModules(mover),
          flapW,
          flapH,
          rightOrigin,
          nz,
          true,
          false,
          spotSearch,
          spotChannelOf(mover),
        );
        const fix: Finding['fix'] = spot
          ? { kind: 'moveModuleFree', moduleId: mover.instanceId, side: spot.side, xMm: spot.xMm, yMm: spot.yMm }
          : widenFixFor(mover, Math.ceil(netOv.ow) + 12);
        findings.push({
          ruleId: 'V-G-21',
          severity: 'error',
          subject: { kind: 'module', id: mover.instanceId },
          values: {
            a: a.typeId,
            b: b.typeId,
            x: Math.ceil(netOv.ow),
            y: Math.ceil(netOv.oh),
          },
          fix,
          dismissible: false,
        });
        continue;
      }

      if (a.freePositioned || b.freePositioned) {
        const seamOv = rectOverlap(a.seamRect, b.seamRect);
        const minOverlap = Math.min(seamOv.ow, seamOv.oh);
        if (minOverlap > nz + 0.5) {
          const mover = b.locked && !a.locked ? a : b;
          const spot = findNonOverlappingSpot(
            mover,
            sameChannelModules(mover),
            flapW,
            flapH,
            rightOrigin,
            nz,
            true,
            false,
            spotSearch,
            spotChannelOf(mover),
          );
          const fix: Finding['fix'] = spot
            ? { kind: 'moveModuleFree', moduleId: mover.instanceId, side: spot.side, xMm: spot.xMm, yMm: spot.yMm }
            : widenFixFor(mover, Math.ceil(minOverlap));
          findings.push({
            ruleId: 'V-G-23',
            severity: 'warn',
            subject: { kind: 'module', id: mover.instanceId },
            values: {
              a: a.typeId,
              b: b.typeId,
              ueberlappung: Math.ceil(minOverlap),
              nz: Math.round(nz),
            },
            fix,
            dismissible: true,
          });
        }
      }
    }
  }

  for (const pm of placedInterior) {
    if (outOfBoundsIds.has(pm.instanceId)) continue;
    const chP = channelOfPlaced(pm);
    if (!pm.freePositioned && (overflowH > 0 || rowOverflowSide.has(`${pm.rowId}:${chP.key}`))) continue;
    const origin = chP.originX;
    const clipLeft = Math.max(0, origin - pm.seamRect.x);
    const clipRight = Math.max(0, pm.seamRect.x + pm.seamRect.w - (origin + chP.width));
    const clipTop = Math.max(0, 0 - pm.seamRect.y);
    const clipBottom = Math.max(0, pm.seamRect.y + pm.seamRect.h - chP.height);
    const maxClip = Math.max(clipLeft, clipRight, clipTop, clipBottom);
    if (maxClip <= 0.5) continue;

    const spot = findNonOverlappingSpot(
      pm,
      sameChannelModules(pm),
      flapW,
      flapH,
      rightOrigin,
      nz,
      false,
      true,
      spotSearch,
      spotChannelOf(pm),
    );
    let fix: Finding['fix'];
    if (spot) {
      fix = { kind: 'moveModuleFree', moduleId: pm.instanceId, side: spot.side, xMm: spot.xMm, yMm: spot.yMm };
    } else if (clipLeft > 0 || clipRight > 0) {
      fix = widenFixFor(pm, Math.ceil(clipLeft + clipRight));
    } else {
      fix = { kind: 'growHeight', toMm: Math.round(flapH + Math.ceil(clipTop + clipBottom)) };
    }

    findings.push({
      ruleId: 'V-G-24',
      severity: 'warn',
      subject: { kind: 'module', id: pm.instanceId },
      values: {
        typ: pm.typeId,
        ueberstand: Math.ceil(maxClip),
        nz: Math.round(nz),
      },
      fix,
      dismissible: true,
    });
  }

  // Hat die Grundform selbst bereits einen eingebauten Reißverschluss?
  // Eingebauter Verschluss: entweder ein RV in der Form (zipEdges) oder eine
  // Form, die ihren Verschluss im Zuschnitt führt (Akkordeon-Band, Klappe,
  // Bindeband). `builtInClosure` ist die Erklärung der Form, nicht eine
  // Ausnahme in der Prüfung.
  const formHasBuiltInZip =
    d.zipEdges.some((z) => z !== 'none') ||
    normBase.form === 'round' ||
    formDef(normBase.form).builtInClosure === true ||
    formDef(normBase.form).openByDesign === true;
  const defaultClosureForForm: ModuleTypeId =
    normBase.form === 'flap-snap' ? 'M22' : normBase.form === 'roll-up' ? 'M19' : 'M07';

  const isPrimaryClosure = (typeId: ModuleTypeId): boolean => {
    const def = moduleDef(typeId);
    return Boolean(def.exterior && def.closureRole && def.closureRole !== 'handle' && def.closureRole !== 'zip-pull');
  };

  if (p.modules.length === 0) {
    findings.push({
      ruleId: 'V-G-03',
      severity: 'warn',
      subject: { kind: 'project' },
      values: { module: 0, breite: Math.round(flapW), hoehe: Math.round(flapH) },
      fix: { kind: 'addModule', typeId: 'M06' },
      dismissible: true,
    });
  } else {
    const hasClosure = formHasBuiltInZip || p.modules.some((m) => isPrimaryClosure(m.typeId));
    if (!hasClosure) {
      findings.push({
        ruleId: 'V-G-10',
        severity: 'warn',
        subject: { kind: 'project' },
        values: { hoehe: Math.round(flapH) },
        fix: { kind: 'addModule', typeId: defaultClosureForForm },
        dismissible: true,
      });
    }
    if (p.modules.length > LIMITS.maxModulesPerChannel) {
      findings.push({
        ruleId: 'V-G-09',
        severity: 'warn',
        subject: { kind: 'project' },
        values: { anzahl: p.modules.length, max: LIMITS.maxModulesPerChannel },
        fix: { kind: 'removeModule', moduleId: p.modules[p.modules.length - 1]!.id },
        dismissible: true,
      });
    }
    const closures = p.modules.filter((m) => isPrimaryClosure(m.typeId));
    if (closures.length > LIMITS.maxClosures) {
      const extra = closures[closures.length - 1]!;
      findings.push({
        ruleId: 'V-G-19',
        severity: 'warn',
        subject: { kind: 'module', id: extra.id },
        values: { anzahl: closures.length, max: LIMITS.maxClosures },
        fix: { kind: 'removeModule', moduleId: extra.id },
        dismissible: true,
      });
    }

    // V-G-25: Gegenüberliegende harte Beschläge im Innenraum treffen beim Zuklappen aufeinander.
    // #93: Die Schutzlage (M21/M13) wirkt nur dort, wo sie tatsächlich liegt. Vorher
    // unterdrückte EIN M21 irgendwo im Projekt die Prüfung für ALLE Paare — ein
    // räumlich unbeteiligtes Trennblatt verdeckte echte Kollisionen.
    const protectiveRects = placedInterior
      .filter((m) => m.typeId === 'M21' || m.typeId === 'M13')
      .map((m) => (m.side === 'right' ? m.rect : rect(rightOrigin + (flapW - (m.rect.x + m.rect.w)), m.rect.y, m.rect.w, m.rect.h)));
    const coveredByProtectiveLayer = (r: Rect): boolean =>
      protectiveRects.some((pr) => {
        const ov = rectOverlap(pr, r);
        // Die Schutzlage muss das Kollisionsfeld nennenswert überdecken (nicht nur
        // tangential berühren), sonst schützt sie nichts.
        return ov.ow > 6 && ov.oh > 6;
      });
    {
      const leftHard = placedInterior.filter((m) => m.side === 'left' && m.parametric.compatibility.hasHardHardware);
      const rightHard = placedInterior.filter((m) => m.side === 'right' && m.parametric.compatibility.hasHardHardware);
      let worst: { a: PlacedModule; b: PlacedModule; mm: number } | null = null;
      for (const a of leftHard) {
        const foldedA = rect(rightOrigin + (flapW - (a.rect.x + a.rect.w)), a.rect.y, a.rect.w, a.rect.h);
        for (const b of rightHard) {
          const ov = rectOverlap(foldedA, b.rect);
          if (ov.ow > 6 && ov.oh > 6) {
            // Kollisionsfeld: Schnittmenge der beiden Beschlagflächen beim Zuklappen.
            const collision = rect(Math.max(foldedA.x, b.rect.x), Math.max(foldedA.y, b.rect.y), ov.ow, ov.oh);
            if (coveredByProtectiveLayer(collision)) continue;
            const minOv = Math.round(Math.min(ov.ow, ov.oh));
            if (!worst || minOv > worst.mm) worst = { a, b, mm: minOv };
          }
        }
      }
      if (worst) {
        findings.push({
          ruleId: 'V-G-25',
          severity: 'warn',
          subject: { kind: 'panel' },
          values: { a: worst.a.typeId, b: worst.b.typeId, mm: worst.mm },
          fix: { kind: 'addModule', typeId: 'M21' },
          dismissible: true,
        });
      }
    }

    // V-G-26: Zugänglichkeit / Eingriffs-Freiraum oberhalb frei platzierter Einsteckmodule
    for (const lower of placedInterior) {
      const minGap = lower.parametric.compatibility.accessClearanceTopMm;
      if (minGap <= 0) continue;
      for (const upper of placedInterior) {
        if (upper.instanceId === lower.instanceId || upper.side !== lower.side) continue;
        if (!upper.freePositioned && !lower.freePositioned) continue;
        const ov = rectOverlap(upper.rect, lower.rect);
        if (ov.ow > 0.5 && ov.oh > 0.5) continue;
        const hx = Math.min(upper.rect.x + upper.rect.w, lower.rect.x + lower.rect.w) - Math.max(upper.rect.x, lower.rect.x);
        const gapY = lower.rect.y - (upper.rect.y + upper.rect.h);
        if (hx > 10 && gapY >= 0 && gapY < minGap) {
          const origin = lower.side === 'right' ? rightOrigin : 0;
          const shift = Math.ceil(minGap - gapY);
          const targetY = Math.round(lower.rect.y + shift);
          const fitsBelow = targetY + lower.rect.h <= flapH - PRACTICE.edgeMarginMm;
          const fix: Finding['fix'] = fitsBelow
            ? { kind: 'moveModuleFree', moduleId: lower.instanceId, side: lower.side, xMm: Math.round(lower.rect.x - origin), yMm: targetY }
            : { kind: 'growHeight', toMm: Math.round(flapH + shift + 10) };
          findings.push({
            ruleId: 'V-G-26',
            severity: 'warn',
            subject: { kind: 'module', id: lower.instanceId },
            values: { typ: lower.typeId, abstand: Math.round(gapY), min: minGap },
            fix,
            dismissible: true,
          });
          break;
        }
      }
    }
  }

  // V-G-17: Höhenauslastung kritisch (> 98 % und < 4 mm Restspielraum)
  const remainingH = availH - totalHeight;
  const heightFillPct = availH > 0 ? Math.round((totalHeight / availH) * 100) : 0;
  if (interiorModules.length > 0 && overflowH === 0 && remainingH < PRACTICE.minVerticalReserveMm && heightFillPct > LIMITS.channelFillWarnPct) {
    findings.push({
      ruleId: 'V-G-17',
      severity: 'warn',
      subject: { kind: 'panel' },
      values: {
        belegt: Math.round(totalHeight),
        verfuegbar: Math.round(availH),
        rest: Math.round(remainingH),
        pct: heightFillPct,
      },
      fix: { kind: 'growHeight', toMm: Math.round(flapH + (PRACTICE.minVerticalReserveMm - remainingH) + 6) },
      dismissible: true,
    });
  }

  // V-G-16: Bund-/Tiefen-Kapazität gegen gefaltetes Innen-Volumen.
  // Panelbasiert ist `d.spineW` bewusst 0 (kein eigener Rückenstreifen im
  // Layout) — die Bundkapazität liefert dann die erklärte Faltbreite
  // `spineWidthMm` der Basis (sonst wie bisher die Fläche).
  if (interiorModules.length > 0 && d.bulkAgainst !== 'none') {
    const bulk = computeSpineBulk(interiorModules, normBase.hasLining);
    const availCapacity =
      d.bulkAgainst === 'depth'
        ? (normBase.depthMm ?? 80)
        : panelRects
          ? (normBase.spineWidthMm ?? 0)
          : d.spineW;
    const deficit = bulk.requiredSpineMm - availCapacity;
    if (deficit > 0) {
      const hard = deficit >= 8 || (bulk.leftBulkMm > 0 && bulk.rightBulkMm > 0 && deficit >= 4);
      const fix: Finding['fix'] =
        d.bulkAgainst === 'depth'
          ? { kind: 'setBaseDim', key: 'depthMm', toMm: bulk.requiredSpineMm }
          : { kind: 'setSpineWidth', toMm: bulk.requiredSpineMm };
      findings.push({
        ruleId: 'V-G-16',
        severity: hard ? 'error' : 'warn',
        subject: { kind: 'panel' },
        values: {
          bund: Math.round(availCapacity),
          benoetigt: bulk.requiredSpineMm,
          fehlt: deficit,
        },
        fix,
        dismissible: !hard,
      });
    }
  }

  for (const r of placedRows) {
    if (r.fillPct > LIMITS.channelFillWarnPct && r.usedMm > 0) {
      const targetAvail = Math.ceil(r.usedMm / (LIMITS.channelFillTargetPct / 100));
      findings.push({
        ruleId: 'V-G-08',
        severity: 'warn',
        subject: { kind: 'panel' },
        values: { zeile: r.name, pct: r.fillPct },
        fix: { kind: 'widenBase', toMm: targetAvail + 2 * PRACTICE.edgeMarginMm },
        dismissible: true,
      });
    }
    if (r.fillPct > 0 && r.fillPct < LIMITS.channelFillInfoPct) {
      findings.push({
        ruleId: 'V-G-07',
        severity: 'info',
        subject: { kind: 'panel' },
        values: { zeile: r.name, pct: r.fillPct, belegt: Math.round(r.usedMm), verfuegbar: Math.round(availW) },
        dismissible: true,
      });
    }
  }

  // #108: Radius größer als das halbe Teil ist geometrisch keine Rundung mehr.
  // Das Modell klemmt ihn (buildPieces), hier wird der beschnittene Wunsch
  // sichtbar gemacht, statt ihn still zu verwerfen.
  if (normBase.cornerRadiusMm > 0) {
    const shortest = Math.min(d.bookW, d.bookH);
    const maxUseful = Math.round((shortest - 2 * effectiveSeamAllowance(p)) / 2);
    if (maxUseful > 0 && normBase.cornerRadiusMm > maxUseful && normBase.cornerRadiusMm <= LIMITS.cornerRadiusMm.max) {
      findings.push({
        ruleId: 'V-G-05b',
        severity: 'warn',
        subject: { kind: 'panel' },
        values: { radius: normBase.cornerRadiusMm, max: maxUseful },
        fix: { kind: 'setCornerRadius', toMm: maxUseful },
        dismissible: true,
      });
    }
  }

  // Ein Eckenradius, der kleiner als die Nahtzugabe ist, ist keine Fehleingabe:
  // das Formular erlaubt 0 … n. Ein Radius unter nz + 2 lässt sich nicht sauber
  // einschlagen und wird deshalb auf 0 geschnitten (scharfe Ecke) — das ist die
  // ehrliche Auflösung. Ein Fehler wäre hier nur eine Strafe für einen Wert,
  // den das Formular selbst anbietet.
  const requestedRadius = normBase.cornerRadiusMm;
  const radiusDropped = requestedRadius > 0 && requestedRadius < p.settings.seamAllowanceMm + 2;
  if (radiusDropped) {
    findings.push({
      ruleId: 'V-G-05',
      severity: 'info',
      subject: { kind: 'panel' },
      values: { radius: requestedRadius, nz: p.settings.seamAllowanceMm },
      fix: { kind: 'setCornerRadius', toMm: p.settings.seamAllowanceMm + 4 },
      dismissible: true,
    });
  }

  // V-G-15: Eckenradius-Kollision mit Innen-Modulen (exakter Kreisbogen-Schnitt)
  const rCorner = radiusDropped ? 0 : requestedRadius;
  const bookW = d.bookW;
  if (rCorner > PRACTICE.edgeMarginMm && placedInterior.length > 0) {
    const cornerIntrusion = (dx: number, dy: number): number => {
      if (dx >= rCorner || dy >= rCorner || dx < PRACTICE.edgeMarginMm || dy < PRACTICE.edgeMarginMm) return 0;
      return Math.hypot(rCorner - dx, rCorner - dy) - rCorner;
    };
    let worstIntrusion = 0;
    let worstSafeR = rCorner;
    let worstModId = '';
    for (const pm of placedInterior) {
      const corners: readonly [number, number][] = [
        [pm.rect.x, pm.rect.y],
        [pm.rect.x, flapH - (pm.rect.y + pm.rect.h)],
        [bookW - (pm.rect.x + pm.rect.w), pm.rect.y],
        [bookW - (pm.rect.x + pm.rect.w), flapH - (pm.rect.y + pm.rect.h)],
      ];
      for (const [dx, dy] of corners) {
        const intr = cornerIntrusion(dx, dy);
        if (intr > 0.5 && intr > worstIntrusion) {
          worstIntrusion = intr;
          worstSafeR = Math.floor(dx + dy + Math.sqrt(2 * dx * dy));
          worstModId = pm.instanceId;
        }
      }
    }
    if (worstIntrusion > 0.5) {
      const targetR = Math.max(p.settings.seamAllowanceMm + 4, Math.min(LIMITS.cornerRadiusMm.max, worstSafeR));
      findings.push({
        ruleId: 'V-G-15',
        severity: 'error',
        subject: worstModId ? { kind: 'module', id: worstModId } : { kind: 'panel' },
        values: {
          radius: Math.round(rCorner),
          ueberschnitt: Math.ceil(worstIntrusion),
          max: targetR,
        },
        fix: { kind: 'setCornerRadius', toMm: targetR },
        dismissible: false,
      });
    }
  }

  return { rows: placedRows, modules: placedModules, findings };
}

// ─── Schnittteile ────────────────────────────────────────────────────────────
function mapPlacementToFormPiece(
  fp: FormPiece,
  m: PlacedModule,
  d: DesignView,
): { readonly rect: Rect; readonly label: string } | null {
  if (!fp.toPiece || fp.faces === 'none') return null;
  if (fp.faces === 'left' && m.side !== 'left') return null;
  if (fp.faces === 'right' && m.side !== 'right') return null;

  const src = m.exterior ? m.seamZone : m.rect;
  if (!src) return null;

  const p0 = fp.toPiece(src.x, src.y);
  const p1 = fp.toPiece(src.x + src.w, src.y + src.h);
  const x = Math.min(p0.x, p1.x);
  const y = Math.min(p0.y, p1.y);
  const w = Math.abs(p1.x - p0.x);
  const h = Math.abs(p1.y - p0.y);
  if (w <= 0 || h <= 0) return null;
  void d;
  return { rect: rect(x, y, w, h), label: m.typeId };
}

/**
 * Dreht eine Zuschnitt-Spezifikation um 90°/180°/270° (Modulrotation, #57).
 *
 * Transformiert ALLE richtungsgebundenen Angaben konsistent mit der Geometrie:
 * Maße und Netto-Kasten, Falzkante, FADENLAUF (`lengthwise` ↔ `crosswise` bei
 * 90°/270°), Bund-/Querlinien, Reißverschluss-Kanten und Polygonkonturen.
 * Früher wurden nur Maße + Falzkante getauscht — der Fadenlauf behauptete eine
 * Richtung, die das gedrehte Teil physisch nicht hat. Punkttransformationen
 * folgen exakt den Netto-Versatz-Formeln unten (90°: (x,y) → (h−y, x)).
 * Konturpunkte werden NICHT gerundet (Präzisionspolitik, #56): die gedrehte
 * Kontur ist die exakte Eingabekontur, nur gedreht.
 */
function rotateCutSpec(spec: PieceSpec, rotation: 90 | 180 | 270): PieceSpec {
  const W = spec.w;
  const H = spec.h;
  const hasSA = spec.netW < spec.w || spec.netH < spec.h;
  const nx0 = spec.netX ?? (hasSA ? Math.max(0, Math.round((spec.w - spec.netW) / 2)) : 0);
  const ny0 = spec.netY ?? (hasSA ? Math.max(0, Math.round((spec.h - spec.netH) / 2)) : 0);

  const foldMap: Record<NonNullable<PieceSpec['foldEdge']>, Record<number, NonNullable<PieceSpec['foldEdge']>>> = {
    top: { 90: 'right', 180: 'bottom', 270: 'left' },
    right: { 90: 'bottom', 180: 'left', 270: 'top' },
    bottom: { 90: 'left', 180: 'top', 270: 'right' },
    left: { 90: 'top', 180: 'right', 270: 'bottom' },
    none: { 90: 'none', 180: 'none', 270: 'none' },
  };
  const grain: PieceSpec['grain'] =
    rotation === 180
      ? spec.grain
      : spec.grain === 'lengthwise'
        ? 'crosswise'
        : spec.grain === 'crosswise'
          ? 'lengthwise'
          : spec.grain;

  const rotPt = (x: number, y: number): { x: number; y: number } =>
    rotation === 90 ? { x: H - y, y: x } : rotation === 180 ? { x: W - x, y: H - y } : { x: y, y: W - x };

  // Vertikale Linien (x = const: spineLines/zipV) und horizontale (y = const:
  // crossLines/zipH) tauschen bei 90°/270° die Rolle und werden gespiegelt.
  const mapV = (xs: readonly Mm[] | undefined): { v?: readonly Mm[]; h?: readonly Mm[] } => {
    if (!xs || xs.length === 0) return {};
    if (rotation === 90) return { h: xs.map((sx) => mm(sx)) };
    if (rotation === 270) return { h: xs.map((sx) => mm(W - sx)) };
    return { v: xs.map((sx) => mm(W - sx)).sort((a, b) => a - b) };
  };
  const mapH = (ys: readonly Mm[] | undefined): { v?: readonly Mm[]; h?: readonly Mm[] } => {
    if (!ys || ys.length === 0) return {};
    if (rotation === 90) return { v: ys.map((cy) => mm(H - cy)).sort((a, b) => a - b) };
    if (rotation === 270) return { v: ys.map((cy) => mm(cy)) };
    return { h: ys.map((cy) => mm(H - cy)).sort((a, b) => a - b) };
  };
  const spine = mapV(spec.spineLines);
  const cross = mapH(spec.crossLines);
  const zipV = mapV(spec.zipV);
  const zipH = mapH(spec.zipH);

  const dims: Pick<PieceSpec, 'w' | 'h' | 'netW' | 'netH' | 'netX' | 'netY'> =
    rotation === 90
      ? { w: spec.h, h: spec.w, netW: spec.netH, netH: spec.netW, netX: mm(Math.max(0, H - ny0 - spec.netH)), netY: mm(nx0) }
      : rotation === 180
        ? { w: spec.w, h: spec.h, netW: spec.netW, netH: spec.netH, netX: mm(Math.max(0, W - nx0 - spec.netW)), netY: mm(Math.max(0, H - ny0 - spec.netH)) }
        : { w: spec.h, h: spec.w, netW: spec.netH, netH: spec.netW, netX: mm(ny0), netY: mm(Math.max(0, W - nx0 - spec.netW)) };
  return {
    ...spec,
    ...dims,
    grain,
    foldEdge: foldMap[spec.foldEdge ?? 'none']![rotation],
    spineLines: spine.v ?? cross.v,
    crossLines: spine.h ?? cross.h,
    zipV: zipV.v ?? zipH.v,
    zipH: zipV.h ?? zipH.h,
    ...(spec.poly ? { poly: spec.poly.map((pt) => rotPt(pt.x, pt.y)) } : {}),
    ...(spec.cutPoly ? { cutPoly: spec.cutPoly.map((pt) => rotPt(pt.x, pt.y)) } : {}),
  };
}

function buildPieces(p: Project, normBase: ProjectBase, d: DesignView, modules: readonly PlacedModule[]): ComputedPiece[] {
  const nz = effectiveSeamAllowance(p);
  const pieces: ComputedPiece[] = [];
  const fDef = formDef(normBase.form);

  const mk = (spec: PieceSpec, sourceModuleId?: string): ComputedPiece => {
    const cutRect = rect(0, 0, spec.w, spec.h);
    const hasSA = spec.kind === 'cut' && (spec.netW < spec.w || spec.netH < spec.h);
    let nx =
      spec.netX !== undefined
        ? spec.netX
        : hasSA
          ? Math.max(0, Math.round((spec.w - spec.netW) / 2))
          : 0;
    let ny =
      spec.netY !== undefined
        ? spec.netY
        : hasSA
          ? Math.max(0, Math.round((spec.h - spec.netH) / 2))
          : 0;
    // #88: Eine deklarierte Faltkante ist eine fertige Bruchkante — zwischen
    // Falte und Nähfeld darf KEINE Nahtzugabe liegen. Vorher trugen alle 10
    // gefalteten Teile an der Falte die volle NZ (10 mm), während die Anleitung
    // „an der Kante bügeln“ verlangte und der Umschlag auf der Gegenseite saß.
    // Der verlorene Zuschlag wandert auf die gegenüberliegende Nahtkante.
    if (spec.kind === 'cut' && spec.foldEdge && spec.foldEdge !== 'none') {
      if (spec.foldEdge === 'bottom') ny = Math.max(0, spec.h - spec.netH);
      else if (spec.foldEdge === 'top') ny = 0;
      else if (spec.foldEdge === 'left') nx = 0;
      else if (spec.foldEdge === 'right') nx = Math.max(0, spec.w - spec.netW);
    }
    const netRect = spec.kind === 'cut' ? rect(nx, ny, Math.max(0, spec.netW), Math.max(0, spec.netH)) : rect(0, 0, spec.w, spec.h);
    // #108: Eckenradius wird hier — an der einzigen Stelle, an der ein Teil
    // final wird — auf die geometrisch mögliche Rundung geklemmt. Vorher blieb
    // ein zu großer Radius im Modell und wurde erst beim Rendern beschnitten,
    // sodass Modell, Nesting, SVG und PDF unterschiedliche Konturen sahen.
    // Ein Radius unter nz + 2 ist nicht einschlagbar: er wird auf 0 geschnitten
    // (scharfe Ecke). Damit zeigt das Teil dieselbe Kontur wie SVG, PDF und
    // Nesting — und die Anzeige meldet den Wegfall als Hinweis, nicht als Fehler.
    const nzForRadius = effectiveSeamAllowance(p);
    const requested =
      spec.radiusMm !== undefined
        ? spec.radiusMm
        : spec.role === 'panel' || (spec.role === 'lining' && !sourceModuleId)
          ? normBase.cornerRadiusMm
          : 0;
    const radiusWanted = requested > 0 && requested < nzForRadius + 2 ? 0 : requested;
    const maxRadius = Math.min(spec.w, spec.h) / 2;
    const radius = Math.max(0, Math.min(radiusWanted, maxRadius));
    return {
      ...spec,
      // Einzige Diskretisierungsstelle (#56): Konturpunkte der Module/Formen
      // sind kontinuierliche Floats (Bögen, Kreise, Pythagoras). Sie werden
      // HIER einmalig auf ganzzahlige Millimeter gebracht — danach sind
      // Nesting-Kollision, Weltkontur, SVG, Druckkacheln und PDF exakt
      // dieselbe Geometrie. Die Nesting-Engine selbst rundet nie und lehnt
      // Floats ab, statt still zu verfälschen.
      ...(spec.poly ? { poly: spec.poly.map((pt) => ({ x: mm(pt.x), y: mm(pt.y) })) } : {}),
      ...(spec.cutPoly ? { cutPoly: spec.cutPoly.map((pt) => ({ x: mm(pt.x), y: mm(pt.y) })) } : {}),
      netRect,
      cutRect,
      radius,
      ...(sourceModuleId ? { sourceModuleId } : {}),
    };
  };

  const formCtx = {
    nz: Number(nz),
    hasLining: normBase.hasLining,
    kontrast: optBool(normBase.options, 'kontrast', false),
    options: normBase.options ?? {},
  };
  const formPieces = fDef.pieces(normBase, formCtx);
  for (const fp of formPieces) {
    const basePiece = mk(fp.spec);
    const mapped =
      fp.faces !== 'none' && fp.spec.material !== 'lining'
        ? modules.map((m) => mapPlacementToFormPiece(fp, m, d)).filter((x): x is { rect: Rect; label: string } => x !== null)
        : undefined;
    pieces.push({
      ...basePiece,
      ...(mapped && mapped.length > 0 ? { placements: mapped } : fp.spec.id === 'panel-aussen' ? { placements: [] } : {}),
    });
  }

  for (const m of modules) {
    const def = moduleDef(m.typeId);
    const ctx: LayoutContext = {
      ...baseContext(p, d),
      seamAllowanceMm: nz,
    };
    const specs = def.pieces(m.params, ctx, m.instanceId);
    for (const spec of specs) {
      if (spec.kind === 'cut' && (m.rotation === 90 || m.rotation === 180 || m.rotation === 270)) {
        pieces.push(mk(rotateCutSpec(spec, m.rotation), m.instanceId));
      } else {
        pieces.push(mk(spec, m.instanceId));
      }
    }
  }

  const order = (a: ComputedPiece): number =>
    a.role === 'panel' ? 0 : a.role === 'construction' ? 1 : a.role === 'lining' ? 2 : 3;
  return pieces.sort((a, b) => order(a) - order(b) || a.id.localeCompare(b.id));
}

// ─── Materialplanung: Deterministische 2D-Nesting-Engine ─────────────────────
export function effectivePieceGap(p: Pick<Project, 'settings'>): Mm {
  const raw = p.settings.pieceGapMm ?? PRACTICE.pieceGapMm;
  return mm(clamp(raw, LIMITS.pieceGapMm.min, LIMITS.pieceGapMm.max));
}

export function packFabric(
  pieces: readonly ComputedPiece[],
  fabricWidthMm: number,
  material: MaterialKind,
  options?: Omit<NestingOptions, 'fabricWidthMm' | 'material'>,
): FabricPlan {
  const inputs: NestingPieceInput[] = [];
  pieces.forEach((p, pieceIdx) => {
    if (p.material !== material || p.kind !== 'cut') return;
    if (!Number.isFinite(p.w) || !Number.isFinite(p.h) || p.w <= 0 || p.h <= 0 || p.count <= 0) return;
    inputs.push({
      id: p.id,
      nameKey: p.nameKey as NestingPieceInput['nameKey'],
      w: p.w,
      h: p.h,
      netRect: p.netRect,
      radius: p.radius,
      // Präzisionspolitik (#56): Konturpunkte werden hier NICHT gerundet.
      // Die Nesting-Engine prüft und rendert exakt diese Kontur (float);
      // eine mm-Rundung an dieser Stelle würde geprüfte und gedruckte
      // Geometrie um bis zu 0,5 mm je Punkt auseinanderreißen.
      ...(p.cutPoly && p.cutPoly.length >= 3 && p.shape !== 'circle'
        ? { contour: p.cutPoly.map((pt) => ({ x: pt.x as Mm, y: pt.y as Mm })) }
        : {}),
      count: p.count,
      material: p.material,
      grain: p.grain,
      foldEdge: p.foldEdge,
      role: p.role === 'construction' ? 'panel' : p.role,
      sourceModuleId: p.sourceModuleId,
      sourcePieceIndex: pieceIdx,
      spineLines: p.spineLines,
      crossLines: p.crossLines,
      zipV: p.zipV,
      zipH: p.zipH,
      placements: p.placements,
    });
  });

  return nestPieces(inputs, {
    material,
    fabricWidthMm,
    gapMm: options?.gapMm ?? PRACTICE.pieceGapMm,
    wastePct: options?.wastePct ?? PRACTICE.fabricWastePct,
    usableWidthMm: options?.usableWidthMm,
    selvedgeMarginMm: options?.selvedgeMarginMm,
    usableRatio: options?.usableRatio,
    directionalFabric: options?.directionalFabric,
    overflowPolicy: options?.overflowPolicy ?? 'isolate-row',
    maxEvaluations: options?.maxEvaluations,
  });
}

/** Klartext einer Menge — die EINZIGE Stelle, an der Mengen gerundet werden. */
export function formatAmount(amount: number, unit: MaterialLine['unit']): string {
  switch (unit) {
    case 'mm':
      return amount >= 1000
        ? `${(amount / 1000).toFixed(2).replace('.', ',')} m`
        : `${Math.round(amount)} mm`;
    case 'm2':
      return `${amount.toFixed(3).replace('.', ',')} m²`;
    case 'stk':
      return `${Math.round(amount)} Stk`;
    default:
      return String(amount);
  }
}

// ─── Materialien ─────────────────────────────────────────────────────────────
const MAT_LABEL: Record<MaterialKind, string> = {
  fabric: 'mat.fabric',
  lining: 'mat.lining',
  interfacing: 'mat.interfacing',
  batting: 'mat.batting',
  vinyl: 'mat.vinyl',
  mesh: 'mat.mesh',
  contrast: 'mat.contrast',
  elastic: 'mat.elastic',
  zipper: 'mat.zipper',
  button: 'mat.button',
  snap: 'mat.snap',
  velcro: 'mat.velcro',
  webbing: 'mat.webbing',
  ring: 'mat.ring',
  magnet: 'mat.magnet',
  buckle: 'mat.schnalle',
  thread: 'mat.thread',
};

export const SHEET_MATERIAL_KINDS = ['fabric', 'contrast', 'lining', 'interfacing', 'batting', 'vinyl', 'mesh'] as const;

/** Instanzqualifizierte Herkunft eines Schnittteils (`modulId:teilId` oder nur `teilId`). */
export const qualifiedPieceId = (pc: Pick<ComputedPiece, 'id' | 'sourceModuleId'>): string =>
  pc.sourceModuleId ? `${pc.sourceModuleId}:${pc.id}` : pc.id;

function buildMaterials(
  p: Project,
  normBase: ProjectBase,
  d: DesignView,
  pieces: readonly ComputedPiece[],
): {
  materials: MaterialLine[];
  fabricPlan: FabricPlan | null;
  fabricPlans: Partial<Record<MaterialKind, FabricPlan>>;
} {
  const lines: MaterialLine[] = [];
  const fabricWidth = p.settings.fabricWidthMm;
  const gapMm = effectivePieceGap(p);
  const fabricPlans: Partial<Record<MaterialKind, FabricPlan>> = {};

  for (const kind of SHEET_MATERIAL_KINDS) {
    const relevant = pieces.filter((pc) => pc.material === kind && pc.kind === 'cut');
    if (relevant.length === 0) continue;
    const planWidth =
      kind === 'fabric' || kind === 'lining' || kind === 'contrast'
        ? fabricWidth
        : kind === 'vinyl'
          ? PRACTICE.vinylWidthMm
          : kind === 'mesh'
            ? PRACTICE.meshWidthMm
            : PRACTICE.interfacingWidthMm;
    const plan = packFabric(pieces, planWidth, kind, { gapMm });
    fabricPlans[kind] = plan;
    // Flächenbilanz (#102): Die ausgewiesene Fläche ist die echte KONTURfläche
    // aus dem Zuschnittplan (`pieceAreaMm2` — Polygon-/Rundungs-/Kreiskonturen
    // exakt), nicht die Bounding-Box. Die BBox-Fläche bleibt als Vergleichs-
    // wert in der Basis sichtbar, damit der Nutzer den Verschnittanteil sieht.
    const bboxAreaMm2 = relevant.reduce((acc, pc) => acc + pc.w * pc.h * pc.count, 0);
    const contourAreaMm2 = plan.pieces.length > 0 ? plan.pieceAreaMm2 : bboxAreaMm2;
    const spec =
      kind === 'fabric'
        ? 'canvas-240g'
        : kind === 'contrast'
          ? 'canvas-kontrast-240g'
          : kind === 'lining'
            ? 'popeline'
            : kind === 'interfacing'
              ? 'h250'
              : kind === 'batting'
                ? 'vlies-80g'
                : kind === 'mesh'
                  ? 'netzstoff'
                  : 'vinyl-03mm';
    lines.push({
      kind,
      spec,
      labelKey: MAT_LABEL[kind],
      amount: contourAreaMm2 > 0 ? Math.max(0.0001, Math.round((contourAreaMm2 / 1e6) * 10000) / 10000) : 0,
      unit: 'm2',
      meters: plan.meters,
      certainty: 'estimated',
      basisKey: relevant.reduce((a, pc) => a + pc.count, 0) === 1 ? 'basis.flaecheOne' : 'basis.flaeche',
      basisValues: {
        teile: relevant.reduce((a, pc) => a + pc.count, 0),
        flaeche: (contourAreaMm2 / 10000).toFixed(1).replace('.', ','),
        bbox: (bboxAreaMm2 / 10000).toFixed(1).replace('.', ','),
        breite: planWidth,
        verschnitt: plan.wastePct,
      },
      sources: relevant.map((pc) => qualifiedPieceId(pc)),
    });
  }

  const ctx0 = baseContext(p, d);
  const coveredByExtra = new Set<string>();
  const modLengthSources = new Map<string, string[]>();
  for (const pc of pieces) {
    if (pc.kind !== 'length' || !pc.sourceModuleId) continue;
    const mkKey = `${pc.sourceModuleId}:${pc.material}`;
    const arr = modLengthSources.get(mkKey);
    const qid = qualifiedPieceId(pc);
    if (arr) arr.push(qid);
    else modLengthSources.set(mkKey, [qid]);
  }

  const extra: (ExtraMaterial & { sources: string[] })[] = [];

  // Formspezifische Zusatzmaterialien (z. B. Haupt-Reißverschluss der Grundform)
  const fDef = formDef(normBase.form);
  const formCtx = {
    nz: Number(effectiveSeamAllowance(p)),
    hasLining: normBase.hasLining,
    kontrast: optBool(normBase.options, 'kontrast', false),
    options: normBase.options ?? {},
  };
  for (const em of fDef.extraMaterials(normBase, formCtx)) {
    extra.push({ ...em, sources: ['panel-aussen'] });
  }

  for (const m of p.modules) {
    const def = moduleDef(m.typeId);
    if (def.extraMaterials) {
      for (const em of def.extraMaterials(m.params, ctx0)) {
        const mkKey = `${m.id}:${em.kind}`;
        coveredByExtra.add(mkKey);
        // Zusatzmaterial ist nicht zwingend durch ein Zuschnittteil repräsentiert
        // (z. B. Klett). Dann ist die Modulinstanz selbst die belastbare Herkunft.
        extra.push({ ...em, sources: modLengthSources.get(mkKey) ?? [m.id] });
      }
    }
  }

  const lengthPieces = pieces.filter((pc) => pc.kind === 'length');
  const grouped = new Map<
    string,
    { mat: MaterialKind; total: number; certainty: Certainty; sources: string[]; parts: MaterialBasisPart[] }
  >();
  for (const pc of lengthPieces) {
    if (pc.sourceModuleId && coveredByExtra.has(`${pc.sourceModuleId}:${pc.material}`)) continue;
    // Herkunfts-Schlüssel ist die QUALIFIZIERTE ID (#58): zwei Modulinstanzen
    // mit gleicher Teil-ID („rv-band“) dürfen nicht zu einem Posten verschmelzen.
    const qid = qualifiedPieceId(pc);
    const key = `${pc.material}:${qid}`;
    const part: MaterialBasisPart = {
      amount: Math.round(pc.w * pc.count),
      unit: 'mm',
      certainty: pc.certainty,
      basisKey: 'basis.laenge',
      basisValues: { laenge: Math.round(pc.w * pc.count) },
      sources: [qid],
    };
    const prev = grouped.get(key);
    if (prev) {
      prev.total += pc.w * pc.count;
      prev.parts.push(part);
      if (!prev.sources.includes(qid)) prev.sources.push(qid);
      if (pc.certainty === 'estimated') prev.certainty = 'estimated';
    } else {
      grouped.set(key, {
        mat: pc.material,
        total: pc.w * pc.count,
        certainty: pc.certainty,
        sources: [qid],
        parts: [part],
      });
    }
  }
  for (const [, g] of [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (g.mat === 'thread') continue;
    const total = Math.round(g.total);
    const merged = g.parts.length > 1;
    lines.push({
      kind: g.mat,
      spec: `${g.mat}-standard`,
      labelKey: MAT_LABEL[g.mat],
      amount: total,
      unit: 'mm',
      certainty: g.certainty,
      basisKey: merged ? 'basis.summe' : g.certainty === 'estimated' ? 'basis.laengeGeschaetzt' : 'basis.laenge',
      basisValues: merged ? { teile: g.parts.length, summe: total } : { laenge: total },
      sources: g.sources,
      ...(merged ? { parts: g.parts } : {}),
    });
  }

  const extraGroups = new Map<
    string,
    ExtraMaterial & { amount: number; parts: number; sources: string[]; posten: MaterialBasisPart[] }
  >();
  for (const e of extra) {
    const key = `${e.kind}:${e.spec}`;
    const part: MaterialBasisPart = {
      amount: e.amount,
      unit: e.unit,
      certainty: e.certainty,
      basisKey: e.basisKey,
      basisValues: e.basisValues,
      sources: [...e.sources],
    };
    const prev = extraGroups.get(key);
    if (prev) {
      prev.amount += e.amount;
      prev.parts += 1;
      prev.posten.push(part);
      for (const s of e.sources) if (!prev.sources.includes(s)) prev.sources.push(s);
      extraGroups.set(key, {
        ...prev,
        certainty: prev.certainty === 'estimated' || e.certainty === 'estimated' ? 'estimated' : 'exact',
        ...(e.totalLengthMm !== undefined ? { totalLengthMm: (prev.totalLengthMm ?? 0) + e.totalLengthMm } : {}),
      });
    } else {
      extraGroups.set(key, { ...e, parts: 1, sources: [...e.sources], posten: [part] });
    }
  }
  for (const [, e] of [...extraGroups.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const aggregated = e.parts > 1;
    const amount = e.unit === 'mm' ? Math.round(e.amount) : e.amount;
    lines.push({
      kind: e.kind,
      spec: e.spec,
      labelKey: e.labelKey,
      amount,
      unit: e.unit,
      certainty: e.certainty,
      basisKey: aggregated ? 'basis.summe' : e.basisKey === 'basis.druckknopf' && e.amount !== 1 ? 'basis.druckknopfMany' : e.basisKey,
      basisValues: aggregated
        ? { teile: e.parts, summe: amount, einheit: e.unit === 'stk' ? 'Stk' : e.unit }
        : e.basisKey === 'basis.druckknopf'
          ? { ...e.basisValues, anzahl: e.amount }
          : e.basisValues,
      ...(e.totalLengthMm !== undefined ? { totalLengthMm: e.totalLengthMm } : {}),
      ...(e.purchaseHintKey ? { purchaseHintKey: e.purchaseHintKey } : {}),
      sources: e.sources,
      // Aggregation ohne Informationsverlust (#58): Einzelposten mit eigener
      // Basis bleiben vollständig erhalten; die Summe ist exakt ihre Summe.
      ...(e.parts > 1 ? { parts: e.posten } : {}),
    });
  }

  // Garn (#58): Herkunft ist die Nahtlänge aller Schnittteile — keine leere
  // Provenienz. Die Quellen sind die qualifizierten Teil-IDs (jede Naht zählt).
  const seamSources = pieces.filter((pc) => pc.kind === 'cut').map((pc) => qualifiedPieceId(pc));
  const seamLength = pieces
    .filter((pc) => pc.kind === 'cut')
    .reduce((acc, pc) => acc + 2 * (pc.w + pc.h) * pc.count, 0);
  const threadMm = Math.round(seamLength * PRACTICE.threadDensityFactor);
  if (threadMm > 0) {
    lines.push({
      kind: 'thread',
      spec: 'allnadel-40',
      labelKey: MAT_LABEL.thread,
      amount: threadMm,
      unit: 'mm',
      certainty: 'estimated',
      basisKey: 'basis.garn',
      basisValues: { naht: Math.round(seamLength), faktor: String(PRACTICE.threadDensityFactor).replace('.', ',') },
      sources: seamSources,
    });
  }

  const fabricPlan = fabricPlans.fabric ?? packFabric(pieces, fabricWidth, 'fabric', { gapMm });
  const used = lines.filter((l) => l.amount > 0);
  const withDisplay = used.map((l) => {
    // Ein ungültiger Stoffplan darf keine Kaufmenge ausweisen (#53): das Teil
    // ist auf dieser Bahn nicht herstellbar — ehrlicher Hinweis statt Meterzahl.
    const sheetPlan = fabricPlans[l.kind];
    if (sheetPlan && sheetPlan.pieces.length > 0 && !sheetPlan.valid) {
      return { ...l, display: `nicht platzierbar auf ${sheetPlan.fabricWidthMm} mm Bahn` };
    }
    if (l.meters !== undefined) {
      return { ...l, display: `${l.meters.toFixed(2).replace('.', ',')} m Meterware` };
    }
    if (l.unit === 'm2' && l.amount > 0) {
      const { breite, hoehe } = l.basisValues;
      const size = typeof breite === 'number' && typeof hoehe === 'number' ? `${breite} × ${hoehe} mm · ` : '';
      return { ...l, display: `${size}${l.amount.toFixed(4).replace('.', ',')} m²` };
    }
    return { ...l, display: formatAmount(l.amount, l.unit) };
  });
  return {
    materials: withDisplay.sort((a, b) => a.kind.localeCompare(b.kind) || a.spec.localeCompare(b.spec)),
    fabricPlan,
    fabricPlans,
  };
}

// ─── Nähoperationen: DAG + deterministische topologische Sortierung ──────────
const PHASE_OF: Record<string, SewingOperation['phase']> = {
  cut: 'cut',
  fuse: 'prepare',
  press: 'prepare',
  mark: 'prepare',
  baste: 'sew-order',
  stitch: 'sew-order',
  'stitch-divider': 'sew-order',
  'install-zip': 'sew-order',
  'thread-elastic': 'sew-order',
  'insert-strap': 'assemble',
  'close-panel': 'assemble',
  turn: 'assemble',
  topstitch: 'finish',
  'attach-button': 'finish',
  'attach-snap': 'finish',
  'final-check': 'finish',
};

/** Phasenreihenfolge — EINMAL definiert; UI und PDF lesen dieselbe Liste. */
export const PHASE_ORDER: SewingOperation['phase'][] = ['cut', 'prepare', 'sew-order', 'assemble', 'finish'];

function buildOperations(p: Project, normBase: ProjectBase, d: DesignView, pieces: readonly ComputedPiece[]): SewingOperation[] {
  interface Node {
    id: string;
    kind: SewingOperation['kind'];
    moduleId?: string;
    titleKey: string;
    values: Record<string, number | string | undefined>;
    deps: Set<string>;
    /** Symbolische Abhängigkeiten aus `OpSpec.dependsOn` — werden nach dem
     *  Aufbau aller Knoten gegen echte Knoten-IDs aufgelöst und vom Builder
     *  tatsächlich konsumiert (nie ignoriert). */
    declared: string[];
    phase: SewingOperation['phase'];
    seq: number;
  }
  const nodes: Node[] = [];
  const push = (n: Omit<Node, 'deps' | 'declared' | 'phase'> & { deps?: string[]; declared?: string[]; phase?: SewingOperation['phase'] }): Node => {
    const node: Node = {
      ...n,
      deps: new Set(n.deps ?? []),
      declared: n.declared ?? [],
      phase: n.phase ?? PHASE_OF[n.kind] ?? 'sew-order',
    };
    nodes.push(node);
    return node;
  };

  let seq = 0;
  const cutId = 'op-cut';
  // Stückzahl = Summe aller physischen Teile (Σ count), nicht Anzahl der Teil-Definitionen (#95).
  push({ id: cutId, kind: 'cut', titleKey: 'op.cut-pieces', values: { teile: pieces.filter((x) => x.kind === 'cut').reduce((a, x) => a + x.count, 0) }, seq: seq++ });

  const preCloseOps: { id: string; kind: string }[] = [];
  const fDef = formDef(normBase.form);
  const formCtx = {
    nz: Number(effectiveSeamAllowance(p)),
    hasLining: normBase.hasLining,
    kontrast: optBool(normBase.options, 'kontrast', false),
    options: normBase.options ?? {},
  };

  fDef.operations(normBase, formCtx).forEach((op, j) => {
    const id = `form-${j}-${op.kind}`;
    push({
      id,
      kind: op.kind,
      titleKey: op.titleKey,
      values: { ...op.values, nz: p.settings.seamAllowanceMm },
      deps: [cutId],
      declared: [...op.dependsOn],
      seq: seq++,
      ...(op.phase ? { phase: op.phase } : {}),
    });
    preCloseOps.push({ id, kind: op.kind });
  });

  // Kanonische Modulrangfolge für die Sortierung: Zeile, dann Position in der
  // Projektreihenfolge — nie die Modul-ID (#62/B-3). Gleicher Inhalt mit
  // vertauschten IDs liefert damit identische Anleitungen.
  const rowIndexById = new Map(p.rows.map((r, i) => [r.id, i]));
  const moduleRank = new Map<string, number>();
  p.modules
    .map((m, i) => ({ m, i }))
    .sort((a, b) => (rowIndexById.get(a.m.rowId) ?? p.rows.length) - (rowIndexById.get(b.m.rowId) ?? p.rows.length) || a.i - b.i)
    .forEach(({ m }, rank) => moduleRank.set(m.id, rank));

  p.modules.forEach((m, i) => {
    const def = moduleDef(m.typeId);
    const ctx = baseContext(p, d);
    def.operations(m.params, ctx, m.id).forEach((op, j) => {
      const id = `${m.id}-${j}-${op.kind}`;
      push({
        id,
        kind: op.kind,
        moduleId: m.id,
        titleKey: op.titleKey,
        values: { ...op.values, modul: def.nameKey, nr: i + 1 },
        deps: [cutId],
        declared: [...op.dependsOn],
        seq: seq++,
        ...(op.phase ? { phase: op.phase } : {}),
      });
      preCloseOps.push({ id, kind: op.kind });
    });
  });

  // ── Explizite Kanten des Fertigstellungs-Asts (#62) ──────────────────────
  // Alles Vorbereitende wird vor dem Schließen eingenäht; Verschlüsse kommen
  // nach Wenden UND Absteppen; die Endkontrolle liegt nach JEDER
  // Montageoperation und ist der letzte Schritt der Anleitung.
  const isAttach = (kind: string): boolean => kind === 'attach-button' || kind === 'attach-snap';
  const closeId = 'op-close';
  push({
    id: closeId,
    kind: 'close-panel',
    titleKey: fDef.closeOp.titleKey,
    values: { ...fDef.closeOp.values, module: p.modules.length, nz: p.settings.seamAllowanceMm },
    deps: [...preCloseOps.filter((o) => !isAttach(o.kind)).map((o) => o.id)],
    seq: seq++,
  });
  const turnId = 'op-turn';
  const topstitchId = 'op-topstitch';
  push({ id: turnId, kind: 'turn', titleKey: 'op.turn-panel', values: { nz: p.settings.seamAllowanceMm }, deps: [closeId], seq: seq++ });
  push({ id: topstitchId, kind: 'topstitch', titleKey: 'op.topstitch-edge', values: { nz: p.settings.seamAllowanceMm }, deps: [turnId], seq: seq++ });

  const attachIds: string[] = [];
  for (const o of preCloseOps.filter((x) => isAttach(x.kind))) {
    const n = nodes.find((x) => x.id === o.id);
    // Verschlussmontage: erst wenden, dann Kanten absteppen, dann montieren.
    n?.deps.add(turnId);
    n?.deps.add(topstitchId);
    attachIds.push(o.id);
  }
  // Endkontrolle nach ALLEN Fertigstellungs-Schritten (inkl. attach-*).
  const finishIds = nodes.filter((n) => n.phase === 'finish' && n.id !== 'op-final').map((n) => n.id);
  push({ id: 'op-final', kind: 'final-check', titleKey: 'op.final-check', values: {}, deps: [...new Set([...finishIds, topstitchId])], seq: seq++ });

  // ── Aufbau abschließen: deklarierte Abhängigkeiten auflösen (laut bei
  // unbekannten Referenzen — der Builder konsumiert OpSpec.dependsOn wirklich).
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const n of nodes) {
    for (const ref of n.declared) {
      if (!byId.has(ref)) {
        throw new Error(`Unbekannte Abhängigkeit "${ref}" in Operation "${n.id}"`);
      }
      n.deps.add(ref);
    }
  }

  const indeg = new Map<string, number>();
  for (const n of nodes) indeg.set(n.id, 0);
  for (const n of nodes) for (const dep of n.deps) if (byId.has(dep)) indeg.set(n.id, (indeg.get(n.id) ?? 0) + 1);

  // Sortierschlüssel: Phase → Modulrangfolge (−1 = form-/projektweite
  // Operation) → Erzeugungsreihenfolge. Numerisch, deterministisch und
  // unabhängig von IDs oder Alphabet (#62).
  const key = (n: Node): readonly [number, number, number] =>
    [PHASE_ORDER.indexOf(n.phase), n.moduleId !== undefined ? (moduleRank.get(n.moduleId) ?? p.modules.length) : -1, n.seq];
  const cmpKey = (a: Node, b: Node): number => {
    const ka = key(a);
    const kb = key(b);
    return ka[0] - kb[0] || ka[1] - kb[1] || ka[2] - kb[2];
  };

  const ready = nodes.filter((n) => (indeg.get(n.id) ?? 0) === 0).sort(cmpKey);
  const out: Node[] = [];
  while (ready.length > 0) {
    ready.sort(cmpKey);
    const n = ready.shift()!;
    out.push(n);
    for (const m of nodes) {
      if (m.deps.has(n.id)) {
        const deg = (indeg.get(m.id) ?? 0) - 1;
        indeg.set(m.id, deg);
        if (deg === 0) ready.push(m);
      }
    }
  }
  if (out.length !== nodes.length) {
    throw new Error('Operationsgraph enthält einen Zyklus');
  }

  return out.map((n, i) => ({
    id: n.id,
    kind: n.kind,
    ...(n.moduleId ? { moduleId: n.moduleId } : {}),
    dependsOn: [...n.deps].sort(),
    titleKey: n.titleKey,
    values: n.values,
    phase: n.phase,
    index: i + 1,
  }));
}

/**
 * Kanonische Modulparameter für die gesamte Konstruktion.
 *
 * Gespeicherte oder importierte Projekte dürfen partielle Parametersätze
 * enthalten. Alle geometrieerzeugenden Stufen (Layout, Zuschnitt, Material,
 * Operationen, Regeln und Parametrik) sehen deshalb denselben mit den
 * Modul-Defaults aufgefüllten Stand. Ohne diese eine Normalisierung würden
 * leere/importierte und vollständig ausgefüllte Instanzen trotz identischer
 * Absicht unterschiedliche Geometrie erzeugen (#89/M-08). Der Projekt-Hash
 * bleibt davon bewusst ausgenommen (siehe unten).
 */
function normalizeProjectModuleParams(input: Project): Project {
  return {
    ...input,
    modules: input.modules.map((m) => ({
      ...m,
      params: { ...moduleDef(m.typeId).defaults, ...m.params },
    })),
  };
}

// ─── Hauptfunktion ───────────────────────────────────────────────────────────
export function construct(input: Project): Construction {
  return constructInternal(input, true);
}

function constructInternal(input: Project, validateFixTargets: boolean): Construction {
  const p = normalizeProjectModuleParams(input);
  const normBase = normalizeBase(p.base);
  const d = designView(normBase);
  const anchors = anchorsFor(normBase);
  const { rows, modules, findings: layoutFindings } = layout(p, normBase, d, anchors);
  const pieces = buildPieces(p, normBase, d, modules);
  const { materials, fabricPlan, fabricPlans } = buildMaterials(p, normBase, d, pieces);
  const operations = buildOperations(p, normBase, d, pieces);

  const findings: Finding[] = [...layoutFindings];

  // ── Stoffbahnen-Tauglichkeit (#53/#63) ────────────────────────────────────
  // Instanzgenaue Erkennung über `fitsWidth` + `sourcePieceIndex` statt der
  // reinen Stück-ID (#65): nur das tatsächlich zu breite Exemplar meldet sich.
  // Zwei Stufen mit eigener Finding-Identität:
  //   V-G-12 — Teil passt in keiner zulässigen Drehung auf die volle Bahn
  //   V-G-38 — Teil passt auf die Bahn, aber nicht in die nutzbare Breite
  // Beide sind `error`: ein ungültiger Stoffplan sperrt den Export (#63).
  const oversizedByMaterial = new Map<MaterialKind, ReadonlySet<number>>();
  for (const kind of SHEET_MATERIAL_KINDS) {
    const plan = fabricPlans[kind];
    if (!plan) continue;
    const idx = new Set<number>();
    for (const pl of plan.pieces) if (!pl.fitsWidth) idx.add(pl.sourcePieceIndex);
    oversizedByMaterial.set(kind, idx);
  }

  pieces.forEach((pc, pieceIdx) => {
    if (pc.kind !== 'cut') return;
    const matPlan = fabricPlans[pc.material];
    const oversized = matPlan ? (oversizedByMaterial.get(pc.material)?.has(pieceIdx) ?? false) : false;
    if (oversized && matPlan) {
      // Wirksamste zulässige Drehung: kleinste Breite, die das Teil je nach
      // Fadenlauf einnehmen kann — nicht die Rohbreite des Zuschnitts.
      const allowed = allowedRotationsForPiece({ grain: pc.grain });
      const needW = Math.min(...allowed.map((rot) => (rot === 90 || rot === 270 ? pc.h : pc.w)));
      const planWidth = matPlan.fabricWidthMm;
      const usableW = matPlan.usableWidthMm;
      if (pc.material === 'fabric' || pc.material === 'lining' || pc.material === 'contrast') {
        const fitsFullWidth = needW <= planWidth;
        const minFabricWidth = Math.ceil(needW / PRACTICE.usableFabricRatio) + 20;
        findings.push({
          ruleId: fitsFullWidth ? 'V-G-38' : 'V-G-12',
          severity: 'error',
          subject: { kind: 'project' },
          values: { teil: pc.nameKey, breite: Math.round(needW), stoff: planWidth, nutz: usableW },
          fix: { kind: 'setFabricWidth', toMm: Math.max(Math.round(needW + 40), minFabricWidth) },
          dismissible: false,
        });
      } else if (pc.material === 'interfacing' || pc.material === 'batting') {
        // Fix-Ziel: Nettobreite so verkleinern, dass das Teil in die
        // NUTZBARE Einlagenbreite passt (inkl. Nahtzugabe) — der alte Wert
        // unterschätzte die Nahtzugabe und lief nie auf ein passendes Maß.
        const nz = Number(effectiveSeamAllowance(p));
        const fix: Finding['fix'] = pc.sourceModuleId
          ? { kind: 'removeModule', moduleId: pc.sourceModuleId }
          : {
              kind: 'widenBase',
              toMm: Math.max(LIMITS.baseWidthMm.min, Math.floor((usableW - d.spineW - 2 * nz) / 2)),
            };
        findings.push({
          ruleId: 'V-G-20',
          severity: 'error',
          subject: pc.sourceModuleId ? { kind: 'module', id: pc.sourceModuleId } : { kind: 'panel' },
          values: { teil: pc.nameKey, breite: Math.round(needW), einlage: planWidth, nutz: usableW },
          fix,
          dismissible: false,
        });
      }
      // Vinyl: feste Bahnenbreite (PRACTICE.vinylWidthMm), kein wirksamer
      // Projekt-Fix möglich — die Sperre kommt über fabricPlan.valid (#63).
    }
    if (pc.role !== 'panel' && pc.role !== 'construction' && pc.role !== 'lining' && pc.role !== 'stabilizer' && pc.sourceModuleId) {
      const minSide = Math.min(pc.netW, pc.netH);
      if (minSide < PRACTICE.minTurnMm) {
        const hard = minSide < 10;
        findings.push({
          ruleId: 'V-G-18',
          severity: hard ? 'error' : 'warn',
          subject: { kind: 'module', id: pc.sourceModuleId },
          values: { teil: pc.nameKey, mass: Math.round(minSide), min: PRACTICE.minTurnMm },
          fix: { kind: 'removeModule', moduleId: pc.sourceModuleId },
          dismissible: !hard,
        });
      }
    }
  });

  const dedup = new Map<string, Finding>();
  for (const f of findings) {
    const k = findingKey(f);
    if (!dedup.has(k)) dedup.set(k, f);
  }
  const orderedFindings = [...dedup.values()].sort(
    (a, b) =>
      (a.severity === 'error' ? 0 : a.severity === 'warn' ? 1 : 2) -
        (b.severity === 'error' ? 0 : b.severity === 'warn' ? 1 : 2) ||
      a.ruleId.localeCompare(b.ruleId) ||
      JSON.stringify(a.values).localeCompare(JSON.stringify(b.values)),
  );
  // Fix-Ziele sind erst dann ein Angebot, wenn die echte Reparaturpipeline
  // (inklusive LIMITS-Klemmung, Formnormalisierung und erneuter Konstruktion)
  // das Ziel-Finding beseitigt. Der interne zweite Aufbau überspringt diese
  // Prüfung, damit keine Rekursion entsteht. Identische Fixes werden geteilt.
  const fixValidationCache = new Map<string, readonly Finding[]>();
  const sorted = validateFixTargets
    ? orderedFindings.map((finding) => {
        const fix = finding.fix;
        if (!fix || fix.kind === 'addModule') return finding;
        const needsTargetValidation = fixIsClamped(p, fix) ||
          ['V-M02-01', 'V-M05-01', 'V-G-01', 'V-G-13'].includes(finding.ruleId);
        if (!needsTargetValidation) return finding;
        // Bei geklemmten Zielen zählt die tatsächliche Regelwirkung, nicht
        // allein die Abweichung vom Wunschwert: z. B. M03 80 → erlaubte 90 mm
        // behebt die Mindestlänge trotz Clamp. Nur ein verbleibendes Finding
        // entzieht das Angebot.
        const key = JSON.stringify(fix);
        let afterFindings = fixValidationCache.get(key);
        if (!afterFindings) {
          const candidate = applyFix(p, fix);
          if (candidate === p) return { ...finding, fix: undefined };
          const candidateConstruction = constructInternal(candidate, false);
          afterFindings = candidateConstruction.findings;
          fixValidationCache.set(key, afterFindings);
        }
        return afterFindings.some((candidate) => isSameFixTarget(finding, candidate))
          ? { ...finding, fix: undefined }
          : finding;
      })
    : orderedFindings;

  // Kapazität und Konstruktion sind zwei Sichten auf denselben physikalischen
  // Zustand. Eine blockierende Modulregel darf niemals neben `fits: true`
  // bestehen (#89). Die fachlichen Parametrikformeln werden dadurch nicht
  // ersetzt, sondern um die tatsächliche Validierungssicht ergänzt.
  const errorModuleIds = new Set(
    sorted.flatMap((f) =>
      f.severity === 'error' && f.subject.kind === 'module' ? [f.subject.id] : [],
    ),
  );
  const modulesWithConsistentFits = modules.map((m) => {
    if (!m.parametric || !m.parametric.capacity.fits || !errorModuleIds.has(m.instanceId)) return m;
    return {
      ...m,
      parametric: {
        ...m.parametric,
        capacity: { ...m.parametric.capacity, fits: false },
      },
    };
  });

  const flap = rect(0, 0, d.faceW, d.faceH);
  const book = rect(0, 0, d.bookW, d.bookH);
  const fabricAreaM2 = pieces
    .filter((x) => x.kind === 'cut' && (x.material === 'fabric' || x.material === 'lining' || x.material === 'contrast'))
    .reduce((a, x) => a + (x.w * x.h * x.count) / 1e6, 0);
  const seamLengthMm = pieces.filter((x) => x.kind === 'cut').reduce((a, x) => a + 2 * (x.w + x.h) * x.count, 0);
  const availW = Math.max(0, d.faceW - 2 * PRACTICE.edgeMarginMm);
  const availH = Math.max(0, d.faceH - 2 * PRACTICE.edgeMarginMm);
  const totalUsed = rows.reduce((a, r) => a + r.usedMm, 0);
  const totalAvail = rows.length * availW;
  const totalRowHeightMm = rows.reduce((a, r) => a + (r.usedMm > 0 ? r.rect.h : 0), 0);
  const freeMaxBottom = modules.reduce(
    (mx, m) => (!m.exterior && m.freePositioned ? Math.max(mx, m.rect.y + m.rect.h - PRACTICE.edgeMarginMm) : mx),
    0,
  );
  const effectiveHeightMm = Math.max(totalRowHeightMm, freeMaxBottom);
  const rightOrigin = d.rightOrigin;
  const exactMaterialsRatio =
    materials.length > 0 ? materials.filter((m) => m.certainty === 'exact').length / materials.length : 1;

  const evaluation = evaluateConstruction({
    base: {
      widthMm: d.faceW,
      heightMm: d.faceH,
      spineWidthMm: d.bulkAgainst === 'depth' ? (normBase.depthMm ?? 80) : d.bulkAgainst === 'none' ? 40 : d.spineW,
      cornerRadiusMm: normBase.cornerRadiusMm,
      hasLining: normBase.hasLining,
    },
    settings: p.settings,
    modules: modulesWithConsistentFits.map((m) => {
      if (m.exterior) {
        return {
          id: m.instanceId,
          typeId: m.typeId,
          side: m.side,
          params: m.params,
          rect: { w: m.rect.w, h: m.rect.h },
          overflows: false,
        };
      }
      const sideLeftEdge = m.side === 'right' ? rightOrigin + PRACTICE.edgeMarginMm : PRACTICE.edgeMarginMm;
      const sideRightEdge = m.side === 'right' ? rightOrigin + d.faceW - PRACTICE.edgeMarginMm : d.faceW - PRACTICE.edgeMarginMm;
      const overflows =
        m.rect.x < sideLeftEdge - 0.5 ||
        m.rect.x + m.rect.w > sideRightEdge + 0.5 ||
        m.rect.y < PRACTICE.edgeMarginMm - 0.5 ||
        m.rect.y + m.rect.h > d.faceH - PRACTICE.edgeMarginMm + 0.5;
      return {
        id: m.instanceId,
        typeId: m.typeId,
        side: m.side,
        params: m.params,
        rect: { w: m.rect.w, h: m.rect.h },
        overflows,
      };
    }),
    rows: rows.map((r) => ({
      height: r.usedMm > 0 ? r.rect.h : 0,
      fillLeftPct: r.fillLeftPct,
      fillRightPct: r.fillRightPct,
      fillPct: r.fillPct,
      channelFills: r.channelFills,
      overflowLeftMm: Math.max(0, r.usedLeft - r.availLeft),
      overflowRightMm: Math.max(0, r.usedRight - r.availRight),
    })),
    totalRowHeightMm: effectiveHeightMm,
    availHeightMm: availH,
    availWidthMm: availW,
    fabricPlan: {
      fabricWidthMm: p.settings.fabricWidthMm,
      usedHeightMm: fabricPlan?.usedHeightMm ?? 0,
      pieces: fabricPlan?.pieces ?? [],
      // Alle Flächenpläne müssen gültig sein: ein ungültiger Plan bedeutet,
      // dass mindestens ein Teil dort nicht platziert werden kann (#63).
      valid: [fabricPlan, ...SHEET_MATERIAL_KINDS.map((k) => fabricPlans[k])]
        .every((plan) => plan == null || plan.pieces.length === 0 || plan.valid),
    },
    findings: sorted,
    exactMaterialsRatio,
    operationCount: operations.length,
  });

  // I7/I8: der Hash hängt nur an der ABSICHT (Base, Zeilen, Modulparameter, Praxisversion),
  // nicht an IDs, Zeitstempeln oder der Speicherreihenfolge. Optionale Felder (xMm/yMm/anchorId)
  // fließen genau dann ein, wenn sie gesetzt sind — bestehende Book-Projekte ohne
  // Zusatzoptionen behalten exakt ihren kanonischen Hash-Aufbau.
  const rowIndex = new Map(p.rows.map((r, i) => [r.id, i]));
  // Der Hash bleibt ein Fingerabdruck der gelieferten Absicht (inklusive
  // explizit gespeicherter Teilparameter), nicht der intern aufgefüllten
  // Defaults. Dadurch bleiben bestehende Projektdateien hashstabil.
  const source = input;
  const canonicalBase: ProjectBase = {
    form: source.base.form,
    widthMm: source.base.widthMm,
    heightMm: source.base.heightMm,
    spineWidthMm: source.base.spineWidthMm,
    cornerRadiusMm: source.base.cornerRadiusMm,
    hasLining: source.base.hasLining,
    ...(source.base.depthMm !== undefined ? { depthMm: source.base.depthMm } : {}),
    ...(source.base.options !== undefined
      ? {
          options: Object.fromEntries(
            Object.keys(source.base.options)
              .sort()
              .map((k) => [k, source.base.options![k]!]),
          ),
        }
      : {}),
    ...(source.base.constructionMode !== undefined ? { constructionMode: source.base.constructionMode } : {}),
    ...(source.base.panels !== undefined ? { panels: source.base.panels } : {}),
  };
  const hashInput = JSON.stringify({
    practice: PRACTICE.version,
    base: canonicalBase,
    rows: source.rows.map((r) => r.name),
    modules: source.modules
      .map((m, i) => ({ m, i, row: rowIndex.get(m.rowId) ?? source.rows.length }))
      .sort((a, b) => a.row - b.row || a.i - b.i)
      .map(({ m, row }) => ({
        typeId: m.typeId,
        row,
        params: Object.keys(m.params)
          .sort()
          .map((k) => [k, m.params[k]]),
        rotation: m.rotation,
        side: m.side,
        // Lock-Zustand ist fixrelevant: V-G-21 wählt sein Zielmodul danach aus
        // (#94/M-68). Er wird nur bei gesperrten Modulen aufgenommen, damit
        // Bestandshashes ungesperrter Projekte unverändert bleiben.
        ...(m.locked ? { locked: true } : {}),
        ...(isFreePositioned(m) ? { xMm: m.xMm, yMm: m.yMm } : {}),
        ...(m.anchorId ? { anchorId: m.anchorId } : {}),
      })),
    settings: source.settings,
  });

  const panelLayout = computeLinearPanelLayout(resolveProjectPanels(p.base), p.base.constructionMode);

  return {
    projectHash: hashString(hashInput),
    practiceVersion: PRACTICE.version,
    design: d,
    panelLayout,
    anchors,
    flap,
    book,
    rows,
    modules: modulesWithConsistentFits,
    pieces,
    materials,
    fabricPlan,
    fabricPlans,
    operations,
    findings: sorted,
    evaluation,
    metrics: {
      moduleCount: p.modules.length,
      pieceCount: pieces.length,
      cutPieceCount: pieces.filter((x) => x.kind === 'cut').reduce((a, x) => a + x.count, 0),
      fabricAreaM2: Math.round(fabricAreaM2 * 1000) / 1000,
      seamLengthMm: Math.round(seamLengthMm),
      channelFillPct: totalAvail > 0 ? Math.round((totalUsed / totalAvail) * 100) : 0,
      errorCount: sorted.filter((f) => f.severity === 'error').length,
      warnCount: sorted.filter((f) => f.severity === 'warn').length,
    },
  };
}
