/** Der eine Katalog für die Landingpage: Projektvorlagen, Produkte und Bauformen. */
import { BASE_FORMS, PRODUCT_FORMS_ALL, defaultDimsFor, designView, formDef, normalizeBase } from '../core/forms';
import type { ProductCategory } from '../core/form-types';
import { TEMPLATES, type TemplateId } from '../core/project';
import type { BaseFormId } from '../core/types';
import { t } from '../i18n/de';

export type TemplateKind = 'project' | 'product' | 'base';
export type TemplateKindFilter = 'all' | TemplateKind;

export interface TemplateCardData {
  readonly kind: TemplateKind;
  readonly id: string;
  readonly name: string;
  readonly desc: string;
  readonly size: string;
  readonly category: ProductCategory | null;
  readonly features: readonly string[];
  readonly search: string;
  readonly formId?: BaseFormId;
  readonly templateId?: TemplateId;
  readonly moduleCount?: number;
}

/** Fertigmaß einer geschlossenen Form — mit Tiefe oder „flach“. */
export function closedSize(d: { closedW: number; closedH: number; closedD: number }): string {
  return d.closedD > 0
    ? t('form.closedSizeValue', { w: d.closedW, h: d.closedH, d: d.closedD })
    : t('form.closedSizeFlat', { w: d.closedW, h: d.closedH });
}

function formCard(form: (typeof PRODUCT_FORMS_ALL)[number], kind: 'product' | 'base'): TemplateCardData {
  const name = t(form.nameKey);
  const desc = t(form.descKey);
  const features = (form.featureKeys ?? []).map((key) => t(key));
  const category = form.category ?? null;
  return {
    kind,
    id: form.id,
    name,
    desc,
    size: closedSize(designView(normalizeBase(defaultDimsFor(form.id)))),
    category,
    features,
    search: [name, desc, ...features, t(`landing.kind.${kind}`)].join(' ').toLowerCase(),
    formId: form.id,
  };
}

/**
 * Reihenfolge auf der Landingpage: erst startklare Projekte, dann die Produkt-
 * bibliothek, dann die leeren Bauformen. Alle Einträge kommen aus den vorhandenen
 * Registern; hier wird keine Vorlage nachgebaut.
 */
export const TEMPLATE_CARDS: readonly TemplateCardData[] = [
  ...TEMPLATES.map((template): TemplateCardData => {
    const project = template.build();
    const name = t(template.nameKey);
    const desc = t(template.descKey);
    const formName = t(formDef(project.base.form).nameKey);
    return {
      kind: 'project',
      id: template.id,
      name,
      desc,
      size: closedSize(designView(normalizeBase(project.base))),
      category: null,
      features: [],
      search: [name, desc, formName, t('landing.kind.project')].join(' ').toLowerCase(),
      templateId: template.id,
      moduleCount: project.modules.length,
    };
  }),
  ...PRODUCT_FORMS_ALL.map((form) => formCard(form, 'product')),
  ...BASE_FORMS.map((form) => formCard(form, 'base')),
];

export function filterTemplateCards(
  kind: TemplateKindFilter,
  category: ProductCategory | 'all',
  query: string,
): readonly TemplateCardData[] {
  const normalizedQuery = query.trim().toLowerCase();
  return TEMPLATE_CARDS.filter((card) => {
    if (kind !== 'all' && card.kind !== kind) return false;
    if (category !== 'all' && card.category !== category) return false;
    return normalizedQuery === '' || card.search.includes(normalizedQuery);
  });
}
