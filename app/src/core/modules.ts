/**
 * Modulbibliothek — 21 funktional-parametrische Konstruktionen (M01–M21),
 * jede mit eigener Geometrie, Kapazitätslogik, Schnittteilen und Nähoperationen.
 *
 * Jedes Modul ist eine reine Beschreibung: width/height/pieces/operations/draw
 * sind Funktionen ohne Seiteneffekte. Alle Kapazitäts- und Grenzformeln stammen
 * zentral aus `parametric.ts` (Single Source of Truth).
 */
import { mm, clamp, type Mm } from './geometry';
import {
  earringCapacity,
  earringMaxHeightMm,
  elasticMetrics,
  insertBulkMm,
  ringBandMetrics,
  snapSpecForCap,
  tieMinLengthMm,
  zipOpeningWidthMm,
} from './parametric';
import {
  handleFootprintMm,
  moduleFootprintHeightMm,
  moduleFootprintWidthMm,
  needleChannelWidthMm,
  tieredPocketHeightMm,
} from './module-footprints';
import {
  contentDepthMm,
  depthExpandedWidthMm,
  dividedSectionLayout,
  elasticCarrierGeometry,
  pocketBaseFunctionalMinHeightMm,
  pocketFunctionalMinHeightMm,
} from './module-geometry';
import { PRACTICE } from './practice';
import { RING_SIZES } from './ringSizes';
import type {
  Finding,
  LayoutContext,
  ModuleDef,
  ModuleTypeId,
  ParamValue,
  Params,
  PieceSpec,
  Prim,
} from './types';

// Alle Modulparameter liegen auf dem Ganz-Millimeter-Raster der Konstruktions-
// geometrie (Feld-Step 1). Auch importierte Dezimalwerte werden deshalb hier
// einmal kanonisch gerundet; Validierung, Footprint, Zuschnitt und Parametrik
// dürfen nicht wegen 90,4 vs. 90 mm unterschiedliche Wahrheiten liefern.
const num = (p: Params, k: string, fallback = 0): number => {
  const v = p[k];
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
};
const str = (p: Params, k: string, fallback = ''): string => {
  const v = p[k];
  return typeof v === 'string' ? v : fallback;
};
const bool = (p: Params, k: string, fallback = false): boolean => {
  const v = p[k];
  return typeof v === 'boolean' ? v : fallback;
};

/**
 * Höhen-Fix für Regeln »Modul zu hoch«: `setParam`, wenn das Feld den
 * verfügbaren Platz erreicht, ohne sein Minimum zu unterschreiten — sonst
 * wird `growHeight` vorgeschlagen. Ein Fix, der auf 0 klemmt, behebt das
 * Finding nicht und wird nicht angeboten.
 */
const heightFix = (
  ctx: LayoutContext,
  moduleId: string,
  key: string,
  current: number,
  fieldMin: number,
  ratio = 1,
): Finding['fix'] => {
  const settable = Math.floor(ctx.rowHeightMm * ratio);
  if (settable >= fieldMin) return { kind: 'setParam', moduleId, key, value: settable };
  return {
    kind: 'growHeight',
    toMm: Math.ceil(ctx.panelHeightMm - ctx.rowHeightMm + current / ratio) + 20,
  };
};

const base = (nz: number, key: string, nameKey: string, w: number, h: number, material: PieceSpec['material'], extra: Partial<PieceSpec> = {}): PieceSpec => ({
  id: key,
  nameKey,
  kind: 'cut',
  w: mm(w),
  h: mm(h),
  netW: mm(w - 2 * nz),
  netH: mm(h - 2 * nz),
  count: 1,
  material,
  grain: 'lengthwise',
  certainty: 'exact',
  role: 'module',
  foldEdge: 'none',
  ...extra,
});

const lengthPiece = (
  key: string,
  nameKey: string,
  lengthMm: number,
  material: PieceSpec['material'],
  certainty: PieceSpec['certainty'],
  noteKey?: string,
): PieceSpec => ({
  id: key,
  nameKey,
  kind: 'length',
  w: mm(lengthMm),
  h: mm(0),
  netW: mm(lengthMm),
  netH: mm(0),
  count: 1,
  material,
  grain: 'none',
  certainty,
  role: 'module',
  ...(noteKey ? { noteKey } : {}),
});

// ─────────────────────────────────────────────────────────────────────────────
// M01 — Stofffach (einfach). Aufgesetztes Steckfach, oben offen.
// ─────────────────────────────────────────────────────────────────────────────
const M01: ModuleDef = {
  id: 'M01',
  nameKey: 'mod.M01.name',
  category: 'taschen',
  icon: 'pocket',
  descriptionKey: 'mod.M01.desc',
  placement: { kind: 'row' },
  tags: ['fach', 'tasche', 'pocket', 'steckfach', 'zubehör'],
  defaults: { breite: 70, hoehe: 70, saum: 'saum', saumbreite: 10, inhaltTiefe: 0 },
  fields: [
    { key: 'breite', labelKey: 'f.breite', kind: 'length', role: 'free', min: 20, max: 260, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'hoehe', labelKey: 'f.hoehe', kind: 'length', role: 'free', min: 25, max: 400, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    {
      key: 'saum',
      labelKey: 'f.oberkante',
      kind: 'enum',
      role: 'stepped',
      options: [
        { value: 'saum', labelKey: 'v.saum' },
        { value: 'einschlag', labelKey: 'v.einschlag' },
      ],
      groupKey: 'g.konstruktion',
    },
    { key: 'saumbreite', labelKey: 'f.saumbreite', kind: 'length', role: 'bounded', min: 6, max: 25, step: 1, unitKey: 'u.mm', groupKey: 'g.konstruktion' },
    { key: 'inhaltTiefe', labelKey: 'f.inhalt-tiefe', kind: 'length', role: 'material', min: 0, max: 25, step: 1, unitKey: 'u.mm', groupKey: 'g.gegenstand', helpKey: 'help.inhalt-tiefe' },
  ],
  bulkMm: (p) => 5 + Math.round(num(p, 'inhaltTiefe', 0) * 0.4),
  width: (p) => moduleFootprintWidthMm('M01', p),
  height: (p) => moduleFootprintHeightMm('M01', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const h = num(p, 'hoehe', 70);
    const sb = num(p, 'saumbreite', 10);
    const einschlag = str(p, 'saum') === 'einschlag';
    const cutNetW = depthExpandedWidthMm(p, 'breite', 70);
    return [
      {
        ...base(nz, 'fach', 'piece.fach', cutNetW + 2 * nz, h + sb + 2 * nz, 'fabric', {
          netW: mm(cutNetW),
          netH: mm(h),
          netY: mm(sb + nz),
        }),
        foldEdge: einschlag ? 'top' : 'none',
        noteKey: einschlag ? 'note.einschlag' : 'note.saum',
      },
      base(0, 'fach-einlage', 'piece.fach-einlage', cutNetW, h, 'interfacing', { grain: 'crosswise', noteKey: 'note.einlage' }),
    ];
  },
  operations: (p, _ctx, id) => {
    const sb = num(p, 'saumbreite', 10);
    const h = num(p, 'hoehe', 70);
    return [
      { kind: 'fuse', moduleId: id, dependsOn: [], titleKey: 'op.fuse-pocket', values: { hoehe: h } },
      { kind: 'press', moduleId: id, dependsOn: [], titleKey: 'op.press-top', values: { saum: sb } },
      { kind: 'mark', moduleId: id, dependsOn: [], titleKey: 'op.mark-pocket', values: { hoehe: h } },
      { kind: 'baste', moduleId: id, dependsOn: [], titleKey: 'op.baste-pocket', values: { hoehe: h } },
      { kind: 'stitch', moduleId: id, dependsOn: [], titleKey: 'op.topstitch-sides', values: {} },
    ];
  },
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const w = num(p, 'breite', 70);
    const footprintW = depthExpandedWidthMm(p, 'breite', 70);
    const h = num(p, 'hoehe', 70);
    if (footprintW > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M01-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(footprintW), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (footprintW - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    if (w < PRACTICE.minSectionMm * 2) {
      out.push({
        ruleId: 'V-M01-02',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), min: PRACTICE.minSectionMm * 2 },
        fix: { kind: 'setParam', moduleId: id, key: 'breite', value: PRACTICE.minSectionMm * 2 },
        dismissible: true,
      });
    }
    const functionalMinH = pocketFunctionalMinHeightMm(p);
    const baseFunctionalMinH = pocketBaseFunctionalMinHeightMm(p);
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M01-03',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: heightFix(ctx, id, 'hoehe', h, functionalMinH),
        dismissible: false,
      });
    }
    if (h < baseFunctionalMinH) {
      // Erst den Modulparameter auf das nähbare Grundmaß setzen. Reicht der
      // Zeilenraum dafür nicht, liefert die anschließend neu berechnete
      // Höhenprüfung (V-M01-03/V-G-14) den nötigen Grundform-Fix. Der
      // zusätzliche Einschlagbedarf bleibt ausschließlich bei V-M01-04.
      const fix: Finding['fix'] = {
        kind: 'setParam',
        moduleId: id,
        key: 'hoehe',
        value: baseFunctionalMinH,
      };
      out.push({
        ruleId: 'V-M01-05',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), min: baseFunctionalMinH },
        fix,
        dismissible: false,
      });
    }
    if (str(p, 'saum') === 'einschlag' && num(p, 'saumbreite', 10) > h / 2) {
      out.push({
        ruleId: 'V-M01-04',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { saum: Math.round(num(p, 'saumbreite', 10)), hoehe: Math.round(h) },
        fix: { kind: 'setParam', moduleId: id, key: 'saumbreite', value: Math.round(h / 4) },
        dismissible: false,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const sb = num(p, 'saumbreite', 10);
    const depth = contentDepthMm(p);
    const frontW = Math.max(0, w - depth);
    const einschlag = str(p, 'saum') === 'einschlag';
    const prims: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h, style: 'pocket' }];
    // Die Tiefe ist als zwei Seitenfalten konstruiert: Der flache Zuschnitt ist
    // breiter als die fertige Front, die Faltlinien begrenzen die Frontbreite.
    if (depth > 0 && frontW > 0) {
      const pleat = depth / 2;
      prims.push({ t: 'line', x1: pleat, y1: 0, x2: pleat, y2: h, style: 'fold' });
      prims.push({ t: 'line', x1: w - pleat, y1: 0, x2: w - pleat, y2: h, style: 'fold' });
    }
    prims.push({ t: 'line', x1: 0, y1: sb, x2: w, y2: sb, style: einschlag ? 'fold' : 'seam' });
    if (einschlag) prims.push({ t: 'line', x1: 0, y1: sb / 2, x2: w, y2: sb / 2, style: 'guide' });
    prims.push({ t: 'line', x1: 3, y1: 3, x2: w - 3, y2: 3, style: 'seam' });
    prims.push({ t: 'text', x: w / 2, y: h - 4, text: `${Math.round(frontW)}`, anchor: 'middle' });
    return prims;
  },
  summary: (p) => {
    const depth = contentDepthMm(p);
    const base = `${Math.round(num(p, 'breite'))} × ${Math.round(num(p, 'hoehe'))} mm`;
    return depth > 0 ? `${base} + ${depth} mm Tiefe` : base;
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// M02 — Geteiltes Fach: EIN Teil, mehrere Teilungsnähte. Andere Konstruktion
//       als M01 (Teilungsnähte müssen VOR der Panelnaht liegen).
// ─────────────────────────────────────────────────────────────────────────────
const M02: ModuleDef = {
  id: 'M02',
  nameKey: 'mod.M02.name',
  category: 'faecher',
  icon: 'divided',
  descriptionKey: 'mod.M02.desc',
  placement: { kind: 'row' },
  tags: ['geteilt', 'fächer', 'division', 'stifte', 'marker', 'pinsel'],
  defaults: { breite: 120, hoehe: 80, sections: 3, steg: 0 },
  fields: [
    { key: 'breite', labelKey: 'f.breite', kind: 'length', role: 'dependent', min: 30, max: 300, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'hoehe', labelKey: 'f.hoehe', kind: 'length', role: 'free', min: 25, max: 400, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'sections', labelKey: 'f.faecher', kind: 'count', role: 'capacity', min: 2, max: 12, step: 1, groupKey: 'g.konstruktion' },
    { key: 'steg', labelKey: 'f.steg', kind: 'length', role: 'bounded', min: 0, max: 20, step: 1, unitKey: 'u.mm', groupKey: 'g.konstruktion' },
  ],
  bulkMm: () => 5,
  width: (p) => moduleFootprintWidthMm('M02', p),
  height: (p) => moduleFootprintHeightMm('M02', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const w = num(p, 'breite', 120);
    const h = num(p, 'hoehe', 80);
    const sections = Math.max(2, Math.round(num(p, 'sections', 3)));
    // #92: Der Steg ist die Breite der Riegel, die die Fachtrennung bilden. Er
    // muss im Zuschnitt ankommen, sonst verspricht das Feld eine Wirkung, die
    // das Schnittteil nicht hat. Die Trennstreifen werden deshalb je Steg um
    // 2·steg tiefer (die Stegbreite liegt quer zur Höhe des Streifens).
    const steg = Math.max(0, Math.round(num(p, 'steg', 0)));
    return [
      {
        ...base(nz, 'fach-geteilt', 'piece.fach-geteilt', w + 2 * nz, h + 10 + 2 * nz, 'fabric', {
          netH: mm(h),
          netY: mm(10 + nz),
        }),
        noteKey: 'note.teilungsnaehte',
        count: 1,
        foldEdge: 'bottom',
      },
      {
        ...base(nz, 'fach-teilung', 'piece.fach-teilung', w + 2 * nz, 20 + 2 * steg + 2 * nz, 'fabric'),
        count: sections - 1,
        grain: 'crosswise',
        noteKey: 'note.teilungsstreifen',
      },
    ];
  },
  operations: (p, _ctx, id) => {
    const sections = Math.max(1, num(p, 'sections', 3));
    const steg = Math.max(0, Math.round(num(p, 'steg', 0)));
    return [
      { kind: 'stitch', moduleId: id, dependsOn: [], titleKey: steg > 0 ? 'op.stitch-teilung-steg' : 'op.stitch-teilung', values: { sections, steg } },
      // Der 10-mm-Umschlag unten (fach-geteilt: h + 10 + 2·nz) — nicht die Fachhöhe.
      { kind: 'press', moduleId: id, dependsOn: [], titleKey: 'op.press-bottom', values: { umschlag: 10 } },
      { kind: 'baste', moduleId: id, dependsOn: [], titleKey: 'op.baste-pocket', values: { hoehe: Math.round(num(p, 'hoehe', 80)) } },
    ];
  },
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const w = num(p, 'breite', 120);
    const rawSections = Math.round(num(p, 'sections', 3));
    const sections = Math.max(2, rawSections);
    const steg = num(p, 'steg', 0);
    const layout = dividedSectionLayout({
      widthMm: w,
      sections,
      gapMm: steg,
      minPitchMm: PRACTICE.minSectionMm,
      minSections: 2,
      maxSections: 12,
    });
    if (rawSections < 2) {
      out.push({
        ruleId: 'V-M02-05',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { sections: rawSections, min: 2 },
        fix: { kind: 'setParam', moduleId: id, key: 'sections', value: 2 },
        dismissible: false,
      });
    } else if (!layout.fitsWidth) {
      // Entweder Fächerzahl reduzieren oder — wenn bereits das Minimum von
      // zwei Fächern unterschritten würde — die Breite auf das exakte
      // Mindestmaß vergrößern. Beide Fixes werden gegen die ungerundete
      // Pitch-Ableitung berechnet und sind dadurch nachvalidierbar.
      const canReduce = layout.maxSectionsAtWidth >= 2;
      const fix: Finding['fix'] = canReduce
        ? { kind: 'setParam', moduleId: id, key: 'sections', value: Math.max(2, Math.min(sections - 1, layout.maxSectionsAtWidth)) }
        : { kind: 'setParam', moduleId: id, key: 'breite', value: Math.ceil(layout.requiredWidthMm) };
      out.push({
        ruleId: 'V-M02-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { teil: layout.pitchExactMm, min: PRACTICE.minSectionMm, sections },
        fix,
        dismissible: false,
      });
    }
    if (w > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M02-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (w - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    const h = num(p, 'hoehe', 80);
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M02-03',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: heightFix(ctx, id, 'hoehe', h, 25),
        dismissible: false,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const sections = Math.max(2, Math.round(num(p, 'sections', 3)));
    const steg = num(p, 'steg', 0);
    const prims: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h, style: 'pocket' }];
    const step = (w - (sections - 1) * steg) / sections;
    for (let i = 1; i < sections; i++) {
      const x = i * step + (i - 1) * steg;
      prims.push({ t: 'line', x1: x, y1: 10, x2: x, y2: h - 2, style: 'divide' });
      if (steg > 0) prims.push({ t: 'line', x1: x + steg, y1: 10, x2: x + steg, y2: h - 2, style: 'divide' });
    }
    prims.push({ t: 'line', x1: 0, y1: 10, x2: w, y2: 10, style: 'seam' });
    return prims;
  },
  summary: (p) => `${num(p, 'sections', 3)} Fächer · ${Math.round(num(p, 'breite'))} mm`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M03 — Reißverschlussfach. Eigene Konstruktion: RV-Band, Öffnung im Panel,
//       Futterbeutel. Braucht `install-zip` VOR der Panelnaht.
// ─────────────────────────────────────────────────────────────────────────────
const M03: ModuleDef = {
  id: 'M03',
  nameKey: 'mod.M03.name',
  category: 'taschen',
  icon: 'zip',
  descriptionKey: 'mod.M03.desc',
  placement: { kind: 'row' },
  tags: ['reißverschluss', 'zip', 'rv', 'geheimfach', 'taschen'],
  defaults: { breite: 160, hoehe: 90, ziptype: 'endlos', bauart: 'eingesetzt', inhaltTiefe: 0 },
  fields: [
    { key: 'breite', labelKey: 'f.breite', kind: 'length', role: 'bounded', min: 90, max: 300, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'hoehe', labelKey: 'f.hoehe', kind: 'length', role: 'free', min: 40, max: 300, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    {
      key: 'ziptype',
      labelKey: 'f.rvtyp',
      kind: 'enum',
      role: 'stepped',
      options: [
        { value: 'endlos', labelKey: 'v.rv-endlos' },
        { value: 'trennbar', labelKey: 'v.rv-trennbar' },
      ],
      groupKey: 'g.konstruktion',
    },
    {
      key: 'bauart',
      labelKey: 'f.rv-bauart',
      kind: 'enum',
      role: 'stepped',
      options: [
        { value: 'eingesetzt', labelKey: 'v.rv-eingesetzt' },
        { value: 'aufgesetzt', labelKey: 'v.rv-aufgesetzt' },
      ],
      groupKey: 'g.konstruktion',
    },
    { key: 'inhaltTiefe', labelKey: 'f.inhalt-tiefe', kind: 'length', role: 'material', min: 0, max: 30, step: 1, unitKey: 'u.mm', groupKey: 'g.gegenstand', helpKey: 'help.inhalt-tiefe' },
  ],
  bulkMm: (p) => 9 + Math.round(num(p, 'inhaltTiefe', 0) * 0.45) + (str(p, 'bauart', 'eingesetzt') === 'aufgesetzt' ? 2 : 0),
  width: (p) => moduleFootprintWidthMm('M03', p),
  height: (p) => moduleFootprintHeightMm('M03', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const w = num(p, 'breite', 160);
    const h = num(p, 'hoehe', 90);
    const cutNetW = depthExpandedWidthMm(p, 'breite', 160);
    const zipMm = Math.round(w + 20);
    const aufgesetzt = str(p, 'bauart', 'eingesetzt') === 'aufgesetzt';
    const out: PieceSpec[] = [
      base(nz, 'rv-beutel', 'piece.rv-beutel', cutNetW + 2 * nz, h + 2 * nz, 'fabric', {
        netW: cutNetW,
        noteKey: aufgesetzt ? 'note.rv-aufgesetzt' : 'note.rv-beutel',
      }),
      base(nz, 'rv-futter', 'piece.rv-futter', cutNetW + 2 * nz, h + 2 * nz, 'lining', {
        netW: cutNetW,
        noteKey: 'note.rv-futter',
      }),
      lengthPiece('rv-band', 'piece.rv-band', zipMm, 'zipper', 'exact', 'note.rv-laenge'),
    ];
    if (aufgesetzt) {
      out.push(base(0, 'rv-blende', 'piece.rv-blende', w, 18, 'interfacing', { noteKey: 'note.einlage' }));
    }
    return out;
  },
  extraMaterials: (p) => {
    const w = num(p, 'breite', 160);
    return [
      {
        kind: 'zipper',
        spec: str(p, 'ziptype', 'endlos') === 'trennbar' ? 'rv-trennbar-4mm' : 'rv-endlos-4mm',
        labelKey: 'mat.rv',
        amount: Math.round(w + 20),
        unit: 'mm',
        certainty: 'exact',
        basisKey: 'basis.rv',
        basisValues: { oeffnung: Math.round(w), zugabe: 20 },
        purchaseHintKey: 'buy.rv',
      },
    ];
  },
  operations: (p, _ctx, id) => {
    const w = num(p, 'breite', 160);
    return [
      { kind: 'install-zip', moduleId: id, dependsOn: [], titleKey: 'op.install-zip', values: { laenge: Math.round(w + 20) } },
      { kind: 'stitch', moduleId: id, dependsOn: [], titleKey: 'op.stitch-zip-bag', values: { breite: Math.round(w) } },
      { kind: 'topstitch', moduleId: id, dependsOn: [], titleKey: 'op.topstitch-zip', values: { laenge: Math.round(w) }, phase: 'sew-order' },
    ];
  },
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const w = num(p, 'breite', 160);
    const footprintW = depthExpandedWidthMm(p, 'breite', 160);
    if (w < PRACTICE.minZipMm) {
      out.push({
        ruleId: 'V-M03-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), min: PRACTICE.minZipMm },
        fix: { kind: 'setParam', moduleId: id, key: 'breite', value: PRACTICE.minZipMm },
        dismissible: false,
      });
    } else if (zipOpeningWidthMm(w) < PRACTICE.minZipOpeningMm) {
      const minW = 2 * PRACTICE.zipEndTabMm + PRACTICE.zipSliderParkingMm + PRACTICE.minZipOpeningMm;
      out.push({
        ruleId: 'V-M03-05',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { oeffnung: zipOpeningWidthMm(w), min: PRACTICE.minZipOpeningMm },
        fix: { kind: 'setParam', moduleId: id, key: 'breite', value: Math.max(90, minW) },
        dismissible: true,
      });
    }
    if (footprintW > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M03-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(footprintW), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (footprintW - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    const h = num(p, 'hoehe', 90);
    if (h > ctx.rowHeightMm * 0.9) {
      out.push({
        ruleId: 'V-M03-03',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: heightFix(ctx, id, 'hoehe', h, 50, 0.9),
        dismissible: true,
      });
    }
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M03-04',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: heightFix(ctx, id, 'hoehe', h, 50),
        dismissible: false,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const depth = contentDepthMm(p);
    const prims: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h, style: 'pocket' }];
    if (depth > 0) {
      const pleat = depth / 2;
      prims.push({ t: 'line', x1: pleat, y1: 0, x2: pleat, y2: h, style: 'fold' });
      prims.push({ t: 'line', x1: w - pleat, y1: 0, x2: w - pleat, y2: h, style: 'fold' });
    }
    prims.push({ t: 'line', x1: 4, y1: 6, x2: w - 4, y2: 6, style: 'zip' });
    for (let x = 8; x < w - 6; x += 6) {
      prims.push({ t: 'line', x1: x, y1: 3, x2: x, y2: 9, style: 'mark' });
    }
    prims.push({ t: 'line', x1: 4, y1: 12, x2: w - 4, y2: 12, style: 'seam' });
    return prims;
  },
  summary: (p) => `RV ${Math.round(num(p, 'breite') + 20)} mm`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M04 — Elastikschlaufenreihe. Kein Zuschnittteil mit Fläche für das Band:
//       Längenmaterial (kind: 'length'), exakte Loop-Rechnung.
// ─────────────────────────────────────────────────────────────────────────────
const M04: ModuleDef = {
  id: 'M04',
  nameKey: 'mod.M04.name',
  category: 'elastik',
  icon: 'loops',
  descriptionKey: 'mod.M04.desc',
  placement: { kind: 'row' },
  tags: ['elastik', 'gummi', 'schlaufen', 'loops', 'stifte', 'nadeln', 'makeup'],
  defaults: { breite: 140, loops: 6, gegenstandBreite: 12, gegenstandDicke: 10, bandbreite: 12, zug: PRACTICE.elasticGripMm },
  derivedHeight: true,
  fields: [
    { key: 'breite', labelKey: 'f.reihenbreite', kind: 'length', role: 'dependent', min: 30, max: 300, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'loops', labelKey: 'f.loops', kind: 'count', role: 'capacity', min: 1, max: 20, step: 1, groupKey: 'g.masse' },
    { key: 'gegenstandBreite', labelKey: 'f.gegenstand-breite', kind: 'length', role: 'material', min: 2, max: 80, step: 1, unitKey: 'u.mm', groupKey: 'g.gegenstand' },
    { key: 'gegenstandDicke', labelKey: 'f.gegenstand-dicke', kind: 'length', role: 'material', min: 1, max: 60, step: 1, unitKey: 'u.mm', groupKey: 'g.gegenstand' },
    { key: 'bandbreite', labelKey: 'f.bandbreite', kind: 'length', role: 'material', min: 5, max: 35, step: 1, unitKey: 'u.mm', groupKey: 'g.konstruktion' },
    { key: 'zug', labelKey: 'f.zug', kind: 'length', role: 'bounded', min: 0, max: 14, step: 1, unitKey: 'u.mm', groupKey: 'g.konstruktion', helpKey: 'help.zug' },
  ],
  bulkMm: (p) => Math.min(18, Math.max(4, Math.round(num(p, 'gegenstandDicke', 10) * 0.75 + 2))),
  width: (p) => moduleFootprintWidthMm('M04', p),
  height: (p) => moduleFootprintHeightMm('M04', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const w = num(p, 'breite', 140);
    const loops = Math.max(1, num(p, 'loops', 6));
    const gl = loopLength(p);
    const bandLen = Math.round(loops * gl + 2 * nz + 2 * PRACTICE.elasticTailMm);
    const carrierNetH = elasticCarrierGeometry(p).netHeightMm;
    return [
      {
        ...base(nz, 'elastik-traeger', 'piece.elastik-traeger', w + 2 * nz, carrierNetH + 2 * nz, 'fabric'),
        noteKey: 'note.elastik-traeger',
      },
      lengthPiece('elastik-band', 'piece.elastik-band', bandLen, 'elastic', 'exact', 'note.elastik-laenge'),
    ];
  },
  extraMaterials: (p, ctx) => {
    const loops = Math.max(1, num(p, 'loops', 6));
    const bandLen = Math.round(loops * loopLength(p) + 2 * ctx.seamAllowanceMm + 2 * PRACTICE.elasticTailMm);
    return [
      {
        kind: 'elastic',
        spec: `gummiband-${Math.round(num(p, 'bandbreite', 12))}mm`,
        labelKey: 'mat.elastik',
        amount: bandLen,
        unit: 'mm',
        certainty: 'exact',
        basisKey: 'basis.elastik',
        // Vollständige Formel (#55): loops × loop + 2 × NZ + 2 × Reserve —
        // jeder Term der Menge muss im angezeigten Text vorkommen.
        basisValues: {
          loops,
          loop: Math.round(loopLength(p)),
          nz: Math.round(ctx.seamAllowanceMm),
          reserve: 2 * PRACTICE.elasticTailMm,
        },
      },
    ];
  },
  operations: (p, _ctx, id) => {
    const loops = Math.max(1, num(p, 'loops', 6));
    return [
      { kind: 'mark', moduleId: id, dependsOn: [], titleKey: 'op.mark-loops', values: { loops } },
      { kind: 'press', moduleId: id, dependsOn: [], titleKey: 'op.press-elastik-trage', values: { enden: 2 } },
      { kind: 'thread-elastic', moduleId: id, dependsOn: [], titleKey: 'op.thread-elastic', values: { loops, laenge: Math.round(loops * loopLength(p)) } },
    ];
  },
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const w = num(p, 'breite', 140);
    const loops = Math.max(1, Math.round(num(p, 'loops', 6)));
    const em = elasticMetrics(p);
    if (em.requiredWidthMm > em.usableW) {
      out.push({
        ruleId: 'V-M04-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { benoetigt: Math.round(em.requiredWidthMm), breite: Math.round(w), loops },
        fix: { kind: 'setParam', moduleId: id, key: 'loops', value: Math.max(1, em.maxLoops) },
        dismissible: false,
      });
    }
    if (w > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M04-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (w - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    if (num(p, 'zug', PRACTICE.elasticGripMm) < 2) {
      out.push({
        ruleId: 'V-M04-03',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { zug: Math.round(num(p, 'zug', 0)) },
        fix: { kind: 'setParam', moduleId: id, key: 'zug', value: PRACTICE.elasticGripMm },
        dismissible: true,
      });
    }
    const h = em.carrierHeightMm;
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M04-04',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: { kind: 'growHeight', toMm: Math.ceil(ctx.panelHeightMm - ctx.rowHeightMm + h) + 20 },
        dismissible: false,
      });
    }
    const objW = num(p, 'gegenstandBreite', 12);
    const objD = num(p, 'gegenstandDicke', 10);
    const grip = num(p, 'zug', PRACTICE.elasticGripMm);
    const rawLoop = em.effectiveLoopMm;
    if (rawLoop < 6) {
      const fix: Finding['fix'] =
        objW + 2 * objD >= 8
          ? { kind: 'setParam', moduleId: id, key: 'zug', value: Math.max(0, Math.round(objW + 2 * objD - 8)) }
          : { kind: 'setParam', moduleId: id, key: 'gegenstandBreite', value: Math.max(8, Math.round(8 + grip - 2 * objD)) };
      out.push({
        ruleId: 'V-M04-05',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { schlaufe: Math.round(rawLoop), zug: Math.round(grip) },
        fix,
        dismissible: false,
      });
    } else if (em.stretchPct > PRACTICE.maxElasticStretchPct && grip > 2) {
      const safeGrip = Math.max(2, Math.floor(em.loopRawMm * 0.25));
      out.push({
        ruleId: 'V-M04-06',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { dehnung: em.stretchPct, max: PRACTICE.maxElasticStretchPct },
        fix: { kind: 'setParam', moduleId: id, key: 'zug', value: Math.min(14, safeGrip) },
        dismissible: true,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const loops = Math.max(1, num(p, 'loops', 6));
    const step = w / loops;
    const prims: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h, style: 'pocket' }];
    for (let i = 0; i < loops; i++) {
      const x0 = i * step + 4;
      const x1 = (i + 1) * step - 4;
      prims.push({ t: 'line', x1: x0, y1: h * 0.2, x2: x0, y2: h * 0.8, style: 'seam' });
      prims.push({ t: 'line', x1: x1, y1: h * 0.2, x2: x1, y2: h * 0.8, style: 'seam' });
      prims.push({ t: 'line', x1: x0, y1: h * 0.5, x2: x1, y2: h * 0.5, style: 'guide' });
    }
    return prims;
  },
  summary: (p) => `${num(p, 'loops', 6)} Loops · ${Math.round(loopLength(p))} mm/Stk`,
};

function loopLength(p: Params): number {
  return Math.max(6, num(p, 'gegenstandBreite', 12) + 2 * num(p, 'gegenstandDicke', 10) - num(p, 'zug', PRACTICE.elasticGripMm));
}

// ─────────────────────────────────────────────────────────────────────────────
// M05 — Einzelne Schlaufe (Gurtband, feste Weite). Andere Mechanik als M04:
//       kein Gummizug, sondern ein fixiertes Gurtband mit Knopf.
// ─────────────────────────────────────────────────────────────────────────────
const M05: ModuleDef = {
  id: 'M05',
  nameKey: 'mod.M05.name',
  category: 'elastik',
  icon: 'strap',
  descriptionKey: 'mod.M05.desc',
  placement: { kind: 'row' },
  tags: ['schlaufe', 'loop', 'gurtband', 'halter', 'schere', 'lineal', 'pinsel'],
  defaults: { breite: 40, bandbreite: 20, umfang: 70, anzahl: 1 },
  derivedWidth: true,
  derivedHeight: true,
  fields: [
    { key: 'anzahl', labelKey: 'f.anzahl', kind: 'count', role: 'capacity', min: 1, max: 6, step: 1, groupKey: 'g.masse' },
    { key: 'umfang', labelKey: 'f.umfang', kind: 'length', role: 'material', min: 20, max: 200, step: 1, unitKey: 'u.mm', groupKey: 'g.gegenstand', helpKey: 'help.umfang' },
    { key: 'bandbreite', labelKey: 'f.bandbreite', kind: 'length', role: 'material', min: 8, max: 50, step: 1, unitKey: 'u.mm', groupKey: 'g.konstruktion' },
  ],
  bulkMm: (p) => Math.min(16, Math.max(5, Math.round(num(p, 'umfang', 70) / 8))),
  width: (p) => moduleFootprintWidthMm('M05', p),
  height: (p) => moduleFootprintHeightMm('M05', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const anzahl = Math.max(1, num(p, 'anzahl', 1));
    const h = Math.max(46, Math.round(num(p, 'umfang', 70) * 0.4));
    const bandLaenge = Math.round(num(p, 'umfang', 70) + 2 * nz);
    return [
      {
        ...base(nz, 'schlaufe-traeger', 'piece.schlaufe-traeger', Math.round(num(p, 'anzahl', 1) * (num(p, 'bandbreite', 20) + 16) + 16) + 2 * nz, h + 2 * nz, 'fabric'),
        noteKey: 'note.schlaufe',
      },
      {
        ...lengthPiece('gurtband', 'piece.gurtband', bandLaenge, 'webbing', 'exact', 'note.gurtband'),
        count: anzahl,
      },
    ];
  },
  extraMaterials: (p, ctx) => {
    const anzahl = Math.max(1, num(p, 'anzahl', 1));
    const nz = ctx.seamAllowanceMm;
    return [
      {
        kind: 'webbing',
        spec: `gurtband-${Math.round(num(p, 'bandbreite', 20))}mm`,
        labelKey: 'mat.gurtband',
        amount: Math.round(anzahl * (num(p, 'umfang', 70) + 2 * nz)),
        unit: 'mm',
        // Ehrlich geschätzt (#54): 2 × NZ ist die Einnähzugabe, kein gemessener
        // Überlappungs-/Vernähtermus für die Schlaufenenden in der Naht.
        certainty: 'estimated',
        basisKey: 'basis.gurtband',
        basisValues: { anzahl, umfang: Math.round(num(p, 'umfang', 70)), nz: Math.round(nz) },
      },
    ];
  },
  operations: (p, _ctx, id) => {
    const anzahl = Math.max(1, num(p, 'anzahl', 1));
    return [
      { kind: 'press', moduleId: id, dependsOn: [], titleKey: 'op.press-strap', values: { anzahl } },
      { kind: 'stitch', moduleId: id, dependsOn: [], titleKey: 'op.stitch-strap', values: { anzahl } },
    ];
  },
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const w = M05.width(p, ctx);
    if (w > ctx.channelFreeMm) {
      // M05 footprint = anzahl × (bandbreite + 16 mm Montagefreiraum) +
      // 16 mm Randzugabe. Löse genau diese Ungleichung statt nur um eins zu
      // reduzieren (was bei fünf Schlaufen häufig weiterhin überläuft).
      const bandbreite = num(p, 'bandbreite', 20);
      const count = Math.max(1, Math.round(num(p, 'anzahl', 1)));
      const maxCount = Math.floor((ctx.channelFreeMm - 16) / (bandbreite + 16));
      const maxBandbreite = Math.floor((ctx.channelFreeMm - 16) / count) - 16;
      const countFix = maxCount >= 1 && maxCount < count && maxCount <= 6
        ? { kind: 'setParam' as const, moduleId: id, key: 'anzahl', value: maxCount }
        : undefined;
      const bandFix = maxBandbreite >= 8 && maxBandbreite < bandbreite
        ? { kind: 'setParam' as const, moduleId: id, key: 'bandbreite', value: maxBandbreite }
        : undefined;
      const widthFix = { kind: 'widenBase' as const, toMm: Math.ceil(ctx.panelWidthMm + (w - ctx.channelFreeMm)) };
      out.push({
        ruleId: 'V-M05-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), frei: Math.round(ctx.channelFreeMm) },
        // Eine einzelne Änderung ist nur dann ein ehrlicher Fix, wenn sie die
        // vollständige Footprint-Ungleichung erfüllt; sonst keinen Fix anbieten.
        fix: countFix ?? bandFix ?? widthFix,
        dismissible: false,
      });
    }
    if (num(p, 'umfang', 70) < 40) {
      out.push({
        ruleId: 'V-M05-02',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { umfang: Math.round(num(p, 'umfang', 70)) },
        fix: { kind: 'setParam', moduleId: id, key: 'umfang', value: 70 },
        dismissible: true,
      });
    }
    const h = M05.height(p, ctx);
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M05-03',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: { kind: 'growHeight', toMm: Math.ceil(ctx.panelHeightMm - ctx.rowHeightMm + h) + 20 },
        dismissible: false,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const anzahl = Math.max(1, num(p, 'anzahl', 1));
    const bw = num(p, 'bandbreite', 20);
    const prims: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h, style: 'pocket' }];
    const step = (w - 16) / anzahl;
    for (let i = 0; i < anzahl; i++) {
      const x = 8 + i * step + step / 2;
      prims.push({ t: 'rect', x: x - bw / 2, y: 12, w: bw, h: h - 20, style: 'hatch' });
      prims.push({ t: 'circle', cx: x, cy: 12, r: Math.min(4, bw / 3), style: 'button' });
    }
    return prims;
  },
  summary: (p) => `${num(p, 'anzahl', 1)} × Gurtband ${Math.round(num(p, 'umfang'))} mm`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M06 — Nadelkanal. Das Kernmodul: Breite und Höhe sind ABGELEITET.
// ─────────────────────────────────────────────────────────────────────────────
const M06: ModuleDef = {
  id: 'M06',
  nameKey: 'mod.M06.name',
  category: 'nadeln',
  icon: 'channel',
  descriptionKey: 'mod.M06.desc',
  placement: { kind: 'row' },
  tags: ['nadel', 'kanal', 'stricknadel', 'häkelnadel', 'channel', 'nadeln'],
  defaults: { nadellaenge: 200, nadelstaerke: 4, paare: 1, buendel: 'paar', zugabe: 14, verstaerkung: true, etikett: false },
  derivedWidth: true,
  derivedHeight: true,
  grainSensitive: true,
  bulkMm: (p) => Math.min(18, Math.round(num(p, 'nadelstaerke', 4) * (str(p, 'buendel', 'paar') === 'nadelspiel' ? 1.3 : 1) + (bool(p, 'verstaerkung', true) ? 4 : 2))),
  fields: [
    { key: 'nadellaenge', labelKey: 'f.nadellaenge', kind: 'length', role: 'material', min: 60, max: 400, step: 5, unitKey: 'u.mm', groupKey: 'g.nadel', helpKey: 'help.nadellaenge' },
    { key: 'nadelstaerke', labelKey: 'f.nadelstaerke', kind: 'length', role: 'material', min: 1, max: 15, step: 1, unitKey: 'u.mm', groupKey: 'g.nadel' },
    { key: 'paare', labelKey: 'f.paare', kind: 'count', role: 'capacity', min: 1, max: 6, step: 1, groupKey: 'g.nadel' },
    {
      key: 'buendel',
      labelKey: 'f.buendel',
      kind: 'enum',
      role: 'stepped',
      options: [
        { value: 'paar', labelKey: 'v.buendel-paar' },
        { value: 'nadelspiel', labelKey: 'v.buendel-nadelspiel' },
        { value: 'einzel', labelKey: 'v.buendel-einzel' },
      ],
      groupKey: 'g.nadel',
    },
    { key: 'zugabe', labelKey: 'f.zugabe', kind: 'length', role: 'bounded', min: 4, max: 30, step: 1, unitKey: 'u.mm', groupKey: 'g.konstruktion', helpKey: 'help.zugabe' },
    { key: 'verstaerkung', labelKey: 'f.verstaerkung', kind: 'bool', role: 'material', groupKey: 'g.konstruktion' },
    { key: 'etikett', labelKey: 'f.etikett', kind: 'bool', role: 'stepped', groupKey: 'g.konstruktion', helpKey: 'help.etikett' },
    { key: 'breite', labelKey: 'f.breite', kind: 'length', role: 'dependent', derived: true, unitKey: 'u.mm', groupKey: 'g.berechnet' },
    { key: 'hoehe', labelKey: 'f.hoehe', kind: 'length', role: 'dependent', derived: true, unitKey: 'u.mm', groupKey: 'g.berechnet' },
  ],
  width: (p) => moduleFootprintWidthMm('M06', p),
  height: (p) => moduleFootprintHeightMm('M06', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const w = channelWidth(p);
    const h = channelHeight(p);
    const anzahl = Math.max(1, num(p, 'paare', 1));
    const out: PieceSpec[] = [
      {
        ...base(nz, 'kanal', 'piece.kanal', w + 2 * nz, h + 10 + nz, 'fabric', {
          netH: mm(h),
          netY: mm(10),
        }),
        noteKey: 'note.kanal-fadenlauf',
      },
      {
        ...lengthPiece('kanal-teilung', 'piece.kanal-teilung', Math.round(anzahl * h), 'thread', 'estimated', 'note.kanal-teilung'),
      },
    ];
    if (bool(p, 'verstaerkung', true)) {
      out.push(base(0, 'kanal-verstaerkung', 'piece.kanal-verstaerkung', w, h, 'interfacing', { noteKey: 'note.einlage' }));
    }
    if (bool(p, 'etikett', false)) {
      out.push(base(0, 'kanal-etikett', 'piece.kanal-etikett', w, 18, 'vinyl', { grain: 'none', noteKey: 'note.etikett' }));
    }
    return out;
  },
  operations: (p, _ctx, id) => {
    const anzahl = Math.max(1, num(p, 'paare', 1));
    const h = channelHeight(p);
    return [
      { kind: 'fuse', moduleId: id, dependsOn: [], titleKey: 'op.fuse-channel', values: { hoehe: Math.round(h) } },
      { kind: 'press', moduleId: id, dependsOn: [], titleKey: 'op.press-top', values: { saum: 10 } },
      { kind: 'baste', moduleId: id, dependsOn: [], titleKey: 'op.baste-channel', values: { hoehe: Math.round(h) } },
      // Trennnähte nur, wenn es tatsächlich mehrere Paare gibt — bei paare = 1 gibt es keine.
      ...(anzahl > 1
        ? [{
            kind: 'stitch-divider' as const,
            moduleId: id,
            dependsOn: [],
            titleKey: anzahl - 1 === 1 ? 'op.stitch-divider-one' : 'op.stitch-dividers',
            values: { naehte: anzahl - 1, hoehe: Math.round(h) },
          }]
        : []),
    ];
  },
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    // `ctx` beschreibt den freien Platz in Zeichenrichtung (Breite × Höhe der Zeile);
    // der Kontext ist bei gedrehten Modulen bereits achsengetauscht (s. Layout).
    const w = channelWidth(p);
    const h = channelHeight(p);
    if (w > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M06-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (w - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M06-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: { kind: 'growHeight', toMm: Math.round(ctx.panelHeightMm + (h - ctx.rowHeightMm) + 20) },
        dismissible: false,
      });
    }
    if (num(p, 'zugabe', 14) < 8) {
      out.push({
        ruleId: 'V-M06-03',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { zugabe: Math.round(num(p, 'zugabe', 0)) },
        fix: { kind: 'setParam', moduleId: id, key: 'zugabe', value: 14 },
        dismissible: true,
      });
    }
    if (num(p, 'nadelstaerke', 4) > 10 && num(p, 'paare', 1) > 3) {
      out.push({
        ruleId: 'V-M06-04',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { staerke: Math.round(num(p, 'nadelstaerke', 4)), paare: Math.round(num(p, 'paare', 1)) },
        fix: { kind: 'setParam', moduleId: id, key: 'paare', value: 2 },
        dismissible: true,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const anzahl = Math.max(1, num(p, 'paare', 1));
    const prims: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h, style: 'pocket' }];
    const step = h / anzahl;
    for (let i = 0; i < anzahl; i++) {
      const y0 = i * step + 6;
      const y1 = (i + 1) * step - 6;
      // Nadel-Andeutung
      prims.push({ t: 'line', x1: w / 2, y1: y0, x2: w / 2, y2: y1, style: 'guide' });
      prims.push({ t: 'circle', cx: w / 2, cy: y1, r: Math.max(2, Math.min(5, num(p, 'nadelstaerke', 4) / 2)), style: 'hole' });
      if (i > 0) prims.push({ t: 'line', x1: 0, y1: i * step, x2: w, y2: i * step, style: 'divide' });
    }
    prims.push({ t: 'line', x1: 0, y1: 8, x2: w, y2: 8, style: 'seam' });
    return prims;
  },
  summary: (p) => `${Math.round(channelWidth(p))} × ${Math.round(channelHeight(p))} mm`,
};

export function channelWidth(p: Params): number {
  return needleChannelWidthMm(p);
}
export function channelHeight(p: Params): number {
  return Math.round(num(p, 'nadellaenge', 200) + num(p, 'zugabe', 14));
}

// ─────────────────────────────────────────────────────────────────────────────
// M07 — Befestigungslasche (Band). Sitzt AN DER KANTE, überspannt die Panelnaht.
// ─────────────────────────────────────────────────────────────────────────────
const M07: ModuleDef = {
  id: 'M07',
  nameKey: 'mod.M07.name',
  category: 'verschluss',
  icon: 'strap',
  descriptionKey: 'mod.M07.desc',
  placement: { kind: 'edge', edge: 'right' },
  exterior: true,
  closureRole: 'strap',
  tags: ['lasche', 'band', 'verschluss', 'closure', 'klett'],
  defaults: { bandbreite: 25, laenge: 220, anzahl: 2, ueberlappung: 40 },
  // Höhe = min(90, laenge/2): der Höhen-Griff ändert laenge 2:1
  heightScale: 2,
  fields: [
    { key: 'anzahl', labelKey: 'f.anzahl', kind: 'count', min: 1, max: 2, step: 1, groupKey: 'g.masse' },
    { key: 'bandbreite', labelKey: 'f.bandbreite', kind: 'length', min: 12, max: 60, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'laenge', labelKey: 'f.lasche-laenge', kind: 'length', min: 80, max: 500, step: 5, unitKey: 'u.mm', groupKey: 'g.konstruktion', helpKey: 'help.lasche' },
    { key: 'ueberlappung', labelKey: 'f.ueberlappung', kind: 'length', min: 20, max: 120, step: 5, unitKey: 'u.mm', groupKey: 'g.konstruktion' },
  ],
  bulkMm: () => 3,
  width: (p) => moduleFootprintWidthMm('M07', p),
  height: (p) => moduleFootprintHeightMm('M07', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const bw = num(p, 'bandbreite', 25);
    const laenge = num(p, 'laenge', 220);
    const anzahl = Math.max(1, num(p, 'anzahl', 2));
    return [
      {
        ...base(nz, 'lasche', 'piece.lasche', 2 * bw + 2 * nz, laenge + 2 * nz, 'fabric', {
          count: anzahl,
          noteKey: 'note.lasche-doppelt',
          foldEdge: 'left',
          role: 'closure',
        }),
      },
    ];
  },
  extraMaterials: (p) => {
    const anzahl = Math.max(1, num(p, 'anzahl', 2));
    const je = Math.round(num(p, 'ueberlappung', 40));
    return [
      {
        kind: 'velcro',
        spec: 'klett-25mm',
        labelKey: 'mat.klett',
        amount: anzahl * 2,
        unit: 'stk',
        // Stückzahl (Haken + Flausch je Lasche) ist gezählt, die Soll-Länge
        // je Stück ist ein Nennmaß ohne Rundungs-/Zuschnittreserve — die
        // Zeile wird deshalb als geschätzt ausgewiesen (#54), nicht als exakt.
        certainty: 'estimated',
        basisKey: 'basis.klett',
        basisValues: { anzahl, stueck: anzahl * 2, je },
        totalLengthMm: anzahl * 2 * je,
      },
    ];
  },
  operations: (p, _ctx, id) => [
    { kind: 'press', moduleId: id, dependsOn: [], titleKey: Math.round(num(p, 'anzahl', 2)) === 1 ? 'op.make-strap-one' : 'op.make-strap', values: { anzahl: Math.round(num(p, 'anzahl', 2)) } },
    { kind: 'insert-strap', moduleId: id, dependsOn: [], titleKey: 'op.attach-strap', values: { ueberlappung: Math.round(num(p, 'ueberlappung', 40)) } },
  ],
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const bw = num(p, 'bandbreite', 25);
    const laenge = num(p, 'laenge', 220);
    const ueberlappung = num(p, 'ueberlappung', 40);
    const w = M07.width(p, ctx);
    const h = M07.height(p, ctx);
    if (ueberlappung < 20) {
      out.push({
        ruleId: 'V-M07-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { ueberlappung: Math.round(ueberlappung) },
        fix: { kind: 'setParam', moduleId: id, key: 'ueberlappung', value: 40 },
        dismissible: false,
      });
    }
    if (bw < 15) {
      out.push({
        ruleId: 'V-M07-02',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { breite: Math.round(bw) },
        fix: { kind: 'setParam', moduleId: id, key: 'bandbreite', value: 25 },
        dismissible: true,
      });
    }
    if (w > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M07-03',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (w - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M07-04',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: { kind: 'growHeight', toMm: Math.ceil(ctx.panelHeightMm - ctx.rowHeightMm + h) + 20 },
        dismissible: false,
      });
    }
    const spine = ctx.spineWidthMm ?? 0;
    const minReach = spine + ueberlappung;
    if (spine > 0 && laenge < minReach) {
      out.push({
        ruleId: 'V-M07-05',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { laenge: Math.round(laenge), benoetigt: Math.round(minReach), bund: Math.round(spine) },
        fix: { kind: 'setParam', moduleId: id, key: 'laenge', value: Math.min(500, Math.round(minReach)) },
        dismissible: false,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const prims: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h, style: 'hatch' }];
    prims.push({ t: 'line', x1: 0, y1: h / 2, x2: w, y2: h / 2, style: 'fold' });
    prims.push({ t: 'text', x: w / 2, y: h / 2 - 4, text: `${Math.round(num(p, 'laenge'))}`, anchor: 'middle' });
    return prims;
  },
  summary: (p) => `${num(p, 'anzahl', 2)} × ${Math.round(num(p, 'laenge'))} mm Band`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M08 — Knopfverschluss. Andere Mechanik: Öse + Knopf statt Band.
// ─────────────────────────────────────────────────────────────────────────────
const M08: ModuleDef = {
  id: 'M08',
  nameKey: 'mod.M08.name',
  category: 'verschluss',
  icon: 'button',
  descriptionKey: 'mod.M08.desc',
  placement: { kind: 'edge', edge: 'right' },
  exterior: true,
  closureRole: 'button',
  tags: ['knopf', 'button', 'verschluss', 'closure', 'lasche'],
  defaults: { knopfDurchmesser: 18, laschenLaenge: 90, laschenBreite: 26 },
  fields: [
    { key: 'knopfDurchmesser', labelKey: 'f.knopf', kind: 'length', min: 10, max: 30, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'laschenLaenge', labelKey: 'f.laschen-laenge', kind: 'length', min: 40, max: 200, step: 5, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'laschenBreite', labelKey: 'f.laschen-breite', kind: 'length', min: 12, max: 60, step: 1, unitKey: 'u.mm', groupKey: 'g.konstruktion' },
  ],
  bulkMm: () => 4,
  width: (p) => moduleFootprintWidthMm('M08', p),
  height: (p) => moduleFootprintHeightMm('M08', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const lw = num(p, 'laschenBreite', 26);
    const ll = num(p, 'laschenLaenge', 90);
    return [
      {
        ...base(nz, 'knopf-lasche', 'piece.knopf-lasche', 2 * lw + 2 * nz, ll + 2 * nz, 'fabric', {
          noteKey: 'note.knopf-lasche',
          foldEdge: 'left',
          role: 'closure',
        }),
      },
    ];
  },
  extraMaterials: (p) => [
    {
      kind: 'button',
      spec: `knopf-${Math.round(num(p, 'knopfDurchmesser', 18))}mm`,
      labelKey: 'mat.knopf',
      amount: 1,
      unit: 'stk',
      certainty: 'exact',
      basisKey: 'basis.knopf',
      basisValues: { anzahl: 1, durchmesser: Math.round(num(p, 'knopfDurchmesser', 18)) },
    },
  ],
  operations: (p, _ctx, id) => [
    { kind: 'press', moduleId: id, dependsOn: [], titleKey: 'op.make-button-tab', values: { laenge: Math.round(num(p, 'laschenLaenge', 90)) } },
    { kind: 'insert-strap', moduleId: id, dependsOn: [], titleKey: 'op.attach-button-tab', values: { laenge: Math.round(num(p, 'laschenLaenge', 90)) } },
    { kind: 'attach-button', moduleId: id, dependsOn: [], titleKey: 'op.attach-button', values: { durchmesser: Math.round(num(p, 'knopfDurchmesser', 18)) } },
  ],
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const d = num(p, 'knopfDurchmesser', 18);
    const lw = num(p, 'laschenBreite', 26);
    const ll = num(p, 'laschenLaenge', 90);
    const w = M08.width(p, ctx);
    const h = M08.height(p, ctx);
    const spine = ctx.spineWidthMm ?? 0;
    const minReach = spine + d + PRACTICE.buttonTabMarginMm;
    if (lw < d + 6) {
      out.push({
        ruleId: 'V-M08-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { lasche: Math.round(lw), knopf: Math.round(d) },
        fix: { kind: 'setParam', moduleId: id, key: 'laschenBreite', value: Math.round(d + 8) },
        dismissible: false,
      });
    }
    if (w > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M08-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (w - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M08-03',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: heightFix(ctx, id, 'laschenLaenge', h, Math.max(40, spine > 0 ? minReach : 40)),
        dismissible: false,
      });
    }
    if (spine > 0 && ll < minReach) {
      out.push({
        ruleId: 'V-M08-04',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { laenge: Math.round(ll), benoetigt: Math.round(minReach), bund: Math.round(spine) },
        fix: { kind: 'setParam', moduleId: id, key: 'laschenLaenge', value: Math.min(200, Math.round(minReach)) },
        dismissible: false,
      });
    }
    const maxTabW = Math.min(60, Math.round(d * 2.6));
    if (lw > maxTabW) {
      out.push({
        ruleId: 'V-M08-05',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { lasche: Math.round(lw), max: maxTabW, knopf: Math.round(d) },
        fix: { kind: 'setParam', moduleId: id, key: 'laschenBreite', value: maxTabW },
        dismissible: true,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const d = num(p, 'knopfDurchmesser', 18);
    const prims: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h, style: 'hatch' }];
    prims.push({ t: 'circle', cx: w / 2, cy: 14, r: d / 2, style: 'button' });
    prims.push({ t: 'line', x1: 0, y1: h / 2, x2: w, y2: h / 2, style: 'fold' });
    return prims;
  },
  summary: (p) => `Knopf ${Math.round(num(p, 'knopfDurchmesser'))} mm`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M09 — Ringhalter (Schmuck). Gepolstertes Band, auf das Ringe aufgefädelt
//       werden. Die genormte Ringgröße (ISO 8653) bestimmt Querschnitt und
//       Ringabstand; Ringzahl und Befestigung bestimmen die Länge. Breite und
//       Höhe sind deshalb berechnet und nicht frei einstellbar.
// ─────────────────────────────────────────────────────────────────────────────
const M09: ModuleDef = {
  id: 'M09',
  nameKey: 'mod.M09.name',
  category: 'schmuck',
  icon: 'ring',
  descriptionKey: 'mod.M09.desc',
  placement: { kind: 'row' },
  tags: ['ring', 'schmuck', 'jewelry', 'ringe', 'polster', 'ringband'],
  defaults: { ringGroesse: '54', ringe: 6, polsterung: 6, befestigung: 'druckknopf' },
  derivedWidth: true,
  derivedHeight: true,
  fields: [
    {
      key: 'ringGroesse',
      labelKey: 'f.ringgroesse',
      kind: 'enum',
      role: 'stepped',
      options: RING_SIZES.map((s) => ({ value: String(s.size), labelKey: `v.ringgroesse.${s.size}` })),
      groupKey: 'g.konstruktion',
      helpKey: 'help.ringgroesse',
    },
    { key: 'ringe', labelKey: 'f.ringe', kind: 'count', role: 'capacity', min: 1, max: 16, step: 1, groupKey: 'g.konstruktion' },
    {
      key: 'befestigung',
      labelKey: 'f.befestigung',
      kind: 'enum',
      role: 'stepped',
      options: [
        { value: 'druckknopf', labelKey: 'v.bef-druckknopf' },
        { value: 'bindeband', labelKey: 'v.bef-bindeband' },
      ],
      groupKey: 'g.konstruktion',
    },
    { key: 'polsterung', labelKey: 'f.polsterung', kind: 'length', role: 'material', min: 0, max: PRACTICE.ringMaxPaddingMm, step: 1, unitKey: 'u.mm', groupKey: 'g.konstruktion' },
    { key: 'breite', labelKey: 'f.ringband-laenge', kind: 'length', role: 'dependent', derived: true, unitKey: 'u.mm', groupKey: 'g.berechnet' },
    { key: 'hoehe', labelKey: 'f.ringband-hoehe', kind: 'length', role: 'dependent', derived: true, unitKey: 'u.mm', groupKey: 'g.berechnet', helpKey: 'help.ringband-hoehe' },
  ],
  bulkMm: (p) => Math.max(4, Math.round(ringBandMetrics(p).thicknessMm + 2)),
  width: (p) => mm(ringBandMetrics(p).lengthMm),
  height: (p) => mm(Math.ceil(ringBandMetrics(p).ringOuterDiameterMm)),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const g = ringBandMetrics(p);
    // Gefalteter Schlauch um die Polsterung: Der Zuschnitt muss den GESAMTEN
    // Umfang des gepolsterten Querschnitts enthalten — 2 × (Bandbreite + Dicke),
    // nicht nur 2 × Bandbreite. Sonst fehlt die Materialstärke im Zuschnitt und
    // das Band ließe sich nicht um die 6-mm-Polsterung wenden.
    const tubeNetH = 2 * (g.bandWidthMm + g.thicknessMm);
    const out: PieceSpec[] = [
      {
        ...base(nz, 'ring-band', 'piece.ring-band', g.lengthMm + 2 * nz, tubeNetH + 2 * nz, 'fabric', {
          noteKey: 'note.ring-band',
          foldEdge: 'bottom',
        }),
      },
    ];
    if (g.paddingMm > 0) {
      // Vlieseinlage wird eingelegt, nicht gewendet → Rolle 'stabilizer'
      // (dieselbe Einordnung wie Einlage bei M20/M21).
      out.push(base(0, 'ring-polster', 'piece.ring-polster', g.lengthMm, g.bandWidthMm, 'batting', { role: 'stabilizer', noteKey: 'note.polster' }));
    }
    if (str(p, 'befestigung', 'druckknopf') === 'bindeband') {
      out.push(lengthPiece('ring-bindeband', 'piece.ring-bindeband', 240, 'webbing', 'exact', 'note.bindeband'));
    }
    return out;
  },
  extraMaterials: (p) => {
    const g = ringBandMetrics(p);
    if (str(p, 'befestigung', 'druckknopf') === 'bindeband') {
      return [
        {
          kind: 'webbing',
          spec: 'bindeband-10mm',
          labelKey: 'mat.bindeband',
          amount: 240,
          unit: 'mm',
          certainty: 'exact',
          basisKey: 'basis.bindeband',
          basisValues: { anzahl: 2, laenge: 120 },
        },
      ];
    }
    const cap = g.snapCapMm ?? PRACTICE.snapCapMm[0];
    return [
      {
        kind: 'snap',
        spec: snapSpecForCap(cap),
        labelKey: 'mat.druckknopf',
        amount: 2,
        unit: 'stk',
        certainty: 'exact',
        basisKey: 'basis.druckknopf',
        basisValues: { anzahl: 2, kappe: cap },
      },
    ];
  },
  operations: (p, _ctx, id) => {
    const g = ringBandMetrics(p);
    const bef = str(p, 'befestigung', 'druckknopf');
    return [
      { kind: 'mark', moduleId: id, dependsOn: [], titleKey: 'op.mark-rings', values: { ringe: g.ringCount, teilung: Math.round(g.slotPitchMm) } },
      { kind: 'stitch', moduleId: id, dependsOn: [], titleKey: 'op.quilt-padding', values: { ringe: g.ringCount } },
      ...(bef === 'bindeband'
        ? [{ kind: 'insert-strap' as const, moduleId: id, dependsOn: [], titleKey: 'op.attach-ring-tie', values: { laenge: 240 } }]
        : [{ kind: 'attach-snap' as const, moduleId: id, dependsOn: [], titleKey: 'op.attach-snap', values: { anzahl: 2 } }]),
    ];
  },
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const g = ringBandMetrics(p);
    const footprintH = Math.ceil(g.ringOuterDiameterMm);
    if (g.lengthMm > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M09-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: g.lengthMm, frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (g.lengthMm - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    if (g.ringCount > g.maxRings) {
      out.push({
        ruleId: 'V-M09-02',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { ringe: g.ringCount, max: g.maxRings, benoetigt: g.lengthMm },
        fix: { kind: 'setParam', moduleId: id, key: 'ringe', value: Math.max(1, g.maxRings) },
        dismissible: true,
      });
    }
    if (footprintH > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M09-03',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: footprintH, panel: Math.round(ctx.rowHeightMm) },
        fix: { kind: 'growHeight', toMm: Math.ceil(ctx.panelHeightMm - ctx.rowHeightMm + footprintH) + 20 },
        dismissible: false,
      });
    }
    if (!g.bandFits) {
      out.push({
        ruleId: 'V-M09-04',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { polsterung: g.paddingMm, max: g.maxPaddingMm, breite: g.bandWidthMm, durchmesser: g.ringSize.innerDiameterMm, min: PRACTICE.ringMinBandWidthMm },
        fix: { kind: 'setParam', moduleId: id, key: 'polsterung', value: g.maxPaddingMm },
        dismissible: false,
      });
    }
    if (!g.snapFits) {
      const cap = PRACTICE.snapCapMm[0];
      out.push({
        ruleId: 'V-M09-06',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: g.bandWidthMm, kappe: cap, mindest: cap + 2 * PRACTICE.snapEdgeMarginMm },
        fix: { kind: 'setParam', moduleId: id, key: 'befestigung', value: 'bindeband' },
        dismissible: false,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const g = ringBandMetrics(p);
    const bandH = Math.max(2, Math.min(h, g.bandWidthMm));
    const y0 = (h - bandH) / 2;
    const ez = Math.min(w / 3, g.endZoneMm);
    const prims: Prim[] = [
      { t: 'rect', x: 0, y: 0, w, h, style: 'hatch' },
      { t: 'rect', x: 0, y: y0, w, h: bandH, style: 'pocket' },
    ];
    if (g.paddingMm > 0) {
      prims.push({ t: 'rect', x: ez, y: y0 + 1, w: Math.max(1, w - 2 * ez), h: Math.max(1, bandH - 2), style: 'padding' });
    }
    const bef = str(p, 'befestigung', 'druckknopf');
    if (bef === 'druckknopf' && g.snapCapMm !== null) {
      const r = Math.min(bandH / 2, g.snapCapMm / 2);
      prims.push({ t: 'circle', cx: ez / 2, cy: h / 2, r, style: 'snap' });
      prims.push({ t: 'circle', cx: w - ez / 2, cy: h / 2, r, style: 'snap' });
    } else {
      prims.push({ t: 'line', x1: 2, y1: y0 + bandH * 0.25, x2: ez - 2, y2: y0 + bandH * 0.75, style: 'seam' });
      prims.push({ t: 'line', x1: w - ez + 2, y1: y0 + bandH * 0.25, x2: w - 2, y2: y0 + bandH * 0.75, style: 'seam' });
    }
    for (let i = 0; i < g.ringCount; i++) {
      const x = ez + g.ringOuterDiameterMm / 2 + i * g.slotPitchMm;
      prims.push({ t: 'circle', cx: x, cy: h / 2, r: g.ringOuterDiameterMm / 2, style: 'ring' });
    }
    return prims;
  },
  summary: (p) => {
    const g = ringBandMetrics(p);
    return `${g.ringCount} Ringe · Größe ${g.ringSize.size} · ${g.lengthMm} × ${Math.ceil(g.ringOuterDiameterMm)} mm`;
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// M10 — Ohrringhalter. Funktional-parametrischer Lochstreifen mit Randzonen,
//       Ohrringtyp (Stecker/Creolen/Hänger) & Abknöpf-Funktion (Druckknöpfe).
// ─────────────────────────────────────────────────────────────────────────────
const M10: ModuleDef = {
  id: 'M10',
  nameKey: 'mod.M10.name',
  category: 'schmuck',
  icon: 'earring',
  descriptionKey: 'mod.M10.desc',
  placement: { kind: 'row' },
  tags: ['ohrring', 'earring', 'schmuck', 'ösen', 'paare', 'stecker'],
  defaults: { breite: 120, hoehe: 42, paare: 6, lochAbstand: 10, ohrringTyp: 'stecker', befestigung: 'druckknopf' },
  fields: [
    { key: 'paare', labelKey: 'f.paare', kind: 'count', role: 'capacity', min: 1, max: 16, step: 1, groupKey: 'g.konstruktion' },
    { key: 'lochAbstand', labelKey: 'f.lochabstand', kind: 'length', role: 'bounded', min: 5, max: 24, step: 1, unitKey: 'u.mm', groupKey: 'g.konstruktion' },
    {
      key: 'ohrringTyp',
      labelKey: 'f.ohrringtyp',
      kind: 'enum',
      role: 'stepped',
      options: [
        { value: 'stecker', labelKey: 'v.ohr-stecker' },
        { value: 'creolen', labelKey: 'v.ohr-creolen' },
        { value: 'haenger', labelKey: 'v.ohr-haenger' },
      ],
      groupKey: 'g.konstruktion',
    },
    {
      key: 'befestigung',
      labelKey: 'f.befestigung',
      kind: 'enum',
      role: 'stepped',
      options: [
        { value: 'druckknopf', labelKey: 'v.bef-druckknopf' },
        { value: 'aufgesteppt', labelKey: 'v.bef-aufgesteppt' },
      ],
      groupKey: 'g.konstruktion',
    },
    { key: 'breite', labelKey: 'f.breite', kind: 'length', role: 'dependent', min: 48, max: 220, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'hoehe', labelKey: 'f.hoehe', kind: 'length', role: 'bounded', min: 22, max: 68, step: 1, unitKey: 'u.mm', groupKey: 'g.masse', helpKey: 'help.ohrring-hoehe' },
  ],
  bulkMm: (p) => (str(p, 'befestigung', 'druckknopf') === 'druckknopf' ? 8 : 6),
  width: (p) => moduleFootprintWidthMm('M10', p),
  height: (p) => moduleFootprintHeightMm('M10', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const w = num(p, 'breite', 120);
    const h = num(p, 'hoehe', 42);
    return [
      base(nz, 'ohrring-leiste', 'piece.ohrring-leiste', w + 2 * nz, h + 2 * nz, 'fabric', {
        count: 2,
        noteKey: 'note.ohrring',
      }),
      base(0, 'ohrring-einlage', 'piece.ohrring-einlage', w, h, 'interfacing', {
        count: 2,
        noteKey: 'note.einlage',
      }),
    ];
  },
  extraMaterials: (p) =>
    str(p, 'befestigung', 'druckknopf') === 'druckknopf'
      ? [
          {
            kind: 'snap',
            spec: 'druckknopf-12mm',
            labelKey: 'mat.druckknopf',
            amount: 2,
            unit: 'stk',
            certainty: 'exact',
            basisKey: 'basis.druckknopf',
            basisValues: { anzahl: 2 },
          },
        ]
      : [],
  operations: (p, _ctx, id) => [
    { kind: 'fuse', moduleId: id, dependsOn: [], titleKey: 'op.fuse-earring', values: { lagen: 2 } },
    { kind: 'mark', moduleId: id, dependsOn: [], titleKey: 'op.mark-holes', values: { paare: Math.round(num(p, 'paare', 6)) } },
    ...(str(p, 'befestigung', 'druckknopf') === 'druckknopf'
      ? [{ kind: 'attach-snap' as const, moduleId: id, dependsOn: [], titleKey: 'op.attach-snap', values: { anzahl: 2 } }]
      : []),
  ],
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const w = num(p, 'breite', 120);
    const h = num(p, 'hoehe', 42);
    const paare = Math.max(1, Math.round(num(p, 'paare', 6)));
    const lochAbstand = num(p, 'lochAbstand', 10);
    const typ = str(p, 'ohrringTyp', 'stecker');
    const bef = str(p, 'befestigung', 'druckknopf');
    const ec = earringCapacity(w, paare, lochAbstand, typ, bef);
    if (paare > ec.maxPairs) {
      const fix: Finding['fix'] =
        ec.maxPairs >= 1
          ? { kind: 'setParam', moduleId: id, key: 'paare', value: ec.maxPairs }
          : { kind: 'setParam', moduleId: id, key: 'breite', value: Math.min(PRACTICE.earringMaxFunctionalWidthMm, Math.round(ec.requiredWidth)) };
      out.push({
        ruleId: 'V-M10-01',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { paare, max: ec.maxPairs, benoetigt: Math.round(ec.requiredWidth) },
        fix,
        dismissible: true,
      });
    }
    if (w > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M10-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (w - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M10-03',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: heightFix(ctx, id, 'hoehe', h, 22),
        dismissible: false,
      });
    }
    const maxH = earringMaxHeightMm(typ);
    if (h > maxH) {
      out.push({
        ruleId: 'V-M10-04',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), max: maxH },
        fix: { kind: 'setParam', moduleId: id, key: 'hoehe', value: maxH },
        dismissible: false,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const paare = Math.max(1, Math.round(num(p, 'paare', 6)));
    const bef = str(p, 'befestigung', 'druckknopf');
    const ez = Math.min(w * 0.2, bef === 'aufgesteppt' ? PRACTICE.earringStitchedEndZoneMm : PRACTICE.earringSnapEndZoneMm);
    const usable = Math.max(12, w - 2 * ez);
    const step = usable / paare;
    const d = Math.min(num(p, 'lochAbstand', 10), step * 0.72);
    const prims: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h, style: 'pocket' }];
    if (bef === 'druckknopf') {
      prims.push({ t: 'circle', cx: ez / 2, cy: h / 2, r: Math.min(4, ez * 0.35), style: 'snap' });
      prims.push({ t: 'circle', cx: w - ez / 2, cy: h / 2, r: Math.min(4, ez * 0.35), style: 'snap' });
    }
    for (let i = 0; i < paare; i++) {
      const x = ez + step * (i + 0.5);
      prims.push({ t: 'circle', cx: x - d / 2, cy: h / 2, r: 2.2, style: 'hole' });
      prims.push({ t: 'circle', cx: x + d / 2, cy: h / 2, r: 2.2, style: 'hole' });
      prims.push({ t: 'line', x1: x - d / 2, y1: h / 2, x2: x + d / 2, y2: h / 2, style: 'guide' });
    }
    return prims;
  },
  summary: (p) => `${num(p, 'paare', 6)} Paare · ${str(p, 'befestigung', 'druckknopf') === 'aufgesteppt' ? 'aufgesteppt' : 'Druckknopf'}`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M11 — Kettenhalter. Hakenleiste oder Textilschlaufen + Auffangtasche.
// ─────────────────────────────────────────────────────────────────────────────
const M11: ModuleDef = {
  id: 'M11',
  nameKey: 'mod.M11.name',
  category: 'schmuck',
  icon: 'necklace',
  descriptionKey: 'mod.M11.desc',
  placement: { kind: 'row' },
  tags: ['kette', 'necklace', 'schmuck', 'haken', 'anhänger', 'schlaufen'],
  defaults: { breite: 130, hoehe: 120, haken: 5, halterArt: 'haken' },
  fields: [
    { key: 'haken', labelKey: 'f.haken', kind: 'count', role: 'capacity', min: 1, max: 9, step: 1, groupKey: 'g.konstruktion' },
    {
      key: 'halterArt',
      labelKey: 'f.ketten-halter',
      kind: 'enum',
      role: 'stepped',
      options: [
        { value: 'haken', labelKey: 'v.kette-haken' },
        { value: 'schlaufen', labelKey: 'v.kette-schlaufen' },
      ],
      groupKey: 'g.konstruktion',
    },
    { key: 'breite', labelKey: 'f.breite', kind: 'length', role: 'dependent', min: 60, max: 260, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'hoehe', labelKey: 'f.hoehe', kind: 'length', role: 'bounded', min: 60, max: 300, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
  ],
  bulkMm: (p) => (str(p, 'halterArt', 'haken') === 'schlaufen' ? 6 : 8),
  width: (p) => moduleFootprintWidthMm('M11', p),
  height: (p) => moduleFootprintHeightMm('M11', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const w = num(p, 'breite', 130);
    const h = num(p, 'hoehe', 120);
    const pocketH = Math.round(clamp(h * 0.38, 26, 65));
    const out: PieceSpec[] = [
      base(nz, 'ketten-panel', 'piece.ketten-panel', w + 2 * nz, h + 2 * nz, 'fabric', { noteKey: 'note.ketten' }),
      base(nz, 'ketten-tasche', 'piece.ketten-tasche', w + 2 * nz, pocketH + 2 * nz, 'fabric', { noteKey: 'note.ketten-tasche' }),
    ];
    if (str(p, 'halterArt', 'haken') === 'schlaufen') {
      const n = Math.max(1, Math.round(num(p, 'haken', 5)));
      out.push(lengthPiece('ketten-schlaufen', 'piece.ketten-schlaufen', n * 40, 'elastic', 'exact', 'note.ketten-schlaufen'));
    }
    return out;
  },
  extraMaterials: (p) => {
    const n = Math.max(1, Math.round(num(p, 'haken', 5)));
    if (str(p, 'halterArt', 'haken') === 'schlaufen') {
      return [
        {
          kind: 'elastic',
          spec: 'kordel-elastik-3mm',
          labelKey: 'mat.elastik-schlaufen',
          amount: n * 40,
          unit: 'mm',
          certainty: 'exact',
          basisKey: 'basis.kettenschlaufen',
          basisValues: { anzahl: n, je: 40 },
        },
      ];
    }
    return [
      {
        kind: 'ring',
        spec: 'haken-12mm',
        labelKey: 'mat.haken',
        amount: n,
        unit: 'stk',
        certainty: 'exact',
        basisKey: 'basis.haken',
        basisValues: { haken: n },
      },
    ];
  },
  operations: (p, _ctx, id) => {
    const h = num(p, 'hoehe', 120);
    const pocketH = Math.round(clamp(h * 0.38, 26, 65));
    return [
      { kind: 'mark', moduleId: id, dependsOn: [], titleKey: 'op.mark-hooks', values: { haken: Math.round(num(p, 'haken', 5)) } },
      { kind: 'stitch', moduleId: id, dependsOn: [], titleKey: 'op.stitch-hook-tape', values: { haken: Math.round(num(p, 'haken', 5)) } },
      { kind: 'baste', moduleId: id, dependsOn: [], titleKey: 'op.baste-chain-pocket', values: { hoehe: pocketH } },
    ];
  },
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const w = num(p, 'breite', 130);
    const n = Math.max(1, Math.round(num(p, 'haken', 5)));
    const usableW = Math.max(0, w - 2 * PRACTICE.chainEndZoneMm);
    const maxChains = Math.max(1, Math.floor(usableW / PRACTICE.minChainPitchMm));
    if (n > maxChains) {
      out.push({
        ruleId: 'V-M11-01',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { platz: Math.round(usableW / n), max: maxChains },
        fix: { kind: 'setParam', moduleId: id, key: 'haken', value: maxChains },
        dismissible: true,
      });
    }
    if (w > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M11-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (w - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    const h = num(p, 'hoehe', 120);
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M11-03',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: heightFix(ctx, id, 'hoehe', h, 60),
        dismissible: false,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const haken = Math.max(1, Math.round(num(p, 'haken', 5)));
    const ez = Math.min(w * 0.15, PRACTICE.chainEndZoneMm);
    const usable = Math.max(10, w - 2 * ez);
    const step = usable / haken;
    const pocketH = Math.round(clamp(h * 0.38, 26, 65));
    const prims: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h, style: 'pocket' }];
    for (let i = 0; i < haken; i++) {
      const x = ez + step * (i + 0.5);
      prims.push({ t: 'circle', cx: x, cy: 16, r: 3.5, style: str(p, 'halterArt', 'haken') === 'schlaufen' ? 'hole' : 'ring' });
      prims.push({ t: 'line', x1: x, y1: 16, x2: x, y2: h - pocketH + 6, style: 'guide' });
    }
    prims.push({ t: 'line', x1: 0, y1: h - pocketH, x2: w, y2: h - pocketH, style: 'seam' });
    return prims;
  },
  summary: (p) => `${num(p, 'haken', 5)} ${str(p, 'halterArt', 'haken') === 'schlaufen' ? 'Schlaufen' : 'Haken'} + Tasche`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M12 — Werkzeug-/Pinselhalter. Tiefe Tasche mit Fachtrennung, offene Oberseite.
// ─────────────────────────────────────────────────────────────────────────────
const M12: ModuleDef = {
  id: 'M12',
  nameKey: 'mod.M12.name',
  category: 'werkzeug',
  icon: 'brush',
  descriptionKey: 'mod.M12.desc',
  placement: { kind: 'row' },
  tags: ['pinsel', 'werkzeug', 'brush', 'halter', 'makeup', 'stift'],
  defaults: { breite: 90, hoehe: 120, sections: 2, schraeg: true },
  fields: [
    { key: 'breite', labelKey: 'f.breite', kind: 'length', min: 30, max: 200, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'hoehe', labelKey: 'f.hoehe', kind: 'length', min: 40, max: 300, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'sections', labelKey: 'f.faecher', kind: 'count', min: 1, max: 6, step: 1, groupKey: 'g.konstruktion' },
    { key: 'schraeg', labelKey: 'f.schraege', kind: 'bool', groupKey: 'g.konstruktion', helpKey: 'help.schraege' },
  ],
  bulkMm: () => 10,
  width: (p) => moduleFootprintWidthMm('M12', p),
  height: (p) => moduleFootprintHeightMm('M12', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const w = num(p, 'breite', 90);
    const h = num(p, 'hoehe', 120);
    const schraeg = bool(p, 'schraeg', true);
    return [
      base(nz, 'werkzeug-fach', 'piece.werkzeug-fach', w + 2 * nz, h + 20 + 2 * nz, 'fabric', {
        netH: mm(h),
        netY: mm(20 + nz),
        noteKey: schraeg ? 'note.schraeg' : 'note.gerade',
      }),
      base(nz, 'werkzeug-beleg', 'piece.werkzeug-beleg', w + 2 * nz, 20 + 2 * nz, 'fabric', {
        grain: 'crosswise',
        noteKey: 'note.beleg',
      }),
    ];
  },
  operations: (p, _ctx, id) => {
    const sections = Math.max(1, num(p, 'sections', 2));
    const w = num(p, 'breite', 90);
    return [
      // EIN Belegstreifen (w × 20 mm, quer zugeschnitten) — kein Fächer-Bezug.
      { kind: 'press', moduleId: id, dependsOn: [], titleKey: 'op.press-beleg', values: { breite: Math.round(w) } },
      { kind: 'stitch', moduleId: id, dependsOn: [], titleKey: 'op.stitch-teilung', values: { sections } },
      { kind: 'baste', moduleId: id, dependsOn: [], titleKey: 'op.baste-deep-pocket', values: { hoehe: Math.round(num(p, 'hoehe', 120)) } },
    ];
  },
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const w = num(p, 'breite', 90);
    const sections = Math.max(1, Math.round(num(p, 'sections', 2)));
    const layout = dividedSectionLayout({
      widthMm: w,
      sections,
      gapMm: 0,
      minPitchMm: PRACTICE.minSectionMm,
      minSections: 1,
      maxSections: 6,
    });
    if (!layout.fitsWidth) {
      const canReduce = layout.maxSectionsAtWidth >= 1;
      const fix: Finding['fix'] = canReduce
        ? { kind: 'setParam', moduleId: id, key: 'sections', value: Math.max(1, Math.min(sections - 1, layout.maxSectionsAtWidth)) }
        : { kind: 'setParam', moduleId: id, key: 'breite', value: Math.ceil(layout.requiredWidthMm) };
      out.push({
        ruleId: 'V-M12-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { teil: layout.pitchExactMm, min: PRACTICE.minSectionMm },
        fix,
        dismissible: false,
      });
    }
    if (w > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M12-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (w - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    const h = num(p, 'hoehe', 120);
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M12-03',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: heightFix(ctx, id, 'hoehe', h, 40),
        dismissible: false,
      });
    }
    if (bool(p, 'schraeg', true) && h < 55) {
      out.push({
        ruleId: 'V-M12-04',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), min: 55 },
        fix: { kind: 'setParam', moduleId: id, key: 'hoehe', value: 60 },
        dismissible: true,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const sections = Math.max(1, num(p, 'sections', 2));
    const schraeg = bool(p, 'schraeg', true);
    const prims: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h, style: 'pocket' }];
    if (schraeg) {
      prims.push({ t: 'line', x1: 0, y1: 20, x2: w, y2: 6, style: 'seam' });
      prims.push({ t: 'line', x1: 0, y1: 34, x2: w, y2: 20, style: 'seam' });
    } else {
      prims.push({ t: 'line', x1: 0, y1: 14, x2: w, y2: 14, style: 'seam' });
    }
    const step = w / sections;
    for (let i = 1; i < sections; i++) {
      prims.push({ t: 'line', x1: i * step, y1: 24, x2: i * step, y2: h, style: 'divide' });
    }
    return prims;
  },
  summary: (p) => `${num(p, 'sections', 2)} Fächer · tief`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M13 — Abdeckklappe. Sitzt an der Oberkante, schlägt über die Innenfläche.
// ─────────────────────────────────────────────────────────────────────────────
const M13: ModuleDef = {
  id: 'M13',
  nameKey: 'mod.M13.name',
  category: 'struktur',
  icon: 'flap',
  descriptionKey: 'mod.M13.desc',
  placement: { kind: 'edge', edge: 'top' },
  tags: ['abdeckung', 'klappe', 'flap', 'schutz', 'makeup'],
  defaults: { breite: 160, hoehe: 90, knopf: true },
  fields: [
    { key: 'breite', labelKey: 'f.breite', kind: 'length', min: 60, max: 300, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'hoehe', labelKey: 'f.hoehe', kind: 'length', min: 30, max: 260, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'knopf', labelKey: 'f.mit-knopf', kind: 'bool', groupKey: 'g.konstruktion' },
  ],
  bulkMm: () => 4,
  width: (p) => moduleFootprintWidthMm('M13', p),
  height: (p) => moduleFootprintHeightMm('M13', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const w = num(p, 'breite', 160);
    const h = num(p, 'hoehe', 90);
    const out: PieceSpec[] = [
      base(nz, 'klappe-aussen', 'piece.klappe-aussen', w + 2 * nz, h + 2 * nz, 'fabric', { noteKey: 'note.klappe' }),
      base(nz, 'klappe-futter', 'piece.klappe-futter', w + 2 * nz, h + 2 * nz, 'lining', { noteKey: 'note.klappe-futter' }),
    ];
    if (bool(p, 'knopf', true)) {
      out.push(base(0, 'klappe-einlage', 'piece.klappe-einlage', w, h, 'interfacing', { noteKey: 'note.einlage' }));
    }
    return out;
  },
  extraMaterials: (p) =>
    bool(p, 'knopf', true)
      ? [
          {
            kind: 'snap',
            spec: 'druckknopf-15mm',
            labelKey: 'mat.druckknopf',
            amount: 1,
            unit: 'stk',
            certainty: 'exact',
            basisKey: 'basis.druckknopf',
            basisValues: { anzahl: 1 },
          },
        ]
      : [],
  operations: (p, _ctx, id) => [
    { kind: 'fuse', moduleId: id, dependsOn: [], titleKey: 'op.fuse-flap', values: { lagen: 1 } },
    { kind: 'press', moduleId: id, dependsOn: [], titleKey: 'op.press-flap', values: { hoehe: Math.round(num(p, 'hoehe', 90)) } },
    { kind: 'insert-strap', moduleId: id, dependsOn: [], titleKey: 'op.attach-flap', values: { breite: Math.round(num(p, 'breite', 160)) } },
    ...(bool(p, 'knopf', true)
      ? [{ kind: 'attach-snap' as const, moduleId: id, dependsOn: [], titleKey: 'op.attach-snap', values: { anzahl: 1 } }]
      : []),
  ],
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const w = num(p, 'breite', 160);
    const h = num(p, 'hoehe', 90);
    if (w > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M13-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (w - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M13-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: heightFix(ctx, id, 'hoehe', h, 30),
        dismissible: false,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const prims: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h, style: 'shadow' }];
    prims.push({ t: 'line', x1: 0, y1: 8, x2: w, y2: 8, style: 'fold' });
    if (bool(p, 'knopf', true)) prims.push({ t: 'circle', cx: w / 2, cy: h - 16, r: 6, style: 'snap' });
    prims.push({ t: 'text', x: w / 2, y: h / 2, text: 'Abdeckklappe', anchor: 'middle' });
    return prims;
  },
  summary: (p) => `Klappe ${Math.round(num(p, 'hoehe'))} mm`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M14 — Zubehörfach mit Gummizug (Netz-/Beutelfach, oben geschlossen).
// ─────────────────────────────────────────────────────────────────────────────
const M14: ModuleDef = {
  id: 'M14',
  nameKey: 'mod.M14.name',
  category: 'taschen',
  icon: 'pouch',
  descriptionKey: 'mod.M14.desc',
  placement: { kind: 'row' },
  tags: ['zubehör', 'beutel', 'pouch', 'accessoire', 'kabel', 'münzen'],
  defaults: { breite: 110, hoehe: 90, mitZug: true },
  fields: [
    { key: 'breite', labelKey: 'f.breite', kind: 'length', min: 40, max: 260, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'hoehe', labelKey: 'f.hoehe', kind: 'length', min: 30, max: 260, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'mitZug', labelKey: 'f.mit-zug', kind: 'bool', groupKey: 'g.konstruktion' },
  ],
  bulkMm: (p) => (bool(p, 'mitZug', true) ? 12 : 8),
  width: (p) => moduleFootprintWidthMm('M14', p),
  height: (p) => moduleFootprintHeightMm('M14', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const w = num(p, 'breite', 110);
    const h = num(p, 'hoehe', 90);
    const out: PieceSpec[] = [
      base(nz, 'zubehoer-fach', 'piece.zubehoer-fach', w + 2 * nz, h + 2 * nz, 'fabric', { noteKey: 'note.zubehoer' }),
      base(nz, 'zubehoer-futter', 'piece.zubehoer-futter', w + 2 * nz, h + 2 * nz, 'lining', { noteKey: 'note.zubehoer-futter' }),
    ];
    if (bool(p, 'mitZug', true)) {
      out.push(lengthPiece('zubehoer-zug', 'piece.zubehoer-zug', Math.round(2 * w + 30), 'elastic', 'estimated', 'note.zug-laenge'));
    }
    return out;
  },
  operations: (p, _ctx, id) => [
    { kind: 'stitch', moduleId: id, dependsOn: [], titleKey: 'op.stitch-pouch', values: { breite: Math.round(num(p, 'breite', 110)) } },
    { kind: 'turn', moduleId: id, dependsOn: [], titleKey: 'op.turn-pouch', values: {} },
    ...(bool(p, 'mitZug', true)
      ? [{ kind: 'thread-elastic' as const, moduleId: id, dependsOn: [], titleKey: 'op.thread-drawstring', values: { laenge: Math.round(2 * num(p, 'breite', 110) + 30) } }]
      : []),
  ],
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    if (num(p, 'breite', 110) > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M14-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(num(p, 'breite', 110)), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (num(p, 'breite', 110) - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    const h = num(p, 'hoehe', 90);
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M14-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: heightFix(ctx, id, 'hoehe', h, 30),
        dismissible: false,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const prims: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h, style: 'pocket' }];
    prims.push({ t: 'line', x1: 0, y1: 12, x2: w, y2: 12, style: 'seam' });
    if (bool(p, 'mitZug', true)) {
      prims.push({ t: 'line', x1: 4, y1: 8, x2: w - 4, y2: 8, style: 'guide' });
      prims.push({ t: 'circle', cx: 8, cy: 8, r: 2, style: 'hole' });
      prims.push({ t: 'circle', cx: w - 8, cy: 8, r: 2, style: 'hole' });
    }
    return prims;
  },
  summary: (p) => `${Math.round(num(p, 'breite'))} × ${Math.round(num(p, 'hoehe'))} mm Beutel`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M15 / M16 — Einfache Halter: Maßbandhalter und Scherenhalter.
// Klein, aber eigener Zweck und eigene Teile.
// ─────────────────────────────────────────────────────────────────────────────
const M15: ModuleDef = {
  id: 'M15',
  nameKey: 'mod.M15.name',
  category: 'werkzeug',
  icon: 'tape',
  descriptionKey: 'mod.M15.desc',
  placement: { kind: 'row' },
  tags: ['maßband', 'bandmaß', 'tape', 'meter'],
  defaults: { breite: 60, hoehe: 40 },
  fields: [
    { key: 'breite', labelKey: 'f.breite', kind: 'length', min: 30, max: 120, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'hoehe', labelKey: 'f.hoehe', kind: 'length', min: 25, max: 100, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
  ],
  bulkMm: () => 10,
  width: (p) => moduleFootprintWidthMm('M15', p),
  height: (p) => moduleFootprintHeightMm('M15', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    return [base(nz, 'massband-fach', 'piece.massband-fach', num(p, 'breite', 60) + 2 * nz, num(p, 'hoehe', 40) + 2 * nz, 'fabric', { noteKey: 'note.massband' })];
  },
  operations: (p, _ctx, id) => [{ kind: 'baste', moduleId: id, dependsOn: [], titleKey: 'op.baste-pocket', values: { hoehe: Math.round(num(p, 'hoehe', 40)) } }],
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    if (num(p, 'breite', 60) > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M15-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(num(p, 'breite', 60)), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (num(p, 'breite', 60) - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    const h = num(p, 'hoehe', 40);
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M15-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: heightFix(ctx, id, 'hoehe', h, 25),
        dismissible: false,
      });
    }
    const w = num(p, 'breite', 60);
    const ratio = Math.max(w, h) / Math.max(1, Math.min(w, h));
    if (ratio > 2.2) {
      const target = Math.round(clamp(Math.min(w, h) * 1.5, 30, 100));
      out.push({
        ruleId: 'V-M15-03',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), hoehe: Math.round(h) },
        fix: w > h ? { kind: 'setParam', moduleId: id, key: 'breite', value: target } : { kind: 'setParam', moduleId: id, key: 'hoehe', value: target },
        dismissible: true,
      });
    }
    return out;
  },
  draw: (_p, w, h) => [
    { t: 'rect', x: 0, y: 0, w, h, style: 'pocket' },
    { t: 'circle', cx: w / 2, cy: h / 2, r: Math.min(w, h) * 0.32, style: 'ring' },
    { t: 'line', x1: w / 2, y1: h / 2, x2: w / 2 + 8, y2: h / 2 - 6, style: 'guide' },
  ],
  summary: (p) => `Maßband ${Math.round(num(p, 'breite'))} mm`,
};

const M16: ModuleDef = {
  id: 'M16',
  nameKey: 'mod.M16.name',
  category: 'werkzeug',
  icon: 'scissors',
  descriptionKey: 'mod.M16.desc',
  placement: { kind: 'row' },
  tags: ['schere', 'scissors', 'werkzeug'],
  defaults: { laenge: 180, breite: 60 },
  fields: [
    { key: 'laenge', labelKey: 'f.scheren-laenge', kind: 'length', min: 80, max: 260, step: 5, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'breite', labelKey: 'f.breite', kind: 'length', min: 25, max: 110, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
  ],
  bulkMm: () => 9,
  width: (p) => moduleFootprintWidthMm('M16', p),
  height: (p) => moduleFootprintHeightMm('M16', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    return [
      base(nz, 'scheren-fach', 'piece.scheren-fach', num(p, 'breite', 60) + 2 * nz, num(p, 'laenge', 180) + 2 * nz, 'fabric', {
        noteKey: 'note.schere',
      }),
      base(0, 'scheren-einlage', 'piece.scheren-einlage', num(p, 'breite', 60), Math.round(num(p, 'laenge', 180) * 0.5), 'interfacing', {
        noteKey: 'note.einlage',
      }),
    ];
  },
  operations: (p, _ctx, id) => [
    { kind: 'fuse', moduleId: id, dependsOn: [], titleKey: 'op.fuse-scissors', values: { hoehe: Math.round(num(p, 'laenge', 180) * 0.5) } },
    { kind: 'baste', moduleId: id, dependsOn: [], titleKey: 'op.baste-deep-pocket', values: { hoehe: Math.round(num(p, 'laenge', 180)) } },
  ],
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const h = num(p, 'laenge', 180);
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M16-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: heightFix(ctx, id, 'laenge', h, 80),
        dismissible: false,
      });
    }
    const bw = num(p, 'breite', 60);
    if (bw > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M16-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(bw), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (bw - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    if (bw < 32) {
      out.push({
        ruleId: 'V-M16-03',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { breite: Math.round(bw), min: 32 },
        fix: { kind: 'setParam', moduleId: id, key: 'breite', value: 40 },
        dismissible: true,
      });
    }
    return out;
  },
  draw: (_p, w, h) => {
    const prims: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h, style: 'pocket' }];
    prims.push({ t: 'line', x1: 0, y1: 14, x2: w, y2: 14, style: 'seam' });
    prims.push({ t: 'circle', cx: w * 0.4, cy: h * 0.5, r: 5, style: 'hole' });
    prims.push({ t: 'circle', cx: w * 0.6, cy: h * 0.5, r: 5, style: 'hole' });
    prims.push({ t: 'line', x1: w * 0.4, y1: h * 0.55, x2: w * 0.15, y2: h * 0.9, style: 'guide' });
    prims.push({ t: 'line', x1: w * 0.6, y1: h * 0.55, x2: w * 0.85, y2: h * 0.9, style: 'guide' });
    return prims;
  },
  summary: (p) => `Schere ${Math.round(num(p, 'laenge'))} mm`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M17 — Sicht-Reißverschlussfach (Klarsicht-Vinyl oder Netz + Stoffblenden).
//       Abgeleitet aus Referenzbild 1 (oberes linkes Klarsichtfach).
// ─────────────────────────────────────────────────────────────────────────────
const M17: ModuleDef = {
  id: 'M17',
  nameKey: 'mod.M17.name',
  category: 'taschen',
  icon: 'windowZip',
  descriptionKey: 'mod.M17.desc',
  placement: { kind: 'row' },
  tags: ['sichtfach', 'vinyl', 'klarsicht', 'netz', 'mesh', 'reißverschluss', 'zip', 'kleinteile'],
  defaults: { breite: 150, hoehe: 100, fensterMaterial: 'vinyl', blendenHoehe: 18, inhaltTiefe: 8 },
  fields: [
    { key: 'breite', labelKey: 'f.breite', kind: 'length', role: 'bounded', min: 90, max: 300, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'hoehe', labelKey: 'f.hoehe', kind: 'length', role: 'bounded', min: 60, max: 240, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    {
      key: 'fensterMaterial',
      labelKey: 'f.fenstermaterial',
      kind: 'enum',
      role: 'material',
      options: [
        { value: 'vinyl', labelKey: 'v.fenster-vinyl' },
        { value: 'netz', labelKey: 'v.fenster-netz' },
      ],
      groupKey: 'g.konstruktion',
    },
    { key: 'blendenHoehe', labelKey: 'f.blendenhoehe', kind: 'length', role: 'bounded', min: 12, max: 35, step: 1, unitKey: 'u.mm', groupKey: 'g.konstruktion' },
    { key: 'inhaltTiefe', labelKey: 'f.inhalt-tiefe', kind: 'length', role: 'material', min: 0, max: 25, step: 1, unitKey: 'u.mm', groupKey: 'g.gegenstand' },
  ],
  bulkMm: (p) => 8 + Math.round(num(p, 'inhaltTiefe', 8) * 0.4),
  width: (p) => moduleFootprintWidthMm('M17', p),
  height: (p) => moduleFootprintHeightMm('M17', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const w = num(p, 'breite', 150);
    const h = num(p, 'hoehe', 100);
    const blende = num(p, 'blendenHoehe', 18);
    const cutNetW = depthExpandedWidthMm(p, 'breite', 150, 'inhaltTiefe', 8);
    const winNetH = Math.max(20, Math.round(h - 2 * blende));
    const zipMm = Math.round(w + 20);
    return [
      // Materialidentität folgt der Auswahl (#123): `netz` ist Netzstoff
      // (`mesh`), kein Vinyl — die Auswahl trägt durch Schnittteil →
      // Material-Spezifikation → Einkaufsliste → Zuschnittplan.
      base(
        nz,
        'sicht-fenster',
        'piece.sicht-fenster',
        cutNetW + 2 * nz,
        winNetH + 2 * nz,
        str(p, 'fensterMaterial', 'vinyl') === 'netz' ? 'mesh' : 'vinyl',
        {
          grain: 'none',
          noteKey: str(p, 'fensterMaterial', 'vinyl') === 'netz' ? 'note.sicht-netz' : 'note.sicht-vinyl',
        },
      ),
      base(nz, 'sicht-blende', 'piece.sicht-blende', cutNetW + 2 * nz, 2 * blende + 2 * nz, 'fabric', {
        count: 2,
        grain: 'crosswise',
        noteKey: 'note.sicht-blende',
      }),
      lengthPiece('rv-band', 'piece.rv-band', zipMm, 'zipper', 'exact', 'note.rv-laenge'),
    ];
  },
  extraMaterials: (p) => {
    const w = num(p, 'breite', 150);
    return [
      {
        kind: 'zipper',
        spec: 'rv-endlos-4mm',
        labelKey: 'mat.rv',
        amount: Math.round(w + 20),
        unit: 'mm',
        certainty: 'exact',
        basisKey: 'basis.rv',
        basisValues: { oeffnung: Math.round(w), zugabe: 20 },
        purchaseHintKey: 'buy.rv',
      },
    ];
  },
  operations: (p, _ctx, id) => {
    const w = num(p, 'breite', 150);
    const blende = num(p, 'blendenHoehe', 18);
    return [
      { kind: 'install-zip', moduleId: id, dependsOn: [], titleKey: 'op.install-zip', values: { laenge: Math.round(w + 20) } },
      { kind: 'stitch', moduleId: id, dependsOn: [], titleKey: 'op.stitch-vinyl-trim', values: { blende: Math.round(blende) } },
      { kind: 'topstitch', moduleId: id, dependsOn: [], titleKey: 'op.topstitch-zip', values: { laenge: Math.round(w) }, phase: 'sew-order' },
    ];
  },
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const w = num(p, 'breite', 150);
    const footprintW = depthExpandedWidthMm(p, 'breite', 150, 'inhaltTiefe', 8);
    const h = num(p, 'hoehe', 100);
    const blende = num(p, 'blendenHoehe', 18);
    if (w < PRACTICE.minZipMm) {
      out.push({
        ruleId: 'V-M17-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), min: PRACTICE.minZipMm },
        fix: { kind: 'setParam', moduleId: id, key: 'breite', value: 90 },
        dismissible: false,
      });
    } else if (zipOpeningWidthMm(w) < PRACTICE.minZipOpeningMm) {
      out.push({
        ruleId: 'V-M17-05',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { oeffnung: zipOpeningWidthMm(w), min: PRACTICE.minZipOpeningMm },
        fix: { kind: 'setParam', moduleId: id, key: 'breite', value: 90 },
        dismissible: true,
      });
    }
    if (footprintW > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M17-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(footprintW), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (footprintW - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M17-03',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: heightFix(ctx, id, 'hoehe', h, 60),
        dismissible: false,
      });
    }
    const winH = h - 2 * blende - 8;
    if (winH < 24) {
      const fix: Finding['fix'] =
        h >= 56
          ? { kind: 'setParam', moduleId: id, key: 'blendenHoehe', value: Math.max(12, Math.floor((h - 32) / 2)) }
          : { kind: 'setParam', moduleId: id, key: 'hoehe', value: Math.min(240, 2 * blende + 32) };
      out.push({
        ruleId: 'V-M17-04',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { fenster: Math.max(0, Math.round(winH)), min: 24 },
        fix,
        dismissible: false,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const blende = Math.min(h * 0.3, num(p, 'blendenHoehe', 18));
    const depth = contentDepthMm(p, 'inhaltTiefe', 8);
    const fold = depth / 2;
    const frontW = Math.max(0, w - depth);
    const prims: Prim[] = [
      { t: 'rect', x: 0, y: 0, w, h, style: 'pocket' },
      {
        t: 'rect',
        x: fold + 3,
        y: blende,
        w: Math.max(0, frontW - 6),
        h: Math.max(8, h - 2 * blende),
        style: 'hatch',
      },
      {
        t: 'line',
        x1: fold + 4,
        y1: Math.max(5, blende * 0.5),
        x2: Math.max(fold + 4, w - fold - 4),
        y2: Math.max(5, blende * 0.5),
        style: 'zip',
      },
      { t: 'line', x1: 0, y1: blende, x2: w, y2: blende, style: 'seam' },
      { t: 'line', x1: 0, y1: h - blende, x2: w, y2: h - blende, style: 'seam' },
    ];
    if (depth > 0) {
      prims.push(
        { t: 'line', x1: fold, y1: 0, x2: fold, y2: h, style: 'fold' },
        { t: 'line', x1: w - fold, y1: 0, x2: w - fold, y2: h, style: 'fold' },
      );
    }
    return prims;
  },
  summary: (p) => `${str(p, 'fensterMaterial', 'vinyl') === 'netz' ? 'Netz' : 'Vinyl'}-RV ${Math.round(num(p, 'breite', 150))} mm`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M18 — Gestaffeltes Stufenfach (2–4 überlappende Einsteckfächer, gemeinsame
//       Bodennaht). Abgeleitet aus Referenzbild 1 (oben rechts).
// ─────────────────────────────────────────────────────────────────────────────
const M18: ModuleDef = {
  id: 'M18',
  nameKey: 'mod.M18.name',
  category: 'faecher',
  icon: 'tiered',
  descriptionKey: 'mod.M18.desc',
  placement: { kind: 'row' },
  tags: ['stufenfach', 'gestaffelt', 'cascading', 'rundstrick', 'kabel', 'karten', 'fächer'],
  defaults: { breite: 140, stufen: 3, vorderHoehe: 68, stufenVersatz: 24 },
  derivedHeight: true,
  fields: [
    { key: 'breite', labelKey: 'f.breite', kind: 'length', role: 'free', min: 60, max: 280, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'stufen', labelKey: 'f.stufen', kind: 'count', role: 'capacity', min: 2, max: 4, step: 1, groupKey: 'g.konstruktion' },
    { key: 'vorderHoehe', labelKey: 'f.vorderhoehe', kind: 'length', role: 'bounded', min: 45, max: 160, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'stufenVersatz', labelKey: 'f.stufenversatz', kind: 'length', role: 'bounded', min: 15, max: 40, step: 1, unitKey: 'u.mm', groupKey: 'g.konstruktion' },
  ],
  bulkMm: (p) => 3 + Math.round(clamp(num(p, 'stufen', 3), 2, 4) * 2.5),
  width: (p) => moduleFootprintWidthMm('M18', p),
  height: (p) => moduleFootprintHeightMm('M18', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const w = num(p, 'breite', 140);
    const stufen = Math.round(clamp(num(p, 'stufen', 3), 2, 4));
    const frontH = num(p, 'vorderHoehe', 68);
    const step = num(p, 'stufenVersatz', 24);
    const out: PieceSpec[] = [];
    for (let i = 0; i < stufen; i++) {
      const h = Math.round(frontH + i * step);
      out.push({
        ...base(nz, `stufenfach-${i + 1}`, 'piece.stufenfach', w + 2 * nz, h + 10 + 2 * nz, 'fabric', {
          netH: mm(h),
          netY: mm(10 + nz),
        }),
        noteKey: 'note.stufenfach',
      });
    }
    return out;
  },
  operations: (p, _ctx, id) => {
    const stufen = Math.round(clamp(num(p, 'stufen', 3), 2, 4));
    const step = Math.round(num(p, 'stufenVersatz', 24));
    return [
      { kind: 'press', moduleId: id, dependsOn: [], titleKey: 'op.press-tiered-tops', values: { stufen } },
      { kind: 'baste', moduleId: id, dependsOn: [], titleKey: 'op.baste-tiered', values: { stufen, versatz: step } },
      { kind: 'stitch', moduleId: id, dependsOn: [], titleKey: 'op.topstitch-sides', values: {} },
    ];
  },
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const w = num(p, 'breite', 140);
    const stufen = Math.round(clamp(num(p, 'stufen', 3), 2, 4));
    const step = num(p, 'stufenVersatz', 24);
    const totalH = tieredPocketHeightMm(p);
    if (w > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M18-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (w - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    if (totalH > ctx.rowHeightMm) {
      const maxFront = Math.floor(ctx.rowHeightMm - (stufen - 1) * step);
      const fix: Finding['fix'] =
        maxFront >= 45
          ? { kind: 'setParam', moduleId: id, key: 'vorderHoehe', value: maxFront }
          : { kind: 'growHeight', toMm: Math.ceil(ctx.panelHeightMm - ctx.rowHeightMm + totalH) + 20 };
      out.push({
        ruleId: 'V-M18-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(totalH), panel: Math.round(ctx.rowHeightMm) },
        fix,
        dismissible: false,
      });
    }
    if (step < 15) {
      out.push({
        ruleId: 'V-M18-03',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { versatz: Math.round(step), min: 15 },
        fix: { kind: 'setParam', moduleId: id, key: 'stufenVersatz', value: 20 },
        dismissible: true,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const stufen = Math.round(clamp(num(p, 'stufen', 3), 2, 4));
    const step = num(p, 'stufenVersatz', 24);
    const prims: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h, style: 'pocket' }];
    for (let i = 0; i < stufen; i++) {
      const y = Math.min(h - 10, i * step + 4);
      prims.push({ t: 'line', x1: 0, y1: y, x2: w, y2: y, style: 'seam' });
      prims.push({ t: 'line', x1: 2, y1: y + 4, x2: w - 2, y2: y + 4, style: 'guide' });
    }
    return prims;
  },
  summary: (p) => `${Math.round(clamp(num(p, 'stufen', 3), 2, 4))} Stufen · ${Math.round(tieredPocketHeightMm(p))} mm`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M19 — Bindeband-Verschluss (Wickel-/Knotenband aus Satin/Köperband).
//       Abgeleitet aus Referenzbildern 2 & 3.
// ─────────────────────────────────────────────────────────────────────────────
const M19: ModuleDef = {
  id: 'M19',
  nameKey: 'mod.M19.name',
  category: 'verschluss',
  icon: 'tie',
  descriptionKey: 'mod.M19.desc',
  placement: { kind: 'edge', edge: 'right' },
  exterior: true,
  closureRole: 'tie',
  tags: ['bindeband', 'schleife', 'satinband', 'köperband', 'wickeln', 'verschluss', 'closure'],
  defaults: { bindeArt: 'knoten', bandbreite: 16, laenge: 240 },
  derivedWidth: true,
  derivedHeight: true,
  fields: [
    {
      key: 'bindeArt',
      labelKey: 'f.bindeart',
      kind: 'enum',
      role: 'stepped',
      options: [
        { value: 'knoten', labelKey: 'v.binde-knoten' },
        { value: 'wickeln', labelKey: 'v.binde-wickeln' },
      ],
      groupKey: 'g.konstruktion',
    },
    { key: 'bandbreite', labelKey: 'f.bandbreite', kind: 'length', role: 'material', min: 10, max: 30, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'laenge', labelKey: 'f.bindelaenge', kind: 'length', role: 'dependent', min: 140, max: 650, step: 10, unitKey: 'u.mm', groupKey: 'g.masse', helpKey: 'help.bindelaenge' },
  ],
  bulkMm: () => 2,
  width: (p) => moduleFootprintWidthMm('M19', p),
  height: (p) => moduleFootprintHeightMm('M19', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const bw = num(p, 'bandbreite', 16);
    const laenge = num(p, 'laenge', 240);
    const count = str(p, 'bindeArt', 'knoten') === 'knoten' ? 2 : 1;
    const h = Math.max(24, bw + 14);
    return [
      base(nz, 'bindeband-anker', 'piece.bindeband-anker', 24 + 2 * nz, h + 2 * nz, 'fabric', {
        role: 'closure',
        noteKey: 'note.bindeband-anker',
      }),
      {
        ...lengthPiece('bindeband', 'piece.bindeband', Math.round(laenge), 'webbing', 'exact', 'note.bindeband'),
        count,
        role: 'closure',
      },
    ];
  },
  extraMaterials: (p) => {
    const bw = Math.round(num(p, 'bandbreite', 16));
    const laenge = Math.round(num(p, 'laenge', 240));
    const count = str(p, 'bindeArt', 'knoten') === 'knoten' ? 2 : 1;
    return [
      {
        kind: 'webbing',
        spec: `bindeband-${bw}mm`,
        labelKey: 'mat.bindeband',
        amount: count * laenge,
        unit: 'mm',
        certainty: 'exact',
        basisKey: 'basis.bindeband',
        basisValues: { anzahl: count, laenge },
      },
    ];
  },
  operations: (p, _ctx, id) => {
    const laenge = Math.round(num(p, 'laenge', 240));
    const anzahl = str(p, 'bindeArt', 'knoten') === 'knoten' ? 2 : 1;
    return [
      { kind: 'press', moduleId: id, dependsOn: [], titleKey: 'op.prep-tie-ribbon', values: { anzahl, laenge } },
      { kind: 'insert-strap', moduleId: id, dependsOn: [], titleKey: 'op.attach-tie-ribbon', values: { anzahl } },
    ];
  },
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const art = str(p, 'bindeArt', 'knoten');
    const laenge = num(p, 'laenge', 240);
    const minLen = tieMinLengthMm(art, ctx);
    const w = M19.width(p, ctx);
    const h = M19.height(p, ctx);
    if (laenge < minLen) {
      out.push({
        ruleId: 'V-M19-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { laenge: Math.round(laenge), min: minLen },
        fix: { kind: 'setParam', moduleId: id, key: 'laenge', value: Math.min(650, minLen) },
        dismissible: false,
      });
    }
    if (w > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M19-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (w - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M19-03',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: { kind: 'growHeight', toMm: Math.ceil(ctx.panelHeightMm - ctx.rowHeightMm + h) + 20 },
        dismissible: false,
      });
    }
    return out;
  },
  draw: (p, w, h) => [
    { t: 'rect', x: 0, y: 0, w, h, style: 'hatch' },
    { t: 'line', x1: 2, y1: h * 0.35, x2: w - 2, y2: h * 0.65, style: 'seam' },
    { t: 'line', x1: 2, y1: h * 0.65, x2: w - 2, y2: h * 0.35, style: 'seam' },
    { t: 'text', x: w / 2, y: h - 3, text: `${Math.round(num(p, 'laenge', 240))}`, anchor: 'middle' },
  ],
  summary: (p) => `${str(p, 'bindeArt', 'knoten') === 'wickeln' ? 'Wickelband' : '2× Bindeband'} ${Math.round(num(p, 'laenge', 240))} mm`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M20 — Tragegriff / Aufhängeschlaufe (ergonomischer Griff oder Hakenöse).
//       Abgeleitet aus Referenzbildern 1 & 5.
// ─────────────────────────────────────────────────────────────────────────────
const M20: ModuleDef = {
  id: 'M20',
  nameKey: 'mod.M20.name',
  category: 'verschluss',
  icon: 'handle',
  descriptionKey: 'mod.M20.desc',
  placement: { kind: 'edge', edge: 'top' },
  exterior: true,
  closureRole: 'handle',
  tags: ['tragegriff', 'griff', 'aufhänger', 'schlaufe', 'handle', 'tragen'],
  defaults: { griffArt: 'tragegriff', bandbreite: 22, bogenLaenge: 175, verstaerkt: true },
  derivedWidth: true,
  derivedHeight: true,
  fields: [
    {
      key: 'griffArt',
      labelKey: 'f.griffart',
      kind: 'enum',
      role: 'stepped',
      options: [
        { value: 'tragegriff', labelKey: 'v.griff-hand' },
        { value: 'aufhaenger', labelKey: 'v.griff-haken' },
      ],
      groupKey: 'g.konstruktion',
    },
    { key: 'bandbreite', labelKey: 'f.bandbreite', kind: 'length', role: 'material', min: 12, max: 35, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'bogenLaenge', labelKey: 'f.bogenlaenge', kind: 'length', role: 'bounded', min: 80, max: 260, step: 5, unitKey: 'u.mm', groupKey: 'g.masse', helpKey: 'help.bogenlaenge' },
    { key: 'verstaerkt', labelKey: 'f.verstaerkung', kind: 'bool', role: 'material', groupKey: 'g.konstruktion' },
  ],
  bulkMm: () => 4,
  width: (p) => moduleFootprintWidthMm('M20', p),
  height: (p) => moduleFootprintHeightMm('M20', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const bw = num(p, 'bandbreite', 22);
    const fp = handleFootprintMm(p);
    const out: PieceSpec[] = [
      base(nz, 'griff-band', 'piece.griff-band', 2 * bw + 2 * nz, fp.cutLen + 2 * nz, 'fabric', {
        foldEdge: 'left',
        role: 'closure',
        noteKey: 'note.griff-band',
      }),
    ];
    if (bool(p, 'verstaerkt', true)) {
      out.push(base(0, 'griff-einlage', 'piece.griff-einlage', bw, fp.cutLen, 'interfacing', {
        role: 'stabilizer',
        noteKey: 'note.einlage',
      }));
    }
    return out;
  },
  operations: (p, _ctx, id) => {
    const fp = handleFootprintMm(p);
    return [
      { kind: 'press', moduleId: id, dependsOn: [], titleKey: 'op.make-handle', values: { laenge: fp.cutLen } },
      { kind: 'insert-strap', moduleId: id, dependsOn: [], titleKey: 'op.attach-handle', values: { weite: fp.gripSpan } },
    ];
  },
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const art = str(p, 'griffArt', 'tragegriff');
    const bw = num(p, 'bandbreite', 22);
    const arc = num(p, 'bogenLaenge', 175);
    const fp = handleFootprintMm(p);
    if (fp.w > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M20-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(fp.w), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (fp.w - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    if (fp.h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M20-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(fp.h), panel: Math.round(ctx.rowHeightMm) },
        fix: { kind: 'growHeight', toMm: Math.ceil(ctx.panelHeightMm - ctx.rowHeightMm + fp.h) + 20 },
        dismissible: false,
      });
    }
    if (art === 'tragegriff' && arc < PRACTICE.minCarryHandleArcMm) {
      out.push({
        ruleId: 'V-M20-03',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { bogen: Math.round(arc), min: PRACTICE.minCarryHandleArcMm },
        fix: { kind: 'setParam', moduleId: id, key: 'bogenLaenge', value: PRACTICE.minCarryHandleArcMm },
        dismissible: true,
      });
    }
    if (art === 'tragegriff' && bw < 16) {
      out.push({
        ruleId: 'V-M20-04',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { breite: Math.round(bw), min: 16 },
        fix: { kind: 'setParam', moduleId: id, key: 'bandbreite', value: 20 },
        dismissible: true,
      });
    }
    return out;
  },
  draw: (_p, w, h) => [
    { t: 'rect', x: 0, y: 0, w, h, style: 'hatch' },
    { t: 'line', x1: 6, y1: h - 4, x2: 6, y2: 5, style: 'seam' },
    { t: 'line', x1: 6, y1: 5, x2: w - 6, y2: 5, style: 'seam' },
    { t: 'line', x1: w - 6, y1: 5, x2: w - 6, y2: h - 4, style: 'seam' },
  ],
  summary: (p) => `${str(p, 'griffArt', 'tragegriff') === 'aufhaenger' ? 'Aufhänger' : 'Tragegriff'} ${Math.round(num(p, 'bogenLaenge', 175))} mm`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M21 — Herausnehmbarer Einsatz / Trennblatt (beidseitig nutzbar, geschützt).
//       Verbindet Druckknopf-Lösbarkeit (Bild 2) mit Schutz-Trennwand (Bild 1/4).
// ─────────────────────────────────────────────────────────────────────────────
const M21: ModuleDef = {
  id: 'M21',
  nameKey: 'mod.M21.name',
  category: 'struktur',
  icon: 'insert',
  descriptionKey: 'mod.M21.desc',
  placement: { kind: 'row' },
  tags: ['einsatz', 'trennblatt', 'trennwand', 'herausnehmbar', 'insert', 'divider', 'schutz'],
  defaults: { breite: 150, hoehe: 130, befestigung: 'druckknopf', kernStaerke: 'mittel', passformSpielMm: 8 },
  fields: [
    { key: 'breite', labelKey: 'f.breite', kind: 'length', role: 'bounded', min: 80, max: 260, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'hoehe', labelKey: 'f.hoehe', kind: 'length', role: 'bounded', min: 80, max: 280, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    {
      key: 'befestigung',
      labelKey: 'f.befestigung',
      kind: 'enum',
      role: 'stepped',
      options: [
        { value: 'druckknopf', labelKey: 'v.bef-druckknopf' },
        { value: 'klett', labelKey: 'v.bef-klett' },
      ],
      groupKey: 'g.konstruktion',
    },
    {
      key: 'kernStaerke',
      labelKey: 'f.kernstaerke',
      kind: 'enum',
      role: 'material',
      options: [
        { value: 'leicht', labelKey: 'v.kern-leicht' },
        { value: 'mittel', labelKey: 'v.kern-mittel' },
        { value: 'fest', labelKey: 'v.kern-fest' },
      ],
      groupKey: 'g.konstruktion',
    },
    { key: 'passformSpielMm', labelKey: 'f.passformspiel', kind: 'length', role: 'bounded', min: 4, max: 20, step: 1, unitKey: 'u.mm', groupKey: 'g.konstruktion', helpKey: 'help.passformspiel' },
  ],
  bulkMm: (p) => insertBulkMm(str(p, 'kernStaerke', 'mittel')),
  width: (p) => moduleFootprintWidthMm('M21', p),
  height: (p) => moduleFootprintHeightMm('M21', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const w = num(p, 'breite', 150);
    const h = num(p, 'hoehe', 130);
    return [
      base(nz, 'einsatz-aussen', 'piece.einsatz-aussen', w + 2 * nz, h + 2 * nz, 'fabric', {
        count: 2,
        noteKey: 'note.einsatz-aussen',
      }),
      base(0, 'einsatz-kern', 'piece.einsatz-kern', w, h, 'interfacing', {
        role: 'stabilizer',
        noteKey: 'note.einsatz-kern',
      }),
      base(nz, 'einsatz-lasche', 'piece.einsatz-lasche', 28 + 2 * nz, 34 + 2 * nz, 'fabric', {
        count: 2,
        role: 'closure',
        noteKey: 'note.einsatz-lasche',
      }),
    ];
  },
  extraMaterials: (p) =>
    str(p, 'befestigung', 'druckknopf') === 'klett'
      ? [
          {
            kind: 'velcro',
            spec: 'klett-25mm',
            labelKey: 'mat.klett',
            amount: 2,
            unit: 'stk',
            certainty: 'estimated',
            basisKey: 'basis.klett',
            basisValues: { anzahl: 1, stueck: 2, je: 25 },
            // Geschätzte quadratische Klettstücke passend zur 25-mm-Bandbreite.
            totalLengthMm: 2 * 25,
          },
        ]
      : [
          {
            kind: 'snap',
            spec: 'druckknopf-15mm',
            labelKey: 'mat.druckknopf',
            amount: 2,
            unit: 'stk',
            certainty: 'exact',
            basisKey: 'basis.druckknopf',
            basisValues: { anzahl: 2 },
          },
        ],
  operations: (p, _ctx, id) => [
    { kind: 'fuse', moduleId: id, dependsOn: [], titleKey: 'op.fuse-insert', values: { breite: Math.round(num(p, 'breite', 150)) } },
    { kind: 'stitch', moduleId: id, dependsOn: [], titleKey: 'op.stitch-insert', values: { hoehe: Math.round(num(p, 'hoehe', 130)) } },
    { kind: 'turn', moduleId: id, dependsOn: [], titleKey: 'op.turn-insert', values: {} },
    ...(str(p, 'befestigung', 'druckknopf') === 'klett'
      ? [{ kind: 'insert-strap' as const, moduleId: id, dependsOn: [], titleKey: 'op.attach-insert-velcro', values: { anzahl: 2 } }]
      : [{ kind: 'attach-snap' as const, moduleId: id, dependsOn: [], titleKey: 'op.attach-snap', values: { anzahl: 2 } }]),
  ],
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const w = num(p, 'breite', 150);
    const h = num(p, 'hoehe', 130);
    const spiel = num(p, 'passformSpielMm', 8);
    if (w > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M21-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (w - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M21-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: heightFix(ctx, id, 'hoehe', h, 80),
        dismissible: false,
      });
    }
    // #90: Bei 90°/270° prüfen die Grenzen die im Layout wirksame Ausdehnung.
    // `checkContext` hat die Achsen bereits getauscht: der Parameter `breite`
    // liegt dann entlang der Panelhöhe, `hoehe` entlang der Panelbreite.
    const rot = ctx.rotated === true;
    const maxW = Math.floor((rot ? ctx.panelHeightMm : ctx.panelWidthMm) - 2 * spiel);
    if (w > maxW) {
      out.push({
        ruleId: 'V-M21-03',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), max: Math.max(0, maxW), spiel: Math.round(spiel) },
        fix: maxW >= 80
          ? { kind: 'setParam', moduleId: id, key: 'breite', value: maxW }
          : rot
            ? { kind: 'growHeight', toMm: Math.ceil(w + 2 * spiel) }
            : { kind: 'widenBase', toMm: Math.ceil(w + 2 * spiel) },
        dismissible: false,
      });
    }
    const maxH = Math.floor((rot ? ctx.panelWidthMm : ctx.panelHeightMm) - 2 * spiel);
    if (h > maxH) {
      out.push({
        ruleId: 'V-M21-04',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), max: Math.max(0, maxH), spiel: Math.round(spiel) },
        fix: maxH >= 80
          ? { kind: 'setParam', moduleId: id, key: 'hoehe', value: maxH }
          : { kind: 'growHeight', toMm: Math.ceil(h + 2 * spiel) },
        dismissible: false,
      });
    }
    if (spiel < PRACTICE.minInsertClearanceMm) {
      out.push({
        ruleId: 'V-M21-05',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { spiel: Math.round(spiel), min: PRACTICE.minInsertClearanceMm },
        fix: { kind: 'setParam', moduleId: id, key: 'passformSpielMm', value: 8 },
        dismissible: true,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const prims: Prim[] = [
      { t: 'rect', x: 0, y: 0, w, h, style: 'shadow' },
      { t: 'rect', x: 6, y: 6, w: Math.max(8, w - 12), h: Math.max(8, h - 12), style: 'padding' },
      { t: 'line', x1: 6, y1: 6, x2: 6, y2: h - 6, style: 'fold' },
    ];
    if (str(p, 'befestigung', 'druckknopf') === 'druckknopf') {
      prims.push({ t: 'circle', cx: 12, cy: Math.min(20, h * 0.25), r: 4, style: 'snap' });
      prims.push({ t: 'circle', cx: 12, cy: Math.max(h - 20, h * 0.75), r: 4, style: 'snap' });
    }
    prims.push({ t: 'text', x: w / 2, y: h / 2, text: 'Trennblatt', anchor: 'middle' });
    return prims;
  },
  summary: (p) => `Einsatz ${Math.round(num(p, 'breite', 150))} × ${Math.round(num(p, 'hoehe', 130))} mm`,
};


// ─────────────────────────────────────────────────────────────────────────────
// M22 — Druckknopf-Verschluss (Außenlasche oder Klappen-Druckknopf, KAM/Jersey).
//       Wird in der Außenkantennaht gefasst oder auf der Überschlagklappe gesetzt.
// ─────────────────────────────────────────────────────────────────────────────
const M22: ModuleDef = {
  id: 'M22',
  nameKey: 'mod.M22.name',
  category: 'verschluss',
  icon: 'snap',
  descriptionKey: 'mod.M22.desc',
  placement: { kind: 'edge', edge: 'right' },
  exterior: true,
  closureRole: 'snap',
  tags: ['druckknopf', 'snap', 'kam', 'jersey', 'verschluss', 'closure', 'lasche'],
  defaults: { kappenDurchmesser: 12, anzahl: 1, laschenLaenge: 72, laschenBreite: 26 },
  fields: [
    { key: 'anzahl', labelKey: 'f.anzahl', kind: 'count', role: 'capacity', min: 1, max: 2, step: 1, groupKey: 'g.masse' },
    { key: 'kappenDurchmesser', labelKey: 'f.druckknopf-dia', kind: 'length', role: 'material', min: 9, max: 18, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'laschenLaenge', labelKey: 'f.laschen-laenge', kind: 'length', role: 'dependent', min: 35, max: 180, step: 5, unitKey: 'u.mm', groupKey: 'g.konstruktion' },
    { key: 'laschenBreite', labelKey: 'f.laschen-breite', kind: 'length', role: 'bounded', min: 16, max: 55, step: 1, unitKey: 'u.mm', groupKey: 'g.konstruktion' },
  ],
  bulkMm: () => 3,
  width: (p) => moduleFootprintWidthMm('M22', p),
  height: (p) => moduleFootprintHeightMm('M22', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const lw = num(p, 'laschenBreite', 26);
    const ll = num(p, 'laschenLaenge', 72);
    const count = Math.max(1, Math.round(num(p, 'anzahl', 1)));
    return [
      base(nz, 'druckknopf-lasche', 'piece.druckknopf-lasche', 2 * lw + 2 * nz, ll + 2 * nz, 'fabric', {
        count,
        foldEdge: 'left',
        role: 'closure',
        noteKey: 'note.druckknopf-lasche',
      }),
      base(0, 'druckknopf-einlage', 'piece.druckknopf-einlage', lw, ll, 'interfacing', {
        count,
        role: 'stabilizer',
        noteKey: 'note.einlage',
      }),
    ];
  },
  extraMaterials: (p) => {
    const count = Math.max(1, Math.round(num(p, 'anzahl', 1)));
    const dia = Math.round(num(p, 'kappenDurchmesser', 12));
    return [
      {
        kind: 'snap',
        spec: `druckknopf-${dia}mm`,
        labelKey: 'mat.druckknopf',
        amount: count,
        unit: 'stk',
        certainty: 'exact',
        basisKey: 'basis.druckknopf',
        basisValues: { anzahl: count },
      },
    ];
  },
  operations: (p, _ctx, id) => {
    const count = Math.max(1, Math.round(num(p, 'anzahl', 1)));
    return [
      { kind: 'fuse', moduleId: id, dependsOn: [], titleKey: 'op.fuse-closure-tab', values: { anzahl: count } },
      { kind: 'insert-strap', moduleId: id, dependsOn: [], titleKey: 'op.attach-snap-tab', values: { anzahl: count } },
      { kind: 'attach-snap', moduleId: id, dependsOn: [], titleKey: 'op.attach-snap', values: { anzahl: count } },
    ];
  },
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const dia = num(p, 'kappenDurchmesser', 12);
    const lw = num(p, 'laschenBreite', 26);
    const ll = num(p, 'laschenLaenge', 72);
    const minW = Math.ceil(dia + 2 * PRACTICE.snapEdgeMarginMm + 6);
    const spine = ctx.spineWidthMm ?? 0;
    const minReach = spine + dia + PRACTICE.buttonTabMarginMm;
    if (lw < minW) {
      out.push({
        ruleId: 'V-M22-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { lasche: Math.round(lw), kappe: Math.round(dia), min: minW },
        fix: { kind: 'setParam', moduleId: id, key: 'laschenBreite', value: minW },
        dismissible: false,
      });
    }
    if (spine > 0 && ll < minReach) {
      out.push({
        ruleId: 'V-M22-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { laenge: Math.round(ll), benoetigt: Math.round(minReach), bund: Math.round(spine) },
        fix: { kind: 'setParam', moduleId: id, key: 'laschenLaenge', value: Math.min(180, Math.round(minReach)) },
        dismissible: false,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const r = Math.max(3, Math.min(8, num(p, 'kappenDurchmesser', 12) / 2));
    return [
      { t: 'rect', x: 0, y: 0, w, h, style: 'hatch' },
      { t: 'circle', cx: w - Math.min(w * 0.35, r + 5), cy: h / 2, r, style: 'snap' },
      { t: 'line', x1: PRACTICE.closureAnchorSeamMm, y1: 2, x2: PRACTICE.closureAnchorSeamMm, y2: h - 2, style: 'fold' },
    ];
  },
  summary: (p) => `${Math.round(num(p, 'anzahl', 1))}× Druckknopf Ø ${Math.round(num(p, 'kappenDurchmesser', 12))} mm`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M23 — Magnetverschluss (verdeckt eingenähter Magnetknopf mit Gegenblech + Vlies).
// ─────────────────────────────────────────────────────────────────────────────
const M23: ModuleDef = {
  id: 'M23',
  nameKey: 'mod.M23.name',
  category: 'verschluss',
  icon: 'magnet',
  descriptionKey: 'mod.M23.desc',
  placement: { kind: 'edge', edge: 'right' },
  exterior: true,
  closureRole: 'magnet',
  tags: ['magnet', 'magnetknopf', 'magnetverschluss', 'verdeckt', 'verschluss', 'closure'],
  defaults: { magnetDurchmesser: 14, bauart: 'verdeckt', laschenLaenge: 74, laschenBreite: 30 },
  fields: [
    {
      key: 'bauart',
      labelKey: 'f.bauart',
      kind: 'enum',
      role: 'stepped',
      options: [
        { value: 'verdeckt', labelKey: 'v.magnet-verdeckt' },
        { value: 'nietkappe', labelKey: 'v.magnet-niet' },
      ],
      groupKey: 'g.konstruktion',
    },
    { key: 'magnetDurchmesser', labelKey: 'f.magnet-dia', kind: 'length', role: 'material', min: 12, max: 20, step: 2, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'laschenLaenge', labelKey: 'f.laschen-laenge', kind: 'length', role: 'dependent', min: 40, max: 180, step: 5, unitKey: 'u.mm', groupKey: 'g.konstruktion' },
    { key: 'laschenBreite', labelKey: 'f.laschen-breite', kind: 'length', role: 'bounded', min: 22, max: 56, step: 1, unitKey: 'u.mm', groupKey: 'g.konstruktion' },
  ],
  bulkMm: () => 4,
  width: (p) => moduleFootprintWidthMm('M23', p),
  height: (p) => moduleFootprintHeightMm('M23', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const lw = num(p, 'laschenBreite', 30);
    const ll = num(p, 'laschenLaenge', 74);
    const padSize = Math.max(28, Math.round(num(p, 'magnetDurchmesser', 14) + 16));
    return [
      base(nz, 'magnet-lasche', 'piece.magnet-lasche', 2 * lw + 2 * nz, ll + 2 * nz, 'fabric', {
        foldEdge: 'left',
        role: 'closure',
        noteKey: 'note.magnet-lasche',
      }),
      base(0, 'magnet-unterlage', 'piece.magnet-unterlage', padSize, padSize, 'interfacing', {
        count: 2,
        role: 'stabilizer',
        noteKey: 'note.magnet-unterlage',
      }),
    ];
  },
  extraMaterials: (p) => {
    const dia = Math.round(num(p, 'magnetDurchmesser', 14));
    return [
      {
        kind: 'magnet',
        spec: `magnet-${dia}mm`,
        labelKey: 'mat.magnet',
        amount: 1,
        unit: 'stk',
        certainty: 'exact',
        basisKey: 'basis.magnet',
        basisValues: { durchmesser: dia },
      },
    ];
  },
  operations: (p, _ctx, id) => {
    const dia = Math.round(num(p, 'magnetDurchmesser', 14));
    return [
      { kind: 'fuse', moduleId: id, dependsOn: [], titleKey: 'op.fuse-magnet-pads', values: { durchmesser: dia } },
      { kind: 'insert-strap', moduleId: id, dependsOn: [], titleKey: 'op.attach-magnet-tab', values: { durchmesser: dia } },
      { kind: 'attach-snap', moduleId: id, dependsOn: [], titleKey: 'op.mount-magnet', values: { durchmesser: dia } },
    ];
  },
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const dia = num(p, 'magnetDurchmesser', 14);
    const lw = num(p, 'laschenBreite', 30);
    const ll = num(p, 'laschenLaenge', 74);
    const minW = Math.ceil(dia + 12);
    const spine = ctx.spineWidthMm ?? 0;
    const minReach = spine + dia + 14;
    if (lw < minW) {
      out.push({
        ruleId: 'V-M23-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { lasche: Math.round(lw), magnet: Math.round(dia), min: minW },
        fix: { kind: 'setParam', moduleId: id, key: 'laschenBreite', value: minW },
        dismissible: false,
      });
    }
    if (spine > 0 && ll < minReach) {
      out.push({
        ruleId: 'V-M23-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { laenge: Math.round(ll), benoetigt: Math.round(minReach), bund: Math.round(spine) },
        fix: { kind: 'setParam', moduleId: id, key: 'laschenLaenge', value: Math.min(180, Math.round(minReach)) },
        dismissible: false,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const r = Math.max(4, Math.min(9, num(p, 'magnetDurchmesser', 14) / 2));
    return [
      { t: 'rect', x: 0, y: 0, w, h, style: 'hatch' },
      { t: 'circle', cx: w - Math.min(w * 0.35, r + 5), cy: h / 2, r, style: 'ring' },
      { t: 'circle', cx: w - Math.min(w * 0.35, r + 5), cy: h / 2, r: Math.max(2, r * 0.45), style: 'snap' },
    ];
  },
  summary: (p) => `Magnet Ø ${Math.round(num(p, 'magnetDurchmesser', 14))} mm`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M24 — Steckverschluss / Steckschloss (Gurtbandlasche + Steckschnalle / Mappe-Schloss).
// ─────────────────────────────────────────────────────────────────────────────
const M24: ModuleDef = {
  id: 'M24',
  nameKey: 'mod.M24.name',
  category: 'verschluss',
  icon: 'strap',
  descriptionKey: 'mod.M24.desc',
  placement: { kind: 'edge', edge: 'right' },
  exterior: true,
  closureRole: 'toggle',
  tags: ['steckverschluss', 'steckschnalle', 'klickverschluss', 'steckschloss', 'verschluss', 'closure'],
  defaults: { bandbreite: 20, laschenLaenge: 85, materialArt: 'metall' },
  fields: [
    {
      key: 'materialArt',
      labelKey: 'f.beschlag-material',
      kind: 'enum',
      role: 'material',
      options: [
        { value: 'metall', labelKey: 'v.beschlag-metall' },
        { value: 'acetal', labelKey: 'v.beschlag-acetal' },
      ],
      groupKey: 'g.konstruktion',
    },
    { key: 'bandbreite', labelKey: 'f.bandbreite', kind: 'length', role: 'material', min: 15, max: 32, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'laschenLaenge', labelKey: 'f.laschen-laenge', kind: 'length', role: 'dependent', min: 45, max: 200, step: 5, unitKey: 'u.mm', groupKey: 'g.konstruktion' },
  ],
  bulkMm: () => 5,
  width: (p) => moduleFootprintWidthMm('M24', p),
  height: (p) => moduleFootprintHeightMm('M24', p),
  pieces: (p) => {
    const bw = Math.round(num(p, 'bandbreite', 20));
    const ll = Math.round(num(p, 'laschenLaenge', 85));
    return [
      {
        ...lengthPiece('steck-band', 'piece.steck-band', ll + 45, 'webbing', 'exact', 'note.steck-band'),
        role: 'closure',
      },
      {
        ...lengthPiece('steck-gegenhalter', 'piece.steck-gegenhalter', Math.max(45, bw * 2 + 20), 'webbing', 'exact', 'note.steck-gegenhalter'),
        role: 'closure',
      },
    ];
  },
  extraMaterials: (p): readonly import('./types').ExtraMaterial[] => {
    const bw = Math.round(num(p, 'bandbreite', 20));
    const ll = Math.round(num(p, 'laschenLaenge', 85));
    const totalWebbing = ll + 45 + Math.max(45, bw * 2 + 20);
    return [
      {
        kind: 'buckle',
        spec: `steckverschluss-${bw}mm-${str(p, 'materialArt', 'metall')}`,
        labelKey: 'mat.steckverschluss',
        amount: 1,
        unit: 'stk',
        certainty: 'exact',
        basisKey: 'basis.steckverschluss',
        basisValues: { breite: bw },
      },
      {
        kind: 'webbing',
        spec: `gurtband-${bw}mm`,
        labelKey: 'mat.gurtband',
        amount: totalWebbing,
        unit: 'mm',
        certainty: 'exact',
        // Nachrechenbare Formel (#54): Laschenband (ll + 45) + Gegenhalter.
        basisKey: 'basis.steckband',
        basisValues: { ll, gegenhalter: Math.max(45, bw * 2 + 20), breite: bw },
      },
    ];
  },
  operations: (p, _ctx, id) => {
    const bw = Math.round(num(p, 'bandbreite', 20));
    return [
      { kind: 'press', moduleId: id, dependsOn: [], titleKey: 'op.prep-toggle-webbing', values: { breite: bw } },
      { kind: 'insert-strap', moduleId: id, dependsOn: [], titleKey: 'op.attach-toggle-closure', values: { breite: bw } },
    ];
  },
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const bw = num(p, 'bandbreite', 20);
    const ll = num(p, 'laschenLaenge', 85);
    const spine = ctx.spineWidthMm ?? 0;
    const minReach = spine + 34;
    if (spine > 0 && ll < minReach) {
      out.push({
        ruleId: 'V-M24-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { laenge: Math.round(ll), benoetigt: Math.round(minReach), bund: Math.round(spine) },
        fix: { kind: 'setParam', moduleId: id, key: 'laschenLaenge', value: Math.min(200, Math.round(minReach)) },
        dismissible: false,
      });
    }
    if (bw < 15) {
      out.push({
        ruleId: 'V-M24-02',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { breite: Math.round(bw), min: 15 },
        fix: { kind: 'setParam', moduleId: id, key: 'bandbreite', value: 20 },
        dismissible: true,
      });
    }
    return out;
  },
  draw: (_p, w, h) => [
    { t: 'rect', x: 0, y: 0, w, h, style: 'hatch' },
    { t: 'rect', x: Math.max(4, w - 16), y: h * 0.28, w: Math.min(12, w * 0.45), h: h * 0.44, style: 'pocket' },
    { t: 'line', x1: 4, y1: h / 2, x2: Math.max(6, w - 16), y2: h / 2, style: 'seam' },
  ],
  summary: (p) => `Steckverschluss ${Math.round(num(p, 'bandbreite', 20))} mm`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M25 — Schnallen-/Riemenverschluss (verstellbarer Riemen mit Dornschnalle / D-Ring).
// ─────────────────────────────────────────────────────────────────────────────
const M25: ModuleDef = {
  id: 'M25',
  nameKey: 'mod.M25.name',
  category: 'verschluss',
  icon: 'strap',
  descriptionKey: 'mod.M25.desc',
  placement: { kind: 'edge', edge: 'right' },
  exterior: true,
  closureRole: 'buckle',
  tags: ['schnalle', 'riemen', 'dornschnalle', 'd-ring', 'leiterschnalle', 'verschluss', 'closure'],
  defaults: { riemenBreite: 20, riemenLaenge: 120, schnallenArt: 'dornschnalle', verstellweg: 35 },
  fields: [
    {
      key: 'schnallenArt',
      labelKey: 'f.schnallen-art',
      kind: 'enum',
      role: 'stepped',
      options: [
        { value: 'dornschnalle', labelKey: 'v.schnalle-dorn' },
        { value: 'd-ring', labelKey: 'v.schnalle-dring' },
      ],
      groupKey: 'g.konstruktion',
    },
    { key: 'riemenBreite', labelKey: 'f.bandbreite', kind: 'length', role: 'material', min: 14, max: 32, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'riemenLaenge', labelKey: 'f.riemen-laenge', kind: 'length', role: 'dependent', min: 70, max: 320, step: 5, unitKey: 'u.mm', groupKey: 'g.konstruktion' },
    { key: 'verstellweg', labelKey: 'f.verstellweg', kind: 'length', role: 'bounded', min: 15, max: 90, step: 5, unitKey: 'u.mm', groupKey: 'g.konstruktion' },
  ],
  bulkMm: () => 5,
  width: (p) => moduleFootprintWidthMm('M25', p),
  height: (p) => moduleFootprintHeightMm('M25', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const bw = num(p, 'riemenBreite', 20);
    const rl = num(p, 'riemenLaenge', 120);
    return [
      base(nz, 'schnallen-riemen', 'piece.schnallen-riemen', 2 * bw + 2 * nz, rl + 2 * nz, 'fabric', {
        foldEdge: 'left',
        role: 'closure',
        noteKey: 'note.schnallen-riemen',
      }),
      base(nz, 'schnallen-schlaufe', 'piece.schnallen-schlaufe', 2 * bw + 2 * nz, 56 + 2 * nz, 'fabric', {
        foldEdge: 'left',
        role: 'closure',
        noteKey: 'note.schnallen-schlaufe',
      }),
    ];
  },
  extraMaterials: (p) => {
    const bw = Math.round(num(p, 'riemenBreite', 20));
    const art = str(p, 'schnallenArt', 'dornschnalle');
    return [
      {
        kind: 'buckle',
        spec: `${art}-${bw}mm`,
        labelKey: 'mat.schnalle',
        amount: art === 'd-ring' ? 2 : 1,
        unit: 'stk',
        certainty: 'exact',
        basisKey: 'basis.schnalle',
        basisValues: { anzahl: art === 'd-ring' ? 2 : 1, breite: bw },
      },
    ];
  },
  operations: (p, _ctx, id) => {
    const bw = Math.round(num(p, 'riemenBreite', 20));
    return [
      { kind: 'press', moduleId: id, dependsOn: [], titleKey: 'op.make-buckle-strap', values: { breite: bw } },
      { kind: 'insert-strap', moduleId: id, dependsOn: [], titleKey: 'op.attach-buckle-strap', values: { breite: bw } },
    ];
  },
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const rl = num(p, 'riemenLaenge', 120);
    const adj = num(p, 'verstellweg', 35);
    const spine = ctx.spineWidthMm ?? 0;
    const minReach = spine + adj + 35;
    if (rl < minReach) {
      out.push({
        ruleId: 'V-M25-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { laenge: Math.round(rl), benoetigt: Math.round(minReach), bund: Math.round(spine) },
        fix: { kind: 'setParam', moduleId: id, key: 'riemenLaenge', value: Math.min(320, Math.round(minReach)) },
        dismissible: false,
      });
    }
    return out;
  },
  draw: (_p, w, h) => [
    { t: 'rect', x: 0, y: 0, w, h, style: 'hatch' },
    { t: 'rect', x: Math.max(3, w * 0.45), y: h * 0.25, w: Math.min(12, w * 0.4), h: h * 0.5, style: 'pocket' },
    { t: 'circle', cx: w * 0.25, cy: h / 2, r: 2, style: 'hole' },
  ],
  summary: (p) => `Riemen ${Math.round(num(p, 'riemenBreite', 20))} × ${Math.round(num(p, 'riemenLaenge', 120))} mm`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M26 — Reißverschluss-Zuglasche / Endlasche (Greiflasche an den RV-Enden außen).
//       Passt genau an die RV-Anker aller Reißverschluss-Grundformen.
// ─────────────────────────────────────────────────────────────────────────────
const M26: ModuleDef = {
  id: 'M26',
  nameKey: 'mod.M26.name',
  category: 'verschluss',
  icon: 'zip',
  descriptionKey: 'mod.M26.desc',
  placement: { kind: 'edge', edge: 'top' },
  exterior: true,
  closureRole: 'zip-pull',
  derivedWidth: true,
  derivedHeight: true,
  tags: ['zuglasche', 'endlasche', 'reissverschluss', 'griffhilfe', 'lasche', 'rv', 'verschluss'],
  defaults: { anzahl: 2, breite: 18, laenge: 32 },
  fields: [
    { key: 'anzahl', labelKey: 'f.anzahl', kind: 'count', role: 'capacity', min: 1, max: 2, step: 1, groupKey: 'g.masse' },
    { key: 'breite', labelKey: 'f.bandbreite', kind: 'length', role: 'bounded', min: 12, max: 30, step: 1, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'laenge', labelKey: 'f.laschen-laenge', kind: 'length', role: 'bounded', min: 20, max: 65, step: 2, unitKey: 'u.mm', groupKey: 'g.masse' },
  ],
  bulkMm: () => 2,
  width: (p) => moduleFootprintWidthMm('M26', p),
  height: (p) => moduleFootprintHeightMm('M26', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const bw = num(p, 'breite', 18);
    const ll = num(p, 'laenge', 32);
    const count = Math.max(1, Math.round(num(p, 'anzahl', 2)));
    return [
      base(nz, 'rv-zuglasche', 'piece.rv-zuglasche', 2 * bw + 2 * nz, 2 * ll + 2 * nz, 'fabric', {
        count,
        foldEdge: 'top',
        role: 'closure',
        noteKey: 'note.rv-zuglasche',
      }),
    ];
  },
  operations: (p, _ctx, id) => {
    const count = Math.max(1, Math.round(num(p, 'anzahl', 2)));
    return [
      { kind: 'press', moduleId: id, dependsOn: [], titleKey: 'op.make-zip-pull', values: { anzahl: count } },
      { kind: 'insert-strap', moduleId: id, dependsOn: [], titleKey: 'op.attach-zip-pull', values: { anzahl: count } },
    ];
  },
  validate: (p, _ctx, id) => {
    const out: Finding[] = [];
    const bw = num(p, 'breite', 18);
    const ll = num(p, 'laenge', 32);
    if (ll < 20) {
      out.push({
        ruleId: 'V-M26-01',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { laenge: Math.round(ll), min: 20 },
        fix: { kind: 'setParam', moduleId: id, key: 'laenge', value: 28 },
        dismissible: true,
      });
    }
    if (bw < 12) {
      out.push({
        ruleId: 'V-M26-02',
        severity: 'warn',
        subject: { kind: 'module', id },
        values: { breite: Math.round(bw), min: 12 },
        fix: { kind: 'setParam', moduleId: id, key: 'breite', value: 18 },
        dismissible: true,
      });
    }
    return out;
  },
  draw: (_p, w, h) => [
    { t: 'rect', x: 0, y: 0, w, h, style: 'hatch' },
    { t: 'line', x1: 3, y1: h / 2, x2: w - 3, y2: h / 2, style: 'fold' },
  ],
  summary: (p) => `${Math.round(num(p, 'anzahl', 2))}× RV-Zuglasche ${Math.round(num(p, 'laenge', 32))} mm`,
};

// ─────────────────────────────────────────────────────────────────────────────
// M27 — Außentasche (aufgesetztes Außen-Steck- oder RV-Fach auf dem Außenstoff).
//       Konstruktiv vor dem Verstürzen auf `panel-aussen` aufgesteppt.
// ─────────────────────────────────────────────────────────────────────────────
const M27: ModuleDef = {
  id: 'M27',
  nameKey: 'mod.M27.name',
  category: 'taschen',
  icon: 'pocket',
  descriptionKey: 'mod.M27.desc',
  placement: { kind: 'row' },
  tags: ['aussentasche', 'aussenfach', 'vordertasche', 'reissverschluss', 'steckfach', 'exterior'],
  defaults: { breite: 140, hoehe: 90, verschlussArt: 'steck', gefuettert: true },
  fields: [
    {
      key: 'verschlussArt',
      labelKey: 'f.verschluss-art',
      kind: 'enum',
      role: 'stepped',
      options: [
        { value: 'steck', labelKey: 'v.aussen-steck' },
        { value: 'rv', labelKey: 'v.aussen-rv' },
      ],
      groupKey: 'g.konstruktion',
    },
    { key: 'breite', labelKey: 'f.breite', kind: 'length', role: 'free', min: 70, max: 320, step: 5, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'hoehe', labelKey: 'f.hoehe', kind: 'length', role: 'free', min: 50, max: 240, step: 5, unitKey: 'u.mm', groupKey: 'g.masse' },
    { key: 'gefuettert', labelKey: 'f.gefuettert', kind: 'bool', role: 'material', groupKey: 'g.konstruktion' },
  ],
  bulkMm: (p) => (str(p, 'verschlussArt', 'steck') === 'rv' ? 5 : 3),
  width: (p) => moduleFootprintWidthMm('M27', p),
  height: (p) => moduleFootprintHeightMm('M27', p),
  pieces: (p, ctx) => {
    const nz = ctx.seamAllowanceMm;
    const w = num(p, 'breite', 140);
    const h = num(p, 'hoehe', 90);
    const out: PieceSpec[] = [
      base(nz, 'aussentasche', 'piece.aussentasche', w + 2 * nz, h + 2 * nz, 'fabric', {
        noteKey: 'note.aussentasche',
      }),
    ];
    if (bool(p, 'gefuettert', true)) {
      out.push(base(nz, 'aussentasche-futter', 'piece.aussentasche-futter', w + 2 * nz, h + 2 * nz, 'lining', {
        role: 'lining',
        noteKey: 'note.aussentasche-futter',
      }));
    }
    return out;
  },
  extraMaterials: (p) => {
    if (str(p, 'verschlussArt', 'steck') !== 'rv') return [];
    const w = Math.round(num(p, 'breite', 140));
    return [
      {
        kind: 'zipper',
        spec: 'rv-spiral-3mm',
        labelKey: 'mat.rv',
        amount: w + 2 * PRACTICE.zipEndTabMm,
        unit: 'mm',
        certainty: 'exact',
        basisKey: 'basis.rv',
        basisValues: { oeffnung: w, zugabe: 2 * PRACTICE.zipEndTabMm },
      },
    ];
  },
  operations: (p, _ctx, id) => {
    const w = Math.round(num(p, 'breite', 140));
    const rv = str(p, 'verschlussArt', 'steck') === 'rv';
    return [
      ...(rv ? [{ kind: 'install-zip' as const, moduleId: id, dependsOn: [], titleKey: 'op.zip-outer-pocket', values: { breite: w } }] : []),
      { kind: 'stitch', moduleId: id, dependsOn: [], titleKey: 'op.stitch-outer-pocket', values: { breite: w } },
    ];
  },
  validate: (p, ctx, id) => {
    const out: Finding[] = [];
    const w = num(p, 'breite', 140);
    const h = num(p, 'hoehe', 90);
    const rv = str(p, 'verschlussArt', 'steck') === 'rv';
    if (rv && w < PRACTICE.minZipMm) {
      out.push({
        ruleId: 'V-M27-01',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), min: PRACTICE.minZipMm },
        fix: { kind: 'setParam', moduleId: id, key: 'breite', value: PRACTICE.minZipMm },
        dismissible: false,
      });
    }
    if (w > ctx.channelFreeMm) {
      out.push({
        ruleId: 'V-M27-02',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { breite: Math.round(w), frei: Math.round(ctx.channelFreeMm) },
        fix: { kind: 'widenBase', toMm: ctx.panelWidthMm + (w - ctx.channelFreeMm) },
        dismissible: false,
      });
    }
    if (h > ctx.rowHeightMm) {
      out.push({
        ruleId: 'V-M27-03',
        severity: 'error',
        subject: { kind: 'module', id },
        values: { hoehe: Math.round(h), panel: Math.round(ctx.rowHeightMm) },
        fix: heightFix(ctx, id, 'hoehe', h, 50),
        dismissible: false,
      });
    }
    return out;
  },
  draw: (p, w, h) => {
    const rv = str(p, 'verschlussArt', 'steck') === 'rv';
    const prims: Prim[] = [
      { t: 'rect', x: 0, y: 0, w, h, style: 'pocket' },
      { t: 'line', x1: 4, y1: rv ? 10 : 8, x2: w - 4, y2: rv ? 10 : 8, style: rv ? 'zip' : 'seam' },
      { t: 'text', x: w / 2, y: h / 2 + 4, text: 'Außen', anchor: 'middle' },
    ];
    return prims;
  },
  summary: (p) => `Außentasche ${Math.round(num(p, 'breite', 140))} × ${Math.round(num(p, 'hoehe', 90))} mm`,
};

export const MODULES: readonly ModuleDef[] = [
  M01, M02, M03, M04, M05, M06, M07, M08, M09, M10, M11, M12, M13, M14, M15, M16,
  M17, M18, M19, M20, M21, M22, M23, M24, M25, M26, M27,
];

const registry = new Map<ModuleTypeId, ModuleDef>(MODULES.map((m) => [m.id, m]));

export function moduleDef(id: ModuleTypeId): ModuleDef {
  const def = registry.get(id);
  if (!def) throw new Error(`Unbekannter Modultyp: ${id}`);
  return def;
}

/**
 * Feld-Schlüssel für den Breiten-Griff. Nicht jeder Modultyp heißt sein Maß
 * „breite“ (M07: bandbreite, M08: laschenBreite, M16: breite) — deshalb Muster
 * statt exakter Gleichheit. Exakter Treffer gewinnt (M04 hat zusätzlich
 * bandbreite/gegenstandBreite, die NICHT die Modulbreite sind).
 */
export function widthFieldKey(def: ModuleDef): string | undefined {
  return def.fields.find((f) => f.key === 'breite')?.key ?? def.fields.find((f) => /breite$/i.test(f.key))?.key;
}

/**
 * Feld-Schlüssel für den Höhen-Griff — analog: „hoehe“, „laenge“ oder ein
 * Suffix-Match (M08: laschenLaenge).
 */
export function heightFieldKey(def: ModuleDef): string | undefined {
  return (
    def.fields.find((f) => f.key === 'hoehe')?.key ??
    def.fields.find((f) => f.key === 'laenge')?.key ??
    def.fields.find((f) => /hoehe$|laenge$/i.test(f.key))?.key
  );
}

export function moduleOrDefaults(id: ModuleTypeId): Params {
  return { ...moduleDef(id).defaults };
}

/**
 * Neutraler Kontext für die Anzeige abgeleiteter Maße.
 * `width()`/`height()` der abgeleiteten Module (M06, M09) hängen ausschließlich
 * von ihren Parametern ab; der Kontext existiert nur, damit die Signatur
 * einheitlich bleibt. Die UI darf deshalb keine eigene Maßechnung führen.
 */
const DISPLAY_CONTEXT: LayoutContext = {
  channelFreeMm: mm(0),
  panelWidthMm: mm(0),
  panelHeightMm: mm(0),
  rowHeightMm: mm(0),
  seamAllowanceMm: mm(0),
  fabricWidthMm: mm(0),
};

export function derivedDimension(def: ModuleDef, p: Params, key: 'breite' | 'hoehe'): number {
  return key === 'breite' ? def.width(p, DISPLAY_CONTEXT) : def.height(p, DISPLAY_CONTEXT);
}

export type { Mm, ParamValue };
export { clamp };
