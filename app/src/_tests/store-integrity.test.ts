/**
 * Store-Integrität: Undo/Redo, Saved-/Dirty-Identität, Importatomarität,
 * ehrliche Speicherfehler und Projektbibliothek.
 *
 * Der Store ist ein Singleton; jeder Test setzt Projekt, Historie und Storage
 * auf einen definierten Stand zurück.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useStore, flushDraft } from '../state/store';
import { buildTemplate, readDraft, projectFingerprint, toFile, STORAGE_KEYS } from '../core/project';
import { construct } from '../core/construction';
import { dismissKey, visibleFindings } from '../core/fixes';
import { t } from '../i18n/de';
import { appStorageSnapshot, installMemoryStorage, type MemoryStorageHandle } from './support/memoryStorage';

const initial = useStore.getState();
let storage: MemoryStorageHandle;

const reset = (): void => {
  storage = installMemoryStorage();
  const project = buildTemplate('schmuck');
  useStore.setState(
    {
      ...initial,
      project,
      past: [],
      future: [],
      construction: construct(project),
      session: { ...initial.session, selection: [], view: 'editor', dismissed: [] },
      saved: false,
      savedSnapshot: null,
      persistedBaseline: projectFingerprint(project),
      dirty: false,
      toasts: [],
      revision: 0,
      library: [],
      pendingDiscard: null,
      storage: {
        current: 'empty',
        currentIssues: [],
        currentRaw: null,
        skippedLibrary: 0,
        recoveredDraft: false,
        draftSavedAt: null,
        lastWriteFailure: null,
      },
    },
    true,
  );
};

const lastToast = (): { message: string; tone: string } | undefined => {
  const list = useStore.getState().toasts;
  return list[list.length - 1];
};

describe('Import-Atomarität im Store (#67/#86)', () => {
  beforeEach(reset);
  afterEach(() => flushDraft());

  const badFractional = (): Record<string, unknown> => {
    const p = buildTemplate('makeup');
    return {
      project: {
        ...p,
        name: 'Fractional import',
        modules: p.modules.map((m) => (m.typeId === 'M12' ? { ...m, params: { ...m.params, sections: 2.5 } } : m)),
      },
    };
  };

  it('ein abgelehnter Import verändert Projekt, Historie und Storage nicht', () => {
    const before = useStore.getState();
    const beforeStorage = appStorageSnapshot(storage.map);
    const projectRef = before.project;

    const res = before.importProject(badFractional());
    const after = useStore.getState();

    expect(res.ok).toBe(false);
    expect(res.message).toBeTruthy();
    expect(after.project).toBe(projectRef);
    expect(after.past).toHaveLength(0);
    // Bytegleich: keine Zeile wurde geschrieben (auch kein Draft).
    expect(appStorageSnapshot(storage.map)).toEqual(beforeStorage);
  });

  it('ein abgelehnter Import öffnet keine Verwerfen-Rückfrage, auch wenn Arbeit offen ist', () => {
    useStore.getState().addModule('M01');
    const res = useStore.getState().importProject(badFractional());
    expect(res.ok).toBe(false);
    expect(res.blocked).toBeUndefined();
    expect(useStore.getState().pendingDiscard).toBeNull();
    // Die eigene ungespeicherte Arbeit bleibt unangetastet.
    expect(useStore.getState().project.modules).toHaveLength(6);
  });

  it('ein gültiger Import ersetzt den Stand atomar und persistiert ihn', () => {
    const file = (() => {
      const p = buildTemplate('makeup');
      return { project: { ...p, name: 'Importiert' } };
    })();
    const res = useStore.getState().importProject(file);
    expect(res.ok).toBe(true);
    const s = useStore.getState();
    expect(s.project.name).toBe('Importiert');
    expect(s.past).toHaveLength(0);
    expect(s.saved).toBe(false);
    expect(s.dirty).toBe(false);
    const current = storage.map.get(STORAGE_KEYS.current);
    expect(current).toContain('Importiert');
  });
});

describe('Ehrliche Speicherung (#81/#104)', () => {
  beforeEach(reset);
  afterEach(() => flushDraft());

  it('Quota-Fehler: kein Erfolgstoast, saved bleibt false, Grund wird gemerkt', () => {
    storage.setQuotaError(true);
    useStore.getState().save();
    const s = useStore.getState();
    expect(s.saved).toBe(false);
    expect(s.storage.lastWriteFailure).toBe('quota');
    expect(lastToast()?.tone).toBe('error');
    expect(lastToast()?.message).toBe(t('toast.saveFailed'));
  });

  it('Bibliothekslimit: ehrliche Ablehnung statt stillem Kürzen', () => {
    // 30 Projekte direkt in die Bibliothek legen.
    for (let i = 0; i < 30; i += 1) {
      const p = { ...buildTemplate('schmuck'), id: `p-${i}`, name: `Projekt ${i}`, updatedAt: `2026-01-01T00:00:${String(i).padStart(2, '0')}.000Z` };
      storage.map.set(
        STORAGE_KEYS.library,
        JSON.stringify([{ id: p.id, name: p.name, updatedAt: p.updatedAt, project: p }]),
      );
      // Einzeln schreiben, damit der Cache des Ladepfads jedes Mal neu liest.
      useStore.getState().refreshLibrary();
    }
    // state.library direkt setzen (die Hilfsschleife oben schreibt nur je ein
    // Projekt; für den Test zählt der persistierte Bestand).
    const full = Array.from({ length: 30 }, (_, i) => {
      const p = { ...buildTemplate('schmuck'), id: `q-${i}`, name: `Projekt ${i}`, updatedAt: new Date(2026, 0, 1, 0, i).toISOString() };
      return { id: p.id, name: p.name, updatedAt: p.updatedAt, project: p };
    });
    storage.map.set(STORAGE_KEYS.library, JSON.stringify(full));
    useStore.getState().refreshLibrary();
    expect(useStore.getState().library).toHaveLength(30);
    const rawBefore = storage.map.get(STORAGE_KEYS.library);

    useStore.getState().save();
    const s = useStore.getState();
    expect(s.saved).toBe(false);
    expect(storage.map.get(STORAGE_KEYS.library)).toBe(rawBefore);
    expect(lastToast()?.tone).toBe('error');
    expect(lastToast()?.message).toBe(t('toast.libraryFull', { max: 30 }));
    // Der Arbeitsstand ist trotzdem gesichert (kein Verlust beim Reload).
    expect(storage.map.get(STORAGE_KEYS.current)).toContain(s.project.id);
  });

  it('Duplizieren meldet einen Schreibfehler und ändert die Bibliothek nicht', () => {
    useStore.getState().save();
    const libraryBefore = useStore.getState().library;
    storage.setQuotaError(true);
    const ok = useStore.getState().duplicateStored(libraryBefore[0]!.id);
    expect(ok).toBe(false);
    expect(lastToast()?.tone).toBe('error');
    expect(useStore.getState().library).toHaveLength(libraryBefore.length);
  });

  it('Löschen meldet einen Schreibfehler ehrlich', () => {
    useStore.getState().save();
    const id = useStore.getState().library[0]!.id;
    storage.setQuotaError(true);
    const ok = useStore.getState().removeStored(id);
    expect(ok).toBe(false);
    expect(lastToast()?.tone).toBe('error');
    storage.setQuotaError(false);
    expect(useStore.getState().library.map((x) => x.id)).toContain(id);
  });

  it('Löschen des aktiven Projekts hinterlässt keinen Geisterstand (#80)', () => {
    useStore.getState().save();
    const id = useStore.getState().project.id;
    expect(useStore.getState().saved).toBe(true);

    const ok = useStore.getState().removeStored(id);
    const s = useStore.getState();
    expect(ok).toBe(true);
    expect(s.library).toHaveLength(0);
    expect(s.saved).toBe(false);
    expect(s.savedSnapshot).toBeNull();
    // Current + Draft sind gelöscht: ein Reload holt das Projekt nicht zurück.
    expect(storage.map.get(STORAGE_KEYS.current)).toBeUndefined();
    expect(storage.map.get(STORAGE_KEYS.draft)).toBeUndefined();
    // Der offene Stand ist ausdrücklich eine ungespeicherte Kopie.
    expect(s.project.id).toBe(id);
    expect(s.dirty).toBe(true);
  });
});

describe('Saved-/Dirty-Identität (#76/#118)', () => {
  beforeEach(reset);
  afterEach(() => flushDraft());

  it('Speichern macht sauber, eine Umbenennung macht dirty', () => {
    useStore.getState().save();
    expect(useStore.getState().saved).toBe(true);
    expect(useStore.getState().dirty).toBe(false);

    useStore.getState().setPar((p) => ({ ...p, name: 'Neuer Name' }), { mergeKey: 'rename:x' });
    expect(useStore.getState().dirty).toBe(true);
    expect(useStore.getState().saved).toBe(false);

    useStore.getState().undo();
    expect(useStore.getState().dirty).toBe(false);
    expect(useStore.getState().saved).toBe(true);
  });

  it('Umbenennen erzeugt EINEN Undo-Schritt, nicht einen je Tastendruck', () => {
    useStore.getState().save();
    const before = useStore.getState().past.length;
    for (const name of ['N', 'Na', 'Nam', 'Name', 'Name 2']) {
      useStore.getState().setPar((p) => ({ ...p, name }), { mergeKey: 'rename:x' });
    }
    expect(useStore.getState().past.length).toBe(before + 1);
    useStore.getState().undo();
    expect(useStore.getState().project.name).toBe('Schmuck-Organizer');
  });

  it('eine neue Änderung verwirft Redo – der Name bleibt der aktuelle (#76 B)', () => {
    useStore.getState().addModule('M01');
    useStore.getState().undo();
    expect(useStore.getState().future.length).toBe(1);

    useStore.getState().setPar((p) => ({ ...p, name: 'Name nach Undo' }), { mergeKey: 'rename:x' });
    expect(useStore.getState().future).toHaveLength(0);
    useStore.getState().redo();
    expect(useStore.getState().project.name).toBe('Name nach Undo');
  });

  it('Regler-Eingaben derselben Transaktion bilden einen Schritt', () => {
    const m = useStore.getState().project.modules.find((x) => x.typeId === 'M11')!;
    const startWidth = Number(m.params['breite']);
    const before = useStore.getState().past.length;
    for (const w of [startWidth - 10, startWidth - 20, startWidth - 30, startWidth - 40]) {
      useStore.getState().setParam(m.id, 'breite', w);
    }
    expect(useStore.getState().past.length).toBe(before + 1);
    useStore.getState().undo();
    expect(Number(useStore.getState().project.modules.find((x) => x.id === m.id)!.params['breite'])).toBe(startWidth);
  });

  it('Projektwechsel setzt Historie, Quittierungen und Dirty zurück', () => {
    useStore.getState().addModule('M01');
    useStore.getState().dismiss('irgendwas');
    useStore.getState().loadTemplate('makeup', { force: true });
    const s = useStore.getState();
    expect(s.past).toHaveLength(0);
    expect(s.future).toHaveLength(0);
    expect(s.session.dismissed).toEqual([]);
    expect(s.dirty).toBe(false);
  });
});

describe('Undo/Redo stellt den gesamten fachlichen Zustand wieder her (#64)', () => {
  beforeEach(reset);
  afterEach(() => flushDraft());

  it('Fix → Undo → Redo: Warnsicht, Dismissals und Exportfreigabe bleiben konsistent', () => {
    // Enge Grundfläche + M02 erzeugt genau die Fehlerlage aus #64.
    useStore.getState().newProject({ force: true, preset: { name: 'Fehlerlage', widthMm: 100, heightMm: 200 } });
    useStore.getState().addModule('M02');
    const s0 = useStore.getState();
    const errorFinding = s0.construction.findings.find((f) => f.severity === 'error' && f.fix)!;
    expect(errorFinding).toBeDefined();
    const hashBefore = s0.construction.projectHash;

    s0.applyFindingFix(errorFinding);
    const afterFix = useStore.getState();
    expect(afterFix.construction.findings.some((f) => f.severity === 'error')).toBe(false);

    afterFix.undo();
    const afterUndo = useStore.getState();
    expect(afterUndo.construction.projectHash).toBe(hashBefore);
    // Der Fehler ist im Kern UND in der sichtbaren Liste (Fehler sind nie
    // quittierbar) — genau der Zustand aus #64.
    const visibleErrors = visibleFindings(afterUndo.construction.findings, afterUndo.session.dismissed).filter(
      (f) => f.severity === 'error',
    );
    expect(visibleErrors).toHaveLength(afterUndo.construction.metrics.errorCount);
    expect(visibleErrors.length).toBeGreaterThan(0);

    afterUndo.redo();
    const afterRedo = useStore.getState();
    expect(afterRedo.construction.metrics.errorCount).toBe(0);
    expect(
      visibleFindings(afterRedo.construction.findings, afterRedo.session.dismissed).filter((f) => f.severity === 'error'),
    ).toHaveLength(0);
  });

  it('Undo stellt Materialplan, Findings und Hash exakt wieder her', () => {
    const before = useStore.getState().construction;
    useStore.getState().addModule('M01');
    useStore.getState().rotate(useStore.getState().project.modules[0]!.id);
    useStore.getState().undo();
    useStore.getState().undo();
    const after = useStore.getState().construction;
    expect(after.projectHash).toBe(before.projectHash);
    expect(after.findings).toEqual(before.findings);
    expect(after.materials).toEqual(before.materials);
    expect(after.metrics).toEqual(before.metrics);
    expect(after.operations.map((o) => o.id)).toEqual(before.operations.map((o) => o.id));
  });

  it('eine Quittierung wird von Undo/Redo mitgeführt und nie auf Fehler angewandt (#116)', () => {
    // Eine Quittierung, die VOR einer Änderung gesetzt wurde, gehört zum
    // Zustand vor der Änderung und bleibt beim Undo erhalten.
    const key = 'V-G-10|project||';
    useStore.getState().dismiss(key);
    useStore.getState().addModule('M01');
    expect(useStore.getState().session.dismissed).toContain(key);
    useStore.getState().undo();
    expect(useStore.getState().session.dismissed).toContain(key);
    useStore.getState().redo();
    expect(useStore.getState().session.dismissed).toContain(key);

    // Fehler sind nie quittierbar — visibleFindings blendet sie nie aus.
    useStore.getState().newProject({ force: true, preset: { name: 'Fehlerlage', widthMm: 100, heightMm: 200 } });
    useStore.getState().addModule('M02');
    const s = useStore.getState();
    const error = s.construction.findings.find((f) => f.severity === 'error')!;
    expect(error).toBeDefined();
    const hidden = visibleFindings([error], [dismissKey(error)]);
    expect(hidden).toHaveLength(1);
  });

  it('fehlgeschlagene Aktionen erzeugen keinen History-Eintrag', () => {
    const before = useStore.getState().past.length;
    // Unbekanntes Modul → keine Änderung
    useStore.getState().setParam('gibt-es-nicht', 'breite', 120);
    useStore.getState().remove([]);
    expect(useStore.getState().past.length).toBe(before);
  });

  it('viele schnelle Änderungen: Undo läuft die Schritte stabil zurück', () => {
    const start = useStore.getState().project;
    const ids: string[] = [];
    for (let i = 0; i < 8; i += 1) {
      ids.push(useStore.getState().addModule('M15'));
    }
    expect(useStore.getState().past.length).toBe(8);
    for (let i = 0; i < 8; i += 1) useStore.getState().undo();
    expect(useStore.getState().project).toEqual(start);
    expect(useStore.getState().future).toHaveLength(8);
    for (let i = 0; i < 8; i += 1) useStore.getState().redo();
    expect(useStore.getState().project.modules.map((m) => m.id)).toEqual([...start.modules.map((m) => m.id), ...ids]);
  });
});

describe('Arbeitsstand (Auto-Recovery, #77)', () => {
  beforeEach(reset);
  afterEach(() => flushDraft());

  it('jede gültige Änderung schreibt nach dem Flush einen lesbaren Draft', () => {
    useStore.getState().addModule('M01');
    flushDraft();
    const draft = readDraft();
    expect(draft).not.toBeNull();
    expect(draft!.project.modules).toHaveLength(6);
    expect(useStore.getState().dirty).toBe(true);
  });

  it('Speichern räumt den Draft auf (kein „Recovery“ eines gespeicherten Stands)', () => {
    useStore.getState().addModule('M01');
    flushDraft();
    expect(readDraft()).not.toBeNull();
    useStore.getState().save();
    expect(readDraft()).toBeNull();
  });

  it('ein Fehlschlag beim Draft-Schreiben darf die Bedienung nicht brechen', () => {
    storage.setQuotaError(true);
    expect(() => {
      useStore.getState().addModule('M01');
      flushDraft();
    }).not.toThrow();
    expect(useStore.getState().dirty).toBe(true);
  });
});

describe('Lebenszyklus-Grenzen (Verwerfen, History-Limit, Auswahl)', () => {
  beforeEach(reset);
  afterEach(() => flushDraft());

  it('History ist auf 60 Einträge begrenzt und läuft stabil', () => {
    for (let i = 0; i < 65; i += 1) {
      useStore.getState().setPar((p) => ({ ...p, name: `N${i}` }), { mergeKey: `test:${i}` });
    }
    const s = useStore.getState();
    expect(s.past).toHaveLength(60);
    expect(s.project.name).toBe('N64');

    for (let i = 0; i < 60; i += 1) useStore.getState().undo();
    // Die ältesten fünf Schritte sind verworfen — der Ausgangsname ist nicht
    // mehr erreichbar, aber der Zustand ist konsistent statt halb zurückgerollt.
    expect(useStore.getState().project.name).toBe('N4');
    expect(useStore.getState().past).toHaveLength(0);
    useStore.getState().undo();
    expect(useStore.getState().project.name).toBe('N4');

    for (let i = 0; i < 60; i += 1) useStore.getState().redo();
    expect(useStore.getState().project.name).toBe('N64');
  });

  it('Undo räumt eine Auswahl, die auf einem entfernten Modul steht', () => {
    const id = useStore.getState().addModule('M01');
    useStore.getState().select([id]);
    useStore.setState({ session: { ...useStore.getState().session, hovered: id } });
    expect(useStore.getState().session.selection).toEqual([id]);

    useStore.getState().undo();
    expect(useStore.getState().session.selection).toEqual([]);
    expect(useStore.getState().session.hovered).toBeNull();
  });

  it('gültiger Import bei ungespeicherter Arbeit fragt nach und übernimmt erst nach Bestätigung', () => {
    const file = toFile(buildTemplate('makeup'));
    useStore.getState().addModule('M01');
    const before = useStore.getState().project;

    const res = useStore.getState().importProject(file);
    expect(res).toEqual({ ok: false, blocked: true });
    expect(useStore.getState().project).toBe(before);
    expect(useStore.getState().pendingDiscard).toMatchObject({ kind: 'import' });

    useStore.getState().confirmPendingDiscard();
    expect(useStore.getState().project.id).toBe(file.project.id);
    expect(useStore.getState().pendingDiscard).toBeNull();
  });

  it('ein ungültiger Import öffnet keine Rückfrage, die dann nichts übernimmt', () => {
    const p = buildTemplate('makeup');
    const broken = {
      project: { ...p, modules: p.modules.map((m) => (m.typeId === 'M12' ? { ...m, params: { ...m.params, sections: 2.5 } } : m)) },
    };
    useStore.getState().addModule('M01');
    const res = useStore.getState().importProject(broken);
    expect(res.ok).toBe(false);
    expect(res.blocked).toBeUndefined();
    expect(res.message).toBeTruthy();
    expect(useStore.getState().pendingDiscard).toBeNull();
  });

  it('„Auf Speicherstand zurücksetzen“ fragt bei dirty nach und stellt erst mit force wieder her', () => {
    useStore.getState().save();
    expect(useStore.getState().saved).toBe(true);
    const savedId = useStore.getState().project.id;
    const savedModules = useStore.getState().project.modules.length;

    useStore.getState().addModule('M01');
    expect(useStore.getState().project.modules).toHaveLength(savedModules + 1);

    useStore.getState().resetToSaved();
    expect(useStore.getState().pendingDiscard).toEqual({ kind: 'reset' });
    expect(useStore.getState().project.modules).toHaveLength(savedModules + 1);

    useStore.getState().resetToSaved({ force: true });
    const s = useStore.getState();
    expect(s.project.id).toBe(savedId);
    expect(s.project.modules).toHaveLength(savedModules);
    expect(s.past).toHaveLength(0);
    expect(s.future).toHaveLength(0);
    expect(readDraft()).toBeNull();
    expect(s.saved).toBe(true);
    expect(s.dirty).toBe(false);
  });
});
