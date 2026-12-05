/** Schnittmuster: echte Teile aus der Konstruktion, Detail-Vorschau, SVG- und PDF-Export, A4-Aufteilung. */
import { useState } from 'react';
import { mm, polygonPath, roundedRectPath } from '../core/geometry';
import { canExport, downloadText, fileName, tilePiece, timestampForFile, toSvg, totalPages } from '../core/export';
import { industrialSpec } from '../core/industrial';
import type { ComputedPiece } from '../core/construction';
import { useStore } from '../state/store';
import { fmtMm, t } from '../i18n/de';
import { Icon } from './icons';
import { FabricPlanDiagram } from './FabricPlanDiagram';
import { QualityBadge } from './QualityCard';
import { Button, Panel, Switch } from './parts/primitives';

const SEAM_PRESETS = [7, 10, 12, 15] as const;
const pieceKey = (piece: ComputedPiece): string => `${piece.sourceModuleId ?? 'base'}:${piece.id}`;

function escXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildSinglePieceSvg(p: ComputedPiece, name: string): string {
  const pad = 10;
  const safeName = escXml(name);
  const hasSA = p.netW < p.w || p.netH < p.h;
  const netRadius = Math.max(0, p.radius - Math.min(p.netRect.x, p.netRect.y));
  const outer = p.cutPoly && p.cutPoly.length >= 3
    ? polygonPath(p.cutPoly.map((pt) => ({ x: mm(pt.x), y: mm(pt.y) })))
    : roundedRectPath({ x: mm(0), y: mm(0), w: p.w, h: p.h }, p.radius);
  const net = hasSA
    ? (p.poly && p.poly.length >= 3
      ? polygonPath(p.poly.map((pt) => ({ x: mm(pt.x), y: mm(pt.y) })))
      : roundedRectPath(p.netRect, netRadius))
    : '';
  const foldPath =
    p.foldEdge === 'top'
      ? `M2,0 H${p.w - 2}`
      : p.foldEdge === 'bottom'
        ? `M2,${p.h} H${p.w - 2}`
        : p.foldEdge === 'left'
          ? `M0,2 V${p.h - 2}`
          : p.foldEdge === 'right'
            ? `M${p.w},2 V${p.h - 2}`
            : '';
  const grainSvg =
    p.grain === 'crosswise'
      ? `  <path d="M6,${p.h / 2} H${Math.max(12, p.w - 6)} M${Math.max(12, p.w - 6) - 4},${p.h / 2 - 2.5} L${Math.max(12, p.w - 6)},${p.h / 2} L${Math.max(12, p.w - 6) - 4},${p.h / 2 + 2.5}" fill="none" stroke="#5e5c57" stroke-width="0.3" />`
      : p.grain === 'lengthwise'
        ? `  <path d="M${p.w / 2},6 V${Math.max(12, p.h - 6)} M${p.w / 2 - 2.5},10 L${p.w / 2},6 L${p.w / 2 + 2.5},10" fill="none" stroke="#5e5c57" stroke-width="0.3" />`
        : '';
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${p.w + pad * 2}mm" height="${p.h + pad * 2}mm" viewBox="${-pad} ${-pad} ${p.w + pad * 2} ${p.h + pad * 2}">`,
    `  <title>${safeName}</title>`,
    `  <path d="${outer}" fill="none" stroke="#181715" stroke-width="0.4" />`,
    hasSA ? `  <path d="${net}" fill="none" stroke="#706e68" stroke-width="0.3" stroke-dasharray="3 2" />` : '',
    foldPath ? `  <path d="${foldPath}" fill="none" stroke="#2d6e5f" stroke-width="0.5" stroke-dasharray="4 2" />` : '',
    ...(p.spineLines ?? []).map((sx) => `  <path d="M${sx},2 V${p.h - 2}" fill="none" stroke="#2d6e5f" stroke-width="0.5" stroke-dasharray="4 2" />`),
    ...(p.placements ?? []).map(
      (pl) =>
        `  <rect x="${pl.rect.x}" y="${pl.rect.y}" width="${pl.rect.w}" height="${pl.rect.h}" fill="none" stroke="#5e5c57" stroke-width="0.3" stroke-dasharray="2 2" />` +
        `<text x="${pl.rect.x + pl.rect.w / 2}" y="${pl.rect.y + pl.rect.h / 2 + 1.2}" text-anchor="middle" font-size="3.2" fill="#5e5c57">${escXml(pl.label)}</text>`,
    ),
    grainSvg,
    `  <text x="${p.w / 2}" y="${p.h / 2}" text-anchor="middle" font-family="sans-serif" font-size="5" fill="#181715">${safeName} (${p.count}x, ${p.w}x${p.h} mm)</text>`,
    `</svg>`,
  ]
    .flat()
    .filter(Boolean)
    .join('\n');
}

export function PatternView({ onPrint, onPrintInstructions }: { onPrint: () => void; onPrintInstructions: () => void }): JSX.Element {
  const c = useStore((s) => s.construction);
  const project = useStore((s) => s.project);
  const setPar = useStore((s) => s.setPar);
  const toast = useStore((s) => s.toast);
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [showTiles, setShowTiles] = useState(true);
  const [previewZoom, setPreviewZoom] = useState(1);
  const cut = c.pieces.filter((p) => p.kind === 'cut');
  const errors = c.findings.filter((f) => f.severity === 'error');
  const eligibility = canExport(c);
  const unit = project.settings.unit;
  const inspected = inspectId ? cut.find((p) => pieceKey(p) === inspectId) ?? null : null;

  const exportSvg = (): void => {
    if (!eligibility.ok) {
      toast(eligibility.errorCount > 0 ? t('toast.blocked', { n: eligibility.errorCount }) : t('toast.blockedPlan'), 'error');
      return;
    }
    downloadText(fileName(project.name, 'schnittmuster', 'svg'), 'image/svg+xml', toSvg(c));
    toast(t('toast.svgSaved'), 'ok');
  };


  return (
    <div className="view-scroll">
      <div className="doc">
        <div className="doc-head">
          <div>
            <h2 className="doc-title">{t('pattern.title')}</h2>
            <p className="doc-sub">
              {t(cut.length === 1 ? 'pattern.piece' : 'pattern.pieces', { n: cut.length })} · {t('pattern.pages', { n: totalPages(c) })}
            </p>
          </div>
          <div className="doc-actions">
            <Button variant="outline" icon="image" onClick={exportSvg} disabled={!eligibility.ok} title={!eligibility.ok ? (errors.length > 0 ? t('pattern.blocked', { n: errors.length }) : t('pattern.blockedPlan')) : undefined}>
              {t('pattern.svg')}
            </Button>
            <Button variant="accent" icon="printer" onClick={onPrint} disabled={!eligibility.ok} title={!eligibility.ok ? (errors.length > 0 ? t('pattern.blocked', { n: errors.length }) : t('pattern.blockedPlan')) : undefined}>
              {t('pattern.pdf')}
            </Button>
          </div>
        </div>

        {!eligibility.ok ? (
          <div
            className="panel"
            style={{ borderColor: 'var(--error)', background: 'var(--error-soft)', padding: 14, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}
            role="alert"
          >
            <Icon name="error" size={18} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600, color: 'var(--error)' }}>
                {errors.length > 0 ? t('pattern.blocked', { n: errors.length }) : t('pattern.blockedPlan')}
              </div>
              {errors[0] ? <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>{t(`rule.${errors[0].ruleId}.detail`, errors[0].values)}</div> : null}
            </div>
            <QualityBadge evaluation={c.evaluation} />
          </div>
        ) : (
          <div
            className="panel"
            style={{ borderColor: 'var(--ok)', background: 'var(--ok-soft)', padding: '10px 14px', display: 'flex', gap: 10, alignItems: 'center', fontSize: 12, flexWrap: 'wrap' }}
          >
            <Icon name="check" size={14} />
            <span style={{ flex: 1 }}>
              {t('pattern.ready')} · {t(c.metrics.cutPieceCount === 1 ? 'pattern.piece' : 'pattern.pieces', { n: c.metrics.cutPieceCount })} · {(c.metrics.seamLengthMm / 1000).toFixed(1).replace('.', ',')} m Naht
            </span>
            <QualityBadge evaluation={c.evaluation} />
          </div>
        )}

        <Panel title={t('pattern.calibration')}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
              <svg width={100} height={100} viewBox="0 0 50 50" style={{ border: '1px solid var(--ink)', flex: 'none' }} role="img" aria-label="50 mm Kalibrierquadrat">
                <path d="M0,0 h50 v50 h-50 Z" fill="none" stroke="var(--ink)" strokeWidth={0.4} />
                <path d="M0,0 L50,50 M50,0 L0,50" stroke="var(--line-strong)" strokeWidth={0.2} />
              </svg>
              <p className="hint" style={{ maxWidth: 380, margin: 0 }}>
                {t('pattern.calibrationHint')}
              </p>
            </div>
            <div>
              <div className="field-label" style={{ marginBottom: 4 }}>{t('pattern.quickSeam')}</div>
              <div className="seg" role="group" aria-label={t('pattern.quickSeam')}>
                {SEAM_PRESETS.map((sa) => (
                  <button
                    key={sa}
                    type="button"
                    aria-pressed={project.settings.seamAllowanceMm === sa}
                    onClick={() => setPar((p) => ({ ...p, settings: { ...p.settings, seamAllowanceMm: mm(sa) } }), { mergeKey: 'setting:seamAllowanceMm' })}
                  >
                    {sa} mm
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Panel>

        <Panel title={t('pattern.tile')} flush>
          <div className="table-scroll">
            <table className="data">
              <thead>
                <tr>
                  <th>Teil</th>
                  <th style={{ textAlign: 'right' }}>Maße ({unit})</th>
                  <th style={{ textAlign: 'right' }}>Nähmaß</th>
                  <th style={{ textAlign: 'right' }}>Anz.</th>
                  <th>A4-Seiten</th>
                </tr>
              </thead>
              <tbody>
                {cut.map((p) => {
                  const tiles = tilePiece(p);
                  return (
                    <tr key={pieceKey(p)}>
                      <td style={{ fontWeight: 500 }}>{t(p.nameKey)}</td>
                      <td className="num">
                        {fmtMm(p.w, unit)} × {fmtMm(p.h, unit)}
                      </td>
                      <td className="num" style={{ color: 'var(--ink-3)' }}>
                        {fmtMm(p.netW, unit)} × {fmtMm(p.netH, unit)}
                      </td>
                      <td className="num">{p.count}×</td>
                      <td className="mono" style={{ color: 'var(--ink-2)' }}>
                        {tiles.map((x) => x.label).join(' · ')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="piece-grid">
          {cut.map((p) => {
            const maxW = 200;
            const maxH = 130;
            const s = Math.min(maxW / Math.max(1, p.w), maxH / Math.max(1, p.h));
            const hasSA = p.netW < p.w || p.netH < p.h;
            const netRadius = Math.max(0, p.radius - Math.min(p.netRect.x, p.netRect.y));
            const srcMod = p.sourceModuleId ? c.modules.find((m) => m.instanceId === p.sourceModuleId) : undefined;
            const srcSpec = srcMod ? industrialSpec(srcMod.typeId) : undefined;
            return (
              <div className="piece-card" key={pieceKey(p)}>
                <div className="piece-card-head">
                  <span className="piece-card-name">{t(p.nameKey)}</span>
                  <span className="badge solid">{p.count}×</span>
                </div>
                {srcSpec ? (
                  <div className="piece-ind-strip">
                    <span>{srcSpec.isoStitch}</span>
                    <span>{srcSpec.isoSeam}</span>
                  </div>
                ) : null}
                <div className="piece-card-svg">
                  <svg width={Math.max(20, p.w * s)} height={Math.max(20, p.h * s)} viewBox={`0 0 ${p.w} ${p.h}`} role="img" aria-label={t(p.nameKey)}>
                    <path
                      d={p.cutPoly && p.cutPoly.length >= 3 ? polygonPath(p.cutPoly.map((pt) => ({ x: mm(pt.x), y: mm(pt.y) }))) : roundedRectPath({ x: mm(0), y: mm(0), w: p.w, h: p.h }, p.radius)}
                      fill="#fff"
                      stroke="var(--ink)"
                      strokeWidth={Math.max(0.4, 1 / s)}
                    />
                    {hasSA ? (
                      <path
                        d={p.poly && p.poly.length >= 3 ? polygonPath(p.poly.map((pt) => ({ x: mm(pt.x), y: mm(pt.y) }))) : roundedRectPath(p.netRect, netRadius)}
                        fill="none"
                        stroke="var(--ink-3)"
                        strokeWidth={Math.max(0.3, 0.8 / s)}
                        strokeDasharray={`${4 / s} ${3 / s}`}
                      />
                    ) : null}
                    {p.foldEdge === 'top' ? (
                      <path d={`M2,0 H${p.w - 2}`} stroke="var(--geo-fold)" strokeWidth={Math.max(0.4, 1 / s)} strokeDasharray={`${5 / s} ${2 / s}`} />
                    ) : p.foldEdge === 'bottom' ? (
                      <path d={`M2,${p.h} H${p.w - 2}`} stroke="var(--geo-fold)" strokeWidth={Math.max(0.4, 1 / s)} strokeDasharray={`${5 / s} ${2 / s}`} />
                    ) : p.foldEdge === 'left' ? (
                      <path d={`M0,2 V${p.h - 2}`} stroke="var(--geo-fold)" strokeWidth={Math.max(0.4, 1 / s)} strokeDasharray={`${5 / s} ${2 / s}`} />
                    ) : p.foldEdge === 'right' ? (
                      <path d={`M${p.w},2 V${p.h - 2}`} stroke="var(--geo-fold)" strokeWidth={Math.max(0.4, 1 / s)} strokeDasharray={`${5 / s} ${2 / s}`} />
                    ) : null}
                    {(p.spineLines ?? []).map((sx) => (
                      <path key={`sp${sx}`} d={`M${sx},2 V${p.h - 2}`} fill="none" stroke="var(--geo-fold)" strokeWidth={Math.max(0.4, 1 / s)} strokeDasharray={`${5 / s} ${2 / s}`} />
                    ))}
                    {(p.crossLines ?? []).map((cy) => (
                      <path key={`cr${cy}`} d={`M2,${cy} H${p.w - 2}`} fill="none" stroke="var(--geo-fold)" strokeWidth={Math.max(0.4, 1 / s)} strokeDasharray={`${5 / s} ${2 / s}`} />
                    ))}
                    {(p.placements ?? []).map((pl) => (
                      <rect
                        key={`pl-${pl.label}-${Math.round(pl.rect.x)}-${Math.round(pl.rect.y)}`}
                        x={pl.rect.x}
                        y={pl.rect.y}
                        width={pl.rect.w}
                        height={pl.rect.h}
                        fill="none"
                        stroke="var(--ink-2)"
                        strokeWidth={Math.max(0.3, 0.7 / s)}
                        strokeDasharray={`${3 / s} ${2 / s}`}
                      />
                    ))}
                    {p.grain === 'crosswise' ? (
                      <>
                        <path d={`M${3 / s},${p.h / 2} H${Math.max(6 / s, p.w - 3 / s)}`} stroke="var(--ink-2)" strokeWidth={Math.max(0.3, 0.8 / s)} />
                        <path
                          d={`M${p.w - 8 / s},${p.h / 2 - 3 / s} L${p.w - 3 / s},${p.h / 2} L${p.w - 8 / s},${p.h / 2 + 3 / s}`}
                          fill="none"
                          stroke="var(--ink-2)"
                          strokeWidth={Math.max(0.3, 0.8 / s)}
                        />
                      </>
                    ) : (
                      <>
                        <path d={`M${p.w / 2},${3 / s} V${Math.max(6 / s, p.h - 3 / s)}`} stroke="var(--ink-2)" strokeWidth={Math.max(0.3, 0.8 / s)} />
                        <path
                          d={`M${p.w / 2 - 3 / s},${8 / s} L${p.w / 2},${3 / s} L${p.w / 2 + 3 / s},${8 / s}`}
                          fill="none"
                          stroke="var(--ink-2)"
                          strokeWidth={Math.max(0.3, 0.8 / s)}
                        />
                      </>
                    )}
                  </svg>
                </div>
                <div className="piece-card-meta">
                  <span>
                    {fmtMm(p.w, unit)} × {fmtMm(p.h, unit)}
                  </span>
                  <button
                    type="button"
                    className="piece-inspect-btn"
                    onClick={() => { setPreviewZoom(1); setInspectId(pieceKey(p)); }}
                  >
                    {t('pattern.inspect')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {inspected ? (() => {
          const tiles = tilePiece(inspected);
          const hasSA = inspected.netW < inspected.w || inspected.netH < inspected.h;
          const netRadius = Math.max(0, inspected.radius - Math.min(inspected.netRect.x, inspected.netRect.y));
          const maxW = 460;
          const maxH = 320;
          const s = Math.min(maxW / Math.max(1, inspected.w), maxH / Math.max(1, inspected.h));
          const pName = t(inspected.nameKey);
          const srcMod = inspected.sourceModuleId ? c.modules.find((m) => m.instanceId === inspected.sourceModuleId) : undefined;
          const srcSpec = srcMod ? industrialSpec(srcMod.typeId) : undefined;
          const nzTop = Math.round(inspected.netRect.y);
          const nzLeft = Math.round(inspected.netRect.x);
          const nzRight = Math.max(0, Math.round(inspected.w - inspected.netRect.x - inspected.netRect.w));
          const nzBottom = Math.max(0, Math.round(inspected.h - inspected.netRect.y - inspected.netRect.h));
          const reinfMarks =
            srcSpec && srcMod && inspected.material !== 'interfacing' && inspected.material !== 'batting'
              ? srcSpec
                  .reinforcements(srcMod.params, inspected.netRect.w, inspected.netRect.h)
                  .filter(
                    (mk) =>
                      mk.x >= -0.5 &&
                      mk.y >= -0.5 &&
                      mk.x + mk.w <= inspected.netRect.w + 0.5 &&
                      mk.y + mk.h <= inspected.netRect.h + 0.5,
                  )
              : [];
          return (
            <div
              className="modal-backdrop"
              role="presentation"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) setInspectId(null);
              }}
            >
              <div className="modal-card piece-modal" role="dialog" aria-modal="true" aria-labelledby="piece-modal-title">
                <div className="modal-head">
                  <div>
                    <h3 id="piece-modal-title" className="modal-title">{pName}</h3>
                    <p className="hint" style={{ margin: '2px 0 0' }}>
                      {inspected.count}× · {t(`mat.${inspected.material}`)} · {fmtMm(inspected.w, unit)} × {fmtMm(inspected.h, unit)}
                      {hasSA ? ` (Nähmaß ${fmtMm(inspected.netW, unit)} × ${fmtMm(inspected.netH, unit)})` : ''}
                    </p>
                  </div>
                  <Button size="sm" icon="close" onClick={() => setInspectId(null)} ariaLabel={t('shortcuts.close')} />
                </div>

                <div className="piece-zoom-controls">
                  <Button icon="zoomOut" onClick={() => setPreviewZoom((z) => Math.max(0.5, z - 0.25))} title={t('canvas.zoomOut')} />
                  <Button onClick={() => setPreviewZoom(1)} title={t('pattern.zoomReset')}>{Math.round(previewZoom * 100)} %</Button>
                  <Button icon="zoomIn" onClick={() => setPreviewZoom((z) => Math.min(3, z + 0.25))} title={t('canvas.zoomIn')} />
                </div>
                <div className="piece-modal-svg">
                  <svg
                    width={Math.max(60, inspected.w * s) * previewZoom}
                    height={Math.max(60, inspected.h * s) * previewZoom}
                    viewBox={`0 0 ${inspected.w} ${inspected.h}`}
                    role="img"
                    aria-label={pName}
                  >
                    <path
                      d={inspected.cutPoly && inspected.cutPoly.length >= 3 ? polygonPath(inspected.cutPoly.map((pt) => ({ x: mm(pt.x), y: mm(pt.y) }))) : roundedRectPath({ x: mm(0), y: mm(0), w: inspected.w, h: inspected.h }, inspected.radius)}
                      fill="#fff"
                      stroke="var(--ink)"
                      strokeWidth={Math.max(0.5, 1.2 / s)}
                    />
                    {hasSA ? (
                      <path
                        d={inspected.poly && inspected.poly.length >= 3 ? polygonPath(inspected.poly.map((pt) => ({ x: mm(pt.x), y: mm(pt.y) }))) : roundedRectPath(inspected.netRect, netRadius)}
                        fill="none"
                        stroke="var(--ink-3)"
                        strokeWidth={Math.max(0.4, 0.9 / s)}
                        strokeDasharray={`${4 / s} ${3 / s}`}
                      />
                    ) : null}
                    {reinfMarks.length > 0 ? (
                      <g transform={`translate(${inspected.netRect.x}, ${inspected.netRect.y})`}>
                        {reinfMarks.map((mk, idx) =>
                          mk.kind === 'box-x' ? (
                            <g key={idx} stroke="#9a3412" strokeWidth={Math.max(0.4, 0.8 / s)} fill="none">
                              <rect x={mk.x} y={mk.y} width={mk.w} height={mk.h} />
                              <line x1={mk.x} y1={mk.y} x2={mk.x + mk.w} y2={mk.y + mk.h} />
                              <line x1={mk.x + mk.w} y1={mk.y} x2={mk.x} y2={mk.y + mk.h} />
                            </g>
                          ) : (
                            <rect key={idx} x={mk.x} y={mk.y} width={mk.w} height={mk.h} rx={0.5} fill="#9a3412" fillOpacity={0.65} />
                          ),
                        )}
                      </g>
                    ) : null}
                    {(inspected.spineLines ?? []).map((sx) => (
                      <path key={`msp${sx}`} d={`M${sx},2 V${inspected.h - 2}`} fill="none" stroke="var(--geo-fold)" strokeWidth={Math.max(0.4, 1 / s)} strokeDasharray={`${5 / s} ${2 / s}`} />
                    ))}
                    {(inspected.crossLines ?? []).map((cy) => (
                      <path key={`mcr${cy}`} d={`M2,${cy} H${inspected.w - 2}`} fill="none" stroke="var(--geo-fold)" strokeWidth={Math.max(0.4, 1 / s)} strokeDasharray={`${5 / s} ${2 / s}`} />
                    ))}
                    {(inspected.placements ?? []).map((pl) => (
                      <g key={`mpl-${pl.label}-${Math.round(pl.rect.x)}-${Math.round(pl.rect.y)}`}>
                        <rect
                          x={pl.rect.x}
                          y={pl.rect.y}
                          width={pl.rect.w}
                          height={pl.rect.h}
                          fill="none"
                          stroke="var(--ink-2)"
                          strokeWidth={Math.max(0.3, 0.8 / s)}
                          strokeDasharray={`${3 / s} ${2 / s}`}
                        />
                        <title>{pl.label}</title>
                      </g>
                    ))}
                    {showTiles ? tiles.map((tile) => (
                      <g key={tile.label}>
                        <rect
                          x={tile.srcRect.x}
                          y={tile.srcRect.y}
                          width={tile.srcRect.w}
                          height={tile.srcRect.h}
                          fill="none"
                          stroke="#2b6cb0"
                          strokeOpacity={0.45}
                          strokeWidth={Math.max(0.4, 0.9 / s)}
                          strokeDasharray={`${3 / s} ${2 / s}`}
                        />
                        <text
                          x={tile.srcRect.x + 6 / s}
                          y={tile.srcRect.y + 14 / s}
                          fontSize={10 / s}
                          fill="#2b6cb0"
                          fontWeight={600}
                        >
                          {tile.label}
                        </text>
                      </g>
                    )) : null}
                  </svg>
                </div>

                {srcSpec ? (
                  <div className="piece-ind-box">
                    <div className="piece-ind-box-head">
                      <strong>{t('ind.patternHint')}</strong>
                      <span className="ind-badge">{srcSpec.isoStitch}</span>
                      <span className="ind-badge">{srcSpec.isoSeam}</span>
                    </div>
                    <div className="kv ind-kv">
                      <dt>{t('ind.allowances')}</dt>
                      <dd>{`${nzTop} / ${nzRight} / ${nzBottom} / ${nzLeft} mm`}</dd>
                      <dt>{t('ind.stitchLen')}</dt>
                      <dd>{`${srcSpec.stitchLengthMm[0].toFixed(1).replace('.', ',')}–${srcSpec.stitchLengthMm[1].toFixed(1).replace('.', ',')} mm · ${t('ind.topstitch')} ${srcSpec.topstitchMm} mm`}</dd>
                      <dt>{t('ind.reinforcement')}</dt>
                      <dd>{t(srcSpec.reinforcementKey)}</dd>
                      <dt>{t('ind.edgeFinish')}</dt>
                      <dd>{t(srcSpec.edgeFinishKey)}</dd>
                      <dt>{t('ind.qc')}</dt>
                      <dd>{t(srcSpec.qcKey)}</dd>
                    </div>
                  </div>
                ) : null}

                <div className="piece-modal-foot">
                  <Switch label={t('pattern.tileOverlay')} checked={showTiles} onChange={setShowTiles} />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Button
                      size="sm"
                      variant="outline"
                      icon="download"
                      disabled={!eligibility.ok}
                      title={
                        !eligibility.ok
                          ? errors.length > 0
                            ? t('pattern.blocked', { n: errors.length })
                            : t('pattern.blockedPlan')
                          : t('pattern.downloadPiece')
                      }
                      onClick={() => {
                        if (!eligibility.ok) {
                          toast(eligibility.errorCount > 0 ? t('toast.blocked', { n: eligibility.errorCount }) : t('toast.blockedPlan'), 'error');
                          return;
                        }
                        downloadText(
                          fileName(`${project.name}-${pName}`, 'teil', 'svg'),
                          'image/svg+xml',
                          buildSinglePieceSvg(inspected, pName),
                        );
                        toast(t('toast.svgSaved'), 'ok');
                      }}
                    >
                      {t('pattern.downloadPiece')}
                    </Button>
                    <Button size="sm" variant="primary" onClick={() => setInspectId(null)}>
                      {t('shortcuts.close')}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          );
        })() : null}

        {c.fabricPlan && c.fabricPlan.pieces.length > 0 ? (
          <Panel title={t('mat.tab.plan')}>
            <FabricPlanDiagram
              plan={c.fabricPlan}
              allPlans={c.fabricPlans}
              pieces={c.pieces}
              unit={unit}
              seamAllowanceMm={project.settings.seamAllowanceMm}
              onChangeFabricWidth={(w) => setPar((p) => ({ ...p, settings: { ...p.settings, fabricWidthMm: mm(w) } }), { mergeKey: 'setting:fabricWidthMm' })}
              onChangePieceGap={(g) => setPar((p) => ({ ...p, settings: { ...p.settings, pieceGapMm: mm(g) } }), { mergeKey: 'setting:pieceGapMm' })}
            />
          </Panel>
        ) : null}

        <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
          <Button variant="outline" icon="printer" onClick={onPrintInstructions}>
            {t('instr.print')}
          </Button>
          <Button
            variant="outline"
            icon="download"
            onClick={() => {
              downloadText(fileName(project.name, 'projekt', 'json'), 'application/json', JSON.stringify(useStore.getState().exportProject(), null, 2));
              toast(t('toast.projectExported'), 'ok');
            }}
          >
            {t('top.exportJson')}
          </Button>
        </div>
        <p className="hint" style={{ marginTop: 12 }}>
          Dateiname: <span className="mono">{fileName(project.name, 'schnittmuster', 'svg')}</span> · Stand{' '}
          <span className="mono">{timestampForFile(new Date())}</span> · Praxiswerte{' '}
          <span className="mono">{c.practiceVersion}</span> · Konstruktion <span className="mono">{c.projectHash}</span>
        </p>
      </div>
    </div>
  );
}
