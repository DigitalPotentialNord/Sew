# Independent Audit — Material & Cutting (Stoffverbrauch, Zuschnitt, Verschnitt)

**Repository:** `DigitalPotentialNord/Sew` · **Branch:** `arena/de8780af-sew` · **Basis:** `b303bf932074afca3a350656a53608be176f9c6a` (main)
**Datum:** 2026-11-29 (UTC) · **Auditierender:** Unabhängiger Senior-Software-Engineer / Fachprüfer (AI-Agentic Audit, Arena.ai)
**Begleitdateien:** `audit-material-cutting-report.pdf` (PDF-Fassung, 21 S.) · `audit-material-cutting-report.json` (maschinenlesbar, 18 Befunde)

> **Methode:** Rein lesender Audit — kein Produktcode verändert, keine Tests geschrieben/geändert. Statischer Code-Review der realen Implementierung, Ausführung der Pipeline (`construct`/`packFabric`/`nestPieces`/`legacyShelfPack`) in Probeskripten, Fuzz-Studie (300 Läufe, Seed 12345), Abgleich gegen die Soll-Doku (`docs/engineering/material-calculation.md`).
> **Test-Baseline (unveränderter Branch):** `npm test` (vitest, 27 Dateien) — **533 Tests: 532 grün, 1 ROT** (vorhanden ohne jede Änderung, siehe MC-06).
> **Bewertungsskala:** P0 = Kernbruch/systematisch falsch · P1 = erreichbarer Schaden am Kernversprechen · P2 = Vertrauens-/Vertragsbruch · P3 = Latenz, Drift, Kosmetik.
> **Klassifikation:** CONFIRMED (durch Code/Ausführung nachvollziehbar) · SUSPECTED (plausibel, latent) · NOT VERIFIED (externe fachliche Validierung nötig).

**Befundlage:** 18 dokumentierte Befunde — P1: 3 · P2: 7 · P3: 8. Dazu 12 identifizierte Testlücken (T1–T12). Kein P0.

---

## 1. Executive Summary

**Kernfrage „Sind Stoffverbrauch, Zuschnitt und Verschnitt korrekt?" — differenzierte Antwort:**

- **Die Nesting-Engine (`core/nesting.ts`) ist für gültige Pläne geometrisch korrekt und belastbar:** überlappungsfrei, exakte Konturabstände ≥ `gapMm`, Fadenlauf-Sperren ohne Drehung, Spiegelungsverbot, Determinismus, mehrstufiges Strategie-Turnier mit Verifikationsschicht (`verifyNestingInvariants`). Für gültige Pläne gilt mathematisch garantiert `meters ≥ Fläche/Stoffbreite` — der gefährlichste Fehlerklassen-Test („zu wenig Stoff") besteht dort.
- **Die Schicht DARÜBER (Materialzeilen) ist es nicht.** Die vom Produkt als „harte Anforderung" (FR-60) und als „einzigen vertrauensschädigenden Fehler" (Doku §1/§5) definierte Ehrlichkeits- und Konsistenzlogik bricht an mehreren Stellen:
  1. **Bei ungültigem Plan (Teil breiter als die Stoffbahn) liefert die Materialzeile weiter eine unverdächtigte Kaufempfehlung — und verletzt dabei exakt die dokumentierte Kern-Invariante T-M-11** (MC-01, P1, mit Gegenbeispiel: Anzeige 0,33 m, Flächen-Untergrenze 0,42 m, Zuschnitt physisch unmöglich).
  2. **Der Sicherheitstest dagegen (P-06) vergleicht m² mit m** (Einheitenfehler) und prüft die falsche Variable — er kann die Invariante nie verletzen und nie schützen (MC-02, P1).
  3. **Die kopierte Einkaufsliste enthält weder „ca." noch „geschätzt"** — exakte und geschätzte Mengen sind im zentralen Produktoffenbarungsmoment nicht unterscheidbar (MC-03, P1).
- Dazu: nicht nachrechenbare „offengelegte Rechnungen" (MC-04/05), ein auf `main` bereits roter Regressionstest (MC-06), eine halb implementierte `certainty`-Min-Regel (MC-09) und systematische Doku-Drift (Verschnitt 10 % vs. 22 %, MC-12).
- **Kein P0:** Für regelkonforme Projekte (Teile innerhalb der Stoffbreite) wurde kein Weg gefunden, dass die Kaufmenge systematisch zu niedrig ausfällt — Reserve (22 %) und Ceil-Rundung wirken als Puffer in die sichere Richtung.

**Gesamturteil:** Der Rechenkern (Nesting) ist vertrauenswürdig; die „Verkaufsfläche" der Zahl (Materialzeile, Kaufmenge, Klartextliste, Basis-Angaben) ist es in kritischen Randfällen nicht. Die Testabdeckung ist breit, enthält aber an der sicherheitskritischsten Stelle einen wirkungslosen Test.

---

## 2. Architektur- und Logikbewertung

### 2.1 Datenfluss (Ist)

`Project` → `buildPieces` (Schnittteile inkl. Nahtzugabe in `w/h`, `netRect`, `foldEdge`, `count`) → `buildMaterials` → je Flächenmaterial `packFabric` → `nestPieces` (2D-Nesting) → `MaterialLine` (Fläche m² + `meters` aus Plan + `certainty` + `basis`) → UI/Druck/SVG/PDF (SSOT: `FabricPlan`/`FabricPlanVisualModel`).

### 2.2 Was fachlich stimmt (durch Code und Tests belegt)

- Zweistufiges Modell (Fläche exakt / Meter geschätzt) umgesetzt; `fabric/lining/interfacing/batting/vinyl/thread` sind hardcodiert `'estimated'` (INV-18 prüft Teilmenge).
- M04-Elastikformel exakt nach Spezifikation: `loopLen = b + 2d − zug` (min 6), `bandLen = loops×loopLen + 2×nz + 2×10` — dokumentiertes Beispiel (6 Loops, 8/8, Zug 5, NZ 10 → 154 mm) per Test und Probe bestätigt.
- Fadenlauf als harte Konstruktionssperre: `allowedRotationsForPiece` erlaubt für `lengthwise/crosswise/bias/undefined` nur 0°, `directionalFabric` sperrt alles; Rotations-/Falz-/Grain-Transformation geometrisch korrekt (`rotateLocalRectInBox`, `rotateFoldEdge`, `rotateGrain`).
- Webkanten-Modell (`floor(w×0.98)`, symmetrischer Abzug, ganzzahlig) exakt und getestet (110/140/150 cm).
- Nahtzugabe nur im Schnittteilmaß; `gapMm` und `wastePct` strikt getrennt (kein Doppelaufschlag) — Test „Nahtzugabe rein im Schnittteilmaß" belegt es.
- Determinismus: bit-identische Ergebnisse über Wiederholungsläufe (Tests + eigene Probe).

### 2.3 Strukturelle Schwächen

- `MaterialLine` führt zwei Wahrheiten (`amount` in m² = Bounding-Box-Fläche, `meters` = Plan-Kaufmenge) und eine dritte (`plan.pieceAreaMm2` = Konturfläche) — ohne harte Verknüpfung (T-M-07 existiert nicht als Test, MC-11).
- `basisValues` + i18n-Formeltexte sind Teil des FR-47-Vertrags („offengelegte Rechnung"), werden aber nirgends auf Nachrechenbarkeit geprüft — und sind es an zwei Stellen nicht (MC-04/05).
- Piece-IDs sind nicht instanzeindeutig (`base()` vergibt pro Modultyp dieselbe ID, z. B. sechsmal `kanal` im Strick-Template) — Konsumenten arbeiten mit Mengen-IDs (MC-15).
- `nesting.ts` (2.494 Zeilen) ist ein Monolith aus Engine + Visual-Model; `legacyShelfPack` ist nur noch Testcode, liegt aber im Produktmodul.

---

## 3. Bestätigte Fehler (CONFIRMED)

| ID | Sev | Kurztitel | Bereich |
|---|---|---|---|
| MC-01 | P1 | Kaufempfehlung ohne Kennzeichnung bei ungültigem Plan; T-M-11-Verletzung; V-G-12-Schweregrad zu niedrig | Verbrauch/Kaufmenge |
| MC-02 | P1 | Sicherheits-Property-Test P-06 vergleicht m² mit m und prüft die falsche Variable | Tests |
| MC-03 | P1 | Kopierte Einkaufsliste ohne „ca." und ohne „geschätzt"-Kennzeichnung (FR-60) | Ehrlichkeitsversprechen/UX |
| MC-04 | P2 | „Offengelegte Rechnung" für Elastik nicht nachrechenbar (2× Nahtzugabe fehlt in der Basis) | Transparenz FR-47 |
| MC-05 | P2 | Basis-Formel Gurtband für `anzahl > 1` nicht nachrechenbar | Transparenz FR-47 |
| MC-06 | P2 | Regressionstest auf `main` rot (Benchmark-Erwartung 286 ≠ 282) | Tests/CI |
| MC-07 | P2 | Zusammengeführte Mehrfach-Zuschnitte behalten Label „exakt" (widerspricht eigenem Code-Kommentar) | Ehrlichkeitsversprechen |
| MC-08 | P2 | FR-64-Einkaufshinweise fehlen für Elastik und Garn; RV-Hinweis falsch für „trennbar" | Einkaufsberatung FR-64 |
| MC-09 | P2 | I11-Certainty-Min-Regel im `extraMaterials`-Pfad nicht implementiert (latent) | Datenmodell I11 |
| MC-10 | P2 | `sources: []` widerspricht dokumentierter Regel T-M-08; Test absichtlich abgeschwächt | Transparenz FR-47 |

### MC-01 · P1 · CONFIRMED — Kaufempfehlung ohne Kennzeichnung bei ungültigem Plan; T-M-11-Verletzung; V-G-12-Schweregrad zu niedrig

- **Bereich:** Verbrauch/Kaufmenge
- **Betroffen (Datei/Funktion/Zeile):** `app/src/core/construction.ts` — `buildMaterials` (Z. 1249–1251: `meters: plan.meters`), `construct` (Z. 1544–1558: V-G-12); `app/src/core/nesting.ts` — `nestPieces` (`overflowPolicy 'isolate-row'`, `valid`-Berechnung Z. 2010 ff.); `app/src/ui/MaterialsView.tsx` (Z. 162)
- **Erwartetes Verhalten:** Passt ein Teil nicht in die (nutzbare) Stoffbreite, darf die Materialzeile keine unverdächtigte Kaufmenge ausweisen. Doku `material-calculation.md` §1: „Eine Zahl, die wie eine Messung aussieht und eine Schätzung ist, führt dazu, dass jemand zu wenig Stoff kauft — und das ist der eine Fehler, der ein Nähprojekt wirklich zerstört." T-M-11: `meter ≥ Fläche/Breite` ist die wichtigste Invariante. Ein Teil breiter als die **volle** Stoffbahn ist unkürzbar → `error` (blockierend), nicht `warn`.
- **Tatsächliches Verhalten:** `buildMaterials` übernimmt `plan.meters` ungeachtet `plan.valid === false`. V-G-12 ist `severity: 'warn'`, `dismissible: true` — auch wenn `pc.w > fabricWidthMm` (physisch unmöglich). Die Materialzeile zeigt „0,33 m Meterware", Badge „geschätzt", ohne Plan-Hinweis.
- **Reproduktion / Gegenbeispiel:** Projekt `widthMm=300, heightMm=250, spine=0, hasLining=true`, keine Module, `fabricWidthMm=400` (LIMITS-Minimum, UI-erreichbar) → `panel-aussen` 620 mm breit. Ergebnis (per Probe bestätigt): `plan.valid=false`, `oversizedPieceIds=['panel-aussen']`; Materialzeile fabric `display='0,33 m Meterware'`, `meters=0.33`; Flächen-Untergrenze T-M-11: `0,1999 m² ÷ 0,4 m = 0,418 m > 0,33 m` → **VERLETZT**; Findings: `V-G-12 warn dismissible` (2×); `evaluation.verdict='caution'`, Note C — kein Block.
- **Auswirkung:** Der Nutzer kauft die angezeigte Menge schmalen Stoffs, auf den das Panel nie passen kann; selbst rechnerisch ist die Menge zu klein. Genau die Fehlerklasse, die die Doku als projektzerstörend definiert.
- **Begründung (Code):** `lines.push({ … meters: plan.meters … })` ohne Prüfung von `plan.valid`/`plan.fitsInUsableWidth`; `const exceedsUsable = matPlan.oversizedPieceIds.includes(pc.id)` klassifiziert „über nutzbare Breite" und „über volle Breite" gleich.
- **Empfohlene Korrektur:** (a) `plan.valid === false` → Kaufmenge mit Hinweis „nicht kaufbar bei dieser Stoffbreite" kennzeichnen oder unterdrücken; (b) V-G-12 zweistufig: `pc.w > fabricWidthMm` → `error` (nicht dismissible), `> usableWidthMm` → `warn` + Fix `setFabricWidth`; (c) `evaluation` soll ungültigen Plan hart auf `fail` ziehen.
- **Notwendiger Regressionstest:** Template `fabricWidthMm=400`, Panel 620 mm: `plan.valid=false` ⇒ Materialzeile enthält Invalid-Hinweis, `meters ≥ area/fabricWidthMm` (oder keine Kaufmenge), Finding V-G-12 `severity 'error'` bei `w > fabricWidthMm`.

### MC-02 · P1 · CONFIRMED — Sicherheits-Property-Test P-06 vergleicht m² mit m und prüft die falsche Variable

- **Bereich:** Tests
- **Betroffen:** `app/src/_tests/construction.test.ts` — „Stoffmeter sind nie kleiner als Fläche / Stoffbreite (P-06)", Z. 344–353
- **Erwartet:** Geprüft wird `material.meters` (bzw. `fabricPlan.meters`) in Metern gegen `areaM²/breite_m` — T-M-11 laut Doku „der exakte, billige Beweis gegen die schlimmste Fehlerklasse".
- **Tatsächlich:**
  ```ts
  const planned = c.materials.find((m) => m.kind === 'fabric')!.amount; // m²!
  expect(planned).toBeGreaterThanOrEqual(minMeters * 0.95);             // m!
  ```
  Der Test besteht bei allen Templates nur zufällig, weil m²-Zahlen bei kleinen Projekten numerisch größer sind als Meter-Zahlen. Zusätzlich lädt der 0,95-Faktor zur Unterschreitung ein (die echte Invariante hat keinen Toleranzfaktor). MC-01 existiert genau deshalb unentdeckt.
- **Reproduktion:** Testquelle einlesen: Z. 350 prüft `.amount` (Einheit m²), Z. 349 berechnet `minMeters` (Einheit m). Einheiteninkonsistent; zusätzlich gegen Probe zu MC-01: echte Verletzung der Invariante durch `meters` wird nicht entdeckt.
- **Auswirkung:** Die dokumentierte zentrale Sicherheitsinvariante ist ungetestet; die Test-Suite signalisiert fälschlich Schutz.
- **Begründung (Code):** Assertion vergleicht zwei verschiedene physikalische Größen; die Kaufmenge (`meters`) wird nie geprüft.
- **Korrektur:** Assertion auf `c.materials.find(...).meters! >= areaM2/(fabricWidthMm/1000)` (ohne 0,95) plus dedizierten Test für `fabricPlan.meters`; zusätzlich Property über alle Flächenmaterialien.
- **Regressionstest:** Der korrigierte Test selbst; plus Gegenprobe MC-01 (ungültiger Plan) als Sollbruchstelle.

### MC-03 · P1 · CONFIRMED — Kopierte Einkaufsliste ohne „ca." und ohne „geschätzt"-Kennzeichnung (FR-60)

- **Bereich:** Ehrlichkeitsversprechen/UX
- **Betroffen:** `app/src/ui/MaterialsView.tsx` — `buildPlainList` (Z. 66–75); `app/src/core/construction.ts` — `withDisplay` (Z. 1375–1395: `display` = „0,27 m Meterware" ohne „ca.")
- **Erwartet:** Doku §2.3/§6.2: „Jede geschätzte Zeile trägt das Wort 'ca.'" (FR-60, harte Anforderung); §6.2 „Kopierbar als Klartext (FR-63)" für den Moment „im Stoffladen" (§1). Beispielausgabe §6.1: „ca. 0,45 m".
- **Tatsächlich:** `buildPlainList` erzeugt `"[ ] Außenstoff (canvas-240g): 0,27 m Meterware"` und `"[ ] Reißverschluss (rv-endlos-4mm): 170 mm"` — **kein Unterscheidungsmerkmal** zwischen geschätzt und exakt. Auch Druck-HTML/PDF zeigen die Zahl ohne „ca." (nur separate Spalte „geschätzt"), das UI-Tabellen-Display ohne „ca." (Badge daneben).
- **Reproduktion:** Beliebiges Template → Material-Tab → „Liste kopieren"/„Exportieren" → Klartext ohne Kennzeichnung.
- **Auswirkung:** Verstoß gegen die im PRD als Kernvertrauenssignal definierte Regel gerade im entscheidenden Kanal (Einkaufsliste). Doku §6.2: „Eine Zahl ohne 'ca.' wird als Messung gelesen."
- **Begründung (Code):** `display`-Erzeugung in `withDisplay` enthält kein Präfix; `buildPlainList` formatiert nur `display` ohne `certainty`.
- **Korrektur:** `display`-Erzeugung zentral ändern: geschätzte Zeilen „ca. X m"; `buildPlainList` ergänzt „[geschätzt]"; PDF/Druck-Mengen über dasselbe `display`.
- **Regressionstest:** Für alle Templates/Zeilen: `certainty === 'estimated'` ⇒ `display` matcht `/(^|\s)ca\.?/` und Klartextexport enthält „geschätzt" bzw. „ca."; `exact` ⇒ kein „ca.".

### MC-04 · P2 · CONFIRMED — „Offengelegte Rechnung" für Elastik nicht nachrechenbar (2× Nahtzugabe fehlt in der Basis)

- **Bereich:** Transparenz FR-47
- **Betroffen:** `app/src/core/modules.ts` — M04 `extraMaterials` (Z. 541–557, insb. Z. 553); `app/src/i18n/de.ts` Z. 289 (`'basis.elastik'`)
- **Erwartet:** FR-47/Doku §2.2: `basisValues` machen die Menge nachvollziehbar; §3.1: `bandLaenge = loops × loopLaenge + 2 × seamAllowance + 2 × 10`.
- **Tatsächlich (Probe):** M04 (6 Loops, 8/8, Zug 5, NZ 10): `amount = 154 mm`, `basisValues = {loops: 6, loop: 19, reserve: 20}`, Anzeige „6 Schlaufen × 19 mm + 20 mm Reserve" = **134 mm ≠ 154 mm**. Der Term `2 × seamAllowanceMm` (20 mm) ist weder im String noch in `basisValues` enthalten.
- **Reproduktion:** `construct()` mit M04 (`loops=6, gegenstandBreite=8, gegenstandDicke=8, zug=5`) → Materialzeile `elastic` ausgeben.
- **Auswirkung:** Die „offengelegte Rechnung" lässt sich nicht prüfen; 20 mm bleiben unerklärt — genau die Transparenz, auf die das Produkt baut.
- **Begründung (Code):** `basisValues: { loops, loop: Math.round(loopLength(p)), reserve: 2 * PRACTICE.elasticTailMm }` ohne `nz`-Term; i18n-Formeltext kennt nur `loops/loop/reserve`.
- **Korrektur:** `basisValues: { loops, loop, nz: ctx.seamAllowanceMm, reserve: 2 × PRACTICE.elasticTailMm }`, String „{loops} × {loop} mm + 2 × {nz} mm NZ + {reserve} mm Reserve".
- **Regressionstest:** Für alle Module mit `basisKey`/`basisValues`: Nachrechnung `f(basisValues) === amount` (i18n-Template als Formel-Vertrag, z. B. pro `basisKey` eine `recompute`-Map im Test).

### MC-05 · P2 · CONFIRMED — Basis-Formel Gurtband für `anzahl > 1` nicht nachrechenbar

- **Bereich:** Transparenz FR-47
- **Betroffen:** `app/src/core/modules.ts` — M05 `extraMaterials` (Z. 703–718); `app/src/i18n/de.ts` Z. 290 (`'basis.gurtband'`)
- **Erwartet:** `amount = anzahl × (umfang + 2×nz)` ist die Code-Formel (Z. 712); die Basis-Anzeige muss dieselbe Formel ausdrücken (FR-47).
- **Tatsächlich (Probe):** `anzahl: 3, umfang: 70, nz: 10` → `amount = 270 mm`; Anzeige „3 × Umfang 70 mm + 2 × 10 mm Nahtzugabe" liest sich als `3×70 + 20 = 230` — **40 mm Differenz**. Hinweis: Ein Voraudit (`construction-core-audit.md` Nr. 3) behauptet, `basis.gurtband` sei „ohne missverständliche Nahtzugaben-Behauptung" — der Text macht weiterhin eine nicht zu `amount` passende NZ-Aussage.
- **Reproduktion:** `construct()` mit M05 (`anzahl=3, umfang=70, bandbreite=20`) → Zeile `webbing`.
- **Auswirkung:** FR-47-Vertrag bricht bei Mehrfachstückzahlen; Nutzer-Nachrechnung scheitert um `2×nz` je weiteres Stück.
- **Begründung (Code):** i18n-Text `'{anzahl} × Umfang {umfang} mm + 2 × {nz} mm Nahtzugabe'` drückt `anzahl×umfang + 2×nz` aus, Code rechnet `anzahl×(umfang+2×nz)`.
- **Korrektur:** String „{anzahl} × (Umfang {umfang} + 2 × {nz} mm)" bzw. `basisValues: { anzahl, je: umfang + 2*nz }`.
- **Regressionstest:** Wie MC-04 (Nachrechenbarkeit aller basis-Strings), Szenario `anzahl ≥ 2`.

### MC-06 · P2 · CONFIRMED — Regressionstest auf `main` rot (Benchmark-Erwartung 286 ≠ 282)

- **Bereich:** Tests/CI
- **Betroffen:** `app/src/_tests/nesting.test.ts` — „schlägt den bisherigen Shelf-Packer …" (Z. 473)
- **Erwartet:** Die Test-Suite des Hauptzweigs ist grün; Sollwerte stimmen mit der Implementierung überein.
- **Tatsächlich:** `npm test` (unveränderter Branch): **1 failed / 532 passed**. `expect(legacyZeroGap.usedHeightMm).toBe(286)` erhält **282** (`legacyShelfPack` über die `schmuck`-Teile). Ursache: brüchige Festwerte, die an Template-Stückmaße gekoppelt sind (die relativen Aussagen „modern < legacy" treffen weiter zu: 220 < 282).
- **Reproduktion:** `cd app && npm ci && npx vitest run src/_tests/nesting.test.ts` → `AssertionError: expected 282 to be 286` (Zeile 473).
- **Auswirkung:** CI-Signallage kaputt („Tests grün" nicht mehr als Qualitätssignal nutzbar); Folgefehler werden übersehen.
- **Begründung (Code):** Harte Gleichheits-Assertion auf einen heuristischen Benchmark-Wert, der von Template-Inhalten abhängt.
- **Korrektur:** Harte Gleichheits-Assertions auf `legacyShelfPack`-Höhen durch Relationen ersetzen (`modern < legacy`, `modern ≤ max piece height`) oder Sollwert nach dokumentierter Begründung aktualisieren.
- **Regressionstest:** Der Test selbst; zusätzlich CI-Merge-Gate prüfen (rote Tests dürfen nicht mergen).

### MC-07 · P2 · CONFIRMED — Zusammengeführte Mehrfach-Zuschnitte behalten Label „exakt" (widerspricht eigenem Code-Kommentar)

- **Bereich:** Ehrlichkeitsversprechen
- **Betroffen:** `app/src/core/construction.ts` — `buildMaterials`, `extraGroups`-Merge (Z. 1327–1353, insb. 1340–1349)
- **Erwartet:** Code-Kommentar Z. 1333–1335: „zwei Reißverschlüsse à 170 mm sind ein Kauf von 340 mm, **nicht 340 mm »exakt« in einem Zug**". Doku §2.3: exakt nur, wenn es exakt ist.
- **Tatsächlich (Probe):** 2× M03 (`ziptype: 'trennbar'`, je 180 mm) → **eine** Zeile `rv-trennbar-4mm · 360 mm · 'exakt' · basis.summe {teile: 2}`. Für trennbare Reißverschlüsse ist ein Kauf von „360 mm in einem Stück" physisch falsch (man kauft 2× ca. 180 mm); das Label „exakt" bleibt.
- **Reproduktion:** `construct()` mit zwei M03-Instanzen (`trennbar`, `breite=160`) → Zeile `zipper`.
- **Auswirkung:** Höchstes Vertrauenslabel „exakt" auf einer Kaufzusammenfassung, die der Code-Kommentar selbst als nicht-exakt-in-einem-Zug beschreibt.
- **Begründung (Code):** `const partial = e.parts > 1 && e.unit === 'mm'` ändert nur `basisKey`, nicht `certainty`: Zeile behält `e.certainty='exact'`.
- **Korrektur:** Bei `partial === true` → `certainty: 'estimated'` (oder Label „Summe" ohne exakt/geschätzt-Claim) bzw. für `spec`-Klasse `trennbar` getrennte Zeilen je Stück + `purchaseHint`.
- **Regressionstest:** 2× M03 trennbar ⇒ Zeile darf nicht `certainty: 'exact'` bei zusammengeführtem `basis.summe` tragen.

### MC-08 · P2 · CONFIRMED — FR-64-Einkaufshinweise fehlen für Elastik und Garn; RV-Hinweis falsch für „trennbar"

- **Bereich:** Einkaufsberatung FR-64
- **Betroffen:** `app/src/core/modules.ts` — M04 `extraMaterials` (kein `purchaseHintKey`); `app/src/core/construction.ts` Z. 1362–1373 (Thread ohne Hint); `app/src/i18n/de.ts` Z. 300 (`'buy.rv'`)
- **Erwartet:** Doku §3.1 (FR-64): `purchaseHint` „1 Packung à 3 m (Bedarf 0,154 m)" — „Diese Zeile ist unbequem und richtig"; §6.1: Nähgarn als „ca. 1 Spule"; §2.3: zip `purchaseHint` (5-cm-Stufen).
- **Tatsächlich:** Nur M03 setzt `purchaseHintKey` — unabhängig von `ziptype`; der Endlos-Hinweis „Endlos-RV wird ab 30 cm verkauft" erscheint auch bei `rv-trennbar-4mm`. Elastik („1 Packung à 3 m") und Garn (Spulen) haben keinen Hinweis; Garn wird in Metern gezeigt („26,84 m"), nicht als Spulen.
- **Reproduktion:** `construct()` mit M04 → Materialzeile `elastic` ohne `purchaseHintKey`; `schmuck`-Template → Zeile `thread`, `display '26,84 m'`.
- **Auswirkung:** FR-64 unerfüllt; der im PRD gelobte „95 % der Packung übrig"-Moment fehlt; falscher RV-Hinweis irreführend.
- **Begründung (Code):** `purchaseHintKey` nur in `M03.extraMaterials` gesetzt; Thread-Zeile hat kein `purchaseHintKey`-Feld.
- **Korrektur:** `purchaseHintKey` je Klasse (elastic: Packungsgröße × Bedarf; thread: Spulen ≈ `amount`/Spulenlänge); `buy.rv` spezifisch nach `ziptype`.
- **Regressionstest:** Materialzeilen `elastic`/`thread` enthalten `purchaseHintKey`; M03 `trennbar` ≠ `buy.rv`-Endlos-Text.

### MC-09 · P2 · CONFIRMED — I11-Certainty-Min-Regel im `extraMaterials`-Pfad nicht implementiert (latent)

- **Bereich:** Datenmodell I11
- **Betroffen:** `app/src/core/construction.ts` — `buildMaterials`, Z. 1287 (`extra.push({...em})` ohne Min-Regel) vs. Z. 1303 (gruppierte Längenteile: korrekt)
- **Erwartet:** Doku §2.2.1/I11: `certainty(Material) = min(certainty über alle sources)`; „estimated gewinnt immer". T-M-13 verlangt Test.
- **Tatsächlich:** Im Extra-Pfad wird `em.certainty` der Moduldeklaration unverändert übernommen, auch wenn die zugeordneten Längen-`sources` `'estimated'` sind. Aktuell kein Modul mit dieser Kombination (M05-Rollform aus der Doku existiert im Code nicht) — Fehler ist latent, aber die dokumentierte Invariante ist an einem von zwei Pfaden nicht implementiert und nirgends getestet (INV-18 prüft nur `fabric/lining/thread`).
- **Reproduktion:** Coderead: `construction.ts` Z. 1287 `extra.push({ ...em, sources })` übernimmt `em.certainty`; Vergleich Z. 1303 mit Min-Regel im `grouped`-Pfad.
- **Auswirkung:** Künftige Module (z. B. Rollform-Band wie in Doku §3.2) würden eine geschätzte Länge als „exact" ausweisen — der in §2.2.1 als projektzerstörend benannte Fehler.
- **Begründung (Code):** Min-Regel nur im `grouped`-Pfad implementiert; `extraMaterials`-Pfad ohne Herleitung der `sources`-Certainty.
- **Korrektur:** Beim `extra.push` Min-Regel über `modLengthSources`-Pieces anwenden; INV-18 erweitern.
- **Regressionstest:** Synthetischer Fall (Länge `'estimated'` + extra `'exact'`, gleiche `kind`) ⇒ Zeile `'estimated'` (T-M-13).

### MC-10 · P2 · CONFIRMED — `sources: []` widerspricht dokumentierter Regel T-M-08; Test absichtlich abgeschwächt

- **Bereich:** Transparenz FR-47
- **Betroffen:** `app/src/core/construction.ts` Z. 1372 (Thread `sources: []`), Z. 1287 (Extra ohne Längenstücke: ring/snap/velcro → `sources: []`); `app/src/_tests/construction.test.ts` Z. 100–103
- **Erwartet:** Doku §2.2.1/T-M-08: „Kein Material ohne `sources[]` — jedes Material braucht ≥ 1 Quelle (Zod-Fehler)".
- **Tatsächlich (Probe, schmuck):** `thread: sources []`, `ring: sources []`, `snap (2×): sources []`, `velcro: sources []`. Der Test lautet `expect(m.sources.length > 0 || m.basisKey.length > 0)` — eine Oder-Verknüpfung, die die dokumentierte Regel außer Kraft setzt.
- **Reproduktion:** `construct(buildTemplate('schmuck')).materials` ausgeben → Zeilen mit `sources=[]`.
- **Auswirkung:** Herleitungs-Transparenz (FR-47) fehlt bei Garn/Stückware; Doku-Regel de facto abgeschafft, ohne dokumentierte Entscheidung.
- **Begründung (Code):** Thread-Zeile hardcoded `sources: []`; `extra.push` füllt `sources` nur aus `modLengthSources` (leer bei Stückware).
- **Korrektur:** Entweder `sources` füllen (Thread: alle `cut`-Teile; Stückware: Quellmodule) oder T-M-08 im Doku-Text auf „Herleitung via `basisKey`" abschwächen — explizit entscheiden.
- **Regressionstest:** `sources.length > 0` für alle Zeilen (bei implementierter Variante) oder dokumentierte Ausnahmeliste.

---

## 4. Verdächtige und fachlich offene Befunde (SUSPECTED / NOT VERIFIED)

| ID | Sev | Status | Kurztitel |
|---|---|---|---|
| MC-11 | P3 | CONFIRMED | „Fläche exakt" ist Bounding-Box-Fläche, nicht Konturfläche (T-M-07 nicht erfüllt/getestet) |
| MC-12 | P3 | CONFIRMED | Doku-Drift Verschnitt: Doku 10 % (§4.4) vs. Code 22 %; UX-Beispiele „5 %/10 % Reserve" |
| MC-13 | P3 | CONFIRMED | Nicht-Monotonie: +1 Teil kann Stoffhöhe/Meter SENKEN (T-M-12 weder wahr noch getestet) |
| MC-14 | P3 | PARTLY CONFIRMED / NOT VERIFIED | Garn-Basis „Nahtlänge" ist Zuschnitt-Umfang; M05-Bandlänge ohne separate Überlappung |
| MC-15 | P3 | SUSPECTED (latent) | Nicht eindeutige Piece-IDs machen V-G-12/`unplacedPieceIds` mengenbasiert |
| MC-16 | P3 | SUSPECTED (latent) | V-G-20 vergleicht gegen 900 statt nutzbarer 882 mm |
| MC-17 | P3 | CONFIRMED | Doku-Zusammenfassung „Gesamtfläche · Verschnitt %" fehlt im UI; i18n-Schlüssel ungenutzt |
| MC-18 | P3 | CONFIRMED | `rawMeters` rundet nach oben (Doku: `round2`); Reserve = Differenz gerundeter Werte |

### MC-11 · P3 · CONFIRMED — „Fläche exakt" ist Bounding-Box-Fläche, nicht Konturfläche (T-M-07 nicht erfüllt/getestet)

- **Betroffen:** `app/src/core/construction.ts` Z. 1234 (`areaMm2 = Σ pc.w × pc.h × pc.count`) vs. `app/src/core/nesting.ts` `contourAreaMm2` (rounded-rect zieht `(4−π)r²` ab)
- **Erwartet:** Doku §4.2 „Stufe 1 FLÄCHE (exakt)"; T-M-07: `Σ Fläche(Teile) = areaMm2 je Material`, exakt.
- **Tatsächlich (Probe, schmuck):** Zeile „20,0 dm²" (0,1999 m²) vs. Plan `pieceAreaMm2` 0,19965 m² (Eckenradius 16 mm). Zwei „exakte" Zahlen weichen voneinander ab; kein Test verbindet sie.
- **Reproduktion:** `construct(buildTemplate('schmuck'))` → `materials.find(fabric).amount` gegen `fabricPlans.fabric.pieceAreaMm2/1e6`.
- **Auswirkung:** Klein, aber es untergräbt die Zusage „Fläche ist die belastbare, prüfbare Zahl"; Ausnutzungs-% (Kontur) und Materialzeile (Bounding Box) sind nicht vergleichbar.
- **Begründung (Code):** Zwei unabhängige Flächenberechnungen ohne gemeinsame Quelle.
- **Korrektur:** Eine Quelle wählen (`contourAreaMm2`), T-M-07 als Test; fachlich entscheiden, ob die Zuschnitt-Bounding-Box oder die reale Stofffläche gemeint ist.
- **Regressionstest:** T-M-07: `material.amount*1e6 === plan.pieceAreaMm2` (nach Klarstellung).

### MC-12 · P3 · CONFIRMED — Doku-Drift Verschnitt: Doku 10 % (§4.4) vs. Code 22 %; UX-Beispiele „5 %/10 % Reserve"

- **Betroffen:** `app/src/core/practice.ts` (`fabricWastePct: 22`) vs. `docs/engineering/material-calculation.md` §4.3/§4.4/§6.1
- **Erwartet:** Konsistente Reserve-Angabe zwischen Fachdoku, UI und Code.
- **Tatsächlich:** Doku §4.4: „Das ist im MVP nur eine Konstante (10 %)"; §6.1 Beispiel „10 % Reserve"; §4.5 „5 % Reserve empfohlen"; §4.3 nennt `v = 22 %`. Code: `PRACTICE.fabricWastePct = 22`, Print zeigt „+22 % Kaufreserve". Die Doku widerspricht sich intern; der Code ist die konservativere (sichere) Zahl.
- **Reproduktion:** Coderead `practice.ts` Z. 36–41 vs. Doku-Zitate; UI/Print: „+22 % Kaufreserve".
- **Auswirkung:** Kein Zu-wenig-Risiko (Überschuss), aber Vertrauens-/Kalibrierungsfrage; vor Testnähung N1 klären.
- **Begründung (Code):** Konstante 22 % ist im Code-Kommentar begründet (Kauf-/Einlauf-/Anschnittreserve) — nur die Fachdoku nennt daneben 10 %/5 %.
- **Korrektur:** Doku angleichen oder Faktor kalibrieren (Testnähung N1).
- **Regressionstest:** Doku-Paritäts-Check (analog `i18n-completeness`): `material-calculation.md`-Werte gegen `PRACTICE`.

### MC-13 · P3 · CONFIRMED — Nicht-Monotonie: +1 Teil kann Stoffhöhe/Meter SENKEN (T-M-12 weder wahr noch getestet)

- **Betroffen:** `app/src/core/nesting.ts` — `nestPieces` (Turnier-Auswahl); `app/src/_tests/construction.test.ts` P-07 (prüft nur Fläche)
- **Erwartet:** Doku §7 T-M-12 (Monotonie-Eigenschaft bei +1 Modul); Test „mehr Module → nicht weniger Stoff".
- **Tatsächlich:** Fuzz (300 Läufe, Seed 12345): **Gegenbeispiel** — 4 Teile `[[268×129 ×3],[164×324 ×3],[254×253],[42×342 ×2]]` + Teil `197×311` auf 1100 mm Stoff, `gap 5`: `usedHeightMm 476 → 458` (anderes Turnier-Gewinner-Layout). Beide Layouts sind gültig, die Anzeige sinkt trotz zusätzlichem Material. P-07 prüft nur `metrics.fabricAreaM2` (trivial monoton), nicht `meters`.
- **Reproduktion:** `nestPieces(base)` vs. `nestPieces(base + extra)` mit obigen Maßen (Probeskript, Seed 12345).
- **Auswirkung:** Nutzer sehen nach Hinzufügen eines Moduls plötzlich weniger Stoff — Vertrauensverlust; die dokumentierte Eigenschaft ist falsch.
- **Begründung (Code):** Heuristisches Turnier ohne Monotonie-Garantie; die Doku behauptet eine Eigenschaft, die die Implementierung nicht liefert.
- **Korrektur:** Entweder Monotonie garantieren (Mindesthöhe über Teilmenge) oder Doku strecken („heuristisch, nicht monoton"); Property-Test mit Fix-Seeds.
- **Regressionstest:** Property: für jedes Projekt P und Teil t: `meters(P+t) ≥ meters(P)` — oder dokumentierter Verzicht + Stabilitätstest.

### MC-14 · P3 · PARTLY CONFIRMED / NOT VERIFIED — Garn-Basis „Nahtlänge" ist Zuschnitt-Umfang; M05-Bandlänge ohne separate Überlappung

- **Betroffen:** `app/src/core/construction.ts` Z. 1358–1368 (`seamLength = Σ 2(w+h)×count` über Zuschnitt-Rechtecke); `app/src/i18n/de.ts` Z. 298 (`'basis.garn'`); `app/src/core/modules.ts` M05 (Z. 685–718)
- **Erwartet:** Basis-Beschriftung nennt die tatsächlich zugrunde gelegte Größe; M05-Schlaufenlänge inkl. Verschluss-Überlappung (Doku §3.2 rechnet mit `ueberlappung`).
- **Tatsächlich:** (1) `seamLength` misst den **Umfang der Zuschnitte inkl. Nahtzugabe**, der Basis-Text behauptet „Nahtlänge". (2) M05: `bandLaenge = umfang + 2×nz`, `certainty 'exact'`, ohne separaten Überlappungsterm; die Doku rechnet explizit mit `ueberlappung` (bzw. Rollform = geschätzt). Ob „umfang" die Knopf-Überlappung bereits enthält, ist aus Code/Doku nicht belegbar.
- **Reproduktion:** Coderead `construction.ts` Z. 1358–1368; Doku §3.2 vs. `modules.ts` M05.pieces/extraMaterials.
- **Auswirkung:** Garn-Schätzung grob (akzeptiert, „estimated"), aber Basis-Beschriftung falsch; M05 evtl. zu kurze Bandlänge beim Knopfverschluss — fachliche Prüfung nötig.
- **Begründung (Code):** Basisgarn-Wert = Umfang-Proxy; M05 ohne `ueberlappung`-Feld (anders M07, das `ueberlappung` in `laenge` validiert).
- **Korrektur:** Basis-Text „Umfang der Zuschnitte" o. ä.; M05: Feld `ueberlappung` (wie M07) oder Doku-Definition von „umfang" schärfen.
- **Regressionstest:** M05-Test mit Knopfverschluss gegen Referenzmaß aus der Testnähung (NOT VERIFIED bis dahin).

### MC-15 · P3 · SUSPECTED (latent) — Nicht eindeutige Piece-IDs machen V-G-12/`unplacedPieceIds` mengenbasiert

- **Betroffen:** `app/src/core/modules.ts` `base()`/`lengthPiece()` (Z. 71–107); `app/src/core/construction.ts` Z. 1547 (`oversizedPieceIds.includes(pc.id)`); `app/src/core/nesting.ts` `expandPieces`/`unplacedPieceIds`
- **Erwartet:** Eindeutige Kennung je Schnittteil-Exemplar; Prüfungen arbeiten auf Exemplarebene.
- **Tatsächlich:** IDs werden pro Modultyp vergeben (Strick-Template: sechs Teile `kanal` mit Breiten 38–42 mm). `matPlan.oversizedPieceIds.includes(pc.id)` markiert bei einem überbreiten `kanal` **alle** `kanal`-Teile (False Positive); `unplacedPieceIds` sammelt Duplikate. Aktuell kaum erreichbar (Modulteil-Breiten max. ca. 320 mm < min. Nutzbreite 392 mm).
- **Reproduktion:** Coderead + Probe: `strick`-Template `pieces.filter(id==='kanal')` → 6 Treffer mit unterschiedlichen Maßen.
- **Auswirkung:** Latent: falsche Findings und verwischte Oversized-Meldungen, sobald Modulteile breiter werden.
- **Begründung (Code):** `base()` setzt `id: key` (ohne Instanzpräfix); Konsumenten vergleichen per `includes(pc.id)`.
- **Korrektur:** `pieceId = instanceId + '-' + key` (ID-Schema); Prüfungen auf `instanceKey`/`sourcePieceIndex` umstellen.
- **Regressionstest:** V-G-12 bei zwei gleichnamigen Modulteilen unterschiedlicher Größe (nur das große Teil gemeldet).

### MC-16 · P3 · SUSPECTED (latent) — V-G-20 vergleicht gegen 900 statt nutzbarer 882 mm

- **Betroffen:** `app/src/core/construction.ts` Z. 1561 (`pc.w > PRACTICE.interfacingWidthMm`)
- **Erwartet:** Oversized-Erkennung für Einlage/Vlies gegen die nutzbare Breite des Einlagen-Plans (900 × 0,98 = 882).
- **Tatsächlich:** Teile 883–900 mm wären im Einlagen-Plan „oversized" (`isolate-row`), ohne Finding. Aktuell nicht erreichbar (max. Einlagenteil ca. 244 mm, Probe).
- **Reproduktion:** Coderead Z. 1561 vs. `computeFabricBounds(900).usableWidthMm = 882`.
- **Auswirkung:** Latent; nur bei künftig breiteren Einlagenteilen.
- **Begründung (Code):** Vergleich gegen die Rollenbreite statt gegen `usableWidthMm` des Plans.
- **Korrektur:** `matPlan.oversizedPieceIds` analog V-G-12 für `interfacing/batting/vinyl` nutzen.
- **Regressionstest:** Einlageteil 885 mm breit ⇒ Finding vorhanden.

### MC-17 · P3 · CONFIRMED — Doku-Zusammenfassung „Gesamtfläche · Verschnitt %" fehlt im UI; i18n-Schlüssel ungenutzt

- **Betroffen:** `app/src/i18n/de.ts` Z. 533/539 (`mat.tab.total`, `mat.tab.planHint`) — ohne Verbraucher in `app/src`
- **Erwartet:** Doku §6.1 Schlusszeile „Gesamtfläche Zuschnitt: 0,071 m² · Verschnitt: ca. 18 %".
- **Tatsächlich:** Die Zusammenfassungszeile fehlt im Material-Tab; `mat.tab.total` und `mat.tab.planHint` sind tote i18n-Schlüssel. Damit fehlt die einzige Stelle, an der der reale Verschnittanteil (geometrisch + Reserve) offenbart würde.
- **Reproduktion:** grep über `app/src`: keine Verbraucher der Schlüssel; `MaterialsView` rendert keine Summenzeile.
- **Auswirkung:** Gering; untergräbt aber die in §6.1 zugesagte Offenlegung des Verschnitts.
- **Begründung (Code):** Feature laut Doku spezifiziert, UI nicht umgesetzt.
- **Korrektur:** Summenzeile in `MaterialsView` ergänzen (nutzt `plan.utilizationPct`/`geometricWastePct` + `wastePct`).
- **Regressionstest:** Material-Tab enthält Summenzeile mit Plan-Metriken.

### MC-18 · P3 · CONFIRMED — `rawMeters` rundet nach oben (Doku: `round2`); Reserve = Differenz gerundeter Werte

- **Betroffen:** `app/src/core/nesting.ts` Z. 208–211 (`ceilCentimetersToMeters`), Z. 2030 ff.
- **Erwartet:** Doku §4.3: `rawMeters = round2(usedHeightMm/1000)`; `reserveMeters = round2(meters − rawMeters)`.
- **Tatsächlich:** `rawMeters` = Ceil auf cm (Sicherheitsrichtung OK, aber Doku-Drift); `reserveMeters = round2(meters − rawMeters)` zeigt „+22 %: +0,05 m" als Differenz gerundeter Werte (22 % von 0,22 = 0,048).
- **Reproduktion:** `nestPieces` mit `usedHeightMm=220, wastePct=22`: `raw=0.22, meters=0.27, reserve=0.05` (Test Z. 393–398 bestätigt die Ist-Werte).
- **Auswirkung:** Kleine optische Abweichung zwischen ausgewiesener Prozentzahl und Metern; Richtung konservativ.
- **Begründung (Code):** `ceilCentimetersToMeters` rundet auf 0,01 m auf; Doku nennt `round2`.
- **Korrektur:** Doku angleichen (Ceil dokumentieren) oder Rundung an Doku anpassen.
- **Regressionstest:** Rundungs-Test `rawMeters/meters/reserveMeters` für exemplarische Höhen (0,005-m-Raster).

---

## 5. Fehlende Tests

**Existierende Substanz (positiv):** Geometrie-Property-Fuzz über `verifyNestingInvariants` (100 Runs), Rotation/Fadenlauf/Spiegelung, Konturdistanzen (Rechteck/Radius/Polygon), Grenzfälle Nutzbreite, Determinismus, Single-Source-of-Truth (Vorschau↔Druck↔SVG↔PDF), M04-154-mm-Beispiel, dm²-Kohärenz, Oversized-Überlappungsfreiheit (Issue #15), 60-Modul-Stresstest. **Die Lücken liegen nicht in der Geometrie, sondern im Verbrauchs- und Ehrlichkeitsvertrag.**

| # | Fehlender Test | Deckt ab |
|---|---|---|
| T1 | **T-M-11 echt:** `fabricPlan.meters ≥ areaM²/fabricWidth_m` über alle Materialien **und** Oversized-Fall (heute: P-06 mit Einheitenfehler, MC-02) | Zu-wenig-Stoff-Klasse |
| T2 | **T-M-04:** `fabricWidthMm` 1400→900: `amount` (Fläche) konstant, `meters` ≥ vorher | Stoffbreiten-Sensitivität |
| T3 | **T-M-07:** `Σ contourAreaMm2(Teile) = plan.pieceAreaMm2 = material.amount` (nach Klarstellung MC-11) | Flächenkonsistenz |
| T4 | **T-M-08:** `sources.length ≥ 1` für jede Zeile (heute abgeschwächt, MC-10) | Herleitung |
| T5 | **T-M-12/Monotonie:** `+1 Teil ⇒ meters nie kleiner` (oder dokumentierter Verzicht + Stabilitätstest, MC-13) | Vertrauensstabilität |
| T6 | **T-M-13:** certainty-Min-Regel im `extraMaterials`-Pfad (MC-09) | I11 |
| T7 | **Basis-Nachrechenbarkeit:** pro `basisKey` `recompute(basisValues) === amount` (MC-04/05) | FR-47 |
| T8 | **FR-60-Vertrag:** geschätzt ⇒ „ca." in `display`, Klartextexport, PDF/Druck (MC-03) | Ehrlichkeitsversprechen |
| T9 | **V-G-12-Schweregrad:** `w > fabricWidthMm` ⇒ `error`, nicht dismissible; Materialzeile ohne Kaufclaim (MC-01) | Ungültige Zuschnitte |
| T10 | Determinismus-Regression unter Kappung (`maxEvaluations` erschöpft) und für >45 Teile (reduzierte Strategiemengen) | Turnier-Stabilität |
| T11 | `legacyShelfPack`-Benchmark in Relationen statt Festwerten (MC-06) | rote Test-Suite |
| T12 | V-G-12 bei zwei gleichnamigen Modulteilen unterschiedlicher Größe (MC-15) | ID-Kollision |

---

## 6. Kritische Abhängigkeiten

1. **`PRACTICE`-Konstanten sind Fachannahmen `[H]`, keine Messwerte:** `fabricWastePct: 22`, `usableFabricRatio: 0.98`, `interfacingWidthMm: 900`, `vinylWidthMm: 1370`, `threadDensityFactor: 3.4`, `elasticGripMm: 6`, `elasticTailMm: 10`. Jede wirkt direkt auf Kaufzahlen; Kalibrierung (Testnähung N1) steht aus; die ±15 %-Zusage ist laut Doku eine Annahme.
2. **`FabricPlan` ist Single Source of Truth** (UI, Druck-HTML, SVG, PDF) — jeder Plan-Fehler propagiert ungefiltert in alle Kanäle (fließt in MC-01 ein).
3. **`buildPieces`-ID-Schema** (`base()`-IDs ohne Instanzpräfix) — V-G-12, `unplacedPieceIds`, Export-Namensauflösung hängen daran (MC-15).
4. **i18n-`basis.*`-Strings sind Teil des FR-47-Vertrags** und werden nicht gegen den Code geprüft (MC-04/05) — ein Redaktionsfehler dort ist ein Vertrauensfehler im Produkt.
5. **`settings`-Validierung:** Zod (`validateProject`) und UI-`NumberField`-Clamp begrenzen `fabricWidthMm` auf 400–2000 — die Kombination „schmaler Stoff + breites Panel" ist regelkonform möglich (MC-01 bewusst erreichbar, kein Schemafehler).
6. **Evaluation-Gate:** `MATERIAL_RULES` wertet V-G-12/V-G-20 nur als Warnung; `verdict 'caution'` blockiert weder Export noch Kaufempfehlung.

---

## 7. Priorisierte Handlungsempfehlungen

1. **Sofort (P1):** MC-01 — Kaufmenge bei `plan.valid === false` kennzeichnen/sperren; V-G-12 zweistufig (`> fabricWidthMm` ⇒ `error`). MC-02 — P-06 auf `meters` und richtige Einheit reparieren. MC-03 — „ca." in `display` + Klartextexport.
2. **Kurz (P2):** MC-06 (Test-Suite grün bekommen — CI-Gate!), MC-04/05 (Basis nachrechenbar + Vertragstest T7), MC-08 (FR-64-Hinweise), MC-07 („exakt" bei Summen), MC-09/10 (I11 vollständig + T-M-08 entscheiden).
3. **Mittel (P3):** Flächen-Einheitlichkeit (MC-11) inkl. T-M-07, Doku-Drift (MC-12) vor Testnähung N1 bereinigen, Monotonie-Entscheidung (MC-13), Garn-Basis-Beschriftung (MC-14), Piece-ID-Schema (MC-15) vor der nächsten Modulerweiterung, Zusammenfassungszeile §6.1 (MC-17).
4. **Fachlich extern validieren (NOT VERIFIED):** ±15 %-Zusage, 22 %-Reserve vs. 10 %-Doku, M05-Schlaufenlänge ohne Überlappung (MC-14), Faktor 3.4 / Spulen-Umrechnung.

---

## Anhang — Methodik und Evidenz

- **Ausgeführte Befehle:** `npm ci && npm test` (vitest, 27 Testdateien) auf unverändertem Branch; `npx vitest run src/_tests/nesting.test.ts` (Isolationslauf zur Bestätigung MC-06).
- **Probeskripte (außerhalb des Repos):** H1 M04-Basis vs. `amount`; H2 M05-Basis bei `anzahl=3`; H3 Flächenkonsistenz (Bounding Box vs. Kontur) und Plan-Metriken; H4 Thread-Zeile; H6/H7 Oversized- und Einlagen-Grenzen; H15 ungültiger Plan (Panel 620 mm bei Stoff 400 mm) inkl. T-M-11-Gegenprobe; H18 Determinismus; H19 `pieceGapMm`-Vererbung; Zipper-Merge (2× M03 trennbar); Fuzz T-M-12/Monotonie (300 Läufe, Seed 12345) mit Treffer 476 → 458.
- **Lesend geprüfte Kerndateien:** `core/nesting.ts` (vollständig), `core/construction.ts` (`buildPieces`/`buildMaterials`/`packFabric`/`construct`), `core/modules.ts` (M01–M21, Fokus M03/M04/M05/M07/M08/M14), `core/practice.ts`, `core/types.ts`, `core/invariants.ts`, `core/evaluation.ts`, `core/export.ts`, `core/pdf.ts` (Materialdarstellung), `ui/MaterialsView.tsx`, `ui/FabricPlanDiagram.tsx`, `state/store.ts`, `_tests` (`nesting*`, `construction`, `materials-units`, `fabric-plan`, `properties`, `mappe-audit`), `docs/engineering/material-calculation.md` (Soll-Logik) inkl. Abgleich mit `construction-core-audit.md` und `issue-fix-progress.md`.
- **Audit-Integrität:** Produktcode und bestehende Dateien wurden nicht verändert; dieser Bericht ist ein reines Additiv-Dokument. Maschinenlesbare Fassung: `audit-material-cutting-report.json` (identischer Befunddatensatz wie dieser Bericht und die PDF-Fassung).
