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
import { findingKey } from './fixes';
import { computeSpineBulk, evaluateConstruction, type ConstructionEvaluation } from './evaluation';
import {
  nestPieces,
  type FabricPlan,
  type NestingOptions,
  type NestingPieceInput,
  type PlacedFabricPiece,
} from './nesting';
import type {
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
  SewingOperation,
  Certainty,
  Side,
} from './types';

// ─── Projektmodell (Eingabe) ─────────────────────────────────────────────────
// v3: `Instance.side` — auf welcher Innenfläche ein Modul sitzt. Siehe
// docs/architecture/positioning-model-decision.md. Migration v2→v3 vergibt
// 'left' (nicht-destruktiv: ein v2-Projekt sieht danach genauso aus wie vorher).
export const SCHEMA_VERSION = 4;

export type { Side, ConstructionEvaluation };

export interface ProjectBase {
  readonly form: 'book';
  readonly widthMm: number;
  readonly heightMm: number;
  readonly spineWidthMm: number;
  readonly cornerRadiusMm: number;
  readonly hasLining: boolean;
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
  /** Optionale freie X-Koordinate (mm, relativ zum linken Rand der eigenen Innenfläche). */
  readonly xMm?: number;
  /** Optionale freie Y-Koordinate (mm, relativ zum oberen Panelrand). */
  readonly yMm?: number;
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
  readonly rect: Rect;
  /** Äußere Nahtzugaben-Kontur (Fertigmaß + Kanten-Nahtzugaben). */
  readonly seamRect: Rect;
  /** Welt-orientierte Kanten-Nahtzugaben (nach Rotation) in mm. */
  readonly edgeAllowances: EdgeAllowances;
  /** True, wenn das Modul eine freie 2D-Position (xMm/yMm) trägt. */
  readonly freePositioned: boolean;
  readonly rotation: number;
  readonly params: Params;
  readonly locked: boolean;
  readonly prims: readonly Prim[];
  readonly summary: string;
  /** Funktional-parametrische Auswertung (Single Source of Truth für Kapazität, Grenzen, Kompatibilität). */
  readonly parametric: ParametricEvaluation;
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
}

export interface ComputedPiece extends PieceSpec {
  readonly netRect: Rect;
  readonly cutRect: Rect;
  readonly radius: number;
  readonly sourceModuleId?: string;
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
  /** Kaufhinweis in Metern bei Meterware (Fläche ÷ Stoffbreite). */
  readonly meters?: number;
  readonly certainty: Certainty;
  readonly basisKey: string;
  readonly basisValues: Readonly<Record<string, number | string>>;
  readonly purchaseHintKey?: string;
  readonly sources: readonly string[];
}

export type { FabricPlan, PlacedFabricPiece };

export interface Construction {
  readonly projectHash: string;
  readonly practiceVersion: string;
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
  /** Zentrale 2D-Zuschnittpläne aller Flächenmaterialien (`fabric`, `lining`, `interfacing`, `batting`, `vinyl`). */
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

/** Belegte Maße eines Moduls (Rotation 90/270 tauscht Breite und Höhe). */
export function occupied(inst: Instance, ctx: LayoutContext): { w: Mm; h: Mm } {
  const def = moduleDef(inst.typeId);
  const w = def.width(inst.params, ctx);
  const h = def.height(inst.params, ctx);
  return inst.rotation % 180 === 90 ? { w: h, h: w } : { w, h };
}

function baseContext(p: Project): LayoutContext {
  const availW = p.base.widthMm - 2 * PRACTICE.edgeMarginMm;
  return {
    channelFreeMm: mm(availW),
    panelWidthMm: mm(p.base.widthMm),
    panelHeightMm: mm(p.base.heightMm),
    rowHeightMm: mm(Math.max(0, p.base.heightMm - 2 * PRACTICE.edgeMarginMm)),
    seamAllowanceMm: effectiveSeamAllowance(p),
    fabricWidthMm: mm(p.settings.fabricWidthMm),
    spineWidthMm: mm(p.base.spineWidthMm),
  };
}


/**
 * Prüfkontext für ein Modul: freier Platz in seiner Zeichenrichtung.
 * `drawWide` = das Modul steht quer (90°/270°), die Achsen sind getauscht.
 */
function checkContext(p: Project, drawWide: boolean, freeAlongRow: number, rowRoom: number): LayoutContext {
  const base = baseContext(p);
  // Quer stehende Module prüfen gegen die ZEILE als Ganzes: ihre 214 mm Inhalt
  // laufen waagerecht, ihre 18 mm Dicke senkrecht. Die Restplatz-Rechnung der
  // Zeile ist Sache von V-G-01, nicht die eines einzelnen Moduls.
  const availW = p.base.widthMm - 2 * PRACTICE.edgeMarginMm;
  return drawWide
    ? { ...base, channelFreeMm: mm(rowRoom), rowHeightMm: mm(availW) }
    : { ...base, channelFreeMm: mm(freeAlongRow), rowHeightMm: mm(rowRoom) };
}

/** Bei 90°/270°-Drehung werden Höhen- und Breiten-Fixes vertauscht:
 *  „Mäppchen breiter machen" wird zu „Mäppchen höher machen" und umgekehrt,
 *  damit der angebotene Fix zur gedrehten Geometrie passt. */
function orientFinding(f: Finding, swap: boolean, p: Project): Finding {
  if (!swap || !f.fix) return f;
  if (f.fix.kind === 'widenBase') {
    const delta = Math.max(1, f.fix.toMm - p.base.widthMm);
    return { ...f, fix: { kind: 'growHeight', toMm: Math.round(p.base.heightMm + delta) } };
  }
  if (f.fix.kind === 'growHeight') {
    const delta = Math.max(1, f.fix.toMm - p.base.heightMm);
    return { ...f, fix: { kind: 'widenBase', toMm: Math.round(p.base.widthMm + delta) } };
  }
  return f;
}

/** Prüft, ob eine Instanz eine gültige freie 2D-Position (xMm/yMm) trägt. */
export function isFreePositioned(inst: Instance): inst is Instance & { readonly xMm: number; readonly yMm: number } {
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

function findNonOverlappingSpot(
  target: PlacedModule,
  all: readonly PlacedModule[],
  flapW: number,
  flapH: number,
  rightOrigin: number,
  nz: number,
  preferSeamClear: boolean,
  requireSeamInBounds: boolean,
): { readonly side: Side; readonly xMm: number; readonly yMm: number } | null {
  const sides: readonly Side[] = target.side === 'left' ? ['left', 'right'] : ['right', 'left'];
  const curLocalX = target.side === 'right' ? target.rect.x - rightOrigin : target.rect.x;
  const curLocalY = target.rect.y;
  const ea = target.edgeAllowances;

  for (const side of sides) {
    const origin = side === 'right' ? rightOrigin : 0;
    const minX = requireSeamInBounds ? Math.max(PRACTICE.edgeMarginMm, ea.left) : PRACTICE.edgeMarginMm;
    const maxX = flapW - (requireSeamInBounds ? Math.max(PRACTICE.edgeMarginMm, ea.right) : PRACTICE.edgeMarginMm) - target.rect.w;
    const minY = requireSeamInBounds ? Math.max(PRACTICE.edgeMarginMm, ea.top) : PRACTICE.edgeMarginMm;
    const maxY = flapH - (requireSeamInBounds ? Math.max(PRACTICE.edgeMarginMm, ea.bottom) : PRACTICE.edgeMarginMm) - target.rect.h;
    if (maxX < minX - 0.01 || maxY < minY - 0.01) continue;

    const others = all.filter((m) => m.side === side && m.instanceId !== target.instanceId);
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

    for (const c of candidates) {
      const worldX = origin + c.x;
      const candRect = rect(worldX, c.y, target.rect.w, target.rect.h);
      let netHit = false;
      for (const o of others) {
        const ov = rectOverlap(candRect, o.rect);
        if (ov.ow > 0.5 && ov.oh > 0.5) {
          netHit = true;
          break;
        }
      }
      if (netHit) continue;

      const dist = side === target.side ? Math.hypot(c.x - curLocalX, c.y - curLocalY) : 10000 + c.y * 10 + c.x;
      if (!bestAny || dist < bestAny.dist) bestAny = { x: c.x, y: c.y, dist };

      if (preferSeamClear) {
        const candSeam = rect(worldX - ea.left, c.y - ea.top, target.rect.w + ea.left + ea.right, target.rect.h + ea.top + ea.bottom);
        let heavySeam = false;
        for (const o of others) {
          const sov = rectOverlap(candSeam, o.seamRect);
          if (Math.min(sov.ow, sov.oh) > nz + 0.5) {
            heavySeam = true;
            break;
          }
        }
        if (!heavySeam && (!bestClean || dist < bestClean.dist)) {
          bestClean = { x: c.x, y: c.y, dist };
        }
      }
    }

    const pick = bestClean ?? bestAny;
    if (pick) return { side, xMm: pick.x, yMm: pick.y };
  }
  return null;
}

// ─── Layout ──────────────────────────────────────────────────────────────────
// Seit v3 wird je Innenfläche (`side`) platziert: linke Module auf dem linken
// Flap [0, width], rechte auf dem rechten Flap [width+spine, 2·width+spine].
// Module ohne explizite `(xMm, yMm)` werden wie bisher zeilenweise gepackt
// (100 % abwärtskompatibel); Module mit `(xMm, yMm)` sitzen frei auf ihrer
// Innenfläche mit geschütztem Mittel-Falz und sichtbarer Kanten-Nahtzugabe.
function layout(p: Project): { rows: PlacedRow[]; modules: PlacedModule[]; findings: Finding[] } {
  const findings: Finding[] = [];
  const availW = p.base.widthMm - 2 * PRACTICE.edgeMarginMm;
  const availH = p.base.heightMm - 2 * PRACTICE.edgeMarginMm;
  const nz = effectiveSeamAllowance(p);
  const flapW = p.base.widthMm;
  const flapH = p.base.heightMm;
  // Ursprung der rechten Innenfläche im Buch-Koordinatensystem.
  const rightOrigin = flapW + p.base.spineWidthMm;

  const ctx0 = baseContext(p);

  // 1. Rohe Modulmaße je Zeile (getrennt nach zeilengepackt vs. frei positioniert)
  const raw = p.rows.map((row) => {
    const insts = p.modules.filter((m) => m.rowId === row.id);
    const dims = insts.map((inst) => ({ inst, dim: occupied(inst, ctx0), free: isFreePositioned(inst) }));
    const rowDims = dims.filter((d) => !d.free);
    const freeDims = dims.filter((d) => d.free);
    const height = rowDims.reduce((acc, d) => Math.max(acc, d.dim.h), 0);
    return { row, insts, dims, rowDims, freeDims, height };
  });

  const totalHeight = raw.reduce((acc, r) => acc + r.height, 0);
  const overflowH = Math.max(0, totalHeight - availH);

  // 2. Platzieren — zeilengepackte Module über zwei x-Cursor, freie Module direkt an (xMm, yMm).
  let y = PRACTICE.edgeMarginMm;
  const placedRows: PlacedRow[] = [];
  const placedModules: PlacedModule[] = [];
  let hasAnyFree = false;

  const placeOne = (inst: Instance, dim: { w: Mm; h: Mm }, rowId: string, rowName: string, worldX: number, worldY: number, free: boolean, freeAlongRow: number, rowRoom: number): void => {
    const def = moduleDef(inst.typeId);
    const swap = inst.rotation % 180 === 90;
    const checkCtx = checkContext(p, swap, freeAlongRow, rowRoom);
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
      rect: rectPlaced,
      seamRect,
      edgeAllowances: worldAllowances,
      freePositioned: free,
      rotation: inst.rotation,
      params: inst.params,
      locked: inst.locked,
      prims: def.draw(inst.params, drawW, drawH),
      summary: def.summary(inst.params),
      parametric: evaluateModuleParametrics(inst.typeId, inst.params, ctx0),
    });

    findings.push(...def.validate(inst.params, checkCtx, inst.id).map((f) => orientFinding(f, swap, p)));

    // V-G-11: Fadenlauf-Regel — fadenlaufkritische Module (z. B. Nadelkanal M06)
    // dürfen nicht 90°/270° gedreht werden, da der Kanal sonst quer ausleiert.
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

    // V-G-14: Einzelnes Modul ist höher als der Raum, der seiner Zeile bleibt
    // (Panel-Nutzhöhe abzüglich der übrigen Zeilen). Damit kollidieren mehrere
    // hohe Zeilen nicht erst über die Summenregel, sondern direkt am Modul.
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
    }
  };

  for (const r of raw) {
    const othersH = totalHeight - r.height;
    const rowRoom = Math.max(0, availH - othersH);

    // Belegte Zeilenbreite je Seite (gilt für zeilengepackte Module).
    const usedLeft = r.rowDims.filter((d) => d.inst.side !== 'right').reduce((a, d) => a + d.dim.w, 0);
    const usedRight = r.rowDims.filter((d) => d.inst.side === 'right').reduce((a, d) => a + d.dim.w, 0);

    let xLeft = PRACTICE.edgeMarginMm;
    let xRight = rightOrigin + PRACTICE.edgeMarginMm;

    for (const { inst, dim, free } of r.dims) {
      const isRight = inst.side === 'right';
      if (free && isFreePositioned(inst)) {
        hasAnyFree = true;
        const worldX = (isRight ? rightOrigin : 0) + inst.xMm;
        placeOne(inst, dim, r.row.id, r.row.name, worldX, inst.yMm, true, availW, availH);
      } else {
        const usedSide = isRight ? usedRight : usedLeft;
        const freeAlongRow = Math.max(0, availW - (usedSide - dim.w));
        const x = isRight ? xRight : xLeft;
        placeOne(inst, dim, r.row.id, r.row.name, x, y, false, freeAlongRow, rowRoom);
        if (isRight) xRight += dim.w;
        else xLeft += dim.w;
      }
    }

    const usedMm = mm(Math.max(usedLeft, usedRight));
    const fillLeftPct = availW > 0 ? Math.round((usedLeft / availW) * 100) : 0;
    const fillRightPct = availW > 0 ? Math.round((usedRight / availW) * 100) : 0;
    const fillPct = Math.max(fillLeftPct, fillRightPct);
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
    });
    y += r.height;
  }

  // Bei freier 2D-Positionierung deterministische Lesereihenfolge (Seite → Band → X)
  if (hasAnyFree) {
    placedModules.sort(
      (a, b) =>
        (a.side === b.side ? 0 : a.side === 'left' ? -1 : 1) ||
        Math.round(a.rect.y / 14) - Math.round(b.rect.y / 14) ||
        a.rect.x - b.rect.x ||
        a.instanceId.localeCompare(b.instanceId),
    );
  }

  // 3. Globale Regeln — Kanalüberlauf PRO SEITE (V-G-01) für zeilengepackte Module
  const rowOverflowSide = new Set<string>();
  for (const r of placedRows) {
    for (const [sideKey, sideLabel, usedSide] of [
      ['left', 'links', r.usedLeft],
      ['right', 'rechts', r.usedRight],
    ] as const) {
      if (usedSide > availW) {
        rowOverflowSide.add(`${r.id}:${sideKey}`);
        findings.push({
          ruleId: 'V-G-01',
          severity: 'error',
          subject: { kind: 'panel' },
          values: {
            zeile: r.name,
            seite: sideLabel,
            belegt: Math.round(usedSide),
            verfuegbar: Math.round(availW),
            fehlt: Math.round(usedSide - availW),
          },
          fix: { kind: 'widenBase', toMm: Math.round(flapW + (usedSide - availW)) },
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

  // 3b. Freie 2D- & Nahtzugaben-Regeln (V-G-21 .. V-G-24)
  const outOfBoundsIds = new Set<string>();

  // V-G-22: Frei positioniertes Modul überschreitet Nutzrand oder Mittel-Falz
  for (const pm of placedModules) {
    if (!pm.freePositioned) continue;
    const origin = pm.side === 'right' ? rightOrigin : 0;
    const minX = origin + PRACTICE.edgeMarginMm;
    const maxX = origin + flapW - PRACTICE.edgeMarginMm;
    const minY = PRACTICE.edgeMarginMm;
    const maxY = flapH - PRACTICE.edgeMarginMm;

    const overLeft = Math.max(0, minX - pm.rect.x);
    const overRight = Math.max(0, pm.rect.x + pm.rect.w - maxX);
    const overTop = Math.max(0, minY - pm.rect.y);
    const overBottom = Math.max(0, pm.rect.y + pm.rect.h - maxY);
    const maxOver = Math.max(overLeft, overRight, overTop, overBottom);
    if (maxOver <= 0.5) continue;

    outOfBoundsIds.add(pm.instanceId);
    let fix: Finding['fix'];
    if (pm.rect.w > availW) {
      fix = { kind: 'widenBase', toMm: Math.round(pm.rect.w + 2 * PRACTICE.edgeMarginMm) };
    } else if (pm.rect.h > availH) {
      fix = { kind: 'growHeight', toMm: Math.round(pm.rect.h + 2 * PRACTICE.edgeMarginMm) };
    } else {
      const spot = findNonOverlappingSpot(pm, placedModules, flapW, flapH, rightOrigin, nz, false, false);
      const clampedX = Math.round(clamp(pm.rect.x - origin, PRACTICE.edgeMarginMm, flapW - PRACTICE.edgeMarginMm - pm.rect.w));
      const clampedY = Math.round(clamp(pm.rect.y, PRACTICE.edgeMarginMm, flapH - PRACTICE.edgeMarginMm - pm.rect.h));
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

  // V-G-21 (Netto-Überlappung = strenger Fehler) & V-G-23 (starke NZ-Überlappung = Warnung)
  for (let i = 0; i < placedModules.length; i++) {
    const a = placedModules[i]!;
    for (let j = i + 1; j < placedModules.length; j++) {
      const b = placedModules[j]!;
      if (a.side !== b.side) continue;

      const netOv = rectOverlap(a.rect, b.rect);
      if (netOv.ow > 0.5 && netOv.oh > 0.5) {
        const mover = b.locked && !a.locked ? a : b;
        const spot = findNonOverlappingSpot(mover, placedModules, flapW, flapH, rightOrigin, nz, true, false);
        const fix: Finding['fix'] = spot
          ? { kind: 'moveModuleFree', moduleId: mover.instanceId, side: spot.side, xMm: spot.xMm, yMm: spot.yMm }
          : { kind: 'widenBase', toMm: Math.round(flapW + Math.ceil(netOv.ow) + 12) };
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
          const spot = findNonOverlappingSpot(mover, placedModules, flapW, flapH, rightOrigin, nz, true, false);
          const fix: Finding['fix'] = spot
            ? { kind: 'moveModuleFree', moduleId: mover.instanceId, side: spot.side, xMm: spot.xMm, yMm: spot.yMm }
            : { kind: 'widenBase', toMm: Math.round(flapW + Math.ceil(minOverlap)) };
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

  // V-G-24: Äußere Nahtzugabe ragt über physische Panelkante / Mittel-Falz hinaus (Warnung)
  for (const pm of placedModules) {
    if (outOfBoundsIds.has(pm.instanceId)) continue;
    if (!pm.freePositioned && (overflowH > 0 || rowOverflowSide.has(`${pm.rowId}:${pm.side}`))) continue;
    const origin = pm.side === 'right' ? rightOrigin : 0;
    const clipLeft = Math.max(0, origin - pm.seamRect.x);
    const clipRight = Math.max(0, pm.seamRect.x + pm.seamRect.w - (origin + flapW));
    const clipTop = Math.max(0, 0 - pm.seamRect.y);
    const clipBottom = Math.max(0, pm.seamRect.y + pm.seamRect.h - flapH);
    const maxClip = Math.max(clipLeft, clipRight, clipTop, clipBottom);
    if (maxClip <= 0.5) continue;

    const spot = findNonOverlappingSpot(pm, placedModules, flapW, flapH, rightOrigin, nz, false, true);
    let fix: Finding['fix'];
    if (spot) {
      fix = { kind: 'moveModuleFree', moduleId: pm.instanceId, side: spot.side, xMm: spot.xMm, yMm: spot.yMm };
    } else if (clipLeft > 0 || clipRight > 0) {
      fix = { kind: 'widenBase', toMm: Math.round(flapW + Math.ceil(clipLeft + clipRight)) };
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
    const hasClosure = p.modules.some((m) => m.typeId === 'M07' || m.typeId === 'M08' || m.typeId === 'M19');
    if (!hasClosure) {
      findings.push({
        ruleId: 'V-G-10',
        severity: 'warn',
        subject: { kind: 'project' },
        values: { hoehe: Math.round(flapH) },
        fix: { kind: 'addModule', typeId: 'M07' },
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
    const closures = p.modules.filter((m) => m.typeId === 'M07' || m.typeId === 'M08' || m.typeId === 'M19');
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

    // V-G-25: Gegenüberliegende harte Beschläge (RV, Snaps, Haken, Knopf) treffen beim Zuklappen aufeinander
    const hasProtectiveLayer = p.modules.some((m) => m.typeId === 'M21' || m.typeId === 'M13');
    if (!hasProtectiveLayer) {
      const leftHard = placedModules.filter((m) => m.side === 'left' && m.parametric.compatibility.hasHardHardware);
      const rightHard = placedModules.filter((m) => m.side === 'right' && m.parametric.compatibility.hasHardHardware);
      let worst: { a: PlacedModule; b: PlacedModule; mm: number } | null = null;
      for (const a of leftHard) {
        const foldedA = rect(rightOrigin + (flapW - (a.rect.x + a.rect.w)), a.rect.y, a.rect.w, a.rect.h);
        for (const b of rightHard) {
          const ov = rectOverlap(foldedA, b.rect);
          if (ov.ow > 6 && ov.oh > 6) {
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
    for (const lower of placedModules) {
      const minGap = lower.parametric.compatibility.accessClearanceTopMm;
      if (minGap <= 0) continue;
      for (const upper of placedModules) {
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
  if (p.modules.length > 0 && overflowH === 0 && remainingH < PRACTICE.minVerticalReserveMm && heightFillPct > LIMITS.channelFillWarnPct) {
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

  // V-G-16: Bund-Kapazität gegen gefaltetes Innen-Volumen
  if (p.modules.length > 0) {
    const bulk = computeSpineBulk(p.modules, p.base.hasLining);
    const deficit = bulk.requiredSpineMm - p.base.spineWidthMm;
    if (deficit > 0) {
      const hard = deficit >= 8 || (bulk.leftBulkMm > 0 && bulk.rightBulkMm > 0 && deficit >= 4);
      findings.push({
        ruleId: 'V-G-16',
        severity: hard ? 'error' : 'warn',
        subject: { kind: 'panel' },
        values: {
          bund: Math.round(p.base.spineWidthMm),
          benoetigt: bulk.requiredSpineMm,
          fehlt: deficit,
        },
        fix: { kind: 'setSpineWidth', toMm: bulk.requiredSpineMm },
        dismissible: !hard,
      });
    }
  }

  for (const r of placedRows) {
    if (r.fillPct > LIMITS.channelFillWarnPct && r.usedMm > 0) {
      // Ziel-Auslastung ≤ 95 %: usedMm / availW' ≤ 0,95 → availW' ≥ usedMm / 0,95.
      // `usedMm ≤ availW` (sonst feuert V-G-01), also ist das Ergebnis größer als
      // die aktuelle Panelbreite — ein Fix, der verkleinert oder auf 0 setzt, ist ausgeschlossen.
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

  if (p.base.cornerRadiusMm > 0 && p.base.cornerRadiusMm < p.settings.seamAllowanceMm + 2) {
    findings.push({
      ruleId: 'V-G-05',
      severity: 'error',
      subject: { kind: 'panel' },
      values: { radius: p.base.cornerRadiusMm, nz: p.settings.seamAllowanceMm },
      fix: { kind: 'setCornerRadius', toMm: p.settings.seamAllowanceMm + 4 },
      dismissible: false,
    });
  }

  // V-G-15: Eckenradius-Kollision mit äußeren Modulen (exakter Kreisbogen-Schnitt)
  const rCorner = p.base.cornerRadiusMm;
  const bookW = 2 * flapW + p.base.spineWidthMm;
  if (rCorner > PRACTICE.edgeMarginMm && placedModules.length > 0) {
    const cornerIntrusion = (dx: number, dy: number): number => {
      if (dx >= rCorner || dy >= rCorner || dx < PRACTICE.edgeMarginMm || dy < PRACTICE.edgeMarginMm) return 0;
      return Math.hypot(rCorner - dx, rCorner - dy) - rCorner;
    };
    let worstIntrusion = 0;
    let worstSafeR = rCorner;
    let worstModId = '';
    for (const pm of placedModules) {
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
function buildPieces(p: Project, modules: readonly PlacedModule[]): ComputedPiece[] {
  const nz = effectiveSeamAllowance(p);
  const pieces: ComputedPiece[] = [];

  const panelW = 2 * p.base.widthMm + p.base.spineWidthMm;
  const panelH = p.base.heightMm;

  const mk = (spec: PieceSpec, sourceModuleId?: string): ComputedPiece => {
    const cutRect = rect(0, 0, spec.w, spec.h);
    const hasSA = spec.kind === 'cut' && (spec.netW < spec.w || spec.netH < spec.h);
    const nx =
      spec.netX !== undefined
        ? spec.netX
        : hasSA
          ? Math.max(0, Math.round((spec.w - spec.netW) / 2))
          : 0;
    const ny =
      spec.netY !== undefined
        ? spec.netY
        : hasSA
          ? Math.max(0, Math.round((spec.h - spec.netH) / 2))
          : 0;
    const netRect = spec.kind === 'cut' ? rect(nx, ny, Math.max(0, spec.netW), Math.max(0, spec.netH)) : rect(0, 0, spec.w, spec.h);
    const radius = spec.role === 'panel' || spec.role === 'lining' ? p.base.cornerRadiusMm : 0;
    return {
      ...spec,
      netRect,
      cutRect,
      radius,
      ...(sourceModuleId ? { sourceModuleId } : {}),
    };
  };

  // Bund-/Falzlinien + Modul-Platzierungen in CUT-Koordinaten des Hauptteils.
  // Das Nähfeld (net) liegt um (nz, nz) versetzt im Zuschnitt; die Buch-
  // Modulkoordinaten starten am linken Rand des aufgeschlagenen Panels.
  const nzNum = Number(nz);
  const spineLines: readonly Mm[] =
    p.base.spineWidthMm > 0 ? [mm(nzNum + p.base.widthMm), mm(nzNum + p.base.widthMm + p.base.spineWidthMm)] : [];
  const placements = modules.map((m) => ({
    rect: rect(m.rect.x + nzNum, m.rect.y + nzNum, m.rect.w, m.rect.h),
    label: m.typeId,
  }));

  // Grundform: immer vorhanden (T-S-01) — inkl. Bund-Markierung und Aufnähfeldern
  pieces.push({
    ...mk({
      id: 'panel-aussen',
      nameKey: 'piece.panel-aussen',
      kind: 'cut',
      w: mm(panelW + 2 * nz),
      h: mm(panelH + 2 * nz),
      netW: mm(panelW),
      netH: mm(panelH),
      count: 1,
      material: 'fabric',
      grain: 'lengthwise',
      certainty: 'exact',
      role: 'panel',
      foldEdge: 'none',
      noteKey: 'note.panel-aussen',
    }),
    spineLines,
    placements,
  });

  if (p.base.hasLining) {
    pieces.push({
      ...mk({
        id: 'panel-futter',
        nameKey: 'piece.panel-futter',
        kind: 'cut',
        w: mm(panelW + 2 * nz),
        h: mm(panelH + 2 * nz),
        netW: mm(panelW),
        netH: mm(panelH),
        count: 1,
        material: 'lining',
        grain: 'lengthwise',
        certainty: 'exact',
        role: 'lining',
        foldEdge: 'none',
        noteKey: 'note.panel-futter',
      }),
      spineLines,
    });
  }

  for (const m of modules) {
    const def = moduleDef(m.typeId);
    const ctx: LayoutContext = {
      ...baseContext(p),
      seamAllowanceMm: nz,
    };
    const specs = def.pieces(m.params, ctx, m.instanceId);
    // Rotation (90/180/270) dreht Geometrie, Nähfeld (netX/netY) und Bruchkante exakt mit
    for (const spec of specs) {
      if (spec.kind === 'cut' && m.rotation !== 0) {
        const hasSA = spec.netW < spec.w || spec.netH < spec.h;
        const nx0 = spec.netX ?? (hasSA ? Math.max(0, Math.round((spec.w - spec.netW) / 2)) : 0);
        const ny0 = spec.netY ?? (hasSA ? Math.max(0, Math.round((spec.h - spec.netH) / 2)) : 0);
        const fold90: Record<NonNullable<PieceSpec['foldEdge']>, NonNullable<PieceSpec['foldEdge']>> = {
          top: 'right', right: 'bottom', bottom: 'left', left: 'top', none: 'none',
        };
        const fold180: Record<NonNullable<PieceSpec['foldEdge']>, NonNullable<PieceSpec['foldEdge']>> = {
          top: 'bottom', right: 'left', bottom: 'top', left: 'right', none: 'none',
        };
        const fold270: Record<NonNullable<PieceSpec['foldEdge']>, NonNullable<PieceSpec['foldEdge']>> = {
          top: 'left', left: 'bottom', bottom: 'right', right: 'top', none: 'none',
        };
        if (m.rotation === 90) {
          pieces.push(
            mk(
              {
                ...spec,
                w: spec.h,
                h: spec.w,
                netW: spec.netH,
                netH: spec.netW,
                netX: mm(Math.max(0, spec.h - ny0 - spec.netH)),
                netY: mm(nx0),
                foldEdge: fold90[spec.foldEdge ?? 'none'],
              },
              m.instanceId,
            ),
          );
        } else if (m.rotation === 180) {
          pieces.push(
            mk(
              {
                ...spec,
                netX: mm(Math.max(0, spec.w - nx0 - spec.netW)),
                netY: mm(Math.max(0, spec.h - ny0 - spec.netH)),
                foldEdge: fold180[spec.foldEdge ?? 'none'],
              },
              m.instanceId,
            ),
          );
        } else {
          pieces.push(
            mk(
              {
                ...spec,
                w: spec.h,
                h: spec.w,
                netW: spec.netH,
                netH: spec.netW,
                netX: mm(ny0),
                netY: mm(Math.max(0, spec.w - nx0 - spec.netW)),
                foldEdge: fold270[spec.foldEdge ?? 'none'],
              },
              m.instanceId,
            ),
          );
        }
      } else {
        pieces.push(mk(spec, m.instanceId));
      }
    }
  }

  // deterministische Reihenfolge: Grundform zuerst, dann Module, dann ID
  const order = (a: ComputedPiece): number => (a.role === 'panel' ? 0 : a.role === 'lining' ? 1 : 2);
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
      count: p.count,
      material: p.material,
      grain: p.grain,
      foldEdge: p.foldEdge,
      role: p.role,
      sourceModuleId: p.sourceModuleId,
      sourcePieceIndex: pieceIdx,
      spineLines: p.spineLines,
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
  elastic: 'mat.elastic',
  zipper: 'mat.zipper',
  button: 'mat.button',
  snap: 'mat.snap',
  velcro: 'mat.velcro',
  webbing: 'mat.webbing',
  ring: 'mat.ring',
  thread: 'mat.thread',
};

function buildMaterials(
  p: Project,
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

  for (const kind of ['fabric', 'lining', 'interfacing', 'batting', 'vinyl'] as const) {
    const relevant = pieces.filter((pc) => pc.material === kind && pc.kind === 'cut');
    if (relevant.length === 0) continue;
    // Einlage (H250) und Vlies werden typischerweise 90 cm breit verkauft —
    // Klarsichtfolie/Netz ca. 137 cm breit; Außen-/Futterstoff nutzt Projekt-Stoffbreite.
    const planWidth =
      kind === 'fabric' || kind === 'lining'
        ? fabricWidth
        : kind === 'vinyl'
          ? PRACTICE.vinylWidthMm
          : PRACTICE.interfacingWidthMm;
    const plan = packFabric(pieces, planWidth, kind, { gapMm });
    fabricPlans[kind] = plan;
    const areaMm2 = relevant.reduce((acc, pc) => acc + pc.w * pc.h * pc.count, 0);
    const spec =
      kind === 'fabric'
        ? 'canvas-240g'
        : kind === 'lining'
          ? 'popeline'
          : kind === 'interfacing'
            ? 'h250'
            : kind === 'batting'
              ? 'vlies-80g'
              : 'vinyl-03mm';
    lines.push({
      kind,
      spec,
      labelKey: MAT_LABEL[kind],
      amount: areaMm2 > 0 ? Math.max(0.0001, Math.round((areaMm2 / 1e6) * 10000) / 10000) : 0,
      unit: 'm2',
      meters: plan.meters,
      certainty: 'estimated',
      basisKey: relevant.reduce((a, pc) => a + pc.count, 0) === 1 ? 'basis.flaecheOne' : 'basis.flaeche',
      basisValues: {
        teile: relevant.reduce((a, pc) => a + pc.count, 0),
        flaeche: (areaMm2 / 10000).toFixed(1).replace('.', ','), // mm² → dm²
        breite: planWidth,
        verschnitt: plan.wastePct,
      },
      sources: relevant.map((pc) => pc.id),
    });
  }

  // Zusatzmaterialien der Module (Knöpfe, Ösen, Klett, exakte Band/RV-Specs …)
  // Pro Modul: Wenn extraMaterials eine Materialart (z. B. zipper/elastic/webbing)
  // mit konkreter Spezifikation deklariert, übernimmt diese die Stückliste und
  // zieht ihre `sources` aus den Längen-Teilen desselben Moduls — so werden
  // RV (M03), Gummi (M04) und Gurtband (M05) nie doppelt gezählt.
  const ctx0 = baseContext(p);
  const coveredByExtra = new Set<string>();
  const modLengthSources = new Map<string, string[]>();
  for (const pc of pieces) {
    if (pc.kind !== 'length' || !pc.sourceModuleId) continue;
    const mkKey = `${pc.sourceModuleId}:${pc.material}`;
    const arr = modLengthSources.get(mkKey);
    if (arr) arr.push(pc.id);
    else modLengthSources.set(mkKey, [pc.id]);
  }

  const extra: (ExtraMaterial & { sources: string[] })[] = [];
  for (const m of p.modules) {
    const def = moduleDef(m.typeId);
    if (def.extraMaterials) {
      for (const em of def.extraMaterials(m.params, ctx0)) {
        const mkKey = `${m.id}:${em.kind}`;
        coveredByExtra.add(mkKey);
        extra.push({ ...em, sources: modLengthSources.get(mkKey) ?? [] });
      }
    }
  }

  // Längenmaterial (nur Teile, die nicht durch extraMaterials desselben Moduls abgedeckt sind)
  const lengthPieces = pieces.filter((pc) => pc.kind === 'length');
  const grouped = new Map<string, { mat: MaterialKind; total: number; certainty: Certainty; sources: string[] }>();
  for (const pc of lengthPieces) {
    if (pc.sourceModuleId && coveredByExtra.has(`${pc.sourceModuleId}:${pc.material}`)) continue;
    const key = `${pc.material}:${pc.id}`;
    const prev = grouped.get(key);
    const certainty: Certainty = pc.certainty;
    if (prev) {
      prev.total += pc.w * pc.count;
      if (!prev.sources.includes(pc.id)) prev.sources.push(pc.id);
      if (certainty === 'estimated') prev.certainty = 'estimated';
    } else {
      grouped.set(key, { mat: pc.material, total: pc.w * pc.count, certainty, sources: [pc.id] });
    }
  }
  for (const [, g] of [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (g.mat === 'thread') continue; // Garn wird am Ende geschätzt
    lines.push({
      kind: g.mat,
      spec: `${g.mat}-standard`,
      labelKey: MAT_LABEL[g.mat],
      amount: Math.round(g.total),
      unit: 'mm',
      certainty: g.certainty,
      basisKey: 'basis.laenge',
      basisValues: { laenge: Math.round(g.total) },
      sources: g.sources,
    });
  }

  // Zusatzmaterial gruppiert nach Art UND Spezifikation. Punktmaterial (Stück) wird
  // addiert, Längenmaterial wird zu EINEM zusammenhängenden Stück zusammengefasst:
  // zwei Reißverschlüsse à 170 mm sind ein Kauf von 340 mm, nicht 340 mm »exakt«
  // in einem Zug — deshalb auch der Hinweis auf die Teilstücke in der Grundlage.
  const extraGroups = new Map<string, ExtraMaterial & { amount: number; parts: number; sources: string[] }>();
  for (const e of extra) {
    const key = `${e.kind}:${e.spec}`;
    const prev = extraGroups.get(key);
    if (prev) {
      prev.amount += e.amount;
      prev.parts += 1;
      for (const s of e.sources) if (!prev.sources.includes(s)) prev.sources.push(s);
    } else {
      extraGroups.set(key, { ...e, parts: 1, sources: [...e.sources] });
    }
  }
  for (const [, e] of [...extraGroups.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const partial = e.parts > 1 && e.unit === 'mm';
    lines.push({
      kind: e.kind,
      spec: e.spec,
      labelKey: e.labelKey,
      // Längen in mm werden auf ganze mm gerundet; Flächen (m²) NICHT — sonst
      // wird aus 0,0049 m² eine Null.
      amount: e.unit === 'mm' ? Math.round(e.amount) : e.amount,
      unit: e.unit,
      certainty: e.certainty,
      basisKey: partial ? 'basis.summe' : e.basisKey,
      basisValues: partial ? { teile: e.parts, summe: Math.round(e.amount) } : e.basisValues,
      ...(e.purchaseHintKey ? { purchaseHintKey: e.purchaseHintKey } : {}),
      sources: e.sources,
    });
  }

  // Garn: Nähtlänge × Faktor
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
      sources: [],
    });
  }

  const fabricPlan = fabricPlans.fabric ?? packFabric(pieces, fabricWidth, 'fabric', { gapMm });
  // Mengen von 0 sind keine Materialzeile, sondern Rauschen: eine Zeile ohne
  // Verbrauch würde im Zuschnitt eine Kaufentscheidung vortäuschen.
  const used = lines.filter((l) => l.amount > 0);
  const withDisplay = used.map((l) => {
    // Flächenmaterial wird als Meterware angezeigt — die Zahl mit der Einheit,
    // in der man es kauft. Einlage in Form eines einzelnen Zuschnitts dagegen
    // als Stück: „0,000 m² Einlage“ hilft niemandem.
    if (l.meters !== undefined) {
      return { ...l, display: `${l.meters.toFixed(2).replace('.', ',')} m Meterware` };
    }
    if (l.unit === 'm2' && l.amount > 0) {
      // Einzelzuschnitte haben keine sinnvolle Meterware: hier steht die Fläche
      // mit vier Nachkommastellen. Maße zu erfinden wäre schlimmer als eine Zahl.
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

function buildOperations(p: Project, pieces: readonly ComputedPiece[]): SewingOperation[] {
  interface Node {
    id: string;
    kind: SewingOperation['kind'];
    moduleId?: string;
    titleKey: string;
    values: Record<string, number | string>;
    deps: Set<string>;
    phase: SewingOperation['phase'];
    seq: number;
  }
  const nodes: Node[] = [];
  const push = (n: Omit<Node, 'deps' | 'phase'> & { deps?: string[]; phase?: SewingOperation['phase'] }): Node => {
    const node: Node = {
      ...n,
      deps: new Set(n.deps ?? []),
      phase: n.phase ?? PHASE_OF[n.kind] ?? 'sew-order',
    };
    nodes.push(node);
    return node;
  };

  let seq = 0;
  const cutId = 'op-cut';
  push({ id: cutId, kind: 'cut', titleKey: 'op.cut-pieces', values: { teile: pieces.filter((x) => x.kind === 'cut').length }, seq: seq++ });

  const moduleOps: { id: string; kind: string }[] = [];
  p.modules.forEach((m, i) => {
    const def = moduleDef(m.typeId);
    const ctx = baseContext(p);
    def.operations(m.params, ctx, m.id).forEach((op, j) => {
      const id = `${m.id}-${j}-${op.kind}`;
      push({
        id,
        kind: op.kind,
        moduleId: m.id,
        titleKey: op.titleKey,
        values: { ...op.values, modul: def.nameKey, nr: i + 1 },
        deps: [cutId],
        seq: seq++,
        ...(op.phase ? { phase: op.phase } : {}),
      });
      moduleOps.push({ id, kind: op.kind });
    });
  });

  // Panelnaht fasst ALLE Modulzulagen → hängt an allen Moduloperationen
  const closeId = 'op-close';
  push({
    id: closeId,
    kind: 'close-panel',
    titleKey: 'op.close-panel',
    values: { module: p.modules.length, nz: p.settings.seamAllowanceMm },
    deps: [...moduleOps.filter((o) => o.kind !== 'attach-button' && o.kind !== 'attach-snap').map((o) => o.id)],
    seq: seq++,
  });
  const turnId = 'op-turn';
  push({ id: turnId, kind: 'turn', titleKey: 'op.turn-panel', values: { nz: p.settings.seamAllowanceMm }, deps: [closeId], seq: seq++ });
  push({ id: 'op-topstitch', kind: 'topstitch', titleKey: 'op.topstitch-edge', values: { nz: p.settings.seamAllowanceMm }, deps: [turnId], seq: seq++ });

  // Knöpfe/Ösen NACH dem Wenden
  for (const o of moduleOps.filter((x) => x.kind === 'attach-button' || x.kind === 'attach-snap')) {
    const n = nodes.find((x) => x.id === o.id);
    n?.deps.add(turnId);
  }
  push({ id: 'op-final', kind: 'final-check', titleKey: 'op.final-check', values: {}, deps: ['op-topstitch'], seq: seq++ });

  // Kahn mit totalem Schlüssel
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const indeg = new Map<string, number>();
  for (const n of nodes) indeg.set(n.id, 0);
  for (const n of nodes) for (const d of n.deps) if (byId.has(d)) indeg.set(n.id, (indeg.get(n.id) ?? 0) + 1);

  const key = (n: Node): string =>
    `${PHASE_ORDER.indexOf(n.phase).toString().padStart(2, '0')}|${(n.moduleId ?? 'zz').padStart(6, '0')}|${n.seq.toString().padStart(4, '0')}`;

  const ready = nodes.filter((n) => (indeg.get(n.id) ?? 0) === 0).sort((a, b) => key(a).localeCompare(key(b)));
  const out: Node[] = [];
  while (ready.length > 0) {
    ready.sort((a, b) => key(a).localeCompare(key(b)));
    const n = ready.shift()!;
    out.push(n);
    for (const m of nodes) {
      if (m.deps.has(n.id)) {
        const d = (indeg.get(m.id) ?? 0) - 1;
        indeg.set(m.id, d);
        if (d === 0) ready.push(m);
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

// ─── Hauptfunktion ───────────────────────────────────────────────────────────
export function construct(p: Project): Construction {
  const { rows, modules, findings: layoutFindings } = layout(p);
  const pieces = buildPieces(p, modules);
  const { materials, fabricPlan, fabricPlans } = buildMaterials(p, pieces);
  const operations = buildOperations(p, pieces);

  const findings: Finding[] = [...layoutFindings];

  // Stoff-, Futter- und Einlagenbreite + Wendbarkeit gegen Schnittteile prüfen
  for (const pc of pieces) {
    if (pc.kind !== 'cut') continue;
    // V-G-12: Außenstoff- oder Futterteil passt nicht in die nutzbare Stoffbreite
    if (pc.material === 'fabric' || pc.material === 'lining') {
      const matPlan = fabricPlans[pc.material];
      const exceedsUsable = matPlan ? matPlan.oversizedPieceIds.includes(pc.id) : pc.w > p.settings.fabricWidthMm;
      if (exceedsUsable) {
        const minFabricWidth = Math.ceil(pc.w / PRACTICE.usableFabricRatio) + 20;
        findings.push({
          ruleId: 'V-G-12',
          severity: 'warn',
          subject: { kind: 'project' },
          values: { teil: pc.nameKey, breite: Math.round(pc.w), stoff: p.settings.fabricWidthMm },
          fix: { kind: 'setFabricWidth', toMm: Math.max(Math.round(pc.w + 40), minFabricWidth) },
          dismissible: true,
        });
      }
    }
    // V-G-20: Einlage oder Vlies breiter als typische Rollenbreite (900 mm)
    if ((pc.material === 'interfacing' || pc.material === 'batting') && pc.w > PRACTICE.interfacingWidthMm) {
      const fix: Finding['fix'] = pc.sourceModuleId
        ? { kind: 'removeModule', moduleId: pc.sourceModuleId }
        : {
            kind: 'widenBase',
            toMm: Math.max(LIMITS.baseWidthMm.min, Math.floor((PRACTICE.interfacingWidthMm - p.base.spineWidthMm) / 2)),
          };
      findings.push({
        ruleId: 'V-G-20',
        severity: 'warn',
        subject: pc.sourceModuleId ? { kind: 'module', id: pc.sourceModuleId } : { kind: 'panel' },
        values: { teil: pc.nameKey, breite: Math.round(pc.w), einlage: PRACTICE.interfacingWidthMm },
        fix,
        dismissible: true,
      });
    }
    // V-G-18: Schnittteil unter Mindestmaß für Wendbarkeit/Nähbarkeit (< 15 mm Netto)
    if (pc.role !== 'panel' && pc.role !== 'lining' && pc.role !== 'stabilizer' && pc.sourceModuleId) {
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
  }

  const dedup = new Map<string, Finding>();
  for (const f of findings) {
    const k = findingKey(f); // identische Formel wie in fixes.ts — eine Stelle
    if (!dedup.has(k)) dedup.set(k, f);
  }
  const sorted = [...dedup.values()].sort(
    (a, b) =>
      (a.severity === 'error' ? 0 : a.severity === 'warn' ? 1 : 2) -
        (b.severity === 'error' ? 0 : b.severity === 'warn' ? 1 : 2) ||
      a.ruleId.localeCompare(b.ruleId) ||
      JSON.stringify(a.values).localeCompare(JSON.stringify(b.values)),
  );

  const flap = rect(0, 0, p.base.widthMm, p.base.heightMm);
  // Das volle aufgeschlagene Mäppchen: linker Flap + Bund + rechter Flap.
  const book = rect(0, 0, 2 * p.base.widthMm + p.base.spineWidthMm, p.base.heightMm);
  const fabricAreaM2 =
    pieces.filter((x) => x.kind === 'cut' && (x.material === 'fabric' || x.material === 'lining')).reduce((a, x) => a + (x.w * x.h * x.count) / 1e6, 0);
  const seamLengthMm = pieces.filter((x) => x.kind === 'cut').reduce((a, x) => a + 2 * (x.w + x.h) * x.count, 0);
  const availW = p.base.widthMm - 2 * PRACTICE.edgeMarginMm;
  const availH = p.base.heightMm - 2 * PRACTICE.edgeMarginMm;
  const totalUsed = rows.reduce((a, r) => a + r.usedMm, 0);
  const totalAvail = rows.length * availW;
  const totalRowHeightMm = rows.reduce((a, r) => a + (r.usedMm > 0 ? r.rect.h : 0), 0);
  const freeMaxBottom = modules.reduce(
    (mx, m) => (m.freePositioned ? Math.max(mx, m.rect.y + m.rect.h - PRACTICE.edgeMarginMm) : mx),
    0,
  );
  const effectiveHeightMm = Math.max(totalRowHeightMm, freeMaxBottom);
  const rightOrigin = p.base.widthMm + p.base.spineWidthMm;
  const exactMaterialsRatio =
    materials.length > 0 ? materials.filter((m) => m.certainty === 'exact').length / materials.length : 1;

  const evaluation = evaluateConstruction({
    base: p.base,
    settings: p.settings,
    modules: modules.map((m) => {
      const sideLeftEdge = m.side === 'right' ? rightOrigin + PRACTICE.edgeMarginMm : PRACTICE.edgeMarginMm;
      const sideRightEdge = m.side === 'right' ? rightOrigin + p.base.widthMm - PRACTICE.edgeMarginMm : p.base.widthMm - PRACTICE.edgeMarginMm;
      const overflows =
        m.rect.x < sideLeftEdge - 0.5 ||
        m.rect.x + m.rect.w > sideRightEdge + 0.5 ||
        m.rect.y < PRACTICE.edgeMarginMm - 0.5 ||
        m.rect.y + m.rect.h > p.base.heightMm - PRACTICE.edgeMarginMm + 0.5;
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
      overflowLeftMm: Math.max(0, r.usedLeft - availW),
      overflowRightMm: Math.max(0, r.usedRight - availW),
    })),
    totalRowHeightMm: effectiveHeightMm,
    availHeightMm: availH,
    availWidthMm: availW,
    fabricPlan: {
      fabricWidthMm: p.settings.fabricWidthMm,
      usedHeightMm: fabricPlan?.usedHeightMm ?? 0,
      pieces: fabricPlan?.pieces ?? [],
    },
    findings: sorted,
    exactMaterialsRatio,
    operationCount: operations.length,
  });

  // I7/I8: der Hash hängt nur an der ABSICHT (Base, Zeilen, Modulparameter, Praxisversion),
  // nicht an IDs, Zeitstempeln oder der Speicherreihenfolge. Freie 2D-Koordinaten fließen
  // nur ein, wenn gesetzt — Projekte ohne xMm/yMm behalten exakt ihren bisherigen Hash.
  const rowIndex = new Map(p.rows.map((r, i) => [r.id, i]));
  const hashInput = JSON.stringify({
    practice: PRACTICE.version,
    base: p.base,
    rows: p.rows.map((r) => r.name),
    modules: p.modules
      .map((m, i) => ({ m, i, row: rowIndex.get(m.rowId) ?? p.rows.length }))
      .sort((a, b) => a.row - b.row || a.i - b.i)
      .map(({ m, row }) => ({
        typeId: m.typeId,
        row,
        params: Object.keys(m.params)
          .sort()
          .map((k) => [k, m.params[k]]),
        rotation: m.rotation,
        side: m.side,
        ...(isFreePositioned(m) ? { xMm: m.xMm, yMm: m.yMm } : {}),
      })),
    settings: p.settings,
  });

  return {
    projectHash: hashString(hashInput),
    practiceVersion: PRACTICE.version,
    flap,
    book,
    rows,
    modules,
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
      cutPieceCount: pieces.filter((x) => x.kind === 'cut').length,
      fabricAreaM2: Math.round(fabricAreaM2 * 1000) / 1000,
      seamLengthMm: Math.round(seamLengthMm),
      channelFillPct: totalAvail > 0 ? Math.round((totalUsed / totalAvail) * 100) : 0,
      errorCount: sorted.filter((f) => f.severity === 'error').length,
      warnCount: sorted.filter((f) => f.severity === 'warn').length,
    },
  };
}
