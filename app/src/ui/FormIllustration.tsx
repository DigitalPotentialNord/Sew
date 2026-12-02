/**
 * Illustration einer Grundvorlage (Grundform): geschlossenes Etui + aufgeklappte
 * Fläche.
 *
 * Kein Symbol und kein Stockbild: beide Zustände entstehen aus den echten
 * Konstruktionsdaten der Grundform (`defaultDimsFor(id)` → `designView(base)`):
 *
 *  - Geschlossen: `design.closedW/H/D`, `design.silhouette`, `design.zipEdges`,
 *    `design.caps` und die Formoptionen (Klappenart, Fächer, Trenner, RV-Lage).
 *  - Geöffnet: die echte Design-Fläche (2 × Innenfläche + Mittelzone) mit
 *    Falzlinien, Nutzflächen, Reißverschlusskanten, Stirndeckeln und Klappe —
 *    dieselben Elemente, die der Canvas zeichnet.
 *
 * Gezeichnet wird in Millimetern. `vector-effect: non-scaling-stroke` hält die
 * Strichstärke unabhängig von der Kartengröße konstant, damit die Form auch in
 * der kompakten Galerie erkennbar bleibt.
 */
import { useMemo, type JSX } from 'react';
import type { ProjectBase } from '../core/construction';
import { defaultDimsFor, designView, flapHeight, optNum, optStr, type DesignView } from '../core/forms';
import { PRACTICE } from '../core/practice';
import type { BaseFormId } from '../core/types';
import { t } from '../i18n/de';

// Farben aus den Design-Tokens des Ateliers (wie Canvas/FoldedPreview).
const INK = '#6f6555';
const INK_SOFT = '#a89a82';
const STITCH = '#b7a98e';
const FABRIC = '#f1e6cf';
const FABRIC_EDGE = '#e2d3b4';
const LINING = '#f7efdd';
const ZIP = '#8c7a5a';
const SNAP = '#b89860';
const PAPER = '#f8f1e3';

/** Strichstärken in Wirt-Einheiten (dank non-scaling-stroke größenunabhängig). */
const OUTLINE = 1.15;
const DETAIL = 0.85;
const FINE = 0.65;
const VE = 'non-scaling-stroke' as const;

/** Kartenfläche der Illustration (geschlossene und geöffnete Ansicht). */
const VB = { w: 320, h: 156 } as const;
const CLOSED_BOX = { x: 8, y: 28, w: 106, h: 120 } as const;
const OPEN_BOX = { x: 126, y: 28, w: 186, h: 120 } as const;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Abgerundetes Rechteck als Pfad (alle Ecken). */
function rrect(x: number, y: number, w: number, h: number, r: number): string {
  const rad = clamp(r, 0, Math.min(w, h) / 2);
  if (rad <= 0) return `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`;
  return [
    `M ${x + rad} ${y}`,
    `H ${x + w - rad}`,
    `A ${rad} ${rad} 0 0 1 ${x + w} ${y + rad}`,
    `V ${y + h - rad}`,
    `A ${rad} ${rad} 0 0 1 ${x + w - rad} ${y + h}`,
    `H ${x + rad}`,
    `A ${rad} ${rad} 0 0 1 ${x} ${y + h - rad}`,
    `V ${y + rad}`,
    `A ${rad} ${rad} 0 0 1 ${x + rad} ${y}`,
    'Z',
  ].join(' ');
}

/**
 * Reißverschluss: gestrichelte Raupe in der Farbe der RV-Materialien.
 * `data-part`/`data-edge` bzw. `data-side` machen die gezeichnete Lage für
 * Tests prüfbar (offene Ansicht: Konstruktionskante, geschlossene Ansicht:
 * Seite der Außenform).
 */
function Zip({ d, edge, side }: { readonly d: string; readonly edge?: string; readonly side?: string }): JSX.Element {
  return (
    <path
      d={d}
      data-part="zip"
      data-edge={edge}
      data-side={side}
      fill="none"
      stroke={ZIP}
      strokeWidth={1.7}
      strokeDasharray="2.4 1.5"
      strokeLinecap="round"
      vectorEffect={VE}
    />
  );
}

/** RV-Zugabe: kleiner Schieber am Ende der Raupe. */
function ZipPull({ x, y }: { readonly x: number; readonly y: number }): JSX.Element {
  return <circle data-part="zip-pull" cx={x} cy={y} r={3.2} fill={ZIP} stroke={INK} strokeWidth={FINE} vectorEffect={VE} />;
}

/** Gesteppte Kante (Futter-/Absteppnaht) als feine Strichlinie. */
function Stitch({ d }: { readonly d: string }): JSX.Element {
  return <path data-part="stitch" d={d} fill="none" stroke={STITCH} strokeWidth={FINE} strokeDasharray="2.4 2" vectorEffect={VE} />;
}

// ─── Geöffnete Ansicht ───────────────────────────────────────────────────────

/** Klappe des Überschlag-Etuis über der Oberkante der linken Fläche (wie im Canvas). */
function openFlap(faceW: number, faceH: number, art: string): { readonly path: string; readonly top: number } {
  const fh = flapHeight(faceW, faceH);
  if (art === 'gerade') return { path: `M 0 0 V ${-fh} H ${faceW} V 0 Z`, top: -fh };
  if (art === 'spitz') {
    const sh = Math.round(fh * 0.35);
    return { path: `M 0 0 V ${-sh} L ${faceW / 2} ${-fh} L ${faceW} ${-sh} V 0 Z`, top: -fh };
  }
  const y = -Math.max(0, fh - faceW / 2);
  const ctrl = -fh * 1.25;
  // Scheitel der quadratischen Kurve liegt in der Mitte zwischen Rand und Stützpunkt.
  return { path: `M 0 0 V ${y} Q ${faceW / 2} ${ctrl} ${faceW} ${y} V 0 Z`, top: (y + ctrl) / 2 };
}

/** Eckradius der Fläche — für das Kosmetik-Etui die gerundete Bodenkontur. */
function displayCornerRadius(base: ProjectBase, d: DesignView): number {
  if (base.form !== 'cosmetic') return base.cornerRadiusMm;
  return Math.min(base.cornerRadiusMm || Math.round(Math.min(d.faceW * 0.22, d.faceH * 0.45)), d.faceW / 2, d.faceH / 2);
}

/**
 * Aufgeschlagene Fläche: linke Fläche, Mittelzone (Bund/Boden/Falz), rechte
 * Fläche, Nutzflächen-Rahmen, RV-Kanten, Stirndeckel und Klappe.
 */
function OpenForm({ base, d }: { readonly base: ProjectBase; readonly d: DesignView }): JSX.Element {
  const { faceW, faceH, spineW, bookW, bookH, rightOrigin } = d;
  const cornerR = displayCornerRadius(base, d);
  const margin = PRACTICE.edgeMarginMm;
  const flap = base.form === 'flap-snap' ? openFlap(faceW, faceH, optStr(base.options, 'klappe', 'rund')) : null;
  const dividers = base.form === 'compartment' ? clamp(Math.round(optNum(base.options, 'trenner', 2)), 0, 5) : 0;
  // Deckel (Zylinder/Prisma) liegen wie im Canvas 18 mm neben der Fläche.
  const capReach = d.caps.length > 0 ? Math.max(...d.caps.map((c) => c.w)) + 18 : 0;
  const x0 = -capReach;
  const x1 = bookW + capReach;
  const y0 = flap ? flap.top : 0;
  const y1 = bookH;
  const pad = Math.max(bookW, bookH) * 0.025;
  const zip = d.zipEdges;
  // RV-Raupen enden vor den gerundeten Ecken (sonst stehen sie über die Fläche hinaus).
  const zipEnd = Math.max(6, cornerR);
  return (
    <svg
      x={OPEN_BOX.x}
      y={OPEN_BOX.y}
      width={OPEN_BOX.w}
      height={OPEN_BOX.h}
      viewBox={`${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`}
      preserveAspectRatio="xMidYMid meet"
      data-view="open"
      data-form-id={base.form}
      data-book-size={`${bookW}x${bookH}`}
      data-spine={spineW}
      data-zip-edges={zip.join(',')}
      data-caps={d.caps.length}
      data-dividers={dividers}
    >
      {/* Grundfläche (Futter) */}
      <path data-part="book" d={rrect(0, 0, bookW, bookH, cornerR)} fill={LINING} stroke={INK} strokeWidth={OUTLINE} vectorEffect={VE} />
      {/* Mittelzone: Bund, Boden oder Falz */}
      {spineW > 0 ? (
        <>
          <rect data-part="spine" x={faceW} y={0} width={spineW} height={bookH} fill={FABRIC_EDGE} stroke={INK} strokeWidth={OUTLINE} vectorEffect={VE} />
          <line x1={faceW} y1={1} x2={faceW} y2={bookH - 1} stroke={INK_SOFT} strokeWidth={DETAIL} vectorEffect={VE} />
          <line x1={rightOrigin} y1={1} x2={rightOrigin} y2={bookH - 1} stroke={INK_SOFT} strokeWidth={DETAIL} vectorEffect={VE} />
          {Array.from({ length: dividers }, (_, i) => {
            const x = faceW + ((i + 1) * spineW) / (dividers + 1);
            return <line key={i} data-part="divider" x1={x} y1={4} x2={x} y2={bookH - 4} stroke={INK} strokeWidth={DETAIL} vectorEffect={VE} />;
          })}
        </>
      ) : (
        <line data-part="spine" x1={faceW} y1={1} x2={faceW} y2={bookH - 1} stroke={INK_SOFT} strokeWidth={DETAIL} vectorEffect={VE} />
      )}
      {/* Nutzflächen beider Innenflächen (Randabstand wie in der Konstruktion) */}
      <path data-part="usable" d={rrect(margin, margin, faceW - 2 * margin, bookH - 2 * margin, Math.max(0, cornerR - margin))} fill="none" stroke={STITCH} strokeWidth={FINE} strokeDasharray="2.4 2" vectorEffect={VE} />
      <path data-part="usable" d={rrect(rightOrigin + margin, margin, faceW - 2 * margin, bookH - 2 * margin, Math.max(0, cornerR - margin))} fill="none" stroke={STITCH} strokeWidth={FINE} strokeDasharray="2.4 2" vectorEffect={VE} />
      {/* Reißverschlusskanten der Grundform — dieselben Kanten wie im Canvas */}
      {zip.includes('top') ? <Zip edge="top" d={`M ${zipEnd} 0 H ${faceW - zipEnd} M ${rightOrigin + zipEnd} 0 H ${bookW - zipEnd}`} /> : null}
      {zip.includes('fore') ? <Zip edge="fore" d={`M 0 ${zipEnd} V ${bookH - zipEnd} M ${bookW} ${zipEnd} V ${bookH - zipEnd}`} /> : null}
      {zip.includes('spine-left') ? <Zip edge="spine-left" d={`M ${faceW} 6 V ${bookH - 6}`} /> : null}
      {zip.includes('perimeter') ? <Zip edge="perimeter" d={rrect(0, 0, bookW, bookH, cornerR)} /> : null}
      {/* Stirndeckel (Kreisboden / Dreiecks-Stirnwand) */}
      {d.caps.flatMap((cap, ci) => {
        // `count` Deckel: je einer links und rechts der Fläche (wie in der Konstruktion).
        const sides = cap.count >= 2 ? [0, 1] : [ci];
        const cy = bookH / 2;
        return sides.map((side) => {
          const cx = side === 0 ? -cap.w / 2 - 18 : bookW + cap.w / 2 + 18;
          const key = `${ci}-${side}`;
          return cap.shape === 'circle' ? (
            <circle key={key} data-part="cap" data-cap-shape={cap.shape} data-side={side === 0 ? 'left' : 'right'} cx={cx} cy={cy} r={cap.w / 2} fill={FABRIC} stroke={INK} strokeWidth={DETAIL} strokeDasharray="3 2" vectorEffect={VE} />
          ) : (
            <polygon
              key={key}
              data-part="cap"
              data-cap-shape={cap.shape}
              data-side={side === 0 ? 'left' : 'right'}
              points={`${cx},${cy - cap.h / 2} ${cx + cap.w / 2},${cy + cap.h / 2} ${cx - cap.w / 2},${cy + cap.h / 2}`}
              fill={FABRIC}
              stroke={INK}
              strokeWidth={DETAIL}
              strokeDasharray="3 2"
              strokeLinejoin="round"
              vectorEffect={VE}
            />
          );
        });
      })}
      {/* Klappe des Überschlag-Etuis */}
      {flap ? (
        <>
          <path data-part="flap" d={flap.path} fill={FABRIC} stroke={INK} strokeWidth={OUTLINE} vectorEffect={VE} />
          <line x1={0} y1={0} x2={faceW} y2={0} stroke={INK_SOFT} strokeWidth={DETAIL} vectorEffect={VE} />
        </>
      ) : null}
    </svg>
  );
}

// ─── Geschlossene Ansicht ────────────────────────────────────────────────────

/** Breite des sichtbaren Bundes (Buchrücken) im Verhältnis zur Tiefe. */
const spineStrip = (d: DesignView): number => clamp(d.closedD * 0.5, 4, d.closedW * 0.3);

interface ClosedProps {
  readonly base: ProjectBase;
  readonly d: DesignView;
}

/** Buchform: Deckel + Bund; das Mehrfach-Mäppchen zeigt zusätzlich seine Fachblätter. */
function BookClosed({ base, d }: ClosedProps): JSX.Element {
  const { closedW: W, closedH: H } = d;
  const sp = spineStrip(d);
  const r = clamp(base.cornerRadiusMm, 0, Math.min(sp, W / 2, H / 2));
  const coverR = clamp(base.cornerRadiusMm, 0, Math.min(W / 2, H / 2));
  const leaves = base.form === 'fold-multi' ? clamp(Math.round(optNum(base.options, 'faecher', 2)), 1, 4) : 0;
  return (
    <>
      <path
        data-part="spine"
        d={`M ${sp} 0 H ${r} A ${r} ${r} 0 0 0 0 ${r} V ${H - r} A ${r} ${r} 0 0 0 ${r} ${H} H ${sp} Z`}
        fill={FABRIC_EDGE}
        stroke={INK}
        strokeWidth={OUTLINE}
        vectorEffect={VE}
      />
      <path
        data-part="cover"
        d={`M ${sp} 0 H ${sp + W - coverR} A ${coverR} ${coverR} 0 0 1 ${sp + W} ${coverR} V ${H - coverR} A ${coverR} ${coverR} 0 0 1 ${sp + W - coverR} ${H} H ${sp} Z`}
        fill={FABRIC}
        stroke={INK}
        strokeWidth={OUTLINE}
        vectorEffect={VE}
      />
      <Stitch d={rrect(sp + 3.2, 3.2, W - 6.4, H - 6.4, Math.max(0, coverR - 2))} />
      <line x1={sp} y1={2} x2={sp} y2={H - 2} stroke={INK_SOFT} strokeWidth={DETAIL} vectorEffect={VE} />
      {Array.from({ length: leaves }, (_, i) => {
        const x = (sp * (i + 1)) / (leaves + 1);
        return <line key={i} data-part="leaf" x1={x} y1={5} x2={x} y2={H - 5} stroke={INK} strokeWidth={FINE} vectorEffect={VE} />;
      })}
    </>
  );
}

/**
 * Flache Etuis: Reißverschluss an der Oberkante, zusätzlich an der Kante
 * gegenüber dem Scharnier oder rundum.
 *
 * Geschlossen liegt das Scharnier (die Falz zwischen beiden Flächen) links:
 * `top` aus den Konstruktionsdaten ist die Oberkante, `fore` die rechte Seite.
 * Der dreiseitige RV läuft deshalb über Oberkante und rechte Seite — links
 * bleibt das Stoffscharnier, die Unterkante wird vernäht.
 */
function FlatClosed({ base, d }: ClosedProps): JSX.Element {
  const { closedW: W, closedH: H } = d;
  const r = clamp(base.cornerRadiusMm, 0, Math.min(W / 2, H / 2));
  const zip = d.zipEdges;
  const perimeter = zip.includes('perimeter');
  const topAndFore = !perimeter && zip.includes('fore') && zip.includes('top');
  const topOnly = !perimeter && !topAndFore && (zip.includes('fore') || zip.includes('top'));
  // Absteppnaht und RV-Raupe liegen bewusst getrennt, damit beides lesbar bleibt.
  const stitchInset = 7;
  const zipInset = 2.5;
  const si = Math.max(0, r - stitchInset);
  const zi = Math.max(0, r - zipInset);
  const zipFrom = Math.max(4, r);
  const pullAt = Math.max(7, zipFrom + 3);
  return (
    <>
      <rect data-part="outline" x={0} y={0} width={W} height={H} rx={r} fill={FABRIC} stroke={INK} strokeWidth={OUTLINE} vectorEffect={VE} />
      <Stitch d={rrect(stitchInset, stitchInset, W - 2 * stitchInset, H - 2 * stitchInset, si)} />
      {perimeter ? <Zip side="perimeter" d={rrect(zipInset, zipInset, W - 2 * zipInset, H - 2 * zipInset, zi)} /> : null}
      {topAndFore ? (
        <>
          <line data-part="hinge" x1={zipInset} y1={zipFrom} x2={zipInset} y2={H - zipFrom} stroke={INK_SOFT} strokeWidth={DETAIL} vectorEffect={VE} />
          <Zip side="top" d={`M ${zipInset} ${zipInset} H ${W - zipInset - zi}`} />
          <Zip side="right" d={`M ${W - zipInset - zi} ${zipInset} A ${zi} ${zi} 0 0 1 ${W - zipInset} ${zipInset + zi} V ${H - zipInset}`} />
        </>
      ) : null}
      {topOnly ? <Zip side="top" d={`M ${zipFrom} ${zipInset} H ${W - zipFrom}`} /> : null}
      {topAndFore ? <ZipPull x={W - zipInset} y={H - pullAt} /> : null}
      {!topAndFore && (perimeter || topOnly) ? <ZipPull x={W - pullAt} y={zipInset} /> : null}
    </>
  );
}

/** Kasten-Etuis: Front + Tiefe (oben/rechts); das Kosmetik-Etui mit gerundetem Boden. */
function BoxClosed({ base, d }: ClosedProps): JSX.Element {
  const { closedW: W, closedH: H, closedD: D } = d;
  const dx = D * 0.42;
  const dy = D * 0.26;
  const isD = base.form === 'cosmetic';
  const rb = isD ? Math.min(W / 2, H) : 0;
  const rt = isD ? 0 : clamp(base.cornerRadiusMm, 0, Math.min(W / 2, H / 2));
  const front = isD
    ? `M 0 0 H ${W} V ${H - rb} A ${rb} ${rb} 0 0 1 ${W - rb} ${H} H ${rb} A ${rb} ${rb} 0 0 1 0 ${H - rb} Z`
    : rrect(0, 0, W, H, rt);
  const yRight = isD ? H - rb : rt;
  const dividers = base.form === 'compartment' ? clamp(Math.round(optNum(base.options, 'trenner', 2)), 0, 5) : 0;
  const zipTop = d.zipEdges.includes('top');
  return (
    <>
      {/* Rückseiten-Kontur und Mantelflächen (Tiefe) */}
      <path data-part="depth" d={front} transform={`translate(${dx} ${-dy})`} fill={FABRIC_EDGE} stroke={INK} strokeWidth={OUTLINE} vectorEffect={VE} />
      <path data-part="depth" d={`M 0 0 L ${dx} ${-dy} H ${W + dx} V ${yRight - dy} L ${W} ${yRight} Z`} fill={FABRIC_EDGE} stroke={INK} strokeWidth={OUTLINE} strokeLinejoin="round" vectorEffect={VE} />
      {!isD ? <line x1={W} y1={yRight} x2={W + dx} y2={yRight - dy} stroke={INK_SOFT} strokeWidth={DETAIL} vectorEffect={VE} /> : null}
      {Array.from({ length: dividers }, (_, i) => {
        const x = (W * (i + 1)) / (dividers + 1);
        return <line key={i} data-part="divider" x1={x} y1={0} x2={x + dx} y2={-dy} stroke={INK} strokeWidth={DETAIL} vectorEffect={VE} />;
      })}
      {/* Front */}
      <path data-part="front" d={front} fill={FABRIC} stroke={INK} strokeWidth={OUTLINE} vectorEffect={VE} />
      {isD ? <Stitch d={`M 8 8 H ${W - 8}`} /> : <Stitch d={rrect(7, 7, W - 14, H - 14, Math.max(0, rt - 7))} />}
      {zipTop ? <Zip side="top" d={`M 4 2.5 H ${W - 4}`} /> : null}
      {zipTop ? <ZipPull x={W - 7} y={2.5} /> : null}
    </>
  );
}

/** Zylindrisches Mäppchen: Mantel + Kreisboden, RV längs oder umlaufend. */
function CylinderClosed({ d }: ClosedProps): JSX.Element {
  const { closedW: W, closedH: H } = d;
  const ex = H * 0.17;
  const around = d.zipEdges.includes('none');
  return (
    <>
      <path
        data-part="body"
        d={`M ${ex} 0 H ${W} A ${ex} ${H / 2} 0 0 1 ${W} ${H} H ${ex} A ${ex} ${H / 2} 0 0 1 ${ex} 0 Z`}
        fill={FABRIC}
        stroke={INK}
        strokeWidth={OUTLINE}
        vectorEffect={VE}
      />
      <ellipse data-part="cap" cx={W} cy={H / 2} rx={ex} ry={H / 2} fill={FABRIC_EDGE} stroke={INK} strokeWidth={OUTLINE} vectorEffect={VE} />
      {around ? <Zip side="around" d={`M ${W - ex - 12} 1.5 V ${H - 1.5}`} /> : <Zip side="top" d={`M ${ex + 4} 2.5 H ${W - 7}`} />}
      {around ? null : <ZipPull x={W - 7} y={2.5} />}
      <Stitch d={`M ${ex + 4} ${H - 2.5} H ${W - ex - 4}`} />
    </>
  );
}

/** Dreiecks-Mäppchen (Prisma): Schenkel + Stirnwand, RV an der Kante zur Grundfläche. */
function PrismClosed({ d }: ClosedProps): JSX.Element {
  const { closedW: W, closedH: H, closedD: D } = d;
  const dx = D * 0.42;
  const dy = D * 0.26;
  return (
    <>
      <polygon
        data-part="cap"
        points={`${W},${H} ${W + dx},${H - dy} ${W + dx / 2},${-dy / 2}`}
        fill={FABRIC_EDGE}
        stroke={INK}
        strokeWidth={OUTLINE}
        strokeLinejoin="round"
        vectorEffect={VE}
      />
      <polygon
        data-part="body"
        points={`0,${H} ${W},${H} ${W + dx / 2},${-dy / 2} ${dx / 2},${-dy / 2}`}
        fill={FABRIC}
        stroke={INK}
        strokeWidth={OUTLINE}
        strokeLinejoin="round"
        vectorEffect={VE}
      />
      <Zip side="bottom" d={`M 3 ${H - 2.5} H ${W - 4}`} />
      <ZipPull x={W - 7} y={H - 2.5} />
    </>
  );
}

/** Rollmäppchen: gewickelte Matte mit Spiralende und Bindeband in der Mitte. */
function RollClosed({ d }: ClosedProps): JSX.Element {
  const { closedW: W, closedH: H } = d;
  const ex = H * 0.2;
  const bandW = Math.max(8, W * 0.06);
  return (
    <>
      <path
        data-part="body"
        d={`M ${ex} 0 H ${W} A ${ex} ${H / 2} 0 0 1 ${W} ${H} H ${ex} A ${ex} ${H / 2} 0 0 1 ${ex} 0 Z`}
        fill={FABRIC}
        stroke={INK}
        strokeWidth={OUTLINE}
        vectorEffect={VE}
      />
      <ellipse data-part="cap" cx={W} cy={H / 2} rx={ex} ry={H / 2} fill={FABRIC_EDGE} stroke={INK} strokeWidth={OUTLINE} vectorEffect={VE} />
      <ellipse data-part="spiral" cx={W} cy={H / 2} rx={ex * 0.62} ry={H * 0.31} fill="none" stroke={INK_SOFT} strokeWidth={FINE} vectorEffect={VE} />
      <ellipse data-part="spiral" cx={W} cy={H / 2} rx={ex * 0.28} ry={H * 0.14} fill="none" stroke={INK_SOFT} strokeWidth={FINE} vectorEffect={VE} />
      <rect data-part="band" x={W / 2 - bandW / 2} y={-2} width={bandW} height={H + 4} rx={1.5} fill={LINING} stroke={INK} strokeWidth={DETAIL} strokeDasharray="2.5 2" vectorEffect={VE} />
      <path
        d={`M ${W / 2} ${-2} l ${-bandW * 0.7} ${-H * 0.26} M ${W / 2} ${-2} l ${bandW * 0.7} ${-H * 0.26}`}
        fill="none"
        stroke={INK}
        strokeWidth={DETAIL}
        strokeLinecap="round"
        vectorEffect={VE}
      />
    </>
  );
}

/** Überschlag-Etui: Rückenteil mit Klappe (gerade/rund/spitz) und Druckknopf. */
function EnvelopeClosed({ base, d }: ClosedProps): JSX.Element {
  const { closedW: W, closedH: H, faceW, faceH } = d;
  const r = clamp(base.cornerRadiusMm, 0, Math.min(W / 2, H / 2));
  const fh = flapHeight(faceW, faceH);
  const art = optStr(base.options, 'klappe', 'rund');
  const rr = Math.min(W / 2, fh);
  const flap =
    art === 'gerade'
      ? `M 0 0 H ${W} V ${fh - 6} Q ${W} ${fh} ${W - 6} ${fh} H 6 Q 0 ${fh} 0 ${fh - 6} Z`
      : art === 'spitz'
        ? `M 0 0 H ${W} V ${Math.round(fh * 0.62)} L ${W / 2} ${fh} L 0 ${Math.round(fh * 0.62)} Z`
        : `M 0 0 H ${W} V ${fh - rr} A ${rr} ${rr} 0 0 1 ${W - rr} ${fh} H ${rr} A ${rr} ${rr} 0 0 1 0 ${fh - rr} Z`;
  // Druckknopf an der Klappenspitze — dieselbe Lage wie der Snap-on-Anker.
  const snapY = Math.max(12, Math.round(fh - 18));
  return (
    <>
      <rect data-part="body" x={0} y={0} width={W} height={H} rx={r} fill={FABRIC} stroke={INK} strokeWidth={OUTLINE} vectorEffect={VE} />
      <Stitch d={rrect(3.2, 3.2, W - 6.4, H - 6.4, Math.max(0, r - 2))} />
      <path data-part="flap" d={flap} fill={LINING} stroke={INK} strokeWidth={OUTLINE} vectorEffect={VE} />
      <circle data-part="snap" cx={W / 2} cy={snapY} r={Math.max(3, H * 0.035)} fill={SNAP} stroke={INK} strokeWidth={DETAIL} vectorEffect={VE} />
    </>
  );
}

/**
 * Geschlossene Außenform: maßstäblich aus `closedW × closedH` (plus Tiefe als
 * Kavalierversatz) in die linke Kartenhälfte eingepasst.
 */
function ClosedForm({ base, d }: ClosedProps): JSX.Element {
  const dx = d.closedD * 0.42;
  const dy = d.closedD * 0.26;
  let extW = d.closedW;
  let extH = d.closedH;
  let top = 0;
  switch (d.silhouette) {
    case 'book':
      extW += spineStrip(d);
      break;
    case 'box':
      extW += dx;
      extH += dy;
      top = dy;
      break;
    case 'prism':
      extW += dx;
      extH += dy / 2;
      top = dy / 2;
      break;
    case 'roll':
      extH += d.closedH * 0.3;
      top = d.closedH * 0.3;
      break;
    default:
      break;
  }
  const scale = Math.min(CLOSED_BOX.w / extW, CLOSED_BOX.h / extH);
  const ox = CLOSED_BOX.x + (CLOSED_BOX.w - extW * scale) / 2;
  const oy = CLOSED_BOX.y + (CLOSED_BOX.h - extH * scale) / 2 + top * scale;
  let shape: JSX.Element;
  switch (d.silhouette) {
    case 'book':
      shape = <BookClosed base={base} d={d} />;
      break;
    case 'flat':
      shape = <FlatClosed base={base} d={d} />;
      break;
    case 'box':
      shape = <BoxClosed base={base} d={d} />;
      break;
    case 'cylinder':
      shape = <CylinderClosed base={base} d={d} />;
      break;
    case 'prism':
      shape = <PrismClosed base={base} d={d} />;
      break;
    case 'roll':
      shape = <RollClosed base={base} d={d} />;
      break;
    case 'envelope':
      shape = <EnvelopeClosed base={base} d={d} />;
      break;
    default:
      shape = <FlatClosed base={base} d={d} />;
      break;
  }
  return (
    <g
      transform={`translate(${ox} ${oy}) scale(${scale})`}
      data-view="closed"
      data-form-id={base.form}
      data-silhouette={d.silhouette}
      data-closed-size={`${d.closedW}x${d.closedH}x${d.closedD}`}
    >
      {shape}
    </g>
  );
}

/**
 * Komplette Illustration einer Grundvorlage: links geschlossen, rechts geöffnet.
 * Die Datenquelle ist in jedem Fall `defaultDimsFor(formId)` — dieselbe, aus der
 * die Sandbox das Projekt initialisiert.
 */
export function FormIllustration({
  formId,
  name,
  showLabels = true,
  base: baseProp,
}: {
  readonly formId: BaseFormId;
  /** Anzeigename aus den Vorlagendaten (Single Source of Truth). */
  readonly name: string;
  readonly showLabels?: boolean;
  /**
   * Abweichende Grundform (z. B. andere Optionen). Ohne Angabe gelten die
   * Standardmaße der Form — dieselben, mit denen die Sandbox startet.
   */
  readonly base?: ProjectBase;
}): JSX.Element {
  // `defaultDimsFor` ist rein, aber nicht ganz billig; Karten rendern oft
  // (Hover/State), die Grundform ändert sich dabei nie.
  const { base, d } = useMemo(() => {
    const b = baseProp ?? defaultDimsFor(formId);
    return { base: b, d: designView(b) };
  }, [formId, baseProp]);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${VB.w} ${VB.h}`}
      preserveAspectRatio="xMidYMid meet"
      className="tpl-illu tpl-illu-card"
      role="img"
      aria-label={t('landing.illu.label', { name })}
      data-template-illustration={formId}
      data-form-id={formId}
    >
      {/* Ruhiger Hintergrund: zwei Flächen statt Karte-in-Karte */}
      <rect x={0.5} y={0.5} width={VB.w - 1} height={VB.h - 1} rx={10} fill={PAPER} />
      {showLabels ? (
        <>
          <text x={CLOSED_BOX.x + CLOSED_BOX.w / 2} y={17} textAnchor="middle" fontSize={11} fill={INK} fontWeight={600} letterSpacing="0.06em" className="tpl-illu-label">
            {t('landing.illu.closed').toUpperCase()}
          </text>
          <text x={OPEN_BOX.x + OPEN_BOX.w / 2} y={17} textAnchor="middle" fontSize={11} fill={INK} fontWeight={600} letterSpacing="0.06em" className="tpl-illu-label">
            {t('landing.illu.open').toUpperCase()}
          </text>
        </>
      ) : null}
      <ClosedForm base={base} d={d} />
      <OpenForm base={base} d={d} />
    </svg>
  );
}
