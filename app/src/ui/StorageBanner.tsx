/**
 * Sichtbarer Datenvertrag für Persistenz-Lagen.
 *
 * Der Nutzer muss jederzeit unterscheiden können:
 *  - „gespeichert“ (identisch mit einem Bibliothekseintrag),
 *  - „Arbeitsstand wiederhergestellt“ (nach Reload aus dem Auto-Recovery),
 *  - „gespeicherter Datensatz ist beschädigt“ (Quarantäne, Export möglich).
 *
 * Der Balken erscheint auf der Landingpage UND im Editor. Beides muss auch mit
 * defektem Storage erreichbar bleiben (#86) — deshalb liegt die Entscheidung
 * hier und nicht in einem Modal, das von einem gerenderten Projekt abhängt.
 */
import { downloadText, fileName } from '../core/export';
import { t } from '../i18n/de';
import { useStore } from '../state/store';
import { Button } from './parts/primitives';
import { Icon } from './icons';

export function StorageBanner(): JSX.Element | null {
  const storage = useStore((s) => s.storage);
  const projectName = useStore((s) => s.project.name);
  const acknowledgeRecovery = useStore((s) => s.acknowledgeRecovery);
  const discardBrokenCurrent = useStore((s) => s.discardBrokenCurrent);
  const resetToSaved = useStore((s) => s.resetToSaved);
  const toast = useStore((s) => s.toast);

  const showRecovery = storage.recoveredDraft;
  const showCorrupt = storage.current === 'invalid';
  const showSkipped = storage.skippedLibrary > 0;
  if (!showRecovery && !showCorrupt && !showSkipped) return null;

  const exportRaw = (): void => {
    if (!storage.currentRaw) return;
    downloadText(fileName(projectName, 'beschaedigter-datensatz', 'json'), 'application/json', storage.currentRaw);
    toast(t('storage.corrupt.exported'), 'info');
  };

  return (
    <div className="storage-banner" role="status" data-testid="storage-banner">
      <Icon name={showCorrupt ? 'error' : 'info'} size={14} />
      <div className="storage-banner-body">
        {showCorrupt ? (
          <>
            <strong>{t('storage.corrupt.title')}</strong>
            <span>{t('storage.corrupt.detail', { n: storage.currentIssues.length })}</span>
            <span className="storage-banner-detail">{storage.currentIssues.slice(0, 2).join(' · ')}</span>
          </>
        ) : null}
        {showRecovery ? (
          <>
            <strong>{t('storage.recovered.title')}</strong>
            <span>{t('storage.recovered.detail')}</span>
          </>
        ) : null}
        {showSkipped ? (
          <>
            <strong>{t('storage.librarySkipped.title')}</strong>
            <span>{t('storage.librarySkipped.detail', { n: storage.skippedLibrary })}</span>
          </>
        ) : null}
      </div>
      <div className="storage-banner-actions">
        {showCorrupt ? (
          <>
            <Button size="sm" variant="outline" icon="download" onClick={exportRaw} disabled={!storage.currentRaw}>
              {t('storage.corrupt.export')}
            </Button>
            <Button size="sm" variant="outline" icon="trash" onClick={discardBrokenCurrent}>
              {t('storage.corrupt.reset')}
            </Button>
          </>
        ) : null}
        {showRecovery ? (
          <>
            <Button size="sm" variant="primary" onClick={acknowledgeRecovery}>
              {t('storage.recovered.keep')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => resetToSaved({ force: true })}>
              {t('storage.recovered.discard')}
            </Button>
          </>
        ) : null}
      </div>
    </div>
  );
}
