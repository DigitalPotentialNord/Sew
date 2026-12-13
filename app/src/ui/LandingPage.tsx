/**
 * Landingpage und zentraler Vorlagenkatalog.
 *
 * Die Kacheln lesen ausschließlich die kuratierte Panel-Kollektion.
 * Bauartfilter und Suche führen direkt zu einem bearbeitbaren Projekt. Der Projektstore wird beim Betreten der Seite nicht
 * verändert — zurückkehren erhält deshalb Projekt, Historie und Ansicht.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type MouseEvent } from 'react';
import { formDef } from '../core/forms';
import type { TemplateId } from '../core/project';
import type { BaseFormId } from '../core/types';
import type { NewProjectPreset } from '../state/store';
import { useStore } from '../state/store';
import { t } from '../i18n/de';
import { navigate, type PrimaryNavigationTarget } from './navigation';
import { TemplateIllustration } from './TemplateIllustration';
import { Button } from './parts/primitives';
import { Icon } from './icons';
import { PrimaryNavigation } from './PrimaryNavigation';
import { filterTemplateCards, type TemplateCardData, type TemplateKindFilter } from './templateCatalog';

const KIND_FILTERS: readonly { readonly id: TemplateKindFilter; readonly labelKey: string }[] = [
  { id: 'all', labelKey: 'landing.filter.all' },
  { id: 'roll', labelKey: 'collection.roll' },
  { id: 'fold', labelKey: 'collection.fold' },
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

function TemplateCard({ data, onChoose }: {
  readonly data: TemplateCardData;
  readonly onChoose: (data: TemplateCardData) => void;
}): JSX.Element {
  return (
    <article className="landing-tile proj-card" data-project-template-id={data.id} data-construction-mode={data.mode}
      aria-labelledby={`template-${data.id}-name`}
      onClick={(event: MouseEvent<HTMLElement>) => {
        if (!(event.target as HTMLElement).closest('button')) onChoose(data);
      }}>
      <div className="tpl-card-illu">
        <TemplateIllustration templateId={data.id} name={data.name} showCaption={false} />
      </div>
      <div className="tpl-card-body">
        <p className="prod-card-cat">{t(`collection.${data.mode}`)} · {t(data.panelCount === 1 ? 'collection.panelOne' : 'collection.panels', { n: data.panelCount })}</p>
        <h3 className="tpl-card-name" id={`template-${data.id}-name`}>{data.name}</h3>
        <p className="tpl-card-desc">{data.desc}</p>
        <ul className="prod-card-feats">{data.features.map(feature => <li key={feature}>{feature}</li>)}</ul>
        <p className="tpl-card-meta">{data.size}</p>
        <Button className="tpl-card-action" variant="outline" ariaLabel={`${t('landing.use')} – ${data.name}`} onClick={() => onChoose(data)}>
          {t('landing.use')}<Icon name="arrowRight" size={14} />
        </Button>
      </div>
    </article>
  );
}

export function LandingPage(): JSX.Element {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const searchId = useId();
  const [kind, setKind] = useState<TemplateKindFilter>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const visibleCards = useMemo(() => filterTemplateCards(kind, query), [kind, query]);

  const openWorkspace = useCallback((target: PrimaryNavigationTarget): void => {
    if (target === 'landing') return;
    useStore.getState().setView(target);
    navigate('sandbox');
  }, []);

  const choose = useCallback((data: TemplateCardData): void => {
    selectProjectTemplate(data.templateId);
  }, []);

  const resume = (): void => {
    navigate('sandbox');
  };

  return (
    <div className="landing" data-testid="landing-page">
      <header className="landing-head">
        <div className="landing-head-top">
          <div className="landing-brand">
            <span className="brand-mark" aria-hidden="true">S</span>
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
          <div className="landing-intro-copy">
            <p className="landing-eyebrow">{t('app.tagline')}</p>
          <h1 id="landing-title" ref={headingRef} tabIndex={-1} className="landing-title">{t('landing.title')}</h1>
          <p className="landing-sub">{t('landing.subtitle')}</p>
          <a className="collection-cta" href="#kollektion" onClick={event => {
            event.preventDefault(); document.getElementById('kollektion')?.scrollIntoView({ behavior: 'smooth' });
          }}>{t('collection.explore')} <Icon name="arrowRight" size={16} /></a>
          <p className="collection-local">{t('collection.local')}</p>
          </div>
          <figure className="collection-hero">
            <TemplateIllustration templateId="falt-trio" name={t('collection.falt-trio.name')} showCaption={false} />
            <figcaption>{t('collection.heroCaption')}</figcaption>
          </figure>
        </section>

        <ol className="collection-steps" aria-label={t('collection.steps')}>
          {['choose', 'design', 'make'].map((step, i) => <li key={step}><span>0{i + 1}</span><div><h2>{t(`collection.step.${step}`)}</h2><p>{t(`collection.step.${step}.desc`)}</p></div></li>)}
        </ol>
        <section id="kollektion" className="landing-section landing-catalog" aria-labelledby="landing-catalog-title">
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

          <p className="landing-result" role="status" data-testid="landing-result">
            {visibleCards.length === 1 ? t('landing.resultsOne') : t('landing.results', { n: visibleCards.length })}
          </p>

          <ul className="landing-grid template-grid">
            {visibleCards.map((data) => (
              <li className="landing-item" key={data.id}>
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

    </div>
  );
}
