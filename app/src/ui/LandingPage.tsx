/**
 * Landingpage und zentraler Vorlagenkatalog.
 *
 * Die Kacheln lesen ausschließlich aus den vorhandenen Registern. Die erste
 * Kachel ist immer die individuelle Mappe; Filter und Suche wirken nur auf die
 * folgenden Vorlagen. Der Projektstore wird beim Betreten der Seite nicht
 * verändert — zurückkehren erhält deshalb Projekt, Historie und Ansicht.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type MouseEvent } from 'react';
import type { ProductCategory } from '../core/form-types';
import { formDef } from '../core/forms';
import type { TemplateId } from '../core/project';
import type { BaseFormId } from '../core/types';
import type { NewProjectPreset } from '../state/store';
import { useStore } from '../state/store';
import { t } from '../i18n/de';
import { navigate, type PrimaryNavigationTarget } from './navigation';
import { FormIllustration } from './FormIllustration';
import { TemplateIllustration } from './TemplateIllustration';
import { Button } from './parts/primitives';
import { Icon } from './icons';
import { PrimaryNavigation } from './PrimaryNavigation';
import { CustomFolderDialog } from './CustomFolderDialog';
import { filterTemplateCards, type TemplateCardData, type TemplateKindFilter } from './templateCatalog';

const KIND_FILTERS: readonly { readonly id: TemplateKindFilter; readonly labelKey: string }[] = [
  { id: 'all', labelKey: 'landing.filter.all' },
  { id: 'project', labelKey: 'landing.filter.projects' },
  { id: 'product', labelKey: 'landing.filter.products' },
  { id: 'base', labelKey: 'landing.filter.forms' },
];

const CATEGORIES: readonly { readonly id: ProductCategory | 'all'; readonly labelKey: string }[] = [
  { id: 'all', labelKey: 'landing.cat.all' },
  { id: 'reise', labelKey: 'landing.cat.reise' },
  { id: 'beauty', labelKey: 'landing.cat.beauty' },
  { id: 'alltag', labelKey: 'landing.cat.alltag' },
  { id: 'aufbewahrung', labelKey: 'landing.cat.aufbewahrung' },
  { id: 'hobby', labelKey: 'landing.cat.hobby' },
];

/** Grundform/Produkt wählen und im bestehenden Editor öffnen. */
export function selectFormTemplate(formId: BaseFormId): boolean {
  const store = useStore.getState();
  store.newProject({ preset: { name: t(formDef(formId).nameKey), form: formId } });
  if (useStore.getState().pendingDiscard) return false;
  store.toast(t('toast.loaded'), 'ok');
  navigate('sandbox');
  return true;
}

/** Projektvorlage wählen; ungespeicherte Arbeit bleibt durch den Store geschützt. */
export function selectProjectTemplate(templateId: TemplateId): boolean {
  useStore.getState().loadTemplate(templateId);
  if (useStore.getState().pendingDiscard) return false;
  navigate('sandbox');
  return true;
}

/** Eigene Mappe anlegen: sämtliche Konfigurationswerte landen im Projektmodell. */
export function createCustomFolder(preset: NewProjectPreset): boolean {
  const store = useStore.getState();
  store.newProject({ preset });
  if (useStore.getState().pendingDiscard) return false;
  store.toast(t('toast.loaded'), 'ok');
  navigate('sandbox');
  return true;
}

/** Bestätigte Verwerfen-Rückfrage: die gewählte Vorlage wird jetzt geladen. */
export function confirmFormTemplate(): void {
  useStore.getState().confirmPendingDiscard();
  if (!useStore.getState().pendingDiscard) navigate('sandbox');
}

function CustomFolderCard({ onConfigure }: { readonly onConfigure: () => void }): JSX.Element {
  return (
    <article
      className="landing-tile custom-card"
      data-custom-template="folder"
      aria-labelledby="custom-folder-card-title"
      onClick={(event: MouseEvent<HTMLElement>) => {
        if ((event.target as HTMLElement).closest('button')) return;
        onConfigure();
      }}
    >
      <div className="tpl-card-illu custom-card-illu" aria-hidden="true">
        <svg className="tpl-illu" viewBox="0 0 320 156" focusable="false" data-organizer-view="open">
          {/* Geöffnete Stoffmappe: Einfassung, Futter und flexibler Mittelbund. */}
          <rect x="49" y="26" width="222" height="98" rx="3" fill="#e2d3b4" stroke="#6f6555" strokeWidth="1.15" />
          <rect x="52" y="29" width="216" height="92" rx="1.5" fill="#f7efdd" stroke="#a89a82" strokeWidth="0.65" />
          <rect x="155" y="29" width="10" height="92" fill="#e2d3b4" stroke="#a89a82" strokeWidth="0.65" />
          <path d="M158 30V120M162 30V120" fill="none" stroke="#b7a98e" strokeWidth="0.65" />

          {/* Links: aufgesetztes Reißverschlussfach und ein unterteiltes Steckfach. */}
          <rect x="60" y="37" width="87" height="34" rx="1.5" fill="#e7d9ba" stroke="#6f6555" strokeOpacity="0.55" strokeWidth="0.75" />
          <path d="M64 43H143" fill="none" stroke="#8c7a5a" strokeWidth="1.1" />
          <path d="M64 45H143" fill="none" stroke="#b7a98e" strokeWidth="0.55" />
          <rect x="135" y="41.5" width="4" height="3" rx="0.5" fill="#8c7a5a" />
          <path d="M60 82H147V113H60Z" fill="#e7d9ba" stroke="#6f6555" strokeOpacity="0.55" strokeWidth="0.75" />
          <path d="M60 85H147M103.5 85V113" fill="none" stroke="#a89a82" strokeWidth="0.65" />

          {/* Rechts: Elastikband mit abgenähten Schlaufen und ein breites Fach. */}
          <rect x="173" y="42" width="87" height="12" rx="1" fill="#ddcba6" stroke="#6f6555" strokeOpacity="0.55" strokeWidth="0.75" />
          <path d="M190 42V54M207 42V54M224 42V54M241 42V54" fill="none" stroke="#a89a82" strokeWidth="0.7" />
          <path d="M173 67H260V113H173Z" fill="#e7d9ba" stroke="#6f6555" strokeOpacity="0.55" strokeWidth="0.75" />
          <path d="M173 70H260M216.5 70V113" fill="none" stroke="#a89a82" strokeWidth="0.65" />
          <text x="160" y="145" textAnchor="middle" fill="#6f6555" fontSize="9">{t('custom.cardCaption')}</text>
        </svg>
      </div>
      <div className="tpl-card-body">
        <p className="prod-card-cat">{t('custom.eyebrow')}</p>
        <h3 className="tpl-card-name" id="custom-folder-card-title">{t('custom.cardTitle')}</h3>
        <p className="tpl-card-desc">{t('custom.cardDesc')}</p>
        <p className="tpl-card-meta">{t('custom.cardMeta')}</p>
        <Button
          className="tpl-card-action"
          variant="primary"
          ariaLabel={t('custom.cardTitle')}
          onClick={onConfigure}
        >
          {t('custom.configure')}
          <Icon name="arrowRight" size={14} />
        </Button>
      </div>
    </article>
  );
}

function TemplateCard({
  data,
  onChoose,
}: {
  readonly data: TemplateCardData;
  readonly onChoose: (data: TemplateCardData) => void;
}): JSX.Element {
  const titleId = `template-${data.kind}-${data.id}-name`;
  const cardClass = data.kind === 'project' ? 'proj-card' : data.kind === 'product' ? 'prod-card' : 'tpl-card';
  const actionLabel = data.kind === 'project' ? t('landing.useProject') : data.kind === 'product' ? t('landing.useProduct') : t('landing.use');
  const categoryLabel = data.kind === 'product' && data.category ? t(`landing.cat.${data.category}`) : t(`landing.kind.${data.kind}`);
  const meta = data.kind === 'project' && data.moduleCount !== undefined
    ? `${data.size} · ${t(data.moduleCount === 1 ? 'tpl.moduleOne' : 'tpl.modules', { n: data.moduleCount })}`
    : data.size;

  return (
    <article
      className={`landing-tile ${cardClass}`}
      data-template-id={data.formId}
      data-project-template-id={data.templateId}
      data-form-id={data.formId}
      data-catalog-kind={data.kind}
      data-category={data.category ?? undefined}
      aria-labelledby={titleId}
      onClick={(event: MouseEvent<HTMLElement>) => {
        if ((event.target as HTMLElement).closest('button')) return;
        onChoose(data);
      }}
    >
      <div className="tpl-card-illu">
        {data.templateId ? (
          <TemplateIllustration templateId={data.templateId} name={data.name} variant="card" showLabels={false} />
        ) : data.formId ? (
          <FormIllustration formId={data.formId} name={data.name} />
        ) : null}
      </div>
      <div className="tpl-card-body">
        <p className="prod-card-cat">{categoryLabel}</p>
        <h3 className="tpl-card-name" id={titleId}>{data.name}</h3>
        <p className="tpl-card-desc">{data.desc}</p>
        {data.features.length > 0 ? (
          <ul className="prod-card-feats">
            {data.features.map((feature) => <li key={feature}>{feature}</li>)}
          </ul>
        ) : null}
        <p className="tpl-card-meta">{meta}</p>
        <Button
          className="tpl-card-action"
          variant={data.kind === 'base' ? 'primary' : 'outline'}
          ariaLabel={`${actionLabel} – ${data.name}`}
          onClick={() => onChoose(data)}
        >
          {actionLabel}
          <Icon name="arrowRight" size={14} />
        </Button>
      </div>
    </article>
  );
}

export function LandingPage(): JSX.Element {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const searchId = useId();
  const [kind, setKind] = useState<TemplateKindFilter>('all');
  const [category, setCategory] = useState<ProductCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [customOpen, setCustomOpen] = useState(false);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const visibleCards = useMemo(() => filterTemplateCards(kind, category, query), [kind, category, query]);

  const openWorkspace = useCallback((target: PrimaryNavigationTarget): void => {
    if (target === 'landing') return;
    useStore.getState().setView(target);
    navigate('sandbox');
  }, []);

  const choose = useCallback((data: TemplateCardData): void => {
    if (data.templateId) selectProjectTemplate(data.templateId);
    else if (data.formId) selectFormTemplate(data.formId);
  }, []);

  const resume = (): void => {
    navigate('sandbox');
  };

  return (
    <div className="landing" data-testid="landing-page">
      <header className="landing-head">
        <div className="landing-head-top">
          <div className="landing-brand">
            <span className="brand-mark" aria-hidden="true">OS</span>
            <span className="landing-brand-name">{t('app.name')}</span>
          </div>
          <Button variant="ghost" size="sm" ariaLabel={t('landing.resume')} onClick={resume}>
            <span className="desktop-only">{t('landing.openEditor')}</span>
            <span className="mobile-only" aria-hidden="true"><Icon name="arrowRight" size={14} /></span>
          </Button>
        </div>
        <PrimaryNavigation active="landing" onSelect={openWorkspace} />
      </header>

      <main className="landing-main">
        <section className="landing-intro" aria-labelledby="landing-title">
          <p className="landing-eyebrow">{t('app.tagline')}</p>
          <h1 id="landing-title" ref={headingRef} tabIndex={-1} className="landing-title">{t('landing.title')}</h1>
          <p className="landing-sub">{t('landing.subtitle')}</p>
        </section>

        <section className="landing-section landing-catalog" aria-labelledby="landing-catalog-title">
          <div className="landing-section-head">
            <h2 id="landing-catalog-title" className="landing-section-title">{t('landing.catalogTitle')}</h2>
            <p className="landing-section-hint">{t('landing.catalogHint')}</p>
          </div>

          <div className="landing-tools">
            <div className="landing-filters" role="group" aria-label={t('landing.filter.group')}>
              {KIND_FILTERS.map((filter) => {
                const active = kind === filter.id;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    className={`landing-filter${active ? ' is-active' : ''}`}
                    data-kind-filter={filter.id}
                    aria-pressed={active}
                    onClick={() => {
                      setKind(filter.id);
                      setCategory('all');
                    }}
                  >
                    {t(filter.labelKey)}
                  </button>
                );
              })}
            </div>
            <div className="landing-search">
              <label className="sr-only" htmlFor={searchId}>{t('landing.search.label')}</label>
              <Icon name="search" size={14} />
              <input
                id={searchId}
                type="search"
                className="landing-search-input"
                data-testid="landing-search"
                placeholder={t('landing.search.placeholder')}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query !== '' ? (
                <button type="button" className="landing-search-clear" aria-label={t('landing.search.clear')} onClick={() => setQuery('')}>
                  <Icon name="close" size={12} />
                </button>
              ) : null}
            </div>
          </div>

          {kind === 'all' || kind === 'product' ? (
            <div className="landing-filters landing-category-filters" role="group" aria-label={t('landing.cat.group')}>
              {CATEGORIES.map((filter) => {
                const active = category === filter.id;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    className={`landing-filter${active ? ' is-active' : ''}`}
                    data-category-filter={filter.id}
                    aria-pressed={active}
                    onClick={() => setCategory(filter.id)}
                  >
                    {t(filter.labelKey)}
                  </button>
                );
              })}
            </div>
          ) : null}

          <p className="landing-result" role="status" data-testid="landing-result">
            {visibleCards.length === 1 ? t('landing.resultsOne') : t('landing.results', { n: visibleCards.length })}
          </p>

          <ul className="landing-grid template-grid">
            <li className="landing-item custom-item">
              <CustomFolderCard onConfigure={() => setCustomOpen(true)} />
            </li>
            {visibleCards.map((data) => (
              <li className="landing-item" key={`${data.kind}:${data.id}`}>
                <TemplateCard data={data} onChoose={choose} />
              </li>
            ))}
          </ul>

          {visibleCards.length === 0 ? (
            <p className="landing-empty" data-testid="landing-empty">{t('landing.search.empty', { q: query })}</p>
          ) : null}
        </section>

        <p className="landing-foot">{t('landing.foot')}</p>
      </main>

      {customOpen ? (
        <CustomFolderDialog
          onClose={() => setCustomOpen(false)}
          onCreate={(preset) => {
            setCustomOpen(false);
            createCustomFolder(preset);
          }}
        />
      ) : null}
    </div>
  );
}
