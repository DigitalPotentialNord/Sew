/**
 * Produktvorlagen sind parametrisch — nicht nur bei ihrer Voreinstellung.
 *
 * Diese Datei hält die Zusagen fest, die der Vorlagen-Katalog sonst nur
 * behauptet:
 *
 * 1. JEDER Wert, den ein Regler anbietet, ist auch baubar. Ein Regler, der
 *    eine Größe erlaubt, für die die Konstruktion einen Fehler meldet, ist ein
 *    Versprechen, das die Software nicht halten kann.
 * 2. Eine Größenänderung leitet das Innenleben NEU ab. Vorher hat die
 *    Produktform-Erkennung nur die Gruppe A gekannt; acht der zwölf Vorlagen
 *    haben auf jede Größenänderung gar nicht reagiert.
 * 3. Optionen, die ein physisches Mindestmaß setzen (A3-Papier, fünf
 *    Akkordeon-Fächer), lassen die Fläche mitwachsen, statt den Nutzer in einen
 *    Fehler zu schicken, den er selbst nicht verursacht hat.
 *
 * Die Fälle sind bewusst über die ganze Spannweite gestreut (Minimum,
 * Maximum, Voreinstellung), nicht nur um den bequemen Mittelwert.
 */
import { describe, expect, it } from 'vitest';

import { construct } from '../core/construction';
import { PRODUCT_FORMS_ALL, normalizeBase } from '../core/forms';
import { minDimsFor, relayoutInterior } from '../core/product-interior';
import { buildTemplate, makeInstance, validateProject } from '../core/project';
import type { ParamValue } from '../core/types';

/** Die Produktvorlage als Projekt — `buildTemplate` kennt nur `TemplateId`. */
const template = (id: string) => buildTemplate(id as never);

/**
 * Ändert die Basis so, wie es der Store tut (neu ableiten), und liefert die
 * Fehler. Genau dieser Weg ist der Weg des Nutzers.
 */
function errorsAfter(base: Record<string, ParamValue>): string[] {
  const p0 = template(currentId);
  const next = normalizeBase({ ...p0.base, ...base } as never);
  const p = relayoutInterior({ ...p0, base: next }, makeInstance);
  expect(validateProject(p).ok, JSON.stringify(base)).toBe(true);
  return construct(p)
    .findings.filter((f) => f.severity === 'error')
    .map((f) => f.ruleId);
}

// Wird je Test gesetzt — vermeidet, dass jede Hilfsfunktion eine ID schleppt.
let currentId = '';

describe('jeder angebotene Reglerwert ist baubar', () => {
  for (const def of PRODUCT_FORMS_ALL) {
    it(`${def.id}: alle Dimensionswerte der Spannweite ohne Fehler`, () => {
      currentId = def.id;
      for (const d of def.dims) {
        const steps: number[] = [];
        for (let v = d.min; v <= d.max; v += d.step) steps.push(v);
        for (const v of steps) {
          const errs = errorsAfter({ [d.key]: v } as never);
          expect(errs, `${def.id}.${d.key} = ${v}`).toEqual([]);
        }
      }
    });
  }

  it('die Extremkombination (alles Minimum) bleibt fehlerfrei', () => {
    for (const def of PRODUCT_FORMS_ALL) {
      currentId = def.id;
      const allMin = Object.fromEntries(def.dims.map((d) => [d.key, d.min]));
      expect(errorsAfter(allMin as never), `${def.id} Minimum`).toEqual([]);
    }
  });

  it('die Extremkombination (alles Maximum) bleibt fehlerfrei', () => {
    for (const def of PRODUCT_FORMS_ALL) {
      currentId = def.id;
      const allMax = Object.fromEntries(def.dims.map((d) => [d.key, d.max]));
      expect(errorsAfter(allMax as never), `${def.id} Maximum`).toEqual([]);
    }
  });
});

describe('Größenänderung leitet das Innenleben neu ab', () => {
  // Der eigentliche Regressionsfall: `isProductFormId` prüfte gegen Gruppe A.
  for (const def of PRODUCT_FORMS_ALL) {
    it(`${def.id} reagiert auf eine breitere Fläche`, () => {
      const p0 = template(def.id);
      const wide = normalizeBase({ ...p0.base, widthMm: Math.min(p0.base.widthMm + 40, def.dims.find((d) => d.key === 'widthMm')?.max ?? 9e9) } as never);
      const p = relayoutInterior({ ...p0, base: wide }, makeInstance);
      // Das Projekt trägt die neue Breite …
      expect(p.base.widthMm).toBeGreaterThan(p0.base.widthMm);
      // … und das Innenleben wurde neu berechnet, nicht nur umgehängt.
      const before = p0.modules.map((m) => m.params.breite).join(',');
      const after = p.modules.map((m) => m.params.breite).join(',');
      expect(after, `${def.id} wurde nicht neu gelayoutet`).not.toBe(before);
      expect(construct(p).findings.filter((f) => f.severity === 'error')).toEqual([]);
    });
  }

  it('Bauformen werden von `relayoutInterior` nicht angefasst', () => {
    const book = buildTemplate('schmuck');
    const p = relayoutInterior(book, makeInstance, { force: true });
    expect(p.modules.map((m) => m.id)).toEqual(book.modules.map((m) => m.id));
  });

  it('Handarbeit bleibt Handarbeit: ein geändertes Modul wird nicht überschrieben', () => {
    const p0 = template('boxy-pouch');
    // Nutzer tauscht ein Modul → Sequenz passt nicht mehr zur Ableitung.
    const edited = { ...p0, modules: [...p0.modules.slice(0, 1), { ...makeInstance('M05', 'r1'), side: 'right' as const }] };
    const wide = normalizeBase({ ...edited.base, widthMm: edited.base.widthMm + 20 } as never);
    const p = relayoutInterior({ ...edited, base: wide }, makeInstance);
    expect(p.modules.map((m) => m.typeId)).toEqual(edited.modules.map((m) => m.typeId));
  });
});

describe('Optionen mit physischem Mindestmaß lassen die Fläche mitwachsen', () => {
  it('A3-Papier verlangt mindestens 317 × 440 mm', () => {
    const p0 = template('art-portfolio');
    const grow = minDimsFor(normalizeBase({ ...p0.base, options: { ...p0.base.options, format: 'a3' } } as never));
    expect(grow).toEqual({ widthMm: 317, heightMm: 440 });
  });

  it('A4 verlangt keine Vergrößerung', () => {
    const p0 = template('art-portfolio');
    expect(minDimsFor(normalizeBase({ ...p0.base, options: { ...p0.base.options, format: 'a4' } } as never))).toBeNull();
  });

  it('fünf Akkordeon-Fächer verlangen 50 mm Bund', () => {
    const p0 = template('accordion');
    const grow = minDimsFor(normalizeBase({ ...p0.base, options: { ...p0.base.options, faecher: 5 } } as never));
    expect(grow).toEqual({ spineWidthMm: 50 });
  });
});

describe('Grenzwerte sind erreichbar, nicht nur deklariert', () => {
  it('die A3-Höhe liegt im erlaubten Bereich der Form', () => {
    const def = PRODUCT_FORMS_ALL.find((f) => f.id === 'art-portfolio');
    const height = def?.dims.find((d) => d.key === 'heightMm');
    expect(height).toBeDefined();
    // 420 mm Papier + 2 × 10 mm Rand müssen hineinpassen.
    expect(height!.max).toBeGreaterThanOrEqual(440);
  });

  it('der Akkordeon-Bund deckt die größte Fachzahl ab', () => {
    const def = PRODUCT_FORMS_ALL.find((f) => f.id === 'accordion');
    const spine = def?.dims.find((d) => d.key === 'spineWidthMm');
    const leaves = def?.options?.find((o) => o.key === 'faecher');
    expect(spine).toBeDefined();
    expect(leaves).toBeDefined();
    // 10 mm pro Fachblatt — die Option darf den Regler nicht überholen.
    expect(spine!.max).toBeGreaterThanOrEqual(10 * (leaves!.max ?? 0));
  });
});
