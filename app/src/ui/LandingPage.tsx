/**
 * Landingpage: der neue Einstieg in Organizer Studio.
 *
 * Zeigt alle verfügbaren Grundvorlagen aus `TEMPLATES` (Single Source of
 * Truth) als visuelle Galerie. Jede Karte enthält eine eigens aus der
 * Konstruktion abgeleitete Illustration im geschlossenen und geöffneten
 * Zustand. Die Auswahl lädt die Vorlage über den bestehenden
 * Projektinitialisierungsmechanismus (`loadTemplate`) und öffnet danach die
 * bestehende Sandbox — es entsteht weder ein zweites Vorlagensystem noch
 * eine zweite Sandbox.
 */
import { useCallback, useEffect, useRef, type MouseEvent } from 'react';
import { designView, normalizeBase } from '../core/forms';
import { TEMPLATES, buildTemplate, type TemplateId } from '../core/project';
import { t } from '../i18n/de';
import { useStore } from '../state/store';
import { navigate } from './navigation';
import { TemplateIllustration } from './TemplateIllustration';
import { Button } from './parts/primitives';
import { Icon } from './icons';

export function LandingPage(): JSX.Element {
  const loadTemplate = useStore((s) => s.loadTemplate);
  const pendingDiscard = useStore((s) => s.pendingDiscard);
  const confirmPendingDiscard = useStore((s) => s.confirmPendingDiscard);
  const cancelPendingDiscard = useStore((s) => s.cancelPendingDiscard);
  // Nur eine aus DIESER Galerie ausgelöste Vorlagenwahl gehört zur Landingpage.
  // Andere Rückfragen (Import/Projekt laden/zurücksetzen) gehören zur Sandbox.
  const templatePending = pendingDiscard?.kind === 'template' ? pendingDiscard : null;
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

  const choose = useCallback(
    (id: TemplateId): void => {
      loadTemplate(id);
      // Ist der aktuelle Stand ungespeichert, fragt der Store erst nach.
      // Dann bleibt die Landingpage sichtbar; die Bestätigung navigiert.
      if (!useStore.getState().pendingDiscard) navigate('sandbox');
    },
    [loadTemplate],
  );

  const confirm = useCallback((): void => {
    confirmPendingDiscard();
    if (!useStore.getState().pendingDiscard) navigate('sandbox');
  }, [confirmPendingDiscard]);

  // Die ganze Karte ist Auswahlfläche; der echte Button bleibt der
  // zugängliche Pfad (Tastatur/Screenreader) und wird nicht doppelt ausgelöst.
  const onCardClick = useCallback(
    (event: MouseEvent<HTMLElement>, id: TemplateId): void => {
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
            {TEMPLATES.map((tpl) => {
              const p = buildTemplate(tpl.id);
              const d = designView(normalizeBase(p.base));
              const name = t(tpl.nameKey);
              const desc = t(tpl.descKey);
              return (
                <li key={tpl.id} className="landing-item">
                  <article
                    className="tpl-card"
                    data-template-id={tpl.id}
                    aria-labelledby={`tpl-${tpl.id}-name`}
                    onClick={(event) => onCardClick(event, tpl.id)}
                  >
                    <h2 id={`tpl-${tpl.id}-name`} className="tpl-card-name">
                      {name}
                    </h2>
                    <div className="tpl-card-illu">
                      <TemplateIllustration templateId={tpl.id} name={name} variant="card" />
                    </div>
                    <p className="tpl-card-desc">{desc}</p>
                    <p className="tpl-card-meta">
                      <span>{t('tpl.modules', { n: p.modules.length })}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {d.closedW} × {d.closedH} mm
                      </span>
                    </p>
                    <button
                      type="button"
                      className="tpl-card-action"
                      aria-label={`${t('landing.use')} – ${name}`}
                      onClick={() => choose(tpl.id)}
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

// Der primitives-Import bleibt bewusst auf einer Zeile: `Icon` ist ein
// benannter Export des bestehenden UI-Baukastens, keine neue Abhängigkeit.