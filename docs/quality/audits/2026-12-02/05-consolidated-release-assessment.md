# Audit 06.5 — Konsolidierte Befunde und Release-Entscheidung

**Repository:** `DigitalPotentialNord/Sew`
**Basis:** `d9c1fb549b5ebed6e7c430b0c1350cf6b9750444`
**Branch:** `arena/417bd561-sew`
**Datum:** 2026-12-02 (UTC)
**Lieferumfang:** fünf Auditberichte und deduplizierte GitHub-Issues; keine Produktivänderung.

## 1. Entscheidung

# **NO-GO**

Die Anwendung ist build- und weitgehend teststabil, aber noch nicht als verlässliches Konstruktions-, Kauf- und Druckwerkzeug freigabefähig. Die Freigabe wird nicht durch den einzelnen roten Landingpage-Test verhindert, sondern durch reproduzierte fachliche und datenbezogene Fehler:

1. **Physische Überlappungen bei Exportfreigabe:** #60/#61 (P0).
2. **Nicht platzierbare Stoffteile bei Exportfreigabe und Kaufmenge:** #63/#53.
3. **Abgelehnter Import beschädigt Current-Stand und erzeugt Blank Screen nach Reload:** #86/#67.
4. **Falt-/Naht-/Rotationsmodelle widersprechen Geometrie und Anleitung:** #88/#89/#90/#114.
5. **Browserdruck und UI-PDF erzeugen unterschiedliche, teils unvollständige Dokumente:** #99/#100/#101.
6. **Arbeits- und Fixzustände sind nicht verlässlich:** #62/#64/#77/#94/#109.

Ein GO setzt mindestens die Schließung der P0-/P1-Ursachen mit echten Regressionstests und eine erneute Export-/Browserverification voraus. Historisch geschlossene Issues oder grüne CI allein sind kein Freigabenachweis.

## 2. Berichtsstruktur

| Bericht | Inhalt |
|---|---|
| `01-master-reverification.md` | Alle 72 Master-IDs, Statusdefinitionen, vollständige Matrix und Issuezuordnung |
| `02-geometry-export-print.md` | P0-Geometrie, Falten/Nahtfelder, UI-/Standalone-SVG, HTML-/PDF-/Browserdruck |
| `03-browser-persistence-workflows.md` | Playwright, Import/Reload/Recovery, Checkliste, Fix-/Hash-/Persistenzpfade |
| `04-material-parametric-nesting.md` | Stoffbreite/Kaufmenge, Formeln/Certainty, Provenienz, Parametrik und Nesting |
| `05-consolidated-release-assessment.md` | Diese konsolidierte Entscheidung, Abhängigkeiten und vollständiges offenes Issue-Register |

## 3. Verifikationsbaseline

| Signal | Ergebnis | Bedeutung |
|---|---|---|
| `npm run check` | **36 Dateien / 613 Tests grün** | Typecheck, Lint und bestehende Unit-/Propertytests bestehen |
| `npm run build:check` | **grün** | Build und Budgets bestehen |
| Playwright lokal | **111/112** | Ein Subpixel-Grenztest in `landing.spec.ts` bei 390×844 rot |
| CI `46968561331` | **success** | Auf `d9c1fb54`; ersetzt lokale Gegenproben nicht |
| Deploy `46969257304` | **success** | Auf `d9c1fb54`; keine fachliche Releasefreigabe |
| `npm audit` | 0 Produktions-Schwachstellen | Eine kritische transitive `cross-spawn`-Meldung im dev-only Pfad separat nachziehen |
| Browserproben | erfolgreich ausgeführt | Echte Downloads, Druck-PDFs, Storage/Reload und DOM-Überläufe |
| Kern-/Storesonden | erfolgreich ausgewertet | P0, Exportgate, Parametrik, Hash, Operations und Materialmodelle |

### Einziger Playwright-Fehler

`illuShare=0.29990627928772257` gegen eine starre Grenze `0.3`. Der Fehler ist real und gehört zu #85; daraus wurde weder ein Funktionsverlust noch ein P0/P1-Produktfehler abgeleitet. Die Suite enthält unabhängig davon nachweislich schwache Assertions und Retry-Risiken.

## 4. Master-Status, nicht Issue-Anzahl

| Status | Anzahl der 72 Master-IDs |
|---|---:|
| FIXED | **2** — M-04, M-28 |
| OPEN | **62** |
| SUSPECTED / DOMAIN | **7** — M-40, M-52, M-53, M-69, M-70, M-71, M-72 |
| DUPLICATE | **1** — M-49 → M-33 |

M-42 wurde gegenüber Audit 01 durch die reale 70→90-mm-Browserprobe von SUSPECTED auf OPEN gehoben. Gleichzeitig wurde M-40 präzisiert: Die Values-basierte Schlüsselstruktur ist belegt, die behauptete sichtbare Fehlalarm-Fixture jedoch noch nicht isoliert; deshalb zählt M-40 jetzt als SUSPECTED statt OPEN. Die Summe ist maschinell aus den 72 Matrixzeilen in Bericht 01 zu prüfen.

### Wichtig

Die Anzahl offener GitHub-Issues ist **nicht** mit der Anzahl offener Master-IDs gleichzusetzen:

- Mehrere Master-IDs teilen eine Ursache und ein Issue.
- Bestehende Issues #53/#63 überschneiden sich; #75 wurde als Duplikat von #64 geschlossen und bleibt nur als Browsernachweis referenziert.
- #67 beschreibt Feldgrenzen, #86 den zusätzlichen Persistenz-/Recoverypfad; diese sind verwandt, aber nicht identisch.
- M-69/M-70/M-71 bleiben Domänenentscheidungen und wurden nicht künstlich als bestätigte Produktfehler ticketiert.

## 5. Umsetzungscluster und Abhängigkeiten

### Cluster A — Geometrische Freigabe und Kollisionen

**Issues:** #60, #61, #88, #90, #114, #117; anschließend #69.

- Gemeinsamer Footprint-/Netz-/Nahtfeldvertrag.
- Keine Kollisionsprüfung nur im fehlerfreien Zustand.
- Falt-/Zuschlagsemantik vor Exportkorrekturen klären.
- Erst nach echten Geometrietests Exportgate erweitern.

### Cluster B — Import, Projektzustand und Identität

**Issues:** #67, #86, #77, #76, #80, #81, #94, #104, #116, #118.

- Feldvalidierung und temporäre Konstruktion vor Persistenz.
- Recovery bestehender beschädigter Datensätze.
- Dirty-/Undo-/Redo-/Dismiss-Identität gemeinsam festlegen.
- Lock und freie Position in alle relevanten Identitäten aufnehmen.

### Cluster C — Parametrik und Material

**Issues:** #53, #54, #55, #56, #57, #58, #63, #65, #89, #92, #96, #102, #103, #110, #111.

- Erst gültige Stücke und Maße, dann Nesting/Kaufmenge.
- Ein gemeinsames Parametrikmodell für Anzeige, Regeln und Footprint.
- Exact/estimated, Formeln und Herkunft müssen in UI/Kopie/Export erhalten bleiben.
- Nesting-Heuristik und Monotonievertrag ausdrücklich entscheiden.

### Cluster D — Operationen und Arbeitsfortschritt

**Issues:** #62, #64, #66, #68, #70, #95, #109, #113.

- `final-check` nach allen Montageoperationen.
- Fixziel nach Anwendung nachvalidieren; Restfehler ehrlich melden.
- Operationsinstanz, Stückzahl und sichtbare Notizen vervollständigen.
- Checkliste an fachliche Revision binden.

### Cluster E — Export und Druck

**Issues:** #87, #97, #98, #99, #100, #101, #105, #112.

- Gemeinsames semantisches Visual Model für UI und Standalone-SVG.
- Seitenmodell nach Inhalt; keine Footer-only-Zusatzseiten oder stillen Kappungen.
- Unicode, Warnungen, Pluraltexte und deterministische Metadaten.
- Danach echte Browser-PDF-Contenttests auf mehreren Projektgrößen.

### Cluster F — UX, Wartung und Testaussagekraft

**Issues:** #71, #72, #78, #79, #82, #83, #84, #85, #106, #107, #108, #115.

Diese Punkte sind nicht alle Releaseblocker derselben Stufe, müssen aber ohne falsche Grün-Signale priorisiert werden. Insbesondere #85 sollte vor neuen Regressionstests korrigiert werden, damit die Suite echte Zustandsübergänge prüft.

## 6. Explizite Prüfungsgrenzen

- **Keine physische Nähprobe.** Fertigbarkeit ist für mehrere Konstruktionen widerlegt beziehungsweise offen, nicht allgemein verifiziert.
- **Kein realer Ausdruck.** Das 50-mm-Kalibrierquadrat wurde nur im PDF-Vektor-Content als 50×50 mm bestätigt.
- **Kein Firefox/Safari-Druck.** Reale Seitenzahlen und Textzuordnung stammen aus Chromium.
- **Keine reale FPS-Messung.** Der teure Drag-Pfad ist belegt, nicht eine konkrete Browser-Framerate.
- **Keine vollständige erneute Touch-/Accessibility-Matrix.** Bestehende offene Issues bleiben bestehen; Audit 06 behauptet keine neue Abdeckung.
- **Keine historische Diff-Verifikation gegen `b303bf9`.** Der alte Commit ist im shallow Checkout nicht vorhanden; geprüft wurde Verhalten am aktuellen Basiscommit.
- **Keine Produktcodekorrektur.** Alle neuen Befunde bleiben bis zur separaten Umsetzung offen.

## 7. Mindestkriterien für ein späteres GO

1. #60/#61 mit unabhängigen Footprint-/Netz-/Nahtfeldtests geschlossen; keine Exportfreigabe bei Überlappung.
2. #63/#53 schließen unmögliche Zuschnittpläne aus Kaufmenge und Export aus.
3. #86/#67 gewährleisten atomaren Import und sichtbare Recovery ohne Storage-Manipulation.
4. #88/#89/#90/#114 bestehen Geometrie-, Rotations- und Anleitungstests.
5. #99/#100/#101 liefern vollständige, inhaltlich geprüfte Dokumente ohne unbeabsichtigte Zusatzseiten.
6. #62/#64/#77/#94/#109 besitzen echte UI-/Reload-/Undo-Regressionstests.
7. Vollsuite ohne starke Tautologien und ohne kalender-/subpixelbedingte falsche Signale; keine Retry-verschleierten Defekte.
8. Erneuter vollständiger Unit-/Build-/Browserlauf auf dem tatsächlichen Releasecommit.
9. Physische Druck- und repräsentative Nähverifikation als separater Releasegate, sofern das Produkt maßhaltige Fertigungsanleitungen verspricht.

## 8. Offenes Issue-Register

Stand des Abschlussabgleichs: **62 offene Issues**. Davon wurden in Audit 06 **#86–#116 (31 Issues)** neu angelegt. Die übrigen Einträge sind bereits offene beziehungsweise parallel aus Audit 05 ergänzte Issues, darunter #117/#118. #75 ist als Duplikat von #64 geschlossen und erscheint daher nicht im offenen Register. Die folgende Liste ist ein Arbeitsregister, keine additive Fehlerzahl.

| Issue | P | Titel |
|---|---|---|
| [#53](https://github.com/DigitalPotentialNord/Sew/issues/53) | P1 | Ungültiger Zuschnittplan (Teil breiter als Bahn) zeigt weiterhin Kaufmenge „m Meterware“ und ist exportierbar (V-G-12 nur warn) |
| [#54](https://github.com/DigitalPotentialNord/Sew/issues/54) | P2 | certainty „exact“ bei Modellannahmen (Gurtband ohne Überlappung, Klett) und M14 „estimated“ mit Text „Exakt aus der Konstruktion“ |
| [#55](https://github.com/DigitalPotentialNord/Sew/issues/55) | P2 | Elastik-Basisstext nicht nachrechenbar: „6 Schlaufen × 26 mm + 20 mm Reserve“ (= 176) bei angezeigten 196 mm (2 × Nahtzugabe fehlt im Text) |
| [#56](https://github.com/DigitalPotentialNord/Sew/issues/56) | P3 | Float-Konturpunkte werden bei Platzierung gerundet — Kollisionsprüfung und worldPolygon prüfen nicht die Eingabekontur (nur API-Pfad) |
| [#57](https://github.com/DigitalPotentialNord/Sew/issues/57) | P3 | Modul-Rotation 90°/270° tauscht Maße und Falzkante, aber nicht den Fadenlauf (grain lengthwise ↔ crosswise) |
| [#58](https://github.com/DigitalPotentialNord/Sew/issues/58) | P3 | Zusammengeführte Extra-Materialien behalten nur eine Quelle/Basis des ersten Moduls (M03+M17 → sources [rv-band]; M07+M21 → basis.klett {anzahl:2} bei 6 Stk) |
| [#60](https://github.com/DigitalPotentialNord/Sew/issues/60) | P0 | M01 inhaltTiefe verbreitert das Netz, nicht den Footprint – Nähfeld-Kollision bei errors=0, Export frei (M-57) |
| [#61](https://github.com/DigitalPotentialNord/Sew/issues/61) | P0 | M04 Footprint 26 mm vs. Schnittteil 40 mm – Zeilenkollision unsichtbar, Export frei (M-58) |
| [#62](https://github.com/DigitalPotentialNord/Sew/issues/62) | P1 | final-check liegt vor attach-button/attach-snap – Abschlusskontrolle vor dem Einsetzen der Druckknöpfe (M-01) |
| [#63](https://github.com/DigitalPotentialNord/Sew/issues/63) | P1 | Export freigegeben, obwohl Schnittteil breiter als Stoffbahn (fabricPlan.valid=false, V-G-12 nur Warnung) (M-02) |
| [#64](https://github.com/DigitalPotentialNord/Sew/issues/64) | P1 | Fix + Undo: Fehler nur in der UI weg – Export bleibt gesperrt, Fehlerkarte fehlt (M-07) |
| [#65](https://github.com/DigitalPotentialNord/Sew/issues/65) | P2 | V-G-12 False Positive: überbreites Teil markiert alle gleichnamigen Stücke (Stück-IDs nicht instanz-namespaced, M-06) |
| [#66](https://github.com/DigitalPotentialNord/Sew/issues/66) | P2 | Auto-Fixes beheben ihr Ziel-Finding in ≥ 50 % der Fälle nicht – keine Nachvalidierung (M-63) |
| [#67](https://github.com/DigitalPotentialNord/Sew/issues/67) | P2 | validateProject akzeptiert Parameter außerhalb der Modulfeld-Grenzen – Auto-Fix wird geklemmt und ist wirkungslos (M-27) |
| [#68](https://github.com/DigitalPotentialNord/Sew/issues/68) | P2 | widenBase/growHeight an LIMITS/Formgrenze geklemmt – einziger angebotener Fix wirkungslos (M-11) |
| [#69](https://github.com/DigitalPotentialNord/Sew/issues/69) | P2 | INV-08 prüft nicht „final-check nach attach-*“; INV-15..17 nur bei errCount===0; Invarianten laufen nur in Tests (M-34) |
| [#70](https://github.com/DigitalPotentialNord/Sew/issues/70) | P2 | „Alle beheben“-Toast verschweigt verbleibende Fehler (M-44) |
| [#71](https://github.com/DigitalPotentialNord/Sew/issues/71) | P3 | Vier Modulregeln beweisbar unerreichbar: V-M07-03, V-M08-02, V-M19-02, V-M20-01 (Außenkontext, M-67) |
| [#72](https://github.com/DigitalPotentialNord/Sew/issues/72) | P3 | Tote Regel V-G-04: evaluation.ts zieht −8, Regel wird nie emittiert, kein i18n-Text (M-36) |
| [#76](https://github.com/DigitalPotentialNord/Sew/issues/76) | P1 | Header-Projektname umgeht Dirty-Schutz und überlebt Redo nicht |
| [#77](https://github.com/DigitalPotentialNord/Sew/issues/77) | P1 | Ungespeicherte Änderungen gehen bei Reload/Schließen ohne Warnung verloren |
| [#78](https://github.com/DigitalPotentialNord/Sew/issues/78) | P1 | Modul-Drag per Touch wird durch Sheet und pointercancel verhindert |
| [#79](https://github.com/DigitalPotentialNord/Sew/issues/79) | P1 | Modale Dialoge fangen und führen den Tastaturfokus nicht |
| [#80](https://github.com/DigitalPotentialNord/Sew/issues/80) | P2 | Löschen des aktiven Projekts erzeugt widersprüchlichen Geisterstand |
| [#81](https://github.com/DigitalPotentialNord/Sew/issues/81) | P2 | Speicherfehler beim Duplizieren/Löschen werden nicht ehrlich gemeldet |
| [#82](https://github.com/DigitalPotentialNord/Sew/issues/82) | P2 | NumberField verwirft sichtbaren Entwurf bei Pfeiltaste und klemmt Grenzwerte still |
| [#83](https://github.com/DigitalPotentialNord/Sew/issues/83) | P2 | Wiederkehrende Text- und Bedienkontraste unterschreiten WCAG AA |
| [#84](https://github.com/DigitalPotentialNord/Sew/issues/84) | P2 | Ungültige ARIA-Strukturen und abweichende sichtbare/zugängliche Labels |
| [#85](https://github.com/DigitalPotentialNord/Sew/issues/85) | P2 | Falsche/grüne Assertions und deterministisch roter 390px-Landingtest |
| [#86](https://github.com/DigitalPotentialNord/Sew/issues/86) | P1 | Zurückgewiesener Import wird gespeichert und leert die App nach Reload (M-27) |
| [#87](https://github.com/DigitalPotentialNord/Sew/issues/87) | P1 | UI-Vorschau verwirft Falz-, Bund-, Quer- und Verschlussmarkierungen (M-12) |
| [#88](https://github.com/DigitalPotentialNord/Sew/issues/88) | P1 | Falzkanten und Umschlagseite widersprechen Netzkasten und Anleitung (M-59/M-60/M-61) |
| [#89](https://github.com/DigitalPotentialNord/Sew/issues/89) | P1 | Anzeige, Kapazität und Konstruktionsregeln benutzen divergente Modelle (M-08/M-62) |
| [#90](https://github.com/DigitalPotentialNord/Sew/issues/90) | P1 | M21 validiert bei Rotation die falsche Achse und blockiert passende Layouts (M-64) |
| [#91](https://github.com/DigitalPotentialNord/Sew/issues/91) | P1 | Vorschau, Anker und Anleitung beschreiben nicht dieselbe Montage (M-14) |
| [#92](https://github.com/DigitalPotentialNord/Sew/issues/92) | P2 | M02-Steg verändert Zuschnitt nicht; ein Fach erzeugt null Trennstreifen (M-65) |
| [#93](https://github.com/DigitalPotentialNord/Sew/issues/93) | P2 | Ein räumlich unbeteiligtes Trennblatt unterdrückt V-G-25 global (M-66) |
| [#94](https://github.com/DigitalPotentialNord/Sew/issues/94) | P2 | Lock-Zustand ändert Fixziele, aber nicht den Projekthash (M-68) |
| [#95](https://github.com/DigitalPotentialNord/Sew/issues/95) | P2 | Arbeitsschritte sind nicht instanzeindeutig und Mehrfachteile erhalten nur eine Montage (M-19/M-21) |
| [#96](https://github.com/DigitalPotentialNord/Sew/issues/96) | P1 | UI und Kopierliste verwerfen Berechnungsgrundlage, Provenienz und Kaufhinweise (M-09/M-24/M-25/M-26) |
| [#97](https://github.com/DigitalPotentialNord/Sew/issues/97) | P2 | WinAnsi-Filter ersetzt fachliche Zeichen und Unicode durch Fragezeichen (M-17) |
| [#98](https://github.com/DigitalPotentialNord/Sew/issues/98) | P2 | Gleiche Konstruktion erzeugt unterschiedliche PDF-Bytes (M-31) |
| [#99](https://github.com/DigitalPotentialNord/Sew/issues/99) | P1 | HTML-, UI-PDF- und Browser-Pagination widersprechen sich; Inhalte erzeugen Zusatzseiten (M-18/M-47) |
| [#100](https://github.com/DigitalPotentialNord/Sew/issues/100) | P2 | Warnungszahl ignoriert Dismissals und die eigentlichen Warnungen fehlen (M-20) |
| [#101](https://github.com/DigitalPotentialNord/Sew/issues/101) | P2 | Modulübersicht wird bei mehr als 14 Modulen still abgeschnitten (M-35) |
| [#102](https://github.com/DigitalPotentialNord/Sew/issues/102) | P2 | Flächenbilanz, Restzuschlag und Rundung sind nicht gemeinsam nachrechenbar (M-50/M-54/M-55) |
| [#103](https://github.com/DigitalPotentialNord/Sew/issues/103) | P3 | Zusätzliches Teil kann belegte Höhe und Kaufmenge verringern (M-51) |
| [#104](https://github.com/DigitalPotentialNord/Sew/issues/104) | P2 | Speicherung verwirft Projekte oberhalb von 30 ohne Hinweis (M-43) |
| [#105](https://github.com/DigitalPotentialNord/Sew/issues/105) | P3 | Rohschlüssel, Fallbacks und Pluralformen bleiben in Warnungen und Export sichtbar (M-10/M-33/M-37/M-49) |
| [#106](https://github.com/DigitalPotentialNord/Sew/issues/106) | P2 | Einfügen, freie Platzierung und Zeilenlöschung verletzen ihre eigenen Leitplanken (M-29/M-30/M-39) |
| [#107](https://github.com/DigitalPotentialNord/Sew/issues/107) | P3 | Drag-Vorschau rekonstruiert bei jedem Pointer-Move das gesamte Projekt (M-45) |
| [#108](https://github.com/DigitalPotentialNord/Sew/issues/108) | P3 | Zu großer Eckenradius bleibt im Modell und wird erst beim Rendern geklemmt (M-46) |
| [#109](https://github.com/DigitalPotentialNord/Sew/issues/109) | P3 | Abhaken überlebt inhaltlich geänderte Arbeitsschritte (M-42) |
| [#110](https://github.com/DigitalPotentialNord/Sew/issues/110) | P3 | V-G-20 prüft 900 mm statt tatsächlicher Einlage-Nutzbreite (M-53) |
| [#111](https://github.com/DigitalPotentialNord/Sew/issues/111) | P3 | V-G-26-Freiraum ist eine Typkonstante statt parameterabhängiger Griffhöhe (M-72) |
| [#112](https://github.com/DigitalPotentialNord/Sew/issues/112) | P2 | Dateinamen enthalten weder Maße noch Grundform oder Datum (M-32) |
| [#113](https://github.com/DigitalPotentialNord/Sew/issues/113) | P1 | Piece-noteKey-Hinweise erreichen keinen sichtbaren Konsumenten (M-13) |
| [#114](https://github.com/DigitalPotentialNord/Sew/issues/114) | P2 | Nahtfeld kann Panel-/Bundgrenze überschreiten (M-22) |
| [#115](https://github.com/DigitalPotentialNord/Sew/issues/115) | P3 | Praxis-, Operations- und Dokumentationsverträge sind ohne wirksamen Konsumenten (M-48/M-56) |
| [#116](https://github.com/DigitalPotentialNord/Sew/issues/116) | P3 | Dismiss-Identität ändert sich mit jedem Finding-Wert (M-40) |
| [#117](https://github.com/DigitalPotentialNord/Sew/issues/117) | P2 | Außenbefestigung bietet vorhersehbar ungültige Ankeroptionen an |
| [#118](https://github.com/DigitalPotentialNord/Sew/issues/118) | P2 | Gespeichertes Projekt wird nach Reload/Neustart fälschlich als ungespeichert angezeigt |

## 9. Abschluss

Dieser Bericht ist eine Bestandsaufnahme am oben genannten Commit, keine Freigabe durch Dokumentation. Die fünf Dateien sind bewusst ohne Produktcodeänderung angelegt. Umsetzung, Tests und ein späteres GO erfolgen in getrennten Änderungen am jeweils aktuellen Releasecommit.
