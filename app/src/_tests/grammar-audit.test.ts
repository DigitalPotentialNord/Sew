import { expect, it } from 'vitest';
import { fixLabel } from '../ui/Properties';
import { buildTemplate } from '../core/project';
import { construct } from '../core/construction';
import { t } from '../i18n/de';
import type { Finding } from '../core/types';

it('übersetzt Auto-Fix-Feldnamen und Singular für Nadelkanäle', () => {
  const finding: Finding = { ruleId: 'test', severity: 'warn', subject: { kind: 'panel' }, values: {}, dismissible: true, fix: { kind: 'setParam', moduleId: 'm', key: 'laenge', value: 130 } };
  expect(fixLabel(finding)).toBe('Länge auf 130 setzen');
  expect(fixLabel({ ...finding, fix: { kind: 'setParam', moduleId: 'm', key: 'unknown', value: 1 } })).not.toContain('f.');
  const module = construct(buildTemplate('strick')).modules.find((m) => m.typeId === 'M06')!;
  expect(t(module.parametric.summaryKey, module.parametric.summaryValues)).toContain('1 Kanal für');
  expect(t('eval.check.export.failOne', { fehler: 1 })).toBe('1 harter Fehler blockiert den Export');
  expect(t('tpl.moduleOne')).toBe('1 Modul');
});
