/**
 * Rückfrage für destruktive Aktionen mit ungespeicherten Änderungen.
 *
 * Inline-Leiste statt `window.confirm`: tastatur- und screenreader-freundlich,
 * funktioniert in eingebetteten Vorschauen und ist e2e-steuerbar. Dieselbe
 * Leiste erscheint in der Sandbox (alle fünf Pfade aus `PendingDiscard`) und
 * auf der Landingpage (Vorlagenwahl). `variant` steuert nur die Lage.
 *
 * Fokus: Beim Öffnen wandert der Fokus auf „Abbrechen“ — die ungefährliche
 * Wahl, damit ein versehentliches Enter nichts verwirft. Beim Schließen kehrt
 * der Fokus auf das auslösende Element zurück, sofern es noch existiert.
 *
 * Die Leiste ist bewusst `role="alertdialog"` mit `aria-modal="true"` und
 * eigenem Fokus-Fang: Sie ersetzt den Editor, bis die Frage beantwortet ist —
 * ein `Tab` in die dahinterliegenden Modullisten wäre eine stille Einladung,
 * versehentlich weiterzuarbeiten, während die Rückfrage offen ist.
 */
import { useEffect, useRef } from 'react';
import { t } from '../i18n/de';
import { useStore } from '../state/store';
import { Icon } from './icons';
import { navigate } from './navigation';
import { Button } from './parts/primitives';
import { useFocusTrap } from './parts/focusTrap';

export function DiscardConfirm({ variant = 'bar' }: { readonly variant?: 'bar' | 'landing' }): JSX.Element | null {
  const pending = useStore((s) => s.pendingDiscard);
  const confirm = useStore((s) => s.confirmPendingDiscard);
  const cancel = useStore((s) => s.cancelPendingDiscard);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const open = pending !== null;

  // Initialer Fokus auf „Abbrechen“, Fokus-Fang in der Leiste. Der Hook merkt
  // sich den Auslöser und stellt den Fokus beim Unmount wieder her.
  useFocusTrap(barRef, { active: open, initialRef: cancelRef, onEscape: cancel });

  // Schließt die Rückfrage, während ein Sheet offen war, darf der Fokus nicht
  // in einem unsichtbaren Sheet landen — der Hook setzt ihn auf den Auslöser.
  useEffect(() => {
    if (open) return;
    if (document.activeElement instanceof HTMLElement) {
      if (document.activeElement.closest('.discard-bar')) document.activeElement.blur();
    }
  }, [open]);

  if (!pending) return null;
  return (
    <div
      className={`discard-bar${variant === 'landing' ? ' landing-discard' : ''}`}
      role="alertdialog"
      aria-modal="true"
      aria-label={t('proj.discardUnsaved')}
      aria-describedby="discard-desc"
      ref={barRef}
      tabIndex={-1}
    >
      <span className="discard-icon" aria-hidden="true">
        <Icon name="alert" size={15} />
      </span>
      <span className="discard-text" id="discard-desc">{t('proj.discardUnsaved')}</span>
      <span className="discard-actions">
        <Button size="sm" variant="danger" onClick={() => { confirm(); if (variant === 'landing' && !useStore.getState().pendingDiscard) navigate('sandbox'); }}>
          {t('proj.discard')}
        </Button>
        <Button ref={cancelRef} size="sm" variant="outline" onClick={cancel}>
          {t('proj.cancel')}
        </Button>
      </span>
    </div>
  );
}
