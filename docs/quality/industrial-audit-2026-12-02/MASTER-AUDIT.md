# MASTER-AUDIT — industrieller forensischer Audit „Organizer Studio" (Sew)

**Datum:** 2026-12-02 · **Commit:** `d9c1fb549b5ebed6e7c430b0c1350cf6b9750444` (`main`, Merge PR #52)
**Branch dieser Arbeit:** `arena/f3cc037d-sew` · **Produktivcode unverändert** (nur dieses Verzeichnis)
**Sprache:** Deutsch · **Begleitdateien:** `ARCHITECTURE-MAP.md`, `TEST-COVERAGE-MATRIX.md`,
`FINDINGS.json` (maschinenlesbar, alle 44 Befunde mit allen Pflichtfeldern), `PRIORITY-ROADMAP.md`

---

## 1. Auftrag und Methode

Auftrag war ein forensischer Master-Audit als Grundlage für spätere Implementierungsaufträge:
vollständige Bestandsaufnahme, echte Test-Baseline auf `main`, Neubewertung aller Befunde
`M-01…M-72` aus `docs/quality/MASTER-AUDIT-2026-11-29.md`, eine unabhängige Fehlersuche und
eine priorisierte Befundliste.

**Grundsatz dieses Audits:** keine Angabe wurde aus der Projektdokumentation übernommen.
Jede Zahl stammt aus einem Befehl, der am 2026-12-02 in diesem Klon ausgeführt wurde:

| Mittel | Zweck |
| --- | --- |
| `npx tsc --noEmit`, `npx eslint .`, `npx vitest run`, `npm run build`, `npm run size`, `npm run verify:templates` | Test-Baseline |
| `npx playwright test --list` | E2E-Inventar (läuft ohne Browser) |
| `gh run list/view`, `gh api …/annotations`, `gh issue list`, `gh pr list` | CI-, Deploy- und Issue-Stand |
| `grep -n`, `wc -l`, `sed -n` | Fundstellen, Zeilenangaben, Inventar |
| Vitest-Sonden `app/src/_tests/zz-probe-*.test.ts` | **echte Ausführung** von `construct()`, `buildPrintHtml()`, `buildPdf()`, `toSvg()`, Store- und Projekt-Funktionen |

Die Sonden sind nach der Messung gelöscht (`git status --porcelain` zeigt ausschließlich dieses
Verzeichnis). Alle Messwerte stehen in `FINDINGS.json` unter `actual`/`repro`.

**Was ausdrücklich nicht geprüft werden konnte** (und deshalb als `NOT_VERIFIED` markiert ist):
Browser-Verhalten (Chromium ist in der Sandbox nicht installierbar — `cdn.playwright.dev`
antwortet mit `ECONNRESET`; `playwright test --list` funktioniert dagegen und nennt 112 Tests)
und physische Maßhaltigkeit (keine Testnähung, kein Drucker).

---

## 2. Ergebnis in Kürze

| Kennzahl | Wert |
| --- | --- |
| Befunde gesamt | **44** (P0 1 · P1 10 · P2 20 · P3 13) |
| davon bewiesen (`CONFIRMED`) | 36 |
| davon aus dem Code abgeleitet (`CONFIRMED_STATIC`) | 5 |
| davon nicht prüfbar (`NOT_VERIFIED`) | 3 |
| Alt-Befunde neu bewertet | 72 (+ ältere Audit-IDs, siehe §5) |
| Alt-Befunde **behoben** | M-04, M-14, M-28 |
| Alt-Befunde **nicht reproduzierbar** | M-19, M-22, M-33, M-47, M-50, M-51, M-53, M-58, M-59, M-61, M-62, M-64, M-66 |
| Alt-Befunde **strittig/widerlegt** | M-02 (Kaufmenge), M-55 (Kaufmenge) |
| Unit-Tests | 613/613 grün, 36 Dateien, 0 skipped |
| E2E | 112 Tests, CI grün; lokal **nicht ausgeführt** |
| `main` | CI **success**, Deploy **success** (gated) |

**Kernaussage:** Die Plattform ist technisch solide (Typecheck, Lint, 613 Unit-Tests, gated
Deploy, Budgets eingehalten) — aber die **fachliche Freigabe ist nicht belastbar**. Ein
Projekt kann `0 Fehler · exportierbar · Qualität 89/B` melden und trotzdem Zuschnitte
enthalten, die sich um 25 mm überlappen (`IA-01`). Das Invarianten-System, das genau das
fangen soll, meldet in vier Fehlerszenarien `0 Verstöße` (`IA-12`), und 87 von 123 Regeln
werden in 1.872 testbaren Konstruktionen nie ausgelöst (`IA-21`).

---

## 3. Test-Baseline (Kurzfassung, Details in `TEST-COVERAGE-MATRIX.md`)

```
npm ci                 → added 168 packages in 6s                                  Exit 0
npx tsc --noEmit       → 0 Fehler                                                  Exit 0
npx eslint .           → 0 Fehler, 0 Warnungen                                     Exit 0
npx vitest run         → 613 Tests / 36 Dateien / 178 Suiten · 613 grün · 0 skip   Exit 0
npm run build          → 330 Module, 516 ms · index 372,79 kB (gzip 104,55)        Exit 0
npm run size           → index 364,1/101,4 · pdf 440,6/180,7 → OK                  Exit 0
npm run verify:templates → 75 Tests grün                                           Exit 0
npx playwright test --list → 112 Tests, 18 Spec-Dateien                            Exit 0
npx playwright test    → NICHT AUSGEFÜHRT (Chromium-Download ECONNRESET)
gh run list --branch main → CI 46968561331 success · Deploy 46969257304 success
gh api …/check-runs/143776386483/annotations → PW_STATS expected=112 unexpected=0 flaky=0
gh issue list → 0 offen · gh pr list → 0 offen · git rev-list --count HEAD → 1
```

**Grüner Lauf ≠ fachliche Korrektheit:** Das Gegenbeispiel ist `IA-01` — zwei M01-Module mit
`inhaltTiefe: 25` ergeben überlappende Zuschnitte bei `errorCount 0` und `canExport.ok true`.
Kein der 613 Tests prüft Fußabdruck gegen Zuschnitt.

---

## 4. Bestandsaufnahme (Kurzfassung, Details in `ARCHITECTURE-MAP.md`)

* **Produktcode 29.934 Zeilen** in 45 Dateien: `core/` 17.773 (17 Dateien), `state/store.ts`
  1.334, `ui/` 8.879 (26 Dateien), `i18n/de.ts` 1.936 (1.743 Schlüssel).
* **12 Grundformen** (`forms.ts:1507`) und **27 Module** (`modules.ts:3454`), davon 9
  Außen-/Snap-on-Module; vollständige Tabellen in `ARCHITECTURE-MAP.md` §2–3.
* **Eine einzige Pipeline**: `construct()` (`construction.ts:1877`) erzeugt Platzierung,
  Zuschnitte, Materialien, Operationen, Findings, Bewertung und Hash. Alle fünf Ansichten und
  alle drei Exporte lesen daraus.
* **123 Regel-IDs**, 122 mit i18n-Texten; **36 in 1.872 Konstruktionen erreichbar**.
* **CI/Deploy**: zwei Jobs (`check`, `e2e`), Deploy über `workflow_run` mit
  `if: conclusion == 'success'` — der Vor-Audit-Befund „deployt trotz Rot" ist behoben.

---

## 5. Neubewertung des Vor-Audits `M-01…M-72`

Grundlage ist die Titelliste aus `docs/quality/MASTER-AUDIT-2026-11-29.md:74–146` (am
2026-12-02 gelesen). **Kein Befund gilt als offen, weil er dort steht, und keiner als
erledigt, weil ein PR existiert.** Ein Diff gegen den damaligen Stand ist nicht möglich:
Der Basis-Commit `b303bf9` ist im Klon nicht vorhanden (`git cat-file -t b303bf9` → Fehler,
`git rev-list --count HEAD` → 1).

| Alt | Thema (Kurztitel) | Neubewertung | Beleg / neuer Befund |
| --- | --- | --- | --- |
| M-01 | Finish-Phasen-Sortierung | **CONFIRMED** | `finish` = topstitch-edge → **final-check** → attach-snap → attach-button → **IA-03** |
| M-02 | Überbreites Teil / unmögliche Kaufmenge | **TEILS WIDERLEGT** | Kaufmenge gemessen **ausreichend** (0,27 m × 1400 = 378.000 mm² ≥ 243.576 mm²). Der Überbreiten-Aspekt bleibt: `valid:false` + `oversizedPieceIds` bei 0 Fehlern → **IA-02** |
| M-03 | Persistenz `setPar`/`beforeunload` | **CONFIRMED** | Store 1 Modul, `os.current.v2` 0 Module → **IA-04** |
| M-04 | Roter Test + ungated `pages.yml` | **FIXED** | 613/613 grün; Deploy gated; CI + Deploy success |
| M-05 | P-06-Einheitenfehler (m² vs. m) | **CONFIRMED (Folge)** | `amount` in m², `display` in m, Basis nennt Fläche → **IA-14** |
| M-06 | Nicht-eindeutige `CutPiece.id` | **CONFIRMED** | 21 cut-Pieces, 11 eindeutige ids, `kanal` 5× |
| M-07 | `applyFindingFix` dismissed bedingungslos | **CONFIRMED** | `dismissed` überlebt `undo()` → **IA-05** |
| M-08 | Schatten-Geometrie `evaluateModuleParametrics` | **CONFIRMED (2 Module)** | M07 35×90 vs. 94×62, M08 36×90 vs. 42×90 → **IA-10** |
| M-09 | Kopierliste ohne „ca." | **CONFIRMED** | `buildPlainList()` ohne Genauigkeit → **IA-43** |
| M-10 | Rohschlüssel `piece.*` in Regeltexten | **CONFIRMED** | „Teil **piece.panel-aussen** ist 532 mm breit" → **IA-20** |
| M-11 | `widenBase` jenseits `LIMITS.max` | **CONFIRMED** | Ziel 620/652 bei max 600, danach 3 Fehler → **IA-08** |
| M-12 | Zuschnittplan mit Roh-IDs, gekappt | **CONFIRMED** | Kapazitätsbruch `6/8`, `slice(0,14)` → **IA-25** |
| M-13 | `noteKey` nie gerendert | **CONFIRMED** | 28/28 Teile mit noteKey, 0 Texte im Export → **IA-18**; ISO-Angaben fehlen nur im PDF → **IA-19** |
| M-14 | Ignorierte `placement = edge` | **FIXED** | M07/M08/M19/M22–M25 `edge right`, M13/M20/M26 `edge top` (gemessen). Übrig: UI filtert Rollen nicht → **IA-09** |
| M-15 | Elastik-Basis nicht nachrechenbar | **CONFIRMED** | 6 × 26 + 20 = 176 mm, `amount` 196 mm → **IA-15** |
| M-16 | Gurtband-Basis bei `anzahl > 1` | **CONFIRMED (nicht behoben)** | 3 × 70 + 2 × 10 = 230 mm, `amount` 270 mm → **IA-15** |
| M-17 | `safe()` korrumpiert `⌀ ≥ ≤ ↔` | **CONFIRMED (kleiner)** | 21/71, 25/77, 30/96 Texte verändert; **2** `?` (aus `⌀ 18 mm`) → **IA-35** |
| M-18 | Seitenzahl-Vertrag | **CONFIRMED** | PDF 21 vs. `totalPages` 22 / HTML 22 → **IA-34** |
| M-19 | Teilezahl = Zeilenzahl statt Σ`count` | **NICHT REPRODUZIERBAR** | 21 cut-Pieces = Σ`count` 21 |
| M-20 | PDF-Deckblatt zählt verworfene Warnungen | **NICHT GEPRÜFT** | PDF-Textebene komprimiert; ohne Extraktion nicht belegbar |
| M-21 | Modulschritte ohne `{modul}`/`{nr}` | **TEILS BEHOBEN** | 31/36 Operationen mit `moduleId`, 1 Text ohne Nummer |
| M-22 | `seamAllowanceMm` wirkt nicht auf Randzugaben | **NICHT REPRODUZIERBAR** | `edgeAllowances` folgen der Nahtzugabe (10/4/4/4 → 10/10/10/10 → 20/20/20/20); bei 20 mm greift V-G-05 (error) |
| M-23 | `extraGroups` ohne `min(certainty)` | **CONFIRMED (Folge)** | RV-Hinweis am falschen Typ, `certainty` uneinheitlich → **IA-17** |
| M-24 | Material-Traceability `sources: []` | **CONFIRMED** | Garn `sources 0` in allen drei Vorlagen → **IA-16** |
| M-25 | Einkaufshinweise fehlen / RV-Hinweis falsch | **CONFIRMED** | „Endlos-RV …" an `rv-trennbar-4mm`; Elastik/Garn ohne Hinweis → **IA-17** |
| M-26 | Einlagen-Plan ohne Restehinweis | **NICHT GEPRÜFT** | UI-Textprüfung ohne Browser nicht durchgeführt |
| M-27 | Import akzeptiert Parameter außerhalb `fields` | **CONFIRMED** | `saumbreite 5000` akzeptiert, danach 0 Fehler → **IA-13** |
| M-28 | Tabbar-Badge in 4/5 Ansichten wirkungslos | **FIXED** | Warnungs-Sheet auf App-Ebene gemountet, Badge ruft global `setWarnOpen(true)` |
| M-29 | Zeilenlöschung ohne Rückfrage | **NICHT GEPRÜFT** | UI-Dialog, ohne Browser nicht belegbar |
| M-30 | M06 mit Defaults sofort 3 Fehler | **CONFIRMED** | base 240×200 → V-G-13, V-G-14, V-M06-02 (error) |
| M-31 | Export-Bytes zeitabhängig | **NICHT REPRODUZIERBAR** | `construct()` deterministisch (hash, pieces, operations, SVG identisch); einzig der Dateiname trägt keinen Zeitstempel → **IA-33** |
| M-32 | Dateinamen weichen von der Doku ab | **TEILS** | `fileName()` = `mein-etui_schnittmuster.pdf` (Zeitstempel fehlt) → **IA-33** |
| M-33 | HTML-Materialtabelle: leere Spalte | **NICHT REPRODUZIERBAR** | 0 leere `<td>`, 20 `<th>` |
| M-34 | Invarianten-Lücken / Gating | **CONFIRMED** | 0 Verstöße in 4 Fehlerszenarien (bis `errors 3`) → **IA-12** |
| M-35 | PDF-Modultabelle auf 14 Zeilen gekappt | **CONFIRMED** | `pdf.ts:405` `slice(0, 14)` → **IA-25** |
| M-36 | Tote Regel `V-G-04` | **CONFIRMED** | einziger Verweis `evaluation.ts:259`, keine i18n → **IA-22** |
| M-37 | Umgangene i18n, harter Fallback | **TEILS** | fehlende Schlüssel `mat.planHint`, `mat.hint.scraps` belegt → **IA-28**; hartkodierte Literale nicht einzeln geprüft |
| M-38 | Import mit unbekanntem `typeId` | **NICHT GEPRÜFT** | im Vor-Audit selbst als DISPUTED geführt |
| M-39 | X/Y-Felder `min={0}` | **CONFIRMED** | `Properties.tsx:404/:415` `min={0}` vs. Außenmodule `x −35`, `y −34` → **IA-30** |
| M-40 | `findingKey` enthält `JSON(values)` | **CONFIRMED** | 1-mm-Änderung erzeugt anderen Key → Entlassung verfällt |
| M-41 | Playwright-Gate weich (`retries: 1`) | **CONFIRMED (latent)** | `playwright.config.ts:7`; im letzten Lauf `flaky=0` → **IA-38** |
| M-42 | Checkliste bleibt nach Änderung abgehakt | **CONFIRMED (Ursache)** | Schlüssel `sew:steps-done:<projectId>` → **IA-29** |
| M-43 | Bibliothek speichert still max. 30 | **CONFIRMED** | 32 × speichern → 30 Einträge, Rückgabe immer `true` → **IA-11** |
| M-44 | „Alle beheben"-Toast verschweigt Fehler | **NICHT GEPRÜFT** | Toast-Text ohne Browser nicht belegbar; die Fix-Wirkungslosigkeit selbst ist belegt → **IA-07** |
| M-45 | Drag: komplette Konstruktion pro Move | **CONFIRMED** | 10,41 ms bei 24 Modulen, 56,46 ms bei 100 → **IA-39** |
| M-46 | Eckenradius > h/2 bleibt im Modell | **CONFIRMED** | radius 60 bei 80 mm Höhe bleibt im Teil → **IA-44** |
| M-47 | HTML-Anleitung eine einzige Section | **NICHT REPRODUZIERBAR** | 22 `<section>` für 19 Schritte |
| M-48 | Toter Code / Vertragsdrift | **TEILS** | `noteKey` ohne Verbraucher belegt → **IA-18**; `dependsOn` nicht einzeln geprüft |
| M-49 | Grammatik/Plural in Exporttexten | **TEILS** | `print.piece`/`print.pieces` korrekt; fehlende Schlüssel belegt → **IA-28** |
| M-50 | Fläche = Bounding-Box statt Kontur | **NICHT REPRODUZIERBAR** | 0 Teile mit Kontur-Polygon (>4 Ecken) — alle Stoffteile sind Rechtecke |
| M-51 | Nicht-Monotonie der Stoffhöhe | **NICHT REPRODUZIERBAR** | im Vor-Audit 0/200; hier nicht erneut getestet |
| M-52 | Garn-Basis „Nahtlänge" ist Zuschnitt-Umfang | **CONFIRMED** | `basisNaht 12.376` = Σ 2·(w+h)·count der Zuschnitte, Netto-Umfang 11.316 → **IA-15** |
| M-53 | V-G-20 gegen 900 statt 882 mm | **NICHT REPRODUZIERBAR** | V-G-20 wird bei M17 für 400/900/1370/1400 nie emittiert |
| M-54 | Doku-Zusammenfassung fehlt im UI | **NICHT GEPRÜFT** | UI-Textprüfung ohne Browser nicht durchgeführt |
| M-55 | `rawMeters` rundet nach oben | **CONFIRMED (Folge harmlos)** | `ceilCentimetersToMeters`; Kaufmenge ist dadurch **nicht** zu klein → **IA-14** |
| M-56 | Doku-vs.-Code-Drift | **CONFIRMED** | 14 Abweichungen mit Fundstelle → **IA-36** |
| M-57 | M01 `inhaltTiefe` verbreitert Netz (P0) | **CONFIRMED (P0)** | Zuschnitt 95 mm bei 70 mm Raster, 0 Fehler, Freigabe → **IA-01** |
| M-58 | M04 Footprint 26 vs. Stoffteil 40 (P0) | **WIDERLEGT** | `book` ist die aufgeschlagene Ansicht (2 × Fläche + Bund); base 120 + M02 300 → 2 Fehler, Freigabe gesperrt. Übrig: Stoffbreiten-Überlauf → **IA-02** |
| M-59 | Faltkante vs. Netzkasten | **TEILS** | Streifenlänge korrekt (480 = 200 + 2 × 140); **Falzlinien unsortiert** → **IA-27** |
| M-60 | M02 Umschlag oben/unten | **NICHT GEPRÜFT** | Operationstext vs. Geometrie nicht einzeln nachgestellt |
| M-61 | `Schnitt = Netz + 2·NZ` verletzt | **NICHT REPRODUZIERBAR** | compartment divider 40×130 = dividerInterfacing 40×130 |
| M-62 | Zwei Kapazitätsmodelle M04 | **NICHT REPRODUZIERBAR** | capacity 6/8, `fits true`, keine V-M04-Meldung |
| M-63 | Fixes nie nachvalidiert | **CONFIRMED** | `widenBase` → 3 Fehler bleiben → **IA-07** |
| M-64 | M21 achsenblinde Regeln | **NICHT REPRODUZIERBAR** | rotation 0/90/180/270 → 0 Fehler, rect tauscht korrekt |
| M-65 | `steg` toter Parameter, `sections = 1` | **CONFIRMED** | steg 0 ≡ steg 20; `sections 1` → 20-mm-Teil, 0 Fehler → **IA-26** |
| M-66 | M21/M13 schaltet V-G-25 ab | **NICHT REPRODUZIERBAR** | V-G-25 wird gar nicht emittiert → **IA-21** |
| M-67 | 4 Modulregeln unerreichbar | **CONFIRMED (größer)** | 17 von 95 `V-M*`-Regeln erreichbar → **IA-21** |
| M-68 | `projectHash` ignoriert `locked` | **CONFIRMED** | beide Hashes `d09aac3a` → **IA-32** |
| M-69 | M07-Griff sättigt bei 90 mm (SUSPECTED) | **NICHT GEPRÜFT** | Griff-Verhalten ist Browser-Interaktion |
| M-70 | M18 „gemeinsame Bodennaht" (SUSPECTED) | **NICHT GEPRÜFT** | Operationstext vs. Teile nicht nachgestellt; `stufenVersatz`/`vorderHoehe` wirken (gemessen) |
| M-71 | Punktzahl durch Hausnorm (SUSPECTED) | **CONFIRMED** | Nahtzugabe 4 ≡ 10 → 100/A+; 20 → 49/F → **IA-23** |
| M-72 | V-G-26 prüft nur `> 0` (SUSPECTED) | **TEILS** | V-G-26 wird im Sweep nicht emittiert → **IA-21** |

**Ältere Auditberichte** (`docs/quality/construction-core-*`, `editor-usability-*`,
`export-pdf-*`, `geometry-parametric-*`, `material-cutting-*`, `performance-bundle-*`,
`responsive-a11y-*`, `ringband-*`, `security-persistence-*`, `test-coverage-*`, `ui-editor-*`,
`verification-*`): Ihre Befunde sind im Vor-Audit zu `M-01…M-72` zusammengeführt
(Spalte „Quelle" in `MASTER-AUDIT-2026-11-29.md:74–146`). Sie wurden über diese Zuordnung
mitbewertet; eine eigene Neubewertung jeder historischen ID würde dieselben Code-Stellen
treffen. Wo die Zuordnung eine UI- oder Browser-Aussage trifft, steht sie oben als
**NICHT GEPRÜFT**.

---

## 6. Befunde P0 und P1 im Volltext

> Alle Felder (auch `regressionTest`, `dependsOn`, `previousId`) stehen maschinenlesbar in
> `FINDINGS.json`.

### IA-01 · P0 · Zuschnitte überlappen den Fußabdruck — bei erteilter Freigabe
* **Engine/Funktion:** `construction.ts` — `occupied()` (:254) vs. `buildPieces()` (:1312)
* **Tatsächlich:** Zwei M01-Module belegen `x=10 w=70` und `x=80 w=70` (sie berühren sich).
  Ihre Zuschnitte `piece.fach` sind aber je **95 × 70 mm** breit (`inhaltTiefe 25` verbreitert
  das Netz, nicht den Fußabdruck) — die Teile überdecken sich beim Nähen um 25 mm.
  `errorCount 0`, `warnCount 1` (V-G-10), `canExport.ok true`, Score **89 (B)**.
* **Repro:** `blankProject`, base 280×240, `2 × makeInstance('M01','r1',{inhaltTiefe:25})`.
* **Erwartet:** Belegter Platz = tatsächlicher Zuschnitt; Überlappung ist ein Fehler, der die
  Freigabe blockt.
* **Fachliche Auswirkung:** Der Zuschnittplan ist physisch nicht ausführbar — zwei Fächer auf
  derselben Fläche, eines fehlt im Produkt. Die Freigabe ist falsch.
* **Lösung:** `occupied()` auf `parametric.outerWidthMm` umstellen, `buildPieces()` auf
  denselben Wert normieren, pairwise-Überlappungs-Invariante, Regel mit Fix `spread`.
* **Regressionstest:** pairwise Schnittfläche aller `cutRects` = 0 für alle 27 Module ×
  Parametereckwerte; das Repro-Projekt liefert `errorCount > 0` und `canExport.ok === false`.
* **Abhängig von:** IA-10 · **Status:** CONFIRMED · **Vor-Audit:** M-57

### IA-02 · P1 · Zuschnitt breiter als die Stoffbreite — Plan ungültig, Freigabe bleibt
* **Engine:** `nesting.ts:2120` (`valid`, `oversizedPieceIds`), `construction.ts:1896` (V-G-12)
* **Tatsächlich:** Alle drei Vorlagen bei 400 mm Stoffbreite: `oversizedPieceIds ['panel-aussen']`,
  `valid false`, aber `errorCount 0`, nur 2 × V-G-12 (**warn**), `canExport.ok true`.
* **Repro:** `TEMPLATES[0].build()` mit `settings.fabricWidthMm = mm(400)`.
* **Erwartet:** `valid === false` blockiert die Freigabe; V-G-12 wird zum Fehler; Fix
  `splitPanel`/`widenFabric`.
* **Auswirkung:** Der Nutzer druckt einen Schnitt, dessen Hauptteil (532/610/536 mm) breiter ist
  als sein Stoff (400 mm) — nicht zuschneidbar.
* **Test:** `oversizedPieceIds.length > 0` ⇒ `errorCount > 0` ∧ `canExport.ok === false`.
* **Abhängig von:** IA-20 · **Status:** CONFIRMED · **Vor-Audit:** M-02 (korrigiert), M-58 (widerlegt)

### IA-03 · P1 · Endkontrolle vor den Befestigungsschritten
* **Engine:** `construction.ts:1844` (Sortierschlüssel)
* **Tatsächlich:** `finish` = `op.topstitch-edge` → **`op.final-check`** → `op.attach-snap` →
  `op.attach-button`. Ursache: `moduleId` (Zufalls-ID) ist Teil des Schlüssels.
* **Repro:** base 400×400 mit M08, M22, M01.
* **Erwartet/ Lösung:** Sub-Phasen-Priorität vor `moduleId`; Test: `index(final-check) >
  max(index(attach-*))`. · **Status:** CONFIRMED · **Vor-Audit:** M-01

### IA-04 · P1 · Kein Autosave — Änderungen erst nach explizitem Speichern
* **Engine:** `store.ts:344` (`setPar`), `:321` (`saveCurrent` nur in `save()`), `project.ts:555`
* **Tatsächlich:** Nach `newProject` + `addModule` hat der Store 1 Modul, `os.current.v2` aber
  0. Kein `beforeunload`/`pagehide` in `src/`.
* **Repro:** `newProject({force:true})` → `addModule('M01', rowId)` → `loadCurrent().modules.length === 0`.
* **Lösung:** Debounced-Autosave + Warnung beim Schließen + echter „Gespeichert"-Indikator.
* **Status:** CONFIRMED · **Vor-Audit:** M-03

### IA-05 · P1 · Undo stellt entlassene Meldungen nicht wieder her
* **Engine:** `store.ts:1106` (`applyFindingFix` → `dismiss`)
* **Tatsächlich:** Nach `dismiss` + `undo` ist `session.dismissed.length` weiterhin 1, während
  das Projekt auf den Vorzustand zurückfällt.
* **Lösung:** `dismissed` in den Undo-Stapel oder Dismiss als reversibles Kommando.
* **Status:** CONFIRMED · **Vor-Audit:** M-07

### IA-06 · P1 · Zuschnitte mit Höhe 0 im Plan
* **Engine:** `construction.ts:1312`, `nesting.ts:221`
* **Tatsächlich:** `piece.rv-band` 180×0 (M03), `piece.elastik-band` 196×0 (M04),
  `piece.kanal-teilung` 214×0 (M06) — alle `kind: 'length'`, aber als Rechteck geführt.
* **Lösung:** Bandware als Länge modellieren und im Plan als eigener Abschnitt ausweisen.
* **Status:** CONFIRMED · **Vor-Audit:** M-59/M-19 (Teil)

### IA-07 · P1 · Fixes werden nicht nachvalidiert
* **Engine:** `fixes.ts:59`
* **Tatsächlich:** `widenBase 620` → `base.widthMm 600`, danach weiterhin 3 Fehler
  (V-G-01, 2 × V-M02-02).
* **Lösung:** `applyFix` → `{project, resolved, remainingFindings}`; UI meldet `resolved === false`.
* **Status:** CONFIRMED · **Vor-Audit:** M-63, M-65

### IA-08 · P1 · Fix-Zielwert liegt außerhalb der Limits (Sackgasse)
* **Engine:** `fixes.ts:70` (clamp), `practice.ts` (`LIMITS.baseWidthMm.max = 600`)
* **Tatsächlich:** Vier Fixes empfehlen `widenBase` mit 620/600/600/**652** mm — zwei davon
  sind unerreichbar; nach dem Klemmen bleiben 3 Fehler.
* **Lösung:** Zielwert auf `LIMITS` klemmen, sonst Fix-Kette (`shrinkModules` → `splitRow` →
  `removeModule`). · **Status:** CONFIRMED · **Vor-Audit:** M-11

### IA-09 · P1 · Bibliothek ignoriert die Rollenkompatibilität
* **Engine:** `Library.tsx:118`, `forms.ts:1590`, `construction.ts:724/836` (V-G-35)
* **Tatsächlich:** `round` + M20 (handle) → `V-G-35:error`, `canExport false`, einziger Fix
  `removeModule`. Die Bibliothek zeigt das Modul weiterhin ohne Einschränkung.
* **Lösung:** `roleCompatible()` in der Bibliothek und an den Drop-Zielen anwenden.
* **Status:** CONFIRMED · **Vor-Audit:** M-14 (Rest), M-17 (Teil)

### IA-10 · P1 · Zwei Quellen für die Außenmaße eines Moduls
* **Engine:** `parametric.ts:461` vs. `modules.ts` (`ModuleDef.width/height`)
* **Tatsächlich:** M07 `35×90` (def/rect) vs. `94×62` (parametric, im Druck angezeigt),
  Zuschnitt `50×220`; M08 `36×90` vs. `42×90`, Zuschnitt `52×90`. 25/27 Module stimmen überein.
* **Lösung:** eine Quelle, Konsistenz-Invariante. · **Status:** CONFIRMED · **Vor-Audit:** M-08

### IA-11 · P1 · Bibliothek kappt still auf 30 Projekte
* **Engine:** `project.ts:540`
* **Tatsächlich:** 32 × `saveToLibrary` → 30 Einträge, alle Rückgaben `true`.
* **Lösung:** `{ok, evicted}` zurückgeben, UI-Warnung, Kapazität konfigurierbar.
* **Status:** CONFIRMED · **Vor-Audit:** M-43

---

## 7. Befunde P2 (20) und P3 (13) — Übersicht

Volltext mit allen Pflichtfeldern in `FINDINGS.json`.

| ID | P | Kurzbeschreibung | Status |
| --- | --- | --- | --- |
| IA-12 | P2 | Invarianten melden 0 Verstöße in 4 Fehlerszenarien | CONFIRMED |
| IA-13 | P2 | Import akzeptiert Parameter außerhalb der Feldgrenzen | CONFIRMED |
| IA-14 | P2 | Angegebene Basis-Formel reproduziert die Kaufmenge nicht (0,17 m vs. 0,27 m) | CONFIRMED |
| IA-15 | P2 | Kurzwaren-Basis nicht nachrechenbar (176/196, 230/270, „Nahtlänge" = Zuschnitt-Umfang) | CONFIRMED |
| IA-16 | P2 | Material-Rückverfolgung fehlt (Garn `sources: 0`) | CONFIRMED |
| IA-17 | P2 | Kaufhinweis am falschen RV-Typ, keine Hinweise für Elastik/Garn | CONFIRMED |
| IA-18 | P2 | `noteKey` auf jedem Teil, 74 Texte, kein Verbraucher | CONFIRMED |
| IA-19 | P2 | PDF verliert die ISO-Angaben der Anleitung (HTML 14/19/31, PDF 0) | CONFIRMED |
| IA-20 | P2 | Rohe Objekt-Keys in Regeltexten („Teil piece.panel-aussen") | CONFIRMED |
| IA-21 | P2 | Nur 36 von 123 Regeln in 1.872 Konstruktionen erreichbar | CONFIRMED |
| IA-22 | P2 | `V-G-04` toter Zweig ohne i18n | CONFIRMED |
| IA-23 | P2 | Bewertung unabhängig von der Nahtzugabe (100/100/49) | CONFIRMED |
| IA-24 | P2 | Radius-Bereich enthält immer fehlerhafte Werte | CONFIRMED |
| IA-25 | P2 | Kapazitätsbruch als Beschriftung, PDF-Tabelle auf 14 Zeilen gekappt | CONFIRMED |
| IA-26 | P2 | M02: `steg` wirkungslos, `sections = 1` erlaubt | CONFIRMED |
| IA-27 | P2 | compartment-Falzlinien unsortiert `[160,420,247,333]` | CONFIRMED |
| IA-28 | P2 | Fehlende i18n-Schlüssel (`mat.planHint`, `mat.hint.scraps`) | CONFIRMED |
| IA-29 | P2 | Anleitungsfortschritt an ephemere Projekt-ID gebunden | CONFIRMED_STATIC |
| IA-30 | P2 | X/Y-Eingabe `min={0}` vs. negative Außenmodul-Koordinaten | CONFIRMED_STATIC |
| IA-31 | P2 | Außenmodule liegen außerhalb des SVG-`viewBox` | CONFIRMED |
| IA-32 | P3 | `locked` fehlt im Projekt-Hash | CONFIRMED |
| IA-33 | P3 | Dateiname ohne Zeitstempel | CONFIRMED |
| IA-34 | P3 | PDF-Seitenzahl weicht ab (21 vs. 22) | CONFIRMED |
| IA-35 | P3 | PDF-Transliteration (`·`→`-`, `×`→`x`, `⌀`→`?`) | CONFIRMED |
| IA-36 | P3 | Doku-Drift: 14 falsche Angaben mit Fundstelle | CONFIRMED |
| IA-37 | P3 | Praxiswerte ohne Kalibrierbeleg (11 × `[H]`) | NOT_VERIFIED |
| IA-38 | P3 | CI-`retries: 1` verdeckt Instabilität | CONFIRMED_STATIC |
| IA-39 | P3 | Kein Performance-Budget (56 ms bei 100 Modulen) | CONFIRMED |
| IA-40 | P3 | `types.ts:57` verweist auf nicht existierende `anchors.ts` | CONFIRMED_STATIC |
| IA-41 | P3 | E2E lokal nicht ausführbar (nur `--list`) | NOT_VERIFIED |
| IA-42 | P3 | Druckmaßhaltigkeit ohne Nachweis | NOT_VERIFIED |
| IA-43 | P3 | Kopierte Einkaufsliste ohne Genauigkeitskennzeichnung | CONFIRMED_STATIC |
| IA-44 | P3 | Eckenradius > h/2 bleibt im Modell (nur Rendering klemmt) | CONFIRMED |

---

## 8. Offene fachliche Fragen (ausdrücklich unbeantwortet)

1. **Maßhaltigkeit im Druck** — ohne Testnähung/Druckmessung nicht belegbar (IA-37, IA-42).
2. **Browser-Verhalten** — Responsive, Sheets, Drag-Flüssigkeit, Druck-Fragmentierung sind ohne
   Chromium nicht prüfbar. `playwright test --list` belegt nur die Suite-Struktur (112 Tests).
3. **87 stumme Regeln** (IA-21) — fachlich gewollte Randfälle oder toter Code? Produktentscheidung.
4. **74 unsichtbare Stückhinweise** (IA-18) — sichtbar machen oder entfernen? Produktentscheidung.
5. **Außenmodule in der Druckvorschau** (IA-31) — sollen Griffe/Riemen sichtbar sein?
6. **Nicht geprüft** (ohne Browser bzw. ohne Extraktion nicht belegbar): M-20, M-26, M-29, M-37
   (hartkodierte Literale), M-38, M-44, M-48 (`dependsOn`), M-54, M-60, M-69, M-70. Diese
   Aussagen wurden **weder übernommen noch widerlegt**.

---

## 9. Reproduktion

```bash
cd app
npm ci --no-audit --no-fund
npx tsc --noEmit && npx eslint . && npx vitest run      # 0 / 0 / 613 grün
npm run build && npm run size && npm run verify:templates
npx playwright test --list                              # 112 Tests (ohne Browser)
gh run list --branch main --limit 6                     # CI + Deploy success
```

Jeder Befund lässt sich mit einer Vitest-Datei nachstellen, die `construct()` aus
`src/core/construction.ts` aufruft — die Repro-Zeilen stehen in `FINDINGS.json` unter `repro`.
Beispiel `IA-01`:

```ts
const b = blankProject();
const p = { ...b, base: { ...b.base, widthMm: 280, heightMm: 240 },
            modules: [makeInstance('M01','r1',{inhaltTiefe:25}),
                      makeInstance('M01','r1',{inhaltTiefe:25})] };
const c = construct(p);
// c.modules → rect {x:10,w:70}, {x:80,w:70}
// c.pieces  → piece.fach 95×70 (zweimal, verschiedene sourceModuleId)
// c.metrics.errorCount === 0 · canExport(c).ok === true · c.evaluation → 89/'B'
```
