/**
 * Industriestandard-Nähdaten je Modul (DIN ISO 4915 Sticharten · ISO 4916 Nahtklassen).
 *
 * Reine, deterministische Spezifikation ohne React/DOM/Zeit/Zufall.
 * Grundlage:
 * - DIN ISO 4915 / DIN 61400 (301 Doppelsteppstich, 304 Zickzack/Riegel/Knopfloch)
 * - DIN ISO 4916 (1.01 Schließ-/Verstürznaht, 2.01/2.04 Aufstepp-/Überlappungsnaht,
 *   3.01 Einfass-/Belegnaht, 5.01 Teilungs-/Steppnaht, 6.03 Doppelsaum, 7.01 Bandansatz)
 * - Taschen- & Etui-Konfektion (Riegel an Belastungsecken, Box-X an Gurtband-Ankern,
 *   modulspezifische Kanten-Nahtzugaben je Verarbeitungsart).
 */
import { mm } from './geometry';
import type { EdgeAllowances, IndustrialSewingSpec, ModuleTypeId, Params, ReinforcementMark } from './types';

const num = (p: Params, k: string, fallback: number): number => {
  const v = p[k];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
};

const bool = (p: Params, k: string, fallback: boolean): boolean => {
  const v = p[k];
  return typeof v === 'boolean' ? v : fallback;
};

const str = (p: Params, k: string, fallback: string): string => {
  const v = p[k];
  return typeof v === 'string' ? v : fallback;
};

const uniform = (nz: number): EdgeAllowances => {
  const v = mm(Math.max(4, Math.round(nz)));
  return { top: v, right: v, bottom: v, left: v };
};

const edges = (top: number, right: number, bottom: number, left: number): EdgeAllowances => ({
  top: mm(Math.max(4, Math.round(top))),
  right: mm(Math.max(4, Math.round(right))),
  bottom: mm(Math.max(4, Math.round(bottom))),
  left: mm(Math.max(4, Math.round(left))),
});

/** Dreht lokale Kanten-Nahtzugaben (0°/90°/180°/270° im Uhrzeigersinn) in Welt-Orientierung. */
export function rotateEdgeAllowances(a: EdgeAllowances, rotation: number): EdgeAllowances {
  const r = ((rotation % 360) + 360) % 360;
  if (r === 90) return { top: a.left, right: a.top, bottom: a.right, left: a.bottom };
  if (r === 180) return { top: a.bottom, right: a.left, bottom: a.top, left: a.right };
  if (r === 270) return { top: a.right, right: a.bottom, bottom: a.left, left: a.top };
  return a;
}

/** Zwei obere Eckriegel (ISO 304) für aufgesetzte Taschen. */
const topCornerTacks = (w: number, insetY = 2.2): ReinforcementMark[] => {
  const tw = Math.min(6, Math.max(3, w * 0.1));
  if (w < 16) return [];
  return [
    { kind: 'bartack', x: 1.5, y: insetY, w: tw, h: 2.2 },
    { kind: 'bartack', x: Math.max(1.5, w - 1.5 - tw), y: insetY, w: tw, h: 2.2 },
  ];
};

const SPECS: Record<ModuleTypeId, IndustrialSewingSpec> = {
  M01: {
    isoStitch: 'ISO 301 + 304',
    isoSeam: 'ISO 2.04 · 6.03',
    stitchLengthMm: [2.5, 3.0],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.pocketCorners',
    threadKey: 'ind.thread.standard',
    needleFootKey: 'ind.foot.edgeStitch',
    edgeFinishKey: 'ind.edge.doubleHemTurn',
    methodKey: 'ind.M01.method',
    qcKey: 'ind.qc.pocketFlat',
    edgeAllowances: (p, nz) => {
      const top = p.saum === 'einfassung' ? Math.max(6, Math.round(nz * 0.7)) : Math.max(nz, num(p, 'saumbreite', 10));
      return edges(top, nz, nz, nz);
    },
    reinforcements: (_p, w) => topCornerTacks(w),
  },
  M02: {
    isoStitch: 'ISO 301 + 304',
    isoSeam: 'ISO 2.04 · 5.01 · 6.03',
    stitchLengthMm: [2.5, 3.0],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.pocketAndDividers',
    threadKey: 'ind.thread.standard',
    needleFootKey: 'ind.foot.edgeStitch',
    edgeFinishKey: 'ind.edge.doubleHemTurn',
    methodKey: 'ind.M02.method',
    qcKey: 'ind.qc.dividerStraight',
    edgeAllowances: (_p, nz) => edges(Math.max(nz, 10), nz, nz, nz),
    reinforcements: (p, w) => {
      const out = topCornerTacks(w);
      const sections = Math.max(1, Math.round(num(p, 'sections', 3)));
      for (let i = 1; i < sections; i++) {
        const dx = (w * i) / sections;
        out.push({ kind: 'bartack', x: dx - 2.5, y: 2.2, w: 5, h: 2.2 });
      }
      return out;
    },
  },
  M03: {
    isoStitch: 'ISO 301 + 304',
    isoSeam: 'ISO 1.01 · 2.04',
    stitchLengthMm: [2.8, 3.2],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.zipEnds',
    threadKey: 'ind.thread.standard',
    needleFootKey: 'ind.foot.zipper',
    edgeFinishKey: 'ind.edge.baggedLined',
    methodKey: 'ind.M03.method',
    qcKey: 'ind.qc.zipSmooth',
    edgeAllowances: (_p, nz) => uniform(nz),
    reinforcements: (_p, w) => [
      { kind: 'bartack', x: 2, y: 7, w: 4.5, h: 2.2 },
      { kind: 'bartack', x: Math.max(2, w - 6.5), y: 7, w: 4.5, h: 2.2 },
    ],
  },
  M04: {
    isoStitch: 'ISO 301 + 304',
    isoSeam: 'ISO 7.01',
    stitchLengthMm: [2.2, 2.8],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.elasticTacks',
    threadKey: 'ind.thread.heavy',
    needleFootKey: 'ind.foot.bartack',
    edgeFinishKey: 'ind.edge.elasticTail',
    methodKey: 'ind.M04.method',
    qcKey: 'ind.qc.elasticTension',
    edgeAllowances: (_p, nz) => edges(Math.max(6, Math.round(nz * 0.6)), nz, Math.max(6, Math.round(nz * 0.6)), nz),
    reinforcements: (p, w, h) => {
      const loops = Math.max(1, Math.min(12, Math.round(num(p, 'loops', 6))));
      const out: ReinforcementMark[] = [];
      const barH = Math.min(h - 4, Math.max(6, num(p, 'bandbreite', 12)));
      const y0 = (h - barH) / 2;
      for (let i = 0; i <= loops; i++) {
        const x = (w * i) / loops;
        out.push({ kind: 'bartack', x: Math.max(1, Math.min(w - 3, x - 1)), y: y0, w: 2.2, h: barH });
      }
      return out;
    },
  },
  M05: {
    isoStitch: 'ISO 301 · Box-X',
    isoSeam: 'ISO 7.01',
    stitchLengthMm: [3.0, 3.5],
    topstitchMm: 3,
    reinforcementKey: 'ind.reinf.boxX',
    threadKey: 'ind.thread.heavy',
    needleFootKey: 'ind.foot.heavy',
    edgeFinishKey: 'ind.edge.heatSealWebbing',
    methodKey: 'ind.M05.method',
    qcKey: 'ind.qc.pullTest',
    edgeAllowances: (_p, nz) => edges(Math.max(6, Math.round(nz * 0.7)), nz, Math.max(6, Math.round(nz * 0.7)), nz),
    reinforcements: (_p, w, h) => {
      const bw = Math.min(12, Math.max(6, w * 0.25));
      const bh = Math.min(12, Math.max(6, h * 0.28));
      return [
        { kind: 'box-x', x: 3, y: (h - bh) / 2, w: bw, h: bh },
        { kind: 'box-x', x: Math.max(3, w - 3 - bw), y: (h - bh) / 2, w: bw, h: bh },
      ];
    },
  },
  M06: {
    isoStitch: 'ISO 301 + 304',
    isoSeam: 'ISO 2.04 · 5.01 · 6.03',
    stitchLengthMm: [2.5, 2.8],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.channelMouth',
    threadKey: 'ind.thread.standard',
    needleFootKey: 'ind.foot.edgeGuide',
    edgeFinishKey: 'ind.edge.grainStrictHem',
    methodKey: 'ind.M06.method',
    qcKey: 'ind.qc.channelGauge',
    edgeAllowances: (_p, nz) => edges(10, nz, nz, nz),
    reinforcements: (p, w) => {
      const paare = Math.max(1, Math.round(num(p, 'paare', 1)));
      const out = topCornerTacks(w, 2);
      for (let i = 1; i < paare; i++) {
        out.push({ kind: 'bartack', x: (w * i) / paare - 2, y: 2, w: 4, h: 2.2 });
      }
      return out;
    },
  },
  M07: {
    isoStitch: 'ISO 301 · Box-X',
    isoSeam: 'ISO 1.01 · 2.02',
    stitchLengthMm: [3.0, 3.5],
    topstitchMm: 3,
    reinforcementKey: 'ind.reinf.strapAnchor',
    threadKey: 'ind.thread.heavy',
    needleFootKey: 'ind.foot.heavy',
    edgeFinishKey: 'ind.edge.turnedDoubleTab',
    methodKey: 'ind.M07.method',
    qcKey: 'ind.qc.pullTest',
    edgeAllowances: (_p, nz) => uniform(nz),
    reinforcements: (_p, w, h) => {
      const bw = Math.min(12, Math.max(6, w - 6));
      const bh = Math.min(12, Math.max(6, h * 0.25));
      return [{ kind: 'box-x', x: (w - bw) / 2, y: 3, w: bw, h: bh }];
    },
  },
  M08: {
    isoStitch: 'ISO 301 + 304',
    isoSeam: 'ISO 1.01 · 304 (Knopfloch)',
    stitchLengthMm: [2.5, 3.0],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.buttonholeTack',
    threadKey: 'ind.thread.standard',
    needleFootKey: 'ind.foot.buttonhole',
    edgeFinishKey: 'ind.edge.turnedDoubleTab',
    methodKey: 'ind.M08.method',
    qcKey: 'ind.qc.buttonFit',
    edgeAllowances: (_p, nz) => uniform(nz),
    reinforcements: (_p, w, h) => [
      { kind: 'bartack', x: Math.max(2, w / 2 - 4), y: 3, w: Math.min(8, w - 4), h: 2.4 },
      { kind: 'bartack', x: Math.max(2, w / 2 - 3), y: Math.max(6, h - 14), w: Math.min(6, w - 4), h: 2.2 },
    ],
  },
  M09: {
    isoStitch: 'ISO 301 + 304',
    isoSeam: 'ISO 1.01 · 7.01',
    stitchLengthMm: [2.8, 3.2],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.tubeAnchor',
    threadKey: 'ind.thread.heavy',
    needleFootKey: 'ind.foot.edgeStitch',
    edgeFinishKey: 'ind.edge.turnedTube',
    methodKey: 'ind.M09.method',
    qcKey: 'ind.qc.ringBand',
    edgeAllowances: (p, nz) => {
      // Bindeband braucht an den Enden mehr Nahtzugabe als ein Druckknopf.
      const end = str(p, 'befestigung', 'druckknopf') === 'bindeband' ? nz : Math.max(6, Math.round(nz * 0.7));
      // Kante links/rechts = Bandenden (Druckknopf/Bindeband), oben/unten = Schlauchnaht.
      return edges(Math.max(6, Math.round(nz * 0.8)), end, Math.max(6, Math.round(nz * 0.8)), end);
    },
    // Box-X an BEIDEN Bandenden: dort sitzen Druckknopf bzw. Bindeband-Zug.
    reinforcements: (_p, w, h) => {
      const y = Math.max(3, h / 2 - 5);
      const hh = Math.min(10, h - 6);
      if (w < 24) return [];
      return [
        { kind: 'box-x', x: 3, y, w: 9, h: hh },
        { kind: 'box-x', x: Math.max(3, w - 12), y, w: 9, h: hh },
      ];
    },
  },
  M10: {
    isoStitch: 'ISO 301 + 304',
    isoSeam: 'ISO 1.01 · 6.02',
    stitchLengthMm: [2.5, 2.8],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.barEnds',
    threadKey: 'ind.thread.standard',
    needleFootKey: 'ind.foot.edgeStitch',
    edgeFinishKey: 'ind.edge.baggedStiff',
    methodKey: 'ind.M10.method',
    qcKey: 'ind.qc.eyeletClean',
    edgeAllowances: (_p, nz) => uniform(nz),
    reinforcements: (_p, w, h) => [
      { kind: 'bartack', x: 2.5, y: Math.max(3, h / 2 - 4), w: 2.4, h: Math.min(8, h - 6) },
      { kind: 'bartack', x: Math.max(2.5, w - 5), y: Math.max(3, h / 2 - 4), w: 2.4, h: Math.min(8, h - 6) },
    ],
  },
  M11: {
    isoStitch: 'ISO 301 + 304',
    isoSeam: 'ISO 7.01 · 2.04',
    stitchLengthMm: [2.5, 3.0],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.hooksAndCatch',
    threadKey: 'ind.thread.standard',
    needleFootKey: 'ind.foot.edgeStitch',
    edgeFinishKey: 'ind.edge.hookStripPocket',
    methodKey: 'ind.M11.method',
    qcKey: 'ind.qc.pocketFlat',
    edgeAllowances: (_p, nz) => uniform(nz),
    reinforcements: (_p, w, h) => {
      const pocketTop = Math.max(10, h - Math.min(40, Math.round(h * 0.45)));
      return [
        ...topCornerTacks(w, 2.5),
        ...topCornerTacks(w, pocketTop + 1.5),
      ];
    },
  },
  M12: {
    isoStitch: 'ISO 301 + 304',
    isoSeam: 'ISO 2.04 · 3.01 · 5.01',
    stitchLengthMm: [2.5, 3.0],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.pocketAndDividers',
    threadKey: 'ind.thread.standard',
    needleFootKey: 'ind.foot.edgeStitch',
    edgeFinishKey: 'ind.edge.facedTop',
    methodKey: 'ind.M12.method',
    qcKey: 'ind.qc.dividerStraight',
    edgeAllowances: (_p, nz) => edges(Math.max(6, Math.round(nz * 0.8)), nz, nz, nz),
    reinforcements: (p, w) => {
      const out = topCornerTacks(w);
      const sections = Math.max(1, Math.round(num(p, 'sections', 2)));
      for (let i = 1; i < sections; i++) {
        out.push({ kind: 'bartack', x: (w * i) / sections - 2.5, y: 2.2, w: 5, h: 2.2 });
      }
      return out;
    },
  },
  M13: {
    isoStitch: 'ISO 301 + 304',
    isoSeam: 'ISO 1.01 · 2.01',
    stitchLengthMm: [2.8, 3.2],
    topstitchMm: 3,
    reinforcementKey: 'ind.reinf.flapEnds',
    threadKey: 'ind.thread.standard',
    needleFootKey: 'ind.foot.edgeStitch',
    edgeFinishKey: 'ind.edge.baggedLined',
    methodKey: 'ind.M13.method',
    qcKey: 'ind.qc.flapHang',
    edgeAllowances: (_p, nz) =>
      edges(nz, Math.max(6, Math.round(nz * 0.8)), Math.max(6, Math.round(nz * 0.8)), Math.max(6, Math.round(nz * 0.8))),
    reinforcements: (_p, w) => topCornerTacks(w, 2),
  },
  M14: {
    isoStitch: 'ISO 301 + 304',
    isoSeam: 'ISO 1.01 · 6.03',
    stitchLengthMm: [2.5, 3.0],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.casingEnds',
    threadKey: 'ind.thread.standard',
    needleFootKey: 'ind.foot.edgeStitch',
    edgeFinishKey: 'ind.edge.casingLined',
    methodKey: 'ind.M14.method',
    qcKey: 'ind.qc.pocketFlat',
    edgeAllowances: (p, nz) => edges(bool(p, 'mitZug', true) ? Math.max(nz, 10) : Math.max(6, Math.round(nz * 0.8)), nz, nz, nz),
    reinforcements: (_p, w) => topCornerTacks(w, 3),
  },
  M15: {
    isoStitch: 'ISO 301 + 304',
    isoSeam: 'ISO 2.04 · 6.03',
    stitchLengthMm: [2.2, 2.6],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.pocketCorners',
    threadKey: 'ind.thread.standard',
    needleFootKey: 'ind.foot.edgeStitch',
    edgeFinishKey: 'ind.edge.templateTurn',
    methodKey: 'ind.M15.method',
    qcKey: 'ind.qc.pocketFlat',
    edgeAllowances: (_p, nz) => uniform(nz),
    reinforcements: (_p, w) => topCornerTacks(w, 2),
  },
  M16: {
    isoStitch: 'ISO 301 + 304',
    isoSeam: 'ISO 2.04 (doppelt)',
    stitchLengthMm: [2.8, 3.2],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.sheathTip',
    threadKey: 'ind.thread.heavy',
    needleFootKey: 'ind.foot.heavy',
    edgeFinishKey: 'ind.edge.reinforcedTip',
    methodKey: 'ind.M16.method',
    qcKey: 'ind.qc.tipGuard',
    edgeAllowances: (_p, nz) => uniform(nz),
    reinforcements: (_p, w, h) => [
      ...topCornerTacks(w, 2.5),
      { kind: 'bartack', x: Math.max(2, w / 2 - 5), y: Math.max(4, h - 5), w: Math.min(10, w - 4), h: 2.5 },
    ],
  },
  M17: {
    isoStitch: 'ISO 301 (lang)',
    isoSeam: 'ISO 1.01 + 2.04',
    stitchLengthMm: [3.2, 3.6],
    topstitchMm: 3,
    reinforcementKey: 'ind.reinf.zipEnds',
    threadKey: 'ind.thread.standard',
    needleFootKey: 'ind.foot.teflon',
    edgeFinishKey: 'ind.edge.vinylTrim',
    methodKey: 'ind.M17.method',
    qcKey: 'ind.qc.vinylSmooth',
    edgeAllowances: (_p, nz) => uniform(nz),
    reinforcements: (_p, w) => [
      { kind: 'bartack', x: 3, y: 4, w: 6, h: 2.5 },
      { kind: 'bartack', x: Math.max(3, w - 9), y: 4, w: 6, h: 2.5 },
    ],
  },
  M18: {
    isoStitch: 'ISO 301 + 304',
    isoSeam: 'ISO 2.04 · 6.02',
    stitchLengthMm: [2.6, 3.2],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.tieredTops',
    threadKey: 'ind.thread.standard',
    needleFootKey: 'ind.foot.edgeStitch',
    edgeFinishKey: 'ind.edge.biasBinding',
    methodKey: 'ind.M18.method',
    qcKey: 'ind.qc.tieredSteps',
    edgeAllowances: (_p, nz) => ({ top: mm(10), right: mm(nz), bottom: mm(nz), left: mm(nz) }),
    reinforcements: (p, w) => {
      const stufen = Math.max(2, Math.min(4, Math.round(num(p, 'stufen', 3))));
      const step = num(p, 'stufenVersatz', 24);
      const out: ReinforcementMark[] = [];
      for (let i = 0; i < stufen; i++) {
        const y = Math.max(2, i * step + 3);
        out.push({ kind: 'bartack', x: 2, y, w: 5, h: 2 }, { kind: 'bartack', x: Math.max(2, w - 7), y, w: 5, h: 2 });
      }
      return out;
    },
  },
  M19: {
    isoStitch: 'ISO 301 + Box-X',
    isoSeam: 'ISO 2.02 (Kantenanker)',
    stitchLengthMm: [2.6, 3.0],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.boxX',
    threadKey: 'ind.thread.heavy',
    needleFootKey: 'ind.foot.edgeStitch',
    edgeFinishKey: 'ind.edge.sealedEnds',
    methodKey: 'ind.M19.method',
    qcKey: 'ind.qc.pullTest',
    edgeAllowances: (_p, nz) => uniform(nz),
    reinforcements: (_p, w, h) => [
      { kind: 'box-x', x: Math.max(2, w / 2 - 5), y: Math.max(2, h / 2 - 5), w: Math.min(10, w - 4), h: Math.min(10, h - 4) },
    ],
  },
  M20: {
    isoStitch: 'ISO 301 + Box-X',
    isoSeam: 'ISO 2.02 (Lastanker)',
    stitchLengthMm: [2.5, 3.0],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.handleBoxX',
    threadKey: 'ind.thread.heavy',
    needleFootKey: 'ind.foot.heavy',
    edgeFinishKey: 'ind.edge.foldedStrap',
    methodKey: 'ind.M20.method',
    qcKey: 'ind.qc.pullTest',
    edgeAllowances: (_p, nz) => uniform(nz),
    reinforcements: (_p, w, h) => [
      { kind: 'box-x', x: 3, y: Math.max(2, h / 2 - 5), w: Math.min(12, w * 0.25), h: Math.min(10, h - 4) },
      { kind: 'box-x', x: Math.max(3, w - Math.min(12, w * 0.25) - 3), y: Math.max(2, h / 2 - 5), w: Math.min(12, w * 0.25), h: Math.min(10, h - 4) },
    ],
  },
  M21: {
    isoStitch: 'ISO 301 + 304',
    isoSeam: 'ISO 1.01 + 2.04 (gewendet)',
    stitchLengthMm: [2.8, 3.2],
    topstitchMm: 2.5,
    reinforcementKey: 'ind.reinf.insertTabs',
    threadKey: 'ind.thread.standard',
    needleFootKey: 'ind.foot.edgeStitch',
    edgeFinishKey: 'ind.edge.turnTopstitch',
    methodKey: 'ind.M21.method',
    qcKey: 'ind.qc.insertFit',
    edgeAllowances: (_p, nz) => uniform(nz),
    reinforcements: (_p, _w, h) => [
      { kind: 'box-x', x: 3, y: Math.max(4, Math.round(h * 0.2) - 4), w: 10, h: 10 },
      { kind: 'box-x', x: 3, y: Math.max(16, Math.round(h * 0.8) - 6), w: 10, h: 10 },
    ],
  },
  M22: {
    isoStitch: 'ISO 301 · Box-X',
    isoSeam: 'ISO 1.01 · 2.02',
    stitchLengthMm: [2.8, 3.2],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.strapAnchor',
    threadKey: 'ind.thread.heavy',
    needleFootKey: 'ind.foot.edgeStitch',
    edgeFinishKey: 'ind.edge.turnedDoubleTab',
    methodKey: 'ind.M22.method',
    qcKey: 'ind.qc.snapHold',
    edgeAllowances: (_p, nz) => uniform(nz),
    reinforcements: (_p, w, h) => [
      { kind: 'box-x', x: 2, y: Math.max(2, h / 2 - 5), w: Math.min(10, w * 0.3), h: Math.min(10, h - 4) },
    ],
  },
  M23: {
    isoStitch: 'ISO 301 · Box-X',
    isoSeam: 'ISO 1.01 · 2.02 (verdeckter Magnet)',
    stitchLengthMm: [2.8, 3.2],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.strapAnchor',
    threadKey: 'ind.thread.heavy',
    needleFootKey: 'ind.foot.edgeStitch',
    edgeFinishKey: 'ind.edge.turnedDoubleTab',
    methodKey: 'ind.M23.method',
    qcKey: 'ind.qc.snapHold',
    edgeAllowances: (_p, nz) => uniform(nz),
    reinforcements: (_p, w, h) => [
      { kind: 'box-x', x: 2, y: Math.max(2, h / 2 - 5), w: Math.min(10, w * 0.3), h: Math.min(10, h - 4) },
    ],
  },
  M24: {
    isoStitch: 'ISO 301 · Box-X',
    isoSeam: 'ISO 2.02 (Gurtbandanker)',
    stitchLengthMm: [2.8, 3.4],
    topstitchMm: 2.5,
    reinforcementKey: 'ind.reinf.boxX',
    threadKey: 'ind.thread.heavy',
    needleFootKey: 'ind.foot.heavy',
    edgeFinishKey: 'ind.edge.heatSealWebbing',
    methodKey: 'ind.M24.method',
    qcKey: 'ind.qc.pullTest',
    edgeAllowances: (_p, nz) => uniform(nz),
    reinforcements: (_p, w, h) => [
      { kind: 'box-x', x: 2, y: Math.max(2, h / 2 - 5), w: Math.min(10, w * 0.35), h: Math.min(10, h - 4) },
    ],
  },
  M25: {
    isoStitch: 'ISO 301 · Box-X',
    isoSeam: 'ISO 1.01 · 2.02 (Schnallenriemen)',
    stitchLengthMm: [2.8, 3.4],
    topstitchMm: 2.5,
    reinforcementKey: 'ind.reinf.strapAnchor',
    threadKey: 'ind.thread.heavy',
    needleFootKey: 'ind.foot.heavy',
    edgeFinishKey: 'ind.edge.turnedDoubleTab',
    methodKey: 'ind.M25.method',
    qcKey: 'ind.qc.pullTest',
    edgeAllowances: (_p, nz) => uniform(nz),
    reinforcements: (_p, w, h) => [
      { kind: 'box-x', x: 2, y: Math.max(2, h / 2 - 5), w: Math.min(10, w * 0.35), h: Math.min(10, h - 4) },
    ],
  },
  M26: {
    isoStitch: 'ISO 301 + 304',
    isoSeam: 'ISO 1.01 · 2.02 (RV-Endlasche)',
    stitchLengthMm: [2.6, 3.0],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.zipEnds',
    threadKey: 'ind.thread.standard',
    needleFootKey: 'ind.foot.zipper',
    edgeFinishKey: 'ind.edge.turnedDoubleTab',
    methodKey: 'ind.M26.method',
    qcKey: 'ind.qc.pullTest',
    edgeAllowances: (_p, nz) => uniform(nz),
    reinforcements: (_p, w, h) => [
      { kind: 'bartack', x: Math.max(2, w / 2 - 3), y: h - 4, w: 6, h: 2 },
    ],
  },
  M27: {
    isoStitch: 'ISO 301 + 304',
    isoSeam: 'ISO 2.04 · 6.03 (Außenfach)',
    stitchLengthMm: [2.8, 3.2],
    topstitchMm: 2,
    reinforcementKey: 'ind.reinf.pocketCorners',
    threadKey: 'ind.thread.standard',
    needleFootKey: 'ind.foot.edgeStitch',
    edgeFinishKey: 'ind.edge.baggedLined',
    methodKey: 'ind.M27.method',
    qcKey: 'ind.qc.pocketFlat',
    edgeAllowances: (_p, nz) => uniform(nz),
    reinforcements: (_p, w) => topCornerTacks(w, 2),
  },
};

export function industrialSpec(typeId: ModuleTypeId): IndustrialSewingSpec {
  return SPECS[typeId];
}

export const ALL_INDUSTRIAL_SPECS: Readonly<Record<ModuleTypeId, IndustrialSewingSpec>> = SPECS;
