/**
 * Landingpage: der Einstieg in Organizer Studio.
 *
 * Zwei Einstiege, beide aus den vorhandenen Datenquellen (keine zweite
 * Vorlagenverwaltung, keine zweite Sandbox):
 *
 *  - „Fertige Projekte“: die drei Projektvorlagen aus `TEMPLATES` — mit
 *    fertigem Innenleben. Auswahl über `loadTemplate(id)`.
 *  - „Grundformen“: alle zwölf Grundformen aus `FORMS` — leer, ohne Module.
 *    Auswahl über `newProject` mit Form-Preset.
 *
 * Jede Karte enthält eine aus der Konstruktion abgeleitete Illustration im
 * geschlossenen und geöffneten Zustand. Nach der Auswahl öffnet die bestehende
 * Sandbox; es entsteht genau ein Projekt und kein Bibliothekseintrag.
 */
import { useCallback, useEffect, useRef, type MouseEvent } from 'react';
import { FORMS, defaultDimsFor, designView, formDef, normalizeBase } from '../core/forms';
import { TEMPLATES, type TemplateId } from '../core/project';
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
 * Die drei Projektvorlagen mit ihren echten Maßen und Modulzahlen. Einmal beim
 * Laden berechnet — `build()` ist rein und die Karte rendert oft.
 */
const PROJECT_CARDS = TEMPLATES.map((tpl) => {
  const project = tpl.build();
  return {
    tpl,
    name: t(tpl.nameKey),
    desc: t(tpl.descKey),
    modules: project.modules.length,
    size: closedSize(designView(normalizeBase(project.base))),
  };
});

/**
 * Grundform wählen: übergibt die tatsächliche Form-ID an die bestehende
 * Projektinitialisierung und öffnet die Sandbox.
 *
 * `newProject` ersetzt den aktuellen Stand durch genau EIN frisches Projekt mit
 * der gewählten Grundform (kein Bibliothekseintrag, kein zweites Projekt). Ist
 * der aktuelle Stand ungespeichert, stellt der Store erst eine Rückfrage; dann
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
 * Wie bei den Grundformen gilt: ungespeicherte Änderungen werden erst nach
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

export function LandingPage(): JSX.Element {
  const headingRef = useRef<HTMLHeadingElement>(null);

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

  // Die ganze Karte ist Auswahlfläche; der echte Button bleibt der
  // zugängliche Pfad (Tastatur/Screenreader) und wird nicht doppelt ausgelöst.
  const onCardClick = useCallback((event: MouseEvent<HTMLElement>, choose: () => void): void => {
    if ((event.target as HTMLElement).closest('button')) return;
    choose();
  }, []);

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

        <section className="landing-section" aria-labelledby="landing-projects-title">
          <div className="landing-section-head">
            <h2 id="landing-projects-title" className="landing-section-title">
              {t('landing.projects.title')}
            </h2>
            <p className="landing-section-hint">{t('landing.projects.hint')}</p>
          </div>
          <ul className="landing-projects">
            {PROJECT_CARDS.map(({ tpl, name, desc, modules, size }) => (
              <li key={tpl.id} className="landing-item">
                <article
                  className="proj-card"
                  data-project-template-id={tpl.id}
                  aria-labelledby={`proj-${tpl.id}-name`}
                  onClick={(event) => onCardClick(event, () => chooseProject(tpl.id))}
                >
                  <div className="proj-card-illu">
                    <TemplateIllustration templateId={tpl.id} name={name} variant="thumb" showLabels={false} />
                  </div>
                  <div className="proj-card-body">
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

        <section className="landing-section" aria-labelledby="landing-forms-title">
          <div className="landing-section-head">
            <h2 id="landing-forms-title" className="landing-section-title">
              {t('landing.forms.title')}
            </h2>
            <p className="landing-section-hint">{t('landing.forms.hint')}</p>
          </div>
          <ul className="landing-grid">
            {FORMS.map((form) => {
              const d = designView(defaultDimsFor(form.id));
              const name = t(form.nameKey);
              const desc = t(form.descKey);
              const size = closedSize(d);
              return (
                <li key={form.id} className="landing-item">
                  <article
                    className="tpl-card"
                    data-template-id={form.id}
                    data-form-id={form.id}
                    aria-labelledby={`tpl-${form.id}-name`}
                    onClick={(event) => onCardClick(event, () => chooseForm(form.id))}
                  >
                    <div className="tpl-card-illu">
                      <FormIllustration formId={form.id} name={name} />
                    </div>
                    <h3 id={`tpl-${form.id}-name`} className="tpl-card-name">
                      {name}
                    </h3>
                    {/* Die Beschreibung steht immer vollständig in der Karte —
                        nicht nur als title-Tooltip (der auf Touch-Geräten und
                        mit der Tastatur nicht erreichbar wäre). */}
                    <p className="tpl-card-desc">{desc}</p>
                    <p className="tpl-card-meta">{size}</p>
                    <Button
                      className="tpl-card-action"
                      ariaLabel={`${t('landing.use')} – ${name}`}
                      onClick={() => chooseForm(form.id)}
                    >
                      {t('landing.use')}
                      <Icon name="arrowRight" size={14} />
                    </Button>
                  </article>
                </li>
              );
            })}
          </ul>
        </section>

        <p className="landing-foot">{t('landing.foot')}</p>
      </main>
    </div>
  );
}
