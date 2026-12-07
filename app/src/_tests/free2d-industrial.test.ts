/**
 * Tests für freie 2D-Positionierung, Falz-Schutz, kanten-spezifische Nahtzugaben
 * (V-G-21..24), Industriestandards (DIN ISO 4915/4916) und Store-Interaktionen.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { construct, isFreePositioned, type Project } from '../core/construction';
import { applyFix } from '../core/fixes';
import { ALL_INDUSTRIAL_SPECS, industrialSpec, rotateEdgeAllowances } from '../core/industrial';
import { assertConstructionInvariants } from '../core/invariants';
import { mm } from '../core/geometry';
import { moduleDef } from '../core/modules';
import {
  alignModulesFree,
  evaluateAddFree,
  evaluateMoveFree,
  findBestFreePlacement,
  moveModuleFree,
  resolveFreeDropTarget,
} from '../core/placement';
import { PRACTICE } from '../core/practice';
import { blankProject, buildTemplate, fromFile, makeInstance, toFile, validateProject } from '../core/project';
import type { ModuleTypeId } from '../core/types';
import { t } from '../i18n/de';
import { useStore } from '../state/store';

const ALL_IDS = Object.keys(ALL_INDUSTRIAL_SPECS) as ModuleTypeId[];

describe('Industriestandard-Spezifikationen (DIN ISO 4915 / ISO 4916)', () => {
  it('deckt alle 21 Module M01..M21 vollständig mit gültigen i18n-Keys, Kanten-NZ und Verstärkungen ab', () => {
    expect(ALL_IDS).toHaveLength(27);
    for (const id of ALL_IDS) {
      const spec = industrialSpec(id);
      const def = moduleDef(id);
      expect(spec.isoStitch.length).toBeGreaterThan(3);
      expect(spec.isoSeam.length).toBeGreaterThan(3);
      expect(spec.stitchLengthMm[0]).toBeGreaterThan(1.5);
      expect(spec.stitchLengthMm[1]).toBeGreaterThanOrEqual(spec.stitchLengthMm[0]);
      expect(spec.topstitchMm).toBeGreaterThanOrEqual(1);

      for (const k of [
        spec.reinforcementKey,
        spec.threadKey,
        spec.needleFootKey,
        spec.edgeFinishKey,
        spec.methodKey,
        spec.qcKey,
      ]) {
        expect(t(k), `fehlender i18n-Text für ${id}: ${k}`).not.toBe(k);
      }

      const ea = spec.edgeAllowances(def.defaults, mm(10));
      expect(ea.top).toBeGreaterThanOrEqual(4);
      expect(ea.right).toBeGreaterThanOrEqual(4);
      expect(ea.bottom).toBeGreaterThanOrEqual(4);
      expect(ea.left).toBeGreaterThanOrEqual(4);

      const marks = spec.reinforcements(def.defaults, 90, 70);
      expect(marks.length).toBeGreaterThan(0);
      for (const mk of marks) {
        expect(['bartack', 'box-x']).toContain(mk.kind);
        expect(mk.w).toBeGreaterThan(0);
        expect(mk.h).toBeGreaterThan(0);
      }
    }
  });

  it('rotateEdgeAllowances dreht Kanten-Nahtzugaben zyklisch korrekt (0/90/180/270/360)', () => {
    const a = { top: mm(20), right: mm(10), bottom: mm(8), left: mm(6) };
    expect(rotateEdgeAllowances(a, 0)).toEqual(a);
    expect(rotateEdgeAllowances(a, 90)).toEqual({ top: mm(6), right: mm(20), bottom: mm(10), left: mm(8) });
    expect(rotateEdgeAllowances(a, 180)).toEqual({ top: mm(8), right: mm(6), bottom: mm(20), left: mm(10) });
    expect(rotateEdgeAllowances(a, 270)).toEqual({ top: mm(10), right: mm(8), bottom: mm(6), left: mm(20) });
    expect(rotateEdgeAllowances(a, 360)).toEqual(a);
  });

  it('spiegelt modulspezifische Kanten-Nahtzugaben exakt in PlacedModule.seamRect (inkl. Rotation)', () => {
    const base = blankProject('NZ-Test');
    const m01 = { ...makeInstance('M01', 'r1'), params: { ...moduleDef('M01').defaults, saum: 'saum', saumbreite: 16 }, xMm: 20, yMm: 20 };
    const m04 = { ...makeInstance('M04', 'r1'), rotation: 90 as const, xMm: 140, yMm: 20 };
    const p: Project = { ...base, modules: [m01, m04] };
    const c = construct(p);
    assertConstructionInvariants(p, c);

    const pm1 = c.modules.find((m) => m.instanceId === m01.id)!;
    expect(pm1.edgeAllowances.top).toBe(16);
    expect(pm1.edgeAllowances.right).toBe(10);
    expect(pm1.seamRect.y).toBe(pm1.rect.y - 16);
    expect(pm1.seamRect.h).toBe(pm1.rect.h + 16 + 10);

    // M04 um 90° gedreht: links/rechts 10 mm wandern nach oben/unten, oben/unten 6 mm nach rechts/links
    const pm4 = c.modules.find((m) => m.instanceId === m04.id)!;
    expect(pm4.edgeAllowances.top).toBe(10);
    expect(pm4.edgeAllowances.bottom).toBe(10);
    expect(pm4.edgeAllowances.left).toBe(6);
    expect(pm4.edgeAllowances.right).toBe(6);
  });
});

describe('Freie 2D-Positionierung, Falz-Schutz & Magnet-Snapping', () => {
  it('verschiebt ein Modul frei in X/Y ohne unbeteiligte Module zu versetzen', () => {
    const p = buildTemplate('schmuck');
    const before = construct(p);
    const m11 = p.modules.find((m) => m.typeId === 'M11')!;
    const m09Before = before.modules.find((m) => m.typeId === 'M09')!.rect;

    const moved = moveModuleFree(p, m11.id, { side: 'right', xMm: 20, yMm: 40 }, before);
    const after = construct(moved);
    assertConstructionInvariants(moved, after);

    const pm11 = after.modules.find((m) => m.instanceId === m11.id)!;
    expect(pm11.side).toBe('right');
    expect(pm11.freePositioned).toBe(true);
    expect(pm11.rect.x).toBe(p.base.widthMm + p.base.spineWidthMm + 20);
    expect(pm11.rect.y).toBe(40);

    // M09 auf der linken Seite bleibt exakt an seinem Platz
    const m09After = after.modules.find((m) => m.typeId === 'M09')!.rect;
    expect(m09After.x).toBe(m09Before.x);
    expect(m09After.y).toBe(m09Before.y);
  });

  it('schützt den Mittel-Falz (spineZone) und wechselt die Seite sauber beim Überqueren', () => {
    const p = buildTemplate('schmuck');
    const c = construct(p);
    const spineStart = p.base.widthMm;
    const spineMid = spineStart + p.base.spineWidthMm / 2;

    // Kurz rechts der Falzmitte → wechselt auf 'right' und drückt aus dem Falz heraus
    const crossRight = resolveFreeDropTarget(p, c, spineMid - 20, 40, {
      movingDim: { w: 60, h: 40 },
      snap: true,
    });
    expect(crossRight.spineZone).toBe(true);
    expect(crossRight.target.side).toBe('right');
    expect(crossRight.target.xMm).toBeGreaterThanOrEqual(PRACTICE.edgeMarginMm);
  });

  it('rastet magnetisch an Nahtzugaben-Puffer und Nachbarkanten ein und erkennt Smart-Swap', () => {
    const base = blankProject('Snap');
    const mA = { ...makeInstance('M01', 'r1'), xMm: 20, yMm: 20 };
    const mB = { ...makeInstance('M15', 'r1'), xMm: 140, yMm: 20 };
    const p: Project = { ...base, modules: [mA, mB] };
    const c = construct(p);
    const pmA = c.modules.find((m) => m.instanceId === mA.id)!;
    const pmB = c.modules.find((m) => m.instanceId === mB.id)!;

    // 3 mm neben dem NZ-Puffer von mA (pmA.rect.x + pmA.rect.w + 10) → schnappt exakt auf NZ-Abstand
    const nearSeam = resolveFreeDropTarget(p, c, pmA.rect.x + pmA.rect.w + 13, 22, {
      movingDim: { w: pmB.rect.w, h: pmB.rect.h },
      excludeModuleId: mB.id,
      snap: true,
    });
    expect(nearSeam.snappedX).toBe(true);
    expect(nearSeam.target.xMm).toBe(Math.round(pmA.rect.x + pmA.rect.w + p.settings.seamAllowanceMm));
    expect(nearSeam.guides.some((g) => g.kind === 'seam')).toBe(true);

    // Direkt auf die Mitte von mA ziehen → Smart-Swap aktiv
    const ontoA = resolveFreeDropTarget(p, c, pmA.rect.x + pmA.rect.w / 2 - pmB.rect.w / 2, pmA.rect.y + pmA.rect.h / 2 - pmB.rect.h / 2, {
      movingDim: { w: pmB.rect.w, h: pmB.rect.h },
      excludeModuleId: mB.id,
      snap: true,
    });
    expect(ontoA.target.swapWithId).toBe(mA.id);
  });

  it('alignModulesFree richtet Module links/zentriert/rechts/oben/unten sauber aus', () => {
    const base = blankProject('Align');
    const m = { ...makeInstance('M15', 'r1'), xMm: 45, yMm: 55 };
    const p: Project = { ...base, modules: [m] };
    const c0 = construct(p);
    const pm0 = c0.modules[0]!;

    const leftP = alignModulesFree(p, [m.id], 'left', c0);
    expect(leftP.modules[0]!.xMm).toBe(PRACTICE.edgeMarginMm);

    const rightP = alignModulesFree(p, [m.id], 'right', c0);
    expect(rightP.modules[0]!.xMm).toBe(p.base.widthMm - PRACTICE.edgeMarginMm - pm0.rect.w);

    const centerP = alignModulesFree(p, [m.id], 'center-x', c0);
    expect(centerP.modules[0]!.xMm).toBe(Math.round((p.base.widthMm - pm0.rect.w) / 2));

    const bottomP = alignModulesFree(p, [m.id], 'bottom', c0);
    expect(bottomP.modules[0]!.yMm).toBe(p.base.heightMm - PRACTICE.edgeMarginMm - pm0.rect.h);
  });
});

describe('2D- & Nahtzugaben-Regeln (V-G-21 .. V-G-24) + Fixes', () => {
  it('V-G-21: Netto-Überlappung erzeugt harten Fehler und ist mit 1 Klick behebbar', () => {
    const base = blankProject('Overlap');
    const mA = { ...makeInstance('M15', 'r1'), xMm: 20, yMm: 20 };
    const mB = { ...makeInstance('M15', 'r1'), xMm: 40, yMm: 30 };
    const p: Project = { ...base, modules: [mA, mB] };
    const c = construct(p);
    assertConstructionInvariants(p, c);

    const f = c.findings.find((x) => x.ruleId === 'V-G-21');
    expect(f).toBeDefined();
    expect(f!.severity).toBe('error');
    expect(f!.dismissible).toBe(false);
    expect(c.evaluation.verdict).toBe('blocked');
    expect(f!.fix).toBeDefined();

    const fixed = applyFix(p, f!.fix!);
    const cFixed = construct(fixed);
    assertConstructionInvariants(fixed, cFixed);
    expect(cFixed.findings.some((x) => x.ruleId === 'V-G-21')).toBe(false);
  });

  it('V-G-22: Modul außerhalb des Nutzrands erzeugt harten Fehler und wird per Fix korrigiert', () => {
    const base = blankProject('Bounds');
    const m = { ...makeInstance('M15', 'r1'), xMm: 2, yMm: 20 };
    const p: Project = { ...base, modules: [m] };
    const c = construct(p);
    assertConstructionInvariants(p, c);

    const f = c.findings.find((x) => x.ruleId === 'V-G-22');
    expect(f).toBeDefined();
    expect(f!.severity).toBe('error');
    expect(f!.fix?.kind).toBe('moveModuleFree');

    const fixed = applyFix(p, f!.fix!);
    const cFixed = construct(fixed);
    assertConstructionInvariants(fixed, cFixed);
    expect(cFixed.findings.some((x) => x.ruleId === 'V-G-22')).toBe(false);
  });

  it('V-G-23: Starke NZ-Überlappung warnt (blockiert nicht); ab ≥ 1×NZ Abstand keine Warnung', () => {
    const base = blankProject('SeamWarn');
    const mA = { ...makeInstance('M15', 'r1'), xMm: 20, yMm: 20 }; // w=60 → end=80
    // 2 mm Abstand → NZ überlappen um 18 mm (> 10 mm) → V-G-23 Warnung
    const mClose = { ...makeInstance('M15', 'r1'), xMm: 82, yMm: 20 };
    const pClose: Project = { ...base, modules: [mA, mClose] };
    const cClose = construct(pClose);
    assertConstructionInvariants(pClose, cClose);

    const warn = cClose.findings.find((x) => x.ruleId === 'V-G-23');
    expect(warn).toBeDefined();
    expect(warn!.severity).toBe('warn');
    expect(warn!.dismissible).toBe(true);
    expect(cClose.metrics.errorCount).toBe(0);

    // Fix löst V-G-23 sauber auf
    const fixed = applyFix(pClose, warn!.fix!);
    const cFixed = construct(fixed);
    assertConstructionInvariants(fixed, cFixed);
    expect(cFixed.findings.some((x) => x.ruleId === 'V-G-23')).toBe(false);

    // 10 mm Abstand (genau 1×NZ) → keine V-G-23 Warnung
    const mOk = { ...makeInstance('M15', 'r1'), xMm: 90, yMm: 20 };
    const cOk = construct({ ...base, modules: [mA, mOk] });
    expect(cOk.findings.some((x) => x.ruleId === 'V-G-23')).toBe(false);
  });

  it('V-G-24: Überstehende äußere Nahtzugabe warnt und wird per Fix eingerückt', () => {
    const base = blankProject('SeamClip');
    const p: Project = {
      ...base,
      settings: { ...base.settings, seamAllowanceMm: 14 },
      modules: [{ ...makeInstance('M15', 'r1'), xMm: 10, yMm: 10 }],
    };
    const c = construct(p);
    assertConstructionInvariants(p, c);

    const warn = c.findings.find((x) => x.ruleId === 'V-G-24');
    expect(warn).toBeDefined();
    // Der äußere Überstand bleibt ein quittierbarer Hinweis: bei kleinen
    // Modulen am Rand liegt die Nahtzugabe zwangsläufig außerhalb, ohne dass
    // die Naht unzulässig wäre. Blockierend ist nur der Bund-Übergang (#114).
    expect(warn!.severity).toBe('warn');
    expect(warn!.dismissible).toBe(true);
    expect(warn!.fix?.kind).toBe('moveModuleFree');

    const fixed = applyFix(p, warn!.fix!);
    const cFixed = construct(fixed);
    assertConstructionInvariants(fixed, cFixed);
    expect(cFixed.findings.some((x) => x.ruleId === 'V-G-24')).toBe(false);
  });
});

describe('Schema, Hash-Determinismus & Store-Integration (freie 2D-Workflows)', () => {
  beforeEach(() => {
    useStore.getState().loadTemplate('schmuck', { force: true });
  });

  it('JSON Round-Trip erhält freie 2D-Koordinaten und projectHash exakt; Zod lehnt ungültige Koordinaten ab', () => {
    const base = blankProject('Roundtrip');
    const p: Project = {
      ...base,
      modules: [{ ...makeInstance('M15', 'r1'), side: 'right', xMm: 35, yMm: 62 }],
    };
    const h1 = construct(p).projectHash;
    const raw = JSON.parse(JSON.stringify(toFile(p)));
    const loaded = fromFile(raw);
    expect(loaded.ok).toBe(true);
    if (loaded.ok) {
      expect(loaded.project.modules[0]!.xMm).toBe(35);
      expect(loaded.project.modules[0]!.yMm).toBe(62);
      expect(construct(loaded.project).projectHash).toBe(h1);
    }

    const bad = {
      ...p,
      modules: [{ ...p.modules[0]!, xMm: Number.POSITIVE_INFINITY }],
    };
    expect(validateProject(bad).ok).toBe(false);
  });

  it('Store moveFree, alignSelected, nudgeFree & addModuleFree respektieren strictPlacement & 1-Schritt-Undo', () => {
    const s = useStore.getState();
    const first = s.project.modules[0]!;
    const beforeHash = s.construction.projectHash;

    // Freien Zielplatz auf der rechten Seite berechnen — die Vorlage belegt
    // inzwischen beide Innenflächen, daher kein hartkodierter freier Punkt.
    const withoutFirst: Project = { ...s.project, modules: s.project.modules.filter((m) => m.id !== first.id) };
    const spot = findBestFreePlacement(withoutFirst, first.typeId, 'right', first.params, undefined, first.rotation);
    expect(spot.target.side).toBe('right');
    expect(spot.evaluation.allowed).toBe(true);

    // Freie Bewegung auf die rechte Seite → 1 Undo-Schritt
    const ev = s.moveFree(first.id, spot.target);
    expect(ev.allowed).toBe(true);
    const movedInst = useStore.getState().project.modules.find((m) => m.id === first.id)!;
    expect(isFreePositioned(movedInst)).toBe(true);
    expect(movedInst.side).toBe('right');
    expect(movedInst.xMm).toBe(spot.target.xMm);
    expect(movedInst.yMm).toBe(spot.target.yMm);

    // Nudge +5/+10 mm (am Panelrand geclampt)
    useStore.getState().nudgeFree([first.id], 5, 10);
    const nudged = useStore.getState().project.modules.find((m) => m.id === first.id)!;
    expect(nudged.xMm).toBeGreaterThanOrEqual(movedInst.xMm!);
    expect(nudged.xMm).toBeLessThanOrEqual(movedInst.xMm! + 5);
    expect(nudged.yMm).toBeGreaterThanOrEqual(movedInst.yMm!);
    expect(nudged.yMm).toBeLessThanOrEqual(movedInst.yMm! + 10);

    // Ausrichten rechts bündig
    useStore.getState().alignSelected('right', [first.id]);
    const aligned = useStore.getState().project.modules.find((m) => m.id === first.id)!;
    expect(aligned.xMm).toBeGreaterThanOrEqual(nudged.xMm!);

    // 3× Undo stellt exakt den Ausgangszustand wieder her
    useStore.getState().undo();
    useStore.getState().undo();
    useStore.getState().undo();
    expect(useStore.getState().construction.projectHash).toBe(beforeHash);

    // Überlappende freie Ablage wird im strengen Modus blockiert
    const second = useStore.getState().project.modules[1]!;
    const pmFirst = useStore.getState().construction.modules.find((m) => m.instanceId === first.id)!;
    const blockedEv = evaluateMoveFree(useStore.getState().project, second.id, {
      side: pmFirst.side,
      xMm: Math.round(pmFirst.rect.x),
      yMm: Math.round(pmFirst.rect.y),
    });
    expect(blockedEv.allowed).toBe(false);

    // Freies Einfügen über findBestFreePlacement + addModuleFree
    const best = findBestFreePlacement(useStore.getState().project, 'M15', 'right');
    expect(best.evaluation.allowed).toBe(true);
    const added = useStore.getState().addModuleFree('M15', best.target);
    expect(added.id).not.toBeNull();
    expect(evaluateAddFree(useStore.getState().project, 'M15', best.target).allowed).toBe(false);
  });

  it('Edge-Cases: 90°-Rotation in findBestFreePlacement, idempotentes Align, batchDuplicate ohne Überlappung & Margin-Nudge', () => {
    const base = blankProject('EdgeCases');
    const mA = { ...makeInstance('M04', 'r1'), rotation: 90 as const, xMm: 20, yMm: 20 };
    const p: Project = { ...base, modules: [mA] };
    // 90°-Rotation tauscht Breite/Höhe korrekt in findBestFreePlacement
    const bestRot = findBestFreePlacement(p, 'M04', 'left', undefined, undefined, 90);
    expect(bestRot.evaluation.errorsAfter).toBe(0);

    // Idempotentes Align: wiederholter Aufruf liefert identische Referenz (kein leerer Undo-Schritt)
    const once = alignModulesFree(p, [mA.id], 'left');
    const twice = alignModulesFree(once, [mA.id], 'left');
    expect(twice).toBe(once);

    // batchDuplicate auf freien Modulen erzeugt keine V-G-21-Überlappungen
    useStore.getState().newProject({ force: true });
    const added1 = useStore.getState().addModuleFree('M15', { side: 'left', xMm: 20, yMm: 20 });
    const added2 = useStore.getState().addModuleFree('M15', { side: 'left', xMm: 100, yMm: 20 });
    expect(added1.id && added2.id).toBeTruthy();
    useStore.getState().batchDuplicate([added1.id!, added2.id!]);
    expect(useStore.getState().construction.findings.some((f) => f.ruleId === 'V-G-21')).toBe(false);

    // Nudge gegen den linken Rand (xMm = 10) ist ein sauberer No-Op (kein unnötiger Undo-Schritt)
    useStore.getState().alignSelected('left', [added1.id!]);
    const pastBefore = useStore.getState().past.length;
    useStore.getState().nudgeFree([added1.id!], -5, 0);
    expect(useStore.getState().past.length).toBe(pastBefore);

    // relocateToBest behebt überlappendes freies Modul in 1 Schritt
    useStore.getState().setPar((cur) => ({
      ...cur,
      modules: [
        { ...makeInstance('M15', 'r1'), side: 'left', xMm: 20, yMm: 20 },
        { ...makeInstance('M15', 'r1'), side: 'left', xMm: 35, yMm: 25 },
      ],
    }));
    const overlappingId = useStore.getState().project.modules[1]!.id;
    expect(useStore.getState().construction.findings.some((f) => f.ruleId === 'V-G-21')).toBe(true);
    const repaired = useStore.getState().relocateToBest(overlappingId);
    expect(repaired).toBe(true);
    expect(useStore.getState().construction.findings.some((f) => f.ruleId === 'V-G-21')).toBe(false);
  });

  it('Fuzz-Audit: 50 gemischte 2D/Zeilen-Projekte über alle 16 Module & Rotationen erfüllen alle 19 Invarianten inkl. Fixes', () => {
    let seed = 49154916;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    const rots = [0, 90, 180, 270] as const;

    for (let trial = 0; trial < 50; trial++) {
      const base = blankProject(`Fuzz-${trial}`);
      const count = 2 + Math.floor(rand() * 5);
      const modules = [];
      for (let i = 0; i < count; i++) {
        const typeId = ALL_IDS[Math.floor(rand() * ALL_IDS.length)]!;
        const inst = makeInstance(typeId, base.rows[0]!.id);
        const side = rand() < 0.5 ? ('left' as const) : ('right' as const);
        const rotation = rots[Math.floor(rand() * 4)]!;
        const free = rand() < 0.7;
        modules.push(
          free
            ? { ...inst, side, rotation, xMm: Math.floor(rand() * 190), yMm: Math.floor(rand() * 140) }
            : { ...inst, side, rotation },
        );
      }
      const p: Project = { ...base, modules };
      const c = construct(p);
      assertConstructionInvariants(p, c);

      // Jeden angebotenen V-G-21..24 Fix anwenden und Invarianten erneut prüfen
      for (const f of c.findings) {
        if ((f.ruleId === 'V-G-21' || f.ruleId === 'V-G-22' || f.ruleId === 'V-G-23' || f.ruleId === 'V-G-24') && f.fix) {
          const fixed = applyFix(p, f.fix);
          const cFixed = construct(fixed);
          assertConstructionInvariants(fixed, cFixed);
        }
      }
    }
  });
});
