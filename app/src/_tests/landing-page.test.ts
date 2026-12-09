/**
 * Landingpage-Vertrag: Single Source of Truth (die zwölf Grundvorlagen aus
 * `FORMS`), Illustrationen aus echter Konstruktion, Auswahl- und Übergabelogik
 * ohne Duplikate, Routing.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
import { BASE_FORMS, FORMS, PRODUCT_FORMS_ALL, defaultDimsFor, designView } from '../core/forms';
import { TEMPLATES, buildTemplate, templateById } from '../core/project';
import { de, t } from '../i18n/de';
import { useStore } from '../state/store';
import { LandingPage, confirmFormTemplate, selectFormTemplate } from '../ui/LandingPage';
import { FormIllustration } from '../ui/FormIllustration';
import { TemplateIllustration } from '../ui/TemplateIllustration';
import { TEMPLATE_CARDS, filterTemplateCards } from '../ui/templateCatalog';
import { isSandboxRoute, parseRoute } from '../ui/navigation';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');
const dict = de as unknown as Record<string, string>;
const render = (el: ReactElement): string => renderToStaticMarkup(el);
/** `&` wird im HTML als `&amp;` ausgegeben (z. B. „Boden & Seitenfalten“). */
const unescapeHtml = (s: string): string =>
  s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** Die zwölf allgemeinen Bauformen (IDs aus `BASE_FORMS`). */
const EXPECTED_BASE_IDS = [
  'book',
  'rect-zip',
  'flat-pouch',
  'box-pouch',
  'round',
  'triangle',
  'fold-multi',
  'roll-up',
  'zip-around',
  'flap-snap',
  'cosmetic',
  'compartment',
] as const;

/**
 * Die zwölf Produktformen — die eigentliche Bibliothek. Reihenfolge folgt der
 * Registrierung (Gruppe A → B → C), nicht dem Alphabet.
 */
const EXPECTED_PRODUCT_IDS = [
  'toiletry-hang',
  'jewelry-roll',
  'makeup-case',
  'tech-organizer',
  'boxy-pouch',
  'bag-insert',
  'accordion',
  'roll-organizer',
  'art-portfolio',
  'craft-case',
  'travel-wallet',
  'lunch-bag',
] as const;

const initial = useStore.getState();

/** Frisches localStorage je Test — der Store ist ein Singleton. */
const freshLocalStorage = (): Map<string, string> => {
  const map = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
      clear: () => map.clear(),
      get length() {
        return map.size;
      },
      key: (i: number) => [...map.keys()][i] ?? null,
    },
  });
  return map;
};

const resetStore = (): Map<string, string> => {
  const map = freshLocalStorage();
  useStore.setState({
    ...initial,
    project: buildTemplate('schmuck'),
    past: [],
    future: [],
    saved: false,
    savedSnapshot: null,
    persistedBaseline: '',
    dirty: false,
    library: [],
    toasts: [],
    revision: 0,
    pendingDiscard: null,
    session: { ...initial.session, selection: [], view: 'editor' },
  });
  return map;
};

describe('Landingpage: eine Wahrheit für Vorlagen', () => {
  it('es gibt zwölf Bauformen und zwölf Produktformen — je mit eigener ID, Name und Beschreibung', () => {
    expect(BASE_FORMS).toHaveLength(12);
    expect(BASE_FORMS.map((f) => f.id)).toEqual([...EXPECTED_BASE_IDS]);
    expect(PRODUCT_FORMS_ALL).toHaveLength(12);
    expect(PRODUCT_FORMS_ALL.map((f) => f.id)).toEqual([...EXPECTED_PRODUCT_IDS]);
    expect(FORMS).toHaveLength(24);
    expect(new Set(FORMS.map((f) => f.id)).size).toBe(24);
    // Jede Produktform trägt eine Kategorie und mindestens ein Merkmal.
    for (const form of PRODUCT_FORMS_ALL) {
      expect(form.hookKind, form.id).toBe('product');
      expect(form.category, form.id).toBeTruthy();
      expect((form.featureKeys ?? []).length, form.id).toBeGreaterThanOrEqual(2);
    }
    // Bauformen tragen keine Produktkategorie.
    for (const form of BASE_FORMS) expect(form.category, form.id).toBeUndefined();
    for (const form of FORMS) {
      expect(t(form.nameKey), form.id).not.toBe(form.nameKey);
      expect(t(form.descKey), form.id).not.toBe(form.descKey);
      expect(t(form.nameKey).length).toBeGreaterThan(0);
      expect(t(form.descKey).length).toBeGreaterThan(0);
    }
    expect(new Set(FORMS.map((f) => t(f.nameKey))).size).toBe(24);
  });

  it('zeigt alle 24 Formen (12 Produkte + 12 Bauformen) mit Name und Beschreibung aus den Vorlagendaten', () => {
    const html = render(createElement(LandingPage));
    const cards = html.match(/data-template-id="([^"]+)"/g) ?? [];
    expect(cards).toHaveLength(24);
    for (const form of FORMS) {
      expect(html).toContain(`data-template-id="${form.id}"`);
      expect(html).toContain(`data-form-id="${form.id}"`);
      expect(unescapeHtml(html)).toContain(t(form.nameKey));
      expect(unescapeHtml(html)).toContain(t(form.descKey));
    }
  });

  it('jede Vorlage hat eine eigene Illustration mit geschlossenem und geöffnetem Zustand', () => {
    const markup = new Set<string>();
    for (const form of FORMS) {
      const html = render(createElement(FormIllustration, { formId: form.id, name: t(form.nameKey) }));
      const d = designView(defaultDimsFor(form.id));
      expect(html).toContain(`data-template-illustration="${form.id}"`);
      expect(html).toContain('data-view="closed"');
      expect(html).toContain('data-view="open"');
      expect(html).toContain('<svg');
      // Die Illustration trägt die echten Maße und Formmerkmale der Vorlage.
      expect(html).toContain(`data-silhouette="${d.silhouette}"`);
      expect(html).toContain(`data-closed-size="${d.closedW}x${d.closedH}x${d.closedD}"`);
      expect(html).toContain(`data-book-size="${d.bookW}x${d.bookH}"`);
      expect(html).toContain(`data-zip-edges="${d.zipEdges.join(',')}"`);
      expect(html).toContain(`data-caps="${d.caps.length}"`);
      expect(html).toContain(`data-spine="${d.spineW}"`);
      expect(html).toContain(t('landing.illu.closed').toUpperCase());
      expect(html).toContain(t('landing.illu.open').toUpperCase());
      markup.add(html);
    }
    // 24 verschiedene Darstellungen — keine Karte teilt sich eine Illustration.
    expect(markup.size).toBe(24);
  });

  it('die geöffnete Illustration entspricht der tatsächlichen Fläche der Grundform', () => {
    for (const form of FORMS) {
      const html = render(createElement(FormIllustration, { formId: form.id, name: t(form.nameKey) }));
      const d = designView(defaultDimsFor(form.id));
      const open = /<svg[^>]*data-view="open"[^>]*>/.exec(html)?.[0] ?? '';
      expect(open, form.id).not.toBe('');
      const viewBox = /viewBox="([^"]+)"/.exec(open)?.[1]?.split(' ').map(Number) ?? [];
      // Die Zeichenfläche umfasst die ganze aufgeschlagene Fläche (2 × Innenfläche + Mittelzone).
      expect(viewBox[2], form.id).toBeGreaterThanOrEqual(d.bookW);
      expect(viewBox[3], form.id).toBeGreaterThanOrEqual(d.bookH);
      // Die Mittelzone liegt exakt zwischen den beiden Innenflächen.
      if (d.spineW > 0) {
        expect(html, form.id).toContain(`x="${d.faceW}" y="0" width="${d.spineW}" height="${d.bookH}"`);
      } else {
        expect(html, form.id).toContain(`<line data-part="spine" x1="${d.faceW}" y1="1" x2="${d.faceW}" y2="${d.bookH - 1}"`);
      }
      expect(html, form.id).toContain(`data-book-size="${d.bookW}x${d.bookH}"`);
      // Die Zeichenfläche der geöffneten Ansicht trägt die volle aufgeschlagene Breite.
      expect(open, form.id).toContain(`data-view="open"`);
    }
  });

  it('die geschlossene Silhouette stammt aus den Design-Daten der Grundform', () => {
    const d = designView(defaultDimsFor('book'));
    expect(d.silhouette).toBe('book');
    const html = render(createElement(FormIllustration, { formId: 'book', name: t('form.book.name') }));
    expect(html).toContain('data-silhouette="book"');
    expect(html).toContain(`data-closed-size="${d.closedW}x${d.closedH}x${d.closedD}"`);
  });

  it('keine doppelten Namen/Beschreibungen: der Katalog liest die vorhandenen Register', () => {
    const src = read('ui/templateCatalog.ts');
    expect(src).toContain('TEMPLATES.map');
    expect(src).toContain('PRODUCT_FORMS_ALL.map');
    expect(src).toContain('BASE_FORMS.map');
    expect(src).toContain('form.nameKey');
    expect(src).toContain('form.descKey');
    for (const form of FORMS) {
      expect(src).not.toContain(t(form.nameKey));
    }
    expect(src).not.toContain('schmuck');
    expect(src).not.toContain('Schmuck-Organizer');
  });

  it('i18n: alle Landing- und Illustrations-Schlüssel existieren', () => {
    for (const key of [
      'landing.title',
      'landing.subtitle',
      'landing.forms.title',
      'landing.use',
      'landing.illu.captionFlat',
      'landing.openEditor',
      'landing.resume',
      'landing.back',
      'landing.backHint',
      'landing.illu.closed',
      'landing.illu.open',
      'landing.illu.caption',
      'landing.illu.label',
      'nav.templates',
      'landing.catalogTitle',
      'landing.filter.all',
      'landing.results',
      'custom.cardTitle',
      'custom.title',
      'custom.foldWidth',
      'custom.withoutFold',
      'custom.create',
    ]) {
      expect(dict[key], key).toBeTruthy();
    }
  });
});

describe('Auswahl: jede der 24 Karten ist anklickbar und übergibt ihre echte ID', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetStore();
  });
  afterEach(() => vi.useRealTimers());

  it('jede Karte besitzt genau einen Auswahlknopf mit dem Namen ihrer Vorlage', () => {
    const html = render(createElement(LandingPage));
    const ids = [...html.matchAll(/data-template-id="([^"]+)"/g)].map((m) => m[1]);
    const labels = [...html.matchAll(/aria-label="(?:Vorlage verwenden|Produkt öffnen) – ([^"]+)"/g)].map((m) => unescapeHtml(m[1] ?? ''));
    // Die Seite zeigt erst die Produkte, dann die Bauformen — die Reihenfolge
    // auf dem Schirm, nicht die Reihenfolge der Registrierung.
    const shown = [...PRODUCT_FORMS_ALL, ...BASE_FORMS];
    expect(ids).toEqual(shown.map((f) => f.id));
    expect(labels).toEqual(shown.map((f) => t(f.nameKey)));
    // 15 Projektvorlagen + 12 Produkte + 12 Bauformen + eigene Mappe.
    expect(html.match(/class="[^"]*tpl-card-action[^"]*"/g) ?? []).toHaveLength(TEMPLATE_CARDS.length + 1);
  });

  it('die eigene Mappe ist dauerhaft die erste Kachel, auch wenn Filter nichts finden', () => {
    const html = render(createElement(LandingPage));
    expect(html.indexOf('data-custom-template="folder"')).toBeGreaterThanOrEqual(0);
    expect(html.indexOf('data-custom-template="folder"')).toBeLessThan(html.indexOf('data-project-template-id='));
    expect(TEMPLATE_CARDS).toHaveLength(TEMPLATES.length + FORMS.length);
    expect(filterTemplateCards('base', 'all', 'nicht-vorhanden')).toEqual([]);
    expect(filterTemplateCards('base', 'all', 'Rundes').map((card) => card.id)).toEqual(['round']);
  });

  it('die Primärnavigation beginnt in beiden Ansichten mit Vorlagen und erhält das Projekt', () => {
    const store = useStore.getState();
    store.setPar((p) => ({ ...p, name: 'Meine Arbeit' }));
    const id = useStore.getState().project.id;
    for (const target of ['editor', 'pattern', 'materials', 'instructions', 'project'] as const) {
      store.setView(target);
      const s = useStore.getState();
      expect(s.session.view).toBe(target);
      expect(s.project.id).toBe(id);
      expect(s.project.name).toBe('Meine Arbeit');
      expect(s.pendingDiscard).toBeNull();
    }
  });

  it('die Auswahl jeder Vorlage initialisiert genau ein Projekt mit dieser Grundform', () => {
    for (const form of FORMS) {
      const storage = resetStore();
      const opened = selectFormTemplate(form.id);
      expect(opened, form.id).toBe(true);
      const s = useStore.getState();
      expect(s.project.base.form, form.id).toBe(form.id);
      expect(s.project.name, form.id).toBe(t(form.nameKey));
      // Eine Produktform ist ein fertiges Produkt und bringt ihr Innenleben
      // mit; eine Bauform startet als leeres Blatt. Beides muss fehlerfrei
      // sein — nur ein leeres Blatt ist bei einem Produkt ein Fehler.
      if (form.hookKind === 'product') {
        expect(s.project.modules.length, `${form.id} startet ohne Innenleben`).toBeGreaterThan(0);
      } else {
        expect(s.project.modules, form.id).toEqual([]);
      }
      expect(s.pendingDiscard, form.id).toBeNull();
      // Genau ein aktueller Stand, kein Bibliothekseintrag (kein doppeltes Projekt).
      expect(s.library, form.id).toEqual([]);
      expect(storage.has('os.current.v2'), form.id).toBe(true);
      expect(storage.has('os.projects.v2'), form.id).toBe(false);
      // Die Sandbox startet mit der gewählten Grundform als aktiver Form.
      expect(s.construction.design.form, form.id).toBe(form.id);
      expect(construct(s.project).findings.filter((f) => f.severity === 'error'), form.id).toEqual([]);
    }
  });

  it('keine zwei Karten führen zur gleichen Vorlage', () => {
    const reached = new Map<string, string>();
    const hashes = new Set<string>();
    for (const form of FORMS) {
      resetStore();
      selectFormTemplate(form.id);
      const p = useStore.getState().project;
      reached.set(form.id, p.base.form);
      hashes.add(construct(p).projectHash);
    }
    expect([...reached.values()]).toEqual(FORMS.map((f) => f.id));
    expect(new Set(reached.values()).size).toBe(24);
    // 24 verschiedene Konstruktionen — jede Auswahl ergibt ein eigenes Projekt.
    expect(hashes.size).toBe(24);
  });

  it('ungespeicherte Änderungen: Auswahl fragt nach und übergibt die Vorlage erst nach Bestätigung', () => {
    resetStore();
    useStore.getState().addModule('M01');
    expect(useStore.getState().past.length).toBeGreaterThan(0);

    expect(selectFormTemplate('round')).toBe(false);
    let s = useStore.getState();
    expect(s.pendingDiscard).toEqual({ kind: 'new', preset: { name: t('form.round.name'), form: 'round' } });
    // Noch nichts ersetzt: die ungespeicherte Arbeit ist noch da.
    expect(s.project.base.form).toBe('book');
    expect(s.project.modules.length).toBe(6);

    confirmFormTemplate();
    s = useStore.getState();
    expect(s.pendingDiscard).toBeNull();
    expect(s.project.base.form).toBe('round');
    expect(s.project.name).toBe(t('form.round.name'));
    expect(s.project.modules).toEqual([]);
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
      // Der Projektname ist Nutzerdaten (frei editierbar) und darf vom
      // UI-Titel abweichen — er muss nur gesetzt und stabil sein.
      expect(p.name.trim().length).toBeGreaterThan(0);
      expect(p.name).toBe(buildTemplate(tpl.id).name);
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

describe('Projekt-Tab: die drei Projektvorlagen behalten ihre Illustration', () => {
  it('jede Projektvorlage hat eine eigene Illustration mit geschlossenem und geöffnetem Zustand', () => {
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
});
