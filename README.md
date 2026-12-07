# SEW — Organizer Studio

**Organizer planen, individuell gestalten und Schnittmuster für das eigene Nähprojekt erzeugen — direkt im Browser.**

Organizer Studio ist die Anwendung im Repository SEW. Sie verbindet Grundformen und Maße mit einer modularen Innenausstattung und leitet daraus Schnittteile, Materialbedarf und Arbeitsschritte ab. Die Oberfläche ist deutsch; ein Konto oder ein eigener Server ist nicht nötig.

[Anwendung ausprobieren](https://digitalpotentialnord.github.io/Sew/) · [Lokal starten](#lokal-starten) · [Technische Dokumentation](docs/engineering/README.md)

[![CI](https://github.com/DigitalPotentialNord/Sew/actions/workflows/ci.yml/badge.svg)](https://github.com/DigitalPotentialNord/Sew/actions/workflows/ci.yml)
[![GitHub Pages](https://github.com/DigitalPotentialNord/Sew/actions/workflows/pages.yml/badge.svg)](https://github.com/DigitalPotentialNord/Sew/actions/workflows/pages.yml)

## Von der Idee zum Nähprojekt

Wer einen Organizer selbst näht, muss Fächer, Halter und Verschlüsse auf die Grundform abstimmen und die benötigten Teile und Materialien planen. SEW unterstützt diesen Ablauf: Eine Vorlage oder Grundform dient als Ausgangspunkt; im Editor werden Maße und Module angepasst. Die Anwendung berechnet daraus eine Konstruktion mit Hinweisen, Schnittteilen und einer Nähreihenfolge.

**So geht es los:**

1. In der [Demo](https://digitalpotentialnord.github.io/Sew/) ein fertiges Projekt oder eine leere Grundform auswählen.
2. Im Editor Maße und Ausstattung anpassen und die angezeigten Hinweise prüfen.
3. Schnittmuster, Material und Anleitung ansehen und die benötigten Unterlagen exportieren oder drucken.
4. Vor dem Zuschnitt das Kontrollquadrat bei 100 % Druckgröße messen und Maße, Materialbedarf und Verarbeitung für das eigene Vorhaben prüfen.

## Funktionen

- **Projekte:** Drei befüllte Projektvorlagen für Schmuck, Make-up und Stricknadeln sowie zwölf leere Grundformen als Ausgangspunkt. Der Startassistent bietet außerdem leere Projekte und eigene Maße. Projekte lassen sich lokal speichern, öffnen, duplizieren und als JSON importieren oder exportieren.
- **Gestaltung:** Maße und Eigenschaften der Grundform einstellen und Module im Editor anordnen. Der Katalog enthält 27 Modultypen, darunter Taschen, Nadelkanäle, Schlaufen und Verschlüsse. Die verfügbaren Platzierungen und Parameter hängen von Form und Modul ab.
- **Konstruktion:** Aus dem Projekt entstehen Schnittteile mit Nahtzugaben und Markierungen. Prüfregeln weisen auf Konflikte hin; für manche Befunde gibt es Korrekturvorschläge. Fehler und nicht platzierbare Stoffpläne können den Fertigungsexport blockieren.
- **Material und Zuschnitt:** Materialliste mit Berechnungsgrundlagen und geschätzten Mengen sowie Zuschnittpläne für Stoffbahnen. Die Platzierung verwendet eine Heuristik und beansprucht keine optimale Ausnutzung.
- **Herstellung und Ausgabe:** Generierte Nähschritte, Schnittmusteransicht, SVG-Export, PDF mit A4-Kacheln und Druckansicht. Eine Einkaufsliste kann als Text ausgegeben werden.

Die drei Projektvorlagen sind keine Synonyme für die zwölf Grundformen: Letztere starten ohne Innenmodule. Eine separate Anwendung namens „Produktplaner“ ist nicht erforderlich; die Planung findet in Startauswahl und Editor statt.

## Projektstatus und Grenzen

SEW ist ein lauffähiger Prototyp mit umfangreicher implementierter Konstruktion und Exportfunktion, aber keine fachlich freigegebene Fertigungslösung. Softwaretests ersetzen keine praktischen Nähproben: Stoffverhalten, Nahtschrumpf und Druckerkalibrierung müssen vor der Verarbeitung überprüft werden. Geschätzte Materialmengen sind Richtwerte. Die Anwendung ist kein frei zeichnendes CAD-System.

Die Qualitätsberichte dokumentieren auch Risiken in Geometrie, Parametrik, Persistenz und Ausgabe. Manche dort beschriebenen Befunde wurden seitdem bearbeitet; historische Berichte und offene Issues sind nicht automatisch ein aktueller Freigabenachweis. Siehe [Qualitätsberichte](docs/quality/README.md), den [konsolidierten Auditbericht](docs/quality/audits/2026-12-02/05-consolidated-release-assessment.md) und die [offenen Issues](https://github.com/DigitalPotentialNord/Sew/issues). Eine erneute fachliche Prüfung und physische Erprobung bleiben wichtig.

Projekte liegen im Browser-Speicher des jeweiligen Browsers und Geräts. Dieser kann gelöscht werden oder nicht verfügbar sein; wichtige Projekte deshalb zusätzlich als JSON exportieren. Es gibt keine Cloud-Synchronisierung.

### Einblicke

Im Repository liegen [ältere Screenshots](app/docs-shots/) und [Beispielausgaben](docs/quality/phase4-samples/). Sie dokumentieren frühere Entwicklungsstände und werden hier nicht als aktuelle Oberfläche eingebunden. Für eine spätere Aktualisierung eignen sich echte Aufnahmen der heutigen Startauswahl mit Grundformen, des Editors sowie der Schnittmuster- und Materialansicht.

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

Für Playwright einmalig `npx playwright install chromium` ausführen; unter Linux können zusätzlich Systembibliotheken nötig sein (`npx playwright install --with-deps chromium`, ggf. mit Administratorrechten). Die Konfiguration startet normalerweise den Entwicklungsserver selbst und verwendet einen laufenden Server auf Port 5173 wieder. CI führt Typecheck, Lint, Vitest, Build, Bundle-Budget und Playwright aus. Die tatsächlichen Ergebnisse stehen in den [CI-Läufen](https://github.com/DigitalPotentialNord/Sew/actions/workflows/ci.yml); feste Testzahlen im README würden schnell veralten.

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
