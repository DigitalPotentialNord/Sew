# Audit 01 — Re-verification of the 72 master findings

**Repository:** `DigitalPotentialNord/Sew` · **Branch:** `arena/0f1a8c81-sew` · **Base:** `d9c1fb549b5ebed6e7c430b0c1350cf6b9750444` · **Date:** 2026-12-02 (UTC)
**Master:** `docs/quality/MASTER-AUDIT-2026-11-29.md` · **Mode:** read-only; no production code changed. This report and its JSON companion are the only additions.

## 1. Executive result

All 72 master IDs were re-checked against current `main`. Result: **2 fixed · 62 open · 7 suspected · 1 duplicate**.

| Priority | Fixed | Open | Suspected | Duplicate | Total |
|---|---:|---:|---:|---:|---:|
| P0 | 0 | 2 | 0 | 0 | 2 |
| P1 | 1 | 18 | 0 | 0 | 19 |
| P2 | 1 | 21 | 2 | 0 | 24 |
| P3 | 0 | 21 | 5 | 1 | 27 |
| **Total** | **2** | **62** | **7** | **1** | **72** |

**Release-relevant conclusion.** Both P0 findings remain open: M-57 (M01 inhaltTiefe) and M-58 (M04 carrier height) still produce export-allowed physical overlaps with zero errors and no invariant violation. M-04 and M-28 are fixed. M-14 is substantially narrowed by the new exterior anchor solver, but M13 remains row-placed. M-67 is more nuanced than "unreachable": raw/import values below field minima can trigger all four rules because M-27 is still open; their fixes then clamp and clear. M-71 is fixture-dependent; the exact master score is not universal.

### Fixed items

- **M-04 — PR #34:** stale absolute nesting benchmark replaced by relative assertions; Pages deploy is gated on successful CI. Caveat: repository rules/rulesets are still not active (both API collections return 0), so branch protection remains an owner action.
- **M-28 — PR #52:** warning sheet is global in `App.tsx`; the five-view Playwright spec passes in CI run 46968561331. Local Chromium was not available.

### Classification rules

- **FIXED** — The master defect is no longer present; evidence is current code/test/CI.
- **OPEN** — The defect or a material residual part is still present; evidence is current code or execution.
- **SUSPECTED** — The original requires domain/browser/physical validation, or the demonstrated effect is latent/fixture-dependent.
- **DUPLICATE** — Fully consolidated into another master ID; the canonical ID carries the residual work.

Master status and priority are preserved for traceability. "Open" includes partially fixed findings when a material part remains. "Duplicate" is used only where the whole residual fix is owned by another master ID (M-49 → M-33).

## 2. Verification baseline

| Check | Current result |
|---|---|
| Commit | `d9c1fb549b5ebed6e7c430b0c1350cf6b9750444` (`main`, merge PR #52) |
| Install | `npm ci --no-audit --no-fund` in `app/` |
| Typecheck / lint | `npm run typecheck` / `npm run lint` — pass |
| Unit/property | `npx vitest run` — **36 files, 613/613 tests** |
| Build / size | `npm run build:check` — pass; index **372.79 kB / 104.55 kB gzip**, PDF **451.21 / 185.86 kB** |
| Templates | hashes `schmuck=8cc11318`, `makeup=16b4a049`, `strick=02b4ab9d`; all 0 errors / 0 warnings |
| Playwright | collection **112 tests / 18 files**; local Chromium download failed `ECONNRESET`; CI job passed |
| CI evidence | `46968561331` CI success (both jobs), `46968561385` guard success, `46969257304` Pages deploy success |

### Method and limits

Read-only source inventories, targeted construction/store/export probes under `/tmp/probes`, and GitHub CLI checks were used. The JSON companion contains the exact fixture, observed values, current source locus, master fix and regression test for every ID. Probe files were deliberately kept outside the repository so the PR stays documentation-only; the fixtures in the JSON are sufficient to recreate them. No probe was promoted into production tests.

Not verified locally: real Chromium layout/FPS, physical print scale, and sewn prototypes. CI success is cited only for the jobs that actually ran. Historical baseline `b303bf9` is not present in this grafted checkout, so this is a behavioral re-verification against the master report, not a source diff from that commit. Probes with invalid helper arguments, ad-hoc PDF strings, malformed scripts, or false-negative text extraction were excluded.

## 3. Complete status matrix

| ID | P | Status | Current verdict | Evidence / probe |
|---|---|---|---|---|
| M-01 | P1 | OPEN | Open. final-check is still emitted before attach-button/attach-snap; the finish-phase ordering defect is unchanged. | p_clean.ts / p_basic.ts |
| M-02 | P1 | OPEN | Open. Invalid fabric plans still do not block export, the purchase quantity can be below area/width, V-G-12 remains a dismissible warning, and the standalone SVG does not paint the overhang red. | p_m22b.ts / p_final_evidence.ts / p_audit_collect1.ts |
| M-03 | P1 | OPEN | Open. Ordinary edits still are not written to os.current.v2 and there is no unload guard. | p_store2.ts / p_ui.ts and source inventory |
| M-04 | P1 | FIXED | Fixed for the red benchmark and ungated deploy described by the master finding. Current main is green and Pages deploys only after successful CI. Repository rulesets/branch rules are still not active, so the optional hardening remains an operational follow-up, not the original red-main defect. | local baseline + gh CI/API |
| M-05 | P1 | OPEN | Open. P-06 still compares square metres in material.amount against a metre lower bound and still applies the 0.95 tolerance; material.meters is not asserted. | source inspection + M-02 numeric counterexample |
| M-06 | P1 | OPEN | Open. Cut-piece ids remain local to a module definition, so equal ids recur across instances. | p_miscverify.ts / p_remaining.ts |
| M-07 | P1 | OPEN | Open. applyFindingFix still dismisses the original key unconditionally and undo/redo preserve session.dismissed. App counters still count all findings while the warning list filters dismissed keys. | source inspection + earlier store probes p_store.ts/p_store2.ts |
| M-08 | P2 | OPEN | Open. Parametric display dimensions still diverge from placed geometry for empty/partial params and for rotated modules. | p_audit_collect2.ts / p_matrix2.ts / p_finalmatrix.ts |
| M-09 | P1 | OPEN | Open. Copied shopping lists still contain neither "ca." nor an estimated/exact marker, and display strings for estimated materials are not prefixed with "ca.". | source inspection + MaterialsView copy path |
| M-10 | P1 | OPEN | Open. Rule details still expose raw piece.* keys. | p_audit_collect1.ts / p_last3.ts |
| M-11 | P1 | OPEN | Open. widenBase can still propose targets above the 600 mm base limit; applying it leaves the base at 600 and the finding in place. | p_clean.ts / p_check.ts |
| M-12 | P1 | OPEN | Open. HTML and PDF cutting-plan labels still use raw internal ids; the UI resolver uses translated names. The visual model may reduce labels to badge numbers, but the source name is still the raw id. | p_audit_collect1.ts / p_focus.ts |
| M-13 | P1 | OPEN | Open. noteKey remains write-only metadata; the sewing notes never reach a user-facing renderer. | p_audit_collect1.ts + source inventory |
| M-14 | P1 | OPEN | Open, substantially narrowed. True exterior modules now have a real anchor solver and persistent anchorId, but M13 still declares edge:top without exterior/anchor semantics and remains ordinary row layout. The original blanket "all edge placement ignored" claim is no longer true. | p_14.ts / p_gapcheck.ts + source inventory |
| M-15 | P2 | OPEN | Open. The elastic amount still includes 2*seamAllowanceMm that is absent from basisValues and the displayed formula. | source inspection + formula evaluation |
| M-16 | P2 | OPEN | Open. The basis text still reads as anzahl*umfang + 2*nz although the amount is anzahl*(umfang + 2*nz). | source inspection + formula evaluation |
| M-17 | P2 | OPEN | Open. safe() still replaces diameter, comparison and swap symbols with question marks rather than meaningful transliterations. | p_audit_collect1.ts |
| M-18 | P2 | OPEN | Open. HTML/totalPages and PDF still use different page models; the PDF has no glue-matrix page and long documents paginate differently. | p_audit_collect1.ts (validated counts) |
| M-19 | P2 | OPEN | Open. Cut-piece positions are still reported instead of the sum of piece counts. | p_audit_collect1.ts |
| M-20 | P2 | OPEN | Open. The PDF counts dismissed warnings and still prints no warning list. | source inspection + App/PDF path comparison |
| M-21 | P2 | OPEN | Open, partially improved. M06 operations now get a module number, side and needle-strength suffix, but all other module types still lack a module/instance discriminator. With a correctly populated side field the M06 suffix renders Rechts/Links correctly. | p_m21verify.ts / p_final_evidence.ts |
| M-22 | P2 | OPEN | Open. The seam rectangle can still cross the panel/spine boundary and V-G-24 remains a warning. The exact export-allowed score from the master fixture was not reproduced because this fixture also triggers V-G-05. | p_m22b.ts |
| M-23 | P2 | OPEN | Open. Merged multi-piece extras still keep exact certainty and the extra path does not apply a certainty minimum over associated length-piece sources. | p_fill.ts |
| M-24 | P2 | OPEN | Open. Material provenance is still empty for thread and for extras without associated length pieces, and the test still accepts basisKey as a substitute. | source inspection + construction material dump |
| M-25 | P2 | OPEN | Open. Purchase hints remain sparse and RV hints are not specific to zipper type. M17 also uses buy.rv now, so the master statement "only M03" needs that small correction. | p_fill.ts + source inventory |
| M-26 | P3 | OPEN | Open. Low-utilization interfacing still has no scrap/remnant hint, and M14 estimated cord is still presented with the exact-construction basis text. | p_area.ts / p_fill.ts |
| M-27 | P2 | OPEN | Open. Import still validates numeric params only against 0..5000 plus a few generic type checks, not each field min/max/step/integer contract. | p_m67verify.ts + project.ts source |
| M-28 | P2 | FIXED | Fixed. The warning sheet is mounted globally in App, independent of the active view, and CI exercises all five views at mobile and desktop widths. | CI run 46968561331 + source |
| M-29 | P2 | OPEN | Open. Row deletion still removes all non-exterior modules in the row immediately, with no confirmation or undo-specific affordance. | source inspection + p_store.ts/p_ui.ts |
| M-30 | P2 | OPEN | Open. The library/addModule path still inserts default M06 into a 240x200 project without a guard, producing immediate errors. | p_clean.ts / p_remain2.ts / p_ui.ts |
| M-31 | P2 | OPEN | Open. PDF bytes remain time-dependent. | p_audit_collect1.ts / p_verify3.ts |
| M-32 | P2 | OPEN | Open. Download names still follow slug_base.ext and omit dimensions, form and date. | p_audit_collect1.ts + export.test.ts |
| M-33 | P3 | OPEN | Open, partially improved. op.close-panel now has a correct singular for one module, but the HTML material table still has an empty/misassigned header and other n=1 strings remain unpluralized. | p_audit_collect1.ts + de.ts |
| M-34 | P3 | OPEN | Open. The invariant suite still misses exactly the finish-order, error-state 2D and seam-panel-location checks identified in the master. | p_clean.ts / p_check.ts + source |
| M-35 | P3 | OPEN | Open. The PDF module table is still silently capped at 14 and can also stop early on space. | p_audit_collect1.ts (20-module PDF) + source |
| M-36 | P3 | OPEN | Open. V-G-04 remains a dead scoring branch with no rule implementation or translations. | source inventory |
| M-37 | P3 | OPEN | Open, with isolated fixes elsewhere. Missing keys still fall back silently, some German strings bypass i18n, and shortcut labels remain platform-inconsistent. | p_audit_collect1.ts + source inventory |
| M-38 | P3 | OPEN | Open only as the narrowed one-character case identified by the master. Unknown multi-character type ids already get the correct German message; the generic min-length message still bypasses the custom path. | p_m38.ts |
| M-39 | P3 | OPEN | Open. X/Y fields still advertise 0 mm even though free placement rejects positions inside the 10 mm edge margin. | source inspection + prior moveFree probe |
| M-40 | P3 | OPEN | Open. Dismiss identity still changes whenever any finding value changes. | source inspection + finding-key probe |
| M-41 | P3 | OPEN | Open. CI still accepts a test that fails once and passes on retry. | source inspection |
| M-42 | P3 | SUSPECTED | Suspected, not browser-executed. Checklist state remains keyed only by project id and operation id, not projectHash or the current operation set/content. | source inspection only |
| M-43 | P3 | OPEN | Open. The library still silently drops everything beyond 30 projects and the API cannot report the dropped item. | p_last3.ts |
| M-44 | P3 | OPEN | Open. applyAllFixes still checks only project hashes while applying and always reports success with the number applied, not remaining errors/warnings. | p_m44.ts |
| M-45 | P3 | OPEN | Open. Move preview still performs full construction/evaluation per pointer move. Node cost exceeds a 60 fps frame budget in the 24-module fixture; actual browser FPS remains unverified. | p_audit_collect2.ts / p_area.ts |
| M-46 | P3 | OPEN | Open. The model still retains a radius larger than half the piece height; only rendering clamps it. | p_final_evidence.ts / p_miscverify.ts |
| M-47 | P3 | OPEN | Open. All instructions are still rendered into one HTML section, so totalPages counts one instruction page regardless of printed fragmentation. | source inspection + p_audit_collect1.ts |
| M-48 | P3 | OPEN | Open. The dead PRACTICE.stitchLengthMm remains, and operation dependsOn declarations are still not consumed by buildOperations. | source inventory |
| M-49 | P3 | DUPLICATE → M-33 | Duplicate of M-33 for the remaining work. The close-panel singular has been fixed, while "1 Druckseiten" and "1 Hinweise" are the residual M-33 pluralization cases. | p_audit_collect1.ts + de.ts |
| M-50 | P3 | OPEN | Open. Material area and plan contour area still use different definitions and are not tied by a test. | p_geom.ts / p_area.ts |
| M-51 | P3 | OPEN | Open. Adding a piece can still reduce used height and purchase meters because a different tournament layout wins. | p_m51.ts / p_39_55.ts |
| M-52 | P3 | SUSPECTED | Suspected for the physical M05 length question; the labelling/model mismatch is confirmed. The thread basis still calls cut perimeter "Nahtlänge", and M05 still has no separate overlap term while its drawing shows a button. | source inspection; physical test outstanding |
| M-53 | P3 | SUSPECTED | Suspected/latent. V-G-20 still compares against 900 mm instead of the interfacing plan usable width 882 mm. No current module reaches the 883-900 mm gap. | p_m22b.ts / p_last3.ts + source |
| M-54 | P3 | OPEN | Open. The documented total-area/waste summary is still absent from the material tab and the two i18n keys remain unused. | source inventory |
| M-55 | P3 | OPEN | Open. rawMeters is still rounded up to centimetres and reserveMeters is the difference of rounded values, contrary to the documented round2 formula. | p_39_55.ts |
| M-56 | P3 | OPEN | Open. Documentation drift persists across test counts, rule inventory, waste policy and claimed enforcement. | source/documentation inventory + baseline |
| M-57 | P0 | OPEN | Open, P0. Footprint and cut/net geometry still diverge, allowing physically overlapping pieces with export allowed. | p_clean.ts / p_check.ts |
| M-58 | P0 | OPEN | Open, P0. The M04 reserved row height is still much smaller than the fabric piece, so adjacent rows can overlap physically without an error. | p_clean.ts / p_audit_collect2.ts |
| M-59 | P1 | OPEN | Open. Fold edge and net box still disagree for all six folded constructions. | p_final_evidence.ts |
| M-60 | P1 | OPEN | Open. The extra 10 mm hem allowance is still at the top while the instruction says to press the bottom edge. | p_final_evidence.ts / p_geom.ts |
| M-61 | P1 | OPEN | Open. The y-axis cut allowance still exceeds 2*NZ by undeclared fixed amounts. | p_geom.ts / p_audit_collect2.ts |
| M-62 | P1 | OPEN | Open. Rule and capacity model still disagree, and fits ignores requiredWidth > usableWidth. | p_sweep.ts / p_audit_collect2.ts |
| M-63 | P1 | OPEN | Open. Fixes are still not revalidated against the finding they claim to fix. | p_gapcheck.ts / p_sweep.ts |
| M-64 | P1 | OPEN | Open. M21 rules remain rotation-blind and can block a footprint that fits while using the wrong reference width. | p_sweep.ts / p_audit_collect2.ts |
| M-65 | P2 | OPEN | Open. steg still changes validation/drawing but not pieces, and sections=1 can yield zero divider pieces without a module finding. | p_audit_collect2.ts / p_m65.ts |
| M-66 | P2 | OPEN | Open. Any M21/M13 anywhere still disables V-G-25 globally regardless of whether it covers the collision. | p_m66correct.ts |
| M-67 | P2 | OPEN | Open, with a reachability nuance. All four thresholds are below their field minima and therefore UI-unreachable, but raw/import construction can trigger them because M-27 accepts out-of-range params. Their fixes then clamp to the field minimum and clear the rule. | p_m67verify.ts + rule/test inventory |
| M-68 | P2 | OPEN | Open. projectHash is unchanged by lock state while V-G-21 fix targets change with lock state. | p_clean.ts / p_audit_collect2.ts |
| M-69 | P3 | SUSPECTED | Suspected. The saturation is real and unchanged, but whether it is intended for a folded strap still needs a domain decision. | p_audit_collect2.ts / p_close.ts |
| M-70 | P2 | SUSPECTED | Suspected. M18 still emits three separate tiered pieces while the note claims a shared bottom seam; a sewing-domain decision is required. | p_audit_collect2.ts / p_finalmatrix.ts |
| M-71 | P2 | SUSPECTED | Suspected and fixture-dependent. NZ can still change the grade through rule consequences, but the exact 89/B -> 88/C master example is not universal. | p_clean.ts / p_final_evidence.ts |
| M-72 | P3 | SUSPECTED | Suspected. V-G-26 still uses a per-type constant clearance and skips zero, not a parameter-derived grip height. Current constants differ from the master example. | p_72.ts + source |

## 4. Detailed re-verification (all 72)

### M-01 — Finish-Phase: Abschlusskontrolle vor Knopf/Druckknopf

- **Priority / master status:** P1 · P1 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/construction.ts:1836 (op-final deps), :1843-1845 (sort key)
- **Verdict:** Open. final-check is still emitted before attach-button/attach-snap; the finish-phase ordering defect is unchanged.
- **Current evidence:** p_clean: schmuck operations end 17:op-final -> 18/19:attach-snap; makeup ends 22:op-final -> 23:attach-button -> 24:attach-snap. op-final still depends only on op-topstitch and the sort key still uses (moduleId ?? "zz").
- **Reproduce:** construct(buildTemplate("schmuck")) and construct(buildTemplate("makeup")); map operations to index:id and assert index(final-check) > index(attach-*).
- **Probe provenance:** p_clean.ts / p_basic.ts
- **Master expected behaviour:** Operationsreihenfolge = DAG-Reihenfolge (`construction-rules.md` §5.2); `final-check` ist letzter Schritt der Finish-Phase, nach allen `attach-*`.
- **Master fix specification:** Sortierschlüssel auf `(phaseIdx, moduleSeq?)` umstellen, modul-lose Ops hinter Modul-Ops derselben Phase einsortieren (z. B. `\uffff` statt `'zz'`), `op-final` an **alle** Ops der Finish-Phase hängen; INV-08 um „`final-check` nach allen `attach-*`" erweitern.
- **Master regression test:** `construct` mit M08/M09/M14: `index(final-check) > index(attach-button/attach-snap)`; INV-08-Test mit Finish-Kante; 8× Rebuild frisch erzeugter identischer Projekte → stabile Op-Reihenfolge (Cross-Creation-Determinismus).

### M-02 — Überbreite Teile blockieren Export nicht; unmögliche Kaufmenge; SVG schweigt

- **Priority / master status:** P1 · P1 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/construction.ts:1574-1588 (materials), :1887-1901 (V-G-12/V-G-20); app/src/core/export.ts:45-99 (toSvg piece rendering), :223-242 (print plan colouring)
- **Verdict:** Open. Invalid fabric plans still do not block export, the purchase quantity can be below area/width, V-G-12 remains a dismissible warning, and the standalone SVG does not paint the overhang red.
- **Current evidence:** MC fixture (book 300x250, spine 0, lining, fabric width 400): outer and lining panels 620 mm, usable width 392 mm, fabricPlan.valid=false, oversized=[panel-aussen], errors=0, verdict=caution, score 74/C, V-G-12 warn+dismissible, fabric 0.33 m although 0.1674/0.4=0.4185 m; SVG has no red overhang marker. strick at 400 mm: panel-aussen 536 mm, errors=0, fabric 0.91 m, V-G-12 warn.
- **Reproduce:** blank({base:{form:"book",widthMm:300,heightMm:250,spineWidthMm:0,cornerRadiusMm:0,hasLining:true},settings:{seamAllowanceMm:10,fabricWidthMm:400,wastePct:22}}); c=construct(p); inspect c.fabricPlan.valid/oversizedPieceIds, c.materials fabric meters/amount, findings and toSvg(c).
- **Probe provenance:** p_m22b.ts / p_final_evidence.ts / p_audit_collect1.ts
- **Master expected behaviour:** Teil breiter als **volle** Stoffbahn → `error` (blockierend, nicht dismissible), keine unverdächtigte Kaufmenge; `meter ≥ Fläche/Breite` (T-M-11); SVG kennzeichnet Überstand; Export an `fabricPlan.valid` gekoppelt.
- **Master fix specification:** (a) `plan.valid === false` → Kaufmenge mit „nicht kaufbar bei dieser Stoffbreite" kennzeichnen/unterdrücken; (b) V-G-12 zweistufig: `pc.w > fabricWidthMm` → `error` (nicht dismissible), `> usableWidthMm` → `warn` + Fix `setFabricWidth`; (c) `evaluation` zieht ungültigen Plan hart auf `fail`; (d) `fitsWidth` in `toSvg`/`placedPieceSvgGroup` einfärben, Bahnrahmen auf `max(fabricWidth, maxPieceRight)` erweitern **und** kennzeichnen.
- **Master regression test:** Template `fabricWidthMm=400`, Panel 620 mm: `plan.valid=false` ⇒ Materialzeile mit Invalid-Hinweis, `meters ≥ area/fabricWidthMm` (oder keine Kaufmenge), V-G-12 `severity 'error'` bei `w > fabricWidthMm`.

### M-03 — Ungespeicherte Änderungen gehen bei Reload/Tab-Schließen still verloren

- **Priority / master status:** P1 · P1 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/state/store.ts:344-358 (setPar), :321 (applyFreshProject), :1175-1191 (save); app/src/core/project.ts:483,548; no beforeunload/pagehide/visibilitychange in app/src
- **Verdict:** Open. Ordinary edits still are not written to os.current.v2 and there is no unload guard.
- **Current evidence:** setPar updates project/past/construction/saved only. saveCurrent is called by applyFreshProject and explicit save, not by setPar. Repository-wide search finds no beforeunload/pagehide/visibilitychange handler. Earlier store probes showed current storage retaining the old module list after edits and after a 700 ms wait.
- **Reproduce:** Store: newProject(force), addModule, await 700 ms, loadCurrent(); compare modules. Then search app/src for beforeunload|pagehide|visibilitychange.
- **Probe provenance:** p_store2.ts / p_ui.ts and source inventory
- **Master expected behaviour:** Dirty-Zustand (`isDirty()` L288, Statuszeile „Nicht gespeichert") wird auch vor Browser-Reload geschützt.
- **Master fix specification:** (A) debounced `saveCurrent(next)` in `setPar` („Nicht gespeichert"-Semantik bleibt, `saved` nicht anfassen); (B) `beforeunload`-Handler in `App.tsx`, wenn `past.length > 0 && !saved`.
- **Master regression test:** Store-Test `setPar` → `loadCurrent()` liefert aktuellen Stand; React-Test `beforeunload` nur bei dirty; Playwright Reload-Szenario.

### M-04 — `main` ist rot und wurde trotzdem deployed (veralteter Benchmark)

- **Priority / master status:** P1 · P1 (UX-Sicht) / P2 (F/MC-Sicht) → Master **P1** · CONFIRMED
- **Audit 01 status:** **FIXED** — PR #34 (f0872dd), verified at d9c1fb5
- **Current locus:** app/src/_tests/nesting.test.ts benchmark (relative inequalities); .github/workflows/pages.yml:9-28,37; PR #34
- **Verdict:** Fixed for the red benchmark and ungated deploy described by the master finding. Current main is green and Pages deploys only after successful CI. Repository rulesets/branch rules are still not active, so the optional hardening remains an operational follow-up, not the original red-main defect.
- **Current evidence:** PR #34 changed the stale absolute shelf benchmark to relative assertions and gated pages.yml on workflow_run conclusion=success. Current local baseline: typecheck/lint/build/size green and 613/613 Vitest tests. CI run 46968561331 (both jobs), guard run 46968561385 and Pages deploy 46969257304 all succeeded at d9c1fb5. GET /rules/branches/main and /rulesets both return 0.
- **Reproduce:** cd app && npm run typecheck && npm run lint && npm test && npm run build:check; gh run view 46968561331 --json jobs,conclusion; gh api repos/DigitalPotentialNord/Sew/rules/branches/main --jq length.
- **Probe provenance:** local baseline + gh CI/API
- **Master expected behaviour:** Suite grün; Sollwerte stimmen mit Implementierung überein; Deploy nur nach CI-Erfolg.
- **Master fix specification:** (1) Benchmark relativ (`modern < legacy0 < legacy10`, Untergrenze 220) oder eingefrorene Teileliste; (2) `pages.yml` nur nach CI-Erfolg (`workflow_run` + `conclusion == 'success'`); (3) Branch-Protection „Require branches to be up to date"; (4) Doku-Zahlen (M-56).
- **Master regression test:** Der Benchmark selbst nach Umbau; Workflow-Test, dass `pages.yml` ein Gate hat.

### M-05 — Sicherheits-Property-Test P-06 vergleicht m² mit m

- **Priority / master status:** P1 · P1 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/_tests/construction.test.ts:344-352 (P-06)
- **Verdict:** Open. P-06 still compares square metres in material.amount against a metre lower bound and still applies the 0.95 tolerance; material.meters is not asserted.
- **Current evidence:** The test computes areaM2, minMeters=areaM2/(fabricWidthMm/1000), then reads fabric.amount (m2) into planned and asserts planned >= minMeters*0.95. This is the same unit/variable mismatch as the master finding and does not detect M-02.
- **Reproduce:** Read the test or execute it with a spy: the assertion never references fabric.meters or fabricPlan.meters. Correct assertion would be meters >= areaM2/(widthM) without 0.95.
- **Probe provenance:** source inspection + M-02 numeric counterexample
- **Master expected behaviour:** Geprüft wird `material.meters` (bzw. `fabricPlan.meters`) in Metern gegen `areaM²/breite_m` — T-M-11 als „exakter, billiger Beweis gegen die schlimmste Fehlerklasse".
- **Master fix specification:** Assertion auf `c.materials.find(...).meters! >= areaM2/(fabricWidthMm/1000)` (ohne 0,95) plus dedizierter Test für `fabricPlan.meters`; zusätzlich Property über alle Flächenmaterialien.
- **Master regression test:** Der korrigierte Test selbst; plus Gegenprobe MC-01 (ungültiger Plan) als Sollbruchstelle.

### M-06 — Schnittteil-IDs sind nicht instanz-namespaced

- **Priority / master status:** P1 · P1 (KE) / P3-latent (MC) → Master **P1** · CONFIRMED (KE) / SUSPECTED (MC-Latenz)
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/modules.ts:71-107 (base/lengthPiece ids); app/src/core/construction.ts:1317+ (mk, no instance namespace)
- **Verdict:** Open. Cut-piece ids remain local to a module definition, so equal ids recur across instances.
- **Current evidence:** Two M01 instances with different parameters produce pieces [fach 90x100, fach 100x120, fach-einlage 70x70, fach-einlage 80x90] with sourceModuleId m_1/m_2 but no instance prefix in id. strick still has six kanal pieces. V-G-12 uses oversizedPieceIds.includes(pc.id), so the collision remains structurally significant.
- **Reproduce:** p=blank(); p.modules=[inst("M01","r1",{breite:70,hoehe:70}),inst("M01","r1",{breite:80,hoehe:90})]; c=construct(p); group c.pieces by id and sourceModuleId.
- **Probe provenance:** p_miscverify.ts / p_remaining.ts
- **Master expected behaviour:** Eindeutige Kennung je Schnittteil-Exemplar; Prüfungen auf Exemplarebene.
- **Master fix specification:** Beim `mk()` im Modulkontext `id = `${m.instanceId.split('_').pop()}-${spec.id}`` (oder `spec.id` + laufende Instanznummer); gleichzeitig Anzeigename aus `nameKey` + Nummer bilden (hilft M-12). Prüfungen auf `instanceKey`/`sourcePieceIndex` umstellen. **Achtung:** IDs stehen in `sources`, Tests und ggf. gespeicherten Findings-Keys (`rule|kind|id|values`) — Migration nötig.
- **Master regression test:** V-G-12 bei zwei gleichnamigen Modulteilen unterschiedlicher Größe (nur das große Teil gemeldet); Zuschnittliste mit 2× M01 unterscheidbar.

### M-07 — Nach „Fix + Undo" bleibt Fehler unsichtbar, zählt aber weiter

- **Priority / master status:** P1 · P1 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/state/store.ts:1051-1078 (undo/redo), :1081-1107 (applyFindingFix), :1144 (dismiss); app/src/core/fixes.ts:48-49; app/src/ui/App.tsx:71-72
- **Verdict:** Open. applyFindingFix still dismisses the original key unconditionally and undo/redo preserve session.dismissed. App counters still count all findings while the warning list filters dismissed keys.
- **Current evidence:** applyFindingFix calls get().dismiss(findingKey(f)) after any hash-changing fix, without checking whether the finding remains. undo/redo only prune selection/hover. Therefore a failed fix or undo can leave an error counted but hidden, exactly as in the master finding.
- **Reproduce:** Store fixture with 100x200 base + M02: fix, undo, compare construction.findings, metrics.errorCount and session.dismissed; render Warnings filtered by dismissed.
- **Probe provenance:** source inspection + earlier store probes p_store.ts/p_store2.ts
- **Master expected behaviour:** Nur behobene Fehler verschwinden; Undo stellt sichtbare Karten wieder her; Tabbar = Panel.
- **Master fix specification:** (1) `dismiss` nur, wenn Key in `after.findings` nicht mehr vorkommt; (2) `undo/redo` setzen `dismissed: []`; (3) Zähler in `App.tsx` aus sichtbaren Findings, Export-Gating auf `metrics.errorCount`.
- **Master regression test:** Store-Test exakt nach probe14; Test „Fix ohne Lösung dismissed nicht"; Playwright Fix → Strg+Z → Karte sichtbar.

### M-08 — Parametrische Auslegung: Schatten-Geometrie, Fallback-Divergenz, Rotation ignoriert

- **Priority / master status:** P2 · P2 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/parametric.ts (evaluateModuleParametrics and fallbacks); app/src/core/construction.ts (parametric call without rotation)
- **Verdict:** Open. Parametric display dimensions still diverge from placed geometry for empty/partial params and for rotated modules.
- **Current evidence:** Current matrix: empty-param M01 displays 90x90 while full defaults give 70x70; M03 150x110 vs 160x90; M05 88x46 vs 52x46. Full-default M07 displays 94x62 while placed rect is 35x90; M08 displays 42x90 vs 36x90. At 90/270 degrees M06 rect is 214x18 while parametric remains 18x214; M04 is 26x140 vs 140x26.
- **Reproduce:** For each MODULES def: construct blank with inst(id,"r1",{}) and with explicit def.defaults, compare rect and parametric.outer*; repeat with rotation=90/270.
- **Probe provenance:** p_audit_collect2.ts / p_matrix2.ts / p_finalmatrix.ts
- **Master expected behaviour:** Parametrik und Geometrie aus einer normalisierten Parameterquelle (kanonische Defaults); Anzeige beschreibt platziertes (gedrehtes) Außenmaß.
- **Master fix specification:** Parametrik erhält ein einziges normalisiertes Parameterobjekt aus Modul-Defaults, oder jeder Fallback entspricht exakt dem kanonischen Default; Rotation in Anzeige einrechnen (`outerWidth/Height` tauschen bei 90/270) oder explizit „Auslegung (ungedreht)" kennzeichnen.
- **Master regression test:** Pro Modul Tests mit `{}` und partiellen Parametern: Konsistenz aus derived Size, Capacity, Summary, Pieces, Validation; Rotations-Test M06 `rot 270` / M01 `rot 90` Anzeige = platziertes Rect.

### M-09 — Kopierte Einkaufsliste ohne „ca." und ohne „geschätzt" (FR-60)

- **Priority / master status:** P1 · P1 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/ui/MaterialsView.tsx:78-88 (buildPlainList); app/src/core/construction.ts:1710-1720 (withDisplay)
- **Verdict:** Open. Copied shopping lists still contain neither "ca." nor an estimated/exact marker, and display strings for estimated materials are not prefixed with "ca.".
- **Current evidence:** buildPlainList formats "[ ] label (spec): amount" using m.display; withDisplay formats estimated fabric as "<x> m Meterware" without "ca.". The certainty badge exists in the table but is not carried into the copied text.
- **Reproduce:** Render a template material list, call buildPlainList via copy/export, and assert estimated lines match /ca\./ or contain "geschaetzt"; inspect display for estimated materials.
- **Probe provenance:** source inspection + MaterialsView copy path
- **Master expected behaviour:** Doku §2.3/§6.2: „Jede geschätzte Zeile trägt das Wort 'ca.'" (FR-60, harte Anforderung); §6.2 „Kopierbar als Klartext (FR-63)" für „im Stoffladen" (§1). Beispiel §6.1: „ca. 0,45 m".
- **Master fix specification:** `display`-Erzeugung zentral ändern: geschätzte Zeilen „ca. X m"; `buildPlainList` ergänzt „[geschätzt]"; PDF/Druck-Mengen über dasselbe `display`.
- **Master regression test:** Für alle Templates/Zeilen: `certainty === 'estimated'` ⇒ `display` matcht `/(^|\s)ca\.?/` und Klartextexport enthält „geschätzt" bzw. „ca."; `exact` ⇒ kein „ca." (T8).

### M-10 — Rohschlüssel `piece.*` in Regeltexten

- **Priority / master status:** P1 · P1 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/construction.ts:1895-1929 (values.teil = pc.nameKey); app/src/i18n/de.ts:1906-1915 (non-recursive t fallback)
- **Verdict:** Open. Rule details still expose raw piece.* keys.
- **Current evidence:** strick with fabricWidthMm=400 produces V-G-12 values {teil:"piece.panel-aussen",breite:536,stoff:400}; t(rule.V-G-12.detail, values) returns "Teil piece.panel-aussen ist 536 mm breit, dein Stoff 400 mm." The same pattern exists in V-G-20 and V-G-18.
- **Reproduce:** s=buildTemplate("strick"); s.settings.fabricWidthMm=400; c=construct(s); for V-G-12/V-G-20/V-G-18 print values.teil and t(`rule.${id}.detail`,values).
- **Probe provenance:** p_audit_collect1.ts / p_last3.ts
- **Master expected behaviour:** Regeltexte zeigen Klartext („Teil Panel außen ist 536 mm breit …").
- **Master fix specification:** `values: { teil: t(pc.nameKey) }` beim Aufbau der Meldung **oder** `t()` rekursiv auflösen.
- **Master regression test:** Kein `rule.*.detail`-Ergebnis darf `/[a-z]+\.[a-z-]+/` als Teilstring enthalten.

### M-11 — `widenBase`-Fix ist jenseits Limit wirkungslos (Sackgasse)

- **Priority / master status:** P1 · P1 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/fixes.ts:62-90 (widenBase clamps); app/src/core/practice.ts:124-130 (baseWidth max 600); app/src/state/store.ts:1090-1100
- **Verdict:** Open. widenBase can still propose targets above the 600 mm base limit; applying it leaves the base at 600 and the finding in place.
- **Current evidence:** Current fixtures: V-G-01 fix {widenBase,toMm:1420} -> base 600, finding remains; V-G-08 {widenBase,toMm:1494} -> base 600, finding remains. Control: V-G-12 {setFabricWidth,toMm:1469} changes fabric to 1469 and clears the finding.
- **Reproduce:** blank base width 600, add M01 with breite 1400/hoehe 90; for V-G-01 and V-G-08 call applyFix(p,f.fix), reconstruct and compare base.widthMm and the same rule.
- **Probe provenance:** p_clean.ts / p_check.ts
- **Master expected behaviour:** Fix-Vorschlag löst Fehler oder erklärt Limit und bietet Alternative.
- **Master fix specification:** Fix-Vorschlag vor Anbieten gegen `LIMITS` prüfen; bei Kappung entweder `removeModule`/Teilen anbieten oder Text „max. 600 mm" nennen. Zusätzlich: `applyFindingFix` zeigt bei identischem Ergebnis erklärende Meldung statt nur „keine Wirkung".
- **Master regression test:** Projekt mit benötigter Breite > 600 mm: Fix-Angebot enthält Limit-Hinweis oder Alternative; `applyFindingFix` bei No-Effect zeigt Erklärung.

### M-12 — Zuschnittplan beschriftet mit Roh-IDs, schneidet Wörter ab

- **Priority / master status:** P1 · P1 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/export.ts:446 (HTML plan passes piece.id), :190 (SVG uses id); app/src/core/pdf.ts:263 (PDF plan passes piece.id)
- **Verdict:** Open. HTML and PDF cutting-plan labels still use raw internal ids; the UI resolver uses translated names. The visual model may reduce labels to badge numbers, but the source name is still the raw id.
- **Current evidence:** Current strick plan: raw/HTML labels include "1. panel-aussen", "2. kanal" ... "8. elastik-traeger"; PDF projection returns the same id-based labels. UI resolver returns "1. Panel außen", "2. Nadelkanal", "8. Elastik-Träger".
- **Reproduce:** c=construct(buildTemplate("strick")); renderFabricPlanSvgMarkup(c.fabricPlan, pl=>c.pieces[pl.sourcePieceIndex]?.id) versus the same call with t(nameKey); projectFabricPlanToPdf with the id resolver.
- **Probe provenance:** p_audit_collect1.ts / p_focus.ts
- **Master expected behaviour:** Plan-Labels = Klartextnamen (`t(nameKey)`), einmalig mit Ellipse gekürzt, bei Duplikaten mit Instanznummer.
- **Master fix specification:** `resolvePieceName` überall auf `t(nameKey)` umstellen; Kürzung nur einmal, mit Ellipse; bei Duplikaten Instanznummer anhängen (M-06).
- **Master regression test:** HTML- und PDF-Plan-Labels enthalten Klartext, keine Roh-IDs, keine Doppel-Kürzung; Duplikate mit Nummer.

### M-13 — `noteKey` existiert auf jedem Schnittteil und wird nie angezeigt

- **Priority / master status:** P1 · P1 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/types.ts:118 (noteKey); app/src/core/modules.ts and forms.ts populate it; no consumer in PatternView, export.ts, pdf.ts or nesting.ts
- **Verdict:** Open. noteKey remains write-only metadata; the sewing notes never reach a user-facing renderer.
- **Current evidence:** Repository-wide consumer search excluding data/type/i18n files returns zero. In current strick construction all 21/21 cut pieces carry noteKey. de.ts has 74 note.* strings, but no render path reads them.
- **Reproduce:** grep -R "noteKey" app/src --exclude-dir=_tests and exclude modules/forms/construction/types/de.ts; construct(buildTemplate("strick")) and count cut pieces with noteKey.
- **Probe provenance:** p_audit_collect1.ts + source inventory
- **Master expected behaviour:** Nähinformation erreicht Nutzer (Teilekarte, Druck, PDF).
- **Master fix specification:** `noteKey` in Teilekarte (Pattern), im Druck (unter Zuschnitt-Tabelle oder als Fußnote je Kachel) und im PDF rendern.
- **Master regression test:** Für jedes `note.*` Renderpfad nachweisen; Pattern-Karte und Druck enthalten Hinweis-Text.

### M-14 — Edge-Platzierung deklariert, aber ignoriert (kein Schema-Binding)

- **Priority / master status:** P1 · P1 (F-01) / P3 (F-07) → Master **P1** · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/modules.ts:943-944,1074-1075,1818,2400-2401,2526-2527 (placement/exterior); app/src/core/construction.ts:566-567,719-816 (separate exterior anchor layout)
- **Verdict:** Open, substantially narrowed. True exterior modules now have a real anchor solver and persistent anchorId, but M13 still declares edge:top without exterior/anchor semantics and remains ordinary row layout. The original blanket "all edge placement ignored" claim is no longer true.
- **Current evidence:** M07/M08/M19/M20 (and new exterior modules) are exterior:true and are placed via resolveModuleAnchor/computeExteriorPlacement. M13 has placement:{kind:"edge",edge:"top"} but no exterior flag; layout filters it into interiorModules and places it by row cursor. No generic edge-binding record exists for non-exterior edge declarations.
- **Reproduce:** Inspect MODULES placement/exterior. Construct M13 alone: it is placed by interior row layout. Construct M07/M20: placed exterior at anchors with anchorId/anchorEdge.
- **Probe provenance:** p_14.ts / p_gapcheck.ts + source inventory
- **Master expected behaviour:** Deklarierte Edge-Position wird vom Solver honoriert (Koordinaten, Überlappung, Nahtzugaben, Exporte), oder Metadaten/Doku sagen explizit, dass es nur Deklaration ist.
- **Master fix specification:** Edge-Semantik entscheiden und implementieren (persistentes Binding + Solver + Tests für Koordinaten/Überlappung/Naht/Export) **oder** Metadaten + Architekturtext + `AGENTS.md` §7 korrigieren („nur Deklaration, keine Wirkung"). Nicht als separaten Runtime-Defekt doppelt zählen — zusammen mit F-07 tracken.
- **Master regression test:** Edge-getaggte Module: Platzierung/Koordinaten, Edge-Attachment-Semantik, Interaktion mit Free-Placement, Rotation, Nahtzugaben, Überlappung, Exporte; Differential-Export-Test (angezeigte Pattern-Geometrie vs. serialisierte SVG/PDF-Koordinaten).

### M-15 — Elastik-Basis nicht nachrechenbar (2× Nahtzugabe fehlt)

- **Priority / master status:** P2 · P2 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/modules.ts:541-553 (M04 extraMaterials); app/src/i18n/de.ts:293 (basis.elastik)
- **Verdict:** Open. The elastic amount still includes 2*seamAllowanceMm that is absent from basisValues and the displayed formula.
- **Current evidence:** Code: amount=round(loops*loopLength + 2*ctx.seamAllowanceMm + 2*elasticTailMm), while basisValues={loops,loop,reserve:2*elasticTailMm}; text is "{loops} Schlaufen × {loop} mm + {reserve} mm Reserve". The missing term is exactly 2*nz (20 mm at NZ 10).
- **Reproduce:** Construct M04 with defaults at NZ 10; evaluate amount from code and compare loops*loop+reserve from basisValues. Assert amount - displayedSum === 2*nz.
- **Probe provenance:** source inspection + formula evaluation
- **Master expected behaviour:** FR-47/Doku §2.2: `basisValues` machen Menge nachvollziehbar; §3.1: `bandLaenge = loops × loopLaenge + 2 × seamAllowance + 2 × 10`.
- **Master fix specification:** `basisValues: { loops, loop, nz: ctx.seamAllowanceMm, reserve: 2 × PRACTICE.elasticTailMm }`, String „{loops} × {loop} mm + 2 × {nz} mm NZ + {reserve} mm Reserve".
- **Master regression test:** Für alle Module mit `basisKey`/`basisValues`: Nachrechnung `f(basisValues) === amount` (i18n-Template als Formel-Vertrag, pro `basisKey` `recompute`-Map im Test) (T7).

### M-16 — Gurtband-Basis bei `anzahl > 1` nicht nachrechenbar

- **Priority / master status:** P2 · P2 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/modules.ts:703-715 (M05 extraMaterials); app/src/i18n/de.ts:294 (basis.gurtband)
- **Verdict:** Open. The basis text still reads as anzahl*umfang + 2*nz although the amount is anzahl*(umfang + 2*nz).
- **Current evidence:** For anzahl=3, umfang=70, nz=10 the amount is 270 mm. basisValues {anzahl:3,umfang:70,nz:10} with text "{anzahl} × Umfang {umfang} mm + 2 × {nz} mm Nahtzugabe" reads as 230 mm, leaving 40 mm unexplained.
- **Reproduce:** M05 with {anzahl:3,umfang:70}, NZ 10: inspect materials kind=webbing amount and t(basis.gurtband,basisValues); compare 3*(70+2*10) with 3*70+2*10.
- **Probe provenance:** source inspection + formula evaluation
- **Master expected behaviour:** `amount = anzahl × (umfang + 2×nz)` ist Code-Formel (Z. 712); Basis-Anzeige muss dieselbe Formel ausdrücken (FR-47).
- **Master fix specification:** Basis-String klammern: „3 × (70 mm + 2 × 10 mm NZ)" o. ä.; Vertragstest T7.
- **Master regression test:** T7 (siehe M-15); M05-Test mit `anzahl=3` gegen Referenzmaß.

### M-17 — PDF-`safe()` zerstört Sonderzeichen; Cover-Kappung (UX-16 Teil A)

- **Priority / master status:** P2 · P2 (P2-7) / P3 (UX-16) → Master **P2** · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/pdf.ts:22-45 (safe)
- **Verdict:** Open. safe() still replaces diameter, comparison and swap symbols with question marks rather than meaningful transliterations.
- **Current evidence:** safe("⌀ ≥ ≤ ↔ ✂") returns "? ? ? ? ?". Only arrows/multiplication/dashes have replacements; Ø, >=, <= and <-> are not produced. The separate cover truncation aspect is tracked under M-35.
- **Reproduce:** import { safe } from app/src/core/pdf.ts; assert safe("⌀ ≥ ≤ ↔") and inspect code points.
- **Probe provenance:** p_audit_collect1.ts
- **Master expected behaviour:** Maßangabe für Knöpfe behält Symbol; Cover listet alle Module oder kennzeichnet Überlauf.
- **Master fix specification:** Ersatzzeichen definieren (`⌀ → "Ø"` bzw. `"D"`, `≥ → ">="`, `≤ → "<="`, `↔ → "<->"`), Reihenfolge der `replace`-Kette prüfen. Cover-Zeile „… und N weitere Module". **Nicht** UX-16-Stripping (bricht `pdf.test.ts:96`).
- **Master regression test:** Kein `?` in PDF-Texten aus `de.ts`; PDF-Test mit 20 Modulen + Emoji-Name; `pdf.test.ts:96` (`'mein Etui ?? ?'`) bleibt grün.

### M-18 — Seitenzahl-Vertrag: PDF ist `totalPages − 1` oder mehr

- **Priority / master status:** P2 · P2 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/export.ts:341-343 (totalPages=5+tiles); app/src/core/pdf.ts buildPdf page construction
- **Verdict:** Open. HTML/totalPages and PDF still use different page models; the PDF has no glue-matrix page and long documents paginate differently.
- **Current evidence:** Validated current counts totalPages/PDF pages: schmuck 22/21, makeup 35/34, strick 37/37. totalPages counts five header pages including the glue matrix, while buildPdf emits cover/material/cutting/tiles/instructions and can add list/instruction continuation pages.
- **Reproduce:** For each template construct, call totalPages(c) and await buildPdf(c, validStrings); compare pages. Inspect buildPdf section order for absence of the glue matrix.
- **Probe provenance:** p_audit_collect1.ts (validated counts)
- **Master expected behaviour:** Gemeinsames Seitenmodell für HTML/PDF/`totalPages`; Klebematrix als Seite 4 verbindlich (`export-system.md` §3.2).
- **Master fix specification:** Gemeinsame Seitenmodell-Funktion (Abschnitte + Umbruchschätzung), die HTML, PDF und `totalPages` speist; Klebematrix auch im PDF; HTML-Anleitung in mehrere Sections aufteilen (M-47).
- **Master regression test:** `totalPages` = HTML-Sections = PDF-Seiten für schmuck/makeup/strick + Großprojekt; Klebematrix im PDF vorhanden.

### M-19 — Teilezahl = Zeilenzahl statt Stückzahl

- **Priority / master status:** P2 · P2 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/construction.ts:1775 (op.cut-pieces uses cut.length); app/src/core/export.ts cover/cut list; app/src/core/pdf.ts:387 (cut.length)
- **Verdict:** Open. Cut-piece positions are still reported instead of the sum of piece counts.
- **Current evidence:** Current rows / sum(count) / op.cut-pieces.teile: schmuck 11/14/11, makeup 13/13/13, strick 21/21/21. The PDF/HTML cover also use cut.length, so schmuck says 11 rather than 14 pieces.
- **Reproduce:** For each template: c=construct(p); compare c.pieces.filter(kind=cut).length, reduce((n,p)=>n+p.count,0), and c.operations.find(titleKey=op.cut-pieces).values.teile.
- **Probe provenance:** p_audit_collect1.ts
- **Master expected behaviour:** Überall Σ`count`; Text „Schnittteile" ggf. in „Positionen (N Stück)" trennen.
- **Master fix specification:** Überall Σ`count` verwenden (eine Hilfsfunktion).
- **Master regression test:** schmuck `op.cut-pieces` = 14; Deckblatt = 14; M02 = 5.

### M-20 — PDF-Deckblatt zählt verworfene Warnungen und druckt keine

- **Priority / master status:** P2 · P2 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/pdf.ts:392-400 (all warn findings, count only); app/src/ui/App.tsx openWarnings filter (dismissed-aware HTML path)
- **Verdict:** Open. The PDF counts dismissed warnings and still prints no warning list.
- **Current evidence:** buildPdf receives only PdfStrings and reads c.findings.filter(severity==="warn") without session.dismissed. It renders only the aggregate line "N Fehler · M Hinweise". HTML openWarnings filters with findingKey against session.dismissed and passes the actual texts.
- **Reproduce:** Dismiss a warning in store, build PDF with the same construction, and compare the cover count with the visible warning list; inspect buildPdf for a warning-list loop (none).
- **Probe provenance:** source inspection + App/PDF path comparison
- **Master expected behaviour:** „Verwerfen" wirkt im PDF; Deckblatt listet Warnungen (max. n, mit „…").
- **Master fix specification:** Dismiss-Filter zentralisieren (eine Funktion `openFindings(c, dismissed)`), PDF-Deckblatt um Liste (max. n, mit „…") ergänzen, `PdfStrings` um Warnzeilen erweitern.
- **Master regression test:** Verworfene Warnung erscheint nicht im PDF-Deckblatt; PDF enthält Warnungsliste.

### M-21 — Modulschritte sind nicht zuordenbar

- **Priority / master status:** P2 · P2 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/construction.ts:1810 (adds modul/nr); app/src/ui/operationLabel.ts:6-11 (M06-only suffix); app/src/i18n/de.ts:524
- **Verdict:** Open, partially improved. M06 operations now get a module number, side and needle-strength suffix, but all other module types still lack a module/instance discriminator. With a correctly populated side field the M06 suffix renders Rechts/Links correctly.
- **Current evidence:** operationLabel only appends instr.moduleContext when module.typeId==="M06". Two M01 operations repeat identical texts; M14 and M22 operation texts are also identical across instances. Correct fixture with side:"right" produces "... · Modul 1 · Rechts · Nadelstärke 4 mm". The earlier "right shows Links" observation came from passing the side as a string in the throwaway helper, which did not set the field.
- **Reproduce:** p=blank(); p.modules=[inst("M01","r1",{},{side:"left"}),inst("M01","r1",{},{side:"right"})]; compare operationLabel for module ops. Repeat M06 with explicit {side:"right"}.
- **Probe provenance:** p_m21verify.ts / p_final_evidence.ts
- **Master expected behaviour:** `{modul}`/`{nr}` in alle modulbezogenen `op.*`-Texte aufgenommen, z. B. „Verstärkung aufbügeln — Kanal {nr} ({modul}), {hoehe} mm …"; alternativ Instanzname in UI voranstellen.
- **Master fix specification:** `{modul}`/`{nr}` in alle modulbezogenen `op.*`-Texte aufnehmen.
- **Master regression test:** Bei ≥2 Instanzen desselben Typs müssen sich gerenderte Texte unterscheiden.

### M-22 — `seamAllowanceMm` wirkt nicht auf Modul-Randzugaben

- **Priority / master status:** P2 · P2 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/industrial.ts:174 (M06 top allowance fixed 10); app/src/core/construction.ts:1033-1044 (V-G-24 warn); app/src/core/invariants.ts:222-235 (INV-19 only enclosure)
- **Verdict:** Open. The seam rectangle can still cross the panel/spine boundary and V-G-24 remains a warning. The exact export-allowed score from the master fixture was not reproduced because this fixture also triggers V-G-05.
- **Current evidence:** M06 nadellaenge=120, paare=2, NZ 20: edgeAllowances top=10, right/bottom/left=20; seamRect.x=-10 while rect.x=10. V-G-24 remains warn {ueberstand:10,nz:20}. In the current default-radius fixture V-G-05 is also an error (radius 16,nz 20), so export is blocked; do not cite the old score 88/C/export-ok state for this fixture.
- **Reproduce:** blank base 240x200/spine20, settings.seamAllowanceMm=20, add M06 {nadellaenge:120,paare:2}; inspect edgeAllowances, seamRect, findings and evaluation. Repeat with cornerRadiusMm=0 if isolating V-G-24.
- **Probe provenance:** p_m22b.ts
- **Master expected behaviour:** Kantenzugaben aus `nz` abgeleitet (oder Oberkante als Sonderfall dokumentiert); V-G-24 bei Bund-Überschreitung `error`; INV um „`seamRect` innerhalb Panel/`netRect`" ergänzt.
- **Master fix specification:** Kantenzugaben aus `nz` ableiten (oder Oberkante bewusst als Sonderfall dokumentieren), V-G-24 bei Überschreitung des Bundbereichs auf `error` heben, INV um „`seamRect` innerhalb Panel/`netRect`" ergänzen.
- **Master regression test:** M06-Sonde: `seamRect` innerhalb Panel; V-G-24 `error` bei Bund-Kreuzung; INV-19-Test.

### M-23 — Zusammengeführte Mehrfach-Zuschnitte behalten „exakt"; I11-Min-Regel fehlt im Extra-Pfad

- **Priority / master status:** P2 · P2 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/construction.ts:1656-1690 (extraGroups merge and partial handling)
- **Verdict:** Open. Merged multi-piece extras still keep exact certainty and the extra path does not apply a certainty minimum over associated length-piece sources.
- **Current evidence:** Two M03 with ziptype=trennbar (160 mm each) yield one zipper line amount 360 mm, certainty exact, basisKey basis.summe {teile:2,summe:360}, sources [rv-band]. The partial flag only changes basisKey. Grouped length pieces minimize certainty correctly, but extra.push does not.
- **Reproduce:** blank base 400x300; two M03 {breite:160,ziptype:"trennbar"}; inspect materials.filter(kind==="zipper") for amount/certainty/basisKey/sources.
- **Probe provenance:** p_fill.ts
- **Master expected behaviour:** Code-Kommentar: „zwei Reißverschlüsse à 170 mm sind ein Kauf von 340 mm, **nicht 340 mm »exakt« in einem Zug**". Doku §2.3: exakt nur, wenn es exakt ist. Doku §2.2.1/I11: `certainty(Material) = min(certainty über alle sources)`; „estimated gewinnt immer" (T-M-13).
- **Master fix specification:** Bei `partial === true` → `certainty: 'estimated'` (oder Label „Summe" ohne exakt/geschätzt-Claim) bzw. für `spec`-Klasse `trennbar` getrennte Zeilen je Stück + `purchaseHint`. Beim `extra.push` Min-Regel über `modLengthSources`-Pieces anwenden; INV-18 erweitern.
- **Master regression test:** 2× M03 trennbar ⇒ Zeile darf nicht `certainty: 'exact'` bei zusammengeführtem `basis.summe` tragen; synthetischer Fall (Länge `'estimated'` + extra `'exact'`, gleiche `kind`) ⇒ Zeile `'estimated'` (T-M-13).

### M-24 — Material-Traceability-Vertrag gebrochen (`sources: []`)

- **Priority / master status:** P2 · P2 · CONFIRMED (Spec/Code-Gap)
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/construction.ts:1690-1705 (thread sources:[]); :1600-1622 (extras sources from length pieces only); app/src/_tests/construction.test.ts:100-103; app/src/core/invariants.ts INV-18
- **Verdict:** Open. Material provenance is still empty for thread and for extras without associated length pieces, and the test still accepts basisKey as a substitute.
- **Current evidence:** Thread is hard-coded with sources:[] and extras receive modLengthSources.get(...) ?? [] (empty for piece goods such as ring/snap/velcro). The test asserts sources.length>0 || basisKey.length>0. INV-18 checks positive finite amounts and estimated fabric/lining/thread but not non-empty sources or certainty propagation.
- **Reproduce:** construct(buildTemplate("schmuck")); list materials with sources=[]; read the test assertion; check INV-18 coverage.
- **Probe provenance:** source inspection + construction material dump
- **Master expected behaviour:** Doku §2.2.1/T-M-08: „Kein Material ohne `sources[]` — jedes Material braucht ≥ 1 Quelle (Zod-Fehler)"; Certainty = Minimum der Sources; untraceable Line = Validation Error.
- **Master fix specification:** Source-Policy für Panel-Level- und Derived-Materials (inkl. Thread) definieren; Source-Piece/Module-IDs füllen, wo sinnvoll, und bewusst projektweite Materialien explizit modellieren, wenn sie keine Piece-Source haben. Invarianten/Tests auf gewählte Policy + Certainty-Propagation erweitern. **Alternativ** Doku-Claim „every material needs a source" revidieren — explizit entscheiden.
- **Master regression test:** `sources.length > 0` für alle Zeilen (bei implementierter Variante) oder dokumentierte Ausnahmeliste; Material-Source-IDs + Certainty-Propagation für Panels, Längenmaterialien, Extras, Thread (T-M-08, T4).

### M-25 — FR-64-Einkaufshinweise fehlen; RV-Hinweis falsch für „trennbar"

- **Priority / master status:** P2 · P2 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/modules.ts:421 (M03 buy.rv), :2194 (M17 buy.rv); app/src/core/construction.ts:1697-1705 (thread no hint); app/src/i18n/de.ts:317
- **Verdict:** Open. Purchase hints remain sparse and RV hints are not specific to zipper type. M17 also uses buy.rv now, so the master statement "only M03" needs that small correction.
- **Current evidence:** purchaseHintKey is present only on M03 and M17 zipper extras and both use buy.rv ("Endlos-RV wird ab 30 cm verkauft."). M03 with ziptype=trennbar therefore gets the endless-zipper text. Elastic and thread lines have no purchaseHintKey; thread is still an amount in mm, not spools.
- **Reproduce:** grep purchaseHintKey in modules.ts; construct M03 trennbar and M04; inspect materials purchaseHintKey/spec/amount.
- **Probe provenance:** p_fill.ts + source inventory
- **Master expected behaviour:** Doku §3.1 (FR-64): `purchaseHint` „1 Packung à 3 m (Bedarf 0,154 m)"; §6.1: Nähgarn als „ca. 1 Spule"; §2.3: zip `purchaseHint` (5-cm-Stufen).
- **Master fix specification:** `purchaseHintKey` je Klasse (elastic: Packungsgröße × Bedarf; thread: Spulen ≈ `amount`/Spulenlänge); `buy.rv` spezifisch nach `ziptype`.
- **Master regression test:** Materialzeilen `elastic`/`thread` enthalten `purchaseHintKey`; M03 `trennbar` ≠ `buy.rv`-Endlos-Text.

### M-26 — Einlagen-Zuschnittplan 19,1 % ohne Hinweis; M14-Basis-Widerspruch

- **Priority / master status:** P3 · P3 · CONFIRMED (mit Teil-DISPUTED, siehe §6)
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/nesting.ts plan metrics; app/src/ui/MaterialsView.tsx (no scrap hint); M14 lengthPiece in modules.ts
- **Verdict:** Open. Low-utilization interfacing still has no scrap/remnant hint, and M14 estimated cord is still presented with the exact-construction basis text.
- **Current evidence:** strick interfacing plan: 8 pieces, used height 214 mm, utilization 19.13%, geometric waste 80.87%, meters 0.27, no hint field/consumer. M14 default produces elastic amount 250 mm, certainty estimated, basisKey basis.laenge ("Exakt aus der Konstruktion: {laenge} mm"), contradicting the badge. The two physically different elastic rows must not be merged.
- **Reproduce:** construct(buildTemplate("strick")); inspect fabricPlans.interfacing utilizationPct/geometricWastePct and MaterialsView for hint. construct M14 default; inspect elastic amount/certainty/basisKey.
- **Probe provenance:** p_area.ts / p_fill.ts
- **Master expected behaviour:** Bei Einlagen < 35 % Nutzung Hinweis „aus Resten zuschneidbar"; `coveredByExtra`-Materialien als „enthalten in" kennzeichnen; Basis-Text konsistent zum Certainty-Badge.
- **Master fix specification:** Bei Einlagen < 35 % Nutzung `hintKey: 'mat.hint.scraps'`; `M14`-Spec/Titel auf Kordel präzisieren, `basisKey` auf geschätzte Formel ändern (oder Badge auf `exakt` ändern, wenn wirklich exakt — fachlich entscheiden). **Nicht** die zwei Gummiband-Zeilen mergen.
- **Master regression test:** Konstruktionstest strick (Hint-Flag); makeup: zwei Zeilen bleiben getrennt, aber M14-Basis-Text konsistent zum Badge.

### M-27 — Import akzeptiert Parameter außerhalb Feldgrenzen

- **Priority / master status:** P2 · P2 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/project.ts:96-160 (validateProject), :26 (typeId min length); field definitions in modules.ts
- **Verdict:** Open. Import still validates numeric params only against 0..5000 plus a few generic type checks, not each field min/max/step/integer contract.
- **Current evidence:** validateProject checks finite, v<0 or v>5000 and count<1, then generic bool/enum type mismatches. It never reads f.min/f.max for length fields. Raw values such as M03 breite 79, M07 ueberlappung 19 and M18 stufenVersatz 14 pass fromFile even though fields start at 90/20/15.
- **Reproduce:** fromFile on an otherwise valid project with M03 breite=79 / M07 ueberlappung=19 / M18 stufenVersatz=14 / M06 nadellaenge=5000; compare ok=true with def.fields.
- **Probe provenance:** p_m67verify.ts + project.ts source
- **Master expected behaviour:** Import validiert je Instanz `moduleDef(typeId).fields` (min/max/Ganzzahl/Typ), meldet unbekannte Keys.
- **Master fix specification:** In `validateProject` je Instanz `moduleDef(typeId).fields` prüfen (min/max/Ganzzahl/Typ), unbekannte Keys melden; Zirkularimport vermeiden.
- **Master regression test:** `project.test.ts`: `nadellaenge` 1/59/401/5000 → `ok:false` mit Key und Grenzen; 60/400 → `ok:true`; `paare: 2.5` → `ok:false`.

### M-28 — Fehler-Badge in Tabbar in 4/5 Ansichten wirkungslos

- **Priority / master status:** P2 · P2 · CONFIRMED (Code) / Browser NOT VERIFIED
- **Audit 01 status:** **FIXED** — PR #52 (d9c1fb5), closes issue #42
- **Current locus:** app/src/ui/App.tsx:196 (global warning Sheet), :438/:444 (badge opens it); app/tests/warnings-global.spec.ts; PR #52
- **Verdict:** Fixed. The warning sheet is mounted globally in App, independent of the active view, and CI exercises all five views at mobile and desktop widths.
- **Current evidence:** Current App renders warnOpen Sheet at top level, so pattern/materials/instructions/project can open it. warnings-global.spec.ts clicks Warnungen in all five views at 390 and 1440 px. CI run 46968561331 job "Abnahmetests (Playwright)" succeeded. Local Chromium was not runnable in this sandbox (download ECONNRESET), so the fix is code- and CI-verified, not locally browser-verified.
- **Reproduce:** gh run view 46968561331 --json jobs; read App.tsx:196 and warnings-global.spec.ts; optionally run npx playwright test tests/warnings-global.spec.ts where Chromium is available.
- **Probe provenance:** CI run 46968561331 + source
- **Master expected behaviour:** Badge öffnet Fehlerliste in jeder Ansicht (oder ist außerhalb Editor deaktiviert).
- **Master fix specification:** Sheet global in `App` rendern (alle Ansichten) oder Badge außerhalb Editor deaktivieren.
- **Master regression test:** Playwright: Fehler → für View 1–5 Badge klicken → Liste sichtbar.

### M-29 — Zeile löschen entfernt alle Module ohne Rückfrage

- **Priority / master status:** P2 · P2 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/state/store.ts:1154-1164 (removeRowAction); app/src/core/project.ts:439-450 (removeRow filters modules); app/src/ui/Properties.tsx:770-778
- **Verdict:** Open. Row deletion still removes all non-exterior modules in the row immediately, with no confirmation or undo-specific affordance.
- **Current evidence:** removeRowAction only guards single-row and locked-module cases, then calls removeRow and shows toast.rowRemoved. PendingDiscard has no row variant. removeRow filters modules with that rowId (except exterior modules, which are reassigned), so a populated row is destructively deleted.
- **Reproduce:** Store with strick: call removeRowAction(firstRowId); compare module count before/after and pendingDiscard (null). Confirm no row confirmation in PendingDiscard type.
- **Probe provenance:** source inspection + p_store.ts/p_ui.ts
- **Master expected behaviour:** Bestätigung „Zeile '{name}' mit {n} Modulen löschen?" — wie bei Vorlage/Neu/Import (`pendingDiscard`).
- **Master fix specification:** `pendingDiscard` um `{ kind: 'row', rowId }` erweitern; `DiscardConfirm`-Text `proj.discardRow {name, n}`; alternativ Toast mit „Rückgängig"-Aktion.
- **Master regression test:** Store-Test (unverändert bis `confirmPendingDiscard`), Playwright „Zeile löschen" zeigt Dialog.

### M-30 — M06 mit Defaultwerten sofort fehlerhaft; kein Guard beim Einfügen

- **Priority / master status:** P2 · P2 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/state/store.ts:360-401 (addModule ignores evaluateAdd); app/src/core/modules.ts M06 defaults/validate; app/src/core/placement.ts evaluateAdd
- **Verdict:** Open. The library/addModule path still inserts default M06 into a 240x200 project without a guard, producing immediate errors.
- **Current evidence:** evaluateAdd returns verdict=blocked, allowed=false, newErrors V-G-13/V-G-14/V-M06-02, reason place.blocked.height, freeH=-34. The direct addModule path does not call it: construct with default M06 yields the same three errors plus V-G-10/V-G-07, errors=3. addModuleAt/addModuleFree can enforce only in strict mode, but the plain library path does not.
- **Reproduce:** blank 240x200; evaluateAdd(p,"M06","left") and separately use store.addModule("M06") (or construct with inst("M06","r1",{})); compare newErrors and toasts.
- **Probe provenance:** p_clean.ts / p_remain2.ts / p_ui.ts
- **Master expected behaviour:** Schlüsselmodul ist im Standardprojekt einfügbar, oder Bibliothek warnt („passt nicht in 200 mm — Etui auf ≥ 240 mm vergrößern?").
- **Master fix specification:** `evaluateAdd` vor Einfügen auswerten; bei neuen Fehlern Dialog „Trotzdem einfügen / Etui vergrößern auf X / Abbrechen" — Fix-Werte liegen bereits in `finding.fix`. „+20"-Reserve in V-M06-02 als benannte Konstante ausweisen.
- **Master regression test:** Store-Test `addModule('M06')` auf 240×200 → Hinweis-Toast oder vergrößertes Etui; Playwright Walkthrough „Nadelkanal einfügen" ohne rote Karte.

### M-31 — Export-Bytes sind zeitabhängig (T-X-13 verletzt)

- **Priority / master status:** P2 · P2 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/pdf.ts buildPdf (pdf-lib default metadata); app/src/core/project.ts toFile exportedAt; app/src/ui/App.tsx print date
- **Verdict:** Open. PDF bytes remain time-dependent.
- **Current evidence:** Two buildPdf calls for the same construction 1.2 s apart produce unequal byte arrays (length 17,972 in the current probe). No fixed CreationDate/ModDate is supplied. The earlier same-second equality does not satisfy T-X-13.
- **Reproduce:** const a=await buildPdf(c,s); await sleep(1200); const b=await buildPdf(c,s); Buffer.from(a.bytes).equals(Buffer.from(b.bytes)) === false.
- **Probe provenance:** p_audit_collect1.ts / p_verify3.ts
- **Master expected behaviour:** `export-system.md` T-X-13: „2 Exporte → identische Bytes (Pfad B)".
- **Master fix specification:** `pdf-lib`-Metadaten auf feste Werte setzen (`modDate`/`creationDate` überschreiben, `updateFieldAppearances: false`), `exportedAt` optional/`--deterministic`, Datum aus HTML entfernen oder auf `project.updatedAt` stützen.
- **Master regression test:** Byte-Gleichheit über zwei Sekunden (PDF, HTML, JSON).

### M-32 — Dateinamen weichen von Spezifikation ab

- **Priority / master status:** P2 · P2 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/export.ts:605-620 (fileName/timestampForFile); app/src/_tests/export.test.ts:175-193
- **Verdict:** Open. Download names still follow slug_base.ext and omit dimensions, form and date.
- **Current evidence:** Current outputs: fileName("Schmuck-Organizer","schnittmuster","svg")="schmuck-organizer_schnittmuster.svg"; fileName(name,"muster","pdf")="schmuck-organizer_muster.pdf". timestampForFile exists but is not used by fileName. Tests still cement the old pattern.
- **Reproduce:** Call fileName and compare with export-system.md section 4; grep timestampForFile consumers.
- **Probe provenance:** p_audit_collect1.ts + export.test.ts
- **Master expected behaviour:** Signatur `fileName(project, base, ext)` mit Maßen/Form/Datum; `-2`,`-3`-Suffix beim Download.
- **Master fix specification:** Dateinamenschema nach Spec implementieren; Tests anpassen; `-2`,`-3`-Suffix beim Download ergänzen.
- **Master regression test:** Dateiname enthält Breite×Höhe, Grundform, Datum; Test `export.test.ts:177–187` umgestellt.

### M-33 — HTML-Materialtabelle: leere Spalte, falsche Kopfzeile, Plural

- **Priority / master status:** P3 · P3 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/export.ts material table header/body (around 430-445); app/src/i18n/de.ts:550-551,579,870; app/src/core/pdf.ts plural strings
- **Verdict:** Open, partially improved. op.close-panel now has a correct singular for one module, but the HTML material table still has an empty/misassigned header and other n=1 strings remain unpluralized.
- **Current evidence:** t(op.close-panel,{module:1,nz:10}) now says "1 Modul"; {module:2} says "2 Module". Still: HTML header is Material | Masse | (empty) | Fadenlauf while body cells are label | amount | certainty | basis; t(pattern.pages,{n:1})="1 Druckseiten (A4)"; PDF summary remains "0 Fehler · 1 Hinweise".
- **Reproduce:** Call t for op.close-panel/pattern.pages and the PDF summary fixture; buildPrintHtml and inspect the material <thead> and first body row.
- **Probe provenance:** p_audit_collect1.ts + de.ts
- **Master expected behaviour:** `PrintStrings` um `certainty`/`basis` erweitert und korrekt zugeordnet; Pluralisierung für 1/≠1.
- **Master fix specification:** Kopfzeilen korrigieren; Pluralisierung für 1/≠1 (siehe auch M-49).
- **Master regression test:** HTML-Tabelle mit korrekten Köpfen; „1 Modul"/„1 Seite"/„1 Hinweis" bei n=1.

### M-34 — Invarianten-Lücken (Gating, INV-08, INV-19)

- **Priority / master status:** P3 · P3 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/invariants.ts INV-08 (no final-check edge), INV-15/16/17 (errCount===0 gates), INV-19 (enclosure only)
- **Verdict:** Open. The invariant suite still misses exactly the finish-order, error-state 2D and seam-panel-location checks identified in the master.
- **Current evidence:** INV-08 checks dependencies, close<turn and selected operation kinds, but not final-check after attach-*. Free/2D overlap and overflow checks are guarded by errCount===0. INV-19 only verifies seamRect encloses rect and allowances >=4; it does not check that seamRect lies inside the panel. Thus M-01/M-22 can coexist with invariants=[].
- **Reproduce:** Read invariant conditions; run checkConstructionInvariants on M-01, M-22 and M-57/M-58 fixtures and observe no violations.
- **Probe provenance:** p_clean.ts / p_check.ts + source
- **Master expected behaviour:** Gating entfernen (oder auf „nur wenn Fehler zu dieser Regelklasse existieren" verfeinern); INV-08 um Finish-Kante erweitern; INV-19 um Panel-Lage ergänzen.
- **Master fix specification:** Gating entfernen/verfeinern; INV-08 um „`final-check` nach allen `attach-*`" erweitern; INV-19 um „`seamRect` innerhalb Panel/`netRect`" ergänzen.
- **Master regression test:** Invarianten feuern auch bei `errCount > 0`; INV-08-Test mit Finish-Kante; INV-19-Test mit Panel-Lage.

### M-35 — PDF-Modultabelle still auf 14 Zeilen gekappt

- **Priority / master status:** P3 · P3 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/pdf.ts:403-410 (c.modules.slice(0,14), break on low y)
- **Verdict:** Open. The PDF module table is still silently capped at 14 and can also stop early on space.
- **Current evidence:** The loop is still for (const m of c.modules.slice(0,14)) with if (y < bottom+14) break. There is no ellipsis, "+N more", or continuation page for the table. HTML maps all c.modules. A 20-module fixture builds a PDF but the table source still exposes at most 14 rows.
- **Reproduce:** Construct 20 modules, build PDF, extract cover text and compare with c.modules.length; source assertion slice(0,14) suffices even without glyph extraction.
- **Probe provenance:** p_audit_collect1.ts (20-module PDF) + source
- **Master expected behaviour:** Kappung mit sichtbarem Hinweis oder Überlauf auf Folgeseite.
- **Master fix specification:** Kappung mit sichtbarem Hinweis („… und N weitere Module") oder Überlauf auf Folgeseite.
- **Master regression test:** PDF mit 20 Modulen: alle oder Hinweis + Folgeseite.

### M-36 — Regel V-G-04 ist tot

- **Priority / master status:** P3 · P3 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/evaluation.ts:259 (hasRule V-G-04); no emitter in construction/modules/forms; de.ts lacks rule.V-G-04.*
- **Verdict:** Open. V-G-04 remains a dead scoring branch with no rule implementation or translations.
- **Current evidence:** Repository-wide search for V-G-04 finds only the evaluation.ts scoring branch (and documentation). No finding can set it, and no rule.V-G-04.title/detail keys exist.
- **Reproduce:** grep -R "V-G-04" app/src; assert only evaluation.ts; evaluate a project and confirm no V-G-04 finding can be produced.
- **Probe provenance:** source inventory
- **Master expected behaviour:** V-G-04 implementieren (Keys + Test) **oder** Referenz + Doku-Zeile entfernen; Test, dass jede in `evaluation.ts` referenzierte Rule-ID Texte hat.
- **Master fix specification:** Branch entfernen oder beabsichtigte Regel restaurieren + Scoring-Test; bewusst retired/schema-only Rules separat dokumentieren.
- **Master regression test:** i18n-Test über `RULE_IDS` aus `evaluation.ts`; Rule-to-Evaluation-Coverage-Test (jede Scoring-Rule wird emittiert oder explizit retired).

### M-37 — `t()`-Fallback still; Hardcoded Deutsch; Kürzel inkonsistent

- **Priority / master status:** P3 · P3 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/i18n/de.ts:1906-1915 (silent t fallback); app/src/ui/Properties.tsx:670; app/src/core/pdf.ts hard-coded German; app/src/ui/ShortcutsModal.tsx:9 vs App.tsx:248-249
- **Verdict:** Open, with isolated fixes elsewhere. Missing keys still fall back silently, some German strings bypass i18n, and shortcut labels remain platform-inconsistent.
- **Current evidence:** t("definitely.missing.key") returns "definitely.missing.key" with no dev warning. Properties still hard-codes "Kein eigenes Zuschnittteil (nur Längenmaterial).". PDF contains hard-coded Material/Zuschnitt/Anleitung/Fortsetzung/Klebekante/Fadenlauf/Modul-Auslegung/Alle Prüfungen bestanden. ShortcutsModal says Strg+Z while topbar title says ⌘Z. PR #52 fixed the separate raw fix-label issue, not this systemic finding.
- **Reproduce:** Call t on a missing key and inspect console (no warning); grep hard-coded strings; compare shortcut labels.
- **Probe provenance:** p_audit_collect1.ts + source inventory
- **Master expected behaviour:** Dev-`console.warn` in `t()`; L641 → `t()`; Kürzel plattformabhängig; Abschnittstitel in `PdfStrings` aufnehmen.
- **Master fix specification:** Dev-Warn in `t()`; L641 → `t()`; Kürzel plattformabhängig; dynamischer i18n-Test (probe4 als Vorlage); Abschnittstitel in `PdfStrings`.
- **Master regression test:** `i18n-dynamic.test.ts` über `MODULES × fields × options`.

### M-38 — Import mit unbekanntem `typeId` (DISPUTED — nur 1-Zeichen-Fall real)

- **Priority / master status:** P3 · P3 · **DISPUTED** (Master-Korrektur, siehe §6)
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/project.ts:26 (typeId min 2), :134-139 (custom unknown typeId check)
- **Verdict:** Open only as the narrowed one-character case identified by the master. Unknown multi-character type ids already get the correct German message; the generic min-length message still bypasses the custom path.
- **Current evidence:** fromFile with typeId M99 returns path modules.<id>.typeId and "Unbekannter Modultyp M99." M22 is valid (27 modules now exist), and M01 with stale params round-trips. typeId X returns Zod "Too small: expected string to have >=2 characters" at modules.0.typeId, not the custom unknown-type message.
- **Reproduce:** Take a valid template object, replace modules[0].typeId with X/M22/M99, call fromFile, and compare ok/issues.
- **Probe provenance:** p_m38.ts
- **Master expected behaviour:** `typeId` vor Schemaprüfung separat prüfen; `appVersion` vergleichen; Meldung enthält `M22`, nicht `rowId`.
- **Master fix specification:** `typeId` vor Schemaprüfung separat prüfen.
- **Master regression test:** Meldung enthält `M22`, nicht `rowId`.

### M-39 — X/Y-Positionsfelder akzeptieren 0 mm trotz Nutzrand 10 mm

- **Priority / master status:** P3 · P3 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/ui/Properties.tsx:404,415 (X/Y min=0); app/src/core/practice.ts edgeMarginMm=10; store.moveFree validation
- **Verdict:** Open. X/Y fields still advertise 0 mm even though free placement rejects positions inside the 10 mm edge margin.
- **Current evidence:** Both NumberFields use min={0}; there is no PRACTICE.edgeMarginMm binding. The moveFree path can reject the committed 0 with blocked/toast, leaving the field and accepted model positions inconsistent.
- **Reproduce:** Read NumberField min props; enter 0 in X for a free module, commit, and compare displayed value with moveFree result and PRACTICE.edgeMarginMm.
- **Probe provenance:** source inspection + prior moveFree probe
- **Master expected behaviour:** `min={PRACTICE.edgeMarginMm}`.
- **Master fix specification:** `min={PRACTICE.edgeMarginMm}`.
- **Master regression test:** NumberField X: Commit 0 → dargestellt 10.

### M-40 — Dismiss verpufft bei jeder 1-mm-Änderung

- **Priority / master status:** P3 · P3 · CONFIRMED (Code)
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/fixes.ts:48-49 (findingKey includes JSON values); app/src/ui/Warnings.tsx dismiss; app/src/state/store.ts dismiss
- **Verdict:** Open. Dismiss identity still changes whenever any finding value changes.
- **Current evidence:** findingKey = ruleId|subject.kind|subject.id|JSON.stringify(values). A 1 mm parameter change can alter breite/frei/teil values, producing a new key and resurrecting the dismissed warning.
- **Reproduce:** Dismiss a finding, change a parameter by 1 mm, reconstruct, and compare findingKey before/after.
- **Probe provenance:** source inspection + finding-key probe
- **Master expected behaviour:** `dismissKey(f) = ruleId|subject|id` ohne `values` für `session.dismissed`.
- **Master fix specification:** Dismiss-Key ohne `values` (siehe Soll).
- **Master regression test:** Dismiss → Parameter ±1 → bleibt versteckt.

### M-41 — Playwright-Gate ist weich

- **Priority / master status:** P3 · P3 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/playwright.config.ts:7 (retries: process.env.CI ? 1 : 0)
- **Verdict:** Open. CI still accepts a test that fails once and passes on retry.
- **Current evidence:** The gate config is unchanged: one retry in CI, zero locally, workers=1 and fullyParallel=false. A first-attempt failure can therefore be reported as a pass.
- **Reproduce:** Read playwright.config.ts or run npx playwright test --list and inspect effective config in CI.
- **Probe provenance:** source inspection
- **Master expected behaviour:** `retries: 0` im Gate-Job; Nightly-Job mit Retries zur Flaky-Analyse.
- **Master fix specification:** Retries im Gate auf 0; Nightly mit Retries.
- **Master regression test:** CI-Gate-Job mit `retries: 0`.

### M-42 — Anleitungs-Checkliste bleibt nach Modelländerungen „abgehakt"

- **Priority / master status:** P3 · P3 · SUSPECTED
- **Audit 01 status:** **SUSPECTED**
- **Current locus:** app/src/ui/InstructionsView.tsx:14-25 (localStorage key only project id), :48 (done by op.id)
- **Verdict:** Suspected, not browser-executed. Checklist state remains keyed only by project id and operation id, not projectHash or the current operation set/content.
- **Current evidence:** loadDoneSteps uses sew:steps-done:<projectId>; toggle stores op.id. Operations often keep ids while values/text change, and removed modules leave stale ids. doneCount counts current operations whose id exists in the set. No component/browser test was run for this session.
- **Reproduce:** Component test: check a step, change module parameters or replace operations while keeping project.id/op.id, remount InstructionsView, and inspect doneCount/localStorage.
- **Probe provenance:** source inspection only
- **Master expected behaviour:** Fortschritt an `projectHash` bzw. Menge der `op.id` binden; bei Abweichung zurücksetzen.
- **Master fix specification:** Fortschritt an `projectHash`/`op.id`-Menge binden; bei Abweichung zurücksetzen.
- **Master regression test:** Komponententest: Step-Liste ändert sich → Fortschritt 0 %.

### M-43 — Bibliothek speichert still maximal 30 Projekte

- **Priority / master status:** P3 · P3 · CONFIRMED (Code)
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/project.ts:537-540 (saveToLibrary slices 0..30 and returns boolean)
- **Verdict:** Open. The library still silently drops everything beyond 30 projects and the API cannot report the dropped item.
- **Current evidence:** Saving 35 projects and loadLibrary returns 30 (first P34, last P5 in the probe). saveToLibrary returns boolean only and writes list.slice(0,30); the store toast has no dropped-project information.
- **Reproduce:** for i=0..34 saveToLibrary({...p,id:`p${i}`,name:`P${i}`}); loadLibrary().length===30; inspect return type and toast.
- **Probe provenance:** p_last3.ts
- **Master expected behaviour:** `saveToLibrary` liefert `{ ok, dropped? }`; Toast nennt entferntes Projekt.
- **Master fix specification:** Rückgabewert + Toast mit `dropped`-Info.
- **Master regression test:** 31× `saveToLibrary` → 30 Einträge, `dropped.id === erster`.

### M-44 — „Alle beheben"-Toast verschweigt verbleibende Fehler

- **Priority / master status:** P3 · P3 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/state/store.ts:1109-1141 (applyAllFixes), :1133-1140 (fixedAll toast)
- **Verdict:** Open. applyAllFixes still checks only project hashes while applying and always reports success with the number applied, not remaining errors/warnings.
- **Current evidence:** 20 default M06 improve from 62 errors/2 warnings to zero with five fixes (control). 20 M01 110x110 on 240x200 go from 21 errors/2 warnings to 21 errors/1 warning after two fixes; 22 findings remain while the toast says "2 Probleme automatisch behoben." No revalidation of the original finding is performed.
- **Reproduce:** Store fixture with 20 M01 {breite:110,hoehe:110} on 240x200; call applyAllFixes(); compare before/after metrics and toast text.
- **Probe provenance:** p_m44.ts
- **Master expected behaviour:** Toast `warn.fixedAllRemaining { n, errors, warns }`.
- **Master fix specification:** Toast mit Restzahl (Errors/Warns getrennt).
- **Master regression test:** Toast-Text enthält Restzahl.

### M-45 — Drag-Preview: komplette Konstruktion pro Pointer-Move

- **Priority / master status:** P3 · P3 · CONFIRMED (Node) / Browser NOT VERIFIED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/placement.ts evaluateMoveFree/evaluateAdd (construct candidate per call); app/src/ui/Canvas.tsx drag path
- **Verdict:** Open. Move preview still performs full construction/evaluation per pointer move. Node cost exceeds a 60 fps frame budget in the 24-module fixture; actual browser FPS remains unverified.
- **Current evidence:** Current 24-module Node probe: evaluateMoveFree average 18.96 ms/call (other session runs 18.96-37.59 ms), before React rendering. strick construct alone averages about 5.44 ms. No browser Performance trace was possible because local Chromium is blocked.
- **Reproduce:** Create 24 free M01 modules, warm evaluateMoveFree, time 8-10 calls; optionally record browser FPS in a real browser.
- **Probe provenance:** p_audit_collect2.ts / p_area.ts
- **Master expected behaviour:** Während Drag nur Kollision/Rand prüfen, volle Bewertung bei Drag-Ende oder gedrosselt (≤ 80 ms); `construct` für Kandidaten memoisieren.
- **Master fix specification:** Drosselung/Memoisierung (siehe Soll).
- **Master regression test:** Benchmark `evaluateMoveFree` < 16 ms bei 24 Modulen.

### M-46 — Eckenradius > h/2 bleibt im Modell, nur beim Rendern geklemmt

- **Priority / master status:** P3 · P3 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/construction.ts panel radius assignment; app/src/core/geometry.ts roundedRectPath clamps radius at render time
- **Verdict:** Open. The model still retains a radius larger than half the piece height; only rendering clamps it.
- **Current evidence:** Base 300x80, cornerRadiusMm=60: panel-aussen h=100 and radius=60 while render clamp is min(60,min(w,h)/2)=50. Base 300x100: panel h=120, clamp=60. V-G-03 remains a warning and the property value stays 60.
- **Reproduce:** blank base height 80/100 with cornerRadiusMm 60; inspect pieces.find(id=panel-aussen).radius and compute min(radius,w/2,h/2).
- **Probe provenance:** p_final_evidence.ts / p_miscverify.ts
- **Master expected behaviour:** Radius beim Erzeugen der Teile klemmen und im Finding effektiven Wert nennen.
- **Master fix specification:** Radius beim Erzeugen klemmen; Finding nennt effektiven Wert.
- **Master regression test:** Teil mit `cornerRadiusMm > h/2`: `piece.radius ≤ h/2`, Finding mit effektivem Wert.

### M-47 — HTML-Anleitung ist eine einzige Section

- **Priority / master status:** P3 · P3 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/export.ts buildPrintHtml final instructions section (single <ol class="steps">)
- **Verdict:** Open. All instructions are still rendered into one HTML section, so totalPages counts one instruction page regardless of printed fragmentation.
- **Current evidence:** buildPrintHtml pushes exactly one section for instructions with the complete <ol>. There is no chunking/continuation heading. CSS may fragment it when printed, but without the PDF-style continuation headers.
- **Reproduce:** buildPrintHtml for strick and a >50-operation project; count sections containing class="steps" (1) and compare with the instruction length.
- **Probe provenance:** source inspection + p_audit_collect1.ts
- **Master expected behaviour:** Schritte in Häppchen à ~40 Zeilen auf mehrere Sections verteilen (gemeinsame Funktion mit PDF-Seitenmodell).
- **Master fix specification:** Schritte in Häppchen verteilen (gemeinsame Funktion mit PDF).
- **Master regression test:** HTML-Sections = `totalPages`-Beitrag der Anleitung; Folgeseiten mit Header.

### M-48 — Toter Code / Vertragsdrift

- **Priority / master status:** P3 · P3 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/practice.ts:40 (PRACTICE.stitchLengthMm); app/src/core/industrial.ts stitchLengthMm used in UI; modules/forms dependsOn arrays; construction.ts buildOperations ignores them
- **Verdict:** Open. The dead PRACTICE.stitchLengthMm remains, and operation dependsOn declarations are still not consumed by buildOperations.
- **Current evidence:** PRACTICE.stitchLengthMm has no consumer; the industrial per-module stitchLengthMm is a different field and is used in App/Instructions/Pattern/Properties. There are 95 dependsOn:[] declarations (77 in modules.ts, 18 in forms.ts) and buildOperations assigns deps:[cutId] instead of reading them.
- **Reproduce:** grep -R "stitchLengthMm" and "dependsOn" app/src; count empty declarations; inspect buildOperations deps assignment.
- **Probe provenance:** source inventory
- **Master expected behaviour:** Entweder verwenden oder Kommentar/Vertrag korrigieren; `dependsOn`-Vertrag „`press → stitch-saum` erzwingt der Graph" gilt für Module oder wird gestrichen.
- **Master fix specification:** Toten Code entfernen oder Vertrag korrigieren; `dependsOn` entweder einbinden oder aus Doku streichen.
- **Master regression test:** Kein ungenutztes `PRACTICE`-Feld ohne Doku-Hinweis; `dependsOn`-Vertragstest.

### M-49 — Grammatik/Plural in Exporttexten

- **Priority / master status:** P3 · P3 · CONFIRMED
- **Audit 01 status:** **DUPLICATE** of M-33
- **Current locus:** Same residual pluralization surface as M-33; app/src/i18n/de.ts:550-551,579,870; app/src/core/pdf.ts
- **Verdict:** Duplicate of M-33 for the remaining work. The close-panel singular has been fixed, while "1 Druckseiten" and "1 Hinweise" are the residual M-33 pluralization cases.
- **Current evidence:** M-33 and M-49 share the same strings and fix location. Current singular close-panel works; n=1 page/warning strings are still wrong. Tracking them separately would double-count one remediation item.
- **Reproduce:** Use M-33 reproduction: t(pattern.pages,{n:1}), PDF summary with one warning, t(op.close-panel,{module:1,nz:10}).
- **Probe provenance:** p_audit_collect1.ts + de.ts
- **Master expected behaviour:** Pluralisierung für 1/≠1.
- **Master fix specification:** Plural-Helfer für 1/≠1.
- **Master regression test:** n=1 → Singular, n≠1 → Plural (siehe M-33).

### M-50 — „Fläche exakt" ist Bounding-Box, nicht Kontur (T-M-07)

- **Priority / master status:** P3 · P3 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/construction.ts:1574-1584 (areaMm2=sum w*h*count); app/src/core/nesting.ts:2001 (pieceAreaMm2=sum contourAreaMm2)
- **Verdict:** Open. Material area and plan contour area still use different definitions and are not tied by a test.
- **Current evidence:** schmuck fabric amount=0.1999 m2 (bounding-box sum) while fabricPlan.pieceAreaMm2=199652.25 mm2=0.19965225 m2 (rounded-corner contour). Difference is 247.75 mm2. Both are presented as exact/derived values.
- **Reproduce:** c=construct(buildTemplate("schmuck")); compare fabric.amount*1e6 with c.fabricPlan.pieceAreaMm2.
- **Probe provenance:** p_geom.ts / p_area.ts
- **Master expected behaviour:** Doku §4.2 „Stufe 1 FLÄCHE (exakt)"; T-M-07: `Σ Fläche(Teile) = areaMm2 je Material`, exakt.
- **Master fix specification:** Eine Quelle wählen (`contourAreaMm2`), T-M-07 als Test; fachlich entscheiden, ob Zuschnitt-Bounding-Box oder reale Stofffläche gemeint ist.
- **Master regression test:** T-M-07: `material.amount*1e6 === plan.pieceAreaMm2` (nach Klarstellung) (T3).

### M-51 — Nicht-Monotonie: +1 Teil kann Stoffhöhe/Meter SENKEN (T-M-12)

- **Priority / master status:** P3 · P3 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/nesting.ts nestPieces tournament; app/src/_tests/construction.test.ts P-07 only checks fabricAreaM2
- **Verdict:** Open. Adding a piece can still reduce used height and purchase meters because a different tournament layout wins.
- **Current evidence:** Exact master counterexample reproduced: pieces [268x129x3,164x324x3,254x253x1,42x342x2] on 1100 mm/gap5 use 476 mm and 0.59 m; adding 197x311 gives 458 mm and 0.56 m. Both plans are valid. P-07 still checks only area, not meters.
- **Reproduce:** nestPieces(base,{fabricWidthMm:1100,gapMm:5}) versus nestPieces([...base,extra],same); compare usedHeightMm/meters/valid.
- **Probe provenance:** p_m51.ts / p_39_55.ts
- **Master expected behaviour:** Doku §7 T-M-12 (Monotonie-Eigenschaft bei +1 Modul); Test „mehr Module → nicht weniger Stoff".
- **Master fix specification:** Entweder Monotonie garantieren (Mindesthöhe über Teilmenge) oder Doku strecken („heuristisch, nicht monoton"); Property-Test mit Fix-Seeds.
- **Master regression test:** Property: für jedes Projekt P und Teil t: `meters(P+t) ≥ meters(P)` — oder dokumentierter Verzicht + Stabilitätstest (T5).

### M-52 — Garn-Basis „Nahtlänge" ist Zuschnitt-Umfang; M05 ohne Überlappung

- **Priority / master status:** P3 · P3 · PARTLY CONFIRMED / NOT VERIFIED
- **Audit 01 status:** **SUSPECTED**
- **Current locus:** app/src/core/construction.ts:1690-1705 (seamLength = cut-rectangle perimeter); app/src/i18n/de.ts:315; app/src/core/modules.ts M05 pieces/draw/operations
- **Verdict:** Suspected for the physical M05 length question; the labelling/model mismatch is confirmed. The thread basis still calls cut perimeter "Nahtlänge", and M05 still has no separate overlap term while its drawing shows a button.
- **Current evidence:** seamLength sums 2*(w+h)*count over cut rectangles including seam allowance. M05 band length is umfang+2*nz, certainty exact, count=anzahl; no ueberlappung field is used. draw renders a button circle while operations/extra materials implement a plain webbing loop. Whether umfang includes the physical button overlap requires a sewn prototype and remains NOT VERIFIED.
- **Reproduce:** Inspect seamLength and M05 pieces/draw/extraMaterials. For a physical verdict, sew M05 at representative umfang/bandbreite and compare required strap length.
- **Probe provenance:** source inspection; physical test outstanding
- **Master expected behaviour:** Basis-Beschriftung nennt tatsächlich zugrunde gelegte Größe; M05-Schlaufenlänge inkl. Verschluss-Überlappung (Doku §3.2 rechnet mit `ueberlappung`).
- **Master fix specification:** Basis-Text „Umfang der Zuschnitte" o. ä.; M05: Feld `ueberlappung` (wie M07) oder Doku-Definition von „umfang" schärfen; Draw/Header vs. Pieces angleichen.
- **Master regression test:** M05-Test mit Knopfverschluss gegen Referenzmaß aus Testnähung (NOT VERIFIED bis dahin).

### M-53 — V-G-20 vergleicht gegen 900 statt nutzbarer 882 mm

- **Priority / master status:** P3 · P3 · SUSPECTED (latent)
- **Audit 01 status:** **SUSPECTED**
- **Current locus:** app/src/core/construction.ts:1905 (compares pc.w > PRACTICE.interfacingWidthMm=900); nesting plans use usable 882
- **Verdict:** Suspected/latent. V-G-20 still compares against 900 mm instead of the interfacing plan usable width 882 mm. No current module reaches the 883-900 mm gap.
- **Current evidence:** Current template interfacing/batting plans all report usableWidthMm=882 and oversizedPieceIds=[]. V-G-20 remains a raw width>900 check. A hypothetical 885 mm interfacing piece would be isolated in the plan without a V-G-20 finding, but no current fixture produces one.
- **Reproduce:** Read the V-G-20 condition and computeFabricBounds(900).usableWidthMm; create a synthetic 885 mm interfacing piece to demonstrate the missing finding.
- **Probe provenance:** p_m22b.ts / p_last3.ts + source
- **Master expected behaviour:** Oversized-Erkennung für Einlage/Vlies gegen nutzbare Breite des Einlagen-Plans (900 × 0,98 = 882).
- **Master fix specification:** `matPlan.oversizedPieceIds` analog V-G-12 für `interfacing/batting/vinyl` nutzen.
- **Master regression test:** Einlageteil 885 mm breit ⇒ Finding vorhanden.

### M-54 — Doku-Zusammenfassung „Gesamtfläche · Verschnitt %" fehlt im UI

- **Priority / master status:** P3 · P3 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/i18n/de.ts:558,564 (mat.tab.total / mat.tab.planHint); app/src/ui/MaterialsView.tsx no consumer
- **Verdict:** Open. The documented total-area/waste summary is still absent from the material tab and the two i18n keys remain unused.
- **Current evidence:** grep finds mat.tab.total and mat.tab.planHint only in de.ts. MaterialsView renders the material table, plan and cut list but no summary using plan.utilizationPct/geometricWastePct/wastePct.
- **Reproduce:** grep -R "mat.tab.total\|mat.tab.planHint" app/src --exclude-dir=_tests; inspect MaterialsView render tree.
- **Probe provenance:** source inventory
- **Master expected behaviour:** Doku §6.1 Schlusszeile „Gesamtfläche Zuschnitt: 0,071 m² · Verschnitt: ca. 18 %".
- **Master fix specification:** Summenzeile in `MaterialsView` ergänzen (nutzt `plan.utilizationPct`/`geometricWastePct` + `wastePct`).
- **Master regression test:** Material-Tab enthält Summenzeile mit Plan-Metriken.

### M-55 — `rawMeters` rundet nach oben (Doku: `round2`)

- **Priority / master status:** P3 · P3 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/nesting.ts:2008-2012 (rawMeters/meters/reserveMeters)
- **Verdict:** Open. rawMeters is still rounded up to centimetres and reserveMeters is the difference of rounded values, contrary to the documented round2 formula.
- **Current evidence:** usedHeight=100 mm, waste=22%: raw=0.10, meters=0.13, reserve=0.03. usedHeight=220 mm: raw=0.22, meters=0.27, reserve=0.05 (22% of 0.22=0.048). Current values match the master; this is a conservative docs/implementation mismatch.
- **Reproduce:** nestPieces with used height 100 and 220 at wastePct 22; compare rawMeters/meters/reserveMeters with round2 formulas.
- **Probe provenance:** p_39_55.ts
- **Master expected behaviour:** Doku §4.3: `rawMeters = round2(usedHeightMm/1000)`; `reserveMeters = round2(meters − rawMeters)`.
- **Master fix specification:** Doku angleichen (Ceil dokumentieren) oder Rundung an Doku anpassen.
- **Master regression test:** Rundungs-Test `rawMeters/meters/reserveMeters` für exemplarische Höhen (0,005-m-Raster).

### M-56 — Dokumentation vs. Code driftet (Testzahlen, Verschnitt, V-G-11, Lint, L-8)

- **Priority / master status:** P3 · P3 · CONFIRMED
- **Audit 01 status:** **OPEN**
- **Current locus:** AGENTS.md, docs/PHASE-3.md, docs/engineering/*.md, docs/quality/README.md versus current code/tests
- **Verdict:** Open. Documentation drift persists across test counts, rule inventory, waste policy and claimed enforcement.
- **Current evidence:** Examples: docs/quality/README.md still says 255 tests/9 files while the current baseline is 613/36; PHASE-3 still lists V-G-11 as missing although construction.ts emits it; material-calculation still discusses 10%/5% reserve while PRACTICE.fabricWastePct=22; construction-rules enumerates far fewer rules than the current 123 V-G/V-M IDs. M-04 itself is fixed, but the broader documentation reconciliation is not.
- **Reproduce:** Compare documented counts/rule lists/waste values with package test output, grep V-G-11 and count rule IDs in core, and read PRACTICE.fabricWastePct.
- **Probe provenance:** source/documentation inventory + baseline
- **Master expected behaviour:** Autoritative Dokumente auf aktuelle Practice aktualisieren, Begründung für 22 % und Purchase-Rounding dokumentieren, Lint-/Build-Checks hinzufügen oder Enforcement-Claims auf Aspirationen downgraden; Zahlen per Skript erzeugen oder entfernen; Lückenliste gegen `grep ruleId` prüfen.
- **Master fix specification:** Doku angleichen oder Faktor kalibrieren (Testnähung N1); Doku-Paritäts-Check (analog `i18n-completeness`): `material-calculation.md`-Werte gegen `PRACTICE`.
- **Master regression test:** Doku-Paritäts-Check; Testzahlen konsistent (Skript-generiert).

### M-57 — M01 `inhaltTiefe` verbreitert das Netz, nicht das Footprint (P0)

- **Priority / master status:** P0 · P0 · CONFIRMED (GP-Audit + Master-Probe 2026-11-30)
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/modules.ts M01 width/height vs pieces (inhaltTiefe increases cutNetW only)
- **Verdict:** Open, P0. Footprint and cut/net geometry still diverge, allowing physically overlapping pieces with export allowed.
- **Current evidence:** Two free M01 70x70/inhaltTiefe=25 at x=10 and x=80: rects remain 70x70 at 10/80, but cut pieces are 115x100 with net 95x70. Findings only V-G-10 and V-G-23, errors=0, score 86/C, canExport.ok=true, invariants=[]. The 25 mm physical overlap is not an error.
- **Reproduce:** blank base 400x300; two M01 {breite:70,hoehe:70,inhaltTiefe:25} at x=10/80,y=10; compare modules.rect, pieces netW/netH, findings, evaluation and invariants.
- **Probe provenance:** p_clean.ts / p_check.ts
- **Master expected behaviour:** Die nutzbare Fachbreite `inhaltTiefe` ist Teil des Moduls — Layout, Kollisionsprüfung, Regeln und Nahtfeld sehen dieselbe Breite wie der Zuschnittplan.
- **Master fix specification:** `width()` liefert das Netz — entweder (a) `width = breite + inhaltTiefe` (Layout reserviert die Tiefe) oder (b) `inhaltTiefe` als Falte/Boden modellieren statt als Breite. Zusätzlich Invariante + Regel: `netW > rect.w` ⇒ `error` (Test T-1).
- **Master regression test:** Property über alle 21 Module und Feldextreme: `für jedes p in pieces(): p.netW ≤ occupied.width + 0.5 && p.netH ≤ occupied.height + 0.5`; konkreter Fall „zwei M01 mit inhaltTiefe 25 → `V-G-21` oder neue Regel `V-M01-06`".

### M-58 — M04: Footprint 26 mm, Stoffteil 40 mm; Zeilenkollision unsichtbar (P0)

- **Priority / master status:** P0 · P0 · CONFIRMED (GP-Audit + Master-Probe 2026-11-30)
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/modules.ts M04 carrierNetH=max(40,bandbreite+28) vs parametric carrierHeightMm=max(26,bandbreite+14) and V-M04-04 uses parametric height
- **Verdict:** Open, P0. The M04 reserved row height is still much smaller than the fabric piece, so adjacent rows can overlap physically without an error.
- **Current evidence:** Two default M04 in two rows: rects 140x26 at y=10 and y=36; elastik-traeger cut 160x60/net 140x40. Findings only V-G-10, errors=0, score 89/B, canExport.ok=true, invariants=[]. A 40 mm net sits in a 26 mm footprint.
- **Reproduce:** blank base 300x132 with two rows; M04 defaults one per row; compare rect heights with elastik-traeger netH, findings and invariants.
- **Probe provenance:** p_clean.ts / p_audit_collect2.ts
- **Master expected behaviour:** Eine Single-Source-Funktion `carrierGeometry(p)` (Bauhöhe = Netz + 2·NZ), benutzt von `width/height`, `pieces`, `parametric.ts` und `V-M04-04`.
- **Master fix specification:** `carrierGeometry(p)` als Single Source; `width/height`, `pieces`, `parametric`, `V-M04-04` daraus speisen; Regel auf `cutH > rowRoom` verschärfen.
- **Master regression test:** „zwei M04 in zwei Zeilen → `V-M04-04`": `expect(c.findings.some(f => f.ruleId === 'V-M04-04')).toBe(true)` bei `baseHeight = 2·(26+10)`.

### M-59 — Faltkante und Netzkasten widersprechen sich (alle 6 Faltteile)

- **Priority / master status:** P1 · P1 · CONFIRMED (GP-Audit, Code-Lektüre)
- **Audit 01 status:** **OPEN**
- **Current locus:** modules.ts M01/M02/M07/M08/M09/M20 pieces: foldEdge set while netRect starts one seam allowance (or more) away from the fold
- **Verdict:** Open. Fold edge and net box still disagree for all six folded constructions.
- **Current evidence:** Current distance from fold to net edge: M01 top 20 mm (cut 90x100/net 70x70), M02 bottom 10 mm (140x110/net 120x80), M07 left 10 mm (70x240/net 50x220), M08 left 10 mm (72x110/net 52x90), M09 bottom 10 mm (183x62/net 163x42), M20 left 10 mm (64x235/net 44x215).
- **Reproduce:** For each listed module at defaults, inspect the main cut piece foldEdge and netRect; compute distance from the named fold to the corresponding netRect edge.
- **Probe provenance:** p_final_evidence.ts
- **Master expected behaviour:** An einer Bruchkante liegt die Nählinie **an** der Faltkante (Fertigmaß); ein doppelter Bruch ist im Modell darstellbar (`foldAtMm` / `fold: 'edge' | 'center'`).
- **Master fix specification:** `foldEdge` semantisch festlegen: Netz beginnt an der Faltkante, zweite Lage gespiegelt → `netX/netY = 0` an der Faltseite, Netzbreite = eine Lage; Mittelfalten als neues Datenfeld `foldAtMm`; Druck: Faltlinie an `foldAt`, Nählinie separat.
- **Master regression test:** `∀ Teile mit foldEdge ≠ none: Abstand(Netzkante, Faltlinie) === 0` und `netW === fertige Breite` (aus `i18n`/`summary`).

### M-60 — M02: der 10-mm-Umschlag liegt geometrisch oben, die Anweisung bügelt unten

- **Priority / master status:** P1 · P1 · CONFIRMED (GP-Audit, Code-Lektüre)
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/modules.ts M02 pieces netY=10+nz and operations op.press-bottom; app/src/i18n/de.ts op.press-bottom
- **Verdict:** Open. The extra 10 mm hem allowance is still at the top while the instruction says to press the bottom edge.
- **Current evidence:** M02 default at NZ10: main cut 140x110, net 120x80, netY=20 -> top margin 20, bottom margin 10, yet op.press-bottom {umschlag:10}. Across NZ 4/10/20 top margins are 14/20/30 and bottom margins 4/10/20. The instruction and geometry remain on opposite edges.
- **Reproduce:** blank M02 default at NZ 4/10/20; inspect main piece cut/net/netY and operation titleKey; compute top=netY and bottom=cut.h-netY-netH.
- **Probe provenance:** p_final_evidence.ts / p_geom.ts
- **Master expected behaviour:** Der zusätzliche Materialzuschlag (Umschlag) liegt auf derselben Seite wie die bügelnde Operation; das Teil ist unten ausführbar mit NZ = 10 und 10-mm-Umschlag plus Bruchkante.
- **Master fix specification:** Entweder `netY: mm(nz)` (Umschlag unten) oder Operation auf `op.press-top` mit `umschlag: 10`; danach Test, der `netY`/`foldEdge` gegen die Operations-`titleKey`-Familie prüft (`press-bottom` ⇒ Mehrmaterial unten).
- **Master regression test:** „M02: `cut.h − netY − netH === nz` und die Operation mit `umschlag > 0` liegt auf derselben Seite wie der Mehrzuschlag."

### M-61 — `Schnitt = Netz + 2·NZ` auf der y-Achse verletzt; magische Zuschläge

- **Priority / master status:** P1 · P1 · CONFIRMED (GP-Audit, Code-Lektüre)
- **Audit 01 status:** **OPEN**
- **Current locus:** modules.ts M01 (+saumbreite), M02 (+10), M12 (+20 Beleg), M18 (+10 per tier); geometry-engine.md section 6.1 claims uniform 2*NZ
- **Verdict:** Open. The y-axis cut allowance still exceeds 2*NZ by undeclared fixed amounts.
- **Current evidence:** At NZ10 the extra y beyond net+2*NZ is 10 mm for M01, 10 mm for M02, 20 mm for M12 and 10 mm for M18. The values are constant rather than scaling with NZ and are not represented by an extraEdge data field.
- **Reproduce:** Construct M01/M02/M12/M18 at NZ 4/10/20; for each main cut piece compute h-netH-2*NZ and compare across NZ.
- **Probe provenance:** p_geom.ts / p_audit_collect2.ts
- **Master expected behaviour:** Der Gesamt-Zuschlag eines Teils ist ausdeklariert (`extraEdge: { side, mm, reasonKey }`) und stammt aus echten Parametern (`saumbreite`, `belegHoehe`, `umschlag`); Doku §6.1 beschreibt die y-Ausnahme korrekt.
- **Master fix specification:** Feld `extraEdge: { side, mm, reasonKey }` in `PieceSpec`, gefüllt aus echten Parametern; §6.1 nachziehen; `seamRect` daraus ableiten (schließt GP-03 strukturell).
- **Master regression test:** Property: `cutW − netW ∈ {2·nz} ∪ {deklarierte extraEdge}`; „bei NZ 4/10/20 wächst der Überstand linear mit NZ".

### M-62 — Zwei Kapazitätsmodelle: `V-M04-01`-Fehler bei `capacity.fits = true`

- **Priority / master status:** P1 · P1 · CONFIRMED (GP-Audit)
- **Audit 01 status:** **OPEN**
- **Current locus:** modules.ts M04 V-M04-01 formula; parametric.ts elasticMetrics requiredWidth/fits
- **Verdict:** Open. Rule and capacity model still disagree, and fits ignores requiredWidth > usableWidth.
- **Current evidence:** M04 at loops=6: requiredWidth=102, usable=130, fits=true, no V-M04-01. loops=7: required=118, fits=true but V-M04-01 fires (rule needs 132). loops=8: required=134 > usable=130, fits=true and V-M04-01 fires (rule needs 152).
- **Reproduce:** For loops 6/7/8 construct M04; compare parametric.capacity.fits/requiredWidthMm/usableWidthMm with findings.filter(ruleId=V-M04-01).
- **Probe provenance:** p_sweep.ts / p_audit_collect2.ts
- **Master expected behaviour:** Ein Kapazitätsmodell (`elasticMetrics`) für Regel und Anzeige; `fits` zusätzlich an `requiredWidthMm ≤ usableWidthMm` gebunden; `resolveParametricChange` liefert beim Regler-Ziehen die erwartete Korrektur.
- **Master fix specification:** `elasticMetrics` als einzige Quelle für beide Konsumenten; `fits` an `requiredWidth ≤ usableWidth` binden; `resolveParametricChange` für M04 um Loops-/Breiten-Anpassung ergänzen.
- **Master regression test:** „für alle `loops` 1…20: `fits === !findings.some(f => f.ruleId === 'V-M04-01')` und `fits ⇒ requiredWidth ≤ usableWidth`".

### M-63 — Fixes werden nie nachvalidiert

- **Priority / master status:** P1 · P1 · CONFIRMED (GP-Audit)
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/fixes.ts applyFix clamps; app/src/state/store.ts applyFixStep/applyFindingFix/applyAllFixes (hash comparison only)
- **Verdict:** Open. Fixes are still not revalidated against the finding they claim to fix.
- **Current evidence:** M02 breite120/sections12: V-M02-01 values teil=10,min=15; fix sections=11; after applying, values teil=11,min=15 and one error remains. A repeated blank-base V-G-03 direct-applyFix sweep retained the identical rule+values in 108/108 cases. That sweep is direct applyFix, not store applyAllFixes, and is not a general proof for every rule.
- **Reproduce:** p=blank(); M02 {breite:120,hoehe:80,sections:12}; f=V-M02-01; a=applyFix(p,f.fix); construct(a) and compare V-M02-01 values.
- **Probe provenance:** p_gapcheck.ts / p_sweep.ts
- **Master expected behaviour:** Ein angewendeter Fix wird revalidiert (`construct()` nach dem Anwenden); das Finding muss verschwinden, sonst nächster Kandidat oder Verwerfen mit Toast.
- **Master fix specification:** In `applyFixStep` nach dem Anwenden `construct()` rechnen und vergleichen: Finding weg ⇒ übernehmen, sonst nächsten Kandidaten / Fix verwerfen mit Toast. Kosten: ein `construct()` (≈13 ms) pro Klick — akzeptabel.
- **Master regression test:** Property über alle erzeugbaren Findings: `applyFix(p, f.fix)` ⇒ `!construct(p').findings.some(x => x.ruleId === f.ruleId)`.

### M-64 — M21: achsenblinde Regeln → falscher Fehler blockiert Export

- **Priority / master status:** P1 · P1 · CONFIRMED (GP-Audit)
- **Audit 01 status:** **OPEN**
- **Current locus:** modules.ts M21 validate V-M21-01..04 (unrotated w/h, maxW from panelWidthMm)
- **Verdict:** Open. M21 rules remain rotation-blind and can block a footprint that fits while using the wrong reference width.
- **Current evidence:** Panel 240x320, M21 breite260/hoehe100: at 0 deg rect260x100 -> 3 errors/2 warnings, score16/F, including V-M21-01/V-M21-03. At 90/270 rect100x260 -> only V-M21-03 error {breite:260,max:224} plus V-G-10, score49/F, although the rotated footprint fits 220x300. The setParam breite fix acts on the wrong axis.
- **Reproduce:** For rotation 0/90/270 construct M21 {breite:260,hoehe:100} on 240x320; compare rect, V-M21 findings and score.
- **Probe provenance:** p_sweep.ts / p_audit_collect2.ts
- **Master expected behaviour:** Die Regel erhält den gedrehten Kontext (`checkContext` liefert bereits `channelFreeMm`/`rowHeightMm`) und vergleicht die **im Layout wirksame** Ausdehnung; Bezugsgröße `channelFreeMm`, nicht `panelWidthMm`.
- **Master fix specification:** Regel mit gedrehtem Kontext versorgen; Ausdehnung rotationsrichtig vergleichen; Bezug `channelFreeMm`.
- **Master regression test:** „M21 bei 0° und 90° mit identischem Footprint ergibt identische Findings" + „`breite = frei + 1` ⇒ `V-M21-01`/`V-G-01`, nicht `V-M21-03`".

### M-65 — `steg` ist ein toter Parameter; `sections = 1` erzeugt 0 Trennstreifen ohne Meldung

- **Priority / master status:** P2 · P2 · CONFIRMED (GP-Audit)
- **Audit 01 status:** **OPEN**
- **Current locus:** modules.ts M02 pieces (ignores steg) and validate (uses steg); sections field min differs by module
- **Verdict:** Open. steg still changes validation/drawing but not pieces, and sections=1 can yield zero divider pieces without a module finding.
- **Current evidence:** M02 steg=5 produces exactly the same pieces as steg=0: fach-geteilt 140x110 x1 and fach-teilung 140x40 x2. With sections=1 the divider count is 0 and findings contain only V-G-10 (plus V-G-07 in another fixture), no M02 error.
- **Reproduce:** Construct M02 {steg:0} vs {steg:5} and {sections:1}; compare piece dimensions/count and findings.
- **Probe provenance:** p_audit_collect2.ts / p_m65.ts
- **Master expected behaviour:** `steg` ist entweder in die Teilebreite eingerechnet (Teilung = `w/sections − steg`) oder entfernt; `sections < 2` ist ein Fehler (Feldgrenze `min = 2`).
- **Master fix specification:** `steg` in die Teilebreite einrechnen oder Feld entfernen; `sections < 2` als `error`.
- **Master regression test:** „`steg 0` vs. `steg 20` erzeugt unterschiedliche Schnittteile oder das Feld existiert nicht"; „`sections = 1` ⇒ Fehler".

### M-66 — Ein beliebiges M21/M13 schaltet die Kollisionswarnung V-G-25 global ab

- **Priority / master status:** P2 · P2 · CONFIRMED (GP-Audit)
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/construction.ts:1102 (hasProtectiveLayer = any M21 or M13)
- **Verdict:** Open. Any M21/M13 anywhere still disables V-G-25 globally regardless of whether it covers the collision.
- **Current evidence:** Correct explicit-side fixture: left/right M03 at (10,10) on 300x400 produce V-G-25 {a:M03,b:M03,mm:40}. Adding M21 or M13 at left (10,200) removes V-G-25, leaving V-G-10/V-G-16, even though it does not cover the mirrored collision.
- **Reproduce:** Use explicit side/xMm/yMm (not a string as the helper 4th arg): two M03 left/right at (10,10); then add M21 or M13 at left (10,200); compare V-G-25.
- **Probe provenance:** p_m66correct.ts
- **Master expected behaviour:** Die Spiegelungsprüfung entfällt nur, wenn ein M21/M13 die Kollisionsfläche **tatsächlich überdeckt** (Rechteck-Schnitt gegen `worst.a`/`worst.b`).
- **Master fix specification:** „M21/M13 **überdeckt** die Kollisionsfläche" statt „existiert irgendwo"; Rechteck-Schnitt gegen die überlappenden Module.
- **Master regression test:** „M03/M03 + M21 in fremder Zeile ⇒ `V-G-25` bleibt".

### M-67 — Vier Modulregeln können nie auslösen; 50/81 Regeln ohne Testbezug

- **Priority / master status:** P2 · P2 · CONFIRMED (GP-Audit)
- **Audit 01 status:** **OPEN**
- **Current locus:** modules.ts thresholds V-M03-01/V-M07-01/V-M17-01/V-M18-03 versus field minima; app/src/_tests coverage
- **Verdict:** Open, with a reachability nuance. All four thresholds are below their field minima and therefore UI-unreachable, but raw/import construction can trigger them because M-27 accepts out-of-range params. Their fixes then clamp to the field minimum and clear the rule.
- **Current evidence:** Fields: M03/M17 breite min90 vs rule <80; M07 ueberlappung min20 vs rule <20; M18 stufenVersatz min15 vs rule <15. Raw params 79/19/14 pass fromFile and do fire. Fixes: M03/M17 suggest 80 -> clamp to 90 and clear; M07 suggests 40 and clears; M18 suggests 20 and clears. Static coverage still lacks literal tests for 63/93 V-M IDs and 7/30 V-G IDs.
- **Reproduce:** fromFile with M03 breite79, M17 breite79, M07 ueberlappung19, M18 stufenVersatz14; construct, apply each fix, reconstruct. Then run a rule-ID/test-literal inventory.
- **Probe provenance:** p_m67verify.ts + rule/test inventory
- **Master expected behaviour:** Jede Regel-ID ist durch mindestens eine Fixture auslösbar; `LIMITS`/`PRACTICE`-Konstanten sind gegen Feldgrenzen konsistent (Schwellen-Erreichbarkeits-Test).
- **Master fix specification:** Schwellen-Erreichbarkeits-Test generieren (`∀ Regel-Schwelle: erreichbar`); unerreichbare Regeln entfernen oder Grenzen anpassen; Testabdeckung je Regel-ID als Tabelle erzwingen (T-12, T-15).
- **Master regression test:** Generierter Fixture-Test: je Regel-ID ein minimaler Verstoß ⇒ Finding vorhanden.

### M-68 — `projectHash` ignoriert `locked`, das V-G-21-Fixziel hängt aber daran

- **Priority / master status:** P2 · P2 · CONFIRMED (GP-Audit)
- **Audit 01 status:** **OPEN**
- **Current locus:** app/src/core/construction.ts:2050-2068 (hashInput omits locked), :964 (mover depends on locked); app/src/state/store.ts hash comparison
- **Verdict:** Open. projectHash is unchanged by lock state while V-G-21 fix targets change with lock state.
- **Current evidence:** Two overlapping free M01 a/b: lock combinations [false,false], [true,false], [false,true], [true,true] all hash 03988134 in the current fixture. The V-G-21 fix changes from move b to move a when only b is locked. An earlier fixture likewise kept 10728f5b across all lock combinations.
- **Reproduce:** Create two overlapping free modules with the same geometry; toggle locked independently; compare c.projectHash and V-G-21.fix.moduleId.
- **Probe provenance:** p_clean.ts / p_audit_collect2.ts
- **Master expected behaviour:** `hashInput` enthält alle Felder, die ein Fix-Ziel beeinflussen (`locked`, `xMm/yMm`), oder die Fix-Invalidierung läuft über `findingKey` + Projekt-Identität statt über den Hash.
- **Master fix specification:** `locked` in `hashInput` aufnehmen (oder Fix-Invalidierung entkoppeln).
- **Master regression test:** „Hash ändert sich, wenn `locked` wechselt" + „Fix nach Lock-Wechsel zielt auf dasselbe Modul".

### M-69 — M07-Größenhandgriff sättigt bei 90 mm Höhe (SUSPECTED)

- **Priority / master status:** P3 · P3 · SUSPECTED
- **Audit 01 status:** **SUSPECTED**
- **Current locus:** app/src/core/modules.ts:956 (height=min(90,laenge/2)), :947 (heightScale=2)
- **Verdict:** Suspected. The saturation is real and unchanged, but whether it is intended for a folded strap still needs a domain decision.
- **Current evidence:** M07 laenge 80/180/220/300/500 gives placed rect heights 40/90/90/90/90 while parametric outerHeightMm is 36/50/62/84/140. The field and cut length continue to change after the footprint stops at laenge=180.
- **Reproduce:** For laenge in [80,180,220,300,500] construct M07; compare modules.rect.h with parametric.outerHeightMm and piece length.
- **Probe provenance:** p_audit_collect2.ts / p_close.ts
- **Master expected behaviour:** Der Höhengriff wächst monoton mit seinem Parameter, oder die Sättigung ist dokumentiert und fachlich begründet.
- **Master fix specification:** Sättigung dokumentieren (Feld-Hilfetext) oder `min(90, laenge/2)` an `heightScale` koppeln; ggf. Höchstwert als Feldgrenze sichtbar machen.
- **Master regression test:** Property „Höhengriff erhöht die Höhe monoton bis zum fachlichen Limit".

### M-70 — M18: „gemeinsame Bodennaht" bei drei getrennten Schnittteilen (SUSPECTED)

- **Priority / master status:** P2 · P2 · SUSPECTED
- **Audit 01 status:** **SUSPECTED**
- **Current locus:** app/src/i18n/de.ts note.stufenfach ("gemeinsame Bodennaht"); modules.ts M18 pieces (three separate stufenfach pieces)
- **Verdict:** Suspected. M18 still emits three separate tiered pieces while the note claims a shared bottom seam; a sewing-domain decision is required.
- **Current evidence:** Current M18 pieces are all named piece.stufenfach, width 160, heights 98/122/146 mm, all netY=20. No field describes a common seam/overlap between the three separate cut pieces. The note remains "Alle Stufen teilen sich eine gemeinsame Bodennaht; Oberkanten vorab einfassen."
- **Reproduce:** Construct M18 default; list piece nameKey/w/h/netY and t(note.stufenfach); compare with a sewn prototype or revise the instruction after domain review.
- **Probe provenance:** p_audit_collect2.ts / p_finalmatrix.ts
- **Master expected behaviour:** Entweder eine Teilung des Bodenteils mit Staffelmarkierungen (ein Teil) oder eine korrigierte Anweisung.
- **Master fix specification:** Mit Nähpraxis klären; ggf. Datenmodell um Teilungslinie erweitern oder `de.ts` korrigieren.
- **Master regression test:** Nach Entscheidung: Test, dass Teile/Anweisung konsistent sind.

### M-71 — Punktzahl teilweise durch Hausnorm statt durch Konstruktionsqualität (SUSPECTED)

- **Priority / master status:** P2 · P2 · SUSPECTED
- **Audit 01 status:** **SUSPECTED**
- **Current locus:** app/src/core/evaluation.ts scoring of V-G-24/V-G-05 etc.; app/src/core/construction.ts V-G-24; app/src/core/practice.ts constants
- **Verdict:** Suspected and fixture-dependent. NZ can still change the grade through rule consequences, but the exact 89/B -> 88/C master example is not universal.
- **Current evidence:** Clean M01 fixture with cornerRadius 0: NZ 4/10 -> 89/B with V-G-10/V-G-07; NZ 15/20 -> 89/C with V-G-10/V-G-24/V-G-07. With default cornerRadius 16, NZ 15/20 additionally triggers V-G-05 and the result becomes 49/F. Thus the scoring concern is reproducible, but fixture details must be stated.
- **Reproduce:** M01 80x80 on base 300x200, cornerRadius 0, NZ 4/10/15/20; record score/grade/findings. Repeat with default radius 16.
- **Probe provenance:** p_clean.ts / p_final_evidence.ts
- **Master expected behaviour:** Die Bewertung misst Konstruktionsqualität; Hausnormen (NZ-Wahl, Stoffbahnbreite) fließen nicht als Abzug ein — oder der Abzug ist fachlich begründet.
- **Master fix specification:** `V-G-24` fachlich prüfen (Nahtfelder außerhalb des Panels vs. Folge von M-22/GP-03); ggf. Bewertung nur auf panelseitige Überschreitung anwenden.
- **Master regression test:** „NZ 4/10/20 auf identischem Projekt → gleiche Note oder dokumentierte Abzugsbegründung".

### M-72 — `V-G-26` (Eingriffsfreiraum) prüft nur `accessClearanceTopMm > 0` (SUSPECTED)

- **Priority / master status:** P3 · P3 · SUSPECTED
- **Audit 01 status:** **SUSPECTED**
- **Current locus:** app/src/core/construction.ts:1129-1159 (V-G-26 uses compatibility.accessClearanceTopMm); app/src/core/parametric.ts compatibility constants
- **Verdict:** Suspected. V-G-26 still uses a per-type constant clearance and skips zero, not a parameter-derived grip height. Current constants differ from the master example.
- **Current evidence:** Source: minGap=lower.parametric.compatibility.accessClearanceTopMm; modules with <=0 are skipped. Current probe constants: M04=12, M21=6 (master said 16), M09=8. V-G-26 fires for M04 at gap 5/10 <12, for M21 at gap5<6, and for M09 at gap5<8. Parameters such as object thickness/depth do not change these thresholds.
- **Reproduce:** Place a lower M04/M21/M09 and an upper overlapping-x module at varying y; record accessClearanceTopMm and V-G-26 thresholds while varying gegenstandDicke/inhaltTiefe.
- **Probe provenance:** p_72.ts + source
- **Master expected behaviour:** Der Eingriffsfreiraum hängt an den tatsächlichen Parameterwerten (`gegenstandDicke`, `inhaltTiefe`), nicht nur an der Modul-Existenz.
- **Master fix specification:** Griffhöhe aus Parameterwerten ableiten; sonst Doku-Vermerk „konservativ".
- **Master regression test:** Property „V-G-26 deckt parametrische Griffhöhe ab" nach Klärung.

## 5. Recommended next actions

1. **Stop physical damage first:** M-57 and M-58 (P0), then the structural seam/geometry group M-22/M-59/M-60/M-61. Add the missing footprint/seam invariants (M-34).
2. **Stop wrong purchase/export decisions:** M-02 and M-05, then M-09/M-23/M-24/M-15/M-16/M-25. M-53 remains latent until a wide non-fabric piece exists.
3. **Restore state and instruction trust:** M-01, M-07, M-03, M-11, M-63; then M-06/M-12/M-13/M-19/M-21. M-28 is already fixed.
4. **Harden validation and parametrics:** M-27 (also makes M-67 reachable), M-08, M-62, M-64, M-65, M-68. Revalidate fixes before dismissing them.
5. **Export/document consistency:** M-17/M-18/M-20/M-31/M-32/M-35/M-47 and the M-33/M-49 pluralization bundle. Then address M-56 documentation drift.
6. **Domain decisions:** M-14 residual M13 edge semantics, M-52 physical overlap, M-69 saturation, M-70 shared seam, M-71 scoring policy, M-72 clearance model. M-45 needs a real-browser performance trace before tuning.

---

Machine-readable companion: `docs/quality/audit-01-reverification-2026-12-02.json`.
