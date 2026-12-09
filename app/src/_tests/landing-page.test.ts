/**
 * Landingpage-Vertrag: kuratierte 2D-Auswahl, unveränderte Registry,
 * flache Schnittteil-Illustration und Übergabe an die bestehende Sandbox.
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
import { BASE_FORMS, FORMS, PRODUCT_FORMS_ALL, defaultDimsFor } from '../core/forms';
import { TEMPLATES, buildTemplate } from '../core/project';
import { de, t } from '../i18n/de';
import { useStore } from '../state/store';
import { LandingPage, confirmFormTemplate, selectFormTemplate } from '../ui/LandingPage';
import { isSandboxRoute, parseRoute } from '../ui/navigation';

const read = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');
const dict = de as unknown as Record<string, string>;
const render = (el: ReactElement): string => renderToStaticMarkup(el);
const unescapeHtml = (s: string): string =>
  s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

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

/** Ergebnis der verbindlichen Einzelprüfung: nur diese Form ist eine vollständige 2D-Vorlage. */
const EXPECTED_CURATED_IDS = ['jewelry-roll'] as const;

const initial = useStore.getState();

const freshLocalStorage = (): Map<string, string> => {
  const map = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
      clear: () => void map.clear(),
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

describe('Registry: Alle zwölf Produktdefinitionen bleiben erhalten', () => {
  it('enthält weiterhin zwölf Bauformen und zwölf Produktformen mit eindeutigen IDs', () => {
    expect(BASE_FORMS.map((f) => f.id)).toEqual([...EXPECTED_BASE_IDS]);
    expect(PRODUCT_FORMS_ALL.map((f) => f.id)).toEqual([...EXPECTED_PRODUCT_IDS]);
    expect(FORMS).toHaveLength(24);
    expect(new Set(FORMS.map((f) => f.id)).size).toBe(24);
    for (const form of FORMS) {
      expect(t(form.nameKey), form.id).not.toBe(form.nameKey);
      expect(t(form.descKey), form.id).not.toBe(form.descKey);
    }
  });

  it('die übrigen elf Produkte sind nicht gelöscht, sondern nur aus der Auswahl genommen', () => {
    const removed = PRODUCT_FORMS_ALL.filter((form) => !(EXPECTED_CURATED_IDS as readonly string[]).includes(form.id));
    expect(removed).toHaveLength(11);
    for (const form of removed) expect(FORMS.some((candidate) => candidate.id === form.id), form.id).toBe(true);
  });
});

describe('Landingpage: kuratierte 2D-Produktauswahl', () => {
  it('zeigt genau die geprüfte Auswahl und keine doppelten Legacy-Abschnitte', () => {
    const html = render(createElement(LandingPage));
    const ids = [...html.matchAll(/data-template-id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual([...EXPECTED_CURATED_IDS]);
    expect(html).not.toContain('data-project-template-id');
    expect(html).not.toContain('data-hook-kind="base"');
    expect(html).not.toContain('Zwölf durchkonstruierte Produkte');
    expect(html).not.toContain('Alle Produkte, Projekte und Bauformen');
  });

  it('übernimmt Name, Beschreibung, Merkmale und Maße aus der registrierten Vorlage', () => {
    const html = render(createElement(LandingPage));
    const form = PRODUCT_FORMS_ALL.find((candidate) => candidate.id === 'jewelry-roll')!;
    expect(unescapeHtml(html)).toContain(t(form.nameKey));
    expect(unescapeHtml(html)).toContain(t(form.descKey));
    for (const key of form.featureKeys ?? []) expect(unescapeHtml(html)).toContain(t(key));
    expect(html).toContain('260 × 40 × 40 mm');
    expect(html).toContain('aria-label="Produkt öffnen – Schmuckrolle"');
  });

  it('zeigt eine flache Schnittteilvorschau mit echten Maßen, Falz und Modulplatzierungen', () => {
    const html = render(createElement(LandingPage));
    expect(html).toContain('data-template-illustration="jewelry-roll"');
    expect(html).toContain('data-view="flat"');
    expect(html).not.toContain('data-view="closed"');
    expect(html).not.toContain('data-view="open"');
    expect(html).toContain('data-piece-id="panel-aussen"');
    expect(html).toContain('data-piece-size="540x440"');
    expect(html).toContain('data-piece-id="rolle-polster"');
    expect(html).toContain('data-piece-id="panel-futter"');
    expect(html).toContain('data-piece-id="bindeband"');
    for (const moduleId of ['M09', 'M10', 'M11', 'M03', 'M14']) {
      expect(html).toContain(`data-placement="${moduleId}"`);
    }
    const count = Number(/data-piece-count="(\d+)"/.exec(html)?.[1] ?? 0);
    expect(count).toBeGreaterThan(10);
  });

  it('liest die Auswahl weiterhin aus der Registry statt aus kopierten Texten', () => {
    const src = read('ui/LandingPage.tsx');
    expect(src).toContain('PRODUCT_FORMS_ALL.filter');
    expect(src).toContain('form.nameKey');
    expect(src).toContain('form.descKey');
    expect(src).toContain("new Set<BaseFormId>(['jewelry-roll'])");
    for (const form of PRODUCT_FORMS_ALL) expect(src).not.toContain(t(form.nameKey));
  });

  it('verwendet nur vorhandene i18n-Schlüssel', () => {
    for (const key of ['landing.title', 'landing.products.title', 'landing.products.hint', 'landing.products.countOne', 'landing.useProduct']) {
      expect(dict[key], key).toBeTruthy();
    }
  });
});

describe('Auswahl: Übergabe an die bestehende Sandbox', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetStore();
  });
  afterEach(() => vi.useRealTimers());

  it('die kuratierte Karte besitzt genau einen benannten Auswahlknopf', () => {
    const html = render(createElement(LandingPage));
    const labels = [...html.matchAll(/aria-label="Produkt öffnen – ([^"]+)"/g)].map((m) => unescapeHtml(m[1] ?? ''));
    expect(labels).toEqual(['Schmuckrolle']);
    expect(html.match(/class="[^"]*tpl-card-action[^"]*"/g) ?? []).toHaveLength(1);
  });

  it('öffnet die Schmuckrolle mit ihrem echten Innenleben und ohne Fehler', () => {
    const storage = resetStore();
    expect(selectFormTemplate('jewelry-roll')).toBe(true);
    const state = useStore.getState();
    expect(state.project.base.form).toBe('jewelry-roll');
    expect(state.project.name).toBe('Schmuckrolle');
    expect(state.project.modules.map((module) => module.typeId)).toEqual(['M09', 'M10', 'M11', 'M03', 'M14']);
    expect(state.pendingDiscard).toBeNull();
    expect(state.library).toEqual([]);
    expect(storage.has('os.current.v2')).toBe(true);
    expect(storage.has('os.projects.v2')).toBe(false);
    expect(construct(state.project).findings.filter((finding) => finding.severity === 'error')).toEqual([]);
  });

  it('alle Hintergrund-Vorlagen bleiben weiterhin direkt auswählbar', () => {
    for (const form of FORMS) {
      resetStore();
      expect(selectFormTemplate(form.id), form.id).toBe(true);
      const state = useStore.getState();
      expect(state.project.base.form, form.id).toBe(form.id);
      expect(state.construction.design.form, form.id).toBe(form.id);
      expect(construct(state.project).findings.filter((finding) => finding.severity === 'error'), form.id).toEqual([]);
    }
  });

  it('ungespeicherte Änderungen werden erst nach Bestätigung ersetzt', () => {
    resetStore();
    useStore.getState().addModule('M01');
    expect(selectFormTemplate('jewelry-roll')).toBe(false);
    let state = useStore.getState();
    expect(state.pendingDiscard).toEqual({ kind: 'new', preset: { name: 'Schmuckrolle', form: 'jewelry-roll' } });
    expect(state.project.base.form).toBe('book');
    confirmFormTemplate();
    state = useStore.getState();
    expect(state.pendingDiscard).toBeNull();
    expect(state.project.base.form).toBe('jewelry-roll');
    expect(state.project.name).toBe('Schmuckrolle');
  });
});

describe('Routing und unveränderte Projektvorlagen', () => {
  it('Wurzel und unbekannte Fragmente zeigen die Landingpage, Sandbox bleibt direkt erreichbar', () => {
    expect(parseRoute('')).toBe('landing');
    expect(parseRoute('#/')).toBe('landing');
    expect(parseRoute('#/vorlagen')).toBe('landing');
    expect(parseRoute('#/irgendwas')).toBe('landing');
    expect(isSandboxRoute('#/irgendwas')).toBe(false);
    expect(parseRoute('#/sandbox')).toBe('sandbox');
    expect(isSandboxRoute('#/sandbox')).toBe(true);
  });

  it('alle fünfzehn Projektvorlagen bleiben im Hintergrund konstruierbar', () => {
    expect(TEMPLATES).toHaveLength(15);
    for (const template of TEMPLATES) {
      const construction = construct(buildTemplate(template.id));
      expect(construction.findings.filter((finding) => finding.severity === 'error'), template.id).toEqual([]);
      expect(construction.findings.filter((finding) => finding.severity === 'warn'), template.id).toEqual([]);
    }
  });

  it('die Startmaße der kuratierten Vorlage bleiben unverändert', () => {
    expect(defaultDimsFor('jewelry-roll')).toMatchObject({ widthMm: 260, heightMm: 420, spineWidthMm: 0 });
  });
});
