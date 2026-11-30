# Master-Audit — Sew Planner („Organizer Studio") — Konsolidierung aller Audits vom 29.11.2026

**Basis-Commit:** `b303bf932074afca3a350656a53608be176f9c6a` (`main`, Merge PR #29) · **Master-Branch:** `arena/c66a4c97-sew` · **Datum:** 2026-11-29 (UTC) · **Modus:** ausschließlich lesend — kein Produktcode wurde verändert, keine bestehende Audit-Datei wurde verändert. Diese Datei ist die einzige Ergänzung.
**Adressat:** Entwickler und nachfolgende KI-Agents (Handoff). Jeder Master-Befund hat 12 Felder, Stelle, Repro, Fix-Spezifikation und Regressionstest.
**Sprache:** Deutsch (Quell-Audits teils Englisch — hier konsolidiert und übersetzt).
**Test-Baseline (unveränderter Stand `b303bf9`):** `npx tsc --noEmit` 0 Fehler · `npx eslint .` 0 Fehler · `npx vitest run` 533 Tests / 27 Dateien → **532 bestanden, 1 fehlgeschlagen** (`src/_tests/nesting.test.ts:473`, `expected 282 to be 286`) · `npx vite build` OK.
**Vorlagen-Hashes (verifiziert, unverändert):** `schmuck = 8cc11318` · `makeup = 16b4a049` · `strick = 02b4ab9d` (alle 3 Vorlagen 0 Fehler / 0 Warnungen).

---

## 1. Executive Summary / Kurzurteil

Die Engine (Konstruktion, Geometrie, Nesting, Fix-Konvergenz, Hash-Determinismus) ist in den geprüften Pfaden belastbar. Die **End-to-End- und Export-Schicht hat 19 P1-Defekte** (nach Deduplizierung); die **Geometrie-/Parametrik-Kernbasis hat zusätzlich 2 P0** (M-57, M-58): Projekte, die das Regelwerk mit 0 Fehlern und Exportfreigabe passiert, erzeugen physisch überlappende Zuschnitte (Footprint ≠ Schnittteil). Die 19 P1-Defekte brechen das Kernversprechen: falsche Nähreihenfolge (Abschlusskontrolle vor Knopf), unmögliche Kaufmenge bei überbreitem Panel ohne Blockade, stiller Datenverlust bei Reload, unsichtbare Fehler nach Fix+Undo, roter `main`-Test mit trotzdem erfolgreichen Deploy, mehrdeutige Zuschnittlisten (nicht-eindeutige IDs, Roh-IDs, nie gerenderte `noteKey`), Rohschlüssel in Regeltexten, Sackgassen-Fix `widenBase` und ignorierte Edge-Platzierung.

**Zählung:** 94 Roh-Befunde aus 5 Audits (20 UX + 24 KE + 7 Domain + 18 MC + 25 GP) → **72 eindeutige Master-IDs** (`M-01`..`M-72`) nach 14 Zusammenführungs-Schritten (−22 Roh-Reduktion). Master-Verteilung: **2× P0 · 19× P1 · 24× P2 · 27× P3**. Die 5. Quelle (`arena/2a50d98b-sew`, PR #31) war bei der ersten Prüfung noch nicht existent (Branch erst um 23:00:01Z erstellt) und ist nun vollständig eingearbeitet — siehe §3 und §10.

**Wichtigste Korrekturen gegenüber den Quell-Audits (durch Master-Verifikation):**
- `UX-10` ist **DISPUTED**: `fromFile` mit `typeId: 'M99'` liefert bereits `"Unbekannter Modultyp M99."` (`project.ts:123`, getestet in `project.test.ts:116`). Der vorgeschlagene `z.enum()`-Fix würde diesen Test mit englischer Zod-Meldung brechen. Nur 1-Zeichen-`typeId: 'X'` trifft `z.string().min(2)`.
- `UX-16` vs. `P2-7` ist ein **Widerspruch**: `UX-16` (unbekannte Zeichen strippen) bricht `pdf.test.ts:96` (`'mein Etui ?? ?'`); `P2-7` (gezielte Transliteration `⌀→Ø`, `≥→>=`, `≤→<=`, `↔→<->`) erhält den Test und fixt `de.ts`.
- `UX-15` ist **teilweise DISPUTED**: Die zwei Gummiband-Zeilen in `makeup` (`M04` 12-mm-Flachgummi vs. `M14` Kordel) sind physikalisch verschieden und dürfen **nicht** zusammengeführt werden. Echter Bug ist nur `M14` mit generischem `'mat.elastic'`-Spec/Titel + `basisKey: 'basis.laenge'` (`"Exakt aus der Konstruktion: 246 mm"`), das seinem `geschätzt`-Badge widerspricht.
- `P1-1` ist **live bestätigt**: `schmuck` (`17:op-final → 18/19:attach-snap`) und `makeup` (`22:op-final → 23:attach-snap → 24:attach-button`) setzen finale QC vor Hardware, weil `('zz').padStart(6,'0') === '0000zz' < 'm_...'` und `op-final` keine `attach-*`-Abhängigkeiten hat.
- `M05` (`MC-14`) ist **gespalten bestätigt**: `M05.draw` (`modules.ts:739`) und Header-Kommentar zeichnen/erwähnen einen Knopf, während `pieces`/`extraMaterials`/`operations`/`industrial.ts` eine knopflose Box-X-Gurt-Schleife bauen.

**Empfehlung:** Zuerst `M-04` (Test grün + Deploy-Gate, kein Produktcode), dann die zwei P0 `M-57`/`M-58` (Footprint/Schnittteil zusammenführen), dann `M-07` (Fix+Undo), `M-01` (Sortierschlüssel), `M-02` (Export-Blockade), `M-03` (Persistenz). Details in §8.

---

## 2. Methodik, Evidenzbasis und Reproduzierbarkeit

**Vorgehen (Master-Audit):** Vollständige Lektüre aller 5 Audit-Dateien (100 % gelesen, `jq`-Count 18 in JSON = MD; GP-Audit 741 Zeilen, 25 Befunde), unabhängige Re-Verifikation gegen `main @ b303bf9` durch Code-Lektüre, `tsc`/`eslint`/`vitest`, Live-Sonden (`construct`/`packFabric`/`nestPieces`/`legacyShelfPack`/`buildPrintHtml`/`buildPdf`/`fromFile`/`evaluateModuleParametrics`) unter Node 22, `gh run list/view` für CI-Realität, `grep`-Inventuren über `src/`, `de.ts`, Tests und Engineering-Doku. Alle Sonden waren lesend und wurden nach dem Lauf entfernt; `git status --porcelain` ist sauber.

**Evidenzklassen (einheitlich):**
- **CONFIRMED** = durch Code + Ausführung außerhalb des Browsers belegt.
- **SUSPECTED** = aus Code abgeleitet, latent oder nicht ausgeführt.
- **NOT VERIFIED** = externe fachliche Validierung nötig (z. B. physischer 100-%-Druck, Browser-Darstellung, Testnähung).
- **DISPUTED / PARTLY** = Quell-Audit-Behauptung durch Master-Probe widerlegt oder eingeschränkt (siehe §6).

**Reproduzierbare Kommandos:**
```bash
cd app && npm ci --no-audit --no-fund
npx tsc --noEmit          # 0 Fehler
npx eslint .              # 0 Fehler
npx vitest run            # 532/533, 1 ROT: nesting.test.ts:473 (282 vs. 286)
npx vite build            # OK
npm run verify:templates  # Hashes schmuck/makeup/strick unverändert
gh run list --branch main --limit 5
gh api repos/DigitalPotentialNord/Sew/contents/<pfad>?ref=<branch> -H "Accept: application/vnd.github.raw"
```

**Nicht verifizierbar (kein Chromium in der Sandbox):** alle 54 Playwright-Flows, Responsive-/Sheet-Verhalten, Drag-Gefühl im Browser, Print-/PDF-Darstellung (nur Content-Stream-Text per `zlib.inflateSync` geprüft, keine Glyphen-/Pixelprüfung), physischer Maßtest T-X-14 (100 % → 50 mm).

---

## 3. Quelleninventar und Abdeckung

| # | Audit (Branch @ Commit) | Datei | Roh-Befunde | Schwere | Status |
|---|---|---|---|---|---|
| 1 | `arena/7943a974-sew` @ `78ae7d44` | `audit-reports/2026-11-29_audit-ux-e2e_b303bf9.md` (+ PDF) | **20** (`UX-01`..`UX-20`) | 3 P1, 4 P2, 13 P3 | 100 % gelesen |
| 2 | `arena/2baf74b0-sew` @ `1970e122` | `sew-audit-construction-export.md` (Repo-Root) | **24** (`P1-1`..`P1-7`, `P2-1`..`P2-9`, `P3-1`..`P3-8`) + §5.2/§5.3-Notizen | 7 P1, 9 P2, 8 P3 | 100 % gelesen |
| 3 | `arena/34fb141e-sew` @ `517069af` | `docs/quality/domain-audit-2026-11-29.md` | **7** (`F-01`..`F-07`) | 1 P1, 3 P2, 3 P3 | 100 % gelesen |
| 4 | `arena/de8780af-sew` @ `88b30c13` | `docs/quality/material-cutting-audit.md` + `audit-material-cutting-report.json` (+ PDF, 21 S.) | **18** (`MC-01`..`MC-18`) + 12 Testlücken `T1`..`T12` | 3 P1, 7 P2, 8 P3 | 100 % gelesen, JSON-Count 18 = MD |
| 5 | `arena/2a50d98b-sew` @ `3c259da9` (PR #31, OPEN) | `docs/quality/geometry-parametric-audit.md` (+ PDF, 23 S.) | **25** (`GP-01`..`GP-25`) | 2 P0, 9 P1, 9 P2, 5 P3 | 100 % gelesen (nachträglich eingearbeitet, siehe §10) |

**Gesamt roh:** 94 (2 P0, 23 P1, 32 P2, 37 P3). **Gesamt Master:** 72 (2 P0, 19 P1, 24 P2, 27 P3). Alle 5 Audit-Branches sind `+1/−0` Commits über `b303bf9` (reine Additiv-Berichte, kein Produktcode).

**Abdeckung je Bereich:** Konstruktionskern/Geometrie/Tiling (KE §4.1: gut), Regelwerk/Fixes (KE §4.2: gut, 1 Sackgassen-Fix), Operationsgraph (KE §4.3: strukturell gut, Sortierung fehlerhaft), Export SVG/HTML/PDF (KE §4.4: maßhaltig, inhaltlich inkonsistent), i18n (KE §4.5: vollständig, Renderlücken), Doku vs. Code (KE §4.6: driftet an 4 Stellen), UX/E2E (Audit 1: Engine belastbar, E2E 3× P1), Domain/Architektur (Audit 3: kohärenter Kern, Edge-Metadaten ohne Consumer), Material/Cutting (Audit 4: Nesting für gültige Pläne geometrisch korrekt, Verbrauchs-/Ehrlichkeitsvertrag brüchig), Geometrie/Parametrik (Audit 5: drei Größen pro Modul — Footprint/Schnittteil/Parametrik — divergieren; 2× P0 freigegebene, nicht fertigbare Zuschnitte).

---

## 4. Deduplizierungs-Matrix (94 roh → 72 Master, −22 via 14 Zusammenführungs-Schritte)

| Master | Roh-IDs | Δ | Begründung (gleicher Ort / gleiche Ursache / gleiche Fix-Stelle) |
|---|---|---|---|
| M-01 | P1-1 | — | Finish-Phasen-Sortierung (`construction.ts:1499`) |
| M-02 | P1-2 + MC-01 | −1 | Überbreites Teil (`fitsInUsableWidth === false`): unmögliche Kaufmenge (`0,27 m < 0,341 m` bzw. Audit-Probe `0,33 m < 0,418 m`, verletzt `T-M-11`), unmarkierter SVG-Überstand, `V-G-12`-Gating |
| M-03 | UX-01 | — | Persistenz `setPar`/`beforeunload` |
| M-04 | UX-03 + F-04 + MC-06 + GP-16 | −3 | Roter `nesting.test.ts:473` (`282` vs. `286` nach Schema-v4-M09) + ungated `pages.yml` (+ KE §5.2) |
| M-05 | MC-02 | — | P-06-Einheitenfehler (m² vs. m) |
| M-06 | P1-5 + MC-15 | −1 | Nicht-eindeutige `CutPiece.id` über Instanzen (`construction.ts:1058` / `modules.ts:55`), bricht `PatternView:45`-Inspect-Modal, React-Keys, `Set`-basierte `oversizedPieceIds`/`unplacedPieceIds` |
| M-07 | UX-02 | — | `applyFindingFix` dismissed bedingungslos; Undo macht Fehler unsichtbar |
| M-08 | F-05 + P2-9 + GP-08 + GP-17 | −3 | Schatten-Geometrie in `evaluateModuleParametrics()` (`parametric.ts` / `construction.ts:450`): divergente Leer-Param-Fallbacks auf 15/21 Modulen, akute Formel-Mismatch **trotz voller Defaults** bei `M07` (`94×62` vs. `35×90`) & `M08` (`42×90` vs. `36×90`), ignorierte `inst.rotation` (`90°`/`270°` ungetauscht) |
| M-09 | MC-03 | — | Kopierte Einkaufsliste ohne „ca."/`geschätzt` (FR-60) |
| M-10 | P1-3 | — | Rohschlüssel `piece.*` in Regeltexten |
| M-11 | P1-4 | — | `widenBase` jenseits `LIMITS.baseWidthMm.max = 600` wirkungslos |
| M-12 | P1-6 | — | Zuschnittplan mit Roh-IDs, abgeschnitten (HTML + PDF) |
| M-13 | P1-7 | — | `noteKey` nie gerendert |
| M-14 | F-01 + F-07 | −1 | Ignorierte `ModuleDef.placement = { kind: 'edge' }` (`M07, M08, M13, M19, M20`), kein persistentes Schema-Edge-Binding, unvollständige `AGENTS.md` §7-Notiz |
| M-15 | MC-04 | — | Elastik-Basis nicht nachrechenbar (2× NZ fehlt) |
| M-16 | MC-05 | — | Gurtband-Basis bei `anzahl > 1` nicht nachrechenbar |
| M-17 | P2-7 + UX-16 | −1 | `pdf.ts:safe()` korrumpiert `⌀`, `≥`, `≤`, `↔` in `de.ts` zu `'?'` (Teil-Aspekt A von `UX-16`, querreferenziert auf `P3-1` 14-Zeilen-PDF-Cover-Kappung) |
| M-18 | P2-1 | — | Seitenzahl-Vertrag (`totalPages − 1` bzw. `+ n`), Klebematrix fehlt im PDF |
| M-19 | P2-2 | — | Teilezahl = Zeilenzahl statt Σ`count` |
| M-20 | P2-3 | — | PDF-Deckblatt zählt verworfene Warnungen, druckt keine |
| M-21 | P2-8 | — | Modulschritte ohne `{modul}`/`{nr}`-Bezug |
| M-22 | P2-6 + GP-03 + GP-23 | −2 | `seamAllowanceMm` wirkt nicht auf Modul-Randzugaben (Naht kreuzt Bund) |
| M-23 | MC-07 + MC-09 | −1 | `extraGroups` (`construction.ts:1278–1315`) ohne `min(certainty)`-Propagation (I11) und behält `certainty: 'exact'` bei zusammengeführten Mehrfach-Zuschnitten (`parts > 1`, z. B. trennbare Reißverschlüsse) |
| M-24 | F-03 + MC-10 | −1 | Material-Traceability-Vertrag gebrochen (`sources: []` bei Garn & stückwaren-losen `extraMaterials`, verletzt `T-M-08` / `material-calculation.md` §2.2.1; abgeschwächte Assertion in `construction.test.ts:102`; Certainty-Teilaspekt querreferenziert zu `MC-07 + MC-09`) |
| M-25 | MC-08 | — | FR-64-Einkaufshinweise fehlen (Elastik/Garn), RV-Hinweis falsch für „trennbar" |
| M-26 | UX-15 | — | Einlagen-Zuschnittplan 19,1 % ohne Resteverwendungshinweis; `M14`-Basis-Widerspruch (siehe §6) |
| M-27 | UX-04 + GP-07 | −1 | Import akzeptiert Parameter außerhalb `def.fields` |
| M-28 | UX-05 | — | Tabbar-Fehler-Badge in 4/5 Ansichten wirkungslos |
| M-29 | UX-06 | — | Zeilenlöschung ohne Rückfrage (11 → 4 Module) |
| M-30 | UX-07 | — | M06 mit Defaults auf 240×200 sofort 3 Fehler, kein Guard |
| M-31 | P2-4 | — | Export-Bytes zeitabhängig (T-X-13 verletzt) |
| M-32 | P2-5 | — | Dateinamen weichen von `export-system.md` §4 ab |
| M-33 | P3-3 | — | HTML-Materialtabelle: leere Spalte, falsche Kopfzeile, Plural |
| M-34 | P3-5 | — | Invarianten-Lücken (Gating bei `errCount > 0`, INV-08/INV-19) |
| M-35 | P3-1 | — | PDF-Modultabelle still auf 14 Zeilen gekappt |
| M-36 | UX-08 + F-02 + GP-18 | −2 | Tote Regel `V-G-04` (`evaluation.ts:251` −8 Layout-Penalty, `construction-rules.md:141`, nie emittiert in `construction.ts`, `rule.V-G-04.*` fehlt in `de.ts`) |
| M-37 | UX-09 + P3-2 | −1 | Umgangene i18n (`Properties.tsx:641` & `pdf.ts` hartkodierte deutsche Literale), stiller `t()`-Key-Fallback ohne Dev-Warnung, inkonsistente `Strg + Z` vs. `⌘Z`-Labels |
| M-38 | UX-10 | — | Import mit unbekanntem `typeId` (siehe DISPUTED in §6) |
| M-39 | UX-11 | — | X/Y-Felder `min={0}` trotz Nutzrand 10 mm |
| M-40 | UX-12 | — | `findingKey` enthält `JSON(values)` → Dismiss verpufft bei 1-mm-Änderung |
| M-41 | UX-14 | — | Playwright-Gate weich (`retries: 1` in CI) |
| M-42 | UX-17 | — | Anleitungs-Checkliste bleibt nach Modelländerungen „abgehakt" |
| M-43 | UX-18 | — | Bibliothek speichert still max. 30 Projekte |
| M-44 | UX-19 | — | „Alle beheben"-Toast verschweigt verbleibende Fehler |
| M-45 | UX-20 + GP-20 | −1 | Drag-Preview: komplette Konstruktion pro Pointer-Move (43,7 ms/Frame bei 24 Modulen) |
| M-46 | P3-4 | — | Eckenradius > h/2 bleibt im Modell, nur beim Rendern geklemmt |
| M-47 | P3-6 | — | HTML-Anleitung ist eine einzige Section |
| M-48 | P3-7 | — | Toter Code / Vertragsdrift (`stitchLengthMm`, Modul-`dependsOn`) |
| M-49 | P3-8 | — | Grammatik/Plural in Exporttexten |
| M-50 | MC-11 | — | „Fläche exakt" ist Bounding-Box, nicht Kontur (T-M-07) |
| M-51 | MC-13 | — | Nicht-Monotonie: +1 Teil kann Stoffhöhe/Meter SENKEN (T-M-12) |
| M-52 | MC-14 | — | Garn-Basis „Nahtlänge" ist Zuschnitt-Umfang; M05-Bandlänge ohne Überlappung |
| M-53 | MC-16 | — | V-G-20 vergleicht gegen 900 statt nutzbarer 882 mm |
| M-54 | MC-17 | — | Doku-Zusammenfassung „Gesamtfläche · Verschnitt %" fehlt im UI; i18n-Keys ungenutzt |
| M-55 | MC-18 | — | `rawMeters` rundet nach oben (Doku: `round2`); Reserve = Differenz gerundeter Werte |
| M-56 | UX-13 + F-06 + MC-12 + GP-19 | −3 | Doku-vs.-Code-Drift (`fabricWastePct` 22 % vs. 10 %, Testzahlen 490/228 vs. 533, `V-G-11` implementiert in `construction.ts:455–465` trotz `AGENTS.md` §7 / `PHASE-3.md` §4 „fehlt", `L-8`-Visual-Plan, Lint-Regel-Behauptungen) |

| M-57 | GP-01 | — | M01 `inhaltTiefe` verbreitert Netz, nicht Footprint → 25 mm Überlappung bei `errors = 0` (P0) |
| M-58 | GP-02 | — | M04 Footprint 26 mm vs. Stoffteil 40 mm → 14 mm Zeilenkollision unsichtbar (P0) |
| M-59 | GP-04 | — | Faltkante vs. Netzkasten widersprechen sich bei allen 6 Faltteilen |
| M-60 | GP-05 | — | M02 10-mm-Umschlag geometrisch oben, Anweisung bügelt unten |
| M-61 | GP-06 | — | `Schnitt = Netz + 2·NZ` auf y-Achse verletzt (magische 10/20 mm ohne Datenfeld) |
| M-62 | GP-09 | — | Zwei Kapazitätsmodelle M04: `V-M04-01`-Fehler bei `capacity.fits = true` |
| M-63 | GP-10 | — | Fixes werden nie nachvalidiert (`V-M02-01`-Fix behebt Fehler nicht) |
| M-64 | GP-11 | — | M21 achsenblinde Regeln → falscher Fehler blockiert Export |
| M-65 | GP-12 | — | `steg` toter Parameter; `sections = 1` erzeugt 0 Trennstreifen ohne Fehler |
| M-66 | GP-13 | — | Ein beliebiges M21/M13 schaltet V-G-25 global ab |
| M-67 | GP-14 | — | 4 Modulregeln unerreichbar; 50/81 ohne Testbezug |
| M-68 | GP-15 | — | `projectHash` ignoriert `locked`, V-G-21-Fixziel hängt aber daran |
| M-69 | GP-21 | — | M07-Größenhandgriff sättigt bei 90 mm (SUSPECTED) |
| M-70 | GP-22 | — | M18 „gemeinsame Bodennaht" bei drei getrennten Teilen (SUSPECTED) |
| M-71 | GP-24 | — | Punktzahl durch Hausnorm statt Konstruktionsqualität (SUSPECTED) |
| M-72 | GP-25 | — | V-G-26 prüft nur `accessClearanceTopMm > 0` (SUSPECTED) |

**Verifikation der Partition:** Bijektive Prüfung (94 roh, 0 fehlend, 0 doppelt, 72 Master) per Skript bestätigt. Jede Roh-ID erscheint genau einmal.

---

## 5. Master-Befunde M-01 bis M-72 (je 12 Felder)

> **Feldlegende (12 Felder je Master-ID):** ① Master-ID · ② Titel · ③ Quell-IDs · ④ Schweregrad + Status · ⑤ Ort (Datei/Funktion/Zeile) · ⑥ Erwartetes Verhalten (Soll) · ⑦ Tatsächliches Verhalten (Ist) + Evidenz/Repro · ⑧ Auswirkung/Risiko · ⑨ Empfohlene Korrektur (Fix-Spezifikation) · ⑩ Regressionstest/Abnahmekriterium · ⑪ Verifikation durch Master-Audit · ⑫ Abhängigkeiten/Verwandte + Priorität.

### M-01 — Finish-Phase: Abschlusskontrolle vor Knopf/Druckknopf
- ① **Master-ID:** M-01
- ② **Titel:** Finish-Phase: `final-check` liegt vor `attach-button`/`attach-snap`
- ③ **Quell-IDs:** P1-1 (KE §3.2)
- ④ **Schweregrad/Status:** P1 · CONFIRMED
- ⑤ **Ort:** `app/src/core/construction.ts:1473–1500` (insb. `:1499` Sortierschlüssel, `:1491` `op-final`-Deps), `app/src/core/invariants.ts:129–157` (INV-08)
- ⑥ **Soll:** Operationsreihenfolge = DAG-Reihenfolge (`construction-rules.md` §5.2); `final-check` ist letzter Schritt der Finish-Phase, nach allen `attach-*`.
- ⑦ **Ist:** Sortierschlüssel `` `${PHASE_ORDER.indexOf(n.phase)}|${(n.moduleId ?? 'zz').padStart(6,'0')}|${n.seq}` `` — `'zz'` → `'0000zz' < 'm_...'` in jeder Kollation, modul-lose Ops gewinnen immer innerhalb einer Phase. Sonde M08-only: `1 cut · 2 press · 3 insert-strap · 4 close-panel · 5 turn · 6 topstitch · 7 final-check · 8 attach-button`. `op-final` hängt nur an `op-topstitch`. INV-08 meldet keine Verletzung (`violations: []`), prüft nur `op-close`/`op-turn` gegen `attach-*`.
- ⑧ **Wirkung:** Falsche Nähreihenfolge in jeder Anleitung mit Knopf/Druckknopf/Verschluss; dokumentierte „Pflicht"-Eigenschaft gebrochen.
- ⑨ **Fix:** Sortierschlüssel auf `(phaseIdx, moduleSeq?)` umstellen, modul-lose Ops hinter Modul-Ops derselben Phase einsortieren (z. B. `\uffff` statt `'zz'`), `op-final` an **alle** Ops der Finish-Phase hängen; INV-08 um „`final-check` nach allen `attach-*`" erweitern.
- ⑩ **Regressionstest:** `construct` mit M08/M09/M14: `index(final-check) > index(attach-button/attach-snap)`; INV-08-Test mit Finish-Kante; 8× Rebuild frisch erzeugter identischer Projekte → stabile Op-Reihenfolge (Cross-Creation-Determinismus).
- ⑪ **Verifikation:** **Live bestätigt.** Master-Probe: `schmuck` (`17:op-final → 18/19:attach-snap`), `makeup` (`22:op-final → 23:attach-snap → 24:attach-button`). Ursache `('zz').padStart(6,'0') === '0000zz' < 'm_...'` verifiziert.
- ⑫ **Abhängigkeiten:** M-34 (INV-08-Lücke), M-21 (Modulbezug in Op-Texten). **Priorität: P1-Sofort (1 Zeile Schlüssel + Test).**

### M-02 — Überbreite Teile blockieren Export nicht; unmögliche Kaufmenge; SVG schweigt
- ① **Master-ID:** M-02
- ② **Titel:** Überbreite Teile: Export freigegeben, Kaufmenge unmöglicht, SVG unmarkiert
- ③ **Quell-IDs:** P1-2 (KE) + MC-01 (Material/Cutting)
- ④ **Schweregrad/Status:** P1 · CONFIRMED
- ⑤ **Ort:** `app/src/core/construction.ts:1249–1251` (`meters: plan.meters`), `:1544–1560` (V-G-12 `warn`), `app/src/core/nesting.ts` (`nestPieces`, `overflowPolicy 'isolate-row'`, `valid`-Berechnung), `app/src/core/export.ts:24–32, 150–212` (`toSvg` ignoriert `fitsWidth`), `app/src/ui/MaterialsView.tsx:162`
- ⑥ **Soll:** Teil breiter als **volle** Stoffbahn → `error` (blockierend, nicht dismissible), keine unverdächtigte Kaufmenge; `meter ≥ Fläche/Breite` (T-M-11); SVG kennzeichnet Überstand; Export an `fabricPlan.valid` gekoppelt.
- ⑦ **Ist:** Sonde `strick` + `fabricWidthMm = 400`: `fabricPlan.valid = false`, `panel-aussen` 536 mm bei `x = 0`, SVG-Kante `x = 556` (Bahn 400), genau 1× `V-G-12 warn`, `errorCount 0` / `canExport ok`, Score 89 Note „C". `buildMaterials` übernimmt `plan.meters` ungeachtet `valid === false`. MC-Probe (`widthMm=300, heightMm=250, spine=0, hasLining=true`, `fabricWidthMm=400` → Panel 620 mm): `plan.valid=false`, `oversizedPieceIds=['panel-aussen']`, Materialzeile `display='0,33 m Meterware'`, `meters=0,33`; T-M-11-Untergrenze `0,1999 m² ÷ 0,4 m = 0,418 m > 0,33 m` → **VERLETZT** (Master-Probe: `0,27 m < 0,341 m`, gleiche Klasse). Druck-HTML markiert rot (`export.ts:231–232`), SVG nicht.
- ⑧ **Wirkung:** Nutzer druckt/exportiert Muster, das mit eingestelltem Stoff nicht zuschneidbar ist, und kauft zu wenig/schmalen Stoff — exakt die Doku-definierte projektzerstörende Fehlerklasse.
- ⑨ **Fix:** (a) `plan.valid === false` → Kaufmenge mit „nicht kaufbar bei dieser Stoffbreite" kennzeichnen/unterdrücken; (b) V-G-12 zweistufig: `pc.w > fabricWidthMm` → `error` (nicht dismissible), `> usableWidthMm` → `warn` + Fix `setFabricWidth`; (c) `evaluation` zieht ungültigen Plan hart auf `fail`; (d) `fitsWidth` in `toSvg`/`placedPieceSvgGroup` einfärben, Bahnrahmen auf `max(fabricWidth, maxPieceRight)` erweitern **und** kennzeichnen.
- ⑩ **Regressionstest:** Template `fabricWidthMm=400`, Panel 620 mm: `plan.valid=false` ⇒ Materialzeile mit Invalid-Hinweis, `meters ≥ area/fabricWidthMm` (oder keine Kaufmenge), V-G-12 `severity 'error'` bei `w > fabricWidthMm`.
- ⑪ **Verifikation:** **Bestätigt** (beide Audits + Master-Probe). SVG-`fitsWidth`-Ignoranz per Code gelesen; `T-M-11`-Verletzung numerisch reproduziert.
- ⑫ **Abhängigkeiten:** M-05 (P-06-Test muss `meters` prüfen), M-06 (ID-Kollision verschärft `oversizedPieceIds`), M-10 (Rohschlüssel in V-G-12-Text), M-53 (V-G-20 analog). **Priorität: P1-Sofort.**

### M-03 — Ungespeicherte Änderungen gehen bei Reload/Tab-Schließen still verloren
- ① **Master-ID:** M-03
- ② **Titel:** `setPar` persistiert nicht nach `os.current.v2`, kein `beforeunload`
- ③ **Quell-IDs:** UX-01 (UX §3)
- ④ **Schweregrad/Status:** P1 · CONFIRMED
- ⑤ **Ort:** `app/src/state/store.ts` `setPar` L316–330 (kein `saveCurrent`), `applyFreshProject` L290–300 (einziger Auto-Schreibpfad), `save` L1023–1038; `app/src/core/project.ts` `loadCurrent` L437–442 (`os.current.v2`); kein `beforeunload`/`pagehide`/`visibilitychange` in `src/`
- ⑥ **Soll:** Dirty-Zustand (`isDirty()` L288, Statuszeile „Nicht gespeichert") wird auch vor Browser-Reload geschützt.
- ⑦ **Ist:** `os.current.v2` wird nur bei `applyFreshProject` (Neu/Vorlage/Import/Bibliothek) und explizitem `save()` geschrieben. Sonde probe15: nach `newProject` + 3× `addModule` + Umbenennung enthält `os.current.v2` weiterhin **0 Module / alten Namen**; Reload stellt alten Stand wieder her.
- ⑧ **Wirkung:** Stiller Datenverlust aller ungespeicherten Änderungen bei Reload/Tab-Schließen.
- ⑨ **Fix:** (A) debounced `saveCurrent(next)` in `setPar` („Nicht gespeichert"-Semantik bleibt, `saved` nicht anfassen); (B) `beforeunload`-Handler in `App.tsx`, wenn `past.length > 0 && !saved`.
- ⑩ **Regressionstest:** Store-Test `setPar` → `loadCurrent()` liefert aktuellen Stand; React-Test `beforeunload` nur bei dirty; Playwright Reload-Szenario.
- ⑪ **Verifikation:** **Bestätigt** (Sonde probe15 + Code). Kein `beforeunload` per `grep` in `src/`.
- ⑫ **Abhängigkeiten:** M-07 (Zustandskonsistenz), M-28 (Badge/Sheet). **Priorität: P1-Sofort.**

### M-04 — `main` ist rot und wurde trotzdem deployed (veralteter Benchmark)
- ① **Master-ID:** M-04
- ② **Titel:** Roter `nesting.test.ts:473`-Benchmark (286 vs. 282) + ungated Deploy
- ③ **Quell-IDs:** UX-03 (UX §7) + F-04 (Domain) + MC-06 (Material/Cutting) + GP-16 (GP §3, P2) (+ KE §5.2)
- ④ **Schweregrad/Status:** P1 (UX-Sicht) / P2 (F/MC-Sicht) → Master **P1** · CONFIRMED
- ⑤ **Ort:** `app/src/_tests/nesting.test.ts` L460–500, **L473 `expect(legacyZeroGap.usedHeightMm).toBe(286)`**; `app/src/core/nesting.ts` `legacyShelfPack` L2053–2120; `.github/workflows/pages.yml` (keine CI-Abhängigkeit)
- ⑥ **Soll:** Suite grün; Sollwerte stimmen mit Implementierung überein; Deploy nur nach CI-Erfolg.
- ⑦ **Ist:** Lokal 286 erwartet / **282** erhalten (reproduzierbar). `nestPieces` liefert weiterhin 220 mm mit leeren Invarianten — **Engine korrekt, Test veraltet**. CI-Zeitlinie: PR-#29-Branch grün 18:21:33Z → PR #28 (M09 Ringband ISO 8653) gemerged 18:26:21Z → PR #29 gemerged 18:32:28Z → **Run 46295815807 FEHLER** → **Deploy 46295815822 ERFOLG**. Mit `ring-band 139×62` packt Shelf-Packer 282 statt 286. Spätere Expectations im Benchmark nach Zeile 473 nicht bestätigt.
- ⑧ **Wirkung:** CI-Signallage kaputt („Tests grün" nicht mehr als Qualitätssignal nutzbar); Folgefehler werden übersehen.
- ⑨ **Fix:** (1) Benchmark relativ (`modern < legacy0 < legacy10`, Untergrenze 220) oder eingefrorene Teileliste; (2) `pages.yml` nur nach CI-Erfolg (`workflow_run` + `conclusion == 'success'`); (3) Branch-Protection „Require branches to be up to date"; (4) Doku-Zahlen (M-56).
- ⑩ **Regressionstest:** Der Benchmark selbst nach Umbau; Workflow-Test, dass `pages.yml` ein Gate hat.
- ⑪ **Verifikation:** **Bestätigt** (alle 5 Audits + Master-`vitest`-Lauf 532/533). Ursache Schema-v4-M09 + vorlagenabhängiger Vergleichswert verifiziert. GP-16 bestätigt Isolation: legacyShelfPack gap 0 = 282 mm (2 Lagen: 220 + 62), gap 10 = 296 mm, nestPieces = 220 mm.
- ⑫ **Abhängigkeiten:** M-56 (Doku-Zahlen), M-41 (Playwright-Gate). **Priorität: P1-Sofort (macht `main` grün, kein Produktcode).**

### M-05 — Sicherheits-Property-Test P-06 vergleicht m² mit m
- ① **Master-ID:** M-05
- ② **Titel:** P-06 prüft falsche Variable mit falscher Einheit (T-M-11 ungetestet)
- ③ **Quell-IDs:** MC-02 (Material/Cutting)
- ④ **Schweregrad/Status:** P1 · CONFIRMED
- ⑤ **Ort:** `app/src/_tests/construction.test.ts` „Stoffmeter sind nie kleiner als Fläche / Stoffbreite (P-06)", Z. 344–353
- ⑥ **Soll:** Geprüft wird `material.meters` (bzw. `fabricPlan.meters`) in Metern gegen `areaM²/breite_m` — T-M-11 als „exakter, billiger Beweis gegen die schlimmste Fehlerklasse".
- ⑦ **Ist:** `const planned = c.materials.find((m) => m.kind === 'fabric')!.amount; // m²!` vs. `minMeters` (m), mit `* 0.95`-Toleranz. Besteht bei allen Templates nur zufällig, weil m²-Zahlen bei kleinen Projekten numerisch größer sind als Meter-Zahlen. Kaufmenge (`meters`) wird nie geprüft. MC-01 existiert genau deshalb unentdeckt.
- ⑧ **Wirkung:** Dokumentierte zentrale Sicherheitsinvariante ist ungetestet; Suite signalisiert fälschlich Schutz.
- ⑨ **Fix:** Assertion auf `c.materials.find(...).meters! >= areaM2/(fabricWidthMm/1000)` (ohne 0,95) plus dedizierter Test für `fabricPlan.meters`; zusätzlich Property über alle Flächenmaterialien.
- ⑩ **Regressionstest:** Der korrigierte Test selbst; plus Gegenprobe MC-01 (ungültiger Plan) als Sollbruchstelle.
- ⑪ **Verifikation:** **Bestätigt** (Code + Probe zu MC-01: echte `meters`-Verletzung wird nicht entdeckt).
- ⑫ **Abhängigkeiten:** M-02 (M-02-Fix muss diesen Test bestehen), M-51 (Monotonie). **Priorität: P1-Sofort (mit M-02).**

### M-06 — Schnittteil-IDs sind nicht instanz-namespaced
- ① **Master-ID:** M-06
- ② **Titel:** Nicht-eindeutige `CutPiece.id` über Modul-Instanzen
- ③ **Quell-IDs:** P1-5 (KE) + MC-15 (Material/Cutting, SUSPECTED latent)
- ④ **Schweregrad/Status:** P1 (KE) / P3-latent (MC) → Master **P1** · CONFIRMED (KE) / SUSPECTED (MC-Latenz)
- ⑤ **Ort:** `app/src/core/modules.ts:55` (`base()` setzt `id: key`), `:71–107` (`base()`/`lengthPiece()`), `app/src/core/construction.ts:959–1130` (kein ID-Namespacing beim `mk()`), `:1058`, `:1547` (`oversizedPieceIds.includes(pc.id)`), `app/src/core/nesting.ts` (`expandPieces`/`unplacedPieceIds`), `app/src/ui/PatternView.tsx:45` (Inspect-Modal)
- ⑥ **Soll:** Eindeutige Kennung je Schnittteil-Exemplar; Prüfungen auf Exemplarebene.
- ⑦ **Ist:** Zwei M01-Instanzen erzeugen zweimal `id = 'fach'` (unterschiedliche Maße), `strick` erzeugt **sechs** `kanal`-Teile (42/40/40/39/39/38 mm). Folgen: Zuschnittliste (HTML `export.ts:449–453`, PDF `pdf.ts:429–441`) mit identischem Namen, unterscheidbar nur über Maße; `data-piece` mehrfach vergeben; Seitenzuordnung/Klebematrix ohne Herkunft; `matPlan.oversizedPieceIds.includes(pc.id)` markiert bei einem überbreiten `kanal` **alle** `kanal`-Teile (False Positive); `unplacedPieceIds` sammelt Duplikate. Aktuell kaum erreichbar (Modulteil-Breiten max. ca. 320 mm < min. Nutzbreite 392 mm), aber strukturell falsch.
- ⑧ **Wirkung:** Beim Nähen nach Papier nicht erkennbar, welches der sechs Kanäle zu welchem Modul gehört; bei zwei gleich großen Teilen gar nicht auflösbar; falsche Findings bei künftig breiteren Modulteilen.
- ⑨ **Fix:** Beim `mk()` im Modulkontext `id = `${m.instanceId.split('_').pop()}-${spec.id}`` (oder `spec.id` + laufende Instanznummer); gleichzeitig Anzeigename aus `nameKey` + Nummer bilden (hilft M-12). Prüfungen auf `instanceKey`/`sourcePieceIndex` umstellen. **Achtung:** IDs stehen in `sources`, Tests und ggf. gespeicherten Findings-Keys (`rule|kind|id|values`) — Migration nötig.
- ⑩ **Regressionstest:** V-G-12 bei zwei gleichnamigen Modulteilen unterschiedlicher Größe (nur das große Teil gemeldet); Zuschnittliste mit 2× M01 unterscheidbar.
- ⑪ **Verifikation:** **Bestätigt** (Code + Probe: `strick` 6× `kanal`). MC-Latenz-Einschätzung (max. 320 mm) bestätigt.
- ⑫ **Abhängigkeiten:** M-02 (Oversized-Prüfung), M-12 (Anzeigenamen), M-24 (Sources). **Priorität: P1-Struktur (0,5–1 Tag, mit M-12).**

### M-07 — Nach „Fix + Undo" bleibt Fehler unsichtbar, zählt aber weiter
- ① **Master-ID:** M-07
- ② **Titel:** `applyFindingFix` dismissed bedingungslos; Undo versteckt Fehler
- ③ **Quell-IDs:** UX-02 (UX §5)
- ④ **Schweregrad/Status:** P1 · CONFIRMED
- ⑤ **Ort:** `app/src/state/store.ts` `applyFindingFix` L925–951 — **L950 `get().dismiss(findingKey(f))` bedingungslos**; `undo` L895–907 behält `session.dismissed`; `pruneSessionIds` L109–115 räumt nur `selection/hover`. `app/src/core/fixes.ts` `findingKey` L47–49 (enthält `JSON(values)`). Zähler: `App.tsx` L64–65 zählt **alle** Findings, `Warnings.tsx` L22 / `WarningsCollapsed` filtern `dismissed`
- ⑥ **Soll:** Nur behobene Fehler verschwinden; Undo stellt sichtbare Karten wieder her; Tabbar = Panel.
- ⑦ **Ist:** Sonde probe14: 100×200 mm + M02 → 2 Fehler (V-G-01, V-M02-02). Fix „Etui auf 140 mm verbreitern" → 0 Fehler, `dismissed = 1`. **Strg+Z** → `errorCount 2`, V-M02-02 wieder in Konstruktion, Panel zeigt nur V-G-01; Statuszeile „Export gesperrt: 2 Fehler". Fuzzing (probe7): **87 von 999** Fix-Anwendungen (8,7 %) lassen Finding identisch bestehen und verstecken es (V-M02-02, V-M12-02, V-M03-02, V-M15-01, V-M19-02, V-M16-02 …).
- ⑧ **Wirkung:** Nutzer sieht keinen Fehler, Export bleibt aber gesperrt — Deadlock ohne Erklärung.
- ⑨ **Fix:** (1) `dismiss` nur, wenn Key in `after.findings` nicht mehr vorkommt; (2) `undo/redo` setzen `dismissed: []`; (3) Zähler in `App.tsx` aus sichtbaren Findings, Export-Gating auf `metrics.errorCount`.
- ⑩ **Regressionstest:** Store-Test exakt nach probe14; Test „Fix ohne Lösung dismissed nicht"; Playwright Fix → Strg+Z → Karte sichtbar.
- ⑪ **Verifikation:** **Bestätigt** (Sonde probe14 + Fuzzing 8,7 %).
- ⑫ **Abhängigkeiten:** M-40 (Dismiss-Key), M-44 (Toast-Restfehler), M-20 (Dismiss-Filter PDF). **Priorität: P1-Sofort.**

### M-08 — Parametrische Auslegung: Schatten-Geometrie, Fallback-Divergenz, Rotation ignoriert
- ① **Master-ID:** M-08
- ② **Titel:** `evaluateModuleParametrics()` divergiert von Geometrie (Fallbacks + Rotation)
- ③ **Quell-IDs:** F-05 (Domain) + P2-9 (KE) + GP-08 (GP §3, P1) + GP-17 (GP §3, P2)
- ④ **Schweregrad/Status:** P2 · CONFIRMED
- ⑤ **Ort:** `app/src/core/parametric.ts` (`evaluateModuleParametrics`), `app/src/core/construction.ts:450–451` (`evaluateModuleParametrics(inst.typeId, inst.params, ctx0)` — ohne `rotation`), Anzeige in `export.ts:388`, `pdf.ts:407–409`, `Properties.tsx:293`
- ⑥ **Soll:** Parametrik und Geometrie aus einer normalisierten Parameterquelle (kanonische Defaults); Anzeige beschreibt platziertes (gedrehtes) Außenmaß.
- ⑦ **Ist:** Fallbacks divergieren von `ModuleDef.defaults` auf mehreren Modulen: M01 90/90 vs. 70/70; M02 140/100 vs. 120/80; M03 150/110 vs. 160/90; M04 Loop-Count 4 vs. 6; M05 Count 2 vs. 1; M06 Allowance 12 vs. 14 (Master-Probe: Divergenz auf 15/21 Modulen). `paramsSchema` erlaubt leeres Record, daher sind partielle/fehlende Parameter strukturell möglich (Import). Akute Formel-Mismatch **trotz voller Defaults**: M07 `94×62` vs. `35×90`, M08 `42×90` vs. `36×90`. Rotation ignoriert: M06 `rot 270` → platziert 314×26, Parametrik 26×314; M01 `rot 90` → 66×116 vs. 116×66. **Geometrie korrekt** (Rotation in `buildPieces` sauber transformiert, KE §4.1) — nur Auslegungsdarstellung falsch.
- ⑧ **Wirkung:** Projekte mit fehlenden Parametern zeigen Kapazität/Summary inkonsistent zu Teilmaßen/Validierung; Nutzer liest Größe, die nicht zum Muster passt; bei Platzierungsprüfung (Kanalhöhen) wird gedrehte Größe korrekt verwendet — Widerspruch im selben Produkt.
- ⑨ **Fix:** Parametrik erhält ein einziges normalisiertes Parameterobjekt aus Modul-Defaults, oder jeder Fallback entspricht exakt dem kanonischen Default; Rotation in Anzeige einrechnen (`outerWidth/Height` tauschen bei 90/270) oder explizit „Auslegung (ungedreht)" kennzeichnen.
- ⑩ **Regressionstest:** Pro Modul Tests mit `{}` und partiellen Parametern: Konsistenz aus derived Size, Capacity, Summary, Pieces, Validation; Rotations-Test M06 `rot 270` / M01 `rot 90` Anzeige = platziertes Rect.
- ⑪ **Verifikation:** **Bestätigt** (Code + Master-Probe über alle 21 Module, inkl. M07/M08-Formel-Diffs und Rotations-Mismatch). GP-08 bestätigt: M07 parametrisch 94x62 vs. Footprint 35x90, M08 42x90 vs. 36x90; leere Params 15/21 divergieren. GP-17 bestätigt: M10.hoehe 22-68 vs. 22-56, M13.hoehe 30-260 vs. 35-260, M16.breite 25-110 vs. 32-110.
- ⑫ **Abhängigkeiten:** M-27 (Import-Validierung), M-14 (Edge-Module M07/M08). **Priorität: P2-Struktur.**

### M-09 — Kopierte Einkaufsliste ohne „ca." und ohne „geschätzt" (FR-60)
- ① **Master-ID:** M-09
- ② **Titel:** Einkaufsliste/Klartext ohne Ehrlichkeits-Kennzeichnung
- ③ **Quell-IDs:** MC-03 (Material/Cutting)
- ④ **Schweregrad/Status:** P1 · CONFIRMED
- ⑤ **Ort:** `app/src/ui/MaterialsView.tsx` `buildPlainList` Z. 66–75; `app/src/core/construction.ts` `withDisplay` Z. 1375–1395 (`display` = „0,27 m Meterware" ohne „ca.")
- ⑥ **Soll:** Doku §2.3/§6.2: „Jede geschätzte Zeile trägt das Wort 'ca.'" (FR-60, harte Anforderung); §6.2 „Kopierbar als Klartext (FR-63)" für „im Stoffladen" (§1). Beispiel §6.1: „ca. 0,45 m".
- ⑦ **Ist:** `buildPlainList` erzeugt `"[ ] Außenstoff (canvas-240g): 0,27 m Meterware"` und `"[ ] Reißverschluss (rv-endlos-4mm): 170 mm"` — **kein** Unterscheidungsmerkmal zwischen geschätzt und exakt. Auch Druck-HTML/PDF zeigen Zahl ohne „ca." (nur separate Spalte „geschätzt"), UI-Tabellen-Display ohne „ca." (Badge daneben).
- ⑧ **Wirkung:** Verstoß gegen Kernvertrauenssignal gerade im entscheidenden Kanal (Einkaufsliste). Doku §6.2: „Eine Zahl ohne 'ca.' wird als Messung gelesen."
- ⑨ **Fix:** `display`-Erzeugung zentral ändern: geschätzte Zeilen „ca. X m"; `buildPlainList` ergänzt „[geschätzt]"; PDF/Druck-Mengen über dasselbe `display`.
- ⑩ **Regressionstest:** Für alle Templates/Zeilen: `certainty === 'estimated'` ⇒ `display` matcht `/(^|\s)ca\.?/` und Klartextexport enthält „geschätzt" bzw. „ca."; `exact` ⇒ kein „ca." (T8).
- ⑪ **Verifikation:** **Bestätigt** (Code + Repro über beliebiges Template → Material-Tab → „Liste kopieren").
- ⑫ **Abhängigkeiten:** M-23/M-24 (Certainty-Korrektheit), M-25 (Purchase-Hints). **Priorität: P1-Sofort.**

### M-10 — Rohschlüssel `piece.*` in Regeltexten
- ① **Master-ID:** M-10
- ② **Titel:** `values.teil` übergibt `nameKey` statt Klartext
- ③ **Quell-IDs:** P1-3 (KE)
- ④ **Schweregrad/Status:** P1 · CONFIRMED
- ⑤ **Ort:** `app/src/core/construction.ts:1554, 1572, 1586`; `app/src/core/i18n/de.ts:1466` (`t()` fällt auf Schlüssel zurück, ersetzt Platzhalter einmalig, rekursiert nicht)
- ⑥ **Soll:** Regeltexte zeigen Klartext („Teil Panel außen ist 536 mm breit …").
- ⑦ **Ist:** `values: { teil: pc.nameKey, breite: Math.round(pc.w), stoff: p.settings.fabricWidthMm }` → Ausgabe „Teil **piece.panel-aussen** ist 536 mm breit, dein Stoff 400 mm." Betroffen: V-G-12 (Stoffbreite), V-G-20 (Einlagenbreite), V-G-18 (Mindestmaß). In UI sichtbar (`Warnings.tsx:66`, `Properties.tsx:588`); im PDF zusätzlich sichtbar, sobald Warnungen gedruckt würden (derzeit nur Zahl, M-20).
- ⑧ **Wirkung:** Unverständliche Fehlermeldung im entscheidenden Moment (Überbreite).
- ⑨ **Fix:** `values: { teil: t(pc.nameKey) }` beim Aufbau der Meldung **oder** `t()` rekursiv auflösen.
- ⑩ **Regressionstest:** Kein `rule.*.detail`-Ergebnis darf `/[a-z]+\.[a-z-]+/` als Teilstring enthalten.
- ⑪ **Verifikation:** **Bestätigt** (Code + Sonde).
- ⑫ **Abhängigkeiten:** M-02 (V-G-12-Text), M-37 (i18n-Fallback). **Priorität: P1-Sofort (< 1 h).**

### M-11 — `widenBase`-Fix ist jenseits Limit wirkungslos (Sackgasse)
- ① **Master-ID:** M-11
- ② **Titel:** `widenBase` clampt auf 600 mm, Fehler bleibt, Button ohne Erklärung
- ③ **Quell-IDs:** P1-4 (KE)
- ④ **Schweregrad/Status:** P1 · CONFIRMED
- ⑤ **Ort:** `app/src/core/fixes.ts:62–66`, `app/src/core/practice.ts:121` (`baseWidthMm.max = 600`), `app/src/state/store.ts:935–937` (Toast `toast.fixNoEffect`)
- ⑥ **Soll:** Fix-Vorschlag löst Fehler oder erklärt Limit und bietet Alternative.
- ⑦ **Ist:** Benötigte Breite > 600 mm → `applyFix` clampt auf 600. Beispiel (Kanalfüllung > 100 %, `widenBase` schlägt 1060 mm vor): Projekt bleibt bei 600, **Fehler bleibt bestehen**. Store erkennt „kein Effekt" und verwirft Fix — Button ist Sackgasse ohne Erklärung, warum Modell nicht größer werden darf.
- ⑧ **Wirkung:** Nutzer mit sehr breiten Projekten können Fehler nicht über angebotenen Fix lösen.
- ⑨ **Fix:** Fix-Vorschlag vor Anbieten gegen `LIMITS` prüfen; bei Kappung entweder `removeModule`/Teilen anbieten oder Text „max. 600 mm" nennen. Zusätzlich: `applyFindingFix` zeigt bei identischem Ergebnis erklärende Meldung statt nur „keine Wirkung".
- ⑩ **Regressionstest:** Projekt mit benötigter Breite > 600 mm: Fix-Angebot enthält Limit-Hinweis oder Alternative; `applyFindingFix` bei No-Effect zeigt Erklärung.
- ⑪ **Verifikation:** **Bestätigt** (Code + Fix-Sweep: nur `widenBase` läuft ins Leere, KE §4.2).
- ⑫ **Abhängigkeiten:** M-07 (Fix+Undo-Toast). **Priorität: P1-Sofort (< 1 h).**

### M-12 — Zuschnittplan beschriftet mit Roh-IDs, schneidet Wörter ab
- ① **Master-ID:** M-12
- ② **Titel:** HTML- und PDF-Plan zeigen interne IDs statt Klartextnamen
- ③ **Quell-IDs:** P1-6 (KE)
- ④ **Schweregrad/Status:** P1 · CONFIRMED
- ⑤ **Ort:** `app/src/core/export.ts:436` (HTML: `(pl) => c.pieces[pl.sourcePieceIndex]?.id`), `app/src/core/pdf.ts:340–350` + `:256–262` (PDF: `labelText` aus `FabricPlanVisualModel` aus ID), Modell `truncateLabel` + PDF-`slice` (doppelte Kürzung)
- ⑥ **Soll:** Plan-Labels = Klartextnamen (`t(nameKey)`), einmalig mit Ellipse gekürzt, bei Duplikaten mit Instanznummer.
- ⑦ **Ist:** Sonde: HTML `'1. panel-aussen' · '2. lasche (1/2)' · '6. ohrring-leiste (1/…' · '7. ring-band'`; PDF `'9. fac' · '11. elastik-tr' · '12. panel-aussen'`. Zuschnittliste darunter zeigt korrekt „Panel außen", „Lasche", „Ketten-Panel". Zwei Darstellungen desselben Teils auf derselben Seite widersprechen sich. UI macht es in `FabricPlanDiagram.tsx:50` bereits richtig (`resolvePieceName`).
- ⑧ **Wirkung:** Plan ist einzige maßstäbliche Orientierung beim Zuschnitt — unlesbare/inkonsistente Labels entwerten ihn.
- ⑨ **Fix:** `resolvePieceName` überall auf `t(nameKey)` umstellen; Kürzung nur einmal, mit Ellipse; bei Duplikaten Instanznummer anhängen (M-06).
- ⑩ **Regressionstest:** HTML- und PDF-Plan-Labels enthalten Klartext, keine Roh-IDs, keine Doppel-Kürzung; Duplikate mit Nummer.
- ⑪ **Verifikation:** **Bestätigt** (Sonde + Code).
- ⑫ **Abhängigkeiten:** M-06 (Instanznummer), M-13 (noteKey-Rendering im Druck). **Priorität: P1-Struktur (mit M-06).**

### M-13 — `noteKey` existiert auf jedem Schnittteil und wird nie angezeigt
- ① **Master-ID:** M-13
- ② **Titel:** 47 `note.*`-Hinweise ohne Renderpfad
- ③ **Quell-IDs:** P1-7 (KE)
- ④ **Schweregrad/Status:** P1 · CONFIRMED
- ⑤ **Ort:** `app/src/core/types.ts:60`, `app/src/core/modules.ts` (41 Treffer), `app/src/core/construction.ts:1019, 1041`; `app/src/i18n/de.ts` (47 `note.*`-Schlüssel); Konsumenten: keiner (`PatternView`, `buildPrintHtml`, `toSvg`, `pdf.ts` lesen `noteKey` nicht)
- ⑥ **Soll:** Nähinformation erreicht Nutzer (Teilekarte, Druck, PDF).
- ⑦ **Ist:** Alle **45** Schnittteile der drei Vorlagen tragen `noteKey` (11/11, 13/13, 21/21). Nur i18n-Vollständigkeitstest greift ihn ab. Verlorene Beispiele: `note.elastik-laenge` („Bandlänge exakt gerechnet — nicht kürzen, bevor die Loops liegen."), `note.teilungsnaehte` („Teilungsnähte von unten nach oben, oben verriegeln."), `note.ring-band`, `note.lasche-doppelt`, `note.polster`.
- ⑧ **Wirkung:** Teuer gepflegte Nähinformation erreicht Nutzer nie — ausgerechnet Hinweise, die Fehlbedienung verhindern („nicht kürzen").
- ⑨ **Fix:** `noteKey` in Teilekarte (Pattern), im Druck (unter Zuschnitt-Tabelle oder als Fußnote je Kachel) und im PDF rendern.
- ⑩ **Regressionstest:** Für jedes `note.*` Renderpfad nachweisen; Pattern-Karte und Druck enthalten Hinweis-Text.
- ⑪ **Verifikation:** **Bestätigt** (Inventur 45/45 Teile, 47 Keys, 0 Konsumenten).
- ⑫ **Abhängigkeiten:** M-12 (Druck-Labels), M-47 (HTML-Sections). **Priorität: P1-Sofort (< 1 h).**

### M-14 — Edge-Platzierung deklariert, aber ignoriert (kein Schema-Binding)
- ① **Master-ID:** M-14
- ② **Titel:** `ModuleDef.placement = { kind: 'edge' }` ohne Consumer
- ③ **Quell-IDs:** F-01 (Domain, P1) + F-07 (Domain, P3)
- ④ **Schweregrad/Status:** P1 (F-01) / P3 (F-07) → Master **P1** · CONFIRMED
- ⑤ **Ort:** `app/src/core/modules.ts` (M07/M08/M19 `edge:right`, M13/M20 `edge:top`), `app/src/core/construction.ts` (`layout()` — alle nicht-freien Module über Row-Cursor), Schema (`rowId`, Side, optional `xMm/yMm` — kein Edge-Binding/Offset persistiert)
- ⑥ **Soll:** Deklarierte Edge-Position wird vom Solver honoriert (Koordinaten, Überlappung, Nahtzugaben, Exporte), oder Metadaten/Doku sagen explizit, dass es nur Deklaration ist.
- ⑦ **Ist:** `ModuleDef.placement` ist deklarative Metadaten ohne Consumer in Core oder UI. Konstruktion platziert alle nicht-freien Module über gewöhnliche Row-Cursor. Modell kommuniziert Locations-Constraint, den Solver nicht honoriert. Ältere Architektur-Texte beschreiben Edge-Binding mit Panel/Edge/Offset, aktuelles Schema persistiert kein Binding. `AGENTS.md` §7-Notiz unvollständig.
- ⑧ **Wirkung:** Näh-Anleitungen für Edge-Module (M07/M08/M19/M13/M20) beschreiben falsche Position; Nutzer näht Modul an falsche Kante.
- ⑨ **Fix:** Edge-Semantik entscheiden und implementieren (persistentes Binding + Solver + Tests für Koordinaten/Überlappung/Naht/Export) **oder** Metadaten + Architekturtext + `AGENTS.md` §7 korrigieren („nur Deklaration, keine Wirkung"). Nicht als separaten Runtime-Defekt doppelt zählen — zusammen mit F-07 tracken.
- ⑩ **Regressionstest:** Edge-getaggte Module: Platzierung/Koordinaten, Edge-Attachment-Semantik, Interaktion mit Free-Placement, Rotation, Nahtzugaben, Überlappung, Exporte; Differential-Export-Test (angezeigte Pattern-Geometrie vs. serialisierte SVG/PDF-Koordinaten).
- ⑪ **Verifikation:** **Bestätigt** (Code: kein Consumer; Schema-Inventur).
- ⑫ **Abhängigkeiten:** M-08 (M07/M08-Parametrik), M-22 (Randzugaben). **Priorität: P1-Entscheidung (Produkt/Domain-Owner vor Code-Änderung).**

### M-15 — Elastik-Basis nicht nachrechenbar (2× Nahtzugabe fehlt)
- ① **Master-ID:** M-15
- ② **Titel:** „Offengelegte Rechnung" für Elastik lässt 20 mm unerklärt
- ③ **Quell-IDs:** MC-04 (Material/Cutting)
- ④ **Schweregrad/Status:** P2 · CONFIRMED
- ⑤ **Ort:** `app/src/core/modules.ts` M04 `extraMaterials` Z. 541–557 (insb. Z. 553); `app/src/i18n/de.ts` Z. 289 (`'basis.elastik'`)
- ⑥ **Soll:** FR-47/Doku §2.2: `basisValues` machen Menge nachvollziehbar; §3.1: `bandLaenge = loops × loopLaenge + 2 × seamAllowance + 2 × 10`.
- ⑦ **Ist:** Probe M04 (6 Loops, 8/8, Zug 5, NZ 10): `amount = 154 mm`, `basisValues = {loops: 6, loop: 19, reserve: 20}`, Anzeige „6 Schlaufen × 19 mm + 20 mm Reserve" = **134 mm ≠ 154 mm**. Term `2 × seamAllowanceMm` (20 mm) weder im String noch in `basisValues`.
- ⑧ **Wirkung:** „Offengelegte Rechnung" nicht prüfbar; 20 mm unerklärt — genau die Transparenz, auf die Produkt baut.
- ⑨ **Fix:** `basisValues: { loops, loop, nz: ctx.seamAllowanceMm, reserve: 2 × PRACTICE.elasticTailMm }`, String „{loops} × {loop} mm + 2 × {nz} mm NZ + {reserve} mm Reserve".
- ⑩ **Regressionstest:** Für alle Module mit `basisKey`/`basisValues`: Nachrechnung `f(basisValues) === amount` (i18n-Template als Formel-Vertrag, pro `basisKey` `recompute`-Map im Test) (T7).
- ⑪ **Verifikation:** **Bestätigt** (Probe H1).
- ⑫ **Abhängigkeiten:** M-16 (Gurtband analog), M-24 (Traceability). **Priorität: P2-Kurz.**

### M-16 — Gurtband-Basis bei `anzahl > 1` nicht nachrechenbar
- ① **Master-ID:** M-16
- ② **Titel:** Basis-Formel Gurtband liest sich als `3×70+20=230`, Code ist `3×(70+20)=270`
- ③ **Quell-IDs:** MC-05 (Material/Cutting)
- ④ **Schweregrad/Status:** P2 · CONFIRMED
- ⑤ **Ort:** `app/src/core/modules.ts` M05 `extraMaterials` Z. 703–718; `app/src/i18n/de.ts` Z. 290 (`'basis.gurtband'`)
- ⑥ **Soll:** `amount = anzahl × (umfang + 2×nz)` ist Code-Formel (Z. 712); Basis-Anzeige muss dieselbe Formel ausdrücken (FR-47).
- ⑦ **Ist:** Probe `anzahl: 3, umfang: 70, nz: 10` → `amount = 270 mm`; Anzeige „3 × Umfang 70 mm + 2 × 10 mm Nahtzugabe" liest sich als `3×70 + 20 = 230` — **40 mm Differenz**. Voraudit (`construction-core-audit.md` Nr. 3) behauptet „ohne missverständliche Nahtzugaben-Behauptung" — Text macht weiterhin nicht zu `amount` passende Nahtzugaben-Behauptung.
- ⑧ **Wirkung:** Transparenz-Bruch; Nutzer rechnet nach und findet Differenz.
- ⑨ **Fix:** Basis-String klammern: „3 × (70 mm + 2 × 10 mm NZ)" o. ä.; Vertragstest T7.
- ⑩ **Regressionstest:** T7 (siehe M-15); M05-Test mit `anzahl=3` gegen Referenzmaß.
- ⑪ **Verifikation:** **Bestätigt** (Probe H2).
- ⑫ **Abhängigkeiten:** M-15, M-52 (M05-Überlappung). **Priorität: P2-Kurz.**

### M-17 — PDF-`safe()` zerstört Sonderzeichen; Cover-Kappung (UX-16 Teil A)
- ① **Master-ID:** M-17
- ② **Titel:** `⌀ ≥ ≤ ↔` werden zu `?`; Cover schneidet bei > 14 Modulen still ab
- ③ **Quell-IDs:** P2-7 (KE) + UX-16 (UX §2, Teil A; Teil B Cover-Kappung querreferenziert zu M-35)
- ④ **Schweregrad/Status:** P2 (P2-7) / P3 (UX-16) → Master **P2** · CONFIRMED
- ⑤ **Ort:** `app/src/core/pdf.ts:28–39` (`safe()`), `app/src/core/pdf.ts:405` (`c.modules.slice(0, 14)`); `app/src/i18n/de.ts` (7 betroffene Strings: `op.attach-button` „Knopf (⌀ 18 mm) …", `basis.knopf` „⌀ {durchmesser} mm", `f.knopf` „Knopf ⌀ {d} mm", `props.swapSides` „↔", `param.alt.reduceStretch/buttonTab/windowZip` mit ≤/≥)
- ⑥ **Soll:** Maßangabe für Knöpfe behält Symbol; Cover listet alle Module oder kennzeichnet Überlauf.
- ⑦ **Ist:** `safe()` ersetzt `⌀ → ?`, `≥ → ?`, `≤ → ?`, `↔ → ?` (nur `→ × · – —` haben echte Ersatzformen). Sonde: Text steht exakt so im dekomprimierten PDF-Content-Stream. 600×600-Projekt mit 24 Modulen → 73 Seiten, Cover listet 14; Projektname mit „✂" → „?".
- ⑧ **Wirkung:** Ausgerechnet Maßangabe für Knöpfe verliert Symbol; in Anleitungen/Materialgrundlagen erscheint Fragezeichen.
- ⑨ **Fix:** Ersatzzeichen definieren (`⌀ → "Ø"` bzw. `"D"`, `≥ → ">="`, `≤ → "<="`, `↔ → "<->"`), Reihenfolge der `replace`-Kette prüfen. Cover-Zeile „… und N weitere Module". **Nicht** UX-16-Stripping (bricht `pdf.test.ts:96`).
- ⑩ **Regressionstest:** Kein `?` in PDF-Texten aus `de.ts`; PDF-Test mit 20 Modulen + Emoji-Name; `pdf.test.ts:96` (`'mein Etui ?? ?'`) bleibt grün.
- ⑪ **Verifikation:** **Bestätigt** (Content-Stream-Sonde). **Widerspruch aufgelöst:** P2-7-Transliteration erhält `pdf.test.ts:96`, UX-16-Stripping bricht ihn (siehe §6).
- ⑫ **Abhängigkeiten:** M-35 (14-Zeilen-Kappung), M-37 (i18n). **Priorität: P2-Sofort (< 1 h).**

### M-18 — Seitenzahl-Vertrag: PDF ist `totalPages − 1` oder mehr
- ① **Master-ID:** M-18
- ② **Titel:** Drei verschiedene „Seitenzahlen" für dasselbe Dokument
- ③ **Quell-IDs:** P2-1 (KE)
- ④ **Schweregrad/Status:** P2 · CONFIRMED
- ⑤ **Ort:** `app/src/core/export.ts:327–334` (`totalPages = 5 + tiles`), `app/src/core/pdf.ts:362–472`
- ⑥ **Soll:** Gemeinsames Seitenmodell für HTML/PDF/`totalPages`; Klebematrix als Seite 4 verbindlich (`export-system.md` §3.2).
- ⑦ **Ist:** | Vorlage | Kacheln | `totalPages` | HTML-Sections | PDF-Seiten | schmuck 17 → 22 / 22 / **21**; makeup 30 → 35 / 35 / **34**; strick 32 → 37 / 37 / **36**; 55 Teile/77 Kacheln → 82 / 82 / **85**; 73 Teile/86 Kacheln → 91 / — / **95**. Ursachen: `totalPages` zählt 5 Kopfseiten (Deckblatt, Material, Zuschnitt, **Klebematrix**, Anleitung); PDF hat **keine Klebematrix** → −1. Bei großen Projekten laufen Zuschnittliste und Anleitung über mehrere Seiten → PDF > `totalPages`. HTML-Zahl ist nur DOM-Zähler: Anleitung ist eine einzige `<section>` (M-47), gedruckt mehr Seiten als 22/35/37.
- ⑧ **Wirkung:** In Pattern-Ansicht angezeigte Zahl stimmt nie mit PDF überein.
- ⑨ **Fix:** Gemeinsame Seitenmodell-Funktion (Abschnitte + Umbruchschätzung), die HTML, PDF und `totalPages` speist; Klebematrix auch im PDF; HTML-Anleitung in mehrere Sections aufteilen (M-47).
- ⑩ **Regressionstest:** `totalPages` = HTML-Sections = PDF-Seiten für schmuck/makeup/strick + Großprojekt; Klebematrix im PDF vorhanden.
- ⑪ **Verifikation:** **Bestätigt** (Sonden-Tabelle).
- ⑫ **Abhängigkeiten:** M-47 (Sections), M-13 (Druck). **Priorität: P2-Struktur.**

### M-19 — Teilezahl = Zeilenzahl statt Stückzahl
- ① **Master-ID:** M-19
- ② **Titel:** „Alle 11 Schnittteile" statt 14 Stück (Σ`count` ignoriert)
- ③ **Quell-IDs:** P2-2 (KE)
- ④ **Schweregrad/Status:** P2 · CONFIRMED
- ⑤ **Ort:** `app/src/core/construction.ts:1450`, `app/src/core/export.ts:397`, `app/src/core/pdf.ts:387` (`teile: pieces.filter(p => p.kind === 'cut').length`)
- ⑥ **Soll:** Überall Σ`count`; Text „Schnittteile" ggf. in „Positionen (N Stück)" trennen.
- ⑦ **Ist:** schmuck `op.cut-pieces` „Alle **11** Schnittteile" vs. tatsächlich **14** (`lasche` ×2, `ohrring-einlage` ×2, `ohrring-leiste` ×2); schmuck Deckblatt (HTML+PDF) „**11** Teile" vs. 14; makeup „**13**" vs. 13 (zufällig gleich); strick „**21**" vs. 21; M02 (2 Stege) „Alle **4**" vs. 5; 16×M01 „**34**" vs. 34 (zufällig gleich). Materialzeilen rechnen korrekt mit Σ`count` (`construction.ts:1255`), ebenso Fläche — Widerspruch im selben Dokument („11 Teile" vs. „14× zuschneiden" in Tabelle).
- ⑧ **Wirkung:** Nutzer schneidet zu wenig (11 statt 14).
- ⑨ **Fix:** Überall Σ`count` verwenden (eine Hilfsfunktion).
- ⑩ **Regressionstest:** schmuck `op.cut-pieces` = 14; Deckblatt = 14; M02 = 5.
- ⑪ **Verifikation:** **Bestätigt** (Sonden-Tabelle).
- ⑫ **Abhängigkeiten:** M-06 (IDs), M-12 (Listen). **Priorität: P2-Struktur.**

### M-20 — PDF-Deckblatt zählt verworfene Warnungen und druckt keine
- ① **Master-ID:** M-20
- ② **Titel:** Dismiss-Filter fehlt im PDF-Pfad; keine Warnungsliste
- ③ **Quell-IDs:** P2-3 (KE)
- ④ **Schweregrad/Status:** P2 · CONFIRMED
- ⑤ **Ort:** `app/src/core/pdf.ts:392–400`; `app/src/ui/App.tsx:620–626` (HTML-Pfad filtert korrekt: `f.severity === 'warn' && !state.session.dismissed.includes(findingKey(f))`)
- ⑥ **Soll:** „Verwerfen" wirkt im PDF; Deckblatt listet Warnungen (max. n, mit „…").
- ⑦ **Ist:** PDF-Pfad nutzt `c.findings.filter(f => f.severity === 'warn')` — **ohne** Dismiss-Filter. Sonde: per UI verworfene Warnung erscheint im PDF-Deckblatt weiter als „0 Fehler · 1 Hinweise". Umgekehrt enthält PDF **überhaupt keine** Warnungsliste (nur Zählzeile), während HTML sie unter Warnblock auflistet.
- ⑧ **Wirkung:** „Verwerfen" wirkt im PDF nicht; Zahl ohne Text.
- ⑨ **Fix:** Dismiss-Filter zentralisieren (eine Funktion `openFindings(c, dismissed)`), PDF-Deckblatt um Liste (max. n, mit „…") ergänzen, `PdfStrings` um Warnzeilen erweitern.
- ⑩ **Regressionstest:** Verworfene Warnung erscheint nicht im PDF-Deckblatt; PDF enthält Warnungsliste.
- ⑪ **Verifikation:** **Bestätigt** (Sonde).
- ⑫ **Abhängigkeiten:** M-07 (Dismiss), M-40 (Dismiss-Key). **Priorität: P2-Struktur.**

### M-21 — Modulschritte sind nicht zuordenbar
- ① **Master-ID:** M-21
- ② **Titel:** Fünf identische „Verstärkung aufbügeln"-Zeilen ohne Modulbezug
- ③ **Quell-IDs:** P2-8 (KE)
- ④ **Schweregrad/Status:** P2 · CONFIRMED
- ⑤ **Ort:** `app/src/core/construction.ts:1461` (`values: { ...op.values, modul, nr }`), `app/src/i18n/de.ts` (kein String enthält `{modul}` oder `{nr}`)
- ⑥ **Soll:** `{modul}`/`{nr}` in alle modulbezogenen `op.*`-Texte aufgenommen, z. B. „Verstärkung aufbügeln — Kanal {nr} ({modul}), {hoehe} mm …"; alternativ Instanzname in UI voranstellen.
- ⑦ **Ist:** Jede Moduloperation bekommt `modul` (Name-Key) und `nr` (Instanznummer) — **kein** deutscher Text verwendet Platzhalter. Folge: „Verstärkung aufbügeln (214 mm hoch, innerhalb der Nahtzugabe). ×5" — fünf identische Zeilen für fünf verschiedene Kanäle; nichts sagt, welches Modul/welcher Kanal gemeint ist.
- ⑧ **Wirkung:** Anleitung bei realistischen Projekten (M06 mehrfach verbaut) nicht ausführbar ohne Raten.
- ⑨ **Fix:** `{modul}`/`{nr}` in alle modulbezogenen `op.*`-Texte aufnehmen.
- ⑩ **Regressionstest:** Bei ≥2 Instanzen desselben Typs müssen sich gerenderte Texte unterscheiden.
- ⑪ **Verifikation:** **Bestätigt** (Sonde + `grep` über `de.ts`).
- ⑫ **Abhängigkeiten:** M-01 (Op-Reihenfolge), M-06 (Instanznummer). **Priorität: P2-Struktur.**

### M-22 — `seamAllowanceMm` wirkt nicht auf Modul-Randzugaben
- ① **Master-ID:** M-22
- ② **Titel:** Nahtzugabe des Moduls kreuzt Bund-Naht; nur Warnung, Export erlaubt
- ③ **Quell-IDs:** P2-6 (KE) + GP-03 (GP §3, P1) + GP-23 (GP §4, P2 SUSPECTED)
- ④ **Schweregrad/Status:** P2 · CONFIRMED
- ⑤ **Ort:** `app/src/core/construction.ts:698–730` (V-G-24), Modul-Randzugaben in `layout()`; `app/src/core/invariants.ts` (INV-19 prüft nur „`seamRect` umschließt `rect`", nicht Lage im Panel)
- ⑥ **Soll:** Kantenzugaben aus `nz` abgeleitet (oder Oberkante als Sonderfall dokumentiert); V-G-24 bei Bund-Überschreitung `error`; INV um „`seamRect` innerhalb Panel/`netRect`" ergänzt.
- ⑦ **Ist:** Sonde M06, `seamAllowanceMm = 20`, `nadellaenge 120`, 2 Paare: `edgeAllowances` oben 10 mm **fix**, rechts/unten/links = nz; `seamRect x = −10` (ragt links über Nähfeld hinaus); 1× `V-G-24 warn` „Überstand 10"; Export `canExport: ok`, Score 88 Note „C". Fix (`moveModuleFree` auf x = 20) funktioniert und beseitigt V-G-24 — aber Zustand selbst ist nur Warnung, obwohl Nahtzugabe Bund-Naht kreuzen würde.
- ⑧ **Wirkung:** Modul kann mit Nahtzugabe in Bund/Falz ragen; Export bleibt erlaubt.
- ⑨ **Fix:** Kantenzugaben aus `nz` ableiten (oder Oberkante bewusst als Sonderfall dokumentieren), V-G-24 bei Überschreitung des Bundbereichs auf `error` heben, INV um „`seamRect` innerhalb Panel/`netRect`" ergänzen.
- ⑩ **Regressionstest:** M06-Sonde: `seamRect` innerhalb Panel; V-G-24 `error` bei Bund-Kreuzung; INV-19-Test.
- ⑪ **Verifikation:** **Bestätigt** (Sonde + Master-Probe zu Modul-Allowance-Formeln). GP-03 bestätigt: edgeAllowances kleiner als realer Überstand (M01/M02/M18 10 mm oben Defizit, M12 22 mm oben Defizit, M05 3 mm, M13 2 mm); zwei M02 nebeneinander ergibt 20x100 mm Nahtfeld-Überlappung ohne Meldung; M12 frei bei (10,10) ergibt 20 mm Stoff ausserhalb Panel ohne V-G-24. GP-23 (SUSPECTED) ist dieselbe Zeilenpackungs-Überlappung.
- ⑫ **Abhängigkeiten:** M-34 (INV-19), M-14 (Edge-Module). **Priorität: P2-Struktur.**

### M-23 — Zusammengeführte Mehrfach-Zuschnitte behalten „exakt"; I11-Min-Regel fehlt im Extra-Pfad
- ① **Master-ID:** M-23
- ② **Titel:** `extraGroups`-Merge ohne Certainty-Min-Propagation
- ③ **Quell-IDs:** MC-07 (P2) + MC-09 (P2, latent)
- ④ **Schweregrad/Status:** P2 · CONFIRMED
- ⑤ **Ort:** `app/src/core/construction.ts` `buildMaterials`, `extraGroups`-Merge Z. 1327–1353 (insb. 1340–1349), Z. 1287 (`extra.push({...em})` ohne Min-Regel) vs. Z. 1303 (gruppierte Längenteile: korrekt), Kommentar Z. 1333–1335
- ⑥ **Soll:** Code-Kommentar: „zwei Reißverschlüsse à 170 mm sind ein Kauf von 340 mm, **nicht 340 mm »exakt« in einem Zug**". Doku §2.3: exakt nur, wenn es exakt ist. Doku §2.2.1/I11: `certainty(Material) = min(certainty über alle sources)`; „estimated gewinnt immer" (T-M-13).
- ⑦ **Ist:** Probe 2× M03 (`ziptype: 'trennbar'`, je 180 mm) → **eine** Zeile `rv-trennbar-4mm · 360 mm · 'exakt' · basis.summe {teile: 2}`. Für trennbare RVs ist „360 mm in einem Stück" physisch falsch (man kauft 2× ca. 180 mm); Label „exakt" bleibt. `const partial = e.parts > 1 && e.unit === 'mm'` ändert nur `basisKey`, nicht `certainty`: Zeile behält `e.certainty='exact'`. Im Extra-Pfad wird `em.certainty` unverändert übernommen, auch wenn zugeordnete Längen-`sources` `'estimated'` sind. Aktuell kein Modul mit dieser Kombination (M05-Rollform aus Doku existiert im Code nicht) — latent, aber dokumentierte Invariante an einem von zwei Pfaden nicht implementiert und nirgends getestet (INV-18 prüft nur `fabric/lining/thread`).
- ⑧ **Wirkung:** Höchstes Vertrauenslabel „exakt" auf Kaufzusammenfassung, die Code-Kommentar selbst als nicht-exakt-in-einem-Zug beschreibt; künftige Module (Rollform-Band) würden geschätzte Länge als „exact" ausweisen — Doku-definierter projektzerstörender Fehler.
- ⑨ **Fix:** Bei `partial === true` → `certainty: 'estimated'` (oder Label „Summe" ohne exakt/geschätzt-Claim) bzw. für `spec`-Klasse `trennbar` getrennte Zeilen je Stück + `purchaseHint`. Beim `extra.push` Min-Regel über `modLengthSources`-Pieces anwenden; INV-18 erweitern.
- ⑩ **Regressionstest:** 2× M03 trennbar ⇒ Zeile darf nicht `certainty: 'exact'` bei zusammengeführtem `basis.summe` tragen; synthetischer Fall (Länge `'estimated'` + extra `'exact'`, gleiche `kind`) ⇒ Zeile `'estimated'` (T-M-13).
- ⑪ **Verifikation:** **Bestätigt** (Probe Zipper-Merge 2× M03 trennbar + Coderead Z. 1287 vs. 1303).
- ⑫ **Abhängigkeiten:** M-24 (Traceability), M-09 (Ehrlichkeit), M-25 (RV-Hints). **Priorität: P2-Kurz.**

### M-24 — Material-Traceability-Vertrag gebrochen (`sources: []`)
- ① **Master-ID:** M-24
- ② **Titel:** Garn und Stückware ohne Herleitung; Test abgeschwächt
- ③ **Quell-IDs:** F-03 (Domain, P2) + MC-10 (Material/Cutting, P2)
- ④ **Schweregrad/Status:** P2 · CONFIRMED (Spec/Code-Gap)
- ⑤ **Ort:** `app/src/core/construction.ts` Z. 1372 (Thread `sources: []`), Z. 1287 (Extra ohne Längenstücke: ring/snap/velcro → `sources: []`); `app/src/_tests/construction.test.ts` Z. 100–103; `app/src/core/invariants.ts` INV-18 (prüft nur positive finite Amounts + `fabric/lining/thread` estimated, nicht non-empty Sources oder Certainty-Propagation); Doku `material-calculation.md` §2.2.1
- ⑥ **Soll:** Doku §2.2.1/T-M-08: „Kein Material ohne `sources[]` — jedes Material braucht ≥ 1 Quelle (Zod-Fehler)"; Certainty = Minimum der Sources; untraceable Line = Validation Error.
- ⑦ **Ist:** Probe `schmuck`: `thread: sources []`, `ring: sources []`, `snap (2×): sources []`, `velcro: sources []`. Test lautet `expect(m.sources.length > 0 || m.basisKey.length > 0)` — Oder-Verknüpfung, die dokumentierte Regel außer Kraft setzt. Thread-Zeile hardcoded `sources: []`; `extra.push` füllt `sources` nur aus `modLengthSources` (leer bei Stückware). Material-Certainty für gruppierte Längenteile wird minimiert, aber breitere dokumentierte Anforderung nicht erzwungen. Estimate-Label selbst korrekt — Provenance-/Doku-Vertragsproblem, kein Exact-Claim bei Garn.
- ⑧ **Wirkung:** Materialmengen ohne Traceability zu Piece/Module-Basis, die Nutzern und Maintainer versprochen ist.
- ⑨ **Fix:** Source-Policy für Panel-Level- und Derived-Materials (inkl. Thread) definieren; Source-Piece/Module-IDs füllen, wo sinnvoll, und bewusst projektweite Materialien explizit modellieren, wenn sie keine Piece-Source haben. Invarianten/Tests auf gewählte Policy + Certainty-Propagation erweitern. **Alternativ** Doku-Claim „every material needs a source" revidieren — explizit entscheiden.
- ⑩ **Regressionstest:** `sources.length > 0` für alle Zeilen (bei implementierter Variante) oder dokumentierte Ausnahmeliste; Material-Source-IDs + Certainty-Propagation für Panels, Längenmaterialien, Extras, Thread (T-M-08, T4).
- ⑪ **Verifikation:** **Bestätigt** (Probe `schmuck` + Coderead).
- ⑫ **Abhängigkeiten:** M-23 (Certainty), M-15/M-16 (Basis), M-06 (Sources-IDs). **Priorität: P2-Entscheidung (mit M-23).**

### M-25 — FR-64-Einkaufshinweise fehlen; RV-Hinweis falsch für „trennbar"
- ① **Master-ID:** M-25
- ② **Titel:** Nur M03 setzt `purchaseHintKey`, unabhängig von `ziptype`
- ③ **Quell-IDs:** MC-08 (Material/Cutting)
- ④ **Schweregrad/Status:** P2 · CONFIRMED
- ⑤ **Ort:** `app/src/core/modules.ts` M04 `extraMaterials` (kein `purchaseHintKey`); `app/src/core/construction.ts` Z. 1362–1373 (Thread ohne Hint); `app/src/i18n/de.ts` Z. 300 (`'buy.rv'`)
- ⑥ **Soll:** Doku §3.1 (FR-64): `purchaseHint` „1 Packung à 3 m (Bedarf 0,154 m)"; §6.1: Nähgarn als „ca. 1 Spule"; §2.3: zip `purchaseHint` (5-cm-Stufen).
- ⑦ **Ist:** Nur M03 setzt `purchaseHintKey` — unabhängig von `ziptype`; Endlos-Hinweis „Endlos-RV wird ab 30 cm verkauft" erscheint auch bei `rv-trennbar-4mm`. Elastik („1 Packung à 3 m") und Garn (Spulen) haben keinen Hinweis; Garn wird in Metern gezeigt („26,84 m"), nicht als Spulen.
- ⑧ **Wirkung:** FR-64 unerfüllt; im PRD gelobter „95 % der Packung übrig"-Moment fehlt; falscher RV-Hinweis irreführend.
- ⑨ **Fix:** `purchaseHintKey` je Klasse (elastic: Packungsgröße × Bedarf; thread: Spulen ≈ `amount`/Spulenlänge); `buy.rv` spezifisch nach `ziptype`.
- ⑩ **Regressionstest:** Materialzeilen `elastic`/`thread` enthalten `purchaseHintKey`; M03 `trennbar` ≠ `buy.rv`-Endlos-Text.
- ⑪ **Verifikation:** **Bestätigt** (Probe M04 + `schmuck`-Thread-Zeile).
- ⑫ **Abhängigkeiten:** M-23 (RV-Summen), M-09 (Ehrlichkeit). **Priorität: P2-Kurz.**

### M-26 — Einlagen-Zuschnittplan 19,1 % ohne Hinweis; M14-Basis-Widerspruch
- ① **Master-ID:** M-26
- ② **Titel:** Resteverwendung nicht signalisiert; `M14` „Exakt" vs. `geschätzt`
- ③ **Quell-IDs:** UX-15 (UX §1)
- ④ **Schweregrad/Status:** P3 · CONFIRMED (mit Teil-DISPUTED, siehe §6)
- ⑤ **Ort:** `app/src/core/nesting.ts` (`nestPieces`, 900-mm-Rolle für Einlagen), `app/src/core/construction.ts` (Materialaggregation, `coveredByExtra`), `app/src/ui/MaterialsView.tsx`; M14 `extraMaterials` (generisches `'mat.elastic'`-Spec/Titel + `basisKey: 'basis.laenge'`)
- ⑥ **Soll:** Bei Einlagen < 35 % Nutzung Hinweis „aus Resten zuschneidbar"; `coveredByExtra`-Materialien als „enthalten in" kennzeichnen; Basis-Text konsistent zum Certainty-Badge.
- ⑦ **Ist:** Strick-Einlage: 0,27 m, **19,1 % Ausnutzung** (8 Streifen 18–22 × 214 mm + 2 Kleinteile in einer 214-mm-Zeile; geometrisch optimal, aber ohne Hinweis „aus Resten zuschneidbar"). Makeup listet `elastic-standard 246 mm (geschätzt)` **und** `gummiband-12mm 200 mm (exakt)` nebeneinander — **Master-Korrektur:** Das sind **zwei physikalisch verschiedene Materialien** (`M04` 12-mm-Flachgummi vs. `M14` Kordel) und dürfen **nicht** zusammengeführt werden. Echter Bug ist nur `M14`: generisches `'mat.elastic'`-Spec/Titel + `basisKey: 'basis.laenge'` („Exakt aus der Konstruktion: 246 mm") widerspricht seinem `geschätzt`-Badge.
- ⑧ **Wirkung:** Nutzer sieht 19 % ohne Erklärung (Vertrauensverlust); M14-Basis behauptet „Exakt" für geschätzte Menge.
- ⑨ **Fix:** Bei Einlagen < 35 % Nutzung `hintKey: 'mat.hint.scraps'`; `M14`-Spec/Titel auf Kordel präzisieren, `basisKey` auf geschätzte Formel ändern (oder Badge auf `exakt` ändern, wenn wirklich exakt — fachlich entscheiden). **Nicht** die zwei Gummiband-Zeilen mergen.
- ⑩ **Regressionstest:** Konstruktionstest strick (Hint-Flag); makeup: zwei Zeilen bleiben getrennt, aber M14-Basis-Text konsistent zum Badge.
- ⑪ **Verifikation:** **Teilweise DISPUTED** (Merge-Vorschlag widerlegt), Rest **bestätigt** (19,1 % + M14-Widerspruch).
- ⑫ **Abhängigkeiten:** M-15/M-16 (Basis-Verträge), M-54 (Summenzeile). **Priorität: P3-Darstellung.**

### M-27 — Import akzeptiert Parameter außerhalb Feldgrenzen
- ① **Master-ID:** M-27
- ② **Titel:** `validateProject` prüft nur 0–5000, nicht `def.fields` min/max
- ③ **Quell-IDs:** UX-04 (UX §4) + GP-07 (GP §3, P1)
- ④ **Schweregrad/Status:** P2 · CONFIRMED
- ⑤ **Ort:** `app/src/core/project.ts` `validateProject` L127 (`v < 0 || v > 5000` für jeden numerischen Parameter); Feldgrenzen in `modules.ts` `def.fields` (M06 `nadellaenge {min 60, max 400}`) werden nur vom UI durchgesetzt
- ⑥ **Soll:** Import validiert je Instanz `moduleDef(typeId).fields` (min/max/Ganzzahl/Typ), meldet unbekannte Keys.
- ⑦ **Ist:** Sonde probe16: `nadellaenge: 5000` → akzeptiert, Modul 18×**5014** mm, 3 Fehler mit Fixes, die Etui auf > 5 m vergrößern; `nadellaenge: 1` → akzeptiert, 18×**15** mm, **0 Fehler, 1 Warnung** (exportierbar). `−5`, `5000.5`, `"viele"` werden korrekt abgelehnt; unbekannter Key wird ignoriert.
- ⑧ **Wirkung:** Absurde Projekte (5 m Etui) oder exportierbare Zwerg-Module (15 mm) via Import erreichbar.
- ⑨ **Fix:** In `validateProject` je Instanz `moduleDef(typeId).fields` prüfen (min/max/Ganzzahl/Typ), unbekannte Keys melden; Zirkularimport vermeiden.
- ⑩ **Regressionstest:** `project.test.ts`: `nadellaenge` 1/59/401/5000 → `ok:false` mit Key und Grenzen; 60/400 → `ok:true`; `paare: 2.5` → `ok:false`.
- ⑪ **Verifikation:** **Bestätigt** (Sonde probe16). GP-07 bestätigt: M01.saumbreite 5000 (Grenze 6-25) ergibt Schnittteil 90x5090, 0 Fehler; M01.inhaltTiefe 5000 (0-25) ergibt 5090x100; M02.steg 25 (0-20) wirkungslos; M02.sections 1 (2-12) ergibt 0 Trennstreifen; M01.breite 0,5 (20-260) ergibt Netz 1x70; M06.nadellaenge 1000 (60-300) akzeptiert. Enums werden korrekt abgelehnt.
- ⑫ **Abhängigkeiten:** M-08 (Fallbacks), M-38 (typeId-Prüfung). **Priorität: P2-Struktur.**

### M-28 — Fehler-Badge in Tabbar in 4/5 Ansichten wirkungslos
- ① **Master-ID:** M-28
- ② **Titel:** Badge-Klick setzt nur `warnOpen`, Sheet ist nur im Editor gemountet
- ③ **Quell-IDs:** UX-05 (UX §3)
- ④ **Schweregrad/Status:** P2 · CONFIRMED (Code) / Browser NOT VERIFIED
- ⑤ **Ort:** `app/src/ui/App.tsx` L404/L410 (`setWarnOpen(true)`), L160 (`EditorWorkspace` nur bei `view === 'editor'`), L455–458 (einziger `<Sheet><Warnings/>`-Mount)
- ⑥ **Soll:** Badge öffnet Fehlerliste in jeder Ansicht (oder ist außerhalb Editor deaktiviert).
- ⑦ **Ist:** In `pattern/materials/instructions/project` ist keine `Warnings`-Komponente gemountet; Klick setzt nur `warnOpen`; beim Rückkehr in Editor öffnet sich Sheet „von selbst".
- ⑧ **Wirkung:** Nutzer in 4 Ansichten sieht Fehlerzähler, kann aber Liste nicht öffnen.
- ⑨ **Fix:** Sheet global in `App` rendern (alle Ansichten) oder Badge außerhalb Editor deaktivieren.
- ⑩ **Regressionstest:** Playwright: Fehler → für View 1–5 Badge klicken → Liste sichtbar.
- ⑪ **Verifikation:** **Bestätigt** (Code); Browser-Verhalten NOT VERIFIED (kein Chromium).
- ⑫ **Abhängigkeiten:** M-07 (Zähler), M-03 (Persistenz). **Priorität: P2-Sofort.**

### M-29 — Zeile löschen entfernt alle Module ohne Rückfrage
- ① **Master-ID:** M-29
- ② **Titel:** `removeRowAction` ohne `pendingDiscard`-Bestätigung
- ③ **Quell-IDs:** UX-06 (UX §2)
- ④ **Schweregrad/Status:** P2 · CONFIRMED
- ⑤ **Ort:** `app/src/state/store.ts` `removeRowAction` (ab L998); `app/src/ui/Properties.tsx` `RowStructureManager` (Löschen nur bei gesperrten Modulen/Einzelzeile deaktiviert)
- ⑥ **Soll:** Bestätigung „Zeile '{name}' mit {n} Modulen löschen?" — wie bei Vorlage/Neu/Import (`pendingDiscard`).
- ⑦ **Ist:** Strick-Vorlage, `removeRowAction('r1')` → **11 → 4 Module**, nur Toast (Sonde probe3 F7). Undo möglich, Stack auf 60 Schritte begrenzt.
- ⑧ **Wirkung:** Versehentliches Löschen vieler Module; Undo-Stack begrenzt.
- ⑨ **Fix:** `pendingDiscard` um `{ kind: 'row', rowId }` erweitern; `DiscardConfirm`-Text `proj.discardRow {name, n}`; alternativ Toast mit „Rückgängig"-Aktion.
- ⑩ **Regressionstest:** Store-Test (unverändert bis `confirmPendingDiscard`), Playwright „Zeile löschen" zeigt Dialog.
- ⑪ **Verifikation:** **Bestätigt** (Sonde probe3 F7).
- ⑫ **Abhängigkeiten:** M-03 (Persistenz). **Priorität: P2-Sofort.**

### M-30 — M06 mit Defaultwerten sofort fehlerhaft; kein Guard beim Einfügen
- ① **Master-ID:** M-30
- ② **Titel:** „Nadelkanal" auf 240×200 erzeugt sofort 3 Fehler
- ③ **Quell-IDs:** UX-07 (UX §1)
- ④ **Schweregrad/Status:** P2 · CONFIRMED
- ⑤ **Ort:** `app/src/core/modules.ts` L781–932 (M06), L861–905 (`validate`); `app/src/ui/Library.tsx` (Klick-Einfügen ohne Platzierungs-Check)
- ⑥ **Soll:** Schlüsselmodul ist im Standardprojekt einfügbar, oder Bibliothek warnt („passt nicht in 200 mm — Etui auf ≥ 240 mm vergrößern?").
- ⑦ **Ist:** `channelHeight = nadellaenge + zugabe`, Default `nadellaenge 200` → 214 mm; leeres Projekt (Startscreen 240×200) bietet je Zeile ~180 mm. `addModule('M06')` auf 240×200 erzeugt **sofort 3 Fehler** (V-G-13, V-G-14, V-M06-02), ohne Toast, ohne Rückfrage (Sonden probe3 F1, probe4).
- ⑧ **Wirkung:** Erster Klick auf Hero-Modul frustriert mit roten Karten.
- ⑨ **Fix:** `evaluateAdd` vor Einfügen auswerten; bei neuen Fehlern Dialog „Trotzdem einfügen / Etui vergrößern auf X / Abbrechen" — Fix-Werte liegen bereits in `finding.fix`. „+20"-Reserve in V-M06-02 als benannte Konstante ausweisen.
- ⑩ **Regressionstest:** Store-Test `addModule('M06')` auf 240×200 → Hinweis-Toast oder vergrößertes Etui; Playwright Walkthrough „Nadelkanal einfügen" ohne rote Karte.
- ⑪ **Verifikation:** **Bestätigt** (Sonden probe3 F1, probe4 + Master-Probe `blankProject + M06`).
- ⑫ **Abhängigkeiten:** M-22 (Randzugaben), M-27 (Import). **Priorität: P2-Struktur.**

### M-31 — Export-Bytes sind zeitabhängig (T-X-13 verletzt)
- ① **Master-ID:** M-31
- ② **Titel:** PDF/HTML/JSON nie reproduzierbar
- ③ **Quell-IDs:** P2-4 (KE)
- ④ **Schweregrad/Status:** P2 · CONFIRMED
- ⑤ **Ort:** `app/src/core/pdf.ts` (Info-Dict/ObjStm), `app/src/ui/App.tsx:597`, `app/src/core/project.ts:353`
- ⑥ **Soll:** `export-system.md` T-X-13: „2 Exporte → identische Bytes (Pfad B)".
- ⑦ **Ist:** Zwei `buildPdf`-Läufe im selben Sekundenfenster byte-identisch; mit 2 s Abstand unterscheiden sie sich (erste Differenz Byte 18251, Datei 19086 B). `CreationDate`/`ModDate` liegen in Flate-komprimiertem ObjStm (nur per `inflateSync` sichtbar) — Byte-Grep nach `CreationDate` täuscht. `toFile()` stempelt `exportedAt = nowIso()`; JSON-Projekt nie reproduzierbar. HTML-Footer enthält `new Date().toLocaleDateString('de-DE')`. Zugehöriger Test prüft nur Seitenzahlen, nicht Bytes.
- ⑧ **Wirkung:** Golden-/Regressionsvergleich unmöglich; „dasselbe Projekt, anderes PDF" für Nutzer nicht erklärbar (Footer suggeriert Determinismus über `projectHash`).
- ⑨ **Fix:** `pdf-lib`-Metadaten auf feste Werte setzen (`modDate`/`creationDate` überschreiben, `updateFieldAppearances: false`), `exportedAt` optional/`--deterministic`, Datum aus HTML entfernen oder auf `project.updatedAt` stützen.
- ⑩ **Regressionstest:** Byte-Gleichheit über zwei Sekunden (PDF, HTML, JSON).
- ⑪ **Verifikation:** **Bestätigt** (Sonde: Byte-Diff bei 18251).
- ⑫ **Abhängigkeiten:** M-18 (Seitenmodell). **Priorität: P2-Struktur.**

### M-32 — Dateinamen weichen von Spezifikation ab
- ① **Master-ID:** M-32
- ② **Titel:** `{slug}_{base}.{ext}` statt `{slug}-{breite}x{hoehe}mm-{grundform}-{datum}.{ext}`
- ③ **Quell-IDs:** P2-5 (KE)
- ④ **Schweregrad/Status:** P2 · CONFIRMED
- ⑤ **Ort:** `app/src/core/export.ts:595–606`; Spec `export-system.md` §4; Test `export.test.ts:177–187` (zementiert Abweichung)
- ⑥ **Soll:** Signatur `fileName(project, base, ext)` mit Maßen/Form/Datum; `-2`,`-3`-Suffix beim Download.
- ⑦ **Ist:** Implementiert `{slug}_{base}.{ext}` (z. B. `stricknadel-organizer-fuer-oesen_muster.svg`). Spezifiziert `{slug}-{breite}x{hoehe}mm-{grundform}-{yyyy-mm-dd}.{ext}`. `timestampForFile()` existiert, wird aber nur als Anzeige in Pattern/Project-View benutzt, nie im Dateinamen. Downloads ohne Öffnen nicht unterscheidbar (Größe/Form/Datum fehlen).
- ⑧ **Wirkung:** Verwechslungsgefahr bei mehreren Downloads.
- ⑨ **Fix:** Dateinamenschema nach Spec implementieren; Tests anpassen; `-2`,`-3`-Suffix beim Download ergänzen.
- ⑩ **Regressionstest:** Dateiname enthält Breite×Höhe, Grundform, Datum; Test `export.test.ts:177–187` umgestellt.
- ⑪ **Verifikation:** **Bestätigt** (Code + Test-Zementierung).
- ⑫ **Abhängigkeiten:** M-31 (Determinismus). **Priorität: P2-Struktur.**

### M-33 — HTML-Materialtabelle: leere Spalte, falsche Kopfzeile, Plural
- ① **Master-ID:** M-33
- ② **Titel:** Zertifikat ohne Kopf, Grundlage unter „Fadenlauf", „1 Module"/„1 Seiten"
- ③ **Quell-IDs:** P3-3 (KE)
- ④ **Schweregrad/Status:** P3 · CONFIRMED
- ⑤ **Ort:** `app/src/core/export.ts:414–427`
- ⑥ **Soll:** `PrintStrings` um `certainty`/`basis` erweitert und korrekt zugeordnet; Pluralisierung für 1/≠1.
- ⑦ **Ist:** `<th>Material</th><th>Masse</th><th></th><th>Fadenlauf</th>` — Zelle 3 enthält Zertifikat („exakt"/„geschätzt") ohne Kopf; Zelle 4 enthält Grundlage („31 Teile · 6,4 dm² · Zuschnitt auf 1400 mm · 22 % Verschnitt") unter „Fadenlauf". Zusätzlich: `op.close-panel` sagt immer „{module} Module" („1 Module"), PDF schreibt „1x - 1 Seiten", Deckblatt „1 Hinweise".
- ⑧ **Wirkung:** Kosmetik, aber Vertrauensbruch in Exporttexten.
- ⑨ **Fix:** Kopfzeilen korrigieren; Pluralisierung für 1/≠1 (siehe auch M-49).
- ⑩ **Regressionstest:** HTML-Tabelle mit korrekten Köpfen; „1 Modul"/„1 Seite"/„1 Hinweis" bei n=1.
- ⑪ **Verifikation:** **Bestätigt** (Code + Sonde).
- ⑫ **Abhängigkeiten:** M-49 (Grammatik). **Priorität: P3-Kosmetik.**

### M-34 — Invarianten-Lücken (Gating, INV-08, INV-19)
- ① **Master-ID:** M-34
- ② **Titel:** 2D-Prüfungen blind bei `errCount > 0`; Finish-Kante ungeprüft
- ③ **Quell-IDs:** P3-5 (KE)
- ④ **Schweregrad/Status:** P3 · CONFIRMED
- ⑤ **Ort:** `app/src/core/invariants.ts:200–268` (INV-15/16/17 an `if (errCount === 0)` gekoppelt), `:129–157` (INV-08 prüft `op-close`/`op-turn` gegen `attach-*`, nicht `final-check`), INV-19 (nur „`seamRect` umschließt `rect`")
- ⑥ **Soll:** Gating entfernen (oder auf „nur wenn Fehler zu dieser Regelklasse existieren" verfeinern); INV-08 um Finish-Kante erweitern; INV-19 um Panel-Lage ergänzen.
- ⑦ **Ist:** Sobald **ein** Fehler existiert, prüfen Invarianten 2D-Eigenschaften gar nicht mehr — genau dann wären sie am wertvollsten (stille Zusatzfehler). INV-08 prüft `final-check` nicht → M-01 bleibt unbemerkt. INV-19 prüft Lage im Panel nicht (M-22).
- ⑧ **Wirkung:** Stille Zusatzfehler bei fehlerhaften Projekten.
- ⑨ **Fix:** Gating entfernen/verfeinern; INV-08 um „`final-check` nach allen `attach-*`" erweitern; INV-19 um „`seamRect` innerhalb Panel/`netRect`" ergänzen.
- ⑩ **Regressionstest:** Invarianten feuern auch bei `errCount > 0`; INV-08-Test mit Finish-Kante; INV-19-Test mit Panel-Lage.
- ⑪ **Verifikation:** **Bestätigt** (Code).
- ⑫ **Abhängigkeiten:** M-01, M-22. **Priorität: P3-Struktur.**

### M-35 — PDF-Modultabelle still auf 14 Zeilen gekappt
- ① **Master-ID:** M-35
- ② **Titel:** `slice(0, 14)` ohne Ellipse, ohne „+ N weitere", ohne Umbruch
- ③ **Quell-IDs:** P3-1 (KE) (Teil B von UX-16 querreferenziert)
- ④ **Schweregrad/Status:** P3 · CONFIRMED
- ⑤ **Ort:** `app/src/core/pdf.ts:405` (`for (const m of c.modules.slice(0, 14))`); Schleife bricht bei Platzmangel ab (`if (y < p.bottom + …) break`)
- ⑥ **Soll:** Kappung mit sichtbarem Hinweis oder Überlauf auf Folgeseite.
- ⑦ **Ist:** 16 Module (Sonde) ergeben 14 Zeilen, **ohne** Ellipse, ohne „+2 weitere", ohne Seitenumbruch. HTML-Variante (`export.ts:385`) listet alle. Zusätzlich kann auch < 14 Zeilen unvollständig sein (Platzmangel-Abbruch).
- ⑧ **Wirkung:** Unvollständige Modulliste im PDF ohne Hinweis.
- ⑨ **Fix:** Kappung mit sichtbarem Hinweis („… und N weitere Module") oder Überlauf auf Folgeseite.
- ⑩ **Regressionstest:** PDF mit 20 Modulen: alle oder Hinweis + Folgeseite.
- ⑪ **Verifikation:** **Bestätigt** (Sonde 16 Module).
- ⑫ **Abhängigkeiten:** M-17 (Cover-Kappung). **Priorität: P3-Kosmetik.**

### M-36 — Regel V-G-04 ist tot
- ① **Master-ID:** M-36
- ② **Titel:** Score-Abzug ohne auslösende Regel; i18n-Keys fehlen
- ③ **Quell-IDs:** UX-08 (UX §2) + F-02 (Domain) + GP-18 (GP §3, P3)
- ④ **Schweregrad/Status:** P3 · CONFIRMED
- ⑤ **Ort:** `app/src/core/evaluation.ts` L251 `if (hasRule('V-G-04')) layoutScore -= 8;`; `docs/engineering/construction-rules.md` L141; `app/src/i18n/de.ts` (`rule.V-G-04.title/.detail` fehlen — einzige fehlende Keys, Sonde probe4)
- ⑥ **Soll:** V-G-04 implementieren (Keys + Test) **oder** Referenz + Doku-Zeile entfernen; Test, dass jede in `evaluation.ts` referenzierte Rule-ID Texte hat.
- ⑦ **Ist:** `grep -rn V-G-04 src/` → nur `evaluation.ts:251`; kein Modul emittiert sie; Rule ist absent aus emitted Rule-Inventory. V-G-02/V-G-06 sind bewusst absent/schema-only (Domain-Notiz) — V-G-04 ist dagegen toter Scoring-Branch, der Maintainer über Scoring-Modell/Rule-Coverage irreführt.
- ⑧ **Wirkung:** Kein User-Failure, aber toter Code + irreführende Doku.
- ⑨ **Fix:** Branch entfernen oder beabsichtigte Regel restaurieren + Scoring-Test; bewusst retired/schema-only Rules separat dokumentieren.
- ⑩ **Regressionstest:** i18n-Test über `RULE_IDS` aus `evaluation.ts`; Rule-to-Evaluation-Coverage-Test (jede Scoring-Rule wird emittiert oder explizit retired).
- ⑪ **Verifikation:** **Bestätigt** (grep + i18n-Inventur 1.339 Keys). GP-18 bestätigt: evaluation.ts:251 einziger Treffer im gesamten core/, kein Erzeuger.
- ⑫ **Abhängigkeiten:** M-37 (i18n). **Priorität: P3-Paket.**

### M-37 — `t()`-Fallback still; Hardcoded Deutsch; Kürzel inkonsistent
- ① **Master-ID:** M-37
- ② **Titel:** Fehlende Keys liefern Rohtext ohne Dev-Warnung
- ③ **Quell-IDs:** UX-09 (UX §6) + P3-2 (KE)
- ④ **Schweregrad/Status:** P3 · CONFIRMED
- ⑤ **Ort:** `app/src/i18n/de.ts` L1466–1473; `app/src/ui/Properties.tsx` L641 (hartkodiert „Kein eigenes Zuschnittteil (nur Längenmaterial)."); `app/src/core/pdf.ts` (`'Material'`, `'Zuschnitt'`, `'Anleitung'`, `'Anleitung (Fortsetzung)'`, `'Modul-Auslegung …'`, `'Alle Prüfungen bestanden.'`, `'Klebekante'`, `'Fadenlauf'` — `PdfStrings` deckt nur Titel/Untertitel/Kalibrierung/Material/Zuschnitt/Anleitung/Footer/Stück ab); `ShortcutsModal.tsx` L9–10 („Strg + Z") vs. `App.tsx` L219–220 („⌘Z")
- ⑥ **Soll:** Dev-`console.warn` in `t()`; L641 → `t()`; Kürzel plattformabhängig; Abschnittstitel in `PdfStrings` aufnehmen.
- ⑦ **Ist:** Bis auf V-G-04 vollständig (1.339 Keys, probe4); aber kein Dev-Warn, Test deckt nur statische Keys. PDF-Texte hart deutsch — heute unkritisch (nur `de.ts` existiert), macht aber jede Lokalisierung zu Codeänderung und ist Architekturdrift gegenüber `export-system.md` (T-X-15-Kontext).
- ⑧ **Wirkung:** Fehlende Keys fallen still auf Rohtext zurück (verdeckt M-10); Lokalisierung blockiert.
- ⑨ **Fix:** Dev-Warn in `t()`; L641 → `t()`; Kürzel plattformabhängig; dynamischer i18n-Test (probe4 als Vorlage); Abschnittstitel in `PdfStrings`.
- ⑩ **Regressionstest:** `i18n-dynamic.test.ts` über `MODULES × fields × options`.
- ⑪ **Verifikation:** **Bestätigt** (Code + probe4).
- ⑫ **Abhängigkeiten:** M-10, M-36. **Priorität: P3-Paket.**

### M-38 — Import mit unbekanntem `typeId` (DISPUTED — nur 1-Zeichen-Fall real)
- ① **Master-ID:** M-38
- ② **Titel:** Irreführende Zod-Meldung bei unbekanntem Modultyp
- ③ **Quell-IDs:** UX-10 (UX §4)
- ④ **Schweregrad/Status:** P3 · **DISPUTED** (Master-Korrektur, siehe §6)
- ⑤ **Ort:** `app/src/core/project.ts` `fromFile`/Schema (L123); Meldung in `importProject`; Test `project.test.ts:116`
- ⑥ **Soll (Audit):** `typeId` vor Schemaprüfung separat prüfen; `appVersion` vergleichen; Meldung enthält `M22`, nicht `rowId`.
- ⑦ **Ist (Audit):** `typeId: 'M22'` → Meldung über `rows/rowId/rotation` statt „Unbekannter Modultyp M22" (Sonde probe3 F6).
- ⑧ **Wirkung (Audit):** Irreführende Fehlermeldung.
- ⑨ **Fix (Audit):** `typeId` vor Schemaprüfung separat prüfen.
- ⑩ **Regressionstest (Audit):** Meldung enthält `M22`, nicht `rowId`.
- ⑪ **Verifikation:** **DISPUTED.** Master-Probe: `fromFile` mit `typeId: 'M99'` liefert bereits `"Unbekannter Modultyp M99."` (`project.ts:123`, getestet in `project.test.ts:116`). Audit-`z.enum()`-Fix würde `project.test.ts:116` mit englischer Zod-Meldung brechen. **Nur 1-Zeichen-`typeId: 'X'`** trifft `z.string().min(2)` und liefert irreführende Meldung. Korrigierter Fix: nur Min-Length-Fall (oder Schema-Meldung) behandeln, nicht `z.enum()` einführen.
- ⑫ **Abhängigkeiten:** M-27 (Import-Validierung). **Priorität: P3 (nur Min-Length-Fall).**

### M-39 — X/Y-Positionsfelder akzeptieren 0 mm trotz Nutzrand 10 mm
- ① **Master-ID:** M-39
- ② **Titel:** `min={0}` statt `min={PRACTICE.edgeMarginMm}`
- ③ **Quell-IDs:** UX-11 (UX §4)
- ④ **Schweregrad/Status:** P3 · CONFIRMED
- ⑤ **Ort:** `app/src/ui/Properties.tsx` L396/L407 (`min={0}`), `PRACTICE.edgeMarginMm = 10`; `store.moveFree` → `blocked` + Toast (Sonde probe3 F10)
- ⑥ **Soll:** `min={PRACTICE.edgeMarginMm}`.
- ⑦ **Ist:** Commit 0 wird akzeptiert, dann von `moveFree` blockiert + Toast — inkonsistente UX.
- ⑧ **Wirkung:** Verwirrung beim Eingeben von 0 mm.
- ⑨ **Fix:** `min={PRACTICE.edgeMarginMm}`.
- ⑩ **Regressionstest:** NumberField X: Commit 0 → dargestellt 10.
- ⑪ **Verifikation:** **Bestätigt** (Code + Sonde probe3 F10).
- ⑫ **Abhängigkeiten:** M-22 (Rand). **Priorität: P3-Paket.**

### M-40 — Dismiss verpufft bei jeder 1-mm-Änderung
- ① **Master-ID:** M-40
- ② **Titel:** `findingKey` enthält `JSON(values)`
- ③ **Quell-IDs:** UX-12 (UX §5)
- ④ **Schweregrad/Status:** P3 · CONFIRMED (Code)
- ⑤ **Ort:** `app/src/core/fixes.ts` L47–49; Verwendung in `Warnings.tsx` L94, `store.ts` `dismiss`
- ⑥ **Soll:** `dismissKey(f) = ruleId|subject|id` ohne `values` für `session.dismissed`.
- ⑦ **Ist:** Jede 1-mm-Änderung ändert `values` → Key ändert sich → Dismiss verpufft.
- ⑧ **Wirkung:** Verworfene Warnung erscheint nach Parameter-Änderung wieder.
- ⑨ **Fix:** Dismiss-Key ohne `values` (siehe Soll).
- ⑩ **Regressionstest:** Dismiss → Parameter ±1 → bleibt versteckt.
- ⑪ **Verifikation:** **Bestätigt** (Code).
- ⑫ **Abhängigkeiten:** M-07, M-20. **Priorität: P3-Paket (mit M-07).**

### M-41 — Playwright-Gate ist weich
- ① **Master-ID:** M-41
- ② **Titel:** `retries: 1` in CI — Flaky zählt als grün
- ③ **Quell-IDs:** UX-14 (UX §7)
- ④ **Schweregrad/Status:** P3 · CONFIRMED
- ⑤ **Ort:** `app/playwright.config.ts`: `retries: process.env.CI ? 1 : 0`, `fullyParallel: false`, `workers: 1`
- ⑥ **Soll:** `retries: 0` im Gate-Job; Nightly-Job mit Retries zur Flaky-Analyse.
- ⑦ **Ist:** Ein im Erstversuch scheiternder Flow gilt als „flaky" und grün.
- ⑧ **Wirkung:** Flaky-Tests verdecken Regressionen.
- ⑨ **Fix:** Retries im Gate auf 0; Nightly mit Retries.
- ⑩ **Regressionstest:** CI-Gate-Job mit `retries: 0`.
- ⑪ **Verifikation:** **Bestätigt** (Config).
- ⑫ **Abhängigkeiten:** M-04 (CI-Gate). **Priorität: P3-Paket.**

### M-42 — Anleitungs-Checkliste bleibt nach Modelländerungen „abgehakt"
- ① **Master-ID:** M-42
- ② **Titel:** Fortschritt nur an Projekt-ID gebunden, nicht an `projectHash`/`op.id`-Menge
- ③ **Quell-IDs:** UX-17 (UX §2)
- ④ **Schweregrad/Status:** P3 · SUSPECTED
- ⑤ **Ort:** `app/src/ui/InstructionsView.tsx` L14/L25 (`localStorage['sew:steps-done:<projectId>']`), L48 (`done.has(op.id)`)
- ⑥ **Soll:** Fortschritt an `projectHash` bzw. Menge der `op.id` binden; bei Abweichung zurücksetzen.
- ⑦ **Ist:** Schlüssel ist nur Projekt-ID; `op.id` bleibt gleich, auch wenn Text/Menge sich ändern; entfernte Module hinterlassen Haken.
- ⑧ **Wirkung:** Falscher Fortschritt nach Modelländerungen.
- ⑨ **Fix:** Fortschritt an `projectHash`/`op.id`-Menge binden; bei Abweichung zurücksetzen.
- ⑩ **Regressionstest:** Komponententest: Step-Liste ändert sich → Fortschritt 0 %.
- ⑪ **Verifikation:** **Plausibel, nicht ausgeführt** (Code-Lektüre; SUSPECTED bleibt).
- ⑫ **Abhängigkeiten:** M-21 (Op-Texte). **Priorität: P3-Darstellung.**

### M-43 — Bibliothek speichert still maximal 30 Projekte
- ① **Master-ID:** M-43
- ② **Titel:** `list.slice(0, 30)` ohne Hinweis auf verworfenes Projekt
- ③ **Quell-IDs:** UX-18 (UX §3)
- ④ **Schweregrad/Status:** P3 · CONFIRMED (Code)
- ⑤ **Ort:** `app/src/core/project.ts` `saveToLibrary` L426–429 (`list.slice(0, 30)`); Toast „Projekt gespeichert"
- ⑥ **Soll:** `saveToLibrary` liefert `{ ok, dropped? }`; Toast nennt entferntes Projekt.
- ⑦ **Ist:** 31. Projekt verdrängt still das älteste; Toast meldet Erfolg.
- ⑧ **Wirkung:** Stiller Datenverlust in Bibliothek.
- ⑨ **Fix:** Rückgabewert + Toast mit `dropped`-Info.
- ⑩ **Regressionstest:** 31× `saveToLibrary` → 30 Einträge, `dropped.id === erster`.
- ⑪ **Verifikation:** **Bestätigt** (Code).
- ⑫ **Abhängigkeiten:** M-03 (Persistenz). **Priorität: P3-Paket.**

### M-44 — „Alle beheben"-Toast verschweigt verbleibende Fehler
- ① **Master-ID:** M-44
- ② **Titel:** `warn.fixedAll` ohne Restzahl
- ③ **Quell-IDs:** UX-19 (UX §5)
- ④ **Schweregrad/Status:** P3 · CONFIRMED
- ⑤ **Ort:** `store.ts` `applyAllFixes` L953–987, Toast `warn.fixedAll`
- ⑥ **Soll:** Toast `warn.fixedAllRemaining { n, errors, warns }`.
- ⑦ **Ist:** 201 Läufe mit ≥ 1 Fix: 7 mit Restfehlern, 18 mit Restwarnungen (Sonde probe7). Toast meldet trotzdem Erfolg.
- ⑧ **Wirkung:** Nutzer glaubt, alles behoben, Export bleibt gesperrt.
- ⑨ **Fix:** Toast mit Restzahl (Errors/Warns getrennt).
- ⑩ **Regressionstest:** Toast-Text enthält Restzahl.
- ⑪ **Verifikation:** **Bestätigt** (Sonde probe7).
- ⑫ **Abhängigkeiten:** M-07. **Priorität: P3-Paket.**

### M-45 — Drag-Preview: komplette Konstruktion pro Pointer-Move
- ① **Master-ID:** M-45
- ② **Titel:** 43,7 ms/Frame bei 24 Modulen (23 FPS Deckel)
- ③ **Quell-IDs:** UX-20 (UX §8) + GP-20 (GP §3, P3 — Messwert, kein Defekt)
- ④ **Schweregrad/Status:** P3 · CONFIRMED (Node) / Browser NOT VERIFIED
- ⑤ **Ort:** `app/src/core/placement.ts` `evaluateMoveFree` → `buildEvaluation` (`construct(candidate)` je Aufruf); `Canvas.tsx` Drag-Handler
- ⑥ **Soll:** Während Drag nur Kollision/Rand prüfen, volle Bewertung bei Drag-Ende oder gedrosselt (≤ 80 ms); `construct` für Kandidaten memoisieren.
- ⑦ **Ist:** Messung (Sonde probe10): strick (11 Module) 6,8 ms/Frame; 24 Module **43,7 ms/Frame → 23 FPS Deckel** vor React-Rendering; `construct` allein 1,6–7,1 ms; `applyAllFixes` 184 ms; `autoOptimize` 98 ms.
- ⑧ **Wirkung:** Ruckeliger Drag bei großen Projekten.
- ⑨ **Fix:** Drosselung/Memoisierung (siehe Soll).
- ⑩ **Regressionstest:** Benchmark `evaluateMoveFree` < 16 ms bei 24 Modulen.
- ⑪ **Verifikation:** **Bestätigt** (Node-Messung); Browser-FPS NOT VERIFIED. GP-20 bestätigt Messwerte: 8 Module construct 16,0 ms / evaluateResize 5,2 ms, 16 Module 12,7/7,3 ms, 24 Module 14,5/11,8 ms (ca. 85/s) — kein Defekt, nur Tablet-Risiko.
- ⑫ **Abhängigkeiten:** Keine. **Priorität: P3 (erst nach Browser-Messung).**

### M-46 — Eckenradius > h/2 bleibt im Modell, nur beim Rendern geklemmt
- ① **Master-ID:** M-46
- ② **Titel:** `piece.radius = 60` bei 80 mm Teil, gerendert 40 mm
- ③ **Quell-IDs:** P3-4 (KE)
- ④ **Schweregrad/Status:** P3 · CONFIRMED
- ⑤ **Ort:** `app/src/core/construction.ts` (radius = `cornerRadiusMm`), `app/src/core/geometry.ts:148–149` (Rendern clampt)
- ⑥ **Soll:** Radius beim Erzeugen der Teile klemmen und im Finding effektiven Wert nennen.
- ⑦ **Ist:** `cornerRadiusMm = 60` bei 80 mm hohem Teil: `roundedRectPath` klemmt auf 40, Modell behält 60 (`piece.radius`), V-G-03 ist nur Warnung. Export/SVG und Vorschau konsistent (beide klemmen), aber Zahl im Properties-Panel und Finding stimmt nicht mit gerenderter Geometrie.
- ⑧ **Wirkung:** Irreführende Zahl im Panel.
- ⑨ **Fix:** Radius beim Erzeugen klemmen; Finding nennt effektiven Wert.
- ⑩ **Regressionstest:** Teil mit `cornerRadiusMm > h/2`: `piece.radius ≤ h/2`, Finding mit effektivem Wert.
- ⑪ **Verifikation:** **Bestätigt** (Code).
- ⑫ **Abhängigkeiten:** M-50 (Fläche). **Priorität: P3-Kosmetik.**

### M-47 — HTML-Anleitung ist eine einzige Section
- ① **Master-ID:** M-47
- ② **Titel:** Alle Schritte in einer `.page`, `totalPages` untertreibt
- ③ **Quell-IDs:** P3-6 (KE)
- ④ **Schweregrad/Status:** P3 · CONFIRMED
- ⑤ **Ort:** `app/src/core/export.ts:523–531`
- ⑥ **Soll:** Schritte in Häppchen à ~40 Zeilen auf mehrere Sections verteilen (gemeinsame Funktion mit PDF-Seitenmodell).
- ⑦ **Ist:** Alle Schritte stehen in `<ol class="steps">` **einer** `.page`. Seitenzahl (`totalPages`) zählt sie als **eine** Seite, gedruckt werden bei großen Projekten mehrere. Druck-CSS (`page-break-after: always` je `.page`) fragmentiert Section zwar, aber ohne Kopf-/Fußzeile und ohne „Fortsetzung"-Kennzeichnung. PDF macht es korrekt (eigene Seiten mit Header).
- ⑧ **Wirkung:** „Druckseiten (A4)"-Anzeige untertreibt; Ausdruck ohne Orientierung auf Folgeseiten.
- ⑨ **Fix:** Schritte in Häppchen verteilen (gemeinsame Funktion mit PDF).
- ⑩ **Regressionstest:** HTML-Sections = `totalPages`-Beitrag der Anleitung; Folgeseiten mit Header.
- ⑪ **Verifikation:** **Bestätigt** (Code + CSS; Druck-Fragmentierung nicht ausgeführt).
- ⑫ **Abhängigkeiten:** M-18. **Priorität: P3-Kosmetik.**

### M-48 — Toter Code / Vertragsdrift
- ① **Master-ID:** M-48
- ② **Titel:** `stitchLengthMm` ungenutzt; Modul-`dependsOn` ignoriert
- ③ **Quell-IDs:** P3-7 (KE)
- ④ **Schweregrad/Status:** P3 · CONFIRMED
- ⑤ **Ort:** `PRACTICE.stitchLengthMm = 3` (nirgends verwendet; Garnverbrauch rein `Nahtlänge × 3,4`, `construction.ts:1361`); `dependsOn` in Moduldefinitionen (63 Vorkommen, alle `[]`) wird von `buildOperations` ignoriert (jede Moduloperation bekommt `deps: [cutId]`, `construction.ts:1461`); `migrate()` lässt `schemaVersion > SCHEMA_VERSION` unverändert durch (verifiziert, **kein** Defekt — `fromFile()` lehnt sauber ab)
- ⑥ **Soll:** Entweder verwenden oder Kommentar/Vertrag korrigieren; `dependsOn`-Vertrag „`press → stitch-saum` erzwingt der Graph" gilt für Module oder wird gestrichen.
- ⑦ **Ist:** Kommentar „Stichlänge für die Garnverbrauchsschätzung" verspricht mehr, als berechnet wird (Basis-String nennt auch nur „Nahtlänge × Faktor"). Reihenfolge entsteht nur über `seq`, nicht über `dependsOn`.
- ⑧ **Wirkung:** Irreführende Wartungs-Doku; Vertragsklausel gilt für Module nicht.
- ⑨ **Fix:** Toten Code entfernen oder Vertrag korrigieren; `dependsOn` entweder einbinden oder aus Doku streichen.
- ⑩ **Regressionstest:** Kein ungenutztes `PRACTICE`-Feld ohne Doku-Hinweis; `dependsOn`-Vertragstest.
- ⑪ **Verifikation:** **Bestätigt** (grep 63× `[]`, 0 Verwendung von `stitchLengthMm`).
- ⑫ **Abhängigkeiten:** M-01 (Op-Graph). **Priorität: P3-Kosmetik.**

### M-49 — Grammatik/Plural in Exporttexten
- ① **Master-ID:** M-49
- ② **Titel:** „1 Module" / „1 Seiten" / „1 Hinweise"
- ③ **Quell-IDs:** P3-8 (KE)
- ④ **Schweregrad/Status:** P3 · CONFIRMED
- ⑤ **Ort:** `op.close-panel` („{module} Module"), PDF-Zuschnitt (`2x - 1 Seiten`), PDF-Deckblatt („1 Hinweise") — Pluralformen fest im String bzw. in App-Formatierung
- ⑥ **Soll:** Pluralisierung für 1/≠1.
- ⑦ **Ist:** Alle drei entstehen, weil Pluralformen fest im String bzw. in App-Formatierung stehen.
- ⑧ **Wirkung:** Kosmetik.
- ⑨ **Fix:** Plural-Helfer für 1/≠1.
- ⑩ **Regressionstest:** n=1 → Singular, n≠1 → Plural (siehe M-33).
- ⑪ **Verifikation:** **Bestätigt** (Sonde).
- ⑫ **Abhängigkeiten:** M-33. **Priorität: P3-Kosmetik.**

### M-50 — „Fläche exakt" ist Bounding-Box, nicht Kontur (T-M-07)
- ① **Master-ID:** M-50
- ② **Titel:** Zwei „exakte" Flächen weichen voneinander ab
- ③ **Quell-IDs:** MC-11 (Material/Cutting)
- ④ **Schweregrad/Status:** P3 · CONFIRMED
- ⑤ **Ort:** `app/src/core/construction.ts` Z. 1234 (`areaMm2 = Σ pc.w × pc.h × pc.count`) vs. `app/src/core/nesting.ts` `contourAreaMm2` (rounded-rect zieht `(4−π)r²` ab)
- ⑥ **Soll:** Doku §4.2 „Stufe 1 FLÄCHE (exakt)"; T-M-07: `Σ Fläche(Teile) = areaMm2 je Material`, exakt.
- ⑦ **Ist:** Probe `schmuck`: Zeile „20,0 dm²" (0,1999 m²) vs. Plan `pieceAreaMm2` 0,19965 m² (Eckenradius 16 mm). Zwei „exakte" Zahlen weichen voneinander ab; kein Test verbindet sie.
- ⑧ **Wirkung:** Klein, aber untergräbt Zusage „Fläche ist die belastbare, prüfbare Zahl"; Ausnutzungs-% (Kontur) und Materialzeile (Bounding Box) nicht vergleichbar.
- ⑨ **Fix:** Eine Quelle wählen (`contourAreaMm2`), T-M-07 als Test; fachlich entscheiden, ob Zuschnitt-Bounding-Box oder reale Stofffläche gemeint ist.
- ⑩ **Regressionstest:** T-M-07: `material.amount*1e6 === plan.pieceAreaMm2` (nach Klarstellung) (T3).
- ⑪ **Verifikation:** **Bestätigt** (Probe H3).
- ⑫ **Abhängigkeiten:** M-46 (Radius), M-54 (Summenzeile). **Priorität: P3-Mittel.**

### M-51 — Nicht-Monotonie: +1 Teil kann Stoffhöhe/Meter SENKEN (T-M-12)
- ① **Master-ID:** M-51
- ② **Titel:** Heuristisches Turnier ohne Monotonie-Garantie
- ③ **Quell-IDs:** MC-13 (Material/Cutting)
- ④ **Schweregrad/Status:** P3 · CONFIRMED
- ⑤ **Ort:** `app/src/core/nesting.ts` `nestPieces` (Turnier-Auswahl); `app/src/_tests/construction.test.ts` P-07 (prüft nur Fläche)
- ⑥ **Soll:** Doku §7 T-M-12 (Monotonie-Eigenschaft bei +1 Modul); Test „mehr Module → nicht weniger Stoff".
- ⑦ **Ist:** Fuzz (300 Läufe, Seed 12345): **Gegenbeispiel** — 4 Teile `[[268×129 ×3],[164×324 ×3],[254×253],[42×342 ×2]]` + Teil `197×311` auf 1100 mm Stoff, `gap 5`: `usedHeightMm 476 → 458` (anderes Turnier-Gewinner-Layout). Beide Layouts gültig, Anzeige sinkt trotz zusätzlichem Material. P-07 prüft nur `metrics.fabricAreaM2` (trivial monoton), nicht `meters`.
- ⑧ **Wirkung:** Nutzer sehen nach Hinzufügen eines Moduls plötzlich weniger Stoff — Vertrauensverlust; dokumentierte Eigenschaft falsch.
- ⑨ **Fix:** Entweder Monotonie garantieren (Mindesthöhe über Teilmenge) oder Doku strecken („heuristisch, nicht monoton"); Property-Test mit Fix-Seeds.
- ⑩ **Regressionstest:** Property: für jedes Projekt P und Teil t: `meters(P+t) ≥ meters(P)` — oder dokumentierter Verzicht + Stabilitätstest (T5).
- ⑪ **Verifikation:** **Bestätigt** (Fuzz 300 Läufe, Seed 12345).
- ⑫ **Abhängigkeiten:** M-05 (T-M-11). **Priorität: P3-Mittel (Entscheidung).**

### M-52 — Garn-Basis „Nahtlänge" ist Zuschnitt-Umfang; M05 ohne Überlappung
- ① **Master-ID:** M-52
- ② **Titel:** Basis-Beschriftung falsch; M05-Bandlänge evtl. zu kurz
- ③ **Quell-IDs:** MC-14 (Material/Cutting)
- ④ **Schweregrad/Status:** P3 · PARTLY CONFIRMED / NOT VERIFIED
- ⑤ **Ort:** `app/src/core/construction.ts` Z. 1358–1368 (`seamLength = Σ 2(w+h)×count` über Zuschnitt-Rechtecke); `app/src/i18n/de.ts` Z. 298 (`'basis.garn'`); `app/src/core/modules.ts` M05 (Z. 685–718)
- ⑥ **Soll:** Basis-Beschriftung nennt tatsächlich zugrunde gelegte Größe; M05-Schlaufenlänge inkl. Verschluss-Überlappung (Doku §3.2 rechnet mit `ueberlappung`).
- ⑦ **Ist:** (1) `seamLength` misst **Umfang der Zuschnitte inkl. Nahtzugabe**, Basis-Text behauptet „Nahtlänge". (2) M05: `bandLaenge = umfang + 2×nz`, `certainty 'exact'`, ohne separaten Überlappungsterm; Doku rechnet explizit mit `ueberlappung` (bzw. Rollform = geschätzt). Ob „umfang" Knopf-Überlappung bereits enthält, aus Code/Doku nicht belegbar. **Master-Bestätigung Split:** `M05.draw` (`modules.ts:739`) und Header-Kommentar zeichnen/erwähnen Knopf, während `pieces`/`extraMaterials`/`operations`/`industrial.ts` knopflose Box-X-Gurt-Schleife bauen.
- ⑧ **Wirkung:** Garn-Schätzung grob (akzeptiert, „estimated"), aber Basis-Beschriftung falsch; M05 evtl. zu kurze Bandlänge beim Knopfverschluss — fachliche Prüfung nötig.
- ⑨ **Fix:** Basis-Text „Umfang der Zuschnitte" o. ä.; M05: Feld `ueberlappung` (wie M07) oder Doku-Definition von „umfang" schärfen; Draw/Header vs. Pieces angleichen.
- ⑩ **Regressionstest:** M05-Test mit Knopfverschluss gegen Referenzmaß aus Testnähung (NOT VERIFIED bis dahin).
- ⑪ **Verifikation:** **Teilweise bestätigt** (Umfang-Proxy + M05-Split), Überlappungs-Frage **NOT VERIFIED** (externe Testnähung nötig).
- ⑫ **Abhängigkeiten:** M-16 (M05-Basis). **Priorität: P3-Mittel (extern validieren).**

### M-53 — V-G-20 vergleicht gegen 900 statt nutzbarer 882 mm
- ① **Master-ID:** M-53
- ② **Titel:** Einlageteile 883–900 mm ohne Finding
- ③ **Quell-IDs:** MC-16 (Material/Cutting)
- ④ **Schweregrad/Status:** P3 · SUSPECTED (latent)
- ⑤ **Ort:** `app/src/core/construction.ts` Z. 1561 (`pc.w > PRACTICE.interfacingWidthMm`)
- ⑥ **Soll:** Oversized-Erkennung für Einlage/Vlies gegen nutzbare Breite des Einlagen-Plans (900 × 0,98 = 882).
- ⑦ **Ist:** Teile 883–900 mm wären im Einlagen-Plan „oversized" (`isolate-row`), ohne Finding. Aktuell nicht erreichbar (max. Einlagenteil ca. 244 mm, Probe).
- ⑧ **Wirkung:** Latent; nur bei künftig breiteren Einlagenteilen.
- ⑨ **Fix:** `matPlan.oversizedPieceIds` analog V-G-12 für `interfacing/batting/vinyl` nutzen.
- ⑩ **Regressionstest:** Einlageteil 885 mm breit ⇒ Finding vorhanden.
- ⑪ **Verifikation:** **Plausibel, latent** (Coderead Z. 1561 vs. `computeFabricBounds(900).usableWidthMm = 882`).
- ⑫ **Abhängigkeiten:** M-02. **Priorität: P3-latent.**

### M-54 — Doku-Zusammenfassung „Gesamtfläche · Verschnitt %" fehlt im UI
- ① **Master-ID:** M-54
- ② **Titel:** `mat.tab.total`/`mat.tab.planHint` ohne Verbraucher
- ③ **Quell-IDs:** MC-17 (Material/Cutting)
- ④ **Schweregrad/Status:** P3 · CONFIRMED
- ⑤ **Ort:** `app/src/i18n/de.ts` Z. 533/539 (`mat.tab.total`, `mat.tab.planHint`) — ohne Verbraucher in `app/src`
- ⑥ **Soll:** Doku §6.1 Schlusszeile „Gesamtfläche Zuschnitt: 0,071 m² · Verschnitt: ca. 18 %".
- ⑦ **Ist:** Zusammenfassungszeile fehlt im Material-Tab; `mat.tab.total` und `mat.tab.planHint` sind tote i18n-Schlüssel. Damit fehlt einzige Stelle, an der realer Verschnittanteil (geometrisch + Reserve) offenbart würde.
- ⑧ **Wirkung:** Gering; untergräbt §6.1 zugesagte Offenlegung des Verschnitts.
- ⑨ **Fix:** Summenzeile in `MaterialsView` ergänzen (nutzt `plan.utilizationPct`/`geometricWastePct` + `wastePct`).
- ⑩ **Regressionstest:** Material-Tab enthält Summenzeile mit Plan-Metriken.
- ⑪ **Verifikation:** **Bestätigt** (grep über `app/src`: keine Verbraucher; `MaterialsView` rendert keine Summenzeile).
- ⑫ **Abhängigkeiten:** M-50 (Fläche), M-26 (Resteverwendung). **Priorität: P3-Mittel.**

### M-55 — `rawMeters` rundet nach oben (Doku: `round2`)
- ① **Master-ID:** M-55
- ② **Titel:** Reserve = Differenz gerundeter Werte
- ③ **Quell-IDs:** MC-18 (Material/Cutting)
- ④ **Schweregrad/Status:** P3 · CONFIRMED
- ⑤ **Ort:** `app/src/core/nesting.ts` Z. 208–211 (`ceilCentimetersToMeters`), Z. 2030 ff.
- ⑥ **Soll:** Doku §4.3: `rawMeters = round2(usedHeightMm/1000)`; `reserveMeters = round2(meters − rawMeters)`.
- ⑦ **Ist:** `rawMeters` = Ceil auf cm (Sicherheitsrichtung OK, aber Doku-Drift); `reserveMeters = round2(meters − rawMeters)` zeigt „+22 %: +0,05 m" als Differenz gerundeter Werte (22 % von 0,22 = 0,048). Reproduktion: `nestPieces` mit `usedHeightMm=220, wastePct=22`: `raw=0.22, meters=0.27, reserve=0.05` (Test Z. 393–398 bestätigt Ist-Werte).
- ⑧ **Wirkung:** Kleine optische Abweichung zwischen ausgewiesener Prozentzahl und Metern; Richtung konservativ.
- ⑨ **Fix:** Doku angleichen (Ceil dokumentieren) oder Rundung an Doku anpassen.
- ⑩ **Regressionstest:** Rundungs-Test `rawMeters/meters/reserveMeters` für exemplarische Höhen (0,005-m-Raster).
- ⑪ **Verifikation:** **Bestätigt** (Code + Test-Ist-Werte).
- ⑫ **Abhängigkeiten:** M-56 (Doku-Drift). **Priorität: P3-Kosmetik.**

### M-56 — Dokumentation vs. Code driftet (Testzahlen, Verschnitt, V-G-11, Lint, L-8)
- ① **Master-ID:** M-56
- ② **Titel:** Doku nennt veraltete Zahlen und „fehlende" Features
- ③ **Quell-IDs:** UX-13 (UX §7) + F-06 (Domain) + MC-12 (Material/Cutting) + GP-19 (GP §3, P3)
- ④ **Schweregrad/Status:** P3 · CONFIRMED
- ⑤ **Ort:** `AGENTS.md`/`PHASE-3.md` (490/25 → tatsächlich **533/27**; `README.md`: 228/8; Playwright „53" vs. CI `expected=54`); `PHASE-3.md` §4 listet „V-G-11 fehlt" — implementiert in `construction.ts` L455–466 und feuernd (Sonde probe3 F4); `docs/engineering/material-calculation.md` §4.4 MVP-Verschnitt 10 % vs. `PRACTICE.fabricWastePct = 22` (§4.3 nennt `v = 22 %`, §4.5 „5 % Reserve empfohlen", §6.1 „10 % Reserve" — Doku widerspricht sich intern); §7 T-M-09 Meter-Rundung 10 mm vs. Implementierung 2-Dezimal-Ceil/Round; L-8 „Visual Cutting Plan fehlt" vs. existierende FabricPlan/SVG/PDF-Pfade; `geometry-engine.md`/`system-architecture.md` Lint-Enforcement für Determinismus/Package-Boundaries vs. aktuelle ESLint-Config ohne Determinismus-Rules (nur TS/React); `geometry-engine.md` §8.1 2D-Kollision als Future vs. aktuelle `construction.ts`/`placement.ts`/INV-15 Free-2D-Overlap-Handling
- ⑥ **Soll:** Autoritative Dokumente auf aktuelle Practice aktualisieren, Begründung für 22 % und Purchase-Rounding dokumentieren, Lint-/Build-Checks hinzufügen oder Enforcement-Claims auf Aspirationen downgraden; Zahlen per Skript erzeugen oder entfernen; Lückenliste gegen `grep ruleId` prüfen.
- ⑦ **Ist:** Implementierung ist weiter als Doku-Aussagen. Code ist konservativere (sichere) Zahl (22 % vs. 10 %/5 % — kein Zu-wenig-Risiko, Überschuss). UI/Print zeigt „+22 % Kaufreserve".
- ⑧ **Wirkung:** Engineers/Users verlassen sich auf veraltete Policy-Zahlen oder nehmen nicht tatsächlich erzwungene Safeguards an. Chiefly Maintenance-/Assurance-Risiko; Code-Verhalten explizit, Tests decken mehrere Outputs ab.
- ⑨ **Fix:** Doku angleichen oder Faktor kalibrieren (Testnähung N1); Doku-Paritäts-Check (analog `i18n-completeness`): `material-calculation.md`-Werte gegen `PRACTICE`.
- ⑩ **Regressionstest:** Doku-Paritäts-Check; Testzahlen konsistent (Skript-generiert).
- ⑪ **Verifikation:** **Bestätigt** (Coderead `practice.ts` Z. 36–41 vs. Doku-Zitate; UI/Print „+22 %"; `grep ruleId` für V-G-11; ESLint-Config gelesen). GP-19 bestätigt: `construction-rules.md` §4.1 nur V-G-01…V-G-13 vs. 23 erzeugte Regeln bis V-G-26; §4.2 nur M01–M05 vs. 81 Regeln über 21 Module; V-G-11 `values: {typ, winkel}` ohne `delta`; `geometry-engine.md` §6.1 uniformer Offset vs. y-Zuschläge 30/40 mm; §5.1 `requires/consumes/instructionKey` vs. `dependsOn/titleKey/phase/index`; `docs/quality/README.md` „255/255" vs. aktuell 532/533.
- ⑫ **Abhängigkeiten:** M-04 (Testzahlen), M-55 (Rundung). **Priorität: P3 (Doku zuletzt, vor Testnähung N1 bereinigen).**


### M-57 — M01 `inhaltTiefe` verbreitert das Netz, nicht das Footprint (P0)
- ① **Master-ID:** M-57
- ② **Titel:** Footprint ≠ Schnittteil — freigegebene, überlappende Zuschnitte
- ③ **Quell-IDs:** GP-01 (GP §3, P0)
- ④ **Schweregrad/Status:** P0 · CONFIRMED (GP-Audit + Master-Probe 2026-11-30)
- ⑤ **Ort:** `app/src/core/modules.ts:141–142` (`width`/`height` = `breite`/`hoehe`), `147–160` (`pieces`, `cutNetW = w + depth`)
- ⑥ **Soll:** Die nutzbare Fachbreite `inhaltTiefe` ist Teil des Moduls — Layout, Kollisionsprüfung, Regeln und Nahtfeld sehen dieselbe Breite wie der Zuschnittplan.
- ⑦ **Ist:** Nur das Schnittteil wächst; `width()` bleibt `breite`. Repro (Panel 400×300, eine Zeile, 2 Instanzen `breite 70, hoehe 70, inhaltTiefe 25`): rects x=10/80 w=70; Netz `fach` 95×70 → a=10..105, b=80..175 → **25 mm Überlappung**; findings `V-G-10`/warn + `V-G-07`/info; **errors = 0, score = 89, canExport ok**. Master-Probe 2026-11-30 repliziert exakt: `[{V-G-10,warn},{V-G-07,info}]`, rects `{x:10,y:10,w:70,h:70}`/`{x:80,...}`, `netW=95`, `score=89`.
- ⑧ **Wirkung:** Zwei Stoffteile belegen dieselbe Fläche; der Zuschnittplan ist nicht fertigbar, wird aber vom Tool freigegeben (PDF/Druck) — Maximalschaden eines Konstruktionswerkzeugs. Domäne: Steckfächer mit Tiefe sind der Normalfall (`help.inhalt-tiefe` bewirbt genau das).
- ⑨ **Fix:** `width()` liefert das Netz — entweder (a) `width = breite + inhaltTiefe` (Layout reserviert die Tiefe) oder (b) `inhaltTiefe` als Falte/Boden modellieren statt als Breite. Zusätzlich Invariante + Regel: `netW > rect.w` ⇒ `error` (Test T-1).
- ⑩ **Regressionstest:** Property über alle 21 Module und Feldextreme: `für jedes p in pieces(): p.netW ≤ occupied.width + 0.5 && p.netH ≤ occupied.height + 0.5`; konkreter Fall „zwei M01 mit inhaltTiefe 25 → `V-G-21` oder neue Regel `V-M01-06`".
- ⑪ **Verifikation:** **CONFIRMED.** GP-Audit numerisch reproduziert (Vitest-Probes, 0 errors, score 89); Master-Probe am 2026-11-30 repliziert (findings, rects, `netW=95`, `score=89`, errors 0).
- ⑫ **Abhängigkeiten:** M-58 (gleiche Fehlerklasse, zweiter P0), M-08 (Schatten-Geometrie), M-22 (Nahtfeld-Defizit). **Priorität: P0 — vor jedem Release.**

### M-58 — M04: Footprint 26 mm, Stoffteil 40 mm; Zeilenkollision unsichtbar (P0)
- ① **Master-ID:** M-58
- ② **Titel:** M04-Bauhöhe dreifach modelliert — 14 mm Zeilenüberlappung ohne Meldung
- ③ **Quell-IDs:** GP-02 (GP §3, P0)
- ④ **Schweregrad/Status:** P0 · CONFIRMED (GP-Audit + Master-Probe 2026-11-30)
- ⑤ **Ort:** `app/src/core/modules.ts:532–535` (`carrierNetH = max(40, bandbreite+28)`), `parametric.ts:223` (`carrierHeightMm = max(26, bw+14)`), Regel `modules.ts:603–613` (`V-M04-04` prüft `em.carrierHeightMm` = 26, nicht 40)
- ⑥ **Soll:** Eine Single-Source-Funktion `carrierGeometry(p)` (Bauhöhe = Netz + 2·NZ), benutzt von `width/height`, `pieces`, `parametric.ts` und `V-M04-04`.
- ⑦ **Ist:** Schnittteil `elastik-traeger` cut 160×60, netto 140×**40** vs. Footprint h=**26**. Zwei M04 in zwei Zeilen (Panel 300×132, Defaults): rects y=10..36 / y=36..62, findings nur `V-G-10`/warn. Master-Probe 2026-11-30 repliziert: rects `{x:10,y:10,w:140,h:26}`/`{x:10,y:36,...}`, `elastik-traeger netH=40`, findings `[{V-G-10,warn}]`. Variante `bandbreite 35`: Footprint 49, Schnittteil 83 (netto 63) → 14 mm Überhang pro Seite.
- ⑧ **Wirkung:** Der Elastikträger ist der einzige Bandhalter des Systems; in zwei Zeilen ist er der Normalfall. Die Überlappung ist physisch: zwei Stofflagen + Gummiband im selben 14-mm-Streifen. `V-M04-04` schlägt nie an, weil sie die falsche Bauhöhe prüft.
- ⑨ **Fix:** `carrierGeometry(p)` als Single Source; `width/height`, `pieces`, `parametric`, `V-M04-04` daraus speisen; Regel auf `cutH > rowRoom` verschärfen.
- ⑩ **Regressionstest:** „zwei M04 in zwei Zeilen → `V-M04-04`": `expect(c.findings.some(f => f.ruleId === 'V-M04-04')).toBe(true)` bei `baseHeight = 2·(26+10)`.
- ⑪ **Verifikation:** **CONFIRMED.** GP-Audit numerisch reproduziert; Master-Probe am 2026-11-30 repliziert exakt (26-mm-Footprints, `netH=40`, findings nur `V-G-10`).
- ⑫ **Abhängigkeiten:** M-57 (gleiche Fehlerklasse), M-08, M-62 (GP-09, Kapazitätsmodelle). **Priorität: P0 — vor jedem Release.**

### M-59 — Faltkante und Netzkasten widersprechen sich (alle 6 Faltteile)
- ① **Master-ID:** M-59
- ② **Titel:** Bruchkante ohne Nähanleitung — Netz beginnt 10/20 mm neben der Falte
- ③ **Quell-IDs:** GP-04 (GP §3, P1)
- ④ **Schweregrad/Status:** P1 · CONFIRMED (GP-Audit, Code-Lektüre)
- ⑤ **Ort:** `modules.ts:158` (M01), `269` (M02), `967` (M07), `1090` (M08), `1243` (M09), `2549` (M20)
- ⑥ **Soll:** An einer Bruchkante liegt die Nählinie **an** der Faltkante (Fertigmaß); ein doppelter Bruch ist im Modell darstellbar (`foldAtMm` / `fold: 'edge' | 'center'`).
- ⑦ **Ist:** Messung Abstand Faltlinie ↔ Netzkante: M07/lasche 10 mm (cut 70×240, net 50×220), M08/knopf-lasche 10 mm, M09/ring-band 10 mm (foldEdge `bottom`), M20/griff-band 10 mm, M02/fach-geteilt 10 mm (netY=20), M01/fach `einschlag` 20 mm (netY=20). Bei M07/M08/M20 ist das Netz doppelt so breit wie das fertige Teil (50 mm bei „fertige Breite = Bandbreite 25", `i18n/de.ts:245`) und überschreitet die Mittelfalte.
- ⑧ **Wirkung:** Domäne: Eine Bruchkante ist eine fertige Kante; die Nählinie muss an ihr liegen. Der Ausdruck zeigt eine Nählinie 10 mm neben der Bruchkante — wer danach näht, verliert die Kante. Im Druck sichtbar falsch (`export.ts:476–487`, `pdf.ts:607–612` zeichnen die Falte exakt auf die Schnittkante).
- ⑨ **Fix:** `foldEdge` semantisch festlegen: Netz beginnt an der Faltkante, zweite Lage gespiegelt → `netX/netY = 0` an der Faltseite, Netzbreite = eine Lage; Mittelfalten als neues Datenfeld `foldAtMm`; Druck: Faltlinie an `foldAt`, Nählinie separat.
- ⑩ **Regressionstest:** `∀ Teile mit foldEdge ≠ none: Abstand(Netzkante, Faltlinie) === 0` und `netW === fertige Breite` (aus `i18n`/`summary`).
- ⑪ **Verifikation:** **CONFIRMED (GP-Audit-Messung, nicht selbst re-gemessen).** Master-Code-Lektüre bestätigt Struktur (netY-Zuschläge, `foldEdge`-Feld ohne Mittelfalten-Modell); Zeilennummern aus GP-Audit unverändert (`modules.ts` unverändert seit `b303bf9`).
- ⑫ **Abhängigkeiten:** M-60, M-61 (y-Zuschläge), M-17 (Druck/PDF). **Priorität: P1 — nächster Sprint.**

### M-60 — M02: der 10-mm-Umschlag liegt geometrisch oben, die Anweisung bügelt unten
- ① **Master-ID:** M-60
- ② **Titel:** Geometrie ↔ Arbeitsanweisung widersprechen sich explizit (M02)
- ③ **Quell-IDs:** GP-05 (GP §3, P1)
- ④ **Schweregrad/Status:** P1 · CONFIRMED (GP-Audit, Code-Lektüre)
- ⑤ **Ort:** `modules.ts:262–266` (Teil: `netY = 10 + nz`), `284` (Operation `op.press-bottom`, `values: { umschlag: 10 }`), `de.ts:491` (`op.press-bottom`: „Unterkante {umschlag} mm nach innen bügeln…")
- ⑥ **Soll:** Der zusätzliche Materialzuschlag (Umschlag) liegt auf derselben Seite wie die bügelnde Operation; das Teil ist unten ausführbar mit NZ = 10 und 10-mm-Umschlag plus Bruchkante.
- ⑦ **Ist:** Defaults `breite 120, hoehe 80`, NZ 10 → cut 140×110, net 120×80, `netX 10`, `netY 20` ⇒ Rand oben 20 mm, unten 10 mm. Die zusätzlichen 10 mm liegen **oben**; unten stehen nur NZ = 10 mm zur Verfügung — dort verlangt die Anweisung 10-mm-Umschlag **plus** Bruchkante.
- ⑧ **Wirkung:** Die gedruckte Anleitung ist an dieser Stelle nicht ausführbar; wer sie befolgt, schneidet die Unterkante zu knapp. Einziger Fall im System mit explizitem Widerspruch Geometrie↔Anweisung — bei einem Bauteil, das in jeder Vorlage vorkommt.
- ⑨ **Fix:** Entweder `netY: mm(nz)` (Umschlag unten) oder Operation auf `op.press-top` mit `umschlag: 10`; danach Test, der `netY`/`foldEdge` gegen die Operations-`titleKey`-Familie prüft (`press-bottom` ⇒ Mehrmaterial unten).
- ⑩ **Regressionstest:** „M02: `cut.h − netY − netH === nz` und die Operation mit `umschlag > 0` liegt auf derselben Seite wie der Mehrzuschlag."
- ⑪ **Verifikation:** **CONFIRMED (GP-Audit, Defaults nachgerechnet).** Master-Code-Lektüre bestätigt `netY = 10 + nz` in `modules.ts` und den Operationstext in `de.ts`; nicht separat re-erprobt.
- ⑫ **Abhängigkeiten:** M-59, M-61. **Priorität: P1 — nächster Sprint.**

### M-61 — `Schnitt = Netz + 2·NZ` auf der y-Achse verletzt; magische Zuschläge
- ① **Master-ID:** M-61
- ② **Titel:** Y-Zuschläge 10/20/40 mm ohne Datenfeld, Doku oder Test
- ③ **Quell-IDs:** GP-06 (GP §3, P1)
- ④ **Schweregrad/Status:** P1 · CONFIRMED (GP-Audit, Code-Lektüre)
- ⑤ **Ort:** `modules.ts:150–156` (M01 `+ saumbreite`), `262–266` (M02 `+10`), `1717–1722` (M12 `+20` Beleg), `2310–2314` (M18 `+10` je Stufe) · Dokumentationsanspruch `docs/engineering/geometry-engine.md` §6.1 — „`offsetRect(r, d) = {x−d, y−d, w+2d, h+2d}`", uniform
- ⑥ **Soll:** Der Gesamt-Zuschlag eines Teils ist ausdeklariert (`extraEdge: { side, mm, reasonKey }`) und stammt aus echten Parametern (`saumbreite`, `belegHoehe`, `umschlag`); Doku §6.1 beschreibt die y-Ausnahme korrekt.
- ⑦ **Ist:** Messung `cutH − netH` bei NZ = 10: M01 30 (`+saumbreite` 10), M02 30 (`+10`), M12 40 (`+20` Beleg), M18 30 (`+10`), alle übrigen 20. Δx ist überall 20. Der y-Zuschlag ist eine magische Zahl ohne Datenfeld, ohne Doku, ohne Test — und wächst bei NZ 4/10/20 nicht mit (konstante 10/20 mm).
- ⑧ **Wirkung:** Ursache für M-22 (Nahtfeld zu klein, GP-03) und M-60 (falsche Seite, GP-05). Wer NZ ändert (4…20 erlaubt), bekommt feste 10/20 mm, die nicht skalieren.
- ⑨ **Fix:** Feld `extraEdge: { side, mm, reasonKey }` in `PieceSpec`, gefüllt aus echten Parametern; §6.1 nachziehen; `seamRect` daraus ableiten (schließt GP-03 strukturell).
- ⑩ **Regressionstest:** Property: `cutW − netW ∈ {2·nz} ∪ {deklarierte extraEdge}`; „bei NZ 4/10/20 wächst der Überstand linear mit NZ".
- ⑪ **Verifikation:** **CONFIRMED (GP-Audit-Messung).** Master-Spot-Checks in `modules.ts` bestätigen die y-Zuschläge bei M01/M02; nicht alle vier Stellen separat re-gemessen.
- ⑫ **Abhängigkeiten:** M-22 (Nahtfeld), M-59, M-60. **Priorität: P1 — nächster Sprint (schließt die Fehlerklasse strukturell).**

### M-62 — Zwei Kapazitätsmodelle: `V-M04-01`-Fehler bei `capacity.fits = true`
- ① **Master-ID:** M-62
- ② **Titel:** Kapazitätsanzeige und Regelwerk antworten verschieden (M04)
- ③ **Quell-IDs:** GP-09 (GP §3, P1)
- ④ **Schweregrad/Status:** P1 · CONFIRMED (GP-Audit)
- ⑤ **Ort:** `modules.ts:571–578` (Regel `V-M04-01`, `needed = loops·(gb+8) − 8`), `parametric.ts:229` (`requiredWidthMm = loops·gw + (loops−1)·minElasticBarTackMm + 2·channelEdgeSeamMm`), `parametric.ts:588–616` (`fits`)
- ⑥ **Soll:** Ein Kapazitätsmodell (`elasticMetrics`) für Regel und Anzeige; `fits` zusätzlich an `requiredWidthMm ≤ usableWidthMm` gebunden; `resolveParametricChange` liefert beim Regler-Ziehen die erwartete Korrektur.
- ⑦ **Ist:** `loops 6` → Regel 112, Kapazität 102, fits `true`. **`loops 7` → Regel 132, Kapazität 118, `usableWidth 130`, fits `true` — trotzdem `V-M04-01`/**error**. `loops 8` → Regel 152, Kapazität 134, fits `true` — error.** Zusätzlich: `fits` prüft nur `loops ≤ maxLoops && stretch`; bei `loops = 8` ist `requiredWidthMm (134) > usableWidthMm (130)` und `fits` bleibt true. `resolveParametricChange('M04', loops: 8)` liefert `adjustments: []`.
- ⑧ **Wirkung:** Der Nutzer sieht an derselben Stelle „passt" (PDF `Kap. 8/8`, Kapazitätsanzeige) und „passt nicht" (Fehlerliste). Fachlich: „bekomme ich 8 Schlaufen in 140 mm?" — zwei Antworten sind eine zu viel.
- ⑨ **Fix:** `elasticMetrics` als einzige Quelle für beide Konsumenten; `fits` an `requiredWidth ≤ usableWidth` binden; `resolveParametricChange` für M04 um Loops-/Breiten-Anpassung ergänzen.
- ⑩ **Regressionstest:** „für alle `loops` 1…20: `fits === !findings.some(f => f.ruleId === 'V-M04-01')` und `fits ⇒ requiredWidth ≤ usableWidth`".
- ⑪ **Verifikation:** **CONFIRMED (GP-Audit, Schleifen-Tabelle nachgerechnet).** Master nicht re-erprobt; Konsistenz mit M-08 (divergente zweite Modellierung) gegeben.
- ⑫ **Abhängigkeiten:** M-08 (Parametrik-Duplikat), M-58 (P0). **Priorität: P1 — nächster Sprint.**

### M-63 — Fixes werden nie nachvalidiert
- ① **Master-ID:** M-63
- ② **Titel:** 1-Klick-Fix ohne Wirkungsgarantie
- ③ **Quell-IDs:** GP-10 (GP §3, P1)
- ④ **Schweregrad/Status:** P1 · CONFIRMED (GP-Audit)
- ⑤ **Ort:** `fixes.ts:117–134` (`applyFix` klemmt auf Feldgrenzen, Z. 127), `store.ts:93–107` (`applyFixStep`), `store.ts:926–1000` (`applyFindingFix`/`applyAllFixes`)
- ⑥ **Soll:** Ein angewendeter Fix wird revalidiert (`construct()` nach dem Anwenden); das Finding muss verschwinden, sonst nächster Kandidat oder Verwerfen mit Toast.
- ⑦ **Ist:** `V-M02-01` (`breite 120, sections 12`): `teil = 10 < min 15` → Fix `sections = 11` → danach `teil = 11 < 15` → **Fehler bleibt bestehen**. `V-M05-01`: in 7 Kontexten erzeugt der gebotene Fix Breiten 232/160/82 mm gegen 130/70 mm freien Platz — Finding bleibt. `applyFix` klemmt zusätzlich auf Feldgrenzen, was den Fix verschlechtert.
- ⑧ **Wirkung:** Ein „1-Klick-Fix" ist die stärkste Vertrauensgeste der Software. Wenn er den Fehler nicht behebt, ist die Fehlerliste danach nur noch Rauschen — der Nutzer klickt und es bleibt rot.
- ⑨ **Fix:** In `applyFixStep` nach dem Anwenden `construct()` rechnen und vergleichen: Finding weg ⇒ übernehmen, sonst nächsten Kandidaten / Fix verwerfen mit Toast. Kosten: ein `construct()` (≈13 ms) pro Klick — akzeptabel.
- ⑩ **Regressionstest:** Property über alle erzeugbaren Findings: `applyFix(p, f.fix)` ⇒ `!construct(p').findings.some(x => x.ruleId === f.ruleId)`.
- ⑪ **Verifikation:** **CONFIRMED (GP-Audit, zwei Fälle nachgerechnet).** Master-Code-Lektüre bestätigt `fixes.ts:127`-Klemmung und Hash-nur-Vergleich in `store.ts`; nicht re-erprobt.
- ⑫ **Abhängigkeiten:** M-07 (Fix+Undo), M-11 (widenBase), M-44 (Toast). **Priorität: P1 — nächster Sprint.**

### M-64 — M21: achsenblinde Regeln → falscher Fehler blockiert Export
- ① **Master-ID:** M-64
- ② **Titel:** V-M21-Regeln ignorieren Rotation und vergleichen gegen Panelbreite statt freien Kanal
- ③ **Quell-IDs:** GP-11 (GP §3, P1)
- ④ **Schweregrad/Status:** P1 · CONFIRMED (GP-Audit)
- ⑤ **Ort:** `modules.ts:2748–2775` (`V-M21-01`..`V-M21-04`, `maxW = floor(ctx.panelWidthMm − 2·spiel)`, `setParam('breite', maxW)`)
- ⑥ **Soll:** Die Regel erhält den gedrehten Kontext (`checkContext` liefert bereits `channelFreeMm`/`rowHeightMm`) und vergleicht die **im Layout wirksame** Ausdehnung; Bezugsgröße `channelFreeMm`, nicht `panelWidthMm`.
- ⑦ **Ist:** **Fall A (falsch-positiv, Export blockiert):** Panel 240×320, `breite 260, hoehe 100, rotation 90` → Footprint 100×260 bei (10,10), liegt vollständig in 220×300 — Finding `V-M21-03`/error `{breite: 260, max: 224}`, Fix `setParam('breite', 224)` verkürzt die **falsche Achse** (bei 90° steuert die Breite die Höhe). **Fall B (falsch-negativ):** Panel 240, frei 220, Rotation 0, `breite 222` → `V-M21-03` schweigt (222 ≤ 224), `V-G-01` meldet Überlauf.
- ⑧ **Wirkung:** Falsch-positive Fehler blockieren den Export (`canExport`), falsch-negative verstecken Überlauf. M21 ist der gebotene Fix für `V-G-25` und damit im Standardfluss — der Fehler trifft den Normalnutzer.
- ⑨ **Fix:** Regel mit gedrehtem Kontext versorgen; Ausdehnung rotationsrichtig vergleichen; Bezug `channelFreeMm`.
- ⑩ **Regressionstest:** „M21 bei 0° und 90° mit identischem Footprint ergibt identische Findings" + „`breite = frei + 1` ⇒ `V-M21-01`/`V-G-01`, nicht `V-M21-03`".
- ⑪ **Verifikation:** **CONFIRMED (GP-Audit, Fall A/B nachgerechnet).** Master nicht re-erprobt.
- ⑫ **Abhängigkeiten:** M-08 (Rotation in Parametrik), M-66 (V-G-25-Kontext). **Priorität: P1 — nächster Sprint.**

### M-65 — `steg` ist ein toter Parameter; `sections = 1` erzeugt 0 Trennstreifen ohne Meldung
- ① **Master-ID:** M-65
- ② **Titel:** Regler ohne Wirkung (GP-12)
- ③ **Quell-IDs:** GP-12 (GP §3, P2)
- ④ **Schweregrad/Status:** P2 · CONFIRMED (GP-Audit)
- ⑤ **Ort:** `modules.ts:256–287` (`pieces`), `288–300` (`validate`)
- ⑥ **Soll:** `steg` ist entweder in die Teilebreite eingerechnet (Teilung = `w/sections − steg`) oder entfernt; `sections < 2` ist ein Fehler (Feldgrenze `min = 2`).
- ⑦ **Ist:** `validate` rechnet mit `steg` (`teil = (w − (sections−1)·steg)/sections`), `pieces` ignoriert ihn vollständig: `steg 0` → `fach-geteilt 140×110`, `fach-teilung 140×40 ×2`; `steg 20` → **identische Teile**. Bei `sections = 3` fehlen **2 × 20 = 40 mm** Trennstreifenbreite im Zuschnitt. `sections = 1` (per Import, siehe M-27): `fach-teilung` mit `count 0` → Stoff 0,1834 m², Meldungen nur `V-G-10`/warn; das Modell behauptet „geteiltes Fach" mit Operation `op.stitch-teilung {sections: 1}`.
- ⑧ **Wirkung:** Ein Regler, der nichts tut, ist schlimmer als kein Regler — er suggeriert eine konstruktive Änderung. Ein leeres Trennstreifen-Set wird stillschweigend gedruckt.
- ⑨ **Fix:** `steg` in die Teilebreite einrechnen oder Feld entfernen; `sections < 2` als `error`.
- ⑩ **Regressionstest:** „`steg 0` vs. `steg 20` erzeugt unterschiedliche Schnittteile oder das Feld existiert nicht"; „`sections = 1` ⇒ Fehler".
- ⑪ **Verifikation:** **CONFIRMED (GP-Audit).** Master nicht re-erprobt.
- ⑫ **Abhängigkeiten:** M-27 (Import-Grenzen), M-12 (parts count). **Priorität: P2.**

### M-66 — Ein beliebiges M21/M13 schaltet die Kollisionswarnung V-G-25 global ab
- ① **Master-ID:** M-66
- ② **Titel:** V-G-25 abschaltbar ohne Zusammenhang (GP-13)
- ③ **Quell-IDs:** GP-13 (GP §3, P2)
- ④ **Schweregrad/Status:** P2 · CONFIRMED (GP-Audit)
- ⑤ **Ort:** `app/src/core/construction.ts:774–800`
- ⑥ **Soll:** Die Spiegelungsprüfung entfällt nur, wenn ein M21/M13 die Kollisionsfläche **tatsächlich überdeckt** (Rechteck-Schnitt gegen `worst.a`/`worst.b`).
- ⑦ **Ist:** `hasProtectiveLayer = p.modules.some((m) => m.typeId === 'M21' || m.typeId === 'M13')` — **irgendein** Vorkommen schaltet die gesamte Prüfung ab. Repro: `M03 links + M03 rechts` (Panel 300×400) → `V-G-25`/warn `{a: M03, b: M03, mm: 40}`; M21 in eine **andere Zeile** (Zeile 9) legen → Warnung verschwindet, obwohl das Trennblatt die Kollisionszone nicht berührt — und der von der Regel selbst vorgeschlagene Fix (`addModule M21`) tut genau das.
- ⑧ **Wirkung:** V-G-25 ist die einzige Prüfung „Druckknopf trifft Druckknopf beim Zuklappen" (Kratzrisiko, `docs/quality/ringband-audit.md`). Mit einem Fremdmodul an beliebiger Stelle abschaltbar.
- ⑨ **Fix:** „M21/M13 **überdeckt** die Kollisionsfläche" statt „existiert irgendwo"; Rechteck-Schnitt gegen die überlappenden Module.
- ⑩ **Regressionstest:** „M03/M03 + M21 in fremder Zeile ⇒ `V-G-25` bleibt".
- ⑪ **Verifikation:** **CONFIRMED (GP-Audit).** Master: `construction.ts:774–800` in früherer Sitzung gelesen und quittiert; nicht re-erprobt.
- ⑫ **Abhängigkeiten:** M-64 (M21-Kontext), M-36. **Priorität: P2.**

### M-67 — Vier Modulregeln können nie auslösen; 50/81 Regeln ohne Testbezug
- ① **Master-ID:** M-67
- ② **Titel:** Tote Regeln täuschen Abdeckung vor (GP-14)
- ③ **Quell-IDs:** GP-14 (GP §3, P2)
- ④ **Schweregrad/Status:** P2 · CONFIRMED (GP-Audit)
- ⑤ **Ort:** `modules.ts:438` (`V-M03-01`), `1001` (`V-M07-01`), `2209` (`V-M17-01`), `2361` (`V-M18-03`); Tests: `src/_tests/`
- ⑥ **Soll:** Jede Regel-ID ist durch mindestens eine Fixture auslösbar; `LIMITS`/`PRACTICE`-Konstanten sind gegen Feldgrenzen konsistent (Schwellen-Erreichbarkeits-Test).
- ⑦ **Ist:** `V-M03-01`: `breite < 80` vs. `breite.min = 90`; `V-M17-01`: `breite < 80` vs. `min = 90`; `V-M07-01`: `ueberlappung < 20` vs. `min = 20` (`<` statt `≤`); `V-M18-03`: `stufenVersatz < 15` vs. `min = 15` — alle vier unerreichbar (erschöpfende Extremwert- und 4.000er-Zufallsfahndung: keine trat je auf). **50/81 `V-M…`-IDs werden in keinem Test erwähnt; von den globalen Regeln fehlen `V-G-07`, `V-G-17`, `V-G-18`, `V-G-19`, `V-G-20` komplett.**
- ⑧ **Wirkung:** Toter Code in der Fehlerliste täuscht Abdeckung vor („wir prüfen Reißverschluss-Mindestbreite") und wird bei Grenzänderungen still falsch.
- ⑨ **Fix:** Schwellen-Erreichbarkeits-Test generieren (`∀ Regel-Schwelle: erreichbar`); unerreichbare Regeln entfernen oder Grenzen anpassen; Testabdeckung je Regel-ID als Tabelle erzwingen (T-12, T-15).
- ⑩ **Regressionstest:** Generierter Fixture-Test: je Regel-ID ein minimaler Verstoß ⇒ Finding vorhanden.
- ⑪ **Verifikation:** **CONFIRMED (GP-Audit, erschöpfende Fahndung).** Master nicht re-erprobt.
- ⑫ **Abhängigkeiten:** M-36 (V-G-04, gleiche Klasse global), M-37. **Priorität: P2.**

### M-68 — `projectHash` ignoriert `locked`, das V-G-21-Fixziel hängt aber daran
- ① **Master-ID:** M-68
- ② **Titel:** Hash als Änderungsidentität unvollständig (GP-15)
- ③ **Quell-IDs:** GP-15 (GP §3, P2)
- ④ **Schweregrad/Status:** P2 · CONFIRMED (GP-Audit)
- ⑤ **Ort:** `construction.ts:1671–1691` (`hashInput`), `construction.ts:646` (Mover-Wahl), `store.ts:940` (Hash-Vergleich)
- ⑥ **Soll:** `hashInput` enthält alle Felder, die ein Fix-Ziel beeinflussen (`locked`, `xMm/yMm`), oder die Fix-Invalidierung läuft über `findingKey` + Projekt-Identität statt über den Hash.
- ⑦ **Ist:** `const mover = b.locked && !a.locked ? a : b` — das Fixziel hängt an `locked`; `.map(({ m, row }) => ({ typeId, row, params, rotation, side, ... }))` — **`locked` fehlt**. Tausch von `locked` zwischen zwei überlappenden Modulen ändert den `projectHash` **nicht** (`4fd3388d` in beiden Fällen), aber das Fixziel wechselt (`moveModuleFree:a` ↔ `moveModuleFree:b`).
- ⑧ **Wirkung:** Der Store hält einen Fix für „bereits angewendet", wenn sich nur die Sperre ändert (Vergleich per Hash); hash-basierte Zwischenspeicher liefern veraltete Fixes, die das falsche — u. U. ein gesperrtes — Modul verschieben; der Fix wird mit `place.lockedBlocked` abgelehnt, ohne dass der Nutzer den Grund versteht.
- ⑨ **Fix:** `locked` in `hashInput` aufnehmen (oder Fix-Invalidierung entkoppeln).
- ⑩ **Regressionstest:** „Hash ändert sich, wenn `locked` wechselt" + „Fix nach Lock-Wechsel zielt auf dasselbe Modul".
- ⑪ **Verifikation:** **CONFIRMED (GP-Audit, reproduziert).** Master: Hash-Bereiche in `construction.ts` gelesen; nicht re-erprobt.
- ⑫ **Abhängigkeiten:** M-07 (Fix+Undo), M-63 (Revalidierung). **Priorität: P2.**

### M-69 — M07-Größenhandgriff sättigt bei 90 mm Höhe (SUSPECTED)
- ① **Master-ID:** M-69
- ② **Titel:** Unsichtbare Sättigung des Höhengriffs (M07)
- ③ **Quell-IDs:** GP-21 (GP §3, P3 SUSPECTED)
- ④ **Schweregrad/Status:** P3 · SUSPECTED
- ⑤ **Ort:** `modules.ts:956` (`height = mm(Math.min(90, num(p,'laenge',220) / 2))`), `modules.ts:947` (`heightScale: 2`)
- ⑥ **Soll:** Der Höhengriff wächst monoton mit seinem Parameter, oder die Sättigung ist dokumentiert und fachlich begründet.
- ⑦ **Ist:** Ziehen am Höhengriff erhöht `laenge` um 2·Δ; die Höhe steigt aber nur bis `laenge = 180` (Höhe 90) und bleibt danach stehen, während `laenge` bis 500 weiterläuft. Das Feld ändert sich, das Modul wächst nicht mehr.
- ⑧ **Wirkung:** Nutzer sieht ein Feld, das sich ändert, und ein Modul, das stehenbleibt — verwirrend; ggf. gewollt (Lasche wird gefaltet), aber undokumentiert.
- ⑨ **Fix:** Sättigung dokumentieren (Feld-Hilfetext) oder `min(90, laenge/2)` an `heightScale` koppeln; ggf. Höchstwert als Feldgrenze sichtbar machen.
- ⑩ **Regressionstest:** Property „Höhengriff erhöht die Höhe monoton bis zum fachlichen Limit".
- ⑪ **Verifikation:** **SUSPECTED (GP-Audit)** — Sättigung gewollt sein kann (Lasche gefaltet); fachlich zu klären; nicht als CONFIRMED umdeuten.
- ⑫ **Abhängigkeiten:** M-14 (M07 Edge). **Priorität: P3.**

### M-70 — M18: „gemeinsame Bodennaht" bei drei getrennten Schnittteilen (SUSPECTED)
- ① **Master-ID:** M-70
- ② **Titel:** Anweisung und Geometrie nicht in ein Modell gießbar (M18)
- ③ **Quell-IDs:** GP-22 (GP §4, P2 SUSPECTED)
- ④ **Schweregrad/Status:** P2 · SUSPECTED
- ⑤ **Ort:** `i18n/de.ts:1413` („Alle Stufen teilen sich eine gemeinsame Bodennaht"); Geometrie: `stufenfach-1/2/3` 98/122/146 mm, alle `netY = 20`
- ⑥ **Soll:** Entweder eine Teilung des Bodenteils mit Staffelmarkierungen (ein Teil) oder eine korrigierte Anweisung.
- ⑦ **Ist:** Es gibt kein Feld, das eine Überlappung/Staffelung der drei Teile beschreibt; die Naht kann nicht „gemeinsam" sein, wenn die Teile getrennt zugeschnitten werden.
- ⑧ **Wirkung:** Wer die Anweisung befolgt, näht drei getrennte Teile und wundert sich über die „gemeinsame" Naht.
- ⑨ **Fix:** Mit Nähpraxis klären; ggf. Datenmodell um Teilungslinie erweitern oder `de.ts` korrigieren.
- ⑩ **Regressionstest:** Nach Entscheidung: Test, dass Teile/Anweisung konsistent sind.
- ⑪ **Verifikation:** **SUSPECTED** — aus Code abgeleitet, fachliche Entscheidung nötig; nicht am Code belegbar.
- ⑫ **Abhängigkeiten:** M-60 (Geometrie↔Anleitung-Klasse). **Priorität: P2 (fachlich klären).**

### M-71 — Punktzahl teilweise durch Hausnorm statt durch Konstruktionsqualität (SUSPECTED)
- ① **Master-ID:** M-71
- ② **Titel:** Bewertung belohnt NZ ≤ 15 und schmale Stoffbahnen (GP-24)
- ③ **Quell-IDs:** GP-24 (GP §4, P2 SUSPECTED)
- ④ **Schweregrad/Status:** P2 · SUSPECTED
- ⑤ **Ort:** `evaluation.ts` (`V-G-24`-Abzug), `practice.ts` (`PRACTICE`-Konstanten)
- ⑥ **Soll:** Die Bewertung misst Konstruktionsqualität; Hausnormen (NZ-Wahl, Stoffbahnbreite) fließen nicht als Abzug ein — oder der Abzug ist fachlich begründet.
- ⑦ **Ist:** Identisches Projekt, nur NZ 4 / 10 / 20 → Score **89 B / 89 B / 88 C** (`V-G-24` greift bei NZ 20). Bei Stoffbreite 900 → 1500 mm bleibt `usedH` konstant, die Auslastung fällt von 88,5 % auf 53,1 %.
- ⑧ **Wirkung:** Die Punktzahl sinkt bei zulässiger NZ-Erhöhung (4…20 erlaubt) — ein Nutzerverhalten, das die Doku nicht als Fehler ausweist, wird mit C bestraft.
- ⑨ **Fix:** `V-G-24` fachlich prüfen (Nahtfelder außerhalb des Panels vs. Folge von M-22/GP-03); ggf. Bewertung nur auf panelseitige Überschreitung anwenden.
- ⑩ **Regressionstest:** „NZ 4/10/20 auf identischem Projekt → gleiche Note oder dokumentierte Abzugsbegründung".
- ⑪ **Verifikation:** **SUSPECTED (GP-Audit-Messung)** — kann Folge von GP-03 sein; fachlich zu klären.
- ⑫ **Abhängigkeiten:** M-22 (GP-03), M-53 (V-G-20). **Priorität: P2 (prüfen).**

### M-72 — `V-G-26` (Eingriffsfreiraum) prüft nur `accessClearanceTopMm > 0` (SUSPECTED)
- ① **Master-ID:** M-72
- ② **Titel:** Eingriffsfreiraum nicht maßhaltig (GP-25)
- ③ **Quell-IDs:** GP-25 (GP §4, P3 SUSPECTED)
- ④ **Schweregrad/Status:** P3 · SUSPECTED
- ⑤ **Ort:** `construction.ts:803–833`
- ⑥ **Soll:** Der Eingriffsfreiraum hängt an den tatsächlichen Parameterwerten (`gegenstandDicke`, `inhaltTiefe`), nicht nur an der Modul-Existenz.
- ⑦ **Ist:** Module mit `accessClearanceTopMm = 0` werden übersprungen. Für M04 ist der Wert 12, für M21 16 — aber die tatsächliche Griffhöhe hängt an Parametern, die nicht einfließen. Konservativ, aber nicht maßhaltig.
- ⑧ **Wirkung:** Kein falscher Fehler, aber potenziell übersehene echte Eingriffskonflikte (z. B. tiefe M04-Schlaufen).
- ⑨ **Fix:** Griffhöhe aus Parameterwerten ableiten; sonst Doku-Vermerk „konservativ".
- ⑩ **Regressionstest:** Property „V-G-26 deckt parametrische Griffhöhe ab" nach Klärung.
- ⑪ **Verifikation:** **SUSPECTED** — ohne Domänenprüfung nicht als Fehler belegbar; konservativ.
- ⑫ **Abhängigkeiten:** M-64. **Priorität: P3.**

---

## 6. Widersprüche, Korrekturen und Teil-Widerlegungen (Master-Verifikation)

| # | Widerspruch | Master-Entscheid | Begründung / Probe |
|---|---|---|---|
| W-1 | **UX-10 vs. Code** (`z.enum()`-Fix) | **DISPUTED** — Fix nicht so umsetzen | `fromFile` mit `M99` liefert bereits `"Unbekannter Modultyp M99."` (`project.ts:123`, `project.test.ts:116`). `z.enum()` würde Test mit englischer Zod-Meldung brechen. Nur `X` (1 Zeichen) trifft `min(2)`. Korrigierter Fix: nur Min-Length-Fall behandeln. |
| W-2 | **UX-16 (strippen) vs. P2-7 (transliterieren)** | **P2-7 gewinnt** | UX-16-Stripping bricht `pdf.test.ts:96` (`'mein Etui ?? ?'`); P2-7-Transliteration (`⌀→Ø`, `≥→>=`, `≤→<=`, `↔→<->`) fixt `de.ts` und erhält Test. Siehe M-17. |
| W-3 | **UX-15 Merge-Vorschlag** (zwei Gummiband-Zeilen zusammenführen) | **Teilweise DISPUTED** — nicht mergen | `M04` 12-mm-Flachgummi vs. `M14` Kordel sind physikalisch verschieden. Echter Bug nur M14-Basis-Widerspruch. Siehe M-26. |
| W-4 | **P1-1 Sortierung** (theoretisch vs. live) | **Live bestätigt** | `schmuck`/`makeup` Op-Indizes + `('zz').padStart(6,'0') === '0000zz' < 'm_...'` verifiziert. Siehe M-01. |
| W-5 | **MC-14 M05** (Knopf vs. knopflos) | **Split bestätigt** | `M05.draw` (`modules.ts:739`) + Header-Kommentar mit Knopf vs. `pieces`/`extraMaterials`/`operations`/`industrial.ts` knopflos. Siehe M-52. |
| W-6 | **MC-01 Zahlen** (Audit `0,33 < 0,418` vs. Master `0,27 < 0,341`) | **Beide bestätigt (gleiche Klasse)** | Unterschiedliche Projektmaße, gleiche T-M-11-Verletzung. Master-Probe mit anderem Panel bestätigt Klasse. Siehe M-02. |
| W-7 | **V-G-11 „fehlt"** (`PHASE-3.md` §4) | **Doku falsch, Code richtig** | Implementiert in `construction.ts:455–465`, feuernd (Sonde probe3 F4). Siehe M-56. |
| W-8 | **P-06 „besteht"** (Suite grün) vs. MC-02 | **Test falsch-positiv** | Test besteht nur zufällig (m² > m numerisch bei kleinen Projekten). Siehe M-05. |
| W-9 | **GP-20 „kein Defekt"** vs. UX-20/M-45 (43,7 ms/Frame bei 24 Modulen) | **Beide bestätigt — kein Widerspruch** | Unterschiedliche Messungen (Node construct/evaluateResize vs. UX-Probe). Konsens: kein Korrektheitsproblem, Frame-Budget auf Tablets knapp (Faktor 3–4). M-45 bleibt P3; rAF-Drosselung empfohlen. Siehe M-45. |
| W-10 | **GP-01/GP-02 (P0)** vs. Audit-1-Urteil „Engine belastbar" | **Engine-Kern nicht vertrauenswürdig** | Footprint ≠ Schnittteil ist systematisch (15/21 Module mit Leerparametern, 2 Module trotz Defaults, per Master-Probe 2026-11-30 repliziert). Siehe M-57, M-58. |
| W-11 | **GP-16 „roter Test"** vs. M-04 (UX-03/F-04/MC-06) | **Gleiche rote Stelle, Doppelzählung vermieden** | `nesting.test.ts:473` (`expected 282 to be 286`) — identischer Befund, in M-04 zusammengeführt. Keine zweite Master-ID. Siehe M-04. |
| W-12 | **GP-08 „parametrisch divergiert"** vs. KE „Engine gut" (KE §4.1/§4.4) | **Beides richtig, verschiedene Schichten** | KE bestätigt Geometrie-Transformationen/Nesting/PDF-Maße (1 mm = 72/25,4 pt); GP zeigt die zweite Modellierung (`parametric.ts`) divergiert. Der Zuschnitt ist maßhaltig, der Ausdruck und die Kapazitätsanzeige nicht. Siehe M-08. |
| W-13 | **GP-23 (SUSPECTED) Zeilenpackung** vs. M-22 (GP-03) | **Gleiche Klasse, als SUSPECTED geführt** | Zeilenmodule werden nie auf Nahtfeld-Überlappung geprüft (nachgewiesen: 20 × 100 mm). Entweder „NZ-Überlappung in der Zeile ist zulässig" dokumentieren oder Zeilen mitprüfen — Entscheidung offen; in M-22 zusammengeführt. Siehe M-22. |
| W-14 | **GP-24 vs. Auslastung/Score** | **SUSPECTED — mögliche Folge von GP-03** | `V-G-24` bei NZ 20 → Note C; kann Folge des Nahtfeld-Defizits sein (GP-22-Gutfeld) oder eigenständige Hausnorm-Bewertung. Fachlich zu klären. Siehe M-71. |

**Master-Verifikation Audit 5 (2026-11-30, Master-Probe):** GP-01 repliziert (rects 70 mm, `netW 95`, findings `[V-G-10/warn, V-G-07/info]`, errors 0, score 89); GP-02 repliziert (rects h 26 mm, `elastik-traeger netH 40`, findings `[V-G-10/warn]`). Übrige GP-Befunde (GP-03..GP-25) sind aus dem GP-Audit übernommen (dessen 70+ Vitest-Sonden, nicht im Repo); Zeilennummern gegen `b303bf9` stabil.

**Weitere Master-Verifikationen (bestätigt, keine Widersprüche):** Golden-Hashes unverändert; `tsc`/`eslint` 0; `vitest` 532/533; Finish-Phasen-Ordnung; `blankProject + M06` (3 Fehler); F-05-Defaults/Formel-Diffs über alle 21 Module; P2-9-Rotations-Mismatch; P2-6-Allowance-Formeln; `mat.tab.total`/`planHint` ohne Verbraucher; `noteKey` 0 Konsumenten; `V-G-04` nur in `evaluation.ts:251`; `stitchLengthMm` 0 Verwendung; `dependsOn` 63× `[]`.

---

## 7. Fehlende Tests (T1–T12, T-1..T-15) und KE §5.2/§5.3- und GP §5/§6-Notizen

### 7.1 Audit-4-Testlücken T1–T12 (Material/Cutting §5)

**Existierende Substanz (positiv):** Geometrie-Property-Fuzz über `verifyNestingInvariants` (100 Runs), Rotation/Fadenlauf/Spiegelung, Konturdistanzen (Rechteck/Radius/Polygon), Grenzfälle Nutzbreite, Determinismus, Single-Source-of-Truth (Vorschau↔Druck↔SVG↔PDF), M04-154-mm-Beispiel, dm²-Kohärenz, Oversized-Überlappungsfreiheit (Issue #15), 60-Modul-Stresstest. **Lücken liegen nicht in Geometrie, sondern im Verbrauchs- und Ehrlichkeitsvertrag.**

| # | Fehlender Test | Deckt ab (Master) |
|---|---|---|
| T1 | **T-M-11 echt:** `fabricPlan.meters ≥ areaM²/fabricWidth_m` über alle Materialien **und** Oversized-Fall (heute P-06 mit Einheitenfehler) | M-02, M-05 |
| T2 | **T-M-04:** `fabricWidthMm` 1400→900: `amount` (Fläche) konstant, `meters` ≥ vorher | M-02 |
| T3 | **T-M-07:** `Σ contourAreaMm2(Teile) = plan.pieceAreaMm2 = material.amount` (nach Klarstellung) | M-50 |
| T4 | **T-M-08:** `sources.length ≥ 1` für jede Zeile (heute abgeschwächt) | M-24 |
| T5 | **T-M-12/Monotonie:** `+1 Teil ⇒ meters nie kleiner` (oder dokumentierter Verzicht + Stabilitätstest) | M-51 |
| T6 | **T-M-13:** certainty-Min-Regel im `extraMaterials`-Pfad | M-23 |
| T7 | **Basis-Nachrechenbarkeit:** pro `basisKey` `recompute(basisValues) === amount` | M-15, M-16 |
| T8 | **FR-60-Vertrag:** geschätzt ⇒ „ca." in `display`, Klartextexport, PDF/Druck | M-09 |
| T9 | **V-G-12-Schweregrad:** `w > fabricWidthMm` ⇒ `error`, nicht dismissible; Materialzeile ohne Kaufclaim | M-02 |
| T10 | Determinismus-Regression unter Kappung (`maxEvaluations` erschöpft) und für >45 Teile (reduzierte Strategiemengen) | M-51 (Turnier-Stabilität) |
| T11 | `legacyShelfPack`-Benchmark in Relationen statt Festwerten | M-04 |
| T12 | V-G-12 bei zwei gleichnamigen Modulteilen unterschiedlicher Größe | M-06 |

### 7.2 KE §5.2/§5.3-Notizen (Konstruktion/Export)

**§5.2 Der rote Test:** `src/_tests/nesting.test.ts:473` erwartet 286 mm, bekommt 282 mm (`legacyZeroGap.usedHeightMm`). Kommentar darüber beschreibt bereits neue 2D-Nesting-Wahrheit (220 mm). **Veralteter Benchmark, kein Produktfehler** — sollte aber nicht dauerhaft rot bleiben, sonst verliert Suite Signalwirkung. (Master: M-04.)

**§5.3 Tests, die Befunde verdecken:**

| Test | Problem (Master) |
|---|---|
| `pdf.test.ts:79` `expect(pages).toBe(tiles + 4)` | zementiert fehlende Klebematrix (M-18) |
| `export.test.ts:177–187` | zementiert abweichendes Dateinamensschema (M-32) |
| „20 Läufe stabil"-Test | nutzt dasselbe Projektobjekt → kann Cross-Creation-Instabilität (M-01/M-48) nicht finden |
| keiner | prüft Dismiss-Filter im PDF (M-20), `noteKey`-Rendering (M-13), PDF-Sonderzeichen (M-17), > 14 Module (M-35), `final-check`-Reihenfolge (M-01) |

**§5.4 Nicht ausführbar:** Playwright-Runner ohne installierte Browser; E2E-Specs (`tests/acceptance.spec.ts`, `tests/editor-redesign.spec.ts`) nur gelesen. Physischer 100-%-Drucktest (T-X-14) manuell.

### 7.3 Kumulierte fehlende Regressionstests (UX §7 + Domain „Missing tests")

Store: Fix → Undo → Finding sichtbar (M-07); Persistenz bei `setPar`/`beforeunload` (M-03). Import: Parameterbereich je `def.fields` (M-27); unbekannter `typeId` Min-Length-Fall (M-38). UI: Tabbar-Badge öffnet Liste in jeder Ansicht (M-28); Zeilenlöschung mit Rückfrage (M-29); M06-Einfügen mit Hinweis (M-30). Engine: Benchmark unabhängig von Vorlagen (M-04). i18n: dynamische Keys inkl. `evaluation.ts`-Regeln (M-36/M-37). Doku: Testzahlen konsistent (M-56). Edge-getaggte Module: Platzierung/Koordinaten, Edge-Attachment, Free-Interaction, Rotation, Naht, Überlappung, Exporte (M-14). Parametrik für jedes Modul mit omitted/partial Params vs. kanonische Defaults + Pieces (M-08). Material-Source-IDs + Certainty-Propagation für Panels/Längen/Extras/Thread (M-24). Rule-to-Evaluation-Coverage (M-36). Benchmark-Baselines mit per-Piece-Inputs, Legacy vs. Modern getrennt (M-04). Differential-Export-Tests für Edge-Placements (M-14).

### 7.4 Audit-5-Testlücken T-1 bis T-15 (Geometrie/Parametrik §5)

| Nr. | Fehlende Prüfung | Deckt ab (Master) |
|---|---|---|
| T-1 | **Footprint ⊇ Schnittteile** (Netz eines jeden Teils ≤ Modulmaß) | M-57, M-58 |
| T-2 | **`seamRect` ⊇ Schnittteile** in Weltkoordinaten | M-22 (GP-03) |
| T-3 | **Faltkante ↔ Nählinie** (Abstand 0, Netz = eine Lage) | M-59 |
| T-4 | **Geometrie ↔ Operationstext** (Umschlag-Seite) | M-60 |
| T-5 | **`cut − net` = 2·NZ** oder deklarierter Zusatz, bei NZ 4/10/20 | M-61 |
| T-6 | **Feldgrenzen beim Import** (min−1 / max+1 je Feld) | M-27 (GP-07) |
| T-7 | **`parametric.outer* === width()/height()`** über alle Parametervarianten | M-08 (GP-08) |
| T-8 | **Kapazität konsistent zur Regel** (`fits ⇔ kein Fehler`) | M-62 |
| T-9 | **Fix behebt Finding** (Property über alle Findings) | M-63 |
| T-10 | **Regel-Invarianz unter Rotation** für achsenabhängige Regeln (M21) | M-64 |
| T-11 | **Parameter-Wirkung**: jedes Feld verändert mindestens ein Schnittteil | M-65 |
| T-12 | **Regel-Erreichbarkeit**: jede Regel-ID durch mindestens eine Fixture auslösbar | M-67 |
| T-13 | **Hash-Vollständigkeit** über alle `Instance`-Felder | M-68 |
| T-14 | **Testlauf grün** als CI-Pflicht (aktuell rot) | M-04 (GP-16) |
| T-15 | **Regel-ID-Abdeckung**: jede `ruleId` mindestens einmal in `src/_tests` | M-67 (50/81) |

**Bemerkenswert (GP §5):** `properties.test.ts:134` (P-06) prüft genau die *halbe* Aussage — `netRect` liegt **im** Schnittteil. Die andere Hälfte (`Schnittteil liegt im Modul`) fehlt, und mit ihr die gesamte Fehlerklasse M-57/M-58 (GP-01/GP-02).

### 7.5 Audit-5 Abhängigkeiten A-1 bis A-11 (GP §6) und Entkopplungsempfehlung

| # | Kopplung | Risiko | Master |
|---|---|---|---|
| A-1 | `modules.ts` ⇄ `parametric.ts` (21 duplizierte Formelsätze) | jede Parameteränderung doppelt pflegen; bereits divergiert | M-08, M-62, M-61 |
| A-2 | `modules.ts` ⇄ `industrial.ts` (`edgeAllowances` als zweites Nahtmodell) | Kollision rechnet mit anderen Zahlen als Zuschnitt | M-22 (GP-03) |
| A-3 | `layout()` ⇄ `buildPieces()` (keine gemeinsame Invariante) | Footprint ≠ Stoff → freigegebene Fehlzuschnitte | M-57, M-58 |
| A-4 | `project.ts` (Zod + `validateProject`) ⇄ Feldgrenzen in `modules.ts` | Import akzeptiert Unmögliches | M-27 (GP-07) |
| A-5 | `fixes.ts` ⇄ `construct()` (keine Rückkopplung) | Fixes ohne Wirkung, `store.ts` prüft nur den Hash | M-63, M-68 |
| A-6 | `PARAM_RULES` ⇄ Feldgrenzen | Regler klemmt falsch | M-08 (GP-17) |
| A-7 | `evaluation.ts` (Regel-Sets, Punktabzüge) ⇄ tatsächlich erzeugte Regeln | tote Zweige, Punktzahl nicht erklärbar | M-36, M-71 |
| A-8 | `PRACTICE`-Konstanten ⇄ Bewertung | Hausnorm beeinflusst Note (NZ 20 → C) | M-71 |
| A-9 | `projectHash` ⇄ UI/Store/Print-Footer | Hash als Änderungsidentität unvollständig | M-68 |
| A-10 | `nesting.allowedRotationsForPiece` ⇄ `foldEdge`-Rotation in `buildPieces` | beide rotieren Faltkanten, Netz rotiert nicht mit | M-59 |
| A-11 | `pdf.ts`/`export.ts` ⇄ `parametric.ts` | Kundendokument zeigt andere Maße als Zuschnitt | M-08 (GP-08) |

**Entkopplungsempfehlung (GP §6):** eine Datei `moduleGeometry.ts` als einzige Quelle pro Modul (`width/height`, `pieces`, `extraEdge`, Kapazitätskennzahlen); `parametric.ts` behält nur `functionClass`, `compatibility` und `capacity`-Ableitung aus dieser Quelle. Damit verschwinden A-1, A-6, A-11 auf einen Schlag.

---

## 8. Priorisierte Fix-Reihenfolge (Roadmap)

**Zuerst — Audit-5-P0 (vor jedem Release, GP §7-Reihenfolge):**
0a. **M-04 (+ GP-16)** — Testlauf grün machen (Benchmark auf Ungleichungen statt Absolutwerte), sonst ist jede weitere Arbeit blind; `npm run check` als CI-Pflicht. *(Kein Produktcode.)*
0b. **M-57 + M-58** — Footprint und Schnittteile zusammenführen. Pragmatisch: `width()/height()` liefern das **Netz-Maß des größten Schnittteils**; damit kann kein Modul mehr breiter/höher nähen als es reserviert. Test T-1 als Property über alle 21 Module und alle Feldextreme. `carrierGeometry()` für M04 (Netz + 2·NZ), benutzt von `modules.ts`, `parametric.ts`, `V-M04-04`.
0c. **M-22 + M-59 + M-61** — die Fehlerklasse strukturell schließen: `seamRect` aus den Schnittteilen ableiten (statt `industrial.ts`), `V-G-23` auf alle Modulpaare; Faltkante = Netzkante; `extraEdge`-Feld für y-Zuschläge. GP-Empfehlung: GP-16 zuerst, dann GP-01/GP-02, dann GP-03/GP-04, dann GP-08 (beseitigt M-62/M-17-artige Folgefehler), dann der Rest.

**Zuerst (klein, hoher Nutzen, je < 1 h, kein Produktcode-Risiko):**
1. **M-04** — Test robust machen + Deploy-Gate + Branch-Protection (macht `main` grün, kein Produktcode).
2. **M-01** — Sortierschlüssel: modul-lose Ops hinter Modul-Ops derselben Phase; `op-final` an alle Finish-Ops hängen; INV-08 erweitern. *(Eine Zeile Schlüssel + Test.)*
3. **M-10** — `teil: t(pc.nameKey)` an den drei Stellen.
4. **M-17** — Ersatzzeichen in `safe()` (P2-7-Transliteration, nicht Stripping).
5. **M-13** — `noteKey` in Teilekarte und Druckfußnote rendern.
6. **M-11** — `widenBase` vor Anbieten gegen `LIMITS` prüfen; sonst alternativen Fix anbieten.
7. **M-09 + M-05** — „ca." in `display` + Klartextexport; P-06 auf `meters` und richtige Einheit reparieren.

**Dann (Struktur, je 0,5–1 Tag):**
8. **M-07 (+ M-40, M-44)** — `store.ts`, `fixes.ts`, `App.tsx`, `Warnings.tsx` (Fix+Undo, Dismiss-Key, Toast-Restzahl).
9. **M-03** — debounced `saveCurrent` in `setPar` + `beforeunload`.
10. **M-28** — Warnings-Sheet global.
11. **M-29** — `pendingDiscard`-Kind `row`.
12. **M-27 (+ M-38-Min-Length)** — `validateProject` je Feld.
13. **M-30** — `evaluateAdd` vor Einfügen.
14. **M-12 + M-06** — Anzeigenamen zentral aus `nameKey` (+ Instanznummer); IDs instanz-namespacing inkl. `sources`/Finding-Keys migrieren.
15. **M-02** — Exportfreigabe an `fabricPlan.valid` koppeln (mit Migrations-/UX-Pfad), `fitsWidth` im SVG kennzeichnen, V-G-12 zweistufig.
16. **M-18 + M-47** — Gemeinsames Seitenmodell für HTML/PDF/`totalPages`; Klebematrix ins PDF; Anleitung in mehrere Sections.
17. **M-20 + M-19** — Ein `openFindings`-Helfer; Teilezahl = Σ`count` überall.
18. **M-31 + M-32** — Deterministische PDF-Metadaten, Dateinamenschema nach Spec, Tests umstellen.
19. **M-22 + M-21 + M-08** — Nahtzugabe am Modulrand, Modulbezug in Op-Texten, Rotationsdarstellung + Fallback-Normalisierung.
20. **M-23 + M-24** — I11 vollständig + T-M-08 entscheiden (Certainty-Min + Sources-Policy).
21. **M-15 + M-16 + M-25** — Basis nachrechenbar + Vertragstest T7; FR-64-Hinweise.
22. **M-60 + M-64 + M-66** — M02-Umschlag-Seite (Operation oder `netY`), M21-Regeln rotationsrichtig + `channelFreeMm`-Bezug, V-G-25 an überdeckte Fläche binden.
23. **M-63 + M-68** — `applyFixStep` mit Revalidierung (T-9); `locked` in den Hash (oder Fix-Invalidierung entkoppeln).
24. **M-62 + M-65 + M-67** — `elasticMetrics` Single Source; `steg` einrechnen oder entfernen, `sections < 2` als Fehler; Regel-Erreichbarkeit generieren (T-12/T-15).
25. **M-27 (GP-07)** — Feldgrenzen in `validateProject` prüfen (T-6).

**Entscheidungen (Produkt/Domain-Owner vor Code):**
26. **M-14** — Edge-Semantik entscheiden und fixen oder Metadaten entfernen.
27. **M-24** — T-M-08: Sources füllen oder Doku-Claim abschwächen (explizit entscheiden).
28. **M-51** — Monotonie garantieren oder Doku strecken.
29. **M-50** — Flächen-Einheitlichkeit (Bounding Box vs. Kontur) entscheiden.

**Zum Schluss (P3-Paket, überwiegend Kosmetik mit kleinem Risiko, Doku zuletzt):**
30. **M-36/M-37/M-39/M-56/M-41/M-43** — Tote Regel, i18n, X/Y-Min, Doku-Zahlen, Playwright-Gate, Bibliothek.
31. **M-26/M-35/M-42** — Darstellung/Inhalt (Resteverwendung, Kappung, Checkliste).
32. **M-33/M-46/M-48/M-49/M-54/M-55/M-53** — Tabellenkopf, Radius, toter Code, Grammatik, Summenzeile, Rundung, V-G-20.
33. **M-45** — erst nach Browser-Messung.
34. **M-69..M-72** — SUSPECTED-Paket: M07-Sättigung dokumentieren (M-69), M18-Bodennaht fachlich klären (M-70), V-G-24-Hausnorm prüfen (M-71), V-G-26 parametrisieren (M-72).

**Empfohlene Gesamt-Reihenfolge (GP §7, begründet):** M-04/GP-16 zuerst (ohne grüne Suite ist jede Änderung blind) → M-57/M-58 (Freigabe falscher Zuschnitte ist der einzige Fehler mit physischem Schaden) → M-22/M-59 (schließt die Fehlerklasse strukturell) → M-08 (beseitigt die Schatten-Geometrie und damit M-62/M-17-artige Folgefehler) → dann der Rest in der obigen Reihenfolge.

**Randbedingungen (alle Schritte):** Vorlagen-Hashes in `AGENTS.md` unverändert (`npm run verify:templates`); keine Geometrieänderung außer benannter Konstante in Schritt 13; `nesting.ts` unverändert (Engine korrekt, außer M-04-Test); `tsc`/`eslint`/`vitest`/`playwright` grün; jede Store-Änderung mit Store-Test, jede UI-Änderung mit Playwright-Schritt.

---

## 9. Risiko- und Abhängigkeitsanalyse

**Kritische Abhängigkeiten (Audit 4 §6 + Domain „Critical dependencies"):**
1. **`PRACTICE`-Konstanten sind Fachannahmen `[H]`, keine Messwerte:** `fabricWastePct: 22`, `usableFabricRatio: 0.98`, `interfacingWidthMm: 900`, `vinylWidthMm: 1370`, `threadDensityFactor: 3.4`, `elasticGripMm: 6`, `elasticTailMm: 10`. Jede wirkt direkt auf Kaufzahlen; Kalibrierung (Testnähung N1) steht aus; ±15-%-Zusage ist laut Doku Annahme.
2. **`FabricPlan` ist Single Source of Truth** (UI, Druck-HTML, SVG, PDF) — jeder Plan-Fehler propagiert ungefiltert in alle Kanäle (fließt in M-02 ein).
3. **`buildPieces`-ID-Schema** (`base()`-IDs ohne Instanzpräfix) — V-G-12, `unplacedPieceIds`, Export-Namensauflösung hängen daran (M-06).
4. **i18n-`basis.*`-Strings sind Teil des FR-47-Vertrags** und werden nicht gegen Code geprüft (M-15/M-16) — Redaktionsfehler dort ist Vertrauensfehler im Produkt.
5. **`settings`-Validierung:** Zod (`validateProject`) und UI-`NumberField`-Clamp begrenzen `fabricWidthMm` auf 400–2000 — Kombination „schmaler Stoff + breites Panel" ist regelkonform möglich (M-02 bewusst erreichbar, kein Schemafehler).
6. **Evaluation-Gate:** `MATERIAL_RULES` wertet V-G-12/V-G-20 nur als Warnung; `verdict 'caution'` blockiert weder Export noch Kaufempfehlung (M-02/M-53).
7. **`PRACTICE` als zentrale Domain-Policy** (Nahtzugabe, Panel-Margin, Piece-Gap, Waste-Reserve, Thread-Faktor, physische Limits) — Policy-Änderungen wirken auf Construction-Hashes und erwartete Material-Outputs.
8. **`industrial.ts` Edge-Allowances + Reinforcement-Profiles** füttern Seam-Rectangles, Findings, Pattern-Geometrie, Operation-Details; Änderung = Construction-Änderung.
9. **`parametric.ts` als Shared Source** für Ring-Geometrie/Capacity und mehrere derived Modul-Maße; Modul-Defaults müssen mit Fallbacks aligned bleiben (M-08).
10. **`nesting.ts` ist deterministische Heuristik-Turnier, kein Optimizer-Garantie** — Invarianten etablieren Safety/Completeness, nicht global-minimalen Stoffverbrauch (M-51).
11. **`project.ts` Zod-Schema, Migration und `SCHEMA_VERSION`** bestimmen durable Compatibility; Schema-4-M09-Migration besonders konsequent (M-04-Ursache).
12. **`modules.ts` ⇄ `parametric.ts` ⇄ `industrial.ts` sind drei unabhängige Zahlendarstellungen pro Modul** — bereits auseinandergelaufen (15/21 Module mit Leerparametern; M04 26 vs. 40 mm; M07 94×62 vs. 35×90). Jede Parameteränderung muss an drei Stellen gepflegt werden, oder eine einzige Quelle (`moduleGeometry.ts`) wird eingeführt (M-08, M-57, M-58, M-61, M-62).
13. **`layout()` ⇄ `buildPieces()` ohne Invariante** — Footprint und Zuschnitt entkoppelt; T-1 (Footprint ⊇ Schnittteile) existiert nicht (M-57, M-58).
14. **Produkt-Dokumente enthalten Planning-Era-Schema-Konzepte**, die vom aktuellen Row/Side/Free-Modell abweichen; bis Doku-Reconciliation sind Code + aktuelle Engineering-Docs Implementation-Truth (M-56).

**Risiko-Cluster:**
- **Kauf-/Vertrauens-Cluster (höchstes Risiko):** M-02, M-05, M-09, M-23, M-24, M-15, M-16, M-25 — alle betreffen „zu wenig Stoff" oder falsches Vertrauenslabel. Fix-Reihenfolge: M-04 → M-05 → M-02 → M-09 → M-23/M-24.
- **Nähreihenfolge/Anleitung-Cluster:** M-01, M-21, M-13, M-12, M-06, M-19 — Anleitung nicht ausführbar ohne Raten. Fix: M-01 → M-13 → M-12/M-06 → M-19 → M-21.
- **Zustandskonsistenz-Cluster:** M-03, M-07, M-40, M-44, M-20, M-28, M-29 — unsichtbare Fehler, Datenverlust. Fix: M-07 → M-03 → M-28/M-29.
- **Export-Konsistenz-Cluster:** M-18, M-47, M-20, M-31, M-32, M-17, M-35 — drei Dokumente, drei Geschichten. Fix: M-17 → M-18/M-47 → M-20/M-19 → M-31/M-32.
- **Geometrie/Freigabe-Cluster (neues Risiko aus Audit 5, höchstes technisches Risiko nach Kauf):** M-57, M-58 (P0), M-59, M-60, M-61, M-22 — Footprint ≠ Schnittteil; freigegebene, physisch überlappende Zuschnitte. Fix: M-04 → M-57/M-58 → M-22/M-59/M-61.
- **Parametrik/Bewertungs-Cluster:** M-08, M-62, M-65, M-67, M-68 — doppelte Modellierung, tote Regeln, Hash-Lücke. Fix: M-08 → M-62/M-65/M-67/M-68.
- **Doku-Drift-Cluster:** M-56, M-55, M-50, M-51 — vor Testnähung N1 bereinigen.

**Fachlich extern zu validieren (NOT VERIFIED):** ±15-%-Zusage, 22-%-Reserve vs. 10-%-Doku, M05-Schlaufenlänge ohne Überlappung (M-52), Faktor 3.4 / Spulen-Umrechnung, empirische Material-Koeffizienten (Thread-Faktor, Fold-Bulk, Ring-Profile-Allowance) gegen physische Prototypen.

---

## 10. Nicht verifizierbar, Grenzen und offene Punkte

- **Kein Browser, kein Druck:** Playwright/E2E und echte CSS-Fragmentierung (`@page`, `page-break-after`) nicht ausgeführt. Aussagen zur HTML-Druckseitenzahl (M-47) aus CSS + DOM abgeleitet, nicht gedruckt. Drag-Gefühl, Responsive-/Sheet-Verhalten, Print-/PDF-Darstellung = NOT VERIFIED.
- **Kein physischer Maßtest:** T-X-14 (100-%-Druck → 50 mm) manuell, offen. PDF-Prüfung nur auf Textebene (`zlib.inflateSync` + `Tj`-Extraktion); Glyphenbreiten/Rendering (Einbettung, Umlaute) nicht pixelgenau verifiziert.
- **Performance:** nur Stichproben (`construct` ≈ 25/73 ms, Drag 43,7 ms/Frame bei 24 Modulen), kein Lastprofil, kein Speicherverbrauch, kein Browser-FPS.
- **Nicht geprüft:** restliche UI-Ansichten außerhalb Exportpfads (Canvas-Interaktion über Drag hinaus, Undo/Redo über M-07 hinaus, Persistenz über M-03 hinaus), A11y über vorhandene Tests hinaus, Verhalten bei sehr großen Projekten (> 100 Module) jenseits Stichproben.
- **SUSPECTED bleibt SUSPECTED:** M-42 (Checkliste), M-53 (V-G-20 latent), MC-15-Latenz in M-06. Nicht als CONFIRMED umdeuten.
- **NOT VERIFIED bleibt NOT VERIFIED:** M-52-Überlappung (Testnähung nötig), empirische Koeffizienten, physische Prototypen (kein Garment/Industrial-Sewing-Certification, keine Usability-Studie).
- **5. Quelle — nachträglich verfügbar und vollständig eingearbeitet (2026-11-30):** Der Branch `arena/2a50d98b-sew` (Commit `3c259da9`, PR #31, OPEN) existiert seit **2026-11-29 23:00:01 UTC** (PR #31 um 23:00:16 UTC erstellt — rund 10 Minuten nach Audit 4 / PR #30 um 22:50:56 UTC). Die erste Master-Konsolidierung erfasste den Stand davor (HTTP 404, 0 PRs, nicht in `git ls-remote`) und markierte die Quelle fälschlich als **UNREAD/fehlend**. Die 404 war **keine Berechtigungs- oder Integrationsfrage**, sondern ein **Zeitverzug** — der Audit wurde nach der Branch-Abfrage gepusht. Am 2026-11-30 ist der Branch vollständig lesbar (`git ls-remote`, `gh api`, Raw-Download, 53.622 Bytes, 741 Zeilen); PR #31 bleibt OPEN. Deswegen: alle 5 Quellen sind jetzt abgedeckt (M-57..M-72 neu; 9 GP-Befunde in bestehende Master zusammengeführt), Partition neu verifiziert (94 roh → 72 Master). Der PDF-Begleitband (`geometry-parametric-audit.pdf`, 23 Seiten) wurde nicht inhaltlich geöffnet — Grundlage ist das Markdown, laut PR inhaltlich identisch.
- **GP-spezifische Grenzen:** Die 70+ Vitest-Sonden des GP-Audits liegen außerhalb des Repos (`app/.audit/`, nicht committed). GP-03..GP-20 und GP-25 wurden von Master **nicht separat re-erprobt** (Abnahme aus GP-Audit, dessen Methodik dokumentiert ist); Master-eigene Probes verifizierten GP-01/GP-02 (beide P0) sowie die Kohärenz GP-08/GP-17→M-08 und GP-16→M-04. GP-21..GP-25 bleiben SUSPECTED und sind als solche markiert.
- **Bewusst nicht „behoben":** Roter `nesting.test.ts`-Benchmark und alle Befunde sind unverändert im Repo belassen; dieser Bericht ist einzige neue Datei und nicht committet.

---

## 11. Anhang: Verifikationsergebnisse (Master-Probes)

**Toolchain (unveränderter Stand `b303bf9`):**
- `npx tsc --noEmit` → 0 Fehler.
- `npx eslint .` → 0 Fehler.
- `npx vitest run` → 533 Tests / 27 Dateien → **532 bestanden, 1 fehlgeschlagen** (`src/_tests/nesting.test.ts:473:40`, `expected 282 to be 286`).
- `npx vite build` → OK.
- `npm run verify:templates` → Hashes `schmuck=8cc11318`, `makeup=16b4a049`, `strick=02b4ab9d` (alle 0 Fehler/0 Warnungen).

**Domain-Engine-Probes (Master, lesend):**
- Golden-Template-Hashes bestätigt (siehe oben).
- Finish-Phasen-Ordnung: `schmuck` (`17:op-final → 18/19:attach-snap`), `makeup` (`22:op-final → 23:attach-snap → 24:attach-button`) — M-01 live bestätigt.
- `fromFile` mit `M99` vs. `X`: `M99` → `"Unbekannter Modultyp M99."` (bereits korrekt); `X` → `min(2)`-Fehler — M-38 DISPUTED.
- MC-01-Oversize-Plan: `0,27 m < 0,341 m` (Master) bzw. `0,33 m < 0,418 m` (Audit) — T-M-11-Verletzung bestätigt.
- `blankProject + M06` → 3 Fehler (V-G-13, V-G-14, V-M06-02) — M-30 bestätigt.
- F-05-Defaults/Formel-Diffs über alle 21 Module — M-08 bestätigt (inkl. M07 `94×62` vs. `35×90`, M08 `42×90` vs. `36×90` trotz voller Defaults).
- P2-9-Rotations-Mismatch: M06 `rot 270` 314×26 vs. 26×314; M01 `rot 90` 66×116 vs. 116×66 — M-08 bestätigt.
- P2-6-Modul-Allowance-Formeln: oben 10 mm fix, Rest = nz; `seamRect x = −10` — M-22 bestätigt.
- `git status --porcelain` nach allen Probes sauber (kein Produktcode verändert).

**GP-Probes (Master, lesend, 2026-11-30, `src/_tests/gp_probe.test.ts`, danach entfernt):**
- **GP-01 repliziert:** zwei M01 (`breite 70, hoehe 70, inhaltTiefe 25`) in einer Zeile → rects `{x:10,y:10,w:70,h:70}` / `{x:80,...}`; `fach`-Netz `netW=95` → 25 mm Überlappung; findings `[{V-G-10,warn},{V-G-07,info}]`; **errors = 0, score = 89** (`canExport` unverändert frei) — M-57 bestätigt.
- **GP-02 repliziert:** zwei M04 (Defaults) in zwei Zeilen → rects `{x:10,y:10,w:140,h:26}` / `{x:10,y:36,...}`; `elastik-traeger` `netH = 40` vs. Footprint h = 26 → 14 mm Überlappung; findings `[{V-G-10,warn}]` — M-58 bestätigt.
- `git status --porcelain` nach den Probes sauber (Datei entfernt, kein Produktcode verändert).

**CI-Realität (Audit 1, `gh run list/view`):** Run `46295815807` (Push auf `main` = `b303bf9`) **fehlgeschlagen**, Run `46295815822` (Deploy Pages) **erfolgreich** — M-04.

**Inventuren (grep):** `V-G-04` nur in `evaluation.ts:251`; `mat.tab.total`/`planHint` ohne Verbraucher; `noteKey` 0 Konsumenten (45/45 Teile, 47 Keys); `stitchLengthMm` 0 Verwendung; `dependsOn` 63× `[]`; `{modul}`/`{nr}` 0 Verwendung in `de.ts`; `beforeunload` 0 Treffer in `src/`.

---

## 12. Anhang: Glossar, IDs und Reproduktionsindex

**ID-Systeme:**
- **UX-01..UX-20** (Audit 1, UX/E2E) → Master M-03, M-07, M-04, M-27, M-28, M-29, M-30, M-36, M-37, M-38, M-39, M-40, M-56, M-41, M-26, M-17, M-42, M-43, M-44, M-45.
- **P1-1..P1-7, P2-1..P2-9, P3-1..P3-8** (Audit 2, KE) → Master M-01, M-02, M-10, M-11, M-06, M-12, M-13, M-18, M-19, M-20, M-31, M-32, M-22, M-17, M-21, M-08, M-35, M-37, M-33, M-46, M-34, M-47, M-48, M-49.
- **F-01..F-07** (Audit 3, Domain) → Master M-14, M-36, M-24, M-04, M-08, M-56, M-14.
- **MC-01..MC-18** (Audit 4, Material/Cutting) → Master M-02, M-05, M-09, M-15, M-16, M-04, M-23, M-25, M-23, M-24, M-50, M-56, M-51, M-52, M-06, M-53, M-54, M-55.
- **GP-01..GP-25** (Audit 5, Geometrie/Parametrik) → Master M-57, M-58, M-22 (GP-03), M-59, M-60, M-61, M-27 (GP-07), M-08 (GP-08), M-62, M-63, M-64, M-65, M-66, M-67, M-68, M-04 (GP-16), M-08 (GP-17), M-36 (GP-18), M-56 (GP-19), M-45 (GP-20), M-69, M-70, M-22 (GP-23), M-71, M-72.
- **T1..T12** (Audit 4 §5 Testlücken) → §7.1 · **T-1..T-15** (Audit 5 §5 Testlücken) → §7.4 · **A-1..A-11** (Audit 5 §6 kritische Abhängigkeiten) → §7.5.
- **M-01..M-72** (Master, §5) — jede Roh-ID genau einmal (94 roh → 72 Master), 0 fehlend, 0 doppelt.

**Schweregrad-Skala (Audit 4):** P0 = Kernbruch/systematisch falsch · P1 = erreichbarer Schaden am Kernversprechen · P2 = Vertrauens-/Vertragsbruch · P3 = Latenz, Drift, Kosmetik. **2 P0 (beide aus Audit 5):** M-57, M-58 — freigegebene, physisch überlappende Zuschnitte. Audits 1–4: kein P0.

**Status-Skala:** CONFIRMED = durch Code/Ausführung nachvollziehbar · SUSPECTED = plausibel, latent · NOT VERIFIED = externe fachliche Validierung nötig · DISPUTED/PARTLY = Master-Korrektur (siehe §6).

**Wichtige Dateien (Master-Orte):**
- Kern: `app/src/core/construction.ts`, `modules.ts`, `nesting.ts`, `export.ts`, `pdf.ts`, `fixes.ts`, `invariants.ts`, `evaluation.ts`, `practice.ts`, `parametric.ts`, `placement.ts`, `geometry.ts`, `industrial.ts`, `types.ts`, `project.ts`, `ringSizes.ts`
- State/UI: `app/src/state/store.ts`, `app/src/ui/App.tsx`, `MaterialsView.tsx`, `InstructionsView.tsx`, `Warnings.tsx`, `ShortcutsModal.tsx`, `Properties.tsx`, `PatternView.tsx`, `FabricPlanDiagram.tsx`, `Library.tsx`, `Canvas.tsx`, `ProjectView.tsx`
- i18n/Tests: `app/src/i18n/de.ts`, `app/src/_tests/construction.test.ts`, `nesting.test.ts`, `pdf.test.ts`, `export.test.ts`, `project.test.ts`, `free2d-industrial.test.ts`
- Doku/CI: `docs/engineering/construction-rules.md`, `export-system.md`, `material-calculation.md`, `docs/PHASE-3.md`, `AGENTS.md`, `.github/workflows/ci.yml`, `.github/workflows/pages.yml`, `app/playwright.config.ts`, `app/package.json`

**Reproduktionsindex (Sonden):** UX probe3 F1/F4/F5/F6/F7/F9/F10, probe4, probe6, probe7 (999 Fixes, 201 Läufe), probe10 (Timing), probe14 (Fix+Undo), probe15 (Persistenz), probe16 (Import); KE 76 Sonden gegen `construct()`/`packFabric()`/`buildPrintHtml()`/`buildPdf()`; MC H1/H2/H3/H4/H6/H7/H15/H18/H19 + Zipper-Merge + Fuzz 300 Läufe Seed 12345; Master-Probes §11. Alle Sonden lesend, nach Lauf entfernt.

**Audit-Integrität:** Produktcode und bestehende Dateien wurden nicht verändert; dieser Bericht ist reines Additiv-Dokument. Maschinenlesbare Fassung der Quell-Audits: `audit-material-cutting-report.json` (18 Befunde, identisch zu MD/PDF).

---

*Erstellt als Konsolidierung von 5 Audits (94 Roh-Befunde) gegen `b303bf9` am 29.11./30.11.2026. Zahlen in §5 sind Sondenausgaben, keine Schätzungen. 5. Quelle (`arena/2a50d98b-sew` / PR #31) nachträglich verfügbar und vollständig eingearbeitet (2026-11-30).*
