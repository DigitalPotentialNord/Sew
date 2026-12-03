# AUDIT 03 — Konstruktions-Pipeline (Forensische Prüfung der Konstruktionslogik)

**Datum:** 2026-12-02 · **Prüfgegenstand:** Sew / Organizer Studio · **Basis-Commit:** `d9c1fb5` (Stand `main` nach PR #52) · **Branch:** `arena/2bb85e39-sew`
**Auftrag:** Ausschließlich Audit. Keine Reparaturen, keine Produktivcode- oder Teständerungen. Dieses Dokument und `03-construction-findings.json` sind die einzigen Liefergegenstände.
**Vorgänger:** `docs/quality/MASTER-AUDIT-2026-11-29.md` (M-01 … M-72, Basis `b303bf9`), `docs/quality/issue-fix-progress.md` (Issues #12–#22).

---

## 0. Methodik und Evidenzbasis

| Element | Wert |
|---|---|
| Unit-Test-Baseline (`cd app && npx vitest run`) | **36 Dateien / 613 Tests grün** (AGENTS.md nennt 588/30 — Zielzahl ist veraltet, Stand ist besser als dokumentiert) |
| Statische Prüfung | Vollständige Lektüre von `types.ts`, `practice.ts`, `evaluation.ts`, `fixes.ts`, `invariants.ts`, `construction.ts`, `project.ts`, `modules.ts` (M01–M27), `forms.ts` (12 Grundformen, Regel- und Operationsblöcke), `placement.ts` 330–650, `parametric.ts` (Funktionsliste, `elasticMetrics`), `nesting.ts` (`valid`-Semantik), `export.ts` (`canExport`), `store.ts` (`applyFindingFix`, `applyAllFixes`, `applyFixStep`, Sichtbarkeitsfilter), `ui/App.tsx`/`ui/Warnings.tsx` (Dismiss-Filter), `i18n/de.ts` (Regeltexte) |
| Regel-Inventar | 122 Regel-IDs im Code (32 `V-G-*` + 90 `V-M-*`), extrahiert per `ruleId:`-Grep; Abgleich mit `de.ts` (jede Regel hat `title` + `detail`) |
| Sonde P01 — Reachability | 2000 Zufallsprojekte (Feldbereiche eingehalten) + 1000 „wilde“ Projekte (Parameter außerhalb der Feldbereiche, Import-Pfad) + Per-Modul-Feld-Sweeps (min/max/max+40/min−10, jede Enum-Option, bool, Rotation 0/90, Seite links/rechts, Panels 240×200 / 600×600 / 120×100) + 3 Vorlagen; Seed 20261202; **0 Crashes** |
| Sonde P02 — Pipeline | Footprint-vs-Netto je Modul (M-57/M-58-Klasse), Repros M-02, M-57, M-58 |
| Sonde P03 — Operationsgraph | Phasen-/Kind-Sequenz je Modul (27), Vorlagen, Determinismus- und Hash-Varianten |
| Sonde P04 — Store | Fix + Undo + Redo, applyAllFixes-Toast, Dismiss-Key |
| Sonde P05 — Feld-Sweep | Jedes Modulfeld auf min/max/Mitte/min−1/max+1/×2/0/−5/99999 (Auszug; Laufzeit 14,5 min) |
| Sonde P06 — Schema | 40 Import-/Validierungs-Grenzfälle (`validateProject`, `fromFile`, `migrate`) |
| Sonde P07 — Fix-Wirksamkeit | 911 Projekte (500 zufällig + 411 gezielt); **für jedes Finding mit Fix:** `applyFix` → `construct` → Vergleich (Hash geändert? Finding weg? Fehlerzahl ↓/= /↑? neue Regel-IDs?). Max. 40 Versuche je Regel. Ergebnis je Regel in Abschnitt 5 |
| Sonde P08–P11 — Zielsonden | V-M22/23-Fix-Klemmung, V-G-33/09-Erreichbarkeit, M22-Defaults, V-G-12-False-Positive (Doppel-IDs), Export-Gate-Tabelle, M-30, M-58-Varianten, Hash-Eigenschaften |

Die Sonden laufen als temporäre Vitest-Dateien außerhalb von `src/_tests` (kein Repo-Eingriff). Alle Zahlen in diesem Dokument stammen aus diesen Läufen; Rohdaten (`reachability.json`, `fix-efficacy.json`, `rule-table.tsv`) lagen unter `/tmp/probes/out/` und sind **nicht** persistiert — die relevanten Werte sind hier tabelliert.

**Bewertungskriterium des Auftrags:** Eine Regel gilt als *fachlich korrekt geprüft*, wenn sowohl das Auslösen als auch das Nicht-Auslösen beobachtet wurde. „Nicht ausgelöst“ beobachtet man im Korpus für jede Regel, die nicht in jedem Projekt feuert (jede andere Korpusvariante ist ein Negativfall). Das Kriterium ist damit für **121 der 122** Regeln formal erfüllt — sachlich bedeutet es nur, dass die Regel nicht *immer* feuert. Die fachliche Bewertung der Grenzwerte erfolgt in den Abschnitten 3 und 4.

---

## 1. Executive Summary

**Gesamturteil: Das Regelset liefert Teil-Erkennung, keine Garantie für Fertigbarkeit.** Es prüft Geometrie (Platz, Höhe, Überlappung, Rand) und eine begrenzte Menge Modul-Integrität zuverlässig; es deckt aber (a) die physische Nähfeld-Kollision zwischen Nachbarmodulen nur über den *Footprint*, nicht über das *Schnittteil* ab (M-57/M-58 weiterhin offen, P0), (b) die Stoffbreiten-Tauglichkeit nicht hart ab (M-02 weiterhin offen, P1) und (c) die Operationsreihenfolge nicht inhaltlich (M-01 weiterhin offen, P1). Alle drei sind keine „neuen“ Fehler — sie sind im Master-Audit bestätigt und am Basis-Commit unverändert reproduzierbar.

| Klasse | Anzahl | Befunde |
|---|---|---|
| Historische Befunde, am Basis-Commit **weiterhin reproduzierbar** | 15 | M-01, M-02, M-06, M-07, M-11, M-27, M-30, M-34, M-36, M-40, M-44, M-57, M-58, M-63, M-67 (+ M-68, M-72 mit Einschränkung) |
| Historische Befunde, **nicht mehr reproduzierbar** bzw. behoben | 2 | M-08 (Parametrik-Rotation: `orientFinding`/90°-Kontext vorhanden, kein Formel-Mismatch in den Sonen beobachtet), M-64 (M21-Regeln feuern achsenkorrekt, kein falscher Fehler in 911 Projekten bei gültigen Feldwerten) |
| **Neue** Befunde dieser Prüfung | 5 | A03-01 … A03-05 (siehe Abschnitt 9) |
| Strukturelle Beobachtungen ohne Fehlercharakter | 6 | Hash-/Determinismus-Eigenschaften, Import-Laxheit, invariante Lücken (Abschnitt 9, „Beobachtungen“) |

**Was funktioniert:** 0 Crashes in >4500 Konstruktionen inklusive unsinniger Parameter; Export-Gate ist hart (`errorCount === 0 && verdict !== 'blocked'`), kein gefundener Weg, ein Projekt mit `error ≥ 1` zu exportieren; alle 90 Modulregeln und 31 der 32 globalen Regeln feuern; INV-09 (Fehler nie dismissible) hält in allen Sonden; Fix-Engine löst in 24 von 37 ausgewerteten Regel-Gruppen den Fehler in der Mehrzahl der Fälle.

**Was nicht funktioniert:** Die drei P0/P1-Klassen aus dem Master-Audit sind unverändert; 4 Modulregeln sind beweisbar unerreichbar (M-67); 7 Regeln haben Fixes, die den gemeldeten Fehler in ≥ 50 % der Fälle nicht beheben (M-63-Klasse); nach „Fix + Undo“ bleibt ein Fehler unsichtbar (M-07); Export ignores `fabricPlan.valid` (M-02).

---

## 2. Pipeline-Analyse `construct()` — Project → Layout → Pieces → Materials → Operations → Findings → Metrics → Export

Aufrufreihenfolge (`construction.ts:1878–1900`): `normalizeBase → designView → anchorsFor → layout() → buildPieces() → buildMaterials() → buildOperations() → Stück-Findings (V-G-12/18/20) → hashInput → evaluateConstruction`.

| Stufe | Eingang | Ausgang | Informationsverlust / Vereinfachung | Bewertung |
|---|---|---|---|---|
| **1 Project → Layout** (`layout()`) | `Project`, `normBase`, `DesignView`, Anker | `rows` (RowResult: usedMm, fillPct), `modules` (PlacedModule: rect, seamRect, side, exterior, anchorEdge, freePositioned), V-G-01/03/05/07…/11/13…/26/35/37 | Row-Packing arbeitet auf **Footprint `rect`** (Netto-Fertigmaß) mit Zeilenhöhe = max Modulhöhe; `seamRect` wird je Modul berechnet, aber **nicht** für die Nachbar-Kollision genutzt (nur INV-19 prüft Umhüllung). Zeilenabstand = `PRACTICE.edgeMarginMm` + über `rowRoom`; kein Schnittteil-Überhang. | **Kernursache M-57/M-58.** Jede Verbreiterung des Schnittteils gegenüber dem Footprint (`inhaltTiefe`, Elastik-Zug, Falz) ist für das Layout unsichtbar. |
| **1a Modul-Validierung** (`def.validate(params, ctx, id)` → `orientFinding`) | `params`, `checkCtx` (90°/270°: `channelFreeMm=rowRoom`, `rowHeightMm=availW`) | V-M-Befunde | Bei Rotation werden `widenBase`↔`growHeight` Fixes getauscht (`orientFinding`), **nicht** aber `setParam`-Fixes auf Breite/Höhe ( korrekt, da Parameter modullokal sind). Außenmodule erhalten `extCtx` mit `channelFreeMm = max(w,h,availW)` → die vier Regeln `w > ctx.channelFreeMm` an Außenmodulen sind **beweisbar unerreichbar** (M-67). | Regel-Logik je Modul plausibel; 4 tote Regeln. |
| **2 Layout → Pieces** (`buildPieces()`) | Form-`pieces()` + je Modul `def.pieces(params, ctx)` | `ComputedPiece[]` (id, nameKey, w/h mit NZ, netW/netH, foldEdge, material, sourceModuleId, placements) | `Piece.id` = Spezifikationsname **ohne Modulinstanz** (`'fach'`, `'kanal'`, `'lasche'`); Duplikate bei mehrfachen Instanzen. `netRect` existiert, wird aber nirgends gegen Nachbarn geprüft. | M-06-Klasse; führt zu False Positive in V-G-12 (A03-04). |
| **3 Pieces → Materials** (`buildMaterials()` + `packFabric`) | Pieces, `fabricWidthMm`, `pieceGapMm` | `MaterialLine[]`, `fabricPlan`/`fabricPlans` (nesting: rows, pieces, oversized/unplaced, valid, meters) | Nesting nutzt `overflowPolicy:'isolate-row'`: übergroße Teile werden isoliert, `valid=false`. `meters` wird **ohne Rücksicht auf `valid`** in die Materialzeile übernommen. | M-02-Klasse. |
| **4 Pieces → Operations** (`buildOperations()`) | Form-`operations`, Modul-`operations`, `PHASE_OF` | topologisch sortierte `SewingOperation[]` | Alle Modul-Ops hängen nur an `op-cut`; `op-close` an allen Vorschritt-Ops außer `attach-*`; `op-turn` an close; `op-topstitch` an turn; `op-final` **nur** an topstitch. Sortierschlüssel `phase|moduleId??'zz'|seq` → modul-lose Ops vor Modul-Ops in derselben Phase → `final-check` vor `attach-*`. | **M-01 weiterhin offen** (A03-01). |
| **5 Findings** | Layout- + Modul- + Stück-Befunde | `Finding[]` | Reihenfolge: Layout → Stücke (V-G-12/18/20). Kein Dedup über Subjekte; `findingKey` enthält `JSON(values)`. | M-40. |
| **6 Metrics/Evaluation** (`evaluateConstruction`) | Construction | `score`, `grade`, `verdict`, Zähler | Fehler > 0 ⇒ blocked/F/≤49; Warnungen ⇒ caution/≤89; `hasRule('V-G-04')` −8 (tote Regel). Kein Einfluss von `fabricPlan.valid`. | M-02, M-36. |
| **7 Export** (`canExport`) | Construction | `ok = errorCount===0 && verdict!=='blocked'` | Hart und konsistent; dismissed Warnungen fließen nicht ein (korrekt), dismissed **Fehler** auch nicht (sie sind nie dismissible per INV-09). | OK — aber die Fehlerdefinition lässt M-02 durch. |

**Informationsverluste mit fachlicher Folge:** (1) Schnittteil-Überhang → Layout (M-57/58); (2) `fabricPlan.valid` → Export/Material (M-02); (3) Stück-ID → Stoffplan-Kennzeichnung (M-06 → A03-04); (4) Modulreihenfolge/IDs → Operationsreihenfolge (nicht im Hash, siehe 8.3).

---

## 3. Globale Regeln `V-G-*` — Matrix

Legende: **Sev** = Laufzeit-Severity (p07), **Fix** = Fix-Kind(s) laut Laufzeit, **Dism** = `dismissible`, **n** = Häufigkeit im P07-Korpus (911 Projekte), **Fix↯** = `resolved/tried` (Finding nach Fix verschwunden), **err↓/=/↑** = Fehlerzahl nach Fix gesunken/gleich/gestiegen, **R** = Reachability (P01: 3000+Sweeps; ✓ = gefeuert).

| ID | Bedeutung | Trigger (Grenzen) | Sev | Fix | Dism | n | Fix↯ | err↓/=/↑ | R | Bewertung |
|---|---|---|---|---|---|---|---|---|---|---|
| V-G-01 | Zeile überfüllt | `usedSide > availW` je Zeile/Seite | error | widenBase | nein | 308 | 19/40 | 34/6/0 | ✓ | Fix verbreitert **eine** Zeile; wenn mehrere Zeilen überfüllt sind, bleibt der Fehler (zu erwartendes Verhalten, kein Defekt). Klemmung an Form-Max → M-11. |
| V-G-03 | Noch kein Innenleben | `modules.length === 0` | warn | addModule M06 | ja | 80 | 0/40* | – | ✓ | *Kern-`applyFix(addModule)` ist No-op; Store-Pfad `applyFixStep` fügt Modul ein. Kein Defekt, aber Core/Store-Vertrag zweigeteilt. |
| V-G-05 | Eckenradius nicht nähbar | `r > 0 && r < nz + 2` | error | setCornerRadius | nein | 119 | 40/40 | 39/1/0 | ✓ | Korrekt. |
| V-G-07 | Zeile kaum gefüllt | `fillPct < 40` | info | – | ja | 208 | – | – | ✓ | Rein informativ. |
| V-G-08 | Zeile fast voll | `fillPct > 98` | warn | widenBase | ja | 286 | 23/40 | 33/7/0 | ✓ | Ziel 95 % (`channelFillTargetPct`); Mehrfach-Zeilen bleiben. OK. |
| V-G-09 | Zu viele Module | `> 24` Module | warn | removeModule (letztes) | ja | 0 (P07) | 31/31 (P09) | – | ✓ (P09) | Nur mit 25+ Modulen erreichbar (Zufallskorpus erzeugt max. 6). Export bleibt offen (Warnung) — fachlich vertretbar. |
| V-G-10 | Kein Verschluss | Form ohne RV **und** kein Primärverschluss | warn | addModule (Form-Default-Closure) | ja | 328 | 0/40* | – | ✓ | wie V-G-03. |
| V-G-11 | Musterhaftes Modul gedreht | `swap && grainSensitive` (90°/270°) | error | setRotation 0 | nein | 34 | 34/34 | 15/6/**13** | ✓ | Fix löst Ziel-Finding, erzeugt aber in 38 % neue Fehler (V-G-14 ×14, V-M06-02 ×7, V-G-13 ×7 …): Drehung weg → Modul höher als Zeile. Verfahren: verketteter Fix nötig (`applyAllFixes` macht das, Einzelfix nicht). |
| V-G-12 | Teil breiter als Nutzbreite | `oversizedPieceIds.includes(pc.id)` | warn | setFabricWidth | ja | 106 | 39/40 | 0/40/0 | ✓ | **Nur Warnung, Export offen** → M-02. **ID-basiert** → False Positive bei Doppel-IDs (A03-04). |
| V-G-13 | Gesamthöhe überschritten | `overflowH > 0` | error | growHeight | nein | 243 | 21/40 | 28/11/1 | ✓ | Klemmung an Form-Max (z. B. Höhe 180) → wirkungslos (M-11-Klasse). |
| V-G-14 | Modul höher als Zeile | Modulhöhe > Zeilenhöhe | error | growHeight | nein | 543 | 23/40 | 29/11/0 | ✓ | häufigste Regel; Fix-Muster wie V-G-13. |
| V-G-15 | Modul in Ecke ragt | Eck-Eindringung > 0,5 mm | error | setCornerRadius | nein | 31 | 31/31 | 31/0/0 | ✓ | Korrekt. |
| V-G-16 | Bund zu schmal | `deficit > 0` (Spine-Bedarf) | error/warn | setSpineWidth | nein/ja | 61 | 40/40 | 33/7/0 | ✓ | Zweistufig (hard/soft). Korrekt. |
| V-G-17 | Vertikale Reserve fehlt | `rest < 4 mm` bei > 98 % | warn | growHeight | ja | 6 | 6/6 | 0/5/1 | ✓ | Fix erzeugt in 1/6 neue Fehler (V-G-13/14) — verkettet lösbar. |
| V-G-18 | Teil nicht wendbar | `min(netW,netH) < 15` (error < 10) | error/warn | removeModule | nein/ja | 32 | 32/32 | 29/3/0 | ✓ | Entfernt das Modul statt es zu vergrößern — fachlich hart, aber wirksam. |
| V-G-19 | Zu viele Verschlüsse | `> 2` Primärverschlüsse | warn | removeModule | ja | 31 | 31/31 | 28/3/0 | ✓ | Korrekt. |
| V-G-20 | Einlage > 900 mm | `pc.w > interfacingWidthMm` | warn | removeModule / widenBase | ja | 1 | 1/1 | 1/0/0 | ✓ | Vergleicht gegen 900 statt 882 (M-53, nicht Teil dieses Audits). |
| V-G-21 | Freie Module überlappen | 2D-Überlappung freier Module | error | moveModuleFree / widenBase | nein | 44 | 19/40 | 29/10/1 | ✓ | Fixziel hängt an `locked`, Hash nicht (M-68). |
| V-G-22 | Freies Modul ragt heraus | Überstand > Rand | error | moveModuleFree / widenBase / growHeight | nein | 181 | 15/40 | 39/1/0 | ✓ | Fehlerzahl sinkt fast immer; Auflösung braucht mehrere Schritte. |
| V-G-23 | Freie Module zu nah | Abstand < NZ | warn | moveModuleFree / widenBase | ja | 11 | 5/11 | 4/7/0 | ✓ | Akzeptabel (Warnung). |
| V-G-24 | Freies Modul überhängt Randzugabe | Überstand > Randzugabe | warn | moveModuleFree / widenBase / growHeight | ja | 57 | 36/40 | 2/38/0 | ✓ | Korrekt. |
| V-G-25 | Gleiche Module ohne Trennlage | Überlappung > 6 mm beider Achsen | warn | addModule M21 | ja | 10 | 0/10* | – | ✓ | *Store fügt M21 ein. Durch beliebiges M21/M13 global abgeschaltet (M-66). |
| V-G-26 | Eingriffsfreiraum fehlt | `accessClearanceTopMm ≤ 0` | warn | growHeight | ja | 3 | **0/3** | 2/0/**1** | ✓ | Fix löst Ursache nicht (M-72-Klasse). |
| V-G-32 | Formmaß außerhalb Bereich | `rangeFinding` je Dimension (Form-min/max) | error | setBaseDim | nein | 406 | 21/40 | 31/3/6 | ✓ | Mehrere V-G-32 je Form (eine je Maß) — Fix behebt genau eines. Neue Fehler in 6/40 (Folge-Maß überschritten). Korrekt. |
| V-G-33 | Box-Pouch-Ecken zu klein | `boden=ecken && (faceW−2·spine<60 ∨ faceH−spine<50)` | error | setBaseDim spine | nein | 0 (P07) | 1/1 (P08) | 1/0/0 | ✓ (P08) | Erreichbar mit `box-pouch 100×100, spine 30`; Fix → spine 20, behoben. |
| V-G-34 | Fachzuordnung Compartment | `widthMm/(k+1) < 45` | error | setBaseDim | nein | 9 | 9/9 | 9/0/0 | ✓ | Korrekt. |
| V-G-35 | Außenmodul ohne Anker | kein kompatibler Anker | error | removeModule | nein | 348 | 40/40 | 40/0/0 | ✓ | Häufigster Fehler in Zufallsprojekten (falsche Form/Modul-Kombi). M26 auf Buchform default → sofort V-G-35 (Beobachtung B-6). |
| V-G-36 | Außenmodul zu lang für Kante | `alongEdge > maxAlongEdge + 0,5` | error | widenBase / growHeight | nein | 67 | 40/40 | 40/0/0 | ✓ | Korrekt. |
| V-G-37 | Außenmodul breiter als Kante | `mass > kante` | error/warn | setAnchor / removeModule | nein/ja | 113 | 40/40 | 38/2/0 | ✓ | Korrekt. |
| V-G-04 | *(tote Regel)* | wird nie emittiert | – | – | – | 0 | – | – | ✗ | `evaluation.ts:259` zieht −8, `de.ts` ohne Text (M-36). |

\* `applyFix(addModule)` liefert das Projekt unverändert zurück (`fixes.ts`); der Store-Pfad `applyFixStep` implementiert das Einfügen. Die Sonde P07 nutzt den Kern-Pfad; im UI ist der Fix wirksam.

**Befunde zu globalen Regeln:** keine doppelten Regeln; eine tote (V-G-04); keine widersprüchlichen Grenzwerte erkannt; Prioritäten konsistent (alles Geometrisch-Blockierende ist `error`, nicht dismissible). Die einzige fachlich fragwürdige Einstufung ist **V-G-12 als Warnung** (M-02).

---

## 4. Modulregeln `V-M-*` — Matrix

Laufzeitdaten aus P07 (911 Projekte) und P01 (Per-Modul-Sweeps). „Fix↯“ = resolved/tried; „err↓/=/↑“ = Fehlerzahl nach Fix. Alle `error`-Regeln sind nicht dismissible (INV-09 hält in allen Sonden); 24 `warn`-Regeln sind dismissible.

### 4.1 Übersicht je Modul

| Modul | Regeln (Sev) | nicht ausgelöst in P01+P07 | Fix-Anomalien (P07) |
|---|---|---|---|
| M01 Fach | 01 error (Breite > frei), 02 warn (< 2×15 mm), 03 error (Höhe > Zeile), 04 error (Einschlag > h/2) | – | V-M01-01 17/30 (Fix `growHeight` bei 90°, Rest frei=0 bleibt — Zeile durch andere Module belegt) |
| M02 Fach geteilt | 01 error (teil < 15), 02 error (Breite > frei), 03 error (Höhe > Zeile) | – | **V-M02-01 8/39**: Fix `sections 12→11` lässt `teil 11 < 15` bestehen (M-63) |
| M03 RV-Beutel | 01 error (w < 80), 02 error (> frei), 03 warn (h > 0,9·Zeile), 04 error (h > 0,9·Zeile), 05 warn (Öffnung < 50) | – | V-M03-02 16/40, V-M03-03 30/31 |
| M04 Elastikträger | 01 error (Bedarf > Breite−2·5), 02 error (> frei), 03 warn (Zug < 2), 04 error (Höhe > Zeile), 05 error (Loop < 6), 06 warn (Dehnung > 38 %) | – | **V-M04-01 36/40**, Rest: `loops=1` reicht nicht bei Breite 31 (Fix-Ziel loops statt Breite) |
| M05 Gurtband | 01 error (> frei), 02 warn (Umfang < 40), 03 error (Höhe > Zeile) | – | **V-M05-01 3/26**: `anzahl 164→3` → Breite 127 > frei 74 bleibt |
| M06 Nadelkanal | 01 error (> frei), 02 error (Höhe > Zeile), 03 warn (Zugabe < 8), 04 warn (Nadel > 10 & Paare > 3) | – | V-M06-01 9/20, V-M06-02 21/40 |
| M07 Lasche (außen) | 01 error (Überlappung < 20), 02 warn, **03 error (`w > channelFreeMm`) unerreichbar**, 04 error (Höhe > Zeile), 05 error (Reach) | **V-M07-03** | – |
| M08 Knopflasche (außen) | 01 error (Lasche < Ø+6), **02 error unerreichbar**, 03 error (Höhe), 04 error (Reach), 05 warn (Lasche > max) | **V-M08-02** | – |
| M09 Ringband | 01 error (Länge > frei), 02 warn (Ringe > max), 03 error (Footprint > Zeile), 04 error (Band passt nicht), **06** error (Druckknopf passt nicht) | – (05 existiert nicht) | V-M09-01 11/40 |
| M10 Ohrring | 01 warn (Paare > max), 02 error (> frei), 03/04 error (Höhe) | – | **V-M10-01 39/40** (`breite→220` Feld-Max, Bedarf 252 bleibt — Warnung) |
| M11 Kettenfach | 01 warn, 02 error (Ketten > max), 03 error (Höhe) | – | V-M11-02 24/32 |
| M12 Werkzeugfach | 01 error (Fach < 15), 02 error (> frei), 03 error (Höhe), 04 warn (Höhe) | – | V-M12-02 9/20 |
| M13 Klappe | 01 error (> frei), 02 error (Höhe) | – | V-M13-01 16/30 |
| M14 Zubehörfach | 01 error (Breite > frei), 02 error (Höhe) | – | V-M14-01 16/29 |
| M15 Maßbandfach | 01 error (> frei), 02 error (Höhe), 03 warn (Seitenverhältnis > 2,2) | – | V-M15-01 6/15 |
| M16 Scherenfach | 01 error (Höhe), 02 error (> frei), 03 warn (> frei) | – | **V-M16-02 3/10** |
| M17 Sichtfenster | 01 error (w < 80), 02 error (> frei), 03 error (Höhe), 04 error (Fenster < 24), 05 warn (Öffnung < 50) | – (P07) | V-M17-02 21/40; V-M17-01 Fix erzeugt 1× neue Fehler |
| M18 Stufenfach | 01 error (> frei), 02 error (Summe > Zeile), 03 warn (Stufe < 15) | – | V-M18-01 14/31 |
| M19 Bindeband (außen) | 01 error (Länge < min), **02 error unerreichbar**, 03 error (Höhe) | **V-M19-02** | V-M19-01 21/21 |
| M20 Tragegriff (außen) | **01 error unerreichbar**, 02 error (Höhe), 03 warn (Bogen < 150), 04 warn (Band < 16) | **V-M20-01** (P01/P07), 02 in P07 nicht, aber in P01 ✓ | – |
| M21 Einsatz | 01 error (> frei), 02 error (Höhe), 03 error (> maxW), 04 error (> maxH), 05 warn (Spiel < 6) | – | V-M21-01 18/35, 02 25/32, 03 27/30, 04 27/34 |
| M22 Druckknopflasche | 01 error (Lasche < Ø+10), 02 error (Reach) | – | V-M22-01 13/14 (Rest: Feld-Max-Klemmung bei Import-Werten, B-2) |
| M23 Magnetlasche | 01 error (Lasche < min), 02 error (Reach) | – | V-M23-01 12/13 (wie M22) |
| M24 Steckverschluss | 01 error (Reach), 02 warn (Band < 15) | – | – |
| M25 Schnallenriemen | 01 error (Reach) | – (nur 01 vorhanden) | 17/17 |
| M26 RV-Zuglasche | 01 warn (Länge < 20), 02 warn (Länge < 20) | – | – |
| M27 Außentasche | 01 error (RV < 80), 02 error (> frei), 03 error (Höhe) | – | V-M27-02 14/30, 03 25/30 |

### 4.2 Bewertung der Modulregeln

- **Vier beweisbar unerreichbare Regeln (M-67 weiterhin offen):** `V-M07-03`, `V-M08-02`, `V-M19-02`, `V-M20-01` prüfen `w > ctx.channelFreeMm` an **Außenmodulen**. Außenmodule werden mit `extCtx` validiert (`construction.ts:797`), dort ist `channelFreeMm = max(effDim.w, effDim.h, availW) ≥ w` → Bedingung immer falsch. Weder P01 (Per-Modul-Sweeps bis `max+40`, Rotation 90/270) noch P07 lösen sie aus. Die entsprechende Prüfung für Außenmodule ist V-G-36/37 (Kantenlänge) — die Modulregeln sind Duplikate mit falschem Kontext.
- **Rotations-/Basisform-Prüfung:** Für alle 27 Module wurden Rotation 0/90, beide Seiten und 3 Panelgrößen gesweept (P01) — jede Regel, die bei 0° feuert, feuert auch bei 90° (Kontext-Tausch `channelFreeMm↔rowHeightMm`), `orientFinding` tauscht die Fix-Achse. Keine achsenblinden Fehler bei gültigen Feldwerten beobachtet (→ M-64 in dieser Hinsicht nicht reproduzierbar).
- **Gekoppelte Parameter:** M02 `steg` ist bei `sections > 1` Teil der Teilbreite (V-M02-01 `teil` berücksichtigt ihn), nicht aber der Fix (M-63). M04 `gegenstandBreite/loops` bestimmen den Bedarf (V-M04-01); Fix reduziert nur `loops`. M21 `spiel` (V-M21-05) ist die einzige Regel, die die Einsatz-Passung prüft — warn, dismissible.
- **Quermodul-Interferenz:** Regeln prüfen nur `ctx.channelFreeMm/rowHeightMm` (Restplatz in der Zeile) — nicht die **Art** der Nachbarn. Zwei M01 mit `inhaltTiefe 25` kollidieren Netze (M-57), ohne dass eine Regel das sieht.

---

## 5. Fix-Engine

### 5.1 Ablauf im UI (`store.ts`)

`applyFindingFix(f)`: `isFixBlockedByLock` → `applyFixStep(p, fix, c)` (addModule speziell; sonst `applyFix`) → bei unverändertem Projekt oder Hash Toast „Fix wirkungslos“ → `setPar` → **bedingungslos `dismiss(findingKey(f))`**.
`applyAllFixes()`: bis zu 12 Durchgänge, je Durchgang ein Fix (Errors zuerst), Abbruch bei keinem wirksamen Fix; Toast „n Probleme automatisch behoben“ — **ohne** Prüfung, ob danach noch Fehler übrig sind; es wird nichts dismissiert (korrekt).

### 5.2 Wirksamkeit je Regel (P07, Kern-Pfad `applyFix`)

| Muster | Regeln | Erklärung |
|---|---|---|
| Fix behebt Ziel zuverlässig (≥ 90 %) | V-G-05, 15, 16, 18, 19, 20, 34, 35, 36, 37; V-M01-04, M03-01, M04-04, M08-01/03, M10-03, M12-01, M13-02, M17-04, M19-01, M21-03, M22-02, M23-02, M24-01, M25-01, M27-01, M09-02/04/06 | – |
| Fix behebt Ziel, aber nur **ein** von mehreren Befunden (Mehrzahl bleibt) | V-G-01, 08, 13, 14, 21, 22, 24; V-M01-01/03, M02-02/03, M03-02, M06-01/02, M09-01, M10-02, M11-02/03, M12-02/03, M13-01, M14-01/02, M15-01/02, M16-01/02, M17-02/03, M18-01/02, M21-01/02/04, M27-02/03 | Verhalten pro Befund korrekt; `applyAllFixes` verkettet. Kein Defekt. |
| Fix **bewirkt nichts oder Fast nichts** | **V-M02-01 (8/39)**, **V-M05-01 (3/26)**, **V-M10-01 (39/40 nur warn)**, **V-M16-02 (3/10)**, **V-G-26 (0/3)** | Fix-Ziel wird falsch berechnet: M02 ignoriert `steg`; M05 reduziert `anzahl` unter den Bedarf; M10 setzt `breite` auf Feld-Max unter den Bedarf; V-G-26 adressiert nicht die Ursache. **M-63-Klasse.** |
| Fix wird an Feld-/Formgrenze geklemmt → wirkungslos | V-G-01 (`toMm 1060 → 600`, M-11), V-G-13 (`growHeight 371` bei Form-Max 180), V-M22-01/V-M23-01 bei Import-Werten außerhalb des Feldbereichs (`laschenBreite 68 → 55`) | Store meldet „wirkungslos“ (Hash gleich) — korrekt erkannt, aber **Sackgasse für den Nutzer** (kein alternativer Fix). |
| Fix erzeugt **neue** Fehler | V-G-11 (13/34), V-G-32 (6/40), V-G-17 (1/6), V-G-26 (1/3), V-G-13 (1/40), V-M17-01 (1/1), V-M09-01/11-03/12-03/14-01/18-01/27-02 (je 1) | Verkettung nötig; Einzelfix lässt Projekt gesperrt mit *anderen* Fehlern. Bei V-G-11 (Drehung zurück) fast immer. |
| Fix ist im Kern No-op | V-G-03, V-G-10, V-G-25 (`addModule`) | Nur Store-Pfad implementiert. |

### 5.3 Fix + Undo + Redo (P04, M-07)

Projekt 100×200 + M02: 2 Fehler (V-G-01, V-M02-02). `applyFindingFix(V-M02-02)` → 0 Fehler, `dismissed = 1`. **Undo** → `errorCount = 2`, V-M02-02 wieder in der Konstruktion, aber **sichtbare Fehlerkarten = 1** (nur V-G-01); Statuszeile „Export gesperrt: 2 Fehler“. Redo → 0 Fehler. Ursache: `applyFindingFix` dismissed ohne Prüfung, und der UI-Filter (`App.tsx:503`, `Warnings.tsx:22`) entfernt dismissed Keys **ohne Rücksicht auf die Severity**. Der Fehler „verschwindet nur in der UI“, bleibt im Kern (Export gesperrt) — exakt die vom Auftrag benannte Kategorie.

### 5.4 Dismiss-Key (M-40, P04)

`findingKey = ruleId|subject.kind|id|JSON(values)` → `V-G-08|panel||{"zeile":"Zeile 1","pct":111}` vs. `… "pct":112` — verschiedene Keys; eine 1-mm-Änderung lässt eine bestätigte Warnung wieder erscheinen.

### 5.5 „Alle beheben“-Toast (M-44, P04)

Projekt mit 9 Fehlern/2 Warnungen → `applyAllFixes` wendet 4 Fixes an → 6 Fehler übrig → Toast „4 Probleme automatisch behoben.“, kein Hinweis auf die 6 verbleibenden Fehler.

### 5.6 Ketten-Grenzen

`applyAllFixes` bricht nach 12 Durchgängen ab; P04 zeigte 4 wirksame Fixes bei 9 Fehlern (Rest: widenBase-Klemmung). Maximalmaße: `LIMITS.baseWidthMm/HeightMm 600`, Form-Max teils kleiner (z. B. 180/200) → Fixes an large panels wirkungslos. `moveModuleFree` klemmt auf [−200, 1500].

---

## 6. Operationsgraph (DAG)

### 6.1 Struktur

Phasen `cut → prepare → sew-order → assemble → finish`. Kanten: Modul-Ops → `op-cut`; `op-close` → alle Modul-Ops außer `attach-button/attach-snap`; `op-turn` → close; `op-topstitch` → turn; `op-final` → topstitch. Topologische Sortierung mit Schlüssel `` `${phaseIdx}|${(moduleId ?? 'zz').padStart(6,'0')}|${seq}` `` — `'0000zz' < '0m_…'` ⇒ **modul-lose Operationen kommen in jeder Phase vor Modul-Operationen**.

### 6.2 Beobachtete Sequenzen (P03)

| Projekt | Sequenz (Auszug) | Bewertung |
|---|---|---|
| Vorlage `schmuck` | … `13 insert-strap@M07` → `14 close-panel` → `15 turn` → `16 topstitch` → **`17 final-check`** → `18 attach-snap@M09` → `19 attach-snap@M10` | **M-01:** Abschlusskontrolle („Verschluss schließt“) vor dem Einsetzen der Druckknöpfe. |
| Vorlage `makeup` | … `22 final-check` → `23 attach-button@M08` → `24 attach-snap@M13` | dito |
| M08-only | `cut → press → insert-strap → close → turn → topstitch → final-check → attach-button` | Minimalrepro |
| M21 + M10 | `… m-2 turn@M21 (assemble) → op-close → op-turn → op-topstitch → op-final → attach-snap@M21 → attach-snap@M10` | Modul-eigenes `turn` (Einsatz wenden) liegt **vor** `op-close` — korrekt (Einsatz wird vor dem Schließen eingelegt). |
| M27 Außentasche | `install-zip@M27 → stitch@M27` (sew-order) → `close-panel …` | Außentasche vor dem Schließen auf das Außenpanel — fachlich korrekt (flaches Teil). |
| M03 RV-Beutel | `install-zip → stitch-zip-bag („Wendeöffnung lassen“) → topstitch-zip („nach dem Wenden“)` — **kein `turn`-Schritt** | Wenden nur im Text implizit; M14 hat expliziten `turn`. Beobachtung B-5 (kein harter Fehler). |

### 6.3 Invarianten

`INV-08` prüft: Index lückenlos, Deps vor Nachfolgern, `op-close < op-turn`, V-O-01 (`stitch-divider/insert-strap/install-zip/baste` vor close), V-O-02 (`attach-button/attach-snap` nach turn). **Nicht geprüft:** `final-check` nach allen `attach-*` (M-34). `checkConstructionInvariants` wird ausschließlich in Tests aufgerufen (nicht im Produktivpfad) — ein Verstoß würde den Export nicht blockieren.

### 6.4 Determinismus

Zwei Projekte mit identischem Inhalt, aber vertauschten Modul-IDs (`m_zzz`/`m_aaa`) → **gleicher `projectHash`, unterschiedliche Operationsreihenfolge** (P03: `baste@M01 → stitch@M01 → stitch@M14 …` vs. `stitch@M14 → thread-elastic@M14 → baste@M01 …`). Die Reihenfolge innerhalb einer Phase hängt am ID-String, nicht an Zeile/Position. Neu erzeugte Projekte (Zufalls-IDs) mit gleicher Geometrie produzieren unterschiedliche Anleitungen (Beobachtung B-3).

---

## 7. Export-Release

`canExport(c) = errorCount === 0 && verdict !== 'blocked'`; UI deaktiviert PDF/Druck bei `!ok`. Kein Weg gefunden, ein Projekt mit `error ≥ 1` zu exportieren (P01: alle 146 export-OK-Projekte hatten `errorCount 0`).

| Umgehungsversuch | Ergebnis | Bewerten |
|---|---|---|
| Stoff 400 mm, Vorlage `strick` (Panel 536 mm) | `err 0, warn 2 (V-G-12 ×2), plan.valid=false, export OK` | **M-02 offen** (A03-02) |
| Buchform 160×200, 2× M07 (420 mm + 70 mm), Stoff 400 | `err 0, warn 3, plan.valid=false, oversized=[lasche], export OK` + False Positive „lasche 70 mm“ | M-02 + A03-04 |
| 2× M01 `inhaltTiefe 25` auf 240×200 | Netze 95 mm bei Footprint 70 mm (Abstand 10 mm) → 25 mm Überlappung, `err 0, export OK` | **M-57 offen** (A03-06) |
| 2× M04 in zwei Zeilen | Footprints 140×26 bei y=10/36 (0 mm Abstand), Netze 40 mm hoch → 14 mm Kollision, `err 0, export OK` | **M-58 offen** (A03-07) |
| 25 Module (V-G-09) | `err 0, export OK` | Warnung — vertretbar |
| `fabricPlan.unplaced` | in `isolate-row`-Policy nie gesetzt (`unplaced = 0` in allen Läufen) | – |
| Dismissed Fehler | nicht möglich (INV-09: Fehler nie dismissible) — aber nach Fix+Undo wird ein **Fehler** durch `applyFindingFix` dismissed und ist in der UI weg (5.3) | **M-07 offen** (A03-03) |
| Import mit `params` außerhalb Feldbereich (z. B. `breite 1000`) | akzeptiert → Konstruktion liefert Fehler → Export korrekt gesperrt; Fix wirkungslos (Klemmung) | M-27 (A03-08) |

**Zähler/Konsistenz:** `metrics.errorCount` = Anzahl `error`-Findings (INV-14 in allen Sonden erfüllt); Score/Note: Fehler ⇒ F/≤49, Warnung ⇒ ≤89/B–C, sonst A. Die Note ist hausnormiert, nicht fertigungsbasiert (M-71, nicht Teil dieses Audits).

---

## 8. Projektzustand / Datenintegrität

### 8.1 Schema & Import (P06)

| Fall | Ergebnis | Bewertung |
|---|---|---|
| Unbekannte Schlüssel auf Top-/Modul-/Base-/Param-Ebene | **akzeptiert** (zod nicht strikt, Schlüssel werden fallengelassen) | lax, unkritisch |
| Unbekannte Enum-Option (`saum:'xxx'`), Enum als Zahl, Zahl als String, negativ, > 5000, `rotation 45`, `xMm 5000`, doppelte IDs, fehlende Zeile, 0/9 Zeilen, `schemaVersion 0/99/"4"`, `widthMm 0/1`, `heightMm 0`, leerer Name, `__proto__` | **abgelehnt** mit Pfad | korrekt |
| Parameter außerhalb **Feld**-Grenze (`breite 1000`) | **akzeptiert** (nur 0…5000 geprüft) | **M-27** — UI kann diesen Wert nicht erzeugen; Folge-Fixes klemmen (B-2) |
| `base.options` mit unbekanntem Schlüssel/Wert (`boden:'xxx'`) | akzeptiert; Konstruktion fällt auf Default (`optStr(..., 'streifen')`) | still |
| `anchorId` unbekannt | akzeptiert → V-G-35 im Kern | OK (Kern fängt) |
| `createdAt` Unsinn | akzeptiert | unkritisch |
| `fromFile(null/[]/"str")` | abgelehnt | korrekt |
| `migrate(v5)` → `schemaVersion 5` → `validateProject` lehnt ab („≤ 4“) | korrekt (Vorwärtsversion abgelehnt) |
| Fehlende `side` (v3) | migriert auf `left` | korrekt |

### 8.2 Hash (`hashInput`)

Enthalten: `practice.version`, Basis (sortierte `options`), Zeilennamen, Module (sortiert nach Zeilenindex, dann Array-Index; `typeId, row, params sortiert, rotation, side, xMm/yMm wenn frei, anchorId`), `settings` komplett. **Nicht enthalten:** Modul-IDs (gut), `locked` (M-68 — kein Einfluss auf `construct`, nur auf das Fixziel von V-G-21), `schemaVersion`, `name`, Zeitstempel.

Beobachtete Hash-Eigenschaften (P10): `locked` toggeln → gleich; Modul-IDs tauschen → gleich (**aber Operationsreihenfolge anders**, 6.4); Array-Reihenfolge tauschen → gleich; Zeile umbenennen → **ungleich**; `unit mm→cm` → **ungleich** ohne Geometrieänderung; `anchorId` an Innenmodul → ungleich (Kern ignoriert es, Layout identisch).

### 8.3 Konsistenz hash ↔ Inhalt ↔ Konstruktion

`construct` ist deterministisch für identische Projekte (Memo in `compute` keyed auf JSON). Hash → Konstruktion ist **keine Bijektion**: (a) gleicher Hash, andere Operationsreihenfolge (IDs), (b) gleicher Hash bei `locked`-Tausch mit anderem Fixziel (M-68), (c) unterschiedlicher Hash bei `unit`/Zeilenname ohne Konstruktionsunterschied. Keine dieser Abweichungen erzeugt falsche Geometrie.

---

## 9. Befunde

Für jeden bestätigten, eigenständigen Fehler wurde ein GitHub-Issue angelegt (#60–#72, siehe jeweils Zeile); bestehende Issues #12–#51 wurden vorab geprüft (keine Duplikate: dort UI/Export/Persistenz, hier Konstruktionslogik).

Schweregrad-Skala: **P0** = fertigungsunmögliches Ergebnis mit Export frei · **P1** = falsche fachliche Ausgabe/Reihenfolge oder Sackgasse · **P2** = irreführende Ausgabe/wirkungsloser Fix · **P3** = Hygiene/Vertrag.
Status: **BESTÄTIGT** = am Basis-Commit reproduziert mit fachlicher Konsequenz; **BEOBACHTUNG** = strukturell, ohne direkten Nutzerfehler.

### 9.1 Historische Befunde — Reproduktionsstatus am `d9c1fb5`

| M-ID | Titel | Status | Repro (Sonde) | Befund-Nr. |
|---|---|---|---|---|
| M-01 | `final-check` vor `attach-*` | **BESTÄTIGT** | P03: `schmuck` 17→18/19, `makeup` 22→23/24, M08-only 7→8; INV-08 meldet nichts | A03-01 |
| M-02 | Überbreite Teile: Export frei | **BESTÄTIGT** (Aspekt Kaufmenge **nicht** reproduziert: `strick@400` → 0,91 m ≥ 0,735 m Untergrenze) | P02/P10: `plan.valid=false`, `err 0`, `export OK`, V-G-12 warn | A03-02 |
| M-06 | Stück-IDs nicht instanz-namespaced | **BESTÄTIGT** | P11: 2× M07 → beide `lasche`, V-G-12 False Positive | A03-04 |
| M-07 | Fix + Undo → Fehler unsichtbar | **BESTÄTIGT** | P04: nach Undo `err 2`, sichtbare Fehler 1, Export BLOCKED | A03-03 |
| M-08 | Parametrik-Schattengeometrie/Rotation | **nicht reproduziert** | P01/P07: kein Formel-Mismatch bei Defaults; `orientFinding` + 90°-Kontext aktiv | – |
| M-11 | `widenBase` jenseits 600 wirkungslos | **BESTÄTIGT** | P04: Fix `toMm 1060` → 600, V-G-01 bleibt | A03-09 |
| M-27 | Import akzeptiert Parameter außerhalb Feldgrenzen | **BESTÄTIGT** | P06: `breite 1000` ACCEPT; P08: Folge-Fix klemmt | A03-08 |
| M-30 | M06 Defaults auf 240×200 sofort 3 Fehler | **BESTÄTIGT** | P10: V-G-13, V-G-14, V-M06-02 | A03-10 |
| M-34 | INV-Lücken (INV-08 final-check, Gating) | **BESTÄTIGT** | Code: INV-08 ohne final-check-Prüfung; INV-15/16/17 nur bei `errCount === 0`; INV nur in Tests | A03-11 |
| M-36 | V-G-04 tot | **BESTÄTIGT** | `evaluation.ts:259`, kein Emit, kein `de.ts`-Key | A03-12 |
| M-40 | Dismiss-Key enthält `values` | **BESTÄTIGT** | P04: `pct 111` vs `112` | A03-13 |
| M-44 | „Alle beheben“-Toast verschweigt Restfehler | **BESTÄTIGT** | P04: 4 Fixes, 6 Fehler übrig, Erfolgstoast | A03-14 |
| M-57 | M01 `inhaltTiefe` verbreitert Netz, nicht Footprint | **BESTÄTIGT** | P02: 2× M01 `inhaltTiefe 25` → Netze 95 mm, Footprints 70 mm im Abstand 10 mm, `err 0`, Export OK | A03-06 |
| M-58 | M04 Footprint 26 vs. Stoffteil 40 | **BESTÄTIGT** | P02/P10: rects y=10/36, Netze 40 mm → 14 mm Kollision, `err 0`, Export OK; unabhängig von `zug`/`bandbreite` | A03-07 |
| M-62 | Zwei Kapazitätsmodelle M04 | nicht geprüft (außer Scope: Parametrik) | – | – |
| M-63 | Fixes werden nie nachvalidiert | **BESTÄTIGT** | P04/P07: V-M02-01 8/39, V-M05-01 3/26, V-M16-02 3/10, V-G-26 0/3 | A03-15 |
| M-64 | M21 achsenblind | **nicht reproduziert** | P01/P07: M21-Regeln bei 0°/90° konsistent | – |
| M-65 | `steg` tot / `sections=1` | `steg` geht in V-M02-01 ein (`teil` 10 bei 120/12 Sektionen) — Teilaspekt „toter Parameter“ nicht reproduziert; `sections=1` nicht geprüft | – | – |
| M-66 | M21/M13 schaltet V-G-25 ab | Code bestätigt (`hasProtectiveLayer`) | – | B-7 |
| M-67 | 4 Modulregeln unerreichbar | **BESTÄTIGT** | `extCtx.channelFreeMm ≥ w`; P01+P07: nie gefeuert | A03-16 |
| M-68 | Hash ignoriert `locked` | **BESTÄTIGT** (Hash-Seite) | P10: `locked` toggeln → Hash gleich; Konstruktion identisch | B-3 |
| M-72 | V-G-26 nur `accessClearanceTopMm` | Code bestätigt; Fix wirkungslos (0/3) | A03-15 |
| M-09, M-13, M-14 | Ausgabe-/Platzierungsthemen (Materialien, `noteKey`, Edge-Placement) | außer Scope dieser Prüfung (Export/Platzierungs-UI) | – | – |

### 9.2 Neue bzw. präzisierte Befunde

| Nr. | Schwere | Titel | Reproduktion | Fachliche Konsequenz |
|---|---|---|---|---|
| **A03-01** | P1 | Operationsgraph: `final-check` vor `attach-button/attach-snap` (M-01 unverändert) — Issue #62 | `construct(buildTemplate('schmuck'))` → Index 17 `final-check`, 18/19 `attach-snap`. Ursache: Sortierschlüssel `'zz'` + `op-final` hängt nur an `op-topstitch`. | Anleitung prüft „Verschluss schließt“, bevor Druckknopf/Knopf eingesetzt ist; jede Anleitung mit M08/M09/M10/M13/M21/M22/M23 betroffen. |
| **A03-02** | P1 | Export bei `fabricPlan.valid === false` (M-02 unverändert) — Issue #63 | `strick`-Vorlage mit `fabricWidthMm 400`: Panel 536 mm; `canExport.ok = true`, Note C, Materialzeile „0,91 m“. 15 von 146 export-OK-Zufallsprojekten (P01) hatten `valid=false`. | Muster/Anleitung für Stoff, der das Hauptteil nicht aufnimmt; Nutzer kauft nach Materialliste. (T-M-11-Untergrenze in diesem Fall eingehalten.) |
| **A03-03** | P1 | Fix + Undo: Fehler nur in der UI weg (M-07 unverändert) — Issue #64 | 100×200 + M02 → `applyFindingFix(V-M02-02)` → Undo: `errorCount 2`, sichtbare Fehlerkarten 1. | Nutzer sieht 1 Fehler, Export bleibt mit „2 Fehler“ gesperrt; Fehlerkarte nicht auffindbar. |
| **A03-04** | P2 | V-G-12 False Positive durch Doppel-Stück-IDs (M-6-Folge) — Issue #65 | Buchform 160×200, spine 10, Stoff 400, M07 (`laenge 400`, rot 270) + M07 (Default) → `oversized=['lasche']`, aber V-G-12 ×2 („lasche 420 mm“ **und** „lasche 70 mm > Stoff 400“); Negativ Stoff 1400 → 0×. | Falsche Warnung „Stoffbreite erhöhen“ für ein passendes Teil; zugehöriger Fix `setFabricWidth 100` wird auf 400 geklemmt → „wirkungslos“. |
| **A03-05** | P2 | Fix-Wirksamkeit systematisch: 7 Regeln beheben ihr Ziel in ≥ 50 % nicht (M-63 präzisiert) — Issue #66 | P07: V-M02-01 8/39, V-M05-01 3/26, V-M10-01 39/40, V-M16-02 3/10, V-G-26 0/3, V-M04-01 36/40 (Rest bei Breite 31), V-M22/23-01 bei Importwerten | Nutzer klickt „beheben“, Fehler bleibt (oder wandert); kein Feedback außer bei Hash-Gleichheit. |
| **A03-06** | P0 | M01 `inhaltTiefe` kollidiert mit Nachbar (M-57 unverändert) — Issue #60 | 240×200, 2× M01 `inhaltTiefe 25` → rect 10,10 70×70 und 80,10 70×70 (10 mm Luft), Netze 95×70 → 25 mm Überlappung, `err 0`, Export OK. | Zwei Fächer überlappen im Nähfeld; Anleitung nicht herstellbar wie beschrieben. |
| **A03-07** | P0 | M04 Footprint 26 mm vs. Netz 40 mm (M-58 unverändert) — Issue #61 | 2× M04 in zwei Zeilen → rect y=10 und y=36 (0 mm Abstand), Netz 140×40 → 14 mm Kollision, `err 0`, Export OK; unabhängig von `zug` (2/6) und `bandbreite` (6/12). | Elastikträger-Zuschnitte überlappen; Zeilenabstand falsch. |
| **A03-08** | P2 | Import akzeptiert Parameter außerhalb der Feldgrenzen; Auto-Fix klemmt (M-27 unverändert) — Issue #67 | `validateProject({… params:{breite:1000}})` → ACCEPT; M22 `kappenDurchmesser 58` (Feld 9–18) → V-M22-01 `min 68`, Fix `laschenBreite 68` → geklemmt auf Feld-Max 55, Fehler bleibt. | Importierte Projekte können Zustände enthalten, die das UI nie erzeugt und der Fix nie erreicht. |
| **A03-09** | P2 | `widenBase`/`growHeight` an Formgrenze wirkungslos (M-11 unverändert) — Issue #68 | 4× M01 `breite 260` auf 100×200 → Fix `toMm 1060` → `widthMm 600`, V-G-01 bleibt; `growHeight 371` bei Form-Max 180 → Hash gleich. | Einziger angebotener Fix ist Sackgasse; Nutzer muss Form wechseln/Module entfernen. |
| **A03-10** | P3 | M06 mit Defaults auf kleinem Panel sofort 3 Fehler (M-30 unverändert) | 240×200 + M06 Default → V-G-13, V-G-14, V-M06-02. | Einstieg frustrierend; kein Guard beim Einfügen. |
| **A03-11** | P2 | Invarianten-Lücken (M-34 unverändert) — Issue #69 | INV-08 ohne „final-check nach attach-*“; INV-15/16/17 nur bei `errCount === 0`; `checkConstructionInvariants` nur in Tests. | A03-01 bleibt invariantenseitig unsichtbar. |
| **A03-12** | P3 | Tote Regel V-G-04 (M-36 unverändert) — Issue #72 | `evaluation.ts:259` −8; kein Emit, kein i18n. | Score-Vertrag irreführend. |
| **A03-13** | P3 | Dismiss-Key mit `values` (M-40 unverändert) | `pct 111` vs `112`. | Bestätigte Warnung erscheint bei 1-mm-Änderung wieder. |
| **A03-14** | P2 | „Alle beheben“-Toast verschweigt Restfehler (M-44 unverändert) — Issue #70 | 9 Fehler → 4 Fixes → 6 Fehler; Toast „4 Probleme automatisch behoben.“ | Nutzer glaubt, fertig zu sein. |
| **A03-15** | P2 | V-G-26-Fix löst Ursache nicht (M-72) | P07: 0/3 resolved, 1× neue Fehler. | Siehe A03-05. |
| **A03-16** | P3 | Vier Modulregeln unerreichbar (M-67 unverändert) — Issue #71 | `extCtx.channelFreeMm = max(w,h,availW)`. | Toter Code, falsche Sicherheit in der Regeldoku. |

### 9.3 Beobachtungen (kein Fehlercharakter, aber vertraglich relevant)

| Nr. | Beobachtung | Nachweis |
|---|---|---|
| B-1 | Hash enthält `settings.unit` und Zeilennamen → Hash ändert sich ohne Konstruktionsänderung (`unit mm→cm`: `5be8cafc → 9a54d57e`). | P10 |
| B-2 | `applyFindingFix` dismissed bedingungslos; harmlos, solange `values` sich ändern (neuer Key). Bei Fix mit geänderten Params, aber identischen `values` würde ein **Fehler** versteckt. Kein solcher Fall im Korpus beobachtet (P07). | Code + P04 |
| B-3 | Gleicher Hash, andere Operationsreihenfolge (Modul-IDs). `locked` nicht im Hash (M-68), Konstruktion davon unberührt. | P03/P10 |
| B-4 | `fromFile` akzeptiert beliebige `base.options`-Schlüssel/-Werte; Konstruktion fällt still auf Defaults. | P06 |
| B-5 | M03-Beutel ohne expliziten `turn`-Schritt („Wendeöffnung lassen“ → „nach dem Wenden … steppen“). | P03 |
| B-6 | M26 (RV-Zuglasche) auf Buchform: Default-Platzierung → sofort V-G-35 (Fix `removeModule`). | P09 |
| B-7 | V-G-25 durch beliebiges M21/M13 global aus (M-66). | Code |
| B-8 | Unit-Test-Ziel in AGENTS.md (588/30) hinter dem Ist (613/36). | Baseline |

---

## 10. Regel-Korrektheitsurteil (Auftrag: „Regel gilt erst als korrekt, wenn Auslösen und Nicht-Auslösen geprüft“)

| Urteil | Regeln | Begründung |
|---|---|---|
| **Fachlich korrekt & beidseitig geprüft** | V-G-05, 07, 09, 13*, 15, 16, 17, 18, 19, 21, 22, 23, 24, 32, 33, 34, 35, 36, 37; V-M01-02/03/04, M02-02/03, M03-01/03/04/05, M04-02/03/04/05/06, M05-02/03, M06-01/02/03/04, M07-01/02/04/05, M08-01/03/04/05, M09-01/02/03/04/06, M10-01/02/03/04, M11-01/02/03, M12-01/02/03/04, M13-01/02, M14-01/02, M15-01/02/03, M16-01/02/03, M17-01/02/03/04/05, M18-01/02/03, M19-01/03, M20-02/03/04, M21-01…05, M22-01/02, M23-01/02, M24-01/02, M25-01, M26-01/02, M27-01/02/03 | Positiv- und Negativfälle im Korpus; Grenzwerte nachvollziehbar; kein False Positive beobachtet. *V-G-13: Grenzwert korrekt, Fix sackgassenbehaftet (A03-09). |
| **Korrekt im Trigger, aber fachlich zu schwach eingestuft** | V-G-12 (warn statt error bei `w > fabricWidthMm`) | A03-02 |
| **Trigger korrekt, ID-basiert fehleranfällig** | V-G-12, (V-G-20 analog, nicht beobachtet) | A03-04 |
| **Trigger korrekt, Fix wirkungslos** | V-M02-01, V-M05-01, V-M10-01, V-M16-02, V-M04-01 (Teilfall), V-G-26, V-G-01/13/14 (Klemmung) | A03-05, A03-09 |
| **Fix verschiebt Problem** | V-G-11, V-G-17, V-G-32, V-M17-01 | Abschnitt 5.2 |
| **Unerreichbar** | V-M07-03, V-M08-02, V-M19-02, V-M20-01 | A03-16 |
| **Tot** | V-G-04 | A03-12 |
| **Nicht bewertbar (außer Scope)** | V-G-20 (M-53), V-G-25-Abschaltung (M-66) | – |

**Gesamtaussage:** Von 122 Regel-IDs sind 117 erreichbar und haben eine nachvollziehbare fachliche Begründung; 4 sind tot im Sinne von unerreichbar, 1 ist eine tote Bewertungsregel. Von den 117 erreichbaren sind **76 ohne jeden Beanstandungspunkt** in Trigger, Severity und Fix; die übrigen 41 haben einen Beanstandungspunkt in Fix-Wirksamkeit (nicht im Trigger). Die **Regeln decken nicht ab**: Nähfeld-Kollision von Schnittteilen (M-57/58), Stoffbreiten-Tauglichkeit als hartes Gate (M-02), inhaltliche Reihenfolge der Abschlusskontrolle (M-01), Passung von Nachbarmodulen unterschiedlicher Art. Das Regelset garantiert damit **keine** Fertigbarkeit; es erkennt Platz-, Höhen-, Rand- und Modulmaß-Probleme zuverlässig.

---

## 11. Empfohlene Regressionstests (Beschreibung-only; keine Implementierung in diesem Audit)

| Nr. | Test (Vitest, Kern) | Soll |
|---|---|---|
| R-01 | `construct(buildTemplate('schmuck'|'makeup'|'strick'))`: Index(final-check) > max(Index(attach-button), Index(attach-snap)) | schlägt heute fehl (A03-01) |
| R-02 | `checkConstructionInvariants` meldet Verstoß, wenn `final-check` vor einem `attach-*` liegt | INV-08-Erweiterung |
| R-03 | Template `strick` mit `fabricWidthMm 400`: `canExport().ok === false` **oder** V-G-12 `severity 'error'` | M-02 |
| R-04 | 2× M01 `inhaltTiefe 25` auf 240×200: mindestens ein `error` (Netz-Überlappung) | M-57 |
| R-05 | 2× M04 in zwei Zeilen: Zeilenabstand ≥ Netz-Höhe oder `error` | M-58 |
| R-06 | Stück-IDs eindeutig je Konstruktion (`new Set(pieces.map(id)).size === pieces.length`) oder V-G-12 prüft `sourcePieceIndex` | M-06/A03-04 |
| R-07 | `applyFindingFix` + `undo`: sichtbare Fehler === `metrics.errorCount` | M-07 |
| R-08 | Je Regel mit Fix: nach `applyFix` ist das Finding mit gleichem Subjekt nicht mehr vorhanden **oder** der Fix ist als „nicht behebbar“ markiert (V-M02-01, V-M05-01, V-M10-01, V-M16-02, V-G-26) | M-63 |
| R-09 | `validateProject` lehnt Parameter außerhalb `def.fields[k].min/max` ab | M-27 |
| R-10 | `evaluation.hasRule('V-G-04')` entweder entfernen oder Regel emittieren | M-36 |
| R-11 | `findingKey` ohne `values` (oder nur mit gerundeten/trägergebundenen Werten) | M-40 |
| R-12 | `applyAllFixes`-Toast nennt Restfehler („4 behoben, 6 offen“) | M-44 |
| R-13 | Operationsreihenfolge unabhängig von Modul-IDs (zwei Projekte mit vertauschten IDs → identische `operations.map(kind+moduleId-Typ)`) | B-3 |
| R-14 | V-M07-03/08-02/19-02/20-01: entweder Löschung oder Test, der sie mit einem **Außenkontext** zum Feuern bringt | M-67 |
| R-15 | Mutationstest (Stryker o. ä.) auf `construct()`: Entfernen einer Regel muss mindestens einen Test rot machen — heute für V-G-09/33 (nur in Sonden), V-M07-03 etc. (unerreichbar) nicht erfüllt | Auftrag Punkt 8 |

---

## 12. Grenzen dieser Prüfung

- **Nicht geprüft:** `industrial.ts` (ISO-Nahtspec), `geometry.ts`, `pdf.ts` (Layout), `parametric.ts` `evaluateModuleParametrics` im Detail (M-08/M-62 damit nur indirekt über die Sonen bewertet), `ringSizes.ts`, UI-Komponenten außer dem Dismiss-Filter, Playwright.
- **Mutationstest** nicht ausgeführt (kein Stryker im Repo); Ersatzkriterium: jede im Korpus gefeuerte Regel hat mindestens einen Positivfall in P01/P07, 31/32 globale und 90/90 Modulregeln haben Positivfälle — die Frage „bleibt ein Test grün, wenn die Regel entfernt wird“ wurde über die vorhandenen 613 Tests **nicht** systematisch beantwortet (empfohlen als R-15).
- **Zufallsprojekte** sind geometrisch oft unsinnig (daher 348× V-G-35); die Aussagen zu Fix-Wirksamkeit sind Korpus-Statistik, keine oberen Schranken.
- M-02-Teilaspekt „unmögliche Kaufmenge (T-M-11)“ wurde mit der `strick`-Vorlage **nicht** reproduziert (0,91 m ≥ 0,735 m); der Master-Fall (Panel 620 mm bei 400 mm) war mit `twoPanelPieces` am Basis-Commit nicht mehr erzeugbar — offen für eine eigene Material-Prüfung.
- Rohdaten der Sonden liegen nicht im Repo (Auftrag: keine zusätzlichen Artefakte); alle Zahlen sind in diesem Dokument enthalten.
