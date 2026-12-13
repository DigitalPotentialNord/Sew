/**
 * Startzustand & Recovery (#77, #86, #118).
 *
 * Der Store wird hier absichtlich frisch importiert (`vi.resetModules`), weil
 * genau der Modulstart die kritische Stelle ist: Er darf mit defektem Storage
 * weder werfen noch einen leeren Bildschirm hinterlassen, muss aber den
 * gespeicherten Status korrekt wiederherstellen.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_TEMPLATE_ID,
  LEGACY_TEMPLATES,
  TEMPLATES,
  STORAGE_KEYS,
  buildTemplate,
  loadQuarantine,
  projectFingerprint,
  saveCurrent,
  saveDraft,
  saveToLibrary,
  type Project,
} from '../core/project';
import { installMemoryStorage, type MemoryStorageHandle } from './support/memoryStorage';

let storage: MemoryStorageHandle;

const reset = (initial: Readonly<Record<string, string>> = {}): void => {
  storage = installMemoryStorage(initial);
  vi.resetModules();
};

const boot = async (): Promise<typeof import('../state/store')> => import('../state/store');

/** Ein gespeichertes Projekt (Bibliothek + Current) in den Speicher legen. */
function seedSavedProject(p: Project): void {
  saveToLibrary(p);
  saveCurrent(p);
}

describe('Start mit gespeichertem Projekt (#118)', () => {
  beforeEach(() => reset());

  it('unverändertes gespeichertes Projekt ist nach dem Neustart „gespeichert“', async () => {
    const p = buildTemplate('schmuck');
    seedSavedProject(p);
    vi.resetModules();
    const { useStore } = await boot();
    const s = useStore.getState();
    expect(s.project.id).toBe(p.id);
    expect(projectFingerprint(s.project)).toBe(projectFingerprint(p));
    expect(s.saved).toBe(true);
    expect(s.dirty).toBe(false);
    expect(s.savedSnapshot).toBe(projectFingerprint(p));
  });

  it('nur aktivierter Stand (nicht in der Bibliothek) ist sauber, aber nicht gespeichert', async () => {
    saveCurrent(buildTemplate('makeup'));
    vi.resetModules();
    const { useStore } = await boot();
    const s = useStore.getState();
    expect(s.project.name).toBe('Make-up-Organizer');
    expect(s.saved).toBe(false);
    expect(s.dirty).toBe(false);
  });

  it('gespeicherter Stand mit abweichendem Bibliothekseintrag ist nicht „gespeichert“', async () => {
    const p = buildTemplate('schmuck');
    saveToLibrary({ ...p, name: 'Alter Name' });
    saveCurrent({ ...p, name: 'Neuer Name' });
    vi.resetModules();
    const { useStore } = await boot();
    expect(useStore.getState().saved).toBe(false);
  });
});

describe('Start mit Arbeitsstand (#77)', () => {
  beforeEach(() => reset());

  it('übernimmt ungespeicherte Änderungen aus dem Draft und markiert sie ehrlich', async () => {
    const base = buildTemplate('schmuck');
    seedSavedProject(base);
    const edited: Project = {
      ...base,
      name: 'Ungespeicherte Arbeit',
      modules: [...base.modules, { ...base.modules[0]!, id: 'm-extra' }],
    };
    saveDraft(edited);
    vi.resetModules();
    const { useStore } = await boot();
    const s = useStore.getState();
    expect(s.project.name).toBe('Ungespeicherte Arbeit');
    expect(s.project.modules).toHaveLength(base.modules.length + 1);
    expect(s.storage.recoveredDraft).toBe(true);
    expect(s.saved).toBe(false);
    expect(s.dirty).toBe(true);
  });

  it('ein Draft, der dem gespeicherten Stand entspricht, wird nicht als Recovery gemeldet', async () => {
    const p = buildTemplate('schmuck');
    seedSavedProject(p);
    saveDraft(p);
    seedSavedProject(p);
    vi.resetModules();
    const { useStore } = await boot();
    expect(useStore.getState().storage.recoveredDraft).toBe(false);
    expect(useStore.getState().dirty).toBe(false);
    expect(useStore.getState().saved).toBe(true);
  });

  it('Draft ohne ladbaren Current-Stand ist ein echter Arbeitsstand (dirty)', async () => {
    const draft = buildTemplate('strick');
    saveDraft(draft);
    vi.resetModules();
    const { useStore } = await boot();
    const s = useStore.getState();
    expect(s.project.name).toBe('Stricknadel-Organizer');
    expect(s.storage.recoveredDraft).toBe(true);
    expect(s.dirty).toBe(true);
  });
});

describe('Start mit defektem Speicher (#86)', () => {
  beforeEach(() => reset());

  it('fachlich ungültiger Current-Datensatz: kein Absturz, Landingpage-Stand, Quarantäne', async () => {
    const p = buildTemplate('makeup');
    const bad = {
      ...p,
      name: 'Fractional import',
      modules: p.modules.map((m) => (m.typeId === 'M12' ? { ...m, params: { ...m.params, sections: 2.5 } } : m)),
    };
    storage.map.set(STORAGE_KEYS.current, JSON.stringify(bad));
    vi.resetModules();
    const { useStore } = await boot();
    const s = useStore.getState();
    expect(s.storage.current).toBe('invalid');
    expect(s.storage.currentRaw).toContain('Fractional import');
    expect(s.storage.currentIssues.length).toBeGreaterThan(0);
    // Der Arbeitsbereich bleibt mit einer gültigen Vorlage bedienbar.
    expect(s.project.modules.length).toBeGreaterThan(0);
    expect(s.project.name).toBe('Roll-Etui Kompakt');
    // Rohdaten sind für den Export aufbewahrt — nichts wurde überschrieben.
    const quarantine = loadQuarantine();
    expect(quarantine).toHaveLength(1);
    expect(quarantine[0]!.raw).toContain('Fractional import');
    expect(storage.map.get(STORAGE_KEYS.current)).toContain('Fractional import');
  });

  it('unlesbares JSON: kein Absturz, Rohdaten bleiben exportierbar', async () => {
    storage.map.set(STORAGE_KEYS.current, '{kaputt');
    vi.resetModules();
    const { useStore } = await boot();
    const s = useStore.getState();
    expect(s.storage.current).toBe('invalid');
    expect(s.storage.currentRaw).toBe('{kaputt');
    expect(s.project.modules.length).toBeGreaterThan(0);
    expect(s.project.name).toBe('Roll-Etui Kompakt');
  });

  it('defekter Current + gültiger Draft → der Arbeitsstand gewinnt', async () => {
    const good = buildTemplate('strick');
    storage.map.set(STORAGE_KEYS.current, '{kaputt');
    storage.map.set(STORAGE_KEYS.draft, JSON.stringify({ savedAt: new Date().toISOString(), project: good }));
    vi.resetModules();
    const { useStore } = await boot();
    const s = useStore.getState();
    expect(s.project.id).toBe(good.id);
    expect(s.storage.current).toBe('invalid');
    expect(s.storage.recoveredDraft).toBe(true);
  });

  it('defekter Bibliothekseintrag wird gezählt, nicht verschluckt', async () => {
    const p = buildTemplate('makeup');
    const bad = {
      ...p,
      modules: p.modules.map((m) => (m.typeId === 'M12' ? { ...m, params: { ...m.params, sections: 2.5 } } : m)),
    };
    const good = buildTemplate('schmuck');
    storage.map.set(
      STORAGE_KEYS.library,
      JSON.stringify([
        { id: good.id, name: good.name, updatedAt: good.updatedAt, project: good },
        { id: 'bad', name: 'Bad', updatedAt: good.updatedAt, project: bad },
      ]),
    );
    vi.resetModules();
    const { useStore } = await boot();
    expect(useStore.getState().storage.skippedLibrary).toBe(1);
    expect(useStore.getState().library.map((x) => x.id)).toEqual([good.id]);
  });

  it('Quota beim Start (Quarantäne/Schreiben) wirft nicht', async () => {
    storage.map.set(STORAGE_KEYS.current, '{kaputt');
    storage.setQuotaError(true);
    vi.resetModules();
    await expect(boot()).resolves.toBeTruthy();
    storage.setQuotaError(false);
  });

  it('gesperrtes Storage (Lesefehler) wirft nicht', async () => {
    storage.setReadError(true);
    vi.resetModules();
    await expect(boot()).resolves.toBeTruthy();
    storage.setReadError(false);
  });
});

describe('Recovery-Bestätigung und Verwerfen', () => {
  beforeEach(() => reset());

  it('acknowledgeRecovery blendet den Hinweis aus, ohne den Stand zu ändern', async () => {
    const base = buildTemplate('schmuck');
    seedSavedProject(base);
    saveDraft({ ...base, name: 'Entwurf' });
    vi.resetModules();
    const { useStore } = await boot();
    useStore.getState().acknowledgeRecovery();
    expect(useStore.getState().storage.recoveredDraft).toBe(false);
    expect(useStore.getState().project.name).toBe('Entwurf');
  });

  it('discardBrokenCurrent entfernt den defekten Current-Stand, Rohdaten bleiben in Quarantäne', async () => {
    storage.map.set(STORAGE_KEYS.current, '{kaputt');
    vi.resetModules();
    const { useStore } = await boot();
    useStore.getState().discardBrokenCurrent();
    expect(useStore.getState().storage.current).toBe('empty');
    expect([...storage.map.keys()]).not.toContain(STORAGE_KEYS.current);
    expect(loadQuarantine()).toHaveLength(1);
  });
});


describe('Produktstandard bei fehlendem Arbeitsstand', () => {
  beforeEach(() => reset());

  it('leerer Speicher startet mit der aktuellen Rollvorlage, ohne Bestandsdaten zu schreiben', async () => {
    const { useStore } = await boot();
    const s = useStore.getState();
    expect(TEMPLATES.some(t => t.id === DEFAULT_TEMPLATE_ID)).toBe(true);
    expect(s.project.name).toBe('Roll-Etui Kompakt');
    expect(s.project.base.constructionMode).toBe('roll');
    expect(s.project.base.panels).toHaveLength(1);
    expect(s.project.modules.map(m => m.typeId)).toEqual(['M12', 'M04', 'M19']);
    expect(s.construction.findings).toEqual([]);
    expect(s.dirty).toBe(false);
    expect(s.saved).toBe(false);
    expect(storage.snapshot()).toEqual({});
  });

  it('auch ohne verfügbare Storage-API startet die aktuelle Rollvorlage', async () => {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: undefined });
    try {
      const { useStore } = await boot();
      expect(useStore.getState().project.name).toBe('Roll-Etui Kompakt');
    } finally {
      reset();
    }
  });

  it('gesperrtes Storage fällt auf die aktuelle Vorlage zurück', async () => {
    storage.setReadError(true);
    const { useStore } = await boot();
    expect(useStore.getState().project.name).toBe('Roll-Etui Kompakt');
    storage.setReadError(false);
  });

  it('defekter Current UND defekter Draft führen nicht in eine Altvorlage', async () => {
    storage.map.set(STORAGE_KEYS.current, '{broken current');
    storage.map.set(STORAGE_KEYS.draft, '{broken draft');
    const { useStore } = await boot();
    expect(useStore.getState().project.name).toBe('Roll-Etui Kompakt');
    expect(useStore.getState().storage.recoveredDraft).toBe(false);
    expect(loadQuarantine()[0]!.raw).toBe('{broken current');
  });

  it('eine nicht aktive historische Bibliothek wird weder als neuer Standard verwendet noch verändert', async () => {
    saveToLibrary(buildTemplate('schmuck'));
    const before = storage.snapshot();
    const { useStore } = await boot();
    expect(useStore.getState().project.name).toBe('Roll-Etui Kompakt');
    expect(storage.snapshot()).toEqual(before);
  });

  it('Neues Projekt bleibt ein wirklich leerer Faltentwurf und übernimmt keine Ausstattung des bisherigen Projekts', async () => {
    const { useStore } = await boot();
    useStore.getState().loadTemplate('schmuck', { force: true });
    const oldId = useStore.getState().project.id;
    useStore.getState().newProject({ force: true });
    const s = useStore.getState();
    expect(s.project.id).not.toBe(oldId);
    expect(s.project.name).toBe('Neues Etui');
    expect(s.project.base.form).toBe('book');
    expect(s.project.modules).toEqual([]);
    expect(s.construction.findings.filter(f => f.severity === 'error')).toEqual([]);
  });

  for (const legacy of LEGACY_TEMPLATES) {
    it(`${legacy.id}: bewusst aktivierter historischer Stand bleibt vollständig und bytegleich erhalten`, async () => {
      const p = legacy.build();
      seedSavedProject(p);
      const before = storage.snapshot();
      const { useStore } = await boot();
      expect(projectFingerprint(useStore.getState().project)).toBe(projectFingerprint(p));
      expect(useStore.getState().project.id).toBe(p.id);
      expect(useStore.getState().saved).toBe(true);
      expect(storage.snapshot()).toEqual(before);
      useStore.getState().resetToSaved({ force: true });
      expect(projectFingerprint(useStore.getState().project)).toBe(projectFingerprint(p));
    });
  }
});
