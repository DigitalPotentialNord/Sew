/**
 * Undo/Redo für Touch-Bedienung (#119).
 *
 * Auf Tablet und Smartphone (< 1000 px) liegt die Topbar- Gruppe mit
 * „Rückgängig/Wiederholen“ hinter `.desktop-only` — auf Geräten ohne Tastatur
 * war die Historie damit faktisch unerreichbar. Diese Leiste ist die
 * gleichwertige, immer sichtbare Bedienung:
 *
 * - Sie erscheint in **allen fünf Ansichten** (auch Projekt/Schnittmuster),
 *   denn ein Fehlgriff entsteht nicht nur beim Designen.
 * - Sie ist **daumennah** unten rechts über der Tabbar positioniert und
 *   kollidiert nicht mit Sheets (Sheets liegen mit höherem `z-index` und
 *   eigenem Backdrop darüber — bewusst: solange ein Sheet offen ist, ist die
 *   Arbeitsfläche ohnehin nicht bedienbar).
 * - Sie ist rein Touch/Tablet: ab 1001 px übernimmt die Topbar-Gruppe.
 * - Sie zeigt den echten Zustand: `disabled`, solange kein Schritt möglich
 *   ist; der Zähler nennt die verfügbaren Schritte (Barrierefreiheit: der
 *   Name allein sagt „Rückgängig“, die Zahl erklärt die Wirkung).
 */
import { useStore } from '../state/store';
import { t } from '../i18n/de';
import { Icon } from './icons';

export function MobileHistory(): JSX.Element | null {
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const past = useStore((s) => s.past.length);
  const future = useStore((s) => s.future.length);
  // Auf der Landingpage gibt es kein Projekt — dort wird die Leiste nicht gerendert
  // (die Komponente hängt in der Sandbox-Route).
  return (
    <aside className="mobile-history" aria-label={t('hist.group')}>
      <button
        type="button"
        className="mh-btn"
        onClick={undo}
        disabled={past === 0}
        aria-label={t('hist.undoSteps', { n: past, one: t('hist.one'), many: t('hist.many') })}
        title={t('top.undo')}
      >
        <Icon name="undo" size={18} />
        <span className="mh-count" aria-hidden="true">{past}</span>
      </button>
      <button
        type="button"
        className="mh-btn"
        onClick={redo}
        disabled={future === 0}
        aria-label={t('hist.redoSteps', { n: future, one: t('hist.one'), many: t('hist.many') })}
        title={t('top.redo')}
      >
        <Icon name="redo" size={18} />
        <span className="mh-count" aria-hidden="true">{future}</span>
      </button>
    </aside>
  );
}
