/**
 * Innenleben einer Produktform: welche Module, in welcher Größe, in welcher
 * Zeile — **abgeleitet** aus den Produktmaßen und Optionen.
 *
 * Warum eigene Datei: die Landingpage/`newProject` kann eine Produktform leer
 * öffnen (der Nutzer gestaltet selbst), die Projektvorlagen brauchen aber ein
 * sinnvolles Innenleben. Beides muss **dieselbe** Rechnung sein, sonst driftet
 * „Vorlage laden“ und „Größe ändern“ auseinander.
 *
 * Regel: Nichts hier ist ein fester Wert. Jede Breite/Höhe folgt aus
 * `designView(base)` und den Modul-Mindestgrößen. Eine 240-mm-Make-up-Box
 * bekommt andere Pinselfächer als eine 300-mm-Box.
 *
 * Reine Funktionen, kein React, kein DOM, keine Zeit, kein Zufall.
 */
import type { Project, ProjectBase, Instance } from './construction';
import type { ModuleTypeId } from './types';
import { designView, isProductFormId, normalizeBase, optNum, optStr, optBool } from './forms';
import { PRACTICE } from './practice';
import { moduleFootprintMm } from './module-footprints';
import { pocketBaseFunctionalMinHeightMm, pocketFunctionalMinHeightMm } from './module-geometry';
import { moduleDef } from './modules';

/** Ein Modulwunsch: Typ, Zeile, Parameter, Seite — vollständig rekombinierbar. */
export interface LayoutModule {
  readonly typeId: ModuleTypeId;
  /** 0-basierter Zeilenindex; wird auf vorhandene Zeilen abgebildet. */
  readonly row: number;
  readonly params?: Readonly<Record<string, number | string | boolean>>;
  readonly side?: 'left' | 'right';
}

export interface InteriorLayout {
  readonly rowNames: readonly string[];
  readonly modules: readonly LayoutModule[];
}

/**
 * Nutzbarer Innenraum — dieselben Ränder, die auch `layout()` in
 * construction.ts abzieht. Eine Zahl, die hier anders gerechnet wird als dort,
 * erzeugt Modulüberläufe (V-G-01/V-G-14), obwohl der Plan „passt“.
 */
function innerBox(base: ProjectBase): { w: number; h: number; d: number } {
  const d = designView(normalizeBase(base));
  // `layout()` gibt jeder Zeile `availH − Summe der anderen Zeilen`. Damit ein
  // Modul nicht genau auf der Grenze sitzt (Rundung, Mindestwerte, Einschlag-
  // Saum), bleibt hier ein Sicherheitsrand — abgerundet, weil die geprüfte
  // Zeilenhöhe ganzzahlig gerundet wird und sonst genau 1 mm fehlt.
  return {
    w: Math.max(40, Math.floor(d.faceW - 2 * PRACTICE.edgeMarginMm - PRACTICE.layoutSafetyMm)),
    h: Math.max(40, Math.floor(d.faceH - 2 * PRACTICE.edgeMarginMm - PRACTICE.layoutSafetyMm)),
    d: d.spineW,
  };
}

/** Teilt eine Breite in `n` gleich breite Fächer, die zusammen passen. */
function split(n: number, total: number, gap = 6): readonly number[] {
  const usable = total - gap * (n - 1);
  const each = Math.max(20, Math.floor(usable / Math.max(1, n)));
  return Array.from({ length: n }, () => each);
}

/**
 * Ein Feld eines Modultyps, falls vorhanden — und ob es überhaupt ein
 * **steuerbares** Feld ist (`role: 'dependent'`/`derived` heißt: abgeleitet,
 * z. B. die Kanalbreite aus der Nadellänge). Solche Felder darf ein Layout
 * nicht setzen; es muss den Parameter dahinter ändern.
 */
function fieldOf(typeId: ModuleTypeId, key: string) {
  const def = moduleDef(typeId);
  return def.fields.find((f) => f.key === key);
}

/** Ist der Parameter am Modul ein echtes Eingabefeld? */
function settable(typeId: ModuleTypeId, key: string): boolean {
  const f = fieldOf(typeId, key);
  return Boolean(f && f.role !== 'dependent');
}

/**
 * Saumbreite eines aufgesetzten Fachs auf den Rand begrenzen.
 *
 * Ein Einschlag-Saum liegt als Zugabe HINTER dem Fach (die Nahtkante ist die
 * obere Kante). Läuft diese Zugabe über den Rand der Fläche hinaus, meldet
 * V-G-24 einen Überstand — obwohl die Naht stimmt. Die Saumbreite darf deshalb
 * höchstens so breit sein wie der Rand, an dem das Fach sitzt.
 */
function capHem(params: Record<string, number | string | boolean>): Record<string, number | string | boolean> {
  if (params.saum !== 'einschlag') return params;
  const maxHem = PRACTICE.edgeMarginMm;
  if (Number(params.saumbreite ?? 0) <= maxHem) return params;
  return { ...params, saumbreite: maxHem };
}

/**
 * Parameter auf den Wertebereich ihres Feldes begrenzen.
 *
 * Das Layout rechnet mit runden Wunschmaßen (z. B. „36 mm hoch“), das Feld
 * erlaubt aber erst ab 40 mm. Ohne diesen Schritt enthielte eine Vorlage Werte,
 * die das Formular selbst nie erzeugen kann — der Import würde sie zu Recht
 * ablehnen. Die Begrenzung passiert deshalb EINMAL zentral, statt an jeder
 * Layout-Stelle denselben Mindestwert zu wiederholen.
 */
function clampParams(typeId: ModuleTypeId, params: Record<string, number | string | boolean>): Record<string, number | string | boolean> {
  let out = params;
  for (const f of moduleDef(typeId).fields) {
    const v = out[f.key];
    if (typeof v !== 'number' || v === 0) continue;
    if (f.kind !== 'length' && f.kind !== 'count') continue;
    const min = f.min ?? v;
    const max = f.max ?? v;
    const clamped = Math.min(max, Math.max(min, v));
    if (clamped !== v) out = { ...out, [f.key]: Math.round(clamped) };
  }
  return out;
}

/** Breite eines Moduls, wie die Layout-Engine sie messen wird. */
function footprintW(typeId: ModuleTypeId, params: Record<string, number | string | boolean>): number {
  if (typeId === 'M09') return Math.round(Number(params.breite ?? 100));
  return Math.round(moduleFootprintMm(typeId, params as never).w);
}

/** Höhe eines Moduls, wie die Layout-Engine sie messen wird. */
function footprintH(typeId: ModuleTypeId, params: Record<string, number | string | boolean>): number {
  if (typeId === 'M09') return Math.max(24, Math.round(Number(params.polsterung ?? 6)) + 12);
  return Math.round(moduleFootprintMm(typeId, params as never).h);
}

/**
 * Ein Modul so beschneiden, dass es in die freie Breite passt.
 *
 * Bei Modulen mit steuerbarer `breite` wird diese gesetzt. Bei Modulen mit
 * abgeleiteter Breite (M06: Kanalbreite folgt aus Nadellänge und Paaren) wird
 * der **Ursprung** verkleinert — die Nadellänge —, weil ein Überschreiben der
 * abgeleiteten Breite die Zuschnittteile und die Prüfungen auseinanderreißt.
 */
function fitWidth(
  typeId: ModuleTypeId,
  params: Record<string, number | string | boolean>,
  maxW: number,
): Record<string, number | string | boolean> {
  const out = { ...params };
  if (settable(typeId, 'breite')) {
    const f = fieldOf(typeId, 'breite');
    const minW = Math.max(20, f?.min ?? 20);
    // Die Frontbreite ist die Fertigbreite; die Fußabdruck-Breite kann durch
    // Seitenfalten (`inhaltTiefe`) größer sein. Deshalb auf den Fußabdruck
    // herunterrechnen, nicht auf `breite` selbst.
    const depth = Number(out.inhaltTiefe ?? 0);
    const target = Math.max(minW, Math.min(Number(out.breite ?? maxW), Math.round(maxW - 2 * depth)));
    out.breite = Math.round(target);
    // Reicht das nicht (sehr kleine Zeile), die Seitenfalte mitnehmen.
    let guard = 0;
    while (footprintW(typeId, out) > maxW && depth > 0 && guard < 10) {
      guard += 1;
      out.inhaltTiefe = Math.max(0, Number(out.inhaltTiefe ?? 0) - 2);
    }
    return out;
  }
  // Abgeleitete Breite: den steuerbaren Parameter verkleinern, der sie trägt.
  const needle = fieldOf(typeId, 'nadellaenge');
  if (needle && typeof out.nadellaenge === 'number') {
    const cur = footprintW(typeId, out);
    if (cur > maxW) {
      const factor = maxW / Math.max(1, cur);
      out.nadellaenge = Math.round(
        Math.max(needle.min ?? 60, Math.min(needle.max ?? 400, Number(out.nadellaenge) * factor)),
      );
      out.paare = 1;
    }
  }
  return out;
}

/**
 * Passt eine Zeile in die verfügbare Breite: das breiteste Modul wird so lange
 * verkleinert, bis die Summe passt. Gibt die Zeile unverändert zurück, wenn sie
 * schon passt.
 */
function fitRow(mods: readonly LayoutModule[], availW: number): LayoutModule[] {
  const out = [...mods];
  const total = (): number => out.reduce((a, m) => a + footprintW(m.typeId, (m.params ?? {}) as never), 0);
  let guard = 0;
  while (total() > availW && guard < 40) {
    guard += 1;
    let idx = -1;
    let widest = -1;
    for (let i = 0; i < out.length; i++) {
      const m = out[i]!;
      const w = footprintW(m.typeId, (m.params ?? {}) as never);
      // Nur Module verkleinern, die überhaupt Spielraum haben.
      const f = fieldOf(m.typeId, 'breite');
      const minW = Math.max(20, f?.min ?? 20);
      if (w > minW && w > widest) {
        widest = w;
        idx = i;
      }
    }
    if (idx < 0) break;
    const m = out[idx]!;
    const f = fieldOf(m.typeId, 'breite');
    const minW = Math.max(20, f?.min ?? 20);
    const next = fitWidth(m.typeId, (m.params ?? {}) as never, Math.max(minW, widest - 8));
    const after = footprintW(m.typeId, next);
    // Kein Fortschritt möglich (z. B. Modul ohne beeinflussbaren Parameter):
    // Modul aus der Zeile nehmen, statt eine Überfüllung zu produzieren.
    if (after >= widest) {
      out.splice(idx, 1);
      continue;
    }
    out[idx] = { ...m, params: next };
  }
  return out;
}

/**
 * Harte Mindesthöhe je Modultyp, wenn das Modul eine eigene Prüfung hat, die
 * sonst feuert (M17: Sichtfenster `hoehe − 2·Blende ≥ 24`). Ein Layout darf
 * ein Modul nicht unter seine konstruktive Grenze schrumpfen.
 */
function minHeightOf(typeId: ModuleTypeId, params: Record<string, number | string | boolean>): number {
  // Fenster = hoehe − 2·Blende − 8 ≥ 24  ⇒  hoehe ≥ 32 + 2·Blende; bei
  // Blende 18 also mindestens 68 mm. Darunter Klemmrand, nicht schrumpfen.
  if (typeId === 'M17') return 32 + 2 * Number(params.blendenHoehe ?? 18);
  // M01 hat eine FUNKTIONALE Untergrenze (Saumbreite + Nahtrand) — die harte
  // Feldgrenze (25 mm) ist kleiner und würde einen unbenutzbaren Rest erzeugen.
  if (typeId === 'M01') return Math.max(pocketBaseFunctionalMinHeightMm(params as never), pocketFunctionalMinHeightMm(params as never));
  if (typeId === 'M16') return Math.max(80, fieldOf('M16', 'laenge')?.min ?? 80);
  const f = fieldOf(typeId, 'hoehe');
  return Math.max(24, f?.min ?? 24);
}

/**
 * Zusätzlicher Platz, den ein Modul **unter** seiner Nahtkante braucht.
 *
 * Ein aufgesetztes Fach wird mit seiner unteren Nahtzugabe auf die Fläche
 * genäht; diese Zugabe liegt außerhalb des Fertigmaßes (V-G-24 prüft genau
 * das). Ohne diesen Reserve-Betrag sitzt das unterste Fach bei einer exakt
 * aufgehenden Zeile 2 mm über der Kante — eine Warnung, die aus einer
 * Rechenlücke entsteht, nicht aus dem Entwurf.
 */
function seamReserveBelow(typeId: ModuleTypeId, params: Record<string, number | string | boolean>): number {
  // M01: untere Kante = Nahtzugabe (nz) + evtl. Saumzugabe, hier `nz`.
  if (typeId === 'M01' || typeId === 'M02' || typeId === 'M03' || typeId === 'M14' || typeId === 'M17') {
    return PRACTICE.seamAllowanceMm;
  }
  void params;
  return 0;
}

/** Höhe eines Moduls verkleinern (nur wenn es ein echtes Höhenfeld hat). */
function fitHeight(
  m: LayoutModule,
  maxH: number,
): LayoutModule | null {
  const p = (m.params ?? {}) as Record<string, number | string | boolean>;
  if (settable(m.typeId, 'hoehe')) {
    const minH = minHeightOf(m.typeId, p);
    if (maxH < minH) return null;
    return { ...m, params: { ...p, hoehe: Math.round(Math.min(maxH, Number(p.hoehe ?? maxH))) } };
  }
  if (settable(m.typeId, 'laenge') && m.typeId === 'M16') {
    // Schere: die Höhe ist die Scherenlänge.
    const f = fieldOf('M16', 'laenge');
    const minH = Math.max(80, f?.min ?? 80);
    if (maxH < minH) return null;
    return { ...m, params: { ...p, laenge: Math.round(Math.min(maxH, Number(p.laenge ?? 180))) } };
  }
  return null;
}

// ═══════════════════════════════════════════════════════════════════════════
// Je Produkt ein Layout — die Zahlen folgen aus den Maßen
// ═══════════════════════════════════════════════════════════════════════════

function toiletryLayout(base: ProjectBase): InteriorLayout {
  const b = normalizeBase(base);
  const { w, h, d } = innerBox(b);
  const rows = ['Flaschen & Tuben', 'Kleine Fächer', 'Netz & RV'];
  // Ein aufgesetztes Fach trägt seine Nahtzugabe unter sich: die Nahtkante
  // (netRect + nz) muss innerhalb der Fläche liegen, also bleibt unten
  // mindestens `nz` Platz. Das ist die Bedingung von V-G-24 — sie wird hier
  // vorab eingehalten, statt sie hinterher als Warnung zu erzeugen.
  const pocketClearance = PRACTICE.seamAllowanceMm;
  // Drei Zeilen müssen in `h` passen: Flaschen oben, Kleinteile, Netz unten.
  // Die Höhen folgen deshalb dem Platz (55 / 25 / 20 %), nicht festen Wunsch-
  // maßen — sonst wirbt die Vorlage mit 160 mm Höhe, die sie nicht bauen kann.
  // Drei Zeilen + Nahtreserve müssen in `h` passen. `h` ist bereits die
  // Innenfläche (Rand + Sicherheitsabstand abgezogen) — hier wird NICHT noch
  // einmal ein Mindestwert darübergelegt, sonst sprengt die Summe die Fläche.
  const usable = Math.max(60, h - pocketClearance);
  // Fensterhöhe (M17) hat eine harte Untergrenze; die Zeile darf sie nicht
  // unterschreiten, sonst schlägt die Modulprüfung zu.
  const netH = Math.max(minHeightOf('M17', { blendenHoehe: 18 }), Math.round(usable * 0.22));
  const smallH = Math.max(28, Math.round(usable * 0.20));
  const bottleH = Math.max(36, Math.min(Math.round(d * 1.2), usable - netH - smallH));
  // Zwei Flaschenfächer oben (breit, tief), darunter ein geteiltes Fach.
  const half = split(2, w) as [number, number];
  return {
    rowNames: rows,
    modules: [
      // M01 mit `inhaltTiefe` — das Fach wird um die Flaschentiefe erweitert.
      { typeId: 'M01', row: 0, params: { breite: half[0], hoehe: bottleH, saum: 'einschlag', saumbreite: 12, inhaltTiefe: Math.min(25, Math.round(d / 4)) } },
      { typeId: 'M01', row: 0, side: 'right', params: { breite: half[1], hoehe: bottleH, saum: 'einschlag', saumbreite: 12, inhaltTiefe: Math.min(25, Math.round(d / 4)) } },
      // Rechte Fläche trägt die Kleinteile: geteiltes Steckfach für Tiegel.
      { typeId: 'M02', row: 1, side: 'right', params: { breite: Math.max(80, Math.round(w * 0.85)), hoehe: smallH, faecher: Math.max(2, Math.min(5, Math.round(w / 60))) } },
      // M17 Netz-RV-Fach auf der linken Fläche: der Standard für nasse Kleinteile.
      { typeId: 'M17', row: 2, params: { breite: Math.max(60, Math.round(w * 0.9)), hoehe: netH, blendenHoehe: 18, inhaltTiefe: 6 } },
      // Rechte Fläche: flaches RV-Fach für Tuben und Tiegel — bewusst KEIN
      // zweites Netzfenster: zwei Fenster mit Reißverschluss lägen sich beim
      // Zuklappen mit ihren Schiebern gegenüber (V-G-25).
      // (Steckfach statt RV-Tasche: ein Reißverschluss gegenüber dem Netz-
      // fenster würde beim Zuklappen auf dessen Schieber treffen.)
      { typeId: 'M01', row: 2, side: 'right', params: { breite: Math.max(60, Math.round(w * 0.8)), hoehe: netH, saum: 'saum', saumbreite: 10, inhaltTiefe: 0 } },
    ],
  };
}

function jewelryLayout(base: ProjectBase): InteriorLayout {
  const b = normalizeBase(base);
  const { w, h } = innerBox(b);
  const ringCount = Math.max(3, Math.min(8, Math.round(w / 40)));
  const earringPairs = Math.max(4, Math.min(12, Math.round(w / 28)));
  const hooks = Math.max(3, Math.min(8, Math.round(w / 55)));
  return {
    rowNames: ['Ringe', 'Ohrringe', 'Ketten'],
    modules: [
      // M09 Ringband: Ringzahl folgt der Mattenbreite, Polsterung ist Produkt.
      { typeId: 'M09', row: 0, params: { breite: Math.min(w, ringCount * 34), ringGroesse: '54', ringe: ringCount, polsterung: 6, befestigung: 'bindeband' } },
      { typeId: 'M10', row: 0, params: { breite: Math.max(60, Math.round(w * 0.5)), hoehe: Math.min(56, Math.max(40, Math.round(h * 0.14))), paare: Math.min(6, earringPairs), lochAbstand: 12, befestigung: 'aufgesteppt' }, side: 'right' },
      { typeId: 'M11', row: 1, params: { breite: Math.round(w * 0.92), hoehe: Math.max(55, Math.round(h * 0.22)), haken: hooks } },
      // RV-Fach für Ringe, die nicht am Band hängen sollen.
      { typeId: 'M03', row: 2, params: { breite: Math.max(70, Math.round(w * 0.6)), hoehe: Math.max(40, Math.round(h * 0.15)), inhaltTiefe: 6, ziptype: 'endlos' } },
      { typeId: 'M14', row: 2, side: 'right', params: { breite: Math.max(60, Math.round(w * 0.35)), hoehe: Math.max(40, Math.round(h * 0.15)), mitZug: false } },
    ],
  };
}

function makeupLayout(base: ProjectBase): InteriorLayout {
  const b = normalizeBase(base);
  const { w, h, d } = innerBox(b);
  const brushH = Math.max(70, Math.min(h - 30, Math.round(h * 0.55)));
  // Pinselfach verbindet M12 (Stellfächer, schräg) mit M04 (Gummischlaufen):
  // Die Schlaufen halten die Pinsel, das Stellfach gibt den Winkel.
  const brushW = Math.max(80, Math.round(w * 0.45));
  const restW = split(1, Math.max(60, w - brushW - 8))[0] ?? Math.max(60, w - brushW - 8);
  return {
    rowNames: ['Pinsel', 'Tiegel', 'Verschluss'],
    modules: [
      { typeId: 'M12', row: 0, params: { breite: brushW, hoehe: brushH, sections: 2, schraeg: true } },
      { typeId: 'M04', row: 0, params: { breite: restW, loops: Math.max(2, Math.min(6, Math.floor((restW - 40) / 22))), gegenstandBreite: 12, gegenstandDicke: Math.min(20, Math.max(8, Math.round(d / 6))), bandbreite: 12, zug: 6 }, side: 'right' },
      { typeId: 'M14', row: 1, params: { breite: Math.max(60, Math.round(w * 0.5)), hoehe: Math.max(40, Math.round(h * 0.2)), mitZug: true } },
      { typeId: 'M03', row: 1, params: { breite: Math.max(60, Math.round(w * 0.45)), hoehe: Math.max(36, Math.round(h * 0.18)), ziptype: 'endlos' }, side: 'right' },
      // Der Verschluss ist bei dieser Form eine Formoption (RV oder Klappe) —
      // kein Zusatzmodul. Ein M08/M26 braucht einen Außenanker, den die
      // Make-up-Box nicht hat (nur die Griffmitte); es würde V-G-35 auslösen.
    ],
  };
}

function techLayout(base: ProjectBase): InteriorLayout {
  const b = normalizeBase(base);
  const { w, h } = innerBox(b);
  const zipped = optBool(b.options, 'netzfenster', true);
  const pad = optStr(b.options, 'polsterung', 'vlies') === 'vlies';
  const cableRows = Math.max(4, Math.min(10, Math.round((w - 20) / 26)));
  const modules: LayoutModule[] = [
    // Kabel-Schlaufen: M04 mit Schlaufenzahl aus der Breite.
    { typeId: 'M04', row: 0, params: { breite: w, loops: cableRows, gegenstandBreite: 12, gegenstandDicke: 10, bandbreite: 15, zug: 8 } },
    // Netzfenster entscheidet, ob ein RV-Fach (M17) oder ein offenes Fach (M01) entsteht.
    zipped
      // Netzsichtfenster: `hoehe` minus zweimal Blende (18) muss ≥ 24 mm bleiben.
      ? { typeId: 'M17', row: 1, params: { breite: Math.max(60, w - 20), hoehe: Math.max(70, Math.round(h * 0.24)), blendenHoehe: 18, inhaltTiefe: 8 } }
      : { typeId: 'M01', row: 1, params: { breite: w, hoehe: Math.max(50, Math.round(h * 0.2)), saum: 'saum', saumbreite: 10, inhaltTiefe: pad ? 6 : 0 } },
    // Tablet-Fach: ein tiefes Steckfach auf der RECHTEN Fläche — links sitzen
    // Kabel und Netzfenster, rechts das Tablet. Beide Flächen sind belegt.
    { typeId: 'M01', row: 2, side: 'right', params: { breite: Math.max(90, Math.round(w * 0.75)), hoehe: Math.max(90, Math.round(h * 0.4)), saum: 'einschlag', saumbreite: 14, inhaltTiefe: pad ? 8 : 0 } },
  ];
  return { rowNames: ['Kabel', 'Netz & RV', 'Tablet'], modules };
}

function boxyLayout(base: ProjectBase): InteriorLayout {
  const b = normalizeBase(base);
  const { w, h } = innerBox(b);
  const modules: LayoutModule[] = [
    // Zwei offene Fächer — bei dieser Tiefe steht der Inhalt, nicht die Tasche.
    { typeId: 'M01', row: 0, params: { breite: Math.round(w * 0.48), hoehe: Math.max(60, Math.round(h * 0.7)), saum: 'einschlag', saumbreite: 12, inhaltTiefe: 12 } },
    { typeId: 'M02', row: 1, params: { breite: Math.round(w * 0.48), hoehe: Math.max(50, Math.round(h * 0.55)), faecher: Math.max(2, Math.round(w / 90)) }, side: 'right' },
  ];
  // Der Griff ist bei dieser Form ein Zuschnittteil (`pieces()`), kein
  // Innenmodul — M20 braucht einen Außenanker, den die Boxy Pouch nicht hat.
  return { rowNames: ['Werkzeug', 'Kleinteile'], modules };
}

function insertLayout(base: ProjectBase): InteriorLayout {
  const b = normalizeBase(base);
  const { w, h, d } = innerBox(b);
  const bottles = optNum(b.options, 'flaschenhalter', 1);
  const modules: LayoutModule[] = [];
  // Flaschenhalter sind Formteile (runder Boden) — hier bleibt nur die
  // Innen-Tasche daneben. Die Wand selbst baut `pieces()`.
  if (bottles > 0) {
    modules.push({ typeId: 'M01', row: 0, params: { breite: Math.max(60, Math.round(w * 0.4)), hoehe: Math.min(h, Math.round(h * 0.5)), saum: 'einschlag', saumbreite: 12, inhaltTiefe: Math.min(20, Math.round(d / 6)) } });
  }
  if (optBool(b.options, 'trenner', true)) {
    // RV-Reißverschlussfach an der Trennwand — hier sitzt der kleine Wertsachen-Beutel.
    modules.push({ typeId: 'M03', row: 1, params: { breite: Math.max(70, Math.round(w * 0.5)), hoehe: Math.max(45, Math.round(h * 0.28)), ziptype: 'endlos' } });
  }
  // Tablett-/Laptop-Fach auf der zweiten Fläche: der Einsatz ist ein
  // doppelseitiger Organizer — links Flasche und Wertsachen, rechts das Tablet.
  modules.push({ typeId: 'M01', row: 2, side: 'right', params: { breite: Math.max(80, Math.round(w * 0.8)), hoehe: Math.max(80, Math.round(h * 0.6)), saum: 'saum', saumbreite: 10, inhaltTiefe: 4 } });
  return { rowNames: ['Flasche', 'Wertsachen', 'Tablet'], modules };
}

/**
 * Ein Akkordeon-Fachblatt (M18) passend zur Fläche.
 *
 * M18 kennt kein Höhenfeld — die Bauhöhe ergibt sich aus Vorderhöhe und
 * Stufenversatz. Wer hier `hoehe` setzt, setzt nichts. Die Vorderhöhe wird
 * deshalb so gewählt, dass das fertige Blatt in die Fläche passt.
 */
function stagePanel(w: number, rowH: number, stages: number): LayoutModule {
  const n = Math.max(1, Math.min(4, Math.round(stages)));
  const step = 24; // Standard-Stufenversatz von M18
  // Die FERTIGE Blatthöhe ist das, was die Zeile kostet: vorderHoehe + (n−1)·step.
  // Beide Flächen müssen deshalb dieselbe Blatthöhe haben, sonst wird eine
  // Seite unnötig hoch und sprengt die Zeile.
  const front = Math.max(45, Math.min(160, Math.round(rowH - (n - 1) * step)));
  return {
    typeId: 'M18',
    row: 0,
    params: { breite: Math.max(60, Math.min(280, Math.round(w * 0.92))), stufen: n, vorderHoehe: front, stufenVersatz: step },
  };
}

function accordionLayout(base: ProjectBase): InteriorLayout {
  const b = normalizeBase(base);
  const { w, h } = innerBox(b);
  const leaves = optNum(b.options, 'faecher', 3);
  // Höchstes Blatt = 3 Stufen; das bestimmt die Zeilenhöhe. 2 Stufen bekommen
  // dieselbe Blatthöhe (mehr Vorderhöhe), damit die Zeile nicht schief wird.
  const maxStages = Math.min(4, Math.max(2, leaves));
  const step = 24;
  const minPanel = 45 + (maxStages - 1) * step; // 45 mm ist M18s kleinste Vorderhöhe
  // Die Zeile darf bis auf die Bandzeile (30 mm) die ganze Fläche nutzen.
  const panelH = Math.max(minPanel, Math.min(160 + (maxStages - 1) * step, h - 34));
  const modules: LayoutModule[] = [
    // Fachblätter: 92 % der Breite — bei 100 % meldet die Layout-Prüfung
    // „Zeile zu voll“ (V-G-08), obwohl das Akkordeon bewusst randlos füllt.
    // M18 hat KEIN `hoehe`-Feld: die Bauhöhe ist vorderHoehe + (stufen−1)·Versatz.
    // Deshalb wird hier die Vorderhöhe gesteuert, nicht eine (unbekannte) Höhe.
    stagePanel(w, panelH, leaves),
  ];
  // Zweite Fläche: ein zweites Etagenfach, damit das Akkordeon beim Aufklappen
  // nicht nur auf einer Seite Taschen zeigt.
  if (leaves > 1) {
    modules.push({ ...stagePanel(w, panelH, Math.max(1, leaves - 1)), row: 0, side: 'right' });
  }
  // Der Verschluss ist bei dieser Form ein ZUSCHNITTTEIL (`pieces()` liefert
  // Band oder Klettsteg) — kein Snap-on-Modul. Ein M23 (Magnet) bräuchte einen
  // Magnetanker, den das Akkordeon nicht hat (V-G-35); ein M19 (Bindeband)
  // existiert doppelt, weil das Band schon im Zuschnitt liegt. Deshalb bleibt
  // die Verschlusszeile bei der Bandwahl leer und die Form trägt ihren
  // Verschluss selbst (`builtInClosure`).
  void optStr(b.options, 'verschluss', 'band');
  return { rowNames: ['Fächer'], modules };
}

function rollLayout(base: ProjectBase): InteriorLayout {
  const b = normalizeBase(base);
  const { h } = innerBox(b);
  const strips = optNum(b.options, 'kanelleiste', 2);
  const modules: LayoutModule[] = [];
  // Kanalhöhe ist die Werkzeuglänge. Sie folgt der Matte: bei zwei
  // Kanälen plus Scherenzeile bleibt je Kanal ein Drittel der Fläche. So
  // passt die Rolle in ihre eigene Höhe, statt sie zu sprengen.
  const rowsTotal = Math.max(1, strips) + 1;
  const rowRoom = Math.floor(h / rowsTotal);
  const channelH = Math.max(80, Math.min(260, rowRoom - 20));
  // Die Kanäle laufen über die Mattenbreite (= Werkzeuglänge).
  for (let i = 0; i < strips; i++) {
    modules.push({
      typeId: 'M06',
      row: i,
      params: { nadellaenge: Math.max(60, channelH - 14), nadelstaerke: 5, paare: 1, buendel: 'paar', zugabe: 14, verstaerkung: true, etikett: false },
    });
  }
  // Schere auf der zweiten Fläche — die Rolle zeigt beim Aufklappen auf beiden
  // Seiten Werkzeug. Zusammen mit dem Band teilt sie sich die letzte Zeile.
  if (h >= 200) {
    modules.push({ typeId: 'M16', row: strips, side: 'right', params: { laenge: Math.max(80, Math.min(200, channelH)), breite: 45 } });
  }
  modules.push(
    optStr(b.options, 'verschluss', 'band') === 'band'
      ? { typeId: 'M19', row: strips, params: { laenge: Math.max(300, Math.round(b.heightMm * 1.1)), breite: 20 } }
      : { typeId: 'M19', row: strips, params: { laenge: Math.max(300, Math.round(b.heightMm * 1.2)), breite: 8 } },
  );
  return { rowNames: ['Kanäle 1', 'Kanäle 2', 'Schere'], modules };
}

function portfolioLayout(base: ProjectBase): InteriorLayout {
  const b = normalizeBase(base);
  const { w, h } = innerBox(b);
  const modules: LayoutModule[] = [
    // Stifthalter — M04 hält Stifte, M05 Stiftetasche für Zubehör.
    { typeId: 'M04', row: 0, params: { breite: Math.round(w * 0.9), loops: Math.max(4, Math.min(12, Math.round(w / 26))), gegenstandBreite: 10, gegenstandDicke: 10, bandbreite: 12, zug: 6 } },
    // Papierfach: offenes Steckfach in halber Höhe, oben offen — rechte Fläche.
    { typeId: 'M01', row: 1, side: 'right', params: { breite: Math.round(w * 0.9), hoehe: Math.max(80, Math.round(h * 0.45)), saum: 'saum', saumbreite: 10, inhaltTiefe: 0 } },
  ];
  if (optStr(b.options, 'verstaerkung', 'einlage') === 'einlage') {
    modules.push({ typeId: 'M05', row: 2, params: { breite: Math.max(80, Math.round(w * 0.5)), hoehe: Math.max(40, Math.round(h * 0.15)), etikett: true } });
  }
  return { rowNames: ['Stifte', 'Papier', 'Zubehör'], modules };
}

function craftLayout(base: ProjectBase): InteriorLayout {
  const b = normalizeBase(base);
  const { w, h } = innerBox(b);
  // Kanalhöhe = Nadellänge; sie muss zusammen mit den anderen Zeilen in die
  // Fläche passen. Bei kurzen Nadeln bleibt mehr Platz für Maßband und Schere.
  const wantNeedle = optStr(b.options, 'nadellaenge', 'lang') === 'lang' ? 200 : 150;
  // Die Kanäle sind die Hauptzeile; Maßband und Schere/Zubehör brauchen
  // zusammen 150 mm. Was darüber hinaus bleibt, gehört den Nadeln.
  // `h` ist bereits um den Sicherheitsrand gekürzt (siehe `innerBox`).
  const needleH = Math.min(wantNeedle, Math.max(80, h - 150));
  const modules: LayoutModule[] = [
    // Nadelkanäle: Höhe = Nadellänge (steuernder Parameter), Breite = Paare × Nadelhöhe.
    { typeId: 'M06', row: 0, params: { nadellaenge: needleH, nadelstaerke: 4, paare: Math.max(1, Math.min(4, Math.round(w / 90))), buendel: 'paar', zugabe: 12, verstaerkung: true, etikett: false } },
    { typeId: 'M15', row: 1, params: { breite: Math.max(60, Math.round(w * 0.35)), hoehe: 50 } },
  ];
  // Schere und Zubehör teilen sich die letzte Zeile (verschiedene Seiten);
  // ihre Höhen müssen zur selben Zeile passen, sonst wird eine der beiden
  // unnötig gestaucht.
  const gearRowH = 80;
  if (b.options?.schere !== false) {
    // Scherentasche: `laenge` ist die Scherenlänge und bestimmt die Höhe.
    modules.push({ typeId: 'M16', row: 2, params: { laenge: Math.min(200, Math.max(80, gearRowH)), breite: 45 } });
  }
  modules.push({ typeId: 'M14', row: 2, side: 'right', params: { breite: Math.max(60, Math.round(w * 0.4)), hoehe: gearRowH, mitZug: true } });
  // Zweite Fläche: RV-Fach für Kleinteile (Bänder, Ösen, Kreide).
  modules.push({ typeId: 'M03', row: 0, side: 'right', params: { breite: Math.max(70, Math.round(w * 0.45)), hoehe: Math.max(45, Math.round(h * 0.16)), ziptype: 'endlos' } });
  return { rowNames: ['Nadeln', 'Maßband', 'Schere & Zubehör'], modules };
}

function walletLayout(base: ProjectBase): InteriorLayout {
  const b = normalizeBase(base);
  const { w, h } = innerBox(b);
  const cards = optNum(b.options, 'kartenfaecher', 4);
  const modules: LayoutModule[] = [
    // Kartensteckfächer: M02 mit so vielen Fächern wie gewählt, Höhe aus Kartenmaß.
    { typeId: 'M02', row: 0, params: { breite: Math.max(70, Math.round(w * 0.8)), hoehe: Math.max(40, Math.min(110, Math.round(h * 0.4))), faecher: cards } },
    // Münz-/Belegfach als RV-Tasche — die Wallet hat kein Außenanker-Modul.
    { typeId: 'M03', row: 1, params: { breite: Math.max(60, Math.round(w * 0.6)), hoehe: Math.max(36, Math.round(h * 0.22)), ziptype: 'endlos' } },
  ];
  if (b.options?.passfach !== false) {
    modules.push({ typeId: 'M01', row: 2, side: 'right', params: { breite: Math.max(80, Math.round(w * 0.9)), hoehe: Math.max(70, Math.min(140, Math.round(h * 0.7))), saum: 'saum', saumbreite: 10, inhaltTiefe: 0 } });
  }
  return { rowNames: ['Karten', 'Münzen', 'Pass'], modules };
}

function lunchLayout(base: ProjectBase): InteriorLayout {
  const b = normalizeBase(base);
  const { w, h } = innerBox(b);
  const modules: LayoutModule[] = [
    // Besteck-Schlaufen (M04) an der Wand, daneben ein Fach für Servietten.
    { typeId: 'M04', row: 0, params: { breite: Math.round(w * 0.38), loops: 3, gegenstandBreite: 16, gegenstandDicke: 10, bandbreite: 15, zug: 8 } },
    { typeId: 'M14', row: 0, params: { breite: Math.max(60, Math.round(w * 0.45)), hoehe: Math.max(50, Math.min(80, Math.round(h * 0.3))), mitZug: true }, side: 'right' },
    { typeId: 'M01', row: 1, params: { breite: Math.max(80, Math.round(w * 0.8)), hoehe: Math.max(60, Math.round(h * 0.5)), saum: 'saum', saumbreite: 10, inhaltTiefe: 0 } },
  ];
  return { rowNames: ['Besteck', 'Servietten'], modules };
}

/**
 * Innenleben je Produktform. Gibt `null` zurück für Formen ohne
 * Produkt-Innenleben (die Bauformen).
 */
export function interiorLayout(base: ProjectBase): InteriorLayout | null {
  const b = normalizeBase(base);
  const raw = (() => {
    switch (b.form) {
      case 'toiletry-hang':
        return toiletryLayout(b);
      case 'jewelry-roll':
        return jewelryLayout(b);
      case 'makeup-case':
        return makeupLayout(b);
      case 'tech-organizer':
        return techLayout(b);
      case 'boxy-pouch':
        return boxyLayout(b);
      case 'bag-insert':
        return insertLayout(b);
      case 'accordion':
        return accordionLayout(b);
      case 'roll-organizer':
        return rollLayout(b);
      case 'art-portfolio':
        return portfolioLayout(b);
      case 'craft-case':
        return craftLayout(b);
      case 'travel-wallet':
        return walletLayout(b);
      case 'lunch-bag':
        return lunchLayout(b);
      default:
        return null;
    }
  })();
  if (!raw) return null;
  // Zeilen so weit reduzieren, dass die Höhe reicht: die Layout-Engine gibt
  // jeder Zeile die Höhe ihres höchsten Moduls, und die Summe muss in die
  // Fläche passen. Ein zu hohes Modul wird in der letzten Zeile nicht
  // weggelassen, sondern die Zeilenzahl bestimmt die Aufteilung.
  const box = innerBox(b);
  let rows = [...raw.rowNames];
  let mods = [...raw.modules];
  // Breiten-Fit PRO SEITE: links und rechts liegen auf getrennten Flächen
  // (dazwischen der Bund), jede Seite hat ihren eigenen Platz. Ein gemeinsamer
  // Fit würde Module der einen Seite schrumpfen, obwohl die andere Seite voll
  // ist — genau das machte zweizeilige Layouts unbrauchbar.
  const fitted: LayoutModule[] = [];
  const rowIds = [...new Set(mods.map((m) => m.row))].sort((a, b) => a - b);
  for (const row of rowIds) {
    const list = mods.filter((m) => m.row === row);
    const left = list.filter((m) => m.side !== 'right');
    const right = list.filter((m) => m.side === 'right');
    for (const m of fitRow(left, box.w)) fitted.push({ ...m, row });
    for (const m of fitRow(right, box.w)) fitted.push({ ...m, row });
  }
  mods = fitted;
  // Höhenbudget: Jede Zeile bekommt so viel Platz, wie ihr höchstes Modul
  // braucht (plus die Nahtreserve darunter). Passt die Summe nicht in die
  // Fläche, wird die jeweils höchste Zeile verkleinert — nie gestrichen, denn
  // eine gelöschte Zeile nimmt ihren Inhalt mit (Verschluss, Schere, Passfach).
  /** Höhe einer Zeile, wie die Layout-Engine sie vergibt (höchstes Modul). */
  const rowMax = (row: number): number =>
    mods.filter((m) => m.row === row).reduce((a, m) => Math.max(a, footprintH(m.typeId, (m.params ?? {}) as never)), 0);

  /** Dieselbe Zeile inklusive der Nahtreserve unter der unteren Modulkante. */
  const rowBudget = (row: number): number => rowMax(row) + seamReserve(row);

  /** Nahtreserve einer Zeile = größte Reserve ihrer Module (nicht die Summe). */
  function seamReserve(row: number): number {
    return mods
      .filter((m) => m.row === row)
      .reduce((a, m) => Math.max(a, seamReserveBelow(m.typeId, (m.params ?? {}) as never)), 0);
  }

  const usedRows = (): number[] => [...new Set(mods.map((m) => m.row))].sort((a, b) => a - b);
  // 1 mm extra: die Engine rundet die Zeilenhöhe auf ganze Millimeter.
  const heightOf = (): number => usedRows().reduce((a, r) => a + rowBudget(r), 0) + 1;

  let guard = 0;
  while (heightOf() > box.h && guard < 60) {
    guard += 1;
    const rowsNow = usedRows();
    const excess = heightOf() - box.h;
    // Die höchste Zeile trägt den Überhang: alle ihre Module werden gleich
    // weit beschnitten, damit eine Reihe nicht schief wird (30 mm neben 72 mm
    // sieht aus wie ein Fehler, auch wenn beide erlaubt sind).
    const tallest = rowsNow.reduce((a, r) => (rowMax(r) > rowMax(a) ? r : a), rowsNow[0] ?? 0);
    const inRow = mods.filter((m) => m.row === tallest);
    const targetRowH = Math.max(24, rowMax(tallest) - excess);
    let changed = false;
    for (const m of inRow) {
      const cur = footprintH(m.typeId, (m.params ?? {}) as never);
      if (cur <= targetRowH) continue;
      const shrunk = fitHeight(m, Math.max(minHeightOf(m.typeId, (m.params ?? {}) as never), targetRowH));
      if (shrunk) {
        mods[mods.indexOf(m)] = shrunk;
        changed = true;
      }
    }
    if (!changed) break; // konstruktive Untergrenze erreicht — Basisform ist zu klein
  }

  // Saumbreiten auf den Rand begrenzen (siehe `capHem`) und alle Parameter in
  // ihren Feldbereich holen (siehe `clampParams`).
  mods = mods.map((m) => {
    const capped = capHem((m.params ?? {}) as never) as Record<string, number | string | boolean>;
    return { ...m, params: clampParams(m.typeId, capped) };
  });

  // Zeilennamen auffüllen und auf tatsächlich benutzte Zeilen begrenzen.
  const need = Math.max(1, mods.reduce((a, m) => Math.max(a, m.row + 1), 1));
  while (rows.length < need) rows.push(`Reihe ${rows.length + 1}`);
  rows = rows.slice(0, need);
  return { rowNames: rows, modules: mods.filter((m) => m.row < rows.length) };
}

/**
 * Mindestmaße, die eine Produktform für ihre gewählten Optionen braucht.
 *
 * Warum das hier steht und nicht in der Form: das Innenlayout und die
 * Optionen kennen die Wahrheit („A3 braucht 297 × 420 mm Papier“), die
 * Formprüfung meldet nur den Fehler. Wer eine Option wählt, die nicht in die
 * aktuelle Fläche passt, soll die Fläche mitwachsen sehen — nicht in einem
 * Fehler landen, den er selbst nicht ausgelöst hat.
 *
 * Gibt `null` zurück, wenn keine Vergrößerung nötig ist.
 */
export function minDimsFor(base: ProjectBase): { widthMm?: number; heightMm?: number; spineWidthMm?: number } | null {
  const b = normalizeBase(base);
  if (!isProductFormId(b.form)) return null;
  // Nur die Fälle, in denen eine Option ein physisches Mindestmaß setzt.
  if (b.form === 'accordion') {
    // Jedes Fachblatt braucht 10 mm Bund; gewählt werden 2–5 Blätter.
    const leaves = optNum(b.options, 'faecher', 3);
    const needSpine = 10 * leaves;
    return b.spineWidthMm < needSpine ? { spineWidthMm: needSpine } : null;
  }
  if (b.form === 'art-portfolio') {
    const format = optStr(b.options, 'format', 'a4');
    const need = format === 'a3' ? { w: 297, h: 420 } : { w: 210, h: 297 };
    const out: { widthMm?: number; heightMm?: number } = {};
    if (b.widthMm < need.w + 20) out.widthMm = need.w + 20;
    if (b.heightMm < need.h + 20) out.heightMm = need.h + 20;
    return Object.keys(out).length ? out : null;
  }
  return null;
}

/**
 * Baut die Modul-Instanzen für ein Projekt. `makeInstance` kommt von außen, weil
 * die ID-Erzeugung im Store liegt (und damit testbar bleibt).
 */
export function buildInterior(
  base: ProjectBase,
  rows: readonly { id: string; name: string }[],
  makeInstance: (typeId: ModuleTypeId, rowId: string) => Instance,
): Instance[] {
  const layout = interiorLayout(base);
  if (!layout) return [];
  const out: Instance[] = [];
  for (const m of layout.modules) {
    const row = rows[Math.min(m.row, rows.length - 1)];
    if (!row) continue;
    const inst = makeInstance(m.typeId, row.id);
    out.push({
      ...inst,
      ...(m.params ? { params: { ...inst.params, ...m.params } } : {}),
      ...(m.side ? { side: m.side } : {}),
    });
  }
  return out;
}

/**
 * Ragt das Innenleben über die Fläche hinaus? Wird von der Vorlagen-Erzeugung
 * und vom Store genutzt, um bei Größenänderungen neu zu layouten.
 */
export function interiorFits(base: ProjectBase): boolean {
  const d = designView(normalizeBase(base));
  const layout = interiorLayout(base);
  if (!layout) return true;
  // Die Zeilenhöhen der Layout-Engine sind hier nicht bekannt; eine grobe
  // Prüfung über Zeilenzahl × Mindesthöhe reicht, um „passt nicht“ zu erkennen.
  // Jede Zeile braucht mindestens 30 mm, damit Module nicht gequetscht werden.
  return d.faceH >= layout.rowNames.length * 30;
}

/**
 * Innenleben neu ableiten, wenn die Basis sich ändert.
 *
 * Warum das nötig ist: eine Produktvorlage ist kein festes Modul-Arrangement,
 * sondern eine Rechnung. Ändert der Nutzer die Breite eines Kulturbeutels,
 * müssen die Flaschenfächer mitwachsen, sonst zeigt die Vorlage ein Innenleben,
 * das nicht zu ihrer Geometrie passt.
 *
 * Schutz für Handarbeit: sobald die Modultypen nicht mehr der abgeleiteten
 * Vorlage entsprechen (weil der Nutzer Module ergänzt, gelöscht oder getauscht
 * hat), wird **nicht** umgebaut. `force` erzwingt es (Vorlage neu laden).
 */
export function relayoutInterior(
  p: Project,
  makeInstance: (typeId: ModuleTypeId, rowId: string) => Instance,
  opts: { readonly force?: boolean } = {},
): Project {
  if (!isProductFormId(p.base.form)) return p;
  const layout = interiorLayout(p.base);
  if (!layout) return p;
  // Vergleichbare Sequenz: das Layout führt Außen-Module (Band, Griff,
  // Reißverschluss-Zuglasche) mit, das Projekt hält sie in eigenen Einträgen.
  // Beide Seiten müssen deshalb auf dieselbe Menge gebracht werden — sonst
  // gilt jedes Layout mit Außenverschluss als „vom Nutzer verändert“ und wird
  // stillschweigend nie mehr aktualisiert.
  const interiorOf = (mods: readonly { typeId: ModuleTypeId }[]): string =>
    mods
      .filter((m) => !moduleDef(m.typeId).exterior)
      .map((m) => m.typeId)
      .join(',');
  const current = interiorOf(p.modules);
  const derived = interiorOf(layout.modules);
  if (!opts.force && current !== '' && current !== derived) return p;
  const rowSpecs = layout.rowNames.map((name, i) => ({ id: `r${i + 1}`, name }));
  const keptExterior = p.modules.filter((m) => moduleDef(m.typeId).exterior);
  const interior = buildInterior(p.base, rowSpecs, makeInstance);
  return { ...p, rows: rowSpecs, modules: [...interior, ...keptExterior] };
}
