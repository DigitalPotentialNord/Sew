/**
 * Domänentypen. Kein React, keine Darstellung, keine Zeit, kein Zufall.
 * Quelle: docs/engineering/pattern-data-model.md, construction-rules.md.
 */
import type { Mm, Pt } from './geometry';
export type { Pt };

export type LocalizedKey = string;

// ─── Material ────────────────────────────────────────────────────────────────
export type MaterialKind =
  | 'fabric'
  | 'lining'
  | 'interfacing'
  | 'batting'
  | 'vinyl'
  /** Netzstoff (Fenster-Netz, M17) — fachlich eigene Materialart, KEINE Vinylfolie (#123). */
  | 'mesh'
  | 'elastic'
  | 'zipper'
  | 'button'
  | 'snap'
  | 'velcro'
  | 'webbing'
  | 'ring'
  | 'thread'
  /** Kontraststoff (z. B. Faltenstreifen/Klappe in zweiter Stoffqualität). */
  | 'contrast'
  | 'magnet'
  | 'buckle';

export type Certainty = 'exact' | 'estimated';

export interface MaterialRef {
  readonly kind: MaterialKind;
  readonly spec: string;
  readonly labelKey: LocalizedKey;
}

// ─── Schnittteile ────────────────────────────────────────────────────────────
/** Grundformen (Bauformen) des Mäppchens/Etuis — siehe `forms.ts`. */
export type BaseFormId =
  // ── Zwölf allgemeine Bauformen (Phase 3, unverändert) ──────────────────────
  | 'book'
  | 'rect-zip'
  | 'flat-pouch'
  | 'box-pouch'
  | 'round'
  | 'triangle'
  | 'fold-multi'
  | 'roll-up'
  | 'zip-around'
  | 'flap-snap'
  | 'cosmetic'
  | 'compartment'
  // ── Produktformen (Vorlagenbibliothek): jedes ist ein konkretes Produkt ────
  /** Reise-Kulturbeutel, hängend, mit Aufhängung in der Obernaht. */
  | 'toiletry-hang'
  /** Schmuckrolle mit Ring-, Ohrring- und Kettenzone, Bindeband. */
  | 'jewelry-roll'
  /** Make-up-Organizer mit Stellboden und Pinselfach. */
  | 'makeup-case'
  /** Tech-Organizer mit gepolsterter Mappe, Kabelschlaufen, Netzfach. */
  | 'tech-organizer'
  /** Boxy Pouch: weiter RV über die ganze Länge, Bodennaht. */
  | 'boxy-pouch'
  /** Herausnehmbarer Taschen-Einsatz mit Flaschenhaltern. */
  | 'bag-insert'
  /** Akkordeon-Organizer mit Fachblättern und Faltenband. */
  | 'accordion'
  /** Rollbare Werkzeug-/Nadelrolle mit Kanälen und Schlaufen. */
  | 'roll-organizer'
  /** Art Portfolio: RV-Mappe mit Stifthaltern und Papierfach. */
  | 'art-portfolio'
  /** Craft-Organizer für Häkeln/Stricken: Nadelkanäle, Schere, Zubehör. */
  | 'craft-case'
  /** Reise-Wallet: Passfach, Kartensteckfächer, RV-Sicherheitsfach. */
  | 'travel-wallet'
  /** Lunch-Organizer: Isolierlage, flacher Boden, Tragegriff. */
  | 'lunch-bag';

/**
 * Funktionale Rolle eines außen liegenden Verschluss-/Anbauteils (Snap-on).
 * Bestimmt, an welcher Art von Befestigungsstelle (`SnapAnchor.edge`) es
 * montiert werden darf — siehe `anchors.ts`.
 */
export type ClosureRole = 'strap' | 'snap' | 'magnet' | 'toggle' | 'button' | 'buckle' | 'tie' | 'handle' | 'zip-pull';

/** Kanten-/Montagezone eines Snap-on-Ankers in der Design-Ansicht. */
export type SnapEdge = 'fore-left' | 'fore-right' | 'top' | 'bottom' | 'wrap' | 'surface';

/**
 * Befestigungspunkt (Snap-on-Anker) auf der AUßENSEITE des Etuis.
 * `x/y` liegen im Design-Koordinatensystem (aufgeschlagenes Mäppchen),
 * `nx/ny` ist die nach außen zeigende Normale, `tx/ty` die Tangente entlang
 * der Kante. Die Darstellung eines montierten Teils liegt immer auf der
 * Außenseite der Kontur (in Richtung der Normalen) — nie auf der Innenfläche.
 */
export interface SnapAnchor {
  readonly id: string;
  readonly edge: SnapEdge;
  readonly x: number;
  readonly y: number;
  readonly nx: number;
  readonly ny: number;
  readonly tx: number;
  readonly ty: number;
  /** Verfügbare Länge entlang der Kante für Bauteile an diesem Anker (mm). */
  readonly zoneLengthMm: number;
  /** Welche Verschlussrollen hier befestigt werden dürfen. */
  readonly roles: readonly ClosureRole[];
  readonly labelKey: LocalizedKey;
  /** Lage entlang der Kante. */
  readonly position: 'center' | 'upper' | 'lower';
}

/** Kontur eines Schnittteils; ein gesetztes `poly` hat Vorrang vor `shape`. */
export type PieceShape = 'rect' | 'circle' | 'triangle' | 'flap-round' | 'flap-point' | 'd-shape';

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
  readonly role: 'panel' | 'module' | 'closure' | 'lining' | 'stabilizer' | 'construction';
  readonly moduleId?: string;
  readonly foldEdge?: 'top' | 'bottom' | 'left' | 'right' | 'none';
  /** Vertikale Falz-/Bundlinien in Zuschnitts-Koordinaten (x-Position in mm). */
  readonly spineLines?: readonly Mm[];
  /** Horizontale Falz-/Faltlinien in Zuschnitts-Koordinaten (y-Position in mm). */
  readonly crossLines?: readonly Mm[];
  /** Vertikale Reißverschluss-Kanten (Schnitt/Nahtlage) in Zuschnitts-Koordinaten. */
  readonly zipV?: readonly Mm[];
  /** Horizontale Reißverschluss-Kanten in Zuschnitts-Koordinaten. */
  readonly zipH?: readonly Mm[];
  /** Konturform (Standard Rechteck). `circle` nutzt `radiusMm` = halbe Breite. */
  readonly shape?: PieceShape;
  /** Eckradius der Außenkontur (mm) — für `circle` und frei gerundete Teile. */
  readonly radiusMm?: number;
  /**
   * Nähmaß-Kontur als geschlossenes Polygon in Zuschnitts-Koordinaten (mm).
   * Für nicht-rechteckige Teile (Dreieck, Klappe, D-Form): die Zuschnittkontur
   * ist die um die Nahtzugabe nach außen versetzte Fläche dieses Polygons.
   */
  readonly poly?: readonly { readonly x: number; readonly y: number }[];
  /** Äußere Zuschnittkontur in Zuschnitts-Koordinaten [0..w]×[0..h] (bei Polygon-/Kreis-/Aussparungsformen). */
  readonly cutPoly?: readonly { readonly x: number; readonly y: number }[];
  /** Auszuschneidende Eckquadrate (Bodenecken) in Zuschnitts-Koordinaten. */
  readonly cutouts?: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[];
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

/** Nutzer-steuerbare Grundmaße der Basis (siehe `forms.ts`, `DimSpec`). */
export type BaseDimKey = 'widthMm' | 'heightMm' | 'spineWidthMm' | 'depthMm' | 'cornerRadiusMm';

export type FixKind =
  /** `panelId`: bei panelbasierten Projekten wächst DIE Fläche (widthMm = Σ). */
  | { readonly kind: 'widenBase'; readonly toMm: number; readonly panelId?: string }
  | { readonly kind: 'growHeight'; readonly toMm: number }
  | { readonly kind: 'setParam'; readonly moduleId: string; readonly key: string; readonly value: number | string | boolean }
  | { readonly kind: 'removeModule'; readonly moduleId: string }
  | { readonly kind: 'addModule'; readonly typeId: string }
  | { readonly kind: 'setFabricWidth'; readonly toMm: number }
  | { readonly kind: 'setCornerRadius'; readonly toMm: number }
  | { readonly kind: 'setSpineWidth'; readonly toMm: number }
  | { readonly kind: 'setRotation'; readonly moduleId: string; readonly rotation: 0 | 90 | 180 | 270 }
  | { readonly kind: 'relocateModule'; readonly moduleId: string; readonly side: Side; readonly rowId: string; readonly index: number }
  | { readonly kind: 'moveModuleFree'; readonly moduleId: string; readonly side: Side; readonly xMm: number; readonly yMm: number }
  | { readonly kind: 'setAnchor'; readonly moduleId: string; readonly anchorId: string }
  | { readonly kind: 'setBaseDim'; readonly key: BaseDimKey; readonly toMm: number }
  | { readonly kind: 'setBaseForm'; readonly form: BaseFormId };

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
  | 'M21'
  | 'M22'
  | 'M23'
  | 'M24'
  | 'M25'
  | 'M26'
  | 'M27';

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
  /** Gerundeter Fachpitch für die Anzeige (nicht für Validierung). */
  readonly slotPitchMm?: number;
  /** Exakter, ungerundeter Fachpitch für Engineering-Prüfungen. */
  readonly slotPitchExactMm?: number;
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
  /**
   * #90: true, wenn das Modul quer steht (90°/270°). Dann sind `channelFreeMm`
   * und `rowHeightMm` bereits achsengetauscht; Regeln dürfen die rohen
   * `panelWidthMm`/`panelHeightMm` nicht mehr als Breite/Höhe des Moduls lesen.
   */
  readonly rotated?: boolean;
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
  /**
   * true = Bauteil sitzt AUßEN am Rand (Snap-on): es wird nicht in Zeilen der
   * Innenfläche gepackt, sondern an einem `SnapAnchor` montiert.
   */
  readonly exterior?: boolean;
  /** Funktionale Rolle eines Außen-Bauteils (welche Anker es aufnehmen). */
  readonly closureRole?: ClosureRole;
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
  /** Gesamtlänge aller Stücke, wenn Stückzahl und Länge beide relevant sind. */
  readonly totalLengthMm?: number;
}
