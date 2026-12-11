/** Historische Regressionen laden Altprojekte wie vorhandene Nutzerdaten.
 * Keine alten Angebote im öffentlichen Katalog und kein zweiter Test-Store:
 * Bei Vite-HMR können direkte Store-Imports eine andere Modulinstanz treffen.
 */
import type { Page } from '@playwright/test';
import type { TemplateId } from '../../src/core/project';
import type { BaseFormId } from '../../src/core/types';

export async function openProjectFixture(page: Page, id: TemplateId | 'blank' | RegExp = 'schmuck', form?: BaseFormId): Promise<void> {
  await page.goto('/#/sandbox');
  await page.locator('.topbar').waitFor();
  await page.evaluate(async ({ id, pattern, form }) => {
    const projectPath = '/src/core/project.ts';
    const formsPath = '/src/core/forms.ts';
    const { LEGACY_TEMPLATES, blankProject, buildTemplate } = await import(projectPath) as typeof import('../../src/core/project');
    let project = id === 'blank' ? blankProject() : pattern
      ? LEGACY_TEMPLATES.find(tpl => new RegExp(pattern).test(tpl.build().name))!.build()
      : buildTemplate(id as TemplateId);
    if (form) {
      const { defaultDimsFor } = await import(formsPath) as typeof import('../../src/core/forms');
      project = { ...project, base: defaultDimsFor(form) };
    }
    localStorage.setItem('os.current.v2', JSON.stringify(project));
    localStorage.removeItem('os.draft.v2');
  }, { id: id instanceof RegExp ? '' : id, pattern: id instanceof RegExp ? id.source : '', form });
  await page.reload();
  await page.getByRole('tab', { name: /Designen/ }).first().click();
  await page.locator('.canvas-svg').waitFor();
}
