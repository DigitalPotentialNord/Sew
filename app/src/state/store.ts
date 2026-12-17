/**
 * Zustandsverwaltung: Projekt (persistiert, undo-fähig) vs. Session (flüchtig).
 * `construct()` ist memoisiert über den Projekt-Hash.
 */
import { create } from 'zustand';
import { construct, isFreePositioned, type Construction, type Project, type ProjectBase, type Side } from '../core/construction';
import { computeSpineBulk } from '../core/evaluation';
import { applyFix, dismissKey, fixTargetRemains } from '../core/fixes';
import { checkConstructionInvariants } from '../core/invariants';
import {
  anchorsFor,
  defaultAnchorId,
  defaultDimsFor,
  designView,
  formSupportsPanels,
  moduleChannelKey,
  normalizeBase,
  panelChannels,
  productFormDef,
  seedPanelsFor,
} from '../core/forms';
import {
  addLinearPanelToBase,
  PANEL_LIMITS,
  removeLinearPanelFromBase,
  resolveProjectPanels,
  resizeLinearPanelInBase,
} from '../core/panels';
import { clamp, mm } from '../core/geometry';
import { moduleDef } from '../core/modules';
import { minDimsFor, relayoutInterior } from '../core/product-interior';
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
  DEFAULT_TEMPLATE_ID,
  MAX_LIBRARY_PROJECTS,
  addRow,
  blankProject,
  buildTemplate,
  clearCurrent,
  clearDraft,
  deleteFromLibrary,
  duplicateInstance,
  loadCurrent,
  loadLibrary,
  loadLibraryDetailed,
  makeInstance,
  materializePanelAssignments,
  mirrorExteriorAnchor,
  moveInstance,
  moveToSide,
  newId,
  nowIso,
  prepareProject,
  projectFingerprint,
  quarantineCurrent,
  readCurrent,
  readDraft,
  removeInstance,
  removeRow,
  renameRow,
  saveCurrent,
  saveDraft,
  saveToLibrary,
  toFile,
  updateParams,
  type StoredProject,
  type TemplateId,
  type ValidationIssue,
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
  readonly cornerRadiusMm?: number;
  readonly hasLining?: boolean;
  readonly options?: ProjectBase['options'];
  readonly seamAllowanceMm?: number;
  readonly fabricWidthMm?: number;
  readonly pieceGapMm?: number;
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

/** Die Arbeitsbereiche der Anwendung; die Landingpage ist davon bewusst getrennt. */
export type WorkspaceView = 'editor' | 'pattern' | 'materials' | 'instructions' | 'project';

interface EditorSession {
  readonly selection: readonly string[];
  readonly hovered: string | null;
  readonly zoom: number;
  readonly panX: number;
  readonly panY: number;
  readonly grid: boolean;
  readonly snap: boolean;
  readonly gridMm: number;
  readonly view: WorkspaceView;
  readonly propsOpen: boolean;
  readonly libOpen: boolean;
  readonly warnOpen: boolean;
  /**
   * Touch (#78): Bei einem echten Finger-Drag öffnet sich das automatische
   * Eigenschaften-Sheet NICHT — es würde die Geste überdecken. Die Auswahl
   * bleibt aktiv; der Nutzer öffnet die Eigenschaften bewusst über den
   * „Eigenschaften“-Knopf oder eine Ersatzbedienung (Kontextmenü).
   */
  readonly autoPropsSuppressed: boolean;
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

/**
 * Ein Historien-Eintrag ist der VOLLSTÄNDIGE fachliche Zustand, den Undo/Redo
 * wiederherstellen muss: Projekt + Quittierungen. Geometrie, Construction,
 * Findings, Materialplan, Exportfreigabe und Hash werden ausschließlich aus dem
 * Projekt abgeleitet und sind damit automatisch konsistent (#64).
 */
export interface HistoryEntry {
  readonly project: Project;
  readonly dismissed: readonly string[];
}

/** Persistenz-/Recovery-Lage der Sitzung (reine Anzeige, kein Projektzustand). */
export interface StorageStatus {
  readonly current: 'ok' | 'empty' | 'invalid';
  readonly currentIssues: readonly string[];
  readonly currentRaw: string | null;
  /** Bibliothekseinträge, die nicht gelesen werden konnten (#104-Rand). */
  readonly skippedLibrary: number;
  /** Der Arbeitstand wurde nach Reload aus dem Auto-Recovery übernommen (#77). */
  readonly recoveredDraft: boolean;
  readonly draftSavedAt: string | null;
  /** Letzter fehlgeschlagener Schreibvorgang — Grund für eine ehrliche Meldung. */
  readonly lastWriteFailure: 'quota' | 'limit' | 'unavailable' | 'unknown' | null;
}

interface StoreState {
  project: Project;
  /**
   * Historie. `past`/`future` tragen Projekt + Quittierungen, `length` bleibt
   * für die UI relevant (Undo/Redo-Knöpfe).
   */
  past: HistoryEntry[];
  future: HistoryEntry[];
  construction: Construction;
  session: EditorSession;
  library: StoredProject[];
  /** Projektinhalt == Bibliothekseintrag desselben Projekts (Identität, #118). */
  saved: boolean;
  /** Fingerabdruck des gespeicherten Bibliotheksstands (`null` = nicht gespeichert). */
  savedSnapshot: string | null;
  /** Fingerabdruck dessen, was ein Reload aus `os.current.v2` wiederherstellt. */
  persistedBaseline: string;
  /** Es gibt Arbeit, die ein Reload nicht reproduziert (Verwerfen-Schutz, #77). */
  dirty: boolean;
  storage: StorageStatus;
  toasts: Toast[];
  /** Bumped on every project change — memo key. */
  revision: number;
  /** Destruktive Aktion wartet auf Bestätigung (ungespeicherte Änderungen). */
  pendingDiscard: PendingDiscard | null;

  // Actions
  setPar: (updater: (p: Project) => Project, opts?: { undoable?: boolean; mergeKey?: string }) => void;
  addModule: (typeId: ModuleTypeId, rowId?: string, side?: Side, anchorId?: string) => string;
  addModuleAt: (typeId: ModuleTypeId, target: PlacementTarget) => { readonly id: string | null; readonly evaluation: PlacementEvaluation };
  addModuleFree: (typeId: ModuleTypeId, target: FreePlacementTarget) => { readonly id: string | null; readonly evaluation: PlacementEvaluation };
  addModuleOnAnchor: (typeId: ModuleTypeId, anchorId: string) => string | null;
  snapToAnchor: (id: string, anchorId: string) => boolean;
  setBaseForm: (form: BaseFormId) => void;
  setBaseDim: (key: BaseDimKey, valueMm: number) => void;
  addPanel: (edge: 'left' | 'right', options?: { readonly widthMm?: number; readonly heightMm?: number }) => void;
  removePanel: (panelId: string) => void;
  resizePanel: (panelId: string, widthMm: number, heightMm: number) => void;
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
  setView: (v: WorkspaceView) => void;
  setMode: (m: EditorSession['mode']) => void;
  setStartOpen: (v: boolean) => void;
  setPropsOpen: (v: boolean) => void;
  setAutoPropsSuppressed: (v: boolean) => void;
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
  removeStored: (id: string) => boolean;
  duplicateStored: (id: string) => boolean;
  acknowledgeRecovery: () => void;
  discardBrokenCurrent: () => void;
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
  autoPropsSuppressed: false,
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

/**
 * Startzustand: Recovery hat Vorrang vor dem zuletzt aktivierten Stand, weil
 * ein Reload mit ungespeicherten Änderungen genau diesen Arbeitsstand verlieren
 * würde (#77). Defekte Bestandsdaten werden quarantänisiert und gemeldet, statt
 * die App mit einer Exception zu beenden (#86).
 */
interface Bootstrap {
  readonly project: Project;
  readonly storage: StorageStatus;
  readonly persistedBaseline: string;
  /** Es gibt Arbeit, die ein Reload NICHT reproduziert (Recovery/defekter Stand). */
  readonly dirty: boolean;
}

function bootstrap(): Bootstrap {
  if (typeof localStorage === 'undefined') {
    const project = buildTemplate(DEFAULT_TEMPLATE_ID);
    return {
      project,
      persistedBaseline: projectFingerprint(project),
      dirty: false,
      storage: {
        current: 'empty',
        currentIssues: [],
        currentRaw: null,
        skippedLibrary: 0,
        recoveredDraft: false,
        draftSavedAt: null,
        lastWriteFailure: null,
      },
    };
  }
  const read = readCurrent();
  if (read.status === 'invalid') {
    // Vor dem ersten Schreiben sichern — der defekte Datensatz darf für den
    // Nutzer exportierbar bleiben (#86).
    quarantineCurrent(
      read.raw,
      read.issues.map((i) => `${i.path}: ${i.message}`),
    );
  }
  const library = loadLibraryDetailed();
  const currentProject = read.status === 'ok' ? read.project : null;
  const draft = readDraft();
  const draftDiffers =
    draft !== null && (currentProject === null || projectFingerprint(draft.project) !== projectFingerprint(currentProject));
  const project = draftDiffers ? draft!.project : (currentProject ?? buildTemplate(DEFAULT_TEMPLATE_ID));
  const fingerprint = projectFingerprint(project);
  // Baseline = was ein Reload ohne Draft liefern würde. Existiert kein
  // ladbarer Current-Stand, ist der wiederhergestellte Arbeitsstand nicht
  // reproduzierbar → dirty, damit der Verwerfen-Schutz greift.
  const persistedBaseline = currentProject ? projectFingerprint(currentProject) : draftDiffers ? '' : fingerprint;
  return {
    project,
    persistedBaseline,
    dirty: draftDiffers,
    storage: {
      current: read.status,
      currentIssues: read.status === 'invalid' ? read.issues.map((i) => `${i.path}: ${i.message}`) : [],
      currentRaw: read.status === 'invalid' ? read.raw : null,
      skippedLibrary: library.skipped.length,
      recoveredDraft: draftDiffers,
      draftSavedAt: draft?.savedAt ?? null,
      lastWriteFailure: null,
    },
  };
}

/** Verdichtet Validierungsfehler auf eine kurze, verständliche Meldung. */
function formatIssues(issues: readonly ValidationIssue[]): string {
  return issues
    .slice(0, 3)
    .map((i) => `${i.path}: ${i.message}`)
    .join(' · ');
}

let toastId = 0;

/** Letzte zusammenfassbare Eingabe (Merge-Fenster für Undo-Transaktionen). */
let lastMerge: { readonly key: string; readonly at: number } | null = null;

/** Entprelltes Auto-Recovery: schreibt den Arbeitsstand höchstens alle 300 ms. */
const DRAFT_DEBOUNCE_MS = 300;
let draftTimer: ReturnType<typeof setTimeout> | null = null;
let draftPending: Project | null = null;

function scheduleDraft(p: Project): void {
  draftPending = p;
  if (draftTimer !== null) clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    draftTimer = null;
    const pending = draftPending;
    draftPending = null;
    if (pending) saveDraft(pending);
  }, DRAFT_DEBOUNCE_MS);
}

/**
 * Ein neuer Projektwechsel/Speichervorgang macht den geplanten Arbeitsstand
 * gegenstandslos — sonst würde ein Timer kurz danach den ALTEN Stand schreiben.
 */
function dropScheduledDraft(): void {
  if (draftTimer !== null) {
    clearTimeout(draftTimer);
    draftTimer = null;
  }
  draftPending = null;
}

/** Schreibt einen ausstehenden Arbeitsstand sofort (Reload/Tab-Schließen). */
export function flushDraft(): void {
  if (draftTimer !== null) {
    clearTimeout(draftTimer);
    draftTimer = null;
  }
  const pending = draftPending;
  draftPending = null;
  if (pending) saveDraft(pending);
}

export const useStore = create<StoreState>((set, get) => {
  const start = bootstrap();
  const project = start.project;
  const initialSession: EditorSession = { ...emptySession };
  const libraryOnEntry = typeof localStorage !== 'undefined' ? loadLibrary() : [];
  const inLibrary = libraryOnEntry.some(
    (item) => item.id === project.id && projectFingerprint(item.project) === projectFingerprint(project),
  );
  const savedSnapshot = inLibrary ? projectFingerprint(project) : null;

  /** Verwerfen-Schutz: der Speicherstand, den ein Reload herstellt, weicht ab. */
  const isDirty = (): boolean => get().dirty;

  /**
   * Projektwechsel (Vorlage, neu, Import, gespeichertes Projekt, Reset):
   * setzt Historie und Session zurück, persistiert den neuen Stand als
   * `os.current.v2` und leitet `saved`/`dirty` aus dem Inhalt ab.
   */
  const applyFreshProject = (p: Project, opts?: { keepView?: boolean }): void => {
    const write = saveCurrent(p);
    const fingerprint = projectFingerprint(p);
    const inLib = get().library.some((item) => item.id === p.id && projectFingerprint(item.project) === fingerprint);
    if (write.ok) {
      dropScheduledDraft();
      clearDraft();
    }
    set({
      project: p,
      past: [],
      future: [],
      construction: compute(p),
      saved: inLib,
      savedSnapshot: inLib ? fingerprint : null,
      persistedBaseline: write.ok ? fingerprint : get().persistedBaseline,
      dirty: !write.ok,
      storage: {
        ...get().storage,
        current: write.ok ? 'ok' : get().storage.current,
        recoveredDraft: false,
        draftSavedAt: null,
        lastWriteFailure: write.ok ? get().storage.lastWriteFailure : (write.reason ?? 'unknown'),
      },
      session: opts?.keepView ? { ...emptySession, view: get().session.view } : { ...emptySession },
      revision: get().revision + 1,
    });
  };
  return {
    project,
    past: [],
    future: [],
    construction: compute(project),
    session: initialSession,
    library: libraryOnEntry,
    saved: savedSnapshot !== null,
    savedSnapshot,
    persistedBaseline: start.persistedBaseline,
    dirty: start.dirty,
    storage: start.storage,
    toasts: [],
    revision: 0,
    pendingDiscard: null,

    setPar: (updater, opts) => {
      const prev = get().project;
      const next = updater(prev);
      if (next === prev) return;
      const undoable = opts?.undoable ?? true;
      const now = Date.now();
      const mergeKey = opts?.mergeKey;
      // Mehrere Eingaben derselben Transaktion (Tippen im Namensfeld, Ziehen
      // eines Reglers) ergeben EINEN Undo-Schritt: gleicher Schlüssel, kurzes
      // Zeitfenster, kein zwischenzeitlicher anderer Schritt.
      const merge =
        undoable && mergeKey !== undefined && lastMerge !== null && lastMerge.key === mergeKey && now - lastMerge.at < 900;
      lastMerge = undoable && mergeKey !== undefined ? { key: mergeKey, at: now } : null;
      const entry: HistoryEntry = { project: prev, dismissed: get().session.dismissed };
      const past = undoable && !merge ? [...get().past, entry].slice(-60) : get().past;
      const fingerprint = projectFingerprint(next);
      const snapshot = get().savedSnapshot;
      set({
        project: next,
        past,
        future: undoable ? [] : get().future,
        construction: compute(next),
        saved: snapshot !== null && snapshot === fingerprint,
        dirty: fingerprint !== get().persistedBaseline,
        revision: get().revision + 1,
      });
      scheduleDraft(next);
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

    addPanel: (edge, options) => {
      const current = get().project;
      const norm = normalizeBase(current.base);
      // Flächen gibt es nur bei Formen mit linearer Flächen-Kette. Bei allen
      // anderen Formen würde `widthMm` doppelt gedeutet (halbe Fläche UND
      // Flächensumme) — dann liegt die Design-Ansicht neben den Kanälen.
      if (!formSupportsPanels(norm.form)) {
        get().toast(t('toast.panelsUnsupported'), 'error');
        return;
      }
      if (resolveProjectPanels(norm).length >= PANEL_LIMITS.maxPanels) {
        get().toast(t('toast.panelsLimit'), 'info');
        return;
      }
      // Erste Umstellung von formabgeleiteter auf flächenbasierte Konstruktion:
      // die vorhandene Geometrie 1:1 in Flächen abbilden (kein stiller Verlust
      // von Bund oder halber Matte). Ist das nicht verlustfrei möglich (Maße
      // außerhalb der Flächen-Grenzen), wird ehrlich abgelehnt.
      const seed = seedPanelsFor(norm);
      if (!seed) return;
      if (!seed.lossless) {
        get().toast(t('toast.panelsTooLarge'), 'error');
        return;
      }
      get().setPar((prev) => {
        const alreadyPanelBased = (prev.base.panels?.length ?? 0) > 0;
        const seeded: ProjectBase = alreadyPanelBased
          ? prev.base
          : {
              ...prev.base,
              panels: seed.panels,
              constructionMode: seed.panels.length > 1 ? 'fold' : 'roll',
              widthMm: seed.panels.reduce((a, p2) => a + p2.widthMm, 0),
              heightMm: Math.max(...seed.panels.map((p2) => p2.heightMm)),
            };
        // Flächen-Änderung: Zuordnungen vorher explizit machen (Regression C) —
        // sonst springen seiten-abgeleitete Module beim Einreihen und der
        // spätere Belegtheits-Check sieht nur explizite Zuordnungen.
        const materialized = materializePanelAssignments({ ...prev, base: seeded });
        return {
          ...materialized,
          base: addLinearPanelToBase(materialized.base, edge, options),
          updatedAt: nowIso(),
        };
      });
      // Nichts still verschweigen: ein zu schmaler Bund (Grundflächen sind
      // mindestens 80 mm breit) lässt sich nicht als Fläche abbilden.
      if (seed.droppedSpineMm > 0) {
        get().toast(t('toast.panelSpineDropped', { mm: seed.droppedSpineMm }), 'info');
      }
    },

    removePanel: (panelId) => {
      const current = get().project;
      const panels = resolveProjectPanels(current.base);
      if (panels.length <= 1 || !panels.some((panel) => panel.id === panelId)) return;
      // Belegtheit (Regression C): explizit zugeordnete UND seiten-abgeleitete
      // Module zählen — ein Panel darf nie stillschweigend Module umsiedeln
      // („keine automatische Modulverteilung“). Ohne abgeleitete Module auf
      // diesem Panel bleibt die Zuordnung der übrigen Module stabil.
      const channels = panelChannels(normalizeBase(current.base));
      const occupied = current.modules.some((module) => {
        if (moduleDef(module.typeId).exterior) return false;
        if (module.panelId === panelId) return true;
        if (module.panelId !== undefined || !channels) return false;
        const derived = channels[module.side === 'right' ? channels.length - 1 : 0]!;
        return derived.id === panelId;
      });
      if (occupied) {
        get().toast(t('toast.panelContainsModules'), 'error');
        return;
      }
      get().setPar(() => ({
        ...current,
        base: removeLinearPanelFromBase(current.base, panelId),
        updatedAt: nowIso(),
      }));
    },

    resizePanel: (panelId, widthMm, heightMm) => {
      get().setPar((prev) => ({
        ...prev,
        base: resizeLinearPanelInBase(prev.base, panelId, widthMm, heightMm),
        updatedAt: nowIso(),
      }));
    },

    setBaseDim: (key, valueMm) => {
      get().setPar((prev) => {
        const next = { ...applyFix(prev, { kind: 'setBaseDim', key, toMm: valueMm }), updatedAt: nowIso() };
        // Produktformen: Innenleben folgt den neuen Maßen (Fachbreiten,
        // Schlaufenzahl, Kanalhöhe). Bauformen bleiben unverändert.
        return relayoutInterior(next, makeInstance);
      });
    },

    setBaseOption: (key, value) => {
      get().setPar((prev) => {
        const curOpts = prev.base.options ?? {};
        if (curOpts[key] === value) return prev;
        let base = normalizeBase({ ...prev.base, options: { ...curOpts, [key]: value } });
        // Optionen, die ein physisches Mindestmaß setzen (z. B. A3-Papier),
        // lassen die Fläche mitwachsen. Sonst landet der Nutzer in einem
        // Fehler, den er mit dieser Wahl unvermeidlich auslöst.
        const grow = minDimsFor(base);
        if (grow) {
          const spec = (k: 'widthMm' | 'heightMm' | 'spineWidthMm') => {
            const d = productFormDef(base.form)?.dims.find((x) => x.key === k);
            return d ? Math.min(d.max, grow[k] ?? 0) : grow[k];
          };
          base = normalizeBase({
            ...base,
            ...(grow.widthMm ? { widthMm: spec('widthMm') } : {}),
            ...(grow.heightMm ? { heightMm: spec('heightMm') } : {}),
            ...(grow.spineWidthMm ? { spineWidthMm: spec('spineWidthMm') } : {}),
          });
        }
        const next = { ...prev, updatedAt: nowIso(), base };
        // Produktform-Optionen ändern das Innenleben mit (z. B. „ohne
        // Polsterung“ → flacheres Tablet-Fach). Nur wenn die Vorlage noch
        // unverändert ist; Handarbeit bleibt Handarbeit.
        return relayoutInterior(next, makeInstance);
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
      // Flächenrelativ (Regression C): panelbasiert zählt die EIGENE Fläche.
      const channels = panelChannels(normalizeBase(p.base));
      const channelOfMod = (m: { readonly side: Side; readonly panelId?: string }) => {
        if (!channels) return null;
        if (m.panelId) {
          const hit = channels.find((ch) => ch.id === m.panelId);
          if (hit) return hit;
        }
        return channels[m.side === 'right' ? channels.length - 1 : 0]!;
      };

      let candidate = p;
      let candC = curC;
      for (const id of ids) {
        const inst = candidate.modules.find((m) => m.id === id);
        const pm = candC.modules.find((m) => m.instanceId === id);
        if (!inst || inst.locked || !pm || pm.exterior) continue;
        const ch = channelOfMod(pm);
        const origin = ch ? ch.xMm : pm.side === 'right' && rightOrigin < d.bookW - 0.5 ? rightOrigin : 0;
        const boundW = ch ? ch.widthMm : flapW;
        const boundH = ch ? ch.heightMm : flapH;
        const curX = Math.round(pm.rect.x - origin);
        const curY = Math.round(pm.rect.y);
        const nextX = Math.round(clamp(curX + dxMm, PRACTICE.edgeMarginMm, Math.max(PRACTICE.edgeMarginMm, boundW - PRACTICE.edgeMarginMm - pm.rect.w)));
        const nextY = Math.round(clamp(curY + dyMm, PRACTICE.edgeMarginMm, Math.max(PRACTICE.edgeMarginMm, boundH - PRACTICE.edgeMarginMm - pm.rect.h)));
        if (nextX === curX && nextY === curY) continue;
        candidate = moveModuleFree(
          candidate,
          id,
          { side: pm.side, ...(ch ? { panelId: ch.id } : {}), xMm: nextX, yMm: nextY },
          candC,
        );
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
      // Reihenfolge gilt je FLÄCHE (Regression C) — `side` allein ist bei drei
      // oder mehr Flächen nicht eindeutig.
      const channels = panelChannels(normalizeBase(p.base));
      const channelIdOf = (m: { readonly side: Side; readonly panelId?: string }): string =>
      moduleChannelKey(channels, m);
      const key = channels ? channelIdOf(inst) : inst.side;
      const same = p.modules.filter((m) =>
        m.rowId === inst.rowId && (channels ? channelIdOf(m) === key : m.side === inst.side),
      );
      const curIdx = same.findIndex((m) => m.id === id);
      const nextIdx = curIdx + delta;
      if (curIdx < 0 || nextIdx < 0 || nextIdx >= same.length) return false;
      const ev = get().relocate(id, {
        side: inst.side,
        rowId: inst.rowId,
        index: nextIdx,
        ...(channels ? { panelId: key } : {}),
      });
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
          if (!moduleDef(m.typeId).exterior) {
            // Panelbasiert (Regression C): „Seiten tauschen" vertauscht die
            // erste und letzte Fläche; mittlere Flächen behalten ihre Module —
            // ein Seitenwechsel derselben Fläche wäre ein No-op.
            const channels = panelChannels(normalizeBase(p.base));
            if (channels) {
              const cur = m.panelId ?? channels[m.side === 'right' ? channels.length - 1 : 0]!.id;
              const curIdx = channels.findIndex((ch) => ch.id === cur);
              const targetIdx = channels.length - 1 - curIdx;
              const target = channels[targetIdx]!;
              if (target.id === cur) return m;
              const targetSide: Side = targetIdx === channels.length - 1 ? 'right' : 'left';
              const next = { ...m, side: targetSide, panelId: target.id };
              delete next.xMm;
              delete next.yMm;
              return next;
            }
            return { ...m, side: nextSide };
          }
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
      // Panelbasiert ist `side` nur die Ableitung für erste/letzte Fläche —
      // die Ziel-Fläche muss explizit aufgelöst werden. Ohne das bliebe die
      // alte `panelId` stehen: das Modul säße weiter auf seiner Fläche, während
      // `side` das Gegenteil behauptet (stille Nicht-Änderung).
      const channels = panelChannels(normalizeBase(p.base));
      const targetChannel = channels ? channels[side === 'right' ? channels.length - 1 : 0] : undefined;
      const inTarget = (m: { readonly side: Side; readonly panelId?: string }): boolean =>
        targetChannel !== undefined
          ? moduleChannelKey(channels, m) === targetChannel.id
          : m.side === side;
      const movable = p.modules.filter(
        (m) => setIds.has(m.id) && !m.locked && (moduleDef(m.typeId).exterior || !inTarget(m)),
      );
      if (movable.length === 0) {
        if (p.modules.some((m) => setIds.has(m.id) && m.locked)) get().toast(t('place.lockedBlocked'), 'info');
        return;
      }
      const candidate: Project = {
        ...p,
        updatedAt: nowIso(),
        modules: p.modules.map((m) => {
          if (!setIds.has(m.id) || m.locked) return m;
          if (!moduleDef(m.typeId).exterior) {
            // Alte Flächen-Zuordnung ist ungültig, sobald die Seite wechselt.
            const { panelId: _oldPanel, ...rest } = m;
            void _oldPanel;
            return {
              ...rest,
              side,
              ...(targetChannel !== undefined ? { panelId: targetChannel.id } : {}),
            };
          }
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
        // Flächen-Ziel: gleiche Seite → eigene Fläche behalten; Seitenwechsel →
        // von `side` ableiten (alte panelId wäre die falsche Fläche).
        const channels = panelChannels(normalizeBase(p.base));
        const targetPanelId =
          inst.side === side
            ? inst.panelId
            : channels
              ? channels[side === 'right' ? channels.length - 1 : 0]!.id
              : undefined;
        const baseTarget: FreePlacementTarget = {
          side,
          xMm: inst.xMm,
          yMm: inst.yMm,
          ...(targetPanelId !== undefined ? { panelId: targetPanelId } : {}),
        };
        let evaluation = evaluateMoveFree(p, id, baseTarget, curC);
        let chosenTarget: FreePlacementTarget = baseTarget;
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
      get().setPar(
        (p) => {
          let cur = updateParams(p, id, key, resolved.params[key] ?? value);
          for (const adj of resolved.adjustments) {
            cur = updateParams(cur, id, adj.key, adj.to);
          }
          return cur;
        },
        // Ein Reglerzug/Stepper-Serie ist EINE Transaktion, kein History-Spam.
        { mergeKey: `param:${id}:${key}` },
      );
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
    setAutoPropsSuppressed: (v) => set({ session: { ...get().session, autoPropsSuppressed: v } }),
    setLibOpen: (v) => set({ session: { ...get().session, libOpen: v } }),
    setWarnOpen: (v) => set({ session: { ...get().session, warnOpen: v } }),
    setGuides: (g) => set({ session: { ...get().session, guides: g } }),

    /**
     * Undo stellt den VOLLEN Eintrag wieder her: Projekt UND Quittierungen.
     * Damit kann ein zurückgenommener Fix keine Warnung „nur in der UI“
     * ausblenden (#64) und eine Quittierung überlebt keine Zustandsänderung,
     * die sie nicht betrifft (#116).
     */
    undo: () => {
      const past = get().past;
      if (past.length === 0) return;
      const prev = past[past.length - 1]!;
      const fingerprint = projectFingerprint(prev.project);
      lastMerge = null;
      set({
        project: prev.project,
        past: past.slice(0, -1),
        future: [{ project: get().project, dismissed: get().session.dismissed }, ...get().future].slice(0, 60),
        construction: compute(prev.project),
        session: { ...pruneSessionIds(get().session, prev.project), dismissed: [...prev.dismissed] },
        saved: get().savedSnapshot !== null && get().savedSnapshot === fingerprint,
        dirty: fingerprint !== get().persistedBaseline,
        revision: get().revision + 1,
      });
      scheduleDraft(prev.project);
    },

    redo: () => {
      const future = get().future;
      if (future.length === 0) return;
      const next = future[0]!;
      const fingerprint = projectFingerprint(next.project);
      lastMerge = null;
      set({
        project: next.project,
        past: [...get().past, { project: get().project, dismissed: get().session.dismissed }].slice(-60),
        future: future.slice(1),
        construction: compute(next.project),
        session: { ...pruneSessionIds(get().session, next.project), dismissed: [...next.dismissed] },
        saved: get().savedSnapshot !== null && get().savedSnapshot === fingerprint,
        dirty: fingerprint !== get().persistedBaseline,
        revision: get().revision + 1,
      });
      scheduleDraft(next.project);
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
      const after = compute(step.project);
      if (after.projectHash === c0.projectHash) {
        get().toast(t('toast.fixNoEffect'), 'error');
        return;
      }
      // Teilweise wirksame Korrekturen dürfen als Projektänderung bestehen
      // bleiben (und sind vollständig undo-/redo-fähig), aber nie als Erfolg
      // erscheinen oder das ungelöste Finding quittieren.
      get().setPar(() => ({ ...step.project, updatedAt: nowIso() }));
      if (step.addedId) {
        set({ session: { ...pruneSessionIds(get().session, get().project), selection: [step.addedId], folded: false } });
      } else {
        set({ session: pruneSessionIds(get().session, get().project) });
      }
      // Nachvalidierung (#66/#70): Teilweise wirksame Änderungen bleiben
      // undo-/redo-fähig, werden aber ausdrücklich als ungelöst gemeldet und
      // das Finding bleibt sichtbar.
      if (fixTargetRemains(after.findings, f)) {
        get().toast(t('toast.fixRemains', { titel: t(`rule.${f.ruleId}.title`) }), 'error');
        return;
      }
      // Fehler sind nicht quittierbar (INV-09/#64): Ein Quittier-Schlüssel
      // würde nach einem späteren Undo das wiederkehrende Fehler-Finding
      // unsichtbar machen — genau der „nur in der UI weg“-Zustand aus #64.
      if (f.severity !== 'error') get().dismiss(dismissKey(f));
    },

    applyAllFixes: () => {
      const dismissed = get().session.dismissed;
      const seenKeys = new Set<string>();
      let applied = 0;
      let cur = get().project;
      for (let pass = 0; pass < 12; pass += 1) {
        const c = construct(cur);
        const fixable = c.findings
          .filter((f) => f.fix && !dismissed.includes(dismissKey(f)) && !seenKeys.has(dismissKey(f)))
          .sort((a, b) => (a.severity === 'error' ? 0 : 1) - (b.severity === 'error' ? 0 : 1));
        let chosen: { key: string; next: Project } | null = null;
        for (const f of fixable) {
          const step = applyFixStep(cur, f.fix!, c);
          if (step.blockedByLock || step.project === cur) continue;
          const nextC = construct(step.project);
          if (nextC.projectHash === c.projectHash || fixTargetRemains(nextC.findings, f)) continue;
          chosen = { key: dismissKey(f), next: step.project };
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

    /**
     * Speichern ist erst erfolgreich, wenn Bibliothek UND Current geschrieben
     * sind. Ein Limit der Bibliothek ist kein Erfolg und kein stiller Verlust
     * (#104); ein Quota-Fehler wird ehrlich gemeldet (#81).
     */
    save: () => {
      // Leerer Name wäre exportiert/zurückgeladen nicht valide — auf gültigen Namen setzen.
      const p = { ...get().project, name: get().project.name.trim() || t('proj.untitled'), updatedAt: nowIso() };
      const lib = saveToLibrary(p);
      const cur = saveCurrent(p);
      const fingerprint = projectFingerprint(p);
      if (!lib.ok || !cur.ok) {
        const reason = !lib.ok ? (lib.reason ?? 'unknown') : (cur.reason ?? 'unknown');
        set({
          project: p,
          construction: compute(p),
          saved: false,
          savedSnapshot: null,
          // Wenn Current geschrieben wurde, reproduziert ein Reload diesen
          // Stand: dirty bleibt dann false, obwohl „nicht gespeichert“ gilt.
          persistedBaseline: cur.ok ? fingerprint : get().persistedBaseline,
          dirty: cur.ok ? false : get().dirty,
          library: loadLibrary(),
          storage: { ...get().storage, lastWriteFailure: reason },
          revision: get().revision + 1,
        });
        get().toast(reason === 'limit' ? t('toast.libraryFull', { max: MAX_LIBRARY_PROJECTS }) : t('toast.saveFailed'), 'error');
        return;
      }
      dropScheduledDraft();
      clearDraft();
      set({
        project: p,
        construction: compute(p),
        saved: true,
        savedSnapshot: fingerprint,
        persistedBaseline: fingerprint,
        dirty: false,
        library: loadLibrary(),
        storage: { ...get().storage, lastWriteFailure: null },
        revision: get().revision + 1,
      });
      get().toast(t('toast.saved'), 'ok');
    },

    loadStored: (id, opts) => {
      const item = get().library.find((s) => s.id === id);
      if (!item) return;
      if (!opts?.force && isDirty()) {
        set({ pendingDiscard: { kind: 'loadStored', id } });
        return;
      }
      applyFreshProject(item.project, { keepView: true });
      get().toast(t('toast.projectLoaded'), 'ok');
    },

    /**
     * Löschen meldet Fehler ehrlich (#81). Wird das AKTIVE Projekt gelöscht,
     * ist der offene Stand danach eine ungespeicherte Kopie — „gelöscht“ und
     * gleichzeitig „gespeichert“ ist ausgeschlossen (#80): Current und Draft
     * werden entfernt, damit ein Reload das Projekt nicht wieder auferstehen
     * lässt.
     */
    removeStored: (id) => {
      const res = deleteFromLibrary(id);
      if (!res.ok) {
        set({ library: loadLibrary(), storage: { ...get().storage, lastWriteFailure: res.reason ?? 'unknown' } });
        get().toast(t('toast.deleteFailed'), 'error');
        return false;
      }
      const wasActive = id === get().project.id;
      if (wasActive) {
        clearCurrent();
        dropScheduledDraft();
        clearDraft();
      }
      set({
        library: loadLibrary(),
        ...(wasActive ? { saved: false, savedSnapshot: null, dirty: true } : {}),
      });
      get().toast(wasActive ? t('toast.deletedActive') : t('toast.deleted'), wasActive ? 'info' : 'ok');
      return true;
    },

    /**
     * Duplikat in die Bibliothek legen — ohne den Editor zu öffnen und ohne
     * den aktuellen Stand anzufassen. Rückgängig-sicher per Konstruktion:
     * es ersetzt nichts. Ein voller Speicher ist eine ehrliche Ablehnung.
     */
    duplicateStored: (id) => {
      const item = get().library.find((s) => s.id === id);
      if (!item) return false;
      const copy: Project = {
        ...item.project,
        id: newId('p'),
        name: `${item.project.name} (Kopie)`,
        updatedAt: nowIso(),
      };
      const res = saveToLibrary(copy);
      set({ library: loadLibrary(), storage: { ...get().storage, lastWriteFailure: res.ok ? null : (res.reason ?? 'unknown') } });
      if (!res.ok) {
        get().toast(res.reason === 'limit' ? t('toast.libraryFull', { max: MAX_LIBRARY_PROJECTS }) : t('toast.duplicateFailed'), 'error');
        return false;
      }
      get().toast(t('toast.duplicated'), 'ok');
      return true;
    },

    loadTemplate: (id, opts) => {
      if (!opts?.force && isDirty()) {
        set({ pendingDiscard: { kind: 'template', id } });
        return;
      }
      applyFreshProject(buildTemplate(id));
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
        // Die Dialogmaße werden vor der Normalisierung übernommen; danach
        // normalisiert relayoutInterior() auch abgeleitete Produktmaße.
        const fBase = preset.form ? { ...defaultDimsFor(preset.form), form: preset.form } : baseBlank.base;
        const presetSettings = {
          ...(preset.seamAllowanceMm !== undefined
            ? { seamAllowanceMm: clamp(Math.round(preset.seamAllowanceMm), LIMITS.seamAllowanceMm.min, LIMITS.seamAllowanceMm.max) }
            : {}),
          ...(preset.fabricWidthMm !== undefined
            ? { fabricWidthMm: clamp(Math.round(preset.fabricWidthMm), LIMITS.fabricWidthMm.min, LIMITS.fabricWidthMm.max) }
            : {}),
          ...(preset.pieceGapMm !== undefined
            ? { pieceGapMm: clamp(Math.round(preset.pieceGapMm), LIMITS.pieceGapMm.min, LIMITS.pieceGapMm.max) }
            : {}),
        };
        fresh = {
          ...baseBlank,
          base: normalizeBase({
            ...fBase,
            ...(preset.widthMm !== undefined ? { widthMm: mm(Math.round(preset.widthMm)) } : {}),
            ...(preset.heightMm !== undefined ? { heightMm: mm(Math.round(preset.heightMm)) } : {}),
            ...(preset.spineWidthMm !== undefined ? { spineWidthMm: mm(Math.round(preset.spineWidthMm)) } : {}),
            ...(preset.depthMm !== undefined ? { depthMm: mm(Math.round(preset.depthMm)) } : {}),
            ...(preset.cornerRadiusMm !== undefined ? { cornerRadiusMm: mm(Math.round(preset.cornerRadiusMm)) } : {}),
            ...(preset.hasLining !== undefined ? { hasLining: preset.hasLining } : {}),
            ...(preset.options !== undefined ? { options: preset.options } : {}),
          }),
          settings: { ...baseBlank.settings, ...presetSettings },
        };
        // Eine Produktform ist ein PRODUKT, kein leeres Blatt: sie bringt ihr
        // Innenleben mit. Ohne diesen Schritt startet jede aus der Bibliothek
        // gewählte Tasche mit null Fächern — die Form stimmt, der Inhalt fehlt.
        fresh = relayoutInterior(fresh, makeInstance, { force: true });
      }
      applyFreshProject(fresh);
    },

    /**
     * Atomarer Import (#67/#86):
     * Datei → JSON → Migration → Struktur → Feldverträge → vollständige
     * Konstruktion → Invarianten. Erst dann wird der Kandidat übernommen und
     * persistiert. Bei jeder Ablehnung bleiben Projekt, Historie, Bibliothek,
     * Current UND der Arbeitsstand bytegleich.
     */
    importProject: (raw, opts) => {
      const prepared = prepareProject(raw, { mode: 'strict' });
      if (!prepared.ok) {
        return { ok: false, message: formatIssues(prepared.issues) };
      }
      // Erst validieren — eine kaputte Datei verdient die Fehlermeldung,
      // nicht den Rückfrage-Dialog. Und sie darf nie eine Rückfrage öffnen,
      // die dann doch nichts übernimmt.
      if (!opts?.force && isDirty()) {
        set({ pendingDiscard: { kind: 'import', payload: raw } });
        return { ok: false, blocked: true };
      }
      applyFreshProject(prepared.project);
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
      const p = stored ?? buildTemplate(DEFAULT_TEMPLATE_ID);
      clearCurrent();
      dropScheduledDraft();
      clearDraft();
      applyFreshProject(p);
      get().toast(t('toast.reset'), 'info');
    },

    /** Recovery-Hinweis bestätigen: Arbeitsstand behalten, Hinweis ausblenden. */
    acknowledgeRecovery: () => set({ storage: { ...get().storage, recoveredDraft: false } }),

    /**
     * Defekten Current-Datensatz verwerfen. Die Rohdaten bleiben in der
     * Quarantäne erhalten (Export/Diagnose), der Editor arbeitet weiter.
     */
    discardBrokenCurrent: () => {
      clearCurrent();
      set({
        storage: { ...get().storage, current: 'empty', currentIssues: [], currentRaw: null },
      });
      get().toast(t('toast.storageReset'), 'info');
    },
  };
});

export type { Project };
