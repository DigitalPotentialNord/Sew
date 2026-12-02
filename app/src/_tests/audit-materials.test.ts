import { describe, expect, it } from 'vitest';
import { construct } from '../core/construction';
import { buildTemplate } from '../core/project';
import { materialSpec, t } from '../i18n/de';

describe('Issue #45: Materialangaben', () => {
  it('zeigt Größen verständlich und ohne interne Schlüssel', () => {
    expect(materialSpec('druckknopf-9-5mm', 'mat.druckknopf')).toContain('9,5 mm');
    expect(materialSpec('druckknopf-12mm', 'mat.druckknopf')).toContain('12 mm');
    expect(materialSpec('canvas-240g', 'mat.fabric')).toContain('240 g/m²');
    expect(t('mat.tab.legend')).toMatch(/\.$/);
  });
  it('berechnet Klettlängen und Druckknopfzahl aus den Modulen', () => {
    const p = buildTemplate('schmuck');
    const materials = construct(p).materials;
    const velcro = materials.find((m) => m.kind === 'velcro')!;
    const straps = p.modules.filter((m) => m.typeId === 'M07');
    const length = straps.reduce((sum, m) => sum + Number(m.params.anzahl) * 2 * Number(m.params.ueberlappung), 0);
    expect(velcro.totalLengthMm).toBe(length);
    for (const snap of materials.filter((m) => m.kind === 'snap')) {
      expect(snap.basisValues.anzahl).toBe(snap.amount);
      expect(t(snap.basisKey, snap.basisValues)).toContain(snap.amount === 1 ? 'Druckknopf' : 'Druckknöpfe');
    }
  });
});
