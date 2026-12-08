/**
 * Produktformen, Gruppe B — Aufbewahrung & Ordnung.
 *
 * 5. Boxy Pouch          (weiter RV, Bodennaht, Griff)
 * 6. Taschen-Einsatz     (Schachtel ohne Deckel, Flaschenhalter, Mitteltrenner)
 * 7. Akkordeon-Organizer (Fachblätter + Faltenband)
 * 8. Roll-Up-Organizer   (Werkzeug-/Nadelrolle mit Kanälen und Schlaufen)
 *
 * Recherche und Maße: docs/product/template-library-redesign.md §2.4, §2.5, §4.
 * Reine Funktionen, kein React, kein DOM, keine Zeit, kein Zufall.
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
} from './types';
import type { BaseFormDef, DesignView, FormPiece } from './form-types';
import {
  cutRect,
  elasticMaterial,
  optBool,
  optNum,
  optStr,
  rangeFinding,
  standardZipLengthMm,
  webbingMaterial,
  zipMaterial,
} from './form-parts';
import { bookPanel, circlePiece, dim, KONTRAST, accent, rollDiameterMm } from './product-forms-a';

const KONTRAST_OPT = KONTRAST;

// ═══════════════════════════════════════════════════════════════════════════
// 5. Boxy Pouch
// ═══════════════════════════════════════════════════════════════════════════
//
// Recherche: weiter RV über die ganze Länge, zwei Körperteile, Bodennaht
// gebunden; Größen 15 × 9 × 8 cm bis 20 × 12 × 11 cm.
// Quellen: regineleecreations.com, eharrisgallery.com, sotak (Pinterest).
//
// Bewusste Abgrenzung zur Grundform `box-pouch`: dort ist der Bund die
// *Faltentiefe* zwischen zwei Innenflächen; hier ist die Tiefe die **Bodenbreite**
// und der RV läuft über **beide** Längskanten. Das ist eine andere Konstruktion,
// nicht eine Option der alten Form.

const BOXY_POUCH: BaseFormDef = {
  id: 'boxy-pouch',
  nameKey: 'product.boxy.name',
  descKey: 'product.boxy.desc',
  icon: 'zip',
  hookKind: 'product',
  builtInClosure: true,
  category: 'aufbewahrung',
  featureKeys: ['product.boxy.f1', 'product.boxy.f2', 'product.boxy.f3'],
  dims: [
    dim('widthMm', 'product.boxy.dim.widthMm', 140, 300, 5),
    dim('heightMm', 'product.boxy.dim.heightMm', 80, 200, 5),
    dim('spineWidthMm', 'product.boxy.dim.spineWidthMm', 50, 120, 5, {
      helpKey: 'product.boxy.dim.spineWidthMm.help',
    }),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 0, 20, 2),
  ],
  options: [
    {
      key: 'griff',
      labelKey: 'product.boxy.opt.griff',
      kind: 'enum',
      default: 'lasche',
      options: [
        { value: 'lasche', labelKey: 'product.boxy.opt.griff.lasche' },
        { value: 'keiner', labelKey: 'product.boxy.opt.griff.keiner' },
      ],
      helpKey: 'product.boxy.opt.griff.help',
    },
    KONTRAST_OPT,
  ],
  derive: (b) => b,
  design: (b) => {
    // Die Design-Fläche ist die halbe Mantelfläche (vorne/hinten); die Tiefe
    // steckt im Bund. Geschlossen erscheint der Beutel als Schachtel.
    return {
      form: 'boxy-pouch',
      faceW: b.widthMm,
      faceH: b.heightMm,
      spineW: b.spineWidthMm,
      bookW: 2 * b.widthMm + b.spineWidthMm,
      bookH: b.heightMm,
      rightOrigin: b.widthMm + b.spineWidthMm,
      closedW: b.widthMm,
      closedH: b.heightMm,
      closedD: b.spineWidthMm,
      faceLeftKey: 'product.boxy.faceLeft',
      faceRightKey: 'product.boxy.faceRight',
      spineKey: 'product.boxy.spine',
      zipEdges: ['perimeter'],
      caps: [],
      silhouette: 'box',
      bulkAgainst: 'spine',
    };
  },
  pieces: (b, ctx) => {
    const d = BOXY_POUCH.design(b);
    const nz = ctx.nz;
    // Boxy Pouch = zwei Flächen + Bundstreifen, RV über die Oberkante.
    // Der Unterschied zur Grundform `box-pouch` ist die RV-Führung: ein
    // durchgehender RV über die ganze Länge, nicht zwei getrennte Deckel.
    const S = d.spineW;
    const out: FormPiece[] = [
      {
        spec: cutRect('panel-aussen', 'product.boxy.piece.body', d.faceW, d.faceH, nz, 'fabric', 'panel', {
          noteKey: 'note.boxy.body',
          zipH: [mm(nz)],
        }),
        faces: 'left',
        toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
      },
      {
        spec: cutRect('ruecken-aussen', 'product.boxy.piece.back', d.faceW, d.faceH, nz, 'fabric', 'panel', {
          noteKey: 'note.boxy.back',
          zipH: [mm(nz)],
        }),
        faces: 'right',
        toPiece: (x: number, y: number) => ({ x: x - d.rightOrigin + nz, y: y + nz }),
      },
      {
        // Bundstreifen: Boden + beide Seitenwände in einem Stück.
        spec: cutRect('bundstreifen', 'product.boxy.piece.gusset', d.faceW + 2 * S, S, nz, accent(ctx), 'construction', {
          spineLines: [mm(nz + S), mm(nz + S + d.faceW)],
          noteKey: 'note.boxy.gusset',
        }),
        faces: 'none',
      },
    ];
    if (ctx.hasLining) {
      out.push(
        {
          spec: cutRect('panel-futter', 'product.boxy.piece.lining', d.faceW, d.faceH, nz, 'lining', 'lining'),
          faces: 'none',
        },
        {
          spec: cutRect('ruecken-futter', 'product.boxy.piece.lining', d.faceW, d.faceH, nz, 'lining', 'lining'),
          faces: 'none',
        },
        {
          spec: cutRect('bundstreifen-futter', 'product.boxy.piece.gussetLining', d.faceW + 2 * S, S, nz, 'lining', 'lining'),
          faces: 'none',
        },
      );
    }
    if (optStr(b.options, 'griff', 'lasche') === 'lasche') {
      out.push({
        spec: cutRect('griff-lasche', 'product.boxy.piece.tab', 70, 2 * 25 + 2 * nz, nz, accent(ctx), 'closure', {
          noteKey: 'note.boxy.tab',
        }),
        faces: 'none',
      });
    }
    return out;
  },
  extraMaterials: (b) => {
    const out: ExtraMaterial[] = [
      // EINE Formel für Einkauf und Anleitung. Zuvor stand hier 2·B+H
      // gegen 2·(B+H) in der Anleitung — bis zu 296 mm zu wenig
      // Reißverschluss gekauft, während die Anleitung mehr verlangte.
      zipMaterial(standardZipLengthMm(2 * (b.widthMm + b.heightMm))),
    ];
    if (optStr(b.options, 'griff', 'lasche') === 'lasche') {
      out.push(webbingMaterial(160, 25));
    }
    return out;
  },
  operations: (b) => [
    {
      kind: 'install-zip',
      dependsOn: [],
      titleKey: 'product.boxy.op.zip',
      values: { laenge: standardZipLengthMm(2 * (b.widthMm + b.heightMm)) },
    },
    { kind: 'stitch', dependsOn: [], titleKey: 'product.boxy.op.bottom', values: {} },
    { kind: 'stitch', dependsOn: [], titleKey: 'product.boxy.op.bind', values: {} },
  ],
  closeOp: { titleKey: 'product.boxy.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 140 || b.widthMm > 300) out.push(rangeFinding('widthMm', b.widthMm, 140, 300, 'product.boxy.dim.widthMm'));
    if (b.heightMm < 80 || b.heightMm > 200) out.push(rangeFinding('heightMm', b.heightMm, 80, 200, 'product.boxy.dim.heightMm'));
    if (b.spineWidthMm < 50 || b.spineWidthMm > 120) out.push(rangeFinding('spineWidthMm', b.spineWidthMm, 50, 120, 'product.boxy.dim.spineWidthMm'));
    // Ein Beutel mit Tiefe ≥ Höhe kippt um, wenn er beladen steht.
    if (b.spineWidthMm > b.heightMm) {
      out.push({
        ruleId: 'V-G-43',
        severity: 'warn',
        subject: { kind: 'panel' },
        values: { tiefe: b.spineWidthMm, hoehe: b.heightMm },
        fix: { kind: 'growHeight', toMm: b.spineWidthMm + 20 },
        dismissible: true,
      });
    }
    return out;
  },
  anchors: (d) => [
    { id: 'top:handle', edge: 'top', x: Math.round(d.faceW / 2), y: 0, nx: 0, ny: -1, tx: 1, ty: 0, zoneLengthMm: Math.round(d.faceW / 3), roles: ['handle'] as readonly ClosureRole[], labelKey: 'anchor.top.back', position: 'center' },
  ],
  closureRoles: ['handle'],
};

// ═══════════════════════════════════════════════════════════════════════════
// 6. Taschen-Einsatz
// ═══════════════════════════════════════════════════════════════════════════
//
// Recherche: selbststehender Filz-Einsatz, 38 × 28 × 12 cm, Laptop-/Tablet-
// Divider, RV-Tasche, geformte Taschen, Flaschenhalter in der Seitenwand.
// Quellen: luluferris.com (Felt Backpack Organizer Insert),
// etsy.com (I Got You Organizer Bag: zwei Becherhalter, RV-Divider).
//
// Technische Besonderheit: der Flaschenhalter ist ein **Kreisbund in der
// Seitenwand**, kein Modul. Die Modulbibliothek kennt nur Innenflächen; eine
// Wandtasche mit rundem Boden ist eine Formkonstruktion. Sie wird deshalb als
// eigenes Zuschnittteil + Operation gebaut (dokumentierte Grenze: sie ist
// nicht frei verschiebbar, sondern sitzt an der gewählten Wand).

const BAG_INSERT: BaseFormDef = {
  id: 'bag-insert',
  nameKey: 'product.insert.name',
  descKey: 'product.insert.desc',
  icon: 'insert',
  hookKind: 'product',
  openByDesign: true,
  category: 'aufbewahrung',
  featureKeys: ['product.insert.f1', 'product.insert.f2', 'product.insert.f3'],
  dims: [
    dim('widthMm', 'product.insert.dim.widthMm', 200, 380, 5, {
      helpKey: 'product.insert.dim.widthMm.help',
    }),
    dim('heightMm', 'product.insert.dim.heightMm', 120, 260, 5),
    dim('spineWidthMm', 'product.insert.dim.spineWidthMm', 80, 180, 5, {
      helpKey: 'product.insert.dim.spineWidthMm.help',
    }),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 0, 20, 2),
  ],
  options: [
    {
      key: 'flaschenhalter',
      labelKey: 'product.insert.opt.flaschenhalter',
      kind: 'count',
      default: 1,
      min: 0,
      max: 2,
      step: 1,
      helpKey: 'product.insert.opt.flaschenhalter.help',
    },
    {
      key: 'trenner',
      labelKey: 'product.insert.opt.trenner',
      kind: 'bool',
      default: true,
      helpKey: 'product.insert.opt.trenner.help',
    },
    KONTRAST_OPT,
  ],
  derive: (b) => b,
  design: (b) => ({
    form: 'bag-insert',
    faceW: b.widthMm,
    faceH: b.heightMm,
    spineW: b.spineWidthMm,
    bookW: 2 * b.widthMm + b.spineWidthMm,
    bookH: b.heightMm,
    rightOrigin: b.widthMm + b.spineWidthMm,
    // Der Einsatz ist offen: keine Klappe, keine Tiefe im geschlossenen Sinn.
    // Angezeigt wird die Stellfläche mit Wandhöhe.
    closedW: b.widthMm,
    closedH: b.heightMm,
    closedD: b.spineWidthMm,
    faceLeftKey: 'product.insert.faceLeft',
    faceRightKey: 'product.insert.faceRight',
    spineKey: 'product.insert.spine',
    zipEdges: ['none'],
    caps: [],
    silhouette: 'box',
    bulkAgainst: 'spine',
  }),
  pieces: (b, ctx) => {
    const nz = ctx.nz;
    const H = b.heightMm;
    const W = b.widthMm;
    const T = b.spineWidthMm;
    // Der Einsatz ist eine Schachtel OHNE Deckel: Boden + vier Wände.
    // Wände und Boden sind je ein Teil mit Futter; die Ecken werden genäht,
    // nicht geklebt. Ein freistehender Filz-Einsatz hält nur mit stabiler
    // Bodenplatte und Verstärkung in den Wänden (luluferris.com: 3–4 mm Filz).
    const out: FormPiece[] = [
      {
        // Der Boden ist das Außenpanel des Einsatzes — die Invariante INV-04
        // verlangt genau ein `panel-aussen` (plus `panel-futter` bei Futter).
        spec: cutRect('panel-aussen', 'product.insert.piece.floor', W, T, nz, accent(ctx), 'panel', {
          noteKey: 'note.insert.floor',
        }),
        faces: 'none',
      },
      ...(ctx.hasLining
        ? [
            {
              spec: cutRect('panel-futter', 'product.insert.piece.floorLining', W, T, nz, 'lining' as const, 'lining' as const),
              faces: 'none' as const,
            },
          ]
        : []),
      {
        spec: cutRect('boden-einlage', 'product.insert.piece.floorBoard', W - 10, T - 10, 0, 'interfacing', 'stabilizer', {
          certainty: 'estimated',
          noteKey: 'note.insert.board',
        }),
        faces: 'none',
        toPiece: (x, y) => ({ x: x + 5, y: y + 5 }),
      },
    ];
    // Je Wand: Außenstoff, Futter und eine Verstärkung, damit die Wand steht.
    for (const [id, key, len] of [
      ['wand-lang-1', 'product.insert.piece.wallLong', W],
      ['wand-lang-2', 'product.insert.piece.wallLong', W],
      ['wand-kurz-1', 'product.insert.piece.wallShort', T],
      ['wand-kurz-2', 'product.insert.piece.wallShort', T],
    ] as const) {
      out.push({
        spec: cutRect(id, key, len, H, nz, accent(ctx), 'construction', { noteKey: 'note.insert.wall' }),
        faces: 'none',
      });
      if (ctx.hasLining) {
        out.push({
          spec: cutRect(`${id}-futter`, 'product.insert.piece.wallLining', len, H, nz, 'lining', 'lining'),
          faces: 'none',
        });
      }
      out.push({
        spec: cutRect(`${id}-einlage`, 'product.insert.piece.wallBoard', len - 20, H - 20, 0, 'interfacing', 'stabilizer', {
          certainty: 'estimated',
          noteKey: 'note.insert.wallBoard',
        }),
        faces: 'none',
        toPiece: (x, y) => ({ x: x + 10, y: y + 10 }),
      });
    }
    const bottleCount = optNum(b.options, 'flaschenhalter', 1);
    for (let i = 0; i < bottleCount; i++) {
      // Flaschenhalter: runder Boden + Wandstreifen, an der kurzen Wand.
      out.push({
        spec: circlePiece(`flasche-${i + 1}-boden`, 'product.insert.piece.bottleBase', PRACTICE.bottleDiameterMm, nz, accent(ctx), 'construction', {
          noteKey: 'note.insert.bottle',
        }),
        faces: 'none',
      });
      out.push({
        spec: cutRect(
          `flasche-${i + 1}-wand`,
          'product.insert.piece.bottleWall',
          Math.round(Math.PI * PRACTICE.bottleDiameterMm),
          PRACTICE.bottleHolderHeightMm,
          nz,
          accent(ctx),
          'construction',
        ),
        faces: 'none',
      });
    }
    if (optBool(b.options, 'trenner', true)) {
      // Mitteltrenner in Längsrichtung: er steht auf dem Boden und teilt den
      // Innenraum in zwei Längs-Hälften (Flasche vorn, Laptop/Tablet hinten).
      out.push({
        spec: cutRect('mitteltrenner', 'product.insert.piece.divider', W - 20, H - 20, nz, accent(ctx), 'construction', {
          noteKey: 'note.insert.divider',
        }),
        faces: 'none',
      });
      out.push({
        spec: cutRect('mitteltrenner-einlage', 'product.insert.piece.dividerBoard', W - 40, H - 40, 0, 'interfacing', 'stabilizer', {
          certainty: 'estimated',
        }),
        faces: 'none',
        toPiece: (x, y) => ({ x: x + 10, y: y + 10 }),
      });
      // Zwei Bodenlaschen halten den Trenner, ohne ihn zu vernähen — ein
      // herausnehmbarer Einsatz muss zerlegbar bleiben.
      out.push({
        spec: cutRect('trenner-lasche', 'product.insert.piece.dividerStrap', T - 10, 40, nz, accent(ctx), 'construction', { count: 2 }),
        faces: 'none',
      });
    }
    return out;
  },
  extraMaterials: (b) => {
    const count = optNum(b.options, 'flaschenhalter', 1);
    if (count <= 0) return [];
    return [elasticMaterial(Math.round(count * (Math.PI * PRACTICE.bottleDiameterMm) * 0.9), 20)];
  },
  operations: (b, ctx) => {
    const ops: OpSpec[] = [
      { kind: 'fuse', dependsOn: [], titleKey: 'product.insert.op.board', values: {} },
      { kind: 'stitch', dependsOn: [], titleKey: 'product.insert.op.walls', values: { hoehe: b.heightMm } },
    ];
    const count = optNum(b.options, 'flaschenhalter', 1);
    if (count > 0) {
      ops.push({
        kind: 'stitch',
        dependsOn: [],
        titleKey: 'product.insert.op.bottle',
        values: { anzahl: count, durchmesser: PRACTICE.bottleDiameterMm },
      });
      ops.push({ kind: 'thread-elastic', dependsOn: [], titleKey: 'product.insert.op.bottleElastic', values: { anzahl: count } });
    }
    if (optBool(b.options, 'trenner', true)) {
      ops.push({ kind: 'stitch-divider', dependsOn: [], titleKey: 'product.insert.op.divider', values: { anzahl: 1 } });
    }
    void ctx;
    return ops;
  },
  closeOp: { titleKey: 'product.insert.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 200 || b.widthMm > 380) out.push(rangeFinding('widthMm', b.widthMm, 200, 380, 'product.insert.dim.widthMm'));
    if (b.heightMm < 120 || b.heightMm > 260) out.push(rangeFinding('heightMm', b.heightMm, 120, 260, 'product.insert.dim.heightMm'));
    if (b.spineWidthMm < 80 || b.spineWidthMm > 180) out.push(rangeFinding('spineWidthMm', b.spineWidthMm, 80, 180, 'product.insert.dim.spineWidthMm'));
    if (b.heightMm < PRACTICE.insertMinStandHeightMm) {
      out.push({
        ruleId: 'V-G-44',
        severity: 'error',
        subject: { kind: 'panel' },
        values: { hoehe: b.heightMm, min: PRACTICE.insertMinStandHeightMm },
        fix: { kind: 'growHeight', toMm: PRACTICE.insertMinStandHeightMm },
        dismissible: false,
      });
    }
    // Ein Flaschenhalter braucht eine Wand, die höher ist als der Halter.
    if (optNum(b.options, 'flaschenhalter', 1) > 0 && b.heightMm < PRACTICE.bottleHolderHeightMm + 10) {
      out.push({
        ruleId: 'V-G-45',
        severity: 'warn',
        subject: { kind: 'panel' },
        values: { hoehe: b.heightMm, halter: PRACTICE.bottleHolderHeightMm },
        fix: { kind: 'growHeight', toMm: PRACTICE.bottleHolderHeightMm + 20 },
        dismissible: true,
      });
    }
    return out;
  },
  anchors: () => [],
  closureRoles: [],
};

// ═══════════════════════════════════════════════════════════════════════════
// 7. Akkordeon-Organizer
// ═══════════════════════════════════════════════════════════════════════════
//
// Recherche: Ziehharmonika-Balg mit mehreren Fachblättern, Faltenband,
// Band-/Klettverschluss. Nächste vorhandene Konstruktion: `fold-multi`
// (Fachblätter + Faltenband) — hier als eigenständiges Produkt mit eigener
// Blattbreite, Balgtiefe und Verschlussvariante.

const ACCORDION: BaseFormDef = {
  id: 'accordion',
  nameKey: 'product.accordion.name',
  descKey: 'product.accordion.desc',
  icon: 'tiered',
  hookKind: 'product',
  builtInClosure: true,
  category: 'aufbewahrung',
  featureKeys: ['product.accordion.f1', 'product.accordion.f2', 'product.accordion.f3'],
  dims: [
    dim('widthMm', 'product.accordion.dim.widthMm', 235, 320, 5),
    dim('heightMm', 'product.accordion.dim.heightMm', 140, 240, 5),
    dim('spineWidthMm', 'product.accordion.dim.spineWidthMm', 23, 50, 1, {
      helpKey: 'product.accordion.dim.spineWidthMm.help',
    }),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 0, 20, 2),
  ],
  options: [
    {
      key: 'faecher',
      labelKey: 'product.accordion.opt.faecher',
      kind: 'count',
      default: 3,
      min: 2,
      max: 5,
      step: 1,
      helpKey: 'product.accordion.opt.faecher.help',
    },
    {
      key: 'verschluss',
      labelKey: 'product.accordion.opt.verschluss',
      kind: 'enum',
      default: 'band',
      options: [
        { value: 'band', labelKey: 'product.accordion.opt.verschluss.band' },
        { value: 'klett', labelKey: 'product.accordion.opt.verschluss.klett' },
      ],
      helpKey: 'product.accordion.opt.verschluss.help',
    },
    KONTRAST_OPT,
  ],
  derive: (b) => b,
  design: (b) => {
    const leaves = optNum(b.options, 'faecher', 3);
    const pleat = PRACTICE.foldLeafPleatMm;
    return {
      form: 'accordion',
      faceW: b.widthMm,
      faceH: b.heightMm,
      spineW: b.spineWidthMm,
      bookW: 2 * b.widthMm + b.spineWidthMm,
      bookH: b.heightMm,
      rightOrigin: b.widthMm + b.spineWidthMm,
      // Geschlossen: der Balg faltet sich auf Bund + 2 Lagen je Blatt.
      closedW: b.widthMm + (leaves - 1) * pleat,
      closedH: b.heightMm,
      closedD: b.spineWidthMm + leaves * pleat,
      faceLeftKey: 'product.accordion.faceLeft',
      faceRightKey: 'product.accordion.faceRight',
      spineKey: 'product.accordion.spine',
      zipEdges: ['none'],
      caps: [],
      silhouette: 'book',
      bulkAgainst: 'spine',
    };
  },
  pieces: (b, ctx) => {
    const d = ACCORDION.design(b);
    const nz = ctx.nz;
    const leaves = optNum(b.options, 'faecher', 3);
    const pleat = PRACTICE.foldLeafPleatMm;
    const out: FormPiece[] = [
      {
        spec: bookPanel('panel-aussen', 'product.accordion.piece.cover', d, nz, 'fabric', 'panel', {
          noteKey: 'note.accordion.cover',
        }),
        faces: 'both' as const,
        toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
      },
    ];
    if (ctx.hasLining) {
      out.push({
        spec: bookPanel('panel-futter', 'product.accordion.piece.lining', d, nz, 'lining', 'lining'),
        faces: 'none' as const,
        toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
      });
    }
    // Fachblätter: etwas kürzer als die Fläche, damit sie im Bund nicht spannen.
    const leafW = Math.max(60, d.faceW - 2 * PRACTICE.edgeMarginMm);
    const leafH = Math.max(60, d.faceH - 2 * PRACTICE.edgeMarginMm);
    out.push({
      spec: cutRect('fachblatt', 'product.accordion.piece.leaf', leafW, leafH, nz, accent(ctx), 'construction', {
        count: leaves,
        noteKey: 'note.accordion.leaf',
      }),
      faces: 'none',
    });
    if (ctx.hasLining) {
      out.push({
        spec: cutRect('fachblatt-futter', 'product.accordion.piece.leafLining', leafW, leafH, nz, 'lining', 'lining', {
          count: leaves,
        }),
        faces: 'none',
      });
    }
    // Balgband: Bund + zwei Falten je Blatt.
    const bandH = d.spineW + 2 * leaves * pleat;
    const cross = [];
    let yy = nz;
    for (let i = 0; i < leaves; i++) {
      yy += pleat;
      cross.push(mm(yy));
      yy += pleat;
      cross.push(mm(yy));
    }
    out.push({
      spec: cutRect('balgband', 'product.accordion.piece.bellows', leafW, bandH, nz, accent(ctx), 'construction', {
        crossLines: cross,
        noteKey: 'note.accordion.bellows',
      }),
      faces: 'none',
    });
    if (optStr(b.options, 'verschluss', 'band') === 'band') {
      out.push({
        spec: cutRect('verschlussband', 'product.accordion.piece.tie', 25 + 2 * nz, 420 + 2 * nz, nz, accent(ctx), 'closure', {
          noteKey: 'note.accordion.tie',
        }),
        faces: 'none',
      });
    }
    return out;
  },
  extraMaterials: (b) => {
    if (optStr(b.options, 'verschluss', 'band') !== 'band') {
      return [
        {
          kind: 'velcro',
          spec: 'klett-25mm',
          labelKey: 'mat.velcro',
          amount: 120,
          unit: 'mm' as const,
          certainty: 'exact' as const,
          basisKey: 'basis.klett',
          basisValues: { laenge: 120 },
        },
      ];
    }
    return [webbingMaterial(420, 25)];
  },
  operations: (_b, ctx) => [
    { kind: 'stitch', dependsOn: [], titleKey: 'product.accordion.op.leaves', values: { anzahl: optNum(ctx.options, 'faecher', 3) } },
    { kind: 'press', dependsOn: [], titleKey: 'product.accordion.op.bellows', values: {} },
  ],
  closeOp: { titleKey: 'product.accordion.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 235 || b.widthMm > 320) out.push(rangeFinding('widthMm', b.widthMm, 235, 320, 'product.accordion.dim.widthMm'));
    if (b.heightMm < 140 || b.heightMm > 240) out.push(rangeFinding('heightMm', b.heightMm, 140, 240, 'product.accordion.dim.heightMm'));
    const leaves = optNum(b.options, 'faecher', 3);
    const depthPerLeaf = b.spineWidthMm / Math.max(1, leaves);
    if (depthPerLeaf < 10) {
      out.push({
        ruleId: 'V-G-46',
        severity: 'warn',
        subject: { kind: 'panel' },
        values: { fach: Math.round(depthPerLeaf), min: 10, blaetter: leaves },
        fix: { kind: 'setSpineWidth', toMm: 10 * leaves },
        dismissible: true,
      });
    }
    return out;
  },
  anchors: (d) => [
    {
      id: 'wrap:center',
      edge: 'wrap',
      x: d.bookW,
      y: Math.round(d.bookH / 2),
      nx: 1,
      ny: 0,
      tx: 0,
      ty: 1,
      zoneLengthMm: Math.round(d.bookH / 3),
      roles: ['tie', 'strap'] as readonly ClosureRole[],
      labelKey: 'anchor.wrap.center',
      position: 'center',
    },
  ],
  closureRoles: ['tie', 'strap'],
};

// ═══════════════════════════════════════════════════════════════════════════
// 8. Roll-Up-Organizer (Werkzeug-/Nadelrolle)
// ═══════════════════════════════════════════════════════════════════════════
//
// Recherche: Matte 19 × 34 cm bis 24 × 44,5 cm, Elastikschlaufen für Kabel/
// Werkzeuge, Nadelkanäle, Bindeband; aufgerollt 8–9 cm Durchmesser.
// Quellen: etsy.com (DebsDaysDesigns, roll-up cord organizer),
// brother-usa.com, seamwork.com (Ari jewelry and cord roll).

const ROLL_ORGANIZER: BaseFormDef = {
  id: 'roll-organizer',
  nameKey: 'product.roll.name',
  descKey: 'product.roll.desc',
  icon: 'roll',
  hookKind: 'product',
  builtInClosure: true,
  category: 'hobby',
  featureKeys: ['product.roll.f1', 'product.roll.f2', 'product.roll.f3'],
  dims: [
    dim('widthMm', 'product.roll.dim.widthMm', 200, 320, 5, {
      helpKey: 'product.roll.dim.widthMm.help',
    }),
    dim('heightMm', 'product.roll.dim.heightMm', 420, 600, 10, {
      helpKey: 'product.roll.dim.heightMm.help',
    }),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 0, 30, 2),
  ],
  options: [
    {
      key: 'kanelleiste',
      labelKey: 'product.roll.opt.kanelleiste',
      kind: 'count',
      default: 2,
      min: 1,
      max: 4,
      step: 1,
      helpKey: 'product.roll.opt.kanelleiste.help',
    },
    {
      key: 'verschluss',
      labelKey: 'product.roll.opt.verschluss',
      kind: 'enum',
      default: 'band',
      options: [
        { value: 'band', labelKey: 'product.roll.opt.verschluss.band' },
        { value: 'kordel', labelKey: 'product.roll.opt.verschluss.kordel' },
      ],
      helpKey: 'product.roll.opt.verschluss.help',
    },
    KONTRAST_OPT,
  ],
  derive: (b) => ({ ...b, spineWidthMm: 0 }),
  design: (b) => {
    // Gerollt wird von der Schmalseite: Durchmesser folgt der Höhe der Matte.
    const d = rollDiameterMm(b.heightMm);
    return {
      form: 'roll-organizer',
      faceW: b.widthMm,
      faceH: b.heightMm,
      spineW: 0,
      bookW: 2 * b.widthMm,
      bookH: b.heightMm,
      rightOrigin: b.widthMm,
      closedW: b.widthMm,
      closedH: d,
      closedD: d,
      faceLeftKey: 'product.roll.faceLeft',
      faceRightKey: 'product.roll.faceRight',
      spineKey: 'product.roll.spine',
      zipEdges: ['none'],
      caps: [],
      silhouette: 'roll',
      bulkAgainst: 'none',
    };
  },
  pieces: (b, ctx) => {
    const d = ROLL_ORGANIZER.design(b);
    const nz = ctx.nz;
    const mat = (id: string, nameKey: LocalizedKey, material: PieceSpec['material'], role: PieceSpec['role']): FormPiece => ({
      spec: cutRect(id, nameKey, d.bookW, d.bookH, nz, material, role, {
        spineLines: [mm(nz + d.faceW)],
        radiusMm: b.cornerRadiusMm,
        noteKey: role === 'panel' ? 'note.roll.mat' : undefined,
      }),
      faces: role === 'lining' ? 'none' : 'both',
      toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
    });
    const out: FormPiece[] = [mat('panel-aussen', 'product.roll.piece.mat', 'fabric', 'panel')];
    if (ctx.hasLining) out.push(mat('panel-futter', 'product.roll.piece.lining', 'lining', 'lining'));
    out.push({
      spec: cutRect('roll-polster', 'product.roll.piece.batting', d.bookW - 20, d.bookH - 20, 0, 'batting', 'construction', {
        certainty: 'estimated',
        noteKey: 'note.roll.batting',
      }),
      faces: 'none',
      toPiece: (x: number, y: number) => ({ x: x + 10, y: y + 10 }),
    });
    // Kanal-Leisten: schmale Stege mit Schlaufen, über die Werkzeuge gelegt
    // werden. Jede Leiste ist ein eigenes Zuschnittteil.
    const strips = optNum(b.options, 'kanelleiste', 2);
    for (let i = 0; i < strips; i++) {
      out.push({
        spec: cutRect(`kanalleiste-${i + 1}`, 'product.roll.piece.channelStrip', d.faceW - 20, 60, nz, accent(ctx), 'construction', {
          noteKey: 'note.roll.strip',
        }),
        faces: 'none',
        toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
      });
    }
    const bandLen = Math.round(Math.PI * rollDiameterMm(b.heightMm) + PRACTICE.rollTieTailMm);
    out.push({
      spec: cutRect('bindeband', 'product.roll.piece.tie', PRACTICE.rollTieWidthMm + 2 * nz, bandLen + 2 * nz, nz, accent(ctx), 'closure', {
        noteKey: 'note.roll.tie',
      }),
      faces: 'none',
      toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
    });
    return out;
  },
  extraMaterials: (b) => {
    const bandLen = Math.round(Math.PI * rollDiameterMm(b.heightMm) + PRACTICE.rollTieTailMm);
    const strips = optNum(b.options, 'kanelleiste', 2);
    return [webbingMaterial(bandLen, PRACTICE.rollTieWidthMm), elasticMaterial(strips * (b.widthMm - 20) * 2, 15 * strips)];
  },
  operations: (_b, ctx) => {
    const strips = optNum(ctx.options, 'kanelleiste', 2);
    return [
      { kind: 'fuse', dependsOn: [], titleKey: 'product.roll.op.pad', values: {} },
      { kind: 'stitch', dependsOn: [], titleKey: 'product.roll.op.strips', values: { leisten: strips } },
      { kind: 'thread-elastic', dependsOn: [], titleKey: 'product.roll.op.elastic', values: { leisten: strips } },
    ];
  },
  closeOp: { titleKey: 'product.roll.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 200 || b.widthMm > 320) out.push(rangeFinding('widthMm', b.widthMm, 200, 320, 'product.roll.dim.widthMm'));
    if (b.heightMm < 420 || b.heightMm > 600) out.push(rangeFinding('heightMm', b.heightMm, 420, 600, 'product.roll.dim.heightMm'));
    const strips = optNum(b.options, 'kanelleiste', 2);
    if (strips * 70 > b.heightMm - 60) {
      out.push({
        ruleId: 'V-G-47',
        severity: 'warn',
        subject: { kind: 'panel' },
        values: { leisten: strips, versatz: strips * 70, frei: Math.round(b.heightMm - 60) },
        fix: { kind: 'setParam', moduleId: '', key: '', value: 0 },
        dismissible: true,
      });
    }
    return out;
  },
  anchors: (d) => [
    {
      id: 'wrap:center',
      edge: 'wrap',
      x: d.bookW,
      y: Math.round(d.bookH / 2),
      nx: 1,
      ny: 0,
      tx: 0,
      ty: 1,
      zoneLengthMm: Math.round(d.bookH / 3),
      roles: ['tie', 'strap'] as readonly ClosureRole[],
      labelKey: 'anchor.wrap.center',
      position: 'center',
    },
  ],
  closureRoles: ['tie', 'strap'],
};

export const PRODUCT_FORMS_B: readonly BaseFormDef[] = [BOXY_POUCH, BAG_INSERT, ACCORDION, ROLL_ORGANIZER];

export { BOXY_POUCH, BAG_INSERT, ACCORDION, ROLL_ORGANIZER };

export type { BaseFormId, DesignView };
void optBool;
