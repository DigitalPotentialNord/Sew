/**
 * Regressionstests für die strukturelle Geometrie-Korrektur (#60, #61, #89, #122).
 *
 * Die expliziten Fälle sind die minimierten Gegenbeispiele aus den Issues.
 * Ergänzende fast-check-Properties verwenden feste Seeds; die Sweeps decken
 * die fachlichen Grenzen zusätzlich vollständig ab.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { construct, occupied, type Project } from '../core/construction';
import { FORM_IDS, normalizeBase } from '../core/forms';
import { intersection, mm } from '../core/geometry';
import { industrialSpec, rotateEdgeAllowances } from '../core/industrial';
import { MODULES, moduleDef } from '../core/modules';
import { moduleFootprintMm } from '../core/module-footprints';
import { evaluateModuleParametrics, resolveParametricChange } from '../core/parametric';
import { applyFix } from '../core/fixes';
import { blankProject, makeInstance } from '../core/project';
import { PRACTICE } from '../core/practice';
import type { LayoutContext, ModuleTypeId, Params } from '../core/types';

function projectWith(
  modules: { typeId: ModuleTypeId; rowId?: string; params?: Params; rotation?: 0 | 90 | 180 | 270; side?: 'left' | 'right' }[],
  opts: { widthMm?: number; heightMm?: number; rows?: string[]; seamAllowanceMm?: number } = {},
): Project {
  const b = blankProject();
  const rowIds = opts.rows ?? ['r1'];
  return {
    ...b,
    base: {
      ...b.base,
      widthMm: opts.widthMm ?? 500,
      heightMm: opts.heightMm ?? 300,
      spineWidthMm: 40,
      cornerRadiusMm: 0,
    },
    rows: rowIds.map((id, i) => ({ id, name: `Zeile ${i + 1}` })),
    // Bewusst ohne `makeInstance`: Die Tests sollen auch partielle und leere
    // Parametersätze durch die echte Konstruktion schicken. `construct()`
    // normalisiert sie mit den kanonischen Modul-Defaults.
    modules: modules.map((m, i) => ({
      id: `m_${m.typeId}_${i}`,
      typeId: m.typeId,
      rowId: m.rowId ?? 'r1',
      params: m.params ?? {},
      rotation: m.rotation ?? 0,
      locked: false,
      side: m.side ?? 'left',
    })),
    settings: {
      ...b.settings,
      seamAllowanceMm: opts.seamAllowanceMm ?? 10,
    },
  };
}

const ctx = (patch: Partial<LayoutContext> = {}): LayoutContext => ({
  channelFreeMm: mm(210),
  panelWidthMm: mm(230),
  panelHeightMm: mm(300),
  rowHeightMm: mm(280),
  seamAllowanceMm: mm(10),
  fabricWidthMm: mm(1400),
  spineWidthMm: mm(40),
  ...patch,
});

describe('#60 — Inhaltstiefe ist Fußabdruck, Nähmaß und Zuschnitt zugleich', () => {
  it('M01: 25 mm Tiefe vergrößert Footprint und Netzzuschnitt auf 95 mm, nicht nur das Schnittteil', () => {
    const inst = makeInstance('M01', 'r1', { breite: 70, hoehe: 70, inhaltTiefe: 25 });
    const c = construct(projectWith([{ typeId: 'M01', params: inst.params }]));
    const placed = c.modules[0]!;
    const fach = c.pieces.find((p) => p.sourceModuleId === placed.instanceId && p.nameKey === 'piece.fach')!;
    const einlage = c.pieces.find((p) => p.sourceModuleId === placed.instanceId && p.nameKey === 'piece.fach-einlage')!;

    expect(placed.rect.w).toBe(95);
    expect(fach.netW).toBe(95);
    expect(einlage.netW).toBe(95);
    expect(placed.parametric?.outerWidthMm).toBe(95);
    expect(placed.parametric?.capacity.requiredWidthMm).toBe(30 + 25);
    // kein 25-mm-Schatten neben dem reservierten Fußabdruck
    expect(fach.netW).toBe(placed.rect.w);
  });

  it('M01: zwei tiefe Fächer kollidieren nicht, wenn ihre 95-mm-Fußabdrücke reserviert sind', () => {
    const params = { breite: 70, hoehe: 70, inhaltTiefe: 25 };
    const p = projectWith(
      [
        { typeId: 'M01', params },
        { typeId: 'M01', params },
      ],
      { widthMm: 230, heightMm: 220 },
    );
    const c = construct(p);
    const [a, b] = c.modules;
    expect(a!.rect.w).toBe(95);
    expect(b!.rect.w).toBe(95);
    expect(intersection(a!.rect, b!.rect)).toBeNull();
    expect(a!.rect.x + a!.rect.w).toBeLessThanOrEqual(b!.rect.x);
    expect(c.findings.filter((f) => f.severity === 'error')).toEqual([]);
  });

  it('M01: zwei 70-mm-Fächer mit 25 mm Tiefe dürfen nicht mehr fälschlich in 185 mm passen', () => {
    const params = { breite: 70, hoehe: 70, inhaltTiefe: 25 };
    const p = projectWith(
      [
        { typeId: 'M01', params },
        { typeId: 'M01', params },
      ],
      { widthMm: 200, heightMm: 220 },
    );
    const c = construct(p);
    // 2 × (70 + 25) = 190 mm > 180 mm verfügbar. Vor der Korrektur wurden
    // nur 2 × 70 = 140 mm reserviert und der Fehler blieb aus.
    expect(c.design.faceW - 2 * PRACTICE.edgeMarginMm).toBe(180);
    expect(c.findings.some((f) => f.ruleId === 'V-G-01' && f.severity === 'error')).toBe(true);
  });

  it('M03: rv-beutel und rv-futter folgen dem erweiterten Footprint', () => {
    const params = { breite: 90, hoehe: 70, inhaltTiefe: 25 };
    const p = projectWith([{ typeId: 'M03', params }], { widthMm: 450, heightMm: 200 });
    const c = construct(p);
    const placed = c.modules[0]!;
    const beutel = c.pieces.find((pc) => pc.sourceModuleId === placed.instanceId && pc.nameKey === 'piece.rv-beutel')!;
    const futter = c.pieces.find((pc) => pc.sourceModuleId === placed.instanceId && pc.nameKey === 'piece.rv-futter')!;
    expect(placed.rect.w).toBe(115);
    expect(placed.parametric?.outerWidthMm).toBe(115);
    expect(beutel.netW).toBe(115);
    expect(futter.netW).toBe(115);
    expect(beutel.netW).toBe(placed.rect.w);
  });

  it('M03: zwei RV-Fächer mit Tiefe erzeugen einen Zeilenfehler statt 25-mm-Überlappung', () => {
    const params = { breite: 90, hoehe: 70, inhaltTiefe: 25 };
    const p = projectWith(
      [
        { typeId: 'M03', params },
        { typeId: 'M03', params },
      ],
      { widthMm: 200, heightMm: 200 },
    );
    const c = construct(p);
    // 2 × 90 = 180 mm passten vor der Korrektur in 180 mm; tatsächlich
    // werden 2 × 115 = 230 mm Stoff benötigt.
    expect(c.findings.some((f) => f.ruleId === 'V-G-01' && f.severity === 'error')).toBe(true);
  });

  it('M17: das vergleichbare Sicht-RV-Fach reserviert seine Seitenfalten ebenfalls', () => {
    const params = { breite: 150, hoehe: 100, inhaltTiefe: 25 };
    const c = construct(projectWith([{ typeId: 'M17', params }]));
    const placed = c.modules[0]!;
    const fenster = c.pieces.find((pc) => pc.sourceModuleId === placed.instanceId && pc.nameKey === 'piece.sicht-fenster')!;
    const blende = c.pieces.find((pc) => pc.sourceModuleId === placed.instanceId && pc.nameKey === 'piece.sicht-blende')!;
    expect(placed.rect.w).toBe(175);
    expect(fenster.netW).toBe(175);
    expect(blende.netW).toBe(175);
  });
});

describe('#61 — M04 Elastikträger: Footprint = Nettohöhe = 40 mm', () => {
  it('Standardträger reserviert 40 mm statt 26 mm und das Schnittteil hat netto 40 mm', () => {
    const p = projectWith([{ typeId: 'M04' }], { widthMm: 360, heightMm: 200 });
    const c = construct(p);
    const placed = c.modules[0]!;
    const carrier = c.pieces.find((pc) => pc.sourceModuleId === placed.instanceId && pc.nameKey === 'piece.elastik-traeger')!;
    expect(placed.rect.h).toBe(40);
    expect(carrier.netH).toBe(40);
    expect(placed.parametric?.outerHeightMm).toBe(40);
    expect(c.findings.filter((f) => f.ruleId === 'V-M04-04')).toEqual([]);
  });

  it('aufeinanderfolgende M04-Zeilen überlappen nicht (0/90/180/270°)', () => {
    for (const band of [5, 12, 25, 35]) {
      const p = projectWith(
        [
          { typeId: 'M04', rowId: 'r1', params: { bandbreite: band } },
          { typeId: 'M04', rowId: 'r2', params: { bandbreite: band } },
        ],
        { widthMm: 360, heightMm: 260, rows: ['r1', 'r2'] },
      );
      const c = construct(p);
      const [a, b] = c.modules;
      expect(a!.rect.h).toBe(Math.max(40, band + 28));
      expect(b!.rect.h).toBe(Math.max(40, band + 28));
      expect(a!.rect.y + a!.rect.h).toBeLessThanOrEqual(b!.rect.y);
      expect(intersection(a!.rect, b!.rect)).toBeNull();
      expect(c.findings.filter((f) => f.severity === 'error')).toEqual([]);
    }
  });

  it('breite Bänder vergrößern Träger und Zeilenreserve konsistent', () => {
    const p = projectWith([{ typeId: 'M04', params: { bandbreite: 35 } }], { widthMm: 360, heightMm: 200 });
    const c = construct(p);
    const placed = c.modules[0]!;
    const carrier = c.pieces.find((pc) => pc.sourceModuleId === placed.instanceId && pc.nameKey === 'piece.elastik-traeger')!;
    expect(placed.rect.h).toBe(63);
    expect(carrier.netH).toBe(63);
    expect(placed.parametric?.capacity.fits).toBe(true);
  });
});

describe('#89 — M01 funktionale Mindesthöhe und Kapazität sind konsistent', () => {
  it('25 mm Feldminimum ist bei saumbreite=6 keine nähbare Konstruktion (min. 30 mm)', () => {
    const params = { breite: 70, hoehe: 25, saum: 'saum', saumbreite: 6, inhaltTiefe: 0 };
    const pe = evaluateModuleParametrics('M01', params, ctx({ rowHeightMm: mm(25) }));
    expect(pe.minFunctionalHeightMm).toBe(30);
    expect(pe.capacity.requiredHeightMm).toBe(30);
    expect(pe.capacity.fits).toBe(false);

    const p = projectWith([{ typeId: 'M01', params }], { widthMm: 300, heightMm: 100 });
    const c = construct(p);
    expect(c.findings.some((f) => f.ruleId === 'V-M01-05' && f.severity === 'error')).toBe(true);
    expect(c.modules[0]!.parametric?.capacity.fits).toBe(false);
  });

  it('der Mindesthöhen-Fix repariert V-M01-05 ohne Folgefehler', () => {
    const params = { breite: 70, hoehe: 25, saum: 'saum', saumbreite: 6, inhaltTiefe: 0 };
    const p = projectWith([{ typeId: 'M01', params }], { widthMm: 300, heightMm: 100 });
    const c = construct(p);
    const finding = c.findings.find((f) => f.ruleId === 'V-M01-05')!;
    expect(finding.fix?.kind).toBe('setParam');
    const fixed = construct(applyFix(p, finding.fix!));
    expect(fixed.findings.filter((f) => f.severity === 'error')).toEqual([]);
    expect(fixed.modules[0]!.rect.h).toBe(30);
    expect(fixed.modules[0]!.parametric?.capacity.fits).toBe(true);
  });

  it('bei wenig Zeilenraum wächst die Grundform statt einen ungültigen Höhenwert zu setzen', () => {
    const params = { breite: 70, hoehe: 25, saum: 'saum', saumbreite: 6, inhaltTiefe: 0 };
    const p = projectWith(
      [
        { typeId: 'M01', rowId: 'r1', params },
        { typeId: 'M01', rowId: 'r2', params: { breite: 70, hoehe: 55, saum: 'saum', saumbreite: 6, inhaltTiefe: 0 } },
      ],
      { widthMm: 300, heightMm: 100, rows: ['r1', 'r2'] },
    );
    const c = construct(p);
    const finding = c.findings.find(
      (f) => f.ruleId === 'V-M01-05' && f.subject.kind === 'module' && f.subject.id === 'm_M01_0',
    )!;
    // Der Modulparameter wird zuerst korrigiert; danach kann der Zeilenraum
    // eine separate Grundform-Korrektur verlangen.
    expect(finding.fix?.kind).toBe('setParam');
    const taller = construct(applyFix(p, finding.fix!));
    expect(
      taller.findings.some(
        (f) => f.ruleId === 'V-M01-05' && f.subject.kind === 'module' && f.subject.id === 'm_M01_0',
      ),
    ).toBe(false);
    const rowFinding = taller.findings.find(
      (f) => f.ruleId === 'V-M01-03' && f.subject.kind === 'module' && f.subject.id === 'm_M01_0',
    )!;
    expect(rowFinding.fix?.kind).toBe('growHeight');
    const fixed = construct(applyFix(applyFix(p, finding.fix!), rowFinding.fix!));
    expect(fixed.findings.filter((f) => f.severity === 'error')).toEqual([]);
    expect(fixed.modules[0]!.rect.h).toBe(30);
    expect(fixed.modules[0]!.parametric?.capacity.fits).toBe(true);
  });
});

describe('#122 — M02 und M12 teilen dieselbe exakte Mindestfachbreite', () => {
  it('M02: 59/4 = 14,75 mm ist trotz Anzeige 15 mm ein Fehler', () => {
    const params = { breite: 59, hoehe: 80, sections: 4, steg: 0 };
    const pe = evaluateModuleParametrics('M02', params, ctx());
    expect(pe.capacity.slotPitchExactMm).toBeCloseTo(14.75, 10);
    expect(pe.capacity.slotPitchMm).toBe(15); // nur Anzeige
    expect(pe.capacity.fits).toBe(false);

    const c = construct(projectWith([{ typeId: 'M02', params }], { widthMm: 300, heightMm: 200 }));
    const f = c.findings.find((x) => x.ruleId === 'V-M02-01')!;
    expect(f).toBeDefined();
    expect(f.values.teil).toBeCloseTo(14.75, 10);
    expect(c.modules[0]!.parametric?.capacity.fits).toBe(false);
  });

  it('M12: 59/4 = 14,75 mm verletzt dieselbe 15-mm-Grenze wie M02', () => {
    const params = { breite: 59, hoehe: 68, sections: 4, schraeg: true };
    const pe = evaluateModuleParametrics('M12', params, ctx());
    expect(pe.capacity.slotPitchExactMm).toBeCloseTo(14.75, 10);
    expect(pe.capacity.fits).toBe(false);

    const c = construct(projectWith([{ typeId: 'M12', params }], { widthMm: 300, heightMm: 200 }));
    const f = c.findings.find((x) => x.ruleId === 'V-M12-01')!;
    expect(f).toBeDefined();
    expect(f.values.teil).toBeCloseTo(14.75, 10);
    expect(c.modules[0]!.parametric?.capacity.fits).toBe(false);
  });

  it('die Fix-Vorschläge reduzieren auf eine tatsächlich passende Fächerzahl', () => {
    for (const typeId of ['M02', 'M12'] as const) {
      const params: Params = typeId === 'M02'
        ? { breite: 59, hoehe: 80, sections: 4, steg: 0 }
        : { breite: 59, hoehe: 68, sections: 4, schraeg: true };
      const rule = typeId === 'M02' ? 'V-M02-01' : 'V-M12-01';
      const p = projectWith([{ typeId, params }], { widthMm: 300, heightMm: 200 });
      const c = construct(p);
      const f = c.findings.find((x) => x.ruleId === rule)!;
      const fixed = construct(applyFix(p, f.fix!));
      expect(fixed.findings.some((x) => x.ruleId === rule)).toBe(false);
    }
  });

  it('M02 und M12 verwenden denselben PRACTICE.minSectionMm-Wert', () => {
    const m02 = evaluateModuleParametrics('M02', { breite: 60, hoehe: 80, sections: 2, steg: 0 }, ctx());
    const m12 = evaluateModuleParametrics('M12', { breite: 60, hoehe: 120, sections: 2, schraeg: true }, ctx());
    expect(m02.capacity.requiredWidthMm).toBe(2 * PRACTICE.minSectionMm);
    expect(m12.capacity.requiredWidthMm).toBe(2 * PRACTICE.minSectionMm);
    expect(m02.capacity.fits).toBe(true);
    expect(m12.capacity.fits).toBe(true);
  });
});

describe('Geometrie-Matrix: 12 Grundformen × 27 Module', () => {
  it('enthält alle Grundformen und Modultypen mit eindeutigen IDs', () => {
    // 12 Bauformen + 12 Produktformen — die Matrix unten läuft über beide.
    expect(FORM_IDS).toHaveLength(24);
    expect(MODULES).toHaveLength(27);
    expect(new Set(FORM_IDS).size).toBe(24);
    expect(new Set(MODULES.map((m) => m.id)).size).toBe(27);
  });

  it('Modul-Footprint, Parametrik und Moduldefinition sind für Default und leere Params identisch', () => {
    for (const def of MODULES) {
      for (const params of [{}, def.defaults] as Params[]) {
        const c = construct(projectWith([{ typeId: def.id, params }]));
        const placed = c.modules[0]!;
        const expectedW = def.width(params, ctx());
        const expectedH = def.height(params, ctx());
        expect(placed.rect.w, `${def.id} width`).toBe(expectedW);
        expect(placed.rect.h, `${def.id} height`).toBe(expectedH);
        expect(placed.parametric?.outerWidthMm, `${def.id} param width`).toBe(expectedW);
        expect(placed.parametric?.outerHeightMm, `${def.id} param height`).toBe(expectedH);
        if (def.id !== 'M09') {
          const footprint = moduleFootprintMm(def.id, params);
          expect({ w: footprint.w, h: footprint.h }).toEqual({ w: expectedW, h: expectedH });
        }
      }
    }
  });

  it('leere und vollständige Parametersätze erzeugen denselben normierten Konstruktionsstand', () => {
    for (const def of MODULES) {
      const empty = construct(projectWith([{ typeId: def.id, params: {} }]));
      const full = construct(projectWith([{ typeId: def.id, params: def.defaults }]));
      const signature = (c: typeof empty) => ({
        modules: c.modules.map((m) => ({
          rect: m.rect,
          seamRect: m.seamRect,
          summary: m.summary,
          parametric: m.parametric,
        })),
        pieces: c.pieces.map((pc) => ({
          nameKey: pc.nameKey,
          w: pc.w,
          h: pc.h,
          netW: pc.netW,
          netH: pc.netH,
          count: pc.count,
          material: pc.material,
        })),
        findings: c.findings,
      });
      expect(signature(empty), def.id).toEqual(signature(full));
      expect(evaluateModuleParametrics(def.id, {}, ctx()), def.id).toEqual(
        evaluateModuleParametrics(def.id, def.defaults, ctx()),
      );
    }
  });

  it('jede der 324 Form-/Modulkombinationen konstruiert deterministisch mit gültigen Teilen und Fixes', () => {
    for (const form of FORM_IDS) {
      for (const def of MODULES) {
        const b = blankProject();
        const p: Project = {
          ...b,
          base: normalizeBase({ ...b.base, form }),
          modules: [makeInstance(def.id, 'r1')],
        };
        const a = construct(p);
        const b2 = construct(JSON.parse(JSON.stringify(p)) as Project);
        expect(a.projectHash, `${form}/${def.id}`).toBe(b2.projectHash);
        for (const pc of a.pieces.filter((x) => x.kind === 'cut')) {
          expect(pc.w).toBeGreaterThan(0);
          expect(pc.h).toBeGreaterThan(0);
          expect(pc.netW).toBeGreaterThan(0);
          expect(pc.netH).toBeGreaterThan(0);
          expect(pc.netW).toBeLessThanOrEqual(pc.w);
          expect(pc.netH).toBeLessThanOrEqual(pc.h);
        }
        for (const f of a.findings.filter((x) => x.severity === 'error')) {
          // Ein Fix darf fehlen, wenn Limits/Formgrenzen kein einzelnes
          // wirksames Ziel erlauben; vorhandene Modul-Fixes bleiben konsistent.
          const subject = f.subject;
          if (subject.kind === 'module') {
            const m = a.modules.find((x) => x.instanceId === subject.id);
            if (m?.parametric) expect(m.parametric.capacity.fits).toBe(false);
          }
        }
      }
    }
    // 324 Kombinationen × zwei Konstruktionen brauchen lokal ~3 s. Der
    // Vitest-Default von 5 s ist auf geteilten CI-Runnern (43 Worker auf
    // wenigen vCPUs) zu knapp und erzeugte Timeout-Rot ohne Assertion-Fehler
    // (PR #128/#129). Der Test ist deterministisch — es fehlt nur die Zeit.
  }, 60_000);

  it('Rotations- und Seam-Rect-Kontrakte gelten für alle Innenmodule', () => {
    for (const def of MODULES.filter((m) => !m.exterior)) {
      for (const rotation of [0, 90, 180, 270] as const) {
        const p = projectWith([{ typeId: def.id, rotation }], { widthMm: 500, heightMm: 500 });
        const c = construct(p);
        const placed = c.modules[0]!;
        const d = c.design;
        const layoutCtx = ctx({
          channelFreeMm: mm(Math.max(0, d.faceW - 2 * PRACTICE.edgeMarginMm)),
          panelWidthMm: mm(d.faceW),
          panelHeightMm: mm(d.faceH),
          rowHeightMm: mm(Math.max(0, d.faceH - 2 * PRACTICE.edgeMarginMm)),
          spineWidthMm: mm(d.spineW),
        });
        const expected = occupied({ ...makeInstance(def.id, 'r1'), rotation }, layoutCtx);
        expect(placed.rect.w).toBe(expected.w);
        expect(placed.rect.h).toBe(expected.h);
        // Parametrische Anzeige und platziertes Außenmaß dürfen bei Rotation
        // nicht auseinanderlaufen (M-08/#89).
        expect(placed.parametric?.outerWidthMm).toBe(placed.rect.w);
        expect(placed.parametric?.outerHeightMm).toBe(placed.rect.h);
        const local = industrialSpec(def.id).edgeAllowances(placed.params, p.settings.seamAllowanceMm);
        const world = rotateEdgeAllowances(local, rotation);
        expect(placed.seamRect.x).toBe(placed.rect.x - world.left);
        expect(placed.seamRect.y).toBe(placed.rect.y - world.top);
        expect(placed.seamRect.w).toBe(placed.rect.w + world.left + world.right);
        expect(placed.seamRect.h).toBe(placed.rect.h + world.top + world.bottom);
      }
    }
  });
});

describe('#89 — Kapazität und Regeln teilen ein ungerundetes Modell', () => {
  it('M04: loops=1…20 liefern exakt dieselbe Breitenentscheidung wie V-M04-01', () => {
    for (let loops = 1; loops <= 20; loops++) {
      const params: Params = {
        breite: 140,
        hoehe: 60,
        loops,
        gegenstandBreite: 12,
        gegenstandDicke: 10,
        bandbreite: 12,
        zug: 5,
      };
      const pe = evaluateModuleParametrics('M04', params, ctx());
      const c = construct(projectWith([{ typeId: 'M04', params }], { widthMm: 500, heightMm: 300 }));
      const widthError = c.findings.some((f) => f.ruleId === 'V-M04-01' && f.severity === 'error');
      expect(pe.capacity.fits, `loops=${loops}`).toBe(!widthError);
      expect(pe.capacity.fits, `required<=usable bei loops=${loops}`).toBe(
        pe.capacity.requiredWidthMm <= pe.usableWidthMm,
      );
      expect(c.modules[0]!.parametric?.capacity.fits).toBe(pe.capacity.fits);
    }
  });

  it('M04: eine Loop-Erhöhung passt die Modulbreite auf die tatsächlich nötige Nutzbreite an', () => {
    const current = makeInstance('M04', 'r1').params;
    const result = resolveParametricChange('M04', current, 'loops', 8, ctx());
    expect(result.adjustments).toContainEqual(
      expect.objectContaining({ key: 'breite', from: 140, to: 162, reasonKey: 'param.adj.elasticLength' }),
    );
    const pe = evaluateModuleParametrics('M04', result.params, ctx());
    expect(pe.capacity.requiredWidthMm).toBe(152);
    expect(pe.usableWidthMm).toBe(152);
    expect(pe.capacity.fits).toBe(true);
  });

  it('M01: die Einschlag-Kontrolle bleibt nähbar, die 25-mm-Saum-Variante nicht', () => {
    const control: Params = { breite: 24, hoehe: 44, saum: 'einschlag', saumbreite: 22, inhaltTiefe: 4 };
    const controlEval = evaluateModuleParametrics('M01', control, ctx());
    const controlConstruction = construct(projectWith([{ typeId: 'M01', params: control }]));
    expect(controlEval.capacity.fits).toBe(true);
    expect(controlEval.capacity.requiredHeightMm).toBe(44);
    expect(controlConstruction.findings.some((f) => f.ruleId === 'V-M01-04')).toBe(false);
    expect(controlConstruction.modules[0]!.parametric?.capacity.fits).toBe(true);

    const invalid: Params = { ...control, saumbreite: 25 };
    const invalidEval = evaluateModuleParametrics('M01', invalid, ctx());
    const invalidConstruction = construct(projectWith([{ typeId: 'M01', params: invalid }]));
    expect(invalidEval.capacity.requiredHeightMm).toBe(50);
    expect(invalidEval.capacity.fits).toBe(false);
    expect(invalidConstruction.findings.some((f) => f.ruleId === 'V-M01-04' && f.severity === 'error')).toBe(true);
    expect(invalidConstruction.modules[0]!.parametric?.capacity.fits).toBe(false);
  });

  it('M07/M08: partielle Parameter und Rotation verwenden denselben Footprint', () => {
    const cases: { typeId: 'M07' | 'M08'; params: Params }[] = [
      { typeId: 'M07', params: {} },
      { typeId: 'M07', params: { bandbreite: 18 } },
      { typeId: 'M07', params: { laenge: 140, ueberlappung: 60 } },
      { typeId: 'M08', params: {} },
      { typeId: 'M08', params: { laschenBreite: 20 } },
      { typeId: 'M08', params: { laschenLaenge: 55 } },
    ];
    for (const { typeId, params } of cases) {
      const def = moduleDef(typeId);
      const pe = evaluateModuleParametrics(typeId, params, ctx());
      expect(pe.outerWidthMm, `${typeId} width ${JSON.stringify(params)}`).toBe(def.width(params, ctx()));
      expect(pe.outerHeightMm, `${typeId} height ${JSON.stringify(params)}`).toBe(def.height(params, ctx()));
      for (const rotation of [0, 90, 180, 270] as const) {
        const p = projectWith([{ typeId, params, rotation }], { widthMm: 500, heightMm: 500 });
        const c = construct(p);
        const placed = c.modules[0]!;
        const expected = occupied(
          { ...makeInstance(typeId, 'r1', params), rotation },
          ctx({
            channelFreeMm: mm(500),
            panelWidthMm: mm(500),
            panelHeightMm: mm(500),
            rowHeightMm: mm(500),
          }),
        );
        expect({ w: placed.rect.w, h: placed.rect.h }).toEqual(expected);
        expect(placed.parametric?.outerWidthMm).toBe(placed.rect.w);
        expect(placed.parametric?.outerHeightMm).toBe(placed.rect.h);
      }
    }
  });
});

describe('#122 — M02/M12 entscheiden mit exaktem Fachpitch', () => {
  it('M02: Breiten- und Stegsweep hat keinen fits/Regel-Widerspruch', () => {
    for (let width = 30; width <= 80; width++) {
      for (let sections = 1; sections <= 12; sections++) {
        for (const steg of [0, 2, 20]) {
          const params: Params = { breite: width, hoehe: 80, sections, steg };
          const pe = evaluateModuleParametrics('M02', params, ctx());
          const errors = moduleDef('M02').validate(params, ctx(), 'probe');
          const widthError = errors.some((f) => f.ruleId === 'V-M02-01' && f.severity === 'error');
          const sectionError = errors.some((f) => f.ruleId === 'V-M02-05' && f.severity === 'error');
          expect(pe.capacity.fits, `M02 ${width}/${sections}/${steg}`).toBe(!widthError && !sectionError);
          if (pe.capacity.fits) {
            expect(pe.capacity.requiredWidthMm).toBeLessThanOrEqual(pe.usableWidthMm);
          }
        }
      }
    }
  });

  it('M12: Breiten- und Fächersweep hat keinen fits/Regel-Widerspruch', () => {
    for (let width = 30; width <= 80; width++) {
      for (let sections = 1; sections <= 6; sections++) {
        const params: Params = { breite: width, hoehe: 120, sections, schraeg: true };
        const pe = evaluateModuleParametrics('M12', params, ctx());
        const errors = moduleDef('M12').validate(params, ctx(), 'probe');
        const widthError = errors.some((f) => f.ruleId === 'V-M12-01' && f.severity === 'error');
        expect(pe.capacity.fits, `M12 ${width}/${sections}`).toBe(!widthError);
        if (pe.capacity.fits) {
          expect(pe.capacity.requiredWidthMm).toBeLessThanOrEqual(pe.usableWidthMm);
        }
      }
    }
  });

  it('die exakten 15-mm-Grenzfälle sind konsistent und knapp darunter blockiert', () => {
    for (const [typeId, params, rule] of [
      ['M02', { breite: 60, hoehe: 80, sections: 4, steg: 0 }, 'V-M02-01'],
      ['M12', { breite: 60, hoehe: 120, sections: 4, schraeg: true }, 'V-M12-01'],
    ] as const) {
      const pe = evaluateModuleParametrics(typeId, params, ctx());
      expect(pe.capacity.slotPitchExactMm).toBe(15);
      expect(pe.capacity.requiredWidthMm).toBe(pe.usableWidthMm);
      expect(pe.capacity.fits).toBe(true);
      const c = construct(projectWith([{ typeId, params }]));
      expect(c.findings.some((f) => f.ruleId === rule)).toBe(false);
    }
    const below = evaluateModuleParametrics('M02', { breite: 59, hoehe: 80, sections: 4, steg: 0 }, ctx());
    expect(below.capacity.slotPitchExactMm).toBeCloseTo(14.75, 10);
    expect(below.capacity.slotPitchMm).toBe(15);
    expect(below.capacity.fits).toBe(false);
  });
});



describe('Kapazität und Validierung (#89)', () => {
  it('fits=true impliziert für jedes Modul und Grenzparameter die Abwesenheit eines Modulfehlers', () => {
    const contexts = [
      ctx(),
      ctx({ channelFreeMm: mm(100), panelWidthMm: mm(120), rowHeightMm: mm(90) }),
    ];
    for (const def of MODULES) {
      const variants: Params[] = [def.defaults];
      for (const field of def.fields) {
        if (field.min !== undefined) {
          variants.push(
            { ...def.defaults, [field.key]: field.min },
            { ...def.defaults, [field.key]: field.min - 1 },
            { ...def.defaults, [field.key]: field.min - 0.4 },
            { ...def.defaults, [field.key]: field.min + 0.4 },
          );
        }
        if (field.max !== undefined) {
          variants.push(
            { ...def.defaults, [field.key]: field.max },
            { ...def.defaults, [field.key]: field.max + 1 },
          );
        }
        if (field.kind === 'bool') variants.push({ ...def.defaults, [field.key]: false });
        if (field.options) {
          for (const option of field.options) {
            variants.push({ ...def.defaults, [field.key]: option.value });
          }
        }
      }
      for (const context of contexts) {
        for (const params of variants) {
          // Wie `construct()` füllt auch dieser Vertrag partielle Instanzen
          // kanonisch mit den Modul-Defaults auf.
          const normalized = { ...def.defaults, ...params };
          const pe = evaluateModuleParametrics(def.id, normalized, context);
          if (!pe.capacity.fits) continue;
          const errors = def
            .validate(normalized, context, 'capacity-probe')
            .filter((f) => f.severity === 'error');
          expect(errors, `${def.id} ${JSON.stringify(normalized)}`).toEqual([]);
        }
      }
    }
  });
});

describe('Generative Geometrie-/Parametrik-Properties (#60/#61/#89/#122)', () => {
  const propertyOptions = { seed: 20261205, numRuns: 250 } as const;

  it('M04: Kapazität und V-M04-01 treffen für zufällige Breiten/Loops dieselbe Entscheidung', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 30, max: 200 }),
        fc.integer({ min: 1, max: 20 }),
        (breite, loops) => {
          const params: Params = {
            breite,
            loops,
            gegenstandBreite: 12,
            gegenstandDicke: 10,
            bandbreite: 12,
            zug: 5,
          };
          const pe = evaluateModuleParametrics('M04', params, ctx());
          const widthError = moduleDef('M04')
            .validate(params, ctx(), 'property')
            .some((f) => f.ruleId === 'V-M04-01' && f.severity === 'error');
          expect(pe.capacity.fits).toBe(!widthError);
          if (pe.capacity.fits) {
            expect(pe.capacity.requiredWidthMm).toBeLessThanOrEqual(pe.usableWidthMm);
          }
        },
      ),
      propertyOptions,
    );
  });

  it('M02: exakter Fachpitch, Kapazität und Validierung bleiben für alle Feldwerte konsistent', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 30, max: 120 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 0, max: 20 }),
        (breite, sections, steg) => {
          const params: Params = { breite, hoehe: 80, sections, steg };
          const pe = evaluateModuleParametrics('M02', params, ctx());
          const findings = moduleDef('M02').validate(params, ctx(), 'property');
          const blocked = findings.some(
            (f) => (f.ruleId === 'V-M02-01' || f.ruleId === 'V-M02-05') && f.severity === 'error',
          );
          expect(pe.capacity.fits).toBe(!blocked);
          if (pe.capacity.fits) {
            expect(pe.capacity.requiredWidthMm).toBeLessThanOrEqual(pe.usableWidthMm);
          }
        },
      ),
      propertyOptions,
    );
  });

  it('M12: derselbe 15-mm-Vertrag wie M02 gilt für zufällige Breiten/Fächer', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 30, max: 120 }),
        fc.integer({ min: 1, max: 6 }),
        (breite, sections) => {
          const params: Params = { breite, hoehe: 120, sections, schraeg: true };
          const pe = evaluateModuleParametrics('M12', params, ctx());
          const widthError = moduleDef('M12')
            .validate(params, ctx(), 'property')
            .some((f) => f.ruleId === 'V-M12-01' && f.severity === 'error');
          expect(pe.capacity.fits).toBe(!widthError);
          if (pe.capacity.fits) {
            expect(pe.capacity.requiredWidthMm).toBeLessThanOrEqual(pe.usableWidthMm);
          }
        },
      ),
      propertyOptions,
    );
  });

  it('M07/M08: partielle Parameter und alle Rotationen liefern das platzierte Außenmaß', () => {
    const optional = (min: number, max: number) =>
      fc.option(fc.integer({ min, max }), { nil: undefined });
    const makeParams = (values: Record<string, number | undefined>): Params => {
      const out: Record<string, number> = {};
      for (const [key, value] of Object.entries(values)) {
        if (value !== undefined) out[key] = value;
      }
      return out;
    };

    fc.assert(
      fc.property(
        optional(12, 60),
        optional(80, 500),
        optional(20, 120),
        fc.constantFrom(0, 90, 180, 270),
        (bw, len, ov, rotation) => {
          const params = makeParams({ bandbreite: bw, laenge: len, ueberlappung: ov });
          const def = moduleDef('M07');
          const pe = evaluateModuleParametrics('M07', params, ctx());
          expect(pe.outerWidthMm).toBe(def.width(params, ctx()));
          expect(pe.outerHeightMm).toBe(def.height(params, ctx()));
          const c = construct(projectWith([{ typeId: 'M07', params, rotation: rotation as 0 | 90 | 180 | 270 }]));
          expect(c.modules[0]!.parametric?.outerWidthMm).toBe(c.modules[0]!.rect.w);
          expect(c.modules[0]!.parametric?.outerHeightMm).toBe(c.modules[0]!.rect.h);
        },
      ),
      propertyOptions,
    );

    fc.assert(
      fc.property(
        optional(10, 30),
        optional(40, 200),
        optional(12, 60),
        fc.constantFrom(0, 90, 180, 270),
        (dia, ll, lb, rotation) => {
          const params = makeParams({ knopfDurchmesser: dia, laschenLaenge: ll, laschenBreite: lb });
          const def = moduleDef('M08');
          const pe = evaluateModuleParametrics('M08', params, ctx());
          expect(pe.outerWidthMm).toBe(def.width(params, ctx()));
          expect(pe.outerHeightMm).toBe(def.height(params, ctx()));
          const c = construct(projectWith([{ typeId: 'M08', params, rotation: rotation as 0 | 90 | 180 | 270 }]));
          expect(c.modules[0]!.parametric?.outerWidthMm).toBe(c.modules[0]!.rect.w);
          expect(c.modules[0]!.parametric?.outerHeightMm).toBe(c.modules[0]!.rect.h);
        },
      ),
      propertyOptions,
    );
  });
});
