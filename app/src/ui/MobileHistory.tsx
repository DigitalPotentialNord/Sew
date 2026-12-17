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
import { useId } from 'react';
import { useStore } from '../state/store';
import { t } from '../i18n/de';
import { Icon } from './icons';

export function MobileHistory(): JSX.Element | null {
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const past = useStore((s) => s.past.length);
  const future = useStore((s) => s.future.length);
  const labelId = useId();
  const undoCountId = useId();
  const redoCountId = useId();
  // Auf der Landingpage gibt es kein Projekt — dort wird die Leiste nicht gerendert
  // (die Komponente hängt in der Sandbox-Route).
  return (
    <aside className="mobile-history" aria-label={t('hist.group')}>
      <button
        type="button"
        className="mh-btn"
        onClick={undo}
        disabled={past === 0}
        aria-labelledby={`${labelId}-undo ${undoCountId}`}
      >
        <span id={`${labelId}-undo`} className="sr-only">{t('top.undo')}</span>
        <Icon name="undo" size={18} />
        <span id={undoCountId} className="mh-count">{past}</span>
      </button>
      <button
        type="button"
        className="mh-btn"
        onClick={redo}
        disabled={future === 0}
        aria-labelledby={`${labelId}-redo ${redoCountId}`}
      >
        <span id={`${labelId}-redo`} className="sr-only">{t('top.redo')}</span>
        <Icon name="redo" size={18} />
        <span id={redoCountId} className="mh-count">{future}</span>
      </button>
    </aside>
  );
}
