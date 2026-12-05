# Phase 3 — Implementierung

Stand: 26. November 2026 · Praxiswerte v1.2.0

Anwendung: `/home/user/app` · Spezifikation: `/home/user/docs`

---

## 1. Was fertig ist

Die App ist gebaut, läuft und ist bedienbar. Fünf Ansichten, ein Konstruktionskern
ohne UI-Abhängigkeiten, deutsche Oberfläche, Export.

| Bereich | Stand | Nachweis |
| --- | --- | --- |
| Konstruktionskern (`src/core/`) | fertig | 370 Unit-Tests |
| Regelwerk V-G/V-M | 15 Regeln, V-G-11 fehlt | Tests + Vorlagen mit 0 Fehlern |
| Praxiswerte | v1.2.0, zentral in `practice.ts` | `LIMITS`, `PRACTICE` |
| Drei Vorlagen | Schmuck / Make-up / Stricknadel, je 0 Fehler / 0 Hinweise | `npx vite-node`-Sonde je Vorlage |
| Editor | Canvas, Zoom 0,35–14, Auto-Fit, Raster, Snap, Guides | Screenshots `docs-shots/` |
| Schnittmuster-Ansicht | Kalibrierquadrat, Kachelübersicht, Maßtabelle | `6-schnitt.png` |
| Material | Meterware vs. Stück, Grundlage je Zeile | `5-material.png` |
| Anleitung | topologisch sortierte Nähoperationen | `7-anleitung.png` |
| Projekt | Speichern, Laden, JSON-Import/-Export | Playwright-Test 6 |
| PDF | Druckfenster **und** echter PDF-Download | `src/core/pdf.ts`, 13 Tests |
| Tastatur | Auswahl, Duplizieren, Löschen, Undo/Redo, Ansichtswechsel | Playwright-Test 8 |
| Responsive | 1440 / 1024 / 390 ohne Überlauf | Screenshots 12, 13 |

**Prüfstand (alle grün, zuletzt 26.11.2026):**

```
npx tsc --noEmit        → 0 Fehler
npx eslint src          → 0 Fehler
npx vitest run          → 370 Tests, 17 Dateien
npx playwright test     → 30 Tests
npm run build           → OK, Editor-Chunk 388 kB (gzip 111 kB), PDF-Chunk separat
```

---

## 2. Was in dieser Runde dazukam

### 2.1 Drehung ist echte Geometrie, keine Kosmetik

Ein gedrehtes Modul belegt ein anderes Rechteck. Das war vorher nur optisch.

- `PlacedModule.rect` ist die **belegte** Fläche (bei 90°/270° mit getauschten Maßen).
- Gezeichnet wird das ungetauschte Modul in einem zentrierten Kasten
  (`drawW/drawH`, `boxX/boxY`) — dadurch bleibt das Innenleben lesbar und die
  Fläche ehrlich.
- Die Prüfung läuft über `checkContext(p, drawWide, freeAlongRow, rowRoom)`:
  bei 90°/270° tauschen Kanalbreite und Zeilenhöhe die Achsen.
- Schnittteile drehen mit (`ring-band 126×66 → 66×126`), inklusive Nahtmaß.
- Neue Regel **V-G-14**: ein Modul, das höher ist als seine Zeile, wird gemeldet
  (Überlappung mit der Folgezeile, Fix `growHeight`) statt still überzustehen.

Vorher gab es vier falsche Varianten mit Scheinmeldungen (V-M06-02 bei 90°).
Der jetzige Stand erzeugt bei keiner der drei Vorlagen eine Meldung durch Drehung.

### 2.2 Mengen haben eine Einheit, die man kaufen kann

Vorher stand „**0,32 m²**“ für Außenstoff — eine Fläche mit Meterangabe, und
„**0,000 m²**“ für Einlage, weil 106 × 46 mm auf drei Stellen gerundet null wird.

Jetzt gibt es **eine** Stelle für Mengen: `formatAmount()` im Kern plus das Feld
`display` je Materialzeile. Tabelle, Druck und PDF lesen dasselbe Feld.

| Material | vorher | jetzt |
| --- | --- | --- |
| Außenstoff | 0,32 m² | 0,32 m Meterware |
| Einlage H250 | 0,00 m² | 106 × 46 mm · 0,0049 m² |
| Reißverschluss | 170 mm | 170 mm |
| Metallhaken | 5 | 5 Stk |
| Nähgarn | 23,62 m | 23,62 m |

Zwei Fehler dabei gefunden und behoben: Flächenmaterial wurde in der
Zusatzmaterial-Sammelstelle auf ganze Zahlen gerundet (aus 0,0049 wurde 0),
und Zeilen mit Menge 0 wurden als Kaufempfehlung angezeigt.

### 2.3 PDF als Datei, nicht nur als Druckdialog

`src/core/pdf.ts` zeichnet A4-Seiten vektoriell mit pdf-lib (1 mm = 72/25,4 pt):

1. Deckblatt mit 50-mm-Kontrollmaßstab und Prüfergebnis
2. Material (umbrochen, über so viele Seiten wie nötig)
3. Zuschnitt mit Seitenzuordnung je Teil
4. eine Seite je Kachel
5. Anleitung, umbrochen und mit Fortsetzungsseiten

Kacheln werden **nicht** per Clip-Operator beschnitten, sondern jede Linie wird
vorher zugeschnitten (`clipSegment`, Liang–Barsky für achsenparallele Segmente).
Clip-Pfade verhalten sich je nach Betrachter unterschiedlich; zugeschnittene
Linien sind nachrechenbar — und mit Unit-Tests abgedeckt.

Klebekanten sind Teil des Drucks: linke Spalte und untere Reihe zeigen den
Nachbarstreifen noch einmal, mit feiner Nahtlinie und Beschriftung.

Im Editor sitzt der Download als zweiter Knopf neben „PDF / Druck“; das
PDF-Paket liegt in einem eigenen Chunk (427 kB, gzip 178 kB) und wird erst beim
Klick geladen. Der Editor selbst bleibt bei 388 kB / 111 kB gzip.

### 2.4 Golden-Hash-Wechsel (Issue #15, 2026-11-27)

Die Referenz-Hashes wechselten von `6443f47e` / `a712eb1e` / `1a7e23ff`
(README: `536766d8` / `dc2a59aa` / `5ed64ba1`) auf
`e4396906` / `deb5f0a6` / `a3bda729`. Grund: der Hash enthielt die Modul-
reihenfolge innerhalb einer Zeile nicht (die Module wurden lexikografisch
sortiert gehasht), obwohl `layout()` über denselben Array-Index platziert.
Zwei verschieden angeordnete Layouts erhielten denselben Hash — falsche
"Absicht"-Semantik. Jetzt fließt (Zeilenindex, Position im Modul-Array) in
den Hash ein. Keine Geometrieänderung, keine Praxis- oder Geometrie-Änderung,
nur die Hash-Eingabe — die Projektdaten bleiben unverändert interpretierbar.

### 2.5 Kleinere Ehrlichkeiten

- `applyFix` setzt **kein** `updatedAt` mehr auf den 1.1.1970. Der Kern liest
  keine Uhr; der Store stempelt. (Test in `project.test.ts`.)
- Modulbeschriftungen stehen aufrecht außerhalb der Drehgruppe und werden nur
  gezeichnet, wenn sie in die Modulbreite passen — sonst bleibt nur das
  `aria-label`. Schriftgröße der Einzelteile 7 → 4,5 → 3,6, damit nichts kollidiert.

### 2.6 Ringband-Korrektur M09 (Schema v4, 2026-11-29)

Der Ringhalter hatte zwei erfundene Freiheitsgrade: einen „Ringtyp" (schmal/standard/breit)
ohne reale Entsprechung und eine frei einstellbare Breite/Höhe, aus der die Bandbreite
beliebig folgte. Beides ist ersetzt:

- **Ringgröße** ist eine Auswahl aus **ISO 8653 / EN 28653** (DE/EU 44–70, Innenumfang in mm,
  Innendurchmesser = U/π). 27 ganze Größen, keine Zwischenwerte.
- **Bandquerschnitt** wird berechnet: Breite = `⌊√((d − 1,5)² − Dicke²)⌋`, Dicke = Polsterung
  + 2 × 0,5 mm Stofflage. Die Bandbreite ist damit **nicht** die Modulbreite.
- **Modulfläche** = Bandlänge × Ringaußendurchmesser (`d + 2 × 1,5`); Ringe stehen über das
  Band hinaus. Beide Maße sind nur lesbar (`derived`).
- **Zuschnitt** des Schlauchs enthält den vollen Umfang: `2 × (Bandbreite + Dicke) + 2 × NZ`.
- Neue Regeln: V-M09-01 (Band länger als Kanal), V-M09-02 (Ringzahl > Kapazität),
  V-M09-03 (Ring-Ø > Zeilenhöhe), V-M09-04 (Polsterung passt nicht durch die Öffnung),
  V-M09-06 (Band zu schmal für Druckknopf). V-M09-05 ist entfallen.

**Hashes:** `e4396906` / `deb5f0a6` / `a3bda729` → **`8cc11318` / `16b4a049` / `02b4ab9d`**. Grund: `PRACTICE.version` (1.3.0 → 1.4.0) fließt in den
Hash ein, und die Schmuck-Vorlage hat eine andere Ringband-Geometrie (4 Ringe, Größe 54).
Make-up und Strick ändern sich nur über die Praxis-Version, ihre Geometrie bleibt gleich.
Die spätere Footprint-Korrektur aus §2.7 ändert den Strick-Hash erneut; die hier
dokumentierte Ringband-Stufe bleibt als historische Referenz erhalten.

**Schema v4:** Migration v3→v4 übersetzt vorhandene M09-Module: Ringzahl, Polsterung und
Befestigung bleiben, die alte Breite/Höhe entfällt, und die Ringgröße wird als **kleinste
Normgröße** bestimmt, mit der Polsterung und Verschluss physisch zusammenpassen
(`minimumRingSizeFor`) — eine willkürliche Typ→Größe-Tabelle wäre wieder eine Erfindung.

### 2.7 Kanonische Footprints und exakte Parametrik (2026-12-04)

Die Befunde #60, #61, #89 und #122 hatten dieselbe Ursache: Layout, Zuschnitt,
Parametrik und Regeln besaßen getrennte Schattenformeln für dieselbe Größe.
Die Korrektur führt zwei reine Kernmodule ein:

- `module-footprints.ts` ist die einzige Quelle für `ModuleDef.width/height`
  und die parametrischen Außenmaße. Das gilt auch für partielle/leere
  Parameter; die Fallbacks entsprechen den Modul-Defaults.
- `module-geometry.ts` enthält die fachlich abgeleiteten Größen:
  `inhaltTiefe` verbreitert Footprint, Netz und Zuschnitt gemeinsam (M01, M03,
  M17), der M04-Träger hat durchgehend `max(40, bandbreite + 28)` als
  Nettohöhe, und M02/M12 verwenden denselben ungerundeten Fachpitch mit
  `PRACTICE.minSectionMm`. Alle Modulparameter werden zusätzlich auf dem
  Ganz-Millimeter-Raster kanonisiert; Validierung, Footprint, Zuschnitt und
  Parametrik können dadurch auch bei importierten Dezimalwerten nicht
  auseinanderlaufen.

Weitere Konsequenzen:

- `PlacedModule.parametric` beschreibt bei 90°/270° das tatsächlich platzierte
  Außenmaß. Kapazität und Regelprüfung bleiben auf den fachlichen Modulachsen.
- Ein blockierender Modul-Fehler kann nicht mehr neben `capacity.fits = true`
  bestehen; M01 erhält mit `V-M01-05` eine nähbare Mindesthöhe.
- Die Strick-Vorlage wächst von 240 × 330 auf **240 × 344 mm**, damit der
  korrigierte 40-mm-Elastikträger ohne Überlappung in die dritte Zeile passt.
  Sie bleibt bei 0 Fehlern / 0 Warnungen.

**Aktuelle Hashes:** `schmuck = 8cc11318` · `makeup = 16b4a049` ·
`strick = 0d3b80e4` (vorher `02b4ab9d`; Ursache ist die gewollte
M04-/Strick-Geometriekorrektur, kein Praxis- oder Hashformatwechsel).

Regression: `src/_tests/geometry-regressions.test.ts` enthält die minimierten
Issue-Repros, vollständige Grenz-Sweeps und fast-check-Properties mit festem
Seed. Die Matrix prüft 12 Grundformen × 27 Module, alle Rotationen, Footprint,
Parametrik, Seam-Rects, Determinismus und Fix-Nachvalidierung.

---

### 2.8 Datenintegrität, Persistenz und Zustandswissenschaft (2026-12-05)

Der Vertrag steht vollständig in `docs/engineering/persistence-contract.md`.
Kurzfassung der Änderungen und ihrer Ursachen:

| Issue | Ursache (recherchiert, nicht vermutet) | Korrektur |
| --- | --- | --- |
| #86/#67 | Import schrieb `current`, bevor `construct()` lief | `prepareProject()`: Migration → strikte Feldprüfung → `construct()` → Invarianten; erst dann `applyFreshProject()` |
| #80 | Löschen ließ `os.current.v2` stehen — Reload holte das Projekt zurück | `removeStored` löscht bei aktivem Projekt zusätzlich Current **und** Draft |
| #81 | Duplizieren ignorierte das Schreib­ergebnis | `StorageWriteResult` wird ausgewertet, Fehler-Toast, Bibliothek unverändert |
| #104 | `slice(0, 30)` verdrängte still das älteste Projekt | `saveToLibrary` liefert `reason:'limit'`, Oberfläche erklärt das Limit, nichts wird verdrängt |
| #76/#118 | `saved` startete `false`; Umbenennen war `undoable:false` und umging Dirty | `savedSnapshot`/`persistedBaseline` per Fingerabdruck; Umbenennen ist eine echte, gemergte Transaktion |
| #64/#116 | Quittungen wurden beim Undo nicht mitgeführt; `findingKey` enthielt Messwerte | `HistoryEntry` trägt `dismissed`; `dismissKey` = Regel + Subjekt + fachlicher Diskriminator; Fehler nie quittierbar |
| #77 | Kein Schutz vor Reload/Tab-Schließen | 300-ms-Draft (Garantie) + `beforeunload` (Best-Effort) + `pendingDiscard`-Dialog |
| #109/M-42 | Fortschritt hing an `op.id`, nicht am Text | `stepFingerprint` (Phase + Label), `reconcileProgress` setzt veraltete Haken zurück |
| #94 | Hash ignorierte `locked` | `projectHash` nimmt `locked` auf, nur wenn `true` (Hashes unverändert) |

Zusätzlich:

- **Zwei Validierungsmodi**: `strict` für Dateiimport, `tolerant` für eigenen
  Speicher. Grund: ausgelieferte Vorlagen verletzen deklarierte `step`-Werte
  (z. B. `M16.laenge 176`), Grenzwerte dagegen nie. `step` ist Hinweis, nicht Fehler.
- **Recovery**: defekter `current` wird quarantänisiert (max. 3, exportierbar),
  gemeldet (Banner auf Landingpage und im Editor) und nie blind überschrieben.
- **Undo-Transaktionen** über `mergeKey` (900 ms): Umbenennen, Grundmaße,
  Parameter-Regler, Einstellungs-Regler — je ein Schritt; alles andere je Aktion.
- **Fortschritt** ist an den sichtbaren Text gebunden; reine Umsortierung
  verliert keinen Haken, geänderte Maße setzen ihn sichtbar zurück.

**Prüfstand (lokal, 5.12.2026):**

```
npx tsc --noEmit        → 0 Fehler
npx eslint .            → 0 Fehler
npx vitest run          → 760 Tests, 43 Dateien
npm run build           → OK
npm run size            → index 386,9 kB (Budget 460) · pdf 441,0 kB (Budget 460)
npx playwright test     → lokal nicht ausführbar (keine Browser-Binaries,
                          cdn.playwright.dev gesperrt); CI-Job grün:
                          119 Tests, 0 Fehler (PR #128).
```

Neue Tests: `persistence-contract.test.ts`, `store-integrity.test.ts`,
`store-bootstrap.test.ts`, `persistence-property.test.ts`, `progress.test.ts`
sowie `tests/persistence.spec.ts` (7 Abnahmetests: echter Reload, defekter
Speicher, Bytegleichheit nach abgelehntem Import, `beforeunload`, Löschen des
aktiven Projekts mit Reload).

**Bewusste Grenzen** (Details im Vertrag §12): `beforeunload` ist Best-Effort;
der Draft überlebt kein „Website-Daten löschen“ und kein anderes Gerät;
parallele Tabs überschreiben `current` (letzter Schreiber gewinnt); der
`step`-Vertrag bleibt Hinweis.

---

## 3. Abweichungen Spezifikation → Implementierung

Die IDs wurden **nicht** umbenannt (Bestandsdaten, Tests, Hash hängen daran).
Stattdessen hier die Übersetzungstabelle.

| Bereich | Spezifikation | Implementierung |
| --- | --- | --- |
| M03 | Nadelkanal | Reißverschlussfach |
| M05 | Verschlusslasche | (nicht belegt) |
| M06 | RV-Tasche | Nadelkanal |
| M07 | Pinselhalter | Lasche |
| M08 | Werkzeughalter | Knopf |
| M13 | Knopf | (nicht belegt) |
| M14 | Druckknopf | (nicht belegt) |
| M15 | Klett | (nicht belegt) |
| M16 | Aufhänger | (nicht belegt) |

Konsequenz: Wer die Spezifikation liest und M06 sucht, findet den Nadelkanal.
Die Regel-IDs (V-M01…M16) folgen weiter der Spezifikation, nicht der Belegung.

---

## 4. Bekannte Lücken (nicht beschönigt)

| Lücke | Wirkung | Warum jetzt nicht |
| --- | --- | --- |
| Ein gedrehtes Modul, das die Zeile überragt, wird gemeldet, aber nicht automatisch umgelegt | Nutzer muss selbst umbauen | Auto-Relayout braucht eine Prioritätsregel, die die Spezifikation nicht hergibt |
| V-G-11 fehlt | eine Regel ohne Prüfung | Kriterium in der Spezifikation nicht eindeutig |
| M07/M08/M13 Randplatzierung einheitlich als Zeilenmodul | Kantenlage nur Näherung (`placement.kind` rein informativ); Zeilenbudget wird beansprucht wie bei jedem Modul; Maße über V-G-13/Modulregeln abgedeckt | Randfall ohne Vorlage, die eine eigene Kanten-Geometrie zeigt |
| `PatternView` nutzt `as Mm`-Casts | Typ nicht durchgängig gebrandet | Aufräumarbeit ohne Funktionsgewinn |
| PDF-Anleitung: eine Seite kann bei sehr vielen Schritten knapp werden | Fortsetzungsseite greift, prüft aber nicht jede Zeile | Kalibrierquadrat und Kacheln haben Vorrang |
| Kein Undo über Ansichtswechsel hinweg | Undo gilt für Projektschritte | so entschieden (60 Schritte) |

---

## 5. Dateien

```
app/src/core/     geometry · construction · modules · practice · fixes · export · pdf · project
app/src/state/    store.ts (Zustand, Undo 60, Hash-Guard)
app/src/ui/       App · Canvas · Properties · Warnings · Library · 5 Ansichten · styles.css
app/src/i18n/     de.ts (alle sichtbaren Strings)
app/src/_tests/   25 Dateien, 490 Tests
app/tests/        acceptance.spec.ts + editor-redesign.spec.ts, 53 Tests
app/docs-shots/   13 Screenshots des laufenden Editors
```

Start: `cd app && npm install && npm run dev` → `http://localhost:5173`
