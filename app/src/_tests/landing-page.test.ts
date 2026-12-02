/**
 * Landingpage-Vertrag: Single Source of Truth, Illustrationen aus echter
 * Konstruktion, Routing und Projektübergabe ohne Duplikate.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import type { StateCreator } from 'zustand';

vi.mock('zustand', async () => {
  const actual = await vi.importActual<typeof import('zustand')>('zustand');
  return {
    ...actual,
    create: <T,>(initializer: StateCreator<T, [], []>) => {
      const store = actual.create<T>(initializer);
      const liveHook = Object.assign(
        <U,>(selector?: (state: T) => U): U => (selector ? selector(store.getState()) : (store.getState() as unknown as U)),
        store,
      );
      return liveHook;
    },
  };
});

import { construct } from '../core/construction';
import { TEMPLATES, buildTemplate, templateById } from '../core/project';
import { de, t } from '../i18n/de';
import { LandingPage } from '../ui/LandingPage';
import { TemplateIllustration } from '../ui/TemplateIllustration';
import { isSandboxRoute, parseRoute } from '../ui/navigation';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');
const dict = de as unknown as Record<string, string>;
const render = (el: ReactElement): string => renderToStaticMarkup(el);

describe('Landingpage: eine Wahrheit für Vorlagen', () => {
  it('zeigt exakt alle TEMPLATES mit Name und Beschreibung aus den Vorlagendaten', () => {
    const html = render(createElement(LandingPage));
    const cards = html.match(/data-template-id="([^"]+)"/g) ?? [];
    expect(cards).toHaveLength(TEMPLATES.length);
    for (const tpl of TEMPLATES) {
      expect(html).toContain(`data-template-id="${tpl.id}"`);
      expect(html).toContain(t(tpl.nameKey));
      expect(html).toContain(t(tpl.descKey));
    }
  });

  it('jede Vorlage hat eine eigene Illustration mit geschlossenem und geöffnetem Zustand', () => {
    for (const tpl of TEMPLATES) {
      const html = render(createElement(TemplateIllustration, { templateId: tpl.id, name: t(tpl.nameKey), variant: 'card' }));
      expect(html).toContain(`data-template-illustration="${tpl.id}"`);
      expect(html).toContain('data-view="closed"');
      expect(html).toContain('data-view="open"');
      expect(html).toContain('<svg');
      // Die geöffnete Ansicht enthält die echten Innenmodule der Vorlage.
      const c = construct(buildTemplate(tpl.id));
      const interior = c.modules.filter((m) => !m.exterior).length;
      expect(html).toContain(`data-open-modules="${interior}"`);
      expect(interior).toBeGreaterThan(0);
    }
  });

  it('die geöffnete Illustration entspricht der tatsächlichen Modulgeometrie', () => {
    for (const tpl of TEMPLATES) {
      const html = render(createElement(TemplateIllustration, { templateId: tpl.id, name: t(tpl.nameKey) }));
      const c = construct(buildTemplate(tpl.id));
      for (const m of c.modules) {
        // Jedes platzierte Modul trägt seine echte Position in die SVG-Gruppe.
        expect(html).toContain(`translate(${m.rect.x} ${m.rect.y})`);
      }
    }
  });

  it('die geschlossene Silhouette stammt aus den Design-Daten der Grundform', () => {
    const c = construct(buildTemplate('schmuck'));
    expect(c.design.silhouette).toBe('book');
    const html = render(createElement(TemplateIllustration, { templateId: 'schmuck', name: 'Schmuck-Organizer' }));
    expect(html).toContain('data-silhouette="book"');
    expect(html).toContain(t('landing.illu.closed').toUpperCase());
    expect(html).toContain(t('landing.illu.open').toUpperCase());
  });

  it('keine doppelten Namen/Beschreibungen: LandingPage liest TEMPLATES statt eigener Liste', () => {
    const src = read('ui/LandingPage.tsx');
    expect(src).toContain('TEMPLATES.map');
    expect(src).toContain('tpl.nameKey');
    expect(src).toContain('tpl.descKey');
    expect(src).not.toContain('Schmuck-Organizer');
    expect(src).not.toContain('Make-up-Organizer');
    expect(src).not.toContain('Stricknadel-Organizer');
  });

  it('i18n: alle Landing- und Illustrations-Schlüssel existieren', () => {
    for (const key of [
      'landing.title',
      'landing.subtitle',
      'landing.galleryLabel',
      'landing.use',
      'landing.illu.captionFlat',
      'landing.openEditor',
      'landing.back',
      'landing.backHint',
      'landing.illu.closed',
      'landing.illu.open',
      'landing.illu.caption',
      'landing.illu.label',
    ]) {
      expect(dict[key], key).toBeTruthy();
    }
  });
});

describe('Routing: Landing und Sandbox', () => {
  it('Wurzel und unbekannte Fragmente zeigen die Landingpage', () => {
    expect(parseRoute('')).toBe('landing');
    expect(parseRoute('#/')).toBe('landing');
    expect(parseRoute('#/vorlagen')).toBe('landing');
    expect(parseRoute('#/irgendwas')).toBe('landing');
    expect(isSandboxRoute('#/irgendwas')).toBe(false);
  });

  it('Sandbox ist direkt aufrufbar', () => {
    expect(parseRoute('#/sandbox')).toBe('sandbox');
    expect(parseRoute('#sandbox')).toBe('sandbox');
    expect(isSandboxRoute('#/sandbox')).toBe(true);
  });
});

describe('Projektübergabe ohne Duplikate', () => {
  it('jede Vorlage baut ein valides Projekt mit eigenem Namen', () => {
    for (const tpl of TEMPLATES) {
      const p = buildTemplate(tpl.id);
      expect(p.name).toBe(t(tpl.nameKey));
      expect(templateById(tpl.id)).toBeDefined();
      const c = construct(p);
      expect(c.findings.filter((f) => f.severity === 'error')).toEqual([]);
      expect(c.findings.filter((f) => f.severity === 'warn')).toEqual([]);
    }
  });

  it('wiederholtes Bauen erzeugt neue Projekt-IDs — kein doppeltes Speichern', () => {
    const a = buildTemplate('schmuck');
    const b = buildTemplate('schmuck');
    expect(a.id).not.toBe(b.id);
    expect(a.modules.length).toBe(b.modules.length);
  });
});
