# Audit 06.3 — Browser, Persistenz und Arbeitsabläufe

**Basis:** `d9c1fb549b5ebed6e7c430b0c1350cf6b9750444` · **Datum:** 2026-12-02
**Browser:** Chromium 158, reale DOM-/Storage-/Download-/Druckaktionen
**Modus:** Keine Produktiv- oder Teständerung.

## 1. Ergebnisübersicht

Die wichtigsten Standardwege sind erreichbar und die vorhandene Suite ist fast grün. Dieses Grün deckt jedoch mehrere schwerwiegende Zustandsübergänge nicht ab:

1. Ein abgelehnter Import kann dennoch den persistenten Current-Stand ersetzen und den nächsten Start leer rendern.
2. Ein fachlich veränderter Anleitungsschritt bleibt abgehakt.
3. Warnungs-/Fixzustände und Exportfreigabe sind keine einheitliche Identität.
4. Downloads und Druck funktionieren technisch, liefern aber semantisch unterschiedliche Dokumente.

**Release-Urteil: NO-GO**, insbesondere wegen #86/#67 und der bereits offenen Datenverlust-/Fixpfade #64/#76/#77.

## 2. Playwright-Gesamtlauf

| Ergebnis | Wert |
|---|---:|
| Gesammelte Tests | 112 |
| Bestanden | **111** |
| Fehlgeschlagen | **1** |
| Fehler | `landing.spec.ts`, Viewport 390×844 |
| Messwert | `illuShare = 0.29990627928772257`, erwartet `>=0.3` |

Der vollständige Lauf wurde beendet; das Ergebnis stammt nicht aus einem Bash-Timeout. Der Fehler liegt nur 0,00009372071227743 unter der starren 0,3-Grenze. Horizontaler Überlauf oder Funktionsverlust wurde daraus nicht abgeleitet. #85 enthält den Grenztest sowie unabhängig bestätigte schwache Assertions:

- `.lib-row`-Count 0 auf nicht vorhandenem Selektor;
- Dirty-Test akzeptiert `/nicht gespeichert|gespeichert/i` und damit jeden Normalzustand;
- kalenderabhängiges festes Datum;
- Retry-Gate kann einen zunächst roten Test grün werden lassen.

**Bewertung:** Die Suite ist nützlich, aber kein ausreichender Releasebeweis für Datenintegrität und Exportsemantik.

## 3. Schwerer Import-/Persistenzfehler — M-27 / #67 / #86

### 3.1 Reproduktion

Ausgangspunkt ist ein schema-konformes Projekt, bei dem ein M02-Parameter auf `sections=2.5` geändert wurde. Diese Verletzung der Ganzzahl-/Feldgrenze wird von der allgemeinen Projektvalidierung nicht erkannt.

1. Datei über den echten Importdialog auswählen.
2. UI meldet: **„Datei konnte nicht gelesen werden“**.
3. `localStorage['os.current.v2']` auslesen.
4. Seite neu laden.

### 3.2 Beobachtung

Vor Reload enthält `os.current.v2` dennoch:

- Projektnamen **„Fractional import“**;
- das importierte Modul mit `sections=2.5`;
- den neuen Current-Datensatz statt des geschützten vorherigen Zustands.

Nach Reload:

- `body.innerText` ist leer;
- keine Topbar, keine Landingpage;
- Pageerror mit `NestingGeometryError`;
- konkrete Meldung: **`Schnittteil "fach-teilung" hat eine ungültige Stückzahl (1.5).`**

Die Oberfläche beschreibt den Import also als nicht gelesen, obwohl sie ihn bereits dauerhaft aktiviert hat.

### 3.3 Ursache

`store.ts:importProject` ruft `applyFreshProject` beziehungsweise dessen Persistenz auf, bevor die vollständige Konstruktion erfolgreich ist. `validateProject` prüft Parameter nur generisch, nicht gegen die jeweiligen Feldverträge `min/max/step` und Ganzzahligkeit. Beim erneuten Laden erreicht der ungültige Wert die Stückzahlberechnung; ein fehlender fachlicher Recovery-/Error-Boundary-Pfad lässt das Dokument leer.

### 3.4 Recovery-Grenze

Ein separater, frischer Reload mit ausreichender Wartezeit bestätigte:

1. beschädigter Current-Datensatz → leerer Body;
2. manuelles `localStorage.removeItem('os.current.v2')`;
3. Reload → Landingpage sichtbar, Projekt wieder wählbar.

Damit ist **manuelle Recovery möglich**, aber keine Anwendungs-Recovery vorhanden. Die frühere 400-ms-Beobachtung `recoveredAfterClear=0` wird nicht als Beweis verwendet.

### 3.5 Akzeptanz

- Import validiert Felddefinitionen und konstruiert in einem temporären Kandidaten.
- Erst nach Erfolg werden Current-Storage und Bibliothek atomar ersetzt.
- Ablehnung verändert weder Projekt, Dirty-Historie noch Storage.
- Bestehende beschädigte Datensätze erhalten Quarantäne, Fehlermeldung und Export/Löschen/Zurücksetzen statt Blank Screen.
- Regressionstests über echten Dateiimport, Reload und vorherigen Storage-Inhalt.

## 4. Checkliste verändert ihre Aussage nicht — M-42 / #109

### Reale Browserfolge

1. Leeres Buch mit M01 öffnen.
2. In der Anleitung den Schritt mit **„Höhe 70 mm“** abhaken.
3. M01-Höhe auf **90 mm** ändern.
4. Zur Anleitung zurückkehren.

Beobachtung:

| Zustand | Schritt 5 | Abgehakt |
|---|---|---|
| vor Änderung | `Fach mit Steppstich aufheften (Höhe 70 mm …)` | ja |
| nach Änderung | `Fach mit Steppstich aufheften (Höhe 90 mm …)` | **weiterhin ja** |

Der Fortschrittsschlüssel enthält Projekt-ID und Operations-ID, nicht den relevanten Operationsinhalt oder die Projektrevision. Die ID bleibt stabil, obwohl der auszuführende Arbeitsauftrag geändert wurde.

**Erwartung:** Geänderte Schritte werden zurückgesetzt oder als veraltet markiert; unveränderte Schritte behalten nach Möglichkeit ihren Status. Undo/Redo und Reload benötigen denselben Vertrag.

## 5. Fix-, Dismiss- und Hashidentität

### 5.1 Bestehende bestätigte UI-Befunde

- **#64:** Nach Fix → Undo kann ein zurückkehrender globaler Fehler in der Warnliste ausgeblendet bleiben, während Modell und Export ihn wieder enthalten.
- **#70:** „Alle beheben“ meldet nur angewandte Fixes, nicht verbleibende Fehler.
- **#66/#68:** Fixes werden nicht zuverlässig gegen ihr Ziel-Finding nachvalidiert und können an Feldgrenzen wirkungslos werden.

Diese Befunde wurden im Audit mit Codepfaden und Kern-/Storesonden abgeglichen; die bereits vorhandenen realen UI-Reproduktionen wurden nicht als neue, unabhängig wiederholte Browserläufe gezählt.

### 5.2 Neue Lock-/Hashpräzisierung — M-68 / #94

Die korrigierte Sonde sperrt tatsächlich das zweite Modul:

| Zustand | Hash | V-G-21-Fixziel |
|---|---|---|
| B ungesperrt | `573c6105` | B bei `x=90,y=20` |
| B gesperrt | `573c6105` | A bei `x=100,y=10` |

Der Lockzustand beeinflusst somit das Fixverhalten, fehlt aber in der Projektidentität. Die Sonde beweist nicht nur einen gleichen Hash, sondern den funktional relevanten Zielwechsel.

### 5.3 Dismiss-Identität — M-40 / #116

`findingKey` enthält `JSON.stringify(values)`. Die Struktur erklärt mögliche Identitätswechsel bei jeder Wertänderung. Eine produktive Mindestfixture, in der eine wirklich irrelevante Nebenänderung eine dismissierte Warnung sichtbar zurückholt, wurde nicht isoliert. Status deshalb **SUSPECTED**, nicht mit #75 gleichgesetzt.

## 6. Weitere Persistenz- und Editorpfade

Folgende Befunde bleiben aktuell und sind bereits separat erfasst:

| Bereich | Befund | Issue |
|---|---|---|
| Ungespeicherte Arbeit | Reload/Schließen ohne Warnung verliert Änderungen | #77 |
| Gespeicherter Stand nach Reload | Unverändertes Projekt erscheint fälschlich als „Nicht gespeichert“ | #118 |
| Projektname | Header-Umbenennung umgeht Dirty-Historie und Redo-Verzweigung | #76 |
| Aktives Projekt löschen | Widersprüchlicher Geisterstand | #80 |
| Speicherfehler | Duplizieren/Löschen melden Fehler nicht ehrlich | #81 |
| Projektbibliothek | Mehr als 30 Projekte werden still gekürzt | #104 / M-43 |
| Einfügen | Standardmodul kann sofort ungültigen Zustand erzeugen | #106 / M-30 |
| Freie Platzierung | Felder und Platzierungsmaschine akzeptieren unterschiedliche Minima | #106 / M-39 |

Diese Liste ist eine Konsolidierung, keine Behauptung, jede dieser Browserproben sei in Audit 06 erneut ausgeführt worden. Alle beziehen sich auf denselben Basiscommit; neue Kernbefunde sind davon kenntlich getrennt.

## 7. Export- und Druckinteraktion

Die echten Download- und Druckpfade wurden erfolgreich ausgelöst. Das positive Ergebnis „Datei erzeugt“ ist von der inhaltlichen Bewertung zu trennen:

- UI-SVG enthält rohe IDs und weniger Markierungen als der Standalone-Export (#87).
- Browser-PDF enthält Zusatzseiten und überlaufende Abschnitte (#99).
- UI-PDF besitzt eigene Seitenzahl, Modulkappung, Warnungs- und Unicodeprobleme (#97/#100/#101).
- Gleiche Konstruktion erzeugt nicht dieselben PDF-Bytes (#98).

Details und vollständige Seitenzuordnung stehen in `02-geometry-export-print.md`.

## 8. Nicht behauptete Browserbefunde

- **Keine reale FPS-Freigabe oder -Messung:** #107 belegt den Vollkonstruktionspfad und Node-Kosten, keine gemessene Browser-Framerate.
- **Keine Touch-/A11y-Neuauswertung:** #78/#79/#82/#83/#84 bleiben bestehende offene Findings; Audit 06 erhebt keinen neuen Deckungsanspruch.
- **Keine Cross-Browser-Aussage:** Druck- und Storageproben liefen in Chromium, nicht in Firefox/Safari.
- **Keine physische Recoverygarantie:** Getestet wurde das manuelle Entfernen genau des beschädigten Current-Keys, nicht jede mögliche Storage-Korruption.
- **Keine Schlussfolgerung aus dem Landingpage-Grenzwert allein:** Der Subpixeltest ist rot, ein funktionaler Verlust ist nicht belegt.

## 9. Erforderliche Workflow-Regressionstests

1. Import-Atomarität: alter Current-Stand bleibt bei jedem Ablehnungsgrund erhalten.
2. Reload-Recovery für bestehende beschädigte Datensätze.
3. Checklistenrevision bei Text-/Parameter-/Reihenfolgeänderung.
4. Fix → Undo → Redo mit identischer Warnsicht und Exportfreigabe.
5. Lockwechsel mit Hash-/Fixzielprüfung.
6. Dirty-Schutz für Änderungen, Umbenennung, Reload und Schließen.
7. 31 Projekte ohne stillen Datenverlust.
8. Reale Browser-PDF-Inhaltszuordnung statt nur Dateiexistenz und Seitenzahl.
