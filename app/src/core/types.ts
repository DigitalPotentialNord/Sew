/**
 * Domänentypen. Kein React, keine Darstellung, keine Zeit, kein Zufall.
 * Quelle: docs/engineering/pattern-data-model.md, construction-rules.md.
 */
import type { Mm } from './geometry';

export type LocalizedKey = string;

// ─── Material ────────────────────────────────────────────────────────────────
export type MaterialKind =
  | 'fabric'
  | 'lining'
  | 'interfacing'
  | 'batting'
  | 'vinyl'
  | 'elastic'
  | 'zipper'
  | 'button'
  | 'snap'
  | 'velcro'
  | 'webbing'
  | 'ring'
  | 'thread';

export type Certainty = 'exact' | 'estimated';

export interface MaterialRef {
  readonly kind: MaterialKind;
  readonly spec: string;
  readonly labelKey: LocalizedKey;
}

// ─── Schnittteile ────────────────────────────────────────────────────────────
export type GrainDirection = 'lengthwise' | 'crosswise' | 'bias' | 'none';

/**
 * 'cut'   = Zuschnittteil mit Fläche (wird getiled und gedruckt)
 * 'length'= Längenmaterial ohne Zuschnittfläche (Gummiband, RV, Band)
 *           → erscheint NUR in Materialliste und Anleitung (Architekturprüfung H-08)
 */
export type PieceKind = 'cut' | 'length';

export interface PieceSpec {
  readonly id: string;
  readonly nameKey: LocalizedKey;
  readonly kind: PieceKind;
  /** Zuschnittmaß MIT Nahtzugabe. */
  readonly w: Mm;
  readonly h: Mm;
  /** Nähmaß ohne Nahtzugabe (nur bei kind==='cut' sinnvoll). */
  readonly netW: Mm;
  readonly netH: Mm;
  /** Optionaler Versatz des Nähfelds innerhalb des Zuschnitts (für einseitige Säume/Bruchkanten). */
  readonly netX?: Mm;
  readonly netY?: Mm;
  readonly count: number;
  readonly material: MaterialKind;
  readonly grain: GrainDirection;
  readonly certainty: Certainty;
  readonly noteKey?: LocalizedKey;
  readonly role: 'panel' | 'module' | 'closure' | 'lining' | 'stabilizer';
  readonly moduleId?: string;
  readonly foldEdge?: 'top' | 'bottom' | 'left' | 'right' | 'none';
}

// ─── Nähoperationen ──────────────────────────────────────────────────────────
export type OperationKind =
  | 'fuse'
  | 'press'
  | 'mark'
  | 'cut'
  | 'baste'
  | 'stitch'
  | 'stitch-divider'
  | 'install-zip'
  | 'insert-strap'
  | 'attach-button'
  | 'attach-snap'
  | 'thread-elastic'
  | 'close-panel'
  | 'turn'
  | 'topstitch'
  | 'final-check';

export interface OpSpec {
  readonly kind: OperationKind;
  readonly moduleId?: string;
  readonly dependsOn: readonly string[];
  readonly titleKey: LocalizedKey;
  readonly values: Readonly<Record<string, number | string | undefined>>;
  /** Optional: Phase überschreiben (Default ist die Art-basierte Zuordnung in construction.ts). */
  readonly phase?: SewingOperation['phase'];
}

export interface SewingOperation extends OpSpec {
  readonly id: string;
  readonly phase: 'prepare' | 'cut' | 'sew-order' | 'assemble' | 'finish';
  readonly index: number;
}

// ─── Findings ────────────────────────────────────────────────────────────────
export type Severity = 'info' | 'warn' | 'error';

export type FindSubject =
  | { readonly kind: 'module'; readonly id: string }
  | { readonly kind: 'panel' }
  | { readonly kind: 'project' };

export type Side = 'left' | 'right';

export type FixKind =
  | { readonly kind: 'widenBase'; readonly toMm: number }
  | { readonly kind: 'growHeight'; readonly toMm: number }
  | { readonly kind: 'setParam'; readonly moduleId: string; readonly key: string; readonly value: number | string | boolean }
  | { readonly kind: 'removeModule'; readonly moduleId: string }
  | { readonly kind: 'addModule'; readonly typeId: string }
  | { readonly kind: 'setFabricWidth'; readonly toMm: number }
  | { readonly kind: 'setCornerRadius'; readonly toMm: number }
  | { readonly kind: 'setSpineWidth'; readonly toMm: number }
  | { readonly kind: 'setRotation'; readonly moduleId: string; readonly rotation: 0 | 90 | 180 | 270 }
  | { readonly kind: 'relocateModule'; readonly moduleId: string; readonly side: Side; readonly rowId: string; readonly index: number }
  | { readonly kind: 'moveModuleFree'; readonly moduleId: string; readonly side: Side; readonly xMm: number; readonly yMm: number };

/** Kanten-Nahtzugaben eines Moduls (mm) — ungedreht oder nach Rotation im Weltkoordinatensystem. */
export interface EdgeAllowances {
  readonly top: Mm;
  readonly right: Mm;
  readonly bottom: Mm;
  readonly left: Mm;
}

/** Sichtbare Industriestandard-Verstärkungsmarkierung in lokalen (ungedrehten) Modulkoordinaten (mm). */
export interface ReinforcementMark {
  readonly kind: 'bartack' | 'box-x';
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Industriestandard-Nähdaten je Modul (DIN ISO 4915 Sticharten · ISO 4916 Nahtklassen). */
export interface IndustrialSewingSpec {
  /** Stichart(en) nach DIN ISO 4915 / DIN 61400 (z. B. '301 + 304'). */
  readonly isoStitch: string;
  /** Nahtklasse(n) nach ISO 4916 (z. B. '2.04 · 6.03'). */
  readonly isoSeam: string;
  /** Empfohlene Stichlänge [min, max] in mm. */
  readonly stitchLengthMm: readonly [number, number];
  /** Kanten-/Absteppabstand in mm (z. B. 2 mm knappkantig). */
  readonly topstitchMm: number;
  readonly reinforcementKey: LocalizedKey;
  readonly threadKey: LocalizedKey;
  readonly needleFootKey: LocalizedKey;
  readonly edgeFinishKey: LocalizedKey;
  readonly methodKey: LocalizedKey;
  readonly qcKey: LocalizedKey;
  /** Modulspezifische Kanten-Nahtzugaben (mm) im ungedrehten Zustand. */
  edgeAllowances(p: Params, baseSeamMm: number): EdgeAllowances;
  /** Riegel- (ISO 304) & Box-X-Verstärkungsmarker im ungedrehten Modul (0..w, 0..h). */
  reinforcements(p: Params, w: number, h: number): readonly ReinforcementMark[];
}

export interface Finding {
  readonly ruleId: string;
  readonly severity: Severity;
  readonly subject: FindSubject;
  /** NUR Zahlen/Strings — nie lokalisierter Text (Architekturprüfung K-05). */
  readonly values: Readonly<Record<string, number | string>>;
  readonly fix?: FixKind;
  readonly dismissible: boolean;
}

// ─── Module ──────────────────────────────────────────────────────────────────
export type ModuleTypeId =
  | 'M01'
  | 'M02'
  | 'M03'
  | 'M04'
  | 'M05'
  | 'M06'
  | 'M07'
  | 'M08'
  | 'M09'
  | 'M10'
  | 'M11'
  | 'M12'
  | 'M13'
  | 'M14'
  | 'M15'
  | 'M16'
  | 'M17'
  | 'M18'
  | 'M19'
  | 'M20'
  | 'M21';

export type ModuleCategory = 'taschen' | 'faecher' | 'nadeln' | 'elastik' | 'verschluss' | 'schmuck' | 'werkzeug' | 'struktur';

/** Konstruktive Rolle eines Parameters im funktional-parametrischen Modulmodell. */
export type ParamRole =
  | 'free'
  | 'bounded'
  | 'fixed'
  | 'dependent'
  | 'capacity'
  | 'material'
  | 'stepped';

/** Funktionale Klasse eines Moduls (Verhalten, Geometrie, Zugang, Faltbarkeit). */
export type ModuleFunctionClass =
  | 'pocket'
  | 'holder'
  | 'jewelry'
  | 'closure'
  | 'flap'
  | 'insert';

/** Regeldefinition pro Parameter im parametrischen Modulmodell. */
export interface ParamRuleSpec {
  readonly key: string;
  readonly role: ParamRole;
  readonly functionalMin?: number;
  readonly functionalMax?: number;
  readonly reasonKey: LocalizedKey;
}

/** Geometrisch berechnete Kapazität einer Modulinstanz (Single Source of Truth). */
export interface ParametricCapacity {
  readonly current: number;
  readonly maxAtCurrentSize: number;
  readonly absoluteMax: number;
  readonly unitKey: LocalizedKey;
  readonly requiredWidthMm: number;
  readonly requiredHeightMm: number;
  readonly openingWidthMm?: number;
  readonly slotPitchMm?: number;
  readonly volumeCm3?: number;
  readonly stretchPct?: number;
  readonly fits: boolean;
}

/** Material- & Belastungsdaten einer Modulinstanz. */
export interface ParametricMaterial {
  readonly layerCount: number;
  readonly effectiveBulkMm: number;
  readonly requiresReinforcement: boolean;
  readonly hardwareSummaryKey: LocalizedKey;
}

/** Inter-Modul-Kompatibilitätsprofil einer Modulinstanz. */
export interface ParametricCompatibility {
  readonly foldCrossable: boolean;
  readonly accessClearanceTopMm: number;
  readonly detachable: boolean;
  readonly hasHardHardware: boolean;
}

/** Vollständige funktional-parametrische Auswertung einer Modulinstanz. */
export interface ParametricEvaluation {
  readonly typeId: ModuleTypeId;
  readonly functionClass: ModuleFunctionClass;
  readonly outerWidthMm: number;
  readonly outerHeightMm: number;
  readonly usableWidthMm: number;
  readonly usableHeightMm: number;
  readonly attachmentZoneXMm: number;
  readonly attachmentZoneYMm: number;
  readonly minFunctionalWidthMm: number;
  readonly maxFunctionalWidthMm: number;
  readonly minFunctionalHeightMm: number;
  readonly maxFunctionalHeightMm: number;
  readonly capacity: ParametricCapacity;
  readonly material: ParametricMaterial;
  readonly compatibility: ParametricCompatibility;
  readonly summaryKey: LocalizedKey;
  readonly summaryValues: Readonly<Record<string, number | string>>;
  readonly alternativeKey?: LocalizedKey;
  readonly alternativeValues?: Readonly<Record<string, number | string>>;
}

/** Beschreibung einer automatisch abgeleiteten Parameter-Nachführung im Konfigurator. */
export interface ParametricAdjustment {
  readonly key: string;
  readonly from: ParamValue;
  readonly to: ParamValue;
  readonly reasonKey: LocalizedKey;
}

/** Ergebnis einer funktional-parametrischen Parameteränderung. */
export interface ParametricChangeResult {
  readonly params: Params;
  readonly adjustments: readonly ParametricAdjustment[];
  readonly limitNoteKey?: LocalizedKey;
  readonly limitNoteValues?: Readonly<Record<string, number | string>>;
}

/** Wo ein Modul sitzt. */
export type Placement =
  /** In einer Zeile der Innenfläche (Standard). */
  | { readonly kind: 'row' }
  /** An einer Kante, überspannt die Panelnaht (Lasche, Knopfverschluss). */
  | { readonly kind: 'edge'; readonly edge: 'left' | 'right' | 'top' | 'bottom' };

export type FieldKind = 'length' | 'count' | 'enum' | 'bool';

export interface FieldSpec {
  readonly key: string;
  readonly labelKey: LocalizedKey;
  readonly kind: FieldKind;
  readonly role?: ParamRole;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly unitKey?: string;
  readonly options?: readonly { readonly value: string; readonly labelKey: LocalizedKey }[];
  /** true = nicht direkt editierbar (abgeleitet). */
  readonly derived?: boolean;
  readonly helpKey?: LocalizedKey;
  readonly groupKey?: LocalizedKey;
}

export type ParamValue = number | string | boolean;
export type Params = Readonly<Record<string, ParamValue>>;

export interface LayoutContext {
  readonly channelFreeMm: Mm;
  readonly panelWidthMm: Mm;
  readonly panelHeightMm: Mm;
  readonly rowHeightMm: Mm;
  readonly seamAllowanceMm: Mm;
  readonly fabricWidthMm: Mm;
  readonly spineWidthMm?: Mm;
}

/** Zeichenprimitive in LOKALEN Modulkoordinaten (0..w, 0..h), mm. */
export type Prim =
  | { readonly t: 'line'; readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number; readonly style: 'seam' | 'divide' | 'zip' | 'fold' | 'mark' | 'guide' }
  | { readonly t: 'rect'; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly style: 'pocket' | 'panel' | 'padding' | 'shadow' | 'hatch' }
  | { readonly t: 'circle'; readonly cx: number; readonly cy: number; readonly r: number; readonly style: 'ring' | 'button' | 'hole' | 'snap' }
  | { readonly t: 'text'; readonly x: number; readonly y: number; readonly text: string; readonly anchor?: 'start' | 'middle' | 'end' };

export interface ModuleDef {
  readonly id: ModuleTypeId;
  readonly nameKey: LocalizedKey;
  readonly category: ModuleCategory;
  readonly icon: string;
  readonly descriptionKey: LocalizedKey;
  readonly placement: Placement;
  readonly fields: readonly FieldSpec[];
  readonly defaults: Params;
  /** Optional: Höhe folgt aus Parameter (dann nicht per Griff skalierbar). */
  readonly derivedHeight?: boolean;
  /** Optional: Breite folgt aus Parameter. */
  readonly derivedWidth?: boolean;
  /**
   * Skalierung Griff-mm → Parameter-mm für die Höhenachse (z. B. M07:
   * Höhe = min(90, laenge/2) → heightScale 2, damit der Griff 1:1 greift).
   */
  readonly heightScale?: number;
  /** Analoge Skalierung für die Breitenachse. */
  readonly widthScale?: number;
  /** true = Fadenlaufkritisch (Drehung 90°/270° verstößt gegen V-G-11). */
  readonly grainSensitive?: boolean;
  /** Geschätzte gefaltete Auftragsdicke in mm (für Bund-Kapazitätsprüfung V-G-16). */
  bulkMm(p: Params): number;
  width(p: Params, ctx: LayoutContext): Mm;
  height(p: Params, ctx: LayoutContext): Mm;
  pieces(p: Params, ctx: LayoutContext, moduleId: string): readonly PieceSpec[];
  extraMaterials?(p: Params, ctx: LayoutContext): readonly ExtraMaterial[];
  operations(p: Params, ctx: LayoutContext, moduleId: string): readonly OpSpec[];
  validate(p: Params, ctx: LayoutContext, moduleId: string): readonly Finding[];
  draw(p: Params, w: number, h: number): readonly Prim[];
  /** Kurze Zusammenfassung für die Bibliothek/Statuszeile. */
  summary(p: Params): string;
  /** Suchbegriffe für die Bibliothek. */
  readonly tags: readonly string[];
}

export interface ExtraMaterial {
  readonly kind: MaterialKind;
  readonly spec: string;
  readonly labelKey: LocalizedKey;
  readonly amount: number;
  readonly unit: 'mm' | 'stk' | 'm2';
  readonly certainty: Certainty;
  readonly basisKey: LocalizedKey;
  readonly basisValues: Readonly<Record<string, number | string>>;
  readonly purchaseHintKey?: LocalizedKey;
}
