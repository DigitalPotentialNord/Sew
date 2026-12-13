# QA-Protokoll: SEW Etui-Kollektion

Datum: 11.12.2026 · Basis: `b7e7544` · Branch: `arena/af239677-sew`.

Produktentscheidung und Einzelbewertung **aller 48 bisherigen Einstiege**: [Produktaudit](../product/sew-etui-realignment.md).

## Prüfumfang

- Unveränderte historische Konstruktionsfixtures bleiben in allen bisherigen mathematischen, Platzierungs-, Modul-, Material-, Invarianten-, Export-, Persistenz- und Property-Regressionen enthalten.
- Neue Kollektion wird zusätzlich über Schema, strenge Feldgrenzen, vollständige Konstruktionsinvarianten und tatsächliche Store-Aktionen geprüft.
- Playwright prüft reale Interaktionen, keine Test-Attrappen. Historische Projekte werden als Browserbestand geladen, nicht erneut als öffentliche Vorlagen angeboten.
- CI-Workflows und Testbudgets sind unverändert. Keine deaktivierten Tests, kein `skip`, keine erhöhten Performancegrenzen.

## Ergebnisse

| Prüfung | Ergebnis |
| --- | --- |
| Ausgangsstand, `npm test` | 1.179 Tests / 51 Dateien erfolgreich |
| `npm run typecheck` | erfolgreich |
| `npm run lint` | erfolgreich |
| `npm test` nach Umsetzung | 1.195 Tests / 52 Dateien erfolgreich, einschließlich abschließendem seriellen Kontrolllauf |
| `npm run build:check` | abschließender Production Build und Bundle-Budget erfolgreich (index: 367,5 kB / gzip 103,5; PDF: 446,8 kB / gzip 182,4) |
| Neue Bibliotheksreise | alle fünf Vorlagen bei 390, 768 und 1440 px erfolgreich: öffnen, Flächenmaß ändern, speichern, Reload, gespeicherten Stand tatsächlich öffnen |
| Responsive Katalog | 390 / 430 / 768 / 1024 / 1440 px: keine horizontalen Überläufe, keine abgeschnittenen Kartenbeschreibungen oder Vorschauen, mindestens 44 px Auswahlziel |
| Assistent | 390 und 1440 px erfolgreich: gleiche fünf Vorlagen + eigener Entwurf; Trio öffnet mit drei Flächen und zwei Faltkanten |
| Komplette Browserregression | **139 / 139 erfolgreich**, kompletter serieller Lauf in 7,4 Minuten; kein Skip, kein Retry erforderlich |
| GitHub CI | **alle drei Gates erfolgreich**: Typecheck/Lint/Test/Build, Playwright und Ruleset-/Gate-Integrität ([Run](https://github.com/DigitalPotentialNord/Sew/actions/runs/48745155187), geprüfter Code `8bd4d9b`, Dokumentationsstand `783d013`) |

PR: [#150](https://github.com/DigitalPotentialNord/Sew/pull/150). Die Checks am PR zeigen auch den aktuellen Status nach reinen Dokumentationsnachträgen.

## Einzelabnahme der neuen Vorlagen

Alle Zeilen sind in `curated-templates.test.ts` einzeln parametrisiert. Die reale Browserreise läuft je Vorlage auf Telefon, Tablet und Desktop (`tests/landing.spec.ts`).

| Vorlage | Flächen / Faltkanten | Offenmaß mm | Module | Fehler / Warnungen | Bearbeiten / Undo / Speichern / Laden / strikter JSON-Roundtrip |
| --- | --- | --- | ---: | --- | --- |
| Roll-Etui Kompakt | 1 / 0 | 280 × 220 | 3 | 0 / 0 | erfolgreich |
| Roll-Etui Lang | 1 / 0 | 360 × 340 | 4 | 0 / 0 | erfolgreich |
| Falt-Etui Duo | 2 / 1 | 320 × 210 | 3 | 0 / 0 | erfolgreich |
| Falt-Etui Trio | 3 / 2 | 540 × 280 | 4 | 0 / 0 | erfolgreich |
| Falt-Etui Atelier | 5 / 4 | 850 × 260 | 6 | 0 / 0 | erfolgreich |

Die Zeichnung jeder Vorlage enthält exakt die tatsächlichen N Panelrechtecke, N−1 gemeinsame Faltkanten und alle platzierten Modulprimitive. Mittlere Flächen sind über explizite `panelId`-Referenzen belegt. Das lange Roll-Etui hält die Grenze von 200 mm / sechs Unterteilungen **pro M12-Modul** ein, statt nur zufällig korrekt zu zeichnen.

## Visuelle Kontrolle

Echte Chromium-Aufnahmen, nach Korrektur der Vorschau-Beschriftungsabstände:

- Desktop: [Einstieg](../../app/docs-shots/19-sew-desktop-intro.png), [Katalog](../../app/docs-shots/20-sew-desktop-collection.png).
- Tablet: [Einstieg](../../app/docs-shots/19-sew-tablet-intro.png), [Katalog](../../app/docs-shots/20-sew-tablet-collection.png).
- Smartphone: [Einstieg](../../app/docs-shots/19-sew-phone-intro.png), [Katalog](../../app/docs-shots/20-sew-phone-collection.png).
- [Vollständige Fünferkollektion](../../app/docs-shots/21-sew-complete-collection.png).
- Fünfflächen-Editor: [Desktop](../../app/docs-shots/22-sew-desktop-atelier.png), [Smartphone](../../app/docs-shots/22-sew-phone-atelier.png).
- Vorher: [Desktop mit allgemeinem Katalog](../../app/docs-shots/17-landing-catalog-desktop.png), [Smartphone](../../app/docs-shots/18-landing-catalog-phone.png).

Geprüft: Wiedererkennbarkeit der beiden Bauarten, einheitliche zurückhaltende Zeichensprache, reale Faltlinien statt fiktivem Mittelbund, sichtbare Modulbelegung, Textlesbarkeit, unverdeckte Auswahlknöpfe und der tatsächliche Übergang in den Editor. Die geschlossenen Ansichten sind bewusst als Prinzipansichten gekennzeichnet, nicht als Fertigungsfotos ausgegeben.

## Während der Abnahme gefundene und behobene Probleme

1. **M12-Feldgrenzen:** Ein zunächst zu breiter Halter mit sieben Unterteilungen zeichnete fehlerfrei, war aber nicht streng reimportierbar. Gelöst mit zwei echten Modulen innerhalb der Feldgrenzen. Der neue strenge Roundtrip-Test hält das fest.
2. **Offene Vorschau vs. Beschriftung:** Hohe Rollflächen reichten in den Beschriftungsbereich. Der SVG-Inhaltsbereich beginnt nun unter den Labels; keine künstliche Geometrieverkleinerung einzelner Module.
3. **Mobile Hauptnavigation:** Der bestehende verschachtelte Flex-Container erzwang seine intrinsische Textbreite. Bei 390 px lag „Projekt“ teilweise außerhalb der Tabbar. Nur die mobile Flex-Basis/Minimalbreite wurde korrigiert; der unveränderte Responsive-Regressionstest ist danach erfolgreich. Keine Geometrie-/Store-Änderung.
4. **Fünfflächenansicht auf dem Telefon:** Die große Desktop-Randreserve führte zusammen mit dem bestehenden Mindestzoom zu rechts abgeschnittenen Flächen. Kleinere Bildschirmränder im einfachen Modus und kurze Flächenlabels lösen das ohne Änderung an Geometrie oder Zoom-Vertrag. Der Expertenmodus behält ausdrücklich die große Reserve für Maßlinien und Reihennamen; die unveränderten Beschriftungsregressionen bei 375/390/768/1440 px bestehen. Zusätzlich wird nun je Vorlage und Viewport die tatsächliche Sichtbarkeit aller Panelrechtecke geprüft. Der Tabbar-Abstandshalter wird mobil ausgeblendet, statt die Tabfläche zu halbieren.
5. **E2E-Fixtures:** Nach Entfernung der alten Angebote dürfen historische Editorregressionen diese Karten nicht mehr anklicken. Sie laden die unveränderten Projekte als Browserbestand und prüfen weiterhin ihre ursprünglichen Maße. Direkte Browser-Store-Imports wurden wegen Vite-HMR-Doppelinstanzen durch gespeicherte Projektdaten + echten Reload ersetzt.
6. **Lokaler Artefaktkonflikt:** Ein nebenläufig gestarteter fokussierter Playwright-Lauf löschte das gemeinsame `test-results`-Verzeichnis während eines Volltests. Ergebnis war `browserContext.close: ENOENT` bei ansonsten erfolgreicher Reise (138 weitere Tests erfolgreich). Der finale erfolgreiche Lauf erfolgte allein; kein Testcode oder Retry wurde dafür gelockert.
7. **Ressourcenkonkurrenz:** Bei gleichzeitigem vollständigem Browserlauf, Screenshots und Unit-Lauf überschritt der vorhandene 40-ms-Performance-Test einmal das Budget (rund 60 ms). Keine Änderung am Testbudget oder an der Engine. Ein abschließender serieller Lauf dient der Kontrolle ohne konkurrierenden Browserprozess.

## Testumgebung und Grenzen

- Node 22.22.3, gesperrte npm-Abhängigkeiten aus unverändertem Lockfile.
- Lokale Sandbox kann den Playwright-CDN nicht erreichen. Chromium 158 wurde deshalb ausschließlich für die lokale Prüfung aus dem npm-Paket `@sparticuz/chromium` unter `/tmp` bezogen; keine zusätzliche Projektabhängigkeit, kein eingechecktes Browserbinary, keine Änderung an CI. Der reguläre CI-Lauf installiert die zum Lockfile passende Playwright-Chromium-Version.
- Tests lokal: `LD_LIBRARY_PATH=/tmp/al2023/lib PW_NO_SERVER=1 npx playwright test` bei laufendem Vite-Server. Das ist eine Sandbox-Anpassung, kein Deployment-Erfordernis.
- Physische Nähprobe und textile Falt-/Belastungssimulation sind **nicht** Bestandteil des Nachweises. Der vorhandene 2D-/Material-/Exportpfad bleibt maßgeblich. Vor tatsächlichem Zuschnitt Kontrollquadrat und reale Maße prüfen.
- Bestehende Dependency-Befunde im unveränderten Ausgangs-Lockfile: `cross-spawn` kritisch (Windows-Batch-Command-Injection; npm meldet Bereich 7.0.0–7.1.0), `minimatch` niedrig (11.0.6–11.0.9). `npm audit` ist damit nicht grün; es ist kein vorhandener CI-Schritt. Kein ungeprüftes Dependency-Upgrade im Produktauftrag.
