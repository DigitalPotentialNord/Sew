/**
 * Integrations- & Single-Source-of-Truth-Tests für den Zuschnittplan:
 * Prüft die durchgängige Daten- und Geometrie-Identität über Konstruktion,
 * Store, UI-Vorschau-Modell, Druck-HTML, SVG-Export und PDF-Vektorexport.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { construct } from '../core/construction';
import { buildPrintHtml, renderFabricPlanSvgMarkup, tilePiece, toSvg, type PrintStrings } from '../core/export';
import { mm } from '../core/geometry';
import { buildFabricPlanVisualModel, verifyNestingInvariants } from '../core/nesting';
import { buildPdf, projectFabricPlanToPdf } from '../core/pdf';
import { buildTemplate, fromFile, toFile, validateProject } from '../core/project';
import { t } from '../i18n/de';
import { useStore } from '../state/store';
import { FabricPlanDiagram } from '../ui/FabricPlanDiagram';

const DUMMY_PRINT_STRINGS: PrintStrings = {
  title: 'Testdruck',
  projectLabel: 'Projekt',
  materialLabel: 'Material',
  cutLabel: 'Zuschnitt',
  pageMapLabel: 'Seitenplan',
  instructionsLabel: 'Anleitung',
  calibrationLabel: '50 mm Referenz',
  calibrationHint: 'Nicht skalieren',
  seamAllowance: 'Nahtzugabe',
  piece: 'Teile',
  count: 'Anzahl',
  size: 'Maß',
  sizeOpen: 'Aufgeschlagen',
  sizeFlap: 'Innenfläche',
  grain: 'Fadenlauf',
  glue: 'Kleben',
  warning: 'Hinweise',
  step: 'Schritt',
  materialExact: 'exakt',
  materialEstimated: 'geschätzt',
  footer: 'Organizer Studio',
  legend: 'Legende',
};

describe('Single Source of Truth: Vorschau ↔ Druck-HTML ↔ SVG ↔ PDF', () => {
  it('verwendet in Vorschau, Druck-HTML, SVG und PDF exakt dieselben Platzierungen, Maße und Rotationen', async () => {
    const project = buildTemplate('strick');
    const c = construct(project);
    const plan = c.fabricPlan!;
    expect(plan).not.toBeNull();
    expect(verifyNestingInvariants(plan)).toEqual([]);

    // 1. UI-Vorschau-Modell & gerendertes React-SVG (FabricPlanDiagram in MaterialsView & PatternView)
    const previewModel = buildFabricPlanVisualModel(plan, (pl) => t(c.pieces[pl.sourcePieceIndex]?.nameKey ?? pl.nameKey));
    expect(previewModel.pieces).toHaveLength(plan.pieces.length);
    previewModel.pieces.forEach((vp, i) => {
      const src = plan.pieces[i]!;
      expect(vp.cutRect).toEqual(src.rect);
      expect(vp.placed.rotationDeg).toBe(src.rotationDeg);
      expect(vp.placed.instanceKey).toBe(src.instanceKey);
    });

    const uiMarkup = renderToStaticMarkup(
      createElement(FabricPlanDiagram, {
        plan,
        allPlans: c.fabricPlans,
        pieces: c.pieces,
        unit: project.settings.unit,
        seamAllowanceMm: project.settings.seamAllowanceMm,
        onChangeFabricWidth: () => {},
        onChangePieceGap: () => {},
      }),
    );
    expect(uiMarkup).toContain(
      `data-fabric-width="${plan.fabricWidthMm}" data-usable-width="${plan.usableWidthMm}" data-used-height="${plan.usedHeightMm}" data-piece-gap="${plan.gapMm}"`,
    );
    const uiMatches = [
      ...uiMarkup.matchAll(
        /data-instance-key="([^"]+)" data-x="(\d+)" data-y="(\d+)" data-w="(\d+)" data-h="(\d+)" data-rot="(\d+)"/g,
      ),
    ];
    expect(uiMatches).toHaveLength(plan.pieces.length);
    uiMatches.forEach((m, i) => {
      const src = plan.pieces[i]!;
      expect(m[1]).toBe(src.instanceKey);
      expect(Number(m[2])).toBe(src.rect.x);
      expect(Number(m[3])).toBe(src.rect.y);
      expect(Number(m[4])).toBe(src.rect.w);
      expect(Number(m[5])).toBe(src.rect.h);
      expect(Number(m[6])).toBe(src.rotationDeg);
    });

    // 2. Druck-HTML / Standalone-Zuschnittplan-SVG
    const planSvg = renderFabricPlanSvgMarkup(plan, (pl) => c.pieces[pl.sourcePieceIndex]?.id ?? pl.pieceId);
    const html = buildPrintHtml(
      c,
      project.name,
      DUMMY_PRINT_STRINGS,
      c.materials.map((m) => ({
        label: m.kind,
        amount: m.display ?? String(m.amount),
        certainty: m.certainty,
        basis: m.basisKey,
      })),
      c.operations.map((o) => ({ index: o.index, phase: o.phase, text: o.titleKey })),
      [],
    );
    expect(html).toContain('class="fabric-plan-svg"');
    expect(html).toContain(`Netto-Stoffhöhe: <b>${plan.usedHeightMm} mm`);

    const svgMatches = [
      ...planSvg.matchAll(/data-plan-piece="([^"]+)" data-x="(\d+)" data-y="(\d+)" data-w="(\d+)" data-h="(\d+)" data-rot="(\d+)"/g),
    ];
    expect(svgMatches).toHaveLength(plan.pieces.length);
    svgMatches.forEach((m, i) => {
      const src = plan.pieces[i]!;
      expect(m[1]).toBe(src.instanceKey);
      expect(Number(m[2])).toBe(src.rect.x);
      expect(Number(m[3])).toBe(src.rect.y);
      expect(Number(m[4])).toBe(src.rect.w);
      expect(Number(m[5])).toBe(src.rect.h);
      expect(Number(m[6])).toBe(src.rotationDeg);
    });

    // 3. Master-SVG-Export (toSvg) nutzt c.fabricPlans direkt ohne eigene 4-Spalten-Rechnung
    const masterSvg = toSvg(c);
    expect(masterSvg).toContain(
      `id="sheet-fabric" data-material="fabric" data-fabric-width="${plan.fabricWidthMm}" data-usable-width="${plan.usableWidthMm}" data-used-height="${plan.usedHeightMm}" data-gap="${plan.gapMm}"`,
    );
    for (const p of plan.pieces) {
      expect(masterSvg).toContain(`data-instance="${p.instanceKey}"`);
    }

    // 4. Vektor-PDF-Projektion & reales PDF-Dokument
    const ptPerMm = 72 / 25.4;
    const projected = projectFabricPlanToPdf(
      plan,
      (pl) => c.pieces[pl.sourcePieceIndex]?.id ?? pl.pieceId,
      28,
      780,
      538,
      120,
    );
    expect(projected.pieces).toHaveLength(plan.pieces.length);
    projected.pieces.forEach((pp, i) => {
      const src = plan.pieces[i]!;
      expect(pp.instanceKey).toBe(src.instanceKey);
      expect(pp.sourceRectMm).toEqual(src.rect);
      expect(pp.rotationDeg).toBe(src.rotationDeg);
      // Exakte isotrope Maßstabstreue (Breite/Höhe proportional zu mm * scale)
      expect(pp.pdfRectPt.width).toBeCloseTo(src.rect.w * ptPerMm * projected.scale, 5);
      expect(pp.pdfRectPt.height).toBeCloseTo(src.rect.h * ptPerMm * projected.scale, 5);
    });

    const cut = c.pieces.filter((pc) => pc.kind === 'cut');
    const pdf = await buildPdf(c, {
      title: project.name,
      subtitle: 'Zuschnittplan-Test',
      calibration: '50 mm',
      calibrationHint: 'Originalgröße',
      materials: c.materials.map((m) => ({ label: m.kind, amount: m.display ?? '', certainty: m.certainty })),
      cutList: cut.map((pc) => ({
        label: pc.id,
        size: `${pc.w}x${pc.h} mm`,
        count: `${pc.count}x`,
        tiles: tilePiece(pc).map((tl) => tl.label).join(', '),
      })),
      instructions: c.operations.map((op) => ({ index: op.index, phase: op.phase, text: op.titleKey })),
      footer: 'Test',
      piece: 'Teile',
    });
    expect(pdf.bytes.byteLength).toBeGreaterThan(1500);
    expect(new TextDecoder().decode(pdf.bytes.slice(0, 5))).toBe('%PDF-');
  });
});

describe('Integration: Wechsel der Stoffbreite (110 / 140 / 150 cm), Mindestabstand & Module im Store', () => {
  it('aktualisiert beim Wechsel zwischen 110, 140 und 150 cm sofort Nutzbreite, Placement, Materialliste und Exporte', () => {
    useStore.getState().loadTemplate('strick');

    const resultsByWidth = new Map<number, { usable: number; usedHeight: number; meters: number }>();
    for (const widthMm of [1100, 1400, 1500] as const) {
      useStore.getState().setPar((p) => ({
        ...p,
        settings: { ...p.settings, fabricWidthMm: mm(widthMm) },
      }));
      const st = useStore.getState();
      const plan = st.construction.fabricPlan!;
      expect(plan.fabricWidthMm).toBe(widthMm);
      expect(verifyNestingInvariants(plan)).toEqual([]);

      // Materialzeile für Außenstoff muss exakt denselben Meterverbrauch tragen wie c.fabricPlan!
      const fabricLine = st.construction.materials.find((m) => m.kind === 'fabric')!;
      expect(fabricLine.meters).toBe(plan.meters);
      expect(fabricLine.basisValues.breite).toBe(widthMm);

      // Auch Futterstoff nutzt dieselbe neue Stoffbreite
      const liningPlan = st.construction.fabricPlans.lining;
      if (liningPlan) {
        expect(liningPlan.fabricWidthMm).toBe(widthMm);
        expect(verifyNestingInvariants(liningPlan)).toEqual([]);
      }

      resultsByWidth.set(widthMm, {
        usable: plan.usableWidthMm,
        usedHeight: plan.usedHeightMm,
        meters: plan.meters,
      });
    }

    expect(resultsByWidth.get(1100)!.usable).toBe(1078);
    expect(resultsByWidth.get(1400)!.usable).toBe(1372);
    expect(resultsByWidth.get(1500)!.usable).toBe(1470);
    // Breitere Stoffbahn benötigt niemals mehr Stoffhöhe als eine schmalere Bahn bei identischen Teilen
    expect(resultsByWidth.get(1500)!.usedHeight).toBeLessThanOrEqual(resultsByWidth.get(1100)!.usedHeight);
  });

  it('aktualisiert bei Änderung von pieceGapMm und beim Hinzufügen von Modulen sofort Layout & Verbrauch', () => {
    useStore.getState().loadTemplate('makeup');
    useStore.getState().setPar((p) => ({
      ...p,
      settings: { ...p.settings, pieceGapMm: mm(5) },
    }));
    const planGap5 = useStore.getState().construction.fabricPlan!;
    expect(planGap5.gapMm).toBe(5);
    expect(verifyNestingInvariants(planGap5)).toEqual([]);

    useStore.getState().setPar((p) => ({
      ...p,
      settings: { ...p.settings, pieceGapMm: mm(20) },
    }));
    const planGap20 = useStore.getState().construction.fabricPlan!;
    expect(planGap20.gapMm).toBe(20);
    expect(planGap20.verifiedMinGapMm!).toBeGreaterThanOrEqual(20 - 1e-4);
    expect(verifyNestingInvariants(planGap20)).toEqual([]);

    // Neues Modul hinzufügen -> Teileanzahl im Zuschnittplan steigt konsistent
    const beforeCount = planGap20.pieces.length;
    const firstRowId = useStore.getState().project.rows[0]!.id;
    useStore.getState().addModule('M01', firstRowId);
    const afterPlan = useStore.getState().construction.fabricPlan!;
    expect(afterPlan.pieces.length).toBeGreaterThan(beforeCount);
    expect(verifyNestingInvariants(afterPlan)).toEqual([]);
  });

  it('speichert und validiert pieceGapMm sauber im Projektdatei-Schema', () => {
    const base = buildTemplate('schmuck');
    const withCustomGap = {
      ...base,
      settings: { ...base.settings, pieceGapMm: 16 },
    };
    const file = toFile(withCustomGap);
    const loaded = fromFile(file);
    expect(loaded.ok).toBe(true);
    if (loaded.ok) {
      expect(loaded.project.settings.pieceGapMm).toBe(16);
      const c = construct(loaded.project);
      expect(c.fabricPlan!.gapMm).toBe(16);
    }

    const invalidTooSmall = validateProject({
      ...base,
      settings: { ...base.settings, pieceGapMm: 0 },
    });
    expect(invalidTooSmall.ok).toBe(false);

    const invalidTooLarge = validateProject({
      ...base,
      settings: { ...base.settings, pieceGapMm: 120 },
    });
    expect(invalidTooLarge.ok).toBe(false);
  });
});
