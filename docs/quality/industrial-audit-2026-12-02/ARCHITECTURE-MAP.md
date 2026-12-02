# ARCHITECTURE-MAP — Organizer Studio („Sew")

**Stand:** 2026-12-02 · **Commit:** `d9c1fb549b5ebed6e7c430b0c1350cf6b9750444` (`main`, Merge PR #52)
**Methode:** Lektüre von `AGENTS.md`, `README.md`, `docs/**` sowie Zeilen-für-Zeilen-Inspektion
von `app/src/**`. Jede Zeilenangabe und jede Zahl unten wurde am 2026-12-02 mit `grep -n`,
`wc -l` oder einer ausgeführten Vitest-Sonde gegen `construct()` ermittelt — nicht aus der
Dokumentation übernommen. Abweichungen zur Doku stehen in `MASTER-AUDIT.md` (Befund `IA-36`).

---

## 1. Größenordnung (gemessen mit `wc -l`)

| Ebene | Dateien | Zeilen | Größte Dateien |
| --- | --- | --- | --- |
| `app/src/core/` | 17 | **17.773** | `modules.ts` 3.513 · `nesting.ts` 2.488 · `construction.ts` 2.098 · `parametric.ts` 2.011 · `forms.ts` 1.629 · `placement.ts` 1.446 · `pdf.ts` 717 · `project.ts` 683 · `export.ts` 620 · `industrial.ts` 555 · `evaluation.ts` 497 · `types.ts` 490 · `geometry.ts` 348 · `invariants.ts` 289 · `fixes.ts` 197 · `practice.ts` 139 · `ringSizes.ts` 53 |
| `app/src/state/` | 1 | **1.334** | `store.ts` |
| `app/src/ui/` (+`parts/`) | 26 | **8.879** | `Canvas.tsx` 2.037 · `Properties.tsx` 1.088 · `App.tsx` 735 · `FormIllustration.tsx` 579 · `PatternView.tsx` 542 · `TemplateIllustration.tsx` 485 · `primitives.tsx` 412 · `FabricPlanDiagram.tsx` 388 · `ProjectView.tsx` 382 · `FoldedPreview.tsx` 277 · `MaterialsView.tsx` 266 · `StartScreen.tsx` 259 · `InstructionsView.tsx` 235 · `LandingPage.tsx` 229 · `Library.tsx` 198 · `QualityCard.tsx` 180 |
| `app/src/i18n/` | 1 | **1.936** | `de.ts` — 1.743 Schlüssel, davon 246 `rule.*`, 74 `note.*` |
| **Produktcode gesamt** | **45** | **29.934** | — |
| `app/src/_tests/` (Vitest) | 36 | 7.670 | — |
| `app/tests/` (Playwright) | 18 | 1.595 | — |

Build (`npm run build`, Vite 8.4.0, 330 Module, 516 ms):

```
dist/assets/index-hhJvOP2O.js   372,79 kB │ gzip: 104,55 kB     ← Editor
dist/assets/pdf-ksXnpiHF.js     451,21 kB │ gzip: 185,86 kB     ← pdf-lib (lazy)
dist/assets/vendor-CMY9WQh6.js  230,29 kB │ gzip:  70,69 kB
dist/assets/catalog-CEL7OdU6.js 169,57 kB │ gzip:  33,04 kB     ← forms.ts + modules.ts
dist/assets/nesting-CO3Ph4qw.js  26,29 kB │ gzip:   9,43 kB
dist/assets/index-7HzwIj2k.css   70,70 kB │ gzip:  13,73 kB
```

`npm run size` (Budgets aus `scripts/check-bundle-size.mjs`): `index` 364,1 kB raw / 101,4 kB gzip
(Budget 460/140) · `pdf` 440,6 / 180,7 (Budget 460/200) → **OK**.

---

## 2. Zwölf Grundformen — `core/forms.ts` (`FORMS` ab Zeile 1507)

Alle Angaben aus `FORMS[i].dims/options/closureRoles/anchors/pieces` und `defaultBaseFor(id)`
(Sonde, 12 Formen, alle mit `errorCount === 0`).

| # | ID | Silhouette | `bulkAgainst` | Nutzermaße (`min–max` mm) | Optionen | Verschlussrollen | Zuschnitte (Default, mit Futter) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `book` | book | spine | Breite 80–600, Höhe 80–600, Bund 0–90, Radius 0–60 | kontrast | strap, snap, magnet, toggle, button, buckle, tie, handle | panel-aussen, panel-futter |
| 2 | `rect-zip` | flat | none | Höhe 120–400, Breite 60–200, Bund 0–15, Radius 0–30 | kontrast | zip-pull, handle | body, panel-futter |
| 3 | `flat-pouch` | flat | none | Breite 100–400, Höhe 60–260, Radius 0–60 | kontrast | zip-pull, handle | back, front, deckel-futter, panel-futter |
| 4 | `box-pouch` | box | spine | Breite 100–400, Höhe 70–300, Bund 20–90, Radius 0–30 | boden, kontrast | zip-pull, handle | back, front, **strip**, deckel-futter, stripLining, panel-futter |
| 5 | `round` | cylinder | depth | Höhe 120–400, Tiefe 60–140, **Breite abgeleitet** | rvlage, kontrast | tie, strap | mantle, cap, capLining, panel-futter |
| 6 | `triangle` | prism | none | Höhe 120–400, Bund 50–90, Tiefe 30–120, **Breite abgeleitet** | kontrast | tie, strap | mantle, cap, capLining, panel-futter |
| 7 | `fold-multi` | book | spine | Breite 100–400, Höhe 80–400, Bund 10–90, Radius 0–30 | faecher, kontrast | strap, snap, magnet, toggle, button, buckle, tie, handle | cover, leaf, band, leafLining, panel-futter |
| 8 | `roll-up` | roll | none | Breite 80–300, Höhe 150–500, Radius 0–30 | kontrast | tie, strap | mat, panel-futter |
| 9 | `zip-around` | flat | none | Breite 100–400, Höhe 80–300, **Radius 10–60** | umlauf, kontrast | **nur zip-pull** | back, front, deckel-futter, panel-futter |
| 10 | `flap-snap` | envelope | none | Breite 100–400, Höhe 80–300, Radius 0–40 | klappe, kontrast | snap, magnet, toggle, button | back, front, flapInner, deckel-futter, panel-futter |
| 11 | `cosmetic` | box | spine | Breite 100–260, Höhe 70–200, Bund 20–90 | kontrast | zip-pull, handle, strap | back, front, strip, deckel-futter, panel-futter, stripLining |
| 12 | `compartment` | box | spine | Breite 120–500, Höhe 70–300, Bund 25–90 | trenner, kontrast | zip-pull, handle | back, front, strip, **divider**, deckel-futter, stripLining, panel-futter, **dividerInterfacing** |

**Standardmaße** (`defaultDimsFor`, `forms.ts:1608`): book 240×200/Bund 40/r 16 · rect-zip
110×220/6/0 · flat-pouch 220×130/0/16 · box-pouch 220×130/50/0 · round H 200 × Tiefe 70
(Breite abgeleitet) · triangle H 200/Bund 80/Tiefe 60 · fold-multi 200×160/30/16 ·
roll-up 150×300/0/16 · zip-around 220×140/0/24 · flap-snap 200×140/0/16 · cosmetic 180×110/50 ·
compartment 260×150/60.

**Anker** (`anchorsFor`, `forms.ts:1584`): `fore-right/-left:{center,upper,lower}` + `top:back`
(book, fold-multi) · `zip-pull:{left,right}` (+`top:back`, bei cosmetic zusätzlich
`fore-right:upper`) · `wrap:{center,upper,lower}` (round, triangle, roll-up) ·
`flap-tip:{center,left,right}` (flap-snap).

**Kompatibilität** (`roleCompatible`, `forms.ts:1590`): Jede Form schließt mindestens ein
Außenmodul aus; `zip-around` lässt von 9 Rollen nur `zip-pull` zu. Die Bibliothek filtert
danach nicht → Befund **IA-09**.

**Geometrie-Helfer:** `offsetOutward` (:206), `flapHeight` (:1221), `normalizeOptions` (:1537),
`normalizeBase` (:1557), `defaultAnchorId` (:1596).

> **Drift:** `types.ts:57` kommentiert „siehe `anchors.ts`" — diese Datei existiert nicht
> (`ls app/src/core | grep -c anchors` → 0). → Befund **IA-40**.

---

## 3. Siebenundzwanzig Module — `core/modules.ts` (`MODULES` ab Zeile 3454)

Aus `MODULES[i].id/category/placement/exterior/closureRole/fields` (Sonde).

| ID | Kategorie | Platzierung | exterior | Rolle | Parameter |
| --- | --- | --- | --- | --- | --- |
| M01 | taschen | row | – | – | breite, hoehe, saum, saumbreite, inhaltTiefe |
| M02 | faecher | row | – | – | breite, hoehe, sections, **steg** (wirkungslos → IA-26) |
| M03 | taschen | row | – | – | breite, hoehe, ziptype, bauart, inhaltTiefe |
| M04 | elastik | row | – | – | breite, loops, gegenstandBreite, gegenstandDicke, bandbreite, zug |
| M05 | elastik | row | – | – | anzahl, umfang, bandbreite |
| M06 | nadeln | row | – | – | nadellaenge, nadelstaerke, paare, buendel, zugabe, verstaerkung, etikett, breite\*, hoehe\* |
| M07 | verschluss | edge right | **ja** | strap | anzahl, bandbreite, laenge, ueberlappung |
| M08 | verschluss | edge right | **ja** | button | knopfDurchmesser, laschenLaenge, laschenBreite |
| M09 | schmuck | row | – | – | ringGroesse, ringe, befestigung, polsterung, breite\*, hoehe\* |
| M10 | schmuck | row | – | – | paare, lochAbstand, ohrringTyp, befestigung, breite, hoehe |
| M11 | schmuck | row | – | – | haken, halterArt, breite, hoehe |
| M12 | werkzeug | row | – | – | breite, hoehe, sections, schraeg |
| M13 | struktur | **edge top** | – | – | breite, hoehe, knopf |
| M14 | taschen | row | – | – | breite, hoehe, mitZug |
| M15 | werkzeug | row | – | – | breite, hoehe |
| M16 | werkzeug | row | – | – | laenge, breite |
| M17 | taschen | row | – | – | breite, hoehe, fensterMaterial, blendenHoehe, inhaltTiefe |
| M18 | faecher | row | – | – | breite, stufen, vorderHoehe, stufenVersatz |
| M19 | verschluss | edge right | **ja** | tie | bindeArt, bandbreite, laenge |
| M20 | verschluss | **edge top** | **ja** | handle | griffArt, bandbreite, bogenLaenge, verstaerkt |
| M21 | struktur | row | – | – | breite, hoehe, befestigung, kernStaerke, passformSpielMm |
| M22 | verschluss | edge right | **ja** | snap | anzahl, kappenDurchmesser, laschenLaenge, laschenBreite |
| M23 | verschluss | edge right | **ja** | magnet | bauart, magnetDurchmesser, laschenLaenge, laschenBreite |
| M24 | verschluss | edge right | **ja** | toggle | materialArt, bandbreite, laschenLaenge |
| M25 | verschluss | edge right | **ja** | buckle | schnallenArt, riemenBreite, riemenLaenge, verstellweg |
| M26 | verschluss | **edge top** | **ja** | zip-pull | anzahl, breite, laenge |
| M27 | taschen | row | – | – | verschlussArt, breite, hoehe, gefuettert |

\* `breite`/`hoehe` sind `derived` (folgen aus Parametern, nicht direkt editierbar).
9 von 27 Modulen sind Außen-/Snap-on-Module (`exterior: true`), M13/M20/M26 sitzen an der
Oberkante (`edge top`), die übrigen 6 außen an der rechten Kante.

**Außenmodule erhalten negative Koordinaten** (gemessen: M07 `rect.x = −35`, M20 `rect.y = −34`)
und liegen damit außerhalb des exportierten SVG-`viewBox` → Befund **IA-31**; die
Eingabefelder erlauben nur `min = 0` → Befund **IA-30**.

---

## 4. Regelwerk — 123 IDs, 36 erreichbar

`grep -ohE "'V-(G\|M[0-9]+)-[0-9]+'" core/*.ts | sort -u` → **123 Regel-IDs**
(28 × `V-G-*`, 95 × `V-M*`). Vergleich mit `i18n/de.ts`: **122 haben `rule.<id>.title`/`.detail`,
eine nicht: `V-G-04`** — sie wird auch nirgends erzeugt (`grep -rn "V-G-04" app/src` →
einzig `evaluation.ts:259`) → Befund **IA-22**.

**Emissionsorte in `construction.ts`** (mit `grep -n "ruleId: 'V-G-"` ermittelt):

| Zeile | Regel | Zeile | Regel | Zeile | Regel |
| --- | --- | --- | --- | --- | --- |
| 636 | V-G-11 | 970 | V-G-21 | 1167 | V-G-17 |
| 647 | V-G-14 | 995 | V-G-23 | 1193 | V-G-16 |
| 724 / 836 | V-G-35 | 1034 | V-G-24 | 1211 | V-G-08 |
| 763 | V-G-37 | 1059 | V-G-03 | 1221 | V-G-07 |
| 851 | V-G-36 | 1070 | V-G-10 | 1232 | V-G-05 |
| 876 | V-G-01 | 1080 | V-G-09 | 1271 | V-G-15 |
| 895 | V-G-13 | 1092 | V-G-19 | 1896 | V-G-12 |
| 943 | V-G-22 | 1119 | V-G-25 | 1913 | V-G-20 |
|  |  | 1149 | V-G-26 | 1926 | V-G-18 |

Modulregeln emittiert `ModuleDef.validate()`, Formregeln `BaseFormDef.validate()`
(z. B. `V-G-34` für `compartment`).

**Erreichbarkeit (gemessen):** zwei erschöpfende Sweeps — 198 Konstruktionen (27 Module ×
jedes numerische Feld an min/Mitte/max × 3 Panelgrößen, plus 12 Formen × jedes Maß an
min/Mitte/max) und 1.674 Konstruktionen (alle 729 Modulkombinationen × 2 Panelgrößen,
alle Module × Rotation 0/90, 12 Formen × 9 Außenmodule) — emittieren zusammen
**36 von 123 IDs**; 87 bleiben stumm → Befund **IA-21**.

---

## 5. Datenfluss: von der Eingabe bis zum PDF

```
Nutzereingabe (Canvas-Drag │ Properties │ Library │ StartScreen │ ProjectView)
  ▼
state/store.ts (Zustand, 1.334 Z.)
  ├─ setPar(updater) :344        → past[≤60], future=[], saved=false, revision++
  │                                ⚠ schreibt NICHT nach os.current.v2 (nur save() :321 tut das) → IA-04
  ├─ addModule(typeId,rowId,side,anchorId) :360
  ├─ applyFindingFix :1106       → applyFix + dismiss(findingKey(f))   ⚠ undo stellt dismissed nicht her → IA-05
  └─ compute(p)                  → Memo über JSON({base,rows,modules,settings})
  ▼
core/construction.ts :: construct(p) :1877        ← einzige Pipeline
  ├─ normalizeBase/normalizeOptions + designView (forms.ts)  → DesignView + Anker
  ├─ layout() :547                              → PlacedModule[] {rect, seamRect, edgeAllowances,
  │    ├─ occupied(inst,ctx) :254                  rotation, parametric, prims, summary}
  │    │    ⚠ Footprint (rect) und Zuschnitt (netRect) sind unabhängig            → IA-01
  │    ├─ V-G-01…V-G-37 (Emissionszeilen siehe §4)
  │    └─ evaluateModuleParametrics (parametric.ts:461)  ← ZWEITE Maß-Quelle      → IA-10
  ├─ buildPieces() :1312                        → ComputedPiece[] {netRect, cutRect, radius,
  │    ⚠ Bandteile mit Höhe 0 (rv-band/elastik-band/kanal-teilung)                → IA-06
  │                                              spineLines, cutPoly, placements, noteKey}
  │    ⚠ noteKey wird von keinem Export und keiner UI gelesen                     → IA-18
  ├─ buildMaterials() :1532                     → MaterialLine[] {amount, unit, display,
  │    ├─ packFabric() :1450 → nesting.ts         meters, certainty, basisKey, sources}
  │    ├─ formatAmount() :1495 (einzige Formatierstelle)
  │    ├─ SHEET_MATERIAL_KINDS :1530            ⚠ sources leer bei Garn/Zählmaterial → IA-16
  │    └─ fabricPlan / fabricPlans{fabric,lining,interfacing,batting,vinyl,contrast}
  ├─ buildOperations() :1751                    → SewingOperation[] topologisch sortiert
  │    Sortierschlüssel :1844 `${phaseIdx}|${(moduleId??'zz').padStart(6)}|${seq}` → IA-03
  ├─ findings dedup + sort                      → Finding[] {ruleId, severity, values, fix}
  ├─ evaluateConstruction (evaluation.ts:189)   → score, grade, verdict, checks
  │    ⚠ toter Zweig V-G-04 :259; Score unabhängig von der Nahtzugabe             → IA-22/IA-23
  ├─ checkConstructionInvariants (invariants.ts:25) ⚠ 0 Verstöße in Fehlerszenarien → IA-12
  └─ projectHash = FNV-1a über {base, rows, (typeId,row,params,rotation,side,xMm,yMm), settings}
       hashInput :2050                          ⚠ ohne `locked`                    → IA-32
  ▼
Construction (unveränderlich)
  ├─ ui/Canvas.tsx (2.037 Z.)      Editor-Canvas, fit() berücksichtigt seamRects (auch x<0)
  ├─ ui/PatternView.tsx (542 Z.)   Schnittmuster · export.toSvg :160 · tilePiece · totalPages :341
  ├─ ui/MaterialsView.tsx (266 Z.) Material + FabricPlanDiagram (388 Z.)
  │    buildPlainList :89 / copyList :104        ⚠ ohne Genauigkeitskennzeichnung  → IA-43
  ├─ ui/InstructionsView.tsx (235 Z.)  Anleitung + Checkliste
  │    localStorage `sew:steps-done:<projectId>` (:14/:25)                         → IA-29
  ├─ ui/ProjectView.tsx (382 Z.)   Vorlagen (TEMPLATES, project.ts:594) / Bibliothek
  ├─ core/export.ts                canExport · toSvg :160 · buildPrintHtml :381
  │    Modultabelle :396 rendert `${capacity.current}/${capacity.maxAtCurrentSize}` → IA-25
  │    fileName :605 (ohne Zeitstempel, timestampForFile :617 ungenutzt)            → IA-33
  └─ core/pdf.ts                   buildPdf :362 (pdf-lib, 1 mm = 72/25,4 pt)
       safe() :32 ersetzt ·→- ×→x →→-> und Nicht-cp1252 → ?                        → IA-35
       Anleitung ohne ISO-Angabe (App.tsx:369), HTML mit (App.tsx:637)              → IA-19
```

**Persistenz** (`core/project.ts`): `CURRENT_KEY = 'os.current.v2'` (:483),
`loadCurrent()` (:548), `saveCurrent()` (:555), `saveToLibrary()` (:540, hart auf 30 gekappt
→ **IA-11**), `STORE_KEY = 'os.projects.v2'`, `validateProject()` (numerische Grenze `0…5000`
an :144, **keine** Feldgrenzen → **IA-13**), `migrate()` (:181, v1 → `SCHEMA_VERSION = 4`).

---

## 6. Fünf Hauptansichten + Einstieg

| Ansicht | Komponente | Kern |
| --- | --- | --- |
| Einstieg | `LandingPage.tsx` (229 Z.) + `StartScreen.tsx` (259 Z.) | `FORMS`, `TEMPLATES` (3 Vorlagen) |
| 1 Designen | `App.tsx::EditorWorkspace` → `Canvas.tsx`, `Library.tsx`, `Properties.tsx`, `Warnings.tsx`, `FoldedPreview.tsx`, `FormIllustration.tsx`, `TemplateIllustration.tsx`, `QualityCard.tsx`, `ShortcutsModal.tsx`, `DiscardConfirm.tsx` | `construct`, `placement.ts`, `forms.ts` |
| 2 Schnittmuster | `PatternView.tsx` (542 Z.) | `export.toSvg`, `tilePiece`, `nesting.buildFabricPlanVisualModel` |
| 3 Material | `MaterialsView.tsx` (266 Z.) + `FabricPlanDiagram.tsx` (388 Z.) | `materials`, `fabricPlans`, Stoffbreiten-Umschalter (:221) |
| 4 Anleitung | `InstructionsView.tsx` (235 Z.) | `operations`, `industrial.ts` |
| 5 Projekt | `ProjectView.tsx` (382 Z.) | `project.ts`, Bibliothek |

Der Zähler im Tabbar-Badge (`App.tsx`) zählt alle Findings, `Warnings.tsx` filtert
`session.dismissed` — nach einem Undo bleiben Einträge entlassen (**IA-05**). Das
Warnungs-Sheet ist auf App-Ebene gemountet und damit in allen fünf Ansichten erreichbar
(der Vor-Audit-Befund `M-28` ist **behoben**).

---

## 7. Engines im Einzelnen

**Geometrie** (`geometry.ts`, 348 Z.): branded `Mm` (:12), `NonFiniteError` (:29), `mm()` (:32),
`roundedRectPath` (:148, klemmt `radius` auf `min(w,h)/2`), `hashString` FNV-1a (:184),
`arcPts`/`arcSegments` (:211/:222), `offsetConvexPolygon` (:274), `roundedRectPolygon` (:323).

**Platzierung** (`placement.ts`, 1.446 Z.): zeilenbasiert (`relocateModule`, `insertModuleAt`,
`resolveDropTarget`, `evaluateMove/Add/Resize`, `findBestPlacement`, `suggestRepairMove`,
`optimizeLayout`) und frei 2D (`moveModuleFree`, `insertModuleFree`, `resolveFreeDropTarget`,
`evaluateMoveFree`, `evaluateAddFree`, `findBestFreePlacement`, `alignModulesFree`,
`materializeAllPositions`), plus Anker (`compatibleAnchorsForModule`, `resolveAnchorDropTarget`,
`snapModuleToAnchor`). Jede Bewertung konstruiert Kandidaten → Kosten pro Pointer-Move
(**IA-39**).

**Parametrik** (`parametric.ts`, 2.011 Z.): `ringBandMetrics` (:119), `earringCapacity` (:192),
`elasticMetrics` (:208), `needleChannelWidthMm` (:236), `zipOpeningWidthMm` (:251),
`tieredPocketHeightMm` (:255), `handleFootprintMm` (:269), `insertBulkMm` (:280),
`PARAM_RULES` (:288), `evaluateModuleParametrics` (:461), `resolveParametricChange` (:1850).
Diese Ebene rechnet `outerWidthMm/outerHeightMm` **selbst** und weicht bei M07/M08 von
`ModuleDef.width()/height()` ab (**IA-10**).

**Konstruktion** (`construction.ts`, 2.098 Z.): `construct()` :1877 = einzige Pipeline
(Funktionen siehe §5).

**Nesting** (`nesting.ts`, 2.488 Z.): `computeFabricBounds` (:222), `validatePieceInput` (:286),
`minContourDistanceMm` (:634), `contoursOverlap` (:686), `contourAreaMm2` (:690),
`allowedRotationsForPiece` (:706), `nestPieces` (:1822), `ceilCentimetersToMeters` (:208),
`legacyShelfPack` (:2053, Referenzimplementierung), `verifyNestingInvariants` (:2130),
`buildFabricPlanVisualModel` (:2435). `FabricPlan` trägt `valid`, `fitsInUsableWidth`,
`oversizedPieceIds`, `unplacedPieceIds`, `pieceAreaMm2`, `usableAreaMm2`, `grossAreaMm2`,
`utilizationPct`, `geometricWastePct`, `rawMeters`, `wastePct`, `reserveMm/Meters`, `meters`,
`strategy`, `evaluations`. Stoffbreite kommt aus **`settings.fabricWidthMm`**
(`construction.ts:270/:1543`), Nutzbreite = `floor(fabricWidthMm × 0,98)`.
`rawMeters = ceilCentimetersToMeters(usedHeightMm)` (:2008/:2120),
`meters = ceilCentimetersToMeters(usedHeightMm × (1 + wastePct/100))` — gegen die
Invarianten in :2226 geprüft.

**Regeln/Fixes/Invarianten**: `fixes.ts` (197 Z.) `applyFix` (:59) mit Klemmung auf `LIMITS`
(:70) → **IA-07/IA-08**; `invariants.ts` (289 Z.) `checkConstructionInvariants(p, c)` (:25) →
**IA-12**.

**Export**: `export.ts` (620 Z.) `toSvg` (:160), `buildPrintHtml` (:381), `totalPages` (:341,
`5 + Kacheln`), `fileName` (:605), `timestampForFile` (:617); `pdf.ts` (717 Z.) `safe` (:32),
`PdfStrings` (:91), `buildPdf` (:362), Modultabelle mit `slice(0, 14)` (:405).

**Industriestandards** (`industrial.ts`, 555 Z.): je Modul `isoStitch` (DIN ISO 4915),
`isoSeam` (ISO 4916), `stitchLengthMm[min,max]`, `topstitchMm`, `edgeAllowances`,
`reinforcements`. Verbraucht in `App.tsx:637` (nur für das HTML) und in `Properties.tsx`.

---

## 8. Praxiswerte (`practice.ts`, 139 Z.)

`PRACTICE.version = '1.4.0'` (:7, fließt in den Hash), 40 Konstanten, 11 davon mit dem
Vermerk `[H]` („Testnähung ausstehend"). `LIMITS`: Basis 80–600 × 80–600, Bund 0–90,
Radius 0–60, Stoffbreite 400–2000, Nahtzugabe 4–20, maxRows 8. **Kein Wert ist im Repository
durch eine Messung oder Norm belegt** → **IA-37/IA-42**.

---

## 9. CI / Deploy (`.github/`)

`workflows/ci.yml`: zwei Jobs auf `ubuntu-24.04` — `check` (typecheck · lint · `npm test` ·
build · `npm run size`) und `e2e` (`playwright install --with-deps chromium` ·
`playwright test` · JSON-Annotationen · Artefakt). `permissions: contents: read`.
`workflows/pages.yml`: `workflow_run` auf CI mit `if: conclusion == 'success'` →
**Deploy ist gated** (Vor-Audit-Befund `M-04` ist behoben).
Dazu `guard-branch-protection.yml`, `rulesets/`, `dependabot.yml`.

Letzter Lauf auf `main` (`d9c1fb5`), ermittelt mit `gh run list --branch main`:
CI `46968561331` **success** (20:54:43Z → 20:58:30Z), Deploy `46969257304` **success**
(20:58:36Z), Branch-Schutz-Wächter **success**. Playwright-Annotation des e2e-Jobs
(`gh api …/check-runs/143776386483/annotations`):
`PW_STATS total=0 expected=112 unexpected=0 flaky=0 skipped=0`.

---

## 10. Was diese Karte **nicht** abdeckt

* **Browser-Verhalten** (Drag-Gefühl, Sheet-Animation, Responsive, Druck-Fragmentierung):
  Chromium ist in der Sandbox nicht installierbar. `npx playwright test --list` funktioniert
  dagegen ohne Browser und nennt **112 Tests in 18 Spec-Dateien** — die Suite-Struktur ist
  also verifiziert, die Ausführung nicht → **IA-41**.
* **Physische Maßhaltigkeit** (100-%-Druck, Testnähung): keine Hardware → **IA-42**.
* **PDF-Glyphen-Rendering**: geprüft wurde die Textebene (`safe()`), nicht das visuelle Bild.
