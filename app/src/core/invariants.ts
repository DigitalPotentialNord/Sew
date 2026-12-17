/**
 * Umfassende Invarianten-Prüfung für die gesamte Konstruktions-Pipeline.
 *
 * Reine, deterministische Selbstprüfung über 18 mathematische und nähtechnische
 * Zusicherungen — eingesetzt in Property-Tests, Regressions-Tests und Audits.
 */
import { mm, rectsOverlap } from './geometry';
import { construct, SHEET_MATERIAL_KINDS, type Construction, type Project } from './construction';
import { applyFix } from './fixes';
import { designView, moduleChannelKey, normalizeBase, panelChannels } from './forms';
import { verifyNestingInvariants, type NestingPieceInput } from './nesting';
import { PRACTICE } from './practice';

export interface InvariantViolation {
  readonly code: string;
  readonly message: string;
}

const isFiniteInt = (n: number): boolean => Number.isFinite(n) && Math.floor(n) === n && !Object.is(n, -0);

/**
 * Prüft alle harten Invarianten einer Konstruktion. Gibt ein leeres Array
 * zurück, wenn alle Zusicherungen erfüllt sind.
 */
export function checkConstructionInvariants(p: Project, c: Construction): readonly InvariantViolation[] {
  const out: InvariantViolation[] = [];
  const fail = (code: string, message: string): void => {
    out.push({ code, message });
  };

  // INV-01: Determinismus
  const again = construct(p);
  if (again.projectHash !== c.projectHash) {
    fail('INV-01', `projectHash nicht deterministisch: ${c.projectHash} !== ${again.projectHash}`);
  }
  if (again.evaluation.score !== c.evaluation.score || again.evaluation.grade !== c.evaluation.grade) {
    fail('INV-01', `evaluation nicht deterministisch`);
  }

  // INV-02: Buch- & Flap-Geometrie exakt & ganzzahlig (aus normalisierter Grundform)
  const d = designView(normalizeBase(p.base));
  if (c.book.w !== d.bookW || c.book.h !== d.bookH) {
    fail('INV-02', `book=${c.book.w}×${c.book.h}, erwartet ${d.bookW}×${d.bookH}`);
  }
  if (c.flap.w !== d.faceW || c.flap.h !== d.faceH) {
    fail('INV-02', `flap=${c.flap.w}×${c.flap.h}, erwartet ${d.faceW}×${d.faceH}`);
  }

  // INV-03: Schnittteile gültig, positiv, netRect liegt in cutRect
  for (const pc of c.pieces) {
    if (pc.kind !== 'cut') continue;
    if (!isFiniteInt(pc.w) || !isFiniteInt(pc.h) || pc.w <= 0 || pc.h <= 0) {
      fail('INV-03', `Teil ${pc.id}: ungültige Zuschnittmaße ${pc.w}×${pc.h}`);
    }
    if (!isFiniteInt(pc.netW) || !isFiniteInt(pc.netH) || pc.netW <= 0 || pc.netH <= 0) {
      fail('INV-03', `Teil ${pc.id}: ungültige Nettomaße ${pc.netW}×${pc.netH}`);
    }
    if (
      pc.netRect.x < 0 ||
      pc.netRect.y < 0 ||
      pc.netRect.x + pc.netRect.w > pc.cutRect.w ||
      pc.netRect.y + pc.netRect.h > pc.cutRect.h
    ) {
      fail('INV-03', `Teil ${pc.id}: netRect außerhalb cutRect`);
    }
  }

  // INV-04: Panel-Außen immer vorhanden; Panel-Futter genau bei hasLining
  const hasOuter = c.pieces.some((pc) => pc.id === 'panel-aussen');
  const hasLining = c.pieces.some((pc) => pc.id === 'panel-futter');
  if (!hasOuter) fail('INV-04', 'panel-aussen fehlt');
  if (hasLining !== p.base.hasLining) {
    fail('INV-04', `panel-futter=${String(hasLining)} widerspricht hasLining=${String(p.base.hasLining)}`);
  }

  // INV-05: Jedes platzierte Modul besitzt >= 1 Schnittteil und >= 1 Operation
  for (const m of p.modules) {
    if (!c.pieces.some((pc) => pc.sourceModuleId === m.id)) {
      fail('INV-05', `Modul ${m.id} (${m.typeId}) hat kein Schnittteil`);
    }
    if (!c.operations.some((op) => op.moduleId === m.id)) {
      fail('INV-05', `Modul ${m.id} (${m.typeId}) hat keine Operation`);
    }
  }

  // INV-06 & INV-07: Zuschnittpläne aller Flächenmaterialien überlappungsfrei, abstandstreu & vollständig
  // #92: Kein Teil mit nichtpositiver Stückzahl darf Nesting/Export erreichen —
  // sonst entsteht ein semantisch leeres Schnittteil, das stillschweigend
  // verschwindet, während die Anleitung es weiter beschreibt.
  c.pieces.forEach((pc, idx) => {
    if (!Number.isFinite(pc.count) || pc.count < 1 || !Number.isInteger(pc.count)) {
      fail('INV-19', `Teil ${pc.nameKey} (Index ${idx}) hat ungültige Stückzahl ${String(pc.count)}`);
    }
  });
  if (c.fabricPlan) {
    const expectedFabricCount = c.pieces
      .filter((pc) => pc.kind === 'cut' && pc.material === 'fabric')
      .reduce((sum, pc) => sum + pc.count, 0);
    if (c.fabricPlan.pieces.length !== expectedFabricCount) {
      fail('INV-07', `fabricPlan hat ${c.fabricPlan.pieces.length} Teile, erwartet ${expectedFabricCount}`);
    }
  }
  for (const kind of SHEET_MATERIAL_KINDS) {
    const matPlan = c.fabricPlans[kind];
    if (!matPlan) continue;
    const expectedInputs: NestingPieceInput[] = [];
    c.pieces.forEach((pc, idx) => {
      if (pc.kind !== 'cut' || pc.material !== kind) return;
      expectedInputs.push({
        id: pc.id,
        w: pc.w,
        h: pc.h,
        netRect: pc.netRect,
        radius: pc.radius,
        ...(pc.cutPoly && pc.cutPoly.length >= 3 && pc.shape !== 'circle'
          ? { contour: pc.cutPoly.map((pt) => ({ x: mm(pt.x), y: mm(pt.y) })) }
          : {}),
        count: pc.count,
        material: pc.material,
        grain: pc.grain,
        foldEdge: pc.foldEdge,
        role: pc.role === 'construction' ? 'panel' : pc.role,
        sourceModuleId: pc.sourceModuleId,
        sourcePieceIndex: idx,
      });
    });
    const nestingErrors = verifyNestingInvariants(matPlan, expectedInputs);
    for (const err of nestingErrors) {
      fail('INV-06', `fabricPlans.${kind}: ${err}`);
    }
  }

  // INV-08: Operations-DAG azyklisch, lückenlos 1..N, Abhängigkeiten strikt vor Nachfolgern, V-O-01/V-O-02
  const opIndex = new Map<string, number>();
  c.operations.forEach((op, idx) => {
    if (op.index !== idx + 1) fail('INV-08', `Operation ${op.id} hat Index ${op.index}, erwartet ${idx + 1}`);
    opIndex.set(op.id, idx);
  });
  for (const op of c.operations) {
    const myIdx = opIndex.get(op.id)!;
    for (const dep of op.dependsOn) {
      const depIdx = opIndex.get(dep);
      if (depIdx === undefined || depIdx >= myIdx) {
        fail('INV-08', `Operation ${op.id} hängt von ${dep} ab, Reihenfolge verletzt`);
      }
    }
  }
  const closeIdx = opIndex.get('op-close');
  const turnIdx = opIndex.get('op-turn');
  if (closeIdx !== undefined && turnIdx !== undefined && closeIdx >= turnIdx) {
    fail('INV-08', 'op-close muss vor op-turn liegen');
  }
  for (const op of c.operations) {
    const idx = opIndex.get(op.id)!;
    if ((op.kind === 'stitch-divider' || op.kind === 'insert-strap' || op.kind === 'install-zip' || op.kind === 'baste') && closeIdx !== undefined && idx >= closeIdx) {
      fail('INV-08', `V-O-01 verletzt: ${op.kind} (${op.id}) liegt nicht vor close-panel`);
    }
    if ((op.kind === 'attach-button' || op.kind === 'attach-snap') && turnIdx !== undefined && idx <= turnIdx) {
      fail('INV-08', `V-O-02 verletzt: ${op.kind} (${op.id}) liegt nicht nach turn`);
    }
  }
  // V-O-03/V-O-04: Die Endkontrolle liegt nach JEDER Montageoperation und ist
  // der letzte Schritt der Anleitung (#62) — unabhängig davon, ob der Builder
  // die Kante selbst gezogen hat.
  const finalIdx = opIndex.get('op-final');
  if (finalIdx !== undefined) {
    for (const op of c.operations) {
      const idx = opIndex.get(op.id)!;
      if ((op.kind === 'attach-button' || op.kind === 'attach-snap') && idx > finalIdx) {
        fail('INV-08', `V-O-03 verletzt: ${op.kind} (${op.id}) liegt nach der Endkontrolle`);
      }
    }
    if (finalIdx !== c.operations.length - 1) {
      fail('INV-08', `V-O-04 verletzt: final-check ist nicht die letzte Operation (Index ${finalIdx + 1} von ${c.operations.length})`);
    }
  }

  // INV-09..12: Findings-Regeln R2/R3 + Fix-Sicherheit (Fix-Angebote optional)
  for (const f of c.findings) {
    if (f.severity === 'error' && f.dismissible) {
      fail('INV-09', `R3 verletzt: Error ${f.ruleId} darf nicht dismissible sein`);
    }
    // Ein automatischer Fix ist optional: wenn kein zulässiger Ein-Schritt-
    // Zielwert die Regel beseitigt, ist kein Vorschlag sicherer als ein
    // wirkungsloser. Angebots-Fixes werden vor der Anzeige nachvalidiert.
    const vals = Object.values(f.values);
    const hasFiniteNum = vals.some((v) => typeof v === 'number' && Number.isFinite(v));
    if (!hasFiniteNum) {
      fail('INV-11', `R2 verletzt: ${f.ruleId} enthält keine endliche Zahl in values`);
    }
    if (f.fix) {
      const fixed = applyFix(p, f.fix);
      if (fixed.updatedAt !== p.updatedAt) {
        fail('INV-12', `Fix ${f.fix.kind} hat updatedAt im Kern verändert`);
      }
    }
  }

  // INV-13 & INV-14: Zähler & Hartes Bewertungs-Gate konsistent
  const errCount = c.findings.filter((f) => f.severity === 'error').length;
  const warnCount = c.findings.filter((f) => f.severity === 'warn').length;
  if (c.metrics.errorCount !== errCount) fail('INV-14', `metrics.errorCount=${c.metrics.errorCount} !== ${errCount}`);
  if (c.metrics.warnCount !== warnCount) fail('INV-14', `metrics.warnCount=${c.metrics.warnCount} !== ${warnCount}`);
  // Ein ungültiger Flächenplan sperrt die Freigabe genauso hart wie ein Error
  // (#63) — die Bewertung darf einen solchen Zustand nie als gültig darstellen.
  const planInvalid = [c.fabricPlan, ...SHEET_MATERIAL_KINDS.map((k) => c.fabricPlans[k])].some(
    (plan) => plan != null && plan.pieces.length > 0 && !plan.valid,
  );
  if (errCount > 0 || planInvalid) {
    if (c.evaluation.verdict !== 'blocked' || c.evaluation.grade !== 'F' || c.evaluation.score > 49) {
      fail('INV-13', `Hartes Gate verletzt bei ${errCount} Fehlern / PlanInvalid=${String(planInvalid)}: verdict=${c.evaluation.verdict}, grade=${c.evaluation.grade}, score=${c.evaluation.score}`);
    }
  } else if (warnCount > 0) {
    if (c.evaluation.verdict !== 'caution' || c.evaluation.grade === 'A' || c.evaluation.grade === 'A+') {
      fail('INV-13', `Warn-Gate verletzt bei ${warnCount} Hinweisen: verdict=${c.evaluation.verdict}, grade=${c.evaluation.grade}`);
    }
  } else if (c.evaluation.verdict !== 'approved') {
    fail('INV-13', `0 Fehler / 0 Hinweise sollte approved sein, war ${c.evaluation.verdict}`);
  }

  // ── Abdeckung durch das REGELWERK statt durch beliebige andere Fehler ─────
  // (#69): Die Invarianten prüfen jede Geometrie-Feststellung unabhängig von
  // allem anderen. Ausgenommen ist nur, was die Regeln selbst bereits als
  // harten Error für GENAU dieses Subjekt (Modul, Zeile, Gesamthöhe) melden —
  // ein irrelevanter Eckenradius-Fehler darf einen stillen Überlauf nie
  // maskieren.
  const errorFindings = c.findings.filter((f) => f.severity === 'error');
  const errModuleIds = new Set(errorFindings.flatMap((f) => (f.subject.kind === 'module' ? [f.subject.id] : [])));
  const rowNamesById = new Map(p.rows.map((r) => [r.id, r.name]));

  // Kanalbündel (Regression C): panelbasiert zählt die FLÄCHE, sonst `side`.
  const channels = panelChannels(normalizeBase(p.base));
  const channelKeyOf = (m: { readonly side: 'left' | 'right'; readonly panelId?: string }): string =>
  moduleChannelKey(channels, m);
  const channelByKey = (key: string): (NonNullable<typeof channels>)[number] | undefined =>
    channels?.find((ch) => ch.id === key);
  const channelLabelOf = (m: { readonly side: 'left' | 'right'; readonly panelId?: string }): string =>
    channelByKey(channelKeyOf(m))?.name ?? m.side;

  const coveredByRule = (m: (typeof c.modules)[number]): boolean =>
    errModuleIds.has(m.instanceId) ||
    errorFindings.some(
      (f) =>
        (f.ruleId === 'V-G-01' &&
          f.values.zeile === rowNamesById.get(m.rowId) &&
          // Panelbasiert gilt V-G-01 pro Fläche — nur der eigene Kanal deckt ab.
          (!channels || f.values.seite === channelLabelOf(m))) ||
        f.ruleId === 'V-G-13',
    );

  // INV-15: Modulpositionen pro Fläche — zeilengepackte Innen-Module überlappen nie;
  // Außenkanten-Module ragen nie in den Innenraum hinein.
  const rightOrigin = d.rightOrigin;
  const bySlot = new Map<string, typeof c.modules[number][]>();
  for (const m of c.modules) {
    if (m.exterior) {
      // INV-20: Außenkanten-Bauteile (fore/top/bottom/wrap) ragen niemals in den Innenraum hinein!
      if (m.anchorEdge && m.anchorEdge !== 'surface') {
        const interiorRect = { x: 0 as typeof m.rect.x, y: 0 as typeof m.rect.y, w: c.book.w, h: c.book.h };
        if (rectsOverlap(m.rect, interiorRect)) {
          fail('INV-20', `Außen-Bauteil ${m.instanceId} (${m.typeId}) ragt in den Innenraum hinein!`);
        }
      }
    } else {
      const chMin = channels ? channelByKey(channelKeyOf(m)) : undefined;
      const minX = chMin
        ? chMin.xMm + PRACTICE.edgeMarginMm
        : m.side === 'right'
          ? rightOrigin + PRACTICE.edgeMarginMm
          : PRACTICE.edgeMarginMm;
      if (!m.freePositioned && m.rect.x < minX) {
        fail('INV-15', `Modul ${m.instanceId} beginnt links vom Rand (${m.rect.x} < ${minX})`);
      }
      if (m.freePositioned && !coveredByRule(m) && (m.rect.x < minX - 0.5 || m.rect.y < PRACTICE.edgeMarginMm - 0.5)) {
        fail('INV-15', `Freies Modul ${m.instanceId} überschreitet Rand/Falz ohne Error-Finding!`);
      }
      if (!m.freePositioned) {
        const key = `${m.rowId}|${channelKeyOf(m)}`;
        const arr = bySlot.get(key) ?? [];
        arr.push(m);
        bySlot.set(key, arr);
      }
    }
    // INV-19: Äußere Nahtzugaben-Kontur (seamRect) umschließt Fertigmaß (rect) strikt
    const ea = m.edgeAllowances;
    if (
      ea.top < 4 || ea.right < 4 || ea.bottom < 4 || ea.left < 4 ||
      m.seamRect.x > m.rect.x + 0.01 ||
      m.seamRect.y > m.rect.y + 0.01 ||
      m.seamRect.x + m.seamRect.w < m.rect.x + m.rect.w - 0.01 ||
      m.seamRect.y + m.seamRect.h < m.rect.y + m.rect.h - 0.01
    ) {
      fail('INV-19', `Nahtzugaben-Kontur von ${m.instanceId} umschließt das Fertigmaß nicht sauber.`);
    }
  }
  for (const [key, list] of bySlot) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (rectsOverlap(list[i]!.rect, list[j]!.rect)) {
          fail('INV-15', `Module in Slot ${key} überlappen sich: ${list[i]!.instanceId} & ${list[j]!.instanceId}`);
        }
      }
    }
  }
  for (let i = 0; i < c.modules.length; i++) {
    const a = c.modules[i]!;
    if (a.exterior) continue;
    for (let j = i + 1; j < c.modules.length; j++) {
      const b = c.modules[j]!;
      if (b.exterior) continue;
      const sameRegion = channels ? true : a.side === b.side;
      if (sameRegion && rectsOverlap(a.rect, b.rect) && !coveredByRule(a) && !coveredByRule(b)) {
        fail('INV-15', `Stille 2D-Überlappung ohne Error-Finding: ${a.instanceId} & ${b.instanceId}`);
      }
    }
  }

  // INV-16 & INV-17: Kein stiller Überlauf ohne harten Error (Innen-Module).
  // Panelbasiert gelten die Grenzen der EIGENEN Fläche (flächenrelativ).
  for (const m of c.modules) {
    if (m.exterior) continue;
    const chM = channels ? channelByKey(channelKeyOf(m)) : undefined;
    // Ursprung UND Breite des eigenen Kanals — die Breite ist immer die
    // Flächenbreite (`d.faceW`), NICHT `rightOrigin + faceW`: sonst läge die
    // Grenze bei Projekten mit Bund um `rightOrigin` zu weit rechts und
    // INV-16 würde einen echten Überlauf nie melden.
    const chanX = chM ? chM.xMm : m.side === 'right' ? rightOrigin : 0;
    const boundW = chM ? chM.widthMm : d.faceW;
    const boundH = chM ? chM.heightMm : d.faceH;
    const maxX = chanX + PRACTICE.edgeMarginMm + (boundW - 2 * PRACTICE.edgeMarginMm);
    if (m.rect.x + m.rect.w > maxX + 0.5 && !coveredByRule(m)) {
      fail('INV-16', `Stiller Breitenüberlauf bei ${m.instanceId} ohne Error-Finding!`);
    }
    if (m.rect.y + m.rect.h > PRACTICE.edgeMarginMm + (boundH - 2 * PRACTICE.edgeMarginMm) + 0.5 && !coveredByRule(m)) {
      fail('INV-17', `Stiller Höhenüberlauf bei ${m.instanceId} ohne Error-Finding!`);
    }
  }

  // INV-18: Materialien valide & Stoff/Futter/Garn stets estimated
  for (const mat of c.materials) {
    if (!Number.isFinite(mat.amount) || mat.amount <= 0) {
      fail('INV-18', `Ungültige Materialmenge bei ${mat.spec}: ${mat.amount}`);
    }
    if ((mat.kind === 'fabric' || mat.kind === 'contrast' || mat.kind === 'lining' || mat.kind === 'thread') && mat.certainty !== 'estimated') {
      fail('INV-18', `Material ${mat.kind} muss certainty='estimated' sein`);
    }
  }

  return out;
}

export function assertConstructionInvariants(p: Project, c: Construction): void {
  const violations = checkConstructionInvariants(p, c);
  if (violations.length > 0) {
    const summary = violations.map((v) => `[${v.code}] ${v.message}`).join('\n');
    throw new Error(`Konstruktions-Invarianten verletzt (${violations.length}):\n${summary}`);
  }
}
