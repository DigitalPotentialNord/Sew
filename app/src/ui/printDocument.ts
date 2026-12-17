/**
 * Ein Datenvertrag für alle Ausgaben (#100/#113/#99).
 *
 * Druckfenster, UI-PDF und Warnungsansicht lesen ab hier dieselbe Sicht auf
 * `construction.findings`: sichtbare Befunde (Quittierungen respektiert),
 * Fehler getrennt, Warnungen und Infos als EINE Hinweisliste mit Schweregrad,
 * Regel-ID und Modulbezug.
 *
 * Warum das nicht im Kern steht: Die Zeilen enthalten lokalisierten Text
 * (`t()`). Der Kern bleibt sprachfrei; hier wird formatiert, gezählt wird
 * anhand der fertigen Zeilen — nie getrennt davon.
 */
import { formatAmount, type Construction, type Project } from '../core/construction';
import { visibleFindings } from '../core/fixes';
import { industrialSpec } from '../core/industrial';
import { t } from '../i18n/de';
import type { Finding } from '../core/types';
import type { ExportInput, PrintStrings } from '../core/export';
import type { PdfStrings } from '../core/pdf';
import { operationLabel } from './operationLabel';

/** Vollständige Warnzeile für Druck/PDF: Schweregrad + Regel-ID + Modul + Detail. */
export function exportFindingLine(f: Finding, c: Construction): string {
  const sev = f.severity === 'error' ? 'Fehler' : f.severity === 'warn' ? 'Hinweis' : 'Info';
  let ctx = '';
  if (f.subject.kind === 'module') {
    const subjectId = f.subject.id;
    const mod = c.modules.find((m) => m.instanceId === subjectId);
    ctx = mod ? ` · ${mod.typeId}` : '';
  } else if (f.subject.kind === 'panel') {
    ctx = ' · Hauptteil';
  }
  return `[${sev}] ${f.ruleId}${ctx} — ${t(`rule.${f.ruleId}.detail`, f.values)}`;
}

/**
 * Die Hinweisliste, die gedruckt wird — und genau diese Liste wird gezählt.
 * Infos sind nicht weniger sichtbar als Warnungen: beide erscheinen im Panel
 * und im Export, damit keine Zahl eine Zeile behauptet, die fehlt.
 */
export function exportWarnings(c: Construction, dismissed: readonly string[]): string[] {
  return visibleFindings(c.findings, dismissed)
    .filter((f) => f.severity !== 'error')
    .map((f) => exportFindingLine(f, c));
}

/** Fehler sind nie quittierbar (#64) — sie werden gelistet, nicht nur gezählt. */
export function exportErrors(c: Construction, _dismissed: readonly string[] = []): string[] {
  return c.findings.filter((f) => f.severity === 'error').map((f) => exportFindingLine(f, c));
}

/** Deckblatt-Kennzahlen — identisch in Druck und PDF. */
function metaOf(c: Construction, pieceWord: string): { label: string; value: string }[] {
  const cut = c.pieces.filter((p) => p.kind === 'cut');
  const seam = c.pieces[0] ? Math.round((c.pieces[0].w - c.pieces[0].netW) / 2) : 0;
  return [
    { label: t('print.sizeOpen'), value: `${c.book.w} × ${c.book.h} mm` },
    { label: t('print.sizeFlap'), value: `${c.flap.w} × ${c.flap.h} mm` },
    { label: 'Teile', value: `${cut.length} ${pieceWord}` },
    { label: 'Nahtzugabe', value: `${seam} mm` },
  ];
}

export function materialRows(c: Construction): { label: string; amount: string; certainty: string; basis: string }[] {
  return c.materials.map((m) => ({
    label: t(m.labelKey) === m.labelKey ? t(`mat.${m.kind}`) : t(m.labelKey),
    amount: m.display ?? formatAmount(m.amount, m.unit),
    certainty: m.certainty === 'exact' ? t('mat.tab.exact') : t('mat.tab.estimated'),
    basis: `${t(m.basisKey, m.basisValues)}${m.purchaseHintKey ? ` · ${t(m.purchaseHintKey)}` : ''}`,
  }));
}

export function instructionRows(c: Construction, project: Project): { index: number; phase: string; text: string }[] {
  const modTypeById = new Map(c.modules.map((m) => [m.instanceId, m.typeId]));
  return c.operations.map((op) => {
    const modType = op.moduleId ? modTypeById.get(op.moduleId) : undefined;
    const spec = modType ? industrialSpec(modType) : undefined;
    const isoTag = spec
      ? ` [${spec.isoStitch} · ${spec.isoSeam} · ${spec.stitchLengthMm[0].toFixed(1).replace('.', ',')}–${spec.stitchLengthMm[1].toFixed(1).replace('.', ',')} mm]`
      : '';
    return { index: op.index, phase: t(`phase.${op.phase}`), text: `${operationLabel(op, project)}${isoTag}` };
  });
}

const pieceWord = (c: Construction): string =>
  c.pieces.filter((p) => p.kind === 'cut').length === 1 ? t('print.piece') : t('print.pieces');

const footerOf = (c: Construction, project: Project): string =>
  `${t('app.name')} · ${project.name} · Qualität ${c.evaluation.score}/100 (${c.evaluation.grade}) · Praxiswerte ${c.practiceVersion} · Konstruktion ${c.projectHash}`;

export function printStrings(c: Construction, project: Project): PrintStrings {
  return {
    title: project.name,
    projectLabel: t('app.name'),
    materialLabel: t('mat.tab.title'),
    cutLabel: 'Zuschnittübersicht',
    pageMapLabel: 'Seitenübersicht',
    instructionsLabel: t('instr.title'),
    calibrationLabel: t('pattern.calibration'),
    calibrationHint: t('pattern.calibrationHint'),
    seamAllowance: 'Nahtzugabe',
    piece: pieceWord(c),
    count: pieceWord(c),
    size: 'Maße',
    sizeOpen: t('print.sizeOpen'),
    sizeFlap: t('print.sizeFlap'),
    grain: 'Fadenlauf',
    glue: 'kleben',
    warning: 'Vor dem Zuschnitt: erst maßhaltig drucken, dann testen.',
    step: 'Schritt',
    materialExact: t('mat.tab.exact'),
    materialEstimated: t('mat.tab.estimated'),
    footer: footerOf(c, project),
    legend:
      'Schnittlinie durchgezogen · Nählinie gestrichelt · Bund/Falz strichpunktiert · Modul-Aufnähfelder punktiert · Fadenlauf mit Pfeil.',
    note: 'Hinweis',
    noteText: (key: string) => t(key),
    notesLabel: 'Hinweise zur Verarbeitung',
    warningsLabel: 'Offene Hinweise',
    errorsLabel: 'Fehler',
    modulesLabel: 'Modul-Auslegung (Außenmaß · Nutzmaß · Kapazität)',
  };
}

/** Der gemeinsame Export-Input (Druckfenster und Seitenzahl-Anzeige). */
export function exportInput(
  c: Construction,
  project: Project,
  dismissed: readonly string[],
  options: { instructionsOnly?: boolean } = {},
): ExportInput {
  const strings = printStrings(c, project);
  return {
    title: project.name,
    kicker: strings.projectLabel,
    calibration: { label: strings.calibrationLabel, hint: strings.calibrationHint },
    meta: metaOf(c, pieceWord(c)),
    materials: materialRows(c),
    instructions: instructionRows(c, project),
    warnings: exportWarnings(c, dismissed),
    errors: exportErrors(c, dismissed),
    footer: strings.footer,
    titles: {
      modules: strings.modulesLabel ?? 'Modul-Auslegung',
      errors: strings.errorsLabel ?? 'Fehler',
      warnings: strings.warningsLabel ?? 'Offene Hinweise',
      materials: strings.materialLabel,
      cut: strings.cutLabel,
      map: strings.pageMapLabel,
      notes: strings.notesLabel ?? 'Hinweise zur Verarbeitung',
      instructions: strings.instructionsLabel,
    },
    noteText: strings.noteText,
    legend: strings.legend,
    ...(options.instructionsOnly ? { instructionsOnly: true } : {}),
  };
}

/** PDF-Strings aus demselben Vertrag — die Kopie entsteht nur für den Export-Chunk. */
export function pdfStrings(c: Construction, project: Project, dismissed: readonly string[]): PdfStrings {
  const strings = printStrings(c, project);
  const input = exportInput(c, project, dismissed);
  return {
    title: project.name,
    subtitle: strings.projectLabel,
    calibration: strings.calibrationLabel,
    calibrationHint: strings.calibrationHint,
    materials: input.materials,
    instructions: input.instructions,
    footer: strings.footer,
    piece: pieceWord(c),
    warnings: input.warnings,
    errors: input.errors,
    noteText: (key: string) => t(key),
    titles: input.titles,
    legend: strings.legend,
    meta: input.meta,
  };
}
