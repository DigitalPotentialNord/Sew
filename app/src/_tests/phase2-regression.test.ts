/**
 * Phase-2-Regressionstests (Audit 03, R-01…R-15 teilweise) zu:
 *   #62 Operationsgraph, #63/#53 Export-Gate & Stoffbreiten-Fälle,
 *   #69 Invarianten-Hebel, #60/#61 P0-Nähfeld-Kollisionen (M-57/M-58),
 *   R-10 tote Regel V-G-04, R-11 findingKey-Stabilität, R-13 ID-Unabhängigkeit.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { construct, type Project } from '../core/construction';
import { blankProject, buildTemplate, makeInstance } from '../core/project';
import { buildPrintHtml, canExport, invalidSheetPlans, type PrintStrings } from '../core/export';
import { dismissKey, findingKey, visibleFindings } from '../core/fixes';
import { assertConstructionInvariants, checkConstructionInvariants } from '../core/invariants';

const settings400 = { seamAllowanceMm: 10, fabricWidthMm: 400, unit: 'mm' } as const;

const smallProject = (mods: ReturnType<typeof makeInstance>[], width = 150, height = 150): Project => {
  const base = blankProject('phase2');
  return {
    ...base,
    base: { ...base.base, widthMm: width, heightMm: height },
    modules: mods,
  };
};

describe('R-01/R-02: Operationsgraph — Endkontrolle nach allen Montagen (#62)', () => {
  const attachOps = new Set(['attach-button', 'attach-snap']);

  it.each(['schmuck', 'makeup', 'strick'] as const)('Vorlage %s: final-check ist der letzte Schritt', (tpl) => {
    const c = construct(buildTemplate(tpl));
    const finalOp = c.operations.find((o) => o.kind === 'final-check');
    expect(finalOp).toBeDefined();
    expect(finalOp!.index).toBe(c.operations.length);
    const lastAttach = Math.max(0, ...c.operations.filter((o) => attachOps.has(o.kind)).map((o) => o.index));
    expect(finalOp!.index).toBeGreaterThan(lastAttach);
  });

  it('M08-only: attach-button liegt vor der Endkontrolle', () => {
    const p = smallProject([{ ...makeInstance('M08', 'r1'), id: 'm1' }]);
    const c = construct(p);
    const attach = c.operations.find((o) => o.kind === 'attach-button');
    const fin = c.operations.find((o) => o.kind === 'final-check');
    expect(attach).toBeDefined();
    expect(fin).toBeDefined();
    expect(fin!.index).toBeGreaterThan(attach!.index);
    expect(fin!.index).toBe(c.operations.length);
  });

  it('INV-08 meldet final-check VOR einer Montage (Mutationsfall)', () => {
    const p = buildTemplate('schmuck');
    const c = construct(p);
    const finIdx = c.operations.findIndex((o) => o.kind === 'final-check');
    const attachIdx = c.operations.findIndex((o) => attachOps.has(o.kind));
    expect(attachIdx).toBeGreaterThanOrEqual(0);
    // Mutation: Endkontrolle vor die erste Montage schieben.
    const ops = [...c.operations];
    const [fin] = ops.splice(finIdx, 1);
    ops.splice(attachIdx, 0, fin!);
    const reindexed = ops.map((o, i) => ({ ...o, index: i + 1 }));
    const tampered = { ...c, operations: reindexed };
    const violations = checkConstructionInvariants(p, tampered);
    expect(violations.some((v) => v.code === 'INV-08' && v.message.includes('V-O-03'))).toBe(true);
  });

  it('INV-08 meldet final-check, wenn sie nicht die letzte Operation ist', () => {
    const p = buildTemplate('schmuck');
    const c = construct(p);
    const ops = [...c.operations];
    const fin = ops.pop()!;
    ops.splice(Math.max(0, ops.length - 2), 0, fin); // vor die letzten beiden schieben
    const reindexed = ops.map((o, i) => ({ ...o, index: i + 1 }));
    const violations = checkConstructionInvariants(p, { ...c, operations: reindexed });
    expect(violations.some((v) => v.code === 'INV-08' && v.message.includes('V-O-04'))).toBe(true);
  });

  it('R-13: Operationsreihenfolge ist unabhängig von Modul-IDs', () => {
    const p = buildTemplate('makeup');
    const swapped: Project = {
      ...p,
      modules: p.modules.map((m, i) => ({ ...m, id: `other-${p.modules.length - i}` })),
    };
    const typeOf = (proj: Project, id?: string): string =>
      id ? (proj.modules.find((m) => m.id === id)?.typeId ?? id) : '-';
    const a = construct(p).operations.map((o) => `${o.kind}:${typeOf(p, o.moduleId)}`);
    const b = construct(swapped).operations.map((o) => `${o.kind}:${typeOf(swapped, o.moduleId)}`);
    expect(b).toEqual(a);
  });
});

describe('#63/R-03: Vier Stoffbreiten-Fälle und verbindliches Export-Gate', () => {
  it('Fall A (passt nicht auf die Bahn): strick@400 → V-G-12 error, Plan ungültig, Export gesperrt', () => {
    const p: Project = { ...buildTemplate('strick'), settings: { ...settings400 } };
    const c = construct(p);
    const v12 = c.findings.filter((f) => f.ruleId === 'V-G-12');
    expect(v12.length).toBeGreaterThanOrEqual(1);
    expect(v12[0]!.severity).toBe('error');
    expect(v12[0]!.dismissible).toBe(false);
    expect(c.fabricPlan?.valid).toBe(false);
    expect(invalidSheetPlans(c)).toContain('fabric');
    expect(canExport(c).ok).toBe(false);
    expect(c.evaluation.verdict).toBe('blocked');
    // R-06-Alternative: Auch bei duplizierten Stück-IDs wird JEDE überbreite
    // Instanz erkannt (nameKey-basiert, nicht id-basiert).
    const teile = v12.map((f) => f.values.teil);
    expect(teile).toContain('piece.panel-aussen');
    expect(teile).toContain('piece.panel-futter');
  });

  it('Fall B (nicht auf die Nutzbreite): w ∈ (Nutz, Bahn] → V-G-38 error, kein V-G-12', () => {
    // Bahn 400, NZ 10 → Nutz 392. M01-Fach: Zuschnitt 395 × 402 — keine
    // Orientierung liegt in der Nutzbreite, aber die Bahn selbst wäre groß genug.
    const p = smallProject([
      { ...makeInstance('M01', 'r1'), id: 'm1', params: { ...makeInstance('M01', 'r1').params, breite: 375, hoehe: 372 } },
    ]);
    const c = construct({ ...p, settings: { ...settings400 } });
    const v38 = c.findings.find((f) => f.ruleId === 'V-G-38');
    expect(v38).toBeDefined();
    expect(v38!.severity).toBe('error');
    expect(v38!.dismissible).toBe(false);
    expect(v38!.values.breite).toBe(395);
    expect(v38!.values.nutz).toBe(392);
    expect(v38!.values.stoff).toBe(400);
    expect(v38!.fix?.kind).toBe('setFabricWidth');
    // Die Unterscheidung zu Fall A: Die Bahn reicht (400 ≥ 395) — es fehlt
    // nur die Nutzbreite. V-G-12 bleibt deshalb unberührt.
    expect(c.findings.some((f) => f.ruleId === 'V-G-12')).toBe(false);
    // Keine Orientierung passt in die Nutzbreite → der Plan ist ungültig.
    expect(c.fabricPlan?.valid).toBe(false);
    expect(canExport(c).ok).toBe(false);
  });

  it('Fall C (gültig, aber ungünstig): V-G-23-Warnung blockiert den Export nicht', () => {
    // Zwei M15 mit 2 mm Abstand: Nähte überlappen (Warnung), Netze nicht.
    const p = blankProject('fall-c');
    const c = construct({
      ...p,
      modules: [
        { ...makeInstance('M15', 'r1'), id: 'a', xMm: 20, yMm: 20 },
        { ...makeInstance('M15', 'r1'), id: 'b', xMm: 82, yMm: 20 },
      ],
    });
    const warn = c.findings.find((f) => f.ruleId === 'V-G-23');
    expect(warn).toBeDefined();
    expect(warn!.severity).toBe('warn');
    expect(c.fabricPlan?.valid).toBe(true);
    expect(c.metrics.errorCount).toBe(0);
    expect(canExport(c).ok).toBe(true);
    expect(c.evaluation.verdict).toBe('caution');
  });

  it('Fall D (nicht platzierbar): V-G-20 feuert hart, sobald ein Einlageteil die Nutzbreite reißt', () => {
    // Einlagen-Bahn 900, NZ 10 → Nutz 882. fach-einlage = 895 mm.
    const p = smallProject([{ ...makeInstance('M01', 'r1'), id: 'm1', params: { ...makeInstance('M01', 'r1').params, breite: 895 } }]);
    const c = construct({ ...p, settings: { seamAllowanceMm: 10, fabricWidthMm: 900, unit: 'mm' } });
    const v20 = c.findings.find((f) => f.ruleId === 'V-G-20');
    expect(v20).toBeDefined();
    expect(v20!.severity).toBe('error');
    expect(v20!.values.breite).toBe(895);
    expect(v20!.values.einlage).toBe(c.fabricPlans.interfacing?.fabricWidthMm);
    expect(v20!.values.nutz).toBe(c.fabricPlans.interfacing?.usableWidthMm);
    expect(canExport(c).ok).toBe(false);
  });

  it('#53: ungültige Stoffpläne zeigen keine Kaufmenge an', () => {
    const p: Project = { ...buildTemplate('strick'), settings: { ...settings400 } };
    const c = construct(p);
    const fabric = c.materials.find((m) => m.kind === 'fabric')!;
    const lining = c.materials.find((m) => m.kind === 'lining')!;
    expect(fabric.display).toBe('nicht platzierbar auf 400 mm Bahn');
    expect(lining.display).toBe('nicht platzierbar auf 400 mm Bahn');
    // Gültige Pläne weiterhin mit ehrlicher Meterzahl.
    const ok = construct(buildTemplate('schmuck'));
    const fabricOk = ok.materials.find((m) => m.kind === 'fabric')!;
    expect(fabricOk.display).toMatch(/^\d,\d{2} m Meterware$/);
  });

  it('#53: der Druck-Plan verzichtet bei ungültigem Plan auf die Kaufempfehlung', () => {
    const strings: PrintStrings = {
      title: 'Schnittmuster & Anleitung',
      projectLabel: 'Projekt',
      materialLabel: 'Materialliste',
      cutLabel: 'Zuschnitt',
      pageMapLabel: 'Seitenplan',
      instructionsLabel: 'Nähanleitung',
      calibrationLabel: '50 mm Prüfmaß',
      calibrationHint: '100 % Maßstab drucken',
      seamAllowance: 'Nahtzugabe',
      piece: 'Teile',
      count: 'Anzahl',
      size: 'Maß',
      sizeOpen: 'Aufgeschlagen',
      sizeFlap: 'Innenfläche',
      grain: 'Fadenlauf',
      glue: 'Kleben',
      warning: 'Hinweise',
      step: 'Schritt',
      materialExact: 'exakt',
      materialEstimated: 'Richtwert',
      footer: 'Organizer Studio',
      legend: 'Legende',
    };
    const bad: Project = { ...buildTemplate('strick'), settings: { ...settings400 } };
    const htmlBad = buildPrintHtml(construct(bad), 'X', strings, [], [], []);
    expect(htmlBad).toContain('Stoffplan ungültig');
    expect(htmlBad).not.toContain('Kaufempfehlung');
    const htmlOk = buildPrintHtml(construct(buildTemplate('schmuck')), 'X', strings, [], [], []);
    expect(htmlOk).toContain('Kaufempfehlung');
  });
});

describe('#69: Invarianten-Hebel — unabhängig von anderen Findings', () => {
  it('INV-13: ungültiger Stoffplan sperrt auch ohne Error-Findings', () => {
    const p: Project = { ...buildTemplate('strick'), settings: { ...settings400 } };
    const c = construct(p);
    expect(c.fabricPlan?.valid).toBe(false);
    // Mutationsfall: Findings und Bewertung „repariert“ — der Plan bleibt ungültig.
    const tampered = {
      ...c,
      findings: c.findings.filter((f) => !['V-G-12', 'V-G-38'].includes(f.ruleId)),
      evaluation: { ...c.evaluation, verdict: 'approved' as const, grade: 'A+' as const, score: 97 },
    };
    const violations = checkConstructionInvariants(p, tampered);
    expect(violations.some((v) => v.code === 'INV-13')).toBe(true);
  });

  it('INV-15: stille Überlappung wird auch bei vorhandenen anderen Fehlern gemeldet', () => {
    const p = buildTemplate('schmuck');
    const c = construct(p);
    expect(c.metrics.errorCount).toBe(0);
    const left = c.modules.filter((m) => !m.exterior && !m.freePositioned && m.side === 'left');
    expect(left.length).toBeGreaterThanOrEqual(2);
    const [a, b] = left;
    const tamperedMods = c.modules.map((m) =>
      m.instanceId === a!.instanceId ? { ...m, rect: { ...m.rect, x: b!.rect.x, y: b!.rect.y } } : m,
    );
    const tampered = {
      ...c,
      modules: tamperedMods,
      // Beliebiger, NICHT deckender Fehler — früher hat errCount>0 alles maskiert.
      findings: [...c.findings, { ruleId: 'V-G-05', severity: 'error' as const, subject: { kind: 'panel' as const }, values: { radius: 1, nz: 10 }, fix: undefined, dismissible: false }],
    };
    const violations = checkConstructionInvariants(p, tampered);
    expect(violations.some((v) => v.code === 'INV-15' && v.message.includes('Überlappung'))).toBe(true);
  });

  it('INV-16/17: stiller Überlauf wird auch bei vorhandenen anderen Fehlern gemeldet', () => {
    const p = buildTemplate('schmuck');
    const c = construct(p);
    const target = c.modules.find((m) => !m.exterior && !m.freePositioned && m.side === 'left')!;
    const tampered = {
      ...c,
      modules: c.modules.map((m) =>
        m.instanceId === target.instanceId ? { ...m, rect: { ...m.rect, w: (m.rect.w + 400) as typeof m.rect.w } } : m,
      ),
      findings: [...c.findings, { ruleId: 'V-G-05', severity: 'error' as const, subject: { kind: 'panel' as const }, values: { radius: 1, nz: 10 }, fix: undefined, dismissible: false }],
    };
    const violations = checkConstructionInvariants(p, tampered);
    expect(violations.some((v) => v.code === 'INV-16')).toBe(true);
  });
});

describe('R-04/R-05: P0-Nähfeld-Kollisionen M-57/M-58 (#60/#61) bleiben erkannt-behoben', () => {
  it('M-57: 2× M01 (inhaltTiefe 25) auf 240×200 — Footprint trägt das Netz, keine Kollision', () => {
    const base = blankProject('m57');
    const m01 = makeInstance('M01', 'r1');
    const p: Project = {
      ...base,
      base: { ...base.base, widthMm: 240, heightMm: 200 },
      rows: [{ id: 'r1', name: 'Zeile 1' }],
      modules: [
        { ...m01, id: 'm1', params: { ...m01.params, inhaltTiefe: 25 } },
        { ...makeInstance('M01', 'r1'), id: 'm2', params: { ...m01.params, inhaltTiefe: 25 } },
      ],
    };
    const c = construct(p);
    // Footprint muss das Netzmesser der Teile tragen (sonst ragen die
    // Netz-Rechtecke wie im Originale um 25 mm über die Nachbarn).
    for (const pc of c.pieces.filter((x) => x.kind === 'cut' && x.id === 'fach' && x.sourceModuleId)) {
      const m = c.modules.find((x) => x.instanceId === pc.sourceModuleId)!;
      expect(m.rect.w).toBeGreaterThanOrEqual(pc.netW);
      expect(m.rect.h).toBeGreaterThanOrEqual(pc.netH);
    }
    const [m1, m2] = c.modules;
    const overlapX = Math.min(m1!.rect.x + m1!.rect.w, m2!.rect.x + m2!.rect.w) - Math.max(m1!.rect.x, m2!.rect.x);
    const overlapY = Math.min(m1!.rect.y + m1!.rect.h, m2!.rect.y + m2!.rect.h) - Math.max(m1!.rect.y, m2!.rect.y);
    expect(overlapX <= 0 || overlapY <= 0).toBe(true);
    assertConstructionInvariants(p, c);
    // Zulässige Konstruktion bleibt exportierbar (kein unnötiges Blockieren).
    expect(canExport(c).ok).toBe(true);
  });

  it('M-58: 2× M04 in zwei Zeilen — Footprint-Höhe trägt das Netz, keine Kollision', () => {
    const base = blankProject('m58');
    const p: Project = {
      ...base,
      base: { ...base.base, widthMm: 240, heightMm: 200 },
      rows: [
        { id: 'r1', name: 'Zeile 1' },
        { id: 'r2', name: 'Zeile 2' },
      ],
      modules: [
        { ...makeInstance('M04', 'r1'), id: 'm1' },
        { ...makeInstance('M04', 'r2'), id: 'm2' },
      ],
    };
    const c = construct(p);
    for (const pc of c.pieces.filter((x) => x.kind === 'cut' && x.id === 'elastik-traeger' && x.sourceModuleId)) {
      const m = c.modules.find((x) => x.instanceId === pc.sourceModuleId)!;
      expect(m.rect.w).toBeGreaterThanOrEqual(pc.netW);
      expect(m.rect.h).toBeGreaterThanOrEqual(pc.netH);
    }
    const [m1, m2] = c.modules;
    const overlapY = Math.min(m1!.rect.y + m1!.rect.h, m2!.rect.y + m2!.rect.h) - Math.max(m1!.rect.y, m2!.rect.y);
    expect(overlapY).toBeLessThanOrEqual(0);
    assertConstructionInvariants(p, c);
    expect(canExport(c).ok).toBe(true);
  });
});

describe('R-10/R-11: tote Regel V-G-04 und stabile findingKeys', () => {
  it('R-10: evaluation.ts ruft die tote Regel V-G-04 nicht mehr ab', () => {
    const src = readFileSync(join(__dirname, '../core/evaluation.ts'), 'utf8');
    expect(src).not.toMatch(/hasRule\('V-G-04'\)/);
  });

  it('R-11: findingKey rundet Floats — Quittierungen bleiben über Rundungen stabil', () => {
    const base = { ruleId: 'V-G-07', severity: 'warn' as const, subject: { kind: 'panel' as const }, fix: undefined, dismissible: true };
    const a = findingKey({ ...base, values: { zeile: 'Z1', pct: 10.001 } });
    const b = findingKey({ ...base, values: { zeile: 'Z1', pct: 10.004 } });
    const c = findingKey({ ...base, values: { zeile: 'Z1', pct: 10.006 } });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    // Sichtbarkeit: Fehler sind nie quittierbar, Warnungen schon.
    const err = { ...base, ruleId: 'V-G-12', severity: 'error' as const, values: { teil: 'piece.panel-aussen' }, dismissible: false };
    const visible = visibleFindings(
      [err, { ...base, values: { zeile: 'Z1', pct: 10.001 } }],
      [dismissKey(err), dismissKey({ ...base, values: { zeile: 'Z1', pct: 10.004 } })],
    );
    expect(visible.map((f) => f.ruleId)).toEqual(['V-G-12']);
  });
});

describe('R-15: Regel-Abdeckung im Phase-2-Korpus (Ersatzkriterium ohne Stryker)', () => {
  it('Der Korpus feuert die Kernregeln mit mindestens einem Positivfall', () => {
    const fired = new Set<string>();
    const collect = (p: Project): void => {
      for (const f of construct(p).findings) fired.add(f.ruleId);
    };
    collect(buildTemplate('schmuck'));
    collect(buildTemplate('makeup'));
    collect(buildTemplate('strick'));
    collect({ ...buildTemplate('strick'), settings: { ...settings400 } });
    const m01 = makeInstance('M01', 'r1');
    const stageB = smallProject([{ ...m01, id: 'm1', params: { ...m01.params, breite: 375, hoehe: 372 } }], 150, 150);
    collect({ ...stageB, settings: { ...settings400 } });
    const p2 = smallProject([{ ...m01, id: 'm1', params: { ...m01.params, breite: 895 } }]);
    collect({ ...p2, settings: { seamAllowanceMm: 10, fabricWidthMm: 900, unit: 'mm' } });
    const overlap = blankProject('ov');
    collect({
      ...overlap,
      modules: [
        { ...makeInstance('M15', 'r1'), id: 'a', xMm: 20, yMm: 20 },
        { ...makeInstance('M15', 'r1'), id: 'b', xMm: 40, yMm: 30 },
      ],
    });
    const bounds = blankProject('bo');
    collect({ ...bounds, modules: [{ ...makeInstance('M15', 'r1'), id: 'a', xMm: 2, yMm: 20 }] });
    const noClosure = blankProject('nc');
    collect({ ...noClosure, modules: [{ ...makeInstance('M01', 'r1'), id: 'a' }] });

    // V-G-08 hat seinen Positivfall in fix-suggestions.test.ts.
    const required = ['V-G-10', 'V-G-12', 'V-G-20', 'V-G-21', 'V-G-22', 'V-G-38'];
    const missing = required.filter((r) => !fired.has(r));
    expect(missing, `ohne Positivfall: ${missing.join(', ')}`).toEqual([]);
  });
});
