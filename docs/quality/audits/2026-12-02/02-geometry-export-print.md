# Audit 06.2 — Geometrie, Export und realer Browserdruck

**Basis:** `d9c1fb549b5ebed6e7c430b0c1350cf6b9750444` · **Datum:** 2026-12-02
**Umfang:** Konstruktions-/Platzierungsgeometrie, Falten und Nahtfelder, Standalone-SVG, HTML-Druck, UI-PDF und Chromium-Druck-PDF.
**Grenze:** Kein physischer Druck, keine Nähprobe, keine reale Maßhaltigkeitsprüfung.

## 1. Kurzfazit

Die gemeinsame Konstruktion ist keine ausreichende Garantie für übereinstimmende Ausgaben. Footprint und Fertiggeometrie können kollidieren, Falt-/Umschlagsemantik widerspricht der Anleitung, die UI-SVG verwirft vorhandene Markierungen und die drei Exportwege paginieren unterschiedlich.

**Freigabe: NO-GO** für maßhaltige Fertigungs-/Druckausgaben.

## 2. Exportwege und Verantwortlichkeiten

| Weg | Aktueller Erzeuger | Beobachteter Vertrag |
|---|---|---|
| Interaktive Schnittmuster-SVG | `ui/PatternView.tsx` | Eigene, reduzierte SVG-Erzeugung aus Pieces; rohe IDs, nicht alle Markierungen |
| Standalone-SVG | `core/export.ts:toSvg` | Konstruktions-/Nestingdaten, Falz-/Bund-/Querlinien, Kalibrierquadrat |
| HTML/Browserdruck | `core/export.ts` + Popup/CSS | Deklarierte `.page`-Abschnitte; Chromium darf real weiter umbrechen |
| UI-PDF | `core/pdf.ts` + `pdf-lib` | Eigenes Listen-/Seitenmodell; kein HTML-Druckrendering |
| Nesting-/A4-Kacheln | `core/export.ts`, gemeinsam genutzt | Vektorielle Seiten/Kacheln aus demselben Plan; UI und PDF verwenden sie unterschiedlich |

„Single source of construction“ bedeutet daher aktuell nicht „single source of pagination“ oder „single source of visual semantics“.

## 3. P0 — Footprint und physische Fertiggeometrie

### 3.1 M-57 / #60 — M01 `inhaltTiefe`

**Entmaskierte Fixture:** zulässiger Buchrücken 90 mm; zwei M01 mit `inhaltTiefe=25`, Platzierungen x=10 und x=80.

| Messgröße | Wert |
|---|---:|
| Footprint-Breite je Modul | 70 mm |
| Fertigteil-/Netzbreite je Modul | 95 mm |
| Abstand der Footprint-Startpunkte | 70 mm |
| Tatsächliche Überlappung | **25 mm** |
| `errorCount` | **0** |
| `canExport.ok` | **true** |
| Kollisionsfinding | keines |

`layout()` packt nach dem unverbreiterten Footprint, `buildPieces()` verbreitert das Fach danach. Keine Produktivregel vergleicht die so entstehenden Netzkanten benachbarter Module.

### 3.2 M-58 / #61 — M04 Trägerhöhe

| Messgröße | Wert |
|---|---:|
| Reihenpositionen y | 10 / 36 mm |
| Platzierungshöhe | 26 mm |
| Fertighöhe | 40 mm |
| Tatsächliche Überlappung | **14 mm** |
| `errorCount` | **0** |
| `canExport.ok` | **true** |
| Kollisionsfinding | keines |

### 3.3 Ausschluss einer maskierenden Fixture

Eine frühere Variante mit `spineWidthMm=160` ist **kein** Exportbeweis: V-G-32 verlangt maximal 90 mm und blockiert den Export bereits. Alle obigen Exportaussagen verwenden 90 mm. Diese Korrektur verhindert, dass ein vorgelagerter Validierungsfehler die eigentlichen Kollisionsbefunde verdeckt.

**Abnahme:** Fertig-/Nahtfeldüberlappungen müssen unabhängig davon erkannt werden, ob gleichzeitig ein anderer Fehler besteht. Invarianten und Exportgate dürfen nicht durch `errorCount===0` so gefiltert werden, dass erste Fehler weitere geometrische Verletzungen verstecken.

## 4. Falten, Zuschläge und Panelgrenzen

### 4.1 Faltkante gegen Netzkasten — M-59 / #88

Bei den sechs untersuchten Faltkonstruktionen liegt auch an der Faltseite Naht-/Mehrzuschlag zwischen Schnitt-/Faltkante und Netz. Der Export zeichnet `foldEdge` auf die äußere Kante, die Nahtlinie dagegen am versetzten Netzrechteck. Für eine fertige Bruchkante ist diese Semantik widersprüchlich; Mittelfalten sind nicht eigenständig modelliert.

Betroffene historische Fälle: M01, M02, M07, M08, M09 und M20. Die Abnahme muss jede Faltart getrennt behandeln und darf nicht alle Faltkanten mit derselben pauschalen Geometrie ersetzen.

### 4.2 M02-Umschlag — M-60 / #88

Bei NZ 10 mm:

- `cut`: 140×110 mm;
- `net`: 120×80 mm;
- `netRect.y=20`: oberhalb des Netzes 20 mm, unterhalb 10 mm;
- Operation: `op.press-bottom`, 10 mm Umschlag;
- deklarierte Falte: `bottom`.

Damit liegt der zusätzliche 10-mm-Zuschlag oben, während die Anweisung unten einen Umschlag verlangt. Die Anleitung und der verfügbare Materialrand sind nicht deckungsgleich.

### 4.3 Magische Y-Zuschläge — M-61 / #88

Feste 10/20/40-mm-Zuschläge sind über Module verteilt statt als `extraEdge {side, mm, reasonKey}` ausgedrückt. Dadurch können Nahtfeld, Anleitung und Dokumentation nicht aus einem Vertrag abgeleitet werden. Die Dokumentation beschreibt weiterhin einen uniformen Offset.

### 4.4 Panel-/Bundgrenze — M-22 / #114

Das `seamRect` kann die tragende Panel-/Bundgrenze überschreiten. Die alte konkrete Exportfreigabe wird nicht übernommen, weil dieselbe historische Fixture zusätzlich V-G-05 auslösen kann. Der zu prüfende Defekt ist die Geometrie- und Regellücke selbst, nicht ein veralteter Scorewert.

## 5. UI-SVG gegen Standalone-SVG — M-12 / #87

Echte UI-Downloads für `rect-zip` und `fold-multi` enthalten:

- sichtbare rohe IDs `panel-aussen` / `panel-futter`;
- keine `class="zip"`-Verschlussmarkierung;
- nicht dieselbe vollständige Menge an Falz-, Bund-, Quer- und Platzierungslinien wie `toSvg`.

Das ist kein Fehler des zentralen Nesting-Algorithmus, sondern ein zweiter Renderer mit reduzierter Semantik. Der Standalone-Export enthält bereits Strukturen, die `PatternView` nicht konsumiert.

**Abnahme:** Semantischer Vergleich der beiden SVG-Modelle: Faltlinien, Bundlinien, Querlinien, Platzierungsfelder, Verschlusslinien, lokalisierte Namen und Kopien müssen übereinstimmen. Reine Pfad-Snapshots reichen nicht.

## 6. Browserdruck — reale Seiten und Inhalte

### 6.1 Kurzprojekte

Chromium 158 erzeugte aus dem echten Druck-Popup A4-PDFs. Die Textzuordnung erfolgte anschließend mit `pypdf`; ein früherer Versuch über rohe Content-Streams war wegen `PDFRef`/Font-Encoding nicht ausreichend und wird nicht als Textbeweis verwendet.

| Fall | HTML `.page` | Browser-PDF | UI-PDF | Zusatzseite |
|---|---:|---:|---:|---|
| `rect-zip` | 9 | **10** | **8** | Seite 2 nur Footer |
| `fold-multi` | 17 | **18** | **16** | Seite 2 nur Footer |

Bei beiden Kurzfällen folgen nach der Footer-only-Seite Material, Zuschnitt, Seitenübersicht, Kacheln und Anleitung jeweils als erwartete eigene Seite. Die Differenz HTML→Browser ist somit keine abgeschnittene Kachel, sondern eine zusätzliche frühe Leer-/Footerseite. UI-PDF hat zusätzlich ein eigenes, um eine Seite kürzeres Modell.

### 6.2 Valides Langprojekt

**Fixture:** 16 Module, 34 Zuschnittpositionen, 85 Operationen, 0 Fehler, 1 Warnung.

| Inhalt | Ergebnis |
|---|---|
| Deklarierte `.page`-Abschnitte | 73 |
| Browser-PDF | **79 Seiten** |
| Zuschnittübersicht | 1495,94 px statt ca. 1046,92 px |
| Seitenübersicht/Klebematrix | 1089,17 px statt ca. 1046,92 px |
| Nähanleitung | 3914,48 px statt ca. 1046,92 px |

Vollständige Zuordnung der sechs Zusatzseiten:

1. **+1:** Seite 2 nur Footer nach dem Deckblatt;
2. **+1:** Zuschnittübersicht läuft auf Seiten 4–5 statt einem Abschnitt;
3. **+1:** Klebematrix läuft auf Seiten 6–7 statt einem Abschnitt;
4. **+3:** Nähanleitung läuft auf Seiten 76–79 statt einem Abschnitt.

Die Kacheln liegen zusammenhängend auf Seiten 8–75. Die Anleitung beginnt auf Seite 76 mit Schritt 1; Folgeseiten beginnen bei Schritten 23, 45 und 67. Damit ist der Überlauf nicht nur aus der Gesamtzahl abgeleitet, sondern inhaltlich zugeordnet.

### 6.3 Ursachen

- Die Anleitung ist ein einzelner `.page`-Abschnitt, unabhängig von ihrer Höhe.
- Zuschnitt- und Klebeübersicht sind nicht inhaltlich paginiert.
- `exportHtml.totalPages` zählt Abschnitte, nicht reale Browserseiten.
- Deckblatt/CSS erzeugt einen zusätzlichen Footer-only-Umbruch.
- `pdf.ts` bricht Listen unabhängig um und besitzt keine eins-zu-eins-Klebematrix des HTML-Modells.

**Issues:** #99 (M-18/M-47), #101 (zusätzliche Hartkappung der Modulübersicht), #100 (Warnungsmodell).

## 7. PDF-Inhalt und Identität

### 7.1 Modulkappung — #101

Die PDF-Modulübersicht verwendet eine Hartgrenze von 14 und kann bei Platzmangel früher enden. Das valide 16-Modul-Projekt ist daher ein direkter Vollständigkeits-Gegenfall, unabhängig vom allgemeinen Paginationproblem.

### 7.2 Unicode — #97

`safe()` ist ein CP1252-Filter. Er verhindert einen früheren `pdf-lib`-Fehler, ersetzt aber nicht unterstützte Zeichen mit `?` und verändert bereits Maß-/Satzzeichen. Fachliche Symbole wie `Ø`, `≥`, `≤`, `↔` benötigen einen verlustfreien Vertrag oder Unicode-Fonts.

### 7.3 Nichtdeterminismus — #98

Zwei Exporte derselben Konstruktion ergaben `same=false`. Der Export setzt Creator/Producer, aber keine kontrollierten Zeitmetadaten. Ein Hash im Dokument ist deshalb noch kein reproduzierbarer Datei-Identitätsnachweis.

### 7.4 Warnungen — #100

Das PDF zählt konstruierte Warnungen einschließlich Dismissals, ohne die Warnungen selbst zu drucken. Die Warnliste in der UI filtert dagegen. Export und UI benötigen einen expliziten gemeinsamen Dismiss-Vertrag.

## 8. Was positiv verifiziert wurde

- SVG- und PDF-Downloads laufen im realen Browser ohne den früheren Node-Importfehler der Sonde.
- Das Kalibrierquadrat im UI-PDF `rect-zip` ist im Vektor-Content exakt **50×50 mm** angelegt.
- A4-Kacheln und Klebehinweise werden tatsächlich in das Browser-PDF geschrieben.
- Das Langprojekt selbst ist konstruktiv valide; die Druckfehler sind nicht durch einen blockierten Export erklärbar.

## 9. Explizit nicht verifiziert

- **NOT VERIFIED:** reale Ausdruckgröße nach Druckertreiber/Skalierung;
- **NOT VERIFIED:** 50-mm-Linealvergleich auf Papier oder Pixelvermessung eines gerenderten physischen Drucks;
- **NOT VERIFIED:** Nähbarkeit der Falt-, Naht- und Überlappungsgeometrien;
- **NOT VERIFIED:** visuelle Vollständigkeit jeder einzelnen Kachel auf allen Browsern;
- **NOT VERIFIED:** Firefox/Safari-Pagination; gemessen wurde Chromium.

Die Vektorgröße des Kalibrierquadrats ist daher nur ein notwendiger Implementierungsbefund, keine physische Freigabe.

## 10. Erforderliche Regressionstests

1. P0-Geometrie: Footprint/Netz/Nahtfeld benachbarter M01/M04; Export muss blockieren.
2. Faltinvarianten über alle `foldEdge`-Pieces inklusive M02-Umschlagseite.
3. Semantischer UI-/Standalone-SVG-Vergleich.
4. Browser-PDF-Contenttests für 9/17/73 deklarierte Abschnitte; keine Footer-only-Zusatzseite und keine unbeabsichtigten Listenfragmente.
5. PDF-Vollständigkeit bei 14/15/16/>30 Modulen.
6. Unicode und deterministische Dateiidentität.
7. Export bei `fabricPlan.valid=false` (#63) und Fehlerzustände ohne Maskierung weiterer Invarianten.
