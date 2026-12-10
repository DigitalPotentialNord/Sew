import { describe, expect, it } from 'vitest';
import { construct } from '../core/construction';
import { applyFix } from '../core/fixes';
import { designView, normalizeBase } from '../core/forms';
import { addLinearPanelToBase } from '../core/panels';
import { blankProject, buildTemplate, fromFile, toFile } from '../core/project';
import type { Project } from '../core/construction';

/**
 * Reiseetui-Regressionen A–D (Phase 1):
 *  A — Roll-up-Breite wurde verdoppelt (260 → 520).
 *  B — Panel-Projekte mit Flächensumme > 600 wurden beim Import verworfen.
 *  C — layout()/Placement ignorierten `panelId` (side-/rightOrigin-basiert).
 *  D — Einzelmatte bekam eine Mittellinie (mat()-Rückenlinie).
 */
describe('Reiseetui-Regressionen A–D', () => {
  it('A: Roll-up-Etui verdoppelt die Breite nicht und hat keine Mittellinie (D)', () => {
    const p = buildTemplate('reise-schmuck-rolle');
    expect(p.base.widthMm).toBe(260);

    const d = designView(normalizeBase(p.base));
    expect(d.bookW).toBe(260);
    expect(d.faceW).toBe(260);
    // Eine Matte: keine zweite Hälfte, kein Falz-/Rückenstreifen.
    expect(d.rightOrigin).toBe(260);
    expect(d.spineW).toBe(0);

    const c = construct(p);
    const panel = c.pieces.find((x) => x.id === 'panel-aussen')!;
    expect(panel.netRect.w).toBe(260);
    // D: keine Mittellinie/Rückenlinie auf der Einzelmatte.
    expect(panel.spineLines ?? []).toHaveLength(0);
    // Kein Phantom-Überlauf über die halbierte Breite hinaus.
    for (const m of c.modules) {
      if (m.exterior) continue;
      expect(m.rect.x + m.rect.w).toBeLessThanOrEqual(260 + 0.5);
    }
  });

  it('B: große Flächensummen überleben Export → Import (alter Formdims-Loop verwarf > 600)', () => {
    let base = blankProject().base;
    base = addLinearPanelToBase(base, 'right', { widthMm: 450, heightMm: 300 });
    base = addLinearPanelToBase(base, 'right', { widthMm: 450, heightMm: 300 });
    base = addLinearPanelToBase(base, 'right', { widthMm: 450, heightMm: 300 });
    // Σ = 240 (Fallback-Einzelpanel) + 450 + 450 + 450 = 1590 > altes Max 600.
    expect(base.widthMm).toBe(1590);
    expect(base.heightMm).toBe(300);

    const p: Project = { ...blankProject(), base };
    const round = fromFile(toFile(p));
    expect(round.ok).toBe(true);

    // Rundum-Invarianten sind Pflicht: widthMm ≠ Σ wird abgelehnt.
    const bad: Project = { ...p, base: { ...base, widthMm: 600 } };
    expect(fromFile(toFile(bad)).ok).toBe(false);
  });

  it('C: layout() platziert Module flächenrelativ über panelId (Mittelfläche, Weltkoordinaten)', () => {
    const p = buildTemplate('buch-cover');
    // Buchrücken-Fläche (80 mm) bei x=160..240 — Modul dorthin zwingen.
    const target = p.modules[0]!;
    const assigned: Project = {
      ...p,
      modules: p.modules.map((m) => (m.id === target.id ? { ...m, panelId: 'panel-2' } : m)),
    };
    const c = construct(assigned);
    const pm = c.modules.find((m) => m.instanceId === target.id)!;
    expect(pm.panelId).toBe('panel-2');
    // Cursor beginnt am linken Rand DER FLÄCHE (+ Nahtzugabe-Rand):
    expect(pm.rect.x).toBe(160 + 10);

    // Rechtsseitige Module packen auf der letzten Fläche (x = 240 + Rand).
    const rightOne = c.modules.find((m) => m.side === 'right' && m.instanceId !== target.id)!;
    expect(rightOne.rect.x).toBe(240 + 10);

    // V-G-01 meldet den Überlauf pro Fläche — mit dem FLÄCHENNAMEN.
    const vg01 = c.findings.find(
      (f) => f.ruleId === 'V-G-01' && f.severity === 'error' && f.values.seite === 'Buchrücken',
    );
    expect(vg01).toBeDefined();

    // Freie Positionierung: xMm ist panel-relativ (160 + 20 = 180, nicht 0/240).
    const freeSrc = p.modules.find((m) => m.id !== target.id)!;
    const freeAssigned: Project = {
      ...p,
      modules: p.modules.map((m) =>
        m.id === freeSrc.id
          ? { ...m, panelId: 'panel-2', xMm: 20, yMm: 20 }
          : m,
      ),
    };
    const fc = construct(freeAssigned);
    const fpm = fc.modules.find((m) => m.instanceId === freeSrc.id)!;
    expect(fpm.freePositioned).toBe(true);
    expect(fpm.rect.x).toBe(160 + 20);
    expect(fpm.rect.y).toBe(20);
  });

  it('D: Falt-Projekte tragen genau eine Falzkante je Flächengrenze ( spineLines = Panels − 1 )', () => {
    const strick = construct(buildTemplate('strick-falt-etui'));
    const strickPanel = strick.pieces.find((x) => x.id === 'panel-aussen')!;
    expect(strickPanel.spineLines ?? []).toHaveLength(1);

    const buch = construct(buildTemplate('buch-cover'));
    const buchPanel = buch.pieces.find((x) => x.id === 'panel-aussen')!;
    expect(buchPanel.spineLines ?? []).toHaveLength(2);

    // Einzelmatte (Roll) hat weiterhin keine Linie — siehe Test A.
    const roll = construct(buildTemplate('pinsel-rolle'));
    const rollPanel = roll.pieces.find((x) => x.id === 'panel-aussen')!;
    expect(rollPanel.spineLines ?? []).toHaveLength(0);
  });

  it('Fix widenBase wächst DIE Ziel-Fläche und hält widthMm = Σ panels', () => {
    const p = buildTemplate('buch-cover');
    const target = p.modules[0]!;
    const assigned: Project = {
      ...p,
      modules: p.modules.map((m) => (m.id === target.id ? { ...m, panelId: 'panel-2' } : m)),
    };
    const c = construct(assigned);
    const fix = c.findings.find(
      (f) => f.ruleId === 'V-G-01' && f.severity === 'error' && f.fix?.kind === 'widenBase',
    )?.fix;
    expect(fix).toBeDefined();
    expect(fix).toMatchObject({ kind: 'widenBase', panelId: 'panel-2' });

    const fixed = applyFix(assigned, fix!);
    const panels = fixed.base.panels!;
    expect(panels.find((pp) => pp.id === 'panel-2')!.widthMm).toBeGreaterThan(80);
    expect(panels.find((pp) => pp.id === 'panel-1')!.widthMm).toBe(160);
    expect(panels.find((pp) => pp.id === 'panel-3')!.widthMm).toBe(160);
    // Rundum-Invarianten: widthMm = Σ, heightMm = max.
    expect(fixed.base.widthMm).toBe(panels.reduce((s, pp) => s + pp.widthMm, 0));
    expect(fixed.base.heightMm).toBe(Math.max(...panels.map((pp) => pp.heightMm)));
    // Das Projekt bleibt importierbar.
    expect(fromFile(toFile(fixed)).ok).toBe(true);
  });
});
