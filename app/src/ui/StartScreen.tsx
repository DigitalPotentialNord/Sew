/**
 * Starter-Erfahrung: „Was möchtest du gestalten?" → „Wie starten?".
 * Keine leere technische Fläche beim Einstieg. Siehe docs/ux/editor-redesign.md §10.
 *
 * Die Wahl baut ein echtes Projekt (Vorlage / leer / eigene Größe) — kein Mockup.
 */
import { useRef, useState } from 'react';
import { FORMS, defaultDimsFor, formDef } from '../core/forms';
import { LIMITS } from '../core/practice';
import type { BaseFormId } from '../core/types';
import { useStore } from '../state/store';
import { t } from '../i18n/de';
import type { TemplateId } from '../core/project';
import { Icon, ModuleIcon } from './icons';
import { Button } from './parts/primitives';
import { useFocusTrap } from './parts/focusTrap';

type OrgType = 'schmuck' | 'makeup' | 'strick' | 'feder' | 'eigen';
type How = 'template' | 'blank' | 'custom';

interface TypeDef {
  readonly id: OrgType;
  readonly labelKey: string;
  readonly descKey: string;
  readonly icon: string;
  readonly template?: TemplateId;
  readonly base?: { w: number; h: number };
}

const TYPES: readonly TypeDef[] = [
  { id: 'schmuck', labelKey: 'start.type.schmuck', descKey: 'start.type.schmuck.desc', icon: 'ring', template: 'schmuck', base: { w: 240, h: 200 } },
  { id: 'makeup', labelKey: 'start.type.makeup', descKey: 'start.type.makeup.desc', icon: 'brush', template: 'makeup', base: { w: 280, h: 240 } },
  { id: 'strick', labelKey: 'start.type.strick', descKey: 'start.type.strick.desc', icon: 'channel', template: 'strick', base: { w: 240, h: 330 } },
  { id: 'feder', labelKey: 'start.type.feder', descKey: 'start.type.feder.desc', icon: 'loops', base: { w: 110, h: 220 } },
  { id: 'eigen', labelKey: 'start.type.eigen', descKey: 'start.type.eigen.desc', icon: 'pencil', base: { w: 240, h: 200 } },
];

export function StartScreen(): JSX.Element {
  const setStartOpen = useStore((s) => s.setStartOpen);
  const loadTemplate = useStore((s) => s.loadTemplate);
  const newProject = useStore((s) => s.newProject);
  const toast = useStore((s) => s.toast);

  const overlayRef = useRef<HTMLDivElement>(null);
  // Modaler Dialog: Fokus startet im Assistenten, zirkuliert dort und kehrt
  // beim Schließen zum auslösenden Topbar-Knopf zurück (#79).
  useFocusTrap(overlayRef, { onEscape: () => setStartOpen(false) });

  const [type, setType] = useState<OrgType | null>(null);
  const [how, setHow] = useState<How | null>(null);
  // Eingabefelder als String-Entwürfe — erst bei blur/Enter/„Beginnen“ klemmen,
  // sonst springt „300“ beim Tippen auf 80 zurück.
  const [form, setForm] = useState<BaseFormId>('book');
  const [wDraft, setWDraft] = useState('240');
  const [hDraft, setHDraft] = useState('200');

  const typeDef = TYPES.find((x) => x.id === type) ?? null;
  // Für Typen ohne Vorlage ist „Mit Vorlage" nicht verfügbar.
  const canTemplate = typeDef?.template !== undefined;

  const readSize = (draft: string, min: number, max: number, fallback: number): number => {
    const n = Number(draft);
    const v = Number.isFinite(n) ? n : fallback;
    return Math.round(Math.max(min, Math.min(max, v)));
  };
  const activeFormDef = formDef(form);
  const wSpecCurrent = activeFormDef.dims.find((d) => d.key === 'widthMm' && !d.derived);
  const hSpecCurrent = activeFormDef.dims.find((d) => d.key === 'heightMm' && !d.derived);
  const dSpecCurrent = activeFormDef.dims.find((d) => d.key === 'depthMm' && !d.derived);
  const firstDimSpec = wSpecCurrent ?? dSpecCurrent;

  const commitDraft = (which: 'w' | 'h'): void => {
    if (which === 'w') {
      const min = firstDimSpec?.min ?? LIMITS.baseWidthMm.min;
      const max = firstDimSpec?.max ?? LIMITS.baseWidthMm.max;
      setWDraft(String(readSize(wDraft, min, max, defaultDimsFor(form).widthMm || 240)));
    } else {
      const min = hSpecCurrent?.min ?? LIMITS.baseHeightMm.min;
      const max = hSpecCurrent?.max ?? LIMITS.baseHeightMm.max;
      setHDraft(String(readSize(hDraft, min, max, defaultDimsFor(form).heightMm)));
    }
  };

  const begin = (): void => {
    if (!typeDef) {
      toast(t('start.title'), 'info');
      return;
    }
    const method: How = how ?? (canTemplate ? 'template' : 'blank');
    if (method === 'template' && typeDef.template) {
      // Kein `force: true`: ungespeicherte Änderungen beim Wiederöffnen werden sauber geschützt.
      loadTemplate(typeDef.template);
    } else {
      const fDef = formDef(form);
      const wSpec = fDef.dims.find((d) => d.key === 'widthMm' && !d.derived);
      const hSpec = fDef.dims.find((d) => d.key === 'heightMm' && !d.derived);
      const dSpec = fDef.dims.find((d) => d.key === 'depthMm' && !d.derived);
      const defaults = defaultDimsFor(form);
      const baseW = method === 'custom' && wSpec ? readSize(wDraft, wSpec.min, wSpec.max, defaults.widthMm) : (wSpec ? defaults.widthMm : undefined);
      const baseH = method === 'custom' && hSpec ? readSize(hDraft, hSpec.min, hSpec.max, defaults.heightMm) : defaults.heightMm;
      const baseD = method === 'custom' && !wSpec && dSpec ? readSize(wDraft, dSpec.min, dSpec.max, defaults.depthMm ?? dSpec.min) : defaults.depthMm;
      newProject({
        preset: {
          name: t(typeDef.labelKey),
          form,
          ...(baseW !== undefined ? { widthMm: baseW } : {}),
          heightMm: baseH,
          ...(baseD !== undefined ? { depthMm: baseD } : {}),
        },
      });
    }
    setStartOpen(false);
  };

  const skip = (): void => setStartOpen(false);

  return (
    <div
      className="start-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={t('start.title')}
      ref={overlayRef}
      tabIndex={-1}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) skip();
      }}
    >
      <div className="start-card">
        <div className="start-eyebrow">{t('app.tagline')}</div>
        <h1 className="start-title">{t('start.title')}</h1>
        <p className="start-sub">{t('start.subtitle')}</p>

        <div className="start-grid" role="group" aria-label={t('start.title')}>
          {TYPES.map((td) => (
            <button
              key={td.id}
              className="start-type"
              aria-pressed={type === td.id}
              onClick={() => {
                setType(td.id);
                setHow(null);
                const defForm: BaseFormId = td.id === 'feder' ? 'rect-zip' : 'book';
                setForm(defForm);
                if (td.base) {
                  setWDraft(String(td.base.w));
                  setHDraft(String(td.base.h));
                }
              }}
            >
              <span className="start-type-thumb">
                <ModuleIcon icon={td.icon} size={26} />
              </span>
              <span className="start-type-name">{t(td.labelKey)}</span>
              <span className="start-type-desc">{t(td.descKey)}</span>
            </button>
          ))}
        </div>

        {typeDef ? (
          <>
            <div style={{ marginTop: 'var(--s6)' }}>
              <h2 className="start-title" style={{ fontSize: 18 }}>{t('start.how')}</h2>
            </div>
            <div className="start-how" role="group" aria-label={t('start.how')}>
              <button className="start-option" aria-pressed={how === 'template'} disabled={!canTemplate} onClick={() => setHow('template')}>
                <span className="start-option-name">{t('start.how.template')}</span>
                <span className="start-option-desc">{t('start.how.template.desc')}</span>
              </button>
              <button className="start-option" aria-pressed={how === 'blank'} onClick={() => setHow('blank')}>
                <span className="start-option-name">{t('start.how.blank')}</span>
                <span className="start-option-desc">{t('start.how.blank.desc')}</span>
              </button>
              <button className="start-option" aria-pressed={how === 'custom'} onClick={() => setHow('custom')}>
                <span className="start-option-name">{t('start.how.custom')}</span>
                <span className="start-option-desc">{t('start.how.custom.desc')}</span>
              </button>
            </div>

            {how && how !== 'template' ? (
              <div className="start-form-row" style={{ marginTop: 12 }}>
                <label htmlFor="start-form" style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  {t('form.section')}
                </label>
                <select
                  id="start-form"
                  className="select"
                  value={form}
                  onChange={(e) => {
                    const nf = e.target.value as BaseFormId;
                    setForm(nf);
                    const defDims = defaultDimsFor(nf);
                    const nfDef = formDef(nf);
                    const wSpec = nfDef.dims.find((d) => d.key === 'widthMm' && !d.derived);
                    setWDraft(String(wSpec ? defDims.widthMm : (defDims.depthMm ?? 70)));
                    setHDraft(String(defDims.heightMm));
                  }}
                >
                  {FORMS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {t(f.nameKey)}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            {how === 'custom' ? (
              <div className="start-size-row">
                <div className="start-size-field">
                  <label htmlFor="start-w">{firstDimSpec ? t(firstDimSpec.labelKey) : t('start.width')} (mm)</label>
                  <input
                    id="start-w"
                    type="number"
                    inputMode="numeric"
                    min={firstDimSpec?.min ?? LIMITS.baseWidthMm.min}
                    max={firstDimSpec?.max ?? LIMITS.baseWidthMm.max}
                    value={wDraft}
                    onChange={(e) => setWDraft(e.target.value)}
                    onBlur={() => commitDraft('w')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitDraft('w');
                    }}
                  />
                </div>
                <div className="start-size-field">
                  <label htmlFor="start-h">{hSpecCurrent ? t(hSpecCurrent.labelKey) : t('start.height')} (mm)</label>
                  <input
                    id="start-h"
                    type="number"
                    inputMode="numeric"
                    min={hSpecCurrent?.min ?? LIMITS.baseHeightMm.min}
                    max={hSpecCurrent?.max ?? LIMITS.baseHeightMm.max}
                    value={hDraft}
                    onChange={(e) => setHDraft(e.target.value)}
                    onBlur={() => commitDraft('h')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitDraft('h');
                    }}
                  />
                </div>
              </div>
            ) : null}

            <div className="start-actions">
              <Button variant="accent" icon="arrowRight" onClick={begin}>
                {t('start.begin')}
              </Button>
              <Button variant="outline" onClick={skip}>
                {t('start.skip')}
              </Button>
            </div>
          </>
        ) : (
          <div className="start-actions">
            <Button variant="outline" icon="close" onClick={skip}>
              {t('start.skip')}
            </Button>
          </div>
        )}
      </div>
      <span className="sr-only" aria-hidden="true">
        <Icon name="sparkle" size={1} />
      </span>
    </div>
  );
}
