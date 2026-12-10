/**
 * Phase-1-Härtung, Punkt 1 + 2 + 4: kontrollierte Konstruktion mit drei bis
 * fünf unabhängig konfigurierbaren Flächen.
 *
 * - Jede Modul-Operation arbeitet strikt `panelId`-basiert (side genügt bei
 *   >2 Flächen nicht): erstes/mittleres/letztes Modul, 1→2, 2→3, 1→4,
 *   Reihenfolge ändern, mittlere Fläche entfernen, Originalreihenfolge
 *   wiederherstellen, Save/Restore der Konstruktion.
 * - Einzelflächen individuell konfigurierbar (zulässig) mit abgeleiteten
 *   Gesamtmaßen; unzulässige Änderungen geklemmt; setBaseDim global No-Op.
 * - Geometrie-Integrität: lineare Anordnung, gemeinsame Kanten, Falzkanten,
 *   Außenkontur, Schnittteil- und Serialisierungspfade ohne 1–2-Flächen-
 *   Sonderbehandlung.
 */
import { describe, expect, it } from 'vitest';
import { normalizeBase, panelChannels } from '../core/forms';
import { construct, type PlacedModule } from '../core/construction';
import { moduleDef } from '../core/modules';
import { addLinearPanelToBase, PANEL_LIMITS, resizeLinearPanelInBase } from '../core/panels';
import { insertModuleAt, relocateModule } from '../core/placement';
import { buildTemplate, fromFile, materializePanelAssignments, toFile } from '../core/project';
import { applyFix } from '../core/fixes';
import { useStore } from '../state/store';
import { t } from '../i18n/de';

// ─── Hilfen ──────────────────────────────────────────────────────────────────

type P = ReturnType<typeof buildTemplate>;

const channelsOf = (p: P) => {
  const cs = panelChannels(normalizeBase(p.base));
  expect(cs, 'Projekt muss Flächen haben').toBeTruthy();
  return cs!;
};

const sideFor = (cs: readonly { id: string }[], panelId: string): 'left' | 'right' =>
  panelId === cs[cs.length - 1]!.id ? 'right' : 'left';

/** Weltgrenzen der Fläche (lineare Anordnung, kumulative Präfixsummen). */
const boundsOf = (cs: readonly { id: string; widthMm: number }[], panelId: string) => {
  const idx = cs.findIndex((c) => c.id === panelId);
  expect(idx).toBeGreaterThanOrEqual(0);
  const x0 = cs.slice(0, idx).reduce((s, c) => s + c.widthMm, 0);
  return { x0, x1: x0 + cs[idx]!.widthMm };
};

const interior = (p: P) => p.modules.filter((m) => !moduleDef(m.typeId).exterior);

const placedOf = (p: P, id: string): PlacedModule => {
  const pm = construct(p).modules.find((m) => m.instanceId === id);
  expect(pm, `Modul ${id} muss platziert sein`).toBeTruthy();
  return pm!;
};

const expectInChannel = (p: P, id: string, panelId: string): void => {
  const m = p.modules.find((x) => x.id === id)!;
  expect(m.panelId, `Modul ${id} muss auf Fläche ${panelId} liegen`).toBe(panelId);
  const pm = placedOf(p, id);
  const b = boundsOf(channelsOf(p), panelId);
  expect(pm.rect.x, `${id} beginnt innerhalb der Fläche`).toBeGreaterThanOrEqual(b.x0);
  expect(pm.rect.x + pm.rect.w, `${id} endet innerhalb der Fläche`).toBeLessThanOrEqual(b.x1);
  const bad = construct(p).findings.filter(
    (f) =>
      f.subject.kind === 'module' &&
      (f.subject as { id: string }).id === id &&
      (f.ruleId === 'V-G-21' || f.ruleId === 'V-G-22'),
  );
  expect(bad, `${id} darf keine Überlappungs-/Randfehler haben`).toHaveLength(0);
};

/** Reihenfolge einer Fläche (zeilengepackt, nach x sortiert). */
const orderOf = (p: P, panelId: string): string[] =>
  construct(p)
    .modules.filter((m) => !m.exterior && !m.freePositioned && m.panelId === panelId)
    .sort((a, b) => a.rect.x - b.rect.x || a.rect.y - b.rect.y)
    .map((m) => m.instanceId);

const mat3 = (): P => materializePanelAssignments(buildTemplate('buch-cover'));

/** Save/Restore mit strikter Validierung — bei Fehler bricht der Test hier. */
const roundtrip = (p: P): P => {
  const r = fromFile(toFile(p));
  expect(r.ok, 'Save/Restore muss strikt valid sein').toBe(true);
  if (!r.ok) throw new Error('unreachable');
  return r.project;
};

// ─── Punkt 1: panelId-basierte Operationen bei 3/4/5 Flächen ────────────────

describe('3 Flächen: Modul-Operationen strikt panelId-basiert', () => {
  it('verschiebt ein Modul 1→2→3 und zurück mit korrekter Zuordnung und Geometrie', () => {
    let p = mat3();
    const cs = channelsOf(p);
    expect(cs.map((c) => c.widthMm)).toEqual([160, 80, 160]);
    // Das Modul ist 120 mm breit — die Mittelfläche wird individuell auf
    // 160 mm konfiguriert (Punkt 2), erst dann ist der Wechsel zulässig.
    p = { ...p, base: resizeLinearPanelInBase(p.base, 'panel-2', 160, 220) };
    const cs2 = channelsOf(p);
    const m = interior(p)[0]!;
    const src = p.modules.find((x) => x.id === m.id)!.panelId!;
    const homeX = placedOf(p, m.id).rect.x;

    // 1 → 2 (mittlere Fläche)
    const toMiddle = { side: sideFor(cs2, cs2[1]!.id), rowId: m.rowId, index: 0, panelId: cs2[1]!.id };
    p = relocateModule(p, m.id, toMiddle);
    expectInChannel(p, m.id, cs2[1]!.id);
    // Leere Mittelfläche beginnt bei 160 mm + Nahtrand 10 mm.
    expect(placedOf(p, m.id).rect.x).toBe(160 + 10);

    // 2 → 3 (letzte Fläche, x0 = 160 + 160)
    const toLast = { side: sideFor(cs2, cs2[2]!.id), rowId: m.rowId, index: 0, panelId: cs2[2]!.id };
    p = relocateModule(p, m.id, toLast);
    expectInChannel(p, m.id, cs2[2]!.id);
    expect(placedOf(p, m.id).rect.x).toBe(320 + 10);

    // zurück auf die Ausgangsfläche, Originalposition wiederherstellen
    const homeIdx = orderOf(mat3(), src).indexOf(m.id);
    p = relocateModule(p, m.id, { side: sideFor(cs2, src), rowId: m.rowId, index: homeIdx, panelId: src });
    expectInChannel(p, m.id, src);
    expect(placedOf(p, m.id).rect.x).toBe(homeX);
  });

  it('ändert die Reihenfolge nur innerhalb der Ziel-Fläche und stellt sie wieder her', () => {
    let p = mat3();
    const cs = channelsOf(p);
    const mods = interior(p);
    expect(mods.length).toBeGreaterThanOrEqual(2);
    // Zwei Module kontrolliert auf die (leere) Mittelfläche bringen.
    const [a, b] = [mods[0]!, mods[1]!]!;
    p = relocateModule(p, a.id, { side: sideFor(cs, cs[1]!.id), rowId: a.rowId, index: 0, panelId: cs[1]!.id });
    p = relocateModule(p, b.id, { side: sideFor(cs, cs[1]!.id), rowId: b.rowId, index: 1, panelId: cs[1]!.id });
    const before = orderOf(p, cs[1]!.id);
    expect(before).toEqual([a.id, b.id]);
    const othersBefore = ([cs[0]!.id, cs[2]!.id] as const).map((id) => ({
      id,
      order: orderOf(p, id),
      rects: construct(p)
        .modules.filter((m) => m.panelId === id)
        .map((m) => [m.instanceId, m.rect.x] as const),
    }));

    // Reihenfolge tauschen (a an Position 1)
    p = relocateModule(p, a.id, { side: sideFor(cs, cs[1]!.id), rowId: a.rowId, index: 1, panelId: cs[1]!.id });
    expect(orderOf(p, cs[1]!.id)).toEqual([b.id, a.id]);
    // Nachbarflächen unberührt (Reihenfolge UND Positionen)
    for (const o of othersBefore) {
      expect(orderOf(p, o.id)).toEqual(o.order);
      expect(
        construct(p)
          .modules.filter((m) => m.panelId === o.id)
          .map((m) => [m.instanceId, m.rect.x] as const),
      ).toEqual(o.rects);
    }

    // Originalreihenfolge wiederherstellen
    p = relocateModule(p, a.id, { side: sideFor(cs, cs[1]!.id), rowId: a.rowId, index: 0, panelId: cs[1]!.id });
    expect(orderOf(p, cs[1]!.id)).toEqual(before);
  });

  it('entfernt die mittlere Fläche nicht, solange Module darauf liegen (Store)', () => {
    const p = mat3();
    const cs = channelsOf(p);
    const m = interior(p)[0]!;
    const withMod = relocateModule(p, m.id, {
      side: sideFor(cs, cs[1]!.id),
      rowId: m.rowId,
      index: 0,
      panelId: cs[1]!.id,
    });
    freshLocalStorage();
    useStore.setState({ project: withMod, past: [], future: [], toasts: [] });
    useStore.getState().removePanel(cs[1]!.id);
    expect(useStore.getState().project.base.panels).toHaveLength(3);
    expect(useStore.getState().toasts.at(-1)?.message).toBe(t('toast.panelContainsModules'));

    // Kontrollierter Flow: Modul explizit wegzuchen → dann ist die Fläche leer.
    const off = relocateModule(withMod, m.id, {
      side: sideFor(cs, cs[0]!.id),
      rowId: m.rowId,
      index: 0,
      panelId: cs[0]!.id,
    });
    useStore.setState({ project: off, past: [], future: [], toasts: [] });
    useStore.getState().removePanel(cs[1]!.id);
    const after = useStore.getState().project;
    expect(after.base.panels).toHaveLength(2);
    expect(after.base.widthMm).toBe(160 + 160);
    expect(after.modules).toEqual(off.modules);
  });

  it('Save/Restore bewahrt Zuordnungen, Reihenfolge und Geometrie der ganzen Konstruktion', () => {
    let p = mat3();
    const cs = channelsOf(p);
    const m = interior(p)[0]!;
    p = relocateModule(p, m.id, { side: sideFor(cs, cs[1]!.id), rowId: m.rowId, index: 0, panelId: cs[1]!.id });
    const mods = interior(p).filter((x) => x.id !== m.id);
    if (mods[1]) {
      p = relocateModule(p, mods[1]!.id, {
        side: sideFor(cs, cs[2]!.id),
        rowId: mods[1]!.rowId,
        index: 1,
        panelId: cs[2]!.id,
      });
    }
    const snapshot = (proj: P) =>
      construct(proj).modules
        .filter((x) => !x.exterior)
        .map((x) => [x.instanceId, x.panelId ?? null, x.rect.x, x.rect.y, x.rect.w] as const);

    const before = snapshot(p);
    const back = roundtrip(p);
    expect(back.base.panels?.map((x) => x.id)).toEqual(p.base.panels?.map((x) => x.id));
    expect(back.modules.map((x) => [x.id, x.panelId ?? null, x.rowId, x.side])).toEqual(
      p.modules.map((x) => [x.id, x.panelId ?? null, x.rowId, x.side]),
    );
    expect(snapshot(back)).toEqual(before);
  });
});

describe('4 und 5 Flächen: erstes/mittleres/letztes Modul, 1→4, Integrität', () => {
  const addRight = (p: P, times = 1): P => {
    let base = p.base;
    for (let i = 0; i < times; i++) base = addLinearPanelToBase(base, 'right');
    return { ...p, base };
  };

  it('1→4: Modul von der ersten auf die vierte Fläche (und Geometrie stimmt)', () => {
    let p = addRight(mat3());
    const cs = channelsOf(p);
    expect(cs).toHaveLength(4);
    expect(p.base.widthMm).toBe(160 + 80 + 160 + 160);
    const m = interior(p)[0]!;
    const src = p.modules.find((x) => x.id === m.id)!.panelId!;

    p = relocateModule(p, m.id, { side: 'right', rowId: m.rowId, index: 0, panelId: cs[3]!.id });
    expectInChannel(p, m.id, cs[3]!.id);
    expect(placedOf(p, m.id).rect.x).toBe(400 + 10);

    // Zurück auf die erste Fläche
    p = relocateModule(p, m.id, { side: 'left', rowId: m.rowId, index: 0, panelId: cs[0]!.id });
    expectInChannel(p, m.id, src);
  });

  it('5 Flächen: Modul auf die Mittelfläche, lineare Kanten und Falzkanten intakt', () => {
    let p = addRight(mat3(), 2);
    const cs = channelsOf(p);
    expect(cs).toHaveLength(5);
    expect(p.base.widthMm).toBe(160 + 80 + 160 + 160 + 160);
    const m = interior(p)[0]!;
    p = relocateModule(p, m.id, { side: sideFor(cs, cs[2]!.id), rowId: m.rowId, index: 0, panelId: cs[2]!.id });
    expectInChannel(p, m.id, cs[2]!.id);
    expect(placedOf(p, m.id).rect.x).toBe(240 + 10);

    const c = construct(p);
    // Lineare Anordnung: kumulative Präfixsummen, gemeinsame Kanten.
    let cursor = 0;
    for (const pan of c.panelLayout.panels) {
      expect(pan.rect.x).toBe(cursor);
      cursor += pan.widthMm;
    }
    expect(cursor).toBe(p.base.widthMm);
    // Falzkanten: n−1 an den Flächengrenzen.
    expect(c.panelLayout.foldLines.map((f) => f.xMm)).toEqual([160, 240, 400, 560]);
    expect(c.panelLayout.foldLines.every((f) => f.heightMm > 0)).toBe(true);
    // Außenkontur/Schnittteil: Hauptteil trägt die volle Linearkette.
    const outer = c.pieces.find((x) => x.id === 'panel-aussen');
    expect(outer, 'Außenteil muss existieren').toBeTruthy();
    expect(outer!.netRect.w).toBe(p.base.widthMm);

    // Serialisierung der 5-Flächen-Konstruktion
    const back = roundtrip(p);
    expect(back.base.panels).toHaveLength(5);
    expect(construct(back).panelLayout.foldLines.map((f) => f.xMm)).toEqual([160, 240, 400, 560]);
    expect(construct(back).modules.find((x) => x.instanceId === m.id)!.panelId).toBe(cs[2]!.id);
  });

  it('insertModuleAt setzt ein neues Modul in den Ziel-Kanal (Slot = Zeile × Fläche)', () => {
    // Ziel-Fläche für das 120-mm-Modul auf 160 mm konfigurieren.
    const p0 = addRight(mat3());
    const p = { ...p0, base: resizeLinearPanelInBase(p0.base, 'panel-2', 160, 220) };
    const cs = channelsOf(p);
    const src0 = interior(p)[0]!;
    const { id: _id, xMm: _x, yMm: _y, ...plain } = src0;
    void _id;
    void _x;
    void _y;
    const inst = { ...plain, id: 'm_neu_1' } as typeof src0;
    const next = insertModuleAt(p, inst, { side: 'left', rowId: inst.rowId, index: 0, panelId: cs[1]!.id });
    const placed = next.modules.find((m) => m.id === 'm_neu_1')!;
    expect(placed.panelId).toBe(cs[1]!.id);
    expectInChannel(next, 'm_neu_1', cs[1]!.id);
  });
});

// ─── Punkt 1 (Store): Reihenfolge, Seitenwechsel, Hinzufügen ────────────────

const freshLocalStorage = (): void => {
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
};

describe('Store-Operationen kanalisiert (3+ Flächen)', () => {
  it('reorderInRow tauscht nur innerhalb der Fläche des Moduls', () => {
    const p = mat3();
    const cs = channelsOf(p);
    const m = interior(p)[0]!;
    const home = p.modules.find((x) => x.id === m.id)!.panelId!;
    // Zweites Modul auf dieselbe Fläche, damit es etwas zu tauschen gibt.
    const other = interior(p).find((x) => x.id !== m.id)!;
    const seeded = relocateModule(p, other.id, {
      side: sideFor(cs, home),
      rowId: other.rowId,
      index: 1,
      panelId: home,
    });
    freshLocalStorage();
    const initial = useStore.getState();
    useStore.setState({
      project: seeded,
      past: [],
      future: [],
      toasts: [],
      session: { ...initial.session, strictPlacement: false, selection: [] },
    });
    const before = orderOf(seeded, home);
    const neighbor = cs.find((c) => c.id !== home)!;
    const neighborBefore = orderOf(seeded, neighbor.id);

    const ok = useStore.getState().reorderInRow(m.id, 1);
    expect(ok).toBe(true);
    const after = useStore.getState().project;
    expect(orderOf(after, home)).toEqual([before[1], before[0]]);
    expect(orderOf(after, neighbor.id)).toEqual(neighborBefore);
    // Zuordnung bleibt nachvollziehbar
    expect(after.modules.find((x) => x.id === m.id)!.panelId).toBe(home);
  });

  it('swapSides: bei 3 Flächen bleibt die Mittelfläche, erste ↔ letzte tauschen', () => {
    const p = mat3();
    const cs = channelsOf(p);
    expect(cs).toHaveLength(3);
    // Ein Modul der LETZTEN Fläche explizit auf die Mittelfläche legen —
    // die erste Fläche behält so ihre Module für den Tausch.
    const m = interior(p).find((x) => x.panelId === cs[2]!.id)!;
    const mid = relocateModule(p, m.id, {
      side: sideFor(cs, cs[1]!.id),
      rowId: m.rowId,
      index: 0,
      panelId: cs[1]!.id,
    });
    freshLocalStorage();
    const initial = useStore.getState();
    useStore.setState({
      project: mid,
      past: [],
      future: [],
      toasts: [],
      session: { ...initial.session, strictPlacement: false, selection: [] },
    });
    useStore.getState().swapSides();
    const after = useStore.getState().project;
    const moved = after.modules.find((x) => x.id === m.id)!;
    expect(moved.panelId, 'Mittelfläche bleibt Mittelfläche').toBe(cs[1]!.id);
    // Erste ↔ letzte: Module, die vorher auf Fläche 1 lagen, sind jetzt auf der letzten.
    const wasFirst = mid.modules.filter((x) => x.panelId === cs[0]!.id);
    expect(wasFirst.length).toBeGreaterThan(0);
    for (const fm of wasFirst) {
      const now = after.modules.find((x) => x.id === fm.id)!;
      expect(now.panelId).toBe(cs[2]!.id);
      expect(now.side).toBe('right');
    }
    expect(orderOf(after, cs[1]!.id)).toEqual(orderOf(mid, cs[1]!.id));
  });

  it('swapSides bei 4 Flächen spiegelt die lineare Kette (1↔4, 2↔3)', () => {
    const p = addRightLocal(mat3(), 1);
    const cs = channelsOf(p);
    expect(cs).toHaveLength(4);
    freshLocalStorage();
    const initial = useStore.getState();
    useStore.setState({
      project: p,
      past: [],
      future: [],
      toasts: [],
      session: { ...initial.session, strictPlacement: false, selection: [] },
    });
    useStore.getState().swapSides();
    const after = useStore.getState().project;
    const movedIds = new Map(after.modules.map((x) => [x.id, x]));
    for (const m of p.modules) {
      if (moduleDef(m.typeId).exterior) continue;
      const now = movedIds.get(m.id)!;
      const fromIdx = cs.findIndex((c) => c.id === m.panelId);
      const toIdx = cs.length - 1 - fromIdx;
      expect(now.panelId, `Modul ${m.id} spiegelt Position ${fromIdx}`).toBe(cs[toIdx]!.id);
      expect(now.side).toBe(toIdx === cs.length - 1 ? 'right' : 'left');
    }
  });

  it('addPanel materialisiert Zuordnungen vorher — keine Module springen', () => {
    // Frisches Template OHNE Materialisierung (seiten-abgeleitet).
    const p = buildTemplate('buch-cover');
    const cs = channelsOf(p);
    const derivedBefore = p.modules
      .filter((m) => !moduleDef(m.typeId).exterior)
      .map((m) => [m.id, cs[m.side === 'right' ? cs.length - 1 : 0]!.id] as const);
    freshLocalStorage();
    const initial = useStore.getState();
    useStore.setState({ project: p, past: [], future: [], toasts: [], session: { ...initial.session, selection: [] } });
    useStore.getState().addPanel('right');
    const after = useStore.getState().project;
    expect(after.base.panels).toHaveLength(cs.length + 1);
    for (const [id, panelId] of derivedBefore) {
      const m = after.modules.find((x) => x.id === id)!;
      expect(m.panelId, `Modul ${id} bleibt auf seiner Fläche`).toBe(panelId);
    }
  });
});

const addRightLocal = (p: P, times = 1): P => {
  let base = p.base;
  for (let i = 0; i < times; i++) base = addLinearPanelToBase(base, 'right');
  return { ...p, base };
};

// ─── Punkt 2: individuelle Flächenmaße ──────────────────────────────────────

describe('Einzelflächen individuell konfigurierbar (Regression B/E)', () => {
  it('zulässige Änderungen aktualisieren Fläche, Σ und Falzkanten', () => {
    let p = mat3();
    expect(p.base.widthMm).toBe(400);
    p = { ...p, base: resizeLinearPanelInBase(p.base, 'panel-2', 250, 120) };
    expect(p.base.panels!.find((x) => x.id === 'panel-2')!.widthMm).toBe(250);
    expect(p.base.widthMm, 'Gesamtbreite = Σ der Flächen').toBe(160 + 250 + 160);
    expect(p.base.heightMm, 'Gesamthöhe = max der Flächen').toBe(
      Math.max(...p.base.panels!.map((x) => x.heightMm)),
    );
    const c = construct(p);
    expect(c.panelLayout.foldLines.map((f) => f.xMm)).toEqual([160, 410]);
    expect(c.panelLayout.totalWidthMm).toBe(570);
    // Globale Maße bleiben abgeleitet (kein Setzen möglich):
    const noOp = applyFix(p, { kind: 'setBaseDim', key: 'widthMm', toMm: 999 });
    expect(noOp.base.widthMm).toBe(570);
    const noOpH = applyFix(p, { kind: 'setBaseDim', key: 'heightMm', toMm: 999 });
    expect(noOpH.base.heightMm).toBe(p.base.heightMm);
  });

  it('unzulässige Änderungen werden geklemmt (80–450 / 100–450)', () => {
    let p = mat3();
    p = { ...p, base: resizeLinearPanelInBase(p.base, 'panel-1', 600, 999) };
    expect(p.base.panels!.find((x) => x.id === 'panel-1')!.widthMm).toBe(PANEL_LIMITS.maxWidthMm);
    expect(p.base.panels!.find((x) => x.id === 'panel-1')!.heightMm).toBe(PANEL_LIMITS.maxHeightMm);
    p = { ...p, base: resizeLinearPanelInBase(p.base, 'panel-1', 20, 10) };
    expect(p.base.panels!.find((x) => x.id === 'panel-1')!.widthMm).toBe(PANEL_LIMITS.minWidthMm);
    expect(p.base.panels!.find((x) => x.id === 'panel-1')!.heightMm).toBe(PANEL_LIMITS.minHeightMm);
    // Σ bleibt konsistent mit den geklemmten Einzelwerten.
    expect(p.base.widthMm).toBe(p.base.panels!.reduce((s, x) => s + x.widthMm, 0));
    expect(p.base.heightMm).toBe(Math.max(...p.base.panels!.map((x) => x.heightMm)));
  });

  it('Store-Resize wirkt auf die Fläche und lässt Nachbarflächen unangetastet', () => {
    const p = mat3();
    freshLocalStorage();
    const initial = useStore.getState();
    useStore.setState({ project: p, past: [], future: [], toasts: [], session: { ...initial.session, selection: [] } });
    useStore.getState().resizePanel('panel-2', 300, 150);
    const after = useStore.getState().project;
    expect(after.base.panels!.map((x) => x.widthMm)).toEqual([160, 300, 160]);
    expect(after.base.widthMm).toBe(620);
    expect(construct(after).panelLayout.foldLines.map((f) => f.xMm)).toEqual([160, 460]);
  });

  it('Design → Schnittmuster bleibt bei individuellen Maßen konsistent (Save/Restore)', () => {
    let p = mat3();
    p = { ...p, base: resizeLinearPanelInBase(p.base, 'panel-2', 250, 120) };
    const m = interior(p)[0]!;
    const cs = channelsOf(p);
    p = relocateModule(p, m.id, { side: sideFor(cs, cs[1]!.id), rowId: m.rowId, index: 0, panelId: cs[1]!.id });
    const before = construct(p);
    // Fläche 2 ist nur120 mm hoch, das Modul ragt unten heraus → V-G-14
    // (Flächenkontext) muss feuern, sonst wäre es ein stiller Überlauf.
    expect(
      before.findings.some(
        (f) =>
          f.ruleId === 'V-G-14' &&
          f.subject.kind === 'module' &&
          (f.subject as { id: string }).id === m.id,
      ),
      'V-G-14 (Flächen-Höhe) muss feuern',
    ).toBe(true);
    const back = roundtrip(p);
    const after = construct(back);
    expect(after.panelLayout.totalWidthMm).toBe(before.panelLayout.totalWidthMm);
    expect(after.pieces.map((x) => [x.kind, x.netRect.w, x.netRect.h])).toEqual(
      before.pieces.map((x) => [x.kind, x.netRect.w, x.netRect.h]),
    );
    expect(after.modules.find((x) => x.instanceId === m.id)!.rect).toEqual(
      before.modules.find((x) => x.instanceId === m.id)!.rect,
    );
  });
});

// ─── Punkt 4: Geometrie-Integrität in allen Produktionspfaden ───────────────

describe('Geometrie-Integrität ≥3 Flächen (Produktionspfade)', () => {
  it('Panel-Identität/-position/-maße und Modulpositionen sind über Konstruktion, Evaluation und Serialisierung identisch', () => {
    let p = addRightLocal(mat3(), 1);
    const cs = channelsOf(p);
    const m = interior(p)[0]!;
    p = relocateModule(p, m.id, { side: sideFor(cs, cs[2]!.id), rowId: m.rowId, index: 0, panelId: cs[2]!.id });
    p = { ...p, base: resizeLinearPanelInBase(p.base, cs[1]!.id, 90, 110) };

    const c1 = construct(p);
    const back = roundtrip(p);
    const c2 = construct(back);

    // Flächen-Identität/-maße/-positionen
    expect(c2.panelLayout.panels.map((x) => [x.id, x.rect.x, x.widthMm, x.heightMm])).toEqual(
      c1.panelLayout.panels.map((x) => [x.id, x.rect.x, x.widthMm, x.heightMm]),
    );
    // Gemeinsame Kanten: lückenlos und überlappungsfrei
    const rects = c1.panelLayout.panels.map((x) => x.rect);
    for (let i = 1; i < rects.length; i++) expect(rects[i]!.x).toBe(rects[i - 1]!.x + rects[i - 1]!.w);
    // Falzkanten an jeder gemeinsamen Kante
    expect(c1.panelLayout.foldLines.map((f) => f.xMm)).toEqual(
      rects.slice(1).map((r) => r.x),
    );
    // Modulpositionen identisch nach Roundtrip
    expect(c2.modules.map((x) => [x.instanceId, x.panelId ?? null, x.rect.x, x.rect.y])).toEqual(
      c1.modules.map((x) => [x.instanceId, x.panelId ?? null, x.rect.x, x.rect.y]),
    );
    // Schnittteilberechnung identisch
    expect(c2.pieces.map((x) => [x.kind, x.netRect.x, x.netRect.y, x.netRect.w, x.netRect.h])).toEqual(
      c1.pieces.map((x) => [x.kind, x.netRect.x, x.netRect.y, x.netRect.w, x.netRect.h]),
    );
    // Keine 1–2-Flächen-Sonderbehandlung: mittlere Fläche hat eigene Kanalbelegung
    const midFill = c1.rows.flatMap((r) => r.channelFills).filter((f) => f.key === cs[2]!.id);
    expect(midFill.length).toBe(c1.rows.length);
    expect(c1.rows.every((r) => r.channelFills.length === cs.length)).toBe(true);
  });

  it('Bewertung und Anzeige tragen die MITTLERE Fläche — keine irreführende Gesamtanzeige', () => {
    let p = mat3();
    const cs = channelsOf(p);
    // ALLE Module auf die Mittelfläche (80 mm) — erste/letzte bleiben leer.
    let idx = 0;
    for (const m of interior(p)) {
      p = relocateModule(p, m.id, {
        side: sideFor(cs, cs[1]!.id),
        rowId: m.rowId,
        index: idx++,
        panelId: cs[1]!.id,
      });
    }
    const c = construct(p);
    const row0 = c.rows[0]!;
    // Side-basierte Balken wären 0 % (erste/letzte Fläche leer):
    expect(row0.fillLeftPct).toBe(0);
    expect(row0.fillRightPct).toBe(0);
    // Flächenbasierte Daten + Kapazitätsbewertung sehen die volle Mittelfläche:
    const mid = row0.channelFills.find((f) => f.key === cs[1]!.id)!;
    expect(mid.usedMm).toBeGreaterThan(0);
    expect(mid.fillPct).toBeGreaterThan(0);
    expect(row0.fillPct).toBe(mid.fillPct);
    expect(c.evaluation.diagnostics.maxRowFillPct).toBeGreaterThan(0);
    expect(c.evaluation.diagnostics.leftCount + c.evaluation.diagnostics.rightCount).toBeGreaterThanOrEqual(0);
  });

  it('Roll-Etui (1 Fläche) und Falt-Etuis (3–5 Flächen) nutzen denselben Pfad ohne Sonderfälle', () => {
    const roll = buildTemplate('reise-schmuck-rolle');
    const rollC = construct(roll);
    const rollChannels = panelChannels(normalizeBase(roll.base));
    expect(rollChannels, 'Roll-Etui hat genau EINE Fläche (gleicher Pfad)').toHaveLength(1);
    expect(rollC.panelLayout.mode).toBe('roll');
    expect(rollC.rows.every((r) => r.channelFills.length === 1)).toBe(true);

    for (const extra of [0, 1, 2]) {
      const p = addRightLocal(mat3(), extra);
      const cs = channelsOf(p);
      const c = construct(p);
      expect(c.panelLayout.mode).toBe('fold');
      expect(c.panelLayout.panels).toHaveLength(cs.length);
      expect(c.panelLayout.foldLines).toHaveLength(cs.length - 1);
      expect(c.rows.every((r) => r.channelFills.length === cs.length)).toBe(true);
      // Σ der Einzelbreiten = Gesamtbreite (global ≠ individuell)
      expect(p.base.widthMm).toBe(cs.reduce((s, x) => s + x.widthMm, 0));
    }
  });
});
