# SEW — Roll- und Faltetuis gestalten

**Individuelle Roll- und Faltetuis entwerfen, ihre Flächen und Innenaufteilung konfigurieren und Schnittmuster vorbereiten — direkt im Browser.**

SEW konzentriert sich auf zwei Bauarten: eine rechteckige Rollfläche oder zwei bis fünf linear verbundene Faltflächen. Fünf kuratierte Ausgangsprojekte demonstrieren unterschiedliche Proportionen, Flächenanzahlen und modulare Innenaufteilungen. Daraus entstehen Schnittteile, Materialbedarf und Arbeitsschritte. Die Oberfläche ist deutsch; ein Konto oder ein eigener Server ist nicht nötig.

[Anwendung ausprobieren](https://digitalpotentialnord.github.io/Sew/) · [Lokal starten](#lokal-starten) · [Technische Dokumentation](docs/engineering/README.md)

[![CI](https://github.com/DigitalPotentialNord/Sew/actions/workflows/ci.yml/badge.svg)](https://github.com/DigitalPotentialNord/Sew/actions/workflows/ci.yml)
[![GitHub Pages](https://github.com/DigitalPotentialNord/Sew/actions/workflows/pages.yml/badge.svg)](https://github.com/DigitalPotentialNord/Sew/actions/workflows/pages.yml)

## Von der Idee zum Nähprojekt

Wer ein Etui selbst näht, muss Fächer, Halter und Verschlüsse auf die Flächen abstimmen und die benötigten Teile und Materialien planen. SEW unterstützt diesen Ablauf: Ein Roll- oder Faltetui dient als Ausgangspunkt; im Editor werden Maße und Module angepasst. Die Anwendung berechnet daraus eine Konstruktion mit Hinweisen, Schnittteilen und einer Nähreihenfolge.

**So geht es los:**

1. In der [Demo](https://digitalpotentialnord.github.io/Sew/) eines der fünf Roll- und Faltetuis auswählen.
2. Im Editor Maße und Ausstattung anpassen und die angezeigten Hinweise prüfen.
3. Schnittmuster, Material und Anleitung ansehen und die benötigten Unterlagen exportieren oder drucken.
4. Vor dem Zuschnitt das Kontrollquadrat bei 100 % Druckgröße messen und Maße, Materialbedarf und Verarbeitung für das eigene Vorhaben prüfen.

## Funktionen

- **Projekte:** Roll-Etui Kompakt, Roll-Etui Lang sowie Falt-Etui Duo, Trio und Atelier als bearbeitbare Ausgangspunkte. Der Startassistent bietet außerdem leere Projekte und eigene Maße. Projekte lassen sich lokal speichern, öffnen, duplizieren und als JSON importieren oder exportieren.
- **Gestaltung:** Maße und Eigenschaften der Grundform einstellen und Module im Editor anordnen. Der Katalog enthält 27 Modultypen, darunter Taschen, Nadelkanäle, Schlaufen und Verschlüsse. Die verfügbaren Platzierungen und Parameter hängen von Form und Modul ab.
- **Konstruktion:** Aus dem Projekt entstehen Schnittteile mit Nahtzugaben und Markierungen. Prüfregeln weisen auf Konflikte hin; für manche Befunde gibt es Korrekturvorschläge. Fehler und nicht platzierbare Stoffpläne können den Fertigungsexport blockieren.
- **Material und Zuschnitt:** Materialliste mit Berechnungsgrundlagen und geschätzten Mengen sowie Zuschnittpläne für Stoffbahnen. Die Platzierung verwendet eine Heuristik und beansprucht keine optimale Ausnutzung.
- **Herstellung und Ausgabe:** Generierte Nähschritte, Schnittmusteransicht, SVG-Export, PDF mit A4-Kacheln und Druckansicht. Eine Einkaufsliste kann als Text ausgegeben werden.

Die Kollektion verwendet ausschließlich das bestehende lineare Panel-Modell. Historische Projekt- und Formformate bleiben ladbar und bearbeitbar, werden aber nicht mehr als neue allgemeine Taschenprodukte angeboten. Die Einzelentscheidungen zu sämtlichen 48 bisherigen Einstiegskacheln stehen im [Produktaudit](docs/product/sew-etui-realignment.md); Testergebnisse und Grenzen im [QA-Protokoll](docs/quality/sew-etui-qa.md).

## Projektstatus und Grenzen

SEW ist ein lauffähiger Prototyp mit umfangreicher implementierter Konstruktion und Exportfunktion, aber keine fachlich freigegebene Fertigungslösung. Softwaretests ersetzen keine praktischen Nähproben: Stoffverhalten, Nahtschrumpf und Druckerkalibrierung müssen vor der Verarbeitung überprüft werden. Geschätzte Materialmengen sind Richtwerte. Die Anwendung ist kein frei zeichnendes CAD-System.

Die Qualitätsberichte dokumentieren auch Risiken in Geometrie, Parametrik, Persistenz und Ausgabe. Manche dort beschriebenen Befunde wurden seitdem bearbeitet; historische Berichte und offene Issues sind nicht automatisch ein aktueller Freigabenachweis. Siehe [Qualitätsberichte](docs/quality/README.md), den [konsolidierten Auditbericht](docs/quality/audits/2026-12-02/05-consolidated-release-assessment.md) und die [offenen Issues](https://github.com/DigitalPotentialNord/Sew/issues). Eine erneute fachliche Prüfung und physische Erprobung bleiben wichtig.

Projekte liegen im Browser-Speicher des jeweiligen Browsers und Geräts. Dieser kann gelöscht werden oder nicht verfügbar sein; wichtige Projekte deshalb zusätzlich als JSON exportieren. Es gibt keine Cloud-Synchronisierung.

### Einblicke

Die [aktuelle Kollektion](app/docs-shots/21-sew-complete-collection.png), der [Smartphone-Einstieg](app/docs-shots/19-sew-phone-intro.png) und das [Fünfflächen-Etui im Editor](app/docs-shots/22-sew-desktop-atelier.png) sind echte Browseraufnahmen. Weitere [ältere Screenshots](app/docs-shots/) und [Beispielausgaben](docs/quality/phase4-samples/) dokumentieren frühere Entwicklungsstände.

## Lokal starten

Voraussetzung ist **Node.js 22 LTS**, mindestens 22.12.0; CI verwendet Node 22. `package.json` nennt zwar `>=20`, die installierte Vitest-Version verlangt jedoch mindestens Node 22.12.0 innerhalb der 22er-Reihe. npm wird mit Node installiert.

```bash
git clone https://github.com/DigitalPotentialNord/Sew.git
cd Sew/app
npm ci
npm run dev
```

Anschließend <http://localhost:5173> öffnen. Ist der Port belegt, gibt Vite den tatsächlich verwendeten Port aus. Der Entwicklungsserver lauscht standardmäßig auf `0.0.0.0` und akzeptiert fremde Hosts; für rein lokalen Zugriff stattdessen `npx vite --host 127.0.0.1 --port 5173` verwenden.

```bash
npm run build       # Typprüfung und Produktionsbuild in app/dist/
npm run preview     # lokalen Produktionsbuild ansehen
```

GitHub Pages baut mit `VITE_BASE_PATH=/Sew/`; lokal verwendet Vite standardmäßig `/`.

## Entwicklung und Tests

Alle Befehle werden im Verzeichnis `app/` ausgeführt. `npm ci` installiert die im Lockfile festgelegten Abhängigkeiten.

| Befehl | Zweck |
| --- | --- |
| `npm run typecheck` | TypeScript ohne Ausgabe prüfen |
| `npm run lint` | ESLint für das Projekt ausführen |
| `npm test` | Vitest-Suite: Unit-, Integrations- und Property-Tests |
| `npm run test:watch` | Vitest im Watch-Modus |
| `npm run verify:templates` | Konstruktionstests einschließlich Vorlagenprüfung |
| `npm run check` | Typecheck, Lint und Vitest nacheinander |
| `npm run build:check` | Produktionsbuild und Bundle-Budget prüfen |
| `npm run e2e` | Playwright-Browsertests in Chromium |

Nach `npm ci` einmal `npx playwright install chromium` ausführen und nach einem Playwright-Update wiederholen. Auf einem frischen unterstützten Linux-System installiert `npx playwright install --with-deps chromium` zusätzlich die Systembibliotheken (Administratorrechte und Netzwerkzugriff auf Playwright-CDN und Paketquellen erforderlich). Playwright verwaltet die zur Lockfile-Version passenden Browser selbst; `npm ci` installiert sie nicht. Der Standard-Browsercache wird nicht von CI gecacht, sodass keine veralteten Browser aus einem Cache wiederhergestellt werden. Bei Problemen mit `PLAYWRIGHT_BROWSERS_PATH` muss derselbe Wert bei Installation und Testlauf verwendet werden; normalerweise sollte die Variable unset bleiben.

Die Konfiguration startet normalerweise den Entwicklungsserver auf Port 5173. Lokal wird ein bereits laufender Server wiederverwendet; in CI wird er nicht wiederverwendet und ein belegter Port führt zu einem Fehler. `PW_BASE_URL` und `PW_NO_SERVER` sind nur für bewusst extern gestartete Testserver vorgesehen. CI führt Typecheck, Lint, Vitest (einschließlich Vorlagen), die separate Vorlagenprüfung, Build, Bundle-Budget und Playwright aus. Die tatsächlichen Ergebnisse stehen in den [CI-Läufen](https://github.com/DigitalPotentialNord/Sew/actions/workflows/ci.yml); feste Testzahlen im README würden schnell veralten.

## Architektur

```text
Project: Grundform, Maße, Module und Parameter
    ↓ construct(project)
Construction: Layout, Schnittteile, Material, Nähschritte und Befunde
    ↓
React-Oberfläche · SVG · PDF / Druck
```

Das Projekt beschreibt die Eingaben; die Konstruktion wird daraus abgeleitet, statt berechnete Ergebnisse als zweite Projektwahrheit zu speichern. Der fachliche Kern ist von React getrennt. Der Zustandsspeicher verwaltet unter anderem Projekt, Bearbeitungshistorie und flüchtige Sitzungsdaten; die Oberfläche und Exporte verwenden die berechneten Ergebnisse. Projektpersistenz und JSON-Validierung liegen in der Anwendung, nicht auf einem Backend.

| Pfad | Inhalt |
| --- | --- |
| [`app/src/core/`](app/src/core/) | Domänenmodell, Formen und Module, Konstruktion, Geometrie, Material und Export |
| [`app/src/state/`](app/src/state/) | Zustand-Store und Projektaktionen |
| [`app/src/ui/`](app/src/ui/) | React-Oberfläche und Ansichten |
| [`app/src/i18n/`](app/src/i18n/) | Deutsche Oberflächentexte |
| [`app/src/_tests/`](app/src/_tests/) · [`app/tests/`](app/tests/) | Vitest- und Playwright-Tests |
| [`docs/`](docs/) | Produktkonzept, Architektur, UX und Qualitätsberichte |

**Technologien:** React und TypeScript für die Oberfläche, Zustand für den Anwendungszustand, Zod für Datenvalidierung, pdf-lib für PDF-Ausgabe, Vite für Entwicklung und Build; Vitest, fast-check, Playwright und ESLint für Tests und Qualitätssicherung.

Weiterführend: [Engineering-Index](docs/engineering/README.md), [Systemarchitektur](docs/engineering/system-architecture.md), [Persistenzvertrag](docs/engineering/persistence-contract.md), [Export-System](docs/engineering/export-system.md) und [Teststrategie](docs/engineering/testing-strategy.md). Dokumente unter `docs/` enthalten auch historische Spezifikationen und Audits; bei Abweichungen ist der aktuelle Code maßgeblich. Insbesondere unterscheiden sich einige Modul-IDs der [fachlichen Modulspezifikation](docs/product/module-library.md) von der Implementierung; die historische Zuordnung steht in [Phase 3](docs/PHASE-3.md).

## Mitwirken

Fehlerberichte und Vorschläge sind über [GitHub Issues](https://github.com/DigitalPotentialNord/Sew/issues) möglich; Änderungen können als Pull Request vorgeschlagen werden. Für reproduzierbare Fehler helfen Schritte, erwartetes und tatsächliches Verhalten sowie gegebenenfalls ein anonymisiertes Projekt. Vor einem Beitrag sind die Prüfungen oben ein guter Ausgangspunkt. Für die Zusammenarbeit mit Coding-Agenten enthält [AGENTS.md](AGENTS.md) projektspezifische Hinweise; einzelne historische Angaben dort können veraltet sein.

## Lizenz

Im Repository ist derzeit keine Lizenzdatei vorhanden. Nutzungs- und Weiterverwendungsrechte sind daher nicht durch eine hier ausgewiesene Open-Source-Lizenz geregelt; eine Lizenzentscheidung steht aus.
