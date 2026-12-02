import { clamp } from '../../core/geometry';

/** Ungültige und leere Entwürfe ändern den gespeicherten Wert nicht. */
export function parseNumberDraft(raw: string, isCm: boolean, min: number, max: number): number | null {
  if (!raw.trim()) return null;
  const parsed = Number(raw.replace(',', '.'));
  if (!Number.isFinite(parsed)) return null;
  return clamp(Math.round(isCm ? parsed * 10 : parsed), min, max);
}
