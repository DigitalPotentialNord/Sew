/**
 * Härtung der Mehrflächen-Konstruktion (Audit PR #149, Nachtrag).
 *
 * Die Tests hier sichern die Fehler ab, die im unabhängigen Audit gefunden
 * wurden — jeweils mit dem echten Weg (Store/Kern), nicht mit einer
 * Nachbildung:
 *
 * 1. Flächen gibt es nur bei Formen mit linearer Flächen-Kette (`book`,
 *    `roll-up`). Andere Formen dürfen keine Flächen bekommen, weil `widthMm`
 *    dort die halbe Fläche bedeutet (sonst verdoppelt sich das Etui still).
 * 2. Die Umstellung „formabgeleitet → flächenbasiert" ist verlustfrei: die
 *    Gesamtbreite (inkl. Bund) bleibt erhalten, Module bleiben an ihrem Platz.
 * 3. Fünf Flächen sind die Grenze — auf jedem Pfad (Store UND Kern).
 * 4. `batchMoveToSide` löst die Ziel-Fläche auf; eine alte `panelId` darf nicht
 *    stehen bleiben (sonst behauptet `side` etwas anderes als die Geometrie).
 * 5. INV-16 prüft die Breitengrenze der EIGENEN Fläche (bei Projekten mit Bund
 *    war die Grenze um `rightOrigin` zu weit rechts — echte Überläufe blieben
 *    unbemerkt).
 */
import { describe, expect, it } from 'vitest';
import { construct, type Construction, type Project, type Side } from '../core/construction';
import { checkConstructionInvariants } from '../core/invariants';
import { designView, normalizeBase, panelChannels, seedPanelsFor } from '../core/forms';
import { PANEL_LIMITS, addLinearPanelToBase, resizeLinearPanelInBase } from '../core/panels';
import { mm } from '../core/geometry';
import { moduleDef } from '../core/modules';
import { buildTemplate, toFile, fromFile, validateProject } from '../core/project';
import { useStore } from '../state/store';
import { t } from '../i18n/de';

type P = Project;

/** localStorage-Attrappe: der Store schreibt beim Speichern, hier nicht nötig. */
function freshLocalStorage(): void {
  const map = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
      clear: () => map.clear(),
      get length() {
        return map.size;
      },
      key: (i: number) => [...map.keys()][i] ?? null,
    },
  });
}

/** Setzt den Store auf ein Projekt und liefert die Toasts dieses Schritts. */
function seed(p: P): void {
  freshLocalStorage();
  const initial = useStore.getState();
  useStore.setState({ project: p, past: [], future: [], toasts: [], session: { ...initial.session, selection: [] } });
}

const toastTexts = (): string[] => useStore.getState().toasts.map((x) => x.message);
const interior = (p: P) => p.modules.filter((m) => !moduleDef(m.typeId).exterior);
const channelOf = (p: P, id: string): string | undefined =>
  panelChannels(normalizeBase(p.base))?.find((ch) => ch.id === p.modules.find((m) => m.id === id)?.panelId)?.id;

/** Fasst die Konstruktion eines Projekts als prüfbare Momentaufnahme zusammen. */
const snapshot = (p: P) => {
  const c = construct(p);
  return {
    width: p.base.widthMm,
    height: p.base.heightMm,
    panels: (p.base.panels ?? []).map((x) => [x.id, x.widthMm, x.heightMm] as const),
    fold: c.panelLayout.foldLines.map((f) => [f.xMm, f.heightMm] as const),
    modules: c.modules
      .filter((m) => !m.exterior)
      .map((m) => [m.panelId ?? null, m.rect.x, m.rect.y, m.rect.w, m.rect.h] as const),
    errors: c.metrics.errorCount,
    hash: c.projectHash,
  };
};

// ─── 1. Flächen nur bei Formen mit Flächen-Kette ────────────────────────────

describe('Flächen-Konstruktion ist an die Grundform gebunden', () => {
  it('andere Formen bekommen keine Flächen — Breite und Konstruktion bleiben unverändert', () => {
    for (const template of ['craft-case', 'accordion', 'toiletry-hang'] as const) {
      const before = buildTemplate(template);
      const beforeDesign = designView(normalizeBase(before.base));
      seed(before);
      useStore.getState().addPanel('right');
      const after = useStore.getState().project;
      expect(after.base.panels, template).toBeUndefined();
      expect(after.base.widthMm, template).toBe(before.base.widthMm);
      expect(toastTexts(), template).toContain(t('toast.panelsUnsupported'));
      // Geometrie unverändert: keine stille Verdopplung der Grundfläche.
      expect(designView(normalizeBase(after.base)).bookW, template).toBe(beforeDesign.bookW);
      expect(panelChannels(normalizeBase(after.base)), template).toBeNull();
    }
  });

  it('validateProject lehnt eine Flächenliste an einer Form ohne Flächen-Kette ab', () => {
    const p = buildTemplate('craft-case');
    const broken = { ...p, base: addLinearPanelToBase(p.base, 'right') };
    const result = validateProject(JSON.parse(JSON.stringify(broken)));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.some((i) => i.path === 'base.panels')).toBe(true);
  });

  it('alte Bestände mit Flächen an einer anderen Form bleiben ladbar (Migration)', () => {
    // So konnte ein Stand vor dem Fix aussehen: „Fläche hinzufügen" war für
    // jede Form erreichbar, `widthMm` wurde dadurch doppelt gedeutet.
    const p = buildTemplate('craft-case');
    const legacy = {
      ...p,
      base: {
        ...p.base,
        panels: [{ id: 'panel-1', name: 'Fläche 1', widthMm: 260, heightMm: 200 }],
        constructionMode: 'roll' as const,
      },
      modules: p.modules.map((m, i) => (i === 0 ? { ...m, panelId: 'panel-1' } : m)),
    };
    const loaded = fromFile(toFile(legacy as P));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.project.base.panels).toBeUndefined();
    expect(loaded.project.base.widthMm).toBe(p.base.widthMm);
    expect(loaded.project.base.spineWidthMm).toBe(p.base.spineWidthMm);
    expect(loaded.project.modules.some((m) => m.panelId !== undefined)).toBe(false);
    // Und die Konstruktion ist danach fehlerfrei die Formgeometrie.
    expect(construct(loaded.project).metrics.errorCount).toBe(0);
  });

  it('Buch- und Roll-Etui mit Flächen bleiben gültig', () => {
    for (const template of ['buch-cover', 'strick-falt-etui', 'zahnpflege-rolle'] as const) {
      const p = buildTemplate(template);
      const result = validateProject(JSON.parse(JSON.stringify(p)));
      expect(result.ok, template).toBe(true);
    }
  });
});

// ─── 2. Verlustfreie Umstellung auf Flächen ────────────────────────────────

describe('Umstellung formabgeleitet → flächenbasiert ist verlustfrei', () => {
  it('seedPanelsFor bildet die bisherige Geometrie 1:1 ab', () => {
    const book = { form: 'book' as const, widthMm: 240, heightMm: 200, spineWidthMm: 32, cornerRadiusMm: 8, hasLining: true };
    // Ein 32-mm-Bund ist KEINE zulässige Fläche (Minimum 80 mm): die beiden
    // Flächen bleiben, der Bund wird ehrlich gemeldet (`droppedSpineMm`).
    const withSpine = seedPanelsFor(book);
    expect(withSpine?.panels.map((x) => x.widthMm)).toEqual([240, 240]);
    expect(withSpine?.droppedSpineMm).toBe(32);
    expect(withSpine?.lossless).toBe(true);
    // Ein breiter Bund (≥ 80 mm) wird als eigene Fläche abgebildet — verlustfrei.
    const wideSpine = seedPanelsFor({ ...book, spineWidthMm: 80 });
    expect(wideSpine?.panels.map((x) => x.widthMm)).toEqual([240, 80, 240]);
    expect(wideSpine?.droppedSpineMm).toBe(0);
    const withoutSpine = seedPanelsFor({ ...book, spineWidthMm: 0 });
    expect(withoutSpine?.panels.map((x) => x.widthMm)).toEqual([240, 240]);
    // Roll-Etui: `widthMm` ist die volle Matte.
    const roll = seedPanelsFor({ form: 'roll-up', widthMm: 260, heightMm: 220, spineWidthMm: 0, cornerRadiusMm: 10, hasLining: true });
    expect(roll?.panels.map((x) => x.widthMm)).toEqual([260]);
    // Formen ohne Flächen-Kette: kein Vorschlag.
    expect(seedPanelsFor({ form: 'craft-case', widthMm: 260, heightMm: 200, spineWidthMm: 0, cornerRadiusMm: 8, hasLining: true })).toBeNull();
  });

  it('„Fläche hinzufügen" auf einem Buch ohne Flächen erhält Bund und Modulpositionen', () => {
    // Schmuck-Organizer: Buchform, 240 mm Fläche, 32 mm Bund → offen 512 mm.
    const before = buildTemplate('schmuck');
    expect(before.base.panels).toBeUndefined();
    const beforeDesign = designView(normalizeBase(before.base));
    expect(beforeDesign.bookW).toBe(2 * 240 + 32);
    const beforeModules = construct(before)
      .modules.filter((m) => !m.exterior)
      .map((m) => [m.instanceId, m.rect.x, m.rect.y] as const);

    seed(before);
    useStore.getState().addPanel('right');

    const after = useStore.getState().project;
    const panels = after.base.panels ?? [];
    // Zwei Flächen (der 32-mm-Bund ist zu schmal für eine eigene Fläche) plus
    // die neu angebauten.
    expect(panels.map((p) => p.widthMm)).toEqual([240, 240, 240]);
    expect(after.base.widthMm).toBe(3 * 240);
    // Der Bund bleibt als Kapazitätswert erhalten (V-G-16) — nichts still weg.
    expect(after.base.spineWidthMm).toBe(32);
    expect(toastTexts()).toContain(t('toast.panelSpineDropped', { mm: 32 }));
    expect(after.base.heightMm).toBe(200); // Höhe bleibt die Flächenhöhe
    // Die Module der ersten Fläche bleiben an ihrem Platz; die der zweiten
    // Fläche rücken um genau den entfallenen Bund nach links (kein Sprung auf
    // eine andere Fläche, keine Neuverteilung).
    const afterModules = construct(after)
      .modules.filter((m) => !m.exterior)
      .map((m) => [m.instanceId, m.rect.x, m.rect.y] as const);
    expect(afterModules).toHaveLength(beforeModules.length);
    for (let i = 0; i < beforeModules.length; i++) {
      const [id, x, y] = beforeModules[i]!;
      const [, ax, ay] = afterModules[i]!;
      expect(afterModules[i]![0], 'Modulreihenfolge').toBe(id);
      expect(ay).toBe(y);
      expect([x, x - 32]).toContain(ax);
    }
    expect(construct(after).metrics.errorCount).toBe(0);
  });

  it('nicht verlustfreie Umstellung (Fläche > 450 mm) wird ehrlich abgelehnt', () => {
    const wide: P = {
      ...buildTemplate('schmuck'),
      base: { ...buildTemplate('schmuck').base, widthMm: 560, spineWidthMm: 0 },
    };
    expect(designView(normalizeBase(wide.base)).bookW).toBe(1120);
    seed(wide);
    useStore.getState().addPanel('right');
    const after = useStore.getState().project;
    expect(after.base.panels).toBeUndefined();
    expect(after.base.widthMm).toBe(560);
    expect(toastTexts()).toContain(t('toast.panelsTooLarge'));
  });
});

// ─── 3. Grenze von fünf Flächen ────────────────────────────────────────────

describe('Fünf Flächen sind die Obergrenze', () => {
  it('der Kern fügt oberhalb von fünf Flächen nichts mehr hinzu', () => {
    let base = buildTemplate('buch-cover').base;
    for (let i = 0; i < 10; i++) base = addLinearPanelToBase(base, 'right');
    expect(base.panels).toHaveLength(PANEL_LIMITS.maxPanels);
  });

  it('der Store lehnt die sechste Fläche ab und lässt das Projekt unverändert', () => {
    let base = buildTemplate('buch-cover').base;
    for (let i = 0; i < 2; i++) base = addLinearPanelToBase(base, 'right');
    const five: P = { ...buildTemplate('buch-cover'), base };
    expect(five.base.panels).toHaveLength(5);
    const before = snapshot(five);
    seed(five);
    useStore.getState().addPanel('right');
    useStore.getState().addPanel('left');
    expect(useStore.getState().project.base.panels).toHaveLength(5);
    expect(snapshot(useStore.getState().project)).toEqual(before);
    expect(toastTexts()).toContain(t('toast.panelsLimit'));
  });

  it('jede Flächen-Operation hält widthMm = Σ Flächen und heightMm = max. Fläche', () => {
    const p0 = buildTemplate('buch-cover');
    let base = p0.base;
    const check = (label: string): void => {
      const panels = base.panels ?? [];
      expect(base.widthMm, label).toBe(panels.reduce((a, x) => a + x.widthMm, 0));
      expect(base.heightMm, label).toBe(Math.max(...panels.map((x) => x.heightMm)));
    };
    check('Start');
    base = addLinearPanelToBase(base, 'left');
    check('links anbauen');
    base = addLinearPanelToBase(base, 'right');
    check('rechts anbauen');
    base = resizeLinearPanelInBase(base, base.panels![2]!.id, 200, 180);
    check('Fläche ändern');
    const p: P = { ...p0, base };
    seed(p);
    // Über den Store entfernen (mittlere, unbelegte Fläche).
    const middle = panelChannels(normalizeBase(base))![1]!;
    expect(p.modules.some((m) => m.panelId === middle.id), 'Mittelfläche muss frei sein').toBe(false);
    useStore.getState().removePanel(middle.id);
    base = useStore.getState().project.base;
    check('mittlere Fläche entfernen');
    expect(base.constructionMode).toBe('fold');
  });
});

// ─── 4. batchMoveToSide löst die Ziel-Fläche auf ───────────────────────────

describe('Batch-Seitenwechsel bleibt flächenkonsistent', () => {
  const withModuleOnLastPanel = (): { project: P; id: string; target: string } => {
    const p0 = buildTemplate('buch-cover');
    const channels = panelChannels(normalizeBase(p0.base))!;
    const last = channels[channels.length - 1]!;
    const m = interior(p0)[0]!;
    const project: P = {
      ...p0,
      modules: p0.modules.map((x) => (x.id === m.id ? { ...x, side: 'right', panelId: last.id } : x)),
    };
    return { project, id: m.id, target: channels[0]!.id };
  };

  it('verschiebt ein Modul von der letzten auf die erste Fläche und räumt die panelId ab', () => {
    const { project, id, target } = withModuleOnLastPanel();
    seed(project);
    useStore.getState().batchMoveToSide([id], 'left');
    const after = useStore.getState().project;
    const inst = after.modules.find((m) => m.id === id)!;
    expect(inst.side).toBe('left');
    expect(inst.panelId).toBe(target);
    // Und geometrisch sitzt das Modul wirklich auf der ersten Fläche.
    const placed = construct(after).modules.find((m) => m.instanceId === id)!;
    const firstChannel = panelChannels(normalizeBase(after.base))![0]!;
    expect(placed.panelId).toBe(target);
    expect(placed.rect.x).toBeGreaterThanOrEqual(firstChannel.xMm);
    expect(placed.rect.x + placed.rect.w).toBeLessThanOrEqual(firstChannel.xMm + firstChannel.widthMm);
    expect(construct(after).metrics.errorCount).toBe(0);
    expect(channelOf(after, id)).toBe(target);
  });

  it('ein Modul, das schon auf der Zielfläche liegt, wird nicht angefasst', () => {
    const { project, id } = withModuleOnLastPanel();
    seed(project);
    const before = snapshot(project);
    useStore.getState().batchMoveToSide([id], 'right');
    expect(snapshot(useStore.getState().project)).toEqual(before);
  });

  it('ohne Flächen bleibt der bisherige Seitenwechsel erhalten', () => {
    const p = buildTemplate('makeup');
    const left = interior(p).find((m) => m.side === 'left')!;
    seed(p);
    useStore.getState().batchMoveToSide([left.id], 'right');
    const inst = useStore.getState().project.modules.find((m) => m.id === left.id)!;
    expect(inst.side).toBe('right');
    expect(inst.panelId).toBeUndefined();
  });
});

// ─── 5. INV-16 prüft die Breite der eigenen Fläche ─────────────────────────

describe('Invariante INV-16 kennt die Flächenbreite', () => {
  /** Überlauf ohne begleitendes Error-Finding: künstlich verschobenes Rechteck. */
  const shifted = (p: P, overflowMm: number): { p: P; c: Construction; id: string } => {
    const c = construct(p);
    const target = c.modules.find((m) => !m.exterior && m.side === 'right')!;
    const withRect: Construction = {
      ...c,
      // Kein Finding darf den Überlauf „abdecken" — deshalb findings leeren.
      findings: [],
      modules: c.modules.map((m) =>
        m.instanceId === target.instanceId
          ? { ...m, rect: { ...m.rect, x: mm(m.rect.x + overflowMm) } }
          : m,
      ),
    };
    return { p, c: withRect, id: target.instanceId };
  };

  it('meldet den Überlauf der rechten Fläche bei einem Buch mit Bund', () => {
    const p = buildTemplate('makeup');
    const { c } = shifted(p, 280);
    const violations = checkConstructionInvariants(p, c);
    expect(violations.map((v) => v.code)).toContain('INV-16');
  });

  it('meldet keinen Überlauf, solange das Modul in seiner Fläche bleibt', () => {
    const p = buildTemplate('makeup');
    const { c } = shifted(p, 0);
    expect(checkConstructionInvariants(p, c).map((v) => v.code)).not.toContain('INV-16');
  });

  it('gilt flächenrelativ auch bei vier Flächen mit eigenem Maß', () => {
    const p0 = buildTemplate('buch-cover');
    const base = addLinearPanelToBase(addLinearPanelToBase(p0.base, 'right'), 'right');
    const p: P = { ...p0, base };
    const c = construct(p);
    const last = c.modules.filter((m) => !m.exterior).sort((a, b) => b.rect.x - a.rect.x)[0]!;
    const moved: Construction = {
      ...c,
      findings: [],
      modules: c.modules.map((m) =>
        m.instanceId === last.instanceId ? { ...m, rect: { ...m.rect, x: mm(m.rect.x + 60) } } : m,
      ),
    };
    expect(checkConstructionInvariants(p, moved).map((v) => v.code)).toContain('INV-16');
  });
});

// ─── 6. Serialisierung bleibt vollständig ──────────────────────────────────

describe('Fünf Flächen überleben Speichern und Laden', () => {
  it('Flächen, Zuordnungen und Modulpositionen sind nach dem Roundtrip identisch', () => {
    const p0 = buildTemplate('buch-cover');
    const base = resizeLinearPanelInBase(
      addLinearPanelToBase(addLinearPanelToBase(p0.base, 'right'), 'right'),
      'panel-2',
      160,
      220,
    );
    const channels = panelChannels(normalizeBase(base))!;
    const modules = p0.modules.map((m, i) =>
      moduleDef(m.typeId).exterior
        ? m
        : { ...m, side: (i === 0 ? 'left' : 'right') as Side, panelId: channels[i === 0 ? 1 : 4]!.id },
    );
    const p: P = { ...p0, base, modules };
    const before = snapshot(p);
    const file = fromFile(toFile(p));
    expect(file.ok).toBe(true);
    if (!file.ok) return;
    expect(file.project.base.panels?.map((x) => x.id)).toEqual(p.base.panels?.map((x) => x.id));
    expect(snapshot(file.project)).toEqual(before);
  });
});

// ─── 7. Geschlossene Form bleibt ehrlich ───────────────────────────────────

describe('Geschlossene Maße bei Flächen-Konstruktionen', () => {
  it('eine einzelne Fläche ergibt exakt das Formmodell (kein Sonderfall)', () => {
    const base = {
      form: 'roll-up' as const,
      widthMm: 220,
      heightMm: 240,
      spineWidthMm: 0,
      cornerRadiusMm: 10,
      hasLining: true,
    };
    const withPanel = { ...base, panels: [{ id: 'panel-1', name: 'Fläche 1', widthMm: 220, heightMm: 240 }] };
    const formModel = designView(normalizeBase(base));
    const panelModel = designView(normalizeBase(withPanel));
    for (const key of ['faceW', 'faceH', 'bookW', 'bookH', 'closedW', 'closedH', 'closedD', 'bulkAgainst'] as const) {
      expect(panelModel[key], key).toEqual(formModel[key]);
    }
  });

  it('ein Buch mit Flächen zeigt den Bund als Tiefe — keinen Roll-Durchmesser', () => {
    const p = buildTemplate('buch-cover');
    const d = designView(normalizeBase(p.base));
    // Referenzfläche × Höhe × Bund; der Roll-Durchmesser über die aufgeklappte
    // Breite wäre ~67 mm und damit fachlich falsch.
    expect([d.closedW, d.closedH, d.closedD]).toEqual([160, 220, p.base.spineWidthMm]);
    expect(d.closedD).toBeLessThan(60);
  });

  it('ein Roll-Etui mit einer Fläche bleibt eine Rolle', () => {
    const p = buildTemplate('zahnpflege-rolle');
    const d = designView(normalizeBase(p.base));
    expect(d.closedW).toBe(240); // Mattenhöhe = Rollenlänge
    expect(d.closedH).toBeGreaterThan(30); // Rollendurchmesser
    expect(d.closedD).toBe(d.closedH);
  });
});
