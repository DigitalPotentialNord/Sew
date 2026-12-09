/**
 * Lineare Panel-Konstruktion für Roll- und Falt-Etuis.
 *
 * Regeln:
 * - Roll-Etui: genau 1 rechteckiges Panel, keine Falzkanten.
 * - Falt-Etui: 2..N rechteckige Panels in streng linearer Anordnung.
 * - Jede gemeinsame Kante zweier benachbarter Panels definiert automatisch eine Falzkante.
 * - Keine T-förmigen, kreuzförmigen oder verzweigten Konstruktionen.
 */
import { mm, rect, type Mm, type Rect } from './geometry';

export type ConstructionMode = 'roll' | 'fold';

export interface PanelSpec {
  readonly id: string;
  readonly name: string;
  readonly widthMm: number;
  readonly heightMm: number;
}

export interface ComputedPanel {
  readonly id: string;
  readonly name: string;
  readonly index: number;
  readonly rect: Rect;
  readonly widthMm: Mm;
  readonly heightMm: Mm;
}

export interface FoldLine {
  readonly index: number;
  readonly xMm: Mm;
  readonly leftPanelId: string;
  readonly rightPanelId: string;
  readonly heightMm: Mm;
}

export interface LinearPanelLayout {
  readonly mode: ConstructionMode;
  readonly panels: readonly ComputedPanel[];
  readonly foldLines: readonly FoldLine[];
  readonly totalWidthMm: Mm;
  readonly maxHeightMm: Mm;
}

export const PANEL_LIMITS = {
  minWidthMm: 80,
  maxWidthMm: 450,
  minHeightMm: 100,
  maxHeightMm: 450,
  maxPanels: 5,
} as const;

/**
 * Berechnet die lineare Anordnung aller Panels und die automatischen Falzkanten.
 * Alle Panels teilen sich die obere Kante (y = 0) und werden lückenlos
 * entlang der X-Achse aneinandergelegt.
 */
export function computeLinearPanelLayout(
  panels: readonly PanelSpec[],
  modeOverride?: ConstructionMode,
): LinearPanelLayout {
  const safePanels: readonly PanelSpec[] =
    panels.length > 0
      ? panels
      : [{ id: 'panel-1', name: 'Grundfläche', widthMm: 240, heightMm: 200 }];

  const mode: ConstructionMode =
    modeOverride ?? (safePanels.length > 1 ? 'fold' : 'roll');

  let cursorX = 0;
  let maxH = 0;
  const computed: ComputedPanel[] = [];
  const foldLines: FoldLine[] = [];

  for (let i = 0; i < safePanels.length; i++) {
    const p = safePanels[i]!;
    const w = Math.max(PANEL_LIMITS.minWidthMm, Math.min(PANEL_LIMITS.maxWidthMm, Math.round(p.widthMm)));
    const h = Math.max(PANEL_LIMITS.minHeightMm, Math.min(PANEL_LIMITS.maxHeightMm, Math.round(p.heightMm)));
    computed.push({
      id: p.id,
      name: p.name,
      index: i,
      rect: rect(mm(cursorX), mm(0), mm(w), mm(h)),
      widthMm: mm(w),
      heightMm: mm(h),
    });
    if (i > 0) {
      const prev = safePanels[i - 1]!;
      const prevH = computed[i - 1]!.heightMm;
      foldLines.push({
        index: i - 1,
        xMm: mm(cursorX),
        leftPanelId: prev.id,
        rightPanelId: p.id,
        heightMm: mm(Math.min(prevH, h)),
      });
    }
    cursorX += w;
    if (h > maxH) maxH = h;
  }

  return {
    mode,
    panels: computed,
    foldLines,
    totalWidthMm: mm(cursorX),
    maxHeightMm: mm(maxH),
  };
}

/**
 * Liefert die effektiven Panels eines Projekts. Wenn `base.panels` noch nicht
 * explizit gesetzt ist, wird aus `base.widthMm` und `base.heightMm` ein
 * einzelnes Start-Panel abgeleitet.
 */
export function resolveProjectPanels(base: {
  readonly widthMm: number;
  readonly heightMm: number;
  readonly panels?: readonly PanelSpec[];
}): readonly PanelSpec[] {
  if (base.panels && base.panels.length > 0) return base.panels;
  return [
    {
      id: 'panel-1',
      name: 'Grundfläche 1',
      widthMm: Math.max(PANEL_LIMITS.minWidthMm, Math.min(PANEL_LIMITS.maxWidthMm, base.widthMm || 240)),
      heightMm: Math.max(PANEL_LIMITS.minHeightMm, Math.min(PANEL_LIMITS.maxHeightMm, base.heightMm || 200)),
    },
  ];
}

/**
 * Fügt ein neues rechteckiges Panel linear am linken oder rechten offenen Ende an.
 * Erzwingt die lineare Anordnung (keine T- oder Kreuzformen) und setzt
 * `constructionMode` automatisch auf `'fold'`.
 */
export function addLinearPanelToBase<
  T extends {
    readonly widthMm: number;
    readonly heightMm: number;
    readonly constructionMode?: ConstructionMode;
    readonly panels?: readonly PanelSpec[];
  },
>(
  base: T,
  edge: 'left' | 'right',
  options?: { readonly widthMm?: number; readonly heightMm?: number },
): T {
  const current = resolveProjectPanels(base);
  if (current.length >= PANEL_LIMITS.maxPanels) return base;

  const refPanel = edge === 'left' ? current[0]! : current[current.length - 1]!;
  const nextIndex = current.length + 1;
  let idNum = nextIndex;
  const existingIds = new Set(current.map((p) => p.id));
  while (existingIds.has(`panel-${idNum}`)) idNum += 1;

  const newPanel: PanelSpec = {
    id: `panel-${idNum}`,
    name: `Fläche ${nextIndex}`,
    widthMm: Math.max(
      PANEL_LIMITS.minWidthMm,
      Math.min(PANEL_LIMITS.maxWidthMm, Math.round(options?.widthMm ?? refPanel.widthMm)),
    ),
    heightMm: Math.max(
      PANEL_LIMITS.minHeightMm,
      Math.min(PANEL_LIMITS.maxHeightMm, Math.round(options?.heightMm ?? refPanel.heightMm)),
    ),
  };

  const nextPanels = edge === 'left' ? [newPanel, ...current] : [...current, newPanel];
  const layout = computeLinearPanelLayout(nextPanels, 'fold');

  return {
    ...base,
    constructionMode: 'fold',
    panels: nextPanels,
    widthMm: layout.totalWidthMm,
    heightMm: layout.maxHeightMm,
  };
}

/**
 * Entfernt ein Panel aus der linearen Konstruktion (mindestens 1 Panel bleibt).
 * Bei Verbleib von 1 Panel wechselt `constructionMode` automatisch auf `'roll'`.
 */
export function removeLinearPanelFromBase<
  T extends {
    readonly widthMm: number;
    readonly heightMm: number;
    readonly constructionMode?: ConstructionMode;
    readonly panels?: readonly PanelSpec[];
  },
>(base: T, panelId: string): T {
  const current = resolveProjectPanels(base);
  if (current.length <= 1) return base;
  const nextPanels = current.filter((p) => p.id !== panelId);
  if (nextPanels.length === current.length) return base;

  const mode: ConstructionMode = nextPanels.length > 1 ? 'fold' : 'roll';
  const layout = computeLinearPanelLayout(nextPanels, mode);

  return {
    ...base,
    constructionMode: mode,
    panels: nextPanels,
    widthMm: layout.totalWidthMm,
    heightMm: layout.maxHeightMm,
  };
}

/**
 * Ändert die Maße eines einzelnen Panels in der linearen Konstruktion.
 */
export function resizeLinearPanelInBase<
  T extends {
    readonly widthMm: number;
    readonly heightMm: number;
    readonly constructionMode?: ConstructionMode;
    readonly panels?: readonly PanelSpec[];
  },
>(base: T, panelId: string, widthMm: number, heightMm: number): T {
  const current = resolveProjectPanels(base);
  const w = Math.max(PANEL_LIMITS.minWidthMm, Math.min(PANEL_LIMITS.maxWidthMm, Math.round(widthMm)));
  const h = Math.max(PANEL_LIMITS.minHeightMm, Math.min(PANEL_LIMITS.maxHeightMm, Math.round(heightMm)));
  const nextPanels = current.map((p) => (p.id === panelId ? { ...p, widthMm: w, heightMm: h } : p));
  const mode: ConstructionMode = nextPanels.length > 1 ? 'fold' : (base.constructionMode ?? 'roll');
  const layout = computeLinearPanelLayout(nextPanels, mode);

  return {
    ...base,
    constructionMode: mode,
    panels: nextPanels,
    widthMm: layout.totalWidthMm,
    heightMm: layout.maxHeightMm,
  };
}

