/**
 * Arbeitsfläche — aufgeschlagenes Mäppchen mit Echtzeit-Verschiebe- & Bewertungs-Engine.
 *
 * - Zwei echte Innenflächen (`left`, `right`) getrennt durch den Bund/Falz.
 * - Live Drag & Drop (sowohl für vorhandene Module als auch aus der Bibliothek):
 *   exakte Ziel-Vorschau, Nachbar-Reflow, magnetische Fluchtlinien und strenges
 *   Live-Urteil aus `src/core/placement.ts` (kein Raten, keine Abweichung).
 * - Live-Größenänderung per Griff mit einem einzigen atomaren Undo-Schritt.
 * - Zwei Modi: „Einfach“ (ruhige Stoffansicht) und „Erweitert“ (Raster, Maßketten, Auslastung).
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent, type PointerEvent, type WheelEvent } from 'react';
import { useStore } from '../state/store';
import { computeExteriorPlacement, isFreePositioned } from '../core/construction';
import { flapHeight, formDef, normalizeBase, optNum, optStr, panelChannels } from '../core/forms';
import { industrialSpec } from '../core/industrial';
import { heightFieldKey, moduleDef, widthFieldKey } from '../core/modules';
import {
  compatibleAnchorsForModule,
  evaluateAddFree,
  evaluateMoveFree,
  evaluateResize,
  findBestFreePlacement,
  previewModuleDim,
  resolveAnchorDropTarget,
  resolveFreeDropTarget,
  suggestRepairMove,
  type PlacementEvaluation,
  type ResolvedAnchorDropTarget,
  type ResolvedFreeDropTarget,
  type SnapGuide,
} from '../core/placement';
import { isValidModuleTypeId } from '../core/project';
import { clamp, mm, roundedRectPath, type Rect } from '../core/geometry';
import { LIMITS, PRACTICE } from '../core/practice';
import type { ModuleTypeId, Params, Prim, ReinforcementMark, Side } from '../core/types';
import { t, fmtMm } from '../i18n/de';
import { Button } from './parts/primitives';
import { chooseContextBarPlacement, type PixelRect } from './contextBar';
import { isInteractiveTarget } from './isInteractiveTarget';
import { clearDraggedLibraryModule, getDraggedLibraryModule } from './Library';
import { FABRIC_THEMES } from './Properties';
import { QualityBadge } from './QualityCard';

const FoldedPreview = lazy(() => import('./FoldedPreview'));

interface CtxMenuState {
  readonly x: number;
  readonly y: number;
  readonly moduleId: string | null;
}

const HANDLE = 8;

// widthFieldKey/heightFieldKey kommen aus core/modules.ts (dort getestet).

interface ActiveDrag {
  readonly id: string;
  readonly startX: number;
  readonly startY: number;
  readonly origX: number;
  readonly origY: number;
  readonly grabOffsetX: number;
  readonly grabOffsetY: number;
  readonly dx: number;
  readonly dy: number;
  readonly moved: boolean;
  readonly resolved: ResolvedFreeDropTarget | null;
  readonly evaluation: PlacementEvaluation | null;
  readonly anchorTarget?: ResolvedAnchorDropTarget | null;
}

interface LibDragPreview {
  readonly typeId: ModuleTypeId;
  readonly resolved: ResolvedFreeDropTarget | null;
  readonly evaluation: PlacementEvaluation | null;
  readonly anchorTarget?: ResolvedAnchorDropTarget | null;
}

interface ActiveResize {
  readonly id: string;
  readonly axis: 'w' | 'h';
  readonly key: string;
  readonly min: number;
  readonly max: number;
  /** Schrittweite des Feldes (z. B. 5 mm bei M07.laenge) — nie hartkodiert. */
  readonly step: number;
  /** Skalierung Maus-mm → Parameter-mm (M07-Höhe = laenge/2 → scale 2). */
  readonly scale: number;
  readonly startClient: number;
  readonly startVal: number;
  readonly currentVal: number;
  readonly params: Params;
  readonly evaluation: PlacementEvaluation;
}

function normBaseLocalTop(base: { readonly form?: string }, d: { readonly faceW: number; readonly faceH: number }): number {
  return base.form === 'flap-snap' ? -flapHeight(d.faceW, d.faceH) : 0;
}

export function Canvas(): JSX.Element {
  const wrapRef = useRef<HTMLDivElement>(null);
  const project = useStore((s) => s.project);
  const c = useStore((s) => s.construction);
  const session = useStore((s) => s.session);
  const select = useStore((s) => s.select);
  const selectAll = useStore((s) => s.selectAll);
  const toggleSelect = useStore((s) => s.toggleSelect);
  const setHovered = useStore((s) => s.setHovered);
  const setZoom = useStore((s) => s.setZoom);
  const setPan = useStore((s) => s.setPan);
  const toggleGrid = useStore((s) => s.toggleGrid);
  const toggleSnap = useStore((s) => s.toggleSnap);
  const toggleStrictPlacement = useStore((s) => s.toggleStrictPlacement);
  const toggleFolded = useStore((s) => s.toggleFolded);
  const setMode = useStore((s) => s.setMode);
  const setWarnOpen = useStore((s) => s.setWarnOpen);
  const setGuides = useStore((s) => s.setGuides);
  const setPar = useStore((s) => s.setPar);
  const addRowAction = useStore((s) => s.addRowAction);
  const swapSides = useStore((s) => s.swapSides);
  const reorderInRow = useStore((s) => s.reorderInRow);
  const moveFree = useStore((s) => s.moveFree);
  const nudgeFree = useStore((s) => s.nudgeFree);
  const relocateToBest = useStore((s) => s.relocateToBest);
  const autoOptimize = useStore((s) => s.autoOptimize);
  const addModule = useStore((s) => s.addModule);
  const addModuleFree = useStore((s) => s.addModuleFree);
  const addModuleOnAnchor = useStore((s) => s.addModuleOnAnchor);
  const snapToAnchor = useStore((s) => s.snapToAnchor);
  const toggleSnapTool = useStore((s) => s.toggleSnapTool);
  const alignSelected = useStore((s) => s.alignSelected);
  const moveToSide = useStore((s) => s.moveToSide);
  const rotate = useStore((s) => s.rotate);
  const duplicate = useStore((s) => s.duplicate);
  const remove = useStore((s) => s.remove);
  const commitParams = useStore((s) => s.commitParams);
  const toast = useStore((s) => s.toast);

  const [ctxMenu, setCtxMenu] = useState<CtxMenuState | null>(null);
  const activeTheme = useMemo(
    () => FABRIC_THEMES.find((x) => x.id === session.fabricTheme) ?? FABRIC_THEMES[0]!,
    [session.fabricTheme],
  );
  const unit = project.settings.unit;

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCtxMenu(null);
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [ctxMenu]);

  const openCtxMenu = (e: MouseEvent, moduleId: string | null): void => {
    e.preventDefault();
    e.stopPropagation();
    const el = wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = clamp(e.clientX - r.left, 8, Math.max(8, r.width - 210));
    const y = clamp(e.clientY - r.top, 8, Math.max(8, r.height - 260));
    if (moduleId && !session.selection.includes(moduleId)) select([moduleId]);
    setCtxMenu({ x, y, moduleId });
  };

  const [size, setSize] = useState({ w: 960, h: 640 });
  const [drag, setDrag] = useState<ActiveDrag | null>(null);
  const [libDrag, setLibDrag] = useState<LibDragPreview | null>(null);
  const [resize, setResize] = useState<ActiveResize | null>(null);
  const [panning, setPanning] = useState<{ startX: number; startY: number; panX: number; panY: number; moved?: boolean } | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);

  const expert = session.mode === 'expert';

  // Canvas-Größe verfolgen
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r && r.width > 0 && r.height > 0) setSize({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Einpassen auf das volle aufgeschlagene Buch inkl. Außen-/Snap-on-Modulen
  const fit = useCallback(
    (user = false) => {
      const margin = 76;
      // Links brauchen Maßlinie und Zeilennamen auch bei eingepasster Ansicht Platz.
      const leftMargin = Math.min(150, size.w * 0.4);
      const rightMargin = 24;
      let minX = 0;
      let minY = normBaseLocalTop(project.base, c.design);
      let maxX = Number(c.book.w);
      let maxY = Number(c.book.h);
      for (const m of c.modules) {
        minX = Math.min(minX, Number(m.seamRect.x));
        minY = Math.min(minY, Number(m.seamRect.y));
        maxX = Math.max(maxX, Number(m.seamRect.x + m.seamRect.w));
        maxY = Math.max(maxY, Number(m.seamRect.y + m.seamRect.h));
      }
      const spanW = Math.max(1, maxX - minX);
      const spanH = Math.max(1, maxY - minY);
      const sx = (size.w - leftMargin - rightMargin) / spanW;
      const sy = (size.h - margin * 2) / spanH;
      const z = clamp(Math.min(sx, sy), 0.35, 3.6);
      setZoom(z, { user });
      setPan(leftMargin + (size.w - leftMargin - rightMargin - spanW * z) / 2 - minX * z, (size.h - spanH * z) / 2 - minY * z);
    },
    [size, project.base, c.design, c.book.w, c.book.h, c.modules, setZoom, setPan],
  );

  // Automatisches Einpassen — aber nur, solange der Nutzer den Zoom noch nicht selbst verstellt hat.
  useEffect(() => {
    if (!session.zoomTouched) fit(false);
  }, [fit, project.id, c.book.w, c.book.h, session.zoomTouched]);

  // Canvas-lokale Tastaturkürzel: Leertaste (Pan) und Alt+Pfeile (strenges Verschieben).
  // Globale Kürzel (Entf, R/Drehen, Esc, Undo/Redo, Duplizieren) liegen zentral in App.tsx,
  // damit kein Tastendruck doppelt (z. B. 2×90° = 180°) ausgelöst wird.
  useEffect(() => {
    const down = (e: KeyboardEvent): void => {
      const state = useStore.getState();
      if (state.pendingDiscard || state.session.startOpen || state.session.helpOpen || state.session.folded) return;
      if (isInteractiveTarget(e.target)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setSpaceDown(true);
      }
      if (e.altKey && session.selection.length >= 1 && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 5 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        nudgeFree(session.selection, dx, dy);
      }
    };
    const up = (e: KeyboardEvent): void => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [session.selection, nudgeFree]);

  const toWorld = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } => {
      const r = wrapRef.current?.getBoundingClientRect();
      if (!r) return { x: 0, y: 0 };
      return {
        x: (clientX - r.left - session.panX) / session.zoom,
        y: (clientY - r.top - session.panY) / session.zoom,
      };
    },
    [session.panX, session.panY, session.zoom],
  );

  // Zoom um den Cursor (im Zugeklappt-Modus normales Scrollen erlauben!)
  const onWheel = (e: WheelEvent): void => {
    if (session.folded) return;
    e.preventDefault();
    const r = wrapRef.current?.getBoundingClientRect();
    if (!r) return;
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      const factor = Math.exp(-e.deltaY * 0.0014);
      const next = clamp(session.zoom * factor, 0.35, 10);
      const cx = e.clientX - r.left;
      const cy = e.clientY - r.top;
      const wx = (cx - session.panX) / session.zoom;
      const wy = (cy - session.panY) / session.zoom;
      setZoom(next, { user: true });
      setPan(cx - wx * next, cy - wy * next);
    }
  };

  // Drag aus der Bibliothek (freie 2D-Vorschau + strenge Auswertung!)
  const onDragOver = (e: DragEvent): void => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (session.folded) return;
    const typeId = getDraggedLibraryModule();
    if (!typeId) return;
    const w = toWorld(e.clientX, e.clientY);
    const def = moduleDef(typeId);
    if (def.exterior) {
      const anchorTarget = resolveAnchorDropTarget(project, typeId, w.x, w.y);
      setLibDrag({ typeId, resolved: null, evaluation: null, anchorTarget });
      setGuides([]);
      return;
    }
    const dim = previewModuleDim(project, typeId);
    const resolved = resolveFreeDropTarget(project, c, w.x - dim.w / 2, w.y - dim.h / 2, {
      movingDim: dim,
      movingTypeId: typeId,
      snap: session.snap,
      gridMm: e.shiftKey ? 1 : session.gridMm,
      allowSwap: false,
    });
    const evaluation = evaluateAddFree(project, typeId, resolved.target, undefined, c);
    // Streng blockiertes Ziel: die Ghost-Vorschau zeigt direkt das Fallback-Ziel,
    // das beim Drop tatsächlich greift — nicht ein „blocked“-Rechteck an der Maus.
    if (session.strictPlacement && !evaluation.allowed) {
      const best = findBestFreePlacement(project, typeId, resolved.target.side, undefined, c);
      if (best.evaluation.allowed) {
        const origin = originFor(best.target.side, best.target.panelId);
        setLibDrag({
          typeId,
          resolved: {
            target: best.target,
            worldX: origin + best.target.xMm,
            worldY: best.target.yMm,
            spineZone: false,
            guides: [],
            snappedX: true,
            snappedY: true,
          },
          evaluation: best.evaluation,
        });
        setGuides([]);
        return;
      }
    }
    setLibDrag({ typeId, resolved, evaluation });
    if (session.snap) {
      setGuides(resolved.guides.map((g) => ({ axis: g.axis, at: g.pos })));
    }
  };

  const onDragLeave = (e: DragEvent): void => {
    if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setLibDrag(null);
      setGuides([]);
    }
  };

  const onDrop = (e: DragEvent): void => {
    e.preventDefault();
    const raw = e.dataTransfer.getData('application/x-module') || e.dataTransfer.getData('text/plain') || getDraggedLibraryModule() || '';
    clearDraggedLibraryModule();
    setLibDrag(null);
    setGuides([]);
    if (!raw || !isValidModuleTypeId(raw)) return;
    if (session.folded) {
      addModule(raw);
      return;
    }
    const w = toWorld(e.clientX, e.clientY);
    if (moduleDef(raw).exterior) {
      const anchorTarget = resolveAnchorDropTarget(project, raw, w.x, w.y);
      if (anchorTarget) {
        addModuleOnAnchor(raw, anchorTarget.anchor.id);
      } else {
        addModule(raw);
      }
      return;
    }
    const dim = previewModuleDim(project, raw);
    const resolved = resolveFreeDropTarget(project, c, w.x - dim.w / 2, w.y - dim.h / 2, {
      movingDim: dim,
      movingTypeId: raw,
      snap: session.snap,
      gridMm: e.shiftKey ? 1 : session.gridMm,
      allowSwap: false,
    });
    const ev = evaluateAddFree(project, raw, resolved.target, undefined, c);
    if (session.strictPlacement && !ev.allowed) {
      // Blockiertes Ziel: automatisch nächsten freien 2D-Platz wählen — mit
      // GENAU EINEM Info-Toast (kein zusätzlicher place.rejected mehr).
      const best = findBestFreePlacement(project, raw, resolved.target.side, undefined, c);
      if (best.evaluation.allowed) {
        const placed = addModuleFree(raw, best.target);
        if (placed.id) {
          const sideName = best.target.side === 'right' ? t('side.right') : t('side.left');
          toast(t('place.autoFallback', { seite: sideName, zeile: `${best.target.xMm}/${best.target.yMm} mm` }), 'info');
          return;
        }
      }
      // Kein gültiger Fallback möglich: einmalig und ehrlich blockiert melden.
      const reason = t(ev.reasonKey, ev.reasonValues);
      toast(t('place.rejected', { grund: reason }), 'error');
      return;
    }
    addModuleFree(raw, resolved.target);
  };

  // Canvas-Hintergrund: Klick hebt Auswahl auf, Leertaste/mittlere Maustaste pannt.
  //
  // Touch (#78): Ein Finger auf der leeren Fläche pannt die Arbeitsfläche; erst
  // wenn sich der Finger bewegt, wird daraus eine Geste. Ein reiner Tipp hebt
  // die Auswahl auf. Ohne diesen Pfad war der Canvas auf Touch-Geräten nur
  // über die Zoom-Knöpfe navigierbar.
  const onBgDown = (e: PointerEvent): void => {
    if (document.activeElement instanceof HTMLElement && isInteractiveTarget(document.activeElement)) {
      document.activeElement.blur();
    }
    if (e.button === 1 || spaceDown || e.pointerType === 'touch') {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      setPanning({ startX: e.clientX, startY: e.clientY, panX: session.panX, panY: session.panY, moved: false });
      if (e.pointerType === 'touch') return; // Auswahl erst beim Loslassen (Tap) aufheben
      return;
    }
    select([]);
  };

  const onBgMove = (e: PointerEvent): void => {
    if (!panning) return;
    const dx = e.clientX - panning.startX;
    const dy = e.clientY - panning.startY;
    if (!panning.moved && Math.hypot(dx, dy) < 4) return;
    if (!panning.moved) panning.moved = true;
    setPan(panning.panX + dx, panning.panY + dy);
  };

  const onBgUp = (e: PointerEvent): void => {
    // Ein Tap auf die leere Fläche hebt die Auswahl auf; ein Pan nicht.
    if (e.pointerType === 'touch' && panning && !panning.moved) select([]);
    setPanning(null);
  };

  // Modul-Drag (freie 2D-Positionierung + Magnet-Guides + Falz-Schutz + strenges Gate)
  const startModDrag = (e: PointerEvent, id: string, origRect: Rect): void => {
    e.stopPropagation();
    if (document.activeElement instanceof HTMLElement && isInteractiveTarget(document.activeElement)) {
      document.activeElement.blur();
    }
    if (spaceDown || e.button !== 0) return;
    if (e.shiftKey) {
      toggleSelect(id);
      return;
    }
    if (!session.selection.includes(id)) select([id]);
    const inst = project.modules.find((m) => m.id === id);
    if (inst?.locked) {
      toast(t('place.lockedBlocked'), 'info');
      return;
    }
    // Der Zeiger wird am SVG-Wrapper gefangen, nicht am Modul: bei einem
    // echten Touch-Drag verlässt der Finger schnell das kleine Modulrechteck,
    // und ein Seitenwechsel (links ↔ rechts) liegt fast immer außerhalb davon.
    // Touch: ein Drag darf kein Sheet öffnen, das die Geste verdeckt (#78).
    if (e.pointerType === 'touch') useStore.getState().setAutoPropsSuppressed(true);
    const captureEl = wrapRef.current;
    if (captureEl) {
      try {
        captureEl.setPointerCapture(e.pointerId);
      } catch {
        // Einige ältere WebViews kennen die Methode nicht — Geste funktioniert trotzdem.
      }
    }
    const w = toWorld(e.clientX, e.clientY);
    setDrag({
      id,
      startX: e.clientX,
      startY: e.clientY,
      origX: origRect.x,
      origY: origRect.y,
      grabOffsetX: w.x - origRect.x,
      grabOffsetY: w.y - origRect.y,
      dx: 0,
      dy: 0,
      moved: false,
      resolved: null,
      evaluation: null,
    });
  };

  const moveModDrag = (e: PointerEvent, origRect: Rect): void => {
    if (!drag) return;
    const dx = (e.clientX - drag.startX) / session.zoom;
    const dy = (e.clientY - drag.startY) / session.zoom;
    const moved = drag.moved || Math.hypot(dx, dy) > 3;
    if (!moved) return;

    const w = toWorld(e.clientX, e.clientY);
    const inst = project.modules.find((m) => m.id === drag.id);
    if (inst && moduleDef(inst.typeId).exterior) {
      const anchorTarget = resolveAnchorDropTarget(project, inst.typeId, w.x, w.y);
      setDrag({ ...drag, dx, dy, moved: true, resolved: null, evaluation: null, anchorTarget });
      setGuides([]);
      return;
    }
    const rawX = w.x - drag.grabOffsetX;
    const rawY = w.y - drag.grabOffsetY;
    const resolved = resolveFreeDropTarget(project, c, rawX, rawY, {
      excludeModuleId: drag.id,
      movingDim: { w: origRect.w, h: origRect.h },
      movingTypeId: inst?.typeId,
      movingParams: inst?.params,
      movingRotation: inst?.rotation,
      snap: session.snap,
      gridMm: e.shiftKey ? 1 : session.gridMm,
    });
    const evaluation = evaluateMoveFree(project, drag.id, resolved.target, c);

    setDrag({ ...drag, dx, dy, moved: true, resolved, evaluation });
    if (session.snap) {
      setGuides(resolved.guides.map((g) => ({ axis: g.axis, at: g.pos })));
    } else {
      setGuides([]);
    }
  };

  const endModDrag = (): void => {
    if (!drag) return;
    const { id, moved, resolved, anchorTarget } = drag;
    setDrag(null);
    setGuides([]);
    if (!moved) {
      // Touch-Tap auf ein Modul: Auswahl entsteht hier (nicht beim Start),
      // damit ein Drag kein Sheet aufreißt. Ein Tap öffnet das Sheet bewusst.
      useStore.getState().setAutoPropsSuppressed(false);
      return;
    }
    if (anchorTarget) {
      snapToAnchor(id, anchorTarget.anchor.id);
      return;
    }
    if (!resolved) return;
    // Mehrfachauswahl: alle selektierten Module um denselben Versatz mitbewegen
    // (gleiche Seite wie das gezogene Modul → Delta; Seitenwechsel → nur das eine).
    const sel = session.selection;
    if (sel.length > 1 && sel.includes(id)) {
      const inst = project.modules.find((m) => m.id === id);
      const cur = c.modules.find((m) => m.instanceId === id);
      if (inst && cur && resolved.target.side === inst.side) {
        const origin = originFor(inst.side, inst.panelId);
        const dx = resolved.target.xMm - Math.round(cur.rect.x - origin);
        const dy = resolved.target.yMm - Math.round(cur.rect.y);
        if (dx !== 0 || dy !== 0) {
          nudgeFree(sel, dx, dy);
          return;
        }
      }
    }
    // EIN atomarer Undo-Schritt mit strenger 2D-Prüfung!
    moveFree(id, resolved.target);
  };

  // Größen-Griffe (Live-Vorschau ohne Undo-Flut, 1 atomarer Commit bei Loslassen!)
  const startResize = (e: PointerEvent, id: string, axis: 'w' | 'h'): void => {
    e.stopPropagation();
    const inst = project.modules.find((m) => m.id === id);
    if (!inst) return;
    if (inst.locked) {
      toast(t('place.lockedBlocked'), 'info');
      return;
    }
    const def = moduleDef(inst.typeId);
    const swapped = inst.rotation % 180 === 90;
    const wantW = swapped ? axis === 'h' : axis === 'w';
    const key = wantW ? widthFieldKey(def) : heightFieldKey(def);
    if (!key) return;
    const field = def.fields.find((f) => f.key === key);
    if (!field || field.derived || field.min === undefined || field.max === undefined) return;
    const startVal = Number(inst.params[key] ?? def.defaults[key] ?? 60);
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const nextParams = { ...inst.params, [key]: startVal };
    const evaluation = evaluateResize(project, id, nextParams, c);
    setResize({
      id,
      axis,
      key,
      min: field.min,
      max: field.max,
      step: Math.max(1, field.step ?? 1),
      // M07: Höhe = min(90, laenge/2) — der Höhen-Griff muss laenge 2:1 ändern
      scale: (wantW ? (def.widthScale ?? 1) : (def.heightScale ?? 1)),
      startClient: axis === 'w' ? e.clientX : e.clientY,
      startVal,
      currentVal: startVal,
      params: nextParams,
      evaluation,
    });
  };

  const moveResize = (e: PointerEvent): void => {
    if (!resize) return;
    const delta = ((resize.axis === 'w' ? e.clientX : e.clientY) - resize.startClient) / session.zoom;
    const raw = resize.startVal + delta * resize.scale;
    // Schrittweite kommt aus dem Feld (z. B. step 5 bei M07.laenge), nie hartkodiert
    const stepped = Math.round(raw / resize.step) * resize.step;
    const clampedVal = clamp(stepped, resize.min, resize.max);
    if (clampedVal === resize.currentVal) return;
    const nextParams: Params = { ...resize.params, [resize.key]: clampedVal };
    const evaluation = evaluateResize(project, resize.id, nextParams, c);
    setResize({ ...resize, currentVal: clampedVal, params: nextParams, evaluation });
  };

  const endResize = (): void => {
    if (!resize) return;
    const { id, currentVal, startVal, params, evaluation } = resize;
    setResize(null);
    if (currentVal === startVal) return;
    if (session.strictPlacement && !evaluation.allowed) {
      const reason = t(evaluation.reasonKey, evaluation.reasonValues);
      toast(t('place.rejected', { grund: reason }), 'error');
      return;
    }
    commitParams(id, params);
  };

  // Pointer-Cancel (Touch-Abbruch, Browser-Geste, LostPointerCapture): sauber
  // aufräumen OHNE zu committen — sonst landet ein halb gezogener Stand im Undo.
  const cancelModDrag = (): void => {
    setDrag(null);
    setGuides([]);
  };
  const cancelResize = (): void => setResize(null);

  // Aktive Live-Evaluation (entweder Modul-Drag oder Bibliothek-Drag)
  const activeEval: PlacementEvaluation | null = drag?.moved ? drag.evaluation : (libDrag?.evaluation ?? null);
  const activeResolved: ResolvedFreeDropTarget | null = drag?.moved ? drag.resolved : (libDrag?.resolved ?? null);
  const activeGuides: readonly SnapGuide[] = activeResolved?.guides ?? [];

  // Reflow-Offset-Map für Nachbarmodule während Drag/Resize
  const reflowOffsets = useMemo(() => {
    const map = new Map<string, { dx: number; dy: number }>();
    const list = activeEval?.shiftedModules ?? resize?.evaluation.shiftedModules ?? [];
    for (const s of list) {
      map.set(s.id, { dx: s.to.x - s.from.x, dy: s.to.y - s.from.y });
    }
    return map;
  }, [activeEval, resize]);

  // Fehler-/Warn-Status pro Modul (für Statuspunkte direkt auf dem Canvas)
  const moduleSeverity = useMemo(() => {
    const map = new Map<string, 'error' | 'warn'>();
    for (const f of c.findings) {
      if (f.subject.kind !== 'module') continue;
      const cur = map.get(f.subject.id);
      if (f.severity === 'error') map.set(f.subject.id, 'error');
      else if (f.severity === 'warn' && cur !== 'error') map.set(f.subject.id, 'warn');
    }
    return map;
  }, [c.findings]);

  // Geometrie der gewählten Grundform (Single Source of Truth aus c.design)
  const normBase = normalizeBase(project.base);
  const fDef = formDef(normBase.form);
  const dView = c.design;
  const flapW = dView.faceW;
  const flapH = dView.faceH;
  const spine = dView.spineW;
  const rightOrigin = dView.rightOrigin;
  const bookW = c.book.w;
  const bookH = c.book.h;
  const seamMargin = PRACTICE.edgeMarginMm;
  const displayCornerR = normBase.form === 'cosmetic' ? Math.min(normBase.cornerRadiusMm || Math.round(Math.min(flapW * 0.22, flapH * 0.45)), flapW / 2, flapH / 2) : normBase.cornerRadiusMm;
  const fullPath = roundedRectPath(c.book, displayCornerR);

  // Innenflächen (Regression C/D): panelbasiert JEDE Fläche als eigenes
  // Rechteck (auch mittlere Panels), sonst die beiden Innenflächen — ohne
  // rechte Hälfte (Einzelmatte) gibt es nur EINE Fläche (keine Phantomfläche).
  const panelList = panelChannels(normBase);
  const rightHalfExists = rightOrigin < bookW - 0.5;
  interface FaceRect extends Rect {
    readonly key: string;
    readonly label: string;
  }
  const faceRects: readonly FaceRect[] = panelList
    ? panelList.map((ch) => ({ key: ch.id, label: ch.name, x: ch.xMm, y: 0, w: ch.widthMm, h: ch.heightMm } as FaceRect))
    : rightHalfExists
      ? [
          { key: 'left', label: t('design.leftFace'), x: 0, y: 0, w: flapW, h: flapH } as FaceRect,
          { key: 'right', label: t('design.rightFace'), x: rightOrigin, y: 0, w: flapW, h: flapH } as FaceRect,
        ]
      : [{ key: 'left', label: t('design.leftFace'), x: 0, y: 0, w: flapW, h: flapH } as FaceRect];

  // Modulbelegung je Fläche (leere-Fläche-Hinweise)
  const channelKeyOfMod = (m: { readonly side: 'left' | 'right'; readonly panelId?: string }): string => {
    if (!panelList) return rightHalfExists ? m.side : 'left';
    if (m.panelId && panelList.some((ch) => ch.id === m.panelId)) return m.panelId;
    return panelList[m.side === 'right' ? panelList.length - 1 : 0]!.id;
  };
  const modCountByKey = new Map<string, number>();
  for (const m of c.modules) {
    if (m.exterior) continue;
    const k = channelKeyOfMod(m);
    modCountByKey.set(k, (modCountByKey.get(k) ?? 0) + 1);
  }
  const totalInteriorMods = c.modules.filter((m) => !m.exterior).length;
  // Auslastung je FLÄCHE (Regression C): schlimmste Zeile der Fläche — eine
  // volle/knappe Mittelfläche darf nie hinter einer Gesamtanzeige verschwinden.
  const faceFillByKey = new Map<string, number>();
  for (const r of c.rows) {
    for (const f of r.channelFills) {
      faceFillByKey.set(f.key, Math.max(faceFillByKey.get(f.key) ?? 0, f.fillPct));
    }
  }

  /** Weltursprung der Fläche eines Moduls/Targets (flächenrelativ, Regression C). */
  const originFor = (side: 'left' | 'right', panelId?: string): number => {
    if (panelList) {
      if (panelId) {
        const hit = panelList.find((ch) => ch.id === panelId);
        if (hit) return hit.xMm;
      }
      return panelList[side === 'right' ? panelList.length - 1 : 0]!.xMm;
    }
    return side === 'right' && rightHalfExists ? rightOrigin : 0;
  };
  const widthFor = (side: 'left' | 'right', panelId?: string): number => {
    if (panelList) {
      if (panelId) {
        const hit = panelList.find((ch) => ch.id === panelId);
        if (hit) return hit.widthMm;
      }
      return panelList[side === 'right' ? panelList.length - 1 : 0]!.widthMm;
    }
    return flapW;
  };
  const heightFor = (side: 'left' | 'right', panelId?: string): number => {
    if (panelList) {
      if (panelId) {
        const hit = panelList.find((ch) => ch.id === panelId);
        if (hit) return hit.heightMm;
      }
      return panelList[side === 'right' ? panelList.length - 1 : 0]!.heightMm;
    }
    return flapH;
  };

  // Kontextleiste für einzelnes selektiertes Modul
  const selectedMod = session.selection.length === 1 ? c.modules.find((m) => m.instanceId === session.selection[0]) : undefined;
  const selectedInst = selectedMod ? project.modules.find((m) => m.id === selectedMod.instanceId) : undefined;
  const selectedRepair = useMemo(() => {
    if (!selectedInst || selectedInst.locked || selectedMod?.exterior) return null;
    return suggestRepairMove(project, selectedInst.id, c);
  }, [project, selectedInst, selectedMod?.exterior, c]);

  const activeAnchorTypeId: ModuleTypeId | null =
    (drag?.moved && drag.anchorTarget ? project.modules.find((m) => m.id === drag.id)?.typeId : undefined) ??
    (libDrag?.anchorTarget ? libDrag.typeId : undefined) ??
    (selectedMod?.exterior ? selectedMod.typeId : null);
  const compatAnchorIds = useMemo(() => {
    if (!activeAnchorTypeId) return new Set<string>();
    return new Set(compatibleAnchorsForModule(project, activeAnchorTypeId).map((a) => a.id));
  }, [project, activeAnchorTypeId]);
  const hoveredAnchorId = drag?.anchorTarget?.anchor.id ?? libDrag?.anchorTarget?.anchor.id ?? null;
  const showAnchors = Boolean(session.snapToolActive || activeAnchorTypeId);

  const activeAnchorTarget: ResolvedAnchorDropTarget | null =
    (drag?.moved ? drag.anchorTarget : undefined) ?? libDrag?.anchorTarget ?? null;
  const activeAnchorGhost = useMemo(() => {
    if (!activeAnchorTarget || !activeAnchorTypeId) return null;
    const movingInst = drag?.moved ? project.modules.find((m) => m.id === drag.id) : undefined;
    const baseDim = previewModuleDim(project, activeAnchorTypeId, movingInst?.params);
    const rot = movingInst?.rotation ?? 0;
    const rawDim = rot % 180 === 90 ? { w: baseDim.h, h: baseDim.w } : baseDim;
    const isVert =
      activeAnchorTarget.anchor.edge === 'fore-left' ||
      activeAnchorTarget.anchor.edge === 'fore-right' ||
      activeAnchorTarget.anchor.edge === 'wrap';
    const autoTranspose = activeAnchorTypeId === 'M20' && isVert && rot % 180 === 0;
    const effDim = autoTranspose ? { w: mm(rawDim.h), h: mm(rawDim.w) } : { w: mm(rawDim.w), h: mm(rawDim.h) };
    const ext = computeExteriorPlacement(activeAnchorTarget.anchor, effDim, dView, 0);
    return {
      rect: ext.placedRect,
      anchor: activeAnchorTarget.anchor,
      compatible: activeAnchorTarget.compatible,
    };
  }, [activeAnchorTarget, activeAnchorTypeId, drag, project, dView]);

  // Schwebendes Live-HUD für Drag & Resize (in Bildschirmkoordinaten)
  const hudPlacement = useMemo(() => {
    if (resize && resize.evaluation.projectedRect) {
      const r = resize.evaluation.projectedRect;
      const sx = session.panX + (r.x + r.w / 2) * session.zoom;
      const sy = session.panY + r.y * session.zoom - 14;
      const reason = t(resize.evaluation.reasonKey, resize.evaluation.reasonValues);
      const label =
        resize.evaluation.verdict === 'blocked'
          ? t('place.resizeBlocked', { w: Math.round(r.w), h: Math.round(r.h), grund: reason })
          : resize.evaluation.verdict === 'tight' || resize.evaluation.verdict === 'warn'
            ? t('place.resizeTight', { w: Math.round(r.w), h: Math.round(r.h) })
            : t('place.resizeOk', { w: Math.round(r.w), h: Math.round(r.h) });
      return {
        x: clamp(sx, 110, size.w - 110),
        y: clamp(sy, 44, size.h - 72),
        verdict: resize.evaluation.verdict,
        headline: label,
        sub: null as string | null,
        scoreDelta: resize.evaluation.scoreDelta,
      };
    }
    if (activeAnchorGhost) {
      const r = activeAnchorGhost.rect;
      const sx = session.panX + (r.x + r.w / 2) * session.zoom;
      const sy = session.panY + r.y * session.zoom - 16;
      return {
        x: clamp(sx, 130, size.w - 130),
        y: clamp(sy, 48, size.h - 76),
        verdict: (activeAnchorGhost.compatible ? 'valid' : 'blocked') as PlacementEvaluation['verdict'],
        headline: t(activeAnchorGhost.anchor.labelKey),
        sub: activeAnchorGhost.compatible ? t('anchor.badge') : t('anchor.incompatible'),
        scoreDelta: 0,
      };
    }
    if (activeEval && activeResolved && activeEval.projectedRect) {
      const r = activeEval.projectedRect;
      const sx = session.panX + (r.x + r.w / 2) * session.zoom;
      const sy = session.panY + r.y * session.zoom - 16;
      const sideLabel = activeResolved.target.side === 'right' ? t('side.right') : t('side.left');
      const coordLabel = `X ${Math.round(activeResolved.target.xMm)} · Y ${Math.round(activeResolved.target.yMm)} mm`;
      return {
        x: clamp(sx, 130, size.w - 130),
        y: clamp(sy, 48, size.h - 76),
        verdict: activeEval.verdict,
        headline: `${sideLabel} · ${coordLabel}`,
        sub: t(activeEval.reasonKey, activeEval.reasonValues),
        scoreDelta: activeEval.scoreDelta,
      };
    }
    return null;
  }, [activeAnchorGhost, activeEval, activeResolved, resize, session.panX, session.panY, session.zoom, size.w, size.h]);

  return (
    <div
      className={`canvas-wrap canvas-scroll${panning || spaceDown ? ' panning' : ''}`}
      ref={wrapRef}
      onWheel={onWheel}
      /* Modul-Drag fängt den Zeiger am Wrapper (Seitenwechsel), also müssen
         Pointer-Events hier ankommen — auf Tablets liegt der Canvas unter dem
         Finger, nicht unter der Maus. Ohne diese Weiterleitung endet ein
         echter Touch-Drag nach dem ersten `pointermove`. */
      onPointerMove={(e) => {
        if (!drag) return;
        const cur = c.modules.find((m) => m.instanceId === drag.id);
        if (cur) moveModDrag(e, cur.rect);
      }}
      onPointerUp={endModDrag}
      onPointerCancel={cancelModDrag}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {/* Ruhiger Studio-Titel oben links + Qualitäts-Abzeichen oben rechts */}
      <div className="design-chrome">
        <div className="design-title-pill" aria-hidden="true">
          <span>{session.folded ? t('folded.title') : normBase.form === 'book' ? t('design.openBook') : t(fDef.nameKey)}</span>
          <span className="pill-dim">
            {unit === 'cm' ? `${fmtMm(flapW, 'cm')} × ${fmtMm(flapH, 'cm')}` : `${flapW} × ${flapH} mm`}
          </span>
        </div>
        <div className="canvas-top-hud">
          <QualityBadge evaluation={c.evaluation} onClick={() => setWarnOpen(!session.warnOpen)} />
        </div>
      </div>
      {!session.folded ? (
        <div className="canvas-legend-pill" aria-hidden="true">
          <span className="legend-item">
            <span className="legend-swatch net" />
            {t('canvas.legend.net')}
          </span>
          <span className="legend-item">
            <span className="legend-swatch seam" />
            {t('canvas.legend.seam')}
          </span>
          <span className="legend-item">
            <span className="legend-swatch reinf" />
            {t('canvas.legend.reinf')}
          </span>
        </div>
      ) : null}

      {session.folded ? (
        <Suspense fallback={null}>
          <FoldedPreview />
        </Suspense>
      ) : (
      <svg
        className="canvas-svg"
        width={size.w}
        height={size.h}
        onPointerDown={onBgDown}
        onPointerMove={onBgMove}
        onPointerUp={onBgUp}
        onPointerCancel={() => setPanning(null)}
        onContextMenu={(e) => openCtxMenu(e, null)}
        /* Kein `role="img"`: Das SVG enthält fokussierbare, bedienbare Module
           (`g[role="button"]`). Ein Bild mit interaktiven Nachkommen ist eine
           ungültige ARIA-Struktur (#84) — und für Screenreader falsch, weil
           sie die Module sonst nicht als Bedienelemente ankündigen. */
        role="group"
        aria-label={`${t('design.openBook')}: ${project.name}, ${flapW} × ${flapH} mm`}
      >
        <defs>
          <pattern id="grid-sm" width={session.gridMm} height={session.gridMm} patternUnits="userSpaceOnUse">
            <path d={`M ${session.gridMm} 0 L 0 0 0 ${session.gridMm}`} fill="none" stroke="rgba(42,37,33,.045)" strokeWidth={0.4 / session.zoom} />
          </pattern>
          <pattern id="grid-lg" width={session.gridMm * 5} height={session.gridMm * 5} patternUnits="userSpaceOnUse">
            <rect width={session.gridMm * 5} height={session.gridMm * 5} fill="url(#grid-sm)" />
            <path
              d={`M ${session.gridMm * 5} 0 L 0 0 0 ${session.gridMm * 5}`}
              fill="none"
              stroke="rgba(42,37,33,.085)"
              strokeWidth={0.6 / session.zoom}
            />
          </pattern>
          <linearGradient id="linen-left" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={activeTheme.inner} />
            <stop offset="86%" stopColor={activeTheme.outer} />
            <stop offset="100%" stopColor={activeTheme.edge} />
          </linearGradient>
          <linearGradient id="linen-right" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={activeTheme.edge} />
            <stop offset="14%" stopColor={activeTheme.outer} />
            <stop offset="100%" stopColor={activeTheme.inner} />
          </linearGradient>
          <linearGradient id="spine-crease" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="rgba(42,37,33,0.11)" />
            <stop offset="35%" stopColor="rgba(42,37,33,0.03)" />
            <stop offset="50%" stopColor="rgba(255,255,255,0.28)" />
            <stop offset="65%" stopColor="rgba(42,37,33,0.03)" />
            <stop offset="100%" stopColor="rgba(42,37,33,0.11)" />
          </linearGradient>
          <pattern id="hazard-stripe" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(181, 56, 56, 0.28)" strokeWidth="2.2" />
          </pattern>
          <filter id="book-drop" x="-6%" y="-6%" width="112%" height="114%">
            <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#2A2521" floodOpacity="0.11" />
          </filter>
          <filter id="mod-elev" x="-8%" y="-8%" width="116%" height="120%">
            <feDropShadow dx="0" dy="1" stdDeviation="1.4" floodColor="#2A2521" floodOpacity="0.09" />
          </filter>
        </defs>

        <g transform={`translate(${session.panX}, ${session.panY}) scale(${session.zoom})`}>
          {/* Raster — nur im erweiterten Modus sichtbar */}
          {expert && session.grid ? <rect x={-1600} y={-1600} width={4400} height={4400} fill="url(#grid-lg)" /> : null}

          {/* Grundform: das volle aufgeschlagene Mäppchen mit taktiler Tiefe */}
          <path d={fullPath} className="book-outer" filter="url(#book-drop)" />
          {faceRects.map((fr, i) => (
            <path
              key={`face-${fr.key}`}
              d={roundedRectPath(fr, displayCornerR)}
              fill={`url(#${i % 2 === 0 ? 'linen-left' : 'linen-right'})`}
              className="flap-surface"
            />
          ))}
          {faceRects.map((fr) => (
            <rect
              key={`edge-${fr.key}`}
              x={fr.x}
              y={fr.y}
              width={fr.w}
              height={fr.h}
              rx={project.base.cornerRadiusMm}
              className="atelier-edge"
              pointerEvents="none"
            />
          ))}
          {expert ? <path d={fullPath} className="flap-outline" vectorEffect="non-scaling-stroke" /> : null}

          {/* Automatische Falzkanten bei Falt-Etuis (lineare Panel-Verbindung) */}
          {c.panelLayout.foldLines.map((fl) => (
            <g key={`fold-${fl.index}`} className="fold-line-group" pointerEvents="none">
              <line
                x1={fl.xMm}
                y1={4}
                x2={fl.xMm}
                y2={fl.heightMm - 4}
                stroke="var(--accent, #2563eb)"
                strokeWidth={1.2}
                strokeDasharray="4 3"
                vectorEffect="non-scaling-stroke"
              />
              <text
                x={fl.xMm}
                y={12}
                textAnchor="middle"
                fontSize={7}
                fill="var(--accent, #2563eb)"
              >
                {t('panels.foldLine')}
              </text>
            </g>
          ))}

          {/* Subtile Atelier-Steppnaht als Nutzflächen-Rahmen */}
          {faceRects.map((fr) => (
            <rect
              key={`stitch-${fr.key}`}
              x={fr.x + seamMargin}
              y={seamMargin}
              width={Math.max(0, fr.w - 2 * seamMargin)}
              height={Math.max(0, fr.h - 2 * seamMargin)}
              rx={Math.max(0, project.base.cornerRadiusMm - seamMargin)}
              className="usable-stitch"
              vectorEffect="non-scaling-stroke"
            />
          ))}

          {/* Beschriftung der Innenflächen oben außerhalb des Stoffes */}
          {panelList
            ? faceRects.map((fr, i) => (
                <text
                  key={`ft-${fr.key}`}
                  x={fr.x + fr.w / 2}
                  y={-10}
                  textAnchor="middle"
                  className="face-title"
                  style={{ fontSize: 10.5 / session.zoom }}
                >
                  {size.w <= 560
                    ? panelList.length === 1
                      ? t('side.left')
                      : i === 0
                        ? t('side.left')
                        : i === faceRects.length - 1
                          ? t('side.right')
                          : fr.label
                    : fr.label}
                  {` · ${faceFillByKey.get(fr.key) ?? 0} %`}
                </text>
              ))
            : (
              <>
                <text x={flapW / 2} y={-10} textAnchor="middle" className="face-title" style={{ fontSize: 10.5 / session.zoom }}>
                  {size.w <= 560 ? t('side.left') : normBase.form === 'book' ? t('design.leftFace') : t(dView.faceLeftKey)}
                </text>
                {rightHalfExists ? (
                  <text x={rightOrigin + flapW / 2} y={-10} textAnchor="middle" className="face-title" style={{ fontSize: 10.5 / session.zoom }}>
                    {size.w <= 560 ? t('side.right') : normBase.form === 'book' ? t('design.rightFace') : t(dView.faceRightKey)}
                  </text>
                ) : null}
              </>
            )}

          {/* Formspezifische Konstruktions-Elemente: Stirndeckel (Zylinder/Prisma), Klappe (Überschlag), Trennwände, RV-Raupen */}
          {normBase.form === 'flap-snap' ? (() => {
            const fh = flapHeight(flapW, flapH);
            const art = optStr(normBase.options, 'klappe', 'rund');
            const flapPath =
              art === 'gerade'
                ? `M 0 0 V ${-fh} H ${flapW} V 0 Z`
                : art === 'spitz'
                  ? `M 0 0 V ${-Math.round(fh * 0.35)} L ${flapW / 2} ${-fh} L ${flapW} ${-Math.round(fh * 0.35)} V 0 Z`
                  : `M 0 0 V ${-Math.max(0, fh - flapW / 2)} Q ${flapW / 2} ${-fh * 1.25} ${flapW} ${-Math.max(0, fh - flapW / 2)} V 0 Z`;
            return (
              <g className="form-flap-extension" pointerEvents="none">
                <path d={flapPath} fill={activeTheme.outer} stroke="#8c8170" strokeWidth={1 / session.zoom} />
                <line x1={0} y1={0} x2={flapW} y2={0} className="fold-crease" vectorEffect="non-scaling-stroke" />
              </g>
            );
          })() : null}

          {dView.caps.map((cap, ci) => {
            const cx = ci === 0 ? -cap.w / 2 - 18 : bookW + cap.w / 2 + 18;
            const cy = flapH / 2;
            return (
              <g key={`cap-${ci}`} className="form-cap-preview" pointerEvents="none">
                {cap.shape === 'circle' ? (
                  <circle cx={cx} cy={cy} r={cap.w / 2} fill={activeTheme.outer} stroke="#8c8170" strokeWidth={1 / session.zoom} strokeDasharray={`${4 / session.zoom} ${2 / session.zoom}`} />
                ) : (
                  <polygon
                    points={`${cx},${cy - cap.h / 2} ${cx + cap.w / 2},${cy + cap.h / 2} ${cx - cap.w / 2},${cy + cap.h / 2}`}
                    fill={activeTheme.outer}
                    stroke="#8c8170"
                    strokeWidth={1 / session.zoom}
                    strokeDasharray={`${4 / session.zoom} ${2 / session.zoom}`}
                  />
                )}
                {ci === 0 ? (
                  <text x={cx} y={cy + cap.h / 2 + 12 / session.zoom} textAnchor="middle" className="face-title" style={{ fontSize: 9 / session.zoom }}>
                    {t(cap.labelKey)} ({cap.count}×)
                  </text>
                ) : null}
              </g>
            );
          })}

          {dView.zipEdges.map((ze) =>
            ze === 'top' ? (
              <g key="zip-top" className="form-zip-edge" data-zip-edge="top" pointerEvents="none">
                <line x1={6} y1={0} x2={flapW - 6} y2={0} className="zip-line" vectorEffect="non-scaling-stroke" />
                <line x1={rightOrigin + 6} y1={0} x2={bookW - 6} y2={0} className="zip-line" vectorEffect="non-scaling-stroke" />
              </g>
            ) : ze === 'fore' ? (
              <g key="zip-fore" className="form-zip-edge" data-zip-edge="fore" pointerEvents="none">
                <line x1={0} y1={6} x2={0} y2={bookH - 6} className="zip-line" vectorEffect="non-scaling-stroke" />
                <line x1={bookW} y1={6} x2={bookW} y2={bookH - 6} className="zip-line" vectorEffect="non-scaling-stroke" />
              </g>
            ) : ze === 'perimeter' ? (
              <path key="zip-perim" data-zip-edge="perimeter" d={fullPath} fill="none" className="zip-line" vectorEffect="non-scaling-stroke" pointerEvents="none" />
            ) : null,
          )}

          {/* Bund / Falz / Bodentiefe in der Mitte (mit Warnhervorhebung bei Drag über dem Falz) */}
          {spine > 0 ? (
            <g className={`spine-group${activeResolved?.spineZone ? ' spine-blocked' : ''}`}>
              <rect x={flapW} y={0} width={spine} height={flapH} fill="url(#spine-crease)" className="spine-band" />
              <line x1={flapW} y1={0} x2={flapW} y2={flapH} className="fold-crease" vectorEffect="non-scaling-stroke" />
              <line x1={rightOrigin} y1={0} x2={rightOrigin} y2={flapH} className="fold-crease" vectorEffect="non-scaling-stroke" />
              <line x1={flapW + spine / 2} y1={0} x2={flapW + spine / 2} y2={flapH} className="fold-center" vectorEffect="non-scaling-stroke" />
              {normBase.form === 'compartment' ? (() => {
                const nDiv = optNum(normBase.options, 'trenner', 1);
                return Array.from({ length: nDiv }, (_, di) => {
                  const dx = flapW + ((di + 1) * spine) / (nDiv + 1);
                  return <line key={`div-${di}`} x1={dx} y1={4} x2={dx} y2={flapH - 4} className="divide-line" vectorEffect="non-scaling-stroke" />;
                });
              })() : null}
              <text
                x={flapW + spine / 2}
                y={flapH + 14 / session.zoom}
                textAnchor="middle"
                className={`atelier-fold-label fold-label${activeResolved?.spineZone ? ' warn' : ''}`}
                style={{ fontSize: 9.5 / session.zoom }}
              >
                {activeResolved?.spineZone
                  ? t('place.spine')
                  : `${normBase.form === 'book' ? t('canvas.fold') : t(dView.spineKey)} · ${fmtMm(spine, project.settings.unit)}`}
              </text>
            </g>
          ) : panelList ? null : (
            <line x1={flapW} y1={0} x2={flapW} y2={flapH} className="fold-center" vectorEffect="non-scaling-stroke" />
          )}

          {/* RV an der linken Bundkante (Dreiecks-Mäppchen). Liegt auf der Falz und
              wird deshalb nach dem Bund gezeichnet, damit die Raupe sichtbar bleibt. */}
          {dView.zipEdges.includes('spine-left') ? (
            <g className="form-zip-edge" data-zip-edge="spine-left" pointerEvents="none">
              <line x1={flapW} y1={6} x2={flapW} y2={flapH - 6} className="zip-line" vectorEffect="non-scaling-stroke" />
            </g>
          ) : null}

          {/* Einladender Hinweis auf leere Flächen (wenn andere Flächen Module tragen) */}
          {!activeEval && totalInteriorMods > 0
            ? faceRects
                .filter((fr) => (modCountByKey.get(fr.key) ?? 0) === 0)
                .map((fr) => {
                  const isLast = fr.key === faceRects[faceRects.length - 1]!.key;
                  const isFirst = fr.key === faceRects[0]!.key;
                  const hintText = panelList
                    ? t('place.dropHintFace', { flaeche: fr.label })
                    : !rightHalfExists || isFirst
                      ? t('place.dropHintLeft')
                      : isLast
                        ? t('place.dropHintRight')
                        : t('place.dropHintFace', { flaeche: fr.label });
                  return (
                    <g key={`hint-${fr.key}`} className="empty-side-hint" pointerEvents="none">
                      <rect
                        x={fr.x + seamMargin + 8}
                        y={seamMargin + 8}
                        width={Math.max(0, fr.w - 2 * seamMargin - 16)}
                        height={Math.max(0, fr.h - 2 * seamMargin - 16)}
                        rx={6}
                        className="empty-side-box"
                        vectorEffect="non-scaling-stroke"
                      />
                      <text
                        x={fr.x + fr.w / 2}
                        y={fr.h / 2}
                        textAnchor="middle"
                        className="empty-side-text"
                        style={{ fontSize: Math.min(11, 11 / session.zoom) }}
                      >
                        {hintText}
                      </text>
                    </g>
                  );
                })
            : null}

          {/* Nahtzugabe-Rahmen — nur im erweiterten Modus */}
          {expert ? (
            <>
              {faceRects.map((fr) => (
                <rect
                  key={`sa-${fr.key}`}
                  x={fr.x + project.settings.seamAllowanceMm}
                  y={project.settings.seamAllowanceMm}
                  width={Math.max(0, fr.w - 2 * project.settings.seamAllowanceMm)}
                  height={Math.max(0, fr.h - 2 * project.settings.seamAllowanceMm)}
                  rx={Math.max(0, project.base.cornerRadiusMm - project.settings.seamAllowanceMm)}
                  className="sa-line"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </>
          ) : null}

          {/* Zeilen-Trennlinien + Kapazitäts-Balken im erweiterten Modus — pro Fläche */}
          {expert &&
            c.rows.map((r) => {
              const barY = r.rect.y + 1.5;
              return (
                <g key={r.id}>
                  {faceRects.map((fr) => {
                    const avail = Math.max(0, fr.w - 2 * seamMargin);
                    const used = c.modules
                      .filter(
                        (m) =>
                          !m.exterior &&
                          !m.freePositioned &&
                          m.rowId === r.id &&
                          channelKeyOfMod(m) === fr.key,
                      )
                      .reduce((s, m) => s + m.rect.w, 0);
                    const pct = avail > 0 ? Math.round((used / avail) * 100) : 0;
                    const barW = Math.min(avail, (pct / 100) * avail);
                    return (
                      <g key={`band-${fr.key}`}>
                        <rect
                          x={fr.x + seamMargin}
                          y={r.rect.y}
                          width={avail}
                          height={Math.max(r.rect.h, 18)}
                          className="row-band"
                          vectorEffect="non-scaling-stroke"
                        />
                        {pct > 0 ? (
                          <rect
                            x={fr.x + seamMargin}
                            y={barY}
                            width={barW}
                            height={1.6 / session.zoom}
                            className={`row-cap-bar ${pct > 100 ? 'err' : pct > 95 ? 'warn' : 'ok'}`}
                          />
                        ) : null}
                      </g>
                    );
                  })}
                  <text x={-30 - 8 / session.zoom} y={r.rect.y + 10 / session.zoom} textAnchor="end" className="row-label" style={{ fontSize: 8.5 / session.zoom }}>
                    {r.name}
                  </text>
                </g>
              );
            })}

          {/* Ziel-Geist (Fertigmaß + äußere gestrichelte Nahtzugabe) aus der echten 2D-Platzierungs-Engine */}
          {activeEval && activeResolved ? (
            <g className="drop-preview" pointerEvents="none">
              {activeEval.projectedSeamRect ? (
                <rect
                  x={activeEval.projectedSeamRect.x}
                  y={activeEval.projectedSeamRect.y}
                  width={activeEval.projectedSeamRect.w}
                  height={activeEval.projectedSeamRect.h}
                  rx={3.5}
                  className={`ghost-seam ${activeEval.verdict}`}
                  vectorEffect="non-scaling-stroke"
                />
              ) : null}
              {activeEval.projectedRect ? (
                <g>
                  <rect
                    x={activeEval.projectedRect.x}
                    y={activeEval.projectedRect.y}
                    width={activeEval.projectedRect.w}
                    height={activeEval.projectedRect.h}
                    rx={2.5}
                    className={`ghost-slot ${activeEval.verdict}`}
                    vectorEffect="non-scaling-stroke"
                  />
                  {activeEval.verdict === 'blocked' ? (
                    <rect
                      x={activeEval.projectedRect.x}
                      y={activeEval.projectedRect.y}
                      width={activeEval.projectedRect.w}
                      height={activeEval.projectedRect.h}
                      rx={2.5}
                      fill="url(#hazard-stripe)"
                    />
                  ) : null}
                </g>
              ) : null}
            </g>
          ) : activeAnchorGhost ? (
            <g className="drop-preview anchor-drop-preview" pointerEvents="none">
              <rect
                x={activeAnchorGhost.rect.x}
                y={activeAnchorGhost.rect.y}
                width={activeAnchorGhost.rect.w}
                height={activeAnchorGhost.rect.h}
                rx={2.5}
                className={`ghost-slot ${activeAnchorGhost.compatible ? 'valid' : 'blocked'}`}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          ) : null}

          {/* Module — mit äußerer modulspezifischer Nahtzugabe & ISO-Verstärkungszeichen */}
          {c.modules.map((m) => {
            const sel = session.selection.includes(m.instanceId);
            const hov = session.hovered === m.instanceId;
            const isDragging = drag?.id === m.instanceId && drag.moved;
            const isResizing = resize?.id === m.instanceId;
            const reflow = !isDragging ? reflowOffsets.get(m.instanceId) : undefined;
            const def = moduleDef(m.typeId);
            const spec = industrialSpec(m.typeId);
            const activeRect = isResizing && resize.evaluation.projectedRect ? resize.evaluation.projectedRect : m.rect;
            const tx = isDragging ? m.rect.x + drag.dx : activeRect.x + (reflow?.dx ?? 0);
            const ty = isDragging ? m.rect.y + drag.dy : activeRect.y + (reflow?.dy ?? 0);
            const sw = activeRect.w;
            const sh = activeRect.h;
            const rot = m.rotation;
            const swapped = rot % 180 === 90;
            const innerW = swapped ? sh : sw;
            const innerH = swapped ? sw : sh;
            const innerTx = (sw - innerW) / 2;
            const innerTy = (sh - innerH) / 2;
            const instObj = project.modules.find((x) => x.id === m.instanceId);
            const summaryTxt = instObj ? def.summary(instObj.params) : '';
            const label = t(def.nameKey);
            const labelFits = sw >= 42 && sh >= 20;
            const ownOrigin = originFor(m.side, m.panelId);
            const ownW = widthFor(m.side, m.panelId);
            const ownH = heightFor(m.side, m.panelId);
            const sideLeftEdge = ownOrigin + seamMargin;
            const sideRightEdge = ownOrigin + ownW - seamMargin;
            const overflows =
              !m.exterior &&
              (activeRect.x < sideLeftEdge - 0.5 ||
                activeRect.x + sw > sideRightEdge + 0.5 ||
                activeRect.y < seamMargin - 0.5 ||
                activeRect.y + sh > ownH - seamMargin + 0.5);
            const sev = moduleSeverity.get(m.instanceId);
            const ea = m.edgeAllowances;
            const reinfMarks = spec.reinforcements(m.params, innerW, innerH);

            return (
              <g
                key={m.instanceId}
                className={`mod${m.exterior ? ' mod-exterior' : ''}${sel ? ' sel' : ''}${hov ? ' hov' : ''}${overflows || sev === 'error' ? ' mod-overflow' : ''}${sev === 'warn' ? ' mod-seam-warn' : ''}${reflow ? ' reflow-mod' : ''}${m.locked ? ' locked' : ''}`}
                data-module-id={m.instanceId}
                transform={`translate(${tx}, ${ty})`}
                opacity={isDragging ? 0.35 : 1}
                style={{ cursor: m.locked ? 'default' : isDragging ? 'grabbing' : 'grab' }}
                onPointerDown={(e) => startModDrag(e, m.instanceId, m.rect)}
                onPointerMove={(e) => moveModDrag(e, m.rect)}
                onPointerUp={endModDrag}
                onPointerCancel={cancelModDrag}
                onPointerEnter={() => setHovered(m.instanceId)}
                onPointerLeave={() => setHovered(null)}
                onContextMenu={(e) => openCtxMenu(e, m.instanceId)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    select([m.instanceId]);
                  }
                }}
                aria-label={`${label}${summaryTxt ? ` ${summaryTxt}` : ''}, ${Math.round(sw)} × ${Math.round(sh)} mm`}
              >
                {/* Äußere, kanten-spezifische Nahtzugabe (gestrichelte Schnittlinie um das Fertigmaß) */}
                <rect
                  x={-ea.left}
                  y={-ea.top}
                  width={sw + ea.left + ea.right}
                  height={sh + ea.top + ea.bottom}
                  rx={3.5}
                  className={`mod-seam${sel ? ' sel' : ''}${sev === 'warn' ? ' warn' : ''}`}
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="none"
                />
                {/* Fertigmaß / Nähfläche (solide innere Kontur) */}
                <rect
                  x={0}
                  y={0}
                  width={sw}
                  height={sh}
                  rx={2.5}
                  className="mod-shape"
                  filter={sel || hov ? 'url(#mod-elev)' : undefined}
                  vectorEffect="non-scaling-stroke"
                />
                {overflows ? (
                  <rect x={0} y={0} width={sw} height={sh} rx={2.5} fill="url(#hazard-stripe)" pointerEvents="none" />
                ) : null}
                {/* Modul-Inhalte werden auf die Modulbox geclippt — interne Texte
                    laufen nie über die Nahtkante hinaus */}
                <defs>
                  <clipPath id={`modclip-${m.instanceId}`}>
                    <rect x={0} y={0} width={sw} height={sh} rx={2.5} />
                  </clipPath>
                </defs>
                <g clipPath={`url(#modclip-${m.instanceId})`}>
                  <g transform={`rotate(${rot} ${sw / 2} ${sh / 2}) translate(${innerTx} ${innerTy})`}>
                    <Prims prims={m.prims} />
                    <ReinforcementMarks marks={reinfMarks} />
                  </g>
                </g>

                {/* Status-Indikator bei aktivem Fehler/Hinweis direkt am Modul */}
                {sev && !isDragging ? (
                  <circle
                    cx={Math.max(4, sw - 4.5)}
                    cy={4.5}
                    r={2.8 / Math.min(1.6, Math.max(0.7, session.zoom))}
                    className={`mod-status-dot ${sev}`}
                    vectorEffect="non-scaling-stroke"
                  />
                ) : null}

                {/* Schloss-Markierung bei gesperrten Modulen — echtes Vorhängeschloss statt Punkt */}
                {m.locked ? (
                  <g className="mod-lock-tag" transform={`translate(3.5, 3.5) scale(${1 / Math.min(1.5, Math.max(0.7, session.zoom))})`}>
                    <rect x={0} y={3.2} width={6.5} height={5} rx={1} />
                    <path d="M1.6,3.2 V2.1 a1.65,1.65 0 0 1 3.3,0 V3.2" fill="none" stroke="var(--ink-3)" strokeWidth={0.9} />
                  </g>
                ) : null}

                {/* Ruhiges Modul-Label — nur bei Auswahl/Hover und wenn genug Platz */}
                {(sel || hov) && labelFits ? (
                  <text
                    x={sw / 2}
                    y={sh / 2 + 3 / session.zoom}
                    textAnchor="middle"
                    className="mod-caption"
                    style={{ fontSize: Math.min(10, 10 / session.zoom) }}
                  >
                    {label}
                  </text>
                ) : null}

              </g>
            );
          })}

          {/* Snap-on-Außenkanten-Ankerpunkte (echtes Befestigungswerkzeug an den Außenkanten) */}
          {showAnchors ? (
            <g className="snap-anchors-layer" data-testid="snap-anchors-layer">
              {c.anchors.map((a) => {
                const isCompat = !activeAnchorTypeId || compatAnchorIds.has(a.id);
                const isMounted = selectedMod?.exterior && selectedMod.anchorId === a.id;
                const isHoverTarget = hoveredAnchorId === a.id;
                const rPx = (isHoverTarget ? 6.5 : isMounted ? 5.5 : 4.6) / Math.min(1.6, Math.max(0.65, session.zoom));
                return (
                  <g
                    key={a.id}
                    className={`snap-anchor-node${isCompat ? ' compat' : ' incompat'}${isMounted ? ' mounted' : ''}${isHoverTarget ? ' target' : ''}`}
                    data-anchor-id={a.id}
                    transform={`translate(${a.x}, ${a.y})`}
                    style={{ cursor: isCompat && selectedMod?.exterior ? 'pointer' : 'default' }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      if (selectedMod?.exterior) {
                        snapToAnchor(selectedMod.instanceId, a.id);
                      }
                    }}
                  >
                    <title>{t(a.labelKey)}</title>
                    <circle cx={0} cy={0} r={rPx * 1.75} className="snap-anchor-halo" vectorEffect="non-scaling-stroke" />
                    <circle cx={0} cy={0} r={rPx} className="snap-anchor-dot" vectorEffect="non-scaling-stroke" />
                  </g>
                );
              })}
            </g>
          ) : null}

          {/* Auswahl-Overlay: rendert ÜBER allen Modulen, damit sel-box, Griffe
              und Maß-Label nie von später gezeichneten Nachbarn verdeckt werden. */}
          {c.modules
            .filter((m) => session.selection.includes(m.instanceId) && !(drag?.id === m.instanceId && drag.moved))
            .map((m) => {
              const def = moduleDef(m.typeId);
              const swapped = m.rotation % 180 === 90;
              const activeRect = resize?.id === m.instanceId && resize.evaluation.projectedRect ? resize.evaluation.projectedRect : m.rect;
              const reflow = reflowOffsets.get(m.instanceId);
              const tx = activeRect.x + (reflow?.dx ?? 0);
              const ty = activeRect.y + (reflow?.dy ?? 0);
              const sw = activeRect.w;
              const sh = activeRect.h;
              const canResizeW =
                !m.locked && (swapped ? !def.derivedHeight : !def.derivedWidth) && (swapped ? heightFieldKey(def) : widthFieldKey(def)) !== undefined;
              const canResizeH =
                !m.locked && (swapped ? !def.derivedWidth : !def.derivedHeight) && (swapped ? widthFieldKey(def) : heightFieldKey(def)) !== undefined;
              const ea = m.edgeAllowances;
              return (
                <g key={m.instanceId} className="sel-overlay" transform={`translate(${tx}, ${ty})`} pointerEvents="none">
                  <rect
                    x={-1 / session.zoom}
                    y={-1 / session.zoom}
                    width={sw + 2 / session.zoom}
                    height={sh + 2 / session.zoom}
                    rx={3}
                    className="sel-box"
                    vectorEffect="non-scaling-stroke"
                  />
                  {canResizeW ? (
                    <rect
                      x={sw - HANDLE / 2 / session.zoom}
                      y={sh / 2 - HANDLE / 2 / session.zoom}
                      width={HANDLE / session.zoom}
                      height={HANDLE / session.zoom}
                      rx={2 / session.zoom}
                      className="scale-handle"
                      vectorEffect="non-scaling-stroke"
                      pointerEvents="all"
                      onPointerDown={(e) => startResize(e, m.instanceId, 'w')}
                      onPointerMove={moveResize}
                      onPointerUp={endResize}
                      onPointerCancel={cancelResize}
                    />
                  ) : null}
                  {canResizeH ? (
                    <rect
                      x={sw / 2 - HANDLE / 2 / session.zoom}
                      y={sh - HANDLE / 2 / session.zoom}
                      width={HANDLE / session.zoom}
                      height={HANDLE / session.zoom}
                      rx={2 / session.zoom}
                      className="scale-handle scale-handle-h"
                      vectorEffect="non-scaling-stroke"
                      pointerEvents="all"
                      onPointerDown={(e) => startResize(e, m.instanceId, 'h')}
                      onPointerMove={moveResize}
                      onPointerUp={endResize}
                      onPointerCancel={cancelResize}
                    />
                  ) : null}
                  {/* Auswahl-Maß + NZ-Hinweis direkt am Modul */}
                  <text x={sw / 2} y={-(ea.top + 4 / session.zoom)} textAnchor="middle" className="dim-text" style={{ fontSize: 10 / session.zoom }}>
                    {fmtMm(sw, project.settings.unit)} × {fmtMm(sh, project.settings.unit)}
                  </text>
                </g>
              );
            })}

          {/* Magnetische Hilfslinien (mit Art-Kodierung für Kante, Mitte, NZ-Puffer, Falz) */}
          {(activeGuides.length > 0 ? activeGuides : session.guides.map((g) => ({ axis: g.axis, pos: g.at, kind: 'module' as const }))).map((g, i) =>
            g.axis === 'x' ? (
              <line key={i} x1={g.pos} y1={-36} x2={g.pos} y2={bookH + 36} className={`guide-snap ${g.kind}`} vectorEffect="non-scaling-stroke" />
            ) : (
              <line key={i} x1={-36} y1={g.pos} x2={bookW + 36} y2={g.pos} className={`guide-snap ${g.kind}`} vectorEffect="non-scaling-stroke" />
            ),
          )}

          {/* Außen-Maßketten — nur im erweiterten Modus */}
          {expert ? (
            <g className="dim-group">
              {faceRects.map((fr) => (
                <Dimension
                  key={`dim-${fr.key}`}
                  x1={fr.x}
                  y1={-22}
                  x2={fr.x + fr.w}
                  y2={-22}
                  label={fmtMm(fr.w, project.settings.unit)}
                  zoom={session.zoom}
                />
              ))}
              <Dimension x1={-22} y1={0} x2={-22} y2={flapH} label={fmtMm(flapH, project.settings.unit)} zoom={session.zoom} vertical />
            </g>
          ) : null}
        </g>
      </svg>
      )}

      {/* Leerer Zustand — einladend, nicht technisch */}
      {c.modules.length === 0 && !session.folded ? (
        <div className="canvas-empty-hint" aria-live="polite">
          <p className="ceh-title">{t('design.addFirst')}</p>
          <p className="ceh-sub">{t('design.addFirstHint')}</p>
        </div>
      ) : null}

      {/* Live-Bewertungs-HUD während Drag & Resize */}
      {hudPlacement ? (
        <div
          className={`drag-hud ${hudPlacement.verdict}`}
          style={{ left: hudPlacement.x, top: hudPlacement.y }}
          role="status"
          aria-live="polite"
        >
          <span className={`drag-hud-dot ${hudPlacement.verdict}`} />
          <div className="drag-hud-body">
            <span className="drag-hud-head">{hudPlacement.headline}</span>
            {hudPlacement.sub ? <span className="drag-hud-sub">{hudPlacement.sub}</span> : null}
          </div>
          {hudPlacement.scoreDelta !== 0 ? (
            <span className={`drag-hud-delta ${hudPlacement.scoreDelta > 0 ? 'pos' : 'neg'}`}>
              {hudPlacement.scoreDelta > 0 ? `+${hudPlacement.scoreDelta}` : hudPlacement.scoreDelta}
            </span>
          ) : null}
        </div>
      ) : null}

      {/* Rechtsklick-Kontextmenü für Modul oder Arbeitsfläche */}
      {ctxMenu && !session.folded ? (() => {
        const modInst = ctxMenu.moduleId ? project.modules.find((m) => m.id === ctxMenu.moduleId) : null;
        const isExtMod = modInst ? Boolean(moduleDef(modInst.typeId).exterior) : false;
        const extAnchors = modInst && isExtMod ? compatibleAnchorsForModule(project, modInst.typeId) : [];
        const sameSlot = modInst && !isExtMod ? project.modules.filter((m) => !moduleDef(m.typeId).exterior && m.rowId === modInst.rowId && m.side === modInst.side) : [];
        const slotIdx = modInst && !isExtMod ? sameSlot.findIndex((m) => m.id === modInst.id) : -1;
        const closeMenu = () => setCtxMenu(null);
        return (
          <div
            className="ctx-menu"
            role="menu"
            style={{ left: ctxMenu.x, top: ctxMenu.y }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {modInst ? (
              <>
                <button
                  type="button"
                  role="menuitem"
                  disabled={modInst.locked}
                  onClick={() => { moveToSide(modInst.id, modInst.side === 'left' ? 'right' : 'left'); closeMenu(); }}
                >
                  {modInst.side === 'left' ? t('side.moveToRight') : t('side.moveToLeft')}
                </button>
                {isExtMod ? (
                  extAnchors.slice(0, 4).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      role="menuitem"
                      disabled={modInst.locked || modInst.anchorId === a.id}
                      onClick={() => { snapToAnchor(modInst.id, a.id); closeMenu(); }}
                    >
                      {t('anchor.section')}: {t(a.labelKey)}
                    </button>
                  ))
                ) : isFreePositioned(modInst) ? (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={modInst.locked}
                      onClick={() => { alignSelected('center-x', [modInst.id]); closeMenu(); }}
                    >
                      {t('props.align')}: {t('props.align.centerX')}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={modInst.locked}
                      onClick={() => { alignSelected('center-y', [modInst.id]); closeMenu(); }}
                    >
                      {t('props.align')}: {t('props.align.centerY')}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={modInst.locked || slotIdx <= 0}
                      onClick={() => { void reorderInRow(modInst.id, -1); closeMenu(); }}
                    >
                      {t('props.moveEarlier')}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={modInst.locked || slotIdx < 0 || slotIdx >= sameSlot.length - 1}
                      onClick={() => { void reorderInRow(modInst.id, 1); closeMenu(); }}
                    >
                      {t('props.moveLater')}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  role="menuitem"
                  disabled={modInst.locked}
                  onClick={() => { rotate(modInst.id); closeMenu(); }}
                >
                  {t('canvas.rotate')} (90°)
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { duplicate(modInst.id); closeMenu(); }}
                >
                  {t('props.duplicate')}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setPar((p) => ({ ...p, modules: p.modules.map((m) => (m.id === modInst.id ? { ...m, locked: !m.locked } : m)) }));
                    closeMenu();
                  }}
                >
                  {modInst.locked ? t('canvas.unlock') : t('canvas.lock')}
                </button>
                {!isExtMod ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={modInst.locked}
                    onClick={() => { void relocateToBest(modInst.id); closeMenu(); }}
                  >
                    {t('place.moveToBest')}
                  </button>
                ) : null}
                <div className="ctx-menu-sep" />
                <button
                  type="button"
                  role="menuitem"
                  className="danger"
                  disabled={modInst.locked}
                  onClick={() => { remove([modInst.id]); closeMenu(); }}
                >
                  {t('props.delete')}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  role="menuitem"
                  disabled={project.rows.length >= LIMITS.maxRows}
                  onClick={() => { addRowAction(); closeMenu(); }}
                >
                  {t('props.rowAdd')}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={project.modules.length === 0}
                  onClick={() => { swapSides(); closeMenu(); }}
                >
                  {t('props.swapSides')}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={project.modules.length === 0}
                  onClick={() => { autoOptimize(); closeMenu(); }}
                >
                  {t('place.autoOptimize')}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={project.modules.length === 0}
                  onClick={() => { selectAll(); closeMenu(); }}
                >
                  {t('shortcuts.selectAll')}
                </button>
                <div className="ctx-menu-sep" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { toggleFolded(); closeMenu(); }}
                >
                  {t('canvas.viewFolded')}
                </button>
              </>
            )}
          </div>
        );
      })() : null}

      {/* Kontextleiste über ausgewähltem Modul */}
      {selectedMod && selectedInst && !drag && !resize && !session.folded ? (
        <ContextBar
          mod={selectedMod}
          otherMods={c.modules.filter((m) => m.instanceId !== selectedMod.instanceId)}
          side={selectedInst.side}
          locked={selectedInst.locked}
          hasRepair={selectedRepair !== null}
          zoom={session.zoom}
          panX={session.panX}
          panY={session.panY}
          canvasW={size.w}
          canvasH={size.h}
          onRotate={() => rotate(selectedMod.instanceId)}
          onDuplicate={() => duplicate(selectedMod.instanceId)}
          onSwitchSide={() => moveToSide(selectedMod.instanceId, selectedInst.side === 'left' ? 'right' : 'left')}
          onToggleLock={() =>
            setPar((p) => ({
              ...p,
              modules: p.modules.map((m) => (m.id === selectedMod.instanceId ? { ...m, locked: !m.locked } : m)),
            }))
          }
          onRepairMove={() => void relocateToBest(selectedMod.instanceId)}
          onDelete={() => remove([selectedMod.instanceId])}
        />
      ) : null}

      {/* Kontextleiste für Mehrfachauswahl (Shift+Klick) an der gemeinsamen Bounding-Box */}
      {session.selection.length > 1 && !drag && !resize && !session.folded ? (
        <MultiContextBar
          ids={session.selection}
          mods={c.modules.filter((m) => session.selection.includes(m.instanceId))}
          otherMods={c.modules.filter((m) => !session.selection.includes(m.instanceId))}
          zoom={session.zoom}
          panX={session.panX}
          panY={session.panY}
          canvasW={size.w}
          canvasH={size.h}
        />
      ) : null}

      {/* Canvas-Leiste unten: nur Werkzeuge anzeigen, die im aktuellen Modus sinnvoll wirken */}
      <div className="canvas-tools">
        {!session.folded ? (
          <>
            <div className="mode-toggle" role="group" aria-label={t('mode.label')}>
              <button
                type="button"
                aria-pressed={session.mode === 'simple'}
                onClick={() => setMode('simple')}
                title={t('mode.simple.hint')}
              >
                {t('mode.simple')}
              </button>
              <button
                type="button"
                aria-pressed={session.mode === 'expert'}
                onClick={() => setMode('expert')}
                title={t('mode.expert.hint')}
              >
                {t('mode.expert')}
              </button>
            </div>
            <span className="sep" />
          </>
        ) : null}
        <Button
          size="sm"
          icon="book"
          active={session.folded}
          onClick={toggleFolded}
          title={t('canvas.viewFoldedHint')}
          ariaLabel={`${session.folded ? t('canvas.viewOpen') : t('canvas.viewFolded')} – ${t('canvas.viewFoldedHint')}`}
        >
          {session.folded ? t('canvas.viewOpen') : t('canvas.viewFolded')}
        </Button>
        {!session.folded ? (
          <>
            <Button
              size="sm"
              icon="plus"
              disabled={project.rows.length >= LIMITS.maxRows}
              onClick={addRowAction}
              title={t('props.rowAdd')}
            >
              {t('canvas.row')}
            </Button>
            <span className="sep" />
            <Button
              size="sm"
              icon="snap"
              active={session.snapToolActive}
              onClick={() => toggleSnapTool()}
              title={t('anchor.snapTool')}
              ariaLabel={`Snap-on – ${t('anchor.snapTool')}`}
            >
              Snap-on
            </Button>
            <Button
              size="sm"
              icon="shield"
              active={session.strictPlacement}
              onClick={toggleStrictPlacement}
              title={t(session.strictPlacement ? 'place.strictOn' : 'place.strictOff')}
              ariaLabel={`${t('place.strictLabel')} – ${t(session.strictPlacement ? 'place.strictOn' : 'place.strictOff')}`}
            >
              {t('place.strictLabel')}
            </Button>
          </>
        ) : null}
        <Button
          size="sm"
          icon="sparkle"
          onClick={autoOptimize}
          title={t('place.autoOptimizeHint')}
          ariaLabel={`${t('place.autoOptimize')} – ${t('place.autoOptimizeHint')}`}
          disabled={project.modules.length === 0}
        >
          {t('place.autoOptimize')}
        </Button>
        {!session.folded ? (
          <>
            <span className="sep" />
            <Button icon="zoomOut" size="sm" onClick={() => setZoom(session.zoom / 1.2, { user: true })} title={t('canvas.zoomOut')} />
            <span className="zoom-readout">{Math.round(session.zoom * 100)} %</span>
            <Button icon="zoomIn" size="sm" onClick={() => setZoom(session.zoom * 1.2, { user: true })} title={t('canvas.zoomIn')} />
            <Button icon="fit" size="sm" onClick={() => fit(true)} title={t('canvas.zoomFit')} />
            {expert ? (
              <>
                <span className="sep" />
                <Button icon="grid" size="sm" active={session.grid} onClick={toggleGrid} title={t('canvas.grid')} />
                <Button icon="magnet" size="sm" active={session.snap} onClick={toggleSnap} title={t('canvas.snap')} />
              </>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}

/** Schwebende Kontextleiste am ausgewählten Modul. */
function ContextBar({
  mod,
  otherMods,
  side,
  locked,
  hasRepair,
  zoom,
  panX,
  panY,
  canvasW,
  canvasH,
  onRotate,
  onDuplicate,
  onSwitchSide,
  onToggleLock,
  onRepairMove,
  onDelete,
}: {
  readonly mod: { readonly instanceId: string; readonly rect: Rect };
  readonly otherMods: readonly { readonly rect: Rect }[];
  readonly side: Side;
  readonly locked: boolean;
  readonly hasRepair: boolean;
  readonly zoom: number;
  readonly panX: number;
  readonly panY: number;
  readonly canvasW: number;
  readonly canvasH: number;
  readonly onRotate: () => void;
  readonly onDuplicate: () => void;
  readonly onSwitchSide: () => void;
  readonly onToggleLock: () => void;
  readonly onRepairMove: () => void;
  readonly onDelete: () => void;
}): JSX.Element {
  const toScreen = (r: Rect): PixelRect => ({
    x: panX + r.x * zoom,
    y: panY + r.y * zoom,
    w: r.w * zoom,
    h: r.h * zoom,
  });
  // Sperrzonen: Maß-Label über dem Modul, Top-HUD (Titel + Qualität) und die
  // Werkzeugleiste unten — die Leiste darf darüber nicht liegen.
  const dimZone: PixelRect = {
    x: panX + mod.rect.x * zoom - 6,
    y: panY + mod.rect.y * zoom - 22,
    w: mod.rect.w * zoom + 12,
    h: 22,
  };
  const topHud: PixelRect = { x: 0, y: 0, w: canvasW, h: 44 };
  const bottomTools: PixelRect = { x: 0, y: canvasH - 48, w: canvasW, h: 48 };
  const pos = chooseContextBarPlacement(toScreen(mod.rect), otherMods.map((o) => toScreen(o.rect)), canvasW, [dimZone, topHud, bottomTools]);
  return (
    <div
      className="ctx-bar"
      style={{ left: pos.left, top: pos.top }}
      role="toolbar"
      aria-label={t('props.module')}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <Button size="sm" icon="rotate" onClick={onRotate} disabled={locked} title={t('canvas.rotate')} ariaLabel={t('canvas.rotate')} />
      <Button size="sm" icon="copy" onClick={onDuplicate} title={t('props.duplicate')} ariaLabel={t('props.duplicate')} />
      <Button
        size="sm"
        icon={side === 'left' ? 'arrowRight' : 'arrowLeft'}
        onClick={onSwitchSide}
        disabled={locked}
        title={side === 'left' ? t('side.moveToRight') : t('side.moveToLeft')}
        ariaLabel={side === 'left' ? t('side.moveToRight') : t('side.moveToLeft')}
      />
      <Button
        size="sm"
        icon={locked ? 'unlock' : 'lock'}
        active={locked}
        onClick={onToggleLock}
        title={locked ? t('canvas.unlock') : t('canvas.lock')}
        ariaLabel={locked ? t('canvas.unlock') : t('canvas.lock')}
      />
      {hasRepair ? (
        <Button
          size="sm"
          icon="sparkle"
          onClick={onRepairMove}
          title={t('place.moveToBest')}
          ariaLabel={t('place.moveToBest')}
        />
      ) : null}
      <Button size="sm" variant="danger" icon="trash" onClick={onDelete} disabled={locked} title={t('props.delete')} ariaLabel={t('props.delete')} />
    </div>
  );
}

/** Kontextleiste für Mehrfachauswahl: gemeinsame Bounding-Box als Anker. */
function MultiContextBar({
  ids,
  mods,
  otherMods,
  zoom,
  panX,
  panY,
  canvasW,
  canvasH,
}: {
  readonly ids: readonly string[];
  readonly mods: readonly { readonly rect: Rect }[];
  readonly otherMods: readonly { readonly rect: Rect }[];
  readonly zoom: number;
  readonly panX: number;
  readonly panY: number;
  readonly canvasW: number;
  readonly canvasH: number;
}): JSX.Element | null {
  const project = useStore((s) => s.project);
  const batchMoveToSide = useStore((s) => s.batchMoveToSide);
  const batchSetLocked = useStore((s) => s.batchSetLocked);
  const batchDuplicate = useStore((s) => s.batchDuplicate);
  const remove = useStore((s) => s.remove);

  const toScreen = (r: Rect): PixelRect => ({
    x: panX + r.x * zoom,
    y: panY + r.y * zoom,
    w: r.w * zoom,
    h: r.h * zoom,
  });
  if (mods.length === 0) return null;
  const boxes = mods.map((m) => toScreen(m.rect));
  const minX = Math.min(...boxes.map((b) => b.x));
  const minY = Math.min(...boxes.map((b) => b.y));
  const maxX = Math.max(...boxes.map((b) => b.x + b.w));
  const maxY = Math.max(...boxes.map((b) => b.y + b.h));
  const anchor: PixelRect = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  // Sperrzonen wie bei der Einzel-Leiste: Top-HUD + Werkzeugleiste unten
  const pos = chooseContextBarPlacement(anchor, otherMods.map((o) => toScreen(o.rect)), canvasW, [
    { x: 0, y: 0, w: canvasW, h: 44 },
    { x: 0, y: canvasH - 48, w: canvasW, h: 48 },
  ]);
  // Ziel-Seite: die Seite, auf der die Mehrheit NICHT liegt
  const rightCount = ids.filter((id) => project.modules.find((m) => m.id === id)?.side === 'right').length;
  const targetSide: Side = rightCount * 2 >= ids.length ? 'left' : 'right';
  return (
    <div
      className="ctx-bar"
      style={{ left: pos.left, top: pos.top }}
      role="toolbar"
      aria-label={t('ctx.multiSel', { n: ids.length })}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span className="ctx-label">{ids.length}</span>
      <Button
        size="sm"
        icon={targetSide === 'right' ? 'arrowRight' : 'arrowLeft'}
        onClick={() => batchMoveToSide(ids, targetSide)}
        title={targetSide === 'right' ? t('side.moveToRight') : t('side.moveToLeft')}
        ariaLabel={targetSide === 'right' ? t('side.moveToRight') : t('side.moveToLeft')}
      />
      <Button size="sm" icon="copy" onClick={() => batchDuplicate(ids)} title={t('props.duplicate')} ariaLabel={t('props.duplicate')} />
      <Button size="sm" icon="lock" onClick={() => batchSetLocked(ids, true)} title={t('canvas.lock')} ariaLabel={t('canvas.lock')} />
      <Button size="sm" icon="unlock" onClick={() => batchSetLocked(ids, false)} title={t('canvas.unlock')} ariaLabel={t('canvas.unlock')} />
      <Button size="sm" variant="danger" icon="trash" onClick={() => remove(ids)} title={t('props.delete')} ariaLabel={t('props.delete')} />
    </div>
  );
}

/** Modul-Primitive rendern (Geometrie aus modules.ts). */
function Prims({ prims }: { readonly prims: readonly Prim[] }): JSX.Element {
  return (
    <>
      {prims.map((p, i) => {
        switch (p.t) {
          case 'line': {
            const cls =
              p.style === 'seam'
                ? 'seam-line'
                : p.style === 'divide'
                  ? 'divide-line'
                  : p.style === 'zip'
                    ? 'zip-line'
                    : p.style === 'fold'
                      ? 'fold-line'
                      : p.style === 'mark'
                        ? 'mark-line'
                        : 'guide-line';
            return <line key={i} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} className={cls} vectorEffect="non-scaling-stroke" />;
          }
          case 'rect': {
            const cls =
              p.style === 'pocket'
                ? 'pocket-fill'
                : p.style === 'padding'
                  ? 'padding-fill'
                  : p.style === 'shadow'
                    ? 'shadow-fill'
                    : 'hatch-fill';
            return <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} className={cls} />;
          }
          case 'circle': {
            const cls = p.style === 'ring' ? 'ring-fill' : p.style === 'button' ? 'button-fill' : p.style === 'snap' ? 'snap-fill' : 'hole-fill';
            return <circle key={i} cx={p.cx} cy={p.cy} r={p.r} className={cls} vectorEffect="non-scaling-stroke" />;
          }
          case 'text':
            return (
              <text key={i} x={p.x} y={p.y} textAnchor={p.anchor ?? 'start'} className="prim-text">
                {p.text}
              </text>
            );
          default:
            return null;
        }
      })}
    </>
  );
}

/** Industrielle Verstärkungszeichen (ISO 304 Riegel & Box-X-Ankernähte). */
function ReinforcementMarks({ marks }: { readonly marks: readonly ReinforcementMark[] }): JSX.Element | null {
  if (marks.length === 0) return null;
  return (
    <g className="reinf-marks" pointerEvents="none">
      {marks.map((mk, i) =>
        mk.kind === 'box-x' ? (
          <g key={i} className="reinf-boxx">
            <rect x={mk.x} y={mk.y} width={mk.w} height={mk.h} vectorEffect="non-scaling-stroke" />
            <line x1={mk.x} y1={mk.y} x2={mk.x + mk.w} y2={mk.y + mk.h} vectorEffect="non-scaling-stroke" />
            <line x1={mk.x + mk.w} y1={mk.y} x2={mk.x} y2={mk.y + mk.h} vectorEffect="non-scaling-stroke" />
          </g>
        ) : (
          <rect
            key={i}
            x={mk.x}
            y={mk.y}
            width={mk.w}
            height={mk.h}
            rx={0.6}
            className="reinf-bartack"
            vectorEffect="non-scaling-stroke"
          />
        ),
      )}
    </g>
  );
}

function Dimension({
  x1,
  y1,
  x2,
  y2,
  label,
  zoom,
  vertical,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
  zoom: number;
  vertical?: boolean;
}): JSX.Element {
  const tick = 4 / zoom;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} className="dim-line" vectorEffect="non-scaling-stroke" />
      {vertical ? (
        <>
          <line x1={x1 - tick} y1={y1} x2={x1 + tick} y2={y1} className="dim-line" vectorEffect="non-scaling-stroke" />
          <line x1={x2 - tick} y1={y2} x2={x2 + tick} y2={y2} className="dim-line" vectorEffect="non-scaling-stroke" />
          <text
            x={mx - 8 / zoom}
            y={my}
            textAnchor="middle"
            className="dim-text"
            style={{ fontSize: 10 / zoom }}
            transform={`rotate(-90 ${mx - 8 / zoom} ${my})`}
          >
            {label}
          </text>
        </>
      ) : (
        <>
          <line x1={x1} y1={y1 - tick} x2={x1} y2={y1 + tick} className="dim-line" vectorEffect="non-scaling-stroke" />
          <line x1={x2} y1={y2 - tick} x2={x2} y2={y2 + tick} className="dim-line" vectorEffect="non-scaling-stroke" />
          <text x={mx} y={my - 5 / zoom} textAnchor="middle" className="dim-text" style={{ fontSize: 10 / zoom }}>
            {label}
          </text>
        </>
      )}
    </g>
  );
}
