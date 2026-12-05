/**
 * Property-Tests für Datenintegrität.
 *
 * Kein Szenario, sondern hunderte: zufällige Aktionsfolgen müssen per
 * Undo/Redo exakt zurücklaufen, und beliebige kaputte Storage-Inhalte dürfen
 * weder werfen noch einen als gültig gemeldeten, unkonstruierbaren Datensatz
 * liefern.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { useStore, flushDraft } from '../state/store';
import { buildTemplate, STORAGE_KEYS, projectFingerprint, readCurrent } from '../core/project';
import { construct } from '../core/construction';
import { installMemoryStorage } from './support/memoryStorage';

const initial = useStore.getState();

const reset = (): void => {
  installMemoryStorage();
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
    },
    true,
  );
};

type Action =
  | { readonly kind: 'add' }
  | { readonly kind: 'rotate' }
  | { readonly kind: 'remove' }
  | { readonly kind: 'duplicate' }
  | { readonly kind: 'width'; readonly value: number }
  | { readonly kind: 'param'; readonly value: number }
  | { readonly kind: 'lock' };

const arbAction: fc.Arbitrary<Action> = fc.oneof(
  fc.constant<Action>({ kind: 'add' }),
  fc.constant<Action>({ kind: 'rotate' }),
  fc.constant<Action>({ kind: 'remove' }),
  fc.constant<Action>({ kind: 'duplicate' }),
  fc.constant<Action>({ kind: 'lock' }),
  fc.record({ kind: fc.constant('width' as const), value: fc.integer({ min: 120, max: 400 }) }),
  fc.record({ kind: fc.constant('param' as const), value: fc.integer({ min: 100, max: 200 }) }),
);

function apply(action: Action): void {
  const s = useStore.getState();
  const first = s.project.modules[0];
  switch (action.kind) {
    case 'add':
      s.addModule('M01');
      break;
    case 'rotate':
      if (first) s.rotate(first.id);
      break;
    case 'remove':
      if (s.project.modules.length > 1 && first) s.remove([first.id]);
      break;
    case 'duplicate':
      if (first) s.duplicate(first.id);
      break;
    case 'width':
      s.setBaseDim('widthMm', action.value);
      break;
    case 'param': {
      const m = s.project.modules.find((x) => x.typeId === 'M11') ?? first;
      if (m) s.setParam(m.id, 'breite', action.value);
      break;
    }
    case 'lock':
      if (first) s.batchSetLocked([first.id], !first.locked);
      break;
  }
}

describe('Undo/Redo-Property: jede Folge läuft exakt zurück und vor', () => {
  beforeEach(reset);
  afterEach(() => flushDraft());

  it('N zufällige Aktionen → Undo^p → Ausgangszustand → Redo^f → Endzustand', () => {
    fc.assert(
      fc.property(fc.array(arbAction, { minLength: 1, maxLength: 8 }), (actions) => {
        reset();
        const start = projectFingerprint(useStore.getState().project);
        for (const a of actions) apply(a);

        const end = projectFingerprint(useStore.getState().project);
        const pastLen = useStore.getState().past.length;
        const futureLenBefore = useStore.getState().future.length;
        expect(futureLenBefore).toBe(0);

        for (let i = 0; i < pastLen; i += 1) useStore.getState().undo();
        expect(projectFingerprint(useStore.getState().project)).toBe(start);
        expect(useStore.getState().future.length).toBe(pastLen);

        for (let i = 0; i < pastLen; i += 1) useStore.getState().redo();
        expect(projectFingerprint(useStore.getState().project)).toBe(end);
        expect(useStore.getState().past.length).toBe(pastLen);
      }),
      { numRuns: 25 },
    );
  });

  it('Undo/Redo restauriert auch Findings und Exportfreigabe (kein Teilzustand)', () => {
    fc.assert(
      fc.property(fc.array(arbAction, { minLength: 2, maxLength: 6 }), (actions) => {
        reset();
        for (const a of actions) apply(a);
        const before = useStore.getState().construction;
        const pastLen = useStore.getState().past.length;
        for (let i = 0; i < pastLen; i += 1) useStore.getState().undo();
        for (let i = 0; i < pastLen; i += 1) useStore.getState().redo();
        const after = useStore.getState().construction;
        expect(after.projectHash).toBe(before.projectHash);
        expect(after.metrics).toEqual(before.metrics);
        expect(after.findings).toEqual(before.findings);
        expect(after.materials).toEqual(before.materials);
      }),
      { numRuns: 15 },
    );
  });
});

describe('Storage-Property: kaputte Daten werfen nie', () => {
  it('beliebige JSON-Werte im Current-Slot führen zu keinem Absturz', () => {
    fc.assert(
      fc.property(fc.jsonValue(), (value) => {
        installMemoryStorage();
        localStorage.setItem(STORAGE_KEYS.current, JSON.stringify(value));
        const read = readCurrent();
        if (read.status === 'ok') {
          // Ein als gültig gemeldeter Datensatz MUSS konstruierbar sein.
          expect(() => construct(read.project)).not.toThrow();
        } else {
          expect(['empty', 'invalid']).toContain(read.status);
        }
      }),
      { numRuns: 60 },
    );
  });

  it('beliebige Strings im Current-Slot werfen nicht', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 200 }), (raw) => {
        installMemoryStorage();
        localStorage.setItem(STORAGE_KEYS.current, raw);
        expect(() => readCurrent()).not.toThrow();
      }),
      { numRuns: 60 },
    );
  });
});
