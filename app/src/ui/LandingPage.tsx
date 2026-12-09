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
          <defs>
            <linearGradient id="custom-organizer-cloth" x1="0" y1="0" x2="0.9" y2="1">
              <stop offset="0" stopColor="#f8f0df" />
              <stop offset="1" stopColor="#e8d8bb" />
            </linearGradient>
            <linearGradient id="custom-organizer-pocket" x1="0" y1="0" x2="0.8" y2="1">
              <stop offset="0" stopColor="#efe4cc" />
              <stop offset="1" stopColor="#ddcba6" />
            </linearGradient>
            <linearGradient id="custom-organizer-sage" x1="0" y1="0" x2="0.8" y2="1">
              <stop offset="0" stopColor="#e3ece1" />
              <stop offset="1" stopColor="#c9d8c7" />
            </linearGradient>
            <pattern id="custom-organizer-weave" width="5" height="5" patternUnits="userSpaceOnUse">
              <path d="M0 1H5M1 0V5" stroke="#b7a98e" strokeWidth="0.35" opacity="0.3" />
            </pattern>
            <pattern id="custom-organizer-mesh" width="4" height="4" patternUnits="userSpaceOnUse">
              <path d="M0 0L4 4M4 0L0 4" stroke="#9fb19d" strokeWidth="0.3" opacity="0.38" />
            </pattern>
            <filter id="custom-organizer-shadow" x="-20%" y="-20%" width="140%" height="160%">
              <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#6f6555" floodOpacity="0.18" />
            </filter>
            <clipPath id="custom-organizer-left-clip">
              <path d="M157 30C132 22 88 21 61 29C48 32 42 41 42 54L44 108C44 120 52 127 65 127L146 124C153 123 157 118 157 111Z" />
            </clipPath>
            <clipPath id="custom-organizer-right-clip">
              <path d="M163 30C188 22 232 21 259 29C272 32 278 41 278 54L276 108C276 120 268 127 255 127L174 124C167 123 163 118 163 111Z" />
            </clipPath>
          </defs>

          <ellipse cx="160" cy="129" rx="106" ry="7" fill="#6f6555" opacity="0.1" />
          <g transform="rotate(-1.5 160 78)" filter="url(#custom-organizer-shadow)" strokeLinejoin="round">
            {/* Zwei weiche Stoffhälften – offen und von leicht oben gezeichnet. */}
            <path d="M157 30C132 22 88 21 61 29C48 32 42 41 42 54L44 108C44 120 52 127 65 127L146 124C153 123 157 118 157 111Z" fill="url(#custom-organizer-cloth)" stroke="#6f6555" strokeWidth="1.15" />
            <path d="M163 30C188 22 232 21 259 29C272 32 278 41 278 54L276 108C276 120 268 127 255 127L174 124C167 123 163 118 163 111Z" fill="url(#custom-organizer-cloth)" stroke="#6f6555" strokeWidth="1.15" />
            <path d="M157 30C132 22 88 21 61 29C48 32 42 41 42 54L44 108C44 120 52 127 65 127L146 124C153 123 157 118 157 111Z" fill="url(#custom-organizer-weave)" clipPath="url(#custom-organizer-left-clip)" />
            <path d="M163 30C188 22 232 21 259 29C272 32 278 41 278 54L276 108C276 120 268 127 255 127L174 124C167 123 163 118 163 111Z" fill="url(#custom-organizer-weave)" clipPath="url(#custom-organizer-right-clip)" />

            {/* Weicher Bund aus zwei Lagen Stoff, keine harte Falzkante. */}
            <path d="M157 31C160 28 163 28 166 31L166 118C163 122 160 122 157 118Z" fill="#dccbaa" stroke="#6f6555" strokeWidth="1" />
            <path d="M160 35V115" stroke="#b7a98e" strokeWidth="0.8" strokeDasharray="2.4 2" />

            {/* Links: aufgesetztes Fach und elastische Schlaufen. */}
            <path d="M54 47C70 43 113 42 145 45L145 79C119 82 79 83 55 80C52 69 52 58 54 47Z" fill="url(#custom-organizer-pocket)" stroke="#6f6555" strokeWidth="0.9" />
            <path d="M58 51C80 48 113 47 141 49" fill="none" stroke="#b7a98e" strokeWidth="0.75" strokeDasharray="2.4 2" />
            <path d="M57 75C82 78 116 77 142 75" fill="none" stroke="#b7a98e" strokeWidth="0.65" strokeDasharray="2.2 2" opacity="0.8" />
            <g fill="url(#custom-organizer-sage)" stroke="#6f6555" strokeWidth="0.75">
              <path d="M63 88C63 85 67 83 71 83C75 83 79 85 79 88L78 113C78 116 74 118 71 118C68 118 64 116 64 113Z" />
              <path d="M82 87C82 84 86 82 90 82C94 82 98 84 98 87L97 112C97 115 93 117 90 117C87 117 83 115 83 112Z" />
              <path d="M101 86C101 83 105 81 109 81C113 81 117 83 117 86L116 111C116 114 112 116 109 116C106 116 102 114 102 111Z" />
              <path d="M120 85C120 82 124 80 128 80C132 80 136 82 136 85L135 110C135 113 131 115 128 115C125 115 121 113 121 110Z" />
            </g>
            <g fill="none" stroke="#b7a98e" strokeWidth="0.55" strokeDasharray="1.8 1.6">
              <path d="M67 88L66 111M75 88L74 111" />
              <path d="M86 87L85 110M94 87L93 110" />
              <path d="M105 86L104 109M113 86L112 109" />
              <path d="M124 85L123 108M132 85L131 108" />
            </g>

            {/* Rechts: Reißverschlussfach mit Mesh und zwei Stecktaschen. */}
            <path d="M176 45C198 42 236 43 264 47L263 81C238 84 199 84 176 81C174 69 174 57 176 45Z" fill="url(#custom-organizer-sage)" stroke="#6f6555" strokeWidth="0.9" />
            <path d="M176 45C198 42 236 43 264 47L263 81C238 84 199 84 176 81C174 69 174 57 176 45Z" fill="url(#custom-organizer-mesh)" />
            <path d="M179 50C201 47 237 48 261 51" fill="none" stroke="#8c7a5a" strokeWidth="1.6" strokeDasharray="2.4 1.5" strokeLinecap="round" />
            <circle cx="259" cy="51" r="2.7" fill="#8c7a5a" stroke="#6f6555" strokeWidth="0.55" />
            <path d="M180 77C202 80 238 79 259 77" fill="none" stroke="#b7a98e" strokeWidth="0.65" strokeDasharray="2.2 2" />
            <path d="M176 90C190 88 204 88 216 89L216 115C201 117 187 117 176 115C174 107 174 98 176 90Z" fill="url(#custom-organizer-pocket)" stroke="#6f6555" strokeWidth="0.85" />
            <path d="M223 89C236 88 251 88 264 90L264 115C251 117 236 117 223 115Z" fill="url(#custom-organizer-pocket)" stroke="#6f6555" strokeWidth="0.85" />
            <path d="M180 94C193 92 204 92 212 93M227 93C239 92 251 92 260 94" fill="none" stroke="#b7a98e" strokeWidth="0.65" strokeDasharray="2.2 2" />
            <circle cx="257" cy="100" r="2.4" fill="#b89860" stroke="#6f6555" strokeWidth="0.6" />
            <circle cx="257" cy="100" r="0.8" fill="#6f6555" />

            {/* Saubere Absteppnähte und textile Kanten. */}
            <path d="M151 36C126 29 91 28 66 35C56 37 51 44 51 55L53 106C53 115 58 120 68 120L143 117C148 116 151 113 151 108Z" fill="none" stroke="#b7a98e" strokeWidth="0.75" strokeDasharray="2.4 2" />
            <path d="M169 36C194 29 229 28 254 35C264 37 269 44 269 55L267 106C267 115 262 120 252 120L177 117C172 116 169 113 169 108Z" fill="none" stroke="#b7a98e" strokeWidth="0.75" strokeDasharray="2.4 2" />
            <path d="M62 33C91 25 128 26 151 33M169 33C192 26 229 25 258 33" fill="none" stroke="#fffaf0" strokeWidth="1" strokeLinecap="round" opacity="0.7" />
            <path d="M49 101C46 105 47 111 51 115M271 101C274 105 273 111 269 115" fill="none" stroke="#b7a98e" strokeWidth="0.65" strokeLinecap="round" opacity="0.75" />
          </g>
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
