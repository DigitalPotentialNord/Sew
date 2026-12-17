# PDF-, Export- & Druck-Audit (#97 · #99 · #100 · #113 · #153)

Stand: 17.12.2026, Branch `arena/b2de3814-sew` (Basis `db6dbf3`), **nicht gemerged**.
Belege: `app/src/_tests/pdf-export-audit.test.ts` (21 Abnahmetests),
`app/src/_tests/support/pdf-inspect.ts` (PDF-Leser für die Tests).

Ergebnis in einem Satz: **PDF, HTML-Druck und Seitenzähler der UI entstehen aus
einem Inhaltsvertrag und einem Paginator; die Tests lesen das erzeugte PDF
byte- und operatorengenau und zählen dort Seiten, Zeilen und Zeichen nach.**

| Prüfung | Ergebnis |
| --- | --- |
| `npx tsc --noEmit` | 0 Fehler |
| `npm run lint` | 0 Fehler |
| `npm test` (Vitest) | **1326 Tests / 54 Dateien grün** (davon 21 neue Abnahmetests) |
| `npm run build:check` | Build OK, Budget OK (pdf-Chunk 454 kB / 460 kB Budget) |
| `npm run e2e` (Playwright) | **in dieser Sandbox nicht lauffähig**: kein Chromium-Binary (`Executable doesn't exist … chrome-headless-shell`). Kein Testfehler, sondern eine fehlende Umgebung; in CI unverändert vorgesehen. |

---

## 1. Warum das ein Umbau war und keine Reparatur

Vorher gab es drei Erzählungen von „einer Seite":

* `core/export.ts` baute das HTML selbst und zählte Seiten mit einer eigenen
  Schätzung (`PRINT_PAGE_CAPS`, `totalPages`-Formel),
* `core/pdf.ts` lief mit einem zweiten, unabhängigen Seitenzähler (`listPages`,
  `newPage`-Kursor) und kannte weder die Druckseiten noch deren Umbrüche,
* die UI (`PatternView`, `App`, `Warnings`) hatte eine dritte Zählung
  (`warningLine`, eigene Filter für quittierte Warnungen).

Jede dieser drei Stellen konnte eine andere Zahl nennen — genau das ist #99
(Seitenzahlen) und #100 (Warnungszahlen).

Neu ist eine Kette mit genau einer Quelle je Stufe:

```
Project/Construction
   └─ ui/printDocument.ts     exportInput()  → Warnzeilen, Material, Anleitung, Fußzeile
        └─ core/export-content.ts   ExportContent (Titel, Tabellen, Kacheln, Hinweise)
             └─ core/page-plan.ts   planPages() → PagePlan (Seiten, Blöcke, Höhen)
                  ├─ core/export.ts  renderPrintHtml()   (Browser-Druck)
                  └─ core/pdf.ts     buildPdf()          (pdf-lib)
```

Der Paginator rechnet in Millimetern auf der A4-Satzfläche (`core/paper.ts`),
misst Text mit einer Helvetica-/Arial-Metrik (`core/text-measure.ts`, 1/1000 em,
8 % Sicherheitsabstand für breitere Ersatzschriften) und gibt jedem Block eine
Höhe. Beide Renderer setzen ausschließlich diese Blöcke um; keiner von beiden
entscheidet selbst über Umbrüche.

**Konsequenz für `overflow: hidden`:** Der HTML-Druck reserviert pro Zeile
`min-height` in der geplanten Höhe, begrenzt den Inhalt aber nicht mehr per
`overflow: hidden`. Zellen drucken den vollen Text (`PlanCell.text`), statt ihn
vorher an `<br>`-Grenzen zu zerschneiden — was der Browser bei abweichender
Schrift sonst stillschweigend abgeschnitten hätte. Die reservierte Höhe ist eine
Untergrenze, keine Zwangsjacke: mehr Text schiebt die Seite, statt zu
verschwinden.

---

## 2. #97 — Zeichen, die fachlich etwas bedeuten

**Befund:** `safe()` transliterierte alles außerhalb von Windows-1252, u. a.
`π` → `?` (nicht in `TRANSLITERATIONS` enthalten). Ein `?` in einer Maßangabe
ist keine Formalie, sondern eine falsche Angabe.

**Entscheidung (bewusst gegen Font-Embedding):** Die Standard-PDF-Schriften
(Helvetica, WinAnsi) decken die im Produkt tatsächlich vorkommenden Zeichen ab.
Ein eingebetteter Unicode-Font (`@pdf-lib/fontkit` + TTF) hätte den pdf-Chunk um
mehrere hundert Kilobyte vergrößert (Budget 460 kB, aktuell 454 kB) und eine
Lizenz-/Subsetting-Frage geöffnet — für Zeichen, die nur in seltenen
Fachtexten auftauchen. Stattdessen gilt eine **deterministische, dokumentierte
Zuordnung** in `core/pdf-text.ts`:

| Kategorie | Zeichen | Behandlung im PDF | Begründung |
| --- | --- | --- | --- |
| Deutsch | `ä ö ü ß Ä Ö Ü`, `€` | unverändert (WinAnsi) | muttersprachlicher Text |
| Typografie | `„ “ ‘ ’ – — ·` | unverändert | stehen in WinAnsi, Bedeutung bleibt |
| Rechnen/Maß | `× · ÷ ± ² ³ ½` | unverändert | Maße und Flächenformeln |
| Mathematik | `π ≥ ≤ ⌀ ↔ →` | bedeutungserhaltend transliteriert: `Pi`, `>=`, `<=`, `Ø`, `<->`, `->` | im PDF lesbar, rückübersetzbar, nie `?` |
| Sonstiges Nicht-WinAnsi | z. B. Emoji, CJK | **entfernt, gezählt und gedruckt gemeldet**: `Hinweis: n Zeichen konnten nicht gedruckt werden` | keine stille Lücke |

Der Unterschied zur alten Fassung ist also nicht „mehr Zeichen", sondern
**kein Zeichenverlust ohne Beleg**: Was nicht gedruckt werden kann, wird
gezählt und auf dem Deckblatt benannt (`droppedNotice`).

**Belege (jeweils am erzeugten PDF, nicht am Aufruf):**

* `Umlaute, ×, ·, Gedankenstriche und Maße bleiben unverändert im PDF` —
  `Nadelkanäle „Maßhaltig“ – 4 × 5 · 100 %` steht zeichengleich im Text.
* `π, ⌀, ≥, ≤ und ↔ stehen bedeutungserhaltend im PDF` — `π · r² ≥ 8 ≤ 0,5 ↔ ⌀`
  erscheint als `Pi · r² >= 8 <= 0,5 <-> Ø`.
* `nicht darstellbare Zeichen erzeugen einen gedruckten Hinweis statt „?“` —
  das PDF enthält **kein** `?` als Ersatz, dafür die Hinweiszeile.
* `kein echter Inhalt der Vorlagen verliert Zeichen (Transliterations-Korpus)` —
  über alle drei öffentlichen Vorlagen wird jeder Text durch `sanitizePdfText`
  geschickt und der Zeichenverlust geprüft (0 verlorene Zeichen).

---

## 3. #99 — ein Seitenmodell für PDF, HTML und UI

**Invarianten, die jetzt gelten und geprüft werden:**

1. `planPrint(c, input).total` == Anzahl `<section class="page">` im HTML-Druck
   == `doc.getPageCount()` des PDF == `pages` aus `buildPdf`.
2. Kein Text liegt außerhalb der Satzfläche (28,35 pt Rand) und nichts innerhalb
   von 14 pt über der Fußzeile.
3. Die Fußzeile jeder Seite nennt ihre echte Nummer und die echte Gesamtzahl
   (`Seite n / m`), auch auf Fortsetzungsseiten.
4. Die Anleitung wird vollständig gedruckt; lange Anleitungen laufen über
   mehrere Seiten, ohne dass ein Schritt abgeschnitten wird.
5. Zuschnittkacheln tragen ihre Kachelzuordnung (`1/6 …`), die Klebematrix ihre
   Seitenzahl — beides aus demselben Plan.

**Belege:** `PDF-Seitenzahl == geplante Seitenzahl == HTML-Abschnitte (alle
Vorlagen)` (Schmuck 23, Make-up 36, Strick 38 Seiten), `großes Projekt (40
Module): gleiche Seitenzahl in Plan, Druck und PDF`, `keine Seite überläuft …`,
`die Anleitung erscheint vollständig und über mehrere Seiten verteilt`.

**Grenze der Aussage:** Ein echter Browser-Paginationstest (Chromium druckt die
Seiten selbst) ist in dieser Umgebung nicht möglich (siehe Tabelle oben). Die
Aussage „kein Überlauf" ist deshalb eine Aussage über das gemeinsame
Seitenmodell plus die gemessene Textmetrik — nicht über das Rendering einer
konkreten Chromium-Version. Die 8 %-Sicherheitsmarge in `fitWidth` ist genau
für diesen Rest gedacht.

---

## 4. #100 — Warnungsvertrag (Zahl == Liste, überall)

**Befund:** Das Deckblatt zählte Fehler aus `c.findings`, die Liste kam aber aus
`s.warnings` des Aufrufers; die UI zählte mit einem eigenen Filter. Ergebnis:
Eine Zahl konnte ohne zugehörige Zeile dastehen, und Quittierungen wirkten an
einer Stelle, aber nicht an der anderen.

**Vertrag:**

* `ui/printDocument.ts` ist die einzige Stelle, die Befunde in Zeilen übersetzt:
  `[Hinweis] V-G-99 · M01 — <Text>` bzw. `[Fehler] V-M16-02 · M07 — <Text>`.
* `exportWarnings(c, dismissed)` filtert Quittiertes, `exportErrors(c, dismissed)`
  liefert die nie quittierbaren Fehler — **dieselben Funktionen** benutzen
  `Warnings.tsx` (Kopfzähler), `PatternView` (Seitenzahl), HTML-Druck und PDF.
* Das PDF bildet die Fehlerzeilen notfalls selbst aus `c.findings` (Regel-ID und
  Modul-ID), wenn der Aufrufer keine übergibt: eine Fehlerzahl steht nie ohne
  Zeile.
* Das Deckblatt fasst zusammen, was tatsächlich gedruckt wird:
  `Alle Prüfungen bestanden.` oder `N Hinweise — vor dem Zuschnitt prüfen.`
  bzw. `N Fehler · M Hinweise — …`.

**Belege:** `Quittierung entfernt die Warnung aus Zahl UND Liste; Undo/Redo
stellen beides wieder her` (Quittieren über die Store-Aktion, Undo/Redo einer
Projektänderung, Aufheben der Quittierung — nach jedem Schritt werden Zähler,
gedruckte Liste und Deckblattzahl verglichen), `jede gezählte Warnung hat eine
gedruckte Zeile — auch Infos` (Info-Zeilen sind nicht „weniger wichtig"),
`der gedruckte Fehlerzähler hat Belegzeilen, nie nur eine Zahl`.

---

## 5. #153 — die Warnliste endet nicht mehr an der Seitenkante

**Befund (alt):** Die Warnzeilen wurden auf dem Deckblatt gedruckt und dort
abgebrochen:

```ts
for (const ln of warnLines) {
  if (y < p.bottom + mm(14)) break;   // ← stille Kappung
  ...
}
```

Auf dem Deckblatt war damit nach ca. 32 Zeilen Schluss; die Zahl oben nannte
weiterhin alle Warnungen. Genau dieser Unterschied zwischen angekündigter und
gedruckter Menge ist #153 — und er ist **nicht** derselbe Fehler wie #100
(falsche Quelle/Zählung), sondern die fehlende Fortsetzung.

**Lösung:** Der Paginator hat einen eigenen Seitentyp „Offene Hinweise". Er
füllt Seite für Seite, jede Fortsetzungsseite trägt die Überschrift
`Offene Hinweise · 2`, `· 3`, … und die Fußzeile `Seite n / m`. Ein einzelner
überlanger Warnungstext wird umbrochen und über Seiten fortgesetzt; er wird nie
abgeschnitten.

**Belege:** Für `0, 1, 32, 33, 60` Warnungen wird geprüft: angekündigte Zahl ==
gedruckte Zeilen, jede Zeile genau einmal, jede Seitenzahl korrekt, jede
Fortsetzungsüberschrift vorhanden. Zusätzlich `eine einzelne überlange Warnung
wird über Seiten zerlegt, nicht abgeschnitten` (Sentinel `ENDE-DER-WARNUNG`
steht im PDF).

**Abgrenzung:** #153 kann erst geschlossen werden, wenn zusätzlich der Vertrag
aus #100 (Zahl == Liste, Quittierung, Undo/Redo) grün ist. Beide Bedingungen
sind in dieser Runde erfüllt, werden aber getrennt belegt und getrennt
kommentiert.

---

## 6. #113 — Hinweise aus der Konstruktion

`noteKey` hat vier Verbraucher; alle vier sind geprüft:

| Ort | Pfad | Beleg |
| --- | --- | --- |
| Zuschnittliste (PDF + HTML) | `ExportContent.cut.rows` (Spalte „Hinweis") | `jede Form: jeder Hinweis eines Zuschnittteils steht im PDF-Zuschnitt` |
| Teile ohne Zuschnittliste (Gummiband, RV, Kanalteilung …) | eigene Seite „Hinweise zur Verarbeitung" mit Modul-/Teilzuordnung | `Hinweise an Teilen ohne Zuschnittliste bekommen eine eigene Seite mit Zuordnung` |
| Einzelteil-SVG (UI-Download) | `buildSinglePieceSvg` | `Einzelteil-SVG setzt den Hinweis in das viewBox statt darunter (#113)` |
| Druck-HTML | `class="page note-page"`, `t('note.title')` | im selben Test geprüft |

**Dabei gefundener Fehler:** `buildSinglePieceSvg` setzte den Hinweis auf
`y = piece.h + 6` — bei flachen Teilen (Höhe < 4 mm Rand) lag die Zeile außerhalb
des `viewBox` und wurde beim Einbetten abgeschnitten. Jetzt wird der Hinweis
umbrochen in den unteren Rand gesetzt; reicht der Rand nicht, wächst das
`viewBox` mit. Der Teilename wird zusätzlich auf die Teilebreite eingepasst,
statt über den Rand hinauszulaufen.

**Nachprüfung des früheren Fixes #131:** Die dortige Zusage („jeder `noteKey`
erreicht den Druck") war zu eng getestet — sie prüfte nur Teile mit
`kind === 'cut'`. Genau die Hinweise an Längenmaterial (Gummiband, Reißverschluss,
Kanalteilung) fielen durch das Raster. Sie sind jetzt über einen eigenen
Seitentyp abgedeckt, inklusive Zuordnung zum Teil.

---

## 7. Wie die Tests das PDF lesen

`app/src/_tests/support/pdf-inspect.ts` öffnet die Datei mit pdf-lib, geht die
Seiten in Dokumentreihenfolge durch und liest je Seite den entpackten
Inhaltsstrom:

* `BT … ET`-Blöcke, `Tf` (Schriftgröße), `1 0 0 1 x y Tm` (Position) und
  `<hex> Tj` (Text) — daraus entstehen `PdfTextRun { text, x, y, size }`,
* `winAnsiDecode` macht aus den Bytes wieder lesbaren Text,
* `PdfPageInspection` trägt `pageNumber`, `runs`, `text`, `width`, `height`.

Bewusst **keine** Regex über die Rohbytes: Ein erster Versuch suchte
`stream … endstream` im Dateipuffer und verlor dabei Seiten, deren komprimierte
Daten zufällig dieselbe Bytefolge enthielten (im Test: Seite 35 und 53 von 95).
Der Umweg über die Objektstruktur ist der einzige, der Seitenzuordnung
garantiert — und damit überhaupt erst „jede Seite hat ihre echte Nummer" prüfbar
macht.

Visuelle Referenztests (Pixel-Diff) sind nicht enthalten: In der Sandbox fehlt
jedes Renderwerkzeug (`pdftoppm`, `gs`, `mutool` — nicht vorhanden; Playwright
bringt kein Chromium mit). Die Prüfung bleibt deshalb geometrisch (Position,
Seitenzuordnung, Zeichengleichheit) statt pixelbasiert. Das ist eine
Einschränkung der Aussage, nicht der Tests: Ein fehlender Glyph, eine fehlende
Zeile oder eine falsche Seitenzahl wird rot.

---

## 8. Geänderte Dateien

**Neu**

* `core/paper.ts` — A4-Satzfläche in mm (eine Quelle für beide Renderer)
* `core/text-measure.ts` — Helvetica-Metrik, `wrapText`, `fitWidth`, mm/pt
* `core/pdf-text.ts` — `safe`, `sanitizePdfText`, `TRANSLITERATIONS`, Hinweiszeile
* `core/tiling.ts` — Kachelgeometrie (`tilePiece`, `allTiles`)
* `core/export-content.ts` — `ExportContent`/`ExportInput`, Spaltenbreiten
* `core/page-plan.ts` — `planPages` (der einzige Paginator)
* `ui/printDocument.ts` — UI-Vertrag: Warn-/Fehlerzeilen, Material, Anleitung
* `src/_tests/support/pdf-inspect.ts` — PDF-Leser für Abnahmetests
* `src/_tests/pdf-export-audit.test.ts` — 21 Abnahmetests zu #97/#99/#100/#113/#153

**Umgebaut**

* `core/pdf.ts` — Rendert nur noch `PagePlan`-Seiten; `drawTile` bekommt die
  Kachelzuordnung aus dem Plan; keine eigene Seitenzählung mehr; fehlende
  Pflichtstrings werden zu `''` statt zu `undefined`.
* `core/export.ts` — dito für HTML; `planPrint`/`printPageCount`/`printInput`
  als öffentliche Vertragsfläche; Zellen drucken `text` statt `<br>`-Stücke;
  `buildSinglePieceSvg` setzt Hinweise ins `viewBox`.
* `ui/App.tsx`, `ui/PatternView.tsx`, `ui/Warnings.tsx` — nutzen den gemeinsamen
  Vertrag; eigene Warnzeilen- und Seitenzähl-Logik entfernt.
* `AGENTS.md` — Sollwerte (1327 Unit-Tests / 55 Dateien, 141 E2E, pdf-Chunk).

**Nicht angefasst:** `TEMPLATES`, `LEGACY_TEMPLATES`, `FORMS`, Modulgeometrie,
Materialformeln, Hashes der öffentlichen Vorlagen (unverändert).

---

## 9. Offene Punkte (bewusst nicht behauptet)

* **Browser-Pagination** ist in dieser Umgebung nicht belegbar (kein Chromium);
  CI führt die 141 Playwright-Tests weiterhin aus.
* **Pixel-Referenzvergleich** fehlt (kein Renderwerkzeug in der Sandbox).
* **Font-Embedding** wurde bewusst nicht umgesetzt (Budget, Lizenz, Nutzen);
  die Transliterationstabelle ist die verbindliche Zuordnung.
* **pdf-Chunk 454 kB** liegt nahe am Budget von 460 kB. Die nächste
  Export-Erweiterung braucht eine Entscheidung über Lazy-Loading oder Budget.
