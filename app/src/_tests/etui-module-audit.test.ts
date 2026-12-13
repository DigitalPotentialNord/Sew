import { describe, expect, it } from 'vitest';
import { construct } from '../core/construction';
import { checkConstructionInvariants } from '../core/invariants';
import { MODULES } from '../core/modules';
import { buildTemplate, makeInstance, prepareProject, toFile } from '../core/project';

// Isolierte Eignungsproben, KEINE zusätzliche Ausstattung der Kollektion.
// Kein Vollständigkeitsversprechen für beliebige Parameter/Ankerkombinationen.
describe('27 Modultypen im bestehenden linearen Etui-Modell', () => {
  for (const id of ['roll-lang', 'falt-trio', 'falt-atelier'] as const) {
    for (const def of MODULES) {
      it(`${id}: ${def.id} — Geometrie, Teile, Materialherkunft und Anleitung oder korrekte Ankerablehnung`, () => {
        const source = buildTemplate(id);
        const panel = source.base.panels![id === 'roll-lang' ? 0 : 1]!;
        const instance = makeInstance(def.id, 'r1', {
          ...('breite' in def.defaults && Number(def.defaults.breite) > 140 ? { breite: 140 } : {}),
          // Sechs Ringe sind 163 mm breit: nicht in eine 150-mm-Nutzfläche zwängen.
          ...(def.id === 'M09' ? { ringe: 4 } : {}),
        });
        const project = { ...source, modules: [{ ...instance, panelId: panel.id }] };
        const c = construct(project);
        expect(prepareProject(toFile(project), { mode: 'strict', checkInvariants: true }).ok).toBe(true);
        const blocked = def.id === 'M26' || (id === 'roll-lang' && ['M08', 'M20', 'M22', 'M23', 'M24', 'M25'].includes(def.id));
        expect(c.findings.filter(f => f.severity === 'error').map(f => f.ruleId)).toEqual(blocked ? ['V-G-35'] : []);
        if (blocked) return; // bewusst abgelehnte Konfiguration, kein Eignungsnachweis
        expect(checkConstructionInvariants(project, c)).toEqual([]);
        const placed = c.modules[0]!;
        if (!placed.exterior) {
          expect(placed.panelId).toBe(panel.id);
          expect(placed.rect.x).toBeGreaterThanOrEqual(panel.widthMm * (id === 'roll-lang' ? 0 : 1) + 10);
          expect(placed.rect.x + placed.rect.w).toBeLessThanOrEqual(panel.widthMm * (id === 'roll-lang' ? 1 : 2) - 10);
          expect(placed.rect.y).toBeGreaterThanOrEqual(10);
          expect(placed.rect.y + placed.rect.h).toBeLessThanOrEqual(panel.heightMm - 10);
        }
        expect(c.pieces.filter(p => p.sourceModuleId === instance.id).length).toBeGreaterThan(0);
        expect(c.operations.filter(o => o.moduleId === instance.id).length).toBeGreaterThan(0);
        expect(c.materials.some(m => m.sources.some(s => s.startsWith(`${instance.id}:`)))).toBe(true);
      });
    }
  }
});
