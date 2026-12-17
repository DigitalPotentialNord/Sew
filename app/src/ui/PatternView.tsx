/** Schnittmuster: echte Teile aus der Konstruktion, Detail-Vorschau, SVG- und PDF-Export, A4-Aufteilung. */
import { useRef, useState } from 'react';
import { mm } from '../core/geometry';
import { buildSinglePieceSvg, canExport, downloadText, fileName, manufacturingFileName, pieceVisualMarkings, printPageCount, tilePiece, toSvg } from '../core/export';
import { exportInput } from './printDocument';
import { industrialSpec } from '../core/industrial';
import type { ComputedPiece } from '../core/construction';
import { useStore } from '../state/store';
import { fmtMm, t } from '../i18n/de';
import { Icon } from './icons';
import { FabricPlanDiagram } from './FabricPlanDiagram';
import { QualityBadge } from './QualityCard';
import { Button, Panel, Switch } from './parts/primitives';
import { useFocusTrap } from './parts/focusTrap';

const SEAM_PRESETS = [7, 10, 12, 15] as const;
const pieceKey = (piece: ComputedPiece): string => `${piece.sourceModuleId ?? 'base'}:${piece.id}`;

/** Einzelteil-Karte aus der gemeinsamen Markierungsquelle (#87). */
function PieceCardSvg({ p }: { p: ComputedPiece }): JSX.Element {
  const m = pieceVisualMarkings(p);
  const maxW = 200;
  const maxH = 130;
  const s = Math.min(maxW / Math.max(1, p.w), maxH / Math.max(1, p.h));
  const sw = (base: number): number => Math.max(0.3, base / s);
  return (
    <svg width={Math.max(20, p.w * s)} height={Math.max(20, p.h * s)} viewBox={`0 0 ${p.w} ${p.h}`} role="img" aria-label={t(p.nameKey)}>
      <path d={m.cutPath} fill="#fff" stroke="var(--ink)" strokeWidth={sw(1)} />
      {m.sewPath ? <path d={m.sewPath} fill="none" stroke="var(--ink-3)" strokeWidth={sw(0.8)} strokeDasharray={`${4 / s} ${3 / s}`} /> : null}
      {m.foldPath ? <path d={m.foldPath} fill="none" stroke="var(--geo-fold)" strokeWidth={sw(1)} strokeDasharray={`${5 / s} ${2 / s}`} /> : null}
      {m.spinePaths.map((d, i) => (
        <path key={`sp${i}`} d={d} fill="none" stroke="var(--geo-fold)" strokeWidth={sw(1)} strokeDasharray={`${5 / s} ${2 / s}`} />
      ))}
      {m.crossPaths.map((d, i) => (
        <path key={`cr${i}`} d={d} fill="none" stroke="var(--geo-fold)" strokeWidth={sw(1)} strokeDasharray={`${5 / s} ${2 / s}`} />
      ))}
      {m.zipPaths.map((d, i) => (
        <path key={`zp${i}`} d={d} fill="none" stroke="var(--ink)" strokeWidth={sw(0.9)} strokeDasharray={`${1.5 / s} ${1.5 / s}`} />
      ))}
      {m.placements.map((pl, i) => (
        <rect
          key={`pl${i}`}
          x={pl.rect.x}
          y={pl.rect.y}
          width={pl.rect.w}
          height={pl.rect.h}
          fill="none"
          stroke="var(--ink-2)"
          strokeWidth={sw(0.7)}
          strokeDasharray={`${3 / s} ${2 / s}`}
        />
      ))}
      {m.grainPath ? <path d={m.grainPath} fill="none" stroke="var(--ink-2)" strokeWidth={sw(0.8)} /> : null}
    </svg>
  );
}

export function PatternView({ onPrint, onPrintInstructions }: { onPrint: () => void; onPrintInstructions: () => void }): JSX.Element {
  const c = useStore((s) => s.construction);
  const project = useStore((s) => s.project);
  const dismissed = useStore((s) => s.session.dismissed);
  const setPar = useStore((s) => s.setPar);
  const toast = useStore((s) => s.toast);
  const [inspectId, setInspectId] = useState<string | null>(null);
  const inspectDialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(inspectDialogRef, { active: inspectId !== null, onEscape: () => setInspectId(null) });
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
    downloadText(
      manufacturingFileName(project.name, 'schnittmuster', 'svg', project.base.form, c.flap.w, c.flap.h),
      'image/svg+xml',
      toSvg(c),
    );
    toast(t('toast.svgSaved'), 'ok');
  };


  return (
    <div className="view-scroll" role="region" aria-label={t('pattern.title')} tabIndex={0}>
      <div className="doc">
        <div className="doc-head">
          <div>
            <h2 className="doc-title">{t('pattern.title')}</h2>
            <p className="doc-sub">
              {t(cut.length === 1 ? 'pattern.piece' : 'pattern.pieces', { n: cut.length })} · {t('pattern.pages', { n: printPageCount(c, exportInput(c, project, dismissed)) })}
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
          <div className="table-scroll" role="region" aria-label={t('pattern.tile')} tabIndex={0}>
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
                  <PieceCardSvg p={p} />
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
                {p.noteKey ? <p className="hint" style={{ margin: '6px 0 0' }}>{t(p.noteKey)}</p> : null}
              </div>
            );
          })}
        </div>

        {inspected ? (() => {
          const tiles = tilePiece(inspected);
          const hasSA = inspected.netW < inspected.w || inspected.netH < inspected.h;
          const marks = pieceVisualMarkings(inspected);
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
              <div className="modal-card piece-modal" role="dialog" aria-modal="true" aria-labelledby="piece-modal-title" ref={inspectDialogRef} tabIndex={-1}>
                <div className="modal-head">
                  <div>
                    <h3 id="piece-modal-title" className="modal-title">{pName}</h3>
                    <p className="hint" style={{ margin: '2px 0 0' }}>
                      {inspected.count}× · {t(`mat.${inspected.material}`)} · {fmtMm(inspected.w, unit)} × {fmtMm(inspected.h, unit)}
                      {hasSA ? ` (Nähmaß ${fmtMm(inspected.netW, unit)} × ${fmtMm(inspected.netH, unit)})` : ''}
                    </p>
                    {inspected.noteKey ? <p className="hint" style={{ margin: '2px 0 0' }}>{t(inspected.noteKey)}</p> : null}
                  </div>
                  <Button size="sm" icon="close" onClick={() => setInspectId(null)} ariaLabel={t('shortcuts.close')} />
                </div>

                <div className="piece-zoom-controls">
                  <Button icon="zoomOut" onClick={() => setPreviewZoom((z) => Math.max(0.5, z - 0.25))} title={t('canvas.zoomOut')} />
                  <Button onClick={() => setPreviewZoom(1)} title={t('pattern.zoomReset')}>{Math.round(previewZoom * 100)} %</Button>
                  <Button icon="zoomIn" onClick={() => setPreviewZoom((z) => Math.min(3, z + 0.25))} title={t('canvas.zoomIn')} />
                </div>
                <div className="piece-modal-svg" role="region" aria-label={`${pName} Schnittteil-Vorschau`} tabIndex={0}>
                  <svg
                    width={Math.max(60, inspected.w * s) * previewZoom}
                    height={Math.max(60, inspected.h * s) * previewZoom}
                    viewBox={`0 0 ${inspected.w} ${inspected.h}`}
                    role="img"
                    aria-label={pName}
                  >
                    <path d={marks.cutPath} fill="#fff" stroke="var(--ink)" strokeWidth={Math.max(0.5, 1.2 / s)} />
                    {marks.sewPath ? (
                      <path d={marks.sewPath} fill="none" stroke="var(--ink-3)" strokeWidth={Math.max(0.4, 0.9 / s)} strokeDasharray={`${4 / s} ${3 / s}`} />
                    ) : null}
                    {marks.foldPath ? (
                      <path d={marks.foldPath} fill="none" stroke="var(--geo-fold)" strokeWidth={Math.max(0.4, 1 / s)} strokeDasharray={`${5 / s} ${2 / s}`} />
                    ) : null}
                    {marks.zipPaths.map((d, zi) => (
                      <path key={`mzp${zi}`} d={d} fill="none" stroke="var(--ink)" strokeWidth={Math.max(0.4, 0.9 / s)} strokeDasharray={`${1.5 / s} ${1.5 / s}`} />
                    ))}
                    {marks.grainPath ? <path d={marks.grainPath} fill="none" stroke="var(--ink-2)" strokeWidth={Math.max(0.4, 0.8 / s)} /> : null}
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
                    {marks.spinePaths.map((d, i) => (
                      <path key={`msp${i}`} d={d} fill="none" stroke="var(--geo-fold)" strokeWidth={Math.max(0.4, 1 / s)} strokeDasharray={`${5 / s} ${2 / s}`} />
                    ))}
                    {marks.crossPaths.map((d, i) => (
                      <path key={`mcr${i}`} d={d} fill="none" stroke="var(--geo-fold)" strokeWidth={Math.max(0.4, 1 / s)} strokeDasharray={`${5 / s} ${2 / s}`} />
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
                    <dl className="kv ind-kv">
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
                    </dl>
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
                          manufacturingFileName(`${project.name}-${pName}`, 'teil', 'svg', project.base.form, inspected.w, inspected.h),
                          'image/svg+xml',
                          buildSinglePieceSvg(inspected, pName, inspected.noteKey ? t(inspected.noteKey) : undefined),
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
          Dateiname: <span className="mono">{manufacturingFileName(project.name, 'schnittmuster', 'svg', project.base.form, c.flap.w, c.flap.h)}</span> · Praxiswerte{' '}
          <span className="mono">{c.practiceVersion}</span> · Konstruktion <span className="mono">{c.projectHash}</span>
        </p>
      </div>
    </div>
  );
}
