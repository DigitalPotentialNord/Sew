/**
 * Landingpage: der Einstieg in Organizer Studio.
 *
 * Aufbau (von oben nach unten):
 *
 *  1. **Produkte** — die zwölf Produktformen aus `PRODUCT_FORMS_ALL`. Das ist
 *     die eigentliche Bibliothek: jedes Produkt ist eine echte Konstruktion
 *     mit eigener Geometrie, Zuschnittteilen und Anleitung. Kategorie-Filter
 *     (Alle/Reise/Beauty/Alltag/Aufbewahrung/Hobby) und eine Suche über Name
 *     und Merkmale helfen beim Finden.
 *  2. **Fertige Projekte** — die drei Projektvorlagen aus `TEMPLATES`: eine
 *     Produktform mit bereits gesetztem Innenleben (Module, Zeilen).
 *  3. **Bauformen** — die zwölf allgemeinen Grundformen. Werkstatt-Material für
 *     eigene Entwürfe, nicht die Bibliothek.
 *
 * Alle drei Abschnitte lesen ihre Daten aus der Registrierung; keine Karte ist
 * hier fest verdrahtet. Fällt eine Form aus `FORMS`, fällt ihre Karte weg —
 * die Zahl auf der Seite ist immer die Zahl der tatsächlich wählbaren Formen.
 *
 * Jede Karte zeigt eine aus der Konstruktion abgeleitete Illustration
 * (geschlossen und geöffnet). Nach der Auswahl öffnet die bestehende Sandbox.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type MouseEvent } from 'react';
import { BASE_FORMS, PRODUCT_FORMS_ALL, defaultDimsFor, designView, formDef, normalizeBase } from '../core/forms';
import type { ProductCategory } from '../core/form-types';
import { TEMPLATES, type TemplateId } from '../core/project';
import type { BaseFormDef } from '../core/form-types';
import type { BaseFormId } from '../core/types';
import { t } from '../i18n/de';
import { useStore } from '../state/store';
import { navigate } from './navigation';
import { FormIllustration } from './FormIllustration';
import { TemplateIllustration } from './TemplateIllustration';
import { Button } from './parts/primitives';
import { Icon } from './icons';

/** Fertigmaß einer geschlossenen Form — mit Tiefe oder „flach“. */
function closedSize(d: { closedW: number; closedH: number; closedD: number }): string {
  return d.closedD > 0
    ? t('form.closedSizeValue', { w: d.closedW, h: d.closedH, d: d.closedD })
    : t('form.closedSizeFlat', { w: d.closedW, h: d.closedH });
}

/**
 * Die Filter der Produktbibliothek. `all` ist kein Produkt, sondern die
 * Aufhebung des Filters — deshalb steht er in der UI, aber nicht in `FORMS`.
 */
const CATEGORIES: readonly { readonly id: ProductCategory | 'all'; readonly labelKey: string }[] = [
  { id: 'all', labelKey: 'landing.cat.all' },
  { id: 'reise', labelKey: 'landing.cat.reise' },
  { id: 'beauty', labelKey: 'landing.cat.beauty' },
  { id: 'alltag', labelKey: 'landing.cat.alltag' },
  { id: 'aufbewahrung', labelKey: 'landing.cat.aufbewahrung' },
  { id: 'hobby', labelKey: 'landing.cat.hobby' },
];

/**
 * Karten-Daten einmal beim Laden berechnen: `designView(defaultDimsFor(id))`
 * ist rein, aber die Karte rendert bei jedem Filterwechsel neu.
 */
interface CardData {
  readonly form: BaseFormDef;
  readonly name: string;
  readonly desc: string;
  readonly size: string;
  readonly features: readonly string[];
  readonly category: ProductCategory;
  readonly search: string;
}

function cardData(form: BaseFormDef): CardData {
  const name = t(form.nameKey);
  const desc = t(form.descKey);
  const features = (form.featureKeys ?? []).map((k) => t(k));
  const size = closedSize(designView(normalizeBase(defaultDimsFor(form.id))));
  return {
    form,
    name,
    desc,
    size,
    features,
    category: form.category ?? 'alltag',
    // Suche über Name, Beschreibung und Merkmale — alles, was auf der Karte steht.
    search: [name, desc, ...features].join(' ').toLowerCase(),
  };
}

const PRODUCT_CARDS: readonly CardData[] = PRODUCT_FORMS_ALL.map(cardData);
const BASE_CARDS: readonly CardData[] = BASE_FORMS.map(cardData);

/** Kategorie-Zähler für die Filterleiste (0 = Filter wird nicht angeboten). */
const CATEGORY_COUNT = new Map<string, number>();
for (const c of PRODUCT_CARDS) CATEGORY_COUNT.set(c.category, (CATEGORY_COUNT.get(c.category) ?? 0) + 1);

/**
 * Grundform/Produkt wählen: übergibt die tatsächliche Form-ID an die bestehende
 * Projektinitialisierung und öffnet die Sandbox.
 *
 * `newProject` ersetzt den aktuellen Stand durch genau EIN frisches Projekt mit
 * der gewählten Form (kein Bibliothekseintrag, kein zweites Projekt). Ist der
 * aktuelle Stand ungespeichert, stellt der Store erst eine Rückfrage; dann
 * bleibt die Landingpage sichtbar und `false` signalisiert „noch nicht
 * geöffnet“.
 */
export function selectFormTemplate(formId: BaseFormId): boolean {
  const store = useStore.getState();
  store.newProject({ preset: { name: t(formDef(formId).nameKey), form: formId } });
  if (useStore.getState().pendingDiscard) return false;
  store.toast(t('toast.loaded'), 'ok');
  navigate('sandbox');
  return true;
}

/**
 * Projektvorlage wählen: übergibt die echte Vorlagen-ID an `loadTemplate`.
 * Wie bei den Formen gilt: ungespeicherte Änderungen werden erst nach
 * Bestätigung ersetzt.
 */
export function selectProjectTemplate(templateId: TemplateId): boolean {
  useStore.getState().loadTemplate(templateId);
  if (useStore.getState().pendingDiscard) return false;
  navigate('sandbox');
  return true;
}

/** Bestätigte Verwerfen-Rückfrage: die gewählte Vorlage wird jetzt geladen. */
export function confirmFormTemplate(): void {
  useStore.getState().confirmPendingDiscard();
  if (!useStore.getState().pendingDiscard) navigate('sandbox');
}

/**
 * Eine Form-Karte. `variant` steuert die Kartengröße: Produktkarten sind groß
 * (Illustration trägt die Unterscheidung), Bauform-Karten kompakt.
 */
function FormCard({
  data,
  variant,
  onChoose,
}: {
  readonly data: CardData;
  readonly variant: 'product' | 'base';
  readonly onChoose: (id: BaseFormId) => void;
}): JSX.Element {
  const { form, name, desc, size, features } = data;
  const cardClass = variant === 'product' ? 'prod-card' : 'tpl-card';
  return (
    <li className="landing-item">
      <article
        className={cardClass}
        data-template-id={form.id}
        data-form-id={form.id}
        data-hook-kind={variant}
        data-category={data.category}
        aria-labelledby={`tpl-${form.id}-name`}
        onClick={(event: MouseEvent<HTMLElement>) => {
          if ((event.target as HTMLElement).closest('button')) return;
          onChoose(form.id);
        }}
      >
        <div className="tpl-card-illu">
          <FormIllustration formId={form.id} name={name} />
        </div>
        <div className="prod-card-body">
          {variant === 'product' ? (
            <p className="prod-card-cat">{t(`landing.cat.${data.category}`)}</p>
          ) : null}
          <h3 id={`tpl-${form.id}-name`} className="tpl-card-name">
            {name}
          </h3>
          {/* Die Beschreibung steht immer vollständig in der Karte — nicht nur
              als title-Tooltip (auf Touch-Geräten und mit der Tastatur nicht
              erreichbar). */}
          <p className="tpl-card-desc">{desc}</p>
          {features.length > 0 ? (
            <ul className="prod-card-feats">
              {features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          ) : null}
          <p className="tpl-card-meta">{size}</p>
          <Button
            className="tpl-card-action"
            variant={variant === 'product' ? 'outline' : 'primary'}
            ariaLabel={`${t(variant === 'product' ? 'landing.useProduct' : 'landing.use')} – ${name}`}
            onClick={() => onChoose(form.id)}
          >
            {t(variant === 'product' ? 'landing.useProduct' : 'landing.use')}
            <Icon name="arrowRight" size={14} />
          </Button>
        </div>
      </article>
    </li>
  );
}

export function LandingPage(): JSX.Element {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const searchId = useId();
  const [category, setCategory] = useState<ProductCategory | 'all'>('all');
  const [query, setQuery] = useState('');

  // Beim Betreten der Landingpage ist der Titel der sinnvolle Fokus-Anker
  // für Screenreader und Tastatur — ohne sichtbaren Fokusrahmen.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const chooseForm = useCallback((id: BaseFormId): void => {
    selectFormTemplate(id);
  }, []);

  const chooseProject = useCallback((id: TemplateId): void => {
    selectProjectTemplate(id);
  }, []);

  // Filter + Suche: rein aus den Karten-Daten, keine zweite Datenhaltung.
  const visibleProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PRODUCT_CARDS.filter(
      (c) => (category === 'all' || c.category === category) && (q === '' || c.search.includes(q)),
    );
  }, [category, query]);

  const projectCards = useMemo(
    () =>
      TEMPLATES.map((tpl) => {
        const project = tpl.build();
        return {
          tpl,
          name: t(tpl.nameKey),
          desc: t(tpl.descKey),
          modules: project.modules.length,
          formName: t(formDef(project.base.form).nameKey),
          size: closedSize(designView(normalizeBase(project.base))),
        };
      }),
    [],
  );

  return (
    <div className="landing" data-testid="landing-page">
      <header className="landing-head">
        <div className="landing-brand">
          <span className="brand-mark" aria-hidden="true">
            OS
          </span>
          <span className="landing-brand-name">{t('app.name')}</span>
        </div>
        <Button variant="ghost" size="sm" icon="arrowRight" onClick={() => navigate('sandbox')}>
          {t('landing.openEditor')}
        </Button>
      </header>

      <main className="landing-main">
        <section className="landing-intro" aria-labelledby="landing-title">
          <p className="landing-eyebrow">{t('app.tagline')}</p>
          <h1 id="landing-title" ref={headingRef} tabIndex={-1} className="landing-title">
            {t('landing.title')}
          </h1>
          <p className="landing-sub">{t('landing.subtitle')}</p>
        </section>

        {/* ── 1. Produktbibliothek ───────────────────────────────────────── */}
        <section className="landing-section" aria-labelledby="landing-products-title">
          <div className="landing-section-head">
            <h2 id="landing-products-title" className="landing-section-title">
              {t('landing.products.title')}
            </h2>
            <p className="landing-section-hint">
              {t('landing.products.hint', { n: PRODUCT_CARDS.length })}
            </p>
          </div>

          <div className="landing-tools">
            <div className="landing-filters" role="group" aria-label={t('landing.cat.group')}>
              {CATEGORIES.map((cat) => {
                const count = cat.id === 'all' ? PRODUCT_CARDS.length : (CATEGORY_COUNT.get(cat.id) ?? 0);
                // Ein Filter ohne Produkte wird nicht angeboten (keine leeren
                // Schaltflächen, die auf eine leere Liste führen).
                if (count === 0) return null;
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className={`landing-filter${active ? ' is-active' : ''}`}
                    data-category-filter={cat.id}
                    aria-pressed={active}
                    onClick={() => setCategory(cat.id)}
                  >
                    {t(cat.labelKey)}
                    <span className="landing-filter-count" aria-hidden="true">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="landing-search">
              <label className="sr-only" htmlFor={searchId}>
                {t('landing.search.label')}
              </label>
              <Icon name="search" size={14} />
              <input
                id={searchId}
                type="search"
                className="landing-search-input"
                data-testid="landing-search"
                placeholder={t('landing.search.placeholder')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query !== '' ? (
                <button
                  type="button"
                  className="landing-search-clear"
                  aria-label={t('landing.search.clear')}
                  onClick={() => setQuery('')}
                >
                  <Icon name="close" size={12} />
                </button>
              ) : null}
            </div>
          </div>

          <p className="landing-result" role="status" data-testid="landing-result">
            {visibleProducts.length === 1
              ? t('landing.products.countOne')
              : t('landing.products.count', { n: visibleProducts.length })}
          </p>

          {visibleProducts.length > 0 ? (
            <ul className="landing-grid landing-grid-products">
              {visibleProducts.map((c) => (
                <FormCard key={c.form.id} data={c} variant="product" onChoose={chooseForm} />
              ))}
            </ul>
          ) : (
            <p className="landing-empty" data-testid="landing-empty">
              {t('landing.search.empty', { q: query })}
            </p>
          )}
        </section>

        {/* ── 2. Fertige Projekte ────────────────────────────────────────── */}
        <section className="landing-section" aria-labelledby="landing-projects-title">
          <div className="landing-section-head">
            <h2 id="landing-projects-title" className="landing-section-title">
              {t('landing.projects.title')}
            </h2>
            <p className="landing-section-hint">{t('landing.projects.hint')}</p>
          </div>
          <ul className="landing-projects">
            {projectCards.map(({ tpl, name, desc, modules, formName, size }) => (
              <li key={tpl.id} className="landing-item">
                <article
                  className="proj-card"
                  data-project-template-id={tpl.id}
                  aria-labelledby={`proj-${tpl.id}-name`}
                  onClick={(event) => {
                    if ((event.target as HTMLElement).closest('button')) return;
                    chooseProject(tpl.id);
                  }}
                >
                  <div className="proj-card-illu">
                    <TemplateIllustration templateId={tpl.id} name={name} variant="thumb" showLabels={false} />
                  </div>
                  <div className="proj-card-body">
                    <p className="prod-card-cat">{formName}</p>
                    <h3 id={`proj-${tpl.id}-name`} className="proj-card-name">
                      {name}
                    </h3>
                    <p className="proj-card-desc">{desc}</p>
                    <p className="proj-card-meta">
                      {size} · {t(modules === 1 ? 'tpl.moduleOne' : 'tpl.modules', { n: modules })}
                    </p>
                    <Button
                      className="proj-card-action"
                      variant="outline"
                      ariaLabel={`${t('landing.useProject')} – ${name}`}
                      onClick={() => chooseProject(tpl.id)}
                    >
                      {t('landing.useProject')}
                      <Icon name="arrowRight" size={14} />
                    </Button>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        </section>

        {/* ── 3. Bauformen ───────────────────────────────────────────────── */}
        <section className="landing-section" aria-labelledby="landing-forms-title">
          <div className="landing-section-head">
            <h2 id="landing-forms-title" className="landing-section-title">
              {t('landing.forms.title')}
            </h2>
            <p className="landing-section-hint">{t('landing.forms.hint')}</p>
          </div>
          <ul className="landing-grid">
            {BASE_CARDS.map((c) => (
              <FormCard key={c.form.id} data={c} variant="base" onChoose={chooseForm} />
            ))}
          </ul>
        </section>

        <p className="landing-foot">{t('landing.foot')}</p>
      </main>
    </div>
  );
}
