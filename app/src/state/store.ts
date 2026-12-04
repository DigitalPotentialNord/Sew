/**
 * Zustandsverwaltung: Projekt (persistiert, undo-fähig) vs. Session (flüchtig).
 * `construct()` ist memoisiert über den Projekt-Hash.
 */
import { create } from 'zustand';
import { construct, isFreePositioned, type Construction, type Project, type Side } from '../core/construction';
import { computeSpineBulk } from '../core/evaluation';
import { applyFix, findingKey, fixTargetRemains } from '../core/fixes';
import { checkConstructionInvariants } from '../core/invariants';
import { anchorsFor, defaultAnchorId, defaultDimsFor, designView, normalizeBase } from '../core/forms';
import { clamp, mm } from '../core/geometry';
import { moduleDef } from '../core/modules';
import { resolveParametricChange } from '../core/parametric';
import {
  alignModulesFree,
  evaluateAdd,
  evaluateAddFree,
  evaluateMove,
  evaluateMoveFree,
  findBestFreePlacement,
  findBestPlacement,
  insertModuleAt,
  insertModuleFree,
  moveModuleFree,
  optimizeLayout,
  relocateModule,
  snapModuleToAnchor,
  suggestRepairMove,
  type AlignKind,
  type FreePlacementTarget,
  type PlacementEvaluation,
  type PlacementTarget,
} from '../core/placement';
import { LIMITS, PRACTICE } from '../core/practice';
import { fmtMm, t } from '../i18n/de';
import {
  addRow,
  blankProject,
  buildTemplate,
  clearCurrent,
  deleteFromLibrary,
  duplicateInstance,
  fromFile,
  loadCurrent,
  loadLibrary,
  makeInstance,
  mirrorExteriorAnchor,
  moveInstance,
  moveToSide,
  newId,
  nowIso,
  removeInstance,
  removeRow,
  renameRow,
  saveCurrent,
  saveToLibrary,
  toFile,
  updateParams,
  type StoredProject,
  type TemplateId,
} from '../core/project';
import type { BaseDimKey, BaseFormId, Finding, FixKind, ModuleTypeId, Params, ParamValue } from '../core/types';

export interface Toast {
  readonly id: number;
  readonly message: string;
  readonly tone: 'ok' | 'error' | 'info';
}

/**
 * Destruktive Aktion, die auf Bestätigung wartet.
 * `null` = nichts offen. Alle fünf Pfade (Vorlage, neu, Import, gespeichertes
 * Projekt, Zurücksetzen) ersetzen den Editor-Stand — ungespeicherte Arbeit
 * darf das nicht stillschweigend vernichten.
 */
export interface NewProjectPreset {
  readonly name: string;
  readonly form?: BaseFormId;
  readonly widthMm?: number;
  readonly heightMm?: number;
  readonly spineWidthMm?: number;
  readonly depthMm?: number;
}

export type PendingDiscard =
  | { readonly kind: 'template'; readonly id: TemplateId }
  | { readonly kind: 'new'; readonly preset?: NewProjectPreset }
  | { readonly kind: 'import'; readonly payload: unknown }
  | { readonly kind: 'loadStored'; readonly id: string }
  | { readonly kind: 'reset' };

/** Prüft, ob ein Fix ein gesperrtes Modul verändern oder löschen würde. */
export function isFixBlockedByLock(p: Project, fix: FixKind): boolean {
  if ('moduleId' in fix) {
    return p.modules.find((m) => m.id === fix.moduleId)?.locked === true;
  }
  return false;
}

/** Wendet einen einzelnen Fix an (inkl. `addModule` über optimale Platzierung). */
function applyFixStep(
  p: Project,
  fix: FixKind,
  curConstruction: Construction,
): { readonly project: Project; readonly addedId?: string; readonly blockedByLock?: boolean } {
  if (isFixBlockedByLock(p, fix)) return { project: p, blockedByLock: true };
  if (fix.kind === 'addModule') {
    const typeId = fix.typeId as ModuleTypeId;
    const def = moduleDef(typeId);
    if (def.exterior) {
      const anchors = anchorsFor(normalizeBase(p.base));
      const aid = defaultAnchorId(p.base.form, def.closureRole, anchors) ?? anchors[0]?.id;
      const anchor = anchors.find((a) => a.id === aid) ?? anchors[0];
      const side: Side = anchor && anchor.x >= designView(normalizeBase(p.base)).rightOrigin ? 'right' : 'left';
      const inst = { ...makeInstance(typeId, p.rows[0]!.id), side, ...(aid ? { anchorId: aid } : {}) };
      return { project: { ...p, modules: [...p.modules, inst] }, addedId: inst.id };
    }
    const best = findBestPlacement(p, typeId, 'left', undefined, curConstruction);
    const inst = { ...makeInstance(typeId, best.target.rowId), side: best.target.side };
    return { project: insertModuleAt(p, inst, best.target), addedId: inst.id };
  }
  return { project: applyFix(p, fix) };
}

/** Entfernt IDs aus selection/hovered, die im Projekt nicht mehr existieren. */
function pruneSessionIds(session: EditorSession, p: Project): EditorSession {
  const valid = new Set(p.modules.map((m) => m.id));
  const selection = session.selection.filter((id) => valid.has(id));
  const hovered = session.hovered && valid.has(session.hovered) ? session.hovered : null;
  if (selection.length === session.selection.length && hovered === session.hovered) return session;
  return { ...session, selection, hovered };
}

export type FabricThemeId = 'linen' | 'sage' | 'terracotta' | 'navy' | 'rose' | 'charcoal';

interface EditorSession {
  readonly selection: readonly string[];
  readonly hovered: string | null;
  readonly zoom: number;
  readonly panX: number;
  readonly panY: number;
  readonly grid: boolean;
  readonly snap: boolean;
  readonly gridMm: number;
  readonly view: 'editor' | 'pattern' | 'materials' | 'instructions' | 'project';
  readonly propsOpen: boolean;
  readonly libOpen: boolean;
  readonly warnOpen: boolean;
  readonly dismissed: readonly string[];
  readonly guides: readonly { readonly axis: 'x' | 'y'; readonly at: number }[];
  /** Sitzung: gesetzt, sobald der Nutzer den Zoom selbst bestimmt hat. */
  readonly zoomTouched: boolean;
  /** Editor-Redesign: 'simple' = textile Oberfläche ohne CAD-Beiwerk, 'expert' = mit Raster/Maßen. */
  readonly mode: 'simple' | 'expert';
  /** Starter-Erstsbesuch; false, sobald der Nutzer eine Wahl getroffen oder übersprungen hat. */
  readonly startOpen: boolean;
  /** Strenge Verschiebe-/Platzierungs-Sperre: blockiert ungültige Ablagen per Drag & Drop. */
  readonly strictPlacement: boolean;
  /** Zugeklappt-Vorschau auf der Arbeitsfläche (zeigt gefaltetes Etui & Querschnitt). */
  readonly folded: boolean;
  /** Visuelles Stoff-Farbthema auf der Designfläche (reine Darstellung, ändert keine Maße). */
  readonly fabricTheme: FabricThemeId;
  /** Tastaturkürzel-Hilfe geöffnet. */
  readonly helpOpen: boolean;
  /** Snap-on-Werkzeug: hebt alle Außenkanten-Anker auf der Arbeitsfläche hervor. */
  readonly snapToolActive: boolean;
}

interface StoreState {
  project: Project;
  past: Project[];
  future: Project[];
  construction: Construction;
  session: EditorSession;
  library: StoredProject[];
  saved: boolean;
  toasts: Toast[];
  /** Bumped on every project change — memo key. */
  revision: number;
  /** Destruktive Aktion wartet auf Bestätigung (ungespeicherte Änderungen). */
  pendingDiscard: PendingDiscard | null;

  // Actions
  setPar: (updater: (p: Project) => Project, opts?: { undoable?: boolean }) => void;
  addModule: (typeId: ModuleTypeId, rowId?: string, side?: Side, anchorId?: string) => string;
  addModuleAt: (typeId: ModuleTypeId, target: PlacementTarget) => { readonly id: string | null; readonly evaluation: PlacementEvaluation };
  addModuleFree: (typeId: ModuleTypeId, target: FreePlacementTarget) => { readonly id: string | null; readonly evaluation: PlacementEvaluation };
  addModuleOnAnchor: (typeId: ModuleTypeId, anchorId: string) => string | null;
  snapToAnchor: (id: string, anchorId: string) => boolean;
  setBaseForm: (form: BaseFormId) => void;
  setBaseDim: (key: BaseDimKey, valueMm: number) => void;
  setBaseOption: (key: string, value: ParamValue) => void;
  toggleSnapTool: (v?: boolean) => void;
  relocate: (id: string, target: PlacementTarget) => PlacementEvaluation;
  moveFree: (id: string, target: FreePlacementTarget) => PlacementEvaluation;
  alignSelected: (kind: AlignKind, ids?: readonly string[]) => void;
  nudgeFree: (ids: readonly string[], dxMm: number, dyMm: number) => void;
  relocateToBest: (id: string) => boolean;
  reorderInRow: (id: string, delta: -1 | 1) => boolean;
  swapSides: () => void;
  autoFitSpine: () => void;
  autoOptimize: () => void;
  moveModule: (id: string, rowId: string, index: number) => void;
  moveToSide: (id: string, side: Side) => void;
  batchMoveToSide: (ids: readonly string[], side: Side) => void;
  batchMoveToRow: (ids: readonly string[], rowId: string) => void;
  batchSetLocked: (ids: readonly string[], locked: boolean) => void;
  batchDuplicate: (ids: readonly string[]) => void;
  duplicate: (id: string) => void;
  remove: (ids: readonly string[]) => void;
  rotate: (id: string) => void;
  setParam: (id: string, key: string, value: ParamValue) => void;
  commitParams: (id: string, nextParams: Params) => void;
  select: (ids: readonly string[]) => void;
  selectAll: () => void;
  toggleSelect: (id: string) => void;
  setHovered: (id: string | null) => void;
  setZoom: (z: number, opts?: { user?: boolean }) => void;
  setPan: (x: number, y: number) => void;
  toggleGrid: () => void;
  toggleSnap: () => void;
  toggleStrictPlacement: () => void;
  toggleFolded: () => void;
  setFabricTheme: (theme: FabricThemeId) => void;
  setHelpOpen: (v: boolean) => void;
  setView: (v: EditorSession['view']) => void;
  setMode: (m: EditorSession['mode']) => void;
  setStartOpen: (v: boolean) => void;
  setPropsOpen: (v: boolean) => void;
  setLibOpen: (v: boolean) => void;
  setWarnOpen: (v: boolean) => void;
  setGuides: (g: EditorSession['guides']) => void;
  undo: () => void;
  redo: () => void;
  applyFindingFix: (f: Finding) => void;
  applyAllFixes: () => number;
  dismiss: (key: string) => void;
  addRowAction: () => void;
  removeRowAction: (rowId: string) => void;
  renameRowAction: (rowId: string, name: string) => void;
  moveRowOrder: (rowId: string, delta: -1 | 1) => void;
  save: () => void;
  loadStored: (id: string, opts?: { force?: boolean }) => void;
  removeStored: (id: string) => void;
  duplicateStored: (id: string) => void;
  loadTemplate: (id: TemplateId, opts?: { force?: boolean }) => void;
  newProject: (opts?: { force?: boolean; preset?: NewProjectPreset }) => void;
  importProject: (raw: unknown, opts?: { force?: boolean }) => { ok: boolean; message?: string; blocked?: boolean };
  exportProject: () => unknown;
  refreshLibrary: () => void;
  toast: (message: string, tone?: Toast['tone']) => void;
  dropToast: (id: number) => void;
  resetToSaved: (opts?: { force?: boolean }) => void;
  confirmPendingDiscard: () => void;
  cancelPendingDiscard: () => void;
}

const emptySession: EditorSession = {
  zoomTouched: false,
  selection: [],
  hovered: null,
  zoom: 1,
  panX: 0,
  panY: 0,
  grid: true,
  snap: true,
  gridMm: 5,
  view: 'editor',
  propsOpen: false,
  libOpen: false,
  warnOpen: false,
  dismissed: [],
  guides: [],
  mode: 'simple',
  startOpen: false,
  strictPlacement: true,
  folded: false,
  fabricTheme: 'linen',
  helpOpen: false,
  snapToolActive: false,
};

/** Memo: derselbe Projekt-Hash → dasselbe Ergebnis. */
let memoKey = '';
let memoValue: Construction | null = null;

export function compute(p: Project): Construction {
  const key = JSON.stringify({ p: p.base, r: p.rows, m: p.modules, s: p.settings });
  if (memoValue && memoKey === key) return memoValue;
  const value = construct(p);
  // Produktions-Sicherheitsnetz (#69): Die Invarianten laufen sonst nur in
  // Tests. In der Entwicklung prüfen wir jede Neuberechnung live und loggen
  // Verletzungen als Fehler — im Produktionsbuild bleibt der Pfad kostenfrei.
  if (import.meta.env.DEV) {
    for (const v of checkConstructionInvariants(p, value)) {
      // Bewusstes Dev-Signal (kein UI-String): Verletzungen sollen im
      // Entwicklungsbuild sofort im Console-Log auffallen.
      console.error(`[INV] ${v.code}: ${v.message}`);
    }
  }
  memoKey = key;
  memoValue = value;
  return value;
}

function initialProject(): Project | null {
  // Erstsbesuch: kein gespeichertes Projekt → null signalisiert den Einstieg
  // über die Landingpage. Die konkrete Vorlage (schmuck) wird nur als
  // Hintergrund geladen, damit ein direkter Sandbox-Aufruf nicht leer ist.
  return typeof localStorage !== 'undefined' ? loadCurrent() : null;
}

let toastId = 0;

export const useStore = create<StoreState>((set, get) => {
  const storedOnEntry = initialProject();
  const project = storedOnEntry ?? buildTemplate('schmuck');
  // Erster Besuch ohne gespeichertes Projekt → Starter öffnen. Wer schon ein
  // Projekt hat, landet direkt im Editor (kein again-and-again-Dialog).
  // Erster Besuch ohne gespeichertes Projekt → Landingpage ist der Einstieg
  // (App rendert sie über die Route). `startOpen` bleibt aus: die alte
  // Starter-Überlagerung würde den neuen Einstieg sonst doppelt zeigen.
  const initialSession: EditorSession = { ...emptySession };
  // Dirty = seit dem Laden/Speichern wurde editiert UND der Stand ist nicht gespeichert:
  // `past` trägt die zurücknehmbaren Bearbeitungen, `saved` wird von jeder
  // Bearbeitung gelöscht und nur von save()/applyFreshProject gesetzt. Nach save()
  // ist `past` noch gefüllt (Undo bleibt möglich), aber `saved: true` → nicht
  // mehr dirty, also keine Verwerfen-Rückfrage. Undo hinter den Speicherpunkt
  // zurück leert `past` und ist damit ebenfalls sauber.
  const isDirty = (): boolean => get().past.length > 0 && !get().saved;
  const applyFreshProject = (p: Project, saved: boolean, keepView = false): void => {
    saveCurrent(p);
    set({
      project: p,
      past: [],
      future: [],
      construction: compute(p),
      saved,
      session: keepView ? { ...emptySession, view: get().session.view } : { ...emptySession },
      revision: get().revision + 1,
    });
  };
  return {
    project,
    past: [],
    future: [],
    construction: compute(project),
    session: initialSession,
    library: typeof localStorage !== 'undefined' ? loadLibrary() : [],
    saved: false,
    toasts: [],
    revision: 0,
    pendingDiscard: null,

    setPar: (updater, opts) => {
      const prev = get().project;
      const next = updater(prev);
      if (next === prev) return;
      const undoable = opts?.undoable ?? true;
      const past = undoable ? [...get().past, prev].slice(-60) : get().past;
      set({
        project: next,
        past,
        future: undoable ? [] : get().future,
        construction: compute(next),
        saved: false,
        revision: get().revision + 1,
      });
    },

    addModule: (typeId, rowId, side, anchorId) => {
      const p = get().project;
      const def = moduleDef(typeId);
      if (def.exterior) {
        const anchors = anchorsFor(normalizeBase(p.base));
        const chosenId = anchorId ?? defaultAnchorId(p.base.form, def.closureRole, anchors) ?? anchors[0]?.id;
        const anchor = anchors.find((a) => a.id === chosenId) ?? anchors[0];
        const extSide: Side = side ?? (anchor && anchor.x >= designView(normalizeBase(p.base)).rightOrigin ? 'right' : 'left');
        const inst = {
          ...makeInstance(typeId, rowId ?? p.rows[0]!.id),
          side: extSide,
          ...(chosenId ? { anchorId: chosenId } : {}),
        };
        get().setPar((prev) => ({ ...prev, modules: [...prev.modules, inst], updatedAt: nowIso() }));
        set({ session: { ...get().session, selection: [inst.id], folded: false } });
        return inst.id;
      }
      if (rowId === undefined && side === undefined) {
        if (p.modules.some(isFreePositioned)) {
          const bestFree = findBestFreePlacement(p, typeId, 'left', undefined, get().construction);
          const inst = {
            ...makeInstance(typeId, p.rows[0]!.id),
            side: bestFree.target.side,
            xMm: bestFree.target.xMm,
            yMm: bestFree.target.yMm,
          };
          get().setPar((prev) => ({ ...insertModuleFree(prev, inst, bestFree.target), updatedAt: nowIso() }));
          set({ session: { ...get().session, selection: [inst.id], folded: false } });
          return inst.id;
        }
        const best = findBestPlacement(p, typeId, 'left', undefined, get().construction);
        const inst = { ...makeInstance(typeId, best.target.rowId), side: best.target.side };
        get().setPar((prev) => ({ ...insertModuleAt(prev, inst, best.target), updatedAt: nowIso() }));
        set({ session: { ...get().session, selection: [inst.id], folded: false } });
        return inst.id;
      }
      const targetRow = rowId ?? p.rows[0]!.id;
      // `side` ist eine echte Modellentscheidung (v3), kein Visualisierungs-Flag.
      const inst = { ...makeInstance(typeId, targetRow), side: side ?? 'left' };
      get().setPar((prev) => ({ ...prev, modules: [...prev.modules, inst], updatedAt: nowIso() }));
      set({ session: { ...get().session, selection: [inst.id], folded: false } });
      return inst.id;
    },

    addModuleAt: (typeId, target) => {
      const p = get().project;
      const evaluation = evaluateAdd(p, typeId, target, undefined, get().construction);
      if (get().session.strictPlacement && !evaluation.allowed) {
        const reason = t(evaluation.reasonKey, evaluation.reasonValues);
        get().toast(t('place.rejected', { grund: reason }), 'error');
        return { id: null, evaluation };
      }
      const inst = { ...makeInstance(typeId, target.rowId), side: target.side };
      get().setPar((prev) => ({ ...insertModuleAt(prev, inst, target), updatedAt: nowIso() }));
      set({ session: { ...get().session, selection: [inst.id], folded: false } });
      return { id: inst.id, evaluation };
    },

    addModuleFree: (typeId, target) => {
      const p = get().project;
      const evaluation = evaluateAddFree(p, typeId, target, undefined, get().construction);
      if (get().session.strictPlacement && !evaluation.allowed) {
        const reason = t(evaluation.reasonKey, evaluation.reasonValues);
        get().toast(t('place.rejected', { grund: reason }), 'error');
        return { id: null, evaluation };
      }
      const inst = {
        ...makeInstance(typeId, p.rows[0]!.id),
        side: target.side,
        xMm: Math.round(target.xMm),
        yMm: Math.round(target.yMm),
      };
      get().setPar((prev) => ({ ...insertModuleFree(prev, inst, target), updatedAt: nowIso() }));
      set({ session: { ...get().session, selection: [inst.id], folded: false } });
      return { id: inst.id, evaluation };
    },

    addModuleOnAnchor: (typeId, anchorId) => {
      const p = get().project;
      const def = moduleDef(typeId);
      if (!def.exterior) return null;
      const anchors = anchorsFor(normalizeBase(p.base));
      const anchor = anchors.find((a) => a.id === anchorId);
      if (!anchor) return null;
      const roleOk = !def.closureRole || anchor.roles.includes(def.closureRole);
      if (get().session.strictPlacement && !roleOk) {
        get().toast(t('rule.V-G-35.title'), 'error');
        return null;
      }
      const side: Side = anchor.x >= designView(normalizeBase(p.base)).rightOrigin ? 'right' : 'left';
      const inst = { ...makeInstance(typeId, p.rows[0]!.id), side, anchorId: anchor.id };
      get().setPar((prev) => ({ ...prev, modules: [...prev.modules, inst], updatedAt: nowIso() }));
      set({ session: { ...get().session, selection: [inst.id], folded: false } });
      return inst.id;
    },

    snapToAnchor: (id, anchorId) => {
      const p = get().project;
      const inst = p.modules.find((m) => m.id === id);
      if (!inst) return false;
      if (inst.locked) {
        get().toast(t('place.lockedBlocked'), 'info');
        return false;
      }
      const def = moduleDef(inst.typeId);
      const anchors = anchorsFor(normalizeBase(p.base));
      const anchor = anchors.find((a) => a.id === anchorId);
      if (!anchor) return false;
      const roleOk = !def.closureRole || anchor.roles.includes(def.closureRole);
      if (get().session.strictPlacement && !roleOk) {
        get().toast(t('rule.V-G-35.title'), 'error');
        return false;
      }
      const next = snapModuleToAnchor(p, id, anchorId);
      if (next === p) return false;
      get().setPar(() => ({ ...next, updatedAt: nowIso() }));
      return true;
    },

    setBaseForm: (form) => {
      const p = get().project;
      if (p.base.form === form) return;
      get().setPar((prev) => ({ ...applyFix(prev, { kind: 'setBaseForm', form }), updatedAt: nowIso() }));
    },

    setBaseDim: (key, valueMm) => {
      get().setPar((prev) => ({ ...applyFix(prev, { kind: 'setBaseDim', key, toMm: valueMm }), updatedAt: nowIso() }));
    },

    setBaseOption: (key, value) => {
      get().setPar((prev) => {
        const curOpts = prev.base.options ?? {};
        if (curOpts[key] === value) return prev;
        return {
          ...prev,
          updatedAt: nowIso(),
          base: normalizeBase({ ...prev.base, options: { ...curOpts, [key]: value } }),
        };
      });
    },

    toggleSnapTool: (v) =>
      set({
        session: {
          ...get().session,
          snapToolActive: v === undefined ? !get().session.snapToolActive : v,
        },
      }),

    relocate: (id, target) => {
      const p = get().project;
      const inst = p.modules.find((m) => m.id === id);
      const evaluation = evaluateMove(p, id, target, get().construction);
      if (inst?.locked) {
        get().toast(t('place.lockedBlocked'), 'info');
        return evaluation;
      }
      if (get().session.strictPlacement && !evaluation.allowed) {
        const reason = t(evaluation.reasonKey, evaluation.reasonValues);
        get().toast(t('place.rejected', { grund: reason }), 'error');
        return evaluation;
      }
      if (evaluation.candidateProject === p) return evaluation;
      get().setPar((prev) => {
        const moved = relocateModule(prev, id, target);
        return moved === prev ? prev : { ...moved, updatedAt: nowIso() };
      });
      return evaluation;
    },

    moveFree: (id, target) => {
      const p = get().project;
      const inst = p.modules.find((m) => m.id === id);
      const curC = get().construction;
      const evaluation = evaluateMoveFree(p, id, target, curC);
      if (inst?.locked) {
        get().toast(t('place.lockedBlocked'), 'info');
        return evaluation;
      }
      if (get().session.strictPlacement && !evaluation.allowed) {
        const reason = t(evaluation.reasonKey, evaluation.reasonValues);
        get().toast(t('place.rejected', { grund: reason }), 'error');
        return evaluation;
      }
      if (evaluation.candidateProject === p) return evaluation;
      get().setPar((prev) => {
        const moved = moveModuleFree(prev, id, target, prev === p ? curC : undefined);
        return moved === prev ? prev : { ...moved, updatedAt: nowIso() };
      });
      return evaluation;
    },

    alignSelected: (kind, ids) => {
      const p = get().project;
      const curC = get().construction;
      const targetIds = ids ?? get().session.selection;
      if (targetIds.length === 0) return;
      const candidate = alignModulesFree(p, targetIds, kind, curC);
      if (candidate === p) return;
      if (get().session.strictPlacement) {
        const beforeErr = curC.metrics.errorCount;
        const afterErr = construct(candidate).metrics.errorCount;
        if (afterErr > beforeErr) {
          get().toast(t('toast.batchBlocked'), 'error');
          return;
        }
      }
      get().setPar(() => ({ ...candidate, updatedAt: nowIso() }));
    },

    nudgeFree: (ids, dxMm, dyMm) => {
      const p = get().project;
      const curC = get().construction;
      if (ids.length === 0 || (dxMm === 0 && dyMm === 0)) return;
      const d = designView(normalizeBase(p.base));
      const flapW = d.faceW;
      const flapH = d.faceH;
      const rightOrigin = d.rightOrigin;

      let candidate = p;
      let candC = curC;
      for (const id of ids) {
        const inst = candidate.modules.find((m) => m.id === id);
        const pm = candC.modules.find((m) => m.instanceId === id);
        if (!inst || inst.locked || !pm || pm.exterior) continue;
        const origin = pm.side === 'right' ? rightOrigin : 0;
        const curX = Math.round(pm.rect.x - origin);
        const curY = Math.round(pm.rect.y);
        const nextX = Math.round(clamp(curX + dxMm, PRACTICE.edgeMarginMm, Math.max(PRACTICE.edgeMarginMm, flapW - PRACTICE.edgeMarginMm - pm.rect.w)));
        const nextY = Math.round(clamp(curY + dyMm, PRACTICE.edgeMarginMm, Math.max(PRACTICE.edgeMarginMm, flapH - PRACTICE.edgeMarginMm - pm.rect.h)));
        if (nextX === curX && nextY === curY) continue;
        candidate = moveModuleFree(candidate, id, { side: pm.side, xMm: nextX, yMm: nextY }, candC);
        candC = construct(candidate);
      }
      if (candidate === p) return;
      if (get().session.strictPlacement && candC.metrics.errorCount > curC.metrics.errorCount) {
        get().toast(t('toast.batchBlocked'), 'error');
        return;
      }
      get().setPar(() => ({ ...candidate, updatedAt: nowIso() }));
    },

    relocateToBest: (id) => {
      const p = get().project;
      const inst = p.modules.find((m) => m.id === id);
      if (!inst) return false;
      if (inst.locked) {
        get().toast(t('place.lockedBlocked'), 'info');
        return false;
      }
      const curC = get().construction;
      if (isFreePositioned(inst) || p.modules.some(isFreePositioned)) {
        const without = { ...p, modules: p.modules.filter((m) => m.id !== id) };
        const freeSpot = findBestFreePlacement(without, inst.typeId, inst.side, inst.params, undefined, inst.rotation);
        const ev = evaluateMoveFree(p, id, freeSpot.target, curC);
        const improves =
          ev.errorsAfter < ev.errorsBefore ||
          (ev.errorsAfter === ev.errorsBefore && ev.score > curC.evaluation.score) ||
          (ev.errorsAfter === ev.errorsBefore &&
            ev.candidateConstruction.metrics.warnCount < curC.metrics.warnCount);
        if (improves && ev.candidateProject !== p) {
          get().setPar(() => ({ ...ev.candidateProject, updatedAt: nowIso() }));
          get().toast(t('place.movedToBest'), 'ok');
          return true;
        }
      }
      const best = suggestRepairMove(p, id, curC);
      if (!best) {
        get().toast(t('place.noBetterSlot'), 'info');
        return false;
      }
      get().setPar((prev) => ({ ...relocateModule(prev, id, best.target), updatedAt: nowIso() }));
      get().toast(t('place.movedToBest'), 'ok');
      return true;
    },

    reorderInRow: (id, delta) => {
      const p = get().project;
      const inst = p.modules.find((m) => m.id === id);
      if (!inst) return false;
      if (inst.locked) {
        get().toast(t('place.lockedBlocked'), 'info');
        return false;
      }
      const same = p.modules.filter((m) => m.rowId === inst.rowId && m.side === inst.side);
      const curIdx = same.findIndex((m) => m.id === id);
      const nextIdx = curIdx + delta;
      if (curIdx < 0 || nextIdx < 0 || nextIdx >= same.length) return false;
      const ev = get().relocate(id, { side: inst.side, rowId: inst.rowId, index: nextIdx });
      return ev.allowed || !get().session.strictPlacement;
    },

    swapSides: () => {
      const p = get().project;
      if (p.modules.length === 0) return;
      if (p.modules.every((m) => m.locked)) {
        get().toast(t('place.lockedBlocked'), 'info');
        return;
      }
      const candidate: Project = {
        ...p,
        updatedAt: nowIso(),
        modules: p.modules.map((m) => {
          if (m.locked) return m;
          const nextSide: Side = m.side === 'left' ? 'right' : 'left';
          if (!moduleDef(m.typeId).exterior) return { ...m, side: nextSide };
          const mirrored = mirrorExteriorAnchor(p, m, nextSide);
          const { anchorId: _old, ...rest } = m;
          void _old;
          return { ...rest, side: mirrored.side, ...(mirrored.anchorId !== undefined ? { anchorId: mirrored.anchorId } : {}) };
        }),
      };
      // Wenn einzelne Module gesperrt sind, ist das Tauschen nicht symmetrisch —
      // bei strenger Platzierung keine neuen harten Überlauffehler zulassen.
      if (get().session.strictPlacement && p.modules.some((m) => m.locked)) {
        const beforeErr = get().construction.metrics.errorCount;
        const afterErr = construct(candidate).metrics.errorCount;
        if (afterErr > beforeErr) {
          get().toast(t('toast.batchBlocked'), 'error');
          return;
        }
      }
      get().setPar(() => candidate);
      get().toast(t('toast.sidesSwapped'), 'ok');
    },

    autoFitSpine: () => {
      const p = get().project;
      if (p.modules.length === 0) return;
      const bulk = computeSpineBulk(p.modules, p.base.hasLining);
      const norm = normalizeBase(p.base);
      const d = designView(norm);
      if (d.bulkAgainst === 'depth') {
        const target = Math.max(60, Math.min(140, Math.round(bulk.requiredSpineMm)));
        if (Math.round(norm.depthMm ?? 80) === target) return;
        get().setBaseDim('depthMm', target);
        get().toast(t('toast.spineFitted', { mm: fmtMm(target, p.settings.unit) }), 'ok');
        return;
      }
      const target = clamp(
        Math.max(LIMITS.spineWidthMm.min, bulk.requiredSpineMm),
        LIMITS.spineWidthMm.min,
        LIMITS.spineWidthMm.max,
      );
      if (Math.round(p.base.spineWidthMm) === target) return;
      get().setPar((cur) => ({
        ...cur,
        updatedAt: nowIso(),
        base: { ...cur.base, spineWidthMm: mm(target) },
      }));
      get().toast(t('toast.spineFitted', { mm: fmtMm(target, p.settings.unit) }), 'ok');
    },

    batchMoveToSide: (ids, side) => {
      const p = get().project;
      const setIds = new Set(ids);
      const movable = p.modules.filter((m) => setIds.has(m.id) && !m.locked && (m.side !== side || Boolean(moduleDef(m.typeId).exterior)));
      if (movable.length === 0) {
        if (p.modules.some((m) => setIds.has(m.id) && m.locked)) get().toast(t('place.lockedBlocked'), 'info');
        return;
      }
      const candidate: Project = {
        ...p,
        updatedAt: nowIso(),
        modules: p.modules.map((m) => {
          if (!setIds.has(m.id) || m.locked) return m;
          if (!moduleDef(m.typeId).exterior) return { ...m, side };
          const mirrored = mirrorExteriorAnchor(p, m, side);
          const { anchorId: _old, ...rest } = m;
          void _old;
          return { ...rest, side: mirrored.side, ...(mirrored.anchorId !== undefined ? { anchorId: mirrored.anchorId } : {}) };
        }),
      };
      if (get().session.strictPlacement) {
        const beforeErr = get().construction.metrics.errorCount;
        const afterErr = construct(candidate).metrics.errorCount;
        if (afterErr > beforeErr) {
          get().toast(t('toast.batchBlocked'), 'error');
          return;
        }
      }
      get().setPar(() => candidate);
    },

    batchMoveToRow: (ids, rowId) => {
      const p = get().project;
      const setIds = new Set(ids);
      if (!p.rows.some((r) => r.id === rowId)) return;
      const movable = p.modules.filter((m) => setIds.has(m.id) && !m.locked && (m.rowId !== rowId || isFreePositioned(m)));
      if (movable.length === 0) {
        if (p.modules.some((m) => setIds.has(m.id) && m.locked)) get().toast(t('place.lockedBlocked'), 'info');
        return;
      }
      const candidate: Project = {
        ...p,
        updatedAt: nowIso(),
        modules: p.modules.map((m) => {
          if (!setIds.has(m.id) || m.locked) return m;
          const { xMm: _x, yMm: _y, ...rest } = m;
          void _x;
          void _y;
          return { ...rest, rowId };
        }),
      };
      if (get().session.strictPlacement) {
        const beforeErr = get().construction.metrics.errorCount;
        const afterErr = construct(candidate).metrics.errorCount;
        if (afterErr > beforeErr) {
          get().toast(t('toast.batchBlocked'), 'error');
          return;
        }
      }
      get().setPar(() => candidate);
    },

    batchSetLocked: (ids, locked) => {
      const setIds = new Set(ids);
      get().setPar((cur) => ({
        ...cur,
        updatedAt: nowIso(),
        modules: cur.modules.map((m) => (setIds.has(m.id) ? { ...m, locked } : m)),
      }));
    },

    batchDuplicate: (ids) => {
      if (ids.length === 0) return;
      const created: string[] = [];
      get().setPar((cur) => {
        let next = cur;
        for (const id of ids) {
          const src = next.modules.find((m) => m.id === id);
          if (!src) continue;
          if (isFreePositioned(src)) {
            const bestFree = findBestFreePlacement(next, src.typeId, src.side, src.params, undefined, src.rotation);
            const clone = {
              ...src,
              id: newId('m'),
              locked: false,
              side: bestFree.target.side,
              xMm: bestFree.target.xMm,
              yMm: bestFree.target.yMm,
              params: { ...src.params },
            };
            next = { ...insertModuleFree(next, clone, bestFree.target), updatedAt: nowIso() };
            created.push(clone.id);
          } else {
            const before = new Set(next.modules.map((m) => m.id));
            next = duplicateInstance(next, id);
            const added = next.modules.find((m) => !before.has(m.id));
            if (added) created.push(added.id);
          }
        }
        return next;
      });
      if (created.length > 0) {
        set({ session: { ...get().session, selection: created } });
        get().toast(t('toast.duplicated'), 'ok');
      }
    },

    autoOptimize: () => {
      const p = get().project;
      const res = optimizeLayout(p);
      if (!res.changed) {
        get().toast(t('place.alreadyOptimal'), 'info');
        return;
      }
      get().setPar(() => ({ ...res.project, updatedAt: nowIso() }));
      get().toast(t('place.optimized', { n: res.movedCount, before: res.beforeScore, after: res.afterScore }), 'ok');
    },

    moveModule: (id, rowId, index) => {
      const inst = get().project.modules.find((m) => m.id === id);
      if (inst?.locked) {
        get().toast(t('place.lockedBlocked'), 'info');
        return;
      }
      get().setPar((p) => moveInstance(p, id, rowId, index));
    },

    moveToSide: (id, side) => {
      const p = get().project;
      const inst = p.modules.find((m) => m.id === id);
      if (!inst) return;
      if (!moduleDef(inst.typeId).exterior && inst.side === side) return;
      if (inst.locked) {
        get().toast(t('place.lockedBlocked'), 'info');
        return;
      }
      if (moduleDef(inst.typeId).exterior) {
        const candidate = moveToSide(p, id, side);
        if (candidate === p) return;
        if (get().session.strictPlacement) {
          const beforeErr = get().construction.metrics.errorCount;
          const afterErr = construct(candidate).metrics.errorCount;
          if (afterErr > beforeErr) {
            get().toast(t('toast.batchBlocked'), 'error');
            return;
          }
        }
        get().setPar((cur) => moveToSide(cur, id, side));
        return;
      }
      if (isFreePositioned(inst)) {
        const curC = get().construction;
        let evaluation = evaluateMoveFree(p, id, { side, xMm: inst.xMm, yMm: inst.yMm }, curC);
        let chosenTarget: FreePlacementTarget = { side, xMm: inst.xMm, yMm: inst.yMm };
        if (!evaluation.allowed) {
          const freeSpot = findBestFreePlacement(
            { ...p, modules: p.modules.filter((m) => m.id !== id) },
            inst.typeId,
            side,
            inst.params,
            undefined,
            inst.rotation,
          );
          if (freeSpot.target.side === side) {
            chosenTarget = freeSpot.target;
            evaluation = evaluateMoveFree(p, id, chosenTarget, curC);
          }
        }
        if (get().session.strictPlacement && !evaluation.allowed) {
          const reason = t(evaluation.reasonKey, evaluation.reasonValues);
          get().toast(t('place.rejected', { grund: reason }), 'error');
          return;
        }
        get().setPar((cur) => ({ ...moveModuleFree(cur, id, chosenTarget, cur === p ? curC : undefined), updatedAt: nowIso() }));
        return;
      }
      const cnt = p.modules.filter((m) => m.rowId === inst.rowId && m.side === side && m.id !== id).length;
      const evaluation = evaluateMove(p, id, { side, rowId: inst.rowId, index: cnt }, get().construction);
      if (get().session.strictPlacement && !evaluation.allowed) {
        const reason = t(evaluation.reasonKey, evaluation.reasonValues);
        get().toast(t('place.rejected', { grund: reason }), 'error');
        return;
      }
      get().setPar((cur) => moveToSide(cur, id, side));
    },

    duplicate: (id) => {
      const p = get().project;
      const src = p.modules.find((m) => m.id === id);
      if (!src) return;
      if (isFreePositioned(src)) {
        const bestFree = findBestFreePlacement(p, src.typeId, src.side, src.params, get().construction, src.rotation);
        const clone = {
          ...src,
          id: newId('m'),
          locked: false,
          side: bestFree.target.side,
          xMm: bestFree.target.xMm,
          yMm: bestFree.target.yMm,
          params: { ...src.params },
        };
        get().setPar((prev) => ({ ...insertModuleFree(prev, clone, bestFree.target), updatedAt: nowIso() }));
        set({ session: { ...get().session, selection: [clone.id] } });
        get().toast(t('toast.duplicated'), 'ok');
        return;
      }
      const beforeIds = new Set(p.modules.map((m) => m.id));
      get().setPar((prev) => duplicateInstance(prev, id));
      const added = get().project.modules.find((m) => !beforeIds.has(m.id));
      if (added) set({ session: { ...get().session, selection: [added.id] } });
      get().toast(t('toast.duplicated'), 'ok');
    },

    remove: (ids) => {
      if (ids.length === 0) return;
      const p = get().project;
      const existing = ids.filter((id) => p.modules.some((m) => m.id === id));
      if (existing.length === 0) return;
      const removable = existing.filter((id) => !p.modules.find((m) => m.id === id)?.locked);
      if (removable.length === 0) {
        get().toast(t('place.lockedBlocked'), 'info');
        return;
      }
      if (removable.length < existing.length) {
        get().toast(t('place.lockedBlocked'), 'info');
      }
      get().setPar((prev) => removeInstance(prev, removable));
      set({ session: { ...get().session, selection: [] } });
    },

    rotate: (id) => {
      const inst = get().project.modules.find((m) => m.id === id);
      if (inst?.locked) {
        get().toast(t('place.lockedBlocked'), 'info');
        return;
      }
      get().setPar((p) => ({
        ...p,
        updatedAt: nowIso(),
        modules: p.modules.map((m) =>
          m.id === id ? { ...m, rotation: (((m.rotation + 90) % 360) as 0 | 90 | 180 | 270) } : m,
        ),
      }));
    },

    setParam: (id, key, value) => {
      const p0 = get().project;
      const inst = p0.modules.find((m) => m.id === id);
      if (!inst) return;
      if (inst.locked) {
        get().toast(t('place.lockedBlocked'), 'info');
        return;
      }
      const c0 = get().construction;
      const d0 = designView(normalizeBase(p0.base));
      const availW = Math.max(80, d0.faceW - 2 * PRACTICE.edgeMarginMm);
      const availH = Math.max(80, d0.faceH - 2 * PRACTICE.edgeMarginMm);
      const pm = c0.modules.find((m) => m.instanceId === id);
      const row = c0.rows.find((r) => r.id === inst.rowId);
      const usedSide = row ? (inst.side === 'right' ? row.usedRight : row.usedLeft) : 0;
      const ownW = pm && !pm.freePositioned && !pm.exterior ? pm.rect.w : 0;
      const maxAvailW = pm?.freePositioned || pm?.exterior ? availW : Math.max(ownW, availW - Math.max(0, usedSide - ownW));
      const ctx = {
        channelFreeMm: mm(maxAvailW),
        panelWidthMm: mm(d0.faceW),
        panelHeightMm: mm(d0.faceH),
        rowHeightMm: mm(availH),
        seamAllowanceMm: mm(p0.settings.seamAllowanceMm),
        fabricWidthMm: mm(p0.settings.fabricWidthMm),
        spineWidthMm: mm(d0.closedD),
      };
      const resolved = resolveParametricChange(inst.typeId, inst.params, key, value, ctx, maxAvailW);
      get().setPar((p) => {
        let cur = updateParams(p, id, key, resolved.params[key] ?? value);
        for (const adj of resolved.adjustments) {
          cur = updateParams(cur, id, adj.key, adj.to);
        }
        return cur;
      });
      if (resolved.limitNoteKey && resolved.limitNoteValues) {
        get().toast(t(resolved.limitNoteKey, resolved.limitNoteValues), 'info');
      } else if (resolved.adjustments.length > 0) {
        const adj = resolved.adjustments[0]!;
        get().toast(t(adj.reasonKey, { von: String(adj.from), auf: String(adj.to) }), 'info');
      }
    },

    commitParams: (id, nextParams) => {
      const inst = get().project.modules.find((m) => m.id === id);
      if (!inst || inst.locked) return;
      const entries = Object.entries(nextParams).filter(([k, v]) => inst.params[k] !== v);
      if (entries.length === 0) return;
      get().setPar((p) => {
        let cur = p;
        for (const [k, v] of entries) cur = updateParams(cur, id, k, v);
        return cur;
      });
    },

    select: (ids) => set({ session: { ...get().session, selection: [...ids] } }),
    selectAll: () => {
      const all = get().project.modules.map((m) => m.id);
      set({ session: { ...get().session, selection: all } });
      if (all.length > 0) get().toast(t('toast.selectedAll', { n: all.length }), 'info');
    },
    toggleSelect: (id) => {
      const sel = get().session.selection;
      const next = sel.includes(id) ? sel.filter((s) => s !== id) : [...sel, id];
      set({ session: { ...get().session, selection: next } });
    },
    setHovered: (id) => set({ session: { ...get().session, hovered: id } }),
    setZoom: (z, opts) =>
      set({
        session: {
          ...get().session,
          zoom: Math.min(14, Math.max(0.35, z)),
          zoomTouched: get().session.zoomTouched || opts?.user === true,
        },
      }),
    setPan: (x, y) => set({ session: { ...get().session, panX: x, panY: y } }),
    toggleGrid: () => set({ session: { ...get().session, grid: !get().session.grid } }),
    toggleSnap: () => set({ session: { ...get().session, snap: !get().session.snap } }),
    toggleStrictPlacement: () => {
      const next = !get().session.strictPlacement;
      set({ session: { ...get().session, strictPlacement: next } });
      get().toast(t(next ? 'place.strictOn' : 'place.strictOff'), 'info');
    },
    toggleFolded: () => set({ session: { ...get().session, folded: !get().session.folded } }),
    setFabricTheme: (fabricTheme) => set({ session: { ...get().session, fabricTheme } }),
    setHelpOpen: (helpOpen) => set({ session: { ...get().session, helpOpen } }),
    setView: (v) => set({ session: { ...get().session, view: v } }),
    setMode: (m) => set({ session: { ...get().session, mode: m } }),
    setStartOpen: (v) => set({ session: { ...get().session, startOpen: v } }),
    setPropsOpen: (v) => set({ session: { ...get().session, propsOpen: v } }),
    setLibOpen: (v) => set({ session: { ...get().session, libOpen: v } }),
    setWarnOpen: (v) => set({ session: { ...get().session, warnOpen: v } }),
    setGuides: (g) => set({ session: { ...get().session, guides: g } }),

    undo: () => {
      const past = get().past;
      if (past.length === 0) return;
      const prev = past[past.length - 1]!;
      set({
        project: prev,
        past: past.slice(0, -1),
        future: [get().project, ...get().future].slice(0, 60),
        construction: compute(prev),
        session: pruneSessionIds(get().session, prev),
        saved: false,
        revision: get().revision + 1,
      });
    },

    redo: () => {
      const future = get().future;
      if (future.length === 0) return;
      const next = future[0]!;
      set({
        project: next,
        past: [...get().past, get().project],
        future: future.slice(1),
        construction: compute(next),
        session: pruneSessionIds(get().session, next),
        saved: false,
        revision: get().revision + 1,
      });
    },

    applyFindingFix: (f) => {
      if (!f.fix) return;
      const fix: FixKind = f.fix;
      const p0 = get().project;
      const c0 = get().construction;
      if (isFixBlockedByLock(p0, fix)) {
        get().toast(t('place.lockedBlocked'), 'info');
        return;
      }
      const step = applyFixStep(p0, fix, c0);
      if (step.project === p0) {
        get().toast(t('toast.fixNoEffect'), 'error');
        return;
      }
      get().setPar(() => ({ ...step.project, updatedAt: nowIso() }));
      const after = get().construction;
      if (after.projectHash === c0.projectHash) {
        get().toast(t('toast.fixNoEffect'), 'error');
        return;
      }
      if (step.addedId) {
        set({ session: { ...pruneSessionIds(get().session, get().project), selection: [step.addedId], folded: false } });
      } else {
        set({ session: pruneSessionIds(get().session, get().project) });
      }
      // Nachvalidierung (#66/#70): Der Fix wurde auf das Projekt geschrieben,
      // aber das ZIELPROBLEM meldet sich nach dem Neuaufbau weiter. Dann ist
      // es kein Erfolg — und das Finding darf schon gar nicht ausgeblendet
      // werden (sonst fehlt es nur in der UI, während der Kern es noch meldet).
      if (fixTargetRemains(after.findings, f)) {
        get().toast(t('toast.fixRemains', { titel: t(`rule.${f.ruleId}.title`) }), 'error');
        return;
      }
      // Fehler sind nicht quittierbar (INV-09/#64): Ein Quittier-Schlüssel
      // würde nach einem späteren Undo das wiederkehrende Fehler-Finding
      // unsichtbar machen — genau der „nur in der UI weg“-Zustand aus #64.
      if (f.severity !== 'error') get().dismiss(findingKey(f));
    },

    applyAllFixes: () => {
      const dismissed = get().session.dismissed;
      const seenKeys = new Set<string>();
      let applied = 0;
      let cur = get().project;
      for (let pass = 0; pass < 12; pass += 1) {
        const c = construct(cur);
        const fixable = c.findings
          .filter((f) => f.fix && !dismissed.includes(findingKey(f)) && !seenKeys.has(findingKey(f)))
          .sort((a, b) => (a.severity === 'error' ? 0 : 1) - (b.severity === 'error' ? 0 : 1));
        let chosen: { key: string; next: Project } | null = null;
        for (const f of fixable) {
          const step = applyFixStep(cur, f.fix!, c);
          if (step.blockedByLock || step.project === cur) continue;
          const nextC = construct(step.project);
          if (nextC.projectHash === c.projectHash) continue;
          chosen = { key: findingKey(f), next: step.project };
          break;
        }
        if (!chosen) break;
        seenKeys.add(chosen.key);
        cur = chosen.next;
        applied += 1;
      }
      if (applied === 0) {
        get().toast(t('warn.fixedNone'), 'info');
        return 0;
      }
      const stamped: Project = { ...cur, updatedAt: nowIso() };
      get().setPar(() => stamped);
      set({ session: pruneSessionIds(get().session, stamped) });
      // Ehrliche Erfolgsmeldung (#70): Erst die KERN-Resultate zählen —
      // quittierte Findings sind ausblenden, nicht behoben. Bleiben harte
      // Fehler, sagt das die Karte und jetzt auch der Toast (Singular wie
      // `eval.check.export.failOne`).
      const rest = get().construction.metrics.errorCount;
      const message =
        rest === 0 ? t('warn.fixedAll', { n: applied }) : rest === 1 ? t('warn.fixedPartialOne', { n: applied }) : t('warn.fixedPartial', { n: applied, rest });
      get().toast(message, rest > 0 ? 'error' : 'ok');
      return applied;
    },

    dismiss: (key) => set({ session: { ...get().session, dismissed: [...get().session.dismissed, key] } }),

    addRowAction: () => {
      if (get().project.rows.length >= LIMITS.maxRows) {
        get().toast(t('place.maxRows', { max: LIMITS.maxRows }), 'info');
        return;
      }
      get().setPar((p) => addRow(p));
      get().toast(t('toast.rowAdded'), 'ok');
    },
    removeRowAction: (rowId) => {
      const p = get().project;
      if (p.rows.length <= 1) return;
      if (p.modules.some((m) => m.rowId === rowId && !moduleDef(m.typeId).exterior && m.locked)) {
        get().toast(t('place.lockedBlocked'), 'info');
        return;
      }
      get().setPar((cur) => removeRow(cur, rowId));
      set({ session: pruneSessionIds(get().session, get().project) });
      get().toast(t('toast.rowRemoved'), 'info');
    },
    renameRowAction: (rowId, name) => get().setPar((p) => renameRow(p, rowId, name)),
    moveRowOrder: (rowId, delta) => {
      const p = get().project;
      const idx = p.rows.findIndex((r) => r.id === rowId);
      const nextIdx = idx + delta;
      if (idx < 0 || nextIdx < 0 || nextIdx >= p.rows.length) return;
      get().setPar((cur) => {
        const rows = [...cur.rows];
        const [moved] = rows.splice(idx, 1);
        rows.splice(nextIdx, 0, moved!);
        return { ...cur, rows };
      });
    },

    save: () => {
      // Leerer Name wäre exportiert/zurückgeladen nicht valide — auf gültigen Namen setzen.
      const p = { ...get().project, name: get().project.name.trim() || t('proj.untitled'), updatedAt: nowIso() };
      const okLibrary = saveToLibrary(p);
      const okCurrent = saveCurrent(p);
      if (!okLibrary || !okCurrent) {
        // Ehrlich bleiben: nicht als gespeichert melden, wenn es nicht persistiert ist.
        set({ project: p, saved: false, library: loadLibrary() });
        get().toast(t('toast.saveFailed'), 'error');
        return;
      }
      set({ project: p, saved: true, library: loadLibrary() });
      get().toast(t('toast.saved'), 'ok');
    },

    loadStored: (id, opts) => {
      const item = get().library.find((s) => s.id === id);
      if (!item) return;
      if (!opts?.force && isDirty()) {
        set({ pendingDiscard: { kind: 'loadStored', id } });
        return;
      }
      applyFreshProject(item.project, true, true);
      get().toast(t('toast.projectLoaded'), 'ok');
    },

    removeStored: (id) => {
      deleteFromLibrary(id);
      set({ library: loadLibrary() });
    },

    /**
     * Duplikat in die Bibliothek legen — ohne den Editor zu öffnen und ohne
     * den aktuellen Stand anzufassen. Rückgängig-sicher per Konstruktion:
     * es ersetzt nichts.
     */
    duplicateStored: (id) => {
      const item = get().library.find((s) => s.id === id);
      if (!item) return;
      const copy: Project = {
        ...item.project,
        id: newId('p'),
        name: `${item.project.name} (Kopie)`,
        updatedAt: nowIso(),
      };
      saveToLibrary(copy);
      set({ library: loadLibrary() });
      get().toast(t('toast.duplicated'), 'ok');
    },

    loadTemplate: (id, opts) => {
      if (!opts?.force && isDirty()) {
        set({ pendingDiscard: { kind: 'template', id } });
        return;
      }
      applyFreshProject(buildTemplate(id), false);
      get().toast(t('toast.loaded'), 'ok');
    },

    newProject: (opts) => {
      if (!opts?.force && isDirty()) {
        set({ pendingDiscard: { kind: 'new', preset: opts?.preset } });
        return;
      }
      const baseBlank = blankProject(opts?.preset?.name);
      const preset = opts?.preset;
      let fresh = baseBlank;
      if (preset) {
        const fBase = preset.form ? defaultDimsFor(preset.form) : baseBlank.base;
        fresh = {
          ...baseBlank,
          base: normalizeBase({
            ...fBase,
            ...(preset.widthMm !== undefined ? { widthMm: mm(Math.round(preset.widthMm)) } : {}),
            ...(preset.heightMm !== undefined ? { heightMm: mm(Math.round(preset.heightMm)) } : {}),
            ...(preset.spineWidthMm !== undefined ? { spineWidthMm: mm(Math.round(preset.spineWidthMm)) } : {}),
            ...(preset.depthMm !== undefined ? { depthMm: mm(Math.round(preset.depthMm)) } : {}),
          }),
        };
      }
      applyFreshProject(fresh, false);
    },

    importProject: (raw, opts) => {
      const parsed = fromFile(raw);
      if (!parsed.ok) {
        return { ok: false, message: parsed.issues.slice(0, 3).map((i) => `${i.path}: ${i.message}`).join(' · ') };
      }
      // Erst validieren — eine kaputte Datei verdient die Fehlermeldung,
      // nicht den Rückfrage-Dialog.
      if (!opts?.force && isDirty()) {
        set({ pendingDiscard: { kind: 'import', payload: raw } });
        return { ok: false, blocked: true };
      }
      applyFreshProject(parsed.project, false);
      get().toast(t('toast.imported'), 'ok');
      return { ok: true };
    },

    exportProject: () => toFile(get().project),

    refreshLibrary: () => set({ library: loadLibrary() }),

    toast: (message, tone = 'ok') => {
      toastId += 1;
      const toast: Toast = { id: toastId, message, tone };
      set({ toasts: [...get().toasts, toast] });
      setTimeout(() => {
        set({ toasts: get().toasts.filter((x) => x.id !== toast.id) });
      }, 3200);
    },

    dropToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),

    confirmPendingDiscard: () => {
      const pending = get().pendingDiscard;
      set({ pendingDiscard: null });
      if (!pending) return;
      switch (pending.kind) {
        case 'template':
          get().loadTemplate(pending.id, { force: true });
          break;
        case 'new':
          get().newProject({ force: true, preset: pending.preset });
          break;
        case 'import': {
          const res = get().importProject(pending.payload, { force: true });
          if (!res.ok) get().toast(`${t('toast.importError')}: ${res.message ?? ''}`, 'error');
          break;
        }
        case 'loadStored':
          get().loadStored(pending.id, { force: true });
          break;
        case 'reset':
          get().resetToSaved({ force: true });
          break;
      }
    },

    cancelPendingDiscard: () => set({ pendingDiscard: null }),

    resetToSaved: (opts) => {
      if (!opts?.force && isDirty()) {
        set({ pendingDiscard: { kind: 'reset' } });
        return;
      }
      const stored = loadCurrent();
      const p = stored ?? buildTemplate('schmuck');
      clearCurrent();
      applyFreshProject(p, true);
      get().toast(t('toast.reset'), 'info');
    },
  };
});

export type { Project };
