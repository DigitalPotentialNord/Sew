/**
 * Produktformen, Gruppe C — Hobby & Zweck.
 *
 * 9.  Art Portfolio   (RV-Mappe, Stifthalter, Papierfach)
 * 10. Craft-Organizer (Nadelkanäle, Scherentasche, Zubehör)
 * 11. Reise-Wallet    (Passfach, Kartensteckfächer, RV-Sicherheitsfach)
 * 12. Lunch-Organizer (Isolierlage, flacher Boden, Tragegriff)
 *
 * Recherche und Maße: docs/product/template-library-redesign.md §4.
 * Reine Funktionen, kein React, kein DOM, keine Zeit, kein Zufall.
 */
import { mm } from './geometry';
import { PRACTICE } from './practice';
import type { BaseFormId, ClosureRole, ExtraMaterial, Finding, OpSpec } from './types';
import type { BaseFormDef, FormPiece } from './form-types';
import {
  cutRect,
  optNum,
  optStr,
  rangeFinding,
  standardZipLengthMm,
  webbingMaterial,
  zipMaterial,
} from './form-parts';
import { bookPanel, dim, KONTRAST, accent } from './product-forms-a';

// ═══════════════════════════════════════════════════════════════════════════
// 9. Art Portfolio
// ═══════════════════════════════════════════════════════════════════════════
//
// Recherche: RV-Mappe mit 3-seitigem Umlauf, verstärkten Deckeln,
// Stifthalterschlaufen und Papierfach; Formate A4 (240 × 320) und A3
// (300 × 400). Quelle: übliche Portfolio-Patterns (Mappe mit Umlauf-RV);
// die Formatmaße sind Papiernormmaße (DIN 476), keine Modeangaben.

const ART_PORTFOLIO: BaseFormDef = {
  id: 'art-portfolio',
  nameKey: 'product.portfolio.name',
  descKey: 'product.portfolio.desc',
  icon: 'brush',
  hookKind: 'product',
  builtInClosure: true,
  category: 'hobby',
  featureKeys: ['product.portfolio.f1', 'product.portfolio.f2', 'product.portfolio.f3'],
  dims: [
    dim('widthMm', 'product.portfolio.dim.widthMm', 240, 340, 10, {
      helpKey: 'product.portfolio.dim.widthMm.help',
    }),
    dim('heightMm', 'product.portfolio.dim.heightMm', 320, 470, 10, {
      helpKey: 'product.portfolio.dim.heightMm.help',
    }),
    dim('spineWidthMm', 'product.portfolio.dim.spineWidthMm', 16, 50, 1),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 0, 20, 2),
  ],
  options: [
    {
      key: 'format',
      labelKey: 'product.portfolio.opt.format',
      kind: 'enum',
      default: 'a4',
      options: [
        { value: 'a4', labelKey: 'product.portfolio.opt.format.a4' },
        { value: 'a3', labelKey: 'product.portfolio.opt.format.a3' },
      ],
      helpKey: 'product.portfolio.opt.format.help',
    },
    {
      key: 'verstaerkung',
      labelKey: 'product.portfolio.opt.verstaerkung',
      kind: 'enum',
      default: 'einlage',
      options: [
        { value: 'einlage', labelKey: 'product.portfolio.opt.verstaerkung.einlage' },
        { value: 'keine', labelKey: 'product.portfolio.opt.verstaerkung.keine' },
      ],
      helpKey: 'product.portfolio.opt.verstaerkung.help',
    },
    KONTRAST,
  ],
  derive: (b) => b,
  design: (b) => ({
    form: 'art-portfolio',
    faceW: b.widthMm,
    faceH: b.heightMm,
    spineW: b.spineWidthMm,
    bookW: 2 * b.widthMm + b.spineWidthMm,
    bookH: b.heightMm,
    rightOrigin: b.widthMm + b.spineWidthMm,
    closedW: b.widthMm,
    closedH: b.heightMm,
    closedD: b.spineWidthMm,
    faceLeftKey: 'product.portfolio.faceLeft',
    faceRightKey: 'product.portfolio.faceRight',
    spineKey: 'product.portfolio.spine',
    zipEdges: ['perimeter'],
    caps: [],
    silhouette: 'flat',
    bulkAgainst: 'spine',
  }),
  pieces: (b, ctx) => {
    const d = ART_PORTFOLIO.design(b);
    const nz = ctx.nz;
    const out: FormPiece[] = [
      {
        spec: bookPanel('panel-aussen', 'product.portfolio.piece.cover', d, nz, 'fabric', 'panel', {
          noteKey: 'note.portfolio.cover',
          zipV: [mm(nz), mm(nz + d.bookH)],
        }),
        faces: 'both' as const,
        toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
      },
    ];
    if (ctx.hasLining) {
      out.push({
        spec: bookPanel('panel-futter', 'product.portfolio.piece.lining', d, nz, 'lining', 'lining'),
        faces: 'none' as const,
        toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
      });
    }
    // Deckelversteifung: zwei Platten, nicht eine durchgehende — sonst knickt
    // die Mappe nicht am Bund.
    if (optStr(b.options, 'verstaerkung', 'einlage') === 'einlage') {
      for (const [id, key] of [
        ['deckelplatte-links', 'product.portfolio.piece.board'],
        ['deckelplatte-rechts', 'product.portfolio.piece.board'],
      ] as const) {
        out.push({
          spec: cutRect(id, key, d.faceW - 20, d.faceH - 20, 0, 'interfacing', 'stabilizer', {
            certainty: 'estimated',
            noteKey: 'note.portfolio.board',
          }),
          faces: 'none',
          toPiece: (x: number, y: number) => ({ x: x + 10, y: y + 10 }),
        });
      }
    }
    // Stifthalter-Leiste (linke Fläche) — ein Teil mit Faltkante.
    out.push({
      spec: cutRect('stiftleiste', 'product.portfolio.piece.pencilBand', d.faceW - 20, 90, nz, accent(ctx), 'construction', {
        foldEdge: 'top',
        noteKey: 'note.portfolio.pencil',
      }),
      faces: 'none',
      toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
    });
    // Papierfach: drei Wände, offen nach oben, diagonal geschnitten.
    out.push({
      spec: cutRect('papierfach-wand', 'product.portfolio.piece.paperPocket', d.faceW - 30, Math.round(d.faceH * 0.55), nz, accent(ctx), 'construction', {
        noteKey: 'note.portfolio.paper',
      }),
      faces: 'none',
      toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
    });
    return out;
  },
  extraMaterials: (b) => {
    const d = ART_PORTFOLIO.design(b);
    // Dreiseitiger Umlauf: eine Längskante + zwei Stirnkanten.
    return [zipMaterial(Math.round(d.bookW + 2 * d.bookH))];
  },
  operations: (b) => {
    const d = ART_PORTFOLIO.design(b);
    const ops: OpSpec[] = [
      { kind: 'install-zip', dependsOn: [], titleKey: 'product.portfolio.op.zip', values: { laenge: standardZipLengthMm(d.bookW + 2 * d.bookH) } },
      { kind: 'stitch', dependsOn: [], titleKey: 'product.portfolio.op.pencil', values: {} },
    ];
    if (optStr(b.options, 'verstaerkung', 'einlage') === 'einlage') {
      ops.push({ kind: 'fuse', dependsOn: [], titleKey: 'product.portfolio.op.board', values: { platten: 2 } });
    }
    return ops;
  },
  closeOp: { titleKey: 'product.portfolio.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 240 || b.widthMm > 340) out.push(rangeFinding('widthMm', b.widthMm, 240, 340, 'product.portfolio.dim.widthMm'));
    if (b.heightMm < 320 || b.heightMm > 470) out.push(rangeFinding('heightMm', b.heightMm, 320, 470, 'product.portfolio.dim.heightMm'));
    const format = optStr(b.options, 'format', 'a4');
    const need = format === 'a3' ? { w: 297, h: 420 } : { w: 210, h: 297 };
    if (b.heightMm < need.h + 20) {
      out.push({
        ruleId: 'V-G-48',
        severity: 'error',
        subject: { kind: 'panel' },
        values: { format, hoehe: b.heightMm, min: need.h + 20 },
        fix: { kind: 'growHeight', toMm: need.h + 30 },
        dismissible: false,
      });
    }
    if (b.widthMm < need.w + 20) {
      out.push({
        ruleId: 'V-G-49',
        severity: 'error',
        subject: { kind: 'panel' },
        values: { format, breite: b.widthMm, min: need.w + 20 },
        fix: { kind: 'widenBase', toMm: need.w + 30 },
        dismissible: false,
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
// 10. Craft-Organizer
// ═══════════════════════════════════════════════════════════════════════════
//
// Recherche: Buchform mit Nadelkanälen, Scherentasche, Maßbandhalter,
// Zubehör-RV-Fach. Die Module M06 (Nadelkanal), M16 (Schere), M15 (Maßband)
// und M14 (Zubehör) sind vorhanden; die Form setzt die nötigen Zonen und
// Prüfungen, damit die Vorlage vollständig belegt werden kann.

const CRAFT_CASE: BaseFormDef = {
  id: 'craft-case',
  nameKey: 'product.craft.name',
  descKey: 'product.craft.desc',
  icon: 'channel',
  hookKind: 'product',
  // Bindeband liegt im Zuschnitt (kein Snap-on-Modul) — Verschluss ist eingebaut.
  builtInClosure: true,
  category: 'hobby',
  featureKeys: ['product.craft.f1', 'product.craft.f2', 'product.craft.f3'],
  dims: [
    dim('widthMm', 'product.craft.dim.widthMm', 220, 300, 5),
    dim('heightMm', 'product.craft.dim.heightMm', 245, 360, 5, {
      helpKey: 'product.craft.dim.heightMm.help',
    }),
    dim('spineWidthMm', 'product.craft.dim.spineWidthMm', 30, 80, 2),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 0, 24, 2),
  ],
  options: [
    {
      key: 'nadellaenge',
      labelKey: 'product.craft.opt.nadellaenge',
      kind: 'enum',
      default: 'lang',
      options: [
        { value: 'kurz', labelKey: 'product.craft.opt.nadellaenge.kurz' },
        { value: 'lang', labelKey: 'product.craft.opt.nadellaenge.lang' },
      ],
      helpKey: 'product.craft.opt.nadellaenge.help',
    },
    {
      key: 'schere',
      labelKey: 'product.craft.opt.schere',
      kind: 'bool',
      default: true,
      helpKey: 'product.craft.opt.schere.help',
    },
    KONTRAST,
  ],
  derive: (b) => b,
  design: (b) => ({
    form: 'craft-case',
    faceW: b.widthMm,
    faceH: b.heightMm,
    spineW: b.spineWidthMm,
    bookW: 2 * b.widthMm + b.spineWidthMm,
    bookH: b.heightMm,
    rightOrigin: b.widthMm + b.spineWidthMm,
    closedW: b.widthMm,
    closedH: b.heightMm,
    closedD: b.spineWidthMm,
    faceLeftKey: 'product.craft.faceLeft',
    faceRightKey: 'product.craft.faceRight',
    spineKey: 'product.craft.spine',
    zipEdges: ['none'],
    caps: [],
    silhouette: 'book',
    bulkAgainst: 'spine',
  }),
  pieces: (b, ctx) => {
    const d = CRAFT_CASE.design(b);
    const nz = ctx.nz;
    const out: FormPiece[] = [
      {
        spec: bookPanel('panel-aussen', 'product.craft.piece.cover', d, nz, 'fabric', 'panel', {
          noteKey: 'note.craft.cover',
        }),
        faces: 'both' as const,
        toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
      },
    ];
    if (ctx.hasLining) {
      out.push({
        spec: bookPanel('panel-futter', 'product.craft.piece.lining', d, nz, 'lining', 'lining'),
        faces: 'none' as const,
        toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
      });
    }
    // durchgehende Verstärkung: Nadelkanäle brauchen stabile Unterlage.
    out.push({
      spec: cutRect('ruecken-einlage', 'product.craft.piece.backInterfacing', d.bookW - 20, d.bookH - 20, 0, 'interfacing', 'stabilizer', {
        certainty: 'estimated',
        noteKey: 'note.einlage',
      }),
      faces: 'none',
      toPiece: (x: number, y: number) => ({ x: x + 10, y: y + 10 }),
    });
    // Bindeband: die Mappe wird mit einem breiten Band verschlossen, das
    // um den Rücken läuft. Der Verschluss ist damit Teil des Zuschnitts —
    // kein Modul, das man vergessen kann.
    // Ein Band, das den Rücken EINMAL umläuft: Höhe + Bund + Zugabe zum
    // Verknoten. (Vorher stand hier 2 · (Höhe + Bund) — das ergab ein 1 Meter
    // langes Band für eine 260 mm breite Mappe.)
    const bandLen = d.bookH + d.spineW + PRACTICE.rollTieTailMm;
    out.push({
      spec: cutRect('bindeband', 'product.craft.piece.tie', PRACTICE.rollTieWidthMm + 2 * nz, bandLen + 2 * nz, nz, accent(ctx), 'closure', {
        noteKey: 'note.craft.tie',
      }),
      faces: 'none',
      toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
    });
    if (b.options?.schere !== false) {
      out.push({
        spec: cutRect('scherentasche', 'product.craft.piece.scissorsPocket', 100, 210, nz, accent(ctx), 'construction', {
          noteKey: 'note.craft.scissors',
        }),
        faces: 'none',
        toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
      });
    }
    return out;
  },
  extraMaterials: (b) => {
    const d = CRAFT_CASE.design(b);
    const bandLen = d.bookH + d.spineW + PRACTICE.rollTieTailMm;
    return [webbingMaterial(bandLen, PRACTICE.rollTieWidthMm)];
  },
  operations: (b) => {
    const ops: OpSpec[] = [
      { kind: 'fuse', dependsOn: [], titleKey: 'product.craft.op.fuse', values: {} },
      { kind: 'stitch', dependsOn: [], titleKey: 'product.craft.op.tie', values: {} },
      { kind: 'stitch', dependsOn: [], titleKey: 'product.craft.op.channels', values: { laenge: optStr(b.options, 'nadellaenge', 'lang') === 'lang' ? 200 : 150 } },
    ];
    if (b.options?.schere !== false) {
      ops.push({ kind: 'stitch', dependsOn: [], titleKey: 'product.craft.op.scissors', values: {} });
    }
    return ops;
  },
  closeOp: { titleKey: 'product.craft.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 220 || b.widthMm > 300) out.push(rangeFinding('widthMm', b.widthMm, 220, 300, 'product.craft.dim.widthMm'));
    if (b.heightMm < 245 || b.heightMm > 360) out.push(rangeFinding('heightMm', b.heightMm, 245, 360, 'product.craft.dim.heightMm'));
    const needle = optStr(b.options, 'nadellaenge', 'lang') === 'lang' ? 200 : 150;
    if (needle + 20 > b.heightMm) {
      out.push({
        ruleId: 'V-G-50',
        severity: 'error',
        subject: { kind: 'panel' },
        values: { nadel: needle, hoehe: b.heightMm, min: needle + 20 },
        fix: { kind: 'growHeight', toMm: needle + 30 },
        dismissible: false,
      });
    }
    return out;
  },
  anchors: (d) => [
    { id: 'top:handle', edge: 'top', x: Math.round(d.faceW / 2), y: 0, nx: 0, ny: -1, tx: 1, ty: 0, zoneLengthMm: Math.round(d.faceW / 3), roles: ['handle'] as readonly ClosureRole[], labelKey: 'anchor.top.back', position: 'center' },
    { id: 'fore-right:center', edge: 'fore-right', x: d.bookW, y: Math.round(d.bookH / 2), nx: 1, ny: 0, tx: 0, ty: 1, zoneLengthMm: Math.round(d.bookH / 3), roles: ['strap', 'snap', 'tie'] as readonly ClosureRole[], labelKey: 'anchor.fore-right.center', position: 'center' },
  ],
  closureRoles: ['handle', 'strap', 'snap', 'tie'],
};

// ═══════════════════════════════════════════════════════════════════════════
// 11. Reise-Wallet
// ═══════════════════════════════════════════════════════════════════════════
//
// Recherche: Mappe mit Passfach, Kartensteckfächern, RV-Sicherheitsfach.
// Passmaß: ICAO 9303 (125 × 88 mm) — Normmaß, nicht Modeangabe.
// Quelle: Reise-Wallet-Patterns; die Fachmaße folgen dem Normformat.

const TRAVEL_WALLET: BaseFormDef = {
  id: 'travel-wallet',
  nameKey: 'product.wallet.name',
  descKey: 'product.wallet.desc',
  icon: 'wallet',
  hookKind: 'product',
  builtInClosure: true,
  category: 'reise',
  featureKeys: ['product.wallet.f1', 'product.wallet.f2', 'product.wallet.f3'],
  dims: [
    dim('widthMm', 'product.wallet.dim.widthMm', 190, 270, 5),
    dim('heightMm', 'product.wallet.dim.heightMm', 130, 200, 5, {
      helpKey: 'product.wallet.dim.heightMm.help',
    }),
    dim('spineWidthMm', 'product.wallet.dim.spineWidthMm', 15, 30, 1),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 0, 20, 2),
  ],
  options: [
    {
      key: 'kartenfaecher',
      labelKey: 'product.wallet.opt.kartenfaecher',
      kind: 'count',
      default: 4,
      min: 2,
      max: 8,
      step: 1,
      helpKey: 'product.wallet.opt.kartenfaecher.help',
    },
    {
      key: 'passfach',
      labelKey: 'product.wallet.opt.passfach',
      kind: 'bool',
      default: true,
      helpKey: 'product.wallet.opt.passfach.help',
    },
    KONTRAST,
  ],
  derive: (b) => b,
  design: (b) => ({
    form: 'travel-wallet',
    faceW: b.widthMm,
    faceH: b.heightMm,
    spineW: b.spineWidthMm,
    bookW: 2 * b.widthMm + b.spineWidthMm,
    bookH: b.heightMm,
    rightOrigin: b.widthMm + b.spineWidthMm,
    closedW: b.widthMm,
    closedH: b.heightMm,
    closedD: b.spineWidthMm,
    faceLeftKey: 'product.wallet.faceLeft',
    faceRightKey: 'product.wallet.faceRight',
    spineKey: 'product.wallet.spine',
    zipEdges: ['perimeter'],
    caps: [],
    silhouette: 'book',
    bulkAgainst: 'spine',
  }),
  pieces: (b, ctx) => {
    const d = TRAVEL_WALLET.design(b);
    const nz = ctx.nz;
    const out: FormPiece[] = [
      {
        spec: bookPanel('panel-aussen', 'product.wallet.piece.body', d, nz, 'fabric', 'panel', {
          noteKey: 'note.wallet.body',
        }),
        faces: 'both' as const,
        toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
      },
    ];
    if (ctx.hasLining) {
      out.push({
        spec: bookPanel('panel-futter', 'product.wallet.piece.lining', d, nz, 'lining', 'lining'),
        faces: 'none' as const,
        toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
      });
    }
    if (b.options?.passfach !== false) {
      const pw = PRACTICE.passportMm.w + 2 * PRACTICE.passportClearanceMm;
      const ph = PRACTICE.passportMm.h + 2 * PRACTICE.passportClearanceMm;
      out.push({
        spec: cutRect('passfach', 'product.wallet.piece.passport', pw, ph, nz, accent(ctx), 'construction', {
          foldEdge: 'bottom',
          noteKey: 'note.wallet.passport',
        }),
        faces: 'none',
        toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
      });
    }
    const cards = optNum(b.options, 'kartenfaecher', 4);
    // Kartensteckfächer: eine gestaffelte Leiste, Höhe folgt der Fachzahl.
    const stackH = Math.round(cards * 16 + 20);
    out.push({
      spec: cutRect('kartenleiste', 'product.wallet.piece.cardStack', Math.round(d.faceW * 0.62), stackH, nz, accent(ctx), 'construction', {
        noteKey: 'note.wallet.cards',
      }),
      faces: 'none',
      toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
    });
    out.push({
      spec: cutRect('rv-fach', 'product.wallet.piece.zipPocket', Math.round(d.faceW * 0.62), 110, nz, accent(ctx), 'construction', {
        noteKey: 'note.wallet.zip',
      }),
      faces: 'none',
      toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
    });
    return out;
  },
  extraMaterials: (b) => [zipMaterial(Math.round(b.widthMm * 0.62))],
  operations: (b) => [
    { kind: 'install-zip', dependsOn: [], titleKey: 'product.wallet.op.zip', values: { laenge: standardZipLengthMm(b.widthMm * 0.62) } },
    { kind: 'stitch', dependsOn: [], titleKey: 'product.wallet.op.cards', values: { anzahl: optNum(b.options, 'kartenfaecher', 4) } },
  ],
  closeOp: { titleKey: 'product.wallet.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 190 || b.widthMm > 270) out.push(rangeFinding('widthMm', b.widthMm, 190, 270, 'product.wallet.dim.widthMm'));
    if (b.heightMm < 130 || b.heightMm > 200) out.push(rangeFinding('heightMm', b.heightMm, 130, 200, 'product.wallet.dim.heightMm'));
    if (b.options?.passfach !== false) {
      const needH = PRACTICE.passportMm.h + 2 * PRACTICE.passportClearanceMm + 20;
      const needW = PRACTICE.passportMm.w + 2 * PRACTICE.passportClearanceMm + 20;
      if (b.heightMm < needH || b.widthMm < needW) {
        out.push({
          ruleId: 'V-G-51',
          severity: 'error',
          subject: { kind: 'panel' },
          values: { breite: b.widthMm, hoehe: b.heightMm, minBreite: needW, minHoehe: needH },
          fix: b.heightMm < needH ? { kind: 'growHeight', toMm: needH } : { kind: 'widenBase', toMm: needW },
          dismissible: false,
        });
      }
    }
    return out;
  },
  anchors: () => [],
  closureRoles: [],
};

// ═══════════════════════════════════════════════════════════════════════════
// 12. Lunch-Organizer
// ═══════════════════════════════════════════════════════════════════════════
//
// Recherche: Volumenbeutel mit flachem Boden, Isolierlage, Tragegriff.
// Isolierung ist im Datenmodell kein eigenes Material; sie wird als
// `batting`-Lage plus `vinyl`-Futter modelliert (dokumentierte Grenze).
// Maße: Brotdose 60 mm Innenhöhe + Isolierlage + Griff.

const LUNCH_BAG: BaseFormDef = {
  id: 'lunch-bag',
  nameKey: 'product.lunch.name',
  descKey: 'product.lunch.desc',
  icon: 'pouch',
  hookKind: 'product',
  builtInClosure: true,
  category: 'alltag',
  featureKeys: ['product.lunch.f1', 'product.lunch.f2', 'product.lunch.f3'],
  dims: [
    dim('widthMm', 'product.lunch.dim.widthMm', 220, 300, 5),
    dim('heightMm', 'product.lunch.dim.heightMm', 140, 240, 5),
    dim('spineWidthMm', 'product.lunch.dim.spineWidthMm', 100, 180, 5, {
      helpKey: 'product.lunch.dim.spineWidthMm.help',
    }),
    dim('cornerRadiusMm', 'form.dim.cornerRadiusMm', 0, 20, 2),
  ],
  options: [
    {
      key: 'isolierung',
      labelKey: 'product.lunch.opt.isolierung',
      kind: 'bool',
      default: true,
      helpKey: 'product.lunch.opt.isolierung.help',
    },
    {
      key: 'griff',
      labelKey: 'product.lunch.opt.griff',
      kind: 'enum',
      default: 'tragegriff',
      options: [
        { value: 'tragegriff', labelKey: 'product.lunch.opt.griff.tragegriff' },
        { value: 'keiner', labelKey: 'product.lunch.opt.griff.keiner' },
      ],
      helpKey: 'product.lunch.opt.griff.help',
    },
    KONTRAST,
  ],
  derive: (b) => b,
  design: (b) => ({
    form: 'lunch-bag',
    faceW: b.widthMm,
    faceH: b.heightMm,
    spineW: b.spineWidthMm,
    bookW: 2 * b.widthMm + b.spineWidthMm,
    bookH: b.heightMm,
    rightOrigin: b.widthMm + b.spineWidthMm,
    closedW: b.widthMm,
    // Der Bundstreifen ist der BODEN: er gibt die Standtiefe, er addiert keine
    // Höhe. Die Fläche H ist die fertige Höhe des Beutels (Brotbox + Griff).
    closedH: b.heightMm,
    closedD: b.spineWidthMm,
    faceLeftKey: 'product.lunch.faceLeft',
    faceRightKey: 'product.lunch.faceRight',
    spineKey: 'product.lunch.spine',
    zipEdges: ['top'],
    caps: [],
    silhouette: 'box',
    bulkAgainst: 'spine',
  }),
  pieces: (b, ctx) => {
    const d = LUNCH_BAG.design(b);
    const nz = ctx.nz;
    const S = d.spineW;
    const insulated = b.options?.isolierung !== false;
    // Lunch-Organizer = zwei Flächen + Bundstreifen + Isolierlage.
    // Die Isolierung sitzt ZWISCHEN Außenstoff und Futter der Flächen und des
    // Bundstreifens, nicht als eigene Tasche. `batting` ist die vorhandene
    // Materialart; eine echte Thermolage ist im Datenmodell nicht abgebildet
    // (dokumentierte Grenze). Das Futter wird als `vinyl` geführt, weil es
    // abwischbar sein muss.
    const linMat = insulated ? ('vinyl' as const) : ('lining' as const);
    const out: FormPiece[] = [
      {
        spec: cutRect('panel-aussen', 'product.lunch.piece.body', d.faceW, d.faceH, nz, 'fabric', 'panel', {
          noteKey: 'note.lunch.body',
          zipH: [mm(nz)],
        }),
        faces: 'left',
        toPiece: (x: number, y: number) => ({ x: x + nz, y: y + nz }),
      },
      {
        spec: cutRect('ruecken-aussen', 'product.lunch.piece.back', d.faceW, d.faceH, nz, 'fabric', 'panel', {
          noteKey: 'note.lunch.back',
          zipH: [mm(nz)],
        }),
        faces: 'right',
        toPiece: (x: number, y: number) => ({ x: x - d.rightOrigin + nz, y: y + nz }),
      },
      {
        // Bodenstreifen: er gibt die Standtiefe und trägt die Isolierlage.
        spec: cutRect('bodenstreifen', 'product.lunch.piece.gusset', d.faceW + 2 * S, S, nz, accent(ctx), 'construction', {
          spineLines: [mm(nz + S), mm(nz + S + d.faceW)],
          noteKey: 'note.lunch.gusset',
        }),
        faces: 'none',
      },
    ];
    if (ctx.hasLining) {
      out.push(
        { spec: cutRect('panel-futter', 'product.lunch.piece.lining', d.faceW, d.faceH, nz, linMat, 'lining', { noteKey: insulated ? 'note.lunch.iso' : undefined }), faces: 'none' },
        { spec: cutRect('ruecken-futter', 'product.lunch.piece.lining', d.faceW, d.faceH, nz, linMat, 'lining'), faces: 'none' },
        { spec: cutRect('bodenstreifen-futter', 'product.lunch.piece.gussetLining', d.faceW + 2 * S, S, nz, linMat, 'lining'), faces: 'none' },
      );
    }
    if (insulated) {
      // Drei Isolierlagen: zwei Flächen + Boden. Sie werden mitgefasst, nicht
      // aufgeklebt — sonst löst sich die Lage beim Waschen.
      out.push(
        {
          spec: cutRect('isolierlage-vorn', 'product.lunch.piece.insulation', d.faceW - 20, d.faceH - 20, 0, 'batting', 'construction', {
            certainty: 'estimated',
            noteKey: 'note.lunch.insulation',
          }),
          faces: 'none',
          toPiece: (x, y) => ({ x: x + 10, y: y + 10 }),
        },
        {
          spec: cutRect('isolierlage-hinten', 'product.lunch.piece.insulation', d.faceW - 20, d.faceH - 20, 0, 'batting', 'construction', {
            certainty: 'estimated',
          }),
          faces: 'none',
          toPiece: (x, y) => ({ x: x + 10, y: y + 10 }),
        },
        {
          spec: cutRect('isolierlage-boden', 'product.lunch.piece.insulation', d.faceW + 2 * S - 20, S - 20, 0, 'batting', 'construction', {
            certainty: 'estimated',
          }),
          faces: 'none',
          toPiece: (x, y) => ({ x: x + 10, y: y + 10 }),
        },
      );
    }
    if (optStr(b.options, 'griff', 'tragegriff') === 'tragegriff') {
      out.push({
        spec: cutRect('tragegriff', 'product.lunch.piece.handle', 300, 2 * 30 + 2 * nz, nz, accent(ctx), 'closure', {
          noteKey: 'note.lunch.handle',
        }),
        faces: 'none',
      });
    }
    return out;
  },
  extraMaterials: (b) => {
    // Einkauf und Anleitung müssen dieselbe Zahl nennen. Die Anleitung nennt
    // die handelsübliche Länge (standardZipLengthMm), also muss die
    // Einkaufsliste mindestens diese Länge enthalten — vorher stand hier die
    // reine Öffnung, 36 mm zu wenig.
    const out: ExtraMaterial[] = [zipMaterial(standardZipLengthMm(b.widthMm))];
    if (optStr(b.options, 'griff', 'tragegriff') === 'tragegriff') {
      out.push(webbingMaterial(300, 30));
    }
    return out;
  },
  operations: (b) => {
    const ops: OpSpec[] = [];
    if (b.options?.isolierung !== false) {
      ops.push({ kind: 'fuse', dependsOn: [], titleKey: 'product.lunch.op.insulate', values: { staerke: PRACTICE.insulationMm } });
    }
    ops.push({ kind: 'stitch', dependsOn: [], titleKey: 'product.lunch.op.gusset', values: { tiefe: b.spineWidthMm } });
    ops.push({ kind: 'install-zip', dependsOn: [], titleKey: 'product.lunch.op.zip', values: { laenge: standardZipLengthMm(b.widthMm) } });
    if (optStr(b.options, 'griff', 'tragegriff') === 'tragegriff') {
      ops.push({ kind: 'insert-strap', dependsOn: [], titleKey: 'product.lunch.op.handle', values: { laenge: 260 } });
    }
    return ops;
  },
  closeOp: { titleKey: 'product.lunch.op.close', values: {} },
  validate: (b) => {
    const out: Finding[] = [];
    if (b.widthMm < 220 || b.widthMm > 300) out.push(rangeFinding('widthMm', b.widthMm, 220, 300, 'product.lunch.dim.widthMm'));
    if (b.heightMm < 140 || b.heightMm > 240) out.push(rangeFinding('heightMm', b.heightMm, 140, 240, 'product.lunch.dim.heightMm'));
    if (b.spineWidthMm < 100 || b.spineWidthMm > 180) out.push(rangeFinding('spineWidthMm', b.spineWidthMm, 100, 180, 'product.lunch.dim.spineWidthMm'));
    // Eine Brotdose ist 60 mm hoch; darunter ist das Produkt nutzlos.
    // Die Innenhöhe ist die Flächenhöhe minus zweimal Futter/Isolierlage
    // (`PRACTICE.insulationMm` je Seite) — nicht minus Bundtiefe.
    const innerH = b.heightMm - 2 * PRACTICE.insulationMm - 4;
    if (innerH < PRACTICE.lunchBoxHeightMm + 10) {
      out.push({
        ruleId: 'V-G-52',
        severity: 'error',
        subject: { kind: 'panel' },
        values: { innen: Math.round(innerH), min: PRACTICE.lunchBoxHeightMm + 10 },
        fix: { kind: 'growHeight', toMm: PRACTICE.lunchBoxHeightMm + 10 + 2 * PRACTICE.insulationMm + 4 },
        dismissible: false,
      });
    }
    return out;
  },
  anchors: (d) => [
    { id: 'top:handle', edge: 'top', x: Math.round(d.faceW / 2), y: 0, nx: 0, ny: -1, tx: 1, ty: 0, zoneLengthMm: Math.round(d.faceW / 3), roles: ['handle'] as readonly ClosureRole[], labelKey: 'anchor.top.back', position: 'center' },
  ],
  closureRoles: ['handle'],
};

export const PRODUCT_FORMS_C: readonly BaseFormDef[] = [ART_PORTFOLIO, CRAFT_CASE, TRAVEL_WALLET, LUNCH_BAG];

export { ART_PORTFOLIO, CRAFT_CASE, TRAVEL_WALLET, LUNCH_BAG };

export type { BaseFormId };
void cutRect;
