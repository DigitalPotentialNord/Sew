import { t } from '../i18n/de';

/** Das Änderungsdatum des Entwurfs ist nicht das Speicherdatum. */
export function projectSavedLabel(updatedAt?: string): string {
  return updatedAt ? t('proj.lastSaved', { date: new Date(updatedAt).toLocaleString('de-DE') }) : t('proj.neverSaved');
}
