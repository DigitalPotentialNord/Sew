/**
 * Datenbasierte Produktzeichnung: echte Panel-Konturen, Faltkanten und
 * Modulprimitive aus construct(buildTemplate(id)). Keine erfundene Innenaufteilung.
 * Die geschlossene Ansicht erklärt nur das Roll-/Faltprinzip; sie ist keine
 * Material- oder Falt-Simulation und verspricht kein exaktes Fertigmaß.
 * Altprojekte behalten ihre formspezifische Silhouette.
 */
import { useMemo, type JSX } from 'react';
import { construct, type Construction, type PlacedModule } from '../core/construction';
import { designView, normalizeBase, type DesignView } from '../core/forms';
import { buildTemplate, type TemplateId } from '../core/project';
import type { ModuleTypeId, Prim } from '../core/types';
import { t } from '../i18n/de';
import { computeLinearPanelLayout, type PanelSpec } from '../core/panels';

const INK = '#6f6555';
const INK_SOFT = '#a89a82';
const STITCH = '#b7a98e';
const FABRIC = '#f1e6cf';
const FABRIC_EDGE = '#e2d3b4';
const LINING = '#f7efdd';
const POCKET = '#e7d9ba';
const PADDING = '#ddcba6';
const SHADOW = '#e9dec6';
const HATCH = '#e9dfc8';
const ACCENT = '#5f7d63';
const ZIP = '#8c7a5a';

const STROKE = 1.15;

function PrimShape({ prim }: { readonly prim: Prim }): JSX.Element | null {
  switch (prim.t) {
    case 'line': {
      const stroke =
        prim.style === 'zip' ? ZIP : prim.style === 'fold' ? INK_SOFT : prim.style === 'guide' ? STITCH : INK;
      const dash =
        prim.style === 'zip'
          ? '2 1.6'
          : prim.style === 'fold'
            ? '4 1.6 1 1.6'
            : prim.style === 'guide'
              ? '2 2'
              : undefined;
      return (
        <line
          x1={prim.x1}
          y1={prim.y1}
          x2={prim.x2}
          y2={prim.y2}
          stroke={stroke}
          strokeWidth={prim.style === 'zip' ? 1.4 : 0.9}
          strokeDasharray={dash}
          strokeLinecap="round"
          opacity={prim.style === 'seam' ? 0.55 : 0.85}
        />
      );
    }
    case 'rect': {
      const fill =
        prim.style === 'pocket' ? POCKET : prim.style === 'padding' ? PADDING : prim.style === 'shadow' ? SHADOW : HATCH;
      return (
        <rect
          x={prim.x}
          y={prim.y}
          width={prim.w}
          height={prim.h}
          rx={Math.min(2.5, prim.w / 8, prim.h / 8)}
          fill={fill}
          stroke={INK}
          strokeWidth={0.65}
          strokeOpacity={0.45}
        />
      );
    }
    case 'circle': {
      if (prim.style === 'button') {
        return <circle cx={prim.cx} cy={prim.cy} r={prim.r} fill={INK} stroke={INK} strokeWidth={0.6} />;
      }
      return (
        <circle
          cx={prim.cx}
          cy={prim.cy}
          r={prim.r}
          fill={prim.style === 'hole' ? LINING : 'none'}
          stroke={INK}
          strokeWidth={prim.style === 'ring' ? 1.1 : 0.8}
        />
      );
    }
    case 'text':
      // Beschriftungen sind für die Kartenillustration zu klein; die
      // charakteristische Form der Primitive trägt die Erkennbarkeit.
      return null;
    default:
      return null;
  }
}

/** Ein platziertes Modul in der geöffneten Ansicht inkl. Rotation/Position. */
function OpenModule({ m }: { readonly m: PlacedModule }): JSX.Element {
  const { x, y, w, h } = m.rect;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const swapped = m.rotation % 180 === 90;
  const innerW = swapped ? h : w;
  const innerH = swapped ? w : h;
  const tx = (w - innerW) / 2;
  const ty = (h - innerH) / 2;
  return (
    <g transform={`rotate(${m.rotation} ${cx} ${cy})`}>
      <g transform={`translate(${x + tx} ${y + ty})`}>
        {m.prims.map((p, i) => (
          <PrimShape key={i} prim={p} />
        ))}
      </g>
    </g>
  );
}

/** Geschlossene Außenform einer Grundform (Projektion auf Länge × Höhe). */
function ClosedSilhouette({
  d,
  x,
  y,
  w,
  h,
  closureTypeIds,
}: {
  readonly d: DesignView;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** Tatsächliche Außen-/Verschlussmodule der Vorlage (keine erfundenen Details). */
  readonly closureTypeIds: readonly ModuleTypeId[];
}): JSX.Element {
  const radius = Math.min(w, h) * 0.07;
  const spineW = Math.max(4, Math.min(w * 0.18, (d.closedD / Math.max(1, d.closedW)) * w));
  const body = (
    <>
      <rect x={x} y={y} width={w} height={h} rx={radius} fill={FABRIC} stroke={INK} strokeWidth={STROKE} />
      {/* Feine Absteppung entlang der Kante */}
      <rect
        x={x + 3.2}
        y={y + 3.2}
        width={Math.max(0, w - 6.4)}
        height={Math.max(0, h - 6.4)}
        rx={Math.max(0, radius - 2)}
        fill="none"
        stroke={STITCH}
        strokeWidth={0.7}
        strokeDasharray="2.4 2"
        opacity={0.8}
      />
    </>
  );
  switch (d.silhouette) {
    case 'book': {
      // Front liegt rechts vom Bund: Bund und Deckel teilen sich die
      // geschlossene Breite. Verschlussdetails nur, wenn die Vorlage sie
      // tatsächlich als Modul enthält (M07 Band, M08 Knopf, M13 Klappe).
      const frontX = x + spineW;
      const frontW = Math.max(1, w - spineW);
      // M07 Bandlasche, M19 Bindeband, M24/M25 Bandverschlüsse; M08 Knopf;
      // M13 Klappe; M03/M17/M26 Reißverschluss. Nur echte Module zeichnen.
      const hasStrap = closureTypeIds.some((id) => id === 'M07' || id === 'M19' || id === 'M24' || id === 'M25');
      const hasButton = closureTypeIds.some((id) => id === 'M08' || id === 'M22' || id === 'M23');
      const hasFlap = closureTypeIds.includes('M13');
      return (
        <g>
          <path
            d={`M ${frontX} ${y} h ${-spineW + radius} q ${-radius} 0 ${-radius} ${radius} v ${h - 2 * radius} q 0 ${radius} ${radius} ${radius} h ${spineW - radius} z`}
            fill={FABRIC_EDGE}
            stroke={INK}
            strokeWidth={STROKE}
          />
          <rect x={frontX} y={y} width={frontW} height={h} rx={radius} fill={FABRIC} stroke={INK} strokeWidth={STROKE} />
          <rect
            x={frontX + 3.2}
            y={y + 3.2}
            width={Math.max(0, frontW - 6.4)}
            height={Math.max(0, h - 6.4)}
            rx={Math.max(0, radius - 2)}
            fill="none"
            stroke={STITCH}
            strokeWidth={0.7}
            strokeDasharray="2.4 2"
            opacity={0.8}
          />
          <line x1={frontX} y1={y + 2} x2={frontX} y2={y + h - 2} stroke={INK_SOFT} strokeWidth={0.8} strokeDasharray="3 2" />
          {hasFlap ? (
            <path
              d={`M ${frontX + frontW * 0.18} ${y} H ${frontX + frontW * 0.82} V ${y + h * 0.16} Q ${frontX + frontW * 0.82} ${y + h * 0.22} ${frontX + frontW * 0.74} ${y + h * 0.22} H ${frontX + frontW * 0.26} Q ${frontX + frontW * 0.18} ${y + h * 0.22} ${frontX + frontW * 0.18} ${y + h * 0.16} Z`}
              fill={LINING}
              stroke={INK}
              strokeWidth={0.9}
            />
          ) : null}
          {hasStrap ? (
            <g>
              <rect
                x={frontX + frontW - frontW * 0.22}
                y={y + h * 0.45}
                width={frontW * 0.3}
                height={Math.max(6, h * 0.1)}
                rx={3}
                fill={LINING}
                stroke={INK}
                strokeWidth={0.9}
                strokeDasharray="2.5 2"
              />
              <line
                x1={frontX + frontW - frontW * 0.18}
                y1={y + h * 0.5}
                x2={frontX + frontW + 1}
                y2={y + h * 0.5}
                stroke={INK_SOFT}
                strokeWidth={1}
              />
            </g>
          ) : null}
          {hasButton ? (
            <g>
              <rect
                x={frontX + frontW - frontW * 0.16}
                y={y + h * 0.42}
                width={frontW * 0.2}
                height={h * 0.16}
                rx={Math.min(8, h * 0.08)}
                fill={LINING}
                stroke={INK}
                strokeWidth={0.9}
              />
              <circle cx={frontX + frontW - frontW * 0.03} cy={y + h * 0.5} r={Math.max(2.4, h * 0.035)} fill="#b89860" stroke={INK} strokeWidth={0.8} />
            </g>
          ) : null}
        </g>
      );
    }
    case 'flat':
      return (
        <g>
          {body}
          <line x1={x + w * 0.16} y1={y + 3} x2={x + w * 0.84} y2={y + 3} stroke={ZIP} strokeWidth={1.5} strokeDasharray="2 1.6" />
          <circle cx={x + w * 0.84} cy={y + 3} r={1.8} fill={ZIP} />
        </g>
      );
    case 'envelope':
      return (
        <g>
          {body}
          <path
            d={`M ${x + radius} ${y} L ${x + w / 2} ${y + h * 0.52} L ${x + w - radius} ${y}`}
            fill="none"
            stroke={INK_SOFT}
            strokeWidth={0.9}
          />
          <circle cx={x + w / 2} cy={y + h * 0.62} r={Math.max(2.5, w * 0.035)} fill={INK} />
        </g>
      );
    case 'box':
      return (
        <g>
          {body}
          <path
            d={`M ${x + w} ${y + radius} l ${spineW * 0.55} ${-spineW * 0.3} v ${h - 2 * radius} l ${-spineW * 0.55} ${spineW * 0.3} z`}
            fill={FABRIC_EDGE}
            stroke={INK}
            strokeWidth={STROKE}
          />
          <line x1={x + w - 0.5} y1={y + radius} x2={x + w - 0.5} y2={y + h - radius} stroke={INK_SOFT} strokeWidth={0.8} />
        </g>
      );
    case 'cylinder':
      return (
        <g>
          {body}
          <ellipse cx={x + w - 1} cy={y + h / 2} rx={spineW * 0.5} ry={h / 2 - 1} fill={FABRIC_EDGE} stroke={INK} strokeWidth={STROKE} />
          <line x1={x + 2} y1={y + 4} x2={x + 2} y2={y + h - 4} stroke={STITCH} strokeWidth={0.8} strokeDasharray="2.4 2" />
        </g>
      );
    case 'prism':
      return (
        <g>
          {body}
          <path
            d={`M ${x} ${y + h} L ${x + w * 0.5} ${y} L ${x + w} ${y + h} z`}
            fill={FABRIC_EDGE}
            stroke={INK}
            strokeWidth={STROKE}
            strokeLinejoin="round"
          />
        </g>
      );
    case 'roll':
      return (
        <g>
          <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={FABRIC} stroke={INK} strokeWidth={STROKE} />
          <path d={`M${x + h / 2} ${y + 3} H${x + w - h / 3}`} stroke={STITCH} fill="none" />
          <ellipse cx={x + w - h / 4} cy={y + h / 2} rx={h / 4} ry={h / 2} fill={FABRIC_EDGE} stroke={INK} strokeWidth={STROKE} />
          <ellipse cx={x + w - h / 4} cy={y + h / 2} rx={h / 6} ry={h / 3} fill={LINING} stroke={INK_SOFT} strokeWidth={0.8} />
          <ellipse cx={x + w - h / 4} cy={y + h / 2} rx={h / 12} ry={h / 6} fill={FABRIC_EDGE} stroke={INK_SOFT} strokeWidth={0.8} />
        </g>
      );
    default:
      return body;
  }
}

function OpenView({
  construction,
  panels,
  x,
  y,
  w,
  h,
}: {
  readonly construction: Construction;
  readonly panels?: readonly PanelSpec[];
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}): JSX.Element {
  const d = construction.design;
  const bookW = Math.max(1, construction.book.w);
  const bookH = Math.max(1, construction.book.h);
  const pad = Math.max(bookW, bookH) * 0.025;
  const interiors = construction.modules.filter((m) => !m.exterior);
  const exteriors = construction.modules.filter((m) => m.exterior);
  const extRight = Math.max(0, ...exteriors.map((m) => m.rect.x + m.rect.w - bookW));
  const extLeft = Math.max(0, ...exteriors.map((m) => -m.rect.x));
  const extTop = Math.max(0, ...exteriors.map((m) => -m.rect.y));
  const extBottom = Math.max(0, ...exteriors.map((m) => m.rect.y + m.rect.h - bookH));
  return (
    <svg
      x={x}
      y={y}
      width={w}
      height={h}
      viewBox={`${-pad - extLeft} ${-pad - extTop} ${bookW + 2 * pad + extLeft + extRight} ${bookH + 2 * pad + extTop + extBottom}`}
      preserveAspectRatio="xMidYMid meet"
      data-view="open"
      data-open-modules={interiors.length}
      data-exterior-modules={exteriors.length}
    >
      {/* Dieselben Panel-Konturen und gemeinsamen Kanten wie im Editor. */}
      {panels ? computeLinearPanelLayout(panels).panels.map(panel => (
        <rect key={panel.id} data-preview-panel={panel.id} x={panel.rect.x} y={panel.rect.y}
          width={panel.widthMm} height={panel.heightMm} fill={LINING} stroke={INK} strokeWidth={STROKE} />
      )) : <rect x={0} y={0} width={bookW} height={bookH} rx={Math.min(6, bookH * 0.02)} fill={LINING} stroke={INK} strokeWidth={STROKE} />}
      {panels ? computeLinearPanelLayout(panels).foldLines.map(fold => (
        <line key={fold.index} data-preview-fold={fold.index} x1={fold.xMm} x2={fold.xMm} y1={0} y2={fold.heightMm}
          stroke={ACCENT} strokeWidth={2} strokeDasharray="6 4" />
      )) : null}
      {/* Bund / Falz in der Mitte */}
      {d.spineW > 0 ? (
        <>
          <rect x={d.faceW} y={0} width={d.spineW} height={bookH} fill={FABRIC_EDGE} stroke={INK} strokeWidth={STROKE} />
          <line x1={d.faceW} y1={1} x2={d.faceW} y2={bookH - 1} stroke={INK_SOFT} strokeWidth={0.8} strokeDasharray="3 2" />
          <line x1={d.rightOrigin} y1={1} x2={d.rightOrigin} y2={bookH - 1} stroke={INK_SOFT} strokeWidth={0.8} strokeDasharray="3 2" />
        </>
      ) : null}
      {/* Echte Innenmodule aus der Konstruktion (inkl. ihrer Primitive) */}
      {interiors.map((m) => (
        <OpenModule key={m.instanceId} m={m} />
      ))}
      {/* Außen-/Verschlussmodule am echten Anker — inklusive ihrer echten
          Zeichnung (Knopf, Lasche, Magnet …) aus modules.ts. */}
      {exteriors.map((m) => (
        <g key={m.instanceId}>
          <rect
            x={m.rect.x}
            y={m.rect.y}
            width={m.rect.w}
            height={m.rect.h}
            rx={Math.min(3, m.rect.w / 4)}
            fill={FABRIC}
            stroke={INK}
            strokeWidth={0.9}
            strokeDasharray="2.5 1.8"
          />
          <OpenModule m={m} />
          {m.anchorEdge === 'fore-right' || m.anchorEdge === 'fore-left' || m.anchorEdge === 'wrap' ? (
            <line
              x1={m.anchorEdge === 'fore-left' ? m.rect.x + m.rect.w : m.rect.x}
              y1={m.rect.y + m.rect.h * 0.25}
              x2={m.anchorEdge === 'fore-left' ? m.rect.x + m.rect.w : m.rect.x}
              y2={m.rect.y + m.rect.h * 0.75}
              stroke={ACCENT}
              strokeWidth={1.2}
              strokeLinecap="round"
            />
          ) : null}
        </g>
      ))}
    </svg>
  );
}

/**
 * Komplette Illustration einer Vorlage: links geschlossen, rechts geöffnet.
 * `variant="card"` für die Galerie, `variant="thumb"` für kompakte Karten
 * (Projekt-Tab). Die Datenquelle ist in beiden Fällen `buildTemplate(id)`.
 */
export function TemplateIllustration({
  templateId,
  name,
  variant = 'card',
  showLabels = true,
  showCaption = true,
}: {
  readonly templateId: TemplateId;
  /** Anzeigename aus den Vorlagendaten (Single Source of Truth). */
  readonly name: string;
  readonly variant?: 'card' | 'thumb';
  readonly showLabels?: boolean;
  /** Maßzeile unter der Zeichnung — auf der Landingpage steht sie als Karten-Meta. */
  readonly showCaption?: boolean;
}): JSX.Element {
  // construct() ist rein, aber nicht ganz billig; Karten rendern oft
  // (Hover/State), die Vorlage ändert sich dabei nie.
  const { construction, d, panels } = useMemo(() => {
    const project = buildTemplate(templateId);
    return { construction: construct(project), d: designView(normalizeBase(project.base)), panels: project.base.panels };
  }, [templateId]);
  const vb = variant === 'card' ? { w: 340, h: 188 } : { w: 240, h: 118 };
  const closedBox = variant === 'card' ? { x: 12, y: 30, w: 112, h: 132 } : { x: 8, y: 24, w: 86, h: 84 };
  const openBox = variant === 'card' ? { x: 150, y: 30, w: 178, h: 140 } : { x: 110, y: 24, w: 122, h: 84 };

  // Geschlossene Form proportional in die linke Box einpassen.
  const closedScale = Math.min(closedBox.w / Math.max(1, d.closedW), closedBox.h / Math.max(1, d.closedH));
  const cw = d.closedW * closedScale;
  const ch = d.closedH * closedScale;
  const cx = closedBox.x + (closedBox.w - cw) / 2;
  const cy = closedBox.y + (closedBox.h - ch) / 2;

  const labelY = variant === 'card' ? vb.h - 6 : vb.h - 3;
  const captionSize = variant === 'card' ? 9.5 : 8;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${vb.w} ${vb.h}`}
      preserveAspectRatio="xMidYMid meet"
      className={`tpl-illu tpl-illu-${variant}`}
      role="img"
      aria-label={t('landing.illu.label', { name })}
      data-template-illustration={templateId}
    >
      {/* Ruhiger Hintergrund: zwei Flächen statt Karte-in-Karte */}
      <rect x={0.5} y={0.5} width={vb.w - 1} height={vb.h - 1} rx={variant === 'card' ? 10 : 6} fill="#f8f1e3" />
      {showLabels ? (
        <>
          <text x={closedBox.x + closedBox.w / 2} y={variant === 'card' ? 17 : 14} textAnchor="middle" fontSize={captionSize} fill="#6f6555" fontWeight={600} letterSpacing="0.06em">
            {t(panels ? 'collection.closedPrinciple' : 'landing.illu.closed').toUpperCase()}
          </text>
          <text x={openBox.x + openBox.w / 2} y={variant === 'card' ? 17 : 14} textAnchor="middle" fontSize={captionSize} fill="#6f6555" fontWeight={600} letterSpacing="0.06em">
            {t('landing.illu.open').toUpperCase()}
          </text>
        </>
      ) : null}
      <g transform={`translate(${cx} ${cy})`} data-view="closed" data-silhouette={d.silhouette}>
        {panels && panels.length > 1 ? (
          <g data-folded-panels={panels.length}>
            {panels.map((panel, i) => {
              const offset = (panels.length - i - 1) * 2;
              return <rect key={panel.id} x={offset} y={offset} width={cw - panels.length * 2} height={ch - panels.length * 2}
                fill={i === panels.length - 1 ? FABRIC : FABRIC_EDGE} stroke={INK} strokeWidth={STROKE} />;
            })}
          </g>
        ) : <ClosedSilhouette
          d={d}
          x={0}
          y={0}
          w={cw}
          h={ch}
          closureTypeIds={construction.modules.filter((m) => m.exterior).map((m) => m.typeId)}
        />}
      </g>
      <OpenView panels={panels} construction={construction} x={openBox.x} y={openBox.y} w={openBox.w} h={openBox.h} />
      {showLabels && showCaption ? (
        <text x={vb.w / 2} y={labelY} textAnchor="middle" fontSize={variant === 'card' ? 9 : 7.5} fill="#7a6f5c">
          {d.closedD > 0
            ? t('landing.illu.caption', { w: d.closedW, h: d.closedH, d: d.closedD })
            : t('landing.illu.captionFlat', { w: d.closedW, h: d.closedH })}
        </text>
      ) : null}
    </svg>
  );
}