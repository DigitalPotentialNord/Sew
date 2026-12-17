/** Materialplan: echte regelbasierte Berechnung, Einkaufs-Checkliste, Export & Stoffbreiten-Presets. */
import { useEffect, useState } from 'react';
import { mm } from '../core/geometry';
import { downloadText, manufacturingFileName } from '../core/export';
import { useStore } from '../state/store';
import { formatAmount } from '../core/construction';
import { fmtMm, materialSpec, t } from '../i18n/de';
import type { MaterialLine } from '../core/construction';
import { FabricPlanDiagram } from './FabricPlanDiagram';
import { Button, Panel } from './parts/primitives';

const ORDER: readonly string[] = [
  'fabric',
  'contrast',
  'lining',
  'interfacing',
  'batting',
  'vinyl',
  'mesh',
  'elastic',
  'zipper',
  'webbing',
  'cord',
  'velcro',
  'button',
  'snap',
  'magnet',
  'buckle',
  'ring',
  'thread',
];

function labelOf(m: MaterialLine): string {
  const direct = t(`mat.${m.kind}`);
  return direct === `mat.${m.kind}` ? t(m.labelKey) : direct;
}

function loadChecked(projectId: string): Set<string> {
  try {
    const raw = localStorage.getItem(`sew:mat-checked:${projectId}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? new Set(arr.filter((x): x is string => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveChecked(projectId: string, set: Set<string>): void {
  try {
    localStorage.setItem(`sew:mat-checked:${projectId}`, JSON.stringify([...set]));
  } catch {
    // ignorieren im privaten Modus
  }
}

export function MaterialsView(): JSX.Element {
  const c = useStore((s) => s.construction);
  const project = useStore((s) => s.project);
  const setPar = useStore((s) => s.setPar);
  const toast = useStore((s) => s.toast);
  const unit = project.settings.unit;

  const [checked, setChecked] = useState<Set<string>>(() => loadChecked(project.id));
  useEffect(() => {
    setChecked(loadChecked(project.id));
  }, [project.id]);

  const sorted = [...c.materials].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.spec.localeCompare(b.spec));
  const plan = c.fabricPlan;
  const itemKey = (m: MaterialLine) => `${m.kind}::${m.labelKey}::${m.spec}`;
  const doneCount = sorted.filter((m) => checked.has(itemKey(m))).length;

  const toggleItem = (key: string): void => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      saveChecked(project.id, next);
      return next;
    });
  };

  const resetChecked = (): void => {
    const empty = new Set<string>();
    setChecked(empty);
    saveChecked(project.id, empty);
  };

  // Quellen-Namen aus den qualifizierten IDs ableiten: `modulId:teilId` →
  // „<Teilname> (<Modul-Typ>)“. Modul-Typ aus der Konstruktion (instanceId → typeId).
  const sourceLabel = (qid: string): string => {
    const sep = qid.indexOf(':');
    const piecePart = sep >= 0 ? qid.slice(sep + 1) : qid;
    const modPart = sep >= 0 ? qid.slice(0, sep) : undefined;
    const modType = modPart ? c.modules.find((mm2) => mm2.instanceId === modPart)?.typeId : undefined;
    const piece = c.pieces.find((pc) => pc.id === piecePart);
    const pieceName = piece ? t(piece.nameKey) : piecePart;
    return modType ? `${pieceName} · ${modType}` : pieceName;
  };

  const buildPlainList = (): string => {
    const lines = [
      `Einkaufsliste – ${project.name}`,
      `Stoffbreite: ${fmtMm(project.settings.fabricWidthMm, unit)} · Nahtzugabe: ${project.settings.seamAllowanceMm} mm`,
      '',
      ...sorted.map((m) => {
        const mark = checked.has(itemKey(m)) ? '[x]' : '[ ]';
        const amt = m.display ?? formatAmount(m.amount, m.unit);
        const length = m.totalLengthMm !== undefined ? ` · ${t('mat.lengthTotal', { length: m.totalLengthMm })}` : '';
        // Ehrliche Kennzeichnung (#96): geschätzte Mengen IMMER als „ca.“,
        // plus Grundlage, Herkunft, Einzelposten und Kaufhinweis — die
        // Kopie darf keine Information verlieren, die die Ansicht zeigt.
        const cert = m.certainty === 'estimated' ? ` (${t('mat.tab.certaintyEstimatedShort')})` : '';
        const basis =
          (m.basisKey === 'basis.flaeche' || m.basisKey === 'basis.flaecheOne') && typeof m.basisValues.breite === 'number'
            ? t(`${m.basisKey}Display`, { ...m.basisValues, breite: fmtMm(m.basisValues.breite, unit) })
            : t(m.basisKey, m.basisValues);
        const src = m.sources.length > 0 ? ` · ${t('mat.tab.sources')}: ${m.sources.map(sourceLabel).join(', ')}` : '';
        const parts =
          m.parts && m.parts.length > 0
            ? ` · ${t('mat.tab.partsLabel')}: ${m.parts.map((pp) => `${formatAmount(pp.amount, pp.unit)}${pp.certainty === 'estimated' ? ` (${t('mat.tab.certaintyEstimatedShort')})` : ''} — ${t(pp.basisKey, pp.basisValues)} (${pp.sources.map(sourceLabel).join(', ')})`).join(' + ')}`
            : '';
        const hint = m.purchaseHintKey ? ` · ${t(m.purchaseHintKey)}` : '';
        return `${mark} ${labelOf(m)} (${materialSpec(m.spec, m.labelKey)}): ${amt}${cert}${length} — ${basis}${src}${parts}${hint}`;
      }),
    ];
    return lines.join('\n');
  };

  const copyList = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(buildPlainList());
      toast(t('mat.copied'), 'ok');
    } catch {
      downloadText(
        manufacturingFileName(project.name, 'einkaufsliste', 'txt', project.base.form, c.flap.w, c.flap.h),
        'text/plain;charset=utf-8',
        buildPlainList(),
      );
      toast(t('mat.exportedTxt'), 'ok');
    }
  };

  return (
    <div className="view-scroll">
      <div className="doc">
        <div className="doc-head">
          <div>
            <h2 className="doc-title">{t('mat.tab.title')}</h2>
            <p className="doc-sub">
              {project.name} · {t(c.metrics.moduleCount === 1 ? 'tpl.moduleOne' : 'tpl.modules', { n: c.metrics.moduleCount })} · {fmtMm(project.settings.fabricWidthMm, unit)} Stoffbreite
              {sorted.length > 0 ? ` · ${t('mat.checked', { done: doneCount, total: sorted.length })}` : ''}
            </p>
          </div>
          <div className="doc-actions">
            {doneCount > 0 ? (
              <Button variant="outline" size="sm" icon="reset" onClick={resetChecked}>
                {t('mat.resetChecks')}
              </Button>
            ) : null}
            <Button variant="outline" size="sm" icon="copy" disabled={sorted.length === 0} onClick={() => void copyList()}>
              {t('mat.copyList')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              icon="download"
              disabled={sorted.length === 0}
              onClick={() => {
                downloadText(
                  manufacturingFileName(project.name, 'einkaufsliste', 'txt', project.base.form, c.flap.w, c.flap.h),
                  'text/plain;charset=utf-8',
                  buildPlainList(),
                );
                toast(t('mat.exportedTxt'), 'ok');
              }}
            >
              {t('mat.exportTxt')}
            </Button>
          </div>
        </div>

        <Panel flush>
          <div className="table-scroll">
            <table className="data">
              <thead>
                <tr>
                  {/* #84: Ein leeres `th` mit aria-label ist ein leerer
                      Tabellenkopf (axe: empty-table-header). Die Spalte ist
                      eine Abhak-Spalte — sie bekommt sichtbaren Text im
                      Screenreader-Stil. */}
                  <th style={{ width: 32 }}>
                    <span className="sr-only">{t('mat.tab.check')}</span>
                  </th>
                  <th>Material</th>
                  <th style={{ textAlign: 'right' }}>Menge</th>
                  <th>Art</th>
                  <th>{t('mat.tab.basis')}</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((m, i) => {
                  const key = itemKey(m);
                  const isDone = checked.has(key);
                  return (
                    <tr key={`${m.kind}-${m.spec}-${i}`} className={isDone ? 'row-checked' : undefined}>
                      <td>
                        <input
                          type="checkbox"
                          className="studio-check"
                          checked={isDone}
                          aria-label={labelOf(m)}
                          onChange={() => toggleItem(key)}
                        />
                      </td>
                      <td>
                        <div className="check-label-main" style={{ fontWeight: 500 }}>{labelOf(m)}</div>
                        <div style={{ fontSize: 11, color: 'var(--ink-3)' }}>{materialSpec(m.spec, m.labelKey)}</div>
                      </td>
                      <td className="num" style={{ fontWeight: 600 }}>
                        {m.display ?? formatAmount(m.amount, m.unit)}
                        {m.totalLengthMm !== undefined ? <div>{t('mat.lengthTotal', { length: m.totalLengthMm })}</div> : null}
                      </td>
                      <td>
                        <span className={`badge ${m.certainty === 'exact' ? 'exact' : 'est'}`}>
                          {m.certainty === 'exact' ? t('mat.tab.exact') : t('mat.tab.estimated')}
                        </span>
                      </td>
                      <td style={{ color: 'var(--ink-2)', fontSize: 11.5 }}>
                        {(m.basisKey === 'basis.flaeche' || m.basisKey === 'basis.flaecheOne') && typeof m.basisValues.breite === 'number'
                          ? t(`${m.basisKey}Display`, { ...m.basisValues, breite: fmtMm(m.basisValues.breite, unit) })
                          : t(m.basisKey, m.basisValues)}
                        {m.sources.length > 0 ? (
                          <div style={{ color: 'var(--ink-3)', fontSize: 11 }}>
                            {t('mat.tab.sourcesLabel')}: {m.sources.map(sourceLabel).join(', ')}
                          </div>
                        ) : null}
                        {m.parts && m.parts.length > 0 ? (
                          <div style={{ color: 'var(--ink-3)', fontSize: 11 }}>
                            {t('mat.tab.partsLabel')}:{' '}
                            {m.parts.map((pp, pi) => (
                              <span key={pi}>
                                {pi > 0 ? ' + ' : ''}
                                {formatAmount(pp.amount, pp.unit)}
                                {pp.certainty === 'estimated' ? ` (${t('mat.tab.certaintyEstimatedShort')})` : ''}
                                {' — '}{t(pp.basisKey, pp.basisValues)} ({pp.sources.map(sourceLabel).join(', ')})
                              </span>
                            ))}
                          </div>
                        ) : null}
                        {m.purchaseHintKey ? (
                          <div style={{ color: 'var(--ink-3)', fontSize: 11 }}>{t(m.purchaseHintKey)}</div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
                {sorted.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: 'var(--ink-3)', padding: 24 }}>
                      {t('mat.tab.empty')}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Panel>

        <p className="hint" style={{ marginTop: -8, marginBottom: 16 }}>
          {t('mat.tab.legend')} {t('mat.tab.threadNote')}
        </p>

        {plan && plan.pieces.length > 0 ? (
          <Panel title={t('mat.tab.plan')}>
            <p className="hint">{t('mat.tab.planHint', { breite: plan.fabricWidthMm, verschnitt: plan.wastePct })}</p>
            <FabricPlanDiagram
              plan={plan}
              allPlans={c.fabricPlans}
              pieces={c.pieces}
              unit={unit}
              seamAllowanceMm={project.settings.seamAllowanceMm}
              onChangeFabricWidth={(w) => setPar((p) => ({ ...p, settings: { ...p.settings, fabricWidthMm: mm(w) } }), { mergeKey: 'setting:fabricWidthMm' })}
              onChangePieceGap={(g) => setPar((p) => ({ ...p, settings: { ...p.settings, pieceGapMm: mm(g) } }), { mergeKey: 'setting:pieceGapMm' })}
            />
          </Panel>
        ) : null}

        <Panel title="Schnittteile" flush>
          <div className="table-scroll">
            <table className="data">
              <thead>
                <tr>
                  <th>Teil</th>
                  <th style={{ textAlign: 'right' }}>Anzahl</th>
                  <th style={{ textAlign: 'right' }}>Zuschnitt</th>
                  <th style={{ textAlign: 'right' }}>Nähmaß</th>
                  <th>Material</th>
                  <th>Fadenlauf</th>
                </tr>
              </thead>
              <tbody>
                {c.pieces
                  .filter((p) => p.kind === 'cut')
                  .map((p, idx) => (
                    <tr key={`${p.id}-${p.sourceModuleId ?? idx}`}>
                      <td>{t(p.nameKey)}</td>
                      <td className="num">{p.count}×</td>
                      <td className="num">
                        {fmtMm(p.w, unit)} × {fmtMm(p.h, unit)}
                      </td>
                      <td className="num" style={{ color: 'var(--ink-3)' }}>
                        {fmtMm(p.netW, unit)} × {fmtMm(p.netH, unit)}
                      </td>
                      <td>{t(`mat.${p.material}`)}</td>
                      <td style={{ color: 'var(--ink-2)' }}>
                        {p.grain === 'lengthwise' ? 'längs' : p.grain === 'crosswise' ? 'quer' : '—'}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
