import { useMemo, useState } from 'react';
import { polygonPath, roundedRectPath } from '../core/geometry';
import { buildFabricPlanVisualModel, type FabricPlan } from '../core/nesting';
import type { ComputedPiece } from '../core/construction';
import type { MaterialKind } from '../core/types';
import { fmtMm, t } from '../i18n/de';

interface Props {
  readonly plan: FabricPlan;
  readonly allPlans?: Readonly<Partial<Record<MaterialKind, FabricPlan>>>;
  readonly pieces: readonly ComputedPiece[];
  readonly unit: 'mm' | 'cm';
  readonly seamAllowanceMm: number;
  readonly onChangeFabricWidth?: (widthMm: number) => void;
  readonly onChangePieceGap?: (gapMm: number) => void;
}

const SHEET_KINDS: readonly MaterialKind[] = ['fabric', 'contrast', 'lining', 'interfacing', 'batting', 'vinyl', 'mesh'];
const FABRIC_WIDTH_PRESETS = [1100, 1400, 1500] as const;
const GAP_PRESETS = [5, 10, 15, 20] as const;

export function FabricPlanDiagram({
  plan,
  allPlans,
  pieces,
  unit,
  seamAllowanceMm,
  onChangeFabricWidth,
  onChangePieceGap,
}: Props): JSX.Element {
  const availableKinds = useMemo(() => {
    if (!allPlans) return [plan.material];
    const list = SHEET_KINDS.filter((k) => {
      const p = allPlans[k];
      return p !== undefined && p.pieces.length > 0;
    });
    return list.length > 0 ? list : [plan.material];
  }, [allPlans, plan.material]);

  const [selectedKind, setSelectedKind] = useState<MaterialKind>(plan.material);
  const activeKind: MaterialKind = availableKinds.includes(selectedKind)
    ? selectedKind
    : (availableKinds[0] ?? plan.material);
  const activePlan = (allPlans && allPlans[activeKind]) || plan;

  const visual = useMemo(
    () =>
      buildFabricPlanVisualModel(activePlan, (placed) => {
        const src = pieces[placed.sourcePieceIndex];
        return t(src?.nameKey ?? placed.nameKey);
      }),
    [activePlan, pieces],
  );

  const padTop = 30;
  const padLeft = 16;
  const padRight = 34;
  const padBottom = 16;
  const maxRightMm = Math.max(
    visual.canvasWidthMm,
    ...visual.pieces.map((vp) => vp.cutRect.x + vp.cutRect.w),
  );
  const viewBoxW = padLeft + maxRightMm + padRight;
  const viewBoxH = padTop + visual.canvasHeightMm + padBottom;
  const usesProjectFabricWidth = activeKind === 'fabric' || activeKind === 'contrast' || activeKind === 'lining';
  const rowWord = activePlan.rows === 1 ? t('mat.rowOne') : t('mat.rowMany');

  return (
    <div className="fabric-plan-card" data-testid="fabric-plan-diagram">
      <div className="fabric-plan-toolbar">
        {availableKinds.length > 1 ? (
          <div className="fabric-preset-bar">
            <div className="seg" role="tablist" aria-label={t('mat.tab.plan')}>
              {availableKinds.map((kind) => {
                const kp = allPlans?.[kind];
                const isSelected = kind === activeKind;
                return (
                  <button
                    key={kind}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    /* `aria-pressed` ist auf `role="tab"` nicht erlaubt (#84). */
                    onClick={() => setSelectedKind(kind)}
                  >
                    {t(`mat.${kind}`)} ({kp?.pieces.length ?? 0})
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {usesProjectFabricWidth && onChangeFabricWidth ? (
          <div className="fabric-preset-bar">
            <span className="field-label" style={{ margin: 0 }}>{t('mat.fabricQuick')}:</span>
            <div className="seg" role="group" aria-label={t('mat.fabricQuick')}>
              {FABRIC_WIDTH_PRESETS.map((w) => (
                <button
                  key={w}
                  type="button"
                  data-testid={`fabric-width-${w}`}
                  aria-pressed={activePlan.fabricWidthMm === w}
                  onClick={() => onChangeFabricWidth(w)}
                >
                  {fmtMm(w, unit)}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {onChangePieceGap ? (
          <div className="fabric-preset-bar">
            <span className="field-label" style={{ margin: 0 }}>{t('mat.gapQuick')}:</span>
            <div className="seg" role="group" aria-label={t('mat.gapQuick')}>
              {GAP_PRESETS.map((g) => (
                <button
                  key={g}
                  type="button"
                  data-testid={`piece-gap-${g}`}
                  aria-pressed={activePlan.gapMm === g}
                  onClick={() => onChangePieceGap(g)}
                >
                  {g} mm
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {!activePlan.fitsInUsableWidth ? (
        <div className="fabric-plan-alert" role="status">
          {t('mat.oversizeWarn', { usable: fmtMm(activePlan.usableWidthMm, unit) })}
        </div>
      ) : null}

      <div className="fabric-plan-kpis">
        <span>
          {t('mat.usableWidth', {
            usable: fmtMm(activePlan.usableWidthMm, unit),
            selvedge: fmtMm(activePlan.selvedgeLeftMm, unit),
          })}
        </span>
        <span>
          {t('mat.utilization', {
            pct: activePlan.utilizationPct.toFixed(1).replace('.', ','),
            rows: activePlan.rows,
            rowWord,
          })}
        </span>
        <span>
          {t('mat.netHeight', {
            height: fmtMm(activePlan.usedHeightMm, unit),
            raw: activePlan.rawMeters.toFixed(2).replace('.', ','),
          })}
        </span>
        <strong>
          {t('mat.reserveDetail', {
            pct: activePlan.wastePct,
            reserve: activePlan.reserveMeters.toFixed(2).replace('.', ','),
            total: activePlan.meters.toFixed(2).replace('.', ','),
          })}
        </strong>
      </div>

      {activePlan.pieces.length > 0 ? (
        <div className="fabric-plan-svg-wrap">
          <svg
            className="fabric-plan"
            viewBox={`0 0 ${viewBoxW} ${viewBoxH}`}
            role="img"
            aria-label={t('mat.tab.plan')}
            data-fabric-width={activePlan.fabricWidthMm}
            data-usable-width={activePlan.usableWidthMm}
            data-used-height={activePlan.usedHeightMm}
            data-piece-gap={activePlan.gapMm}
          >
            <g transform={`translate(${padLeft}, ${padTop})`}>
              <rect
                x={0}
                y={0}
                width={visual.canvasWidthMm}
                height={visual.canvasHeightMm}
                className="fabric-plan__sheet"
              />
              {visual.leftSelvedgeRect.w > 0 ? (
                <rect
                  x={visual.leftSelvedgeRect.x}
                  y={0}
                  width={visual.leftSelvedgeRect.w}
                  height={visual.canvasHeightMm}
                  className="fabric-plan__selvedge"
                />
              ) : null}
              {visual.rightSelvedgeRect.w > 0 ? (
                <rect
                  x={visual.rightSelvedgeRect.x}
                  y={0}
                  width={visual.rightSelvedgeRect.w}
                  height={visual.canvasHeightMm}
                  className="fabric-plan__selvedge"
                />
              ) : null}
              <line
                x1={activePlan.xMinMm}
                y1={0}
                x2={activePlan.xMinMm}
                y2={visual.canvasHeightMm}
                className="fabric-plan__usable-bound"
              />
              <line
                x1={activePlan.xMaxMm}
                y1={0}
                x2={activePlan.xMaxMm}
                y2={visual.canvasHeightMm}
                className="fabric-plan__usable-bound"
              />

              <line
                x1={0}
                y1={-10}
                x2={visual.canvasWidthMm}
                y2={-10}
                className="fabric-plan__dim-line"
              />
              <text
                x={visual.canvasWidthMm / 2}
                y={-15}
                textAnchor="middle"
                fontSize={12}
                className="fabric-plan__dim-text"
              >
                {fmtMm(activePlan.fabricWidthMm, unit)} · {t('mat.usableWidth', {
                  usable: fmtMm(activePlan.usableWidthMm, unit),
                  selvedge: fmtMm(activePlan.selvedgeLeftMm, unit),
                })}
              </text>

              <text
                x={visual.canvasWidthMm + 12}
                y={visual.canvasHeightMm / 2}
                textAnchor="middle"
                fontSize={11.5}
                transform={`rotate(90 ${visual.canvasWidthMm + 12} ${visual.canvasHeightMm / 2})`}
                className="fabric-plan__dim-text"
              >
                {fmtMm(activePlan.usedHeightMm, unit)}
              </text>

              {visual.pieces.map((vp) => {
                const p = vp.placed;
                const cutPath =
                  p.contour.kind === 'polygon' && p.worldPolygon
                    ? polygonPath(p.worldPolygon)
                    : roundedRectPath(vp.cutRect, p.radius);
                const lbl = vp.label;
                const rotAttr =
                  lbl.orientation === 'vertical'
                    ? `rotate(-90 ${lbl.centerX} ${lbl.centerY})`
                    : undefined;
                const primaryY = lbl.secondaryText
                  ? lbl.centerY - lbl.secondaryFontSizeMm * 0.55
                  : lbl.centerY + lbl.fontSizeMm * 0.34;

                return (
                  <g
                    key={p.instanceKey}
                    className={
                      !p.fitsWidth
                        ? 'fabric-plan__piece-group fabric-plan__piece-group--oversize'
                        : p.role === 'panel'
                          ? 'fabric-plan__piece-group fabric-plan__piece-group--panel'
                          : 'fabric-plan__piece-group'
                    }
                    data-piece-id={p.pieceId}
                    data-instance-key={p.instanceKey}
                    data-x={p.rect.x}
                    data-y={p.rect.y}
                    data-w={p.rect.w}
                    data-h={p.rect.h}
                    data-rot={p.rotationDeg}
                  >
                    <title>
                      {`${vp.badgeNumber}. ${vp.title} — ${vp.dimensionLabel} @ (${p.rect.x}, ${p.rect.y}) mm${p.rotationDeg ? ` · ${p.rotationDeg}°` : ''}`}
                    </title>
                    <path d={cutPath} className="fabric-plan__piece" />
                    {vp.worldNetRect ? (
                      <rect
                        x={vp.worldNetRect.x}
                        y={vp.worldNetRect.y}
                        width={vp.worldNetRect.w}
                        height={vp.worldNetRect.h}
                        className="fabric-plan__sew"
                      />
                    ) : null}
                    {vp.foldLine ? (
                      <line
                        x1={vp.foldLine.x1}
                        y1={vp.foldLine.y1}
                        x2={vp.foldLine.x2}
                        y2={vp.foldLine.y2}
                        className="fabric-plan__fold"
                      />
                    ) : null}
                    {vp.grainArrow ? (
                      <g className="fabric-plan__grain">
                        <line
                          x1={vp.grainArrow.x1}
                          y1={vp.grainArrow.y1}
                          x2={vp.grainArrow.x2}
                          y2={vp.grainArrow.y2}
                        />
                        <polyline
                          points={`${vp.grainArrow.headStartA[0]},${vp.grainArrow.headStartA[1]} ${vp.grainArrow.x1},${vp.grainArrow.y1} ${vp.grainArrow.headStartB[0]},${vp.grainArrow.headStartB[1]}`}
                        />
                        <polyline
                          points={`${vp.grainArrow.headEndA[0]},${vp.grainArrow.headEndA[1]} ${vp.grainArrow.x2},${vp.grainArrow.y2} ${vp.grainArrow.headEndB[0]},${vp.grainArrow.headEndB[1]}`}
                        />
                      </g>
                    ) : null}
                    {p.rect.w >= 14 && p.rect.h >= 14 ? (
                      <g transform={rotAttr} className="fabric-plan__labels">
                        <text
                          x={lbl.centerX}
                          y={primaryY}
                          textAnchor="middle"
                          fontSize={lbl.fontSizeMm}
                          className="fabric-plan__label-primary"
                        >
                          {lbl.primaryText}
                        </text>
                        {lbl.secondaryText ? (
                          <text
                            x={lbl.centerX}
                            y={lbl.centerY + lbl.fontSizeMm * 0.78}
                            textAnchor="middle"
                            fontSize={lbl.secondaryFontSizeMm}
                            className="fabric-plan__label-secondary"
                          >
                            {lbl.secondaryText}
                          </text>
                        ) : null}
                      </g>
                    ) : null}
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
      ) : null}

      <p className="hint" style={{ marginTop: 10, marginBottom: 0 }}>
        {t('mat.separationNote', {
          sa: fmtMm(seamAllowanceMm, unit),
          gap: fmtMm(activePlan.gapMm, unit),
          waste: activePlan.wastePct,
        })}
      </p>

      {visual.pieces.length > 0 ? (
        <details className="fabric-plan-legend-wrap">
          <summary>{t('mat.legendTitle', { count: visual.pieces.length })}</summary>
          <ol className="fabric-plan-legend">
            {visual.pieces.map((vp) => {
              const p = vp.placed;
              return (
                <li key={p.instanceKey} className="fabric-plan-legend__item">
                  <span className="fabric-plan-legend__num">{vp.badgeNumber}.</span>
                  <span className="fabric-plan-legend__name">
                    {vp.title}
                    {p.totalCopies > 1 ? ` (${p.copyIndex}/${p.totalCopies})` : ''}
                  </span>
                  <span className="fabric-plan-legend__meta">
                    {fmtMm(p.rect.w, unit)} × {fmtMm(p.rect.h, unit)}
                    {p.rotationDeg !== 0 ? ` · ${t('mat.rotatedBadge', { deg: p.rotationDeg })}` : ''}
                  </span>
                </li>
              );
            })}
          </ol>
        </details>
      ) : null}
    </div>
  );
}
