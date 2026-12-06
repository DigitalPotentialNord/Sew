/**
 * Fokusverwaltung für modale Dialoge (#79).
 *
 * `aria-modal="true"` ist ein Versprechen an Screenreader und Tastatur: der
 * Rest der Seite ist in dieser Zeit nicht bedienbar. Ohne echten Fokus-Fang
 * war das bislang falsch — Tab lief hinter das Sheet, Escape schloss zwar,
 * aber der Fokus blieb im Hintergrund.
 *
 * Vertrag dieses Hooks:
 * 1. Initialer Fokus auf ein sinnvolles Ziel im Dialog (nicht auf das
 *    auslösende Element dahinter).
 * 2. Tab und Shift+Tab zirkulieren ausschließlich über die sichtbaren,
 *    fokussierbaren Elemente des Dialogs.
 * 3. Fokus, der per Skript oder Browser-Geste nach draußen wandert, wird
 *    beim nächsten `focusin` zurückgeholt (deckt auch Klicks in den
 *    Hintergrund ab, soweit er nicht ohnehin durch das Backdrop blockiert
 *    wird).
 * 4. Nach dem Schließen kehrt der Fokus auf das auslösende Element zurück,
 *    sofern es noch im Dokument hängt.
 *
 * Bewusst ohne `inert`/`aria-hidden` auf Geschwistern: das ist die robustere
 * und billigere Variante, und sie funktioniert auch in eingebetteten
 * Vorschau-Umgebungen (iframe), in denen `inert` nicht überall unterstützt
 * ist. Der Fokus-Fang ist die eigentliche Zusicherung.
 */
import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  'audio[controls]',
  'video[controls]',
  '[contenteditable="true"]',
].join(',');

/** Alle sichtbaren, fokussierbaren Elemente im Container, in DOM-Reihenfolge. */
export function focusableIn(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  const list = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE));
  return list.filter((el) => {
    if (el.hidden) return false;
    if (el.getAttribute('aria-hidden') === 'true') return false;
    // `display:none` / `visibility:hidden` haben keine Layout-Box → offsetWidth 0.
    // SVG-Elemente sind hier nicht enthalten (nur HTML-Fokuszierbares).
    const rects = el.getClientRects();
    if (rects.length === 0) return false;
    const style = window.getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') return false;
    return true;
  });
}

/**
 * Setzt den Fokus auf `initial` (oder das erste fokussierbare Kind), hält ihn
 * im Dialog und stellt ihn beim Unmount wieder her.
 */
export function useFocusTrap(
  containerRef: RefObject<HTMLElement | null>,
  opts?: { initialRef?: RefObject<HTMLElement | null>; onEscape?: () => void; active?: boolean },
): void {
  const active = opts?.active ?? true;
  const escapeRef = useRef(opts?.onEscape);
  escapeRef.current = opts?.onEscape;
  const initialRef = useRef(opts?.initialRef);
  initialRef.current = opts?.initialRef;

  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;

    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    // 1. Initialer Fokus. Ein explizit gewünschtes Ziel (z. B. „Abbrechen“ bei
    //    einer Verwerfen-Rückfrage) hat Vorrang vor dem ersten Tab-Ziel.
    const initial = initialRef.current?.current ?? null;
    if (initial && container.contains(initial)) {
      initial.focus({ preventScroll: true });
    } else {
      const first = focusableIn(container)[0];
      if (first) first.focus({ preventScroll: true });
      else {
        // Reiner Text-Dialog: Container selbst ist tabIndex={-1}.
        if (container.tabIndex < 0) container.setAttribute('tabindex', '-1');
        container.focus({ preventScroll: true });
      }
    }

    // 2. Tab-Zyklus innerhalb des Dialogs.
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && escapeRef.current) {
        // Escape schließt den Dialog — nicht doppelt vom Sheet-Capture-Handler.
        e.stopPropagation();
        escapeRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusableIn(container);
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const firstEl = items[0]!;
      const lastEl = items[items.length - 1]!;
      const activeEl = document.activeElement as HTMLElement | null;
      const inside = activeEl ? container.contains(activeEl) : false;
      if (!inside) {
        e.preventDefault();
        firstEl.focus({ preventScroll: true });
        return;
      }
      if (e.shiftKey && activeEl === firstEl) {
        e.preventDefault();
        lastEl.focus({ preventScroll: true });
      } else if (!e.shiftKey && activeEl === lastEl) {
        e.preventDefault();
        firstEl.focus({ preventScroll: true });
      }
    };

    // 3. Fokus-Rückholung: Alles, was außerhalb landet, wird zurückgeholt.
    const onFocusIn = (e: FocusEvent): void => {
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      if (container.contains(target)) return;
      // Der auslösende Button liegt ggf. noch im Hintergrund; ein Klick
      // dorthin darf nicht „durch“ den Dialog. Fokus auf den Dialog zurück.
      const items = focusableIn(container);
      (items[0] ?? container).focus({ preventScroll: true });
    };

    container.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusin', onFocusIn, true);
    return () => {
      container.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusin', onFocusIn, true);
      // 4. Rückführung — nur wenn der auslösende Knoten noch existiert
      //    (nach einer Navigation ist das oft nicht mehr der Fall).
      if (previouslyFocused && previouslyFocused.isConnected && previouslyFocused !== document.body) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [active, containerRef]);
}
