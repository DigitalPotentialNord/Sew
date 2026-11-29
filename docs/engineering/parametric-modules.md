# Funktional-parametrische Modul-Architektur (M01–M21)

**Praxis-Version:** `PRACTICE.version = 1.3.0`
**Single Source of Truth:** `app/src/core/parametric.ts`

---

## 1. Grundprinzip

Nähbare Textil-Organizer-Module sind keine beliebig skalierbaren 2D-Rechtecke. Jedes Modul erfüllt eine konkrete funktionale, ergonomische und nähtechnische Aufgabe, aus der sich seine zulässigen Parameter, Grenzen, Kapazitäten, Zuschnittmaße, Materiallisten und Nähschritte deterministisch ableiten.

Alle 21 Module (`M01`–`M21`) nutzen `app/src/core/parametric.ts` als gemeinsame **Single Source of Truth** für:

1. **Parameter-Rollen (`PARAM_RULES`):** Jeder editierbare Parameter trägt eine explizite Rolle (`free`, `bounded`, `fixed`, `dependent`, `capacity`, `material`, `stepped`) samt konstruktiver Begründung (`reasonKey`).
2. **Funktionale Auswertung (`evaluateModuleParametrics`):** Berechnet aus Parametern und `LayoutContext` einheitlich Außenmaß, Nutzinnenmaß, Befestigungszonen, Funktionsgrenzen, reale Kapazität (`current / maxAtCurrentSize / absoluteMax`), Materialaufbau (`layerCount`, `effectiveBulkMm`, Beschläge), Layout-Kompatibilität (`hasHardHardware`, `accessClearanceTopMm`, `detachable`) sowie Kurz-Zusammenfassung und Alternativempfehlung.
3. **Gekoppelte Parameter-Auflösung (`resolveParametricChange`):** Ändert der Nutzer einen Kapazitäts- oder Typ-Parameter (z. B. `M09.ringe`, `M10.paare`, `M04.loops`, `M02.sections`, `M11.haken`, `M19.bindeArt`, `M20.griffArt`), werden abhängige Maße atomar innerhalb der konstruktiven Obergrenze und der verfügbaren Breite nachgeführt. Wird ein Limit erreicht, meldet die App die konkrete Grenze (`param.limit.functionalMax` / `param.limit.panelSpace`) statt still zu degradieren.

---

## 2. Ableitung aus realen Referenz-Organizern

Die Überarbeitung von `M01`–`M16` und die 5 neuen Module `M17`–`M21` wurden direkt aus realen Textil-Organizern abgeleitet:

| Referenz-Typ | Konstruktive Merkmale | Abbildung im System |
| --- | --- | --- |
| **Stricknadel-Buch** | Tragegriff oben, Druckknopflasche, Bindebänder, klares Vinyl-RV-Fach mit Stoffblenden, 2–3 gestaffelte Stufenfächer, Nadelkanäle mit Vinyl-Größenetiketten | `M06` (+ `buendel`, `etikett`), `M17`, `M18`, `M19`, `M20` |
| **Schmuck-Rollen (Denim / Canvas)** | Bindeband-Verschluss, eingesetzte & aufgesetzte RV-Fächer, Ketten-Schlaufen + Auffangtasche, Ringband mit Druckknöpfen oder Bindebändern, Ohrringstreifen mit Druckknöpfen, Schutz-/Trennblatt | `M03` (+ `bauart`, `inhaltTiefe`), `M09` (+ `ringGroesse`, `befestigung`), `M10` (+ `ohrringTyp`, `befestigung`), `M11` (+ `halterArt`), `M19`, `M21` |
| **Aquarell- & Pinselrolle** | Umschlag-Schutzklappe mit Druckknopf, schräg geteilte Pinselfächer, Flaschen-/Tubenschlaufen, 3D-Tiefe für Farbkasten | `M01` (+ `inhaltTiefe`), `M05`, `M08`, `M12` (`V-M12-04`), `M13` |
| **Kabel- & Technik-Case** | Vollbreites Sicht-/Netz-RV-Fach, breite verriegelte Elastik-Kabelschlaufen, kompakte Aufhängeschlaufe | `M04` (`bandbreite` bis 35 mm, `V-M04-06`), `M17`, `M20` (`griffArt: 'aufhaenger'`) |
| **Bi-Fold-Etui** | Mittelfalz, zweigeteilte Tasche, Eck-Druckknöpfe, Kollisionsschutz bei gegenüberliegenden Beschlägen | `M02`, `M07`/`M08`/`M19`, `V-G-25` + `M21` |

---

## 3. Vollständige Modulmatrix (`M01`–`M21`)

| ID | Modul | Funktionsklasse | Zentrale Konstruktions- & Kapazitätslogik | Neue / erweiterte Regeln |
| --- | --- | --- | --- | --- |
| `M01` | Stofftasche | `pocket` | 3D-Inhaltstiefe (`inhaltTiefe` 0–25 mm) fließt in Zuschnittbreite und Faltvolumen ein | — |
| `M02` | Geteilte Tasche | `pocket-subdivided` | Nutzbreite pro Fach ≥ 15 mm; gekoppelte Breite bei Änderung von `sections` | `V-M02-01..03` |
| `M03` | Reißverschlussfach | `zip-pocket` | `bauart` (`eingesetzt` / `aufgesetzt` mit Blende), `inhaltTiefe`; nutzbare Öffnung = `breite − 2×Endblende − Schieber` ≥ 50 mm | `V-M03-05` |
| `M04` | Elastik-Reihe | `elastic-loop` | Trägerhöhe = `max(26, bandbreite + 14)`; Bandbreite bis 35 mm; Dehnung ≤ 38 % gegen Panel-Verzug | `V-M04-06` |
| `M05` | Gurtband-Schlaufe | `webbing-loop` | Trägerhöhe = `max(46, round(umfang × 0,4))`; Box-X-Anker je Schlaufe | `V-M05-01..03` |
| `M06` | Nadelkanal | `channel` | `buendel` (`paar` / `nadelspiel` / `einzel`) bestimmt Kanalbreite; optional `etikett` erzeugt Vinyl-Streifen | `V-M06-01..03` |
| `M07` | Klettlasche | `closure` | Reichweite ≥ `spineWidth + 2×Überlappung`; Haftfläche in cm² | `V-M07-01..04` |
| `M08` | Knopfverschluss | `closure` | Default-`laschenBreite` 26 mm (fehlerfrei zu Ø 18 mm Knopf); max. Breite ≤ `min(60, round(2,6 × Ø))` | `V-M08-05` |
| `M09` | Ringband | `jewelry-ring-bar` | genormte Ringgröße (ISO 8653, DE/EU 44–70) bestimmt Innendurchmesser, Ringaußen-Ø (`d + 2×1,5`) und Bandquerschnitt (`√((d − 1,5)² − Dicke²)`, Dicke = Polsterung + 2×0,5); `ringe` 1–16 bestimmt die Länge (`2×Endzone + n×Ringaußen-Ø + (n−1)×2`); `polsterung` 0–12 mm; `befestigung` (`druckknopf` 2×16 mm / `bindeband` 2×14 mm Rand); Breite/Höhe sind **berechnet** | `V-M09-01`, `V-M09-02`, `V-M09-03`, `V-M09-04`, `V-M09-06` |
| `M10` | Ohrringstreifen | `jewelry-earring-strip` | `ohrringTyp` (`stecker` / `creolen` / `haenger`), `befestigung` (`druckknopf` / `aufgesteppt`); max. Höhe 56 mm (Stecker/Creolen) bzw. 68 mm (Hänger); max. Länge 220 mm | `V-M10-01`, `V-M10-04` |
| `M11` | Kettenhalter | `jewelry-chain-holder` | `halterArt` (`haken` / `schlaufen`), Randzonen 2×12 mm, Pitch ≥ 18 mm gegen Verwickeln | `V-M11-01` |
| `M12` | Pinsel-/Stifthalter | `tool-organizer` | Schräge Öffnung erfordert mind. 55 mm Höhe gegen Herauskippen | `V-M12-04` |
| `M13` | Schutzklappe | `flap` | Überdeckung ≥ 35 mm; wirkt als Schutzlage gegen `V-G-25` | `V-M13-01..02` |
| `M14` | Zugband-Beutel | `pouch` | Tunnelzug-Öffnung ~72 % der Breite, 3D-Volumenabschätzung | `V-M14-01..02` |
| `M15` | Maßbandfach | `tool-pocket` | Seitenverhältnis-Prüfung für runde Rollmaßbänder | `V-M15-03` |
| `M16` | Scherenfach | `tool-sheath` | Griffbreiten-Minimum ≥ 32 mm, Spitzenverstärkung | `V-M16-03` |
| **`M17`** | **Sicht-RV-Fach** | `window-zip-pocket` | Klarsicht-Vinyl oder Netzstoff (`vinyl`) + doppelte Stoffblenden (oben/unten) + RV; mind. 24 mm klares Sichtfenster; Teflonfuß, 3,2–3,6 mm Stichlänge, kein Bügeln | `V-M17-01..05` |
| **`M18`** | **Gestaffeltes Stufenfach** | `tiered-pocket` | 2–4 kaskadierende Einsteckfächer mit gemeinsamer Bodennaht; abgeleitete Gesamthöhe `vorderHoehe + (stufen − 1) × stufenVersatz` | `V-M18-01..03` |
| **`M19`** | **Bindeband-Verschluss** | `closure` | `knoten` (Doppelband) oder `wickeln` (langes Wickelband); vollwertiger Verschluss in `V-G-10`, `V-G-19` & Qualitäts-Checkliste | `V-M19-01..03` |
| **`M20`** | **Tragegriff / Aufhänger** | `handle` | `tragegriff` (ergonomischer Handbogen ≥ 150 mm, Band ≥ 18 mm) oder `aufhaenger` (80–140 mm); Zuschnitt inkl. 2×20 mm Box-X-Anker | `V-M20-01..04` |
| **`M21`** | **Herausnehmbarer Einsatz** | `detachable-insert` | Beidseitig nutzbares Trennblatt (`druckknopf` / `klett`), Kernsteifigkeit (`leicht` H250 / `mittel` S320 / `fest` Decovil), Umlaufspiel ≥ 6 mm; neutralisiert `V-G-25` | `V-M21-01..05` |

---

## 4. Globale Wechselwirkungsregeln

- **`V-G-25` (Gegenüberliegende harte Beschläge):** Spiegelt alle linken Module mit harten Beschlägen (`hasHardHardware`: RV, Druckknöpfe, Metallhaken, Knöpfe) über den Mittelfalz auf die rechte Seite. Bei einer Überlappung > 6 × 6 mm warnt das System und bietet als 1-Klick-Fix `{ kind: 'addModule', typeId: 'M21' }` (Trennblatt). Sobald ein `M21`-Trennblatt oder eine `M13`-Schutzklappe vorhanden ist, ist die Kollision entschärft.
- **`V-G-26` (Blockierter Eingriff):** Prüft bei frei 2D-positionierten Modulen, ob oberhalb eines von oben zugänglichen Moduls (`accessClearanceTopMm > 0`) mindestens der erforderliche Eingriffsraum frei bleibt, und bietet einen `moveModuleFree`-Fix.

---

## 5. Durchgängige Pipeline & Material-Präzision

- **Materialart `'vinyl'`:** Vollständig integriert in `MaterialKind`, `buildMaterials()` (Rollenbreite `PRACTICE.vinylWidthMm = 1350 mm`, Spec `vinyl-03mm`), `MaterialsView` und `PatternView`. Flächenberechnung nutzt 4 Nachkommastellen (`Math.max(0.0001, ...)`), sodass auch kleine Zuschnitte (z. B. Vinyl-Größenetikett-Streifen an `M06`) nie auf `0,000 m²` abgerundet und still aus der Stückliste entfernt werden.
- **UI & Export:** `Properties.tsx` zeigt live die Karte **„Funktionale Auslegung“** (`PlacedModule.parametric`) mit Status-Badge, Kapazität, Nutzmaß, Funktionsgrenzen, Materialauftrag und konkreter Alternative bei Grenzüberschreitung. Sowohl HTML-Druck (`export.ts`) als auch PDF (`pdf.ts`) enthalten die parametrische Modul-Auslegungsübersicht auf dem Deckblatt ohne Seitenzahl-Regression.
