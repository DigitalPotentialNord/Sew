import { describe, expect, it } from 'vitest';
import { construct } from '../core/construction';
import { buildTemplate } from '../core/project';
import { t } from '../i18n/de';

describe('Issue #44: fachlich konsistente Anleitung', () => {
  const project = buildTemplate('strick');
  const construction = construct(project);
  it('verwendet die konfigurierte Höhe des Maßbandhalters', () => {
    const id = project.modules.find((m) => m.typeId === 'M15')!.id;
    expect(construction.operations.find((op) => op.moduleId === id)!.values.hoehe).toBe(44);
  });
  it('unterscheidet die Nadelkanäle durch Modulnummern', () => {
    const ids = project.modules.filter((m) => m.typeId === 'M06').map((m) => m.id);
    const ops = construction.operations.filter((op) => op.moduleId && ids.includes(op.moduleId) && op.titleKey === 'op.baste-channel');
    expect(ops).toHaveLength(6);
    expect(new Set(ops.map((op) => op.values.nr)).size).toBe(6);
  });
  it('nennt knappkantiges Absteppen und flektiert eine einzelne Lasche', () => {
    expect(t('op.topstitch-edge', { nz: 10 })).toContain('2–3 mm');
    const op = construction.operations.find((o) => o.titleKey === 'op.make-strap-one')!;
    expect(t(op.titleKey, op.values)).toContain('1 Lasche ');
  });
});
