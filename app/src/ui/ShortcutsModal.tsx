/**
 * Tastaturkürzel-Übersicht — kompakt, per `?` oder Topbar-Hilfe erreichbar.
 *
 * Zwei Tastaturwelten, ehrlich getrennt: Auf macOS lautet das Kürzel ⌘, auf
 * Windows/Linux Strg. Die angezeigten Zeichen sind keine Deko — sie wurden
 * bisher plattformuneinheitlich als „Strg“ angezeigt, während `App.tsx`
 * `metaKey || ctrlKey` akzeptiert (#105/M-37).
 */
import { useMemo, useRef } from 'react';
import { t } from '../i18n/de';
import { Button } from './parts/primitives';
import { useFocusTrap } from './parts/focusTrap';

type Shortcut = { readonly labelKey: string; readonly keys: 'mod' | 'modShift' | 'modS' | 'modA' | 'modD' } | { readonly labelKey: string; readonly literal: string };

const SHORTCUT_LIST: readonly Shortcut[] = [
  { keys: 'mod', labelKey: 'shortcuts.undo' },
  { keys: 'modShift', labelKey: 'shortcuts.redo' },
  { keys: 'modS', labelKey: 'shortcuts.save' },
  { keys: 'modA', labelKey: 'shortcuts.selectAll' },
  { literal: 'R', labelKey: 'shortcuts.rotate' },
  { literal: 'Alt + ↑ ↓ ← →', labelKey: 'shortcuts.nudge' },
  { keys: 'modD', labelKey: 'shortcuts.duplicate' },
  { literal: 'Entf / ⌫', labelKey: 'shortcuts.delete' },
  { literal: 'Esc', labelKey: 'shortcuts.escape' },
  { literal: 'Leertaste + Ziehen', labelKey: 'shortcuts.pan' },
  { literal: 'Mausrad / 2 Finger', labelKey: 'shortcuts.zoom' },
  { literal: 'Rechtsklick / langer Druck', labelKey: 'shortcuts.context' },
  { literal: '?', labelKey: 'shortcuts.help' },
];

/** Plattformabhängige Modifikatortaste — die tatsächlich wirksame. */
export function modifierLabel(isMac: boolean): string {
  return isMac ? '⌘' : 'Strg';
}

export function shortcutKeys(entry: Shortcut, isMac: boolean): string {
  if ('literal' in entry) return entry.literal;
  const mod = modifierLabel(isMac);
  switch (entry.keys) {
    case 'mod':
      return `${mod} + Z`;
    case 'modShift':
      return `${mod} + Umschalt + Z`;
    case 'modS':
      return `${mod} + S`;
    case 'modA':
      return `${mod} + A`;
    case 'modD':
      return `${mod} + D`;
  }
}

function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);
}

export default function ShortcutsModal({ onClose }: { readonly onClose: () => void }): JSX.Element {
  const cardRef = useRef<HTMLDivElement>(null);
  const isMac = useMemo(isMacPlatform, []);
  useFocusTrap(cardRef, { onEscape: onClose });

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card shortcuts-modal" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title" ref={cardRef} tabIndex={-1}>
        <div className="modal-head">
          <h2 id="shortcuts-title" className="modal-title">{t('shortcuts.title')}</h2>
          <Button size="sm" icon="close" onClick={onClose} ariaLabel={t('shortcuts.close')} />
        </div>
        <div className="shortcuts-list">
          {SHORTCUT_LIST.map((item) => (
            <div key={item.labelKey} className="shortcut-row">
              <span>{t(item.labelKey)}</span>
              <kbd className="kbd">{shortcutKeys(item, isMac)}</kbd>
            </div>
          ))}
        </div>
        <div className="modal-foot">
          <Button variant="primary" size="sm" onClick={onClose}>{t('shortcuts.close')}</Button>
        </div>
      </div>
    </div>
  );
}
