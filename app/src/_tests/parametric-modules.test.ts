import { describe, expect, it } from 'vitest';
import { construct } from '../core/construction';
import { applyFix } from '../core/fixes';
import { buildPrintHtml, type PrintStrings } from '../core/export';
import { buildPdf } from '../core/pdf';
import { checkConstructionInvariants } from '../core/invariants';
import { defaultBaseFor } from '../core/forms';
import { MODULES, moduleDef } from '../core/modules';
import { RING_SIZES, ringSizeByValue } from '../core/ringSizes';
import {
  evaluateModuleParametrics,
  moduleFunctionClass,
  PARAM_RULES,
  paramRule,
  resolveParametricChange,
  ringBandMetrics,
} from '../core/parametric';
import { mm } from '../core/geometry';
import { PRACTICE } from '../core/practice';
import {
  blankProject,
  buildTemplate,
  makeInstance,
  toFile,
  validateProject,
  type Instance,
  type Project,
} from '../core/project';
import type { LayoutContext, ModuleTypeId, Params } from '../core/types';
import { t } from '../i18n/de';
import { useStore } from '../state/store';

function makeProj(
  modules: Instance[],
  opts?: { widthMm?: number; heightMm?: number; rows?: { id: string; side: 'left' | 'right'; order: number }[] },
): Project {
  const b = blankProject();
  const rawRows = opts?.rows ?? [
    { id: 'r1', side: 'left' as const, order: 0 },
    { id: 'r2', side: 'right' as const, order: 0 },
  ];
  const rows: Project['rows'][number][] = rawRows.map((r, idx) => ({ ...r, name: `Zeile ${idx + 1}` }));
  return {
    ...b,
    base: {
      ...b.base,
      widthMm: opts?.widthMm ?? 220,
      heightMm: opts?.heightMm ?? 280,
    },
    rows,
    modules,
  };
}

function instWith(
  typeId: ModuleTypeId,
  rowId: string,
  params?: Params,
  extra?: Partial<Omit<Instance, 'typeId' | 'rowId' | 'params'>>,
): Instance {
  const base = makeInstance(typeId, rowId);
  return {
    ...base,
    ...extra,
    params: params ? { ...base.params, ...params } : base.params,
  };
}

function layoutCtx(panelWidthMm = 260, panelHeightMm = 300, spineWidthMm = 24): LayoutContext {
  return {
    channelFreeMm: mm(panelWidthMm - 20),
    panelWidthMm: mm(panelWidthMm),
    panelHeightMm: mm(panelHeightMm),
    rowHeightMm: mm(panelHeightMm - 20),
    seamAllowanceMm: mm(10),
    fabricWidthMm: mm(1400),
    spineWidthMm: mm(spineWidthMm),
  };
}

describe('Parametrische Single Source of Truth (M01–M21)', () => {
  it('deckt alle 21 Module mit vollständigen PARAM_RULES, Funktionsklassen und aufgelösten i18n-Texten ab', () => {
    expect(MODULES).toHaveLength(27);
    for (const def of MODULES) {
      const rules = PARAM_RULES[def.id];
      expect(rules, `PARAM_RULES für ${def.id}`).toBeDefined();
      expect(moduleFunctionClass(def.id).length).toBeGreaterThan(2);

      for (const field of def.fields) {
        if (field.derived) continue;
        const rule = paramRule(def.id, field.key);
        expect(rule, `${def.id}.${field.key} braucht Parameter-Regel`).toBeDefined();
        expect(t(`prole.${rule!.role}`)).not.toBe(`prole.${rule!.role}`);
        expect(t(rule!.reasonKey)).not.toBe(rule!.reasonKey);
      }

      const inst = makeInstance(def.id, 'r1');
      const p0 = makeProj([inst], { widthMm: 260, heightMm: 320 });
      const p: Project = def.closureRole === 'zip-pull' ? { ...p0, base: defaultBaseFor('rect-zip') } : p0;
      const c = construct(p);
      expect(c.findings.filter((f) => f.severity === 'error'), `${def.id} defaults müssen fehlerfrei starten`).toHaveLength(0);
      expect(checkConstructionInvariants(p, c)).toEqual([]);

      const placed = c.modules[0];
      expect(placed?.parametric).toBeDefined();
      const pr = placed!.parametric!;
      expect(pr.outerWidthMm).toBeGreaterThan(0);
      expect(pr.outerHeightMm).toBeGreaterThan(0);
      expect(pr.usableWidthMm).toBeGreaterThan(0);
      expect(pr.usableHeightMm).toBeGreaterThan(0);
      expect(pr.material.effectiveBulkMm).toBeGreaterThan(0);
      expect(pr.capacity.absoluteMax).toBeGreaterThanOrEqual(1);
      expect(t(pr.capacity.unitKey)).not.toBe(pr.capacity.unitKey);
      const summary = t(pr.summaryKey, pr.summaryValues);
      expect(summary).not.toBe(pr.summaryKey);
      expect(summary).not.toMatch(/\{\w+\}/);
    }
  });

  it('bewahrt alle 3 bestehenden Vorlagen bei 0 Fehlern und exakt dem Schmuck-Rotations-Kontrakt', () => {
    for (const key of ['schmuck', 'makeup', 'strick'] as const) {
      const p = buildTemplate(key);
      const c = construct(p);
      expect(c.findings.filter((f) => f.severity === 'error')).toHaveLength(0);
      expect(checkConstructionInvariants(p, c)).toEqual([]);
    }

    const schmuck = buildTemplate('schmuck');
    const rotatedFirst: Project = {
      ...schmuck,
      modules: schmuck.modules.map((m, i) => (i === 0 ? { ...m, rotation: 90 } : m)),
    };
    const rotConstruction = construct(rotatedFirst);
    const errIds = rotConstruction.findings
      .filter((f) => f.severity === 'error')
      .map((f) => f.ruleId)
      .sort();
    expect(errIds).toEqual([
      'V-G-13',
      'V-G-14',
      'V-G-14',
      'V-G-14',
      'V-M03-04',
      'V-M09-01',
      'V-M11-03',
    ]);
    // Erster Error-Fix behebt alle 9 Fehler (acceptance.spec.ts Kontrakt)
    const firstRotFix = rotConstruction.findings.find((f) => f.severity === 'error')?.fix;
    expect(firstRotFix).toBeDefined();
    expect(construct(applyFix(rotatedFirst, firstRotFix!)).findings.filter((f) => f.severity === 'error')).toHaveLength(0);

    // M02 in Schmuck-Vorlage mit breite=280 ergibt exakt 2 Breitenfehler (acceptance.spec.ts Kontrakt)
    useStore.getState().loadTemplate('schmuck', { force: true });
    useStore.getState().addModule('M02');
    const m02Id = useStore.getState().session.selection[0]!;
    useStore.getState().setParam(m02Id, 'breite', 280);
    const m02Errs = useStore.getState().construction.findings.filter((f) => f.severity === 'error');
    expect(m02Errs).toHaveLength(2);
    useStore.getState().applyFindingFix(m02Errs[0]!);
    expect(useStore.getState().construction.findings.filter((f) => f.severity === 'error')).toHaveLength(0);

    // M09 in Schmuck-Vorlage hinzufügen + Ringe auf 10 → Breite wächst gekoppelt (editor-redesign.spec.ts Kontrakt)
    useStore.getState().loadTemplate('schmuck', { force: true });
    useStore.getState().addModule('M09');
    const m09Id = useStore.getState().session.selection[0]!;
    const m09Width = (): number =>
      useStore.getState().construction.modules.find((m) => m.instanceId === m09Id)!.parametric.outerWidthMm;
    const wBefore = m09Width();
    useStore.getState().setParam(m09Id, 'ringe', 10);
    const wAfter = m09Width();
    expect(wAfter).toBeGreaterThan(wBefore);

    // M15 in Schmuck-Vorlage frei auf X=140, Y=16 setzen + 1-mm-Nudge → 141 (editor-redesign.spec.ts Kontrakt)
    useStore.getState().loadTemplate('schmuck', { force: true });
    useStore.getState().addModule('M15');
    const m15Id = useStore.getState().session.selection[0]!;
    const m15Before = useStore.getState().project.modules.find((m) => m.id === m15Id)!;
    const m15Placed = useStore.getState().construction.modules.find((m) => m.instanceId === m15Id)!;
    useStore.getState().moveFree(m15Id, { side: m15Before.side, xMm: 140, yMm: Math.round(m15Placed.rect.y) });
    useStore.getState().moveFree(m15Id, { side: m15Before.side, xMm: 140, yMm: 16 });
    const m15After = useStore.getState().project.modules.find((m) => m.id === m15Id)!;
    expect(m15After.xMm).toBe(140);
    expect(m15After.yMm).toBe(16);
    useStore.getState().nudgeFree([m15Id], 1, 0);
    expect(useStore.getState().project.modules.find((m) => m.id === m15Id)!.xMm).toBe(141);
  });
});

describe('Nicht-physikalische Funktionsgrenzen & gekoppelte Parametrik', () => {
  it('M09 Ringhalter: Bandbreite folgt der genormten Ringgröße, Polsterung (V-M09-04) und Ringzahl (V-M09-02) sind begrenzt', () => {
    const ctx = layoutCtx(260, 300);

    // 1) Polsterung, die nicht mehr durch die Ringöffnung passt → harter Fehler,
    //    Fix reduziert die Polsterung auf das größte zulässige Maß.
    const tooThick = instWith('M09', 'r1', { ringGroesse: '44', polsterung: 12 });
    const pThick = makeProj([tooThick], { widthMm: 400 });
    const cThick = construct(pThick);
    const fPad = cThick.findings.find((f) => f.ruleId === 'V-M09-04');
    expect(fPad?.severity).toBe('error');
    expect(fPad?.fix).toEqual({ kind: 'setParam', moduleId: tooThick.id, key: 'polsterung', value: 6 });
    expect(construct(applyFix(pThick, fPad!.fix!)).findings.some((f) => f.ruleId === 'V-M09-04')).toBe(false);

    // 2) Ringzahl über der Funktionsgrenze (Band > 220 mm) → Warnung mit Fix auf das Maximum
    const tooMany = instWith('M09', 'r1', { ringe: 16 });
    const cMany = construct(makeProj([tooMany], { widthMm: 420 }));
    const fMany = cMany.findings.find((f) => f.ruleId === 'V-M09-02');
    expect(fMany?.severity).toBe('warn');
    expect(fMany?.fix).toEqual({ kind: 'setParam', moduleId: tooMany.id, key: 'ringe', value: 8 });

    // 3) Gekoppelte Änderung: Ringzahl erhöhen verlängert das Band, wird aber auf
    //    die Kanalkapazität begrenzt (kein stilles Überschreiten des Platzes).
    const inst = makeInstance('M09', 'r1');
    const res = resolveParametricChange('M09', inst.params, 'ringe', 11, ctx);
    expect(res.params.ringe).toBe(8);
    expect(moduleDef('M09').width(res.params, ctx)).toBeGreaterThan(moduleDef('M09').width(inst.params, ctx));
    expect(res.adjustments).toEqual([{ key: 'ringe', from: 11, to: 8, reasonKey: 'param.adj.ringCount' }]);
    expect(res.limitNoteKey).toBe('param.limit.functionalMax');

    // 4) Ringgröße bestimmt die Bandbreite: größerer Ring → breiteres Band
    const small = moduleDef('M09').height({ ...inst.params, ringGroesse: '48' }, ctx);
    const large = moduleDef('M09').height({ ...inst.params, ringGroesse: '62' }, ctx);
    expect(large).toBeGreaterThan(small);

    // 5) Befestigungsart Bindeband statt Druckknöpfe ändert Stückliste & Material
    const tieBar = instWith('M09', 'r1', { befestigung: 'bindeband', ringe: 6 });
    const pTie = makeProj([tieBar]);
    const cTie = construct(pTie);
    expect(cTie.pieces.some((pc) => pc.nameKey === 'piece.ring-bindeband')).toBe(true);
    expect(cTie.materials.some((m) => m.kind === 'snap')).toBe(false);
    expect(checkConstructionInvariants(pTie, cTie)).toEqual([]);
  });

  it('M10 Ohrringstreifen: begrenzt Höhe typabhängig (V-M10-04) und koppelt Streifenlänge an Paarzahl & Ohrringtyp', () => {
    const tallStecker = instWith('M10', 'r1', { ohrringTyp: 'stecker', hoehe: 64 });
    expect(construct(makeProj([tallStecker])).findings.some((f) => f.ruleId === 'V-M10-04')).toBe(true);

    // Für Hänger sind 64 mm noch unter 68 mm zulässig
    const tallHaenger = instWith('M10', 'r1', { ohrringTyp: 'haenger', hoehe: 64 });
    expect(construct(makeProj([tallHaenger])).findings.some((f) => f.ruleId === 'V-M10-04')).toBe(false);

    // Paarzahl erhöhen erweitert Streifenlänge gekoppelt
    const inst = makeInstance('M10', 'r1');
    const res = resolveParametricChange('M10', inst.params, 'paare', 10, layoutCtx(260, 300));
    expect(Number(res.params.breite)).toBeGreaterThan(Number(inst.params.breite));
    expect(res.adjustments.some((a) => a.reasonKey === 'param.adj.earringLength')).toBe(true);
  });

  it('M03, M04, M06, M08, M11, M12, M15, M16: prüfen ihre neuen funktionalen Regeln korrekt', () => {
    const ctx = layoutCtx(260, 300);

    // M03: RV-Öffnung zu knapp (< 50 mm bei breite 80 mm) + aufgesetzt erzeugt RV-Blende
    const m03 = instWith('M03', 'r1', { breite: 80, bauart: 'aufgesetzt', inhaltTiefe: 12 });
    const c03 = construct(makeProj([m03]));
    expect(c03.findings.some((f) => f.ruleId === 'V-M03-05')).toBe(true);
    expect(c03.pieces.some((pc) => pc.nameKey === 'piece.rv-blende')).toBe(true);

    // M04: Überdehnung (> 38 %) erzeugt V-M04-06
    const m04 = instWith('M04', 'r1', { gegenstandBreite: 10, gegenstandDicke: 5, zug: 12 });
    const c04 = construct(makeProj([m04]));
    expect(c04.findings.some((f) => f.ruleId === 'V-M04-06')).toBe(true);

    // M06: Nadelspiel-Bündel ist breiter als Einzel; Etikett erzeugt Vinyl-Stück
    const m06Einzel = instWith('M06', 'r1', { buendel: 'einzel', etikett: false });
    const m06Spiel = instWith('M06', 'r1', { buendel: 'nadelspiel', etikett: true });
    const pSpiel = makeProj([m06Spiel], { widthMm: 280, heightMm: 300 });
    expect(moduleDef('M06').width(m06Spiel.params, ctx)).toBeGreaterThan(moduleDef('M06').width(m06Einzel.params, ctx));
    const c06 = construct(pSpiel);
    expect(c06.pieces.some((pc) => pc.material === 'vinyl')).toBe(true);
    expect(c06.materials.some((m) => m.kind === 'vinyl')).toBe(true);

    // M08: unproportional breite Knopflasche (V-M08-05)
    const m08 = instWith('M08', 'r1', { knopfDurchmesser: 12, laschenBreite: 48 });
    expect(construct(makeProj([m08])).findings.some((f) => f.ruleId === 'V-M08-05')).toBe(true);

    // M11: Schlaufen-Variante nutzt elastische Kordel statt Metallhaken
    const m11 = instWith('M11', 'r1', { halterArt: 'schlaufen' });
    const c11 = construct(makeProj([m11]));
    expect(c11.materials.some((m) => m.labelKey === 'mat.elastik-schlaufen')).toBe(true);

    // M12, M15, M16 neue Warnregeln
    const m12 = instWith('M12', 'r1', { schraeg: true, hoehe: 45 });
    expect(construct(makeProj([m12])).findings.some((f) => f.ruleId === 'V-M12-04')).toBe(true);

    const m15 = instWith('M15', 'r1', { breite: 130, hoehe: 50 });
    expect(construct(makeProj([m15])).findings.some((f) => f.ruleId === 'V-M15-03')).toBe(true);

    const m16 = instWith('M16', 'r1', { breite: 26 });
    expect(construct(makeProj([m16])).findings.some((f) => f.ruleId === 'V-M16-03')).toBe(true);
  });

  it('Store.setParam führt gekoppelte Anpassungen atomar aus und setzt informativen Toast', () => {
    const inst = makeInstance('M09', 'r1');
    const p = makeProj([inst], { widthMm: 260 });
    const imp = useStore.getState().importProject(toFile(p), { force: true });
    expect(imp.ok).toBe(true);
    useStore.getState().setParam(inst.id, 'ringe', 11);
    const updated = useStore.getState().project.modules.find((m) => m.id === inst.id)!;
    // 11 Ringe passen nicht in den 260-mm-Kanal → auf die Kapazität (8) begrenzt.
    expect(updated.params.ringe).toBe(8);
    const placed = useStore.getState().construction.modules.find((m) => m.instanceId === inst.id)!;
    expect(placed.parametric.outerWidthMm).toBeGreaterThan(moduleDef('M09').width(inst.params, layoutCtx(260, 300)));
    expect(useStore.getState().toasts.length).toBeGreaterThan(0);
  });
});

describe('M09 Ringgrößen-Katalog (ISO 8653) & Zuschnitt', () => {
  it('bietet ausschließlich genormte Ringgrößen 44–70 an', () => {
    expect(RING_SIZES).toHaveLength(27);
    expect(RING_SIZES[0]!.size).toBe(44);
    expect(RING_SIZES[RING_SIZES.length - 1]!.size).toBe(70);
    // Nur ganze Größen: 53,5 oder 54,5 sind keine handelsüblichen Ringgrößen.
    expect(ringSizeByValue(53.5)).toBeUndefined();
    expect(ringSizeByValue('54')!.innerDiameterMm).toBe(17.2);
    expect(ringSizeByValue(44)!.innerDiameterMm).toBe(14);

    const options = moduleDef('M09').fields.find((f) => f.key === 'ringGroesse')!.options ?? [];
    expect(options.map((o) => o.value)).toEqual(RING_SIZES.map((s) => String(s.size)));
  });

  it('leitet Bandbreite und Zuschnitt aus Ringgröße, Polsterung und Materialdicke ab', () => {
    const cut = (params: Params): { netH: number; h: number; netW: number } => {
      const c = construct(makeProj([makeInstance('M09', 'r1', params)]));
      const piece = c.pieces.find((pc) => pc.nameKey === 'piece.ring-band')!;
      return { netH: piece.netH, h: piece.h, netW: piece.netW };
    };

    // Größe 54 (Ø 17,2), Polsterung 6 → Dicke 7; Bandbreite = ⌊√(15,7² − 7²)⌋ = 14
    const stdParams = { ringGroesse: '54', polsterung: 6 };
    const std = cut(stdParams);
    expect(ringBandMetrics(stdParams).bandWidthMm).toBe(14);
    expect(std.netH).toBe(2 * (14 + 7)); // Schlauchumfang inkl. Materialstärke
    expect(std.h).toBe(2 * (14 + 7) + 2 * 10); // + 2 × Nahtzugabe

    // Mehr Polsterung → schmaleres Band (dickere Wand passt schlechter durch den Ring)
    const thick = { ringGroesse: '54', polsterung: 9 };
    expect(ringBandMetrics(thick).bandWidthMm).toBeLessThan(ringBandMetrics(stdParams).bandWidthMm);
    // Größerer Ring → breiteres Band
    const bigger = { ringGroesse: '60', polsterung: 6 };
    expect(ringBandMetrics(bigger).bandWidthMm).toBeGreaterThan(ringBandMetrics(stdParams).bandWidthMm);
    expect(cut(bigger).netH).toBe(2 * (ringBandMetrics(bigger).bandWidthMm + ringBandMetrics(bigger).thicknessMm));
  });

  it('verhindert unzulässige Kombinationen und meldet sie konkret', () => {
    // 12 mm Polsterung passen nicht durch eine Ringöffnung von 14 mm
    const c = construct(makeProj([makeInstance('M09', 'r1', { ringGroesse: '44', polsterung: 12 })], { widthMm: 400 }));
    const f = c.findings.find((x) => x.ruleId === 'V-M09-04');
    expect(f?.severity).toBe('error');
    expect(f?.values.max).toBe(6);
    expect(c.metrics.errorCount).toBeGreaterThan(0);
  });
});

describe('#90 M21 prüft dieselbe physische Achse wie das gedrehte Layout', () => {
  it.each([0, 90, 180, 270] as const)('Rotation %d°: belegtes Rechteck und Grenzprüfung stimmen überein', (rotation) => {
    const inst = instWith('M21', 'r1', { breite: 180, hoehe: 120, passformSpielMm: 8 }, { rotation });
    const c = construct(makeProj([inst], { widthMm: 260, heightMm: 360 }));
    const placed = c.modules.find((m) => m.instanceId === inst.id)!;
    const expectedW = rotation % 180 === 90 ? 120 : 180;
    const expectedH = rotation % 180 === 90 ? 180 : 120;
    expect(placed.rect.w).toBe(expectedW);
    expect(placed.rect.h).toBe(expectedH);
    expect(c.findings.some((f) => f.ruleId === 'V-M21-03' || f.ruleId === 'V-M21-04')).toBe(false);

    // 300 mm ist in der 260-mm-Breite unzulässig, aber zulässig an der 360-mm-Höhenachse.
    const wide = instWith('M21', 'r1', { breite: 300, hoehe: 100, passformSpielMm: 8 }, { rotation });
    const constrained = construct(makeProj([wide], { widthMm: 260, heightMm: 360 }));
    const shouldOverflow = rotation % 180 === 0;
    expect(constrained.findings.some((f) => f.ruleId === 'V-M21-03')).toBe(shouldOverflow);
  });
});

describe('Neue Module M17–M21 & globale Regeln V-G-25 / V-G-26', () => {
  it('M17 Sicht-RV-Fach: erzeugt Vinyl-Material, Blenden und meldet zu schmales Sichtfenster (V-M17-04)', () => {
    const ok = makeInstance('M17', 'r1');
    const cOk = construct(makeProj([ok]));
    expect(cOk.findings.filter((f) => f.severity === 'error')).toHaveLength(0);
    expect(cOk.materials.some((m) => m.kind === 'vinyl')).toBe(true);
    expect(cOk.pieces.some((pc) => pc.nameKey === 'piece.sicht-fenster')).toBe(true);

    const cramped = instWith('M17', 'r1', { hoehe: 60, blendenHoehe: 25 }); // 60 - 50 = 10 < 24 mm
    const cErr = construct(makeProj([cramped]));
    const f = cErr.findings.find((x) => x.ruleId === 'V-M17-04');
    expect(f?.severity).toBe('error');
    expect(f?.fix).toBeDefined();
  });

  it('M18 Gestaffeltes Stufenfach: leitet Gesamthöhe aus Stufen und Versatz ab und erzeugt je Stufe ein Schnittteil', () => {
    const m18 = instWith('M18', 'r1', { breite: 160, stufen: 3, vorderHoehe: 60, stufenVersatz: 25 });
    expect(moduleDef('M18').height(m18.params, layoutCtx())).toBe(110); // 60 + 2*25
    const c = construct(makeProj([m18]));
    expect(c.findings.filter((f) => f.severity === 'error')).toHaveLength(0);
    expect(c.pieces.filter((pc) => pc.nameKey === 'piece.stufenfach')).toHaveLength(3);
  });

  it('M19 Bindeband-Verschluss: zählt als gültiger Verschluss (kein V-G-10) und prüft Mindest-Bandlänge', () => {
    const m01 = makeInstance('M01', 'r1');
    const m19 = makeInstance('M19', 'r2');
    const p = makeProj([m01, m19]);
    const c = construct(p);
    expect(c.findings.some((f) => f.ruleId === 'V-G-10')).toBe(false);
    expect(c.evaluation.checklist.find((ch) => ch.id === 'chk-closure')?.status).toBe('pass');

    // Zu kurzes Wickelband erzeugt Fehler V-M19-01
    const shortWrap = instWith('M19', 'r2', { bindeArt: 'wickeln', bandbreite: 14, laenge: 220 });
    const cShort = construct(makeProj([shortWrap]));
    expect(cShort.findings.some((f) => f.ruleId === 'V-M19-01')).toBe(true);

    // Wechsel auf Wickelband via resolveParametricChange passt Bandlänge automatisch an
    const res = resolveParametricChange('M19', m19.params, 'bindeArt', 'wickeln', layoutCtx(220, 280));
    expect(Number(res.params.laenge)).toBeGreaterThanOrEqual(400);
  });

  it('M20 Tragegriff / Aufhänger: unterscheidet ergonomische Bogenlänge und Bandbreite', () => {
    const m20 = makeInstance('M20', 'r1');
    const p = makeProj([m20]);
    const cOk = construct(p);
    expect(cOk.findings.filter((f) => f.severity === 'error')).toHaveLength(0);

    // Zu kurzer Bogen für Hand-Tragegriff → V-M20-03
    const shortArc = instWith('M20', 'r1', { griffArt: 'tragegriff', bandbreite: 22, bogenLaenge: 110, verstaerkt: true });
    expect(construct(makeProj([shortArc])).findings.some((f) => f.ruleId === 'V-M20-03')).toBe(true);

    // Umschalten auf Aufhänger passt Bogenlänge ergonomisch an
    const res = resolveParametricChange('M20', m20.params, 'griffArt', 'aufhaenger', layoutCtx(220, 280));
    expect(Number(res.params.bogenLaenge)).toBeLessThanOrEqual(140);
  });

  it('M21 Herausnehmbarer Einsatz & V-G-25: erkennt gegenüberliegende Beschlag-Kollision und löst sie durch Trennblatt', () => {
    const leftRing = instWith('M09', 'r1', undefined, { side: 'left' });
    const rightEar = instWith('M10', 'r1', undefined, { side: 'right' });
    const pCollide = makeProj([leftRing, rightEar], { widthMm: 200, heightMm: 240 });
    const cCollide = construct(pCollide);
    const f25 = cCollide.findings.find((f) => f.ruleId === 'V-G-25');
    expect(f25?.severity).toBe('warn');
    expect(f25?.fix).toEqual({ kind: 'addModule', typeId: 'M21' });

    // #93: Die Schutzlage wirkt nur dort, wo sie liegt. Ein Trennblatt auf der
    // linken Fläche deckt die Kollisionszone der rechten Fläche nicht ab — die
    // Warnung muss bleiben. (Der alte Test erwartete hier fälschlich Ruhe und
    // zementierte damit die globale Unterdrückung.)
    const divider = instWith(
      'M21',
      'r2',
      {
        breite: 150,
        hoehe: 160,
        befestigung: 'druckknopf',
        kernStaerke: 'mittel',
        passformSpielMm: 10,
      },
      { side: 'left' },
    );
    const pWithDivider = makeProj([leftRing, rightEar, divider], {
      widthMm: 200,
      heightMm: 260,
      rows: [
        { id: 'r1', side: 'left', order: 0 },
        { id: 'r2', side: 'left', order: 1 },
      ],
    });
    const cOffside = construct(pWithDivider);
    expect(cOffside.findings.some((f) => f.ruleId === 'V-G-25'), 'Trennblatt liegt nicht über der Kollision').toBe(true);

    // Erst eine Schutzlage GENAU über der Kollisionszone hebt die Warnung auf.
    const covering = instWith(
      'M21',
      'r1',
      { breite: 120, hoehe: 60, befestigung: 'druckknopf', kernStaerke: 'mittel', passformSpielMm: 10 },
      { side: 'right' },
    );
    const pCovered = makeProj([leftRing, rightEar, { ...covering, xMm: 20, yMm: 8 }], {
      widthMm: 200,
      heightMm: 260,
      rows: [
        { id: 'r1', side: 'left', order: 0 },
        { id: 'r2', side: 'left', order: 1 },
      ],
    });
    const cSafe = construct(pCovered);
    expect(cSafe.findings.some((f) => f.ruleId === 'V-G-25')).toBe(false);
    expect(checkConstructionInvariants(pCovered, cSafe)).toEqual([]);
  });

  it('V-G-26: erkennt blockierten oberen Eingriff bei frei platzierten Modulen und bietet moveModuleFree-Fix', () => {
    const pocket = instWith('M01', 'r1', { breite: 100, hoehe: 80 }, { xMm: 20, yMm: 120 });
    // 34 + 80 = 114 → nur 6 mm Abstand über pocket.yMm (120) < 14 mm
    const blocker = instWith('M01', 'r1', { breite: 100, hoehe: 80 }, { xMm: 20, yMm: 34 });

    const p = makeProj([blocker, pocket], { widthMm: 200, heightMm: 260 });
    const c = construct(p);
    const f26 = c.findings.find((f) => f.ruleId === 'V-G-26');
    expect(f26?.severity).toBe('warn');
    expect(f26?.fix?.kind).toBe('moveModuleFree');
  });
});

describe('Real-World Referenz-Szenarien (Stricknadel-Buch, Schmuck-Rolle, Kabel-Case, Aquarell-Etui)', () => {
  it('Stricknadel-Buch mit M06 (Etikett), M17 (Vinyl-RV), M18 (Stufenfach), M19 (Bindeband) und M20 (Tragegriff) baut fehlerfrei inkl. HTML & PDF', async () => {
    const m06 = instWith('M06', 'r1', { nadellaenge: 160, nadelstaerke: 4, paare: 4, buendel: 'nadelspiel', etikett: true }, { side: 'left' });
    const m17 = instWith('M17', 'r1', { breite: 180, hoehe: 95, fensterMaterial: 'vinyl', blendenHoehe: 18, inhaltTiefe: 8 }, { side: 'right' });
    const m18 = instWith('M18', 'r2', { breite: 180, stufen: 3, vorderHoehe: 55, stufenVersatz: 22 }, { side: 'right' });
    const m19 = instWith('M19', 'r2', undefined, { side: 'left' });
    const m20 = instWith('M20', 'r2', undefined, { side: 'left' });

    const p = makeProj([m06, m17, m18, m19, m20], {
      widthMm: 240,
      heightMm: 310,
      rows: [
        { id: 'r1', side: 'left', order: 0 },
        { id: 'r2', side: 'left', order: 1 },
      ],
    });
    expect(validateProject(p).ok).toBe(true);
    const c = construct(p);
    expect(c.findings.filter((f) => f.severity === 'error')).toHaveLength(0);
    expect(checkConstructionInvariants(p, c)).toEqual([]);
    expect(c.materials.some((m) => m.kind === 'vinyl')).toBe(true);

    // Print-HTML enthält funktional-parametrische Modulübersicht
    const strings: PrintStrings = {
      title: 'Stricknadel-Buch',
      projectLabel: 'Organizer-Studio',
      materialLabel: 'Materialliste',
      cutLabel: 'Zuschnitt',
      pageMapLabel: 'Seiten',
      instructionsLabel: 'Anleitung',
      calibrationLabel: 'Kalibrierung',
      calibrationHint: '100 mm messen',
      seamAllowance: 'NZ',
      piece: 'Teil',
      count: 'Teile',
      size: 'Maße',
      sizeOpen: 'Offen',
      sizeFlap: 'Seite',
      grain: 'Fadenlauf',
      glue: 'kleben',
      warning: 'Testen',
      step: 'Schritt',
      materialExact: 'exakt',
      materialEstimated: 'geschätzt',
      footer: 'Footer',
      legend: 'Legende',
    };
    const html = buildPrintHtml(c, 'Stricknadel-Buch', strings, [], [], []);
    expect(html).toContain('M17');
    expect(html).toContain('M18');
    expect(html).toContain('<th>Auslegung</th>');
    expect(html).toContain('<th>Nutzmaß</th>');
    expect(html).toContain('<th>Kapazität</th>');

    // PDF-Build erfolgreich mit allen neuen Modulen
    const pdf = await buildPdf(c, {
      title: 'Stricknadel-Buch',
      subtitle: 'Organizer-Studio',
      calibration: '100 mm',
      calibrationHint: 'Nachmessen',
      materials: [],
      cutList: [],
      instructions: [],
      piece: 'Teile',
      footer: 'Footer',
    });
    expect(pdf.bytes.byteLength).toBeGreaterThan(2000);
    expect(pdf.pages).toBeGreaterThanOrEqual(2);
  });

  it('Kabel-Case (M04 + M17 + M20) & Aquarell-Etui (M12 + M13 + M05 + M01 + M08) erfüllen alle 19 Invarianten ohne Fehler', () => {
    const cableMods: Instance[] = [
      instWith('M04', 'r1', { breite: 180, loops: 4, gegenstandBreite: 26, gegenstandDicke: 12, bandbreite: 25, zug: 5 }, { side: 'left' }),
      instWith('M17', 'r1', { breite: 180, hoehe: 110, fensterMaterial: 'netz', blendenHoehe: 18, inhaltTiefe: 10 }, { side: 'right' }),
      instWith('M20', 'r2', { griffArt: 'aufhaenger', bandbreite: 15, bogenLaenge: 110, verstaerkt: true }, { side: 'left' }),
      instWith('M07', 'r2', undefined, { side: 'right' }),
    ];
    const pCable = makeProj(cableMods, { widthMm: 220, heightMm: 260 });
    const cCable = construct(pCable);
    expect(cCable.findings.filter((f) => f.severity === 'error')).toHaveLength(0);
    expect(checkConstructionInvariants(pCable, cCable)).toEqual([]);

    const paintMods: Instance[] = [
      instWith('M12', 'r1', { breite: 160, hoehe: 95, sections: 5, schraeg: true }, { side: 'left' }),
      instWith('M13', 'r2', { breite: 160, hoehe: 60, druckknopf: true }, { side: 'left' }),
      instWith('M05', 'r1', { anzahl: 2, umfang: 110, bandbreite: 25 }, { side: 'right' }),
      instWith('M01', 'r2', { breite: 120, hoehe: 90, oberkante: 'gesaeumt', saumbreite: 10, inhaltTiefe: 15 }, { side: 'right' }),
      instWith('M08', 'r2', undefined, { side: 'right' }),
    ];
    const pPaint = makeProj(paintMods, { widthMm: 220, heightMm: 280 });
    const cPaint = construct(pPaint);
    expect(cPaint.findings.filter((f) => f.severity === 'error')).toHaveLength(0);
    expect(checkConstructionInvariants(pPaint, cPaint)).toEqual([]);

    // Sicherstellen, dass alle 21 Module valide evaluateModuleParametrics liefern
    const ctx = layoutCtx(220, 280);
    const allIds: ModuleTypeId[] = MODULES.map((m) => m.id);
    for (const id of allIds) {
      const def = moduleDef(id);
      const res = evaluateModuleParametrics(id, def.defaults, ctx);
      expect(Number.isFinite(res.outerWidthMm)).toBe(true);
      expect(Number.isFinite(res.outerHeightMm)).toBe(true);
    }
  });
});

// ─── #111: V-G-26-Freiraum folgt der Griffgeometrie, nicht einer Typkonstante ─
describe('#111 Griff-Freiraum ist parameterabhängig', () => {
  const ctx = {
    channelFreeMm: mm(220),
    panelWidthMm: mm(240),
    panelHeightMm: mm(200),
    rowHeightMm: mm(180),
    seamAllowanceMm: mm(10),
    fabricWidthMm: mm(900),
    spineWidthMm: mm(30),
  };

  it('breiteres Band erzeugt mehr Freiraum (Aufhänger)', () => {
    const narrow = evaluateModuleParametrics('M20', { griffArt: 'aufhaenger', bandbreite: 12, bogenLaenge: 175 }, ctx);
    const wide = evaluateModuleParametrics('M20', { griffArt: 'aufhaenger', bandbreite: 30, bogenLaenge: 175 }, ctx);
    expect(narrow.compatibility.accessClearanceTopMm).toBeGreaterThan(0);
    expect(wide.compatibility.accessClearanceTopMm).toBeGreaterThan(narrow.compatibility.accessClearanceTopMm);
  });

  it('Tragegriff braucht mehr Freiraum als ein Aufhänger gleicher Bandbreite', () => {
    const handle = evaluateModuleParametrics('M20', { griffArt: 'tragegriff', bandbreite: 22, bogenLaenge: 175 }, ctx);
    const loop = evaluateModuleParametrics('M20', { griffArt: 'aufhaenger', bandbreite: 22, bogenLaenge: 175 }, ctx);
    expect(handle.compatibility.accessClearanceTopMm).toBeGreaterThan(loop.compatibility.accessClearanceTopMm);
  });

  it('der bisher übersprungene Nullfall existiert nicht mehr', () => {
    for (const art of ['tragegriff', 'aufhaenger'] as const) {
      const e = evaluateModuleParametrics('M20', { griffArt: art, bandbreite: 22, bogenLaenge: 175 }, ctx);
      expect(e.compatibility.accessClearanceTopMm, art).toBeGreaterThanOrEqual(PRACTICE.minInsertClearanceMm);
    }
  });
});

// ─── #71: Externe Modulregeln müssen sowohl erreichbar als auch trennscharf sein ─
describe('#71 Außenmodul-Breitenregeln sind erreichbar', () => {
  it.each([
    ['M07', 'V-M07-03'],
    ['M08', 'V-M08-02'],
    ['M19', 'V-M19-02'],
    ['M20', 'V-M20-01'],
  ] as const)('%s: meldet nur bei einer tatsächlich zu schmalen Außenkante (%s)', (typeId, ruleId) => {
    const def = moduleDef(typeId);
    const params = { ...def.defaults };
    const wideContext: LayoutContext = {
      ...layoutCtx(500, 500, 30),
      channelFreeMm: mm(480),
    };
    const footprint = def.width(params, wideContext);
    const validContext = { ...wideContext, channelFreeMm: mm(footprint) };
    const invalidContext = { ...wideContext, channelFreeMm: mm(footprint - 1) };
    const validate = def.validate;
    expect(validate, `${typeId} needs validation`).toBeDefined();
    const findingsFor = (ctx: LayoutContext) => validate!(params, ctx, `reg-${typeId}`);

    expect(findingsFor(validContext).some((finding) => finding.ruleId === ruleId)).toBe(false);
    expect(findingsFor(invalidContext).some((finding) => finding.ruleId === ruleId)).toBe(true);
  });
});
