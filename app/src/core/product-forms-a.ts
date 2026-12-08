/**
 * Produktformen — die eigentliche Vorlagenbibliothek von Sew.
 *
 * Anders als die zwölf generischen *Grundformen* (`forms.ts`, z. B. „Buch“
 * oder „Rundes Etui“) beschreibt jede Form hier **ein konkretes Produkt**:
 * eine Reise-Kulturbeutel-Konstruktion mit Aufhängung, eine Schmuckrolle mit
 * definierten Zonen, ein Taschen-Einsatz mit Flaschenhaltern usw.
 *
 * Jede Produktform ist weiterhin ein `BaseFormDef` — sie benutzt exakt
 * denselben Konstruktionspfad wie die Grundformen (design → pieces → materials
 * → operations → validate → anchors). Das ist Absicht: Zuschnitt, Nesting,
 * PDF, Export und Prüfungen dürfen keinen zweiten Geometrieweg bekommen.
 *
 * Reine Funktionen, kein React, kein DOM, keine Zeit, kein Zufall.
 *
 * Quelle der Anforderungen und Maße: docs/product/template-library-redesign.md
 */
import { mm } from './geometry';
import { PRACTICE } from './practice';
import type {
  BaseFormId,
  ClosureRole,
  ExtraMaterial,
  Finding,
  LocalizedKey,
  OpSpec,
  PieceSpec,
  Pt,
} from './types';
import type { BaseFormDef, DesignView, FormContext, FormPiece, OptionSpec } from './form-types';
import {
  cutPoly,
  cutRect,
  dedupe,
  arc,
  elasticMaterial,
  foreSet,
  optBool,
  optNum,
  optStr,
  rangeFinding,
  webbingMaterial,
  zipMaterial,
} from './form-parts';

// ─── gemeinsame Kleinteile ──────────────────────────────────────────────────

const dim = (
  key: 'widthMm' | 'heightMm' | 'spineWidthMm' | 'depthMm' | 'cornerRadiusMm',
  labelKey: LocalizedKey,
  min: number,
  max: number,
  step = 1,
  extra: Partial<{ derived: boolean; helpKey: LocalizedKey }> = {},
) => ({ key, labelKey, min, max, step, ...extra });

const KONTRAST: OptionSpec = {
  key: 'kontrast',
  labelKey: 'form.opt.kontrast',
  kind: 'bool',
  default: false,
  helpKey: 'form.opt.kontrast.help',
};

/** Material der Konstruktionsteile: Kontraststoff, wenn die Option gesetzt ist. */
const accent = (ctx: FormContext) => (ctx.kontrast ? 'contrast' : 'fabric');

/**
 * Zuschnitt eines aufgeschlagenen Panels mit Mittelzone.
 *
 * Das Nähmaß ist `bookW × bookH`; die Bruchkanten im Bund sind KEINE
 * Zuschnittkante (die Nahtzugabe liegt nur außen). `spineLines` markiert sie
 * für Zuschnitt-Plan, Markierungen und PDF.
 */
const bookPanel = (
  id: LocalizedKey & string,
  nameKey: LocalizedKey,
  d: DesignView,
  nz: number,
  material: PieceSpec['material'],
  role: PieceSpec['role'],
  extra: Partial<PieceSpec> = {},
): PieceSpec =>
  cutRect(id, nameKey, d.bookW, d.bookH, nz, material, role, {
    spineLines: d.spineW > 0 ? [mm(nz + d.faceW), mm(nz + d.rightOrigin)] : [],
    ...extra,
  });

/** Ein Teil je Design-Fläche; „right“ wird ab `rightOrigin` gemappt. */
const faceMapping = (d: DesignView, nz: number, side: 'left' | 'right') => (x: number, y: number) =>
  side === 'left' ? { x: x + nz, y: y + nz } : { x: x - d.rightOrigin + nz, y: y + nz };

/** Runde Scheibe als Zuschnitt (Flaschenboden, Kabelring). */
const circlePiece = (
  id: string,
  nameKey: LocalizedKey,
  diameterMm: number,
  nz: number,
  material: PieceSpec['material'],
  role: PieceSpec['role'],
  extra: Partial<PieceSpec> = {},
): PieceSpec => {
  const r = diameterMm / 2;
  const pts: Pt[] = Array.from({ length: 16 }, (_, i) => {
    const a = (i * 2 * Math.PI) / 16;
    return { x: r + r * Math.cos(a), y: r + r * Math.sin(a) };
  });
  return cutPoly(id, nameKey, pts, nz, material, role, {
    shape: 'circle',
    radiusMm: Math.round(r + nz),
    grain: 'none',
    ...extra,
  });
};


/**
 * Ein Zuschnittteil **je Design-Fläche**.
 *
 * Die Buch-Formen führen beide Flächen auf einem gefalteten Teil; die
 * 3D-Produkte (Kulturbeutel, Lunch-Box, Boxy Pouch) nähen zwei getrennte
 * Flächen mit einem Bundstreifen dazwischen. Diese Funktion ist die
 * Zuordnung „Design-Rechteck → eigenes Teil“, damit ein Modul, das auf der
 * rechten Fläche liegt, auch im Schnitt auf dem rechten Teil landet.
 */
const twoPanelPiece = (
  id: string,
  nameKey: LocalizedKey,
  d: DesignView,
  nz: number,
  material: PieceSpec['material'],
  role: PieceSpec['role'],
  face: 'left' | 'right',
  extra: Partial<PieceSpec> = {},
): FormPiece => ({
  spec: cutRect(id, nameKey, d.faceW, d.faceH, nz, material, role, extra),
  faces: face,
  toPiece: face === 'left' ? (x, y) => ({ x: x + nz, y: y + nz }) : (x, y) => ({ x: x - d.rightOrigin + nz, y: y + nz }),
});

// ═══════════════════════════════════════════════════════════════════════════
// 1. Reise-Kulturbeutel, hängend
// ═══════════════════════════════════════════════════════════════════════════
//
// Recherche: Aufklappbar mit durchgehendem Rückenteil, Aufhängung in der
// Obernaht, 2–3 Taschenreihen (Netz/Vinyl/voluminös), wasserabweisendes Futter.
// Quellen: sacotin.com (Pavane), patternpile.com (OpStap),
// scratchandstitch.com (Tri-Fold), andriedesigns.com (Hang About).
//
// Besonderheit gegenüber der Buchform: die **Aufhängung** ist kein Modul,
// sondern ein Grundform-Teil — sie liegt in der Obernaht und wird zusammen
// mit dem Panel gewendet. Deshalb steht sie in `pieces`, `extraMaterials` und
// `operations`, nicht in einem Snap-on-Anker.

const TOILETRY_HANG: BaseFormDef = {
  id: 'toiletry-hang',
  nameKey: 'product.toiletry.name',
  descKey: 'product.toiletry.desc',
  icon: 'handle',
  hookKind: 'product',
  builtInClosure: true,
  category: 'reise',
  featureKeys: ['product.toiletry.f1', 'product.toiletry.f2', 'product.toiletry.f3'],
  dims: [
    dim('widthMm', 'product.toiletry.dim.widthMm', 180, 320, 5, {
      helpKey: 'product.toiletry.dim.widthMm.help',
    }),
    dim('heightMm', 'product.toiletry.dim.heightMm', 160, 300, 5),
    dim('spineWidthMm', 'product.toiletry.dim.spineWidthMm', 40, 90, 2, {
      helpKey: 'product.toiletry.dim.spineWidthMm.help',
    }),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 0, 34, 2),
  ],
  options: [
    {
      key: 'aufhaengung',
      labelKey: 'product.toiletry.opt.aufhaengung',
      kind: 'enum',
      default: 'schlaufe',
      options: [
        { value: 'schlaufe', labelKey: 'product.toiletry.opt.aufhaengung.schlaufe' },
        { value: 'haken', labelKey: 'product.toiletry.opt.aufhaengung.haken' },
        { value: 'keine', labelKey: 'product.toiletry.opt.aufhaengung.keine' },
      ],
      helpKey: 'product.toiletry.opt.aufhaengung.help',
    },
    {
      key: 'futter',
      labelKey: 'product.toiletry.opt.futter',
      kind: 'enum',
      default: 'beschichtet',
      options: [
        { value: 'beschichtet', labelKey: 'product.toiletry.opt.futter.beschichtet' },
        { value: 'stoff', labelKey: 'product.toiletry.opt.futter.stoff' },
      ],
      helpKey: 'product.toiletry.opt.futter.help',
    },
    KONTRAST,
  ],
  derive: (b) => b,
  design: (b) => ({
    form: 'toiletry-hang',
    faceW: b.widthMm,
    faceH: b.heightMm,
    spineW: b.spineWidthMm,
    bookW: 2 * b.widthMm + b.spineWidthMm,
    bookH: b.heightMm,
    rightOrigin: b.widthMm + b.spineWidthMm,
    // Geschlossen steht der Beutel: Tiefe = Bund, Höhe = Fläche.
    closedW: b.widthMm,
    closedH: b.heightMm,
    closedD: b.spineWidthMm,
    faceLeftKey: 'product.toiletry.faceLeft',
    faceRightKey: 'product.toiletry.faceRight',
    spineKey: 'product.toiletry.spine',
    zipEdges: ['fore'],
    caps: [],
    silhouette: 'book',
    bulkAgainst: 'spine',
  }),
  pieces: (b, ctx) => {
    const d = TOILETRY_HANG.design(b);
    const nz = ctx.nz;
    const kontrast = b.options?.kontrast === true;
    // Der Kulturbeutel ist eine 3D-Konstruktion: zwei Flächen + umlaufender
    // Bundstreifen (wie `box-pouch`). Ein einzelnes gefaltetes Panel würde
    // beim Aufklappen eine flache Tasche ergeben, keinen Kulturbeutel.
    const S = d.spineW;
    const out: FormPiece[] = [
      twoPanelPiece('panel-aussen', 'product.toiletry.piece.body', d, nz, 'fabric', 'panel', 'left', {
        noteKey: 'note.toiletry.body',
        // RV-Kante: Oberkante der Wände, an der der Umlauf-RV sitzt.
        zipH: [mm(nz)],
      }),
      twoPanelPiece('ruecken-aussen', 'product.toiletry.piece.back', d, nz, 'fabric', 'panel', 'right', {
        noteKey: 'note.toiletry.back',
        zipH: [mm(nz)],
      }),
      {
        // Bundstreifen: läuft um drei Seiten (Boden + zwei Seitenwände) und
        // bildet das Volumen. Länge = Breite + 2 × Tiefe.
        spec: cutRect('bundstreifen', 'product.toiletry.piece.gusset', d.faceW + 2 * S, S, nz, accent(ctx), 'construction', {
          spineLines: [mm(nz + S), mm(nz + S + d.faceW)],
          noteKey: 'note.toiletry.gusset',
        }),
        faces: 'none' as const,
      },
    ];
    if (ctx.hasLining) {
      // Futter als eigenes Teil — bei „beschichtet“ als abwischbare Lage
      // (vinyl), sonst als Popeline. Beides ist ein echtes Material, kein
      // Etikett: es landet im Zuschnittplan und in der Materialliste.
      const linMat = optStr(b.options, 'futter', 'beschichtet') === 'beschichtet' ? 'vinyl' : 'lining';
      out.push(
        twoPanelPiece('panel-futter', 'product.toiletry.piece.lining', d, nz, linMat, 'lining', 'left', {
          noteKey: 'note.toiletry.lining',
        }),
        twoPanelPiece('ruecken-futter', 'product.toiletry.piece.lining', d, nz, linMat, 'lining', 'right'),
        {
          spec: cutRect('bundstreifen-futter', 'product.toiletry.piece.gussetLining', d.faceW + 2 * S, S, nz, linMat, 'lining'),
          faces: 'none' as const,
        },
      );
    }
    // Verstärkung in beiden Flächen — hält die Hängeform in Form, wenn sie
    // voll beladen am Haken hängt.
    for (const [id, key] of [
      ['ruecken-einlage', 'product.toiletry.piece.backInterfacing'],
      ['front-einlage', 'product.toiletry.piece.backInterfacing'],
    ] as const) {
      out.push({
        spec: cutRect(id, key, d.faceW - 20, d.faceH - 20, 0, 'interfacing', 'stabilizer', {
          certainty: 'estimated',
          noteKey: 'note.einlage',
        }),
        faces: 'none' as const,
        toPiece: (x: number, y: number) => ({ x: x + 10, y: y + 10 }),
      });
    }
    const auf = optStr(b.options, 'aufhaengung', 'schlaufe');
    if (auf !== 'keine') {
      const bandLen = auf === 'haken' ? PRACTICE.toiletryHookLoopMm : PRACTICE.toiletryHangLoopMm;
      // Aufhängeband: 2 Lagen, in der Obernaht gefasst, Öse innen.
      out.push({
        spec: cutRect(
          'aufhaengeband',
          'product.toiletry.piece.hanger',
          2 * PRACTICE.hangWebbingWidthMm + 2 * nz,
          bandLen + 2 * nz,
          nz,
          kontrast ? 'contrast' : 'webbing',
          'closure',
          { noteKey: 'note.toiletry.hanger' },
        ),
        faces: 'none' as const,
        toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
      });
    }
    return out;
  },
  extraMaterials: (b) => {
    const out: ExtraMaterial[] = [zipMaterial(b.widthMm, 'rv-spiral-5mm')];
    const auf = optStr(b.options, 'aufhaengung', 'schlaufe');
    if (auf !== 'keine') {
      out.push(
        webbingMaterial(
          (auf === 'haken' ? PRACTICE.toiletryHookLoopMm : PRACTICE.toiletryHangLoopMm) + 2 * PRACTICE.seamAllowanceMm,
          PRACTICE.hangWebbingWidthMm,
        ),
      );
    }
    return out;
  },
  operations: (b) => {
    const auf = optStr(b.options, 'aufhaengung', 'schlaufe');
    const ops: OpSpec[] = [
      { kind: 'install-zip', dependsOn: [], titleKey: 'product.toiletry.op.zip', values: { laenge: b.widthMm } },
    ];
    if (auf !== 'keine') {
      ops.push({
        kind: 'insert-strap',
        dependsOn: [],
        titleKey: 'product.toiletry.op.hanger',
        values: { laenge: auf === 'haken' ? PRACTICE.toiletryHookLoopMm : PRACTICE.toiletryHangLoopMm, breite: PRACTICE.hangWebbingWidthMm },
      });
    }
    ops.push({ kind: 'stitch', dependsOn: [], titleKey: 'product.toiletry.op.wipeClean', values: {} });
    return ops;
  },
  closeOp: { titleKey: 'product.toiletry.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 180 || b.widthMm > 320) out.push(rangeFinding('widthMm', b.widthMm, 180, 320, 'product.toiletry.dim.widthMm'));
    if (b.heightMm < 160 || b.heightMm > 300) out.push(rangeFinding('heightMm', b.heightMm, 160, 300, 'product.toiletry.dim.heightMm'));
    // Flaschen brauchen echte Tiefe: unter 40 mm kippt eine 250-ml-Flasche.
    if (b.spineWidthMm < 40 || b.spineWidthMm > 90) {
      out.push(rangeFinding('spineWidthMm', b.spineWidthMm, 40, 90, 'product.toiletry.dim.spineWidthMm'));
    }
    const auf = optStr(b.options, 'aufhaengung', 'schlaufe');
    if (auf === 'schlaufe' && PRACTICE.toiletryHangLoopMm / 2 > b.spineWidthMm) {
      // Aufhängeschlaufe länger als der geschlossene Beutel tief ist → Beutel
      // hängt schief und die Öse liegt unter der Naht.
      out.push({
        ruleId: 'V-G-40',
        severity: 'warn',
        subject: { kind: 'panel' },
        values: { schlaufe: Math.round(PRACTICE.toiletryHangLoopMm / 2), tiefe: Math.round(b.spineWidthMm) },
        fix: { kind: 'setSpineWidth', toMm: Math.ceil(PRACTICE.toiletryHangLoopMm / 2) },
        dismissible: true,
      });
    }
    return out;
  },
  // Die Stirnkanten sind bei diesem Produkt die Seitennähte. Dort halten
  // Gurtband und Bindeband (sie werden in der Naht gefasst); Druckknopf und
  // Magnet brauchen eine Klappe, die es hier nicht gibt — sie würden in der
  // Nahtzugabe sitzen. Deshalb bieten diese Form nur die passenden Rollen an.
  anchors: (d) => foreSet(d, ['strap', 'tie']),
  closureRoles: ['strap', 'tie'],
};

// ═══════════════════════════════════════════════════════════════════════════
// 2. Schmuckrolle
// ═══════════════════════════════════════════════════════════════════════════
//
// Recherche: Matte mit Ringband, Ohrringstreifen, Kettenhakenschlaufen und
// RV-Tasche, wird gerollt und mit Bindeband geschlossen.
// Quellen: hollandcox.com (mini jewelry roll, offen 35,6 × 12,7 cm),
// seamwork.com (Ari, 50,9 × 25,4 cm), Etsy/Albero (Michelle, offen 23 × 29,5 cm).

const JEWELRY_ROLL: BaseFormDef = {
  id: 'jewelry-roll',
  nameKey: 'product.jewelry.name',
  descKey: 'product.jewelry.desc',
  icon: 'ring',
  hookKind: 'product',
  builtInClosure: true,
  category: 'beauty',
  featureKeys: ['product.jewelry.f1', 'product.jewelry.f2', 'product.jewelry.f3'],
  dims: [
    dim('widthMm', 'product.jewelry.dim.widthMm', 200, 340, 5, {
      helpKey: 'product.jewelry.dim.widthMm.help',
    }),
    dim('heightMm', 'product.jewelry.dim.heightMm', 300, 560, 10, {
      helpKey: 'product.jewelry.dim.heightMm.help',
    }),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 0, 30, 2),
  ],
  options: [
    {
      key: 'verschluss',
      labelKey: 'product.jewelry.opt.verschluss',
      kind: 'enum',
      default: 'band',
      options: [
        { value: 'band', labelKey: 'product.jewelry.opt.verschluss.band' },
        { value: 'kordel', labelKey: 'product.jewelry.opt.verschluss.kordel' },
      ],
      helpKey: 'product.jewelry.opt.verschluss.help',
    },
    KONTRAST,
  ],
  derive: (b) => ({ ...b, spineWidthMm: 0 }),
  design: (b) => {
    // Die Rolle ist ZWEI Lagen: die Matte wird über sich selbst gewickelt.
    // Die Design-Fläche ist die halbe Matte (Innenseite links, Außenseite
    // rechts) — das hält das bestehende Layout-Modell (zwei Flächen) intakt,
    // ohne eine dritte Layout-Achse zu erfinden.
    // Gerollt wird von einem Ende: der Rollendurchmesser folgt der LÄNGE
    // (heightMm), die Rollenlänge bleibt die Breite der Matte.
    const rollD = rollDiameterMm(b.heightMm);
    return {
      form: 'jewelry-roll',
      faceW: b.widthMm,
      faceH: b.heightMm,
      spineW: 0,
      bookW: 2 * b.widthMm,
      bookH: b.heightMm,
      rightOrigin: b.widthMm,
      closedW: b.widthMm,
      closedH: rollD,
      closedD: rollD,
      faceLeftKey: 'product.jewelry.faceLeft',
      faceRightKey: 'product.jewelry.faceRight',
      spineKey: 'product.jewelry.spine',
      zipEdges: ['none'],
      caps: [],
      silhouette: 'roll',
      bulkAgainst: 'none',
    };
  },
  pieces: (b, ctx) => {
    const d = JEWELRY_ROLL.design(b);
    const nz = ctx.nz;
    const mat = (id: string, nameKey: LocalizedKey, material: PieceSpec['material'], role: PieceSpec['role']): FormPiece => ({
      spec: cutRect(id, nameKey, d.bookW, d.bookH, nz, material, role, {
        spineLines: [mm(nz + d.faceW)],
        radiusMm: b.cornerRadiusMm,
        noteKey: role === 'panel' ? 'note.jewelry.mat' : undefined,
      }),
      faces: role === 'lining' ? ('none' as const) : ('both' as const),
      toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
    });
    const out: FormPiece[] = [mat('panel-aussen', 'product.jewelry.piece.mat', 'fabric', 'panel')];
    if (ctx.hasLining) out.push(mat('panel-futter', 'product.jewelry.piece.lining', 'lining', 'lining'));
    // Polsterlage: die Rolle soll Schmuck schützen, nicht nur aufnehmen.
    out.push({
      spec: cutRect('rolle-polster', 'product.jewelry.piece.batting', d.bookW - 20, d.bookH - 20, 0, 'batting', 'construction', {
        certainty: 'estimated',
        noteKey: 'note.jewelry.batting',
      }),
      faces: 'none' as const,
      toPiece: (x: number, y: number) => ({ x: x + 10, y: y + 10 }),
    });
    // Bindeband: Länge folgt dem Rollumfang, nicht der Mattenbreite.
    const bandLen = Math.round(Math.PI * rollDiameterMm(b.heightMm) + PRACTICE.rollTieTailMm);
    out.push({
      spec: cutRect('bindeband', 'product.jewelry.piece.tie', PRACTICE.rollTieWidthMm + 2 * nz, bandLen + 2 * nz, nz, accent(ctx), 'closure', {
        noteKey: 'note.jewelry.tie',
      }),
      faces: 'none' as const,
      toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
    });
    return out;
  },
  extraMaterials: (b) => {
    const bandLen = Math.round(Math.PI * rollDiameterMm(b.heightMm) + PRACTICE.rollTieTailMm);
    return [webbingMaterial(bandLen, PRACTICE.rollTieWidthMm)];
  },
  operations: () => [
    { kind: 'press', dependsOn: [], titleKey: 'product.jewelry.op.fold', values: { lagen: 2 } },
    { kind: 'stitch', dependsOn: [], titleKey: 'product.jewelry.op.tie', values: {} },
  ],
  closeOp: { titleKey: 'product.jewelry.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 200 || b.widthMm > 340) out.push(rangeFinding('widthMm', b.widthMm, 200, 340, 'product.jewelry.dim.widthMm'));
    if (b.heightMm < 300 || b.heightMm > 560) out.push(rangeFinding('heightMm', b.heightMm, 300, 560, 'product.jewelry.dim.heightMm'));
    return out;
  },
  anchors: (d) => [
    { id: 'wrap:center', edge: 'wrap', x: d.bookW, y: Math.round(d.bookH / 2), nx: 1, ny: 0, tx: 0, ty: 1, zoneLengthMm: Math.round(d.bookH / 3), roles: ['tie', 'strap'] as readonly ClosureRole[], labelKey: 'anchor.wrap.center', position: 'center' },
  ],
  closureRoles: ['tie', 'strap'],
};

// ═══════════════════════════════════════════════════════════════════════════
// 3. Make-up-Organizer
// ═══════════════════════════════════════════════════════════════════════════
//
// Recherche: Box mit weiter Öffnung, Pinselhalter (Steckfächer), Lippenstift-
// Fächer, abwischbares Futter.
// Quellen: regineleecreations.com (boxy makeup bag), eharrisgallery.com.

const MAKEUP_CASE: BaseFormDef = {
  id: 'makeup-case',
  nameKey: 'product.makeup.name',
  descKey: 'product.makeup.desc',
  icon: 'brush',
  hookKind: 'product',
  builtInClosure: true,
  category: 'beauty',
  featureKeys: ['product.makeup.f1', 'product.makeup.f2', 'product.makeup.f3'],
  dims: [
    dim('widthMm', 'product.makeup.dim.widthMm', 200, 300, 5),
    dim('heightMm', 'product.makeup.dim.heightMm', 110, 200, 5),
    dim('spineWidthMm', 'product.makeup.dim.spineWidthMm', 50, 90, 2, {
      helpKey: 'product.makeup.dim.spineWidthMm.help',
    }),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 0, 30, 2),
  ],
  options: [
    {
      key: 'futter',
      labelKey: 'product.makeup.opt.futter',
      kind: 'enum',
      default: 'beschichtet',
      options: [
        { value: 'beschichtet', labelKey: 'product.makeup.opt.futter.beschichtet' },
        { value: 'stoff', labelKey: 'product.makeup.opt.futter.stoff' },
      ],
      helpKey: 'product.makeup.opt.futter.help',
    },
    {
      key: 'deckel',
      labelKey: 'product.makeup.opt.deckel',
      kind: 'enum',
      default: 'rv',
      options: [
        { value: 'rv', labelKey: 'product.makeup.opt.deckel.rv' },
        { value: 'klappe', labelKey: 'product.makeup.opt.deckel.klappe' },
      ],
      helpKey: 'product.makeup.opt.deckel.help',
    },
    KONTRAST,
  ],
  derive: (b) => b,
  design: (b) => ({
    form: 'makeup-case',
    faceW: b.widthMm,
    faceH: b.heightMm,
    spineW: b.spineWidthMm,
    bookW: 2 * b.widthMm + b.spineWidthMm,
    bookH: b.heightMm,
    rightOrigin: b.widthMm + b.spineWidthMm,
    closedW: b.widthMm,
    // Der Bund ist der BODEN (Faltentiefe), keine Höhenzugabe: der Beutel ist
    // W × H × T. Die alte Buchform addiert den Bund zur Höhe, weil sie ihn als
    // Mittelzone zwischen zwei Flächen zeichnet — hier ist er die Tiefe.
    closedH: b.heightMm,
    closedD: b.spineWidthMm,
    faceLeftKey: 'product.makeup.faceLeft',
    faceRightKey: 'product.makeup.faceRight',
    spineKey: 'product.makeup.spine',
    zipEdges: optStr(b.options, 'deckel', 'rv') === 'rv' ? ['top'] : ['none'],
    caps: [],
    silhouette: 'box',
    bulkAgainst: 'spine',
  }),
  pieces: (b, ctx) => {
    const d = MAKEUP_CASE.design(b);
    const nz = ctx.nz;
    const S = d.spineW;
    const linMat = optStr(b.options, 'futter', 'beschichtet') === 'beschichtet' ? ('vinyl' as const) : ('lining' as const);
    // Make-up-Organizer = zwei Flächen + Bundstreifen (steht), RV in der
    // Oberkante oder Klappe. Die Fläche H ist die fertige Höhe.
    const out: FormPiece[] = [
      twoPanelPiece('panel-aussen', 'product.makeup.piece.body', d, nz, 'fabric', 'panel', 'left', {
        noteKey: 'note.makeup.body',
        zipH: optStr(b.options, 'deckel', 'rv') === 'rv' ? [mm(nz)] : [],
      }),
      twoPanelPiece('ruecken-aussen', 'product.makeup.piece.back', d, nz, 'fabric', 'panel', 'right', {
        noteKey: 'note.makeup.back',
        zipH: optStr(b.options, 'deckel', 'rv') === 'rv' ? [mm(nz)] : [],
      }),
      {
        // Bodenstreifen: gibt die Standtiefe des Etuis.
        spec: cutRect('bodenstreifen', 'product.makeup.piece.gusset', d.faceW + 2 * S, S, nz, accent(ctx), 'construction', {
          spineLines: [mm(nz + S), mm(nz + S + d.faceW)],
          noteKey: 'note.makeup.gusset',
        }),
        faces: 'none',
      },
    ];
    if (ctx.hasLining) {
      out.push(
        { spec: cutRect('panel-futter', 'product.makeup.piece.lining', d.faceW, d.faceH, nz, linMat, 'lining'), faces: 'none' },
        { spec: cutRect('ruecken-futter', 'product.makeup.piece.lining', d.faceW, d.faceH, nz, linMat, 'lining'), faces: 'none' },
        { spec: cutRect('bodenstreifen-futter', 'product.makeup.piece.gussetLining', d.faceW + 2 * S, S, nz, linMat, 'lining'), faces: 'none' },
      );
    }
    // Pinsel-Stellwand: ein Steg mit Faltkante, der die Pinsel aufrecht hält.
    out.push({
      spec: cutRect('pinselwand', 'product.makeup.piece.brushDivider', d.faceW - 20, 90, nz, accent(ctx), 'construction', {
        foldEdge: 'bottom',
        noteKey: 'note.makeup.brush',
      }),
      faces: 'none',
    });
    return out;
  },
  extraMaterials: (b) => {
    const lid = optStr(b.options, 'deckel', 'rv');
    return lid === 'rv' ? [zipMaterial(b.widthMm)] : [];
  },
  operations: (b) => {
    const lid = optStr(b.options, 'deckel', 'rv');
    return lid === 'rv'
      ? [
          { kind: 'stitch', dependsOn: [], titleKey: 'product.makeup.op.gusset', values: { tiefe: b.spineWidthMm } },
          { kind: 'install-zip', dependsOn: [], titleKey: 'product.makeup.op.zip', values: { laenge: b.widthMm } },
        ]
      : [{ kind: 'stitch', dependsOn: [], titleKey: 'product.makeup.op.gusset', values: { tiefe: b.spineWidthMm } }];
  },
  closeOp: { titleKey: 'product.makeup.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 200 || b.widthMm > 300) out.push(rangeFinding('widthMm', b.widthMm, 200, 300, 'product.makeup.dim.widthMm'));
    if (b.heightMm < 110 || b.heightMm > 200) out.push(rangeFinding('heightMm', b.heightMm, 110, 200, 'product.makeup.dim.heightMm'));
    if (b.spineWidthMm < 50 || b.spineWidthMm > 90) out.push(rangeFinding('spineWidthMm', b.spineWidthMm, 50, 90, 'product.makeup.dim.spineWidthMm'));
    // Pinsel brauchen mindestens 100 mm Innenhöhe über dem Boden.
    if (b.heightMm - b.spineWidthMm < 90) {
      out.push({
        ruleId: 'V-G-41',
        severity: 'warn',
        subject: { kind: 'panel' },
        values: { innen: Math.round(b.heightMm - b.spineWidthMm), min: 90 },
        fix: { kind: 'growHeight', toMm: b.spineWidthMm + 90 },
        dismissible: true,
      });
    }
    return out;
  },
  anchors: (d) => [
    {
      id: 'top:handle',
      edge: 'top',
      x: Math.round(d.faceW / 2),
      y: 0,
      nx: 0,
      ny: -1,
      tx: 1,
      ty: 0,
      zoneLengthMm: Math.round(d.faceW / 3),
      roles: ['handle'] as readonly ClosureRole[],
      labelKey: 'anchor.top.back',
      position: 'center',
    },
  ],
  closureRoles: ['handle'],
};

// ═══════════════════════════════════════════════════════════════════════════
// 4. Tech-Organizer
// ═══════════════════════════════════════════════════════════════════════════
//
// Recherche: Mappe mit elastischen Kabelschlaufen, Netz-/Vinyl-RV-Taschen,
// gepolsterten Lagen; Größen 17 × 23 cm bis 19 × 34 cm.
// Quellen: shabbyfabrics.com (Around the Bobbin), etsy.com (DebsDaysDesigns),
// brother-usa.com.

const TECH_ORGANIZER: BaseFormDef = {
  id: 'tech-organizer',
  nameKey: 'product.tech.name',
  descKey: 'product.tech.desc',
  icon: 'windowZip',
  hookKind: 'product',
  builtInClosure: true,
  category: 'alltag',
  featureKeys: ['product.tech.f1', 'product.tech.f2', 'product.tech.f3'],
  dims: [
    dim('widthMm', 'product.tech.dim.widthMm', 180, 280, 5, {
      helpKey: 'product.tech.dim.widthMm.help',
    }),
    dim('heightMm', 'product.tech.dim.heightMm', 260, 400, 10, {
      helpKey: 'product.tech.dim.heightMm.help',
    }),
    dim('spineWidthMm', 'product.tech.dim.spineWidthMm', 20, 50, 2),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 0, 30, 2),
  ],
  options: [
    {
      key: 'netzfenster',
      labelKey: 'product.tech.opt.netzfenster',
      kind: 'bool',
      default: true,
      helpKey: 'product.tech.opt.netzfenster.help',
    },
    {
      key: 'polsterung',
      labelKey: 'product.tech.opt.polsterung',
      kind: 'enum',
      default: 'vlies',
      options: [
        { value: 'vlies', labelKey: 'product.tech.opt.polsterung.vlies' },
        { value: 'keine', labelKey: 'product.tech.opt.polsterung.keine' },
      ],
      helpKey: 'product.tech.opt.polsterung.help',
    },
    KONTRAST,
  ],
  derive: (b) => b,
  design: (b) => ({
    form: 'tech-organizer',
    faceW: b.widthMm,
    faceH: b.heightMm,
    spineW: b.spineWidthMm,
    bookW: 2 * b.widthMm + b.spineWidthMm,
    bookH: b.heightMm,
    rightOrigin: b.widthMm + b.spineWidthMm,
    closedW: b.widthMm,
    closedH: b.heightMm,
    closedD: b.spineWidthMm,
    faceLeftKey: 'product.tech.faceLeft',
    faceRightKey: 'product.tech.faceRight',
    spineKey: 'product.tech.spine',
    zipEdges: ['perimeter'],
    caps: [],
    silhouette: 'flat',
    bulkAgainst: 'spine',
  }),
  pieces: (b, ctx) => {
    const d = TECH_ORGANIZER.design(b);
    const nz = ctx.nz;
    const kontrast = b.options?.kontrast === true;
    const out: FormPiece[] = [
      {
        spec: bookPanel('panel-aussen', 'product.tech.piece.cover', d, nz, 'fabric', 'panel', {
          noteKey: 'note.tech.cover',
          zipV: [mm(nz), mm(nz + d.bookW)],
        }),
        faces: 'both' as const,
        toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
      },
    ];
    if (ctx.hasLining) {
      out.push({
        spec: bookPanel('panel-futter', 'product.tech.piece.lining', d, nz, 'lining', 'lining'),
        faces: 'none' as const,
        toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
      });
    }
    if (optStr(b.options, 'polsterung', 'vlies') === 'vlies') {
      const pad = cutRect('tech-polster', 'product.tech.piece.padding', d.bookW - 20, d.bookH - 20, 0, 'batting', 'construction', {
        certainty: 'estimated',
        noteKey: 'note.tech.padding',
      });
      out.push({
        spec: pad,
        faces: 'none' as const,
        toPiece: (x: number, y: number) => ({ x: x + 10, y: y + 10 }),
      });
    }
    if (kontrast) {
      out.push({
        spec: cutRect('tech-kante', 'product.tech.piece.binding', d.bookW + 2 * d.bookH, 30, 0, 'contrast', 'construction', {
          noteKey: 'note.tech.binding',
        }),
        faces: 'none' as const,
        toPiece: (x: number, y: number) => ({ x, y }),
      });
    }
    // Tablet-Sleeve: eine Wand in der linken Fläche, offen nach oben.
    out.push({
      spec: cutRect('tablet-wand', 'product.tech.piece.tabletSleeve', d.faceW - 20, Math.min(d.faceH - 40, d.faceH * 0.72), nz, accent(ctx), 'construction', {
        foldEdge: 'top',
        noteKey: 'note.tech.tablet',
      }),
      faces: 'none' as const,
      toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
    });
    return out;
  },
  extraMaterials: (b) => {
    const d = TECH_ORGANIZER.design(b);
    const zipLen = Math.round(2 * (d.bookW + d.bookH));
    const out: ExtraMaterial[] = [zipMaterial(zipLen)];
    if (optBool(b.options, 'netzfenster', true)) {
      out.push({
        kind: 'mesh',
        spec: 'netzstoff',
        labelKey: 'mat.mesh',
        amount: Math.round((b.widthMm - 20) * 100),
        unit: 'm2' as const,
        certainty: 'estimated' as const,
        basisKey: 'basis.netz',
        basisValues: { breite: b.widthMm - 20, hoehe: 100 },
      });
    }
    return out;
  },
  operations: (b) => {
    const d = TECH_ORGANIZER.design(b);
    return [
      { kind: 'fuse', dependsOn: [], titleKey: 'product.tech.op.pad', values: {} },
      { kind: 'install-zip', dependsOn: [], titleKey: 'product.tech.op.zip', values: { laenge: Math.round(2 * (d.bookW + d.bookH)) } },
      { kind: 'stitch', dependsOn: [], titleKey: 'product.tech.op.sleeve', values: { hoehe: Math.round(Math.min(d.faceH - 40, d.faceH * 0.72)) } },
    ];
  },
  closeOp: { titleKey: 'product.tech.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 180 || b.widthMm > 280) out.push(rangeFinding('widthMm', b.widthMm, 180, 280, 'product.tech.dim.widthMm'));
    if (b.heightMm < 260 || b.heightMm > 400) out.push(rangeFinding('heightMm', b.heightMm, 260, 400, 'product.tech.dim.heightMm'));
    // Umlaufender RV braucht eine Mindestöffnung; darunter klemmt der Schieber.
    if (2 * b.heightMm < PRACTICE.minZipMm) {
      out.push({
        ruleId: 'V-G-42',
        severity: 'error',
        subject: { kind: 'panel' },
        values: { laenge: 2 * b.heightMm, min: PRACTICE.minZipMm },
        fix: { kind: 'growHeight', toMm: Math.ceil(PRACTICE.minZipMm / 2) },
        dismissible: false,
      });
    }
    return out;
  },
  anchors: (d) => [
    { id: 'top:handle', edge: 'top', x: Math.round(d.faceW / 2), y: 0, nx: 0, ny: -1, tx: 1, ty: 0, zoneLengthMm: Math.round(d.faceW / 3), roles: ['handle'] as readonly ClosureRole[], labelKey: 'anchor.top.back', position: 'center' },
    { id: 'zip-pull:right', edge: 'top', x: Math.round(d.rightOrigin + d.faceW * 0.92), y: 0, nx: 0, ny: -1, tx: 1, ty: 0, zoneLengthMm: 24, roles: ['zip-pull'] as readonly ClosureRole[], labelKey: 'anchor.zipPull.right', position: 'center' },
  ],
  closureRoles: ['handle', 'zip-pull'],
};

// ═══════════════════════════════════════════════════════════════════════════
// Hilfsfunktion: Rollendurchmesser
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Durchmesser einer gerollten Matte.
 *
 * Physikalische Näherung: die Matte hat die Querschnittsfläche
 * `Länge × Lagenstärke`. Aufgerollt bildet sie eine Kreisfläche; daraus folgt
 * `d = 2·sqrt(A/π)`. Die Lagenstärke ist die gefaltete Stoffdicke
 * (`PRACTICE.rollLayerMm`), nicht die Papierstärke — eine Rolle aus
 * Baumwolle + Vlies ist deutlich dicker als eine Lage Popeline.
 *
 * Das ist eine Modellannahme [H], keine Messung: sie wird an einer genähten
 * Rolle kalibriert. Sie steht hier, weil sowohl Vorschau als auch die
 * Bindeband-Länge sie brauchen und beide sonst unterschiedliche Zahlen zeigten.
 */
export function rollDiameterMm(rolledLengthMm: number, extraLayersMm = 0): number {
  const layer = PRACTICE.rollLayerMm + Math.round(extraLayersMm * 0.25);
  const area = Math.max(1, rolledLengthMm) * layer;
  const d = 2 * Math.sqrt(area / Math.PI);
  return Math.max(30, Math.round(d));
}

export const PRODUCT_FORMS: readonly BaseFormDef[] = [
  TOILETRY_HANG,
  JEWELRY_ROLL,
  MAKEUP_CASE,
  TECH_ORGANIZER,
];

/**
 * IDs der Produktformen aus Gruppe A — **nur** diese Datei.
 * Für „ist das eine Produktform?" immer `isProductFormId` aus `forms.ts`
 * benutzen (das kennt alle drei Gruppen). Siehe Kommentar dort.
 */
export const PRODUCT_FORM_IDS_GROUP_A: readonly BaseFormId[] = PRODUCT_FORMS.map((f) => f.id);
/** @deprecated Nutze `isProductFormId` aus `forms.ts` (alle Gruppen) oder `PRODUCT_FORM_IDS_GROUP_A`. */
export const PRODUCT_FORM_IDS = PRODUCT_FORM_IDS_GROUP_A;
export const PRODUCT_FORM_BY_ID = new Map<string, BaseFormDef>(PRODUCT_FORMS.map((f) => [f.id, f]));

/** @deprecated Nutze `isProductFormId` aus `forms.ts` — dieses kennt nur Gruppe A. */
export function isProductFormIdGroupA(id: unknown): id is BaseFormId {
  return typeof id === 'string' && PRODUCT_FORM_BY_ID.has(id);
}

/** Alle Produktformen — von `forms.ts` und der Landingpage gelesen. */
export { TOILETRY_HANG, JEWELRY_ROLL, MAKEUP_CASE, TECH_ORGANIZER };

// Re-Exports für Formen, die dieselben Bausteine brauchen (keine Zyklen:
// `forms.ts` importiert DIESE Datei nicht, sondern `product-forms/index.ts`).
export { circlePiece, bookPanel, faceMapping, twoPanelPiece, dim, KONTRAST, accent };
export { cutPoly, cutRect, dedupe, arc, elasticMaterial, webbingMaterial, zipMaterial, optBool, optNum, optStr };

/** Verhindert „unused“ für Typen, die nur in Signaturen auftauchen. */
export type { BaseFormId, DesignView, Finding, OpSpec, OptionSpec, Pt };
