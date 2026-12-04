import { version as appVersion } from '../../package.json';
/**
 * Projektverwaltung: Schema, Validierung (Zod), Speicherung, Vorlagen.
 * Gespeichert wird nur ABSICHT — nie ein Berechnungsergebnis.
 */
import { z } from 'zod';
import { FORM_IDS, anchorsFor, designView, formDef, normalizeBase } from './forms';
import { moduleDef } from './modules';
import { LIMITS, PRACTICE } from './practice';
import { relocateInModules } from './fixes';
import { minimumRingSizeFor } from './parametric';
import { SCHEMA_VERSION, resolveModuleAnchor, type Instance, type Project, type ProjectBase, type RowSpec } from './construction';
import type { ModuleTypeId, Params, Side } from './types';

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
  xMm: z.number().finite().min(-500).max(2000).optional(),
  yMm: z.number().finite().min(-500).max(2000).optional(),
  anchorId: z.string().min(1).max(80).optional(),
});

export const projectSchema = z.object({
  schemaVersion: z.number().int(),
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  createdAt: z.string(),
  updatedAt: z.string(),
  base: z.object({
    form: z.enum(FORM_IDS as unknown as [string, ...string[]]),
    widthMm: z.number().int().min(0).max(LIMITS.baseWidthMm.max),
    heightMm: z.number().int().min(40).max(LIMITS.baseHeightMm.max),
    spineWidthMm: z.number().int().min(0).max(LIMITS.spineWidthMm.max),
    cornerRadiusMm: z.number().int().min(0).max(LIMITS.cornerRadiusMm.max),
    hasLining: z.boolean(),
    depthMm: z.number().int().min(20).max(260).optional(),
    options: paramsSchema.optional(),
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

export function validateProject(input: unknown): { ok: true; project: Project } | { ok: false; issues: ValidationIssue[] } {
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
  if (p.schemaVersion < 1 || p.schemaVersion > SCHEMA_VERSION) {
    issues.push({
      path: 'schemaVersion',
      message: `Schema-Version ${p.schemaVersion} wird nicht unterstützt (erwartet ≤ ${SCHEMA_VERSION}).`,
    });
  }
  // Formspezifische Maßgrenzen (I4): jede Grundform hält ihre eigenen Min/Max-Grenzen
  const fDef = formDef(p.base.form);
  for (const spec of fDef.dims) {
    if (spec.derived) continue;
    const val = p.base[spec.key];
    if (val === undefined) continue;
    if (val < spec.min || val > spec.max) {
      issues.push({
        path: `base.${spec.key}`,
        message: `Basis-Maß ${spec.key} (${val} mm) liegt außerhalb [${spec.min}, ${spec.max}] mm.`,
      });
    }
  }
  // Referenzintegrität (Invarianten I1–I3) und plausible Parameterwerte
  const ids = new Set(p.modules.map((m) => m.id));
  if (ids.size !== p.modules.length) issues.push({ path: 'modules', message: 'Modul-IDs sind nicht eindeutig.' });
  const rowIds = new Set(p.rows.map((r) => r.id));
  if (rowIds.size !== p.rows.length) issues.push({ path: 'rows', message: 'Zeilen-IDs sind nicht eindeutig.' });
  for (const m of p.modules) {
    if (!rowIds.has(m.rowId)) issues.push({ path: `modules.${m.id}.rowId`, message: 'Zeile existiert nicht.' });
    if (!isValidModuleTypeId(m.typeId)) {
      issues.push({ path: `modules.${m.id}.typeId`, message: `Unbekannter Modultyp ${m.typeId}.` });
      continue;
    }
    const def = moduleDef(m.typeId);
    for (const [k, v] of Object.entries(m.params)) {
      const f = def.fields.find((x) => x.key === k);
      if (typeof v === 'number') {
        if (!Number.isFinite(v) || v < 0 || v > 5000) {
          issues.push({ path: `modules.${m.id}.params.${k}`, message: `Wert außerhalb zulässiger Grenzen: ${v}.` });
        }
        if (f?.kind === 'count' && v < 1) {
          issues.push({ path: `modules.${m.id}.params.${k}`, message: `Anzahl ${k} muss ≥ 1 sein.` });
        }
        if (f && (f.kind === 'bool' || f.kind === 'enum')) {
          issues.push({ path: `modules.${m.id}.params.${k}`, message: `Falscher Typ für ${k}.` });
        }
      } else if (typeof v === 'boolean') {
        if (f && f.kind !== 'bool') {
          issues.push({ path: `modules.${m.id}.params.${k}`, message: `Falscher Typ für ${k}.` });
        }
      } else if (typeof v === 'string') {
        if (f && f.kind !== 'enum') {
          issues.push({ path: `modules.${m.id}.params.${k}`, message: `Falscher Typ für ${k}.` });
        } else if (f?.options && !f.options.some((o) => o.value === v)) {
          issues.push({ path: `modules.${m.id}.params.${k}`, message: `Unbekannte Option „${v}“ für ${k}.` });
        }
      }
    }
  }
  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, project: p };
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
  const modules = relocateInModules(p.modules, id, src.side, rowId, index);
  return { ...p, modules, updatedAt: nowIso() };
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
      if (!isExt) return { ...m, side };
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

export function fromFile(raw: unknown): { ok: true; project: Project } | { ok: false; issues: ValidationIssue[] } {
  const forbidden = findForbiddenKey(raw);
  if (forbidden) {
    return { ok: false, issues: [{ path: forbidden, message: `Ungültiger Schlüssel: ${forbidden}.` }] };
  }
  const migrated = migrate(raw);
  return validateProject(migrated);
}

// ─── localStorage ────────────────────────────────────────────────────────────
const STORE_KEY = 'os.projects.v2';
const CURRENT_KEY = 'os.current.v2';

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

export function loadLibrary(): StoredProject[] {
  const list = safeParse<unknown[]>(safeRead(STORE_KEY));
  if (!Array.isArray(list)) return [];
  const out: StoredProject[] = [];
  for (const item of list) {
    const candidate = item as { project?: unknown };
    const parsed = fromFile(candidate?.project ?? item);
    if (parsed.ok) {
      out.push({ id: parsed.project.id, name: parsed.project.name, updatedAt: parsed.project.updatedAt, project: parsed.project });
    }
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/**
 * Lese-/Schreibzugriff kann scheitern (Quota, privater Modus, per Policy
 * deaktiviertes Storage). Dann bleibt die App bedienbar und meldet ehrlich
 * „nicht gespeichert“, statt mit einer Exception im Klick-Handler abzustürzen.
 */
function safeRead(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeWrite(fn: () => void): boolean {
  try {
    fn();
    return true;
  } catch {
    return false;
  }
}

export function saveToLibrary(p: Project): boolean {
  const list = loadLibrary().filter((s) => s.id !== p.id);
  list.unshift({ id: p.id, name: p.name, updatedAt: p.updatedAt, project: p });
  return safeWrite(() => localStorage.setItem(STORE_KEY, JSON.stringify(list.slice(0, 30))));
}

export function deleteFromLibrary(id: string): boolean {
  const list = loadLibrary().filter((s) => s.id !== id);
  return safeWrite(() => localStorage.setItem(STORE_KEY, JSON.stringify(list)));
}

export function loadCurrent(): Project | null {
  const raw = safeParse<unknown>(safeRead(CURRENT_KEY));
  if (!raw) return null;
  const parsed = fromFile(raw);
  return parsed.ok ? parsed.project : null;
}

export function saveCurrent(p: Project): boolean {
  return safeWrite(() => localStorage.setItem(CURRENT_KEY, JSON.stringify(p)));
}

export function clearCurrent(): void {
  safeWrite(() => localStorage.removeItem(CURRENT_KEY));
}

// ─── Vorlagen ────────────────────────────────────────────────────────────────
export type TemplateId = 'schmuck' | 'makeup' | 'strick';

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

export const TEMPLATES: readonly TemplateDef[] = [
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
];

export function templateById(id: TemplateId): TemplateDef | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

export function buildTemplate(id: TemplateId): Project {
  const t = templateById(id);
  if (!t) throw new Error(`Unbekannte Vorlage: ${id}`);
  return t.build();
}

export type { Project, Instance };
