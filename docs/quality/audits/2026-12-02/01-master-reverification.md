# Audit 06.1 — Reverification aller 72 Master-Befunde

**Repository:** `DigitalPotentialNord/Sew`
**Basis:** `d9c1fb549b5ebed6e7c430b0c1350cf6b9750444`
**Arbeitsbranch:** `arena/417bd561-sew`
**Datum:** 2026-12-02 (UTC)
**Quelle der IDs:** `docs/quality/MASTER-AUDIT-2026-11-29.md`
**Modus:** Audit only; kein Produktivcode und keine Repository-Tests geändert.

## 1. Ergebnis

Alle 72 IDs wurden am genannten Basiscommit gegen aktuellen Code, bestehende Berichte, neue Kern-/Storesonden und reale Browser-/Exportproben statusiert.

| Priorität | FIXED | OPEN | SUSPECTED / DOMAIN | DUPLICATE | Summe |
|---|---:|---:|---:|---:|---:|
| P0 | 0 | 2 | 0 | 0 | 2 |
| P1 | 1 | 18 | 0 | 0 | 19 |
| P2 | 1 | 21 | 2 | 0 | 24 |
| P3 | 0 | 21 | 5 | 1 | 27 |
| **Summe** | **2** | **62** | **7** | **1** | **72** |

**Release-Urteil: NO-GO.** Die beiden P0-Fehler M-57/M-58 erzeugen weiterhin reale Geometrieüberlappungen bei null Fehlern und freigegebenem Export. Zusätzlich sind ungültige Stoffpläne exportierbar, ein zurückgewiesener Import kann den Current-Datensatz beschädigen, und Browserdruck/UI-PDF liefern widersprüchliche Dokumente.

### Statusdefinitionen

- **FIXED:** Der ursprüngliche Fehler ist im aktuellen Stand widerlegt; aktuelle Code-/Test-/CI-Evidenz liegt vor.
- **OPEN:** Der Fehler oder ein wesentlicher Restfehler ist reproduziert beziehungsweise eindeutig im aktuellen Ausführungspfad belegt.
- **SUSPECTED / DOMAIN:** Modelllücke oder Fixture ist belegt, aber sichtbare Wirkung, physische Eignung oder fachlicher Sollwert ist noch nicht entschieden. Kein stilles Schließen.
- **DUPLICATE:** Der Restbefund wird vollständig von einer anderen Master-ID getragen.

„OPEN“ ist keine Aussage, dass jede historische Zahl oder jede alte Beispiel-Fixture weiterhin exakt gilt. Solche Abweichungen sind in den Berichten 02–05 präzisiert.

## 2. Verifikationsbaseline

| Prüfung | Ergebnis |
|---|---|
| Installation | `npm ci --no-audit --no-fund` in `app/`, Lockfile unverändert |
| Typecheck/Lint/Unit | `npm run check`: **36 Dateien, 613/613 Tests grün** |
| Build/Budgets | `npm run build:check`: grün |
| Playwright lokal | **111/112 bestanden**; nur `landing.spec.ts`, 390×844, `illuShare=0.29990627928772257 < 0.3` |
| CI | Run `46968561331` auf `d9c1fb54`: erfolgreich |
| Pages Deploy | Run `46969257304` auf `d9c1fb54`: erfolgreich |
| Produktionsabhängigkeiten | `npm audit`: 0 Produktions-Schwachstellen; kritische transitive Meldung nur im dev-only Pfad (`cross-spawn`) |
| Reale Exporte | Chromium-SVG-/PDF-Downloads, Popup-Druck-PDF und HTML-Überläufe gemessen |
| Physische Fertigung | **NOT VERIFIED** — keine Nähprobe, kein physischer Ausdruck, kein Pixel-/Linealmaßtest |

CI-Grün ersetzt die lokalen Gegenproben nicht. Der einzelne Playwright-Fehler ist ein bestätigter Testgrenzfall, kein Beleg für einen funktionalen Landingpage-Verlust (#85).

## 3. Vollständige Statusmatrix

Die Issue-Spalte verweist auf den kanonischen Umsetzungsort. Mehrere alte IDs können bewusst einem Ursachen-Issue zugeordnet sein; parallel bereits vorhandene Issues werden nicht als neue Verifikation gezählt.

| ID | P | Status | Aktuelles Urteil | Issue(s) |
|---|---|---|---|---|
| M-01 | P1 | OPEN | `final-check` liegt weiterhin vor `attach-button`/`attach-snap`; Invariante schützt die Kante nicht. | #62, #69 |
| M-02 | P1 | OPEN | Überbreite Panels, 0 Fehler und `exportOk=true` isoliert mit Stoff 100 mm/Panels 710 mm bestätigt; Kaufmenge und SVG-Warnung bleiben unzureichend. | #63, #53 |
| M-03 | P1 | OPEN | Ungespeicherte Änderungen gehen bei Reload/Schließen ohne Warnung verloren. | #77 |
| M-04 | P1 | FIXED | Unit/CI/Deploy sind grün; Deploy ist an CI-Erfolg gekoppelt. Branch-Schutz bleibt davon getrennte Betriebsfrage. | PR #34; #85 nur Testrest |
| M-05 | P1 | OPEN | P-06 vergleicht m² mit einer Metergrenze und prüft `material.meters` nicht; M-02 liefert den Gegenfall. | #63, #85 |
| M-06 | P1 | OPEN | Stück-IDs sind nicht instanz-namespaced; V-G-12 kann dadurch falsche Subjekte treffen. | #65 |
| M-07 | P1 | OPEN | Fix/Undo erhält Dismissals; Warnliste und Exportgate können auseinanderlaufen. | #64; #75 als geschlossenes Duplikat |
| M-08 | P2 | OPEN | Parametrik-Anzeige und platzierte Geometrie divergieren bei partiellen Parametern/Rotation. | #89 |
| M-09 | P1 | OPEN | Kopierte Materialliste kennzeichnet Schätzungen nicht und verwirft die Berechnungsgrundlage. | #96 |
| M-10 | P1 | OPEN | Regeldetails zeigen weiterhin rohe `piece.*`-Schlüssel. | #105 |
| M-11 | P1 | OPEN | `widenBase`/`growHeight` kann an Limits geklemmt wirkungslos bleiben. | #68 |
| M-12 | P1 | OPEN | Rohe IDs in Export/UI; Browserprobe bestätigt zusätzlich fehlende Linienklassen in der UI-SVG. | #87 |
| M-13 | P1 | OPEN | `noteKey` hat weiterhin keinen sichtbaren Konsumenten. | #113 |
| M-14 | P1 | OPEN | Präzisiert: echte Außenanker existieren; M13 bleibt zeilenplatziert, M27/Rundform-Montage und Marken bleiben inkonsistent. | #91 |
| M-15 | P2 | OPEN | Elastiktext lässt `2×NZ` aus; 176-mm-Text gegenüber 196-mm-Menge. | #55 |
| M-16 | P2 | OPEN | Gurtband-/Längentexte und tatsächliche Formeln/Certainty widersprechen sich weiterhin. | #54 |
| M-17 | P2 | OPEN | CP1252-Filter ersetzt semantische Zeichen/Unicode durch Ersatzzeichen. | #97 |
| M-18 | P2 | OPEN | HTML, UI-PDF und Browserdruck verwenden unterschiedliche Seitenmodelle; reale Zählungen abweichend. | #99 |
| M-19 | P2 | OPEN | Zuschnittschritt zählt Definitionen statt `Σ count`. | #95 |
| M-20 | P2 | OPEN | PDF zählt dismissierte Warnungen mit und druckt keine erklärende Warnliste. | #100 |
| M-21 | P2 | OPEN | M06 ist verbessert; andere Operationen bleiben instanzuneindeutig, Mehrfachmontage fehlt. | #95 |
| M-22 | P2 | OPEN | Nahtfeld kann Panel-/Bundgrenze kreuzen. Alte Exportscore wird wegen zusätzlichem V-G-05 nicht übernommen. | #114 |
| M-23 | P2 | OPEN | Zusammengeführte Extras behalten unzulässig exact beziehungsweise eine unvollständige Certainty-/Quellenbasis. | #54, #58 |
| M-24 | P2 | OPEN | Provenienz fehlt für Garn/Extras; UI und Test akzeptieren unzureichende Ersatznachweise. | #96 |
| M-25 | P2 | OPEN | Kaufhinweise sind lückenhaft und RV nicht ausreichend spezifisch; M17 nutzt inzwischen ebenfalls `buy.rv`. | #96 |
| M-26 | P3 | OPEN | Rest-/Beleg-Hinweise und widersprüchlicher „exakt“-Text bei geschätzter M14-Menge bleiben. | #96, #54 |
| M-27 | P2 | OPEN | Feldgrenzen fehlen; neue Browserprobe belegt zusätzlich nichtatomare Persistenz und leeren Reload. | #67, #86 |
| M-28 | P2 | FIXED | Warnungsdialog ist global montiert; bestehende View-/Viewport-Tests decken den ursprünglichen Pfad. | PR #52 |
| M-29 | P2 | OPEN | Zeilenlöschung entfernt alle Innenmodule ohne spezifische Mehrmodul-Leitplanke. | #106 |
| M-30 | P2 | OPEN | Standard-M06 kann per Bibliothek in einen sofort fehlerhaften Zustand eingefügt werden. | #106 |
| M-31 | P2 | OPEN | Gleiche Konstruktion erzeugt unterschiedliche PDF-Bytes. | #98 |
| M-32 | P2 | OPEN | Dateinamen enthalten keine Maße/Form/Datumsrevision. | #112 |
| M-33 | P3 | OPEN | Einzelner Pluralfall behoben; weitere Singular-/Tabellenfälle bleiben. | #105 |
| M-34 | P3 | OPEN | Invarianten decken Finish-Reihenfolge und Fehlerzustandsgeometrie nicht im Produktivpfad ab. | #69 |
| M-35 | P3 | OPEN | PDF-Modulübersicht ist weiterhin bei 14 Einträgen hart gekappt. | #101 |
| M-36 | P3 | OPEN | V-G-04 bleibt ein toter Scorezweig ohne Regel/Text. | #72 |
| M-37 | P3 | OPEN | Fehlende Keys/harte deutsche Strings/Shortcuts bleiben inkonsistent. | #105 |
| M-38 | P3 | OPEN | Nur der Ein-Zeichen-`typeId`-Fall bleibt als generische statt fachlicher Fehlermeldung offen. | #67 |
| M-39 | P3 | OPEN | X/Y-Eingaben und freie Platzierung verwenden unterschiedliche Mindestabstände. | #106 |
| M-40 | P3 | SUSPECTED | Values-basierte Dismiss-Identität ist belegt; eine sichtbare, fachlich irrelevante Wiedererscheinungs-Fixture ist noch nicht isoliert. | #116 |
| M-41 | P3 | OPEN | CI darf Playwright-Retries als Erfolg werten; Suite enthält zudem bestätigte schwache Assertions. | #85 |
| M-42 | P3 | OPEN | **Neu bestätigt:** Schrittwechsel 70→90 mm behält Häkchen; bisher nur Codeverdacht. | #109 |
| M-43 | P3 | OPEN | Bibliothek verwirft oberhalb von 30 Projekten still. | #104 |
| M-44 | P3 | OPEN | „Alle beheben“ meldet angewandte Fixes statt verbleibender Fehler. | #70 |
| M-45 | P3 | OPEN | Vollkonstruktion pro Pointer-Move ist belegt; reale Browser-FPS bleiben nicht verifiziert. | #107 |
| M-46 | P3 | OPEN | Über großer Radius bleibt im Modell und wird nur beim Rendern geklemmt. | #108 |
| M-47 | P3 | OPEN | Anleitung ist ein einzelner HTML-Abschnitt; 3914,48 px bei angenommener Seite 1046,92 px gemessen. | #99 |
| M-48 | P3 | OPEN | `stitchLengthMm` bleibt tot; Operations-`dependsOn` wird nicht vom Builder konsumiert. | #115 |
| M-49 | P3 | DUPLICATE | Restfälle „1 Druckseiten“/„1 Hinweise“ vollständig unter M-33 führen. | #105 |
| M-50 | P3 | OPEN | Material- und Konturfläche verwenden unterschiedliche Definitionen ohne verbindenden Test. | #102 |
| M-51 | P3 | OPEN | Turnier-Nesting kann bei mehr Teilen geringere Höhe/Menge liefern; Vertrag muss entschieden oder erzwungen werden. | #103 |
| M-52 | P3 | SUSPECTED | Nahtlängen-/M05-Modell und fehlende Überlappung sind belegt; physische Längenzulage bleibt Domänenentscheidung. | #54 |
| M-53 | P3 | SUSPECTED | V-G-20 nutzt 900 statt 882 mm Nutzbreite; aktueller 883–900-mm-Trigger ist nicht erreichbar aufgefunden. | #110 |
| M-54 | P3 | OPEN | Dokumentierte Flächen-/Verschnittzusammenfassung fehlt im Materialtab. | #102 |
| M-55 | P3 | OPEN | Reserve entsteht aus Differenz gerundeter Meterwerte statt dokumentierter Formel. | #102 |
| M-56 | P3 | OPEN | Testzahlen, Regelinventar und Durchsetzungsversprechen driften weiter; Berichte behaupten keine historische Aktualität. | #115 |
| M-57 | P0 | OPEN | Entmaskiert: 25-mm-M01-Überlappung, 0 Fehler, `exportOk=true`, kein Kollisionsfinding. | #60 |
| M-58 | P0 | OPEN | Entmaskiert: 14-mm-M04-Überlappung, 0 Fehler, `exportOk=true`, kein Kollisionsfinding. | #61 |
| M-59 | P1 | OPEN | Faltkante und Netzkasten widersprechen sich bei allen sechs Faltkonstruktionen. | #88 |
| M-60 | P1 | OPEN | M02-Mehrzuschlag oben, `press-bottom` unten. | #88 |
| M-61 | P1 | OPEN | Feste 10/20/40-mm-Y-Zuschläge bleiben ohne gemeinsames Kantenmodell. | #88 |
| M-62 | P1 | OPEN | `loops=8`: 134>130 mm, aber `fits=true` bei blockierendem V-M04-01. | #89 |
| M-63 | P1 | OPEN | Fixes werden nicht zielbezogen nachvalidiert; M02 12→11 lässt Fehler bestehen. | #66, #68 |
| M-64 | P1 | OPEN | M21 vergleicht bei Rotation die falsche Achse und falsche Bezugsbreite. | #90 |
| M-65 | P2 | OPEN | `steg=0/20` erzeugt identische Zuschnitte; `sections=1` ergibt `count=0`. | #92 |
| M-66 | P2 | OPEN | Unbeteiligter M21 in Reihe 2 entfernt V-G-25 zwischen zwei M03 vollständig. | #93 |
| M-67 | P2 | OPEN | Vier Außenregeln sind durch `channelFreeMm>=effDim` auch bei Rohparametern strukturell unerreichbar; andere alte Schwellen nicht mit dieser Aussage vermischen. | #71 |
| M-68 | P2 | OPEN | Lockwechsel behält Hash `573c6105`, ändert aber nachweislich das V-G-21-Fixziel. | #94 |
| M-69 | P3 | SUSPECTED | Höhengriff-Sättigung ist real; zulässige Geometrie eines gefalteten Bandes bleibt fachlich zu entscheiden. | noch kein Umsetzungsissue |
| M-70 | P2 | SUSPECTED | M18 trennt Stufenstücke, während der Kommentar gemeinsame Bodennaht behauptet; Nähmodell muss entschieden werden. | noch kein Umsetzungsissue |
| M-71 | P2 | SUSPECTED | NZ kann Score/Grade über Folgefindings ändern; alte 89/B→88/C-Fixture ist nicht universell. | noch kein Umsetzungsissue |
| M-72 | P3 | SUSPECTED | Typkonstante statt parameterabhängiger Griffhöhe bestätigt; ausreichender fachlicher Freiraum nicht verifiziert. | #111 |

## 4. Wesentliche Korrekturen gegenüber älteren Audits

1. **Keine 160-mm-Rückenfixture als Exportbeweis.** Sie erzeugt V-G-32 (`max=90`) und maskiert Folgefehler. Alle P0-/M02-Exportaussagen in diesem Audit verwenden zulässige 90 mm.
2. **M-14 nicht mehr pauschal formulieren.** Der neue Außenanker-Solver ist real; nur der dokumentierte Rest bleibt offen.
3. **M-21 teilweise verbessert.** M06 besitzt Zusatzinformationen; andere Module und Mehrfachmontage bleiben offen.
4. **M-67 präzise auf vier Außenregeln begrenzen.** Andere Schwellen können durch Roh-/Importwerte erreichbar sein; daraus folgt nicht, dass die vier `extCtx`-Regeln feuern.
5. **M-22 nicht mit altem Exportscore belegen.** Die Fixture kann zusätzlich V-G-05 auslösen.
6. **M-42 von Verdacht auf Reproduktion gehoben.** Reale Browseraktionen zeigen Textänderung bei erhaltenem Häkchen.
7. **M-40 weiterhin nicht als sichtbarer Fehler überverkaufen.** Values-Identität ist belegt, die produktive Fehlalarm-Fixture nicht.
8. **PDF-Kalibrierquadrat nur vektoriell geprüft.** Exakt 50 mm im Content ist kein physischer Druckmaßnachweis.

## 5. Methodik und Reproduzierbarkeit

Verwendet wurden transiente Sonden außerhalb des Repositories; sie verändern weder Produktcode noch Tests. Wesentliche Ergebnisdateien der Sitzung:

- `/tmp/sew-master-results3.json`: entmaskierte Master-Reproduktionen mit 90-mm-Rücken;
- `/tmp/sew-master-results4.json`: korrigierte Lock-Sonde für M-68;
- `/tmp/sew-browser-results.json`: echte Browserdownloads, Druck-PDFs, Überläufe und Import/Reload;
- `/tmp/sew-browser-small-results.json`: Checklistenänderung und manuelle Storage-Recovery;
- `/tmp/sew-e2e-full.log`: vollständiger 112-Test-Lauf;
- `/tmp/sew-regression-results.json`, `/tmp/sew-probe-results.json`: Kern-, Operations- und Exportwerte.

Diese `/tmp`-Artefakte sind Flüchtigkeitsnachweise, keine versionierte Testinfrastruktur. Die Issues enthalten die fachlichen Fixtures und Abnahmetests, damit die Fälle als echte Regressionstests nachgezogen werden können. Nicht isolierte Sondenabbrüche, ungültige 160-mm-Varianten und unvollständige PDF-Textextraktionen wurden aus der Beweisführung ausgeschlossen.

## 6. Umsetzungsreihenfolge

1. **P0 zuerst:** #60/#61 — Footprint, Fertiggeometrie und Kollisionsprüfung vereinheitlichen; Export darf bei physischer Überlappung nicht frei sein.
2. **Fertigungs- und Datenschutz:** #63/#53, #86/#67, #88, #89/#90, #114.
3. **Exportwahrheit:** #99, #100/#101, #87/#97/#98; gemeinsame Seiten-/Text-/Visualverträge.
4. **Arbeitsablauf und Material:** #62, #64 (Browsernachweis im geschlossenen Duplikat #75), #77, #95/#96/#109/#113 und bestehende Fix-/Materialissues.
5. **P2/P3 danach nach Ursache bündeln**, nicht nach historischer ID. SUSPECTED-Fälle erst nach Domain- oder Mindestreproduktion schließen.

Die Detailnachweise stehen in den vier Begleitberichten desselben Verzeichnisses.
