/**
 * Einkauf und Nähanleitung müssen dasselbe sagen.
 *
 * Der teuerste Fehler in einem Schnittmuster ist kein Absturz, sondern eine
 * Einkaufsliste, die zu wenig Material nennt: man merkt es erst an der
 * Nähmaschine. Diese Datei prüft für jede Produktvorlage, dass die in der
 * Anleitung genannten Längen (Reißverschluss, Gurtband, Gummiband) zur
 * gekauften Menge passen und die Mengen zur Geometrie.
 */
import { describe, expect, it } from 'vitest';

import { construct } from '../core/construction';
import { PRACTICE } from '../core/practice';
import { buildTemplate } from '../core/project';
import { PRODUCT_FORMS_ALL } from '../core/forms';
import { TEMPLATES } from '../core/project';
import { t } from '../i18n/de';

const built = PRODUCT_FORMS_ALL.map((def) => ({
  id: def.id,
  def,
  c: construct(buildTemplate(def.id as never)),
}));

/** Alle Basis-Reißverschluss-Arbeitsgänge (ohne Modul) mit ihrem Längenwert. */
function baseZipOps(c: ReturnType<typeof construct>) {
  return c.operations.filter((o) => o.kind === 'install-zip' && !o.moduleId);
}

/** Zukauf Reißverschluss in mm (eine Zeile je Materialposition). */
function zipPurchaseMm(c: ReturnType<typeof construct>): number {
  return c.materials
    .filter((m) => m.kind === 'zipper')
    .reduce((sum, m) => sum + (m.unit === 'mm' ? m.amount : 0), 0);
}

describe('Reißverschluss: Anleitung und Einkauf stimmen überein', () => {
  it.each(built.filter((b) => baseZipOps(b.c).length > 0).map((b) => b.id))(
    '„%s“ verlangt in der Anleitung nicht mehr RV, als gekauft wird',
    (id) => {
      const { c } = built.find((b) => b.id === id)!;
      const ops = baseZipOps(c);
      const bought = zipPurchaseMm(c);
      expect(ops.length).toBeGreaterThan(0);
      expect(bought).toBeGreaterThan(0);
      for (const op of ops) {
        const laenge = Number((op.values as Record<string, unknown>)?.laenge ?? 0);
        expect(laenge).toBeGreaterThan(0);
        // Die Anleitung nennt das Fertigmaß; gekauft wird mindestens so viel
        // plus Endzugabe. Weniger Material als Anleitung = Fehlkauf.
        expect(bought, `${id}: Anleitung ${laenge} mm, gekauft ${bought} mm`).toBeGreaterThanOrEqual(laenge);
      }
    },
  );

  it('jede Vorlage mit RV-Arbeitsgang hat auch eine RV-Materialzeile', () => {
    for (const { id, c } of built) {
      if (c.operations.some((o) => o.kind === 'install-zip')) {
        expect(zipPurchaseMm(c), id).toBeGreaterThan(0);
      }
    }
  });
});

describe('Zuschnitt: jede Kante hat eine Länge', () => {
  it.each(built.map((b) => b.id))('„%s“ liefert nur positive Maße', (id) => {
    const { c } = built.find((b) => b.id === id)!;
    expect(c.pieces.length).toBeGreaterThan(1);
    for (const p of c.pieces) {
      expect(p.w, `${id}/${p.id} Breite`).toBeGreaterThan(0);
      if (p.kind === 'cut') expect(p.h, `${id}/${p.id} Höhe`).toBeGreaterThan(0);
      expect(Number.isFinite(p.w) && Number.isFinite(p.h), `${id}/${p.id} NaN`).toBe(true);
    }
  });

  it.each(built.map((b) => b.id))('„%s“ hat eine Nahtzugabe und ein Futter-Konzept', (id) => {
    const { c } = built.find((b) => b.id === id)!;
    // Eine Nahtzugabe von 0 wäre kein Schnittmuster, sondern ein Wunsch.
    const p = buildTemplate(id as never);
    expect(p.settings.seamAllowanceMm).toBeGreaterThan(0);
    expect(p.settings.seamAllowanceMm).toBe(PRACTICE.seamAllowanceMm);
    // Jede Produktvorlage hat Außenstoff; die meisten auch Futter.
    expect(c.pieces.some((p) => p.material === 'fabric'), id).toBe(true);
    // Und eine Anleitung, nicht nur eine Teileliste.
    expect(c.operations.length, id).toBeGreaterThan(5);
  });
});

describe('Mengen sind plausibel zur Baugröße', () => {
  it.each(built.map((b) => b.id))('„%s“ braucht weder 0 noch 20 m² Stoff', (id) => {
    const { c } = built.find((b) => b.id === id)!;
    const fabricM2 = c.pieces
      .filter((p) => p.material === 'fabric')
      .reduce((a, p) => a + (p.w * p.h * (p.count ?? 1)) / 1e6, 0);
    expect(fabricM2, `${id}: ${fabricM2.toFixed(2)} m²`).toBeGreaterThan(0.05);
    expect(fabricM2, `${id}: ${fabricM2.toFixed(2)} m²`).toBeLessThan(4);
  });
});

describe('Der Vorlagen-Bereich beschreibt sich selbst ehrlich', () => {
  it('die Zahl im Hinweistext ist die Zahl der Karten', () => {
    // 15 Vorlagen + „leeres Projekt“ = 16 Karten. Der Text darf keine
    // hartkodierte Zahl mehr enthalten, sonst lügt er beim nächsten Zuwachs.
    const hint = t('proj.templatesHint', { n: TEMPLATES.length });
    expect(hint).toContain(String(TEMPLATES.length));
    expect(hint).not.toMatch(/Drei /);
    expect(TEMPLATES.length + 1).toBe(16);
  });
});
