/**
 * Der Weg des Nutzers durch die Produktbibliothek — Ende zu Ende im Store.
 *
 * Was diese Datei absichtlich NICHT tut: nur `buildTemplate()` aufrufen. Der
 * Kartenklick geht über `selectFormTemplate` → `newProject({ preset })` →
 * `relayoutInterior`. Genau dort lagen die Fehler der letzten Runde (acht von
 * zwölf Vorlagen reagierten nicht auf Größenänderungen), und genau dort würde
 * ein reiner Vorlagen-Test sie nicht finden.
 *
 * Abgedeckt: Auswahl, Konfigurieren, Speichern, erneut Laden, Vorlagenwechsel
 * ohne Zustandsreste, ungültige Eingaben.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { construct } from '../core/construction';
import { PRODUCT_FORMS_ALL, defaultDimsFor, formDef, normalizeBase } from '../core/forms';
import { useStore } from '../state/store';
import { installMemoryStorage } from './support/memoryStorage';

const PRODUCT_IDS = PRODUCT_FORMS_ALL.map((f) => f.id);

/** Frischer Speicher + frisches Projekt je Test (der Store ist ein Singleton). */
function reset(): void {
  installMemoryStorage();
  useStore.getState().newProject({ force: true });
}

const errors = () => useStore.getState().construction.findings.filter((f) => f.severity === 'error');

beforeEach(reset);

describe('Auswahl aus der Bibliothek', () => {
  it.each(PRODUCT_IDS)('„%s“ lässt sich wählen und startet fehlerfrei', (id) => {
    useStore.getState().newProject({ preset: { name: `Test ${id}`, form: id as never }, force: true });
    const p = useStore.getState().project;
    expect(p.base.form).toBe(id);
    expect(p.name).toBe(`Test ${id}`);
    // Die Vorlage muss mit ihrem eigenen Innenleben starten, nicht leer.
    expect(p.modules.length).toBeGreaterThan(0);
    expect(errors()).toEqual([]);
  });

  it.each(PRODUCT_IDS)('„%s“ bringt mehr als ein Zuschnittteil mit', (id) => {
    useStore.getState().newProject({ preset: { name: 'x', form: id as never }, force: true });
    const c = useStore.getState().construction;
    expect(c.pieces.length).toBeGreaterThan(1);
    expect(c.operations.length).toBeGreaterThan(0);
    // Ein Schnittmuster ohne Nahtzugabe wäre kein Schnittmuster.
    expect(useStore.getState().project.settings.seamAllowanceMm).toBeGreaterThan(0);
  });
});

describe('Konfigurieren: jede Vorlage bleibt über ihre ganze Spanne fehlerfrei', () => {
  it.each(PRODUCT_IDS)('„%s“ über Breite, Höhe, Bund und Eckenradius', (id) => {
    const st = useStore.getState();
    st.newProject({ preset: { name: 'x', form: id as never }, force: true });
    const base = useStore.getState().project.base;
    const def = formDef(id as never);

    for (const d of def.dims) {
      const start = (base as never as Record<string, number>)[d.key] ?? d.min;
      for (const v of [d.min, d.max, start]) {
        useStore.getState().setBaseDim(d.key, v);
        expect(errors(), `${id}.${d.key} = ${v}`).toEqual([]);
      }
      useStore.getState().setBaseDim(d.key, start);
    }
  });

  it.each(PRODUCT_IDS)('„%s“ über alle Optionen', (id) => {
    const def = formDef(id as never);
    useStore.getState().newProject({ preset: { name: 'x', form: id as never }, force: true });
    for (const opt of def.options ?? []) {
      const values =
        opt.kind === 'enum'
          ? (opt.options ?? []).map((o) => o.value)
          : opt.kind === 'bool'
            ? [true, false]
            : [(opt.min ?? 1) as number, (opt.max ?? 6) as number];
      for (const v of values) {
        useStore.getState().setBaseOption(opt.key, v as never);
        expect(errors(), `${id}.${opt.key} = ${String(v)}`).toEqual([]);
      }
    }
  });
});

describe('Speichern und wieder öffnen', () => {
  it.each(PRODUCT_IDS)('„%s“ behält Maße, Optionen und Module', (id) => {
    useStore.getState().newProject({ preset: { name: `Gespeichert ${id}`, form: id as never }, force: true });
    // Etwas verändern, damit der Test nicht nur die Voreinstellung prüft.
    const def = formDef(id as never);
    const width = def.dims.find((d) => d.key === 'widthMm');
    useStore.getState().setBaseDim('widthMm', width!.max);
    const before = useStore.getState().project;
    const hashBefore = construct(before).projectHash;

    useStore.getState().save();
    expect(useStore.getState().library.length).toBeGreaterThan(0);
    expect(useStore.getState().saved).toBe(true);

    // Anderes Projekt laden, damit der Zustand wirklich neu aufgebaut wird.
    useStore.getState().newProject({ force: true });
    useStore.getState().loadStored(before.id, { force: true });

    const after = useStore.getState().project;
    expect(after.id).toBe(before.id);
    expect(after.base.widthMm).toBe(before.base.widthMm);
    expect(after.base.options).toEqual(before.base.options);
    expect(after.modules.map((m) => m.typeId)).toEqual(before.modules.map((m) => m.typeId));
    expect(construct(after).projectHash).toBe(hashBefore);
    expect(useStore.getState().construction.findings.filter((f) => f.severity === 'error')).toEqual([]);
  });
});

describe('Vorlagenwechsel hinterlässt keine Zustandsreste', () => {
  it('Modul-Auswahl, Zeilen und Maße werden vollständig ersetzt', () => {
    useStore.getState().newProject({ preset: { name: 'a', form: 'toiletry-hang' as never }, force: true });
    const first = useStore.getState().project.modules[0]!;
    useStore.getState().select([first.id]);

    useStore.getState().newProject({ preset: { name: 'b', form: 'travel-wallet' as never }, force: true });
    const st = useStore.getState();
    expect(st.project.base.form).toBe('travel-wallet');
    expect(st.session.selection).toEqual([]);
    // Kein Modul der alten Form überlebt.
    expect(st.project.modules.some((m) => m.id === first.id)).toBe(false);
    expect(st.construction.findings.filter((f) => f.severity === 'error')).toEqual([]);
  });

  it('alle zwölf nacheinander gewählt: jedes Mal ein eigenes, fehlerfreies Projekt', () => {
    const hashes = new Set<string>();
    for (const id of PRODUCT_IDS) {
      useStore.getState().newProject({ preset: { name: id, form: id as never }, force: true });
      const c = useStore.getState().construction;
      expect(c.findings.filter((f) => f.severity === 'error'), id).toEqual([]);
      hashes.add(c.projectHash);
    }
    expect(hashes.size).toBe(PRODUCT_IDS.length);
  });
});

describe('Ungültige Eingaben werden abgefangen, nicht gespeichert', () => {
  it('eine Breite außerhalb des Schemas wird nicht übernommen', () => {
    useStore.getState().newProject({ preset: { name: 'x', form: 'bag-insert' as never }, force: true });
    const before = useStore.getState().project.base.widthMm;
    // Weit jenseits von allem, was die Form erlaubt.
    useStore.getState().setBaseDim('widthMm', 99999);
    const after = useStore.getState().project.base.widthMm;
    expect(after).not.toBe(99999);
    expect(Number.isFinite(after)).toBe(true);
    expect(after).toBeGreaterThan(0);
    // Der Zustand bleibt konstruierbar — kein Absturz, keine NaN-Geometrie.
    expect(useStore.getState().construction.pieces.length).toBeGreaterThan(0);
    expect(Number.isNaN(after)).toBe(false);
    void before;
  });

  it('eine negative Höhe wird nicht übernommen', () => {
    useStore.getState().newProject({ preset: { name: 'x', form: 'boxy-pouch' as never }, force: true });
    useStore.getState().setBaseDim('heightMm', -50);
    const h = useStore.getState().project.base.heightMm;
    expect(h).toBeGreaterThan(0);
    expect(useStore.getState().construction.findings.filter((f) => f.severity === 'error')).toEqual([]);
  });
});

describe('Die Voreinstellung jeder Vorlage ist ihre eigene Form', () => {
  it.each(PRODUCT_IDS)('„%s“ startet mit den Maßen aus `defaultDimsFor`', (id) => {
    const dims = defaultDimsFor(id as never);
    const expected = normalizeBase(dims);
    useStore.getState().newProject({ preset: { name: 'x', form: id as never }, force: true });
    const base = useStore.getState().project.base;
    expect(base.form).toBe(expected.form);
    expect(base.widthMm).toBe(expected.widthMm);
    expect(base.heightMm).toBe(expected.heightMm);
  });
});
