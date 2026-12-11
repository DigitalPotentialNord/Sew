/** Öffentlicher Katalog: ausschließlich die kuratierten, expliziten Panel-Projekte. */
import { construct } from '../core/construction';
import { designView, normalizeBase } from '../core/forms';
import { TEMPLATES, type TemplateId } from '../core/project';
import type { ConstructionMode } from '../core/panels';
import { t } from '../i18n/de';

export type TemplateKindFilter = 'all' | ConstructionMode;
export interface TemplateCardData {
  readonly id: TemplateId;
  readonly name: string;
  readonly desc: string;
  readonly size: string;
  readonly mode: ConstructionMode;
  readonly panelCount: number;
  readonly moduleCount: number;
  readonly features: readonly string[];
  readonly search: string;
  readonly templateId: TemplateId;
}

/** Nur für bestehende Fertigmaß-Anzeigen; Karten nennen das belastbare Offenmaß. */
export function closedSize(d: { closedW: number; closedH: number; closedD: number }): string {
  return d.closedD > 0
    ? t('form.closedSizeValue', { w: d.closedW, h: d.closedH, d: d.closedD })
    : t('form.closedSizeFlat', { w: d.closedW, h: d.closedH });
}

export const TEMPLATE_CARDS: readonly TemplateCardData[] = TEMPLATES.map((template) => {
  const project = template.build();
  const d = designView(normalizeBase(project.base));
  const c = construct(project);
  const name = t(template.nameKey);
  const desc = t(template.descKey);
  const mode = project.base.constructionMode!;
  const features = [...new Set(c.modules.map(m => t(`mod.${m.typeId}.name`)))];
  return {
    id: template.id, templateId: template.id, name, desc, mode,
    panelCount: project.base.panels!.length, moduleCount: project.modules.length,
    size: t('collection.openSize', { w: d.bookW, h: d.bookH }), features,
    search: [name, desc, ...features, t(`collection.${mode}`)].join(' ').toLowerCase(),
  };
});

export function filterTemplateCards(kind: TemplateKindFilter, query: string): readonly TemplateCardData[] {
  const search = query.trim().toLowerCase();
  return TEMPLATE_CARDS.filter(card => (kind === 'all' || card.mode === kind) && (!search || card.search.includes(search)));
}
