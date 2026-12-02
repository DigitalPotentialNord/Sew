# TEST-COVERAGE-MATRIX — gemessene Test-Baseline

**Datum:** 2026-12-02 · **Commit:** `d9c1fb549b5ebed6e7c430b0c1350cf6b9750444` (`main`)
**Umgebung:** Node v22.22.3 · npm 10.9.8 · Sandbox ohne Chromium
**Regel:** Jede Zahl ist **selbst ausgeführt**. Keine Angabe wurde aus `docs/` übernommen.

---

## 1. Ausgeführte Prüfungen

| # | Prüfung | Befehl | Ergebnis | Exit |
| --- | --- | --- | --- | --- |
| 1 | Installation | `npm ci --no-audit --no-fund` | `added 168 packages in 6s` | 0 |
| 2 | TypeScript | `npx tsc --noEmit` | **0 Fehler** | 0 |
| 3 | ESLint (flat, ganzes Projekt) | `npx eslint .` | **0 Fehler, 0 Warnungen** | 0 |
| 4 | Unit-Tests | `npx vitest run --config vitest.config.ts` | **613 Tests / 36 Dateien / 178 Suiten — 613 bestanden, 0 fehlgeschlagen, 0 übersprungen, 0 todo** | 0 |
| 5 | Produktionsbuild | `npm run build` | OK, 330 Module, 516 ms | 0 |
| 6 | Bundle-Budget | `npm run size` | `index` 364,1 kB raw / 101,4 kB gzip (Budget 460/140) · `pdf` 440,6 / 180,7 (Budget 460/200) → OK | 0 |
| 7 | Template-Verifikation | `npm run verify:templates` | 75 Tests bestanden | 0 |
| 8 | E2E-Ausführung | `npx playwright test` | **nicht ausgeführt** (Browser fehlt, siehe §2) | – |
| 9 | E2E-Inventar | `npx playwright test --list` | **112 Tests in 18 Spec-Dateien** (läuft ohne Browser) | 0 |

### 1.1 Build-Output (Originalausgabe)

```
dist/index.html                              1,24 kB │ gzip:   0,59 kB
dist/assets/index-7HzwIj2k.css              70,70 kB │ gzip:  13,73 kB
dist/assets/rolldown-runtime-BLXQ4ufn.js     0,77 kB │ gzip:   0,44 kB
dist/assets/ShortcutsModal-BmVGKwSk.js       1,83 kB │ gzip:   0,75 kB
dist/assets/InstructionsView-9lg5HNem.js     5,90 kB │ gzip:   2,08 kB
dist/assets/MaterialsView-D9MJrKrk.js        6,32 kB │ gzip:   2,32 kB
dist/assets/FoldedPreview-BnDAT4iC.js        7,04 kB │ gzip:   2,49 kB
dist/assets/FabricPlanDiagram-COHwoNRi.js    7,73 kB │ gzip:   2,45 kB
dist/assets/ProjectView-SrcKvERp.js          9,92 kB │ gzip:   3,01 kB
dist/assets/PatternView-BEX_Fxp0.js         16,83 kB │ gzip:   4,79 kB
dist/assets/nesting-CO3Ph4qw.js             26,29 kB │ gzip:   9,43 kB
dist/assets/catalog-CEL7OdU6.js            169,57 kB │ gzip:  33,04 kB
dist/assets/vendor-CMY9WQh6.js             230,29 kB │ gzip:  70,69 kB
dist/assets/index-hhJvOP2O.js              372,79 kB │ gzip: 104,55 kB
dist/assets/pdf-ksXnpiHF.js                451,21 kB │ gzip: 185,86 kB
```

---

## 2. E2E: Inventar verifiziert, Ausführung nicht möglich

**Ausführung blockiert** (Originalausgabe):

```
$ npx playwright install chromium
Error: Failed to download Chrome for Testing 159.0.8154.6 (playwright chromium v1255)
  host: 'cdn.playwright.dev', code: 'ECONNRESET'
```

* `cdn.playwright.dev` ist in der Sandbox nicht erreichbar (Freigabe nur für `github.com`,
  `api.github.com`, `registry.npmjs.org`, `pypi.org`, `files.pythonhosted.org`).
* Kein System-Browser: `which chromium chromium-browser google-chrome google-chrome-stable` → leer.
* `apt-get install chromium` → `Permission denied` (kein root, dpkg-Lock).

**Inventar trotzdem lokal verifiziert** — `playwright test --list` parst die Specs ohne Browser:

```
$ npx playwright test --list          →  112 Tests, 18 Spec-Dateien
acceptance.spec.ts                     40     landing.spec.ts                   27
editor-redesign.spec.ts                14     audit-viewports.spec.ts            5
canvas-toolbar-responsive.spec.ts       5     canvas-labels-audit.spec.ts        4
mobile-layout / mobile-sheets / selection-sheet / toasts-layout / warnings-global  je 2
grammar-, instructions-, materials-, number-input-, pattern-, project-saved-,
project-thumbnails-audit.spec.ts                                                    je 1
```

Das deckt sich exakt mit der CI-Annotation des e2e-Jobs (Run `46968561331`,
Job `143776386483`, ermittelt über `gh api …/check-runs/…/annotations`):

```
PW_STATS total=0 expected=112 unexpected=0 flaky=0 skipped=0
```

→ **112 E2E-Tests, 0 Fehler, 0 flaky, 0 übersprungen in CI.** Die *Ausführung* wurde in diesem
Audit nicht reproduziert; alle Aussagen zu Responsive, Sheets, Drag und Druck-Fragmentierung
sind deshalb als **NOT VERIFIED** markiert (Befund **IA-41**).

Statische Zählung zur Einordnung: `grep -c "^\s*test(" tests/*.spec.ts` = 76 Aufrufe; die
Differenz zu 112 kommt aus Tests, die in `for`-Schleifen erzeugt werden
(`acceptance.spec.ts:332` → 2 Viewports, `:527` → 6 Viewports).

---

## 3. Unit-Tests je Datei (Vitest-JSON-Report, `numTotalTests = 613`)

| Datei | Tests | Datei | Tests |
| --- | --- | --- | --- |
| `construction.test.ts` | 75 | `evaluation.test.ts` | 12 |
| `project.test.ts` | 54 | `fixes.test.ts` | 12 |
| `nesting.test.ts` | 39 | `ui-a11y.test.ts` | 12 |
| `store.test.ts` | 37 | `fix-suggestions.test.ts` | 11 |
| `module-heights.test.ts` | 33 | `ui-forms-closures.test.ts` | 9 |
| `invariants.test.ts` | 32 | `context-bar.test.ts` | 8 |
| `export.test.ts` | 31 | `fabric-plan.test.ts` | 7 |
| `forms-closures.test.ts` | 30 | `i18n.test.ts` | 7 |
| `geometry.test.ts` | 28 | `operations.test.ts` | 7 |
| `mappe-audit.test.ts` | 20 | `nesting-integration.test.ts` | 4 |
| `pdf.test.ts` | 19 | `audit-instructions.test.ts` | 3 |
| `ui-css.test.ts` | 19 | `i18n-completeness.test.ts` | 3 |
| `landing-page.test.ts` | 17 | `materials-units.test.ts` | 3 |
| `parametric-modules.test.ts` | 17 | `audit-materials.test.ts` | 2 |
| `free2d-industrial.test.ts` | 15 | `number-input.test.ts` | 2 |
| `properties.test.ts` | 15 | `grammar-audit.test.ts` | 1 |
| `operations-text.test.ts` | 14 | `pattern-label-audit.test.ts` | 1 |
| `placement.test.ts` | 13 | `project-saved-label.test.ts` | 1 |
| **Summe** | **613** | **36 Dateien, 0 skipped, 0 todo** | |

---

## 4. Doku-Behauptungen vs. Messung (jede Angabe mit Fundstelle)

| Behauptung | Fundstelle | Messung |
| --- | --- | --- |
| „370 Unit-Tests" | `AGENTS.md:21` | **613** |
| „71 Abnahmetests" | `AGENTS.md:22`, `README.md:58` | **112** |
| „Vitest (588) + Playwright (71)" | `AGENTS.md:29` | 613 / 112 |
| „16 Typen `M01…M16`" | `AGENTS.md:80`, `README.md:79` | **27 Module** `M01…M27` |
| „`modules.ts` (1508)" | `AGENTS.md:110`, `README.md:79` | **3.513 Zeilen** |
| „`construction.ts` (957)" | `AGENTS.md:111` | **2.098 Zeilen** |
| „`project.ts` (408) Zod-Schema v2, Migration v1→v2" | `AGENTS.md:115` | **683 Zeilen**, `SCHEMA_VERSION = 4` |
| „`de.ts` (602 Zeilen, 535 Schlüssel)" | `AGENTS.md:118`, `README.md:88` | **1.936 Zeilen, 1.743 Schlüssel** |
| „17 Vitest-Dateien, 370 Tests" | `AGENTS.md:119` | **36 Dateien, 613 Tests** |
| „588 Tests, 30 Dateien" | `AGENTS.md:330`, `:352`, `README.md:57`, `:95` | 613 / 36 |
| „Editor-Chunk ≈ 355 kB" | `AGENTS.md:354` | **372,79 kB** (gzip 104,55) |
| „V-G-11 nicht implementiert" | `AGENTS.md:383`, `PHASE-3.md:17`, `:177` | **implementiert** — `construction.ts:636` emittiert V-G-11 |
| „**228 Tests** in 8 Dateien" | `README.md:231` | 613 / 36 |
| „Editor 388 kB (gzip 111 kB) · PDF 428 kB" | `README.md:233` | 372,79 (104,55) · 451,21 |
| „Praxiswerte v1.2.0 · Schema v2" | `README.md:225`, `PHASE-3.md:3` | `PRACTICE.version = '1.4.0'` (`practice.ts:7`), Schema 4 |
| „15 Regeln" | `PHASE-3.md:17` | **123 Regel-IDs** |
| Golden-Hashes `8cc11318` / `16b4a049` / `02b4ab9d` | `README.md`, `AGENTS.md` | **bestätigt** (Sonde: unverändert) |

→ Befund **IA-36**.

---

## 5. Abdeckungsmatrix: Engine × Test

 **■** dediziert getestet · **□** nur indirekt · **–** kein Testbezug gefunden

| Engine / Funktion | Unit-Test | E2E (CI) | Lücke (Befund) |
| --- | --- | --- | --- |
| `geometry.ts` Rect/Polygon/Hash | **■** `geometry.test.ts` (28) | – | – |
| `forms.ts` 12 Grundformen | **■** `forms-closures.test.ts` (30) | □ `landing.spec.ts` | keine Extremmaß-Tests je `DimSpec` (**IA-24**) |
| `forms.ts` Anker/Rollen | **■** `forms-closures.test.ts` | □ | keine Inkompatibilitäts-Tests (**IA-09**) |
| `forms.ts` Falzlinien | □ | – | Unsortiertheit ungetestet (**IA-27**) |
| `modules.ts` Maße/Teile | **■** `module-heights.test.ts` (33), `construction.test.ts` | □ | 87/123 Regeln ohne Emissionspfad (**IA-21**) |
| `construction.ts` Pipeline | **■** `construction.test.ts` (75) | □ | Footprint ≠ Zuschnitt ungetestet (**IA-01**) |
| `construction.ts` Operationen | **■** `operations.test.ts` (7), `operations-text.test.ts` (14) | □ | Abschluss-Reihenfolge ungetestet (**IA-03**) |
| `construction.ts` Material | **■** `construction.test.ts`, `materials-units.test.ts` (3), `audit-materials.test.ts` (2) | □ | Basis ≠ Kaufmenge ungetestet (**IA-14/IA-15**), `sources` leer (**IA-16**) |
| `nesting.ts` | **■** `nesting.test.ts` (39), `nesting-integration.test.ts` (4), `fabric-plan.test.ts` (7) | – | `valid:false` blockiert Freigabe nicht (**IA-02**) |
| `parametric.ts` | **■** `parametric-modules.test.ts` (17) | – | kein Konsistenztest gegen `ModuleDef.width/height` (**IA-10**) |
| `placement.ts` | **■** `placement.test.ts` (13), `free2d-industrial.test.ts` (15) | □ | kein Performance-Budget (**IA-39**) |
| `evaluation.ts` | **■** `evaluation.test.ts` (12) | – | `V-G-04` toter Zweig (**IA-22**), Score ohne NZ-Kriterium (**IA-23**) |
| `invariants.ts` | **■** `invariants.test.ts` (32) | – | deckt die realen Verletzungen nicht ab (**IA-12**) |
| `fixes.ts` | **■** `fixes.test.ts` (12), `fix-suggestions.test.ts` (11) | – | keine Nachvalidierung (**IA-07**), Ziel über `LIMITS` (**IA-08**) |
| `project.ts` Schema/Migration | **■** `project.test.ts` (54) | □ | Feldgrenzen ungetestet (**IA-13**), Bibliotheks-Cap (**IA-11**) |
| `export.ts` SVG/HTML | **■** `export.test.ts` (31) | □ `pattern-audit.spec.ts` | `noteKey` ohne Verbraucher (**IA-18**), Seitenzahl (**IA-34**), Dateiname (**IA-33**) |
| `pdf.ts` | **■** `pdf.test.ts` (19) | – | `safe()`-Ersatz (**IA-35**), ISO-Angaben fehlen (**IA-19**) |
| `industrial.ts` | **■** `free2d-industrial.test.ts` (15) | – | nur im HTML-Pfad verbraucht (**IA-19**) |
| `i18n/de.ts` | **■** `i18n.test.ts` (7), `i18n-completeness.test.ts` (3), `grammar-audit.test.ts` (1) | – | statisch; fehlende Schlüssel (**IA-28**), rohe Keys in Details (**IA-20**) |
| `state/store.ts` | **■** `store.test.ts` (37) | □ | Persistenz (**IA-04**), Fix+Undo (**IA-05**) ungetestet |
| `ui/Canvas.tsx` (2.037 Z.) | □ `ui-css`, `ui-a11y` | **■** `acceptance`, `canvas-*` | lokal nicht ausgeführt (**IA-41**) |
| `ui/Properties.tsx` (1.088 Z.) | **■** `properties.test.ts` (15), `number-input.test.ts` (2) | □ | X/Y-`min={0}` (**IA-30**) |
| `ui/MaterialsView.tsx` | **■** `audit-materials.test.ts` | □ `materials-audit.spec.ts` | Kopierliste ohne Kennzeichnung (**IA-43**) |
| `ui/InstructionsView.tsx` | **■** `audit-instructions.test.ts` (3) | □ `instructions-audit.spec.ts` | Fortschritts-Bindung (**IA-29**) |
| `ui/PatternView.tsx` | **■** `pattern-label-audit.test.ts` (1) | □ `pattern-audit.spec.ts` | Außenmodule außerhalb viewBox (**IA-31**) |
| `ui/ProjectView.tsx` | **■** `project-saved-label` (1), `mappe-audit` (20) | □ `project-thumbnails-audit` | Bibliotheks-Cap (**IA-11**) |
| `ui/LandingPage.tsx` / `StartScreen.tsx` | **■** `landing-page.test.ts` (17) | **■** `landing.spec.ts` (27) | – |
| Responsive 390/834/1440/1920 px | – | **■** `mobile-*`, `audit-viewports` | **lokal NOT VERIFIED** (**IA-41**) |
| A11y | **■** `ui-a11y.test.ts` (12) | □ | – |

---

## 6. Konkrete Lücken (mit dem Befund, der sie belegt)

1. **Fußabdruck ↔ Zuschnitt** — keine Invariante, kein Test (**IA-01**).
2. **Operationsreihenfolge** — kein Test, dass `op.final-check` nach allen `op.attach-*` liegt (**IA-03**).
3. **Basis ↔ Kaufmenge** — kein Test, dass `basisValues` die `display`-Menge reproduzieren (**IA-14/IA-15**).
4. **Fix-Wirksamkeit** — kein Test, dass `applyFix` das Finding entfernt (**IA-07/IA-08**).
5. **Regel-Erreichbarkeit** — 87 von 123 IDs werden in 1.872 Konstruktionen nie emittiert (**IA-21**).
6. **Import-Feldgrenzen** — `validateProject` prüft nur `0…5000` (**IA-13**).
7. **`locked` im Hash** — kein Test (**IA-32**).
8. **`sources` je Materialzeile** — kein Test, Garn hat 0 Quellen (**IA-16**).
9. **Rollenkompatibilität Form × Außenmodul** — kein Test (**IA-09**).
10. **`DimSpec`-Grenzen vs. Regelwerk** — `cornerRadiusMm` enthält immer fehlerhafte Werte (**IA-24**).
11. **Performance-Budget** — kein Benchmark-Test (**IA-39**).
12. **Seitenzahl-Vertrag** `totalPages` = HTML-Sections = PDF-Seiten (**IA-34**).
13. **`noteKey`-Rendering** — 74 Texte, kein Verbraucher (**IA-18**).
14. **Alle Browser-Pfade** — lokal nicht ausführbar (**IA-41**).
15. **Physische Maßhaltigkeit** — keine Testnähung, kein 100-%-Drucktest (**IA-42**).

---

## 7. CI- und Deploy-Verhalten (über `gh` verifiziert)

```
$ gh run list --branch main --limit 6
46969257304  Deploy to GitHub Pages   success  2026-12-02T20:58:36Z  d9c1fb5
46968561331  CI                       success  2026-12-02T20:54:43Z  d9c1fb5
46968561385  Branch-Schutz-Wächter    success  2026-12-02T20:54:43Z  d9c1fb5
46900166578  Deploy to GitHub Pages   success  2026-12-02T14:13:45Z  b5007db
46900166578  Branch-Schutz-Wächter    success  2026-12-02T14:10:50Z  b5007db
46899618074  CI                       success  2026-12-02T14:10:50Z  b5007db
```

* `main` ist **grün** und deployt gated (`pages.yml` via `workflow_run` +
  `if: conclusion == 'success'`) — der Vor-Audit-Befund `M-04` ist **behoben**.
* Offene Issues: **0** · offene PRs: **0** · 27 PRs insgesamt, zuletzt #52 (merged).
* Verbleibende CI-Schwäche: `playwright.config.ts:7` `retries: process.env.CI ? 1 : 0` —
  ein erstversuchsroter Test gilt als „flaky" und damit als grün (**IA-38**).
  Im aktuellen Lauf `flaky=0`, die Schwäche ist latent.
* Git-Historie: **1 Commit** (`d9c1fb5`, Squash-Merge). Der Basis-Commit des Vor-Audits
  (`b303bf9`) ist im Klon nicht vorhanden (`git cat-file -t b303bf9` → Fehler) — ein Diff
  gegen den Vor-Audit-Stand ist unmöglich; **alle Befunde wurden deshalb neu am Code
  reproduziert** statt aus dem alten Bericht übernommen.

---

## 8. Ein grüner Lauf ist kein Korrektheitsbeweis

Konkret: `construct()` liefert für zwei nebeneinanderliegende M01-Module mit
`inhaltTiefe: 25` **0 Fehler, `canExport.ok === true`, Score 89 (B)** — obwohl die beiden
Zuschnitte je 95 mm breit sind und bei 70 mm Rastermaß 25 mm überlappen (**IA-01**).
Alle 613 Unit-Tests sind grün, weil **kein** Test Fußabdruck und Zuschnitt gegeneinander
prüft. Die grüne Suite belegt Determinismus und Regressionsschutz der *getesteten* Pfade,
nicht fachliche Richtigkeit.
