/**
 * Fixes (R4): reine, datengetriebene Reparaturvorschläge.
 * `applyFix` ist die EINZIGE Stelle, an der ein Finding das Projekt verändert.
 */
import { clamp } from './geometry';
import { defaultDimsFor, designView, dimSpec, moduleChannelKey, normalizeBase, panelChannels } from './forms';
import { moduleDef } from './modules';
import { PANEL_LIMITS, resizeLinearPanelInBase } from './panels';
import { LIMITS } from './practice';
import type { Finding, FixKind, Side } from './types';
import type { Instance, Project } from './construction';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Reine, idempotente Atom-Verschiebung eines Moduls auf `(Kanal, rowId, index)`
 * — wobei `index` der 0-basierter Platz INNERHALB des Ziel-Slots ist.
 *
 * Kanal = Fläche bei panelbasierten Projekten (`opts.channelKeyOf` +
 * `opts.targetChannelId`), sonst die bisherige Innenfläche `side`. Bei drei
 * oder mehr Flächen ist `side` allein NICHT mehr eindeutig (Regression C) —
 * dann sind beide opts verbindlich. Die Reihenfolge aller anderen Zeilen und
 * Kanäle bleibt unberührt.
 */
export function relocateInModules(
  modules: readonly Instance[],
  moduleId: string,
  side: Side,
  rowId: string,
  index: number,
  opts?: {
    readonly channelKeyOf?: (m: { readonly side: Side; readonly panelId?: string }) => string;
    readonly targetChannelId?: string;
  },
): readonly Instance[] {
  const inst = modules.find((m) => m.id === moduleId);
  if (!inst) return modules;
  const keyOf = opts?.channelKeyOf;
  const rest = modules.filter((m) => m.id !== moduleId);
  const sameSlotIndices: number[] = [];
  for (let i = 0; i < rest.length; i++) {
    const m = rest[i]!;
    const sameSlot = keyOf
      ? m.rowId === rowId && keyOf(m) === opts?.targetChannelId
      : m.rowId === rowId && m.side === side;
    if (sameSlot) sameSlotIndices.push(i);
  }
  const clamped = Math.round(clamp(index, 0, sameSlotIndices.length));
  const moved: Instance =
    opts?.targetChannelId !== undefined
      ? { ...inst, rowId, side, panelId: opts.targetChannelId }
      : { ...inst, rowId, side };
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

/**
 * Stabile Identität eines Findings — für Deduplizieren und React-Keys.
 * Float-Werte werden auf 0,01 gerundet (#64/M-40): sonst würde schon das
 * Runden einer Prozentanzeige den Quittier-Schlüssel verschieben und ein
 * ausgeblendetes Finding kehrt „neu“ zurück.
 */
export function findingKey(f: Finding): string {
  const stable = JSON.stringify(f.values, (_k, v: unknown) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v));
  return `${f.ruleId}|${f.subject.kind}|${'id' in f.subject ? f.subject.id : ''}|${stable}`;
}

/**
 * Diskriminator-Werte, die ein Finding fachlich zu einem ANDEREN Finding machen
 * (gleiche Regel am gleichen Subjekt, z. B. je Zeile oder je Schnittteil).
 * Reine Messwerte (`belegt`, `pct`, `mass` …) gehören bewusst NICHT dazu.
 */
const DISMISS_DISCRIMINATORS = ['teil', 'zeile', 'seite', 'sachverhalt'] as const;

/**
 * Identität einer Quittierung (#116/M-40): Regel + Subjekt (+ fachlicher
 * Diskriminator). Ändert sich nur ein Messwert, bleibt die Quittierung gültig;
 * eine andere Zeile oder ein anderes Schnittteil ist ein eigener Eintrag.
 */
export function dismissKey(f: Finding): string {
  const subjectId = 'id' in f.subject ? f.subject.id : '';
  const discriminator = DISMISS_DISCRIMINATORS.filter((k) => f.values[k] !== undefined)
    .map((k) => `${k}=${String(f.values[k])}`)
    .join('&');
  return `${f.ruleId}|${f.subject.kind}|${subjectId}${discriminator ? `|${discriminator}` : ''}`;
}

/**
 * Sichtbarkeit von Findings: Quittierungen (`session.dismissed`) betreffen nur
 * warn/info. Fehler sind per INV-09 nie quittierbar und dürfen nach Fix+Undo
 * nie „nur in der UI“ verschwinden (#64) — die Karte bleibt sichtbar, bis der
 * Kern sie nicht mehr meldet.
 */
export function visibleFindings(findings: readonly Finding[], dismissed: readonly string[]): Finding[] {
  return findings.filter((f) => f.severity === 'error' || !dismissed.includes(dismissKey(f)));
}

/** Nur warn/info sind quittierbar; Fehler sind es nie (eine Wahrheit für alle Ansichten). */
export function isDismissible(f: Finding): boolean {
  return f.severity !== 'error';
}

/**
 * Stabile Wert-Identität für die Fix-Nachvalidierung (#66/#70): Regeln, die
 * mehrfach pro Projekt feuern (je Zeile, je Teil, je Dimension), werden über
 * diese Werte dem Original-Finding zugeordnet — die übrigen Werte (z. B. `stoff`
 * nach einer Stoffbreiten-Änderung) dürfen sich durch den Fix ändern.
 */
const FIX_TARGET_VALUE_KEYS = ['teil', 'zeile', 'seite', 'mass', 'dim'] as const;

/** Gleiches Fix-Ziel? (gleiche Regel + gleiches Subjekt + stabile Werte) */
export function isSameFixTarget(original: Finding, candidate: Finding): boolean {
  if (original.ruleId !== candidate.ruleId) return false;
  if (original.subject.kind !== candidate.subject.kind) return false;
  if (original.subject.kind === 'module' && candidate.subject.kind === 'module' && original.subject.id !== candidate.subject.id) {
    return false;
  }
  // Numerische Werte wie `teil` (M02: aktuelle Fachbreite), `mass` und
  // `dim` sind Messwerte, keine Identität. Sie ändern sich gerade bei einer
  // erfolgreichen Korrektur und dürfen deshalb das fortbestehende Ziel nicht
  // fälschlich als behoben erscheinen lassen. Textuelle Namen/IDs bleiben
  // brauchbare Diskriminatoren für mehrere Findings derselben Regel.
  const keys = FIX_TARGET_VALUE_KEYS.filter((k) => k in original.values && typeof original.values[k] !== 'number');
  return keys.every((k) => candidate.values[k] === original.values[k]);
}

/**
 * Nachvalidierung eines angewandten Fixes: Ist das ZIELPROBLEM nach dem
 * erneuten Aufbau noch vorhanden, darf der Fix nicht als Erfolg gemeldet
 * werden (#66/#70).
 */
export function fixTargetRemains(findings: readonly Finding[], original: Finding): boolean {
  return findings.some((f) => isSameFixTarget(original, f));
}

/** True when applyFix silently clamps a requested target to a different value. */
export function fixIsClamped(project: Project, fix: FixKind): boolean {
  // Prüfe die Werte direkt, ohne eine ganze Project-Kopie zu bauen. `construct`
  // läuft auch während Drag-Bewertungen; eine billige Grenzprüfung verhindert
  // dort unnötige Allocations für jedes einzelne Finding.
  switch (fix.kind) {
    case 'widenBase': {
      const current = fix.panelId
        ? project.base.panels?.find((panel) => panel.id === fix.panelId)?.widthMm
        : designView(normalizeBase(project.base)).faceW;
      if (current === undefined || fix.toMm <= current) return true;
      if (fix.panelId) return fix.toMm > PANEL_LIMITS.maxWidthMm;
      if (project.base.form === 'round') {
        const maxDepth = dimSpec('round', 'depthMm')?.max ?? 140;
        return fix.toMm > (Math.PI * maxDepth) / 2;
      }
      if (project.base.form === 'triangle') {
        const maxDepth = dimSpec('triangle', 'depthMm')?.max ?? 120;
        return fix.toMm > Math.sqrt(maxDepth ** 2 + (project.base.spineWidthMm / 2) ** 2);
      }
      return fix.toMm > (dimSpec(project.base.form, 'widthMm')?.max ?? LIMITS.baseWidthMm.max);
    }
    case 'growHeight': {
      const current = designView(normalizeBase(project.base)).faceH;
      if (fix.toMm <= current) return true;
      const maxHeight = project.base.panels?.length
        ? PANEL_LIMITS.maxHeightMm
        : dimSpec(project.base.form, 'heightMm')?.max ?? LIMITS.baseHeightMm.max;
      return fix.toMm > maxHeight;
    }
    case 'setParam': {
      const instance = project.modules.find((module) => module.id === fix.moduleId);
      if (!instance) return true;
      const current = instance.params[fix.key];
      const field = moduleDef(instance.typeId).fields.find((item) => item.key === fix.key);
      if (typeof fix.value === 'number') {
        const requested = Math.round(fix.value);
        if (current === requested) return true;
        return field?.min !== undefined && requested < field.min ||
          field?.max !== undefined && requested > field.max;
      }
      return current === fix.value;
    }
    case 'setBaseDim': {
      const requested = Math.round(fix.toMm);
      const spec = dimSpec(project.base.form, fix.key);
      return project.base[fix.key] === requested ||
        (spec?.min !== undefined && requested < spec.min) ||
        (spec?.max !== undefined && requested > spec.max);
    }
    case 'setFabricWidth':
      return project.settings.fabricWidthMm === Math.round(fix.toMm) ||
        fix.toMm < LIMITS.fabricWidthMm.min || fix.toMm > LIMITS.fabricWidthMm.max;
    case 'setCornerRadius': {
      const spec = dimSpec(project.base.form, 'cornerRadiusMm');
      return project.base.cornerRadiusMm === Math.round(fix.toMm) ||
        (spec?.min !== undefined && fix.toMm < spec.min) ||
        (spec?.max !== undefined && fix.toMm > spec.max);
    }
    case 'setSpineWidth': {
      const spec = dimSpec(project.base.form, 'spineWidthMm');
      return project.base.spineWidthMm === Math.round(fix.toMm) ||
        (spec?.min !== undefined && fix.toMm < spec.min) ||
        (spec?.max !== undefined && fix.toMm > spec.max);
    }
    default:
      return false;
  }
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
      // Panelbasiert: wächst DIE Fläche (widthMm = Σ panels bleibt erhalten).
      // Ohne `panelId` (Alt-Fixes) wächst die erste Fläche.
      const widePanels = p.base.panels !== undefined && p.base.panels.length > 0;
      if (widePanels) {
        const target = p.base.panels!.find((pp) => pp.id === fix.panelId) ?? p.base.panels![0]!;
        return touch({ ...p, base: resizeLinearPanelInBase(p.base, target.id, fix.toMm, target.heightMm) });
      }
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
      // Panelbasiert: ALLE Flächen wachsen auf mindestens `toMm` (dann ist
      // heightMm = max(panels) wieder erfüllt), gedeckelt auf PANEL_LIMITS.
      const growPanels = p.base.panels !== undefined && p.base.panels.length > 0;
      if (growPanels) {
        const to = clamp(Math.round(fix.toMm), 100, 450);
        let base = p.base;
        for (const pp of base.panels!) {
          if (pp.heightMm < to) base = resizeLinearPanelInBase(base, pp.id, pp.widthMm, to);
        }
        return touch({ ...p, base });
      }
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
      // Panelbasiert sind `widthMm`/`heightMm` ABGELEITET (Σ bzw. max) — ein
      // direktes Setzen würde die Rundum-Invarianten brechen. Flächen wachsen
      // über `widenBase`/`growHeight` bzw. die Panel-Resize-Aktionen.
      const dimIsPanelDerived =
        p.base.panels !== undefined &&
        p.base.panels.length > 0 &&
        (fix.key === 'widthMm' || fix.key === 'heightMm');
      if (dimIsPanelDerived) return p;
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
      // Formwechsel verwirft die Flächenliste — Modul-Zuordnungen (panelId)
      // und panel-lokale Koordinaten wären dann Stale-Referenzen.
      const hadPanels = Array.isArray(p.base.panels) && p.base.panels.length > 0;
      return touch({
        ...p,
        base: { ...nextDefaults, hasLining: p.base.hasLining },
        ...(hadPanels
          ? {
              modules: p.modules.map((m) => {
                if (m.panelId === undefined) return m;
                const { panelId: _p, xMm: _x, yMm: _y, ...rest } = m;
                void _p;
                void _x;
                void _y;
                return rest as Instance;
              }),
            }
          : {}),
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
      // Kanal-Auflösung (Regression C): Sortierung/Reihenfolge gilt je FLÄCHE.
      // Gleiche Seite → eigener Kanal des Moduls; Seitenwechsel → Kanal der
      // Ziel-Seite (erste/letzte Fläche).
      const channels = panelChannels(normalizeBase(p.base));
      const cur = p.modules.find((m) => m.id === fix.moduleId);
      const channelIdOf = (m: { readonly side: Side; readonly panelId?: string }): string =>
      moduleChannelKey(channels, m);
      const targetChannelId = channels
        ? cur && cur.side === fix.side
          ? channelIdOf(cur)
          : channelIdOf({ side: fix.side })
        : undefined;
      const relocated = relocateInModules(
        p.modules,
        fix.moduleId,
        fix.side,
        fix.rowId,
        fix.index,
        channels ? { channelKeyOf: channelIdOf, targetChannelId } : undefined,
      ).map((m) => {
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
