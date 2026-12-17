import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import type { WorkspaceView } from '../state/store';
import { t } from '../i18n/de';
import { Icon, type IconName } from './icons';
import type { PrimaryNavigationTarget } from './navigation';

interface NavigationItem {
  readonly id: PrimaryNavigationTarget;
  readonly labelKey: string;
  readonly icon: IconName;
}

/** Eine Reihenfolge für Landingpage und Arbeitsbereich — keine doppelten Menüpunkte. */
const ITEMS: readonly NavigationItem[] = [
  { id: 'landing', labelKey: 'nav.templates', icon: 'grid' },
  { id: 'editor', labelKey: 'nav.design', icon: 'sliders' },
  { id: 'pattern', labelKey: 'nav.pattern', icon: 'scissors' },
  { id: 'instructions', labelKey: 'nav.instructions', icon: 'list' },
  { id: 'materials', labelKey: 'nav.material', icon: 'spool' },
  { id: 'project', labelKey: 'nav.project', icon: 'folder' },
];

export function PrimaryNavigation({
  active,
  onSelect,
  asTabs = false,
  counts,
  footer,
}: {
  readonly active: PrimaryNavigationTarget;
  readonly onSelect: (target: PrimaryNavigationTarget) => void;
  readonly asTabs?: boolean;
  readonly counts?: Partial<Record<WorkspaceView, string | number>>;
  readonly footer?: ReactNode;
}): JSX.Element {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    if (!asTabs) return;
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % ITEMS.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + ITEMS.length) % ITEMS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = ITEMS.length - 1;
    else return;
    event.preventDefault();
    const item = ITEMS[next];
    if (!item) return;
    onSelect(item.id);
    refs.current[next]?.focus();
  };

  return (
    <nav className={`${asTabs ? 'tabbar' : 'landing-nav'} primary-nav`} aria-label={t('nav.label')}>
      <div
        className={asTabs ? 'tabbar-tabs' : 'landing-nav-items'}
        role={asTabs ? 'tablist' : undefined}
        aria-label={asTabs ? t('nav.label') : undefined}
      >
        {ITEMS.map((item, index) => {
          const selected = active === item.id;
          const count = item.id === 'landing' ? undefined : counts?.[item.id];
          return (
            <button
              key={item.id}
              id={asTabs ? `workspace-tab-${item.id}` : undefined}
              ref={(node) => { refs.current[index] = node; }}
              type="button"
              className={`tab${selected ? ' is-active' : ''}`}
              role={asTabs ? 'tab' : undefined}
              aria-selected={asTabs ? selected : undefined}
              aria-controls={asTabs ? 'workspace-panel' : undefined}
              aria-current={!asTabs && selected ? 'page' : undefined}
              tabIndex={asTabs && !selected ? -1 : 0}
              onClick={() => onSelect(item.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              <Icon name={item.icon} size={13} />
              <span>{t(item.labelKey)}</span>
              {count !== undefined ? <span className="count">{count}</span> : null}
            </button>
          );
        })}
      </div>
      {footer}
    </nav>
  );
}
