/** Focused regressions for mathematically derived and limit-safe fixes (#66/#68). */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { construct, SCHEMA_VERSION, type Instance, type Project } from '../core/construction';
import { applyFix, fixTargetRemains } from '../core/fixes';
import { makeInstance } from '../core/project';

const project = (
  modules: readonly Instance[],
  widthMm = 240,
  heightMm = 240,
  rows: readonly { id: string; name: string }[] = [{ id: 'r1', name: 'Zeile 1' }],
): Project => ({
  schemaVersion: SCHEMA_VERSION,
  id: 'fix-regression',
  name: 'Fix regression',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  base: { form: 'book', widthMm, heightMm, spineWidthMm: 32, cornerRadiusMm: 16, hasLining: false },
  rows,
  modules,
  settings: { seamAllowanceMm: 10, fabricWidthMm: 1400, unit: 'mm' },
});

const finding = (p: Project, ruleId: string) => construct(p).findings.find((item) => item.ruleId === ruleId);

describe('Issue #66 — Ziele aus vollständiger Regelbedingung berechnen', () => {
  it('M05 berechnet die größte zulässige Schlaufenanzahl statt pauschal eins abzuziehen', () => {
    // M05-Footprint: anzahl × (bandbreite + 16) + 16 = 196 mm.
    // 150 mm Nutzbreite nimmt höchstens 3 Schlaufen auf; 4 (160 mm) wäre
    // weiterhin fehlerhaft — genau der alte 5 → 4 Gegenbeispiel-Fehler.
    const p = project([makeInstance('M05', 'r1', { anzahl: 5, bandbreite: 20 })], 170, 200);
    const before = finding(p, 'V-M05-01')!;
    expect(before).toBeDefined();
    expect(before.fix).toMatchObject({ kind: 'setParam', key: 'anzahl', value: 3 });
    const after = construct(applyFix(p, before.fix!));
    expect(after.findings.some((item) => item.ruleId === 'V-M05-01')).toBe(false);
  });

  it('das dokumentierte 5 → 4-Gegenbeispiel bleibt als ungelöst erkannt', () => {
    const p = project([makeInstance('M05', 'r1', { anzahl: 5, bandbreite: 20 })], 170, 200);
    const original = finding(p, 'V-M05-01')!;
    const badCandidate = construct(applyFix(p, { kind: 'setParam', moduleId: original.subject.kind === 'module' ? original.subject.id : '', key: 'anzahl', value: 4 }));
    const remaining = badCandidate.findings.find((item) => item.ruleId === 'V-M05-01')!;
    expect(remaining).toBeDefined();
    expect(remaining.values.breite).not.toBe(original.values.breite);
    expect(fixTargetRemains(badCandidate.findings, original)).toBe(true);
  });

  it('M05 löst die Breiten-Ungleichung für viele Nutzbreiten exakt (Property)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 60, max: 260 }), fc.integer({ min: 2, max: 6 }), (usable, count) => {
        const baseWidth = usable + 20;
        const p = project([makeInstance('M05', 'r1', { anzahl: count, bandbreite: 20 })], baseWidth, 220);
        const f = finding(p, 'V-M05-01');
        if (!f?.fix) return;
        const after = construct(applyFix(p, f.fix));
        expect(after.findings.some((item) => item.ruleId === 'V-M05-01')).toBe(false);
      }),
      { numRuns: 80 },
    );
  });

  it('M02: 12 Fächer → exakt 5 bei Breite 100 mm; Stege zählen zur Mindestteilung', () => {
    const p = project([makeInstance('M02', 'r1', { breite: 100, sections: 12, steg: 5 })], 140, 220);
    const before = finding(p, 'V-M02-01')!;
    expect(before).toBeDefined();
    expect(before.fix).toMatchObject({ kind: 'setParam', key: 'sections', value: 5 });
    const after = construct(applyFix(p, before.fix!));
    expect(after.findings.some((item) => item.ruleId === 'V-M02-01')).toBe(false);
  });

  it('M02 leitet das Ziel aus Fachbreite und Stegbreite ab, nicht nur aus sections', () => {
    for (const [breite, steg] of [[100, 5], [120, 10], [160, 0]] as const) {
      const p = project([makeInstance('M02', 'r1', { breite, sections: 12, steg })], 200, 240);
      const f = finding(p, 'V-M02-01');
      if (!f?.fix) continue;
      const after = construct(applyFix(p, f.fix));
      expect(after.findings.some((item) => item.ruleId === 'V-M02-01')).toBe(false);
    }
  });

  it('mehrere gleichzeitige Findings bleiben unterscheidbar und ein Fix beseitigt nur sein Ziel', () => {
    const p = project([
      makeInstance('M02', 'r1', { breite: 100, sections: 12, steg: 5 }),
      makeInstance('M05', 'r1', { anzahl: 5, bandbreite: 20 }),
    ], 250, 240);
    const before = construct(p);
    const m02 = before.findings.find((item) => item.ruleId === 'V-M02-01')!;
    const m05 = before.findings.find((item) => item.ruleId === 'V-M05-01')!;
    expect(m02.fix).toBeDefined();
    expect(m05.fix).toBeDefined();
    const afterM02 = construct(applyFix(p, m02.fix!));
    expect(afterM02.findings.some((item) => item.ruleId === 'V-M02-01')).toBe(false);
    expect(afterM02.findings.some((item) => item.ruleId === 'V-M05-01')).toBe(true);
  });
});

describe('Issue #68 — keine geklemmten/wirkungslosen Fix-Angebote', () => {
  it('V-G-01 verbirgt einen 1060-mm-Fix bei 600-mm-LIMITS', () => {
    const p = project([
      makeInstance('M01', 'r1', { breite: 520 }),
      makeInstance('M01', 'r1', { breite: 520 }),
    ], 600, 220);
    const f = finding(p, 'V-G-01');
    expect(f).toBeDefined();
    expect(f?.fix).toBeUndefined();
    expect(f?.values.belegt).toBe(1040);
  });

  it('V-G-13 verbirgt growHeight oberhalb des zulässigen Formmaximums', () => {
    const rows = [{ id: 'r1', name: 'Zeile 1' }, { id: 'r2', name: 'Zeile 2' }];
    const p = project([
      makeInstance('M01', 'r1', { breite: 60, hoehe: 300 }),
      makeInstance('M01', 'r2', { breite: 60, hoehe: 300 }),
    ], 200, 580, rows);
    const f = finding(p, 'V-G-13');
    expect(f).toBeDefined();
    expect(f?.fix).toBeUndefined();
  });

  it('ein innerhalb der Grenze erreichbares Wachstum wird weiterhin angeboten und beseitigt den Überlauf', () => {
    const rows = [{ id: 'r1', name: 'Zeile 1' }, { id: 'r2', name: 'Zeile 2' }];
    const p = project([
      makeInstance('M01', 'r1', { breite: 60, hoehe: 100 }),
      makeInstance('M01', 'r2', { breite: 60, hoehe: 100 }),
    ], 200, 180, rows);
    const f = finding(p, 'V-G-13');
    expect(f?.fix).toMatchObject({ kind: 'growHeight' });
    const after = construct(applyFix(p, f!.fix!));
    expect(after.findings.some((item) => item.ruleId === 'V-G-13')).toBe(false);
  });

  it('wenn Modulparameter nicht reichen, wird nur eine wirksame Basisverbreiterung angeboten', () => {
    const p = project([makeInstance('M05', 'r1', { anzahl: 6, bandbreite: 50 })], 90, 220);
    const f = finding(p, 'V-M05-01');
    expect(f?.fix).toMatchObject({ kind: 'widenBase' });
    const after = construct(applyFix(p, f!.fix!));
    expect(after.findings.some((item) => item.ruleId === 'V-M05-01')).toBe(false);
  });
});
