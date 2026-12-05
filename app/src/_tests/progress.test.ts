/**
 * Anleitungs-Fortschritt (#109 / M-42).
 *
 * Der Haken gehört zum Arbeitsauftrag, nicht zum Listenplatz: ändert sich der
 * sichtbare Text (Maß, Material, Seite), ist der Haken ungültig; reine
 * Umsortierung verliert keinen Fortschritt.
 */
import { describe, expect, it } from 'vitest';
import {
  STEP_PROGRESS_VERSION,
  fingerprintOf,
  parseProgress,
  reconcileProgress,
  serializeProgress,
  stepFingerprint,
  toggleStep,
  type ProgressStep,
} from '../core/progress';

const steps: readonly ProgressStep[] = [
  { id: 'm1-0-cut', phase: 'prepare', label: 'Fach mit Steppstich aufheften (Höhe 70 mm)' },
  { id: 'm1-1-sew', phase: 'sew-order', label: 'Fach annähen' },
  { id: 'op-close', phase: 'assemble', label: 'Panel schließen' },
];

describe('stepFingerprint', () => {
  it('bindet an Phase und sichtbaren Text', () => {
    expect(stepFingerprint('prepare', 'A')).toBe(stepFingerprint('prepare', 'A'));
    expect(stepFingerprint('prepare', 'A')).not.toBe(stepFingerprint('prepare', 'B'));
    expect(stepFingerprint('prepare', 'A')).not.toBe(stepFingerprint('assemble', 'A'));
  });

  it('ändert sich, wenn sich ein Maß im Text ändert', () => {
    const before = fingerprintOf({ id: 'x', phase: 'sew-order', label: 'Fach (Höhe 70 mm)' });
    const after = fingerprintOf({ id: 'x', phase: 'sew-order', label: 'Fach (Höhe 90 mm)' });
    expect(before).not.toBe(after);
  });
});

describe('reconcileProgress', () => {
  it('behält unveränderte Schritte und setzt geänderte zurück', () => {
    const done = { [steps[0]!.id]: fingerprintOf(steps[0]!), [steps[1]!.id]: fingerprintOf(steps[1]!) };
    const raw = serializeProgress(done);
    const rec = reconcileProgress(raw, steps);
    expect(rec.doneCount).toBe(2);
    expect(rec.stale).toHaveLength(0);

    // Schritt 0 bekommt eine neue Anweisung (70 → 90 mm) — ID bleibt.
    const changed = steps.map((s, i) => (i === 0 ? { ...s, label: 'Fach mit Steppstich aufheften (Höhe 90 mm)' } : s));
    const rec2 = reconcileProgress(raw, changed);
    expect(rec2.done[steps[0]!.id]).toBeUndefined();
    expect(rec2.stale).toEqual([steps[0]!.id]);
    expect(rec2.doneCount).toBe(1);
    expect(rec2.done[steps[1]!.id]).toBe(fingerprintOf(steps[1]!));
  });

  it('reine Umsortierung verliert keinen Fortschritt', () => {
    const done = { [steps[1]!.id]: fingerprintOf(steps[1]!) };
    const reordered = [steps[1]!, steps[0]!, steps[2]!];
    const rec = reconcileProgress(serializeProgress(done), reordered);
    expect(rec.done[steps[1]!.id]).toBe(fingerprintOf(steps[1]!));
    expect(rec.stale).toHaveLength(0);
  });

  it('entfernte Schritte hinterlassen keinen Geist', () => {
    const done = { 'gibt-es-nicht': 'abc', [steps[0]!.id]: fingerprintOf(steps[0]!) };
    const rec = reconcileProgress(serializeProgress(done), steps);
    expect(Object.keys(rec.done)).toEqual([steps[0]!.id]);
    expect(rec.stale).toHaveLength(0);
  });

  it('v1-Bestand (nackte ID-Liste) wird einmalig ehrlich zurückgesetzt', () => {
    const rec = reconcileProgress([steps[0]!.id, steps[1]!.id], steps);
    expect(rec.legacyReset).toBe(true);
    expect(rec.doneCount).toBe(0);
    expect(rec.stale.length).toBe(2);
  });

  it('unbekanntes Format führt zu leerem, aber gültigem Fortschritt', () => {
    expect(reconcileProgress({ version: 1, done: [] }, steps).doneCount).toBe(0);
    expect(reconcileProgress('kaputt', steps).doneCount).toBe(0);
    expect(parseProgress({ version: STEP_PROGRESS_VERSION, done: { a: 'h' } })).toEqual({ kind: 'current', done: { a: 'h' } });
  });
});

describe('toggleStep', () => {
  it('setzt und entfernt den aktuellen Fingerabdruck', () => {
    const a = toggleStep({}, steps[0]!);
    expect(a[steps[0]!.id]).toBe(fingerprintOf(steps[0]!));
    const b = toggleStep(a, steps[0]!);
    expect(b[steps[0]!.id]).toBeUndefined();
  });

  it('ein veralteter Fingerabdruck gilt als „nicht erledigt“ und wird beim Klick abgeräumt', () => {
    const stale = { [steps[0]!.id]: 'alt' };
    // Abhaken heißt: der Schlüssel existiert bereits → entfernen.
    expect(toggleStep(stale, steps[0]!)[steps[0]!.id]).toBeUndefined();
    const set = toggleStep({}, steps[0]!);
    expect(set[steps[0]!.id]).toBe(fingerprintOf(steps[0]!));
  });
});
