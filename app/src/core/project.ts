import { version as appVersion } from '../../package.json';
/**
 * Projektverwaltung: Schema, Validierung (Zod), Speicherung, Vorlagen.
 * Gespeichert wird nur ABSICHT — nie ein Berechnungsergebnis.
 */
import { z } from 'zod';
import { anchorsFor, defaultDimsFor, designView, FORM_IDS, formDef, formSupportsPanels, moduleChannelKey, normalizeBase, panelChannels } from './forms';
import { buildInterior, interiorLayout } from './product-interior';
import { hashString } from './geometry';
import { checkConstructionInvariants } from './invariants';
import { moduleDef } from './modules';
import { LIMITS, PRACTICE } from './practice';
import { resolveProjectPanels } from './panels';
import { relocateInModules } from './fixes';
import { minimumRingSizeFor } from './parametric';
import {
  construct,
  SCHEMA_VERSION,
  resolveModuleAnchor,
  type Construction,
  type Instance,
  type Project,
  type ProjectBase,
  type RowSpec,
} from './construction';
import type { BaseFormId, ModuleTypeId, Params, Side } from './types';

// ─── Zod ─────────────────────────────────────────────────────────────────────
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const paramsSchema = z
  .record(z.string(), z.union([z.number().finite(), z.string().max(120), z.boolean()]))
  .refine((obj) => Object.keys(obj).every((k) => !FORBIDDEN_KEYS.has(k)), {
    message: 'Ungültiger Parameter-Schlüssel.',
  }); // zod v4: Schlüsselschema explizit

export const instanceSchema = z.object({
  id: z.string().min(1),
  typeId: z.string().min(2),
  rowId: z.string().min(1),
  params: paramsSchema,
  rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
  locked: z.boolean(),
  // v3: Innenfläche. Fehlt das Feld (altes Projekt), setzt die Migration 'left'.
  side: z.union([z.literal('left'), z.literal('right')]).default('left'),
  // Optionale freie 2D-Position (mm, lokal zur eigenen Innenfläche). Fehlt sie,
  // greift die automatische Zeilenplatzierung (100 % abwärtskompatibel zu v3).
  panelId: z.string().min(1).max(80).optional(),
  xMm: z.number().finite().min(-500).max(2000).optional(),
  yMm: z.number().finite().min(-500).max(2000).optional(),
  anchorId: z.string().min(1).max(80).optional(),
});

export const panelSpecSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(80),
  widthMm: z.number().int().min(80).max(450),
  heightMm: z.number().int().min(100).max(450),
});

export const projectSchema = z.object({
  schemaVersion: z.number().int(),
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  createdAt: z.string(),
  updatedAt: z.string(),
  base: z.object({
    form: z.enum(FORM_IDS as unknown as [string, ...string[]]),
    // Panelbasiert: `widthMm`/`heightMm` sind die SUMME bzw. max. Höhe der
    // Panels (bis 5 × 450 mm). Die formabhängigen Einzelmaß-Grenzen greifen
    // nur ohne Panels und werden unten geprüft.
    widthMm: z.number().int().min(0).max(Math.max(LIMITS.baseWidthMm.max, 5 * 450)),
    heightMm: z.number().int().min(40).max(Math.max(LIMITS.baseHeightMm.max, 5 * 450)),
    spineWidthMm: z.number().int().min(0).max(LIMITS.schemaSpineWidthMm.max),
    cornerRadiusMm: z.number().int().min(0).max(LIMITS.cornerRadiusMm.max),
    hasLining: z.boolean(),
    depthMm: z.number().int().min(20).max(260).optional(),
    options: paramsSchema.optional(),
    constructionMode: z.union([z.literal('roll'), z.literal('fold')]).optional(),
    panels: z.array(panelSpecSchema).min(1).max(5).optional(),
  }),
  rows: z.array(z.object({ id: z.string(), name: z.string() })).min(1).max(8),
  modules: z.array(instanceSchema),
  settings: z.object({
    seamAllowanceMm: z.number().int().min(4).max(20),
    fabricWidthMm: z.number().int().min(LIMITS.fabricWidthMm.min).max(LIMITS.fabricWidthMm.max),
    unit: z.union([z.literal('mm'), z.literal('cm')]),
    pieceGapMm: z.number().int().min(LIMITS.pieceGapMm.min).max(LIMITS.pieceGapMm.max).optional(),
  }),
});

export type ProjectFile = {
  readonly format: 'organizer-studio/project';
  readonly schemaVersion: number;
  readonly exportedAt: string;
  readonly appVersion: string;
  readonly project: Project;
};

export interface ValidationIssue {
  readonly path: string;
  readonly message: string;
}

function findForbiddenKey(val: unknown): string | null {
  if (typeof val !== 'object' || val === null) return null;
  if (Array.isArray(val)) {
    for (const item of val) {
      const hit = findForbiddenKey(item);
      if (hit) return hit;
    }
    return null;
  }
  for (const k of Object.getOwnPropertyNames(val)) {
    if (FORBIDDEN_KEYS.has(k)) return k;
    const hit = findForbiddenKey((val as Record<string, unknown>)[k]);
    if (hit) return hit;
  }
  return null;
}

/**
 * Ein „Hinweis“ ist eine akzeptierte, aber auffällige Abweichung (z. B. ein
 * Längenmaß außerhalb der im Formular erlaubten Spanne). Hinweise blockieren
 * NIE — sie werden angezeigt, damit der Nutzer entscheiden kann. `issues`
 * blockieren dagegen. Der Unterschied ist bewusst: eigene Bestandsdaten dürfen
 * durch eine verschärfte Feldgrenze nicht unlesbar werden (#86/§4), ein
 * fremder Import darf aber keine Zustände erzeugen, die das Formular nie
 * hervorbringt (#67).
 */
export interface ValidationNote {
  readonly path: string;
  readonly message: string;
}

export type ValidationMode = 'strict' | 'tolerant';

export interface ValidateOptions {
  /**
   * `strict` (Import): Feldgrenzen (`min`/`max`) sind Fehler.
   * `tolerant` (eigener Speicher): Feldgrenzen sind Hinweise, damit ältere
   * Bestände nach einer Grenzänderung weiterhin ladbar bleiben.
   */
  readonly mode?: ValidationMode;
}

export interface ValidatedProject {
  readonly ok: true;
  readonly project: Project;
  readonly notes: readonly ValidationNote[];
}

export type ValidateResult = ValidatedProject | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

/**
 * Fachliche Validierung eines (bereits migrierten) Projekts.
 *
 * Vertrag der Module-Parameter — bewusst getrennt nach „blockiert“ und „Hinweis“:
 * - Struktur/Typ (Zahl/String/Bool), Ganzzahligkeit, `kind === 'count'` ≥ 1,
 *   Enum-Zugehörigkeit, endliche Werte: **Fehler** (beide Modi).
 * - `min`/`max` eines Feldes: im Import Fehler, beim Laden Hinweis.
 * - `step` ist eine **Bedieninkrement-Vorgabe** (Slider/+-Schritte), kein
 *   Datenvertrag: die mitgelieferten Vorlagen enthalten z. B. `M16.laenge=176`
 *   bei `step: 5`. Ein physikalisch gültiges Maß darf daran nicht scheitern;
 *   ein nicht schritttreuer Wert erzeugt lediglich einen Hinweis.
 */
export function validateProject(input: unknown, opts?: ValidateOptions): ValidateResult {
  const strict = (opts?.mode ?? 'tolerant') === 'strict';
  const forbidden = findForbiddenKey(input);
  if (forbidden) {
    return { ok: false, issues: [{ path: forbidden, message: `Ungültiger Schlüssel: ${forbidden}.` }] };
  }
  const parsed = projectSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    };
  }
  const p = parsed.data as unknown as Project;
  const issues: ValidationIssue[] = [];
  const notes: ValidationNote[] = [];
  if (p.schemaVersion < 1 || p.schemaVersion > SCHEMA_VERSION) {
    issues.push({
      path: 'schemaVersion',
      message: `Schema-Version ${p.schemaVersion} wird nicht unterstützt (erwartet ≤ ${SCHEMA_VERSION}).`,
    });
  }
  // Formspezifische Maßgrenzen (I4): jede Grundform hält ihre eigenen Min/Max-Grenzen.
  // Panelbasierte Projekte: `widthMm`/`heightMm` sind die Panel-Summe bzw. max.
  // Panelhöhe — die Einzelmaß-Grenzen der Form gelten dann NICHT für diese beiden
  // (sonst scheitert ein 260+260-mm-Etui an der 300-mm-Rollgrenze). Stattdessen
  // wird die Konsistenz widthMm = Σ panels, heightMm = max panels geprüft.
  // Andere Basismaße (Eckenradius, Bund, Tiefe) bleiben formabhängig geprüft.
  const fDef = formDef(p.base.form);
  const explicitPanels = p.base.panels;
  const panelBased = explicitPanels !== undefined && explicitPanels.length > 0;
  // Eine Flächenliste gibt es nur bei Formen mit linearer Flächen-Kette
  // (`formSupportsPanels`). Bei allen anderen Formen wäre `widthMm` doppelt
  // interpretiert (halbe Fläche UND Flächensumme) — das Projekt ist dann
  // widersprüchlich und wird beim Import/ Laden abgelehnt, statt still falsch
  // konstruiert zu werden.
  if (panelBased && !formSupportsPanels(p.base.form)) {
    issues.push({
      path: 'base.panels',
      message: `Grundform „${p.base.form}“ kennt keine Flächen-Konstruktion (nur Buch- und Roll-Etui).`,
    });
  }
  for (const spec of fDef.dims) {
    if (spec.derived) continue;
    if (panelBased && (spec.key === 'widthMm' || spec.key === 'heightMm')) continue;
    const val = p.base[spec.key];
    if (val === undefined) continue;
    if (val < spec.min || val > spec.max) {
      issues.push({
        path: `base.${spec.key}`,
        message: `Basis-Maß ${spec.key} (${val} mm) liegt außerhalb [${spec.min}, ${spec.max}] mm.`,
      });
    }
  }
  if (panelBased && explicitPanels) {
    const sumW = explicitPanels.reduce((a, x) => a + x.widthMm, 0);
    const maxH = Math.max(...explicitPanels.map((x) => x.heightMm));
    if (p.base.widthMm !== sumW) {
      issues.push({
        path: 'base.widthMm',
        message: `Breite (${p.base.widthMm} mm) entspricht nicht der Flächensumme (${sumW} mm).`,
      });
    }
    if (p.base.heightMm !== maxH) {
      issues.push({
        path: 'base.heightMm',
        message: `Höhe (${p.base.heightMm} mm) entspricht nicht der max. Flächenhöhe (${maxH} mm).`,
      });
    }
    // Konstruktionsart muss zur Flächenzahl passen (1 = roll, ≥2 = fold).
    const expectedMode = explicitPanels.length === 1 ? 'roll' : 'fold';
    if (p.base.constructionMode !== undefined && p.base.constructionMode !== expectedMode) {
      issues.push({
        path: 'base.constructionMode',
        message: `Konstruktionsart „${p.base.constructionMode}“ passt nicht zu ${explicitPanels.length} Fläche/n (erwartet „${expectedMode}“).`,
      });
    }
  }
  // Referenzintegrität (Invarianten I1–I3) und plausible Parameterwerte
  const ids = new Set(p.modules.map((m) => m.id));
  if (ids.size !== p.modules.length) issues.push({ path: 'modules', message: 'Modul-IDs sind nicht eindeutig.' });
  const rowIds = new Set(p.rows.map((r) => r.id));
  if (rowIds.size !== p.rows.length) issues.push({ path: 'rows', message: 'Zeilen-IDs sind nicht eindeutig.' });
  const panels = resolveProjectPanels(p.base);
  const panelIds = new Set(panels.map((panel) => panel.id));
  if (panelIds.size !== panels.length) issues.push({ path: 'base.panels', message: 'Flächen-IDs sind nicht eindeutig.' });
  for (const m of p.modules) {
    if (m.panelId !== undefined && !panelIds.has(m.panelId)) {
      issues.push({ path: `modules.${m.id}.panelId`, message: 'Zugeordnete Fläche existiert nicht.' });
    }
    if (!rowIds.has(m.rowId)) issues.push({ path: `modules.${m.id}.rowId`, message: 'Zeile existiert nicht.' });
    if (!isValidModuleTypeId(m.typeId)) {
      issues.push({ path: `modules.${m.id}.typeId`, message: `Unbekannter Modultyp ${m.typeId}.` });
      continue;
    }
    const def = moduleDef(m.typeId);
    for (const [k, v] of Object.entries(m.params)) {
      const path = `modules.${m.id}.params.${k}`;
      const f = def.fields.find((x) => x.key === k);
      // Unbekannte Schlüssel bleiben erhalten (Vorwärtskompatibilität: ein
      // neueres Exportformat darf beim Zurück-Import nichts verlieren). Sie
      // werden nicht in die Konstruktion aufgenommen und ändern keinen Hash-
      // Bestandteil, der nicht ohnehin im Projekt steht.
      if (!f) continue;
      if (f.kind === 'bool') {
        if (typeof v !== 'boolean') issues.push({ path, message: `Falscher Typ für ${k} (Wahrheitswert erwartet).` });
        continue;
      }
      if (f.kind === 'enum') {
        if (typeof v !== 'string') {
          issues.push({ path, message: `Falscher Typ für ${k} (Auswahl erwartet).` });
        } else if (f.options && !f.options.some((o) => o.value === v)) {
          issues.push({ path, message: `Unbekannte Option „${v}“ für ${k}.` });
        }
        continue;
      }
      // length | count — beide sind ganzzahlige mm- bzw. Stückwerte.
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        issues.push({ path, message: `Zahl erwartet für ${k}.` });
        continue;
      }
      if (!Number.isInteger(v)) {
        issues.push({ path, message: `Wert ${k} = ${v} muss ganzzahlig sein.` });
        continue;
      }
      // Negative Maße/Stückzahlen sind unabhängig von Feldgrenzen unmöglich.
      if (v < 0 || v > 5000) {
        issues.push({ path, message: `Wert außerhalb zulässiger Grenzen: ${v}.` });
        continue;
      }
      const min = f.min ?? 0;
      const max = f.max ?? 5000;
      if (v < min || v > max) {
        const message = `Wert ${k} = ${v} liegt außerhalb [${min}, ${max}].`;
        if (strict) issues.push({ path, message: `${message} Zulässig sind nur Werte, die das Formular erzeugen kann.` });
        else notes.push({ path, message });
      }
      if (f.kind === 'count' && v < 1) {
        issues.push({ path, message: `Anzahl ${k} muss ≥ 1 sein.` });
      }
      // `step` ist ein Bedieninkrement (Slider/Stepper), kein Datenvertrag —
      // siehe Funktionskommentar. Auffällige Abweichungen werden berichtet.
      if (f.step !== undefined && f.step > 1 && (v - min) % f.step !== 0) {
        notes.push({ path, message: `Wert ${k} = ${v} ist kein Vielfaches der Schrittweite ${f.step}.` });
      }
    }
  }
  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, project: p, notes };
}

/** Konstruiert ohne zu werfen — ein kaputter Datensatz darf nie die App töten. */
export function tryConstruct(p: Project): { readonly ok: true; readonly construction: Construction } | { readonly ok: false; readonly error: string } {
  try {
    return { ok: true, construction: construct(p) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Der EINE Import-/Ladeweg mit Datenvertrag (Reihenfolge ist bindend):
 * einlesen → migrieren → Struktur prüfen → Feldverträge prüfen →
 * Konstruktion vollständig aufbauen → Invarianten prüfen.
 * Erst wenn all das gelingt, darf der Aufrufer den Zustand übernehmen und
 * persistieren (#67, #86).
 */
export interface PrepareOptions extends ValidateOptions {
  /**
   * Zusätzlich alle Konstruktions-Invarianten prüfen. Nur der Import braucht
   * das (`true`); beim Laden wäre es doppelte Arbeit für jedes Projekt.
   */
  readonly checkInvariants?: boolean;
}

export function prepareProject(
  raw: unknown,
  opts?: PrepareOptions,
): ValidatedProject | { readonly ok: false; readonly issues: readonly ValidationIssue[] } {
  const forbidden = findForbiddenKey(raw);
  if (forbidden) {
    return { ok: false, issues: [{ path: forbidden, message: `Ungültiger Schlüssel: ${forbidden}.` }] };
  }
  const migrated = migrate(raw);
  const checked = validateProject(migrated, opts);
  if (!checked.ok) return checked;
  const built = tryConstruct(checked.project);
  if (!built.ok) {
    return { ok: false, issues: [{ path: 'construction', message: `Konstruktion nicht möglich: ${built.error}` }] };
  }
  if (opts?.checkInvariants !== true) return { ok: true, project: checked.project, notes: checked.notes };
  const violations = checkConstructionInvariants(checked.project, built.construction);
  if (violations.length > 0) {
    return {
      ok: false,
      issues: violations.map((v) => ({ path: v.code, message: v.message })),
    };
  }
  return { ok: true, project: checked.project, notes: checked.notes };
}

/**
 * Inhalts-Fingerabdruck eines Projekts — die Identität eines „gespeicherten
 * Stands“ (#118/#76). Bewusst OHNE Zeitstempel (`updatedAt`/`createdAt`):
 * Speichern stempelt die Uhr und darf den Stand nicht wieder dirty machen.
 * Schlüssel der Parameter werden sortiert, damit die Reihenfolge im JSON keine
 * Rolle spielt.
 */
export function canonicalProjectJson(p: Project): string {
  const options = p.base.options;
  return JSON.stringify({
    schemaVersion: p.schemaVersion,
    id: p.id,
    name: p.name,
    base: {
      form: p.base.form,
      widthMm: p.base.widthMm,
      heightMm: p.base.heightMm,
      spineWidthMm: p.base.spineWidthMm,
      cornerRadiusMm: p.base.cornerRadiusMm,
      hasLining: p.base.hasLining,
      ...(p.base.depthMm !== undefined ? { depthMm: p.base.depthMm } : {}),
      ...(p.base.constructionMode !== undefined ? { constructionMode: p.base.constructionMode } : {}),
      ...(p.base.panels !== undefined ? { panels: p.base.panels.map((pn) => ({ id: pn.id, name: pn.name, widthMm: pn.widthMm, heightMm: pn.heightMm })) } : {}),
      ...(options !== undefined
        ? { options: Object.fromEntries(Object.keys(options).sort().map((k) => [k, options[k]!])) }
        : {}),
    },
    rows: p.rows.map((r) => ({ id: r.id, name: r.name })),
    modules: p.modules.map((m) => ({
      id: m.id,
      typeId: m.typeId,
      rowId: m.rowId,
      params: Object.keys(m.params).sort().map((k) => [k, m.params[k]]),
      rotation: m.rotation,
      locked: m.locked,
      side: m.side,
      ...(m.panelId !== undefined ? { panelId: m.panelId } : {}),
      ...(m.xMm !== undefined ? { xMm: m.xMm } : {}),
      ...(m.yMm !== undefined ? { yMm: m.yMm } : {}),
      ...(m.anchorId !== undefined ? { anchorId: m.anchorId } : {}),
    })),
    settings: {
      seamAllowanceMm: p.settings.seamAllowanceMm,
      fabricWidthMm: p.settings.fabricWidthMm,
      unit: p.settings.unit,
      ...(p.settings.pieceGapMm !== undefined ? { pieceGapMm: p.settings.pieceGapMm } : {}),
    },
  });
}

export function projectFingerprint(p: Project): string {
  return hashString(canonicalProjectJson(p));
}

const moduleTypes: Record<string, true> = {
  M01: true, M02: true, M03: true, M04: true, M05: true, M06: true, M07: true, M08: true,
  M09: true, M10: true, M11: true, M12: true, M13: true, M14: true, M15: true, M16: true,
  M17: true, M18: true, M19: true, M20: true, M21: true,
  M22: true, M23: true, M24: true, M25: true, M26: true, M27: true,
};

export function isValidModuleTypeId(id: string): id is ModuleTypeId {
  return Object.prototype.hasOwnProperty.call(moduleTypes, id);
}

export function migrate(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw;
  const file = raw as Record<string, unknown>;
  const innerRaw = file.project !== undefined ? file.project : raw;
  if (typeof innerRaw !== 'object' || innerRaw === null || Array.isArray(innerRaw)) return raw;
  const inner = innerRaw as Record<string, unknown>;
  const version = typeof inner.schemaVersion === 'number' && Number.isInteger(inner.schemaVersion) ? inner.schemaVersion : 1;
  let p = { ...inner };
  if (version < 2) {
    // v1 → v2: `rows` kam hinzu; Module ohne rowId landen in einer Sammelzeile
    const rows = Array.isArray(p.rows) && p.rows.length > 0 ? p.rows : [{ id: 'r1', name: 'Zeile 1' }];
    const firstRow = (rows as { id: string }[])[0]!.id;
    const mods = Array.isArray(p.modules)
      ? (p.modules as Record<string, unknown>[]).map((m) => ({
          rotation: 0,
          locked: false,
          rowId: firstRow,
          ...m,
        }))
      : [];
    p = { ...p, schemaVersion: SCHEMA_VERSION, rows, modules: mods };
  }
  if (version < 3) {
    // v2 → v3: jedes Modul erhält eine Innenfläche (`side`). Nicht-destruktiv:
    // alle bisherigen Module landen auf 'left' — das Projekt sieht danach genauso
    // aus wie vorher. Siehe docs/architecture/positioning-model-decision.md.
    const mods = Array.isArray(p.modules)
      ? (p.modules as Record<string, unknown>[]).map((m) => ({
          side: 'left',
          ...m,
        }))
      : [];
    p = { ...p, schemaVersion: SCHEMA_VERSION, modules: mods };
  }
  if (version < 4) {
    // v3 → v4: Der Ringhalter (M09) hatte eine frei einstellbare Breite und
    // einen erfundenen „Ringtyp“. Jetzt bestimmt die genormte Ringgröße
    // (ISO 8653) Querschnitt und Ringabstand, die Ringzahl die Länge.
    // Bestand: Ringzahl, Polsterung und Befestigung bleiben erhalten. Der alte
    // „Ringtyp" bildete kein genormtes Maß ab und wird nicht übernommen; statt
    // einer willkürlichen Zuordnung wählt die Migration die KLEINSTE Normgröße,
    // mit der Polsterung und Verschluss physisch zusammenpassen
    // (`minimumRingSizeFor` — dieselbe Formel wie die Live-Validierung).
    // Die alte Breite/Höhe entfällt: beide werden jetzt berechnet.
    const mods = Array.isArray(p.modules)
      ? (p.modules as Record<string, unknown>[]).map((m) => {
          if (m.typeId !== 'M09') return m;
          const old = (m.params ?? {}) as Record<string, unknown>;
          const ringe = typeof old.ringe === 'number' ? Math.max(1, Math.round(old.ringe)) : 6;
          const polsterung =
            typeof old.polsterung === 'number'
              ? Math.max(0, Math.min(PRACTICE.ringMaxPaddingMm, Math.round(old.polsterung)))
              : 6;
          const befestigung = typeof old.befestigung === 'string' ? old.befestigung : 'druckknopf';
          const ringGroesse = String(minimumRingSizeFor(polsterung, befestigung).size);
          return { ...m, params: { ringGroesse, ringe, polsterung, befestigung } };
        })
      : [];
    p = { ...p, schemaVersion: SCHEMA_VERSION, modules: mods };
  }
  // Nachtrag (ohne Versionswechsel, idempotent): Grundflächen gibt es nur bei
  // Formen mit linearer Flächen-Kette (`formSupportsPanels`). Bis hierher bot
  // die Oberfläche „Fläche hinzufügen" für JEDE Form an; bei allen anderen
  // wurde `widthMm` dadurch doppelt gedeutet (halbe Fläche UND Flächensumme).
  // Solche Bestände werden auf die reine Formgeometrie zurückgeführt, damit sie
  // weiterhin ladbar bleiben: `panels`/`constructionMode` entfallen,
  // `panelId`-Zuordnungen werden gestrippt (die Fläche existiert nicht mehr,
  // ein unbekannter `panelId` wäre ein harter Validierungsfehler). Die
  // Grundmaße selbst bleiben unangetastet.
  const baseObj = p.base;
  if (typeof baseObj === 'object' && baseObj !== null && !Array.isArray(baseObj)) {
    const b = baseObj as Record<string, unknown>;
    const form = typeof b.form === 'string' ? b.form : '';
    if (Array.isArray(b.panels) && b.panels.length > 0 && !formSupportsPanels(form as never)) {
      const { panels: _panels, constructionMode: _mode, ...restBase } = b;
      void _panels;
      void _mode;
      const mods = Array.isArray(p.modules)
        ? (p.modules as Record<string, unknown>[]).map(({ panelId: _panelId, ...rest }) => {
            void _panelId;
            return rest;
          })
        : p.modules;
      p = { ...p, base: restBase, modules: mods };
    }
  }
  const nextVersion = version > SCHEMA_VERSION ? version : SCHEMA_VERSION;
  return { ...p, schemaVersion: nextVersion } as unknown as Project;
}

// ─── IDs ─────────────────────────────────────────────────────────────────────
let counter = 0;
/**
 * Prozess-lokal eindeutige IDs. `Date.now()` allein reicht nicht: zwei Tabs, die
 * in derselben Millisekunde eine ID fordern, bekämen denselben Wert. Deshalb
 * Zufall aus `crypto`; der Zähler bleibt als Tiebreaker im selben Prozess.
 * Instances tragen lokale IDs ohne Sicherheitsrelevanz.
 */
export function newId(prefix: string): string {
  counter += 1;
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${rand}${counter.toString(36)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

// ─── Erzeugen ────────────────────────────────────────────────────────────────
export function blankProject(name = 'Neues Etui'): Project {
  const ts = '2026-01-01T00:00:00.000Z';
  return {
    schemaVersion: SCHEMA_VERSION,
    // Frische ID, sonst überschreiben zwei leere Projekte in der Bibliothek
    // einander (saveToLibrary ersetzt per ID).
    id: newId('p'),
    name,
    createdAt: ts,
    updatedAt: ts,
    base: { form: 'book', widthMm: 240, heightMm: 200, spineWidthMm: 40, cornerRadiusMm: 16, hasLining: true },
    rows: [{ id: 'r1', name: 'Zeile 1' }],
    modules: [],
    settings: { seamAllowanceMm: PRACTICE.seamAllowanceMm, fabricWidthMm: 1400, unit: 'mm' },
  };
}

export function makeInstance(typeId: ModuleTypeId, rowId: string, overrides: Partial<Params> = {}): Instance {
  const def = moduleDef(typeId);
  return {
    id: newId('m'),
    typeId,
    rowId,
    params: { ...def.defaults, ...overrides } as Params,
    rotation: 0,
    locked: false,
    side: 'left',
  };
}

export function mirrorExteriorAnchor(p: Project, inst: Instance, targetSide: Side): { readonly side: Side; readonly anchorId?: string } {
  const def = moduleDef(inst.typeId);
  if (!def.exterior) return { side: targetSide };
  const norm = normalizeBase(p.base);
  const d = designView(norm);
  const anchors = anchorsFor(norm);
  const role = def.closureRole;
  const compat = role ? anchors.filter((a) => a.roles.includes(role)) : [];
  const curAnchor = resolveModuleAnchor(inst, anchors, d).anchor;

  if (curAnchor) {
    let mirrorId: string | undefined;
    if (targetSide === 'left' && curAnchor.id.startsWith('fore-right:')) {
      mirrorId = curAnchor.id.replace('fore-right:', 'fore-left:');
    } else if (targetSide === 'right' && curAnchor.id.startsWith('fore-left:')) {
      mirrorId = curAnchor.id.replace('fore-left:', 'fore-right:');
    } else if (targetSide === 'left' && curAnchor.id === 'zip-pull:right') {
      mirrorId = 'zip-pull:left';
    } else if (targetSide === 'right' && curAnchor.id === 'zip-pull:left') {
      mirrorId = 'zip-pull:right';
    } else if (targetSide === 'left' && curAnchor.id === 'flap-tip:right') {
      mirrorId = 'flap-tip:left';
    } else if (targetSide === 'right' && curAnchor.id === 'flap-tip:left') {
      mirrorId = 'flap-tip:right';
    }
    if (mirrorId && compat.some((a) => a.id === mirrorId)) {
      return { side: targetSide, anchorId: mirrorId };
    }
  }

  const sideCompat = compat.find((a) =>
    targetSide === 'right'
      ? a.edge === 'fore-right' || a.edge === 'wrap' || ((a.edge === 'top' || a.edge === 'surface') && a.x >= d.rightOrigin)
      : a.edge === 'fore-left' || ((a.edge === 'top' || a.edge === 'surface') && a.x < d.faceW),
  );
  if (sideCompat) {
    return { side: targetSide, anchorId: sideCompat.id };
  }
  return { side: targetSide, ...(inst.anchorId ? { anchorId: inst.anchorId } : {}) };
}

export function duplicateInstance(p: Project, id: string): Project {
  const src = p.modules.find((m) => m.id === id);
  if (!src) return p;
  const def = moduleDef(src.typeId);
  let nextAnchorId = src.anchorId;
  let nextSide: Side = src.side;
  if (def.exterior && def.closureRole) {
    const norm = normalizeBase(p.base);
    const d = designView(norm);
    const anchors = anchorsFor(norm);
    const usedIds = new Set(
      p.modules
        .filter((m) => moduleDef(m.typeId).exterior)
        .map((m) => resolveModuleAnchor(m, anchors, d).anchor?.id)
        .filter(Boolean),
    );
    const freeCompat = anchors.find((a) => a.roles.includes(def.closureRole!) && !usedIds.has(a.id));
    if (freeCompat) {
      nextAnchorId = freeCompat.id;
      nextSide =
        freeCompat.edge === 'fore-left'
          ? 'left'
          : freeCompat.edge === 'fore-right' || freeCompat.edge === 'wrap'
            ? 'right'
            : freeCompat.x >= d.rightOrigin
              ? 'right'
              : 'left';
    }
  }
  const copy: Instance = {
    ...src,
    id: newId('m'),
    params: { ...src.params },
    locked: false,
    side: nextSide,
    ...(nextAnchorId !== undefined ? { anchorId: nextAnchorId } : {}),
  };
  const idx = p.modules.findIndex((m) => m.id === id);
  const modules = [...p.modules];
  modules.splice(idx + 1, 0, copy);
  return { ...p, modules, updatedAt: nowIso() };
}

export function removeInstance(p: Project, ids: readonly string[]): Project {
  const set = new Set(ids);
  return { ...p, modules: p.modules.filter((m) => !set.has(m.id)), updatedAt: nowIso() };
}

export function updateParams(p: Project, id: string, key: string, value: number | string | boolean): Project {
  if (FORBIDDEN_KEYS.has(key)) return p;
  if (typeof value === 'number' && !Number.isFinite(value)) return p;
  return {
    ...p,
    updatedAt: nowIso(),
    modules: p.modules.map((m) => (m.id === id ? { ...m, params: { ...m.params, [key]: value } as Params } : m)),
  };
}

export function moveInstance(p: Project, id: string, rowId: string, index: number): Project {
  const src = p.modules.find((m) => m.id === id);
  if (!src || !p.rows.some((r) => r.id === rowId)) return p;
  // Gleicher Kanal, andere Zeile (Regression C): Bucketing und Zuordnung
  // hängen an der Flächen-ID, nicht an `side`.
  const channels = panelChannels(normalizeBase(p.base));
  const channelIdOf = (m: { readonly side: Side; readonly panelId?: string }): string =>
  moduleChannelKey(channels, m);
  const modules = relocateInModules(
    p.modules,
    id,
    src.side,
    rowId,
    index,
    channels ? { channelKeyOf: channelIdOf, targetChannelId: channelIdOf(src) } : undefined,
  );
  return { ...p, modules, updatedAt: nowIso() };
}

/**
 * Macht Flächen-Zuordnungen explizit, BEVOR die Flächenliste sich ändert
 * (Hinzufügen/Entfernen). Ohne das springen seiten-abgeleitete Module beim
 * Einreihen auf eine andere Fläche, und der Belegtheits-Check von
 * `removePanel` sieht nur explizite Zuordnungen. Extériere Module bleiben
 * ohne panelId; Projekte ohne Flächen bleiben unangetastet.
 */
export function materializePanelAssignments(p: Project): Project {
  const channels = panelChannels(normalizeBase(p.base));
  if (!channels || channels.length === 0) return p;
  let changed = false;
  const modules = p.modules.map((m) => {
    if (moduleDef(m.typeId).exterior || m.panelId !== undefined) return m;
    changed = true;
    return {
      ...m,
      panelId: channels[m.side === 'right' ? channels.length - 1 : 0]!.id,
    };
  });
  return changed ? { ...p, modules } : p;
}

/**
 * Verschiebt ein Modul auf die andere Innenfläche (v3). Echte Modelländerung —
 * kein optischer Trick: das Schnittteil wird fortan auf der anderen Fläche genäht.
 * Die Zeile bleibt; nur `side` wechselt.
 */
export function moveToSide(p: Project, id: string, side: 'left' | 'right'): Project {
  const src = p.modules.find((m) => m.id === id);
  if (!src) return p;
  const isExt = Boolean(moduleDef(src.typeId).exterior);
  if (!isExt && src.side === side) return p;
  const mirrored = isExt ? mirrorExteriorAnchor(p, src, side) : { side };
  if (src.side === mirrored.side && src.anchorId === mirrored.anchorId) return p;
  return {
    ...p,
    updatedAt: nowIso(),
    modules: p.modules.map((m) => {
      if (m.id !== id) return m;
      if (!isExt) {
        // Seitenwechsel: die alte Fläche ist ungültig — `side` leitet die
        // Ziel-Fläche neu ab (Regression C). panelId wird gestrippt.
        const { panelId: _oldPanel, ...rest } = m;
        void _oldPanel;
        return { ...rest, side };
      }
      const { anchorId: _old, ...rest } = m;
      void _old;
      return {
        ...rest,
        side: mirrored.side,
        ...(mirrored.anchorId !== undefined ? { anchorId: mirrored.anchorId } : {}),
      };
    }),
  };
}

export function addRow(p: Project): Project {
  if (p.rows.length >= LIMITS.maxRows) return p;
  const id = newId('r');
  return { ...p, rows: [...p.rows, { id, name: `Zeile ${p.rows.length + 1}` }], updatedAt: nowIso() };
}

export function removeRow(p: Project, rowId: string): Project {
  if (p.rows.length <= 1) return p;
  const remainingRows = p.rows.filter((r) => r.id !== rowId);
  if (remainingRows.length === 0) return p;
  const fallbackRowId = remainingRows[0]!.id;
  return {
    ...p,
    rows: remainingRows,
    modules: p.modules
      .filter((m) => m.rowId !== rowId || Boolean(moduleDef(m.typeId).exterior))
      .map((m) => (m.rowId === rowId && moduleDef(m.typeId).exterior ? { ...m, rowId: fallbackRowId } : m)),
    updatedAt: nowIso(),
  };
}

export function renameRow(p: Project, rowId: string, name: string): Project {
  const clean = name.trim().slice(0, 60);
  if (!clean) return p;
  return { ...p, rows: p.rows.map((r) => (r.id === rowId ? { ...r, name: clean } : r)), updatedAt: nowIso() };
}

// ─── Serialisierung ──────────────────────────────────────────────────────────
export function toFile(p: Project): ProjectFile {
  return {
    format: 'organizer-studio/project',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: nowIso(),
    appVersion,
    // Ein leerer Name wäre nicht wieder importierbar (Schema: min 1) —
    // beim Export auf einen gültigen Namen normalisieren.
    project: { ...p, name: p.name.trim() || 'Ohne Namen' },
  };
}

/**
 * Datei-Import: streng. `strict` heißt: Feldgrenzen sind Fehler, und die
 * Konstruktion muss vollständig gelingen, BEVOR der Aufrufer irgendetwas
 * übernimmt (#67/#86). `fromFile` verändert nie Storage.
 */
export function fromFile(raw: unknown): ValidatedProject | { ok: false; issues: readonly ValidationIssue[] } {
  return prepareProject(raw, { mode: 'strict', checkInvariants: true });
}

// ─── localStorage ────────────────────────────────────────────────────────────
/**
 * Persistenz-Vertrag (siehe `docs/engineering/persistence-contract.md`):
 *
 * | Schlüssel              | Inhalt                                  | Schreibzeitpunkt                     |
 * | ---------------------- | --------------------------------------- | ------------------------------------ |
 * | `os.projects.v2`       | Projektbibliothek (max. 30)             | nur `save`/`duplizieren`/`löschen`   |
 * | `os.current.v2`        | zuletzt aktivierter Projektstand        | aktivieren/speichern                 |
 * | `os.draft.v2`          | automatischer Arbeitsstand (Recovery)   | jede gültige Änderung (entprellt)    |
 * | `os.current.v2.quarantine` | abgelehnte/defekte Current-Rohdaten | nur bei erkanntem Defekt             |
 *
 * Grundsätze:
 * 1. Lesen ist immer tolerant: defekte Daten führen zu einem Status, nie zu
 *    einer Exception (kein Blank Screen, #86).
 * 2. Schreiben meldet Erfolg ehrlich (`StorageWriteResult`) — Quota, gesperrtes
 *    Storage und Limits werden unterschieden (#81).
 * 3. Die Bibliothek verwirft NIE still einen Eintrag: ist das Limit erreicht,
 *    schlägt der Schreibvorgang fehl und der Aufrufer entscheidet (#104).
 * 4. Ein Import schreibt erst, wenn Konstruktion und Invarianten gelingen.
 */
const STORE_KEY = 'os.projects.v2';
const CURRENT_KEY = 'os.current.v2';
const DRAFT_KEY = 'os.draft.v2';
const QUARANTINE_KEY = 'os.current.v2.quarantine';

/** Harte Obergrenze der Bibliothek. Kein Kürzen, sondern ehrliches Ablehnen. */
export const MAX_LIBRARY_PROJECTS = 30;
/** Wie viele abgelehnte Datensätze für den Export aufbewahrt werden. */
const MAX_QUARANTINE_ENTRIES = 3;

export const STORAGE_KEYS = {
  library: STORE_KEY,
  current: CURRENT_KEY,
  draft: DRAFT_KEY,
  quarantine: QUARANTINE_KEY,
} as const;

export type StorageFailure = 'quota' | 'unavailable' | 'limit' | 'unknown';

export interface StorageWriteResult {
  readonly ok: boolean;
  readonly reason?: StorageFailure;
  /** Technische Ursache (nur für Diagnose/Logs, nie als UI-Text). */
  readonly detail?: string;
}

export interface StoredProject {
  readonly id: string;
  readonly name: string;
  readonly updatedAt: string;
  readonly project: Project;
}

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function storageAvailable(): boolean {
  return typeof localStorage !== 'undefined';
}

function failureOf(err: unknown): StorageWriteResult {
  const name = typeof err === 'object' && err !== null ? String((err as { name?: unknown }).name ?? '') : '';
  const detail = err instanceof Error ? err.message : String(err);
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || name === 'QuotaExceeded') {
    return { ok: false, reason: 'quota', detail };
  }
  if (name === 'SecurityError' || name === 'NotAllowedError') return { ok: false, reason: 'unavailable', detail };
  return { ok: false, reason: 'unknown', detail };
}

function writeKey(key: string, value: string): StorageWriteResult {
  if (!storageAvailable()) return { ok: false, reason: 'unavailable' };
  try {
    localStorage.setItem(key, value);
    if (key === STORE_KEY) libraryCacheRaw = undefined;
    return { ok: true };
  } catch (err) {
    return failureOf(err);
  }
}

function removeKey(key: string): StorageWriteResult {
  if (!storageAvailable()) return { ok: false, reason: 'unavailable' };
  try {
    localStorage.removeItem(key);
    if (key === STORE_KEY) libraryCacheRaw = undefined;
    return { ok: true };
  } catch (err) {
    return failureOf(err);
  }
}

/** Alle Bibliothekseinträge, die nicht gelesen werden konnten (für die UI). */
export interface SkippedLibraryEntry {
  readonly index: number;
  readonly issues: readonly ValidationIssue[];
}

export interface LibraryRead {
  readonly items: StoredProject[];
  readonly skipped: readonly SkippedLibraryEntry[];
  /** Rohdaten vorhanden, aber kein JSON-Array → Totalverlust-Signal. */
  readonly unreadable: boolean;
  /**
   * Die unveränderten Roh-Einträge, die nicht gelesen werden konnten. Ein
   * Schreibvorgang schreibt sie mit zurück, statt sie beim nächsten Speichern
   * stillschweigend zu verlieren (#104).
   */
  readonly skippedRaw: readonly unknown[];
}

/**
 * Bibliothek tolerant lesen. Defekte Einträge werden NICHT verworfen, sondern
 * gemeldet; der Aufrufer zeigt sie an. `strict`-Importregeln gelten hier nicht,
 * damit ein älteres Projekt mit einer inzwischen engeren Feldgrenze ladbar
 * bleibt (Hinweis statt Ablehnung).
 */
let libraryCacheRaw: string | null | undefined;
let libraryCache: LibraryRead | null = null;

export function loadLibraryDetailed(): LibraryRead {
  const raw = safeRead(STORE_KEY);
  if (libraryCache !== null && libraryCacheRaw === raw) return libraryCache;
  const read = parseLibrary(raw);
  libraryCacheRaw = raw;
  libraryCache = read;
  return read;
}

function parseLibrary(raw: string | null): LibraryRead {
  const list = safeParse<unknown>(raw);
  if (!Array.isArray(list)) {
    return { items: [], skipped: [], unreadable: Boolean(raw), skippedRaw: [] };
  }
  const items: StoredProject[] = [];
  const skipped: SkippedLibraryEntry[] = [];
  const skippedRaw: unknown[] = [];
  list.forEach((item, index) => {
    const candidate = item as { project?: unknown };
    const parsed = prepareProject(candidate?.project ?? item, { mode: 'tolerant' });
    if (parsed.ok) {
      items.push({ id: parsed.project.id, name: parsed.project.name, updatedAt: parsed.project.updatedAt, project: parsed.project });
    } else {
      skipped.push({ index, issues: parsed.issues });
      skippedRaw.push(item);
    }
  });
  return {
    items: items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    skipped,
    unreadable: false,
    skippedRaw,
  };
}

export function loadLibrary(): StoredProject[] {
  return loadLibraryDetailed().items;
}

/**
 * Lese-/Schreibzugriff kann scheitern (Quota, privater Modus, per Policy
 * deaktiviertes Storage). Dann bleibt die App bedienbar und meldet ehrlich
 * „nicht gespeichert“, statt mit einer Exception im Klick-Handler abzustürzen.
 */
function safeRead(key: string): string | null {
  if (!storageAvailable()) return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Projekt in die Bibliothek schreiben. Das Limit führt zu `reason: 'limit'`
 * und lässt den bisherigen Inhalt unangetastet — kein stiller Verlust (#104).
 */
export function saveToLibrary(p: Project): StorageWriteResult {
  const current = loadLibraryDetailed();
  const exists = current.items.some((s) => s.id === p.id);
  // Nicht lesbare Einträge zählen mit: sie belegen Platz und bleiben erhalten.
  const occupied = current.items.length + current.skippedRaw.length;
  if (!exists && occupied >= MAX_LIBRARY_PROJECTS) {
    return { ok: false, reason: 'limit', detail: `${occupied}/${MAX_LIBRARY_PROJECTS}` };
  }
  const list = current.items.filter((s) => s.id !== p.id);
  list.unshift({ id: p.id, name: p.name, updatedAt: p.updatedAt, project: p });
  return writeKey(STORE_KEY, JSON.stringify([...list, ...current.skippedRaw]));
}

export function deleteFromLibrary(id: string): StorageWriteResult & { readonly removed: boolean } {
  const current = loadLibraryDetailed();
  const removed = current.items.some((s) => s.id === id);
  if (!removed) return { ok: true, removed: false };
  const list = current.items.filter((s) => s.id !== id);
  // Unlesbare Einträge bleiben auch beim Löschen im Bestand.
  const res = writeKey(STORE_KEY, JSON.stringify([...list, ...current.skippedRaw]));
  return { ...res, removed: res.ok };
}

export type CurrentRead =
  | { readonly status: 'empty' }
  | { readonly status: 'ok'; readonly project: Project; readonly notes: readonly ValidationNote[] }
  | { readonly status: 'invalid'; readonly issues: readonly ValidationIssue[]; readonly raw: string };

/**
 * Aktuellen Stand lesen — inklusive Konstruktionsprobe. Ein Datensatz, der
 * nicht konstruierbar ist (z. B. fraktionales `sections` aus einem alten
 * fehlerhaften Import), wird als `invalid` gemeldet und NICHT als Projekt
 * zurückgegeben. Der rohe Inhalt bleibt erhalten (Quarantäne/Export).
 */
export function readCurrent(): CurrentRead {
  const raw = safeRead(CURRENT_KEY);
  if (!raw) return { status: 'empty' };
  const parsedJson = safeParse<unknown>(raw);
  if (parsedJson === null) {
    return { status: 'invalid', issues: [{ path: 'json', message: 'Gespeicherter Datensatz ist kein gültiges JSON.' }], raw };
  }
  const parsed = prepareProject(parsedJson, { mode: 'tolerant' });
  if (!parsed.ok) return { status: 'invalid', issues: parsed.issues, raw };
  return { status: 'ok', project: parsed.project, notes: parsed.notes };
}

export function loadCurrent(): Project | null {
  const read = readCurrent();
  return read.status === 'ok' ? read.project : null;
}

export function saveCurrent(p: Project): StorageWriteResult {
  return writeKey(CURRENT_KEY, JSON.stringify(p));
}

export function clearCurrent(): StorageWriteResult {
  return removeKey(CURRENT_KEY);
}

// ─── Arbeitsstand (Auto-Recovery, #77) ───────────────────────────────────────
export interface DraftSnapshot {
  readonly savedAt: string;
  readonly project: Project;
}

/**
 * Der Arbeitsstand ist kein „Speichern“: er hält nur den letzten gültigen
 * Bearbeitungszustand für den Fall eines Reloads/Absturzes. Er wird bewusst
 * getrennt von `os.current.v2` geführt, damit „gespeichert“ und „wiederher-
 * gestellter Entwurf“ nie verwechselt werden können.
 */
export function saveDraft(p: Project): StorageWriteResult {
  const snapshot: DraftSnapshot = { savedAt: nowIso(), project: p };
  return writeKey(DRAFT_KEY, JSON.stringify(snapshot));
}

export function readDraft(): DraftSnapshot | null {
  const raw = safeRead(DRAFT_KEY);
  const snapshot = safeParse<{ savedAt?: unknown; project?: unknown }>(raw);
  if (!snapshot || typeof snapshot.savedAt !== 'string') return null;
  const parsed = prepareProject(snapshot.project, { mode: 'tolerant' });
  if (!parsed.ok) return null;
  return { savedAt: snapshot.savedAt, project: parsed.project };
}

export function clearDraft(): StorageWriteResult {
  return removeKey(DRAFT_KEY);
}

// ─── Quarantäne (defekte Bestandsdaten, #86) ─────────────────────────────────
export interface QuarantineEntry {
  readonly at: string;
  readonly issues: readonly string[];
  readonly raw: string;
}

export function loadQuarantine(): QuarantineEntry[] {
  const list = safeParse<unknown>(safeRead(QUARANTINE_KEY));
  if (!Array.isArray(list)) return [];
  return list.filter((e): e is QuarantineEntry => {
    const c = e as Partial<QuarantineEntry>;
    return typeof c?.raw === 'string' && typeof c?.at === 'string' && Array.isArray(c?.issues);
  });
}

/**
 * Defekten Current-Datensatz für Export/Diagnose aufbewahren, BEVOR der
 * Nutzer ihn zurücksetzt. Best effort: schlägt die Quarantäne fehl (Quota),
 * bleibt der Originaleintrag unangetastet.
 */
export function quarantineCurrent(raw: string, issues: readonly string[]): StorageWriteResult {
  const entry: QuarantineEntry = { at: nowIso(), issues: [...issues], raw };
  const list = [entry, ...loadQuarantine()].slice(0, MAX_QUARANTINE_ENTRIES);
  return writeKey(QUARANTINE_KEY, JSON.stringify(list));
}

export function clearQuarantine(): StorageWriteResult {
  return removeKey(QUARANTINE_KEY);
}

// ─── Vorlagen ────────────────────────────────────────────────────────────────
/**
 * Projektvorlagen: **je eine pro Produktform**.
 *
 * Die drei historischen Vorlagen (`schmuck`, `makeup`, `strick`) bleiben
 * unverändert bestehen — bestehende Projekte, Golden-Hashes und gespeicherte
 * Dateien hängen an ihnen. Die zwölf neuen IDs sind die Produkte aus
 * `PRODUCT_FORMS_ALL`; ihre Bausteine kommen aus `product-interior.ts` und
 * werden aus den Maßen abgeleitet, nicht fest eingetragen.
 */
export type TemplateId =
  | 'roll-kompakt'
  | 'roll-lang'
  | 'falt-duo'
  | 'falt-trio'
  | 'falt-atelier'
  | 'schmuck'
  | 'makeup'
  | 'strick'
  | 'reise-schmuck-rolle'
  | 'pinsel-rolle'
  | 'zahnpflege-rolle'
  | 'kabel-rolle'
  | 'strick-falt-etui'
  | 'buch-cover'
  | 'naehset-etui'
  | 'reise-wallet'
  | 'toiletry-hang'
  | 'jewelry-roll'
  | 'makeup-case'
  | 'tech-organizer'
  | 'boxy-pouch'
  | 'bag-insert'
  | 'accordion'
  | 'roll-organizer'
  | 'art-portfolio'
  | 'craft-case'
  | 'travel-wallet'
  | 'lunch-bag';

/** Aktueller Produktstandard nur für neue/fehlende Arbeitsstände, nie Migration. */
export const DEFAULT_TEMPLATE_ID: TemplateId = 'roll-kompakt';

interface TemplateDef {
  readonly id: TemplateId;
  readonly nameKey: string;
  readonly descKey: string;
  readonly build: () => Project;
}

const mk = (typeId: ModuleTypeId, rowId: string, params: Params, side: 'left' | 'right' = 'left'): Instance => ({
  id: newId('m'),
  typeId,
  rowId,
  params,
  rotation: 0,
  locked: false,
  side,
});

const base = (w: number, h: number, spine: number, radius: number): ProjectBase => ({
  form: 'book',
  widthMm: w,
  heightMm: h,
  spineWidthMm: spine,
  cornerRadiusMm: radius,
  hasLining: true,
});

const rows = (...names: string[]): RowSpec[] => names.map((name, i) => ({ id: `r${i + 1}`, name }));

/**
 * Vorlage aus einer Produktform: Basis aus `defaultDimsFor`, Zeilen und Module
 * aus `interiorLayout`. Die Maße stehen **einmal** in `forms.ts`
 * (`defaultDimsFor`) — die Vorlage erfindet keine zweite Zahlenreihe.
 */
function productTemplate(id: TemplateId, form: BaseFormId, key: string, name: string): TemplateDef {
  return {
    id,
    nameKey: `product.${key}.name`,
    descKey: `product.${key}.desc`,
    build: () => {
      const b = defaultDimsFor(form);
      const layout = interiorLayout(b);
      const rowSpecs = rows(...(layout?.rowNames ?? ['Reihe 1']));
      const modules = buildInterior(b, rowSpecs, (typeId, rowId) => mk(typeId, rowId, {}));
      return {
        schemaVersion: SCHEMA_VERSION,
        id: newId('p'),
        // Projektname ist Nutzerdaten (frei editierbar), kein UI-Text — er
        // steht deshalb als Literal hier, genau wie bei den drei Altvorlagen.
        name,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        base: b,
        rows: rowSpecs,
        modules,
        settings: { seamAllowanceMm: 10, fabricWidthMm: 1400, unit: 'mm' },
      };
    },
  };
}

/** Die zwölf Produktvorlagen — eine je Produktform, in Registrierungsreihenfolge. */
const PRODUCT_TEMPLATES: readonly TemplateDef[] = [
  productTemplate('toiletry-hang', 'toiletry-hang', 'toiletry', 'Reise-Kulturbeutel'),
  productTemplate('jewelry-roll', 'jewelry-roll', 'jewelry', 'Schmuckrolle'),
  productTemplate('makeup-case', 'makeup-case', 'makeup', 'Make-up-Organizer'),
  productTemplate('tech-organizer', 'tech-organizer', 'tech', 'Tech-Organizer'),
  productTemplate('boxy-pouch', 'boxy-pouch', 'boxy', 'Boxy Pouch'),
  productTemplate('bag-insert', 'bag-insert', 'insert', 'Taschen-Einsatz'),
  productTemplate('accordion', 'accordion', 'accordion', 'Akkordeon-Organizer'),
  productTemplate('roll-organizer', 'roll-organizer', 'roll', 'Roll-Organizer'),
  productTemplate('art-portfolio', 'art-portfolio', 'portfolio', 'Art Portfolio'),
  productTemplate('craft-case', 'craft-case', 'craft', 'Craft-Organizer'),
  productTemplate('travel-wallet', 'travel-wallet', 'wallet', 'Reise-Wallet'),
  productTemplate('lunch-bag', 'lunch-bag', 'lunch', 'Lunch-Organizer'),
];

function reiseTpl(
  id: TemplateId,
  nameKey: string,
  descKey: string,
  name: string,
  baseCfg: ProjectBase,
  rowNames: readonly string[],
  modules: readonly Instance[],
): TemplateDef {
  return {
    id,
    nameKey,
    descKey,
    build: () => ({
      schemaVersion: SCHEMA_VERSION,
      id: newId('p'),
      name,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      base: baseCfg,
      rows: rows(...rowNames),
      modules,
      settings: { seamAllowanceMm: 10, fabricWidthMm: 1400, unit: 'mm' },
    }),
  };
}

const REISE_TEMPLATES: readonly TemplateDef[] = [
  reiseTpl(
    'reise-schmuck-rolle',
    'tpl.reiseSchmuckRolle',
    'tpl.reiseSchmuckRolle.desc',
    'Schmuck-Roll-Etui',
    {
      form: 'roll-up',
      widthMm: 260,
      heightMm: 220,
      spineWidthMm: 0,
      cornerRadiusMm: 10,
      hasLining: true,
      constructionMode: 'roll',
      panels: [{ id: 'panel-1', name: 'Rollfläche', widthMm: 260, heightMm: 220 }],
    },
    ['Ringe & Ohrringe', 'Ketten & Fach'],
    [
      mk('M09', 'r1', { ringGroesse: '54', ringe: 4, polsterung: 6, befestigung: 'druckknopf' }),
      mk('M10', 'r1', { breite: 110, hoehe: 46, paare: 6, lochAbstand: 12 }),
      mk('M11', 'r2', { breite: 120, hoehe: 66, haken: 4 }),
      mk('M03', 'r2', { breite: 100, hoehe: 46, ziptype: 'endlos' }),
      mk('M07', 'r2', { bandbreite: 25, laenge: 80, anzahl: 1, ueberlappung: 40 }, 'right'),
    ],
  ),
  reiseTpl(
    'pinsel-rolle',
    'tpl.pinselRolle',
    'tpl.pinselRolle.desc',
    'Pinsel- & Make-up-Rolle',
    {
      form: 'roll-up',
      widthMm: 300,
      heightMm: 220,
      spineWidthMm: 0,
      cornerRadiusMm: 10,
      hasLining: true,
      constructionMode: 'roll',
      panels: [{ id: 'panel-1', name: 'Rollfläche', widthMm: 300, heightMm: 220 }],
    },
    ['Pinselkanäle', 'Zubehör'],
    [
      mk('M12', 'r1', { breite: 130, hoehe: 96, sections: 3, schraeg: true }),
      mk('M04', 'r1', { breite: 140, loops: 5, gegenstandBreite: 14, gegenstandDicke: 12, bandbreite: 12, zug: 6 }),
      mk('M03', 'r2', { breite: 140, hoehe: 44, ziptype: 'endlos' }),
      mk('M07', 'r2', { bandbreite: 25, laenge: 80, anzahl: 1, ueberlappung: 40 }, 'right'),
    ],
  ),
  reiseTpl(
    'zahnpflege-rolle',
    'tpl.zahnpflegeRolle',
    'tpl.zahnpflegeRolle.desc',
    'Zahnbürsten- & Pflege-Rolle',
    {
      form: 'roll-up',
      widthMm: 220,
      heightMm: 240,
      spineWidthMm: 0,
      cornerRadiusMm: 10,
      hasLining: true,
      constructionMode: 'roll',
      panels: [{ id: 'panel-1', name: 'Rollfläche', widthMm: 220, heightMm: 240 }],
    },
    ['Steckfächer', 'Halterung'],
    [
      mk('M01', 'r1', { breite: 90, hoehe: 120, saum: 'saum', saumbreite: 10 }),
      mk('M01', 'r1', { breite: 90, hoehe: 120, saum: 'saum', saumbreite: 10 }),
      mk('M04', 'r2', { breite: 160, loops: 3, gegenstandBreite: 22, gegenstandDicke: 16, bandbreite: 15, zug: 6 }),
      mk('M07', 'r2', { bandbreite: 25, laenge: 80, anzahl: 1, ueberlappung: 40 }, 'right'),
    ],
  ),
  reiseTpl(
    'kabel-rolle',
    'tpl.kabelRolle',
    'tpl.kabelRolle.desc',
    'Kabel- & Tech-Rolle',
    {
      form: 'roll-up',
      widthMm: 280,
      heightMm: 200,
      spineWidthMm: 0,
      cornerRadiusMm: 10,
      hasLining: true,
      constructionMode: 'roll',
      panels: [{ id: 'panel-1', name: 'Rollfläche', widthMm: 280, heightMm: 200 }],
    },
    ['Kabelschlaufen', 'Netzteilfach'],
    [
      mk('M04', 'r1', { breite: 220, loops: 6, gegenstandBreite: 20, gegenstandDicke: 14, bandbreite: 15, zug: 6 }),
      mk('M03', 'r2', { breite: 160, hoehe: 60, ziptype: 'endlos' }),
      mk('M07', 'r2', { bandbreite: 25, laenge: 80, anzahl: 1, ueberlappung: 40 }, 'right'),
    ],
  ),
  reiseTpl(
    'strick-falt-etui',
    'tpl.strickFaltEtui',
    'tpl.strickFaltEtui.desc',
    'Stricknadel-Falt-Etui',
    {
      form: 'book',
      // widthMm = Σ panels (Rundum-Invarianten von validateProject).
      widthMm: 400,
      heightMm: 290,
      spineWidthMm: 40,
      cornerRadiusMm: 12,
      hasLining: true,
      constructionMode: 'fold',
      panels: [
        { id: 'panel-1', name: 'Linke Fläche', widthMm: 200, heightMm: 290 },
        { id: 'panel-2', name: 'Rechte Fläche', widthMm: 200, heightMm: 290 },
      ],
    },
    ['Nadelkanäle', 'Zubehör'],
    [
      mk('M06', 'r1', { nadellaenge: 180, nadelstaerke: 4, paare: 1, zugabe: 14, verstaerkung: true }),
      mk('M06', 'r1', { nadellaenge: 180, nadelstaerke: 5, paare: 1, zugabe: 14, verstaerkung: true }),
      mk('M06', 'r1', { nadellaenge: 180, nadelstaerke: 6, paare: 1, zugabe: 14, verstaerkung: true }),
      mk('M04', 'r1', { breite: 140, loops: 4, gegenstandBreite: 16, gegenstandDicke: 10, bandbreite: 12, zug: 6 }, 'right'),
      mk('M03', 'r2', { breite: 160, hoehe: 46, ziptype: 'endlos' }),
      mk('M07', 'r2', { bandbreite: 25, laenge: 80, anzahl: 1, ueberlappung: 40 }, 'right'),
    ],
  ),
  reiseTpl(
    'buch-cover',
    'tpl.buchCover',
    'tpl.buchCover.desc',
    'Buch-Cover / Buchschutz',
    {
      form: 'book',
      // widthMm = Σ panels (160 + 80 + 160).
      widthMm: 400,
      heightMm: 220,
      spineWidthMm: 28,
      cornerRadiusMm: 8,
      hasLining: true,
      constructionMode: 'fold',
      panels: [
        { id: 'panel-1', name: 'Umschlag links', widthMm: 160, heightMm: 220 },
        { id: 'panel-2', name: 'Buchrücken', widthMm: 80, heightMm: 220 },
        { id: 'panel-3', name: 'Umschlag rechts', widthMm: 160, heightMm: 220 },
      ],
    },
    ['Einschubtaschen'],
    [
      mk('M01', 'r1', { breite: 120, hoehe: 180, saum: 'saum', saumbreite: 10 }),
      mk('M01', 'r1', { breite: 120, hoehe: 180, saum: 'saum', saumbreite: 10 }, 'right'),
      mk('M07', 'r1', { bandbreite: 25, laenge: 80, anzahl: 1, ueberlappung: 40 }, 'right'),
    ],
  ),
  reiseTpl(
    'naehset-etui',
    'tpl.naehsetEtui',
    'tpl.naehsetEtui.desc',
    'Reise-Nähset-Etui',
    {
      form: 'book',
      // widthMm = Σ panels (180 + 180).
      widthMm: 360,
      heightMm: 210,
      spineWidthMm: 28,
      cornerRadiusMm: 12,
      hasLining: true,
      constructionMode: 'fold',
      panels: [
        { id: 'panel-1', name: 'Werkzeugseite', widthMm: 180, heightMm: 210 },
        { id: 'panel-2', name: 'Zubehörseite', widthMm: 180, heightMm: 210 },
      ],
    },
    ['Werkzeug & Fach'],
    [
      mk('M16', 'r1', { laenge: 150, breite: 54 }),
      mk('M15', 'r1', { breite: 56, hoehe: 44 }),
      mk('M03', 'r1', { breite: 140, hoehe: 60, ziptype: 'endlos' }, 'right'),
      mk('M07', 'r1', { bandbreite: 25, laenge: 80, anzahl: 1, ueberlappung: 40 }, 'right'),
    ],
  ),
  reiseTpl(
    'reise-wallet',
    'tpl.reiseWallet',
    'tpl.reiseWallet.desc',
    'Reise-Dokumenten-Wallet',
    {
      form: 'book',
      // widthMm = Σ panels (150 + 150).
      widthMm: 300,
      heightMm: 210,
      spineWidthMm: 18,
      cornerRadiusMm: 10,
      hasLining: true,
      constructionMode: 'fold',
      panels: [
        { id: 'panel-1', name: 'Pass & Karten', widthMm: 150, heightMm: 210 },
        { id: 'panel-2', name: 'Tickets & Geld', widthMm: 150, heightMm: 210 },
      ],
    },
    ['Fächer'],
    [
      mk('M01', 'r1', { breite: 120, hoehe: 140, saum: 'saum', saumbreite: 10 }),
      mk('M03', 'r1', { breite: 120, hoehe: 80, ziptype: 'endlos' }, 'right'),
      mk('M07', 'r1', { bandbreite: 25, laenge: 80, anzahl: 1, ueberlappung: 40 }, 'right'),
    ],
  ),
];

/** Nicht mehr angeboten; unveränderte Fixtures für Altprojekte und Regressionen. */
export const LEGACY_TEMPLATES: readonly TemplateDef[] = [
  {
    id: 'schmuck',
    nameKey: 'tpl.schmuck',
    descKey: 'tpl.schmuck.desc',
    build: () => ({
      schemaVersion: SCHEMA_VERSION,
      id: newId('p'),
      name: 'Schmuck-Organizer',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      base: base(240, 200, 32, 16),
      rows: rows('Ringe & Ohrringe', 'Ketten', 'RV & Lasche'),
      modules: [
        mk('M09', 'r1', { ringGroesse: '54', ringe: 4, polsterung: 6, befestigung: 'druckknopf' }),
        mk('M10', 'r1', { breite: 106, hoehe: 46, paare: 6, lochAbstand: 12 }, 'right'),
        mk('M11', 'r2', { breite: 206, hoehe: 70, haken: 5 }),
        mk('M03', 'r3', { breite: 150, hoehe: 46, ziptype: 'endlos' }),
        // Verschlusslasche sitzt an der rechten Außenkante (rechte Innenfläche)
        mk('M07', 'r3', { bandbreite: 25, laenge: 90, anzahl: 2, ueberlappung: 40 }, 'right'),
      ],
      settings: { seamAllowanceMm: 10, fabricWidthMm: 1400, unit: 'mm' },
    }),
  },
  {
    id: 'makeup',
    nameKey: 'tpl.makeup',
    descKey: 'tpl.makeup.desc',
    build: () => ({
      schemaVersion: SCHEMA_VERSION,
      id: newId('p'),
      name: 'Make-up-Organizer',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      base: base(280, 240, 30, 16),
      rows: rows('Pinsel', 'Abdeckung', 'Zubehör & RV'),
      modules: [
        mk('M12', 'r1', { breite: 116, hoehe: 96, sections: 2, schraeg: true }),
        mk('M04', 'r1', { breite: 116, loops: 5, gegenstandBreite: 14, gegenstandDicke: 12, bandbreite: 12, zug: 6 }, 'right'),
        mk('M13', 'r2', { breite: 210, hoehe: 56, knopf: true }, 'right'),
        mk('M14', 'r3', { breite: 108, hoehe: 44, mitZug: true }),
        mk('M03', 'r3', { breite: 108, hoehe: 40, ziptype: 'endlos' }),
        // Knopfverschluss an der rechten Außenkante (rechte Innenfläche)
        mk('M08', 'r3', { knopfDurchmesser: 18, laschenLaenge: 64, laschenBreite: 26 }, 'right'),
      ],
      settings: { seamAllowanceMm: 10, fabricWidthMm: 1400, unit: 'mm' },
    }),
  },
  {
    id: 'strick',
    nameKey: 'tpl.strick',
    descKey: 'tpl.strick.desc',
    build: () => ({
      schemaVersion: SCHEMA_VERSION,
      id: newId('p'),
      name: 'Stricknadel-Organizer',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      // M04 reserviert seit der Trägerkorrektur 40 statt 26 mm; die Vorlage
      // erhält die nötige Höhe, damit alle drei Zeilen ohne Überlappung passen.
      base: base(240, 344, 36, 16),
      rows: rows('Nadelkanäle', 'Häkelnadeln', 'Werkzeug'),
      modules: [
        mk('M06', 'r1', { nadellaenge: 200, nadelstaerke: 4, paare: 1, zugabe: 14, verstaerkung: true }),
        mk('M06', 'r1', { nadellaenge: 200, nadelstaerke: 5, paare: 1, zugabe: 14, verstaerkung: true }),
        mk('M06', 'r1', { nadellaenge: 200, nadelstaerke: 5, paare: 1, zugabe: 14, verstaerkung: true }, 'right'),
        mk('M06', 'r1', { nadellaenge: 200, nadelstaerke: 6, paare: 1, zugabe: 14, verstaerkung: true }),
        mk('M06', 'r1', { nadellaenge: 200, nadelstaerke: 6, paare: 1, zugabe: 14, verstaerkung: true }, 'right'),
        mk('M06', 'r1', { nadellaenge: 200, nadelstaerke: 8, paare: 1, zugabe: 14, verstaerkung: true }),
        mk('M16', 'r1', { laenge: 176, breite: 58 }, 'right'),
        mk('M04', 'r2', { breite: 200, loops: 7, gegenstandBreite: 16, gegenstandDicke: 10, bandbreite: 12, zug: 6 }, 'right'),
        mk('M01', 'r3', { breite: 96, hoehe: 60, saum: 'saum', saumbreite: 10 }),
        mk('M15', 'r3', { breite: 56, hoehe: 44 }, 'right'),
        // Verschlusslasche an der rechten Außenkante (rechte Innenfläche)
        mk('M07', 'r3', { bandbreite: 25, laenge: 80, anzahl: 1, ueberlappung: 40 }, 'right'),
      ],
      settings: { seamAllowanceMm: 10, fabricWidthMm: 1400, unit: 'mm' },
    }),
  },
  ...REISE_TEMPLATES,
  ...PRODUCT_TEMPLATES,
];

const ETUI_PROJECT_NAMES: Partial<Record<TemplateId, string>> = {
  'roll-kompakt': 'Roll-Etui Kompakt', 'roll-lang': 'Roll-Etui Lang',
  'falt-duo': 'Falt-Etui Duo', 'falt-trio': 'Falt-Etui Trio', 'falt-atelier': 'Falt-Etui Atelier',
};

/** Kuratierte Kollektion: ausschließlich explizite, lineare Panel-Projekte.
 * Keine zweite Geometrie: Breite und Höhe werden aus den Panels abgeleitet.
 * Module erhalten auch auf mittleren Flächen eine eindeutige Zuordnung.
 */
function etuiTemplate(
  id: TemplateId, widths: readonly number[], height: number,
  contents: readonly { readonly type: ModuleTypeId; readonly panel: number; readonly row?: number; readonly params: Params }[],
): TemplateDef {
  return {
    id, nameKey: `collection.${id}.name`, descKey: `collection.${id}.desc`,
    build: () => ({
      schemaVersion: SCHEMA_VERSION, id: newId('p'), name: ETUI_PROJECT_NAMES[id] ?? id,
      createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
      base: {
        form: widths.length === 1 ? 'roll-up' : 'book',
        widthMm: widths.reduce((sum, w) => sum + w, 0), heightMm: height,
        spineWidthMm: widths.length === 1 ? 0 : 40, cornerRadiusMm: 0, hasLining: true,
        constructionMode: widths.length === 1 ? 'roll' : 'fold',
        panels: widths.map((w, i) => ({ id: `panel-${i + 1}`, name: `Fläche ${i + 1}`, widthMm: w, heightMm: height })),
      },
      rows: rows(...Array.from({ length: Math.max(...contents.map(m => m.row ?? 1)) }, (_, i) => `Reihe ${i + 1}`)),
      modules: [...contents.map(m => ({
        ...mk(m.type, `r${m.row ?? 1}`, m.params, m.panel === widths.length && widths.length > 1 ? 'right' : 'left'),
        panelId: `panel-${m.panel}`,
      })), { ...makeInstance(widths.length === 1 ? 'M19' : 'M07', 'r1'), side: 'right' as const, panelId: `panel-${widths.length}` }],
      settings: { seamAllowanceMm: 10, fabricWidthMm: 1400, unit: 'mm' },
    }),
  };
}

export const TEMPLATES: readonly TemplateDef[] = [
  etuiTemplate('roll-kompakt', [280], 220, [
    { type: 'M12', panel: 1, params: { breite: 150, hoehe: 130, sections: 4, schraeg: false } },
    { type: 'M04', panel: 1, params: { breite: 90, loops: 3, gegenstandBreite: 14, gegenstandDicke: 10, bandbreite: 12, zug: 6 } },
  ]),
  etuiTemplate('roll-lang', [360], 340, [
    { type: 'M12', panel: 1, params: { breite: 150, hoehe: 240, sections: 3, schraeg: false } },
    { type: 'M12', panel: 1, params: { breite: 150, hoehe: 240, sections: 4, schraeg: false } },
    { type: 'M04', panel: 1, row: 2, params: { breite: 280, loops: 7, gegenstandBreite: 16, gegenstandDicke: 10, bandbreite: 12, zug: 6 } },
  ]),
  etuiTemplate('falt-duo', [160, 160], 210, [
    { type: 'M01', panel: 1, params: { breite: 120, hoehe: 140, saum: 'saum', saumbreite: 10 } },
    { type: 'M03', panel: 2, params: { breite: 120, hoehe: 100, ziptype: 'endlos' } },
  ]),
  etuiTemplate('falt-trio', [180, 180, 180], 280, [
    { type: 'M12', panel: 1, params: { breite: 140, hoehe: 160, sections: 4, schraeg: false } },
    { type: 'M04', panel: 2, params: { breite: 140, loops: 4, gegenstandBreite: 16, gegenstandDicke: 10, bandbreite: 12, zug: 6 } },
    { type: 'M03', panel: 3, params: { breite: 140, hoehe: 100, ziptype: 'endlos' } },
  ]),
  etuiTemplate('falt-atelier', [170, 170, 170, 170, 170], 260, [
    { type: 'M01', panel: 1, params: { breite: 110, hoehe: 180, saum: 'saum', saumbreite: 10 } },
    { type: 'M04', panel: 2, params: { breite: 130, loops: 4, gegenstandBreite: 16, gegenstandDicke: 10, bandbreite: 12, zug: 6 } },
    { type: 'M12', panel: 3, params: { breite: 140, hoehe: 180, sections: 4, schraeg: false } },
    { type: 'M03', panel: 4, params: { breite: 130, hoehe: 110, ziptype: 'endlos' } },
    { type: 'M01', panel: 5, params: { breite: 110, hoehe: 140, saum: 'saum', saumbreite: 10 } },
  ]),
];

export function templateById(id: TemplateId): TemplateDef | undefined {
  return [...TEMPLATES, ...LEGACY_TEMPLATES].find((t) => t.id === id);
}

export function buildTemplate(id: TemplateId): Project {
  const t = templateById(id);
  if (!t) throw new Error(`Unbekannte Vorlage: ${id}`);
  return t.build();
}

export type { Project, Instance };
