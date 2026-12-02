import type { Project } from '../core/construction';
import type { SewingOperation } from '../core/types';
import { t } from '../i18n/de';

/** Derselbe unterscheidbare Modulkontext in Vorschau, Druck und PDF. */
export function operationLabel(op: SewingOperation, project: Project): string {
  const text = t(op.titleKey, op.values);
  const module = op.moduleId ? project.modules.find((m) => m.id === op.moduleId) : undefined;
  if (!module || module.typeId !== 'M06') return text;
  return `${text} · ${t('instr.moduleContext', { nr: op.values.nr, side: t(module.side === 'right' ? 'side.right' : 'side.left'), strength: Number(module.params.nadelstaerke ?? 4) })}`;
}
