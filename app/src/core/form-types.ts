/**
 * Typen der Grund- und Produktformen.
 *
 * Eigene Datei, damit Produktformen (`product-forms.ts`) den Vertrag eines
 * `BaseFormDef` importieren können, ohne `forms.ts` zu importieren. Sonst
 * entstünde ein Zyklus forms ↔ product-forms, der bei ES-Modulen je nach
 * Ladereihenfolge zu `undefined`-Werten führt.
 *
 * Reine Typen — keine Laufzeitabhängigkeiten außer Typen.
 */
import type { ProjectBase } from './construction';
import type {
  BaseDimKey,
  BaseFormId,
  ClosureRole,
  ExtraMaterial,
  Finding,
  LocalizedKey,
  OpSpec,
  PieceSpec,
  SnapAnchor,
} from './types';

// ─── Typen ───────────────────────────────────────────────────────────────────

/** Nutzer-steuerbares Maß einer Grundform. */
export interface DimSpec {
  readonly key: BaseDimKey;
  readonly labelKey: LocalizedKey;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** Abgeleitet aus anderen Maßen — wird angezeigt, aber nicht editierbar. */
  readonly derived?: boolean;
  readonly helpKey?: LocalizedKey;
}

export type OptionValue = string | number | boolean;

export interface OptionSpec {
  readonly key: string;
  readonly labelKey: LocalizedKey;
  readonly kind: 'enum' | 'count' | 'bool';
  readonly default: OptionValue;
  readonly options?: readonly { readonly value: string; labelKey: LocalizedKey }[];
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly helpKey?: LocalizedKey;
}

export type Options = Readonly<Record<string, OptionValue>>;

/** Wo der Reißverschluss der Grundform läuft (für Canvas/Preview). */
export type ZipEdge = 'fore' | 'top' | 'spine-left' | 'perimeter' | 'none';

export type Silhouette = 'book' | 'flat' | 'box' | 'cylinder' | 'prism' | 'roll' | 'envelope';

export interface DesignCap {
  readonly shape: 'circle' | 'triangle';
  readonly w: number;
  readonly h: number;
  readonly count: number;
  readonly labelKey: LocalizedKey;
}

export interface DesignView {
  readonly form: BaseFormId;
  readonly faceW: number;
  readonly faceH: number;
  readonly spineW: number;
  readonly bookW: number;
  readonly bookH: number;
  readonly rightOrigin: number;
  /** Fertigmaß geschlossen: Länge × Höhe × Tiefe (Tiefe 0 = flach). */
  readonly closedW: number;
  readonly closedH: number;
  readonly closedD: number;
  readonly faceLeftKey: LocalizedKey;
  readonly faceRightKey: LocalizedKey;
  readonly spineKey: LocalizedKey;
  readonly zipEdges: readonly ZipEdge[];
  /** Zusätzliche Deckel (Kreis/Dreieck) als Konstruktionselemente der Zeichnung. */
  readonly caps: readonly DesignCap[];
  readonly silhouette: Silhouette;
  /** Gegen welches Maß das Innen-Volumen geprüft wird (V-G-16). */
  readonly bulkAgainst: 'spine' | 'depth' | 'none';
}

/** Zuschnittteil einer Grundform inkl. Zuordnung zu den Design-Flächen. */
export interface FormPiece {
  readonly spec: PieceSpec;
  readonly faces: 'left' | 'right' | 'both' | 'none';
  /** Design-(x|y) → Zuschnitts-(x|y) inkl. Nahtzugaben-Versatz. */
  readonly toPiece?: (x: number, y: number) => { x: number; y: number };
}

export interface FormContext {
  readonly nz: number;
  readonly hasLining: boolean;
  readonly kontrast: boolean;
  readonly options: Options;
}

/**
 * Produktkategorie der Bibliothek — treibt die Filter auf der Landingpage und
 * die Gruppierung im Formwähler. Nur Produktformen tragen eine Kategorie; die
 * allgemeinen Bauformen sind Werkstatt-Material und stehen unter „Bauformen“.
 *
 * `alltag` = Everyday, `aufbewahrung` = Storage, `hobby` = Hobby.
 */
export type ProductCategory = 'reise' | 'beauty' | 'alltag' | 'aufbewahrung' | 'hobby';

export interface BaseFormDef {
  readonly id: BaseFormId;
  readonly nameKey: LocalizedKey;
  readonly descKey: LocalizedKey;
  readonly icon: string;
  /**
   * `'generic'` = allgemeine Bauform (Buch, Zylinder …), `'product'` = konkretes
   * Produkt mit eigener Vorlage (Kulturbeutel, Wallet …). Die Landingpage trennt
   * beide Gruppen; das Modell bleibt für beide identisch.
   */
  readonly hookKind?: 'generic' | 'product';
  /**
   * Hat die Form ihren Verschluss **konstruktiv gebaut** (RV in der Obernaht,
   * umlaufender RV, Bindeband, Steckschloss in der Klappe)?
   *
   * `true` heißt: die Form braucht kein zusätzliches Verschluss-Modul. Das
   * betrifft die Warnung V-G-10 („kein Verschluss vorhanden“) und die
   * 10-Punkte-Prüfliste. Bauformen lassen das Feld weg und verhalten sich
   * wie bisher; Produktformen mit RV/Flap/Tie setzen es.
   */
  readonly builtInClosure?: boolean;
  /**
   * Das Produkt ist **offen konzipiert** (Taschen-Einsatz, Stifte-Mappe).
   * `true` unterdrückt die Warnung V-G-10 („kein Verschluss“) mit Begründung,
   * statt einen Verschluss zu erfinden, den das Produkt nicht hat.
   */
  readonly openByDesign?: boolean;
  /**
   * Der Verschluss wird über ein **Snap-on-Außenmodul** gewählt (z. B. Band an
   * der Außenkante). Dann bleibt V-G-10 stehen, weil die Vorlage selbst noch
   * keinen Verschluss hat — das ist ehrlich und der Fix ist ein echter Klick.
   */
  readonly closureByModule?: boolean;
  /** Kategorie der Produktbibliothek. Nur bei `hookKind === 'product'` gesetzt. */
  readonly category?: ProductCategory;
  /**
   * Kurzmerkmale, die auf der Karte erscheinen („3 RV-Fächer“, „Passfach“).
   * Sie beschreiben die Konstruktion, keine Werbeversprechen: jeder Punkt
   * entspricht einer echten Option oder einem echten Zuschnittteil.
   */
  readonly featureKeys?: readonly LocalizedKey[];
  readonly dims: readonly DimSpec[];
  readonly options: readonly OptionSpec[];
  /** Abgeleitete Maße nachführen (z. B. Rundung: Breite = π·D/2). */
  readonly derive: (base: ProjectBase) => ProjectBase;
  readonly design: (base: ProjectBase) => DesignView;
  readonly pieces: (base: ProjectBase, ctx: FormContext) => readonly FormPiece[];
  readonly extraMaterials: (base: ProjectBase, ctx: FormContext) => readonly ExtraMaterial[];
  readonly operations: (base: ProjectBase, ctx: FormContext) => readonly OpSpec[];
  /** Titel der gemeinsamen Schließ-Naht (je Bauart unterschiedlich). */
  readonly closeOp: { readonly titleKey: LocalizedKey; readonly values: Readonly<Record<string, number | string>> };
  readonly validate: (base: ProjectBase, d: DesignView) => readonly Finding[];
  readonly anchors: (d: DesignView) => readonly SnapAnchor[];
  /** Verschlussrollen, die diese Form aufnimmt (Vereinigung der Anker-Rollen). */
  readonly closureRoles: readonly ClosureRole[];
}

