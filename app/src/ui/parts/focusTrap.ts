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

type TrapEntry = { container: HTMLElement; onEscape?: () => void };
const activeTraps: TrapEntry[] = [];

/** Alle sichtbaren, fokussierbaren Elemente im Container, in DOM-Reihenfolge. */
export function focusableIn(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => {
    if (el.hidden || el.getAttribute('aria-hidden') === 'true' || el.closest('[inert]')) return false;
    if (el.getClientRects().length === 0) return false;
    const style = window.getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none';
  });
}

/**
 * Modaler Fokuszyklus. Ein gemeinsamer Stack verhindert, dass verschachtelte
 * Dialoge/Sheets sich gegenseitig den Fokus stehlen; nur das oberste Modal
 * verarbeitet Tab, Escape und focusin.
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
    const entry: TrapEntry = { container };
    activeTraps.push(entry);

    const initial = initialRef.current?.current;
    if (initial && container.contains(initial)) initial.focus({ preventScroll: true });
    else {
      const first = focusableIn(container)[0];
      if (first) first.focus({ preventScroll: true });
      else container.focus({ preventScroll: true });
    }

    const onKeyDown = (event: KeyboardEvent): void => {
      if (activeTraps[activeTraps.length - 1] !== entry) return;
      if (event.key === 'Escape' && escapeRef.current) {
        event.preventDefault();
        event.stopPropagation();
        escapeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusableIn(container);
      if (items.length === 0) {
        event.preventDefault();
        container.focus({ preventScroll: true });
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const focused = document.activeElement;
      if (!(focused instanceof HTMLElement) || !container.contains(focused)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus({ preventScroll: true });
      } else if (event.shiftKey && focused === first) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && focused === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    const onFocusIn = (event: FocusEvent): void => {
      if (activeTraps[activeTraps.length - 1] !== entry) return;
      const target = event.target;
      if (!(target instanceof HTMLElement) || container.contains(target)) return;
      const items = focusableIn(container);
      (items[0] ?? container).focus({ preventScroll: true });
    };

    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('focusin', onFocusIn, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('focusin', onFocusIn, true);
      const index = activeTraps.indexOf(entry);
      if (index >= 0) activeTraps.splice(index, 1);
      if (previouslyFocused && previouslyFocused.isConnected && previouslyFocused !== document.body) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [active, containerRef]);
}
