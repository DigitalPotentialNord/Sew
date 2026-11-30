/**
 * Geometrie-Kern — reine Mathematik, keine Domäne, kein React, kein Rendering.
 * Siehe docs/engineering/geometry-engine.md.
 *
 * Invarianten (verbindlich):
 *  - Einheit ist IMMER Millimeter, ganzzahlig (`Mm`).
 *  - y wächst nach UNTEN (SVG-Konvention).
 *  - Rundung IMMER HALF_UP über `mm()`; nie `toFixed`, nie banker's rounding.
 *  - Keine Funktion hier liest Zeit, Zufall, Locale oder Umgebung.
 */

export type Mm = number & { readonly __mm: unique symbol };

export interface Point {
  readonly x: Mm;
  readonly y: Mm;
}
export interface Rect {
  readonly x: Mm;
  readonly y: Mm;
  readonly w: Mm;
  readonly h: Mm;
}
export interface Size {
  readonly w: Mm;
  readonly h: Mm;
}

export class NonFiniteError extends Error {}

/** HALF_UP-Rundung (0.5 → weg von Null) und Fließkomma-Absicherung. */
export function mm(value: number): Mm {
  if (!Number.isFinite(value)) {
    throw new NonFiniteError(`Nicht-endlicher Wert in der Geometrie: ${value}`);
  }
  const rounded = value < 0 ? -Math.round(-value) : Math.round(value);
  // -0 normalisieren, damit Hashes stabil sind
  return (rounded === 0 ? 0 : rounded) as Mm;
}

export const asMm = (n: number): Mm => n as Mm;
export const mmToPx = (v: Mm, scale: number): number => v * scale;
export const pxToMm = (v: number, scale: number): Mm => mm(v / scale);

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}
export function clampMm(value: number, min: number, max: number): Mm {
  return mm(clamp(value, min, max));
}

export const pt = (x: number, y: number): Point => ({ x: mm(x), y: mm(y) });
export const rect = (x: number, y: number, w: number, h: number): Rect => ({
  x: mm(x),
  y: mm(y),
  w: mm(w),
  h: mm(h),
});
export const size = (w: number, h: number): Size => ({ w: mm(w), h: mm(h) });

/** Exakter Offset eines Rechtecks (MVP-Verfahren, siehe geometry-engine §6.1). */
export function offsetRect(r: Rect, d: Mm): Rect {
  return { x: mm(r.x - d), y: mm(r.y - d), w: mm(r.w + 2 * d), h: mm(r.h + 2 * d) };
}

/** Exakter Offset mit Eckenradius: r' = r + d. */
export function offsetRadius(radius: Mm, d: Mm): Mm {
  return mm(radius + d);
}

export function rectRight(r: Rect): Mm {
  return mm(r.x + r.w);
}
export function rectBottom(r: Rect): Mm {
  return mm(r.y + r.h);
}
export function rectCenter(r: Rect): Point {
  return { x: mm(r.x + r.w / 2), y: mm(r.y + r.h / 2) };
}
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
export function rectContains(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.w <= outer.x + outer.w &&
    inner.y + inner.h <= outer.y + outer.h
  );
}
export function intersection(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.w, b.x + b.w);
  const bottom = Math.min(a.y + a.h, b.y + b.h);
  if (right <= x || bottom <= y) return null;
  return rect(x, y, right - x, bottom - y);
}
export function bbox(rects: readonly Rect[]): Rect {
  if (rects.length === 0) return rect(0, 0, 0, 0);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const r of rects) {
    x0 = Math.min(x0, r.x);
    y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + r.w);
    y1 = Math.max(y1, r.y + r.h);
  }
  return rect(x0, y0, x1 - x0, y1 - y0);
}

/** Shoelace — exakt für Polygone mit ganzzahligen Punkten. */
export function polygonArea(points: readonly Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function polygonPerimeter(points: readonly Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    sum += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return sum;
}

export function rectToPolygon(r: Rect): readonly Point[] {
  return [pt(r.x, r.y), pt(r.x + r.w, r.y), pt(r.x + r.w, r.y + r.h), pt(r.x, r.y + r.h)];
}

/** Kreisbogen-Länge in mm. */
export function arcLength(radius: number, sweepDeg: number): number {
  return (Math.PI * radius * Math.abs(sweepDeg)) / 180;
}

/**
 * Baut den SVG-Pfad für ein abgerundetes Rechteck (eine der wenigen Stellen,
 * an denen Fließkomma erlaubt ist — Ausgabe, nie Eingabe).
 */
export function roundedRectPath(r: Rect, radius: number): string {
  const rad = Math.max(0, Math.min(radius, Math.min(r.w, r.h) / 2));
  if (rad === 0) return `M${r.x},${r.y} H${r.x + r.w} V${r.y + r.h} H${r.x} Z`;
  const x0 = r.x;
  const y0 = r.y;
  const x1 = r.x + r.w;
  const y1 = r.y + r.h;
  return [
    `M${x0 + rad},${y0}`,
    `H${x1 - rad}`,
    `A${rad},${rad} 0 0 1 ${x1},${y0 + rad}`,
    `V${y1 - rad}`,
    `A${rad},${rad} 0 0 1 ${x1 - rad},${y1}`,
    `H${x0 + rad}`,
    `A${rad},${rad} 0 0 1 ${x0},${y1 - rad}`,
    `V${y0 + rad}`,
    `A${rad},${rad} 0 0 1 ${x0 + rad},${y0}`,
    'Z',
  ].join(' ');
}

/** Baut den geschlossenen SVG-Pfad für ein einfaches Polygon in Millimeter-Koordinaten. */
export function polygonPath(points: readonly Point[]): string {
  if (points.length === 0) return '';
  const first = points[0]!;
  const rest = points.slice(1).map((p) => `L${p.x},${p.y}`);
  return [`M${first.x},${first.y}`, ...rest, 'Z'].join(' ');
}

/** Rastet einen Wert auf das nächste Vielfache von `step`. */
export function snapTo(value: number, step: number): Mm {
  if (step <= 0) return mm(value);
  return mm(Math.round(value / step) * step);
}

/** Deterministischer, stabiler String-Hash (FNV-1a 32 bit, hex). */
export function hashString(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** Sortiert Punkte deterministisch (x, dann y) — für stabile Hashes. */
export function sortPoints(points: readonly Point[]): Point[] {
  return [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
}

// ─── Polygon-Werkzeuge für nicht-rechteckige Schnittteile ────────────────────
// Konturen wie Dreieck (Spitzdeckel), Klappe (rund/spitz) oder D-Form werden als
// geschlossene Polygone geführt. Die Zuschnittkontur ist die um die Nahtzugabe
// nach AUßEN versetzte Nähmaß-Kontur — für konvexe Polygone exakt als Schnitt
// der versetzten Kantenlinien, für Bögen durch Sehnen approximiert (max. 0,2 mm
// Abweichung bei ≤ 1 mm Segmentlänge).

export interface Pt {
  readonly x: number;
  readonly y: number;
}

/** Bogen-Punkte (ohne den Endpunkt des Endwinkels, damit sich Bögne aneinanderfügen). */
export function arcPts(cx: number, cy: number, r: number, a0Deg: number, a1Deg: number, segments: number): Pt[] {
  const out: Pt[] = [];
  const n = Math.max(2, Math.round(segments));
  for (let i = 0; i < n; i++) {
    const a = ((a0Deg + ((a1Deg - a0Deg) * i) / n) * Math.PI) / 180;
    out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return out;
}

/** Segmentzahl je Bogen, sodass die Sehnen-Abweichung unter ~0,15 mm bleibt. */
export function arcSegments(r: number): number {
  return Math.max(8, Math.ceil(r / 1.5));
}

export function polygonBBox(pts: readonly Pt[]): { x: number; y: number; w: number; h: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  if (!Number.isFinite(x0)) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Verschiebt ein Polygon, sodass seine Bounding-Box bei (0,0) beginnt. */
export function polygonToOrigin(pts: readonly Pt[]): Pt[] {
  const b = polygonBBox(pts);
  return pts.map((p) => ({ x: p.x - b.x, y: p.y - b.y }));
}

/** Schwerpunkt eines Polygons (flächen gewichtet); Fallback: Mittel der Punkte. */
export function polygonCentroid(pts: readonly Pt[]): Pt {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    const q = pts[(i + 1) % pts.length]!;
    const f = p.x * q.y - q.x * p.y;
    a += f;
    cx += (p.x + q.x) * f;
    cy += (p.y + q.y) * f;
  }
  if (Math.abs(a) < 1e-9) {
    const n = Math.max(1, pts.length);
    return { x: pts.reduce((s, p) => s + p.x, 0) / n, y: pts.reduce((s, p) => s + p.y, 0) / n };
  }
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

/**
 * Versetzt ein KONVEXES Polygon um `d` mm (d > 0 nach außen, d < 0 nach innen).
 * Jeder neue Eckpunkt ist der Schnitt der beiden benachbarten, verschobenen
 * Kantenlinien. Wird das Polygon durch eine negative Versetzung entartet
 * (Innenradius < |d|), liegt das Ergebnis als geschrumpftes Polygon um den
 * Schwerpunkt vor — die Fläche bleibt wohldefiniert.
 */
export function offsetConvexPolygon(pts: readonly Pt[], d: number): Pt[] {
  if (pts.length < 3 || d === 0) return pts.map((p) => ({ x: p.x, y: p.y }));
  // Orientierung über die signed area bestimmen (y zeigt nach unten).
  let area2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    const q = pts[(i + 1) % pts.length]!;
    area2 += p.x * q.y - q.x * p.y;
  }
  const sign = area2 > 0 ? 1 : -1; // Außen-Normale = (dy, -dx)·sign für diese Orientierung
  const shifted: { px: number; py: number; dx: number; dy: number }[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    const q = pts[(i + 1) % pts.length]!;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (sign * dy) / len;
    const ny = (-sign * dx) / len;
    shifted.push({ px: p.x + nx * d, py: p.y + ny * d, dx, dy });
  }
  const out: Pt[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = shifted[(i - 1 + pts.length) % pts.length]!;
    const b = shifted[i]!;
    // Schnitt a.px + s·a.dx = b.px + t·b.dx
    const den = a.dx * b.dy - a.dy * b.dx;
    if (Math.abs(den) < 1e-9) {
      out.push({ x: b.px, y: b.py });
      continue;
    }
    const s = ((b.px - a.px) * b.dy - (b.py - a.py) * b.dx) / den;
    out.push({ x: a.px + s * a.dx, y: a.py + s * a.dy });
  }
  // Entartung erkennen: Fläche muss bei d < 0 kleiner, aber positiv bleiben.
  let areaAfter = 0;
  for (let i = 0; i < out.length; i++) {
    const p = out[i]!;
    const q = out[(i + 1) % out.length]!;
    areaAfter += p.x * q.y - q.x * p.x;
  }
  if (Math.sign(areaAfter) !== Math.sign(area2) || Math.abs(areaAfter) < 1e-6) {
    const c = polygonCentroid(pts);
    return pts.map((p) => ({ x: c.x + (p.x - c.x) * 0.05, y: c.y + (p.y - c.y) * 0.05 }));
  }
  return out;
}

/** Abgerundetes Rechteck als Polygon mit Eckradien je Ecke (tl, tr, br, bl). */
export function roundedRectPolygon(
  x: number,
  y: number,
  w: number,
  h: number,
  radii: readonly [number, number, number, number],
): Pt[] {
  const maxR = Math.min(w, h) / 2;
  const [tl, tr, br, bl] = radii.map((r) => Math.max(0, Math.min(r, maxR))) as [number, number, number, number];
  const pts: Pt[] = [];
  const push = (list: Pt[]): void => {
    for (const p of list) {
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 1e-6) pts.push(p);
    }
  };
  push([{ x: x + tl, y }]);
  push(arcPts(x + w - tr, y + tr, tr, -90, 0, arcSegments(tr)));
  push(arcPts(x + w - br, y + h - br, br, 0, 90, arcSegments(br)));
  push(arcPts(x + bl, y + h - bl, bl, 90, 180, arcSegments(bl)));
  push(arcPts(x + tl, y + tl, tl, 180, 270, arcSegments(tl)));
  const last = pts[pts.length - 1];
  const first = pts[0]!;
  if (last && Math.hypot(last.x - first.x, last.y - first.y) < 1e-6) pts.pop();
  return pts;
}
