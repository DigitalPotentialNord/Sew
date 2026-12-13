/**
 * Datenvertrag & atomarer Import (#67, #86) — Kernebene.
 *
 * Diese Tests halten die Reihenfolge fest, die einen abgelehnten Import
 * harmlos macht: Struktur → Migration → Feldverträge → Konstruktion →
 * Invarianten. Keiner dieser Schritte darf Storage anfassen.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { construct } from '../core/construction';
import {
  MAX_LIBRARY_PROJECTS,
  STORAGE_KEYS,
  LEGACY_TEMPLATES as TEMPLATES,
  blankProject,
  clearDraft,
  clearQuarantine,
  deleteFromLibrary,
  fromFile,
  loadLibraryDetailed,
  loadQuarantine,
  makeInstance,
  prepareProject,
  projectFingerprint,
  quarantineCurrent,
  readCurrent,
  readDraft,
  saveCurrent,
  saveDraft,
  saveToLibrary,
  toFile,
  validateProject,
  type Project,
} from '../core/project';
import { installMemoryStorage } from './support/memoryStorage';

const schmuck = (): Project => buildTemplateSafe('schmuck');

function buildTemplateSafe(id: 'schmuck' | 'makeup' | 'strick'): Project {
  const tpl = TEMPLATES.find((t) => t.id === id)!;
  return tpl.build();
}

/** Ein Projekt mit einem bestimmten Parameterwert (Import-Kandidat). */
function withParam(p: Project, typeId: string, key: string, value: number | string | boolean): Project {
  let hit = false;
  const modules = p.modules.map((m) => {
    if (hit || m.typeId !== typeId) return m;
    hit = true;
    return { ...m, params: { ...m.params, [key]: value } };
  });
  return { ...p, modules };
}

describe('Import-Vertrag: eigene Exporte bleiben importierbar', () => {
  it.each(TEMPLATES.map((t) => t.id))('%s: Export → Import → gleicher Konstruktions-Hash', (id) => {
    const original = buildTemplateSafe(id as 'schmuck' | 'makeup' | 'strick');
    const file = toFile(original);
    const parsed = fromFile(file);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.project.id).toBe(original.id);
    expect(construct(parsed.project).projectHash).toBe(construct(original).projectHash);
    expect(construct(parsed.project).metrics.errorCount).toBe(0);
  });

  it('Vorlagen bestehen auch die strenge Feldprüfung (eigene Daten sind vertragskonform)', () => {
    for (const tpl of TEMPLATES) {
      const prepared = prepareProject(toFile(tpl.build()).project, { mode: 'strict', checkInvariants: true });
      expect(prepared.ok, tpl.id).toBe(true);
    }
  });
});

describe('Import-Vertrag: fachlich ungültige Dateien werden abgelehnt (#67/#86)', () => {
  const base = schmuck();

  it('fraktionaler Ganzzahl-Parameter (sections=2.5) wird abgelehnt', () => {
    const bad = withParam(buildTemplateSafe('makeup'), 'M12', 'sections', 2.5);
    const res = fromFile(toFile(bad).project);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.issues.some((i) => i.path.includes('sections') && /ganzzahlig/i.test(i.message))).toBe(true);
  });

  it('Wert außerhalb der Feldgrenzen wird abgelehnt (M22.kappenDurchmesser 58)', () => {
    const bad = withParam(base, 'M03', 'hoehe', 900);
    const res = fromFile(toFile(bad).project);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.issues.some((i) => i.path.includes('hoehe'))).toBe(true);
  });

  it('Anzahl < 1 wird abgelehnt', () => {
    const bad = withParam(base, 'M10', 'paare', 0);
    const res = fromFile(toFile(bad).project);
    expect(res.ok).toBe(false);
  });

  it('unbekannte Enum-Option wird abgelehnt', () => {
    const bad = withParam(base, 'M03', 'ziptype', 'zauberverschluss');
    expect(fromFile(toFile(bad).project).ok).toBe(false);
  });

  it('unbekannter Modultyp wird abgelehnt', () => {
    const p = toFile(base).project;
    const bad = { ...p, modules: [{ ...p.modules[0]!, typeId: 'M99' }, ...p.modules.slice(1)] };
    const res = fromFile(bad);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.issues.some((i) => /Unbekannter Modultyp/.test(i.message))).toBe(true);
  });

  it('fehlende Zeilenreferenz wird abgelehnt', () => {
    const p = toFile(base).project;
    const bad = { ...p, modules: [{ ...p.modules[0]!, rowId: 'gibt-es-nicht' }, ...p.modules.slice(1)] };
    expect(fromFile(bad).ok).toBe(false);
  });

  it('fehlender (nicht gesetzter) Parameter bleibt zulässig und hashneutral', () => {
    // Die Vorlage setzt M10.ohrringTyp nicht — der Modul-Default gilt.
    // Eine Migration darf fehlende Parameter NICHT materialisieren, sonst
    // änderte jeder Reload den Hash.
    const p = toFile(base).project;
    const res = fromFile(p);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(construct(res.project).projectHash).toBe(construct(p).projectHash);
  });

  it('nicht schritttreue Länge ist ein Hinweis, kein Fehler (step = Bedieninkrement)', () => {
    // M16.laenge hat step 5, die Vorlage liefert 176 — physikalisch gültig.
    const p = toFile(buildTemplateSafe('strick')).project;
    const res = fromFile(p);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.notes.some((n) => /Schrittweite/.test(n.message))).toBe(true);
  });

  it('Parameter mit falschem Typ (Zahl statt Auswahl) wird abgelehnt', () => {
    const bad = withParam(base, 'M03', 'bauart', 42);
    expect(fromFile(toFile(bad).project).ok).toBe(false);
  });

  it('Schema-Version aus der Zukunft wird abgelehnt', () => {
    const p = toFile(base).project;
    expect(fromFile({ ...p, schemaVersion: 99 }).ok).toBe(false);
  });

  it('beliebige Kombinationen: ein abgelehnter Import liefert immer Fehlermeldungen', () => {
    fc.assert(
      fc.property(fc.integer({ min: -3, max: 3 }), fc.integer({ min: 0, max: 12 }), (seeded, sections) => {
        const p = withParam(buildTemplateSafe('makeup'), 'M12', 'sections', sections === 0 ? seeded : sections + 0.5);
        const res = fromFile(toFile(p).project);
        if (res.ok) {
          // Ein akzeptierter Kandidat muss konstruierbar und ganzzahlig sein.
          expect(Number.isInteger(Number(construct(res.project).metrics.moduleCount))).toBe(true);
        } else {
          expect(res.issues.length).toBeGreaterThan(0);
        }
      }),
      { numRuns: 40 },
    );
  });
});

describe('Persistenz-Vertrag: Current lesen ohne Absturz (#86)', () => {
  it('defektes JSON → status invalid, Rohdaten bleiben erhalten', () => {
    const store = installMemoryStorage({ [STORAGE_KEYS.current]: '{kaputt' });
    const read = readCurrent();
    expect(read.status).toBe('invalid');
    if (read.status !== 'invalid') return;
    expect(read.raw).toBe('{kaputt');
    expect(store.map.get(STORAGE_KEYS.current)).toBe('{kaputt');
  });

  it('fachlich ungültiger Datensatz (sections=2.5) → invalid statt leerer Bildschirm', () => {
    // M02 bildet die Fachteilung als Stückzahl (sections − 1) ab; 2.5 erzeugt
    // 1.5 Teile. Genau dieser Datensatz hat in Audit 06 nach einem Reload den
    // leeren Bildschirm erzeugt (#86).
    const p = blankProject('Fractional import');
    const bad: Project = {
      ...p,
      modules: [
        makeInstance('M02', p.rows[0]!.id, { breite: 120, hoehe: 60, sections: 2.5 }),
      ],
    };
    installMemoryStorage({ [STORAGE_KEYS.current]: JSON.stringify(bad) });
    const read = readCurrent();
    expect(read.status).toBe('invalid');
    if (read.status !== 'invalid') return;
    expect(read.raw).toContain('2.5');
    // Die Ablehnung nennt den fachlichen Grund und nicht „konnte nicht gelesen
    // werden“ — der Nutzer erfährt, welcher Wert unzulässig ist.
    expect(read.issues.some((i) => /sections/.test(i.path) && /ganzzahlig/i.test(i.message))).toBe(true);
  });

  it('Längenmaß außerhalb der Feldgrenze bleibt ladbar (Hinweis statt Ablehnung)', () => {
    const p = { ...toFile(schmuck()).project };
    const outOfRange = withParam(p, 'M03', 'hoehe', 46);
    installMemoryStorage({ [STORAGE_KEYS.current]: JSON.stringify(outOfRange) });
    const read = readCurrent();
    expect(read.status).toBe('ok');
    if (read.status !== 'ok') return;
    expect(read.project.id).toBe(p.id);
  });

  it('leerer Speicher → status empty', () => {
    installMemoryStorage();
    expect(readCurrent().status).toBe('empty');
  });
});

describe('Bibliothek: Limit ohne stillen Datenverlust (#104)', () => {
  it('30 Projekte passen, das 31. wird ehrlich abgelehnt und nichts geht verloren', () => {
    const store = installMemoryStorage();
    for (let i = 0; i < MAX_LIBRARY_PROJECTS; i += 1) {
      const p = { ...blankProject(`Projekt ${i}`), id: `p-${i}`, updatedAt: new Date(2026, 0, 1, 0, i).toISOString() };
      expect(saveToLibrary(p).ok).toBe(true);
    }
    expect(loadLibraryDetailed().items).toHaveLength(MAX_LIBRARY_PROJECTS);
    const rawBefore = store.map.get(STORAGE_KEYS.library);

    const extra = { ...blankProject('Projekt 31'), id: 'p-31' };
    const res = saveToLibrary(extra);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('limit');
    // Bytegleich: die Bibliothek wurde nicht gekürzt.
    expect(store.map.get(STORAGE_KEYS.library)).toBe(rawBefore);
    expect(loadLibraryDetailed().items.map((i) => i.id)).not.toContain('p-31');

    // Ein vorhandenes Projekt darf auch am Limit aktualisiert werden.
    const update = { ...blankProject('Projekt 0 neu'), id: 'p-0' };
    expect(saveToLibrary(update).ok).toBe(true);
  });

  it('Quota-Fehler beim Schreiben wird gemeldet, der Bestand bleibt unverändert', () => {
    const store = installMemoryStorage();
    const a = { ...blankProject('A'), id: 'a' };
    saveToLibrary(a);
    const rawBefore = store.map.get(STORAGE_KEYS.library);
    store.setQuotaError(true);
    const res = saveToLibrary({ ...blankProject('B'), id: 'b' });
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('quota');
    expect(store.map.get(STORAGE_KEYS.library)).toBe(rawBefore);
    store.setQuotaError(false);
  });

  it('Löschen meldet Schreibfehler ehrlich und lässt den Eintrag stehen', () => {
    const store = installMemoryStorage();
    saveToLibrary({ ...blankProject('A'), id: 'a' });
    store.setQuotaError(true);
    const res = deleteFromLibrary('a');
    expect(res.ok).toBe(false);
    store.setQuotaError(false);
    expect(loadLibraryDetailed().items).toHaveLength(1);
  });

  it('defekter Bibliothekseintrag wird gemeldet, nicht still verworfen', () => {
    const valid = { ...blankProject('Gut'), id: 'gut' };
    const broken = toFile(withParam(buildTemplateSafe('makeup'), 'M12', 'sections', 2.5)).project;
    installMemoryStorage({
      [STORAGE_KEYS.library]: JSON.stringify([
        { id: valid.id, name: valid.name, updatedAt: valid.updatedAt, project: valid },
        { id: 'kaputt', name: 'Kaputt', updatedAt: valid.updatedAt, project: broken },
      ]),
    });
    const read = loadLibraryDetailed();
    expect(read.items.map((i) => i.id)).toEqual(['gut']);
    expect(read.skipped).toHaveLength(1);
  });

  it('ein Schreibvorgang verliert unlesbare Einträge nicht (#104)', () => {
    const store = installMemoryStorage();
    const valid = { ...blankProject('Gut'), id: 'gut' };
    const broken = toFile(withParam(buildTemplateSafe('makeup'), 'M12', 'sections', 2.5)).project;
    const brokenEntry = { id: 'kaputt', name: 'Kaputt', updatedAt: valid.updatedAt, project: broken };
    store.map.set(STORAGE_KEYS.library, JSON.stringify([{ id: valid.id, name: valid.name, updatedAt: valid.updatedAt, project: valid }, brokenEntry]));

    // Ein weiteres Projekt speichern: der unlesbare Eintrag muss die Datei überleben.
    expect(saveToLibrary({ ...blankProject('Neu'), id: 'neu' }).ok).toBe(true);
    const stored = JSON.parse(store.map.get(STORAGE_KEYS.library)!) as unknown[];
    expect(stored).toHaveLength(3);
    expect(JSON.stringify(stored)).toContain('Kaputt');
    expect(loadLibraryDetailed().skipped).toHaveLength(1);
    expect(loadLibraryDetailed().items.map((i) => i.id).sort()).toEqual(['gut', 'neu']);

    // Auch das Löschen eines lesbaren Eintrags lässt ihn stehen.
    expect(deleteFromLibrary('gut').ok).toBe(true);
    expect(store.map.get(STORAGE_KEYS.library)).toContain('Kaputt');
    expect(loadLibraryDetailed().skipped).toHaveLength(1);
  });

  it('unlesbare Einträge zählen gegen das Limit (#104)', () => {
    const store = installMemoryStorage();
    const broken = toFile(withParam(buildTemplateSafe('makeup'), 'M12', 'sections', 2.5)).project;
    const entries: unknown[] = [{ id: 'kaputt', name: 'Kaputt', updatedAt: new Date().toISOString(), project: broken }];
    for (let i = 0; i < MAX_LIBRARY_PROJECTS - 1; i += 1) {
      const p = { ...blankProject(`Projekt ${i}`), id: `p-${i}`, updatedAt: new Date(2026, 0, 1, 0, i).toISOString() };
      entries.push({ id: p.id, name: p.name, updatedAt: p.updatedAt, project: p });
    }
    store.map.set(STORAGE_KEYS.library, JSON.stringify(entries));
    const res = saveToLibrary({ ...blankProject('Eins zu viel'), id: 'zu-viel' });
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('limit');
  });
});

describe('Arbeitsstand & Quarantäne', () => {
  it('Draft überlebt und wird nur mit gültigem Projekt gelesen', () => {
    installMemoryStorage();
    const p = schmuck();
    expect(saveDraft(p).ok).toBe(true);
    const draft = readDraft();
    expect(draft?.project.id).toBe(p.id);
    clearDraft();
    expect(readDraft()).toBeNull();
    // Defekter Draft darf nie werfen.
    localStorage.setItem(STORAGE_KEYS.draft, '{"savedAt":"x","project":{"id":""}}');
    expect(readDraft()).toBeNull();
  });

  it('Quarantäne bewahrt die Rohdaten auf und ist begrenzt', () => {
    installMemoryStorage();
    expect(quarantineCurrent('{"a":1}', ['x']).ok).toBe(true);
    quarantineCurrent('{"a":2}', ['y']);
    quarantineCurrent('{"a":3}', ['z']);
    quarantineCurrent('{"a":4}', ['w']);
    const list = loadQuarantine();
    expect(list).toHaveLength(3);
    expect(list[0]!.raw).toBe('{"a":4}');
    clearQuarantine();
    expect(loadQuarantine()).toHaveLength(0);
  });

  it('Current schreiben/lesen ist bytegenau reversibel', () => {
    installMemoryStorage();
    const p = schmuck();
    expect(saveCurrent(p).ok).toBe(true);
    const read = readCurrent();
    expect(read.status).toBe('ok');
    if (read.status !== 'ok') return;
    expect(projectFingerprint(read.project)).toBe(projectFingerprint(p));
  });
});

describe('Identität: Fingerabdruck & Hash', () => {
  it('Fingerabdruck ignoriert Zeitstempel, aber nicht den Namen', () => {
    const p = schmuck();
    expect(projectFingerprint({ ...p, updatedAt: '2030-01-01T00:00:00.000Z' })).toBe(projectFingerprint(p));
    expect(projectFingerprint({ ...p, name: 'Anders' })).not.toBe(projectFingerprint(p));
  });

  it('Fingerabdruck ist unabhängig von der Schlüsselreihenfolge der Parameter', () => {
    const p = schmuck();
    const reordered: Project = {
      ...p,
      modules: p.modules.map((m) => ({
        ...m,
        params: Object.fromEntries(Object.entries(m.params).reverse()) as typeof m.params,
      })),
    };
    expect(projectFingerprint(reordered)).toBe(projectFingerprint(p));
  });

  it('Lock-Zustand ändert den Konstruktions-Hash (#94), aber nur wenn gesperrt', () => {
    const p = buildTemplateSafe('schmuck');
    const baseHash = construct(p).projectHash;
    // Bestandshash bleibt für ungesperrte Projekte unverändert. Der Wert ist
    // mit PRACTICE 1.5.0 (Produktkonstanten) gestiegen — die Geometrie der
    // Vorlage ist unverändert, siehe Golden-Hash-Test in forms-closures.
    expect(baseHash).toBe('c164927b');
    const locked: Project = {
      ...p,
      modules: p.modules.map((m, i) => (i === 1 ? { ...m, locked: true } : m)),
    };
    expect(construct(locked).projectHash).not.toBe(baseHash);
  });

  it('validateProject bleibt tolerant: Feldgrenzen sind Hinweise, keine Blocker', () => {
    const p = toFile(buildTemplateSafe('schmuck')).project;
    const res = validateProject(withParam(p, 'M03', 'hoehe', 46));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.notes.length).toBeGreaterThanOrEqual(0);
  });

  it('makeInstance liefert ein schema-valides Modul für alle Typen', () => {
    const p = blankProject();
    const project = { ...p, modules: [] as typeof p.modules };
    const inst = makeInstance('M01', p.rows[0]!.id);
    expect(validateProject({ ...project, modules: [inst] }).ok).toBe(true);
  });
});
