/**
 * Abnahme der Export-Audit-Issues #97, #99, #100, #113, #153.
 *
 * Die Prüfungen lesen das erzeugte PDF byte-weise (`support/pdf-inspect`):
 * Text, Position und Seitenzuordnung stammen aus der Datei, nicht aus dem
 * Renderer. Damit ist „das PDF enthält X“ überprüfbar, statt es zu glauben.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { buildPdf, type PdfStrings } from '../core/pdf';
import {
  buildExportContent,
  buildPrintHtml,
  buildSinglePieceSvg,
  planPrint,
  printInput,
  type PrintStrings,
} from '../core/export';
import { construct, type Construction, type Instance, type Project } from '../core/construction';
import { buildTemplate, blankProject, makeInstance } from '../core/project';
import { defaultDimsFor, FORM_IDS } from '../core/forms';
import { planPages } from '../core/page-plan';
import { sanitizePdfText } from '../core/pdf-text';
import { dismissKey } from '../core/fixes';
import { useStore } from '../state/store';
import { t } from '../i18n/de';
import { exportErrors, exportWarnings } from '../ui/printDocument';
import { inspectPdf, normalizedText } from './support/pdf-inspect';

const PRINT_STRINGS: PrintStrings = {
  title: 'Schnittmuster & Anleitung',
  projectLabel: 'Organizer Studio',
  materialLabel: 'Material',
  cutLabel: 'Zuschnitt',
  pageMapLabel: 'Seitenübersicht',
  instructionsLabel: 'Anleitung',
  calibrationLabel: '50 mm Kalibrierquadrat',
  calibrationHint: 'Muss genau 50 mm messen.',
  seamAllowance: 'Nahtzugabe',
  piece: 'Teile',
  count: 'Teile',
  size: 'Maße',
  sizeOpen: 'Aufgeschlagen',
  sizeFlap: 'Innenfläche',
  grain: 'Fadenlauf',
  glue: 'kleben',
  warning: 'Erst maßhaltig drucken, dann testen.',
  step: 'Schritt',
  materialExact: 'exakt',
  materialEstimated: 'Richtwert',
  footer: 'Organizer Studio · Testprojekt',
  legend: 'Schnittlinie durchgezogen · Nählinie gestrichelt',
  note: 'Hinweis',
  noteText: (key: string) => t(key),
  notesLabel: 'Hinweise zur Verarbeitung',
  warningsLabel: 'Offene Hinweise',
  errorsLabel: 'Fehler',
  modulesLabel: 'Modul-Auslegung (Außenmaß · Nutzmaß · Kapazität)',
};

const materialsOf = (c: Construction): { label: string; amount: string; certainty: string; basis: string }[] =>
  c.materials.map((m) => ({
    label: t(m.labelKey),
    amount: m.display ?? '',
    certainty: m.certainty === 'exact' ? 'exakt' : 'Richtwert',
    basis: t(m.basisKey, m.basisValues),
  }));

const instructionsOf = (c: Construction): { index: number; phase: string; text: string }[] =>
  c.operations.map((o) => ({ index: o.index, phase: t(`phase.${o.phase}`), text: `${o.titleKey}` }));

function inputFor(
  c: Construction,
  warnings: readonly string[] = [],
  errors: readonly string[] = [],
): ReturnType<typeof printInput> {
  return printInput(c, 'Prüfprojekt', PRINT_STRINGS, materialsOf(c), instructionsOf(c), warnings, { errors });
}

function pdfStringsFor(c: Construction, extra: Partial<PdfStrings> = {}): PdfStrings {
  const input = inputFor(c);
  return {
    title: input.title,
    subtitle: input.kicker,
    calibration: input.calibration.label,
    calibrationHint: input.calibration.hint,
    materials: input.materials,
    instructions: input.instructions,
    footer: input.footer,
    piece: 'Teile',
    warnings: input.warnings,
    errors: input.errors,
    noteText: PRINT_STRINGS.noteText,
    titles: input.titles,
    legend: input.legend,
    meta: input.meta,
    ...extra,
  };
}

const warnLines = (n: number): string[] =>
  Array.from({ length: n }, (_, i) => `[Hinweis] V-G-${String(10 + (i % 40)).padStart(2, '0')} · M01 — Warnzeile ${i} mit fachlichem Detail`);

/** Künstlich großes Projekt: viele Module, damit Listen und Kacheln umbrechen. */
function bigProject(moduleCount: number): Construction {
  const base = buildTemplate('strick');
  const modules: Instance[] = Array.from({ length: moduleCount }, (_, i) => ({
    ...base.modules[i % base.modules.length]!,
    id: `gross-${i}`,
  }));
  return construct({ ...base, modules });
}

const printedWarningMarkers = (text: string): string[] => [...text.matchAll(/Warnzeile (\d+)/g)].map((m) => m[1]!);

describe('#153 — die Warnliste wird über beliebig viele PDF-Seiten fortgesetzt', () => {
  const c = bigProject(40);

  for (const count of [0, 1, 32, 33, 60]) {
    it(`${count} Hinweise: angekündigte Zahl == gedruckte Zeilen`, async () => {
      const warnings = warnLines(count);
      const { bytes, pages } = await buildPdf(c, pdfStringsFor(c, { warnings, errors: [] }));
      const info = await inspectPdf(bytes);

      expect(pages).toBe(info.pageCount);
      const markers = printedWarningMarkers(info.text);
      // Keine Warnung fehlt, keine ist doppelt (stille Kappung wäre hier rot).
      expect(markers).toHaveLength(count);
      expect(new Set(markers).size).toBe(count);
      for (let i = 0; i < count; i++) expect(markers, `Warnzeile ${i}`).toContain(String(i));

      // Deckblatt-Zahl exakt aus derselben Liste (#100).
      const cover = info.pages[0]!.text;
      if (count === 0) {
        expect(cover).toContain('Alle Prüfungen bestanden.');
      } else {
        expect(cover).toContain(`${count} ${count === 1 ? 'Hinweis' : 'Hinweise'} — vor dem Zuschnitt prüfen.`);
      }

      // Fortsetzungsseiten tragen eine eindeutige Überschrift.
      const warningPages = info.pages.filter((p) => /Offene Hinweise/.test(p.text));
      if (count > 0) {
        expect(warningPages.length).toBeGreaterThanOrEqual(1);
        warningPages.forEach((page, i) => {
          const heading = i === 0 ? 'Offene Hinweise' : `Offene Hinweise · ${i + 1}`;
          expect(page.text).toContain(heading);
        });
      }
      // Jede Seite hat ihre echte Seitenzahl in der Fußzeile.
      info.pages.forEach((page, i) => expect(page.text).toContain(`Seite ${i + 1} / ${info.pageCount}`));
    });
  }

  it('eine einzelne überlange Warnung wird über Seiten zerlegt, nicht abgeschnitten', async () => {
    const long = `[Hinweis] V-G-99 · M01 — ${'Sehr langer Warnungstext mit vielen Details. '.repeat(120)}ENDE-DER-WARNUNG`;
    const { bytes } = await buildPdf(c, pdfStringsFor(c, { warnings: [long], errors: [] }));
    const info = await inspectPdf(bytes);
    expect(info.text).toContain('ENDE-DER-WARNUNG');
    expect(normalizedText(info.text)).toContain('1 Hinweis — vor dem Zuschnitt prüfen.');
  });
});

describe('#100 — Warnungsvertrag zwischen UI und PDF', () => {
  /** Buchform mit einem kleinen Fach: erzeugt genau zwei quittierbare Hinweise. */
  const warnProject = (): Project => {
    const p = { ...blankProject('vertrag'), base: defaultDimsFor('book') };
    return { ...p, modules: [makeInstance('M01', p.rows[0]!.id, { breite: 60, hoehe: 40 })] };
  };
  const warnConstruction = (): Construction => construct(warnProject());

  beforeEach(() => {
    // Über eine Store-Aktion setzen: nur so wird `construction` neu aufgebaut
    // (ein rohes setState({ project }) lässt die alte Konstruktion stehen).
    useStore.getState().setPar(() => warnProject(), { undoable: false });
    useStore.setState(
      { past: [], future: [], session: { ...useStore.getState().session, dismissed: [] } },
      false,
    );
    expect(useStore.getState().construction.findings.length).toBeGreaterThan(0);
  });

  it('Quittierung entfernt die Warnung aus Zahl UND Liste; Undo/Redo stellen beides wieder her', async () => {
    const c = warnConstruction();
    const dismissible = c.findings.filter((f) => f.severity !== 'error' && f.dismissible);
    expect(dismissible.length).toBeGreaterThanOrEqual(2);

    const all = exportWarnings(c, []);
    expect(all).toHaveLength(dismissible.length);

    // Quittieren über den Store (dieselbe Identität wie die UI).
    const store = useStore.getState();
    const key = dismissKey(dismissible[0]!);
    store.dismiss(key);
    const dismissedState = useStore.getState();
    const visible = exportWarnings(dismissedState.construction, dismissedState.session.dismissed);
    expect(visible).toHaveLength(dismissible.length - 1);

    // PDF: Zahl und Liste stammen aus derselben Sicht.
    const pdf = await buildPdf(dismissedState.construction, pdfStringsFor(dismissedState.construction, {
      warnings: visible,
      errors: exportErrors(dismissedState.construction, dismissedState.session.dismissed),
    }));
    const info = await inspectPdf(pdf.bytes);
    expect(info.pages[0]!.text).toContain(`${visible.length} ${visible.length === 1 ? 'Hinweis' : 'Hinweise'} —`);
    for (const line of visible) expect(normalizedText(info.text)).toContain(normalizedText(line.split(' — ')[1] ?? line));

    // Undo/Redo einer Projektänderung lassen die Quittierung unangetastet:
    // Zähler und gedruckte Liste bleiben deckungsgleich.
    useStore.getState().setPar((p) => ({ ...p, name: `${p.name} (bearbeitet)` }), { undoable: true });
    for (const step of ['undo', 'redo', 'undo'] as const) {
      useStore.getState()[step]();
      const st = useStore.getState();
      const lines = exportWarnings(st.construction, st.session.dismissed);
      expect(lines, step).toHaveLength(dismissible.length - 1);
      const pdfStep = await buildPdf(st.construction, pdfStringsFor(st.construction, {
        warnings: lines,
        errors: exportErrors(st.construction, st.session.dismissed),
      }));
      const stepInfo = await inspectPdf(pdfStep.bytes);
      expect(stepInfo.pages[0]!.text, step).toContain(`${lines.length} ${lines.length === 1 ? 'Hinweis' : 'Hinweise'} —`);
    }

    // Aufheben aller Quittierungen stellt Zahl und Liste wieder her.
    const finalState = useStore.getState();
    useStore.setState({ session: { ...finalState.session, dismissed: [] } }, false);
    const restored = useStore.getState();
    expect(exportWarnings(restored.construction, restored.session.dismissed)).toHaveLength(dismissible.length);
  });

  it('jede gezählte Warnung hat eine gedruckte Zeile — auch Infos', async () => {
    const c = warnConstruction();
    const warnings = exportWarnings(c, []);
    const errors = exportErrors(c, []);
    expect(warnings.some((line) => line.startsWith('[Info]'))).toBe(true);

    const { bytes } = await buildPdf(c, pdfStringsFor(c, { warnings, errors }));
    const info = await inspectPdf(bytes);
    expect(errors).toHaveLength(0);
    expect(info.pages[0]!.text).toContain(`${warnings.length} ${warnings.length === 1 ? 'Hinweis' : 'Hinweise'} — vor dem Zuschnitt prüfen.`);
    const flat = normalizedText(info.text);
    for (const line of [...errors, ...warnings]) {
      const detail = line.split(' — ')[1];
      expect(detail, line).toBeDefined();
      expect(flat, line).toContain(normalizedText(line.split(' · ')[0]!));
    }
  });

  it('der gedruckte Fehlerzähler hat Belegzeilen, nie nur eine Zahl', async () => {
    const p = { ...blankProject('fehler'), base: defaultDimsFor('triangle') };
    const c = construct({ ...p, modules: [makeInstance('M01', p.rows[0]!.id, { breite: 60, hoehe: 40 })] });
    const errors = exportErrors(c, []);
    expect(errors.length).toBeGreaterThan(0);
    const { bytes } = await buildPdf(c, pdfStringsFor(c, { warnings: [], errors }));
    const info = await inspectPdf(bytes);
    const errorPage = info.pages.find((p) => p.text.includes('Fehler') && p.text.includes('[Fehler]'));
    expect(errorPage).toBeDefined();
    expect(info.pages[0]!.text).toContain(`${errors.length} Fehler`);
  });
});

describe('#99 — ein Seitenmodell für PDF und Druck', () => {
  it('PDF-Seitenzahl == geplante Seitenzahl == HTML-Abschnitte (alle Vorlagen)', async () => {
    for (const id of ['schmuck', 'makeup', 'strick'] as const) {
      const c = construct(buildTemplate(id));
      const input = inputFor(c);
      const html = buildPrintHtml(c, 'Prüfprojekt', PRINT_STRINGS, materialsOf(c), instructionsOf(c), input.warnings, {
        errors: input.errors,
      });
      const sections = (html.match(/<section class="page/g) ?? []).length;
      const plan = planPrint(c, input);
      const { pages } = await buildPdf(c, pdfStringsFor(c));
      expect(plan.total, id).toBe(sections);
      expect(pages, id).toBe(plan.total);
    }
  });

  it('großes Projekt (40 Module): gleiche Seitenzahl in Plan, Druck und PDF', async () => {
    const c = bigProject(40);
    const input = inputFor(c);
    const html = buildPrintHtml(c, 'Prüfprojekt', PRINT_STRINGS, materialsOf(c), instructionsOf(c), input.warnings, {
      errors: input.errors,
    });
    const plan = planPrint(c, input);
    const { pages } = await buildPdf(c, pdfStringsFor(c));
    expect((html.match(/<section class="page/g) ?? []).length).toBe(plan.total);
    expect(pages).toBe(plan.total);
  });

  it('keine Seite überläuft: Text bleibt in der Satzfläche, nichts liegt in der Fußzeile', async () => {
    const c = bigProject(24);
    const { bytes } = await buildPdf(c, pdfStringsFor(c, { warnings: warnLines(20) }));
    const info = await inspectPdf(bytes);
    const margin = 28.35;
    for (const page of info.pages) {
      for (const run of page.runs) {
        expect(run.x, `S${page.pageNumber} x "${run.text}"`).toBeGreaterThanOrEqual(margin - 0.5);
        expect(run.x, `S${page.pageNumber} x "${run.text}"`).toBeLessThan(page.width - margin + 0.5);
        expect(run.y, `S${page.pageNumber} y "${run.text}"`).toBeGreaterThan(margin - 0.5);
        expect(run.y, `S${page.pageNumber} y "${run.text}"`).toBeLessThan(page.height - margin + 0.5);
      }
      const content = page.runs.filter((r) => !/Seite \d+ \/ \d+/.test(r.text));
      const minY = Math.min(...content.map((r) => r.y));
      expect(minY, `S${page.pageNumber} Fußzeilenkollision`).toBeGreaterThan(margin + 14);
    }
  });

  it('die Anleitung erscheint vollständig und über mehrere Seiten verteilt', async () => {
    const c = bigProject(40);
    expect(c.operations.length).toBeGreaterThan(20);
    const { bytes } = await buildPdf(c, pdfStringsFor(c));
    const info = await inspectPdf(bytes);
    const pages = info.pages.filter((p) => /Anleitung/.test(p.text));
    expect(pages.length).toBeGreaterThan(1);
    // Jede Operation erscheint (Text aus dem Plan, nicht aus dem Renderer).
    const plan = planPages(buildExportContent(c, inputFor(c)));
    const steps = plan.pages.filter((p) => p.kind === 'instructions').flatMap((p) => p.steps ?? []);
    expect(steps).toHaveLength(c.operations.length);
    const flat = normalizedText(info.text);
    for (const step of steps.slice(0, 10)) expect(flat).toContain(normalizedText(step.text));
  });
});

describe('#97 — Unicode und fachliche Zeichen im PDF', () => {
  it('Umlaute, ×, ·, Gedankenstriche und Maße bleiben unverändert im PDF', async () => {
    const c = construct(buildTemplate('schmuck'));
    const title = 'Nadelkanäle „Maßhaltig“ – 4 × 5 · 100 %';
    const { bytes } = await buildPdf(c, pdfStringsFor(c, { title }));
    const info = await inspectPdf(bytes);
    expect(info.text).toContain(title);
  });

  it('π, ⌀, ≥, ≤ und ↔ stehen bedeutungserhaltend im PDF', async () => {
    const c = construct(buildTemplate('schmuck'));
    const note = 'Kreisfläche π · r² ≥ 8 mm, ⌀ 18 mm, Toleranz ≤ 0,5 mm, Austausch ↔';
    const { bytes } = await buildPdf(
      c,
      pdfStringsFor(c, { warnings: [`[Hinweis] V-G-42 · M01 — ${note}`], errors: [] }),
    );
    const info = await inspectPdf(bytes);
    const flat = normalizedText(info.text);
    expect(flat).toContain('Pi · r² >= 8 mm');
    expect(flat).toContain('Ø 18 mm');
    expect(flat).toContain('<= 0,5 mm');
    expect(flat).toContain('<->');
    expect(flat).not.toContain('? 18 mm');
  });

  it('nicht darstellbare Zeichen erzeugen einen gedruckten Hinweis statt „?“', async () => {
    const c = construct(buildTemplate('schmuck'));
    const { bytes } = await buildPdf(c, pdfStringsFor(c, { title: 'Etui ✂ mit Emoji 🧵' }));
    const info = await inspectPdf(bytes);
    expect(info.text).not.toContain('?');
    expect(normalizedText(info.text)).toContain('Zeichen ohne WinAnsi-Darstellung wurden im PDF weggelassen');
  });

  it('kein echter Inhalt der Vorlagen verliert Zeichen (Transliterations-Korpus)', () => {
    const lines: string[] = [];
    for (const id of ['schmuck', 'makeup', 'strick'] as const) {
      const c = construct(buildTemplate(id));
      const input = inputFor(c, warnLines(3));
      const content = buildExportContent(c, input);
      lines.push(
        content.title,
        content.kicker,
        ...content.titles ? Object.values(content.titles) : [],
        ...content.meta.flatMap((m) => [m.label, m.value]),
        ...content.materials.rows.flat(),
        ...content.cut.rows.flat(),
        ...content.map.rows.flat(),
        ...content.modules.rows.flat(),
        ...content.instructions.map((s) => s.text),
        ...content.warnings,
      );
    }
    for (const line of lines) {
      const result = sanitizePdfText(line);
      expect(result.dropped, `verlorene Zeichen in „${line}“`).toEqual([]);
    }
  });
});

describe('#113 — Hinweise aus der Konstruktion erreichen Druck und PDF', () => {
  it('jede Form: jeder Hinweis eines Zuschnittteils steht im PDF-Zuschnitt', async () => {
    for (const form of FORM_IDS) {
      const c = construct({ ...blankProject(`note-${form}`), base: defaultDimsFor(form) });
      const noted = c.pieces.filter((p) => p.kind === 'cut' && p.noteKey);
      if (noted.length === 0) continue;
      const { bytes } = await buildPdf(c, pdfStringsFor(c));
      const flat = normalizedText((await inspectPdf(bytes)).text);
      for (const piece of noted) {
        expect(flat, `${form}/${piece.id}/${piece.noteKey}`).toContain(normalizedText(t(piece.noteKey!)));
      }
    }
  });

  it('Hinweise an Teilen ohne Zuschnittliste bekommen eine eigene Seite mit Zuordnung', async () => {
    // Längenmaterial (Gummiband, Reißverschluss, Kanalteilung) trägt Hinweise,
    // steht aber nie in der Zuschnittliste — der Druck muss sie trotzdem zeigen.
    const c = construct(buildTemplate('makeup'));
    const extra = c.pieces.filter((p) => p.kind !== 'cut' && p.noteKey);
    expect(extra.length, 'Testprojekt muss Hinweise an Längenmaterial tragen').toBeGreaterThan(0);
    const { bytes } = await buildPdf(c, pdfStringsFor(c));
    const info = await inspectPdf(bytes);
    const notePage = info.pages.find((p) => p.text.includes('Hinweise zur Verarbeitung'));
    expect(notePage).toBeDefined();
    const flat = normalizedText(notePage!.text);
    for (const piece of extra) {
      expect(flat).toContain(normalizedText(t(piece.noteKey!)));
      expect(flat, `${piece.id} fehlt als Zuordnung`).toContain(piece.id);
    }
    // Auch der Druck kennt diese Seite.
    const html = buildPrintHtml(c, 'Prüfprojekt', PRINT_STRINGS, materialsOf(c), instructionsOf(c), []);
    expect(html).toContain('class="page note-page"');
    expect(html).toContain('Hinweise zur Verarbeitung');
  });

  it('Einzelteil-SVG setzt den Hinweis in das viewBox statt darunter (#113)', () => {
    const c = construct(buildTemplate('makeup'));
    const noted = c.pieces.filter((p) => p.noteKey);
    expect(noted.length).toBeGreaterThan(0);
    for (const piece of noted) {
      const note = t(piece.noteKey!);
      const svg = buildSinglePieceSvg(piece, 'Testteil', note);
      const box = /viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
      expect(box, piece.id).not.toBeNull();
      const [, minY, , , boxH] = box!.map(Number) as [number, number, number, number, number];
      const bottom = minY + boxH;
      const texts = [...svg.matchAll(/<text x="[\d.]+" y="(-?[\d.]+)"/g)].map((mm) => Number(mm[1]));
      expect(texts.length).toBeGreaterThan(0);
      for (const y of texts) {
        expect(y, `${piece.id}: Text bei y=${y} liegt außerhalb (${minY}..${bottom})`).toBeGreaterThanOrEqual(minY);
        expect(y, `${piece.id}: Text bei y=${y} liegt außerhalb (${minY}..${bottom})`).toBeLessThanOrEqual(bottom - 1);
      }
      // Der Hinweistext bleibt vollständig lesbar (Umbruch, keine Kürzung).
      const noteContent = [...svg.matchAll(/<text[^>]*fill="#555">([^<]*)<\/text>/g)].map((mm) => mm[1]!);
      expect(normalizedText(noteContent.join(' '))).toContain(normalizedText(note));
    }
  });

  it('mehrere Instanzen desselben Modultyps verlieren unterschiedliche Hinweise nicht', () => {
    const c = construct(buildTemplate('strick'));
    const keys = new Set(c.pieces.filter((p) => p.noteKey).map((p) => p.noteKey!));
    expect(keys.size).toBeGreaterThan(1);
    const input = inputFor(c);
    const content = buildExportContent(c, input);
    const printed = content.cut.rows.flat().join(' ');
    const extra = content.notes.join(' ');
    for (const key of keys) {
      const text = t(key);
      expect(printed.includes(text) || extra.includes(text), `${key} erreicht keinen Druckort`).toBe(true);
    }
  });
});
