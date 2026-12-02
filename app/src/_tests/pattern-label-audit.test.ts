import { expect, it } from 'vitest';
import { construct } from '../core/construction';
import { buildTemplate } from '../core/project';
import { buildFabricPlanVisualModel } from '../core/nesting';
import { t } from '../i18n/de';

it('ersetzt abgeschnittene Zuschnittnamen durch die Nummer aus der Legende', () => {
  const c = construct(buildTemplate('strick'));
  const model = buildFabricPlanVisualModel(c.fabricPlan!, (p) => t(p.nameKey));
  expect(model.pieces.some((p) => p.label.primaryText === String(p.badgeNumber))).toBe(true);
  for (const p of model.pieces) {
    expect(p.label.primaryText).not.toContain('…');
    expect(p.label.primaryText === String(p.badgeNumber) || p.label.primaryText.includes(p.title)).toBe(true);
  }
});
