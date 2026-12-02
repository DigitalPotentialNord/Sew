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
 */
import { useEffect, useRef } from 'react';
import { t } from '../i18n/de';
import { useStore } from '../state/store';
import { Icon } from './icons';
import { navigate } from './navigation';
import { Button } from './parts/primitives';

export function DiscardConfirm({ variant = 'bar' }: { readonly variant?: 'bar' | 'landing' }): JSX.Element | null {
  const pending = useStore((s) => s.pendingDiscard);
  const confirm = useStore((s) => s.confirmPendingDiscard);
  const cancel = useStore((s) => s.cancelPendingDiscard);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const open = pending !== null;

  // Öffnen: Auslöser merken, Fokus in die Leiste holen.
  useEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    triggerRef.current = active instanceof HTMLElement ? active : null;
    cancelRef.current?.focus();
  }, [open]);

  // Schließen (Abbrechen, Escape, Bestätigen): Fokus zurück auf den Auslöser.
  useEffect(() => {
    if (open) return;
    const trigger = triggerRef.current;
    triggerRef.current = null;
    if (trigger?.isConnected) trigger.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') cancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, cancel]);

  if (!pending) return null;
  return (
    <div
      className={`discard-bar${variant === 'landing' ? ' landing-discard' : ''}`}
      role="alertdialog"
      aria-modal="false"
      aria-label={t('proj.discardUnsaved')}
    >
      <span className="discard-icon" aria-hidden="true">
        <Icon name="alert" size={15} />
      </span>
      <span className="discard-text">{t('proj.discardUnsaved')}</span>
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
