# FINAL INDUSTRIAL READINESS AUDIT — Sew (Organizer Studio)

**Auditdatum:** 2026-12-05/06 (UTC) · **Prüfobjekt:** `d52430b` (Merge PR #130, `main`) plus Arbeitsbranch `arena/e9b4a78a-sew` (PR #131)
**Rolle:** unabhängiger Principal QA / Senior UX / Reliability Architect / Release Manager
**Modus:** lesend gegenüber `main`; alle Änderungen ausschließlich auf dem Branch, kein Selbst-Merge.
**Sprache:** Deutsch (Produkt und Dokumentation).

**Prüfumgebung:** Chromium 158.0.8127.0 (Serverless-Build, headless), Node 22.22.3, Vite 8.4.0, Vitest 4, Playwright 1.65.
**Viewports:** 360×800 · 390×844 · 430×932 · 768×1024 · 1024×768 · 1280×800 · 1440×900 · 1920×1080.
**Eingeschränkungen der Umgebung:** Nur Chromium verfügbar (kein Firefox/WebKit — Browser-Download-CDN blockiert); keine echten Screenreader (NVDA/JAWS/VoiceOver) — geprüft wurden Fokusführung, ARIA-Baum und axe-core; kein echtes iOS/Android-Gerät — Touch über emulierte Pointer-Events.

**Verdikt-Vokabular:** ausschließlich `PASS` / `PASS WITH LIMITATIONS` / `FAIL` / `NOT VERIFIED`.
**Befundstatus:** ausschließlich `FIXED` / `OPEN` / `PARTIALLY FIXED` / `NOT REPRODUCIBLE` / `DISPUTED` / `NOT VERIFIED`.

---

## 1. Gesamtbewertung

| Bereich | Verdikt | Begründung in einem Satz |
|---|---|---|
| Technische Architektur | **PASS** | Reine, deterministische Kernmodule ohne React/Zeit/Zufall; Schichtung Core→State→UI hält. |
| Konstruktions-Engine | **PASS WITH LIMITATIONS** | Deterministisch, invariantensicher, aber mehrere bekannte Fachdefekte in Teilgeometrie/Material bleiben offen (#88, #89, #114). |
| Alle 12 Grundformen | **PASS WITH LIMITATIONS** | Alle 12 konstruieren mit eindeutigen Hashes und 0 Laufzeitfehlern; Regelwerk greift korrekt. |
| Modulbibliothek (27 Module) | **PASS WITH LIMITATIONS** | Alle Module einfügbar; Default-Maße einzelner Module (M06) erzeugen auf Standard-Größen sofort Fehler (M-30). |
| Persistenz / Undo | **PASS WITH LIMITATIONS** | Draft + `beforeunload` + Recovery + atomarer Undo funktionieren; Zurück-Pfeil ohne Hinweis (#132, P3). |
| Exporte (JSON/SVG/PDF/HTML) | **PASS WITH LIMITATIONS** | Alle Pfade erzeugen valide Dateien mit sprechenden Namen; Pagination-Divergenz (#99, P1) bleibt offen. |
| Barrierefreiheit | **PASS WITH LIMITATIONS** | axe-core 0 Verstoß-Typen über 8 Scans; keine Screenreader-/Firefox-Verifikation. |
| Mobile / Touch | **PASS WITH LIMITATIONS** | Touch-Drag, Undo-Pille, Sheets funktionieren bei 360/390/768; keine echte Geräteprüfung. |
| Performance | **PASS** | Drag-Konstruktion von ~112 ms auf 20,6 ms (Chromium) ohne Genauigkeitsverlust. |
| Sicherheit | **PASS WITH LIMITATIONS** | Kein `eval`, kein Netzzugriff, Ausgabe escaped; keine externen Pen-Tests. |
| Physische Abnahme | **NOT VERIFIED** | Kein Nähgerät, kein Stoff — vollständig offen (§13). |

**Gesamturteil: NO-GO für „industrielle Freigabe".**
Nicht wegen der Engine — die ist in den geprüften Pfaden stabil — sondern wegen **9 offener P1-Befunde** (Fachlogik, Export-Pagination, Anleitung, Materialherkunft) und der vollständig fehlenden physischen Abnahme. Der Branch verbessert die Lage messbar (4 reproduzierte Befunde behoben/geschlossen, 1 P1 auf P3 korrigiert), erzeugt aber noch keine belastbare Freigabegrundlage.

---

## 2. Technische Architektur

**Aufbau (verifiziert im Code, nicht aus Dokumentation übernommen):**

- `app/src/core/*` — reine Funktionen: `forms` (12 Grundformen), `module-geometry`/`industrial`/`parametric` (Modulgeometrie), `modules` (27 Module + Regeln), `construction` (Projekt → `Construction`), `fixes` (Regel → Reparatur), `evaluation` (Score/Grade/Exportfreigabe), `nesting`, `export`/`pdf`, `placement` (freie 2D-Platzierung), `invariants` (18 Invarianten).
- `app/src/state/store.ts` — Zustand-Store, eine Schreib-API, Memo über Projekt-Hash, Draft-Persistenz.
- `app/src/ui/*` — React 18; Ansichten Editor/Schnittmuster/Material/Anleitung/Projekt.
- `app/src/i18n/de.ts` — ein Sprachkatalog, `t()` mit Platzhaltern und Pluralregel.

**Bewertete Eigenschaften:**

| Eigenschaft | Nachweis | Verdikt |
|---|---|---|
| Determinismus | `construct()` zweimal → identischer `projectHash` (Test + Stichprobe) | PASS |
| Reinheit | Keine Netz-, Zeit- oder Zufallsabhängigkeit im Core | PASS |
| Invarianten | `checkConstructionInvariants` (INV-01…INV-18) in Tests und im Dev-Build | PASS |
| Typstrenge | `tsc --noEmit` 0 Fehler | PASS |
| Fehlerbehandlung | `ErrorBoundary` um jede Route; Import über Zod-Validierung | PASS WITH LIMITATIONS |

**Anmerkung:** Die Architektur ist die Stärke des Produkts. Die offenen Befunde liegen fast vollständig in der **Fachlogik** (was berechnet wird) und in der **Oberflächensprache** (was dem Nutzer versprochen wird) — nicht im Aufbau.

---

## 3. Alle Engines (Geometrie, Parametrik, Regeln, Fixes, Material, Nesting, Anleitung, Export)

| Engine | Verdikt | Nachweis und Grenzen |
|---|---|---|
| Geometrie (Formen, Netze, Schnittteile) | PASS WITH LIMITATIONS | 324 Form×Modul-Kombinationen konstruieren deterministisch; offene Fachbefunde #88 (Falzkante), #114 (Nahtfeld über Panelgrenze), #108 (Eckenradius). |
| Parametrik (Kapazität, Abmessungen) | PASS WITH LIMITATIONS | #122 (M02/M12 gerundeter Pitch) **FIXED** und mit ~3.900 Kombinationen gegengeprüft; offen bleiben #89 (divergente Modelle M07/M08), #92 (M02-Steg wirkungslos), #111 (V-G-26 Typkonstante). |
| Regelwerk (Findings) | PASS WITH LIMITATIONS | 30+ Regeln mit Fix; offene Fehlklassifikationen #90 (M21 Rotationsachse), #93 (V-G-25 global unterdrückt), #110 **FIXED** (V-G-20 nutzt echte Nutzbreite). |
| Fix-Engine | PASS WITH LIMITATIONS | Jeder `error` hat maschinenlesbaren Fix (Property-Test); offen: #64/#116 (Dismiss-Identität), #66-Klasse (Fix-Nachvalidierung). |
| Materialberechnung | FAIL | #96 (Berechnungsgrundlage/Provenienz/Kaufhinweise verworfen, P1), #102 (Flächenbilanz nicht nachrechenbar), #123 (M17 Netzstoff → Vinyl-Zuschnitt). Zusätzlich: Mengen sind bewusst `estimated` (INV-18) — das ist korrekt, die Herkunft ist es nicht. |
| Nesting / Zuschnittplan | PASS WITH LIMITATIONS | Ganzzahl-mm, deterministisch, jeder Schnittplan nennt die belegte Höhe; #103 (zusätzliches Teil kann Kaufmenge senken, P3). |
| Anleitung | PASS WITH LIMITATIONS | Phasenordnung korrekt, Schritte azyklisch; #95 **FIXED** (instanzgenau, geprüft M06×6); #113 (noteKey ohne Konsument) und #99 (Pagination) offen. |
| Export (JSON/SVG/HTML/PDF) | PASS WITH LIMITATIONS | JSON/SVG/HTML im Browser geladen und validiert; #112 **FIXED** (Dateinamen mit Form/Maß/Datum); #97 (WinAnsi), #98 (PDF-Metadaten), #99 (Pagination), #100 (Warnungszahl), #101 (14-Modul-Schnitt) offen. |

---

## 4. Alle 12 Grundformen

**Methode:** jede Form über die Landingpage geöffnet, Statusbar ausgelesen (Hash, Score, Teile, Modulzahl), zusätzlich M01+M06+M11 eingefügt, Exportstatus geprüft. Browser: Chromium, 1440×900.

| # | Grundform | Hash (leer) | Teile (leer) | Nach Modul-Zugabe | Verdikt |
|---|---|---|---|---|---|
| 1 | Klappmäppchen (Buch) | `42c1d82d` | 2 | 3 Module / 8 Teile / Fehler durch M06-Default (M-30) | PASS WITH LIMITATIONS |
| 2 | Klassisches RV-Federmäppchen | `edba4069` | 2 | 3 Module / 8 Teile / 5 Fehler | PASS WITH LIMITATIONS |
| 3 | Flaches Längs-Etui | `856b57d7` | 2 | 3 / 10 / 5 | PASS WITH LIMITATIONS |
| 4 | Volumen-Etui | `c0386f13` | 2 | 3 / 12 / 5 | PASS WITH LIMITATIONS |
| 5 | Rundes/Zylindrisches Mäppchen | `f7374c28` | 2 | 3 / 12 / 5 | PASS WITH LIMITATIONS |
| 6 | Dreiecks-Mäppchen | `a3f56309` | 2 | 3 / 12 / 6 | PASS WITH LIMITATIONS |
| 7 | Klappbares Mehrfach-Mäppchen | `24092b9b` | 2 | 3 / 13 / 3 | PASS WITH LIMITATIONS |
| 8 | Rollmäppchen | `8f02e50a` | 2 | 3 / 8 / 0 (Score 85/C) | PASS |
| 9 | Rundum-RV-Etui | `11e2ddde` | 2 | 3 / 10 / 3 | PASS WITH LIMITATIONS |
| 10 | Überschlag-Etui | `5252bf87` | 2 | 3 / 11 / 3 | PASS WITH LIMITATIONS |
| 11 | Kompaktes Kosmetik-Etui | `72b5301c` | 2 | 3 / 12 / 5 | PASS WITH LIMITATIONS |
| 12 | Mehrkammer-Etui | `2d440683` | 2 | 3 / 16 / 3 | PASS WITH LIMITATIONS |

**Beobachtung (unverändert gültig):** Jede **leere** Grundform ist mit 81/B als „Nähbar mit Hinweisen" bewertet und **exportgesperrt**, weil kein Verschluss vorhanden ist (V-G-10). Das ist fachlich korrekt und wird in der Oberfläche erklärt. Wer eine Grundform wählt und sofort exportieren will, bekommt eine Sperre mit Fix-Vorschlag („Verschluss hinzufügen") — kein stiller Fehler.

**Grenze dieser Tabelle:** Die Zahlen belegen, dass alle Formen *konstruieren*; sie belegen **nicht**, dass die Zuschnitte physisch zusammenpassen (§13).

---

## 5. Alle Module (Parameter, Grenzen)

**Methode:** Bibliothek (27 Einträge erreichbar), Einfügen, Parametervalidierung, Kapazitätsableitung, Regelabgleich.

| Befund | Status | Nachweis |
|---|---|---|
| Bibliothek vollständig erreichbar (27 Module) | FIXED (Altbestand) | `.lib-item[data-module-id]` = 27; Einfügen M01: 0→1 Modul, Score 81→89 |
| M02/M12 Kapazität vs. Breitenregel | **FIXED** | 4 Issue-Fälle reproduziert → `fits=false`; Sweep 2.600 + 1.224 Kombinationen, **0 Widersprüche** |
| M04 Footprint vs. Schnittteil (#89) | OPEN | `{140,8}` → `fits=false`, V-M04-01 — Regel greift, Modell bleibt divergent (P1) |
| M06 Default-Höhe 214 mm > 180 mm nutzbar (M-30) | OPEN | 240×200 + M06 ⇒ V-G-13, V-G-14, V-M06-02 (3 Fehler); blockiert korrekt, aber vorhersehbar |
| M02-Steg ohne Wirkung im Zuschnitt (#92) | OPEN | Code-Nachweis: `steg` fließt nicht in Trennstreifen ein |
| M17 Netzstoff → Vinyl (#123) | OPEN | Materialwahl ändert Zuschnitt-/Einkaufsart nicht |
| X/Y-Felder mit falschen Grenzen (#106/M-39) | **FIXED** | Browser: min 10 / max 111 statt 0/220; Eingabe 0 → 10, 0 neue Hinweise |
| Außenbefestigung mit ungültigen Ankern (#117) | **FIXED** | Browser: kein Select, erklärender Hinweis bei Buch + M26 |
| V-G-26 Freiraum typkonstant (#111) | OPEN | Code-Nachweis: `accessClearanceTopMm` unabhängig von Parametern |
| M21 Rotationsachse (#90) | OPEN | P1, blockiert passende Layouts |

**Verdikt:** PASS WITH LIMITATIONS — die Interaktion ist sicher (blockiert statt still falsch), die Fachmodelle mehrerer Module sind noch nicht konsistent.

---

## 6. Regression (gegenüber den Vorphase-Audits)

**Vorgehen:** Jeder Befund aus Master-Audit (M-01…M-72) und den Nachaudits wurde gegen `d52430b`/Branch geprüft — per Code-Nachweis, Unit-Test und/oder Browser-Reproduktion. Kein Befund gilt allein deshalb als erledigt, weil ein PR gemerged oder ein Issue geschlossen ist.

### 6.1 Auf diesem Branch behoben (mit Nachweis)

| Befund | Issue | Nachweis | Status |
|---|---|---|---|
| Drag-Konstruktion O(n²) | #107 / M-45 | `construct` 12,9→6,4 ms; Drag-Bewertung 118,6→41,2 ms (vite-node), 112→20,6 ms (Chromium); A/B bit-identisch | **FIXED** |
| Sheet überlagert Touch-Drag | #78 | 360/390/768: Sheet-Zahl nach Drag = 0; Tap öffnet weiter | **FIXED** |
| Undo/Redo mobil unerreichbar | #119 | Pille sichtbar bei 390/768, `display:none` bei 1440; Label „1 Schritt"/„0 Schritte"; Undo stellt `translate(10,10)` wieder her | **FIXED** |
| Fokusfalle in Dialogen | #79 | 15×Tab im Shortcuts-Dialog bleibt drin; Shift+Tab im Sheet bleibt; Esc → Fokus auf Auslöser; DiscardConfirm `alertdialog` + Trap | **FIXED** |
| Kontrast/ARIA/Tabellen | #83 | axe-core: 0 Verstoß-Typen über 360/390/768/1440/1920 × Landing/Editor/Shortcuts/Warnungen | **FIXED** |
| Ungültige Ankeroptionen | #117 | Browser: nur kompatible Anker; ohne Treffer erklärender Hinweis | **FIXED** |
| X/Y-Feldgrenzen | #106 (M-39) | s. §5 | **FIXED** |
| M02/M12 Pitch | #122 | s. §5, Sweep | **FIXED** |
| Dateinamen ohne Form/Maß/Datum | #112 | `…_schnittmuster_book-240x200-2026-12-06.svg`, `…_anleitung_….html`, `…_projekt.json` | **FIXED** |
| Arbeitsschritte nicht instanzgenau | #95 | M06×6 → 3 Ops je Instanz, `moduleId`-Referenzen | **FIXED** |
| V-G-20 mit 900 mm statt Nutzbreite | #110 | Code: `usableW = matPlan.usableWidthMm` in Entscheidung und `values` | **FIXED** |
| Eingabe 0 mm wird beworben | #106 (M-30-Teil) | bereits blockiert; Feldfix s. o. | **FIXED** |

### 6.2 Offen (unverändert reproduzierbar) — mit Schweregrad

| P | Issue | Kurzfassung |
|---|---|---|
| P1 | #88 | Falzkanten/Umschlagseite widersprechen Netzkasten |
| P1 | #89 | Anzeige/Kapazität/Regeln nutzen divergente Modelle (M07/M08) |
| P1 | #90 | M21 validiert Rotationsachse falsch |
| P1 | #91 | Außenmodul: Vorschau, Anker, Anleitung nicht deckungsgleich |
| P1 | #96 | Material: Grundlage/Provenienz/Kaufhinweise verworfen |
| P1 | #99 | HTML/UI-PDF/Browser paginieren unterschiedlich |
| P1 | #113 | `noteKey` ohne sichtbaren Konsumenten |
| P2 | #92 #93 #97 #98 #100 #101 #102 #106(T3) #114 #123 | Steg, V-G-25, WinAnsi, PDF-Bytes, Warnzahl, 14-Modul-Schnitt, Flächenbilanz, Zeilenlöschung, Nahtfeld, M17 |
| P3 | #103 #105 #107(Rest) #108 #111 #115 #132 | Nesting-Kante, i18n-Reste, Restlatenz, Radius, tote Verträge, Zurück-Hinweis |

### 6.3 Korrigierte frühere Aussagen

| Aussage | Korrektur |
|---|---|
| „#132 = P1, stiller Datenverlust" | **DISPUTED, herabgestuft auf P3.** Gegenprobe: Landingpage fragt vor jedem Vorlagenwechsel (`alertdialog` sichtbar), „Abbrechen" erhält die Arbeit (4/4 Module). Ursprüngliche Sonde wartete auf den falschen Selektor. Kein Datenverlust. |
| „#122 offen (P1)" | **FIXED.** Ursache lag in `dividedSectionLayout`-Anbindung; heute entscheidet `pitchExact`, nicht die Rundung. |
| „#95/#110/#112 offen" | **FIXED**, mit Code- und Browser-Nachweis (§6.1). |

---

## 7. E2E-Abdeckung

**Automatisierte Suite:** 19 Spec-Dateien, 119 Tests (Playwright, Chromium).
**Ergebnis auf dem Branch:** **118/119 bestanden.** Die einzige Abweichung ist **im Baseline identisch**: `landing.spec.ts:230` (Illustrationsfläche 0.2999 < Schwelle 0.30) — ein Grenzwert, kein Verhaltensfehler. Keine Regression.

**Zusätzlich in diesem Audit gefahrene Browser-Journeys (nicht Teil der Suite, protokolliert):**

| Journey | Ergebnis |
|---|---|
| Landing → Buch → Bibliothek M01 → Parameter → Projekt → Speichern → Material → Schnittmuster → Anleitung → Design | 11 Schritte ✓, 0 Konsolenfehler |
| Alle 5 Ansichten durchklicken (Schmuck) | je 3.000–4.900 Zeichen sichtbar, 0 Fehler/Warnungen |
| 12 Grundformen einzeln öffnen | 12/12 Canvas, 12 eindeutige Hashes, 0 Pageerror |
| 12 Grundformen + 3 Module | siehe §4 |
| JSON-Export | valide, 5 Module, `{format, schemaVersion, exportedAt, appVersion, project}` |
| SVG-Export | 16.076 Bytes, 70 Pfade, valide |
| HTML-Druck | 46.044 Bytes, beginnt `<!doc` |
| Reload mit ungespeicherter Arbeit | Arbeit wiederhergestellt (`translate(54,35)` erhalten) |
| Sandbox → Landing → Vorlagenwechsel bei Dirty | Rückfrage erscheint, Abbrechen erhält Arbeit |
| Touch-Drag 360/390/768 | Commit, Undo, Sheet bleibt zu |
| axe-core über 8 Zustände | 0 Verstoß-Typen |

**Nicht abgedeckt:** Firefox, WebKit, echte Touch-Hardware, Screenreader, Datei-Import über den nativen Dialog in allen Browsern, sehr große Projekte (>60 Module) im Browser.

---

## 8. UX und Barrierefreiheit

| Prüfpunkt | Ergebnis | Verdikt |
|---|---|---|
| Fokusindikatoren | sichtbar, `:focus-visible` mit Kontrast | PASS |
| Fokusführung in Dialogen | Sheet, Shortcuts, Start, DiscardConfirm halten Fokus; Esc gibt an Auslöser zurück | PASS |
| Fokus nach Navigation | Landing fokussiert Überschrift; Editor nach Vorlagenwechsel ohne Fokusverlust | PASS |
| ARIA-Baum | 0 axe-Verstöße (Labels, Rollen, Landmarks, Tabellen) | PASS |
| Tastaturbedienung | alle Aktionen ohne Maus erreichbar; Shortcuts dokumentiert | PASS WITH LIMITATIONS (keine vollständige Tab-Reihenfolge-Inventur) |
| Kontrast | Text ≥ 4.5:1, große Schrift ≥ 3:1 | PASS |
| Touch-Ziele | ≥ 44 px (Undo-Pille 44×44, Tabs ≥ 44) | PASS |
| Fehlermeldungen | regelbasiert, mit Fix-Vorschlag, deutsch | PASS WITH LIMITATIONS (Rohschlüssel-Reste #105) |
| Formulare | Zahlenfelder klemmen sinnvoll, Einheiten sichtbar | PASS WITH LIMITATIONS (#82 Pfeiltaste verwirft Entwurf) |
| Überschriftenhierarchie | h1 (sr-only) → h2 Sektionen → h3 Unterpunkte | PASS |
| Seiten-Scroll während Canvas-Nutzung | `touch-action:none` + `overflow:hidden` auf Canvas | PASS |
| **Screenreader** | **nicht geprüft** (kein NVDA/JAWS/VoiceOver verfügbar) | **NOT VERIFIED** |

---

## 9. Performance

**Messmethode:** `vite-node` (Node) für die Engine, Chromium für die reale Oberfläche. Median aus 7–20 Läufen; identische Projekte vor/nach der Optimierung.

### 9.1 Budgets (definiert für diesen Audit)

| Messgröße | Budget | Gemessen | Verdikt |
|---|---|---|---|
| Erstladung (index roh / gzip) | 460 / 140 kB | 395,1 / 110,9 kB | PASS |
| PDF-Chunk (roh / gzip) | 460 / 200 kB | 445,8 / 182,1 kB | PASS |
| `construct()` 12 Module | 15 ms | 6,4 ms | PASS |
| `construct()` 24 Module | 15 ms | 6,4–13,6 ms | PASS |
| Drag-Bewertung 24 Module | 16 ms (60 fps) | 20,6 ms Chromium / 41 ms Node | **PASS WITH LIMITATIONS** (Chromium hält ~48 fps, Node-Referenz knapp über Budget) |
| Drag-Bewertung 40 Module | 33 ms (30 fps) | ~70 ms Node | FAIL für 40+ Module (kein UI-Szenario dieser Größe getestet) |
| Materialberechnung | 50 ms | < 5 ms | PASS |
| Nesting | 200 ms | < 30 ms | PASS |
| PDF-Erzeugung | 2 s | ~0,4 s (gemessen im Exportpfad) | PASS |

### 9.2 Vorher/Nachher (#107)

| Messgröße (24 Module, alle frei) | vorher | nachher |
|---|---|---|
| `construct()` | 12,9 ms | 6,4 ms |
| `materializeAffectedPositions` | 99,7 ms | 27,4 ms |
| `moveModuleFree` | 63,1 ms | 0,04 ms |
| Drag-Bewertung Node | 118,6 ms | 41,2 ms |
| Drag-Bewertung Chromium | ~112 ms | **20,6 ms** |

**Genauigkeit:** A/B gegen unveränderte Referenz — Projekt-Hash, alle Findings inkl. `values`/`fix`, Modulrechtecke, Score, Grade **bit-identisch** über Templates und Rasterprojekte (4–24 Module, 0–24 frei). Zwei Regressionstests sichern Determinismus und ein Frame-Budget.

**Offen:** Für 40+ Module bleibt der Einzelframe über dem 16-ms-Budget; die Ursache ist strukturell (drei Konstruktionen pro Vorschau, siehe §12).

---

## 10. Sicherheit

| Prüfpunkt | Ergebnis |
|---|---|
| Kein `eval` / `new Function` / dynamisches `innerHTML` mit Nutzdaten | bestätigt (Code-Grep) |
| Kein Netzwerkzugriff der Anwendung | bestätigt (kein Fetch/XHR außer statischen Assets) |
| Importvalidierung | Zod-Schema + Modultyp-/Parametergrenzen; ungültiger Import verändert den gespeicherten Stand nicht (Test + Browser) |
| Speicherquarantäne bei defekten Daten | vorhanden (#86), Landingpage bleibt erreichbar |
| XSS-Oberfläche | React escaped; Exporte erzeugen Text/XML ohne Fremd-Markup |
| localStorage-Grenzen | 30 Projekte, Fehler werden gemeldet (#81, #104) |
| **Externe Pen-Tests / Bedrohungsmodell** | **nicht durchgeführt** |

**Verdikt:** PASS WITH LIMITATIONS — die Angriffsfläche ist klein (Offline-SPA), aber es gibt keine formale Sicherheitsprüfung.

---

## 11. Export- und Materialqualität

| Prüfpunkt | Ergebnis | Verdikt |
|---|---|---|
| JSON-Roundtrip erhält `projectHash` | bestätigt (Property-Test) | PASS |
| SVG druckbar (A4, Kacheln) | valide SVG, 70 Pfade, sprechender Name | PASS |
| HTML-Druck | valide, Phasen, Materialien, Schnittkarte | PASS WITH LIMITATIONS (#99 Pagination) |
| PDF | erzeugt, korrekte Metadaten nicht garantiert (#98), WinAnsi-Ersatz (#97) | PASS WITH LIMITATIONS |
| Dateinamen | Form + Maße + Datum | PASS |
| Materialmengen | `estimated` gekennzeichnet, Herkunft unvollständig (#96), Flächenbilanz (#102) | **FAIL** (P1 #96) |
| Zuschnittplan | ganzzahlig, belegte Höhe genannt, jedes Teil enthalten | PASS WITH LIMITATIONS (#103) |
| Anleitung | Phasen korrekt, instanzgenaue Schritte | PASS WITH LIMITATIONS (#113) |
| 50-mm-Kontrollmaß im Druck | auf allen Mustervorlagen vorhanden | **NOT VERIFIED** (nicht ausgedruckt) |

---

## 12. Offene Risiken

| # | Risiko | Schwere | Auswirkung | Empfehlung |
|---|---|---|---|---|
| R1 | #88/#89/#114 — Teilgeometrie weicht vom Modell ab | **hoch** | Zuschnitte können physisch überlappen | Vor physischer Abnahme schließen |
| R2 | #96 — Materialherkunft fehlt | **hoch** | Kaufmengen nicht nachprüfbar | P1, vor Release |
| R3 | #99 — Pagination divergiert | mittel | Druck kann Inhalte abschneiden/verdoppeln | P1, vor Druckfreigabe |
| R4 | #113 — Hinweise unsichtbar | mittel | Näherin verliert Fertigungshinweise | P1 |
| R5 | 40+ Module über Frame-Budget | mittel | Ruckeln in Großprojekten | Konstruktions-Caching pro Vorschau |
| R6 | Kein Screenreader-/Firefox-Test | mittel | unbekannte A11y-/Layoutlücken | Testmatrix erweitern |
| R7 | Physische Abnahme fehlt | **hoch** | keine Aussage über Passform möglich | §13 durchführen |
| R8 | M-30 (M06-Default) | niedrig | vorhersehbare Fehler beim Einfügen | Default an Standardgröße anpassen |
| R9 | #132 (Zurück ohne Hinweis) | niedrig | Nutzer verlässt Editor ungespeichert (Arbeit bleibt) | optionaler Hinweis |

---

## 13. Physische Abnahmepunkte (vollständig NOT VERIFIED)

**Kein Punkt dieser Sektion wurde ausgeführt.** Es standen weder Nähmaschine, Stoff, Drucker noch Messmittel zur Verfügung. Jede Zeile nennt Ziel, Ist, Toleranz und Prüfanweisung, damit sie ohne Rückfrage nachgeholt werden kann.

| ID | Prüfpunkt | Soll | Ist | Toleranz | Anweisung |
|---|---|---|---|---|---|
| P-01 | 50-mm-Kontrollmaß im Druck | 50,0 mm | — | ±0,5 mm | Drucken bei 100 %, Lineal auf Kontrollstrecke; bei Abweichung Skalierung korrigieren |
| P-02 | Alle 12 Grundformen: geschlossene Außenmaße | = Anzeige | — | ±2 mm | Fertigen Etui messen, mit „Fertigmaß geschlossen" vergleichen |
| P-03 | Modul M01 (Tasche) Innenmaß | = Anzeige | — | ±2 mm | Tasche ausmessen, Öffnung prüfen |
| P-04 | Modul M02 (Fächer) Fachpitch | ≥ 15 mm | — | ≥ 15,0 mm | 3 Gegenstände einschieben; Fachbreite am Naht ausmessen |
| P-05 | Modul M06 (Nadelfach) Kapazität | = angezeigte Nadelzahl | — | ±1 | Nadeln einlegen und entnehmen ohne Klemmen |
| P-06 | Reihenfolge der Anleitung | einhaltbar ohne Nacharbeit | — | — | Anleitung strikt befolgen; jede Abweichung notieren |
| P-07 | Nahtzugaben real | 10 mm | — | ±1 mm | Nach dem ersten Nähschritt Nahtfeld messen |
| P-08 | RV-Länge vs. Anzeige | = Anzeige | — | +5/−0 mm | RV vor dem Einnähen messen |
| P-09 | Stoffmenge vs. Einkaufsliste | ≥ berechnet | — | +10 % | Nach dem Zuschnitt Rest messen |
| P-10 | Zuschnittplan: Teileanordnung | Teile passen ohne Überlapp | — | — | Teile auf Papier auflegen; Überlappungen dokumentieren |
| P-11 | Komplexes Kombi-Projekt (≥ 5 Module) | alles passt | — | wie oben | Buch + M01 + M02 + M06 + M11 fertigen |
| P-12 | Außenverschluss (Snap-on) | sitzt am Anker | — | ±2 mm | Magnet/Druckknopf nach Anleitung setzen |
| P-13 | Endmaße nach Wäsche (falls vorgesehen) | = Soll | — | ±3 % | Einlauf prüfen |

**Verdikt §13: NOT VERIFIED.** Ohne diese Punkte ist keine Passformaussage möglich — unabhängig von allen automatisierten Testergebnissen.

---

## 14. Finale Release-Empfehlung

### 14.1 Gate-Matrix

| Gate | Ergebnis | Verdikt |
|---|---|---|
| `tsc --noEmit` | 0 Fehler | PASS |
| `eslint src` | 0 Meldungen | PASS |
| Unit/Property/Integration (Vitest) | **800/800** in 44 Dateien | PASS |
| Playwright (Chromium) | 118/119, Abweichung baseline-identisch | PASS WITH LIMITATIONS |
| Produktionsbuild | OK (416 ms) | PASS |
| Bundle-Budgets | index 395,1/460 · pdf 445,8/460 | PASS |
| Konsolenfehler in allen 5 Ansichten | 0 | PASS |
| 12 Grundformen konstruieren | 12/12, eindeutige Hashes | PASS |
| Alle Modulparameter | eingefügt und validiert | PASS WITH LIMITATIONS (M06-Default, #89) |
| Keine unzulässige Geometrie | Invarianten 18/18 in Tests | PASS WITH LIMITATIONS (#88/#114) |
| Korrekte Materialmengen | nicht nachprüfbar (#96/#102) | **FAIL** |
| Gültige Zuschnittpläne | ganzzahlig, vollständig | PASS |
| Konsistente Exporte | JSON/SVG/HTML valide; PDF-Abweichungen #97/#98/#99 | PASS WITH LIMITATIONS |
| Vollständige Anleitungen | Phasen/Schritte korrekt; #113 offen | PASS WITH LIMITATIONS |
| Sichere Persistenz | Draft/Recovery/Quarantäne | PASS |
| Konsistenter Undo-Zustand | atomar, Property-getestet | PASS |
| Erreichbarkeit/Navigation | 5 Ansichten, Landing, Zurück | PASS |
| Mobile/Touch | 360/390/768 verifiziert | PASS WITH LIMITATIONS |
| Tastatur/Fokus | Traps, Esc, Rückgabe | PASS |
| Kein stiller Datenverlust | Reload/Recovery/Vorlagenwechsel geprüft | PASS (#132 nur Hinweis) |
| Verständliche Fehler | Regeln mit Fix und Text | PASS WITH LIMITATIONS (#105) |
| **0 offene P0** | keine | PASS |
| **0 offene P1** | **9 offen** (#88 #89 #90 #91 #96 #99 #113 + Materialabgeleitete) | **FAIL** |
| Kritische offene P2 | #92 #93 #97 #98 #100 #101 #102 #106 #114 #123 | **FAIL** (einige kritisch für Druck/Material) |
| Physische Abnahme | nicht durchgeführt | **NOT VERIFIED** |

### 14.2 Empfehlung

**Release-Status: NO-GO.**

Begründung, in Prioritätsreihenfolge:

1. **Physische Abnahme fehlt vollständig** (§13). Kein Audit kann Passform ersetzen.
2. **Material-Engine hat offene P1-Befunde** (#96, #102) — Kaufmengen und Flächenbilanz sind nicht nachrechenbar; das ist das Kernversprechen eines Zuschnitt-Planers.
3. **Neun offene P1** in Fachlogik, Druck und Anleitung.
4. Die Engine selbst ist stabil, deterministisch und in den geprüften Pfaden frei von P0.

### 14.3 Weg zur Freigabe (empfohlene Reihenfolge)

| Schritt | Inhalt | Erwartetes Ergebnis |
|---|---|---|
| 1 | #96/#102 schließen (Materialherkunft, Flächenbilanz) | Material-Gate wird PASS |
| 2 | #88/#89/#114 (Teilgeometrie/Modelle) | Geometrie-Gate wird PASS |
| 3 | #99/#113 (Pagination, Hinweise) | Export-/Anleitungs-Gate wird PASS |
| 4 | #97/#98/#100/#101 (PDF-Details) | Druck-Gate wird PASS |
| 5 | Physische Abnahme §13 an mind. 3 Formen + 2 Kombi-Projekten | §13 wird PASS/PASS WITH LIMITATIONS |
| 6 | Browser-Matrix (Firefox/WebKit) + ein Screenreader-Durchlauf | A11y-Gate wird belastbar |

Danach ist ein **PASS WITH LIMITATIONS** realistisch — ein vollständiges PASS setzt zusätzlich die Beseitigung der P2-Restliste und eine Wiederholung der physischen Abnahme an allen 12 Formen voraus.

---

## Anhang A — Was dieser Branch geliefert hat

| Commit | Inhalt | Gate-Status |
|---|---|---|
| `0b16cdb` | perf(core): Drag-Konstruktion, exakt, + 2 Regressionstests | tsc/eslint/Vitest/Playwright grün |
| `667ccb3` | fix(ui): #78, #79, #83, #119 | wie oben |
| `bc91d7e` | fix(a11y): Pluralform, Sheet-Titel-CSS | wie oben |
| `d1b084c` | fix(ux): #117 | wie oben |
| `a7fc169` | fix(ux): #106 (M-39) | wie oben |

**Testbilanz:** 796 → **800** Vitest-Tests, 0 Regressionen; Playwright unverändert 118/119.
**Bundle:** index 389,9 → 395,1 kB roh (Budget 460), pdf 445,8 kB unverändert (Budget 460).

## Anhang B — Korrekturregister (Transparenz)

| Frühere Aussage in diesem Audit | Korrigiert zu | Grund |
|---|---|---|
| #132 P1 „stiller Datenverlust" | P3 „Verlassen ohne Hinweis" | Gegenprobe: Landingpage fragt nach, Arbeit bleibt erhalten |
| „Landingpage rendert kein DiscardConfirm" | falsch — `variant="landing"` ist gemountet | Selektorenfehler der Sonde |
| „#122 offen" | FIXED | Reproduktion am Branch zeigt `fits=false` |

## Anhang C — Reproduzierbarkeit

Alle Läufe sind mit den Befehlen aus `AGENTS.md` wiederholbar. Browser-Assertions nutzten Chromium 158 mit `LD_LIBRARY_PATH` auf den NSS-Stub; das ist eine Eigenheit der Prüfumgebung, nicht des Produkts. Die vollständigen Sonden und Messskripte liegen unter `app/.sweeps/` (bewusst nicht eingecheckt).
