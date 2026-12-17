# Phase 4 — Material, Nesting, Zuschnitt & Fertigungs-Export

Status: umgesetzt auf Branch `arena/faed7633-sew`, **nicht gemerged** (Review erforderlich).
Basis: `735aa49` (Phase 1–3). Alle 760 Bestandstests + 36 neue Phase-4-Tests grün
(796 gesamt), `tsc`/`eslint` sauber, Produktions-Build + Bundle-Budget OK.
Beleg-Dateien: `docs/quality/phase4-samples/` (PDF/SVG nach Phase 4).

## Was diese Phase leistet — und was sie bewusst nicht behauptet

Ziel war Fertigungs-Wahrheit statt hübscher Vorschau: Jede angezeigte Menge ist
aus ihrer angezeigten Basis nachrechenbar, jede Markierung erreicht jeden
Ausgabekanal, und kein Export behauptet eine Herstellbarkeit, die die
Konstruktion nicht hergibt. Was die Phase **nicht** leistet, steht ehrlich in
„Nicht physikalisch verifiziert“ unten.

## 1. Materialrechnung: Formeln, Einheiten, Ehrlichkeit

### 1.1 Nachrechenbarkeit (#55)

Jede Materialzeile trägt `basisKey` + `basisValues`; der angezeigte Text muss
jeden Term der Menge enthalten. Zentraler Befund: M04-Elastik zeigte
„6 Schlaufen × 26 mm + 20 mm Reserve“ (= 176 mm), die Menge war aber 196 mm —
die 2 × Nahtzugabe fehlten im Text. Jetzt: `{loops} × {loop} + 2 × {nz} + {reserve}`,
per Test aus den Basiswerten nachgerechnet (`phase4-manufacturing.test.ts`).

### 1.2 Certainty-Ehrlichkeit (#54)

`estimated` darf durch Aggregation nie zu `exact` werden (Minimum-Prinzip,
bereits in §2.2.1 der Spezifikation gefordert, jetzt durchgesetzt):

| Zeile | Vorher | Nachher | Grund |
|---|---|---|---|
| M05 Gurtband | exact | **estimated** | Formel ohne Überlappungs-/Vernähtermus |
| M07 Klett | exact | **estimated** | Soll-Länge je Stück ist Nennmaß ohne Zuschneidreserve |
| M14 Elastik (Gruppenlänge) | estimated, aber Basis „**Exakt** aus der Konstruktion“ | estimated mit `basis.laengeGeschaetzt` („ca.“) | Widerspruch Text ↔ Status beseitigt |
| M24 Steckband | exact mit generischer Längen-Basis | exact mit eigener Formel `basis.steckband` (Laschenband + Gegenhalter) | nachrechenbar |

Unverändert exakt (gezählte/konstruierte Längen ohne Annahme): M04-Elastik,
M24-Steckband, Reißverschlüsse, Knöpfe/Druckknöpfe, Magnete, Ringe.
Stoffe/Vliese/Futter/Garn bleiben immer `estimated` (Spezifikation §2.3).

### 1.3 Aggregation ohne Informationsverlust (#58)

- Jede Materialzeile führt `sources` als **instanzqualifizierte** IDs
  (`<modulId>:<teilId>`). Zwei Instanzen mit gleicher Teil-ID („rv-band“)
  verschmelzen nicht mehr zu einer Herkunft.
- Zusammengeführte Zeilen führen `parts[]`: Einzelposten mit eigener Menge,
  Basis und Herkunft. Die Summe ist exakt die Summe der Posten (Test).
- Garn hat keine leere Provenienz mehr: Quellen = alle Schnittteile, deren
  Nahtlänge in die Garnschätzung eingeht.
- M07+M21-Klett: Betrag 6 Stk aus zwei Posten, Gesamtlänge 210 mm, Basis je
  Posten nachrechenbar (`anzahl × 2 Teile à je mm`).

### 1.4 Flächenbilanz (#102)

Die ausgewiesene Stofffläche (m²) ist jetzt die **Konturfläche**
(`pieceAreaMm2` des Zuschnittplans: Polygon-Shoelace, Kreis π·r²,
Rundungsrechteck w·h − (4−π)·r²), nicht mehr die Bounding-Box. Die Basis
nennt Konturfläche (dm², konsistent zur Menge) und führt die BBox-Fläche als
Vergleichswert. Unabhängige Nachrechnung im Test (eigene Shoelace-Formel).

### 1.5 Materialmatrix (Auszug der vollständigen Inventur)

| Material | Basis | Einheit | Certainty | Herkunft |
|---|---|---|---|---|
| Oberstoff/Kontrast/Futter | Konturfläche ÷ Plan; Meter aus gültigem Plan (+22 % Reserve, cm-Aufrundung) | m² / m | estimated | qualifizierte Teil-IDs |
| Vlieseline/Vlies | wie oben, feste Rollenbreite 900 mm [H] | m² / m | estimated | dto. |
| Vinyl | wie oben, 1370 mm [H], Spez. `vinyl-03mm` | m² / m | estimated | dto. |
| **Netzstoff (neu)** | wie oben, 1370 mm [H], Spez. `netzstoff`, **keine** erfundene Stärke/Grammatur | m² / m | estimated | dto. |
| Elastik M04 | loops × loop + 2·NZ + 2×10 mm Reserve | mm | exact | `modul:elastik-band` |
| Elastik M14 | Gruppenlänge aus Teilmaßen | mm | estimated | dto. |
| Gurtband M05 | anzahl × (Umfang + 2·NZ) | mm | estimated | dto. |
| Steckband M24 | ll + 45 + max(45, 2·bw+20) | mm | exact | dto. |
| Klett | Stück × Nennlänge | Stk (+mm gesamt) | estimated | dto. |
| Reißverschluss | Öffnung + Zugabe bzw. Teil-Längen | mm | exact | dto. |
| Knöpfe/Druckknöpfe/Magnete/Ringe/Schnallen | gezählt | Stk | exact | dto. |
| Garn | Σ 2(w+h)·count × 3,4 [H] | mm | estimated | alle Schnittteile |

## 2. M17: Netz ist nicht Vinyl (#123)

Die Auswahl `fensterMaterial: 'netz'` änderte früher nur den Hinweis-Text;
Schnittteil, Spezifikation und Einkaufsliste blieben „Vinyl 0,3 mm“.
Jetzt ist `mesh` eine eigene `MaterialKind`:
Auswahl → Schnittteil (`material: 'mesh'`) → Spezifikation `netzstoff` →
eigener Zuschnittplan (1370 mm) → SVG-Sheet `sheet-mesh` → Einkaufsliste.
Die Vinyl-Kontrolle bleibt unverändert. Test verifiziert die volle Kette.

## 3. Nesting & Präzision

### 3.1 Präzisionspolitik (#56)

- Die Engine arbeitet in **ganzzahligen Millimetern**. Float-Maße und
  Float-Konturpunkte werden **abgelehnt** (`validatePieceInput`), nie still
  gerundet. Intern gibt es keine Rundungsstellen mehr (Translation/Rotation
  sind exakte Casts).
- Produkt-Konturen entstehen kontinuierlich (Bögen, Kreise, Pythagoras).
  Sie werden an **genau einer Stelle** diskretisiert: in `mk()` der
  Konstruktion, wenn Modul-/Form-Spezifikationen zu `ComputedPiece` werden.
  Danach sind Nesting-Kollision, Weltkontur, SVG, Druckkacheln und PDF
  **exakt dieselbe Geometrie**. Test: alle Konturen aller 12 Formen ganzzahlig.

### 3.2 Fadenlauf bei Modulrotation (#57)

Die Rotation (90°/180°/270°) transformiert jetzt alle richtungsgebundenen
Angaben: Maße, Nettofeld, Falzkante, **Fadenlauf** (lengthwise ↔ crosswise
bei 90°/270°), Bund-/Querlinien, RV-Linien und Polygonkonturen. Die
Nesting-Engine rotiert Linienfelder zusätzlich konsistent mit der Kontur
(bei 90°/270° tauschen V/H die Rolle). Vorher behauptete der Fadenlauf eine
Richtung, die das gedrehte Teil physisch nicht hat.

### 3.3 Vertrag & Monotonie (#103/M-51)

Die Spezifikation behauptete „+1 Modul erhöht Meter nie“ (T-M-12). Das ist
für eine Turnier-Heuristik **falsch**: ein zusätzliches Teil kann eine
bessere Gesamtpackung freischalten. Korrigierter Vertrag (Spezifikation
angepasst): garantiert sind gültiger Plan (Konturabstand ≥ gap, disjunkte
Konturen, Nutzbreite) und die Flächen-Untergrenze
`meter ≥ fläche / breite` (T-M-11). Die Kaufmenge stammt immer aus einem
gültigen Plan und wird nie als „optimal“ ausgewiesen. Property-Tests
prüfen Abstand/Nutzbreite/Determinismus mit unabhängiger Distanzmessung.

### 3.4 Re-Verifikation #53/#63

Ungültiger Stoffplan → Anzeige „nicht platzierbar auf … Bahn“ statt
Kaufmenge, `canExport` sperrt. Per Test auf aktuellem Stand bestätigt.

## 4. Export-Architektur: ein Zuschnittplan, alle Kanäle

### 4.1 Gemeinsame Markierungsquelle (#87)

`pieceVisualMarkings()` in `core/export.ts` ist die einzige Quelle für
Schnittkante, Nählinie, Bruchkante, Bund-/Querlinien, **RV-Linien**,
Platzierungsfelder und Fadenlauf. Konsumenten: interaktive Karten + Modal
(`PatternView`), Einzelteil-SVG, Standalone-SVG, HTML-Druckkacheln,
PDF-Kacheln (dort als Zeichenbefehle aus denselben Feldern).
Vorher fehlten RV-Linien in **allen** Kanälen und Querlinien im
Einzelteil-SVG; die interaktive Ansicht zeigte weniger als der Export.

### 4.2 Hinweise erreichen die Oberfläche (#113)

Jeder `noteKey` wird in Karte und Modal des Schnittmusters als Text gezeigt
und ins Einzelteil-SVG übernommen (lokalisiert übergeben). Test: für alle
12 Formen erreicht jeder Hinweis das SVG.

### 4.3 Druck-Paginierung (#99)

HTML-Druck paginiert jetzt nach Zeilenkapazität
(`PRINT_PAGE_CAPS`: Anleitung 16 Schritte, Material 10 Zeilen, Zuschnitt
9 Zeilen, Klebematrix 18 Zeilen, Deckblatt-Module 8, Hinweise 8). Warnungen
haben eigene Seiten, damit die Deckblatt-Höhe nicht vom Meldungstext abhängt
und kein Hinweis abgeschnitten wird. Eine `.page` ist genau ein Blatt
(`.page { overflow: hidden }`). `totalPages(c, warningCount)` spiegelt die
Paginierung — **Abschnitte == Blätter == totalPages**, einschließlich
Warnungsseiten. Im echten Chromium geprüft (siehe §5) für alle 12 Formen,
alle 3 Vorlagen, 24 Module und 30 Warnungen.

### 4.4 PDF (#97, #98, #100, #101)

- **Determinismus (#98):** Creation/ModificationDate fest auf
  2026-01-01 gepinnt (pdf-lib überschreibt ModDate sonst bei jedem
  `save()`). Zwei Exporte desselben Projekts sind **byte-identisch** (Test).
  Kein Trailer-ID-Zufall in pdf-lib vorhanden (verifiziert).
- **Unicode (#97):** dokumentierte Transliteration statt `?`:
  ≥ → `>=`, ≤ → `<=`, ↔ → `<->`, ⌀ → Ø (Ø ist cp1252), →/×/·/– wie bisher.
  Test prüft `safe()` und extrahierten PDF-Text (`>= 8 mm`, kein `?`).
- **Warnungen (#100):** Das PDF zählt und listet ausschließlich **sichtbare**
  (nicht quittierte) Warnungen, als vollständige Zeilen
  `[Hinweis] V-G-xx · Modul · Text`. Dieselbe Quelle speist den HTML-Druck.
  Was gezählt wird, wird gedruckt.
- **Keine Kappung (#101):** Die 14-Modul-Grenze ist entfernt; die
  Modul-Auslegung paginiert auf Fortsetzungsseiten. Test mit 20 Modulen.
- Materialzeilen im PDF führen jetzt Basis + Kaufhinweis mit (#96).

### 4.5 Einkaufsliste (#96)

Ansicht und Textliste (Kopieren/.txt) zeigen Certainty („ca.“ bei geschätzt),
Basis, Herkunft (Teilname · Modultyp), Einzelposten und Kaufhinweise.
Die Kopie verliert keine Information mehr, die die Ansicht hat.

### 4.6 Anleitung (#95)

- Zuschnitt-Schritt nennt die **physische** Teilezahl (Σ count), nicht die
  Zahl der Teil-Definitionen. `metrics.cutPieceCount` konsistent.
- Jeder Modul-Schritt trägt Kontext: Modultyp · Modulnummer · Seite
  (M06 zusätzlich Nadelstärke) — in Vorschau, Druck und PDF identisch.

### 4.7 Dateinamen (#112, vollständig)

Alle maßhaltigen Fertigungsdateien enthalten jetzt Projekt-Slug, Grundform,
Hauptmaß und UTC-Datum, z. B.
`taeschen_schnittmuster_book-240x200-2026-12-05.pdf`. Gilt für Projekt-SVG,
Einzelteil-SVG (mit Teilmaßen), PDF, HTML-Anleitung/Browser-Drucktitel und
Einkaufsliste-TXT. `manufacturingFileName()` validiert positive, endliche
Maße und erzeugt denselben Namen für dieselben Eingaben; kein Zufalls- oder
Zeitstempelanteil unterhalb des Tages. Unicode wird NFKD-normalisiert,
Umlaute sicher transliteriert, Pfad-/Steuerzeichen ausgeschlossen, Projekt-
Slugs auf 80 Zeichen begrenzt. Allgemeines `fileName()` behält das alte
Default-Schema für JSON-Datensätze bei. Tests decken gleiche Namen, Form-/
Maß-/Datumsvarianten, SVG/HTML/PDF/TXT, lange Unicode-Namen und ungültige
Maße ab.

## 5. Test-Evidenz

- `npm run check`: TypeScript ✓, ESLint ✓, **796 Tests / 44 Dateien ✓**
  (760 Bestand + 33 neue Fertigungs-Tests und 3 Dateinamen-Tests).
- Neue Tests rechnen unabhängig nach: Materialformeln aus Basiswerten,
  Konturflächen per eigener Shoelace-Formel, PDF-Text per Stream-Extraktion,
  Nesting-Abstände per `minContourDistanceMm` auf Zufallsfällen (LCG),
  Paginierung für alle 12 Formen + Großprojekt + Warnungsstapel, M17-Kette,
  RV-/Klett-Merge, Rotations-Fadenlauf, Float-Ablehnung, Byte-Identität,
  Dateinamensnormalisierung und UTC-Datum.
- Produktions-Build ✓, Bundle-Budget ✓ (index 389,7/460 kB, pdf 445,3/460 kB).
- Golden-Hashes der Vorlagen unverändert (Hash = Projektintention);
  `PRACTICE.version` nicht geändert (nur additive Konstanten).

## 6. Verifizierungsgrenzen und Betriebshinweise

- **Chromium-Druckseitenzahlen (jetzt verifiziert):** HeadlessChrome
  158.0.8127.0 erzeugte die erwartete Blattzahl exakt in 17 Fällen: alle
  12 Formen (9–23 Seiten), alle 3 Vorlagen (24/37/43), 24 Module (73) und
  30 ausführliche Warnungen (28). Für jedes HTML: DOM-Sektionen ==
  `totalPages(...)` == tatsächliche PDF-Seiten; Print-Media-Layout ohne
  Inhaltsüberlauf/Seitengrößenüberschreitung. Der 30-Warnungsfall deckte
  einen echten Fehler auf (vorher 24 DOM-Sektionen, aber 25 PDF-Blätter);
  eigene Warnungsseiten + Warnungskapazität 8 beheben ihn.
- **Physische Fertigung:** Ob ein Etui mit den errechneten Maßen/Mengen
  real nähbar ist (Stoffverhalten, Nahtschrumpf, Fadenlauf-Dehnung u. a.),
  ist durch Software-Tests nicht beweisbar. Die Mengen sind — wo
  `estimated` — bewusst als Richtwerte mit Reserve ausgewiesen.
- **Drucker-Kalibrierung:** Die 50-mm-Referenz muss am jeweiligen Drucker
  geprüft werden (100 %-Skalierung); das ist eine Anwendereigenschaft.
- **#105 (i18n-Restthemen):** wurde nicht eigenständig angefasst; die in
  Phase 4 eingeführten Schlüssel sind vollständig belegt, Plural-/Fallback-
  Verhalten bleibt unverändert.

## 7. Geänderte Dateien (Kern)

- `core/types.ts`, `core/practice.ts`: `mesh` als Materialart + Rollenbreite.
- `core/modules.ts`: M04-Basis vollständig, M05/M07 estimated, M07-Basis,
  M08-Knopfbasis, M21-Klettbasis, M24-Formelbasis, M17-Materialidentität.
- `core/construction.ts`: Rotations-Transformation aller Felder,
  Diskretisierung in `mk()`, Konturflächen, qualifizierte Quellen + `parts`,
  Garn-Herkunft, Schnitt-Stückzahl Σcount, keine Rundung in `packFabric`.
- `core/nesting.ts`: Integer-Politik (Ablehnung statt Rundung), exakte
  Translation/Rotation, Linienfeld-Rotation inkl. cross/zip.
- `core/export.ts`: `pieceVisualMarkings`, `buildSinglePieceSvg` (geteilt),
  ZIP-Linien im Standalone-SVG, Druck-Paginierung + `PRINT_PAGE_CAPS`,
  exakte `totalPages`, Mesh-Sheet, Dateinamen-Extra.
- `core/pdf.ts`: Unicode-Transliteration, Determinismus (feste Daten),
  Warnungsvertrag, keine Modul-Kappung, ZIP-Linien in Kacheln.
- UI: `PatternView` (geteilte Markierungen, Hinweise, Fadenlauf nur wenn
  vorhanden), `MaterialsView` (Herkunft/Posten/Hinweis, Textliste ehrlich),
  `App` (Warnzeilen mit Regel+Modul, PDF-Basis, Dateinamen),
  `operationLabel` (Kontext für alle Module), `FabricPlanDiagram` (Mesh-Tab).
- `i18n/de.ts`: neue Basis-/Kontextschlüssel, `mat.mesh`, `mat.spec.netzstoff`.
- Tests: `phase4-manufacturing.test.ts` (neu), `export.test.ts`
  (Paginierungs-Vertrag aktualisiert — dokumentierte Verhaltensänderung,
  keine Abschwächung: der neue Test ist strenger als die alte Formel).
- Doku: diese Datei, T-M-12-Korrektur in `material-calculation.md`,
  Belege in `docs/quality/phase4-samples/`.

---

## 8. Nachtrag (17.12.2026): Export-, PDF- und Druck-Audit

Die Phase-4-Aussagen zu PDF/Druck sind inzwischen in einem eigenen Audit
nachgeprüft und korrigiert; maßgeblich ist **`docs/quality/export-pdf-audit.md`**.
Kurzfassung der Änderungen an dieser Stelle, damit der Phase-4-Stand nicht
falsch zitiert wird:

* **Ein Paginator statt zwei** (`core/page-plan.ts`): PDF und HTML-Druck
  setzen denselben `PagePlan` um. `PRINT_PAGE_CAPS` und die getrennte
  `listPages`-Zählung in `pdf.ts` entfallen; Seitenzahl, Umbrüche und
  Kachelzuordnung kommen aus einer Quelle (#99).
* **Warnungsvertrag** (`ui/printDocument.ts`): UI-Kopfzähler, HTML-Druck und PDF
  benutzen dieselben Zeilen (`exportWarnings`/`exportErrors`). Das Deckblatt
  zählt exakt, was gedruckt wird; Fehler stehen nie als Zahl ohne Zeile (#100).
* **Warnliste ohne Kappung**: Die Warnzeilen wurden zuvor auf dem Deckblatt
  stillschweigend abgebrochen (`break` an der Seitenkante, ca. 32 Zeilen).
  Jetzt laufen sie über eigene Fortsetzungsseiten mit eindeutiger Überschrift
  und korrekter Seitenzahl (#153). #100 und #153 bleiben getrennt belegt.
* **Zeichen**: `π`, `⌀`, `≥`, `≤`, `↔` werden bedeutungserhaltend transliteriert
  (`Pi`, `Ø`, `>=`, `<=`, `<->`); nicht darstellbare Zeichen werden gezählt und
  gedruckt gemeldet statt durch `?` ersetzt (#97).
* **Hinweise (`noteKey`)**: auch Teile ohne Zuschnittlisteneintrag (Gummiband,
  Reißverschluss, Kanalteilung) bekommen eine eigene Seite mit Zuordnung; der
  Einzelteil-SVG-Export setzt den Hinweis in das `viewBox` statt darunter (#113).
* **Prüfung**: Die Abnahmetests lesen das erzeugte PDF über seine
  Objektstruktur (Seiten, Textoperatoren, Positionen) — `support/pdf-inspect.ts`.
  Stand: 1326 Unit-Tests grün, `tsc`/`eslint` sauber, Build + Budget OK.
  Playwright ist in der Sandbox ohne Browser-Binary nicht lauffähig und bleibt
  CI-Aufgabe.
