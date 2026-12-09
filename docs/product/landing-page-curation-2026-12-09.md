# Abschlussbericht: Kuratierte Landingpage am 09.12.2026

**Branch:** `arena/93dc9962-sew`  
**Basis:** `d096e169ffc10e6ac245e190a5de4c3fbe5894e4` (`main`)  
**Umfang:** Landingpage-Empfehlungen, zugehörige Tests und Nachweisdokumentation. Keine Änderung an Produktdefinitionen, Store, Sandbox, Planner, Konstruktionskern, Export oder anderen Routen.

## 1. Ergebnis

Die Landingpage empfiehlt jetzt **genau eine Produktvorlage: Schmuckrolle (`jewelry-roll`)**. Die übrigen elf Produktvorlagen werden nicht mehr auf der Landingpage angeboten, bleiben aber vollständig in `PRODUCT_FORMS_ALL`, im Projekt-Tab und über die bestehende Projektinitialisierung erhalten. Auch die zwölf Bauformen und fünfzehn Projektvorlagen bleiben unverändert verfügbar.

Die Auswahl führt weiterhin über `selectFormTemplate` in die bestehende Sandbox. Die Kartenillustration ist keine dekorative Produktansicht, sondern wird aus `buildTemplate` → `construct` und den echten Schnittteil-/Markierungsdaten abgeleitet.

## 2. Prüfmethodik

Alle zwölf Vorlagen wurden einzeln anhand der tatsächlichen Ausführung geprüft, nicht anhand von Namen, Beschreibungen oder Produktbildern:

1. Registrierung und Defaultmaße in `forms.ts` / `product-forms-*.ts`.
2. Projektaufbau durch `buildTemplate` mit den tatsächlich gesetzten Modulen.
3. Ausführung von `construct`: Schnittteile, Maße, Materialien, Platzierungen, Markierungen, Arbeitsgänge und Findings.
4. Zuordnung der Formteile zu den sichtbaren Designflächen und Modulplatzierungen.
5. Abgleich von Nähanleitung, Zusatzmaterial und Verschlussmarkierungen.
6. Vergleich auf eigenständigen Nutzwert und redundante Konzepte.

Maßgeblich waren `product-forms-a.ts`, `product-forms-b.ts`, `product-forms-c.ts`, `product-interior.ts`, `forms.ts`, `construction.ts`, `form-types.ts`, `types.ts`, `export.ts`, `PatternView.tsx` und die deutschen Texte in `i18n/de.ts`.

## 3. Verbindliche Einzelprüfung aller zwölf Vorlagen

| Vorlage | Tatsächlicher Aufbau | 2D-Umsetzbarkeit | Modulare Anpassbarkeit | Nähanleitung | Eigenständiger Mehrwert | Entscheidung |
|---|---|---|---|---|---|---|
| Reise-Kulturbeutel (hängend), `toiletry-hang` | Zwei getrennte 240×220-mm-Panels, 360×60-mm-U-Bundstreifen, Futterteile, zwei Einlagen, Aufhängeband; Module M01×3, M02, M17 | Nein: Das Produkt ist explizit eine räumliche Tasche mit 40–90 mm Standtiefe; die Design-Fläche ist nur die Aufsicht auf Vorder-/Rückwand. | Innenmodule sind parametrisch, aber die räumliche Hülle bleibt Formsache. | Bund, RV und Aufhängung haben Arbeitsgänge; die räumliche Form ist aber nicht in der 2D-Sandbox konstruierbar. | Hänge-Kulturbeutel, aber kein geeignetes 2D-Produkt. | ENTFERNEN |
| Schmuckrolle, `jewelry-roll` | Eine 540×440-mm-Matte mit Mittelbruch, 540×440-mm-Futter, 500×400-mm-Polsterung, 60×426-mm-Bindeband; Module M09, M10, M11, M03, M14 mit konkreten Platzierungen | Ja: durchgehend flache Schnittteile; Rollmitte ist als Falzlinie markiert, keine 3D-Geometrie nötig. | Breite/Höhe, Ring-/Ohrring-/Kettenzahlen und Fächer werden aus den Maßen abgeleitet; Module liegen auf zwei Innenflächen. | Zuschnitt, Polsterung, Modulschritte und Bindeband sind als Arbeitsgänge ableitbar. | Einzige der zwölf Vorlagen mit vollständig flacher, modular belegter Grundkonstruktion und eigenständiger Schmuckfunktion. | BEHALTEN |
| Make-up-Organizer, `makeup-case` | Zwei 240×170-mm-Panels, 380×70-mm-Bodenstreifen, Futter, 220×90-mm-Pinselwand; Module M12, M04, M14, M03 | Nein: stehende Box mit 50–90 mm Tiefe und aufrechter Pinselwand. | Innenmodule sind parametrisch, die räumliche Box bleibt Sondergeometrie. | Arbeitsgänge beschreiben Boden, RV und Wendeöffnung; dafür ist räumliche Montage nötig. | Überschneidet sich mit Boxy Pouch und Toiletry-Box; kein 2D-Mehrwert. | ENTFERNEN |
| Tech-Organizer, `tech-organizer` | 470×300-mm-Buchpanel mit Futter/Polsterung und 200×216-mm-Tablet-Wand; Module M04, M17, M01 | Nur teilweise: Grundfläche ist flach, aber der beworbene Umlauf-RV ist nicht konsistent konstruiert. `zipV` markiert nur zwei vertikale Kanten; Material und Anleitung verlangen 1540 mm Umfang. | Kabel-, Netz- und Tabletmodul sind gut parametrisch. | Der äußere RV-Arbeitsgang nennt einen Umfang, zu dem keine vollständigen RV-Markierungen auf dem Schnittteil existieren. | Flacher Kabel-/Tabletorganizer, aber der Hauptverschluss ist nicht zuverlässig umsetzbar. | ENTFERNEN |
| Boxy Pouch, `boxy-pouch` | Zwei 200×120-mm-Panels, 360×80-mm-U-Bundstreifen, Futter, Griff; Module M01, M02 | Nein: ausgeprägte Boxtiefe von 50–120 mm. | Fächer sind modular, die räumliche Hülle nicht. | Zusätzlich ist die RV-Länge 2×(Breite+Höhe) statt der Topöffnung 2×(Breite+Tiefe) ausgelegt. | Räumlicher Beutel, kein geeignetes 2D-Projekt. | ENTFERNEN |
| Taschen-Einsatz, `bag-insert` | Boden, vier Wände, Futter, Boden-/Wandverstärkungen, kreisförmiger Flaschenboden, Flaschenwand, Mitteltrenner und Laschen; Module M01, M03, M01 | Nein: selbststehende Schachtel ohne Deckel; Flaschenhalter sitzt in einer Seitenwand. | Die Innenfächer sind modular; Wand- und Flaschenkonstruktion ist feste Formsonderlogik ohne freie Positionierung. | Zwar sind Arbeitsgänge vorhanden, sie setzen aber räumliche Wand-/Eckenmontage voraus. | Organizerfunktion hängt wesentlich von der 3D-Anordnung ab. | ENTFERNEN |
| Akkordeon-Organizer, `accordion` | 550×160-mm-Buchcover, drei 260×160-mm-Fachblätter, Futter, 260×122-mm-Balgband mit sechs Querfalzen, Bindeband; zwei M18-Stufenfächer | Grundsätzlich ja, aber nicht vollständig zugeordnet: Blätter und Balg haben keine `toPiece`-Platzierung auf der Designfläche; die M18-Fächer sind zusätzliche, nicht mit Blattzahl/Balg verknüpfte Teile. | Fachzahl verändert Blattanzahl und Balglänge; die Modulplatzierung bleibt davon unabhängig. | Arbeitsgänge für Blätter/Balg existieren, aber keine eindeutige Zuordnung der Blätter zu den Falten und kein Arbeitsgang für das Verschlussband; Klett ist nur Materialzeile. | Faltbarer Organizer, dessen Montagebeziehungen aktuell nicht zuverlässig aus der Konstruktion folgen. | ENTFERNEN |
| Roll-Organizer, `roll-organizer` | 580×500-mm-Matte mit Futter/Polsterung, zwei 280×80-mm-Kanalleisten, 60×435-mm-Bindeband; Module M06×2, M16, M19 | Die Matte ist flach; die Gesamtkonstruktion ist aber nicht eindeutig. | Kanäle und Schere sind modular, aber zusätzlich zu den Formteilen vorhanden. | Zuschnitt enthält doppelte Kanal-Leisten (`kanalleiste-*` plus Modul `kanal`) und doppelte Verschlüsse (`bindeband` plus M19 mit weiterem Band/Anker). | Werkzeugrolle, aber durch doppelte Schnittteile und Verschluss nicht zuverlässig. | ENTFERNEN |
| Art Portfolio, `art-portfolio` | 650×420-mm-Buchpanel, Futter, zwei 280×380-mm-Deckelplatten, 300×110-mm-Stiftleiste, 290×240-mm-Papierfachwand; Module M04, M01, M05 | Teilweise: alle Teile sind flach, der Haupt-RV ist jedoch nicht korrekt markiert. `zipV` enthält nur zwei vertikale Linien, während Material/Anleitung einen dreiseitigen Umfang von 1450 mm verlangen. | A4/A3, Verstärkung und Innenmodule sind parametrisch. | Papierfachwand hat keinen eigenen Montageschritt; Stiftleiste und M04 sowie Papierwand und M01 überlappen funktional; RV-Anleitung ist nicht aus den Markierungen ableitbar. | Dokumentenmappe, aber Verschluss und Montage sind nicht vollständig konsistent. | ENTFERNEN |
| Craft-Organizer, `craft-case` | 580×370-mm-Buchpanel, Futter, durchgehende 540×330-mm-Rückenverstärkung, Bindeband, 120×230-mm-Scherentasche; Module M06, M03, M15, M16, M14 | Grundsätzlich flach, aber die durchgehende Einlage überbrückt den mittleren Bruch ohne Falzunterbrechung und behindert die Buchfunktion. | Nadel-, Maßband-, Scheren- und Zubehörmodule sind parametrisch. | Zusätzlich werden zwei Scherentaschen konstruiert: feste Formscherentasche und M16-Modul. | Häkel-/Strickorganizer, aber Einlage und doppelte Scherentasche verhindern eine verlässliche Umsetzung. | ENTFERNEN |
| Reise-Wallet, `travel-wallet` | 500×210-mm-Buchpanel mit Futter, 157×120-mm-Passfach, 163×104-mm-Kartenleiste, 163×130-mm-RV-Fach; Module M02, M03, M01 | Grundfläche ist flach; die tatsächliche Konstruktion ist aber redundant und der Außenverschluss fehlt. | Kartenzahl und Passfach sind parametrisch. | Formteile und Module erzeugen jeweils Pass-, Karten- und RV-Fach doppelt. `builtInClosure: true` und `zipEdges: ['perimeter']` stehen ohne äußeres RV-Material, Markierung oder Arbeitsgang da. | Kompakte Reiseaufbewahrung, aber nicht als aktuelle Konstruktion verlässlich. | ENTFERNEN |
| Lunch-Organizer, `lunch-bag` | Zwei 240×200-mm-Panels, 520×140-mm-Bodenstreifen, Futter, drei Isolierlagen, 320×100-mm-Griff; Module M04, M14, M01 | Nein: räumlicher Beutel mit 100–180 mm Tiefe; Isolierung wird nur als Batting/Vinyl angenähert. | Innenmodule sind parametrisch, die räumliche Hülle nicht. | Boden, RV, Griff und Isolierung haben Arbeitsgänge, setzen aber 3D-Montage und nicht vorhandene Materialfunktionalität voraus. | Lunchbeutel, kein 2D-Nähprojekt. | ENTFERNEN |

## 4. Warum die Schmuckrolle zum 2D-Konzept von Sew passt

- **Durchgehend flache Konstruktion:** 540×440-mm-Außenmatte, 540×440-mm-Futter, 500×400-mm-Polsterung und 60×426-mm-Bindeband. Die Rollmitte ist ein markierter Bruch, keine räumliche Sondergeometrie.
- **Vollständiger Zuschnitt:** Die Defaultkonstruktion erzeugt 14 Schnittteile mit Maßen, Nahtzugaben, Materialzuordnung und Fadenlauf.
- **Echte modulare Belegung:** Ringhalter (`M09`), Ohrringhalter (`M10`), Kettenhalter (`M11`), Reißverschlussfach (`M03`) und Zubehörfach (`M14`) liegen mit konkreten Maßen auf den beiden Innenflächen.
- **Ableitbare Nähanleitung:** Zuschnitt, Polsterung, Modulmontage und Bindeband sind als Arbeitsgänge vorhanden. Der Standardverschluss ist vollständig.
- **Eigenständiger Nutzwert:** Die Vorlage löst einen eigenen Schmuck-Aufbewahrungsbedarf und wiederholt keine allgemeine Etui- oder Boxkonstruktion.
- **Keine erfundene 3D-Fähigkeit:** Die Karte zeigt die tatsächlichen flachen Schnittteile, Bruchlinien, Nähmaße und Modulrechtecke. Es wird keine nicht vorhandene räumliche Simulation behauptet.

## 5. Landingpage-Umsetzung

`app/src/ui/LandingPage.tsx` enthält jetzt eine redaktionelle Allowlist mit ausschließlich `jewelry-roll`. Diese Allowlist ist keine zweite Produktdefinition: Namen, Beschreibungen, Merkmale, Kategorie und Maße kommen weiterhin aus den registrierten Formdaten und i18n-Texten.

Entfernt wurden auf der Landingpage:

- die elf nicht geeigneten Produktempfehlungen,
- die zwölf allgemeinen Bauformkarten,
- die fünfzehn Projektvorlagenkarten,
- die dadurch überflüssigen Kategorie-, Such- und Tab-Filter.

Diese Inhalte wurden **nicht gelöscht**. Sie bleiben im Projekt-Tab und in den jeweiligen Registrierungen erhalten. Die bestehende Sandbox ist weiterhin über „Direkt zur Sandbox“ und `#/sandbox` erreichbar.

Die neue Illustration verwendet dieselben `pieceVisualMarkings` wie der SVG-Export. Sie stellt das Außenpanel, Futter, Polsterung und Bindeband sowie die fünf tatsächlichen Modulplatzierungen dar.

## 6. Vorher-/Nachher-Nachweis

| Ansicht | Vorher | Nachher |
|---|---|---|
| Desktop 1440×900 | [Vorher](../../app/docs-shots/landing-before-desktop.png) | [Nachher](../../app/docs-shots/landing-curated-desktop.png) |
| Smartphone 390×844 | [Vorher](../../app/docs-shots/landing-before-phone.png) | [Nachher](../../app/docs-shots/landing-curated-phone.png) |

Vorher: zwölf Produktkarten, fünfzehn Projektkarten und zwölf Bauformkarten.  
Nachher: eine kuratierte Produktkarte, keine Legacy-Abschnitte, kein horizontaler Überlauf.

## 7. Geänderte Dateien

### Laufzeitcode

- `app/src/ui/LandingPage.tsx` — einzige geänderte Produktdatei; kuratierte Auswahl und konstruktionsgetreue flache Illustration.

### Tests

- `app/src/_tests/landing-page.test.ts` — neuer Vertrag: eine Empfehlung, unveränderte Registry, echte Schnittteile/Platzierungen, Sandbox-Übergabe und Rückfrage bei ungespeicherten Änderungen.
- `app/tests/landing.spec.ts` — E2E-Vertrag für die kuratierte Karte, Maus/Tastatur/Touch, Reload, direkten Link, Verwerfen/Abbrechen und Responsive-Verhalten.
- `app/tests/acceptance.spec.ts`
- `app/tests/editor-redesign.spec.ts`
- `app/tests/audit-viewports.spec.ts`
- `app/tests/canvas-labels-audit.spec.ts`
- `app/tests/canvas-toolbar-responsive.spec.ts`
- `app/tests/grammar-audit.spec.ts`
- `app/tests/instructions-audit.spec.ts`
- `app/tests/materials-audit.spec.ts`
- `app/tests/mobile-layout.spec.ts`
- `app/tests/mobile-sheets.spec.ts`
- `app/tests/number-input-audit.spec.ts`
- `app/tests/pattern-audit.spec.ts`
- `app/tests/persistence.spec.ts`
- `app/tests/project-saved-audit.spec.ts`
- `app/tests/project-thumbnails-audit.spec.ts`
- `app/tests/selection-sheet.spec.ts`
- `app/tests/toasts-layout.spec.ts`
- `app/tests/warnings-global.spec.ts`

Die übrigen E2E-Dateien erhielten ausschließlich einen direkten Start über `/#/sandbox` statt über die entfernte Buch-Karte. Ihre eigentlichen Editor-, Export-, Persistenz- und Responsive-Prüfungen blieben inhaltlich unverändert. Die Landingpage-spezifischen Erwartungen wurden auf die eine geprüfte Empfehlung aktualisiert.

### Nachweisdateien

- `app/docs-shots/landing-before-desktop.png`
- `app/docs-shots/landing-before-phone.png`
- `app/docs-shots/landing-curated-desktop.png`
- `app/docs-shots/landing-curated-phone.png`
- `docs/product/landing-page-curation-2026-12-09.md` — dieser Bericht.

## 8. Nachweis: keine anderen Seiten oder Funktionen geändert

Der Git-Diff enthält **keine** Datei aus `app/src/core/`, `app/src/state/`, `app/src/i18n/` und keine andere UI-Datei außer `LandingPage.tsx`. Insbesondere unverändert sind:

- alle zwölf Produktdefinitionen und zwölf Bauformen,
- Modultypen, Parameter und Validierung,
- Projektmodell, Migration, Store und Persistenz,
- Konstruktions-, Geometrie-, Nesting- und Export-Engine,
- Schnittmuster-, Material-, Anleitungs- und PDF-Darstellung,
- Sandbox, Projekt-/Editorseiten, Navigation, Discard-Dialog und gemeinsame Styles.

Zusätzlich prüfen die neuen Tests, dass weiterhin 24 Formen in `FORMS`, zwölf Produktformen in `PRODUCT_FORMS_ALL`, fünfzehn Projektvorlagen und alle bisherigen Vorlagen direkt initialisierbar sind. Die vollständige Unit- und E2E-Suite bestätigt die unveränderten Editor- und Exportfunktionen.

## 9. Testergebnisse

| Prüfung | Ergebnis |
|---|---|
| `npx tsc --noEmit` | 0 Fehler |
| `npm run check` — ESLint | 0 Fehler |
| `npm run check` — Vitest | **1056 Tests in 47 Dateien, alle bestanden** |
| Vollständige Playwright-Suite | **110 Tests, alle bestanden** |
| `npm run build:check` | Build und Bundle-Prüfung bestanden |
| Bundle `index` | 421,3 kB raw / 117,7 kB gzip; Budget 460 / 140 kB |
| Bundle `pdf` | 446,8 kB raw / 182,4 kB gzip; Budget 460 / 200 kB |
| `git diff --check` | 0 Fehler |
| Landingpage 360/390/430/768/1024/1440 px | eine zentrierte Karte, keine abgeschnittene Illustration, kein horizontaler Überlauf |
| Maus, Tastatur, Touch | Auswahl öffnet die Schmuckrolle |
| Reload | Projekt und fünf Module bleiben erhalten |
| Ungespeicherte Änderungen | Abbrechen bleibt auf der Landingpage; Verwerfen öffnet die frische Schmuckrolle |
| Direkter Sandbox-Link | weiterhin funktionsfähig |

Die E2E-Tests liefen mit einem temporären Chromium-Browser außerhalb des Repositories. Der reguläre Playwright-Download war wegen eines TLS-Verbindungsabbruchs zur Browser-CDNs nicht verfügbar; dies ist keine Produkt- oder Testanwendungsänderung.

## 10. Dokumentierte, bewusst nicht reparierte Randbefunde

1. **Schmuckrolle, interne Kordeloption:** `verschluss = band | kordel` erzeugt derzeit denselben 40-mm-Bandzuschnitt. Die Landingpage bewirbt nur die vollständige Standardvariante mit Bindeband.
2. **Gemeinsamer Discard-Dialog:** Beim Öffnen liegt der Fokus auf „Verwerfen“ statt auf dem sichereren „Abbrechen“; außerdem meldet die gemeinsam genutzte `Button`-Komponente in diesem Dialog React-Ref-Warnungen. Der Dialog ist eine unveränderte Datei außerhalb des erlaubten Umfangs. Die eigentlichen Aktionen Abbrechen und Verwerfen sind per E2E-Test bestätigt; eine Reparatur wäre eine separate Änderung an gemeinsamen Komponenten.
3. **Abhängigkeits-Audit:** `npm ci` meldete zwei vorhandene Audit-Hinweise (ein low, ein critical). Abhängigkeitsänderungen waren nicht Teil des Auftrags und wurden nicht vorgenommen.

## 11. Abnahmeentscheidung

Die Landingpage ist jetzt eine kuratierte Empfehlung statt eines Katalogs aller registrierten Formen. Nur die Schmuckrolle erfüllt die geforderte Kombination aus tatsächlich flacher 2D-Konstruktion, vollständigem Zuschnitt, konkreten Modulplatzierungen, ableitbarer Nähanleitung und eigenständigem Mehrwert. Alle anderen Definitionen bleiben erhalten; ihre technischen Grenzen sind vorbenannt statt durch erfundene 3D-Darstellungen verdeckt.
