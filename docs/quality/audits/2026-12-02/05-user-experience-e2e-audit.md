# Audit 05 — User Experience & End-to-End

**Datum:** 2026-12-02<br>
**Repository:** `DigitalPotentialNord/Sew`<br>
**Geprüfter Commit:** `d9c1fb549b5ebed6e7c430b0c1350cf6b9750444` (`d9c1fb5`)<br>
**Art:** unabhängiger Principal-QA-/Senior-UX-Audit aus Nutzersicht, ohne Produkt- oder Teständerungen<br>
**Maschinenlesbare Befunde:** [`05-user-flow-findings.json`](./05-user-flow-findings.json)

## 1. Ergebnis und Freigabeurteil

**Der durchgehende Nutzerlebenszyklus ist in diesem Stand nicht freigabefähig.** Der Desktop-Kern ist weitgehend funktional: Grundformen, Modulbearbeitung, abgeleitete Ansichten, normale Undo/Redo-Historie, Persistenz des gespeicherten Zustands und Exporte verändern nachweisbar das richtige Modell. Diese Stärke wird jedoch durch Datenverlust-, Recovery-, Touch- und Barrierefreiheitsfehler durchbrochen.

Es wurden **15 eigenständige Befunde** bestätigt:

| Priorität | Anzahl | Bedeutung |
|---|---:|---|
| **P1** | **7** | Datenverlust/Recovery oder zentraler Ablauf auf einem geforderten Bedienweg nicht zuverlässig |
| **P2** | **8** | widersprüchlicher Zustand, irreführende Bedienung, fehlerhafte Semantik oder unzureichende Tests |
| **Gesamt** | **15** | davon 13 neu von Audit 05 gemeldet; zwei bereits parallel vorhandene Tickets unabhängig bestätigt |

Nicht als zusätzlicher Befund gezählt wird das zunächst parallel angelegte **#75**: Es wurde als Duplikat von **#64** geschlossen; der unabhängige Browser-Nachweis steht als Kommentar an #64. Ebenso wurde der Import-/Reload-Fehler nicht doppelt gemeldet, sondern dem vorhandenen **#86** als Browser-Kommentar hinzugefügt.

### Die sieben P1-Unterbrechungen

1. **#64:** Nach Einzel-Fix → Undo fehlt ein zurückkehrender Fehler in der Warnansicht.
2. **#76:** Header-Umbenennung umgeht den Dirty-Schutz und kann durch Redo überschrieben werden.
3. **#77:** Ungespeicherte Arbeit geht bei Reload/Schließen ohne Warnung verloren.
4. **#78:** Reale Touch-Drags enden mit `pointercancel`; das Modul bewegt sich nicht.
5. **#79:** Modale Dialoge und mobile Sheets führen/begrenzen den Tastaturfokus nicht.
6. **#86:** Ein abgelehnter, fraktionaler Import verändert dennoch Storage und erzeugt nach Reload eine leere App.
7. **#119:** Auf Mobile und Tablet ist Undo/Redo ohne externe Tastatur nicht erreichbar.

### Was ausdrücklich funktioniert

- 12/12 Grundformen mit korrekten Defaults und eigenem Konstruktions-Hash; Auswahl, Abbruch, Rückkehr und History.
- 27/27 Modultypen: Hinzufügen, Feldgrenzen, Dezimalrundung, Rotation sowie Undo/Redo.
- 201 numerische Felder, 31 Schalter, 21 Auswahlfelder und 115 Segmentschaltflächen mit Modellprüfung.
- Mehrfachauswahl, Mehrfachduplikat/-löschung, Zeilen, Sperren, Zurücksetzen, Zoom, Raster und Snapping.
- Normale Undo/Redo-Ketten einschließlich 30 Paaren unter Last und projektübergreifender Isolation.
- Gespeicherte Projekte über Reload und echten Chromium-Prozessneustart; JSON-Roundtrip und v1→v4-Migration.
- Alle acht geforderten Viewports über fünf Ansichten ohne Dokument-Overflow oder geclippte Bedienelemente.
- Produktionsbuild und echte JSON-/SVG-/PDF-Dateien; PDF-Inhalt zusätzlich mit PDF.js statt nur per Signatur geprüft.

## 2. Methode und Nachweismaßstab

Ein Klick, sichtbarer Toast oder ein neu gezeichnetes Canvas galt **nicht** als Erfolg. Die temporären Browser-Sonden lasen nach realen UI-Aktionen mindestens den Store und bei Kernflüssen zusätzlich eine frische `construct(project)`-Berechnung. Verglichen wurden Projekt, Modulpositionen/-parameter, Schnittteile, Material, Operationen, Findings, Auswahl, Historie, Bibliothek, Storage und `projectHash`.

**Erfolg bedeutet hier:** die sichtbare Aktion führt zum erwarteten persistenten Modellzustand; abgeleitete Ansichten und frische Konstruktion sind konsistent. **Bestätigter Fehler bedeutet:** Erwartung und tatsächlicher Daten-/Bedienzustand weichen reproduzierbar ab.

### Testumgebung

| Bereich | Tatsächliche Ausführung |
|---|---|
| Browser | Headless Chromium **158.0.8127.0**, Entwicklungsserver und Produktionspreview |
| Viewports | 360×800, 390×844, 430×932, 768×1024, 1024×768, 1280×800, 1440×900, 1920×1080 |
| Touch | Playwright Touch-Kontext sowie echte CDP-`touchStart`/`touchMove`/`touchEnd`-Sequenzen bei 360 und 390 px |
| A11y | manuelle Fokus-/Tastaturproben plus axe-core **4.14.1**, WCAG 2/2.1 A/AA und 2.2 AA |
| PDF | PDF.js **5.4.624** für Seitenzahl, A4-Geometrie und Textextraktion |
| Statik/Unit | Typecheck, ESLint, 36 Vitest-Dateien / **613 Tests** |
| Vorhandene Browser-Suite | 18 Playwright-Dateien / **112 Tests**: **111 bestanden, 1 rot** |
| Produktion | `npm run build:check` inklusive JS-/PDF-Budgets grün; separater Preview-Server |

Temporäre Sonden lagen außerhalb des versionierten Produktcodes. Keine Produktdatei und keine vorhandene Testdatei wurde verändert.

## 3. Befundregister

| ID | Pri. | Bereich | Befund | Issue / Status |
|---|---|---|---|---|
| UX05-01 | P1 | Fix / Undo | zurückkehrender globaler Fehler bleibt ausgeblendet | [#64](https://github.com/DigitalPotentialNord/Sew/issues/64), unabhängig bestätigt; #75 als Duplikat geschlossen |
| UX05-02 | P1 | Projektname / Historie | kein Dirty-Schutz; Redo überschreibt neuen Namen | [#76](https://github.com/DigitalPotentialNord/Sew/issues/76), neu |
| UX05-03 | P1 | Persistenz | ungespeicherter Stand geht bei Reload ohne Warnung verloren | [#77](https://github.com/DigitalPotentialNord/Sew/issues/77), neu |
| UX05-04 | P1 | Touch / Editor | Drag öffnet Sheet, `pointercancel`, keine Positionsänderung | [#78](https://github.com/DigitalPotentialNord/Sew/issues/78), neu |
| UX05-05 | P1 | A11y / Dialoge | Initialfokus und Fokusbegrenzung fehlen | [#79](https://github.com/DigitalPotentialNord/Sew/issues/79), neu |
| UX05-06 | P1 | Import / Recovery | abgelehnter Import wird persistiert; Reload rendert leere App | [#86](https://github.com/DigitalPotentialNord/Sew/issues/86), unabhängig bestätigt |
| UX05-07 | P1 | Mobile / Historie | keine sichtbare Undo-/Redo-Aktion auf Touch-Layouts | [#119](https://github.com/DigitalPotentialNord/Sew/issues/119), neu |
| UX05-08 | P2 | Projektbibliothek | aktives Projekt nach Löschen als Geisterstand | [#80](https://github.com/DigitalPotentialNord/Sew/issues/80), neu |
| UX05-09 | P2 | Speicherfehler | falscher Duplikat-Erfolg; Löschfehler ohne Meldung | [#81](https://github.com/DigitalPotentialNord/Sew/issues/81), neu |
| UX05-10 | P2 | Zahlenfelder | Pfeiltaste verwirft sichtbaren Entwurf; Grenzen werden still geklemmt | [#82](https://github.com/DigitalPotentialNord/Sew/issues/82), neu |
| UX05-11 | P2 | A11y / Kontrast | wiederkehrende WCAG-AA-Kontrastunterschreitungen | [#83](https://github.com/DigitalPotentialNord/Sew/issues/83), neu |
| UX05-12 | P2 | A11y / Semantik | Nested Interactive, `dlitem`, ARIA-Attribute, Label-in-Name | [#84](https://github.com/DigitalPotentialNord/Sew/issues/84), neu |
| UX05-13 | P2 | Testqualität | deterministisch rote Subpixel-Assertion und falsch-grüne Tests | [#85](https://github.com/DigitalPotentialNord/Sew/issues/85), neu |
| UX05-14 | P2 | Außenanker | Auswahl bietet vorhersehbar ungültige Optionen an | [#117](https://github.com/DigitalPotentialNord/Sew/issues/117), neu |
| UX05-15 | P2 | Persistenz / Status | gespeicherter Stand wird nach Reload/Neustart als ungespeichert angezeigt | [#118](https://github.com/DigitalPotentialNord/Sew/issues/118), neu |

## 4. Befunde mit Reproduktion und Modellnachweis

### UX05-01 — Fix → Undo blendet Fehler aus (P1, #64)

**Ablauf:** Schmuck-Organizer, M02 hinzufügen, Breite 280 mm, zwei Fehler öffnen, „Etui auf 300 mm verbreitern“, dann `Strg+Z`.

**Ist:** Ausgangshash `bb13abbe` und beide Errors werden im Modell exakt wiederhergestellt. Die sichtbare Warnliste enthält aber nur noch einen Error; `session.dismissed` behält den Schlüssel. Der Export ist erneut gesperrt, während eine Ursache nicht auffindbar ist. Redo selbst ist modelltreu.

**Erwartet:** Modell, Warnliste, Exportstatus und Dismiss-Historie kehren gemeinsam zurück.

**Einordnung:** „Alle automatisch beheben“ zeigt diesen Fehler nicht: `bb13abbe` (2 Fehler/1 Warnung) → `a901a639` (0/0), Undo und Redo jeweils exakt. Das Problem betrifft den Einzel-Fix/Dismiss-Pfad.

![Fix Undo mit widersprüchlicher Fehleranzeige](./screenshots/fix-undo-hidden-error.png)

### UX05-02 — Header-Projektname umgeht Historie und Dirty-Schutz (P1, #76)

**A — Ersetzen ohne Rückfrage:** Nur den Header-Namen eines frischen Projekts ändern (`past=0`, `saved=false`), zurück zu den Vorlagen und eine andere Form wählen. Es erscheint keine Verwerfen-Rückfrage; der neue Name wird ersetzt.

**B — Redo-Verzweigung:** M01 hinzufügen, Undo, Header-Name auf „Name nach Undo“ ändern. `future` bleibt 1. Redo stellt das Modul wieder her, überschreibt aber den neuen Namen mit „Schmuck-Organizer“.

**Erwartet:** Namensänderungen sind echte Arbeit: Dirty-Schutz und Redo-Invalidierung müssen konsistent sein.

### UX05-03 — Ungespeicherter Reload verliert Arbeit (P1, #77)

Vor Reload: Schmuck-Organizer plus M01, 6 Module, `saved=false`; `os.current.v2` enthält weiterhin 5 Module. Nach Reload: 5 Module, `past=0`, kein `beforeunload`-Dialog. Das sechste Modul und seine Undo-Möglichkeit sind verloren.

Gespeicherte Stände überleben denselben Reload korrekt. Deshalb ist dies kein allgemeiner Storage-Ausfall, sondern fehlender Schutz genau des ungespeicherten Arbeitsstands.

![Nach Reload ist das ungespeicherte sechste Modul verloren](./screenshots/unsaved-reload-data-loss.png)

### UX05-04 — Echter Touch-Drag funktioniert nicht (P1, #78)

Bei 360×800 und 390×844 wurde auf einem sichtbaren Modul eine CDP-Touch-Geste mit acht Bewegungsschritten um 48×32 px ausgeführt.

- Bereits `touchStart` öffnet das Eigenschaften-Sheet über der Arbeitsfläche.
- Eventfolge: `pointerdown`, mehrere `pointermove`, dann `pointercancel` statt `pointerup`.
- Position, Modulparameter und Hash bleiben exakt unverändert (`8cc11318`).
- Bei 360 px sind vier Modulziele in mindestens einer Achse kleiner als 24 px, z. B. 46,6×12,9 px und 19,3×22,8 px.

Tap-Auswahl, Bibliothek-Hinzufügen und Parameteränderung funktionieren dagegen. Der Befund betrifft gezielt die Drag-Interaktion.

![Eigenschaften-Sheet verdeckt die Fläche während der Touch-Geste](./screenshots/touch-drag-390-mid.png)

### UX05-05 — Dialogfokus entkommt in den Hintergrund (P1, #79)

| Dialog | Fokus nach Öffnen | Nächste Taste | Ergebnis |
|---|---|---|---|
| Tastaturhilfe | Topbar-Hilfebutton, `inDialog=false` | Tab → „Speichern“ im Hintergrund | Fehler |
| Starter-Assistent | auslösender Button | Tab → Hilfebutton dahinter | Fehler |
| Verwerfen-Rückfrage | auslösende Vorlagenkarte | Tab → nächste Karte | Fehler |
| Mobiles Bibliothek-Sheet | Dialogcontainer initial fokussiert | Shift+Tab → „Einpassen“ dahinter | Fehler |

Escape schließt, behebt aber weder Initialfokus noch Containment. Bei `DiscardConfirm` erscheinen zusätzlich React-Warnungen `ref is not a prop` und `Function components cannot be given refs`; der vorgesehene `cancelRef` kann so nicht funktionieren.

### UX05-06 — Abgelehnter Import beschädigt Current-Storage (P1, #86)

1. Buch-Projekt mit M02 exportieren und speichern.
2. Im JSON `M02.params.sections=2.5` und Name „Fractional import“ setzen.
3. Über die Projektansicht importieren.

**Vor Reload:** Toast „Datei konnte nicht gelesen werden“, aber `os.current.v2` hat sich verändert und enthält „Fractional import“ mit `sections=2.5`.<br>
**Nach Reload:** `body.innerText=""`, weder Topbar noch Landingpage; Pageerror `Schnittteil "fach-teilung" hat eine ungültige Stückzahl (1.5).`

**Erwartet:** Ablehnung ist atomar; vorheriges Current-Projekt und Bibliothek bleiben bytegleich. Fehlerhafte Altbestände benötigen einen Recovery-Pfad statt eines leeren Dokuments.

Die vier anderen ungültigen Importe aus der ersten Sonde ließen den **unmittelbaren** Store unverändert. Dieser Reload-Nachweis zeigt, warum diese Einzelbeobachtung nicht ausreicht.

![Leere Anwendung nach Reload des abgelehnten Imports](./screenshots/invalid-import-reload-blank.png)

### UX05-07 — Kein Touch-Zugang zu Undo/Redo (P1, #119)

Bei 360 und 768 px wurden nach einer echten Änderung alle fünf Ansichten geprüft. `getByRole('button', { name: /Rückgängig|Wiederholen/ })` fand **0 sichtbare Buttons** in jeder Ansicht. Bei 1440 px sind beide vorhanden. Die Topbar-Buttons liegen in `desktop-only`; eine alternative Touch-Aktion existiert nicht.

Externe Tastatur funktioniert, ist aber kein touch-only Ersatz. Reload ist ebenfalls kein Ersatz, weil #77 dabei Arbeit verliert.

![Mobiles Projekt nach Änderung ohne sichtbare Undo-/Redo-Aktion](./screenshots/mobile-no-undo.png)

### UX05-08 — Aktives Projekt löschen erzeugt Geisterstand (P2, #80)

Nach Speichern und bestätigtem Löschen des aktiven Projekts: Bibliothek 0, `os.current.v2` weiterhin vorhanden, `saved=true`. Nach Reload erscheint dasselbe Projekt aus Current wieder, Bibliothek weiterhin 0, nun `saved=false`.

**Erwartet:** Schließen/Zurücksetzen oder ausdrücklich eine neue ungespeicherte Kopie. „Gelöscht“ und „gespeichert“ bei leerer Bibliothek ist widersprüchlich.

### UX05-09 — Storage-Fehler werden falsch oder gar nicht gemeldet (P2, #81)

Mit kontrolliert injiziertem `QuotaExceededError` aus `Storage.prototype.setItem`:

- **Duplizieren:** weiterhin eine Tabellenzeile, dennoch Toast „Dupliziert“.
- **Löschen:** Eintrag bleibt, Bestätigung schließt, kein Fehler-Toast.

Der normale Speichern-Pfad behandelt denselben Fehler dagegen ehrlich. Normale Duplikat-/Lösch-/Abbruchflüsse ohne Injektion bestanden.

### UX05-10 — NumberField ignoriert sichtbaren Entwurf bei Pfeiltaste (P2, #82)

Nach Commit von `80,6` zu 81 wird sichtbar `100` eingegeben, ohne das Feld zu verlassen. `ArrowUp` erzeugt **82 statt 101** (letzter Commit + 1).

Zusätzlich werden beispielsweise `-50` auf 20 und `999999` auf das kontextspezifische Maximum gesetzt, ohne Korrekturhinweis. Dezimalwerte erhalten dagegen einen sichtbaren Rundungshinweis; leere/ungültige Entwürfe stellen korrekt den Vorwert wieder her. Die erweiterte 201-Felder-Probe bestätigt die technischen Grenzen, ändert aber nichts an der fehlenden Kommunikation und dem Pfeiltastenfehler.

### UX05-11 — Wiederkehrende Kontrastunterschreitungen (P2, #83)

Beispiele aus axe:

- `#9a9082` auf `#fbf6ed`: **2,91:1** statt 4,5:1.
- `#9a9082` auf `#eae0cc`: **2,39:1** statt 4,5:1.
- `#fbf6ed` auf `#5f7d63`: **4,24:1** statt 4,5:1.

Node-Vorkommen der `color-contrast`-Regel, nicht deduplizierte Design-Token:

| Scan | Treffer | Scan | Treffer |
|---|---:|---|---:|
| Landing Desktop | 16 | Anleitung | 31 |
| Editor Desktop | 31 | Projekt | 20 |
| Schnittmuster | 34 | Tastaturdialog | 31 |
| Material | 40 | Mobiles Bibliothek-Sheet | 17 |

### UX05-12 — ARIA-Struktur und zugängliche Namen (P2, #84)

- `.canvas-svg` mit `role=img` kapselt fokussierbare `g[role=button]`-Module: `nested-interactive`, serious.
- Projektansicht: 10 `dt`/`dd` ohne erforderliches `dl`: `dlitem`, serious.
- Schnittmuster/Material: vier `button[role=tab]` mit unzulässigem `aria-pressed`: `aria-allowed-attr`, critical.
- Sichtbarer Text fehlt im accessible name, u. a. „Vorlagen“, „Zugeklappt“, „Streng“, „Optimieren“: `label-content-name-mismatch`, serious.

Die manuellen Tastaturbefehle funktionieren weitgehend; semantische Korrektheit und reine Tastaturbedienbarkeit sind getrennte Qualitätsmerkmale.

### UX05-13 — Browser-Suite enthält rote und falsch-grüne Assertions (P2, #85)

1. `landing.spec.ts:308`: bei 390×844 ist `illuShare=0.29990627928772257`, verlangt wird `>=0.3`. Vollsuite 111/112; gezielte Wiederholung 5/5 rot, insgesamt 6/6 identisch. Separat wurden weder Overflow noch Clipping festgestellt: primär starre Subpixel-Assertion, kein nachgewiesener Funktionsverlust.
2. `landing.spec.ts:161` und `:174`: `.lib-row` existiert in `ProjectView` nicht; Count-0-Assertions sind immer grün.
3. `acceptance.spec.ts:158`: `/nicht gespeichert|gespeichert/i` akzeptiert beide Zustände und ist tautologisch. Genau dadurch bleibt auch #118 unsichtbar.
4. `project-saved-audit.spec.ts:14`: festes Datum `15.7.2026` statt kontrollierter Zeit; kalenderabhängig falsch-negativ.

### UX05-14 — Ungültige Außenanker werden als normale Optionen angeboten (P2, #117)

Beim Buch ohne kompatible RV-Anker für M26 zeigt „Snap-on Außenbefestigung“ sieben Optionen. Auswahl von „Linke Öffnungskante · Mitte“ oder „Oberkante · Tragegriff-Mitte“ wird im Strict Mode abgelehnt: Select springt zurück, `anchorId=fore-right:center` und Hash `24944db5` bleiben unverändert. Erst der Toast erklärt den Konflikt.

Die ungültige Platzierung wird korrekt verhindert; der Fehler liegt in der vorhersehbaren Sackgassen-Bedienung. Gegenprobe: M07/M08/M19/M22–M25 ändern bei kompatiblen Alternativen `anchorId` und Hash tatsächlich.

![Ungültige Ankerauswahl mit nachträglichem Fehler-Toast](./screenshots/incompatible-anchor-options.png)

### UX05-15 — Gespeicherter Stand erscheint nach Reload als ungespeichert (P2, #118)

Direkt nach Speichern: `saved=true`. Nach Reload und nach echtem Chromium-Prozessneustart mit demselben persistenten Profil: Projekt-ID, 5 Module, `updatedAt`, Bibliothek und Hash `8cc11318` sind identisch; `past=0`, `future=0`, aber `saved=false` und Status „Nicht gespeichert“.

In der Sonde erschien keine Verwerfen-Rückfrage, weil Dirty-Navigation und Status offenbar unterschiedliche Quellen nutzen. Das ist ein Status-/Semantikfehler, kein nachgewiesener Datenverlust wie #77.

![Unverändert gespeicherter Stand nach Reload mit falschem Dirty-Status](./screenshots/restart-false-dirty.png)

## 5. Vollständige Funktionsmatrix

**Legende:** ✅ tatsächlicher Ablauf und Modellzustand bestanden · ❌ bestätigter Befund · ◐ Stichprobe/eingeschränkte Abdeckung · — nicht separat geprüft. „E2E-Test“ nennt vorhandene Suite oder temporäre Audit-Sonde; ein vorhandener Test allein ist kein Produktnachweis.

| Funktion | Desktop | Tablet | Mobile | Tastatur | E2E-Test | Status | Befund |
|---|---|---|---|---|---|---|---|
| Landing vollständig laden | ✅ | ✅ | ✅ | ✅ | `landing.spec.ts`, Audit | Bestanden; 390er Assertion separat defekt | #85 |
| 12 Grundformen anzeigen | ✅ | ✅ | ✅ | ✅ | `landing.spec.ts` | 12/12 | — |
| Grundform auswählen/initialisieren | ✅ 12/12 | ◐ Schmuck | ◐ Schmuck | ✅ Enter | `landing.spec.ts`, Audit | korrekte Defaults/Hashes | — |
| Auswahl abbrechen | ✅ | — | — | ❌ Fokus | `acceptance.spec.ts`, Audit | Modell bleibt bei Abbruch exakt; Dialogfokus defekt | #79 |
| Andere Form/Rückkehr | ✅ | ◐ | ◐ | ◐ | `landing.spec.ts`, Audit | modellerhaltend; Rename-Ausnahme | #76 |
| Browser Back/Forward | ✅ | ◐ | ◐ Sheet-History | ◐ | Audit | Projekt/Ansicht erhalten | — |
| Fünf Ansichten vorwärts/rückwärts | ✅ | ✅ | ✅ | ✅ Tasten 1–5 | `acceptance.spec.ts`, Audit | kein Hash-Verlust | — |
| Dirty-Verwerfen bestätigen/abbrechen | ✅ | ◐ | ◐ | ❌ Fokus | `acceptance.spec.ts`, Audit | normale Änderungen geschützt | #76, #79 |
| Projektwechsel ohne unbemerkten Reset | ✅ | ◐ | ◐ | ◐ | Audit | normale Änderungen mit Rückfrage; Rename ausgenommen | #76 |
| Modul auswählen/deselektieren | ✅ | ✅ Tap | ✅ Tap | ✅ Enter/Escape | `selection-sheet.spec.ts`, Audit | Auswahl und Panel synchron | — |
| Modul per Bibliothek hinzufügen | ✅ 27/27 | ◐ M01 | ◐ M01 | ◐ | `acceptance.spec.ts`, Audit | Modell, Canvas, Konstruktion synchron | — |
| Bibliothek suchen/filtern | ✅ | ◐ | ◐ Sheet | ◐ Tab | `acceptance.spec.ts`, `mobile-sheets.spec.ts` | echte Listenänderung | — |
| Modul per Maus verschieben | ✅ | — | — | — | `editor-redesign.spec.ts`, Audit | Position/Hash/Undo korrekt | — |
| Modul per Touch verschieben | — | ❌ 360/390 CDP | ❌ 360/390 CDP | — | Audit; Suite ohne echte Drag-Geste | `pointercancel`, keine Änderung | #78 |
| Freie Position/X/Y | ✅ | ◐ | ◐ Parameter | ✅ Alt+Pfeil | `editor-redesign.spec.ts`, Audit | Modelländerung nachgewiesen | — |
| Drehen | ✅ 27/27 | ◐ | ◐ | ✅ `r` | `acceptance.spec.ts`, Audit | Rotation 0→90 und Undo/Redo | — |
| Einzelduplikat | ✅ | ◐ | ◐ | ✅ `Ctrl+D` | `editor-redesign.spec.ts`, Audit | Anzahl und Hash korrekt | — |
| Mehrfachduplikat | ✅ 6→12 | — | — | ◐ `Ctrl+A/D` | Audit | vollständiges Undo/Redo | — |
| Löschen/Mehrfachlöschung | ✅ | ◐ | ◐ | ✅ Delete | `acceptance.spec.ts`, Audit | 17→15 und Wiederherstellung | — |
| Mehrfachauswahl | ✅ | — | — | ✅ `Ctrl+A` | Audit | Auswahl und Aktionen konsistent | — |
| Alle Modulparameter | ✅ 119 Felder | ◐ M01 | ◐ M01 | ❌ Pfeil-Entwurf | `number-input-audit.spec.ts`, Audit | technische Grenzen gut, UX-Fehler | #82 |
| Grundformparameter | ✅ 79 Felder | ◐ | ◐ | ◐ | `landing.spec.ts`, Audit | 12 Formen, Grenzen/Abhängigkeiten | #82 für Clamp-Kommunikation |
| Globale NZ/Stoff/Abstand | ✅ 3 Felder | ◐ | ◐ | ◐ | `acceptance.spec.ts`, Audit | Zuschnitt aktualisiert | #82 für Clamp-Kommunikation |
| Schalter/Selects/Segments | ✅ 31/21/115 | ◐ | ◐ | ◐ | Audit | alle bedienbaren Alternativen modellwirksam, eine Ausnahme | #117 |
| Zeilen hinzufügen/umbenennen/verschieben/löschen | ✅ | — | — | ◐ | Audit | Projektmodell ändert sich jeweils | — |
| Zeilenlimit 8 | ✅ | — | — | ◐ | Audit | Button deaktiviert am Limit | — |
| Sperren/Entsperren | ✅ | ◐ | ◐ | ◐ | Audit | Locked-Zustand modelltreu | — |
| Modul zurücksetzen | ✅ | ◐ | ◐ | ◐ | Audit | Defaults und abgeleitete Werte korrekt | — |
| Zoom/Einpassen | ✅ | ✅ sichtbar | ✅ sichtbar | ◐ | `canvas-toolbar-responsive.spec.ts`, Audit | Session statt Schein-Projektänderung | — |
| Raster/Snapping | ✅ | ◐ | ◐ | ◐ | Audit | Snap ein x=40, aus x=41 in Buch-Gegenprobe | — |
| Einfach/Erweitert | ✅ | ◐ | ◐ | ◐ | `editor-redesign.spec.ts`, Audit | Session/Panel korrekt | — |
| Außenanker wechseln | ✅ kompatibel | ◐ | ◐ | ◐ | Audit | kompatible Wechsel wirksam; M26-Sackgasse | #117 |
| Warnungen/Finding-Karten | ✅ | ◐ Sheet | ◐ Sheet | ◐ | `warnings-global.spec.ts`, Audit | Modellfehler sichtbar, Dismiss-Ausnahme | #64 |
| Einzel-Fix | ✅ Fix | ◐ | ◐ | ◐ | `acceptance.spec.ts`, Audit | Fix wirksam; Undo-Dismiss defekt | #64 |
| Alle automatisch beheben | ✅ | ◐ | ◐ | ◐ | Audit | 2 Errors/1 Warnung → 0/0; Undo/Redo exakt | — |
| Undo/Redo Kernaktionen | ✅ | ❌ keine Touch-Aktion | ❌ keine Touch-Aktion | ✅ | `acceptance.spec.ts`, Audit | Add/Move/Rotate/Duplicate/Delete/Parameter/Row exakt | #119 |
| Mehrfach-Undo/Redo und Redo-Invalidierung | ✅ | ❌ Touch | ❌ Touch | ✅ | Audit | 3 Schritte exakt; neue undo-fähige Aktion invalidiert Redo | #76 für Rename |
| Speichern → Undo/Redo | ✅ | ❌ Touch | ❌ Touch | ✅ | Audit | 6→5→6; Bibliothek bleibt bei gespeicherten 6 | #118 Status nach Reload |
| Ansichtswechsel → Undo | ✅ | ❌ Touch | ❌ Touch | ✅ | Audit | aus Material heraus modell-/hashtreu | #119 |
| Projektwechsel → Undo | ✅ | ❌ Touch | ❌ Touch | ✅ | Audit | neues Projekt `past=0`; kein Cross-Project-Undo | #119 |
| 30 Undo/Redo-Paare unter Last | ✅ | ❌ Touch | ❌ Touch | ✅ | Audit | Ausgangshash exakt | #119 |
| Projekt speichern/normal laden | ✅ | ◐ Projektansicht | ◐ Projektansicht | ✅ `Ctrl+S` | `acceptance.spec.ts`, Audit | Reload/Neustart erhält Daten; Status falsch | #118 |
| Echter Browser-Prozessneustart | ✅ | — | — | — | Audit Persistent Profile | ID/Module/Hash/Bibliothek erhalten | #118 |
| Ungespeicherter Reload/Schließen | ❌ | ❌ erwartbar gleicher Pfad | ❌ erwartbar gleicher Pfad | ❌ keine Warnung | Audit; Suite-Lücke | 6→5 Module ohne Dialog | #77 |
| Neues Projekt/Vorlage | ✅ | ◐ | ◐ | ◐ | `landing.spec.ts`, Audit | normale Dirty-Logik mit Ausnahmen | #76 |
| Projekt umbenennen | ❌ Header | ◐ Projektansicht normal | ◐ Projektansicht normal | ❌ Redo-Konflikt | Audit; Suite-Lücke | Projektansicht+Speichern okay; Header defekt | #76 |
| Gespeichertes Projekt duplizieren | ✅ normal | ◐ | ◐ | ◐ | Audit | zweite Zeile und unabhängige Kopie | #81 bei Quota |
| Löschen abbrechen | ✅ | ◐ | ◐ | ◐ Escape | Audit | Eintrag bleibt | — |
| Nichtaktives Projekt löschen | ✅ | ◐ | ◐ | ◐ | Audit | Bibliothek korrekt | #81 bei Quota |
| Aktives Projekt löschen | ❌ | ◐ | ◐ | ◐ | Audit; Suite-Lücke | Geisterstand nach Reload | #80 |
| JSON Export/Import valide | ✅ | ◐ | ✅ 360 Export | ◐ Dateidialog | `acceptance.spec.ts`, Audit | Roundtrip mit echter Datei | — |
| JSON alte Version migrieren | ✅ v1→v4 | — | — | — | Audit | migriertes Projekt konstruierbar | — |
| Ungültige JSON/Schema/Referenzen | ◐ | — | — | — | Audit | vier Fälle unmittelbar unverändert; Reload-Fall defekt | #86 |
| Fraktionalen Import + Reload | ❌ | — | — | — | Audit | Storage verändert, leere App | #86 |
| Quota/Speicherfehler | ❌ | — | — | — | Audit Fehlerinjektion | falscher Erfolg/stiller Fehler | #81 |
| Schnittmuster live | ✅ | ✅ Layout | ✅ Layout | ✅ Tab | `pattern-audit.spec.ts`, Audit | Teile/Hash folgen Modell | — |
| Materialliste live | ✅ | ✅ Layout | ✅ Layout | ✅ Tab | `materials-audit.spec.ts`, Audit | Mengen folgen Modell | — |
| Anleitung live | ✅ | ✅ Layout | ✅ Layout | ✅ Tab | `instructions-audit.spec.ts`, Audit | Operationen folgen Modell | — |
| SVG-Datei | ✅ | ◐ | ✅ 360 Tap | ◐ | `acceptance.spec.ts`, Audit | 16.076 Bytes, mm-Attribute, Hash | — |
| PDF-Datei | ✅ | ◐ | ✅ 360 Tap | ◐ | `acceptance.spec.ts` nur Signatur; Audit Inhalt | 21 A4-Seiten, Text/Hash vorhanden | — |
| JSON auf Mobile | — | ◐ | ✅ 360 | ◐ | Audit | echte Datei, nicht nur Toast | — |
| Dialog-Fokusmanagement | ❌ | ❌ Sheet | ❌ Sheet | ❌ | Audit; Suite-Lücke | Fokus entkommt | #79 |
| Canvas-Tastaturaktionen | ✅ | mit externer Tastatur ◐ | mit externer Tastatur ◐ | ✅ | `acceptance.spec.ts`, Audit | Enter/r/Alt+Pfeil/Delete/Ctrl+D/Ctrl+Z | — |
| Screenreader-Semantik | ❌ axe | ◐ | ◐ | ❌ Struktur | axe; Suite-Lücke | vier Regelfehlergruppen | #84 |
| Text-/Bedienkontrast | ❌ axe | ❌ gemeinsame Token | ❌ gemeinsame Token | ◐ Fokus nicht vollständig | axe; Suite-Lücke | 2,39/2,91/4,24:1 | #83 |
| Touch-Ziele | ◐ | ❌ kleine Modulziele | ❌ kleine Modulziele | — | `acceptance.spec.ts`, Audit | Sichtbarkeit allein genügt nicht | #78 |
| 60-Module-Stress | ✅ | — | — | ✅ Historie | Audit | 60 Canvas-/Projektmodule, 122 Teile, Hash stabil | — |
| Rapid Clicking/Parameter/Views | ✅ | — | — | ✅ | Audit | +12 Module, 20 Parameter, 25 View-Wechsel, Hash frisch | — |
| View-Wechsel während Drag | ✅ | — | — | ✅ | Audit | kein korruptes Modell; keine Positionsänderung nach View-Wechsel | — |

## 6. Responsive- und Touch-Nachweis

Alle acht Viewports wurden in allen fünf Ansichten vermessen. **Dokument-Overflow 0 und geclippte Bedienelemente 0** gilt für jede der 40 Kombinationen. Mobile/Tablet-Stichproben bestätigten Hinzufügen (5→6), Parametercommit (82) und Sheets; bei 360 px wurden JSON, SVG und PDF tatsächlich heruntergeladen.

| Viewport | Fünf Ansichten ohne Overflow/Clipping | Hinzufügen/Parameter | Echter Touch-Drag | Bemerkung |
|---|---|---|---|---|
| 360×800 | ✅ | ✅ | ❌ #78 | JSON/SVG/PDF Datei ✅; kein Undo #119 |
| 390×844 | ✅ | ✅ | ❌ #78 | Landing-E2E Assertion rot #85 |
| 430×932 | ✅ | ✅ Tap | — nicht separat mit CDP | kein Undo auf Touch-Layout |
| 768×1024 | ✅ | ✅ Tap | — nicht separat mit CDP | kein Undo #119 |
| 1024×768 | ✅ | Desktop-Stichprobe | — | keine Dokumentüberläufe |
| 1280×800 | ✅ | Desktop-Stichprobe | — | keine Dokumentüberläufe |
| 1440×900 | ✅ | ✅ vollständige Sonden | — | Hauptprüfviewport |
| 1920×1080 | ✅ | Desktop-Stichprobe | — | keine Dokumentüberläufe |

**Nicht aus „kein Overflow“ abgeleitet wird Touch-Tauglichkeit.** Das Sheet liegt bei einigen Messungen wenige Pixel über der nominalen Viewport-Unterkante, doch ohne geclippte Bedienelemente oder fehlgeschlagene Sheet-Aktion; daraus wurde kein zusätzlicher Fehler konstruiert. 35 von 46 interaktiven Elementen bei 360 px lagen unter einer 44-px-Empfehlung; WCAG 2.2 verlangt nicht pauschal 44 px. Als bestätigte Fehler werden nur die konkret kleinen Modulziele und die nachgewiesen scheiternde Geste geführt (#78).

## 7. Formular- und Modulabdeckung

### Numerische und nichtnumerische Felder

- **119** numerische Felder über 27 Modultypen einschließlich Positionsfeldern.
- **79** numerische Felder über alle 12 Grundformen.
- **3** globale Felder: Nahtzugabe, Stoffbreite, Mindestabstand.
- Für 198 Modul-/Grundformfelder: Unterlauf/negativ, sehr großer Wert, leer, nichtnumerisch und Dezimalwert; für die drei globalen Felder dieselben Fälle außer separatem Dezimaldurchlauf.
- Zusätzlich 31 Schalter, 21 Selects und 115 Segment-/Seitenschaltflächen mit realen Klicks und Hash-/Zustandsvergleich.
- Kontextabhängige Klemmung ist nicht immer der nominale Feld-Min/Max-Wert: Platzierung kann z. B. X/Y auf 10 mm begrenzen; abhängige Grundformmaße werden normalisiert. Dies wurde nicht vorschnell als Fehler gewertet. Der bestätigte UX-Mangel ist fehlende Korrekturkommunikation (#82).

**Modultabelle:** „Findings“ ist der kontextuelle Ausgangszustand nach Hinzufügen zum Buch und kein Testfehler. „Bestanden“ bezieht sich auf Hinzufügen, numerische Felder, Rotation und Undo/Redo; #117 bleibt separat.

| Modul | num. Felder | Schalter | Selects | Segments | Errors / Warnungen | Bestanden |
|---|---:|---:|---:|---:|---:|---|
| M01 | 6 | 0 | 0 | 5 | 0 / 1 | ✅ |
| M02 | 6 | 0 | 0 | 3 | 0 / 1 | ✅ |
| M03 | 5 | 0 | 0 | 7 | 0 / 1 | ✅ |
| M04 | 8 | 0 | 0 | 3 | 0 / 1 | ✅ |
| M05 | 5 | 0 | 0 | 3 | 0 / 1 | ✅ |
| M06 | 6 | 2 | 0 | 6 | 3 / 1 | ✅ |
| M07 | 4 | 0 | 1 | 0 | 0 / 0 | ✅ |
| M08 | 3 | 0 | 1 | 0 | 0 / 0 | ✅ |
| M09 | 4 | 0 | 1 | 5 | 0 / 1 | ✅ |
| M10 | 6 | 0 | 0 | 8 | 0 / 1 | ✅ |
| M11 | 5 | 0 | 0 | 5 | 0 / 1 | ✅ |
| M12 | 5 | 1 | 0 | 3 | 0 / 1 | ✅ |
| M13 | 4 | 1 | 0 | 3 | 0 / 1 | ✅ |
| M14 | 4 | 1 | 0 | 3 | 0 / 1 | ✅ |
| M15 | 4 | 0 | 0 | 3 | 0 / 1 | ✅ |
| M16 | 4 | 0 | 0 | 3 | 0 / 2 | ✅ |
| M17 | 6 | 0 | 0 | 5 | 0 / 1 | ✅ |
| M18 | 6 | 0 | 0 | 3 | 0 / 1 | ✅ |
| M19 | 2 | 0 | 1 | 2 | 0 / 0 | ✅ |
| M20 | 2 | 1 | 0 | 2 | 0 / 1 | ✅ |
| M21 | 5 | 0 | 0 | 8 | 0 / 1 | ✅ |
| M22 | 4 | 0 | 1 | 0 | 0 / 0 | ✅ |
| M23 | 3 | 0 | 1 | 2 | 0 / 0 | ✅ |
| M24 | 2 | 0 | 1 | 2 | 0 / 0 | ✅ |
| M25 | 3 | 0 | 1 | 2 | 0 / 0 | ✅ |
| M26 | 3 | 0 | 1 | 0 | 1 / 1 | ✅; Anker-UX #117 |
| M27 | 4 | 1 | 0 | 5 | 0 / 1 | ✅ |

### Grundform-Defaults und Initialisierung

| Form | Wesentliche Defaults | Hash |
|---|---|---|
| book | 240×200 mm, Bund 40, Radius 16 | `42c1d82d` |
| rect-zip | 110×220 mm, Bund 6, Radius 0 | `edba4069` |
| flat-pouch | 220×130 mm, Radius 16 | `856b57d7` |
| box-pouch | 220×130 mm, Boden 50, `boden=streifen` | `c0386f13` |
| round | 110×200 mm, Tiefe 70, `rvlage=laengs` | `f7374c28` |
| triangle | 72×200 mm, Schenkel 80, Tiefe 60 | `a3f56309` |
| fold-multi | 200×160 mm, Bund 30, 2 Fächer | `24092b9b` |
| roll-up | 150×300 mm, Radius 16 | `8f02e50a` |
| zip-around | 220×140 mm, Radius 24, dreiseitig | `11e2ddde` |
| flap-snap | 200×140 mm, Radius 16, runde Klappe | `5252bf87` |
| cosmetic | 180×110 mm, Tiefe 50 | `72b5301c` |
| compartment | 260×150 mm, Tiefe 60, 2 Trenner | `2d440683` |

## 8. Undo/Redo, Lifecycle und Stress im Detail

### Konsistenzkette

Die sequentielle Kette Add → Pointer-Move → Rotate → Duplicate → Delete → Parameter → Row-Add wurde nach jedem Schritt und nach Undo/Redo gegen eine frische Konstruktion verglichen. Projekt, Schnittteile, Materialien, Operationen, Findings und Hash stimmten. Drei Änderungen × drei Undo × drei Redo waren exakt; eine neue **undo-fähige** Änderung invalidierte Redo. Die Header-Umbenennung ist die bestätigte Ausnahme (#76).

`Speichern → Undo → Redo`: gespeicherter Hash `a23c6306`/6 Module → `8cc11318`/5 Module (`future=1`, Bibliothek weiterhin 6) → `a23c6306`/6 Module. Nach Projektwechsel hat das neue Projekt `past=0`; `Ctrl+Z` verändert weder dessen ID noch Hash.

### Rapid-/Fehlbedienung

- 12 schnelle reale Bibliotheksklicks: 5→17 Module.
- 20 schnelle Parametercommits: sichtbarer Endwert 68, Store-Hash = frische Konstruktion.
- 25 schnelle Ansichtskürzel: kein Projekt-Hash-Verlust.
- Mehrfachlöschung: 17→15, Undo stellt exakt `d66ded3c` wieder her, Redo den Löschstand.
- View-Wechsel während gehaltener Maus-Drag-Geste und anschließendes `pointerup`: keine inkonsistente Konstruktion; keine unbeabsichtigte Positionsänderung nach dem View-Wechsel.
- Kontrollierte Storage-Ausnahme und defekte Importe sind keine stillen Erfolge: #81 und #86.

### 60-Module-Stress

Die Grundfläche wurde für die Maximalstressprobe kontrolliert auf 600×600 mm gesetzt; danach erfolgten **60 echte Bibliotheksklicks**. Das Projekt enthielt 60 Module, das Canvas 60 Modulgruppen und die Konstruktion 122 Teile. Hash `efa1cea3`; die 53 Errors/3 Warnungen sind die bewusst überfüllte Konfiguration, nicht als Performancefehler interpretiert.

![60-Module-Stresszustand](./screenshots/stress-60-modules.png)

## 9. Performancewerte

Alle Werte sind lokale Headless-Läufe ohne reales Gerät, Netzwerkshaping oder thermische Bedingungen. Sie sind Messwerte dieser Umgebung, keine Web-Vitals- oder Gerätegarantie.

| Messung | n | Min | Median | p95 | Max | Einheit |
|---|---:|---:|---:|---:|---:|---:|
| Modul hinzufügen bei 60-Module-Aufbau | 60 | 44,3 | 121,6 | 247,7 | 261,0 | ms |
| frische Konstruktion bei 60 Modulen | 12 | 21,0 | 22,3 | 24,7 | 24,7 | ms |
| Undo bei 60 Modulen | 30 | 66 | 79 | 118 | 124 | ms |
| Redo bei 60 Modulen | 30 | 70 | 81 | 114 | 116 | ms |

Weitere Einzel-/Bereichswerte:

- Fünf Ansichtswechsel unter Last: **178–367 ms**, Projekt-Hash jeweils `efa1cea3`, Overflow 0.
- Speichern des 60-Module-Stands: **222 ms**; Current 10.972 Bytes, Bibliothek 11.079 Bytes.
- Reload dieses gespeicherten Stands: **418 ms**, weiterhin 60 Module und gleicher Hash; Historie startet erwartungsgemäß bei 0.
- Entwicklung kalt: DOMContentLoaded 317,2 ms, Load 325,7 ms, First Paint 328 ms; 54 Ressourcen/9,55 MB Transfer.
- Entwicklung warm: DOMContentLoaded 89,2–116,6 ms. FCP wurde nur in einem Lauf mit 272 ms aufgezeichnet und deshalb nicht als Serie ausgewiesen.
- Produktion kalt: DOMContentLoaded/Load **143,6 ms**, 12 Ressourcen, 434.409 Bytes Transfer.
- Produktion warm: DOMContentLoaded **39,9–54,0 ms**, Load **40,0–54,3 ms**. In der Produktionsnavigation lag kein FCP-Eintrag vor; es wird keiner erfunden.

## 10. Export- und Produktionsnachweis

Der Produktions-Smoke umfasste Grundform, Modul, fünf Ansichten, Speichern/Reload und Download ohne Konsolenfehler.

**Detaillierte PDF-Stichprobe (Schmuck-Organizer, Produktion):**

- Datei `schmuck-organizer_schnittmuster.pdf`, 22.452 Bytes, `%PDF-1.7`, `%%EOF`.
- **21 Seiten**, alle **595,28×841,89 pt (A4)**; Toast nennt ebenfalls 21 Seiten.
- 6.967 extrahierbare Textzeichen.
- Metadata: Title „Schmuck-Organizer“, Producer/Creator „Organizer Studio“.
- Textnachweise: Projektname, 240/200 mm, Material, Zuschnitt, Stoffbreite 1400/Nutzbreite 1372 mm, Anleitung und Konstruktions-Hash `8cc11318`.
- Kalibrierhinweis „Auf 100 % drucken“ und 50×50-mm-Kontrollmaßstab vorhanden.
- Mobile 360-px-Datei: 22.448 Bytes, ebenfalls 21 Seiten. Abweichende Bytes zwischen getrennten Exportläufen wurden nicht als Determinismusnachweis verwendet.
- Mobile SVG-Datei: 16.076 Bytes, `width="1440mm"`, `height="687mm"`, Kommentar mit Hash `8cc11318`.

Die erste Produktions-Rundform-PDF war 11.833 Bytes groß und bestand die Signaturprüfung; die inhaltliche Aussage oben bezieht sich ausdrücklich auf die separat erzeugte Schmuck-Organizer-PDF. Diese Prüfung belegt technische Datei-/Inhaltskonsistenz, nicht die physische Maßhaltigkeit eines tatsächlich gedruckten Blatts.

## 11. Grenzen und nicht geprüfte Aussagen

- **Firefox und WebKit/Safari:** nicht geprüft. Offizielle Playwright-Downloads scheiterten in der Sandbox mit `ECONNRESET`; das ist Infrastruktur, kein Produktbefund. Alle „Desktop“-/„Mobile“-Ergebnisse beziehen sich auf Chromium.
- **Physische Geräte:** keine reale iOS-/Android-Hardware, keine echten Browser-Neustarts auf diesen Geräten. Touch wurde per CDP in Chromium erzeugt.
- **Screenreader:** kein NVDA/JAWS/VoiceOver/TalkBack-Output. axe und manuelle Tastaturproben ersetzen keinen Screenreader-Test.
- **Kontrast:** automatisierte Regeln plus konkrete Farbwerte; keine vollständige manuelle Prüfung jedes Zustands/jeder Illustration.
- **Druck:** keine physische Druckausgabe, keine Nachmessung auf Papier und keine Browser-Druckdialoge auf echten Geräten.
- **Performance:** lokale Headless-Werte, keine reale Netzlatenz, CPU-Drosselung, Energie-/Speicheranalyse über lange Sessions oder reale Geräte.
- **Browser-Schließen:** Reload und echter Chromium-Prozessneustart wurden geprüft; die Betriebssystem-/Browser-abhängige Darstellung nativer `beforeunload`-Dialoge kann außerhalb Chromium abweichen. In Chromium fehlte die Warnung nachweislich.
- **Mobile Vollmatrix:** alle Layouts und zentrale Stichproben sind belegt, aber nicht jede der 27 Modulaktionen auf jedem Viewport. Fehlpunkte sind in der Matrix mit ◐/— markiert.
- **Andere Fachaudits:** Konstruktions-, Material-, Nesting- und Operationslogik wurden nur soweit geprüft, wie sie für Nutzerflüsse und Konsistenz nötig waren. Dieser Bericht beansprucht keine erneute Vollvalidierung aller parallel geführten Spezialaudits.

## 12. Priorisierte Abnahmereihenfolge

Vor einer erneuten UX-Freigabe sollten mindestens folgende Nutzerpfade geschlossen und mit Modell- statt Toast-Assertions belegt werden:

1. **Datenintegrität:** #86 atomarer Import + Recovery, #77 ungespeicherter Reload, #76 Rename/Historie.
2. **Touch-Kernbedienung:** #78 echte Drag-Geste und #119 sichtbares Undo/Redo auf Mobile/Tablet.
3. **Fehlersichtbarkeit und Bedienbarkeit:** #64 Dismiss/Undo sowie #79 Dialogfokus.
4. **Zustandswahrheit:** #80, #81 und #118; keine widersprüchlichen gespeichert/gelöscht-Zustände.
5. **Verständliche Eingaben und valide Optionen:** #82 und #117.
6. **Zugänglichkeit und verlässliche Regressionstests:** #83, #84, #85.

Erst danach sollte derselbe End-to-End-Lebenszyklus erneut in Chromium **und** mindestens Firefox/WebKit sowie auf physischer Touch-Hardware abgenommen werden.
