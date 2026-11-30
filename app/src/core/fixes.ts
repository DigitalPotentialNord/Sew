/**
 * Fixes (R4): reine, datengetriebene Reparaturvorschläge.
 * `applyFix` ist die EINZIGE Stelle, an der ein Finding das Projekt verändert.
 */
import { clamp } from './geometry';
import { defaultDimsFor, dimSpec, normalizeBase } from './forms';
import { moduleDef } from './modules';
import { LIMITS } from './practice';
import type { Finding, FixKind, Side } from './types';
import type { Instance, Project } from './construction';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Reine, idempotente Atom-Verschiebung eines Moduls auf `(side, rowId, index)`
 * — wobei `index` der 0-basierter Platz INNERHALB von `(rowId, side)` ist.
 * Die Reihenfolge aller anderen Zeilen und der Gegenseite bleibt unberührt.
 */
export function relocateInModules(
  modules: readonly Instance[],
  moduleId: string,
  side: Side,
  rowId: string,
  index: number,
): readonly Instance[] {
  const inst = modules.find((m) => m.id === moduleId);
  if (!inst) return modules;
  const rest = modules.filter((m) => m.id !== moduleId);
  const sameSlotIndices: number[] = [];
  for (let i = 0; i < rest.length; i++) {
    const m = rest[i]!;
    if (m.rowId === rowId && m.side === side) sameSlotIndices.push(i);
  }
  const clamped = Math.round(clamp(index, 0, sameSlotIndices.length));
  const moved: Instance = { ...inst, rowId, side };
  let insertAt: number;
  if (sameSlotIndices.length === 0) {
    insertAt = rest.length;
  } else if (clamped >= sameSlotIndices.length) {
    insertAt = sameSlotIndices[sameSlotIndices.length - 1]! + 1;
  } else {
    insertAt = sameSlotIndices[clamped]!;
  }
  return [...rest.slice(0, insertAt), moved, ...rest.slice(insertAt)];
}

/** Stabile Identität eines Findings — für Ausblenden und Deduplizieren. */
export function findingKey(f: Finding): string {
  return `${f.ruleId}|${f.subject.kind}|${'id' in f.subject ? f.subject.id : ''}|${JSON.stringify(f.values)}`;
}

/**
 * Einen Fix anwenden.
 *
 * `updatedAt` wird hier NICHT gesetzt: der Kern ist deterministisch und darf
 * keine Uhr lesen. Der Store stempelt die Änderung nach dem Aufruf — sonst
 * trüge ein repariertes Projekt den 1. Januar 1970 als Änderungsdatum.
 */
export function applyFix(p: Project, fix: FixKind): Project {
  const touch = (next: Omit<Project, 'updatedAt'>): Project => ({ ...next, updatedAt: p.updatedAt });

  switch (fix.kind) {
    case 'widenBase': {
      // Für Formen mit abgeleiteter Flächenbreite (Rund: π·D/2, Dreieck: Schenkel)
      // wird das ursächliche Nutzermaß (Durchmesser bzw. Dreieckshöhe) vergrößert.
      if (p.base.form === 'round') {
        const curD = p.base.depthMm ?? 80;
        const needD = Math.ceil((2 * fix.toMm) / Math.PI);
        const spec = dimSpec('round', 'depthMm');
        const nextD = Math.round(clamp(Math.max(curD + 2, needD), spec?.min ?? 60, spec?.max ?? 140));
        return touch({ ...p, base: normalizeBase({ ...p.base, depthMm: nextD }) });
      }
      if (p.base.form === 'triangle') {
        const base = p.base.spineWidthMm;
        const needHt = Math.ceil(Math.sqrt(Math.max(0, fix.toMm ** 2 - (base / 2) ** 2)));
        const spec = dimSpec('triangle', 'depthMm');
        const nextHt = Math.round(clamp(Math.max((p.base.depthMm ?? 60) + 2, needHt), spec?.min ?? 30, spec?.max ?? 120));
        return touch({ ...p, base: normalizeBase({ ...p.base, depthMm: nextHt }) });
      }
      const spec = dimSpec(p.base.form, 'widthMm');
      const min = spec?.min ?? LIMITS.baseWidthMm.min;
      const max = spec?.max ?? LIMITS.baseWidthMm.max;
      return touch({
        ...p,
        base: { ...p.base, widthMm: Math.round(clamp(fix.toMm, min, max)) },
      });
    }
    case 'growHeight': {
      const spec = dimSpec(p.base.form, 'heightMm');
      const min = spec?.min ?? LIMITS.baseHeightMm.min;
      const max = spec?.max ?? LIMITS.baseHeightMm.max;
      return touch({
        ...p,
        base: { ...p.base, heightMm: Math.round(clamp(fix.toMm, min, max)) },
      });
    }
    case 'setFabricWidth':
      return touch({
        ...p,
        settings: { ...p.settings, fabricWidthMm: Math.round(clamp(fix.toMm, LIMITS.fabricWidthMm.min, LIMITS.fabricWidthMm.max)) },
      });
    case 'setCornerRadius': {
      const spec = dimSpec(p.base.form, 'cornerRadiusMm');
      const min = spec?.min ?? LIMITS.cornerRadiusMm.min;
      const max = spec?.max ?? LIMITS.cornerRadiusMm.max;
      return touch({
        ...p,
        base: { ...p.base, cornerRadiusMm: Math.round(clamp(fix.toMm, min, max)) },
      });
    }
    case 'setSpineWidth': {
      const spec = dimSpec(p.base.form, 'spineWidthMm');
      const min = spec?.min ?? LIMITS.spineWidthMm.min;
      const max = spec?.max ?? LIMITS.spineWidthMm.max;
      return touch({
        ...p,
        base: { ...p.base, spineWidthMm: Math.round(clamp(fix.toMm, min, max)) },
      });
    }
    case 'setBaseDim': {
      if (!Number.isFinite(fix.toMm)) return p;
      const spec = dimSpec(p.base.form, fix.key);
      const min = spec?.min ?? 0;
      const max = spec?.max ?? LIMITS.baseWidthMm.max;
      const v = Math.round(clamp(fix.toMm, min, max));
      const updated = { ...p.base, [fix.key]: v };
      return touch({
        ...p,
        base: p.base.form === 'book' && p.base.options === undefined ? updated : normalizeBase(updated),
      });
    }
    case 'setBaseForm': {
      const nextDefaults = defaultDimsFor(fix.form);
      return touch({
        ...p,
        base: { ...nextDefaults, hasLining: p.base.hasLining },
      });
    }
    case 'setAnchor':
      return touch({
        ...p,
        modules: p.modules.map((m) => (m.id === fix.moduleId ? { ...m, anchorId: fix.anchorId } : m)),
      });
    case 'setRotation':
      return touch({
        ...p,
        modules: p.modules.map((m) => (m.id === fix.moduleId ? { ...m, rotation: fix.rotation } : m)),
      });
    case 'relocateModule': {
      if (!p.rows.some((r) => r.id === fix.rowId)) return p;
      const relocated = relocateInModules(p.modules, fix.moduleId, fix.side, fix.rowId, fix.index).map((m) => {
        if (m.id !== fix.moduleId) return m;
        const { xMm: _x, yMm: _y, ...rest } = m;
        return rest;
      });
      return touch({
        ...p,
        modules: relocated,
      });
    }
    case 'moveModuleFree': {
      if (!Number.isFinite(fix.xMm) || !Number.isFinite(fix.yMm)) return p;
      const xMm = Math.round(clamp(fix.xMm, -200, 1500));
      const yMm = Math.round(clamp(fix.yMm, -200, 1500));
      return touch({
        ...p,
        modules: p.modules.map((m) =>
          m.id === fix.moduleId ? { ...m, side: fix.side, xMm, yMm } : m,
        ),
      });
    }
    case 'removeModule':
      return touch({ ...p, modules: p.modules.filter((m) => m.id !== fix.moduleId) });
    case 'setParam': {
      if (FORBIDDEN_KEYS.has(fix.key)) return p;
      return touch({
        ...p,
        modules: p.modules.map((m) => {
          if (m.id !== fix.moduleId) return m;
          let val = fix.value;
          if (typeof val === 'number') {
            if (!Number.isFinite(val)) return m;
            const field = moduleDef(m.typeId).fields.find((f) => f.key === fix.key);
            if (field?.min !== undefined && field?.max !== undefined) {
              val = Math.round(clamp(val, field.min, field.max));
            }
          }
          return { ...m, params: { ...m.params, [fix.key]: val } };
        }),
      });
    }
    case 'addModule':
      return p; // wird vom Aufrufer über den Store erledigt (braucht eine neue ID)
    default:
      return p;
  }
}
