/**
 * Fortschritt der Näh-Anleitung (#109 / M-42).
 *
 * Ein Haken ist eine Aussage über einen konkreten Arbeitsauftrag — nicht über
 * einen Listenplatz. Deshalb ist die Identität eines erledigten Schritts
 * `Operations-ID + Inhaltsfingerabdruck`. Ändert sich der sichtbare Text
 * (Maß, Material, Seite), wird der Haken verworfen; ändert sich nur die
 * Reihenfolge, bleibt er erhalten (die Operations-ID ist reihenfolge-stabil).
 *
 * Reines Modul: kein DOM, kein `localStorage`, keine Uhr. Der Aufrufer reicht
 * den sichtbaren Text hinein (`stepFingerprint(phase, label)`), damit genau der
 * Text die Identität bildet, den der Nutzer liest.
 */
import { hashString } from './geometry';

export const STEP_PROGRESS_VERSION = 2;

export interface ProgressStep {
  readonly id: string;
  readonly phase: string;
  /** Der sichtbare Anweisungstext (inkl. eingesetzter Maße). */
  readonly label: string;
}

export type StepProgress = Readonly<Record<string, string>>;

/** Inhaltliche Identität eines Arbeitsschritts. */
export function stepFingerprint(phase: string, label: string): string {
  return hashString(`${phase}\u0000${label}`);
}

export function fingerprintOf(step: ProgressStep): string {
  return stepFingerprint(step.phase, step.label);
}

export type ParsedProgress =
  | { readonly kind: 'current'; readonly done: StepProgress }
  | { readonly kind: 'legacy'; readonly ids: readonly string[] }
  | { readonly kind: 'invalid' };

/**
 * Liest das gespeicherte Format tolerant.
 * - v1 (nackte ID-Liste) kann inhaltlich nicht geprüft werden → `legacy`.
 * - v2 (ID → Fingerabdruck) → `current`.
 */
export function parseProgress(raw: unknown): ParsedProgress {
  if (Array.isArray(raw)) {
    return { kind: 'legacy', ids: raw.filter((x): x is string => typeof x === 'string') };
  }
  if (typeof raw === 'object' && raw !== null) {
    const obj = raw as { version?: unknown; done?: unknown };
    if (obj.version !== STEP_PROGRESS_VERSION || typeof obj.done !== 'object' || obj.done === null || Array.isArray(obj.done)) {
      return { kind: 'invalid' };
    }
    const done: Record<string, string> = {};
    for (const [id, fp] of Object.entries(obj.done as Record<string, unknown>)) {
      if (typeof fp === 'string') done[id] = fp;
    }
    return { kind: 'current', done };
  }
  return { kind: 'invalid' };
}

export interface ReconcileResult {
  readonly done: StepProgress;
  /** Schritte, deren Anweisung sich geändert hat (Haken wird zurückgesetzt). */
  readonly stale: readonly string[];
  /** Ein v1-Bestand ohne Fingerabdrücke wurde einmalig zurückgesetzt. */
  readonly legacyReset: boolean;
  readonly total: number;
  readonly doneCount: number;
}

/**
 * Gleicht gespeicherten Fortschritt mit den aktuellen Schritten ab.
 * - Unveränderte Schritte behalten ihren Haken.
 * - Geänderte Schritte werden zurückgesetzt und als `stale` gemeldet.
 * - Entfernte Schritte verschwinden (ihre ID existiert nicht mehr).
 */
export function reconcileProgress(raw: unknown, steps: readonly ProgressStep[]): Pick<ReconcileResult, 'done' | 'stale' | 'legacyReset'> & { readonly total: number; readonly doneCount: number } {
  const parsed = parseProgress(raw);
  const done: Record<string, string> = {};
  const stale: string[] = [];
  const byId = new Map(steps.map((s) => [s.id, s]));
  if (parsed.kind === 'legacy') {
    // Ohne Fingerabdruck lässt sich „unverändert“ nicht beweisen. Ehrlich
    // zurücksetzen statt eine falsche Erledigung zu behaupten.
    return { done, stale: parsed.ids.filter((id) => byId.has(id)), legacyReset: parsed.ids.length > 0, total: steps.length, doneCount: 0 };
  }
  if (parsed.kind === 'current') {
    for (const step of steps) {
      const saved = parsed.done[step.id];
      if (saved === undefined) continue;
      if (saved === fingerprintOf(step)) done[step.id] = saved;
      else stale.push(step.id);
    }
  }
  return { done, stale, legacyReset: false, total: steps.length, doneCount: Object.keys(done).length };
}

/** Ein Haken setzen/entfernen — reine Abbildung des aktuellen Schritts. */
export function toggleStep(done: StepProgress, step: ProgressStep): StepProgress {
  const next: Record<string, string> = { ...done };
  if (next[step.id] === undefined) next[step.id] = fingerprintOf(step);
  else delete next[step.id];
  return next;
}

/** Serialisiert exakt das v2-Format (eine Quelle für Lesen und Schreiben). */
export function serializeProgress(done: StepProgress): { readonly version: number; readonly done: StepProgress } {
  return { version: STEP_PROGRESS_VERSION, done };
}
