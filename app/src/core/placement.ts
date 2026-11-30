/**
 * Strenge Verschiebe-, Platzierungs- & Layout-Optimierungs-Engine.
 *
 * Reine, deterministische Berechnung ohne React/DOM/Zeit/Zufall.
 * Jede Verschiebung, Einfügung und Größenänderung wird gegen die ECHTE
 * `construct()`-Pipeline geprüft — keine Näherungen, keine Abweichung zwischen
 * Drag-Vorschau und Ergebnis.
 */
import { clamp, mm, rect, type Rect } from './geometry';
import { construct, isExteriorModule, isFreePositioned, occupied, type Construction, type Instance, type Project } from './construction';
import { anchorsFor, designView, normalizeBase } from './forms';
import { findingKey, relocateInModules } from './fixes';
import { industrialSpec, rotateEdgeAllowances } from './industrial';
import { moduleDef } from './modules';
import { LIMITS, PRACTICE } from './practice';
import type { Finding, ModuleTypeId, Params, Side, SnapAnchor } from './types';

export interface PlacementTarget {
  readonly side: Side;
  readonly rowId: string;
  /** 0-basierter Index INNERHALB von `(rowId, side)`. */
  readonly index: number;
}

export interface FreePlacementTarget {
  readonly side: Side;
  /** X in mm relativ zum linken Rand der eigenen Innenfläche (`side`). */
  readonly xMm: number;
  /** Y in mm relativ zum oberen Panelrand. */
  readonly yMm: number;
  /** Optional: sanfter Platztausch beim direkten Ablegen auf einem ungesperrten Modul. */
  readonly swapWithId?: string;
}

export type AlignKind = 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom';

export type PlacementVerdict = 'optimal' | 'tight' | 'warn' | 'blocked';

export interface ShiftedModule {
  readonly id: string;
  readonly from: Rect;
  readonly to: Rect;
}

export interface SnapGuide {
  readonly axis: 'x' | 'y';
  readonly pos: number;
  readonly kind: 'spine' | 'margin' | 'row' | 'module' | 'seam' | 'center';
}

export interface PlacementEvaluation {
  readonly verdict: PlacementVerdict;
  /** Im strengen Modus zulässig? `false` bei `verdict === 'blocked'`. */
  readonly allowed: boolean;
  readonly score: number;
  readonly scoreDelta: number;
  readonly errorsBefore: number;
  readonly errorsAfter: number;
  readonly newErrors: readonly Finding[];
  readonly resolvedErrors: readonly Finding[];
  readonly newWarns: readonly Finding[];
  readonly targetFillPct: number;
  readonly targetHeightFillPct: number;
  readonly freeWidthMm: number;
  readonly freeHeightMm: number;
  readonly projectedRect: Rect | null;
  readonly projectedSeamRect: Rect | null;
  readonly shiftedModules: readonly ShiftedModule[];
  readonly reasonKey: string;
  readonly reasonValues: Readonly<Record<string, number | string>>;
  readonly candidateProject: Project;
  readonly candidateConstruction: Construction;
}

export interface ResolvedDropTarget {
  readonly target: PlacementTarget;
  readonly spineZone: boolean;
  readonly insertionLine: { readonly x: number; readonly y: number; readonly h: number };
  readonly guides: readonly SnapGuide[];
  readonly rowName: string;
}

export interface ResolvedFreeDropTarget {
  readonly target: FreePlacementTarget;
  readonly worldX: number;
  readonly worldY: number;
  readonly spineZone: boolean;
  readonly guides: readonly SnapGuide[];
  readonly snappedX: boolean;
  readonly snappedY: boolean;
}

export interface PlacementCandidate {
  readonly target: PlacementTarget;
  readonly evaluation: PlacementEvaluation;
}

export interface LayoutOptimizationResult {
  readonly changed: boolean;
  readonly project: Project;
  readonly beforeScore: number;
  readonly afterScore: number;
  readonly errorsBefore: number;
  readonly errorsAfter: number;
  readonly movedCount: number;
}

// ─── Atomare Projekt-Transformationen (rein, 1 Undo-Schritt) ─────────────────

/**
 * Verschiebt ein Modul atomar an `(target.side, target.rowId, target.index)`.
 * - Respektiert `locked` (gesperrte Module werden nie bewegt).
 * - Gibt dieselbe Projektreferenz zurück, wenn der Zug ein No-op ist.
 */
export function relocateModule(p: Project, moduleId: string, target: PlacementTarget): Project {
  const inst = p.modules.find((m) => m.id === moduleId);
  if (!inst || inst.locked) return p;
  if (!p.rows.some((r) => r.id === target.rowId)) return p;

  const sameSlot = p.modules.filter((m) => m.rowId === target.rowId && m.side === target.side);
  const currentIdx = sameSlot.findIndex((m) => m.id === moduleId);
  const maxIdx = currentIdx >= 0 ? sameSlot.length - 1 : sameSlot.length;
  const clampedIdx = Math.round(clamp(target.index, 0, Math.max(0, maxIdx)));

  if (inst.rowId === target.rowId && inst.side === target.side && currentIdx === clampedIdx && !isFreePositioned(inst)) {
    return p;
  }

  const nextModules = relocateInModules(p.modules, moduleId, target.side, target.rowId, clampedIdx).map((m) => {
    if (m.id !== moduleId || !isFreePositioned(m)) return m;
    const { xMm: _x, yMm: _y, ...rest } = m;
    return rest;
  });
  return { ...p, modules: nextModules };
}

/**
 * Fügt eine neue Modul-Instanz atomar an `(target.side, target.rowId, target.index)` ein.
 * Liegt `index` am Ende des Ziel-Slots, wird die Instanz an das Array-Ende angehängt
 * (konsistente Reihenfolge und `modules.at(-1)` ist stets das neue Modul).
 */
export function insertModuleAt(p: Project, inst: Instance, target: PlacementTarget): Project {
  const rowId = p.rows.some((r) => r.id === target.rowId) ? target.rowId : (p.rows[0]?.id ?? target.rowId);
  const placed: Instance = { ...inst, rowId, side: target.side };
  const sameSlotIndices: number[] = [];
  for (let i = 0; i < p.modules.length; i++) {
    const m = p.modules[i]!;
    if (m.rowId === rowId && m.side === target.side) sameSlotIndices.push(i);
  }
  const clamped = Math.round(clamp(target.index, 0, sameSlotIndices.length));
  if (clamped >= sameSlotIndices.length) {
    return { ...p, modules: [...p.modules, placed] };
  }
  const insertAt = sameSlotIndices[clamped]!;
  return {
    ...p,
    modules: [...p.modules.slice(0, insertAt), placed, ...p.modules.slice(insertAt)],
  };
}

// ─── Räumliche Drop-Ziel-Berechnung & magnetische Hilfslinien ────────────────

interface RowBand {
  readonly id: string;
  readonly name: string;
  readonly y0: number;
  readonly y1: number;
  readonly drawY: number;
  readonly drawH: number;
}

/**
 * Berechnet klick- und droppbare Zeilenbänder: leere Zeilen bekommen eine
 * reale Zielhöhe statt 1 mm, sodass sie sauber per Drag & Drop erreichbar sind.
 */
function faceDims(p: Project): { readonly faceW: number; readonly faceH: number; readonly spineW: number; readonly rightOrigin: number; readonly bookW: number } {
  const d = designView(normalizeBase(p.base));
  return { faceW: d.faceW, faceH: d.faceH, spineW: d.spineW, rightOrigin: d.rightOrigin, bookW: d.bookW };
}

function computeRowBands(p: Project, c: Construction): readonly RowBand[] {
  const { faceH } = faceDims(p);
  const availH = Math.max(24, faceH - 2 * PRACTICE.edgeMarginMm);
  const minEmptyH = 26;
  const bands: RowBand[] = [];
  let cursor = PRACTICE.edgeMarginMm;

  for (let i = 0; i < c.rows.length; i++) {
    const r = c.rows[i]!;
    const occupiedH = r.usedMm > 0 ? r.rect.h : 0;
    const drawH = occupiedH > 0 ? occupiedH : minEmptyH;
    const isLast = i === c.rows.length - 1;
    const y0 = cursor;
    const y1 = isLast ? Math.max(cursor + drawH, PRACTICE.edgeMarginMm + availH) : cursor + drawH;
    bands.push({
      id: r.id,
      name: r.name,
      y0,
      y1,
      drawY: occupiedH > 0 ? r.rect.y : cursor,
      drawH,
    });
    cursor += occupiedH > 0 ? occupiedH : minEmptyH;
  }
  return bands;
}

export function resolveDropTarget(
  p: Project,
  c: Construction,
  worldX: number,
  worldY: number,
  options: {
    readonly excludeModuleId?: string;
    readonly movingDim?: { readonly w: number; readonly h: number };
    readonly snap?: boolean;
  } = {},
): ResolvedDropTarget {
  const { faceW, spineW, rightOrigin, bookW } = faceDims(p);
  const spineStart = faceW;
  const spineEnd = rightOrigin;
  const spineMid = (spineStart + spineEnd) / 2;
  const spineZone = spineW > 0 && worldX > spineStart && worldX < spineEnd;
  const side: Side = worldX >= spineMid ? 'right' : 'left';

  const bands = computeRowBands(p, c);
  let chosen = bands[0];
  if (bands.length > 0) {
    for (const b of bands) {
      if (worldY >= b.y0 && worldY <= b.y1) {
        chosen = b;
        break;
      }
    }
    if (!chosen || worldY < bands[0]!.y0) chosen = bands[0]!;
    else if (worldY > bands[bands.length - 1]!.y1) chosen = bands[bands.length - 1]!;
  }

  const rowId = chosen?.id ?? p.rows[0]?.id ?? 'r1';
  const rowName = chosen?.name ?? p.rows[0]?.name ?? '';

  // Nur Geschwister auf DERSELBEN Seite und Zeile betrachten (behebt den
  // alten Mixed-Side-Index-Bug).
  const siblings = c.modules
    .filter((m) => !m.exterior && m.rowId === rowId && m.side === side && m.instanceId !== options.excludeModuleId)
    .sort((a, b) => a.rect.x - b.rect.x);

  let index = 0;
  for (const s of siblings) {
    if (worldX > s.rect.x + s.rect.w / 2) index += 1;
  }

  const sideStartX = side === 'right' ? spineEnd + PRACTICE.edgeMarginMm : PRACTICE.edgeMarginMm;
  let lineX = sideStartX;
  if (siblings.length > 0) {
    if (index === 0) lineX = siblings[0]!.rect.x;
    else if (index >= siblings.length) {
      const last = siblings[siblings.length - 1]!;
      lineX = last.rect.x + last.rect.w;
    } else {
      lineX = siblings[index]!.rect.x;
    }
  }

  const lineY = chosen?.drawY ?? PRACTICE.edgeMarginMm;
  const lineH = Math.max(options.movingDim?.h ?? 0, chosen?.drawH ?? 30, 24);

  // Magnetische Ausrichtungs-Hilfslinien (Falz, Nutzränder, Zeilen, Nachbar-Modulkanten)
  const guides: SnapGuide[] = [];
  if (options.snap !== false) {
    const tol = 7;
    const addX = (pos: number, kind: SnapGuide['kind']): void => {
      if (!guides.some((g) => g.axis === 'x' && Math.abs(g.pos - pos) < 0.5)) {
        guides.push({ axis: 'x', pos, kind });
      }
    };
    const addY = (pos: number, kind: SnapGuide['kind']): void => {
      if (!guides.some((g) => g.axis === 'y' && Math.abs(g.pos - pos) < 0.5)) {
        guides.push({ axis: 'y', pos, kind });
      }
    };

    const probeXs = [lineX, worldX];
    if (options.movingDim) probeXs.push(lineX + options.movingDim.w);

    const xCandidates: readonly { readonly pos: number; readonly kind: SnapGuide['kind'] }[] = [
      { pos: spineMid, kind: 'spine' },
      ...(spineW > 0
        ? [
            { pos: spineStart, kind: 'spine' as const },
            { pos: spineEnd, kind: 'spine' as const },
          ]
        : []),
      { pos: PRACTICE.edgeMarginMm, kind: 'margin' },
      { pos: faceW - PRACTICE.edgeMarginMm, kind: 'margin' },
      { pos: spineEnd + PRACTICE.edgeMarginMm, kind: 'margin' },
      { pos: bookW - PRACTICE.edgeMarginMm, kind: 'margin' },
    ];
    for (const cand of xCandidates) {
      if (probeXs.some((px) => Math.abs(px - cand.pos) < tol)) addX(cand.pos, cand.kind);
    }

    // Echte vertikale Fluchtlinien zu Modulkanten anderer Zeilen derselben Seite
    for (const other of c.modules) {
      if (other.exterior || other.instanceId === options.excludeModuleId || other.rowId === rowId || other.side !== side) continue;
      const edges = [other.rect.x, other.rect.x + other.rect.w, other.rect.x + other.rect.w / 2];
      for (const edge of edges) {
        if (probeXs.some((px) => Math.abs(px - edge) < 4)) addX(edge, 'module');
      }
    }

    // Zeilenkanten
    for (const r of c.rows) {
      if (Math.abs(worldY - r.rect.y) < tol) addY(r.rect.y, 'row');
      if (Math.abs(worldY - (r.rect.y + r.rect.h)) < tol) addY(r.rect.y + r.rect.h, 'row');
    }
  }

  return {
    target: { side, rowId, index },
    spineZone,
    insertionLine: { x: lineX, y: lineY, h: lineH },
    guides,
    rowName,
  };
}

// ─── Strenge Auswertung von Kandidaten-Operationen ───────────────────────────

function diffFindings(
  before: readonly Finding[],
  after: readonly Finding[],
  severity: Finding['severity'],
): { readonly added: readonly Finding[]; readonly resolved: readonly Finding[] } {
  const bKeys = new Set(before.filter((f) => f.severity === severity).map(findingKey));
  const aKeys = new Set(after.filter((f) => f.severity === severity).map(findingKey));
  const added = after.filter((f) => f.severity === severity && !bKeys.has(findingKey(f)));
  const resolved = before.filter((f) => f.severity === severity && !aKeys.has(findingKey(f)));
  return { added, resolved };
}

function buildEvaluation(
  beforeProject: Project,
  before: Construction,
  candidateProject: Project,
  focusModuleId: string,
  targetSide: Side,
  targetRowId: string,
): PlacementEvaluation {
  const after = candidateProject === beforeProject ? before : construct(candidateProject);
  const errDiff = diffFindings(before.findings, after.findings, 'error');
  const warnDiff = diffFindings(before.findings, after.findings, 'warn');

  const errorsBefore = before.metrics.errorCount;
  const errorsAfter = after.metrics.errorCount;

  // Strenge Zulässigkeit:
  // - Fehlerfreies Projekt darf NIEMALS in einen Fehlerzustand geschoben werden.
  // - Bei bestehenden Fehlern ist der Zug nur erlaubt, wenn er die Fehlerzahl
  //   echt senkt ODER keine neuen Fehler einführt und nicht verschlechtert.
  const introducesBlockingError =
    (errorsBefore === 0 && errorsAfter > 0) ||
    (errDiff.added.length > 0 && errorsAfter >= errorsBefore);

  const candD = faceDims(candidateProject);
  const availW = candD.faceW - 2 * PRACTICE.edgeMarginMm;
  const availH = candD.faceH - 2 * PRACTICE.edgeMarginMm;
  const targetRow = after.rows.find((r) => r.id === targetRowId);
  const usedSide = targetRow ? (targetSide === 'right' ? targetRow.usedRight : targetRow.usedLeft) : 0;
  const targetFillPct = availW > 0 ? Math.round((usedSide / availW) * 100) : 0;
  const freeWidthMm = Math.round(availW - usedSide);
  const totalH = after.rows.reduce((sum, r) => sum + (r.usedMm > 0 ? r.rect.h : 0), 0);
  const targetHeightFillPct = availH > 0 ? Math.round((totalH / availH) * 100) : 0;
  const freeHeightMm = Math.round(availH - totalH);

  const projectedMod = after.modules.find((m) => m.instanceId === focusModuleId) ?? null;
  const projected = projectedMod?.rect ?? null;
  const projectedSeamRect = projectedMod?.seamRect ?? null;

  // Reflow-Vorschau: alle anderen Module, deren Position sich ändert
  const beforeRects = new Map(before.modules.map((m) => [m.instanceId, m.rect]));
  const shiftedModules: ShiftedModule[] = [];
  for (const m of after.modules) {
    if (m.instanceId === focusModuleId) continue;
    const prev = beforeRects.get(m.instanceId);
    if (prev && (Math.abs(prev.x - m.rect.x) > 0.5 || Math.abs(prev.y - m.rect.y) > 0.5)) {
      shiftedModules.push({ id: m.instanceId, from: prev, to: m.rect });
    }
  }

  const scoreDelta = after.evaluation.score - before.evaluation.score;

  let verdict: PlacementVerdict;
  let reasonKey: string;
  let reasonValues: Record<string, number | string>;

  if (introducesBlockingError) {
    verdict = 'blocked';
    const firstErr = errDiff.added[0] ?? after.findings.find((f) => f.severity === 'error');
    if (firstErr?.ruleId === 'V-G-21') {
      reasonKey = 'place.blocked.overlap';
      reasonValues = { x: Number(firstErr.values.x ?? 0), y: Number(firstErr.values.y ?? 0) };
    } else if (firstErr?.ruleId === 'V-G-22') {
      reasonKey = 'place.blocked.bounds';
      reasonValues = { ueberstand: Number(firstErr.values.ueberstand ?? 0) };
    } else if (freeWidthMm < 0) {
      reasonKey = 'place.blocked.width';
      reasonValues = { fehlt: Math.abs(freeWidthMm) };
    } else if (freeHeightMm < 0) {
      reasonKey = 'place.blocked.height';
      reasonValues = { fehlt: Math.abs(freeHeightMm) };
    } else if (firstErr?.ruleId === 'V-G-16') {
      reasonKey = 'place.blocked.spine';
      reasonValues = { fehlt: Number(firstErr.values.fehlt ?? 0) };
    } else if (firstErr?.ruleId === 'V-G-15') {
      reasonKey = 'place.blocked.corner';
      reasonValues = { radius: Number(firstErr.values.radius ?? 0) };
    } else if (firstErr?.ruleId === 'V-G-11') {
      reasonKey = 'place.blocked.grain';
      reasonValues = {};
    } else {
      reasonKey = 'place.blocked.generic';
      reasonValues = { n: errDiff.added.length || errorsAfter };
    }
  } else if (warnDiff.added.length > 0 || targetFillPct > LIMITS.channelFillWarnPct) {
    verdict = 'warn';
    const firstWarn = warnDiff.added[0];
    if (firstWarn?.ruleId === 'V-G-23') {
      reasonKey = 'place.warn.seamOverlap';
      reasonValues = { ueberlappung: Number(firstWarn.values.ueberlappung ?? 0) };
    } else if (firstWarn?.ruleId === 'V-G-24') {
      reasonKey = 'place.warn.seamEdge';
      reasonValues = { ueberstand: Number(firstWarn.values.ueberstand ?? 0) };
    } else {
      reasonKey = targetFillPct > LIMITS.channelFillWarnPct ? 'place.warn.tight' : 'place.warn.generic';
      reasonValues = { pct: targetFillPct, frei: Math.max(0, freeWidthMm) };
    }
  } else if (targetFillPct >= 90 || targetHeightFillPct >= 92) {
    verdict = 'tight';
    reasonKey = 'place.tight';
    reasonValues = { frei: Math.max(0, freeWidthMm), pct: targetFillPct };
  } else {
    verdict = 'optimal';
    reasonKey = errDiff.resolved.length > 0 ? 'place.optimal.fixes' : 'place.optimal';
    reasonValues = {
      frei: Math.max(0, freeWidthMm),
      pct: targetFillPct,
      behoben: errDiff.resolved.length,
    };
  }

  return {
    verdict,
    allowed: verdict !== 'blocked',
    score: after.evaluation.score,
    scoreDelta,
    errorsBefore,
    errorsAfter,
    newErrors: errDiff.added,
    resolvedErrors: errDiff.resolved,
    newWarns: warnDiff.added,
    targetFillPct,
    targetHeightFillPct,
    freeWidthMm,
    freeHeightMm,
    projectedRect: projected,
    projectedSeamRect,
    shiftedModules,
    reasonKey,
    reasonValues,
    candidateProject,
    candidateConstruction: after,
  };
}

/** Bewertet eine Verschiebung eines bestehenden Moduls streng gegen `construct()`. */
export function evaluateMove(
  p: Project,
  moduleId: string,
  target: PlacementTarget,
  beforeConstruction?: Construction,
): PlacementEvaluation {
  const before = beforeConstruction ?? construct(p);
  const inst = p.modules.find((m) => m.id === moduleId);
  if (!inst || inst.locked) {
    const projectedMod = before.modules.find((m) => m.instanceId === moduleId) ?? null;
    return {
      verdict: 'blocked',
      allowed: false,
      score: before.evaluation.score,
      scoreDelta: 0,
      errorsBefore: before.metrics.errorCount,
      errorsAfter: before.metrics.errorCount,
      newErrors: [],
      resolvedErrors: [],
      newWarns: [],
      targetFillPct: 0,
      targetHeightFillPct: before.evaluation.diagnostics.heightFillPct,
      freeWidthMm: 0,
      freeHeightMm: 0,
      projectedRect: projectedMod?.rect ?? null,
      projectedSeamRect: projectedMod?.seamRect ?? null,
      shiftedModules: [],
      reasonKey: 'place.blocked.locked',
      reasonValues: {},
      candidateProject: p,
      candidateConstruction: before,
    };
  }
  const candidate = relocateModule(p, moduleId, target);
  return buildEvaluation(p, before, candidate, moduleId, target.side, target.rowId);
}

/** Bewertet das Einfügen eines neuen Moduls an einem konkreten Ziel-Slot. */
export function evaluateAdd(
  p: Project,
  typeId: ModuleTypeId,
  target: PlacementTarget,
  params?: Params,
  beforeConstruction?: Construction,
): PlacementEvaluation {
  const before = beforeConstruction ?? construct(p);
  const def = moduleDef(typeId);
  const tempId = '__preview_add__';
  const inst: Instance = {
    id: tempId,
    typeId,
    rowId: target.rowId,
    side: target.side,
    params: { ...def.defaults, ...(params ?? {}) },
    rotation: 0,
    locked: false,
  };
  const candidate = insertModuleAt(p, inst, target);
  return buildEvaluation(p, before, candidate, tempId, target.side, target.rowId);
}

/** Bewertet eine Live-Größenänderung (Resize-Griff) streng gegen `construct()`. */
export function evaluateResize(
  p: Project,
  moduleId: string,
  nextParams: Params,
  beforeConstruction?: Construction,
): PlacementEvaluation {
  const before = beforeConstruction ?? construct(p);
  const inst = p.modules.find((m) => m.id === moduleId);
  if (!inst || inst.locked) {
    return evaluateMove(p, moduleId, { side: inst?.side ?? 'left', rowId: inst?.rowId ?? p.rows[0]!.id, index: 0 }, before);
  }
  const candidate: Project = {
    ...p,
    modules: p.modules.map((m) => (m.id === moduleId ? { ...m, params: { ...m.params, ...nextParams } } : m)),
  };
  return buildEvaluation(p, before, candidate, moduleId, inst.side, inst.rowId);
}

/** Berechnet das erwartete Modulmaß (mm) für Vorschau / Drag aus der Bibliothek. */
export function previewModuleDim(p: Project, typeId: ModuleTypeId, params?: Params): { readonly w: number; readonly h: number } {
  const def = moduleDef(typeId);
  const { faceW, faceH, spineW } = faceDims(p);
  const availW = Math.max(0, faceW - 2 * PRACTICE.edgeMarginMm);
  const availH = Math.max(0, faceH - 2 * PRACTICE.edgeMarginMm);
  const inst: Instance = {
    id: '__dim__',
    typeId,
    rowId: p.rows[0]?.id ?? 'r1',
    side: 'left',
    params: { ...def.defaults, ...(params ?? {}) },
    rotation: 0,
    locked: false,
  };
  const dim = occupied(inst, {
    channelFreeMm: mm(availW),
    panelWidthMm: mm(faceW),
    panelHeightMm: mm(faceH),
    rowHeightMm: mm(availH),
    seamAllowanceMm: mm(p.settings.seamAllowanceMm),
    fabricWidthMm: mm(p.settings.fabricWidthMm),
    spineWidthMm: mm(spineW),
  });
  return { w: dim.w, h: dim.h };
}

// ─── Intelligente Best-Slot-Suche & Layout-Optimierung ───────────────────────

function compareCandidates(a: PlacementCandidate, b: PlacementCandidate, preferredSide: Side): number {
  const aValid = a.evaluation.errorsAfter === 0 ? 0 : 1;
  const bValid = b.evaluation.errorsAfter === 0 ? 0 : 1;
  if (aValid !== bValid) return aValid - bValid;
  if (a.evaluation.errorsAfter !== b.evaluation.errorsAfter) {
    return a.evaluation.errorsAfter - b.evaluation.errorsAfter;
  }
  const aWarn = a.evaluation.candidateConstruction.metrics.warnCount;
  const bWarn = b.evaluation.candidateConstruction.metrics.warnCount;
  if (aWarn !== bWarn) return aWarn - bWarn;
  if (a.evaluation.score !== b.evaluation.score) {
    return b.evaluation.score - a.evaluation.score;
  }
  const aPref = a.target.side === preferredSide ? 0 : 1;
  const bPref = b.target.side === preferredSide ? 0 : 1;
  if (aPref !== bPref) return aPref - bPref;
  return a.evaluation.targetFillPct - b.evaluation.targetFillPct;
}

/**
 * Findet den optimalen Ziel-Slot `(side, rowId, index)` für ein neues Modul
 * über alle vorhandenen Zeilen und beide Innenflächen.
 */
export function findBestPlacement(
  p: Project,
  typeId: ModuleTypeId,
  preferredSide: Side = 'left',
  params?: Params,
  beforeConstruction?: Construction,
): PlacementCandidate {
  const before = beforeConstruction ?? construct(p);
  const sides: readonly Side[] = preferredSide === 'left' ? ['left', 'right'] : ['right', 'left'];
  const candidates: PlacementCandidate[] = [];

  for (const side of sides) {
    for (const row of p.rows) {
      const count = p.modules.filter((m) => m.rowId === row.id && m.side === side).length;
      const target: PlacementTarget = { side, rowId: row.id, index: count };
      candidates.push({ target, evaluation: evaluateAdd(p, typeId, target, params, before) });
    }
  }

  candidates.sort((a, b) => compareCandidates(a, b, preferredSide));
  return (
    candidates[0] ?? {
      target: { side: preferredSide, rowId: p.rows[0]?.id ?? 'r1', index: 0 },
      evaluation: evaluateAdd(p, typeId, { side: preferredSide, rowId: p.rows[0]?.id ?? 'r1', index: 0 }, params, before),
    }
  );
}

/**
 * Sucht für ein bestehendes Modul einen besseren, gültigen Platz (z. B. nach
 * einem Überlauf oder einer blockierten Ablage).
 */
export function suggestRepairMove(
  p: Project,
  moduleId: string,
  beforeConstruction?: Construction,
): PlacementCandidate | null {
  const inst = p.modules.find((m) => m.id === moduleId);
  if (!inst || inst.locked || moduleDef(inst.typeId).exterior) return null;
  const before = beforeConstruction ?? construct(p);
  const candidates: PlacementCandidate[] = [];

  for (const side of ['left', 'right'] as const) {
    for (const row of p.rows) {
      if (side === inst.side && row.id === inst.rowId) continue;
      const count = p.modules.filter((m) => m.rowId === row.id && m.side === side && m.id !== moduleId).length;
      const target: PlacementTarget = { side, rowId: row.id, index: count };
      const evaluation = evaluateMove(p, moduleId, target, before);
      const strictlyBetter =
        evaluation.errorsAfter < evaluation.errorsBefore ||
        (evaluation.errorsAfter === evaluation.errorsBefore &&
          evaluation.newErrors.length === 0 &&
          (evaluation.candidateConstruction.metrics.warnCount < before.metrics.warnCount || evaluation.scoreDelta >= 3));
      if (strictlyBetter) {
        candidates.push({ target, evaluation });
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => compareCandidates(a, b, inst.side));
  return candidates[0] ?? null;
}

/**
 * Deterministischer Layout-Optimierer: verteilt ungesperrte Module gezielt auf
 * beide Innenflächen und Zeilen um, um Fehler zu beheben und den Score zu steigern.
 * Verändert NIEMALS Modulparameter, Anzahl oder gesperrte Module.
 */
export function optimizeLayout(p: Project): LayoutOptimizationResult {
  const initial = construct(p);
  let current = p;
  let currentC = initial;
  const movedIds = new Set<string>();

  // Maximal 2 Runden (konvergiert garantiert schnell und deterministisch).
  for (let pass = 0; pass < 2; pass++) {
    let improvedInPass = false;
    // Problem-Module zuerst (überlaufende Zeilen oder mit eigenem Error-Finding)
    const errModIds = new Set(
      currentC.findings.filter((f) => f.severity === 'error' && f.subject.kind === 'module').map((f) => (f.subject as { id: string }).id),
    );
    const overflowRows = new Set(
      currentC.rows
        .filter((r) => {
          const availW = current.base.widthMm - 2 * PRACTICE.edgeMarginMm;
          return r.usedLeft > availW || r.usedRight > availW;
        })
        .map((r) => r.id),
    );

    const ordered = [...current.modules].sort((a, b) => {
      const aPri = (errModIds.has(a.id) ? 0 : 1) + (overflowRows.has(a.rowId) ? 0 : 2);
      const bPri = (errModIds.has(b.id) ? 0 : 1) + (overflowRows.has(b.rowId) ? 0 : 2);
      return aPri - bPri;
    });

    for (const m of ordered) {
      if (m.locked || moduleDef(m.typeId).exterior) continue;
      const best = suggestRepairMove(current, m.id, currentC);
      if (!best) continue;
      const improves =
        best.evaluation.errorsAfter < currentC.metrics.errorCount ||
        (best.evaluation.errorsAfter === currentC.metrics.errorCount &&
          best.evaluation.candidateConstruction.metrics.warnCount < currentC.metrics.warnCount) ||
        (best.evaluation.errorsAfter === currentC.metrics.errorCount &&
          best.evaluation.candidateConstruction.metrics.warnCount === currentC.metrics.warnCount &&
          best.evaluation.score > currentC.evaluation.score + 2);
      if (improves) {
        current = best.evaluation.candidateProject;
        currentC = best.evaluation.candidateConstruction;
        movedIds.add(m.id);
        improvedInPass = true;
      }
    }
    if (!improvedInPass) break;
  }

  const changed =
    movedIds.size > 0 &&
    (currentC.metrics.errorCount < initial.metrics.errorCount ||
      (currentC.metrics.errorCount === initial.metrics.errorCount && currentC.metrics.warnCount < initial.metrics.warnCount) ||
      (currentC.metrics.errorCount === initial.metrics.errorCount &&
        currentC.metrics.warnCount === initial.metrics.warnCount &&
        currentC.evaluation.score > initial.evaluation.score));

  return {
    changed,
    project: changed ? current : p,
    beforeScore: initial.evaluation.score,
    afterScore: changed ? currentC.evaluation.score : initial.evaluation.score,
    errorsBefore: initial.metrics.errorCount,
    errorsAfter: changed ? currentC.metrics.errorCount : initial.metrics.errorCount,
    movedCount: changed ? movedIds.size : 0,
  };
}

/** Hilfsfunktion für Test/UI: leeres Rect-Fallback. */
export const ZERO_RECT: Rect = rect(0, 0, 0, 0);

// ─── Freie 2D-Positionierung (mit Falz-Schutz, Magnet-Guides & Smart-Swap) ───

function localOrigin(p: Project, side: Side): number {
  const { rightOrigin } = faceDims(p);
  return side === 'right' ? rightOrigin : 0;
}

/**
 * Überträgt die aktuellen berechneten Koordinaten ALLER noch zeilengepackten
 * Module in explizite `(xMm, yMm)`-Koordinaten, ohne irgendein Modul zu bewegen.
 */
export function materializeAllPositions(p: Project, c?: Construction): Project {
  if (p.modules.every((m) => isExteriorModule(m.typeId) || isFreePositioned(m))) return p;
  const cur = c ?? construct(p);
  const byId = new Map(cur.modules.map((m) => [m.instanceId, m]));
  return {
    ...p,
    modules: p.modules.map((m) => {
      if (isExteriorModule(m.typeId) || isFreePositioned(m)) return m;
      const pm = byId.get(m.id);
      if (!pm || pm.exterior) return m;
      const origin = localOrigin(p, pm.side);
      return {
        ...m,
        xMm: Math.round(pm.rect.x - origin),
        yMm: Math.round(pm.rect.y),
      };
    }),
  };
}

/**
 * Selektive Fixpunkt-Materialisierung: friert iterativ genau jene noch
 * zeilengepackten Module an ihrer aktuellen Position ein, die sonst durch das
 * Herauslösen von `movingId` (oder transitiv durch leere Zeilen) verrutschen würden.
 */
export function materializeAffectedPositions(p: Project, c: Construction, movingId: string): Project {
  const inst = p.modules.find((m) => m.id === movingId);
  if (!inst || isExteriorModule(inst.typeId) || isFreePositioned(inst)) return p;

  const beforeMap = new Map(c.modules.map((m) => [m.instanceId, m]));
  const curPlaced = beforeMap.get(movingId);
  if (!curPlaced) return p;

  const frozen = new Set<string>([movingId]);
  let anyMaterialized = false;

  for (let pass = 0; pass < p.modules.length; pass++) {
    const probe: Project = {
      ...p,
      modules: p.modules.map((m) => {
        if (!frozen.has(m.id) || isFreePositioned(m)) return m;
        const prev = beforeMap.get(m.id);
        if (!prev) return m;
        return {
          ...m,
          xMm: Math.round(prev.rect.x - localOrigin(p, prev.side)),
          yMm: Math.round(prev.rect.y),
        };
      }),
    };
    const afterProbe = construct(probe);
    const afterMap = new Map(afterProbe.modules.map((m) => [m.instanceId, m]));

    let addedInPass = false;
    for (const m of p.modules) {
      if (frozen.has(m.id) || isExteriorModule(m.typeId) || isFreePositioned(m)) continue;
      const prev = beforeMap.get(m.id);
      const next = afterMap.get(m.id);
      if (!prev || !next) continue;
      if (Math.abs(prev.rect.x - next.rect.x) > 0.5 || Math.abs(prev.rect.y - next.rect.y) > 0.5) {
        frozen.add(m.id);
        anyMaterialized = true;
        addedInPass = true;
      }
    }
    if (!addedInPass) break;
  }

  if (!anyMaterialized) return p;
  return {
    ...p,
    modules: p.modules.map((m) => {
      if (m.id === movingId || !frozen.has(m.id) || isFreePositioned(m)) return m;
      const prev = beforeMap.get(m.id);
      if (!prev) return m;
      return {
        ...m,
        xMm: Math.round(prev.rect.x - localOrigin(p, prev.side)),
        yMm: Math.round(prev.rect.y),
      };
    }),
  };
}

/**
 * Verschiebt ein Modul frei an `(target.side, target.xMm, target.yMm)` — oder
 * tauscht es sauber mit `target.swapWithId`, wenn direkt auf ein ungesperrtes
 * Nachbarmodul gezogen wurde. Respektiert `locked`.
 */
export function moveModuleFree(
  p: Project,
  moduleId: string,
  target: FreePlacementTarget,
  beforeConstruction?: Construction,
): Project {
  const inst = p.modules.find((m) => m.id === moduleId);
  if (!inst || inst.locked) return p;
  const before = beforeConstruction ?? construct(p);

  if (target.swapWithId && target.swapWithId !== moduleId) {
    const other = p.modules.find((m) => m.id === target.swapWithId);
    if (other && !other.locked) {
      // Beide zeilengepackt in derselben (Zeile, Seite): reiner sauberer Array-Tausch
      if (!isFreePositioned(inst) && !isFreePositioned(other) && inst.rowId === other.rowId && inst.side === other.side) {
        const iA = p.modules.findIndex((m) => m.id === moduleId);
        const iB = p.modules.findIndex((m) => m.id === other.id);
        if (iA >= 0 && iB >= 0 && iA !== iB) {
          const next = [...p.modules];
          next[iA] = other;
          next[iB] = inst;
          return { ...p, modules: next };
        }
      }
      // Sonst 2D-Platztausch (inkl. seitenübergreifendem Tausch)
      const pmA = before.modules.find((m) => m.instanceId === moduleId);
      const pmB = before.modules.find((m) => m.instanceId === other.id);
      if (pmA && pmB) {
        const baseP = materializeAllPositions(p, before);
        const { faceW: flapW, faceH: flapH } = faceDims(p);
        const aX = Math.round(clamp(pmB.rect.x - localOrigin(p, pmB.side), PRACTICE.edgeMarginMm, Math.max(PRACTICE.edgeMarginMm, flapW - PRACTICE.edgeMarginMm - pmA.rect.w)));
        const aY = Math.round(clamp(pmB.rect.y, PRACTICE.edgeMarginMm, Math.max(PRACTICE.edgeMarginMm, flapH - PRACTICE.edgeMarginMm - pmA.rect.h)));
        const bX = Math.round(clamp(pmA.rect.x - localOrigin(p, pmA.side), PRACTICE.edgeMarginMm, Math.max(PRACTICE.edgeMarginMm, flapW - PRACTICE.edgeMarginMm - pmB.rect.w)));
        const bY = Math.round(clamp(pmA.rect.y, PRACTICE.edgeMarginMm, Math.max(PRACTICE.edgeMarginMm, flapH - PRACTICE.edgeMarginMm - pmB.rect.h)));
        return {
          ...baseP,
          modules: baseP.modules.map((m) => {
            if (m.id === moduleId) return { ...m, side: pmB.side, xMm: aX, yMm: aY };
            if (m.id === other.id) return { ...m, side: pmA.side, xMm: bX, yMm: bY };
            return m;
          }),
        };
      }
    }
  }

  const nextX = Math.round(target.xMm);
  const nextY = Math.round(target.yMm);
  const curPlaced = before.modules.find((m) => m.instanceId === moduleId);
  if (
    curPlaced &&
    inst.side === target.side &&
    isFreePositioned(inst) &&
    Math.round(inst.xMm) === nextX &&
    Math.round(inst.yMm) === nextY
  ) {
    return p;
  }

  const stabilized = materializeAffectedPositions(p, before, moduleId);
  return {
    ...stabilized,
    modules: stabilized.modules.map((m) =>
      m.id === moduleId ? { ...m, side: target.side, xMm: nextX, yMm: nextY } : m,
    ),
  };
}

/** Fügt eine neue Instanz frei an `(target.side, target.xMm, target.yMm)` ein. */
export function insertModuleFree(p: Project, inst: Instance, target: FreePlacementTarget): Project {
  const placed: Instance = {
    ...inst,
    side: target.side,
    xMm: Math.round(target.xMm),
    yMm: Math.round(target.yMm),
  };
  return { ...p, modules: [...p.modules, placed] };
}

/**
 * Räumlicher 2D-Drop-Solver mit Falz-Schutz, Magnet-Ausrichtlinien (Kanten,
 * Mitten, Nahtzugaben-Puffer, Seitenmitte, Raster) und Smart-Swap-Erkennung.
 *
 * `rawWorldX` / `rawWorldY` sind die gewünschte linke obere Ecke des Moduls
 * in Buch-Weltkoordinaten (mm).
 */
export function resolveFreeDropTarget(
  p: Project,
  c: Construction,
  rawWorldX: number,
  rawWorldY: number,
  options: {
    readonly movingDim: { readonly w: number; readonly h: number };
    readonly movingTypeId?: ModuleTypeId;
    readonly movingParams?: Params;
    readonly movingRotation?: number;
    readonly excludeModuleId?: string;
    readonly snap?: boolean;
    readonly gridMm?: number;
    readonly allowSwap?: boolean;
  },
): ResolvedFreeDropTarget {
  const { faceW: flapW, faceH: flapH, spineW } = faceDims(p);
  const spineStart = flapW;
  const spineEnd = flapW + spineW;
  const spineMid = (spineStart + spineEnd) / 2;
  const nz = p.settings.seamAllowanceMm;
  const { w, h } = options.movingDim;

  const centerX = rawWorldX + w / 2;
  const spineZone = spineW > 0 && rawWorldX + w > spineStart && rawWorldX < spineEnd;
  const side: Side = centerX >= spineMid ? 'right' : 'left';
  const origin = side === 'right' ? spineEnd : 0;

  let localX = rawWorldX - origin;
  let localY = rawWorldY;

  // Falz-Schutz: beim Ziehen über den Mittel-Falz sanft auf die Nutzfläche der Zielseite drücken
  if (spineZone) {
    if (side === 'left') {
      localX = Math.min(localX, Math.max(PRACTICE.edgeMarginMm, flapW - PRACTICE.edgeMarginMm - w));
    } else {
      localX = Math.max(localX, PRACTICE.edgeMarginMm);
    }
  }

  // Im physischen Seitenrahmen halten (damit kein Modul außerhalb des Blatts verschwindet)
  localX = clamp(localX, 0, Math.max(0, flapW - w));
  localY = clamp(localY, 0, Math.max(0, flapH - h));

  const movingEA = options.movingTypeId
    ? rotateEdgeAllowances(
        industrialSpec(options.movingTypeId).edgeAllowances(options.movingParams ?? {}, mm(nz)),
        options.movingRotation ?? 0,
      )
    : { top: mm(nz), right: mm(nz), bottom: mm(nz), left: mm(nz) };

  const guides: SnapGuide[] = [];
  let snappedX = false;
  let snappedY = false;

  // Smart-Swap-Erkennung: landet die Modulmitte direkt auf einem einzelnen ungesperrten Modul?
  let swapWithId: string | undefined;
  if (options.excludeModuleId && options.allowSwap !== false) {
    const worldProbeCX = origin + localX + w / 2;
    const worldProbeCY = localY + h / 2;
    const hit = c.modules.find(
      (m) =>
        !m.exterior &&
        m.instanceId !== options.excludeModuleId &&
        m.side === side &&
        !m.locked &&
        worldProbeCX >= m.rect.x + 4 &&
        worldProbeCX <= m.rect.x + m.rect.w - 4 &&
        worldProbeCY >= m.rect.y + 4 &&
        worldProbeCY <= m.rect.y + m.rect.h - 4,
    );
    if (hit) {
      swapWithId = hit.instanceId;
    }
  }

  if (options.snap !== false && !swapWithId) {
    const tol = 6;
    interface SnapCand {
      readonly targetPos: number;
      readonly guideWorldPos: number;
      readonly kind: SnapGuide['kind'];
      readonly dist: number;
    }

    const xCands: SnapCand[] = [];
    const pushX = (targetLocalX: number, guideWorldX: number, kind: SnapGuide['kind']): void => {
      const dist = Math.abs(localX - targetLocalX);
      if (dist <= tol) xCands.push({ targetPos: targetLocalX, guideWorldPos: guideWorldX, kind, dist });
    };

    // Seitenränder, Nahtzugaben-Ränder & Seitenmitte
    pushX(PRACTICE.edgeMarginMm, origin + PRACTICE.edgeMarginMm, 'margin');
    pushX(flapW - PRACTICE.edgeMarginMm - w, origin + flapW - PRACTICE.edgeMarginMm, 'margin');
    pushX(flapW / 2 - w / 2, origin + flapW / 2, 'center');
    if (movingEA.left !== PRACTICE.edgeMarginMm) pushX(movingEA.left, origin + movingEA.left, 'seam');
    if (movingEA.right !== PRACTICE.edgeMarginMm) pushX(flapW - movingEA.right - w, origin + flapW - movingEA.right, 'seam');

    const yCands: SnapCand[] = [];
    const pushY = (targetLocalY: number, guideWorldY: number, kind: SnapGuide['kind']): void => {
      const dist = Math.abs(localY - targetLocalY);
      if (dist <= tol) yCands.push({ targetPos: targetLocalY, guideWorldPos: guideWorldY, kind, dist });
    };

    pushY(PRACTICE.edgeMarginMm, PRACTICE.edgeMarginMm, 'margin');
    pushY(flapH - PRACTICE.edgeMarginMm - h, flapH - PRACTICE.edgeMarginMm, 'margin');
    pushY(flapH / 2 - h / 2, flapH / 2, 'center');
    if (movingEA.top !== PRACTICE.edgeMarginMm) pushY(movingEA.top, movingEA.top, 'seam');
    if (movingEA.bottom !== PRACTICE.edgeMarginMm) pushY(flapH - movingEA.bottom - h, flapH - movingEA.bottom, 'seam');

    for (const other of c.modules) {
      if (other.exterior || other.instanceId === options.excludeModuleId) continue;

      // Y-Ausrichtung über BEIDE Seiten (Flucht über den Falz!)
      pushY(other.rect.y, other.rect.y, 'module');
      pushY(other.rect.y + other.rect.h - h, other.rect.y + other.rect.h, 'module');
      pushY(other.rect.y + other.rect.h / 2 - h / 2, other.rect.y + other.rect.h / 2, 'module');

      if (other.side === side) {
        const ox = other.rect.x - origin;
        // X-Flucht auf derselben Seite
        pushX(ox, other.rect.x, 'module');
        pushX(ox + other.rect.w - w, other.rect.x + other.rect.w, 'module');
        pushX(ox + other.rect.w / 2 - w / 2, other.rect.x + other.rect.w / 2, 'module');
        // Nahtzugaben-Puffer (NZ-Abstand & küssende gestrichelte NZ-Kanten)
        pushX(ox + other.rect.w + nz, other.rect.x + other.rect.w + nz / 2, 'seam');
        pushX(ox - w - nz, other.rect.x - nz / 2, 'seam');
        pushX(ox + other.rect.w + other.edgeAllowances.right + movingEA.left, other.seamRect.x + other.seamRect.w, 'seam');
        pushX(ox - other.edgeAllowances.left - movingEA.right - w, other.seamRect.x, 'seam');

        pushY(other.rect.y + other.rect.h + nz, other.rect.y + other.rect.h + nz / 2, 'seam');
        pushY(other.rect.y - h - nz, other.rect.y - nz / 2, 'seam');
        pushY(other.rect.y + other.rect.h + other.edgeAllowances.bottom + movingEA.top, other.seamRect.y + other.seamRect.h, 'seam');
        pushY(other.rect.y - other.edgeAllowances.top - movingEA.bottom - h, other.seamRect.y, 'seam');
      }
    }

    if (xCands.length > 0) {
      xCands.sort((a, b) => a.dist - b.dist);
      const best = xCands[0]!;
      localX = best.targetPos;
      snappedX = true;
      guides.push({ axis: 'x', pos: best.guideWorldPos, kind: best.kind });
    } else if ((options.gridMm ?? 5) > 1) {
      const g = options.gridMm ?? 5;
      localX = Math.round(localX / g) * g;
    }

    if (yCands.length > 0) {
      yCands.sort((a, b) => a.dist - b.dist);
      const best = yCands[0]!;
      localY = best.targetPos;
      snappedY = true;
      guides.push({ axis: 'y', pos: best.guideWorldPos, kind: best.kind });
    } else if ((options.gridMm ?? 5) > 1) {
      const g = options.gridMm ?? 5;
      localY = Math.round(localY / g) * g;
    }

    if (spineZone) {
      guides.push({ axis: 'x', pos: spineMid, kind: 'spine' });
    }
  }

  const finalX = Math.round(clamp(localX, 0, Math.max(0, flapW - w)));
  const finalY = Math.round(clamp(localY, 0, Math.max(0, flapH - h)));

  return {
    target: {
      side,
      xMm: finalX,
      yMm: finalY,
      ...(swapWithId ? { swapWithId } : {}),
    },
    worldX: origin + finalX,
    worldY: finalY,
    spineZone,
    guides,
    snappedX,
    snappedY,
  };
}

/** Bewertet eine freie 2D-Verschiebung eines Moduls streng gegen `construct()`. */
export function evaluateMoveFree(
  p: Project,
  moduleId: string,
  target: FreePlacementTarget,
  beforeConstruction?: Construction,
): PlacementEvaluation {
  const before = beforeConstruction ?? construct(p);
  const inst = p.modules.find((m) => m.id === moduleId);
  if (!inst || inst.locked) {
    const projectedMod = before.modules.find((m) => m.instanceId === moduleId) ?? null;
    return {
      verdict: 'blocked',
      allowed: false,
      score: before.evaluation.score,
      scoreDelta: 0,
      errorsBefore: before.metrics.errorCount,
      errorsAfter: before.metrics.errorCount,
      newErrors: [],
      resolvedErrors: [],
      newWarns: [],
      targetFillPct: 0,
      targetHeightFillPct: before.evaluation.diagnostics.heightFillPct,
      freeWidthMm: 0,
      freeHeightMm: 0,
      projectedRect: projectedMod?.rect ?? null,
      projectedSeamRect: projectedMod?.seamRect ?? null,
      shiftedModules: [],
      reasonKey: 'place.blocked.locked',
      reasonValues: {},
      candidateProject: p,
      candidateConstruction: before,
    };
  }
  const candidate = moveModuleFree(p, moduleId, target, before);
  return buildEvaluation(p, before, candidate, moduleId, target.side, inst.rowId);
}

/** Bewertet das freie 2D-Einfügen eines neuen Moduls aus der Bibliothek streng gegen `construct()`. */
export function evaluateAddFree(
  p: Project,
  typeId: ModuleTypeId,
  target: FreePlacementTarget,
  params?: Params,
  beforeConstruction?: Construction,
  rotation: 0 | 90 | 180 | 270 = 0,
): PlacementEvaluation {
  const before = beforeConstruction ?? construct(p);
  const def = moduleDef(typeId);
  const tempId = '__preview_add_free__';
  const rowId = p.rows[0]?.id ?? 'r1';
  const inst: Instance = {
    id: tempId,
    typeId,
    rowId,
    side: target.side,
    xMm: Math.round(target.xMm),
    yMm: Math.round(target.yMm),
    params: { ...def.defaults, ...(params ?? {}) },
    rotation,
    locked: false,
  };
  const candidate = insertModuleFree(p, inst, target);
  return buildEvaluation(p, before, candidate, tempId, target.side, rowId);
}

/**
 * Findet eine saubere, kollisionsfreie 2D-Position `(side, xMm, yMm)` für ein
 * neues Modul (bevorzugt mit Nahtzugaben-Abstand, berücksichtigt Rotation).
 */
export function findBestFreePlacement(
  p: Project,
  typeId: ModuleTypeId,
  preferredSide: Side = 'left',
  params?: Params,
  beforeConstruction?: Construction,
  rotation: 0 | 90 | 180 | 270 = 0,
): { readonly target: FreePlacementTarget; readonly evaluation: PlacementEvaluation } {
  const before = beforeConstruction ?? construct(p);
  const rawDim = previewModuleDim(p, typeId, params);
  const dim = rotation % 180 === 90 ? { w: rawDim.h, h: rawDim.w } : rawDim;
  const { faceW: flapW, faceH: flapH } = faceDims(p);
  const nz = p.settings.seamAllowanceMm;
  const sides: readonly Side[] = preferredSide === 'left' ? ['left', 'right'] : ['right', 'left'];

  let best: { readonly target: FreePlacementTarget; readonly evaluation: PlacementEvaluation } | null = null;
  const isBetter = (
    cand: { readonly target: FreePlacementTarget; readonly evaluation: PlacementEvaluation },
    cur: { readonly target: FreePlacementTarget; readonly evaluation: PlacementEvaluation } | null,
  ): boolean => {
    if (!cur) return true;
    const a = cand.evaluation;
    const b = cur.evaluation;
    if (a.errorsAfter !== b.errorsAfter) return a.errorsAfter < b.errorsAfter;
    const aPref = cand.target.side === preferredSide ? 0 : 1;
    const bPref = cur.target.side === preferredSide ? 0 : 1;
    if (aPref !== bPref) return aPref < bPref;
    const aW = a.candidateConstruction.metrics.warnCount;
    const bW = b.candidateConstruction.metrics.warnCount;
    if (aW !== bW) return aW < bW;
    if (a.score !== b.score) return a.score > b.score;
    return cand.target.yMm < cur.target.yMm || (cand.target.yMm === cur.target.yMm && cand.target.xMm < cur.target.xMm);
  };

  for (const side of sides) {
    const origin = localOrigin(p, side);
    const minX = PRACTICE.edgeMarginMm;
    const maxX = Math.max(minX, flapW - PRACTICE.edgeMarginMm - dim.w);
    const minY = PRACTICE.edgeMarginMm;
    const maxY = Math.max(minY, flapH - PRACTICE.edgeMarginMm - dim.h);
    const others = before.modules.filter((m) => !m.exterior && m.side === side);

    const xs = new Set<number>([minX, maxX]);
    const ys = new Set<number>([minY, maxY]);
    for (const o of others) {
      const ox = Math.round(o.rect.x - origin);
      const oy = Math.round(o.rect.y);
      xs.add(Math.round(clamp(ox, minX, maxX)));
      xs.add(Math.round(clamp(ox + o.rect.w + nz, minX, maxX)));
      xs.add(Math.round(clamp(ox + o.rect.w + 2 * nz, minX, maxX)));
      ys.add(Math.round(clamp(oy, minY, maxY)));
      ys.add(Math.round(clamp(oy + o.rect.h + nz, minY, maxY)));
      ys.add(Math.round(clamp(oy + o.rect.h + 2 * nz, minY, maxY)));
    }

    const sortedXs = [...xs].sort((a, b) => a - b);
    const sortedYs = [...ys].sort((a, b) => a - b);

    for (const yMm of sortedYs) {
      for (const xMm of sortedXs) {
        const candRect = rect(origin + xMm, yMm, dim.w, dim.h);
        const overlaps = others.some((o) => {
          const ow = Math.min(candRect.x + candRect.w, o.rect.x + o.rect.w) - Math.max(candRect.x, o.rect.x);
          const oh = Math.min(candRect.y + candRect.h, o.rect.y + o.rect.h) - Math.max(candRect.y, o.rect.y);
          return ow > 0.5 && oh > 0.5;
        });
        if (overlaps) continue;
        const target: FreePlacementTarget = { side, xMm, yMm };
        const ev = evaluateAddFree(p, typeId, target, params, before, rotation);
        const item = { target, evaluation: ev };
        if (isBetter(item, best)) {
          best = item;
          if (ev.errorsAfter === 0 && ev.candidateConstruction.metrics.warnCount <= before.metrics.warnCount) {
            return item;
          }
        }
      }
    }
  }

  if (best) return best;
  const fallback: FreePlacementTarget = { side: preferredSide, xMm: PRACTICE.edgeMarginMm, yMm: PRACTICE.edgeMarginMm };
  return { target: fallback, evaluation: evaluateAddFree(p, typeId, fallback, params, before, rotation) };
}

/**
 * Richtet ein Modul (an seiner Innenfläche) oder mehrere Module (an ihrer
 * gemeinsamen Bounding-Box) sauber aus — rein, idempotent und deterministisch.
 */
export function alignModulesFree(
  p: Project,
  moduleIds: readonly string[],
  kind: AlignKind,
  beforeConstruction?: Construction,
): Project {
  const unlockedIds = moduleIds.filter((id) => {
    const m = p.modules.find((x) => x.id === id);
    return m !== undefined && !m.locked;
  });
  if (unlockedIds.length === 0) return p;

  const before = beforeConstruction ?? construct(p);
  const { faceW: flapW, faceH: flapH } = faceDims(p);

  if (unlockedIds.length === 1) {
    const id = unlockedIds[0]!;
    const pm = before.modules.find((m) => m.instanceId === id);
    if (!pm) return p;
    const origin = localOrigin(p, pm.side);
    const curX = Math.round(pm.rect.x - origin);
    const curY = Math.round(pm.rect.y);
    let xMm = curX;
    let yMm = curY;
    const minX = PRACTICE.edgeMarginMm;
    const maxX = Math.max(minX, flapW - PRACTICE.edgeMarginMm - pm.rect.w);
    const minY = PRACTICE.edgeMarginMm;
    const maxY = Math.max(minY, flapH - PRACTICE.edgeMarginMm - pm.rect.h);

    if (kind === 'left') xMm = minX;
    else if (kind === 'center-x') xMm = Math.round(clamp((flapW - pm.rect.w) / 2, minX, maxX));
    else if (kind === 'right') xMm = Math.round(maxX);
    else if (kind === 'top') yMm = minY;
    else if (kind === 'center-y') yMm = Math.round(clamp((flapH - pm.rect.h) / 2, minY, maxY));
    else if (kind === 'bottom') yMm = Math.round(maxY);

    if (xMm === curX && yMm === curY) return p;
    return moveModuleFree(p, id, { side: pm.side, xMm, yMm }, before);
  }

  // Mehrere Module: an der gemeinsamen Bounding-Box ausrichten
  const pms = unlockedIds
    .map((id) => before.modules.find((m) => m.instanceId === id))
    .filter((m): m is NonNullable<typeof m> => m !== undefined);
  if (pms.length === 0) return p;

  const locals = pms.map((pm) => ({
    pm,
    lx: Math.round(pm.rect.x - localOrigin(p, pm.side)),
    ly: Math.round(pm.rect.y),
  }));
  const minLX = Math.min(...locals.map((l) => l.lx));
  const maxRX = Math.max(...locals.map((l) => l.lx + l.pm.rect.w));
  const minTY = Math.min(...locals.map((l) => l.ly));
  const maxBY = Math.max(...locals.map((l) => l.ly + l.pm.rect.h));
  const midX = (minLX + maxRX) / 2;
  const midY = (minTY + maxBY) / 2;

  const updates = new Map<string, { xMm: number; yMm: number }>();
  let anyChanged = false;
  for (const { pm, lx, ly } of locals) {
    let nx = lx;
    let ny = ly;
    if (kind === 'left') nx = Math.round(minLX);
    else if (kind === 'center-x') nx = Math.round(midX - pm.rect.w / 2);
    else if (kind === 'right') nx = Math.round(maxRX - pm.rect.w);
    else if (kind === 'top') ny = Math.round(minTY);
    else if (kind === 'center-y') ny = Math.round(midY - pm.rect.h / 2);
    else if (kind === 'bottom') ny = Math.round(maxBY - pm.rect.h);
    const clampedX = Math.round(clamp(nx, PRACTICE.edgeMarginMm, Math.max(PRACTICE.edgeMarginMm, flapW - PRACTICE.edgeMarginMm - pm.rect.w)));
    const clampedY = Math.round(clamp(ny, PRACTICE.edgeMarginMm, Math.max(PRACTICE.edgeMarginMm, flapH - PRACTICE.edgeMarginMm - pm.rect.h)));
    if (clampedX !== lx || clampedY !== ly) anyChanged = true;
    updates.set(pm.instanceId, { xMm: clampedX, yMm: clampedY });
  }
  if (!anyChanged) return p;

  const baseP = materializeAllPositions(p, before);
  return {
    ...baseP,
    modules: baseP.modules.map((m) => {
      const u = updates.get(m.id);
      return u ? { ...m, xMm: u.xMm, yMm: u.yMm } : m;
    }),
  };
}



// ─── Außenkanten-Snap-on-Werkzeug (Außen-Verschlüsse & Griffe) ───────────────

export interface ResolvedAnchorDropTarget {
  readonly anchor: SnapAnchor;
  readonly compatible: boolean;
  readonly distanceMm: number;
}

/**
 * Findet alle konstruktiv kompatiblen Außenkanten-Anker für `typeId` an der
 * aktuellen Grundform.
 */
export function compatibleAnchorsForModule(p: Project, typeId: ModuleTypeId): readonly SnapAnchor[] {
  const def = moduleDef(typeId);
  const role = def.closureRole;
  const all = anchorsFor(normalizeBase(p.base));
  if (!role) return [];
  return all.filter((a) => a.roles.includes(role));
}

/**
 * Löst eine Weltposition `(worldX, worldY)` auf den nächstgelegenen Snap-on-Anker
 * für `typeId` auf. Bevorzugt kompatible Anker innerhalb der Fangdistanz; fällt
 * sonst auf den nächstgelegenen kompatiblen Anker zurück.
 */
export function resolveAnchorDropTarget(
  p: Project,
  typeId: ModuleTypeId,
  worldX: number,
  worldY: number,
): ResolvedAnchorDropTarget | null {
  const def = moduleDef(typeId);
  const role = def.closureRole;
  const all = anchorsFor(normalizeBase(p.base));
  if (all.length === 0) return null;

  const compat = role ? all.filter((a) => a.roles.includes(role)) : [];
  const pool = compat.length > 0 ? compat : all;

  let best: { anchor: SnapAnchor; dist: number; compatible: boolean } | null = null;
  for (const a of pool) {
    const dist = Math.hypot(worldX - a.x, worldY - a.y);
    const isCompat = Boolean(role && a.roles.includes(role));
    if (!best || dist < best.dist) {
      best = { anchor: a, dist, compatible: isCompat };
    }
  }
  if (!best) return null;
  return { anchor: best.anchor, compatible: best.compatible, distanceMm: Math.round(best.dist) };
}

/**
 * Befestigt ein bestehendes Außen-Modul per Snap-on an `anchorId` (und synchronisiert
 * `side` passend zur Außenkante).
 */
export function snapModuleToAnchor(p: Project, moduleId: string, anchorId: string): Project {
  const inst = p.modules.find((m) => m.id === moduleId);
  if (!inst || inst.locked) return p;
  const d = designView(normalizeBase(p.base));
  const anchors = anchorsFor(normalizeBase(p.base));
  const anchor = anchors.find((a) => a.id === anchorId);
  if (!anchor) return p;
  const side: Side =
    anchor.edge === 'fore-left'
      ? 'left'
      : anchor.edge === 'fore-right'
        ? 'right'
        : anchor.x >= d.rightOrigin
          ? 'right'
          : 'left';
  if (inst.anchorId === anchorId && inst.side === side) return p;
  return {
    ...p,
    modules: p.modules.map((m) => {
      if (m.id !== moduleId) return m;
      const { xMm: _x, yMm: _y, ...rest } = m;
      void _x;
      void _y;
      return { ...rest, side, anchorId };
    }),
  };
}
