# Audit 04 — Materialberechnung & 2D-Nesting/Zuschnittengine

**Datum:** 2026-12-02 · **Repository:** `DigitalPotentialNord/Sew` · **Basis-Commit:** `d9c1fb5` (main) · **Art:** Unabhängiger mathematisch/fachlicher Audit (nur Dokumentation, keine Codeänderung)
**Prüfer-Rolle:** Senior Engineering (2D-Nesting/Geometrie, Textilfertigung, Materialplanung, numerische Verifikation)
**Geltungsbereich:** `app/src/core/{nesting,construction,modules,forms,geometry,export,pdf,evaluation,invariants,practice,project}.ts`, `app/src/ui/{MaterialsView,FabricPlanDiagram}.tsx`, `app/src/i18n/de.ts`, `app/src/_tests/*`, `docs/engineering/material-calculation.md`
**Voraudits:** `docs/quality/material-cutting-audit.md` (MC-01..18, T1–T12), `docs/quality/MASTER-AUDIT-2026-11-29.md` (M-01..M-72)
**Begleitdatei:** [`04-material-findings.json`](./04-material-findings.json) (Maschinenlesbar: Formeln, Materialmatrix, Messwerte, Findings)

> **Markierung „NOT VERIFIED“:** Alle Aussagen, die physische Stoffeigenschaften, reale Nähpraxis oder Kaufpäckchen betreffen, sind Modellannahmen aus Code/Doku und wurden **nicht physisch geprüft**. Sie sind im Text explizit als `NOT VERIFIED` gekennzeichnet.

---

## 0. Executive Summary

| Frage | Antwort |
|---|---|
| Liefert die Nesting-Engine für gültige Eingaben immer einen **korrekten** Plan? | **Ja.** 5 800 unabhängig verifizierte Läufe (Rechtecke, abgerundete Rechtecke, konkave/konvexe Polygone, D-Formen, Kreise; gap 0–20 mm; Stoffbreiten 400–2000 mm; 2–120 Teile): **0 echte Überlappungen, 0 Gap-Verletzungen, 0 Rotation-/Fadenlauf-Verletzungen, 0 Breitenverletzungen, 0 fehlende Kopien**, deterministisch (500 Doppel-Läufe identisch, inkl. >45 Teile und `maxEvaluations=500`). |
| Liefert sie bei nicht platzierbaren Teilen explizit „kein gültiger Plan“? | **Ja, im Plan** (`valid=false`, `oversizedPieceIds`, `fitsInUsableWidth=false`). **Nein, in der Konsequenz:** Die Materialliste zeigt für genau diese Pläne weiterhin eine Kaufmenge „X m Meterware“ (207/207 randomisierten Projekten mit ungültigem Plan), V-G-12 bleibt `warn`+`dismissible`, Export ist erlaubt (M-02 **unverändert bestätigt**). |
| Ist der Konturabstand **wirklich** zwischen den Konturen gemessen? | **Ja.** Rechteck/abgerundetes Rechteck: exakte Minkowski-Kernform (unabhängig nachgerechnet). Polygone: `polygonsSignedDistance` (Kantenschnitt + Punkt-in-Polygon) — für ganzzahlige Produktkonturen korrekt. Bounding-Box wird nur als Vorfilter genutzt. |
| Sind Materialmengen aus konstruierten Teilen abgeleitet? | **Flächenmaterialien: ja** (Nesting-Plan). **Längen-/Stückmaterialien: ja, aus Modulformeln** — aber `certainty: 'exact'` bei mehreren Formeln mit Modellannahmen (z. B. Gurtband ohne Überlappungsterm, Klett ohne Rundertoleranz). |
| Kann der Nutzer mit den angezeigten Mengen/Plänen **alle Teile** herstellen? | **Für Stoff/Futter/Vlies: ja, wenn `fabricPlan.valid === true`** (Meter ≥ Fläche/Breite in 100 % der gültigen Pläne, ≥ 22 % Reserve). **Nein, wenn ein Teil breiter als die Bahn ist** — dann ist die angezeigte Meterzahl bedeutungslos und das Teil physisch nicht herstellbar (zu schmale Bahn). Für Längen-/Stückmaterialien: Mengen sind nachrechenbar und plausibel; Einkaufspackungen werden nicht berücksichtigt (`NOT VERIFIED` für reale Packungsgrößen). |

**Neue eigenständige Befunde (detail in §9):**

| ID | Severity | Befund |
|---|---|---|
| **N-01** → #53 | P1 (fachlich) | Ungültiger Plan (`valid=false`) → dennoch Kaufmengen-Anzeige „m Meterware“ + exportierbar; V-G-12 nur `warn`/dismissible. **= M-02/MC-01, unverändert.** In 1000 Zufallsprojekten 207 Fälle (20,7 %). |
| **N-02** → #54 | P2 | `certainty: 'exact'` bei Längenmaterialien mit offensichtlichen Modellannahnen: M05 Gurtband `umfang + 2·nz` **ohne Überlappung**, M07 Klett ohne Rundungs-/Nahtreserve, M14 Elastik `estimated` mit Text „**Exakt** aus der Konstruktion“ (Widerspruch). |
| **N-03** → #55 | P2 (Text) | M-15 **weiterhin vorhanden**: Elastik-Text „6 Schlaufen × 26 mm + 20 mm Reserve“ ergibt 176 mm, angezeigt werden 196 mm (2·NZ = 20 mm fehlen im Text). |
| **N-04** → #56 | P3 (API) | `nestPieces` akzeptiert Float-Konturen, rundet sie bei der Platzierung (`mm()` je Punkt) und prüft Kollision/Abstand auf der **gerundeten** Kontur, rendert aber `worldPolygon` ebenfalls gerundet → Eingabekontur ≠ geprüfte Kontur (bis 0,5 mm je Punkt). Produktpfad rundet bereits in `packFabric` → **nicht erreichbar über UI**. |
| **N-05** → #57 | P3 (Textil) | Modul-Rotation 90°/270° tauscht `w/h`, `netW/netH` und `foldEdge`, aber **nicht `grain`** (lengthwise↔crosswise). Der Zuschnittplan zeichnet den Fadenlauf-Pfeil entlang der Stofflänge, obwohl das Teil gedreht wurde. Fachliche Auswirkung bei nicht-`grainSensitive`-Modulen `NOT VERIFIED`. |
| **N-06** → #58 | P3 (Traceability) | Bei Merge gleicher `spec` über Module bleibt nur **ein** `sources[]`-Eintrag (M03+M17 → `[rv-band]`), M21-Klett-Merge behält `basis.klett {anzahl: 2}` bei amount 6 Stk. |

---

## 1. Methode

### 1.1 Vorgehen

1. **Vollständige Lektüre** der Produktionsquellen (nesting.ts 2 489 Z., construction.ts 2 099 Z., modules.ts 3 514 Z., forms.ts, geometry.ts, export.ts, pdf.ts, evaluation.ts, invariants.ts, practice.ts, project.ts, MaterialsView.tsx, FabricPlanDiagram.tsx, de.ts, 36 Testdateien).
2. **Harness** außerhalb des Repos (`/home/user/audit04-harness/`), Node 22 mit `--experimental-strip-types` und ESM-Loader; keine Änderung an Produktivcode oder Tests. Baseline: `vitest` 613/613 grün (36 Dateien).
3. **Unabhängige Orakel** (nicht Produktionscode):
   - Rechteck/abgerundetes Rechteck: Minkowski-Kernrechteck-Distanz (exakt, inkl. Überlappungsfall −1).
   - Polygone: echter Kantenkreuzungstest (`orient`-Vorzeichen strikt) + „Punkt strikt innen“ (Ray-Casting mit Grenzausschluss) für Überlappung;最小 Punkts-Zu-Kante-Distanz für Abstand. Berührung (dist = 0) wird **nicht** als Überlappung gewertet.
   - Weltkontur je Teil aus Eingabe-Kontur × Rotation × Translation **unabhängig rekonstruiert** und mit `worldPolygon` des Produkts verglichen (SSOT auf Geometrieebene).
4. **Deterministische Seeds** (Mulberry32), ≥ 1 000 Läufe je Familie, Reproduktion über die Probe-Skripte (Anhang A).
5. **Historische Befunde** (M-xx/MC-xx/Tn) einzeln nachgestellt und mit Messwerten neu bewertet.

### 1.2 Wichtige methodische Erkenntnisse (Orakel-Fallstricke)

Die ersten Probe-Läufe meldeten hunderte „Überlappungen“ (F1 729, F2 995, F3 452). Aufklärung:

| Artefakt | Ursache | Auflösung |
|---|---|---|
| „Überlappung“ bei `gapMm=0` | Berührende Rechtecke/Ecken wurden von einem Punkt-in-Polygon-Orakel mit Grenztoleranz als „innen“ gewertet | Strikter Grenzausschluss + echter Kreuzungstest → 0 echte Überlappungen |
| „Gap-Verletzung“ bei abgerundeten Rechtecken | Eigenes Orakel approximierte Bögen mit 24 Segmenten (Sehnenfehler ≈ 0,0021·r) | Exakte Kernrechteck-Formel → 0 Verletzungen |
| „Gap-Verletzung“ bei Kreisen | Kreis als 32-Eck approximiert; Polygonabstand < wahrer Produktabstand | Kreis-Produktteile sind rounded-rects mit `r = w/2` (exakter Kreis); Orakel entsprechend exakt |
| „Überlappung“ bei Float-Konturen | `nestPieces` rundet Float-Eckpunkte bei Platzierung; Engine prüft gerundete, Orakel prüft Original-Kontur | Als **N-04** dokumentiert (API-Vertrag); Produktkonturen sind ganzzahlig (`packFabric` → `mm()`), daher getrennte Familie F9 |

**Konsequenz für die Bewertung:** Mit ganzzahligen Konturen (= Produktvertrag) und exaktem Orakel ist die Engine korrekt. Alle weiter unten als „0 Verletzungen“ angegebenen Werte sind mit diesem Orakel gemessen.

---

## 2. Formelübersicht und Einheitenprüfung (Anforderung 1, 2)

### 2.1 Flächenmaterialien (Oberstoff, Futter, Kontrast, Vlieseline, Volumenflies, Vinyl)

| Größe | Formel (Code) | Einheit | Bewertung |
|---|---|---|---|
| Nutzbreite | `usable = floor(W · 0,98)`, Webkanten `left = floor((W−usable)/2)`, `right = Rest` | mm | ✓ konservativ, symmetrisch; Webkante je 14 mm bei 1400 |
| Fläche je Material | `amount = max(0,0001, round(Σ(w·h·count)/1e6 · 1e4)/1e4)` | m² | **Bounding-Box** (nicht Kontur) → M-50/MC-11 bestätigt; Δ bis 0,051 m² (25 %) bei stark gerundeten Teilen |
| Rohmeter | `rawMeters = ceil(usedHeightMm / 100) / 10` | m | Aufrundung auf cm (Sicherheitsrichtung ✓; Doku sagt `round2` → M-55 Drift) |
| Kaufmenge | `meters = ceil(rawMeters · 1,22 · 100) / 100` | m | 22 % Verschnittkonstante + Aufrundung cm ✓; **ungeprüft übernommen bei `valid=false`** (N-01) |
| Anzeige | `display = "X m Meterware"`; `basis.flaeche` „{teile} Teile · {flaeche} dm² · Zuschnitt auf {breite} mm · {verschnitt} % Verschnitt“ | m, dm² | Einheiten korrekt umgerechnet (mm² → dm² Faktor 1e4) ✓ |

**T-M-11 (`meters ≥ amount / (W/1000)`):** 100 % erfüllt in 1000 Zufallsprojekten × 6 Materialarten **für gültige Pläne** (0 Verletzungen). Für ungültige Pläne ist T-M-11 **nicht anwendbar** (Fläche/Breite ist dann selbst nicht die richtige Untergrenze, weil das Teil gar nicht auf die Bahn passt) — die Zahlen sind dort bedeutungslos (N-01).

**Unabhängige Referenz:** Rechteck 860×420 mm, NZ 10, count 1: BBox 0,3612 m² ✓ (Messwert Materialmatrix); auf 1400er Bahn: mind. 1 Reihe à 440 mm Höhe → `raw = 0,44 m`, `meters = ceil(0,44·1,22·100)/100 = 0,54 m` ✓ (Template `strick` liefert 0,43 m bei 12 Teilen, usedHeight 350 → ceil(0,35·1,22·100)/100 = ceil(42,7)/100 = 0,43 ✓).

### 2.2 Längenmaterialien (Elastik, Gurtband, Klett, RV, Bindeband, Kordel)

| Modul | Material / Spec | Code-Formel | Einheit | Certainty | Text (`basis.*`) | Befund |
|---|---|---|---|---|---|---|
| M03/M17 | RV endlos/trennbar `rv-{typ}-{breite}mm` | `öffnung = breite + 20` (`basis.rv {oeffnung, zugabe}`) | mm | exact | „Öffnung {o} mm + {z} mm Zugabe“ ✓ | Merge → `basis.summe` ✓ (M-23 gelöst) |
| M04 | Elastik `gummiband-{b}mm` | `loops · loopLength + 2·nz + 2·elasticTail(10)` | mm | exact | „{loops} Schlaufen × {loop} mm + {reserve} mm Reserve“ → **fehlt 2·nz** (M-15) | Menge 196 mm korrekt nach Code; Text ergibt 176 → **N-03** |
| M05 | Gurtband `gurtband-{b}mm` | `count = anzahl`, `band = umfang + 2·nz` | mm | exact | „{anzahl} × Umfang {u} mm + 2 × {nz} mm Nahtzugabe“ ✓ bei anzahl=1 | **kein Überlappungsterm** (Doku §3.2: `2·tiefe + ueberlappung`) → **N-02** |
| M07 | Klett `klett-{b}mm` | Stücke `2·anzahl` (Haken+Flausch), `totalLength = anzahl · (laenge + 2·überlappung)` | stk / mm | exact | „Klett, {anzahl}-fach“ | amount 4 Stk bei Text „2-fach“ → Text unvollständig (N-02) |
| M09 | Bindeband `bindeband-10mm` | `ringe · (2·laenge)` | mm | exact | `basis.bindeband {anzahl, laenge}` ✓ | ✓ |
| M11 | Kordel-Elastik `kordel-elastik-3mm` | `haken · 40` (`basis.kettenschlaufen`) | mm | exact | ✓ | ✓ |
| M14 | Elastik `elastic-standard` | `2·w + 30` | mm | **estimated** | „**Exakt** aus der Konstruktion: {l} mm“ | Widerspruch Text↔Certainty → **N-02** |
| M19 | Bindeband `bindeband-{b}mm` | `anzahl · laenge` | mm | exact | `basis.bindeband` ✓ | ✓ |
| M21 | Klett (Lasche) `klett-25mm` | 2 Stk, `totalLength 50` | stk | estimated | — | Merge mit M07 → certainty-min ✓, aber `basis.klett {anzahl:2}` bei amount 6 (N-06) |
| M24 | Gurtband (Steckverschluss) `gurtband-{b}mm` | `totalWebbing` (Laschen + Rahmen) | mm | exact | — | Merge mit M05 → `basis.summe` ✓ |
| M27 | RV `rv-spiral-3mm` | `öffnung + 24` | mm | exact | `basis.rv` ✓ | ✓ |
| Form `rect-zip` | RV `rv-spiral-5mm` | `öffnung + 2·blende` (`basis.formZip`) | mm | exact | ✓ + `hint.formZip` | ✓ |

### 2.3 Stückmaterialien (Knöpfe, Druckknöpfe, Ringe, Magnete, Schnallen, Steckverschlüsse)

| Modul | Spec | Formel | Einheit | Certainty | `sources` |
|---|---|---|---|---|---|
| M08 | Knopf | `1` | stk | exact | **[]** |
| M10 | `druckknopf-12mm` | `2·paare`-ähnlich (Messwert 2 bei paare=1) | stk | exact | **[]** |
| M13/M22 | `druckknopf-15mm`/`-12mm` | `anzahl` (1) | stk | exact | **[]** |
| M09 | Ring 5 | `ringe` | stk | exact | **[]** |
| M23 | Magnet | `1` | stk | exact | **[]** |
| M24 | Steckverschluss `{b}mm-metall` | `1` | stk | exact | **[]** |
| M25 | Dornschnalle `{b}mm` | `1` | stk | exact | **[]** |

Einheiten konsistent (Stück↔Stück, mm↔mm, m²↔m²). Keine Doppelzählung über Module hinweg festgestellt (Merge je `kind/spec` → Summe). **M-24 bestätigt**: `sources: []` für Stückgüter und Garn.

### 2.4 Garn (Nähgarn `allnadel-40`)

| Größe | Formel | Einheit | Certainty |
|---|---|---|---|
| Nahtlänge | `seamLength = Σ 2·(netW + netH) · count` über alle `cut`-Teile (inkl. Nahtzugaben) | mm | — |
| Garn | `garn = seamLength · 3,4` (`basis.garn {naht, faktor}`) | mm → Anzeige „X,XX m“ | estimated, `sources: []` |

**Bewertung:** Faktor 3,4 (3 Fäden + 40 % Reserve) ist eine plausible Näherung (`NOT VERIFIED`); Nahtlänge = Umfang der **Netto**-Rechtecke ignoriert Rundungen (Überschätzung bei runden Teilen ✓ konservativ) und Kurvennähte; Einheit korrekt. M-52 bestätigt (Umfang, nicht Naht).

### 2.5 Rundung und Aufrundung — Zusammenfassung

| Stelle | Verhalten | Richtung | OK |
|---|---|---|---|
| `mm()` | `Math.round` | neutral | ✓ für ganzzahlige Eingaben |
| `amount` | 4 Dezimalstellen m² | neutral | ✓ |
| `rawMeters` | ceil auf cm | ↑ sicher | ✓ |
| `meters` | ceil auf cm nach +22 % | ↑ sicher | ✓ |
| Elastik/Gurtband | `Math.round` | neutral | ✓ |
| `fabricUtilizationPct` | `min(100, round)` | — | ✓ |

---

## 3. Materialmatrix (Anforderung 1, 7, 9 — M-23, M-24, M-25, M-26)

Messwerte: Buch 400×400×40, NZ 10, Stoffbreite 1400, jeweils **ein** Modul isoliert (Harness `probe-materials.ts` + `probe-merge.ts`). Alle `panel-aussen` = 860×420 fabric, `panel-futter` = 860×420 lining, `meters` 0,52 m.

| Modul | Materialzeilen (kind/spec = amount [certainty] · basisKey · sources) | Findings | Audit-Urteil |
|---|---|---|---|
| M01 Fach | fabric `panel-aussen`, `panel-futter`, `fach`; interfacing `fach-einlage` (crosswise) | V-G-10/07 | ✓ |
| M03 RV-Band | zipper `rv-endlos-4mm` = 180 [exact] `basis.rv` [rv-band] + `hint buy.rv` | V-G-10 | ✓ Hint „Endlos-RV ab 30 cm“ — auch bei `trennbar` (**M-25 bestätigt**) |
| M04 Elastik | elastic `gummiband-12mm` = 196 [exact] `{loops:6, loop:26, reserve:20}` [elastik-band] | V-G-10 | ✓ Menge, ✗ Text (N-03) |
| M05 Gurtband | webbing `gurtband-20mm` = 90 [exact] `{anzahl:1, umfang:70, nz:10}` [gurtband] | V-G-07 info | ✓ Rechenbar; kein Überlappungsterm (N-02) |
| M07 Klett | velcro `klett-25mm` = 4 [exact] `basis.klett {anzahl:1}` sources **[]** `totalLengthMm 160` | — | ⚠ M-24 (sources), N-06 |
| M08 Knopf | button = 1 [exact] sources **[]** | — | ⚠ M-24 |
| M09 Ringe | webbing `bindeband-10mm` = 240 [exact] `{anzahl:2, laenge:120}` [ring-bindeband]; batting ✓ | V-G-07 | ✓ |
| M10 Lasche | snap `druckknopf-12mm` ×2 [exact] sources **[]**; interfacing | V-G-07 | ⚠ M-24 |
| M11 Haken | elastic `kordel-elastik-3mm` = 200 [exact] `{anzahl:5, je:40}` [ketten-schlaufen] | V-G-07 | ✓ |
| M13 Gummiband-Ring | snap `druckknopf-15mm` ×1 [exact] sources [] ; interfacing | V-G-10 | ⚠ M-24 |
| M14 Zubehörzug | elastic `elastic-standard` = 250 [**estimated**] `basis.laenge` [zubehoer-zug] | V-G-10 | ⚠ M-26b bestätigt: Text „Exakt aus der Konstruktion“ (N-02) |
| M17 RV-Tasche | zipper `rv-endlos-4mm` = 170 [exact] `basis.rv` [rv-band] hint `buy.rv`; vinyl `rv-schiene` | V-G-01 error (Breite) | ✓ |
| M19 Bindeband | webbing `bindeband-16mm` = 480 [exact] `{anzahl:2, laenge:240}` [bindeband] | V-G-07 | ✓ |
| M21 Lasche Klett | velcro `klett-25mm` = 2 [estimated] sources **[]** `totalLengthMm 50`; snap `druckknopf-12mm` ×2 [] | — | ⚠ M-24, N-06 |
| M22 Kordelstopfen | snap `druckknopf-12mm` ×1 [exact] sources **[]** | — | ⚠ M-24 |
| M23 Magnet | magnet ×1 [exact] sources **[]** | — | ⚠ M-24 |
| M24 Steckverschluss | buckle `steckverschluss-20mm-metall` ×1 [exact] []; webbing `gurtband-20mm` = 190 [exact] [steck-band, steck-gegenhalter] | V-G-07 | ⚠ M-24 (Stück) |
| M25 Dornschnalle | buckle ×1 [exact] sources **[]** | — | ⚠ M-24 |
| Form rect-zip | zipper `rv-spiral-5mm` = 244 [exact] `basis.formZip {oeffnung:220, blende:12}` [panel-aussen] hint `hint.formZip` | — | ✓ |

**Gruppierung/Merge (Anforderung 7):**

| Kombination | Ergebnis | Regel verletzt? |
|---|---|---|
| M04 ×2 (196 + 170) | 366 [exact] `basis.summe {teile:2, summe:366}` | ✓ (beide exact) |
| M05 ×2 | 180 [exact] `basis.summe` | ✓ |
| M03 + M17 (je 170) | 340 [exact] `basis.summe {teile:2}` sources `[rv-band]` (nur 1 Eintrag) | ✓ Certainty; ⚠ N-06 |
| M07 (exact) + M21 (estimated), beide `klett-25mm` | 6 stk [**estimated**] `basis.klett {anzahl:2}` totalLength 210 | ✓ I11-Min (M-23 gelöst); Text/Basis unvollständig (N-06) |
| M05 + M24, beide `gurtband-20mm` | 370 [exact] `basis.summe` [gurtband, steck-band, steck-gegenhalter] | ✓ |
| M10 + M22 (beide `druckknopf-12mm`) + M13 | 3 [exact] `basis.druckknopfMany {anzahl:3}`; 15 mm getrennt | ✓ |
| M09 + M19 (10 mm vs 16 mm) | getrennte Zeilen | ✓ (Spec enthält Breite) |
| M04 + M11 + M14 | drei Elastik-Specs getrennt (`gummiband-12mm`, `kordel-elastik-3mm`, `elastic-standard`) | ✓ |

**Einkaufsmenge ≥ Bedarf:** Für Flächenmaterialien gilt `meters ≥ raw ≥ usedHeight/1000 ≥ Fläche/Breite` (gültige Pläne, 100 %). Für Längenmaterialien ist „Bedarf“ = Formelwert (kein Packungsmodell) → identisch. **Kein Fall, in dem Gruppierung „exakt“ macht, obwohl ein Partner „estimated“ ist** (M-23 gelöst). Kopierte Einkaufsliste: `buildPlainList` enthält keine „ca.“-Kennzeichnung (M-09 bestätigt, unverändert).

---

## 4. Nesting-Engine: Struktur und Korrektheit (Anforderung 3, 8)

### 4.1 Architektur (gelesen)

- `computeFabricBounds(W)`: `usable = floor(W·0,98)`, symmetrische Webkanten, `xMin/xMax`.
- `expandPieces`: Teile × `count` → Exemplare mit `instanceKey = p{idx}:{id}#{copy}`; `validatePieceInput` (Breite/Höhe > 0, Kontur ≥ 3 Punkte, einfache Polygonprüfung → `NestingGeometryError`).
- `allowedRotationsForPiece`: `[0,90]` nur bei `grain:'none'` und nicht `directionalFabric` und ohne `foldEdge ≠ none`; sonst `[0]`. Produkt (`packFabric`) setzt nie `allowRotation90`/`allowedRotations`/`directionalFabric`.
- Varianten je Rotation; Turnier: `runShelfBaseline` (BFD-Regal), `runMaxRects` (BSSF/CP/BL × width/height/area/perimeter-desc), `runContourBottomLeftFill` (echte Kontur-PLatzierung mit `verifyCandidateFast`), `legacyShelfPack`. Bewertung `scoreCandidate` (Höhe, Breitenausnutzung, Kontakt), `maxEvaluations` (Default 240, >45 Teile reduziert), Determinismus über feste Sortierung + `localeCompare(instanceKey)`.
- Kollisionsprüfung: BBox-Vorfilter → `minContourDistanceMm` (rounded-rect exakt via Kernform; polygon via `polygonsSignedDistance`: Kreuzung → −1, Punkt-strikt-innen → −1, sonst min Punkts-Zu-Kante) ≥ `gap`.
- `measureMinPairwiseGap`: BBox-Vorfilter `hypot(dxBox,dyBox) ≥ minDist → continue`, sonst exakte Distanz. **Bei `gap=0` bricht der Vorfilter nach dem ersten berührenden Paar ab** (`minDist=0` ⇒ alle weiteren Paare übersprungen) → `verifiedMinGapMm=0`. Unkritisch, da die Kollisionsprüfung im Solver (nicht dieser Messwert) die Gültigkeit sichert; dokumentiert als Schwäche der Plausibilisierung.
- `compactPlacementsUpLeft` (Binärsuche + Finalprüfung `verifyCandidateFast`), `overflowPolicy 'reject'|'isolate-row'` (Default `isolate-row`): übergroße Teile erhalten eine eigene Zeile, `valid=false`, `oversizedPieceIds`, `fitsInUsableWidth=false`.
- `verifyNestingInvariants(plan, inputs)`: Abgleich `pieces.length = Σcount`, Abstände ≥ gap, Breite, y ≥ 0, Rotation.

### 4.2 Messergebnisse (unabhängiges Orakel, Probe `probe-nesting.ts`, 95 s)

| Familie | Läufe | Teile gesamt | ungültige Pläne | **Orakel-Verst.** | min Gap | max evaluations | Strategien |
|---|---|---|---|---|---|---|---|
| F1 Rechtecke + Radien (W 400–1500, gap 0/2/5/10/20, 2–20 Teile, count 1–2) | 1000 | 16 001 | 0 | **0** | 0,000 (= gap 0, Berührung erlaubt) | 21 180 | maxrects-bssf 368, -cp 143, -bl 329, shelf 75, contour 85 |
| F2 Abgerundete Rechtecke, Radius bis min/2 | 1000 | 7 442 | 0 | **0** | 2,000 (= gap) | 4 888 | bssf 397, bl 107, shelf 266, cp 89, contour 141 |
| F3 Polygone konkav/konvex (Dreieck, L, Plus, Kreis-32, D-Form) + Rechtecke, gap 0/2/5/10 | 1000 | 6 434 | 0 | **0** | 0,000 | 25 003 | contour 259, bl 117, cp 100, bssf 402, shelf 122 |
| F4 Rotation/Fadenlauf (none/lengthwise/crosswise/bias × directional) | 1000 | 8 315 | 0 | **0** | 10,000 | 3 163 | — |
| F5 Grenzfälle Breite (exakt Nutzbreite, +1, > volle Breite, 400–1100; reject/isolate-row) | 1000 | 2 000 | 500 (erwartet) | **0** | 2,000 | 51 | — |
| F6 Determinismus (50–90 Teile, `maxEvaluations=500`) | 500 Doppel | 23 482 | 0 | **0** Abweichungen | — | — | — |
| F7 Vollständigkeit/Kopien (count 1–6, gleiche IDs) | 1000 | 15 978 | 0 | **0** | 5,000 | 14 974 | — |
| F8 Viele Teile 60–120 auf 1400 | 200 | 17 681 | 0 | **0** | 10,000 | 25 002 | bssf 74, bl 126 |
| F9 Float-Konturen (API-Robustheit) | 300 | — | — | 905 gerundete Teile, 160 Paare der **Eingabekontur** überlappen bei als gültig deklariertem Plan | — | — | → N-04 |
| F10 Monotonie (Messung, keine Invariante) | 400 | — | — | 0 Fälle in diesem Seed; explizites M-51-Gegenbeispiel: 476 mm → 458 mm | — | — | Heuristik ✓ |

**Schlussfolgerung:** Die Engine liefert für gültige Eingaben **immer** einen korrekt bewerteten Plan; ungültige Pläne sind konsistent markiert (`valid=false`, `oversizedPieceIds`, `fitsInUsableWidth=false`). Die in früheren Probe-Läufen gemeldeten „Verstöße“ waren Orakel-Artefakte (§1.2).

### 4.3 Konturabstandsmessung im Detail (Anforderung 4)

| Konturtyp | Produktionsprüfung | Unabhängige Prüfung | Ergebnis |
|---|---|---|---|
| Rechteck | Kernform (r=0) | exakt | ✓ |
| Abgerundetes Rechteck ( beliebig r, auch r=min/2 = Stadium) | Kernrechteck ± r | Minkowski exakt | ✓ (F2) |
| Kreis (Form `round`/`cosmetic`, `shape:'circle'`) | **kein** `contour` übergeben → rounded-rect mit `radius = rCut = w/2` → Stadium = Kreis | exakt | ✓ (frühere Aussage „Kreis als BBox genestet“ ist **falsch**; korrigiert) |
| Dreieck, L, Plus (konkav), D-Form, Flap-round | `polygonsSignedDistance` | Kreuzung + Punkt-innen + Punkts-Zu-Kante | ✓ (F3) |
| Unterschiedlich große Konturen (40…600 mm gemischt) | — | — | ✓ (F1, F3) |
| Alle zulässigen Rotationen (0/90) | — | Weltkontur unabhängig rekonstruiert | ✓ identisch zu `worldPolygon` für ganzzahlige Konturen (debug10) |

`measureMinPairwiseGap` nutzt Bounding-Boxen **nur als Vorfilter** (≥ minDist ⇒ überspringen); bei Unterschreitung wird die exakte Distanz berechnet. Bei `gap=0` ist der Vorfilter trivial (siehe 4.1) — die Solver-Kollisionsprüfung bleibt davon unberührt.

### 4.4 Heuristik-Qualität (nur Messung, keine Invariante)

- Strategiewahl variiert (bssf dominiert bei Rechtecken, contour-blf bei Polygonen).
- `maxEvaluations` 240 wird bei großen Mengen erreicht (F8: 25 002 → Kappung); Reduktion >45 Teile greift.
- Monotonie (+1 Teil ⇒ nicht weniger Höhe) gilt **nicht** (M-51 bestätigt, 476 → 458 mm). Als Heuristik-Eigenschaft **akzeptabel**; Doku T-M-12 behauptet sie als Property → Doku-Drift (M-56).

---

## 5. Textilphysik / Zuschnittbedingungen (Anforderung 5)

| Bedingung | Umsetzung | Bewertung |
|---|---|---|
| Stoffbreite / Webkanten / Nutzbreite | 2 % Abzug, symmetrisch, `xMin/xMax` hart geprüft (`verifyCandidateFast`, `verifyNestingInvariants`) | ✓ |
| Stoffbruch (`foldEdge`) | Teile mit `foldEdge ≠ none` werden nicht rotiert, Bruchkante auf `xMin` gelegt (SVG/PDF kennzeichnen Falz) | ✓ |
| Fadenlauf / Strichrichtung | `grain ≠ none` ⇒ Rotation `[0]`; `directionalFabric` ⇒ `[0]` | ✓ für nicht gedrehte Module; **✗ bei Modul-Rotation 90°** (N-05: `grain` nicht getauscht) |
| Richtungsgebundene Muster | kein Modell (`directionalFabric` Option existiert, wird von UI nicht gesetzt) | nicht implementiert, nicht dokumentiert |
| NZ | in `cutPoly`/`cutRect` enthalten (Teile = Zuschnittmaße), Netto als `netRect` für Nahtlänge | ✓ |
| Sicherheitsabstände | `pieceGapMm` 2–50 (Default 10), 22 % Verschnitt, Webkante 2 % | ✓ (`NOT VERIFIED` ob 22 % für Muster ausreicht) |
| Teil muss real in die Bahn passen | `isolate-row`: eigene Zeile, `valid=false` | Plan ✓; **Materialanzeige/Export ✗** (N-01) |
| Keine irreführende Kaufmenge bei nicht platzierbarem Teil | `buildMaterials` übernimmt `plan.meters` ungeprüft | **✗ verletzt** (N-01) |
| Vlieseline 900 mm | `PRACTICE.interfacingWidthMm=900`, Plan-Nutzbreite 882; V-G-20 vergleicht `pc.w > 900` | ⚠ M-53 latent bestätigt (883–900 mm ohne Finding) |
| Rotation von `grainSensitive` (M06 Nadelcase) | V-G-11 `error` | ✓ |

**Physikalische Plausibilität (`NOT VERIFIED`):** Webkantenabzug 2 %, Verschnitt 22 %, Garnfaktor 3,4, Elastik-Schlaufenlänge `gegenstand + 2·dicke − zug`, Gurtband `umfang + 2·nz` sind Modellannahmen ohne Messung.

---

## 6. Single Source of Truth (Anforderung 6)

| Konsument | Quelle | Geprüft |
|---|---|---|
| `MaterialsView` / `FabricPlanDiagram` | `buildFabricPlanVisualModel(c.fabricPlans[kind])` | ✓ |
| Druck-HTML (`buildPrintHtml`) | dito | ✓ |
| Fabric-Plan-SVG (`renderFabricPlanSvgMarkup`) | dito, `data-x/y/w/h/rot` aus `plan.pieces` | ✓ numerisch: 4 Pläne, 33 Teile, **0 Abweichungen** |
| PDF (`pdf.ts`) | `buildFabricPlanVisualModel` + `projected.pieces[i] ↔ plan.pieces[i]` | ✓ |
| Schnittmuster-SVG (`toSvg`) | direkt `plan.pieces` (`rect`, `worldPolygon`, `radius`, `rotationDeg`) | ✓ Koordinaten identisch; `fitsWidth` wird **nicht** gekennzeichnet (M-02 Teilbefund) |
| `evaluation.ts` | `fabricPlan.usedHeightMm`, `pieces[].rect` | ✓ (aber `valid` fließt nicht in Score/Verdict ein) |

Zwei getrennte SVG-Gruppen (Schnittmuster vs. Zuschnittplan) verwenden dieselben `plan.pieces`-Koordinaten; es gibt keine zweite Layoutlogik. `evaluation.ts` erhält `valid` nicht → `fabricUtilizationPct` wird auch für ungültige Pläne berechnet (unschädlich, da Score nicht von `valid` abhängt — aber N-01).

---

## 7. Testabdeckung (Anforderung 8, T1–T12)

| Historische Lücke | Status (Tests gelesen) | Audit-Urteil |
|---|---|---|
| T1 echte T-M-11-Prüfung | `construction.test.ts:342` vergleicht `material.amount` (m²) mit `minMeters` (m) × 0,95 → **M-05/MC-02 unverändert** | ✗ weiterhin offen |
| T2 Stoffbreite 1400→900 | kein Test gefunden, der `meters`-Änderung bei konstanter Fläche prüft | ✗ offen |
| T3 Flächenkonsistenz (`amount·1e6 = pieceAreaMm2`) | nur `materials-units` `flaeche ≡ amount×100` | ✗ offen (M-50) |
| T4 `sources ≥ 1` | `construction.test.ts:102` abgeschwächt (`sources.length > 0 \|\| basisKey`) | ✗ offen (M-24) |
| T5 Monotonie/Doku | nicht als Test (gut: Heuristik) | ✓ korrekt **nicht** getestet; Doku T-M-12 falsch |
| T6 Certainty-Min Extra-Pfad | kein Test für Merge estimated+exact | ✗ offen (Verhalten korrekt, ungetestet) |
| T7 Basis-Nachrechenbarkeit | kein Test Text ↔ amount | ✗ offen (N-03 würde auffallen) |
| T8 „ca.“ in display/Export | kein Test | ✗ offen (M-09) |
| T9 V-G-12-Schweregrad | kein Test | ✗ offen (N-01) |
| T10 Determinismus `maxEvaluations`/>45 | Property-Test 100 Fälle (nicht 1000) | ◐ teilweise |
| T11 `legacyShelfPack`-Benchmark | kein Test | ✗ offen |
| T12 V-G-12 ID-Kollision (M-06) | kein Test | ✗ offen |
| Property-Test-Niveau | `nesting-property.test.ts` 100 Fälle | ◐ < 1000 gefordert |

Der Audit-Harness liefert ≥ 1000 Fälle je Familie und kann als Vorlage für Regressionstests dienen (Anhang A).

---

## 8. Historische Befunde — Neu bewertung (Anforderung 9)

| ID | Titel (kurz) | Status | Messwert / Begründung |
|---|---|---|---|
| M-02 / MC-01 | Überbreites Teil: unmögliche Kaufmenge, Export nicht blockiert | **UNVERÄNDERT BESTÄTIGT** | `book 300×250 spine 0` auf 400 mm: `panel-aussen 620×270`, `valid=false`, `meters=0,33` (< 0,4185 = Fläche/Breite), V-G-12 `warn/dismissible`, `errorCount 0`, verdict `caution`, exportierbar; Material „0,33 m Meterware“; 207/1000 Zufallsprojekte betroffen |
| M-05 / MC-02 | P-06 vergleicht m² mit m | **UNVERÄNDERT BESTÄTIGT** | `construction.test.ts:342–351` (Code gelesen) |
| M-06 / MC-15+P1-5 | Schnittteil-IDs nicht instanz-namespaced | **BESTÄTIGT, latent** | `fach` zweimal bei 2× M01; Produktteile < 392 mm |
| M-09 / MC-03 | Kopierte Liste ohne „ca.“ | **BESTÄTIGT** | `display` „196 mm“/„18,90 m“, `buildPlainList` ohne Kennzeichnung |
| M-15 / MC-04 | Elastik-Basis nicht nachrechenbar | **BESTÄTIGT** (Text) | Menge 196 = 6·26+2·10+2·10 ✓ Code; Text „6 × 26 + 20“ = 176 → Δ 20 (N-03) |
| M-16 / MC-05 | Gurtband bei `anzahl>1` | **TEILWEISE GELÖST** | Merge/`count=anzahl` → 180 bei 2×, Text ✓; **Überlappungsterm fehlt weiterhin** (N-02) |
| M-23 / MC-07+09 | Merge behält „exakt“ | **GELÖST** | M07+M21 → `estimated`; `basis.summe` |
| M-24 / MC-10+F-03 | `sources: []` | **UNVERÄNDERT BESTÄTIGT** | Garn, Knöpfe, Druckknöpfe, Magnete, Schnallen, Steckverschlüsse |
| M-25 / MC-08 | FR-64 Einkaufshinweise fehlen; RV-Hinweis falsch für trennbar | **UNVERÄNDERT BESTÄTIGT** | Nur `buy.rv`/`hint.formZip`; Elastik/Garn ohne Hint; `rv-trennbar-4mm` zeigt „Endlos-RV wird ab 30 cm verkauft“ |
| M-26 / UX-15 | Einlagen-Verschnitt ohne Hinweis; M14-Widerspruch | **BESTÄTIGT** | `interfacing` meters 0,07 ohne Resthinweis; M14 `estimated` + „Exakt aus der Konstruktion“ (N-02) |
| M-50 / MC-11 | Fläche = BBox | **BESTÄTIGT** | 1473/1000 Projekte mit Δ; max 0,051 m²; `round D=100` 0,1023 vs 0,0961 (≈ 6 %) |
| M-51 / MC-13 | Nicht-Monotonie | **BESTÄTIGT (Heuristik, akzeptabel)** | 476 → 458 mm (`maxrects-bssf:width-desc` vs `height-desc`) |
| M-52 / MC-14 | Garn-Nahtlänge = Umfang | **BESTÄTIGT** | `seamLength = Σ 2(w+h)·count` |
| M-53 / MC-16 | V-G-20 gegen 900 statt 882 | **BESTÄTIGT, latent** | `pc.w > PRACTICE.interfacingWidthMm` vs. `computeFabricBounds(900).usable = 882` |
| M-54 / MC-17 | `mat.tab.*` tote Schlüssel | **BESTÄTIGT** | Schlüssel nicht referenziert |
| M-55 / MC-18 | `rawMeters` ceil statt round2 | **BESTÄTIGT (Doku-Drift)** | Code ceil-cm (sicher), Doku `round2` |
| M-56 | Doku-Drift | **BESTÄTIGT** | §3.1 Elastik (`+2·10` vs Code `+2·nz+2·10`), §3.2 Gurtband, §4.3 `round2`, T-M-12 Monotonie, §4.4 10 % vs. Code 22 % |

**Korrektur zum Voraudit:** MC-11 „Kreis als Bounding-Box“ ist **nicht** zutreffend — Kreise werden als rounded-rect `r = w/2` exakt genestet (§4.3).

---

## 9. Neue Befunde (Detail)

### N-01 — Ungültiger Plan → Kaufmenge + Export erlaubt (P1, = M-02) — Issue #53

- **Reproduktion:** `blankProject`, `book 300×250×0`, `hasLining`, NZ 10, Stoffbreite 400 → siehe §8. Randomisiert: 207/1000.
- **Code:** `buildMaterials` (construction.ts) übernimmt `plan.meters` ohne `valid`-Prüfung; V-G-12 `severity:'warn', dismissible:true`; `canExport` hängt nur an `errorCount`; `evaluation.ts` kennt `valid` nicht.
- **Auswirkung:** Nutzer kauft 0,33 m für ein 620-mm-Teil auf 400-mm-Bahn — Teil **nicht herstellbar**; SVG/PDF/Druck markieren rot, aber nichts blockiert.
- **Fix-Richtung (nicht umgesetzt):** `valid=false` ⇒ Materialzeile „nicht platzierbar auf {W} mm“ statt Meter; V-G-12 `error` bei `w > W` (volle Breite), `warn` nur bei `usable < w ≤ W`; Export-Gate an `fabricPlan.valid`.

### N-02 — „exact“ bei Modellannahnen; Text „Exakt“ bei „estimated“ (P2) — Issue #54

- M05 Gurtband: `umfang + 2·nz`, kein Überlappungs-/Vernähtermus → `exact`. Doku §3.2 verspricht Überlappung.
- M07 Klett: `2·anzahl` Stücke ohne Reserveteil; `totalLength = anzahl·(laenge+2·überlappung)` → `exact`.
- M14: `certainty:'estimated'` + `basis.laenge` „**Exakt** aus der Konstruktion: 246 mm“ → Widerspruch in derselben Zeile.
- **Auswirkung:** Vertragsbruch der Doku §2.3 („exakt nur wenn exakt“), Anforderung 7.

### N-03 — Elastik-Text ohne Nahtzugaben (P2, M-15 unverändert) — Issue #55

- `basisValues {loops:6, loop:26, reserve:20}` → „6 Schlaufen × 26 mm + 20 mm Reserve“ = 176 ≠ 196. Fehlend: `2·nz = 20` (Code `+ 2*nz`).
- **Fix-Richtung:** `basisValues.nz` aufnehmen und Text „+ 2 × {nz} mm Nahtzugabe + {reserve} mm Reserve“ (analog Gurtband).

### N-04 — Float-Konturen werden gerundet geprüft (P3, API) — Issue #56

- `nestPieces` akzeptiert `contour` mit Float-Punkten; `translatePolygon` rundet je Punkt (`mm()`); Kollisionsprüfung und `worldPolygon` nutzen die gerundete Kontur → Eingabe ≠ Geometrie (≤ 0,5 mm/Punkt). F9: 905 Teile, 160 überlappende Paare der Originalkontur bei „gültigem“ Plan.
- Produktpfad: `packFabric` rundet vorher → **nicht erreichbar über UI**. API-Vertrag sollte Float-Punkte ablehnen oder nicht runden.

### N-05 — Modul-Rotation tauscht `grain` nicht (P3, Textil) — Issue #57

- `construction.ts:1373–1400`: Rotation 90°/270° mappt `w/h`, `netW/netH`, `netX/netY`, `foldEdge` — nicht `grain`. Beispiel `M01@90`: `fach 130×180 grain=lengthwise` (wie ungedreht), `fach-einlage grain=crosswise`. Plan sperrt auf 0° und zeichnet Fadenlauf entlang Stofflänge.
- Fachlich: Das physisch gedrehte Teil hat den Fadenlauf quer zur ursprünglichen Deklaration. Für Fach/Laschen i. d. R. unkritisch (`NOT VERIFIED`); für `grainSensitive`-Module greift V-G-11. Konsistenzproblem zwischen Deklaration, Zuschnittplan-Pfeil und Realität.

### N-06 — Merge verliert Quellen/Basis (P3) — Issue #58

- M03+M17 → `sources:[rv-band]` (ein Eintrag für zwei Module); M07+M21 → `basis.klett {anzahl:2}` bei 6 Stk/210 mm. Einkaufsliste bleibt korrekt in der Menge, verliert aber Nachvollziehbarkeit (T-M-08).

### Schwächen ohne eigenen Befund

- `measureMinPairwiseGap` BBox-Vorfilter bei `gap=0` (siehe 4.1) — `verifiedMinGapMm` dann nicht aussagekräftig; Gültigkeit hängt an Solver-Prüfung (die korrekt ist).
- `lengthPiece` mit `h=0` wird nicht genestet (Längenmaterial) ✓ korrekt; `extraGroups` Merge nur `estimated∨exact`.

---

## 10. Offene Risiken

1. **N-01** ist der einzige Befund mit direktem finanziellen/physischen Schaden (falsche Stoffmenge bei unmöglichem Zuschnitt). Häufigkeit in Zufallsprojekten 20 % (kleine Stoffbreiten überproportional).
2. „Exact“-Kennzeichnung (N-02) untergräbt das zentrale Ehrlichkeitsversprechen der Doku §1.
3. Testlücken T1–T12 unverändert; Property-Tests auf 100 statt 1000 Fälle.
4. Physikalische Konstanten (22 %, 2 %, Faktor 3,4, Schlaufenformeln) sind `NOT VERIFIED`.
5. Kein Modell für Musterrapport/richtunggebundene Stoffe (`directionalFabric` existiert, UI setzt ihn nie).

---

## Anhang A — Reproduktion

```bash
cd /home/user/audit04-harness
node --experimental-strip-types --no-warnings --loader ./register-loader.mjs probe-materials.ts   # Materialmatrix (27 Module)
node --experimental-strip-types --no-warnings --loader ./register-loader.mjs probe-merge.ts       # Merge/Certainty-Min
node --experimental-strip-types --no-warnings --loader ./register-loader.mjs probe-nesting.ts     # F1–F11 (95 s)
node --experimental-strip-types --no-warnings --loader ./register-loader.mjs probe-pipeline.ts    # 1000 Zufallsprojekte (T-M-11, N-01)
node --experimental-strip-types --no-warnings --loader ./register-loader.mjs probe-ssot.ts        # SSOT SVG/VisualModel
node --experimental-strip-types --no-warnings --loader ./register-loader.mjs probe-rotation-ssot.ts # N-05
node --experimental-strip-types --no-warnings --loader ./register-loader.mjs probe-i18n.ts         # Text ↔ Menge
```

Seeds: F1 1001, F2 2002, F3 3003, F4 4004, F5 5005, F6 6006, F7 7007, F8 8008, F9 9009, F10 1010, Pipeline 424242. Harness-Dateien sind nicht Teil des Repos (Audit-Artefakt; kann auf Wunsch als `tools/audit/` beigefügt werden — nicht in diesem PR, da ausschließlich Auditdokumente).

## Anhang B — Glossar

- **NZ** Nahtzugabe · **BBox** Bounding-Box · **BLF** Bottom-Left-Fill · **BSSF** Best-Short-Side-Fit · **CP** Contact-Point · **NZ-Reserve** Einzug Reserve
- **„exact“/„estimated“** `certainty`-Vertrag aus `material-calculation.md` §2.2.1/§2.3
