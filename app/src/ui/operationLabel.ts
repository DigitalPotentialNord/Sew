import type { Project } from '../core/construction';
import type { SewingOperation } from '../core/types';
import { t } from '../i18n/de';

/**
 * Modulkontext für JEDEN Modul-Schritt (#95): Typ + Instanznummer + Seite.
 * Dieselbe unterscheidbare Form in Vorschau, Druck und PDF — zwei gleiche
 * Module (z. B. zwei M06-Kanäle) sind in der Anleitung nie ununterscheidbar.
 * M06 behält zusätzlich die Nadelstärke im Kontext.
 */
export function operationLabel(op: SewingOperation, project: Project): string {
  const text = t(op.titleKey, op.values);
  const module = op.moduleId ? project.modules.find((m) => m.id === op.moduleId) : undefined;
  if (!module) return text;
  const side = t(module.side === 'right' ? 'side.right' : 'side.left');
  const nr = typeof op.values.nr === 'number' ? op.values.nr : undefined;
  if (module.typeId === 'M06') {
    return `${text} · ${t('instr.moduleContext', { nr, side, strength: Number(module.params.nadelstaerke ?? 4) })}`;
  }
  const typKey = typeof op.values.modul === 'string' ? op.values.modul : undefined;
  const typ = typKey ? t(typKey) : module.typeId;
  return `${text} · ${t('instr.moduleContextGeneric', { typ, nr, side })}`;
}
