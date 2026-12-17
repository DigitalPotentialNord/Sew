import { describe, expect, it } from 'vitest';
import { construct } from '../core/construction';
import { moduleOrDefaults } from '../core/modules';
import { buildTemplate } from '../core/project';
import { t } from '../i18n/de';

function addModule(project: ReturnType<typeof buildTemplate>, id: string, typeId: 'M03' | 'M07' | 'M17' | 'M21', params: Record<string, number | string | boolean> = moduleOrDefaults(typeId)) {
  return { ...project, modules: [...project.modules, {
    id,
    typeId,
    rowId: project.rows[0]!.id,
    params,
    rotation: 0 as const,
    locked: false,
    side: 'left' as const,
  }] };
}

describe('Materialherkunft und Instanzmontage (#58, #95)', () => {
  it('führt M03- und M17-Reißverschlussmengen samt beider Instanzquellen zusammen', () => {
    const project = addModule(addModule(buildTemplate('schmuck'), 'test-m03', 'M03'), 'test-m17', 'M17');

    const zipper = construct(project).materials.find((line) => line.kind === 'zipper' && line.spec === 'rv-endlos-4mm');
    expect(zipper).toBeDefined();
    expect(zipper!.sources).toEqual(expect.arrayContaining(['test-m03:rv-band', 'test-m17:rv-band']));
    expect(zipper!.parts?.length).toBeGreaterThanOrEqual(2);
    expect(zipper!.parts?.reduce((sum, part) => sum + part.amount, 0)).toBe(zipper!.amount);
    expect(zipper!.basisValues).toMatchObject({ summe: zipper!.amount });
  });

  it('summiert M07-Klettbasis und M21-Klettstücke, ohne Instanzherkunft zu verlieren', () => {
    const initial = buildTemplate('schmuck');
    const baseline = construct(initial).materials.find((line) => line.kind === 'velcro' && line.spec === 'klett-25mm');
    const project = addModule(addModule(initial, 'test-m07', 'M07'), 'test-m21', 'M21', { ...moduleOrDefaults('M21'), befestigung: 'klett' });

    const velcro = construct(project).materials.find((line) => line.kind === 'velcro' && line.spec === 'klett-25mm');
    expect(velcro).toBeDefined();
    expect(velcro!.amount).toBe((baseline?.amount ?? 0) + 6); // M07: zwei Laschen × Haken/Flausch; M21: ein Paar
    expect(velcro!.totalLengthMm).toBe((baseline?.totalLengthMm ?? 0) + 210); // M07: 2 × 2 × 40 mm; M21: 2 × 25 mm
    expect(velcro!.sources).toEqual(expect.arrayContaining(['test-m07', 'test-m21']));
    expect(velcro!.basisKey).toBe('basis.summe');
    expect(velcro!.basisValues).toMatchObject({ summe: velcro!.amount, teile: velcro!.parts?.length, einheit: 'Stk' });
    expect(t(velcro!.basisKey, velcro!.basisValues)).toContain('Stk');
    expect(velcro!.parts).toHaveLength(3);
    expect(velcro!.parts?.reduce((sum, part) => sum + part.amount, 0)).toBe(velcro!.amount);
  });

  it('erzeugt für jede konkrete Modulinstanz ihre Operationen genau einmal', () => {
    const project = addModule(buildTemplate('schmuck'), 'copy-m03', 'M03');
    const operations = construct(project).operations;
    for (const id of ['copy-m03', ...project.modules.filter((m) => m.typeId === 'M03' && m.id !== 'copy-m03').map((m) => m.id)]) {
      const instanceOps = operations.filter((op) => op.moduleId === id);
      expect(instanceOps.length, `fehlende oder doppelte Operationsfolge für ${id}`).toBeGreaterThan(0);
      expect(new Set(instanceOps.map((op) => op.id)).size).toBe(instanceOps.length);
    }
    expect(operations.map((op) => op.index)).toEqual(operations.map((_, i) => i + 1));
  });
});
