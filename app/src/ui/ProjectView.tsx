/** Projektverwaltung: neu, Vorlagen, speichern, öffnen, duplizieren, import, export. */
import { useEffect, useRef, useState } from 'react';
import { editableForms } from '../core/forms';
import { MAX_LIBRARY_PROJECTS, TEMPLATES, type TemplateId } from '../core/project';
import { LIMITS, PRACTICE } from '../core/practice';
import { useStore } from '../state/store';
import { formatAmount } from '../core/construction';
import { t } from '../i18n/de';
import { downloadText, fileName, manufacturingFileName } from '../core/export';
import { Button, NumberField, Panel, Segmented } from './parts/primitives';
import { BaseFormFields } from './Properties';
import { Icon } from './icons';
import { TemplateIllustration } from './TemplateIllustration';
import { projectSavedLabel } from './projectSavedLabel';

function loadNotes(projectId: string): string {
  try {
    return localStorage.getItem(`sew:notes:${projectId}`) ?? '';
  } catch {
    return '';
  }
}

function saveNotes(projectId: string, text: string): void {
  try {
    localStorage.setItem(`sew:notes:${projectId}`, text);
  } catch {
    // ignorieren im privaten Modus
  }
}

export function ProjectView(): JSX.Element {
  const project = useStore((s) => s.project);
  const c = useStore((s) => s.construction);
  const library = useStore((s) => s.library);
  const setPar = useStore((s) => s.setPar);
  const save = useStore((s) => s.save);
  const loadStored = useStore((s) => s.loadStored);
  const removeStored = useStore((s) => s.removeStored);
  const duplicateStored = useStore((s) => s.duplicateStored);
  const loadTemplate = useStore((s) => s.loadTemplate);
  const newProject = useStore((s) => s.newProject);
  const setBaseForm = useStore((s) => s.setBaseForm);
  const importProject = useStore((s) => s.importProject);
  const exportProject = useStore((s) => s.exportProject);
  const setStartOpen = useStore((s) => s.setStartOpen);
  const toast = useStore((s) => s.toast);
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [notes, setNotes] = useState<string>(() => loadNotes(project.id));
  useEffect(() => {
    setNotes(loadNotes(project.id));
  }, [project.id]);

  const onImport = async (file: File): Promise<void> => {
    try {
      const text = await file.text();
      const raw = JSON.parse(text) as unknown;
      const res = importProject(raw);
      if (!res.ok && !res.blocked) toast(`${t('toast.importError')}: ${res.message ?? ''}`, 'error');
    } catch {
      toast(t('toast.importError'), 'error');
    }
  };

  return (
    <div className="view-scroll">
      <div className="doc">
        <div className="doc-head">
          <div>
            <h2 className="doc-title">{t('proj.title')}</h2>
            <p className="doc-sub">
              {project.name} · {projectSavedLabel(library.find((item) => item.id === project.id)?.updatedAt)}
            </p>
          </div>
          <div className="doc-actions">
            <Button variant="outline" icon="sparkle" onClick={() => setStartOpen(true)}>
              {t('top.wizard')}
            </Button>
            <Button variant="outline" icon="save" onClick={save}>
              {t('proj.save')}
            </Button>
            <Button
              variant="outline"
              icon="download"
              onClick={() => {
                const data = exportProject();
                downloadText(`${fileName(project.name, 'projekt', 'json')}`, 'application/json', JSON.stringify(data, null, 2));
                toast(t('toast.exported'), 'ok');
              }}
            >
              {t('proj.export')}
            </Button>
            <Button variant="outline" icon="upload" onClick={() => fileRef.current?.click()}>
              {t('proj.import')}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onImport(f);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        <Panel title={t('proj.templates')}>
          <p className="hint" style={{ marginTop: 0, marginBottom: 12 }}>
            {t('proj.templatesHint', { n: TEMPLATES.length })}
          </p>
          <div className="template-grid">
            {TEMPLATES.map((tpl) => {
              const p = tpl.build();
              return (
                <button key={tpl.id} className="template-card" onClick={() => loadTemplate(tpl.id)}>
                  <div className="template-thumb">
                    <TemplateThumb project={p} templateId={tpl.id} name={t(tpl.nameKey)} />
                  </div>
                  <h4>{t(tpl.nameKey)}</h4>
                  <p>{t(tpl.descKey)}</p>
                  <p style={{ marginTop: 6, color: 'var(--ink-3)' }}>{t(p.modules.length === 1 ? 'tpl.moduleOne' : 'tpl.modules', { n: p.modules.length })}</p>
                </button>
              );
            })}
            <button className="template-card" onClick={() => newProject()}>
              <div className="template-thumb" style={{ display: 'grid', placeItems: 'center' }}>
                <Icon name="plus" size={22} />
              </div>
              <h4>{t('proj.blank')}</h4>
              <p>{t('proj.blankDesc')}</p>
            </button>
          </div>
        </Panel>

        <Panel title={t('form.section')}>
          <div className="form-picker-grid" data-testid="form-picker-grid">
            {editableForms(project.base.form).map((f) => {
              const active = project.base.form === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  className={`form-picker-card${active ? ' active' : ''}`}
                  aria-pressed={active}
                  data-form-id={f.id}
                  onClick={() => setBaseForm(f.id)}
                >
                  <strong>{t(f.nameKey)}</strong>
                  <span>{t(f.descKey)}</span>
                </button>
              );
            })}
          </div>
        </Panel>

        <div className="two-col">
          <Panel title={t('proj.base')}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <input
                className="project-name"
                style={{ border: '1px solid var(--line-strong)', flex: 1 }}
                value={project.name}
                onChange={(e) => setPar((p) => ({ ...p, name: e.target.value }), { mergeKey: `rename:${project.id}` })}
                onBlur={() => {
                  if (!project.name.trim()) {
                    setPar((p) => ({ ...p, name: t('proj.untitled') }), { mergeKey: `rename:${project.id}` });
                  }
                }}
                aria-label={t('proj.name')}
              />
            </div>
            <BaseFormFields showPresets={false} />
            <Segmented
              label={t('props.unit')}
              value={project.settings.unit}
              options={[
                { value: 'mm', label: t('props.unitMm') },
                { value: 'cm', label: t('props.unitCm') },
              ]}
              onChange={(v) => setPar((p) => ({ ...p, settings: { ...p.settings, unit: v === 'cm' ? 'cm' : 'mm' } }))}
            />
            <NumberField
              label={t('proj.seam')}
              value={project.settings.seamAllowanceMm}
              min={4}
              max={20}
              unit="mm"
              displayUnit={project.settings.unit}
              onChange={(v) => setPar((p) => ({ ...p, settings: { ...p.settings, seamAllowanceMm: v } }), { mergeKey: 'setting:seamAllowanceMm' })}
            />
            <NumberField
              label={t('proj.fabric')}
              value={project.settings.fabricWidthMm}
              min={LIMITS.fabricWidthMm.min}
              max={LIMITS.fabricWidthMm.max}
              step={10}
              unit="mm"
              displayUnit={project.settings.unit}
              slider
              onChange={(v) => setPar((p) => ({ ...p, settings: { ...p.settings, fabricWidthMm: v } }), { mergeKey: 'setting:fabricWidthMm' })}
            />
            <NumberField
              label={t('proj.pieceGap')}
              value={project.settings.pieceGapMm ?? PRACTICE.pieceGapMm}
              min={LIMITS.pieceGapMm.min}
              max={LIMITS.pieceGapMm.max}
              step={1}
              unit="mm"
              displayUnit={project.settings.unit}
              onChange={(v) => setPar((p) => ({ ...p, settings: { ...p.settings, pieceGapMm: v } }), { mergeKey: 'setting:pieceGapMm' })}
            />
          </Panel>

          <div>
            <Panel title={t('proj.stats')} flush>
              <div className="stat-grid">
                <div className="stat">
                  <div className="stat-label">{t('proj.statsModules')}</div>
                  <div className="stat-value">{c.metrics.moduleCount}</div>
                </div>
                <div className="stat">
                  <div className="stat-label">{t('proj.statsPieces')}</div>
                  <div className="stat-value">{c.metrics.cutPieceCount}</div>
                </div>
                <div className="stat">
                  <div className="stat-label">{t('proj.statsArea')}</div>
                  <div className="stat-value">{(c.metrics.fabricAreaM2 * 100).toFixed(1).replace('.', ',')}</div>
                  <div className="stat-sub">dm²</div>
                </div>
                <div className="stat">
                  <div className="stat-label">{t('proj.statsMeters')}</div>
                  <div className="stat-value">{c.fabricPlan ? c.fabricPlan.meters.toFixed(2).replace('.', ',') : '0'}</div>
                  <div className="stat-sub">m</div>
                </div>
                <div className="stat">
                  <div className="stat-label">{t('proj.statsSeam')}</div>
                  <div className="stat-value">{(c.metrics.seamLengthMm / 1000).toFixed(1).replace('.', ',')}</div>
                  <div className="stat-sub">m</div>
                </div>
                <div className="stat">
                  <div className="stat-label">{t('proj.statsFill')}</div>
                  <div className="stat-value">{c.metrics.channelFillPct}</div>
                  <div className="stat-sub">%</div>
                </div>
              </div>
            </Panel>
            <Panel title={t('proj.notes')}>
              <textarea
                className="project-notes"
                rows={4}
                value={notes}
                placeholder={t('proj.notesPlaceholder')}
                aria-label={t('proj.notes')}
                onChange={(e) => {
                  setNotes(e.target.value);
                  saveNotes(project.id, e.target.value);
                }}
              />
            </Panel>
            <Panel title="Technisch">
              <dl className="kv">
                <dt>{t('proj.hash')}</dt>
                <dd className="mono">{c.projectHash}</dd>
                <dt>{t('proj.practice')}</dt>
                <dd className="mono">{c.practiceVersion}</dd>
                <dt>Schema</dt>
                <dd className="mono">v{project.schemaVersion}</dd>
                <dt>{t('proj.statsPiecesTotal')}</dt>
                <dd>{c.metrics.pieceCount}</dd>
                <dt>Fehler / Hinweise</dt>
                <dd>
                  {c.metrics.errorCount} / {c.metrics.warnCount}
                </dd>
              </dl>
            </Panel>
          </div>
        </div>

        <Panel
          title={t('proj.myProjects')}
          right={
            <span className="mono" style={{ fontSize: 11, color: library.length >= MAX_LIBRARY_PROJECTS ? 'var(--error)' : 'var(--ink-3)' }}>
              {t('proj.libraryCount', { n: library.length, max: MAX_LIBRARY_PROJECTS })}
            </span>
          }
          flush
        >
          {library.length >= MAX_LIBRARY_PROJECTS ? (
            <p className="hint" style={{ padding: '10px 14px 0', margin: 0, color: 'var(--error)' }}>
              {t('proj.libraryFullHint', { max: MAX_LIBRARY_PROJECTS })}
            </p>
          ) : null}
          {library.length === 0 ? (
            <p className="hint" style={{ padding: 14, margin: 0 }}>
              {t('proj.noProjects')}
            </p>
          ) : (
            <>
            <div className="table-scroll">
              <table className="data">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Gespeichert</th>
                    <th style={{ textAlign: 'right' }}>Aktion</th>
                  </tr>
                </thead>
                <tbody>
                  {library.map((s) => (
                    <tr key={s.id}>
                      <td style={{ fontWeight: 500 }}>{s.name}</td>
                      <td style={{ color: 'var(--ink-2)' }}>{new Date(s.updatedAt).toLocaleString('de-DE')}</td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <Button size="sm" variant="outline" onClick={() => loadStored(s.id)}>
                          {t('proj.open')}
                        </Button>{' '}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => duplicateStored(s.id)}
                        >
                          {t('proj.duplicate')}
                        </Button>{' '}
                        <Button size="sm" variant="danger" icon="trash" onClick={() => setConfirmId(s.id)} ariaLabel={t('proj.confirmDelete')} title={t('proj.confirmDelete')} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {confirmId ? (
              <div className="project-delete-confirm">
                <span>{library.find((item) => item.id === confirmId)?.name}</span>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    // Bestätigung bleibt bei einem Schreibfehler offen (#81):
                    // ein geschlossener Dialog würde Erfolg suggerieren.
                    if (removeStored(confirmId)) setConfirmId(null);
                  }}
                >
                  {t('proj.confirmDelete')}
                </Button>
                <Button size="sm" onClick={() => setConfirmId(null)} ariaLabel={t('mobile.close')}>
                  ✕
                </Button>
              </div>
            ) : null}
            </>
          )}
        </Panel>

        <p className="hint">
          Alle Projekte liegen ausschließlich in diesem Browser (localStorage). Keine Konten, keine Server, kein Tracking. Export als JSON
          sichert dich ab.
        </p>
        <p className="hint" style={{ marginTop: 4 }}>
          Dateiname: <span className="mono">{manufacturingFileName(project.name, 'schnittmuster', 'pdf', project.base.form, c.flap.w, c.flap.h)}</span> · {formatAmount(project.settings.fabricWidthMm, 'mm')} Stoffbreite
        </p>
      </div>
    </div>
  );
}

/**
 * Kompakte Vorlagen-Miniatur für den Projekt-Tab.
 *
 * Die Zeichnung selbst kommt aus der geteilten `TemplateIllustration` (eine
 * Quelle für Landingpage und Projekt-Tab). Diese Hülle hält die Seiten-Metadaten
 * fest: welche Module links/rechts liegen und das aufgeschlagene Gesamtmaß
 * (2 × Innenfläche + Bund) — dieselbe Prüfung wie zuvor.
 */
function TemplateThumb({
  project,
  templateId,
  name,
}: {
  project: {
    base: {
      widthMm: number;
      heightMm: number;
      spineWidthMm: number;
      panels?: readonly { readonly widthMm: number }[];
    };
    modules: readonly { side?: string }[];
  };
  templateId: TemplateId;
  name: string;
}): JSX.Element {
  // Panelbasierte Vorlagen: `widthMm` ist bereits die Gesamtbreite der
  // Flächen-Kette (der Bund steckt als eigene Fläche darin) — dann darf nicht
  // noch einmal verdoppelt werden. Ohne Panels gilt weiter das alte
  // Halbierungsmodell (2 × Fläche + Bund).
  const panels = project.base.panels ?? [];
  const w =
    panels.length > 0
      ? panels.reduce((a, p) => a + p.widthMm, 0)
      : project.base.widthMm + (project.base.spineWidthMm || 0) + project.base.widthMm;
  const perSide = (side: 'left' | 'right'): readonly { side?: string }[] =>
    project.modules.filter((m) => (m.side ?? 'left') === side);
  const leftMods = perSide('left');
  const rightMods = perSide('right');
  return (
    <div
      data-open-size={`${w}×${project.base.heightMm}`}
      data-modules-left={leftMods.length}
      data-modules-right={rightMods.length}
      title={panels.length ? t('collection.previewMeta', { n: panels.length, m: project.modules.length }) : `${leftMods.length} links / ${rightMods.length} rechts`}
    >
      <TemplateIllustration templateId={templateId} name={name} variant="thumb" showLabels={false} />
    </div>
  );
}
