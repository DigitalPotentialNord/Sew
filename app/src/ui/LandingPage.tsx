/**
 * Landingpage: der Einstieg in Organizer Studio.
 *
 * Zeigt alle vorhandenen Grundvorlagen aus `FORMS` (Single Source of Truth,
 * zwölf Grundformen) als kompakte Galerie. Jede Karte enthält eine aus der
 * Konstruktion abgeleitete Illustration im geschlossenen und geöffneten
 * Zustand. Die Auswahl übergibt die echte Vorlagen-ID an die bestehende
 * Projektinitialisierung (`newProject` mit Form-Preset) und öffnet danach die
 * bestehende Sandbox — es entsteht weder ein zweites Vorlagensystem noch eine
 * zweite Sandbox und kein zusätzliches Projekt.
 */
import { useCallback, useEffect, useRef, type MouseEvent } from 'react';
import { FORMS, defaultDimsFor, designView, formDef } from '../core/forms';
import type { BaseFormId } from '../core/types';
import { t } from '../i18n/de';
import { useStore } from '../state/store';
import { navigate } from './navigation';
import { FormIllustration } from './FormIllustration';
import { Button } from './parts/primitives';
import { Icon } from './icons';

/**
 * Vorlagenwahl: übergibt die tatsächliche Vorlagen-ID an die bestehende
 * Projektinitialisierung und öffnet die Sandbox.
 *
 * `newProject` ersetzt den aktuellen Stand durch genau EIN frisches Projekt mit
 * der gewählten Grundform (kein Bibliothekseintrag, kein zweites Projekt). Ist
 * der aktuelle Stand ungespeichert, stellt der Store erst eine Rückfrage; dann
 * bleibt die Landingpage sichtbar und `false` signalisiert „noch nicht
 * geöffnet".
 */
export function selectFormTemplate(formId: BaseFormId): boolean {
  const store = useStore.getState();
  store.newProject({ preset: { name: t(formDef(formId).nameKey), form: formId } });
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

export function LandingPage(): JSX.Element {
  const pendingDiscard = useStore((s) => s.pendingDiscard);
  const cancelPendingDiscard = useStore((s) => s.cancelPendingDiscard);
  // Nur eine aus DIESER Galerie ausgelöste Vorlagenwahl gehört zur Landingpage.
  // Andere Rückfragen (Import/Projekt laden/zurücksetzen) gehören zur Sandbox.
  const templatePending = pendingDiscard?.kind === 'new' ? pendingDiscard : null;
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Beim Betreten der Landingpage ist der Titel der sinnvolle Fokus-Anker
  // für Screenreader und Tastatur — ohne sichtbaren Fokusrahmen.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  // Escape bricht eine offene Verwerfen-Rückfrage ab — wie in der Sandbox.
  useEffect(() => {
    if (!templatePending) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cancelPendingDiscard();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [templatePending, cancelPendingDiscard]);

  // Eine offene Verwerfen-Rückfrage ist flüchtig: Verlässt man die Galerie
  // (z. B. über „Direkt zur Sandbox“), wird sie abgebrochen statt später
  // unerwartet im Editor wieder aufzutauchen.
  useEffect(() => () => cancelPendingDiscard(), [cancelPendingDiscard]);

  const choose = useCallback((id: BaseFormId): void => {
    selectFormTemplate(id);
  }, []);

  const confirm = useCallback((): void => {
    confirmFormTemplate();
  }, []);

  // Die ganze Karte ist Auswahlfläche; der echte Button bleibt der
  // zugängliche Pfad (Tastatur/Screenreader) und wird nicht doppelt ausgelöst.
  const onCardClick = useCallback(
    (event: MouseEvent<HTMLElement>, id: BaseFormId): void => {
      if ((event.target as HTMLElement).closest('button')) return;
      choose(id);
    },
    [choose],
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

        <section className="landing-gallery" aria-label={t('landing.galleryLabel')}>
          <ul className="landing-grid">
            {FORMS.map((form) => {
              const d = designView(defaultDimsFor(form.id));
              const name = t(form.nameKey);
              const desc = t(form.descKey);
              const size =
                d.closedD > 0
                  ? t('form.closedSizeValue', { w: d.closedW, h: d.closedH, d: d.closedD })
                  : t('form.closedSizeFlat', { w: d.closedW, h: d.closedH });
              return (
                <li key={form.id} className="landing-item">
                  <article
                    className="tpl-card"
                    data-template-id={form.id}
                    data-form-id={form.id}
                    aria-labelledby={`tpl-${form.id}-name`}
                    onClick={(event) => onCardClick(event, form.id)}
                  >
                    <div className="tpl-card-illu">
                      <FormIllustration formId={form.id} name={name} />
                    </div>
                    <h2 id={`tpl-${form.id}-name`} className="tpl-card-name">
                      {name}
                    </h2>
                    <p className="tpl-card-desc" title={desc}>
                      {desc}
                    </p>
                    <p className="tpl-card-meta">{size}</p>
                    <button
                      type="button"
                      className="tpl-card-action"
                      aria-label={`${t('landing.use')} – ${name}`}
                      onClick={() => choose(form.id)}
                    >
                      <span>{t('landing.use')}</span>
                      <Icon name="arrowRight" size={14} />
                    </button>
                  </article>
                </li>
              );
            })}
          </ul>
        </section>

        <p className="landing-foot">{t('landing.foot')}</p>
      </main>

      {templatePending ? (
        <div className="landing-discard" role="alertdialog" aria-modal="false" aria-label={t('proj.discardUnsaved')}>
          <span className="discard-icon" aria-hidden="true">
            <Icon name="alert" size={15} />
          </span>
          <span className="discard-text">{t('proj.discardUnsaved')}</span>
          <span className="discard-actions">
            <Button size="sm" variant="danger" onClick={confirm}>
              {t('proj.discard')}
            </Button>
            <Button size="sm" variant="outline" onClick={cancelPendingDiscard}>
              {t('proj.cancel')}
            </Button>
          </span>
        </div>
      ) : null}
    </div>
  );
}

// `Icon` ist ein benannter Export des bestehenden UI-Baukastens, keine neue
// Abhängigkeit.
