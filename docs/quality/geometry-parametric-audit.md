# Audit: Geometrie- & Parametrik-Engine

**Repository:** `DigitalPotentialNord/Sew` · Branch `arena/2a50d98b-sew` (Basis `b303bf9`)
**Prüfobjekt:** `app/src/core/` — `geometry.ts`, `parametric.ts`, `modules.ts`, `construction.ts`, `placement.ts`, `nesting.ts`, `industrial.ts`, `fixes.ts`, `project.ts`, `pdf.ts`, `export.ts` sowie `app/src/state/store.ts`, `app/src/ui/Properties.tsx`, `app/src/ui/Canvas.tsx`
**Art der Prüfung:** unabhängig, **read-only** (keine Änderung an bestehenden Dateien, kein Commit). Alle Befunde wurden numerisch am laufenden Code nachgerechnet, nicht aus der Dokumentation abgeleitet.
**Praxiswerte:** `PRACTICE.version = 1.4.0`, `SCHEMA_VERSION = 4`, Nahtzugabe (NZ) im Standardfall 10 mm.
**Druckfassung:** [`geometry-parametric-audit.pdf`](geometry-parametric-audit.pdf) — 23 Seiten, Deckblatt, Inhaltsverzeichnis, Befundkarten und sechs Diagramme; inhaltlich identisch zu diesem Dokument.

---

## 1. Executive Summary

### 1.1 Gesamturteil

Die Engine ist **handwerklich solide gebaut und an mehreren Stellen erstaunlich belastbar** — das 2D-Nesting hält seine zehn geometrischen Invarianten auch unter Fuzzing, die Schnittplan-Ausgabe druckt maßhaltig, der Operationsgraph ist azyklisch und deterministisch, und `construct()` ist reproduzierbar (gleicher Hash, gleiche Teile, bit-identisch).

Der **fachliche Kern ist jedoch nicht vertrauenswürdig**: Das System modelliert pro Modul **drei verschiedene Größen**, die nicht zueinander passen —

1. das **Footprint-Rechteck** (`ModuleDef.width/height` → Layout, Kollisionen, Regeln),
2. das **Schnittteil** (`ModuleDef.pieces` → Zuschnittplan, Stoffverbrauch, Druck),
3. die **parametrische Außenmessung** (`parametric.ts` → PDF-Modultabelle, Kapazität, Kompatibilität).

Für 15 von 21 Modulen weichen diese Zahlen bei unvollständigen Parametern voneinander ab, bei zwei Modulen (M07, M08) sogar mit den Standardwerten. Daraus folgt der ernsteste Befund: **Es existieren Projekte, die vom Regelwerk mit 0 Fehlern und `canExport().ok = true` freigegeben werden, deren deckungsgleiche Stoffteile sich aber physisch um 25 mm überlappen** (GP-01). Ein zweiter P0-Fall: Der Elastikträger M04 reserviert 26 mm Bauhöhe, sein Stoffteil ist aber 40 mm hoch — zwei M04 in zwei Zeilen überlappen 14 mm, ohne dass irgendeine Regel anschlägt (GP-02).

Dazu kommt ein **struktureller Architekturfehler**: `parametric.ts` (1.687 Zeilen) dupliziert die Formeln aller 21 Module aus `modules.ts` (2.863 Zeilen) mit eigenen Fallbacks. Die beiden Implementierungen sind bereits auseinandergelaufen (GP-08). Und: **Feldgrenzen (`min`/`max` in `DependentField`) werden nirgends durchgesetzt** — ein Import mit `saumbreite: 5000` wird akzeptiert und erzeugt ein 5.090 mm langes Schnittteil (GP-07).

### 1.2 Kennzahlen

| Prüfung | Ergebnis |
|---|---|
| `npx tsc --noEmit` | 0 Fehler (sauber) |
| `npx eslint src` | 0 Fehler |
| `npx vitest run` (HEAD, unverändert) | **532 bestanden / 1 fehlgeschlagen** (533) — `src/_tests/nesting.test.ts:473`, erwartet 286, erhalten 282 (GP-16) |
| Deklarierte Modulregeln | 81 `V-M…`; davon in Tests **nie erwähnt: 50** |
| Strukturell unerreichbare Modulregeln | 4 (`V-M03-01`, `V-M07-01`, `V-M17-01`, `V-M18-03`) |
| Globale Regeln im Code | 23 `V-G…` ausgelöst, 1 nur bewertet (`V-G-04`), 2 dokumentiert-aufgehoben (`V-G-02/06`) |
| Regeln im Regelkatalog `construction-rules.md` | nur `V-G-01`…`V-G-13` |
| Getestete Kernaussage „Footprint = Stoffteil“ | **kein einziger Test** |
| `construct()` @ 24 Module | 13–16 ms · `evaluateResize` 12 ms (≈ 85 Zeigerbewegungen/s) |

### 1.3 Priorisierte Kurzliste

| ID | Sev | Status | Kern |
|---|---|---|---|
| GP-01 | **P0** | CONFIRMED | M01 `inhaltTiefe` verbreitert das Netz, nicht das Footprint → freigegebene, überlappende Zuschnitte |
| GP-02 | **P0** | CONFIRMED | M04-Bauhöhe 26 mm vs. Stoffteil 40 mm → Zeilenkollision unsichtbar |
| GP-03 | P1 | CONFIRMED | `edgeAllowances` (Nahtfeld) kleiner als das reale Schnittteil → V-G-22/23/24 blind |
| GP-04 | P1 | CONFIRMED | Faltkante und Netzkasten widersprechen sich bei allen 6 Faltteilen |
| GP-05 | P1 | CONFIRMED | M02: 10-mm-Umschlag liegt geometrisch **oben**, die Anleitung bügelt **unten** |
| GP-06 | P1 | CONFIRMED | `Schnitt = Netz + 2·NZ` ist auf der y-Achse bei M01/M02/M12/M18 verletzt — undokumentiert, ungetestet |
| GP-07 | P1 | CONFIRMED | Feldgrenzen (`min`/`max`) werden beim Import nicht geprüft (`saumbreite 5000` → gültig) |
| GP-08 | P1 | CONFIRMED | `parametric.ts` dupliziert 21 Modulformeln → 15/21 divergieren, PDF druckt andere Maße als der Zuschnitt |
| GP-09 | P1 | CONFIRMED | Zwei Kapazitätsmodelle (M04): Fehler `V-M04-01` bei gleichzeitigem `capacity.fits = true` |
| GP-10 | P1 | CONFIRMED | Fixes werden nie nachvalidiert (`V-M02-01`-Fix behebt den Fehler nicht) |
| GP-11 | P1 | CONFIRMED | M21-Regeln achsenblind → falscher Fehler blockiert Export; Schwelle nutzt Panelbreite statt Kanal |
| GP-12 | P2 | CONFIRMED | `steg` ist ein toter Parameter; `sections = 1` erzeugt 0 Trennstreifen ohne Fehler |
| GP-13 | P2 | CONFIRMED | V-G-25 wird von **einem beliebigen** M21/M13 im Projekt stummgeschaltet |
| GP-14 | P2 | CONFIRMED | 4 Regeln strukturell unerreichbar; 50/81 Regeln ohne Testbezug |
| GP-15 | P2 | CONFIRMED | `projectHash` ignoriert `locked`, V-G-21-Fixziel hängt aber daran |
| GP-16 | P2 | CONFIRMED | Der eigene Testlauf ist rot (Benchmark 282 ≠ 286) — `npm run check` schlägt fehl |
| GP-17 | P2 | CONFIRMED | `PARAM_RULES` und Feldgrenzen sind auseinandergelaufen (M10, M13, M16) |
| GP-18 | P3 | CONFIRMED | `V-G-04` wird bewertet, aber nie erzeugt |
| GP-19 | P3 | CONFIRMED | Regelkatalog dokumentiert 13 von 23 globalen Regeln und 5 von 21 Modulen |
| GP-20 | P3 | CONFIRMED | Laufzeit bei 24 Modulen im Grenzbereich (kein Defekt, Messwert) |
| GP-21 | P3 | SUSPECTED | M07-Größenhandgriff sättigt bei 90 mm Höhe (`heightScale: 2` vs. `min(90, laenge/2)`) |

---

## 2. Architektur- und Logikbewertung

### 2.1 Datenfluss (Ist-Zustand)

```
Project ──► layout()          ── uses ModuleDef.width/height  ──► rect / seamRect   ──► V-G-01..26
        ├─► buildPieces()     ── uses ModuleDef.pieces        ──► cut / netRect     ──► FabricPlan, PDF, SVG
        ├─► buildMaterials()  ── uses pieces + extraMaterials ──► Materialliste
        ├─► buildOperations() ── uses ModuleDef.operations     ──► DAG
        └─► evaluateModuleParametrics() ── parametric.ts (EIGENE Formeln) ──► PDF-Tabelle, Kapazität
```

Drei Konsequenzen:

1. **Layout und Zuschnitt sind entkoppelt.** `layout()` kennt nur `width/height`; `buildPieces()` kennt nur `pieces()`. Es gibt **keine Invariante** und keinen Test, der fordert, dass die Schnittteile eines Moduls in sein Footprint passen (und umgekehrt). Genau hier liegen GP-01, GP-02, GP-03, GP-04.
2. **Die Regeln prüfen das falsche Rechteck.** `V-G-21` (echte Überlappung, `error`) vergleicht `a.rect` — also das *Footprint* — nie das `seamRect` und nie die Schnittteile (`construction.ts:637–688`). `V-G-23` und `V-G-26` nutzen `seamRect`, aber nur wenn mindestens ein Modul **frei positioniert** ist (`construction.ts:666`); `V-G-25` spiegelt nur das Footprint und prüft kein Nahtfeld. Zeilenmodule werden nie auf Stoffüberlappung geprüft (nachgewiesen: zwei M02 nebeneinander → 20 × 100 mm Nahtfeld-Überlappung, keine Meldung).
3. **`parametric.ts` ist eine zweite, unabhängige Modellierung.** Sie liefert die Zahlen, die im PDF und in der Kapazitätsanzeige landen (`pdf.ts:408`), während Layout und Zuschnitt aus `modules.ts` kommen. Der Nutzer sieht also im Ausdruck andere Maße als auf der Arbeitsfläche.

### 2.2 Was nachweislich gut ist (Positivkontrollen)

| Bereich | Befund |
|---|---|
| 2D-Nesting | 10 Invarianten halten unter Property-Fuzzing; `minContourDistance ≥ gap` exakt geprüft; drei Heuristiken + deterministische Sortierung; 3 × 900 × 100 + 1 × 100 × 400 in 1400 mm → 400 mm Höhe (optimal), 1 Lage |
| Determinismus | `construct(p)` zweimal → identischer `projectHash`, identische `pieces` (INV-01 hält) |
| Rotation der Nähfelder | `netX/netY/foldEdge` werden für 90°/180°/270° korrekt transformiert (`construction.ts:1054–1111`); `netRect ⊂ cutRect` hält (Property P-06, 200 Läufe) |
| Platzierungs-Overlay | Gedrehtes Modul (0°/90°) bleibt im `netRect` des Panels (nachgerechnet) |
| Operationsgraph | `close-panel` hängt von allen Nicht-Knopf-Operationen ab, Knopf/Druckknopf werden nach `turn` umgehängt, Zyklen werfen, Schlüssel `phase|moduleId|seq` deterministisch |
| PDF/SVG | 1 mm = 72/25,4 pt, isotrope Projektion, WinAnsi-Bereinigung, A4-Kacheln 170 × 250 mm + 10 mm Klebefalz, `totalPages` konsistent |
| Vorlagen | `schmuck` (5 Module/12 Teile/Score 100), `makeup` (6/16/99), `strick` (11/28/100) — 0 Fehler |
| Kapazität M10 | `current/max` konsistent zu `requiredWidth` (Positivkontrolle gegen GP-09) |

### 2.3 Strukturelle Schwächen

- **Kein Single Source of Truth für Maße.** 21 Module × 3 Zahlendarstellungen. Die Fallbacks sind zudem doppelt und **unterschiedlich** (`num(p,'laenge',140)` in `parametric.ts:738` vs. `220` in `modules.ts:953`).
- **Nahtzugaben sind pro Modul handgerechnet.** `base(nz, …)` in `modules.ts:71–86` setzt `netW = w − 2·nz`, aber einzelne Module überschreiben das mit `netW/netH/netY` (M01 `+depth`, M02 `+10`, M12 `+20`, M18 `+10`) — ohne Datenfeld, ohne Dokumentation, ohne Test (GP-06). Parallel gibt es in `industrial.ts` ein **zweites** Nahtmodell (`edgeAllowances`), das für die Kollisionserkennung benutzt wird — und kleiner ist als die Realität (GP-03).
- **Validierung ist an drei Stellen implementiert und an keiner vollständig:** Zod-Schema (`project.ts:23–36`), `validateProject` (`project.ts:92–151`, globale Grenze 0…5000), Feldgrenzen (nirgends) und UI-Klemmung (`primitives.tsx:137`). Import umgeht die Feldgrenzen komplett.
- **Fixes sind Vorschläge ohne Wirkungsgarantie.** `applyFix` klemmt Werte auf Feldgrenzen (`fixes.ts:127`), aber niemand prüft danach, ob das Finding verschwindet. Der Store erkennt nur „Hash unverändert" (`store.ts:940`).

---

## 3. Bestätigte Fehler

Alle Befunde dieser Sektion sind am Code reproduziert. Die Reproduktionsangaben sind so gehalten, dass sie mit einem Vitest-File unter `app/.audit/` in Minuten nachvollzogen werden können (`construct`, `moduleDef`, `validateProject` direkt importieren — ESM, kein `require`).

### 3.1 Übersicht

| ID | Sev | Ort | Ein-Satz-Befund |
|---|---|---|---|
| GP-01 | P0 | `modules.ts:141–160` | `inhaltTiefe` vergrößert das Netz, nicht das Footprint |
| GP-02 | P0 | `modules.ts:532–535` vs. `parametric.ts:223` | M04-Stoffteil 40 mm hoch, Footprint 26 mm |
| GP-03 | P1 | `industrial.ts:73…316` | Nahtfeld < Schnittteil; Zeilenmodule nie geprüft |
| GP-04 | P1 | `modules.ts:158/269/967/1090/1243/2549` | Faltlinie liegt NZ außerhalb des Netzes |
| GP-05 | P1 | `modules.ts:262–284` | M02-Umschlag geometrisch oben, Anweisung unten |
| GP-06 | P1 | `modules.ts:150–156/262–266/1717–1722/2310–2314` | y-Zuschlag ≠ 2·NZ, undokumentiert |
| GP-07 | P1 | `project.ts:124–147` | Feldgrenzen beim Import ungeprüft |
| GP-08 | P1 | `parametric.ts` (gesamt) | Formelduplikat, 15/21 divergieren |
| GP-09 | P1 | `modules.ts:571–578` vs. `parametric.ts:592–616` | Zwei Kapazitätsmodelle für M04 |
| GP-10 | P1 | `fixes.ts:117–134`, `store.ts:925–987` | Fixes ohne Revalidierung |
| GP-11 | P1 | `modules.ts:2748–2775` | M21-Regeln achsenblind + falsche Bezugsbreite |
| GP-12 | P2 | `modules.ts:256–287`, `288–300` | `steg` wirkungslos, `sections = 1` stumm |
| GP-13 | P2 | `construction.ts:774–800` | V-G-25 global abschaltbar |
| GP-14 | P2 | `modules.ts:438/1001/2209/2361` | 4 unerreichbare Regeln |
| GP-15 | P2 | `construction.ts:1671–1691` | Hash ohne `locked` |
| GP-16 | P2 | `src/_tests/nesting.test.ts:461–480` | Testlauf rot (282 ≠ 286) |
| GP-17 | P2 | `parametric.ts:288–426` | PARAM_RULES vs. Feldgrenzen |
| GP-18 | P3 | `evaluation.ts:251` | `V-G-04` bewertet, nie erzeugt |
| GP-19 | P3 | `docs/engineering/construction-rules.md` | Katalog unvollständig/stale |
| GP-20 | P3 | `construction.ts`, `placement.ts` | Laufzeitmessung 24 Module |
| GP-21 | P3 | `modules.ts:956` + `Canvas.tsx:474–520` | M07-Handgriff sättigt |

---

### GP-01 · **P0** · CONFIRMED — M01 `inhaltTiefe` verbreitert das Netz, nicht das Footprint

**Ort:** `app/src/core/modules.ts:141–142` (`width`/`height`), `147–160` (`pieces`)

```ts
width:  (p) => mm(num(p, 'breite', 70)),          // 141
height: (p) => mm(num(p, 'hoehe', 70)),           // 142
...
const cutNetW = w + depth;                        // 150
... base(nz, 'fach', 'piece.fach', cutNetW + 2*nz, h + sb + 2*nz, 'fabric', {
      netW: mm(cutNetW), netH: mm(h), netY: mm(sb + nz) })   // 153–156
```

**Erwartet:** Die nutzbare Fachbreite `inhaltTiefe` ist Teil des Moduls — Layout, Kollisionsprüfung und Regeln müssen sie sehen.
**Ist:** Nur das Schnittteil wächst. `width()` bleibt `breite`.

**Reproduktion** (`breite 70, hoehe 70, inhaltTiefe 25`, Panel 400 × 300, eine Zeile, zwei Instanzen):

```
Modul a: rect x=10  w=70      (belegt 70 mm)
Modul b: rect x=80  w=70
Schnittteil „fach": cut 115 × 100, netto 95 × 70
Netzflächen: a = 10..105, b = 80..175  →  Überlappung 25 mm
findings : V-G-10/warn, V-G-07/info  →  errors = 0
canExport: ok = true, score = 89
```

**Auswirkung:** Technisch — zwei Stoffteile belegen dieselbe Fläche; der Zuschnittplan ist nicht fertigbar. Domäne — Steckfächer mit Tiefe sind der Normalfall (M01 `help.inhalt-tiefe` bewirbt genau diese Funktion); der Nutzer näht zwei Fächer übereinander und merkt es erst an der Maschine. Der Fehler wird vom Werkzeug **freigegeben** (PDF/Druck), das ist der Maximalschaden eines Konstruktionswerkzeugs.

**Codebegründung:** `width()`/`height()` und `pieces()` lesen unterschiedliche Parameter-Sätze; es gibt keine Invariante `netW ≤ footprint.w` (Property P-06 prüft nur `netRect ⊂ cutRect`, `properties.test.ts:134 ff.`).

**Empfohlener Fix:** `width()` muss das Netz liefern — im Modell ist `inhaltTiefe` eine Tiefe quer zur Fläche, also entweder (a) `width = breite + inhaltTiefe` (Layout reserviert die Tiefe) oder (b) `inhaltTiefe` aus der Breitenrechnung entfernen und als Falte/Boden modellieren. Zusätzlich Invariante + Regel: `netW > rect.w` ⇒ `error`.

**Regressionstest:** `construction.test.ts` — für alle 21 Module und alle Extremwerte jedes Feldes: `für jedes p in pieces(): p.netW ≤ occupied.width + 0.5 && p.netH ≤ occupied.height + 0.5`; plus konkreter Fall „zwei M01 mit inhaltTiefe 25 → `V-G-21` oder neue Regel `V-M01-06`".

---

### GP-02 · **P0** · CONFIRMED — M04: Footprint 26 mm, Stoffteil 40 mm; Zeilenkollision unsichtbar

**Ort:** `modules.ts:532–535` vs. `parametric.ts:223`, Regel `modules.ts:603–613`

```ts
// modules.ts:532
const carrierNetH = Math.max(40, Math.round(num(p, 'bandbreite', 12) + 28));  // 40
... base(nz, 'elastik-traeger', ..., w + 2*nz, carrierNetH + 2*nz, 'fabric') // cut h = 60
// parametric.ts:223
const carrierHeightMm = mm(Math.max(26, bw + 14));                            // 26
// modules.ts:604–613  V-M04-04
if (h > ctx.rowHeightMm) { ... }        // prüft 26, nicht 40
```

**Reproduktion** (Panel 300 × 132, zwei Zeilen, je ein M04 mit Defaults):

```
Zeile 1: rect y = 10..36     Zeile 2: rect y = 36..62
Schnittteil „elastik-traeger": cut 160 × 60, netto 140 × 40
→ die genähten Schlaufen-Innenräume überlappen 14 mm
findings: V-G-10/warn  (sonst nichts)
```

Variante `bandbreite 35`: Footprint 49, Schnittteil 83 (netto 63) → 14 mm Überhang pro Seite.

**Auswirkung:** Der Elastikträger ist der einzige „Bandhalter" des Systems; in zwei Zeilen ist er der Normalfall. Die Überlappung ist keine Warnung, sie ist physisch (zwei Stofflagen + Gummiband im gleichen 14-mm-Streifen).

**Codebegründung:** Die beiden Konstanten `40` (`modules.ts`) und `26` (`parametric.ts`) sind unabhängig gewählt; `V-M04-04` prüft `em.carrierHeightMm` (26) statt der Teilhöhe. Vgl. GP-08/GP-09 — dieselbe Moduldefinition existiert dreimal.

**Empfohlener Fix:** Eine Funktion `carrierGeometry(p)` als Single Source (Bauhöhe = Netz + 2·NZ), benutzt von `width/height`, `pieces`, `parametric` und `V-M04-04`; Regel verschärfen auf `cutH > rowRoom`.

**Regressionstest:** „zwei M04 in zwei Zeilen → kein `warn`-freier Zustand": `expect(c.findings.some(f => f.ruleId === 'V-M04-04')).toBe(true)` bei `baseHeight = 2·(26+10)`.

---

### GP-03 · **P1** · CONFIRMED — Nahtfeld (`seamRect`) ist kleiner als das Schnittteil; Zeilenmodule werden nie geprüft

**Ort:** `industrial.ts:73–76` (M01), `90` (M02), `129` (M04), `153` (M05), `295` (M12), `316` (M13); Verbraucher `construction.ts:637–688` (V-G-21), `666–688` (V-G-23), `803–833` (V-G-26)

```ts
const netOv = rectOverlap(a.rect, b.rect);          // 641 — nur Footprint!
...
if (a.freePositioned || b.freePositioned) {          // 668 — Zeilenmodule ausgenommen
  const seamOv = rectOverlap(a.seamRect, b.seamRect);
```

**Nachgerechnet** (Defaults, NZ = 10, Vergleich `edgeAllowances` gegen den realen Überstand des Schnittteils über das Netz):

| Modul | Nahtfeld L/R/O/U | tatsächlich nötig | Defizit |
|---|---|---|---|
| M01 | 10/10/10/10 | 10/10/**20**/10 | 10 mm oben |
| M02 | 10/10/10/10 | 10/10/**20**/10 | 10 mm oben |
| M18 | 10/10/10/10 | 10/10/**20**/10 | 10 mm oben |
| M12 | 10/10/**8**/10 | 10/10/**30**/10 | 22 mm oben |
| M05 | 10/10/**7**/7 | 10/10/10/10 | 3 mm |
| M13 | **8**/8/10/**8** | 10/10/10/10 | 2 mm |

**Zwei Gegenbeispiele:**

1. **Zeilenpackung:** zwei M02 nebeneinander → `rect` 10..130 / 130..250, `seamRect` 0..140 / 120..260 ⇒ **20 × 100 mm Nahtfeld-Überlappung**, Meldungen: nur `V-G-10`.
2. **Panelrand:** M12 frei bei `(10,10)` → `seamRect` beginnt bei y = 2, das Schnittteil reicht aber bis y = −20 (30 mm über die Nählinie) ⇒ **20 mm Stoff außerhalb des Panels**, `V-G-24` schweigt.

**Auswirkung:** Die Kollisionserkennung ist die einzige Instanz, die „passt das zusammen?" beantwortet. Sie arbeitet mit einem Rechteck, das kleiner ist als die Realität, und ignoriert die häufigste Platzierungsart (Zeilen) vollständig. Zusammen mit GP-01/GP-02 erklärt das die P0-Fälle.

**Codebegründung:** `edgeAllowances` ist eine **zweite**, unabhängige Nahtzugabenrechnung (teils `Math.round(nz*0.7)`, teils `max(nz,10)`) — sie kann per Konstruktion nicht mit `base(nz,…)` übereinstimmen.

**Empfohlener Fix:** `seamRect` aus den Schnittteilen ableiten (`max` über alle `pieces()`-Überstände in lokalen Koordinaten, rotationsrichtig), nicht aus `industrial.ts`; `V-G-23` auf **alle** Modulpaare derselben Seite anwenden (nicht nur frei positionierte).

**Regressionstest:** Property: `∀ m ∈ modules: seamRect ⊇ alle Schnittteile von m (in Weltkoordinaten)`; plus „zwei M02 nebeneinander → `V-G-23`".

---

### GP-04 · **P1** · CONFIRMED — Faltkante und Netzkasten widersprechen sich

**Ort:** `modules.ts:158` (M01), `269` (M02), `967` (M07), `1090` (M08), `1243` (M09), `2549` (M20)

**Messung** (Abstand Faltlinie ↔ nächstgelegene Netzkante):

| Modul | Schnitt | Netz | Netz-Ursprung | Faltkante | Abstand Netz–Falte |
|---|---|---|---|---|---|
| M07/lasche | 70 × 240 | 50 × 220 | (10, 10) | `left` | 10 mm |
| M08/knopf-lasche | 72 × 110 | 52 × 90 | (10, 10) | `left` | 10 mm |
| M09/ring-band | 183 × 62 | 163 × 42 | (10, 10) | `bottom` | 10 mm |
| M20/griff-band | 64 × 235 | 44 × 215 | (10, 10) | `left` | 10 mm |
| M02/fach-geteilt | 140 × 110 | 120 × 80 | (10, 20) | `bottom` | 10 mm |
| M01/fach (`einschlag`) | 90 × 100 | 70 × 70 | (10, 20) | `top` | 20 mm |

Zusätzlich: bei M07/M08/M20 ist das Netz **doppelt so breit wie das fertige Teil** (50 mm bei „fertige Breite = Bandbreite 25", `i18n/de.ts:245`), und es **überschreitet** die Faltlinie (Netz 10..60 bei Falte x = 0 bzw. x = 35 als tatsächlicher Mittelfalte).

**Auswirkung (Domäne):** Eine Bruchkante ist eine **fertige Kante**. Die Nählinie muss an ihr liegen (oder das Teil ist gar kein Bruch, sondern ein Einschlag mit NZ). Der Ausdruck zeigt dagegen eine Nählinie 10 mm neben der Bruchkante — wer danach näht, verliert die Kante: M07 wird bei Faltung an der gedruckten Linie 25 mm breit, aber 20 mm von der Falte entfernt. Das ist der klassische „Bruchkante falsch angesetzt"-Fehler, und er ist im Druck **sichtbar falsch** (`export.ts:476–487`, `pdf.ts:607–612` zeichnen die Falte exakt auf die Schnittkante).

**Codebegründung:** `PieceSpec.foldEdge` beschreibt nur *welche Außenkante* gefaltet wird; eine **Mittelfalte** ist im Datenmodell nicht darstellbar. Das Netz ist als „einlagige fertige Fläche" definiert (M01/M02/M18 korrekt), bei den doppellagigen Bändern wird aber die **Summe beider Lagen** als Netz eingetragen.

**Empfohlener Fix:** `foldEdge` semantisch festlegen: „Netz beginnt an der Faltkante, die zweite Lage ist gespiegelt" → `netX/netY = 0` an der Faltseite, Netzbreite = eine Lage; für Mittelfalten ein neues Feld `foldAtMm` (oder `fold: 'edge' | 'center'`). Druck: Faltlinie an `foldAt`, Nählinie separat.

**Regressionstest:** `∀ Teile mit foldEdge ≠ none: Abstand(Netzkante, Faltlinie) === 0` und `netW === fertige Breite` (aus `i18n`/`summary`).

---

### GP-05 · **P1** · CONFIRMED — M02: der 10-mm-Umschlag liegt geometrisch oben, die Anweisung bügelt unten

**Ort:** `modules.ts:262–266` (Teil), `284` (Operation)

```ts
... base(nz, 'fach-geteilt', ..., w + 2*nz, h + 10 + 2*nz, { netH: h, netY: 10 + nz })  // 262–266
{ kind: 'press', titleKey: 'op.press-bottom', values: { umschlag: 10 } }               // 284
// de.ts:491  'op.press-bottom': 'Unterkante {umschlag} mm nach innen bügeln und feststeppen.'
```

**Messung** (Defaults `breite 120, hoehe 80`, NZ 10): `cut 140 × 110`, `net 120 × 80`, `netX 10`, `netY 20` ⇒ Rand **oben 20 mm, unten 10 mm**. Die zusätzlichen 10 mm liegen also **oben**; unten stehen genau NZ = 10 mm zur Verfügung — dort soll laut Anweisung ein 10-mm-Umschlag **plus** Bruchkante entstehen.

**Auswirkung:** Die gedruckte Anleitung ist an dieser Stelle nicht ausführbar; wer sie befolgt, schneidet die Unterkante zu knapp. Das ist der einzige Fall im System, in dem Geometrie und Arbeitsanweisung **explizit** widersprechen — bei einem Bauteil, das in jeder Vorlage vorkommt.

**Empfohlener Fix:** Entweder `netY: mm(nz)` (Umschlag unten) oder Operation auf `op.press-top` mit `umschlag: 10`; anschließend Test, der `foldEdge`/`netY` gegen die Operations-`titleKey`-Familie prüft (`press-bottom` ⇒ Mehrmaterial unten).

**Regressionstest:** „M02: `cut.h - netY - netH === nz` und die Operation mit `umschlag > 0` liegt auf derselben Seite wie der Mehrzuschlag."

---

### GP-06 · **P1** · CONFIRMED — `Schnitt = Netz + 2·NZ` ist auf der y-Achse verletzt und nirgends dokumentiert

**Ort:** `modules.ts:150–156` (M01), `262–266` (M02), `1717–1722` (M12), `2310–2314` (M18)
**Dokumentationsanspruch:** `docs/engineering/geometry-engine.md` §6.1 — „Rechteck-Offset … `offsetRect(r, d) = {x−d, y−d, w+2d, h+2d}`", uniform.

**Messung** (`cutH − netH` bei NZ = 10):

| Modul | Δx | Δy | Ursache |
|---|---|---|---|
| M01/fach | 20 | **30** | `+ saumbreite` (10) |
| M02/fach-geteilt | 20 | **30** | `+ 10` (Umschlag) |
| M12/werkzeug-fach | 20 | **40** | `+ 20` (Beleg) |
| M18/stufenfach 1–3 | 20 | **30** | `+ 10` je Stufe |
| alle übrigen | 20 | 20 | — |

**Auswirkung:** Der y-Zuschlag ist eine **magische Zahl ohne Datenfeld**: nicht in `PieceSpec` deklariert, nicht aus `saumbreite` ableitbar (M02/M12/M18 haben kein solches Feld), nicht dokumentiert, nicht getestet. Er ist die Ursache für GP-03 (Nahtfeld zu klein) und GP-05 (falsche Seite). Wer `NZ` ändert (4…20 erlaubt), bekommt ein konstantes 10 oder 20 mm, das nicht mitwächst.

**Empfohlener Fix:** Feld `extraEdge: { side, mm, reasonKey }` in `PieceSpec`, gefüllt aus echten Parametern (`saumbreite`, `belegHoehe`, `umschlag`), dokumentiert in §6.1, und `seamRect` daraus berechnet.

**Regressionstest:** Property: `cutW − netW ∈ {2·nz} ∪ {deklarierte extraEdge}`; „bei NZ 4/10/20 wächst der Überstand linear mit NZ".

---

### GP-07 · **P1** · CONFIRMED — Feldgrenzen (`min`/`max`) werden beim Import nicht durchgesetzt

**Ort:** `project.ts:124–147` (Prüfung aller Parameter), `paramsSchema` `project.ts:17–21`; einziger Leser der Grenzen: `fixes.ts:127`

```ts
if (typeof v === 'number') {
  if (!Number.isFinite(v) || v < 0 || v > 5000) { /* global */ }
  if (f?.kind === 'count' && v < 1) { /* nur Zähler */ }
  // f.min / f.max werden NICHT geprüft
}
```

**Nachgerechnet** (Import über `validateProject`):

| Parameter | Feldgrenze | Import | Folge |
|---|---|---|---|
| `M01.saumbreite = 5000` | 6…25 | **ok** | Schnittteil **90 × 5090**, Stoff 0,6261 m², usedH 5090, **0 Fehler** |
| `M01.inhaltTiefe = 5000` | 0…25 | **ok** | Schnittteil 5090 × 100, 1 Fehler (nur `V-G-16`) |
| `M02.steg = 25` | 0…20 | **ok** | wirkungslos (GP-12), keine Meldung |
| `M02.sections = 1` | 2…12 | **ok** | 0 Trennstreifen, keine Meldung (GP-12) |
| `M01.breite = 0,5` | 20…260 | **ok** | Netz 1 × 70 mm, 2 Fehler (`V-G-18` ×2) |
| `M06.nadellaenge = 1000` | 60…300 | **ok** | 3 Fehler, aber akzeptiert |
| `M09.ringGroesse = '99'` | Enum | **abgelehnt** | — (Enums werden geprüft) |

**Auswirkung:** Ein bearbeitetes Projekt (oder ein fremdes JSON) kann Werte transportieren, die die UI nie zulässt; die Folgen sind teils **stumm** (`saumbreite`), teils absurd große Zuschnitte. Da der Fix-Pfad (`fixes.ts`) die Grenzen kennt, ist die Asymmetrie offensichtlich unbeabsichtigt.

**Empfohlener Fix:** In `validateProject` pro numerischem Feld `f.min`/`f.max` prüfen und als `ValidationIssue` melden (Warnung oder Ablehnung mit klarer Meldung); alternativ auf Feldgrenzen klemmen, aber **nie** stillschweigend.

**Regressionstest:** Tabellentest über alle 21 Module × alle Felder: Wert `min − 1` und `max + 1` ⇒ `validateProject().ok === false`.

---

### GP-08 · **P1** · CONFIRMED — `parametric.ts` dupliziert alle 21 Modulformeln; die Zahlen laufen auseinander

**Ort:** `parametric.ts:427` (`evaluateModuleParametrics`), 21 `case`-Zweige (M01…M21), Fallbacks je Zweig; Verbraucher u. a. `pdf.ts:403–412`, `export.ts:380–393`

**Messung** (Standardparameter, Außenmaß parametrisch vs. Footprint):

| Modul | parametrisch | Footprint | Delta |
|---|---|---|---|
| **M07** | 94 × 62 | **35 × 90** | 1,2× zu breit, 0,7× zu hoch |
| **M08** | 42 × 90 | 36 × 90 | +6 mm |
| M04 | 140 × 26 | 140 × 26 | (nur Defaults deckungsgleich; vgl. GP-02) |

**Messung** (Parameter `{}` — so kommt jedes importierte Projekt mit leeren `params` an): **15 von 21** Modulen weichen ab, u. a.

```
M01 70×70 / 90×90   M02 120×80 / 140×100   M03 160×90 / 150×110
M07 35×90 / 53×39   M08 32×90 / 44×65      M10 120×42 / 106×46
M13 160×90 / 140×80 M21 150×130 / 160×140
```
(Format: `modules.ts` / `parametric.ts`)

**Reproduktion des Praxis-Schadens** (`M02`, `params: {}`, Panel 300 × 400):

```
Layout reserviert      : 120 × 80 mm
PDF/Export druckt      : 140 × 100 mm      (parametric.ts, Fallback 140/100)
Schnittteil            : 140 × 110 mm (netto 120 × 80)
```

**Auswirkung:** Drei Zahlen für dasselbe Modul, davon eine im **Kundendokument**. Die Kapazitätsanzeige (`V-M04`/`V-M07`-Familie in `parametric.ts`) rechnet mit den Parametern der zweiten Implementierung, die Regeln mit denen der ersten — siehe GP-09.

**Codebegründung:** Die Fallbacks sind doppelt und verschieden (`parametric.ts:738` `laenge` Default 140 vs. `modules.ts:953` 220; M08 `laschenLaenge` 65 vs. 90 usw.).

**Empfohlener Fix:** `evaluateModuleParametrics` auf die Moduldefinition stützen: `outerWidth/Height` aus `width()/height()`, `usable*` aus dem Netz des ersten Schnittteils, nur die **fachlichen Zusatzfelder** (Kapazität, Kompatibilität) modulintern berechnen. Ziel: eine Datei, die Maße kennt.

**Regressionstest:** `∀ Module, ∀ Parameterkombination (min/max/default/leer): parametric.outerWidthMm === round(width(p,ctx))` — genau der Test, der heute 15 Abweichungen zeigen würde.

---

### GP-09 · **P1** · CONFIRMED — Zwei Kapazitätsmodelle: `V-M04-01`-Fehler bei `capacity.fits = true`

**Ort:** `modules.ts:571–578` (Regel), `parametric.ts:588–616` (Kapazität), `parametric.ts:229–233` (`elasticMetrics.requiredWidthMm`)

```ts
// modules.ts:571
const needed = loops * (gb + gap) - gap;            // gap = 8
// parametric.ts:229
const requiredWidthMm = loops * gw + (loops-1) * minElasticBarTackMm + 2 * channelEdgeSeamMm;
```

| `loops` | `needed` (Regel) | `requiredWidth` (Kapazität) | `usableWidth` | `fits` | `V-M04-01` |
|---|---|---|---|---|---|
| 6 | 112 | 102 | 130 | true | – |
| **7** | **132** | 118 | 130 | **true** | **error** |
| **8** | **152** | **134** | 130 | **true** | **error** |

**Zusätzlich:** `fits` prüft nur `loops ≤ maxLoops && stretch ≤ max` — bei `loops = 8` ist `requiredWidthMm (134) > usableWidthMm (130)`, und `fits` ist **trotzdem true**. Der PDF-Ausdruck zeigt dann „Kap. 8/8" ohne Hinweis, während die Fehlerliste `V-M04-01` führt.

`resolveParametricChange('M04', loops: 8)` liefert `adjustments: []` — die beim Ziehen am Regler erwartete Korrektur (Breite/Loops) findet nicht statt.

**Auswirkung:** Der Nutzer sieht an derselben Stelle „passt" (Kapazitätsanzeige, PDF) und „passt nicht" (Fehlerliste). Für Elastikschlaufen ist das fachlich die Frage „bekomme ich 8 Schlaufen in 140 mm?" — zwei Antworten sind eine zu viel.

**Empfohlener Fix:** `elasticMetrics` als einzige Quelle für beide Konsumenten; `fits` zusätzlich an `requiredWidthMm <= usableWidth` binden; `resolveParametricChange` für M04 um eine Loops-/Breiten-Anpassung ergänzen.

**Regressionstest:** „für alle `loops` 1…20: `fits === !findings.some(V-M04-01)` und `fits ⇒ requiredWidth ≤ usableWidth`".

---

### GP-10 · **P1** · CONFIRMED — Fixes werden nie nachvalidiert

**Ort:** `fixes.ts:117–134` (Klemmen), `store.ts:93–107` (`applyFixStep`), `926–1000` (`applyFindingFix`/`applyAllFixes`)

**Nachgerechnet:**

- `V-M02-01` (`breite 120, sections 12`): `teil = 10 < min 15` → Fix `sections = 11` → danach `teil = 11 < 15` → **Fehler bleibt bestehen**.
- `V-M05-01`: in 7 Kontexten erzeugt der gebotene Fix Breiten 232/160/82 mm gegen 130/70 mm freien Platz — Finding bleibt.
- `applyFix` klemmt auf Feldgrenzen (`fixes.ts:127`), was den Fix zusätzlich verschlechtert, wenn die Regel eine Grenze verletzt.

**Auswirkung:** Ein „1-Klick-Fix" ist die stärkste Vertrauensgeste der Software. Wenn er den Fehler nicht behebt, ist die Fehlerliste danach nur noch Rauschen — der Nutzer klickt und es bleibt rot.

**Empfohlener Fix:** In `applyFixStep` nach dem Anwenden `construct()` rechnen und vergleichen: Finding weg ⇒ übernehmen, sonst nächsten Kandidaten / Fix verwerfen mit Toast. Kosten: ein `construct()` (13 ms) pro Klick — akzeptabel.

**Regressionstest:** Property über alle erzeugbaren Findings: `applyFix(p, f.fix)` ⇒ `!construct(p').findings.some(x => x.ruleId === f.ruleId)`.

---

### GP-11 · **P1** · CONFIRMED — M21: achsenblinde Regeln erzeugen falsche Fehler, die den Export blockieren

**Ort:** `modules.ts:2748–2775` (`V-M21-01…04`)

```ts
const maxW = Math.floor(ctx.panelWidthMm - 2 * spiel);   // 2749
if (w > maxW) { ... setParam('breite', maxW) }           // 2750
```

**Fall A — gedrehtes Modul, das physisch passt** (Panel 240 × 320, `breite 260, hoehe 100`, `rotation 90`):

```
Footprint: 100 × 260 bei (10,10)  →  liegt vollständig in 220 × 300
finding  : V-M21-03/error  {breite: 260, max: 224}
Fix      : setParam('breite', 224)
nach Fix : breite 224, Footprint 100 × 224, errors = 0
```

Der Fehler ist **falsch** (geometrisch passt das Modul), und der Fix verkürzt die **falsche Achse** (die Breite steuert bei 90° die Höhe). Export bleibt bis dahin blockiert.

**Fall B — Schwelle am falschen Bezug** (Panel 240, frei 220, `rotation 0`): `breite 222` → `V-M21-03` schweigt (222 ≤ 224), aber `V-G-01` meldet Überlauf. Die Regel vergleicht gegen die **Panelbreite** statt gegen den freien Kanal.

**Auswirkung:** Falsch-positive Fehler blockieren den Export (`canExport`), falsch-negative verstecken Überlauf. Beides in einer Regel, die nur ein Insert-Modul betrifft — aber M21 ist der gebotene Fix für `V-G-25` und damit im Standardfluss.

**Empfohlener Fix:** Regel erhält den gedrehten Kontext (`checkContext` tut das bereits für `channelFreeMm`/`rowHeightMm`) und vergleicht die **im Layout wirksame** Ausdehnung; Bezugsgröße `channelFreeMm`, nicht `panelWidthMm`.

**Regressionstest:** „M21 bei 0° und 90° mit identischem Footprint ergibt identische Findings" + „`breite = frei + 1` ⇒ `V-M21-01`/`V-G-01`, nicht `V-M21-03`".

---

### GP-12 · **P2** · CONFIRMED — `steg` ist ein toter Parameter; `sections = 1` erzeugt 0 Trennstreifen ohne Meldung

**Ort:** `modules.ts:256–287` (`pieces`), `288–300` (`validate`)

`validate` rechnet mit `steg` (`teil = (w − (sections−1)·steg)/sections`), `pieces` ignoriert ihn vollständig:

```
steg 0  → fach-geteilt 140×110, fach-teilung 140×40 ×2
steg 20 → fach-geteilt 140×110, fach-teilung 140×40 ×2   (identisch)
```

Bei `sections = 3` fehlen damit **2 × 20 = 40 mm** Trennstreifenbreite im Zuschnitt (die Stege sind Teil der Tasche, werden aber nicht als Material ausgewiesen).

`sections = 1` (Import, GP-07): `fach-teilung` mit `count 0` → Stoff 0,1834 m², Meldungen: nur `V-G-10/warn`. Ein Fach ohne Trennstreifen ist kein „geteiltes Fach", aber das Modell behauptet es (Name, Zusammenfassung, Operation `op.stitch-teilung {sections: 1}`).

**Auswirkung:** Ein Regler, der nichts tut, ist schlimmer als kein Regler — er suggeriert eine konstruktive Änderung. Und ein leeres Trennstreifen-Set wird stillschweigend gedruckt.

**Empfohlener Fix:** `steg` entweder in die Teilebreite einrechnen (Teilung = `w/sections − steg`) oder entfernen; `sections < 2` als `error` (Feld`min` ist bereits 2).

**Regressionstest:** „`steg 0` vs. `steg 20` erzeugt unterschiedliche Schnittteile oder das Feld existiert nicht"; „`sections = 1` ⇒ Fehler".

---

### GP-13 · **P2** · CONFIRMED — Ein beliebiges M21/M13 schaltet die Kollisionswarnung V-G-25 global ab

**Ort:** `construction.ts:774–800`

```ts
const hasProtectiveLayer = p.modules.some((m) => m.typeId === 'M21' || m.typeId === 'M13');
if (!hasProtectiveLayer) { /* gesamte Spiegelungsprüfung */ }
```

**Reproduktion:** `M03 links + M03 rechts` (Panel 300 × 400) → `V-G-25/warn {a: M03, b: M03, mm: 40}`. Danach ein M21 in eine **andere Zeile** (Zeile 9) legen → `V-G-25` verschwindet, obwohl das Trennblatt die Kollisionszone nicht berührt.

**Auswirkung:** Die Warnung ist fachlich die einzige Prüfung „Druckknopf trifft Druckknopf beim Zuklappen" (Kratzrisiko, dokumentiert in `docs/quality/ringband-audit.md`). Sie ist mit einem Fremdmodul an beliebiger Stelle abschaltbar — und der von der Regel selbst vorgeschlagene Fix (`addModule M21`) tut genau das.

**Empfohlener Fix:** Nicht „irgendein M21 existiert", sondern „ein M21/M13 **überdeckt** die Kollisionsfläche" (Rechteck-Schnitt gegen `worst.a`/`worst.b`).

**Regressionstest:** „M03/M03 + M21 in fremder Zeile ⇒ `V-G-25` bleibt".

---

### GP-14 · **P2** · CONFIRMED — Vier Modulregeln können nie auslösen; 50 von 81 Regeln haben keinen Testbezug

**Ort:** `modules.ts:438` (`V-M03-01`), `1001` (`V-M07-01`), `2209` (`V-M17-01`), `2361` (`V-M18-03`)

| Regel | Bedingung | Feldgrenze | Folge |
|---|---|---|---|
| `V-M03-01` | `breite < PRACTICE.minZipMm (80)` | `breite.min = 90` | nie erreichbar |
| `V-M17-01` | `breite < 80` | `breite.min = 90` | nie erreichbar |
| `V-M07-01` | `ueberlappung < 20` | `ueberlappung.min = 20` | nie erreichbar (Grenzfall `<` statt `≤`) |
| `V-M18-03` | `stufenVersatz < 15` | `stufenVersatz.min = 15` | nie erreichbar |

Nachgewiesen durch erschöpfende Extremwert- und 4.000er-Zufallsfahndung über alle Felder: keine der vier trat je auf.

**Testabdeckung:** Von 81 `V-M…`-IDs werden **50 in keinem Test erwähnt**; von den globalen Regeln fehlen `V-G-07`, `V-G-17`, `V-G-18`, `V-G-19`, `V-G-20` komplett.

**Auswirkung:** Toter Code in der Fehlerliste ist nicht harmlos: er täuscht Abdeckung vor („wir prüfen Reißverschluss-Mindestbreite") und wird bei Grenzänderungen still falsch.

**Empfohlener Fix:** `LIMITS`/`PRACTICE`-Konstanten gegen Feldgrenzen prüfen (Test: `∀ Regel-Schwelle: erreichbar`), unerreichbare Regeln entfernen oder Grenzen anpassen; Testabdeckung je Regel-ID als Tabelle erzwingen.

**Regressionstest:** Generierter Test: je Regel-ID ein minimaler Verstoß ⇒ Finding vorhanden (Fixture-Tabelle).

---

### GP-15 · **P2** · CONFIRMED — `projectHash` ignoriert `locked`, das V-G-21-Fixziel hängt aber daran

**Ort:** `construction.ts:1671–1691` (`hashInput`), `construction.ts:646` (Mover-Wahl), `store.ts:940`

```ts
const mover = b.locked && !a.locked ? a : b;      // Fixziel hängt an `locked`
...
.map(({ m, row }) => ({ typeId, row, params, rotation, side, ... }))   // `locked` fehlt
```

**Reproduktion:** Projekt mit zwei sich überlappenden Modulen `a`/`b`; Tausch von `locked` zwischen beiden ändert den `projectHash` **nicht** (`4fd3388d` in beiden Fällen), aber das Fixziel wechselt (`moveModuleFree:a` ↔ `moveModuleFree:b`).

**Auswirkung:** Der Store hält einen Fix für „bereits angewendet", wenn sich nur die Sperre ändert (Vergleich per Hash); jeder hash-basierte Zwischenspeicher kann einen veralteten Fix ausliefern, der das falsche Modul verschiebt — auf einem gesperrten Modul wird der Fix dann abgelehnt (`place.lockedBlocked`), ohne dass der Nutzer versteht, warum.

**Empfohlener Fix:** `locked` in `hashInput` aufnehmen (oder Fixes nicht über den Hash invalidieren, sondern über `findingKey` + Projekt-Identität).

**Regressionstest:** „Hash ändert sich, wenn `locked` wechselt" + „Fix nach Lock-Wechsel zielt auf dasselbe Modul".

---

### GP-16 · **P2** · CONFIRMED — Der eigene Testlauf ist rot; der Benchmark ist eine veraltete Momentaufnahme

**Ort:** `app/src/_tests/nesting.test.ts:461–480`

```
AssertionError: expected 282 to be 286
  expect(legacyZeroGap.usedHeightMm).toBe(286);   // Zeile 473
```

Nachgerechnet in Isolation (identische Teileliste aus `buildTemplate('schmuck')`):

```
legacyShelfPack(gap 0)  = 282 mm (2 Lagen: 220 + 62)   ← Test erwartet 286
legacyShelfPack(gap 10) = 296 mm                        ← Test erwartet 296  ✓
nestPieces(gap 10)      = 220 mm                        ← Test erwartet 220  ✓
```

Ursache: Der Legacy-Packer legt **beide** `ohrring-leiste` (126 mm) mit in die erste Lage (532+70+70+226+170+126+126 = 1320 ≤ 1372), die zweite Lage wird von `ring-band` (62) bestimmt. Der Kommentar im Test („220 + 66") beschreibt eine ältere Teileliste/Lagenbildung.

**Auswirkung:** `npm run check` (Typecheck + Lint + Tests) ist auf `main` **nicht grün**. Damit ist die wichtigste Qualitätsschranke des Repos dauerhaft entwertet — niemand kann „alles grün" als Freigabekriterium benutzen. Zudem ist der Benchmark als harte Zahl formuliert und damit bei jeder legitimen Packer-Änderung rot, ohne etwas über Korrektheit zu sagen.

**Empfohlener Fix:** Erwartung auf den gemessenen Wert korrigieren **und** die Aussage auf das Eigentliche umstellen: `modern < legacyWithGap` und `modern ≤ legacyZeroGap` (Ungleichungen statt Absolutwerte).

**Regressionstest:** Der Test selbst; zusätzlich Invariante „modernes Nesting nie schlechter als Shelf-Packer mit gleichem Gap" als Property über die drei Vorlagen.

---

### GP-17 · **P2** · CONFIRMED — `PARAM_RULES` und Feldgrenzen sind auseinandergelaufen

**Ort:** `parametric.ts:288–426` vs. `modules.ts`-Felder

| Modul.Feld | Feldgrenze (`modules.ts`) | `PARAM_RULES` (`parametric.ts`) |
|---|---|---|
| M10.hoehe | 22…**68** | 22…**56** (`earringMaxFunctionalHeightMm`) |
| M13.hoehe | **30**…260 | **35**…260 (`functionalMin`) |
| M16.breite | **25**…110 | **32**…110 (`functionalMin`) |

Zusätzlich ein dritter Fallback-Satz: `resolveParametricChange` rechnet für M02 mit `num(next.steg, 4)` (`parametric.ts:1612`), während der Feld-Default `steg: 0` ist (`modules.ts:246`) — leere `params` ergeben dort 4 mm Steg statt 0 mm.

**Auswirkung:** `resolveParametricChange` (vom `setParam`-Pfad benutzt, `store.ts:828`) klemmt gegen die falschen Grenzen — der Regler kann auf einen Wert zeigen, den das Feld nicht kennt, oder einen erlaubten Wert abschneiden. Zusammen mit GP-07 (Import) und GP-08 (Duplikat) ist das dieselbe Ursache: Maße stehen an drei Orten.

**Empfohlener Fix:** `PARAM_RULES` aus den Felddefinitionen generieren (`min/max` unmittelbar aus `fields`).

**Regressionstest:** `∀ Module, ∀ Feld: PARAM_RULES-Grenzen ⊆ Feldgrenzen`.

---

### GP-18 · **P3** · CONFIRMED — `V-G-04` wird bewertet, aber nie erzeugt

`evaluation.ts:251`: `if (hasRule('V-G-04')) layoutScore -= 8;` — im gesamten `core/` gibt es keinen Erzeuger (`grep` → 1 Treffer, die Bewertung). Zusammen mit `V-G-02`/`V-G-06` (dokumentiert als „entfällt") zeigt das: der Regelkatalog und die Bewertung sind nicht synchronisiert. **Fix:** toten Zweig entfernen oder Regel implementieren. **Test:** „jede bewertete Regel-ID hat einen Erzeuger" (statischer Test über `evaluation.ts`-Sets gegen `ruleId:`-Literale).

### GP-19 · **P3** · CONFIRMED — Dokumentation beschreibt ein anderes System

| Dokument | Behauptung | Code |
|---|---|---|
| `construction-rules.md` §4.1 | `V-G-01`…`V-G-13` | 23 erzeugte Regeln bis `V-G-26` |
| `construction-rules.md` §4.2 | Modulregeln für M01–M05 | 81 Regeln über 21 Module |
| `construction-rules.md` §4.1 V-G-11 | „leiert um `{delta}` mm aus" | `values: { typ, winkel }` — kein `delta` |
| `geometry-engine.md` §6.1 | uniformer Offset `d` | y-Zuschläge 30/40 mm (GP-06) |
| `construction-rules.md` §5.1 | `requires`/`consumes`/`instructionKey` | `dependsOn`/`titleKey`/`phase`/`index` |
| `AGENTS.md` | Zeilenzahlen der Kerndateien | veraltet |
| `docs/quality/README.md` | „255/255 bestanden" | aktuell 532/533 (1 rot) |

**Auswirkung:** Wer dem Dokument folgt, prüft die falschen Regeln — genau der Fall, den Sie ausgeschlossen wissen wollten („check actual implementation not docs"). **Fix:** Katalog aus dem Code generieren (Regel-ID + Schwere + `values`-Schlüssel) und im CI gegen die Doku diffen.

### GP-20 · **P3** · CONFIRMED — Laufzeitmessung (kein Defekt)

| Modulzahl | `construct()` | `evaluateResize()` | äquivalent |
|---|---|---|---|
| 8 | 16,0 ms | 5,2 ms | ~194/s |
| 16 | 12,7 ms | 7,3 ms | ~137/s |
| 24 (`LIMITS.maxModulesPerChannel`) | 14,5 ms | 11,8 ms | ~85/s |

`evaluateResize` läuft pro `pointermove` (`Canvas.tsx:508–512`) und rechnet dabei `construct()` neu. Bei 24 Modulen bleibt ein 16,7-ms-Budget knapp gewahrt; auf einem langsamen Tablet (Faktor 3–4) ist Ruckeln zu erwarten. **Empfehlung:** `construct()`-Teilergebnisse (Layout) memoisieren oder auf `requestAnimationFrame` drosseln. Kein Korrektheitsproblem.

### GP-21 · **P3** · SUSPECTED — M07-Größenhandgriff sättigt

`modules.ts:956`: `height: (p) => mm(Math.min(90, num(p,'laenge',220) / 2))` mit `heightScale: 2` (`modules.ts:947`). Ziehen am Höhengriff erhöht `laenge` um 2·Δ, die Höhe steigt also nur bis `laenge = 180` (Höhe 90) und bleibt danach stehen, während `laenge` weiter bis 500 läuft. Der Nutzer sieht ein Feld, das sich ändert, und ein Modul, das nicht mehr wächst. Nicht als Fehler bestätigt, weil die Sättigung gewollt sein kann (Lasche wird gefaltet) — aber undokumentiert.

---

## 4. Verdächtige Fehler (SUSPECTED / nicht abschließend verifiziert)

### GP-22 · P2 · SUSPECTED — M18: „gemeinsame Bodennaht" bei drei getrennten Schnittteilen

`i18n/de.ts:1413`: „Alle Stufen teilen sich eine gemeinsame Bodennaht". Geometrie: drei Teile `stufenfach-1/2/3` mit 98/122/146 mm Höhe, alle `netY = 20`, Unterkante jeweils NZ. Es gibt kein Feld, das eine Überlappung/Staffelung der drei Teile beschreibt, und die Naht kann nicht „gemeinsam" sein, wenn die Teile getrennt zugeschnitten werden. Entweder fehlt eine Teilungslinie (ein Teil mit Staffelmarkierungen) oder die Anweisung ist falsch. **Zu klären mit der Nähpraxis**, nicht am Code.

### GP-23 · P2 · SUSPECTED — Zeilenpackung erzeugt systematisch Nahtzugaben-Überlappung

Nachgewiesen: zwei M02 nebeneinander → Nahtfelder überlappen 20 × 100 mm, keine Meldung. Das kann Absicht sein (Taschen werden mit versäuberten Kanten aufgesetzt, die NZ verschwindet unter der Naht) — dann ist aber die Existenz von `seamRect`/`V-G-23` inkonsistent, weil dieselbe Situation bei freier Positionierung eine Warnung erzeugt. **Zu entscheiden:** entweder „NZ-Überlappung in der Zeile ist zulässig" dokumentieren und `V-G-23` entsprechend vereinheitlichen, oder Zeilenmodule mitprüfen.

### GP-24 · P2 · SUSPECTED — Punktzahl teilweise durch Hausnorm statt durch Konstruktionsqualität

Gemessen: identisches Projekt, nur NZ 4 / 10 / 20 → Score 89 B / 89 B / **88 C** (`V-G-24` greift bei NZ 20). Bei Stoffbreite 900 → 1500 mm bleibt `usedH` konstant, die Auslastung fällt von 88,5 % auf 53,1 %. Die Bewertung belohnt damit eine Hausnorm (NZ ≤ ~15 mm) und eine schmale Stoffbahn — beides keine Konstruktionsfehler. **Zu prüfen:** ob `V-G-24` bei NZ 20 fachlich gerechtfertigt ist (Nahtfelder außerhalb des Panels) oder nur eine Folge von GP-03.

### GP-25 · P3 · SUSPECTED — `V-G-26` (Eingriffsfreiraum) prüft nur `accessClearanceTopMm > 0`

`construction.ts:803–833`: Module mit `accessClearanceTopMm = 0` werden übersprungen. Für M04 ist der Wert 12, für M21 16 — aber die tatsächliche Griffhöhe hängt an Parametern (`gegenstandDicke`, `inhaltTiefe`), die nicht einfließen. Konservativ, aber nicht maßhaltig; ohne Domänenprüfung nicht als Fehler belegbar.

---

## 5. Fehlende Tests

Die Suite ist umfangreich (533 Fälle, `fast-check`-Property-Suite, 95 Assertions in `free2d-industrial.test.ts`) — aber sie prüft **Struktur**, nicht **Maßhaltigkeit**. Konkret fehlt:

| Nr. | Fehlende Prüfung | Heute aufgedeckter Fehler |
|---|---|---|
| T-1 | **Footprint ⊇ Schnittteile** (Netz eines jeden Teils ≤ Modulmaß) | GP-01, GP-02 |
| T-2 | **`seamRect` ⊇ Schnittteile** in Weltkoordinaten | GP-03 |
| T-3 | **Faltkante ↔ Nählinie** (Abstand 0, Netz = eine Lage) | GP-04 |
| T-4 | **Geometrie ↔ Operationstext** (Umschlag-Seite) | GP-05 |
| T-5 | **`cut − net` = 2·NZ** oder deklarierter Zusatz, bei NZ 4/10/20 | GP-06 |
| T-6 | **Feldgrenzen beim Import** (min−1 / max+1 je Feld) | GP-07 |
| T-7 | **`parametric.outer* === width()/height()`** über alle Parametervarianten | GP-08 |
| T-8 | **Kapazität konsistent zur Regel** (`fits ⇔ kein Fehler`) | GP-09 |
| T-9 | **Fix behebt Finding** (Property über alle Findings) | GP-10 |
| T-10 | **Regel-Invarianz unter Rotation** für achsenabhängige Regeln (M21) | GP-11 |
| T-11 | **Parameter-Wirkung**: jedes Feld verändert mindestens ein Schnittteil | GP-12 |
| T-12 | **Regel-Erreichbarkeit**: jede Regel-ID durch mindestens eine Fixture auslösbar | GP-14 |
| T-13 | **Hash-Vollständigkeit** über alle `Instance`-Felder | GP-15 |
| T-14 | **Testlauf grün** als CI-Pflicht (aktuell rot) | GP-16 |
| T-15 | **Regel-ID-Abdeckung**: jede `ruleId` mindestens einmal in `src/_tests` | GP-14 (50/81) |

Bemerkenswert: `properties.test.ts:134` (P-06) prüft genau die *halbe* Aussage — `netRect` liegt **im** Schnittteil. Die andere Hälfte (`Schnittteil liegt im Modul`) fehlt, und mit ihr die gesamte Fehlerklasse GP-01/GP-02.

---

## 6. Kritische Abhängigkeiten

| # | Kopplung | Risiko | Belegt durch |
|---|---|---|---|
| A-1 | `modules.ts` ⇄ `parametric.ts` (21 duplizierte Formelsätze) | jede Parameteränderung muss doppelt gepflegt werden; bereits divergiert | GP-08, GP-09, GP-17 |
| A-2 | `modules.ts` ⇄ `industrial.ts` (`edgeAllowances` als zweites Nahtmodell) | Kollisionserkennung rechnet mit anderen Zahlen als der Zuschnitt | GP-03 |
| A-3 | `layout()` ⇄ `buildPieces()` (keine gemeinsame Invariante) | Footprint ≠ Stoff → freigegebene Fehlzuschnitte | GP-01, GP-02 |
| A-4 | `project.ts` (Zod + `validateProject`) ⇄ Feldgrenzen in `modules.ts` | Import akzeptiert Unmögliches | GP-07 |
| A-5 | `fixes.ts` ⇄ `construct()` (keine Rückkopplung) | Fixes ohne Wirkung, `store.ts` prüft nur den Hash | GP-10, GP-15 |
| A-6 | `PARAM_RULES` ⇄ Feldgrenzen | Regler klemmt falsch | GP-17 |
| A-7 | `evaluation.ts` (Regel-Sets, Punktabzüge) ⇄ tatsächlich erzeugte Regeln | tote Zweige, Punktzahl nicht erklärbar | GP-18, GP-24 |
| A-8 | `PRACTICE`-Konstanten ⇄ Bewertung | Hausnorm beeinflusst Note (NZ 20 → C) | GP-24 |
| A-9 | `projectHash` ⇄ UI/Store/Print-Footer | Hash als Änderungsidentität unvollständig (`locked`, `xMm/yMm` nur wenn gesetzt) | GP-15 |
| A-10 | `nesting.allowedRotationsForPiece` ⇄ `foldEdge`-Rotation in `buildPieces` | beide rotieren Faltkanten, aber das Netz rotiert nicht mit → GP-04 wird beim 90°-Modul noch unschärfer | `nesting.ts:858–894`, `construction.ts:1060–1110` |
| A-11 | `pdf.ts`/`export.ts` ⇄ `parametric.ts` | Kundendokument zeigt andere Maße als der Zuschnitt | GP-08 |

**Empfehlung zur Entkopplung:** Eine Datei `moduleGeometry.ts` als einzige Quelle pro Modul (`width/height`, `pieces`, `extraEdge`, Kapazitätskennzahlen). `parametric.ts` behält nur `functionClass`, `compatibility` und `capacity`-Ableitung aus dieser Quelle. Damit verschwinden A-1, A-6, A-11 auf einen Schlag.

---

## 7. Priorisierte Handlungsempfehlungen

### Sofort (P0 — vor jedem Release)

1. **GP-01 + GP-02:** Footprint und Schnittteile zusammenführen. Pragmatisch: `width()/height()` liefern das **Netz-Maß des größten Schnittteils**; damit kann kein Modul mehr breiter/höher nähen als es reserviert. Test T-1 als Property über alle 21 Module und alle Feldextreme.
2. **GP-02:** `carrierGeometry()` für M04 einführen (Netz + 2·NZ), benutzt von `modules.ts`, `parametric.ts`, `V-M04-04`.

### Kurzfristig (P1 — nächster Sprint)

3. **GP-03:** `seamRect` aus den Schnittteilen ableiten; `V-G-23` auch für Zeilenmodule (oder GP-23 explizit als zulässig dokumentieren).
4. **GP-04 + GP-06:** `PieceSpec` um `extraEdge`/`foldAt` erweitern; Netz beginnt an der Faltkante; Dokumentation §6.1 nachziehen.
5. **GP-05:** M02-Umschlag auf die richtige Seite (oder Operation auf `press-top`).
6. **GP-07:** Feldgrenzen in `validateProject` prüfen (T-6).
7. **GP-08:** `evaluateModuleParametrics` auf `width()/height()`/`pieces()` stützen (T-7). Danach GP-09/GP-17 fallen mit.
8. **GP-10:** `applyFixStep` mit Revalidierung (T-9).
9. **GP-11:** M21-Regeln in gedrehtem Kontext + Bezug `channelFreeMm`.
10. **GP-16:** Testlauf grün machen (Benchmark auf Ungleichungen umstellen), sonst ist jede weitere Arbeit ungeschützt.

### Mittelfristig (P2)

11. **GP-15:** `locked` in den Hash (oder Fix-Invalidierung entkoppeln).
12. **GP-13:** `V-G-25` an die überdeckte Fläche binden, nicht an die bloße Existenz eines M21.
13. **GP-12:** `steg` implementieren oder entfernen; `sections < 2` als Fehler.
14. **GP-14:** Regel-Erreichbarkeit + Regel-ID-Abdeckung als generierte Tests (T-12, T-15).

### Laufend (P3)

15. **GP-18/GP-19:** Regelkatalog und `evaluation.ts`-Sets aus dem Code generieren und im CI gegen die Doku diffen.
16. **GP-20:** Live-Vorschau drosseln (rAF) — kein Korrektheits-, aber ein Nutzungsproblem auf Tablets.

### Empfohlene Reihenfolge mit Begründung

GP-16 zuerst (ohne grüne Suite ist jede Änderung blind) → dann GP-01/GP-02 (Freigabe falscher Zuschnitte ist der einzige Fehler mit physischem Schaden) → dann GP-03/GP-04 (schließt die Fehlerklasse strukturell) → dann GP-08 (beseitigt drei Folgefehler gleichzeitig) → dann der Rest.

---

### Anhang: Prüfmethodik

- **Statisch:** vollständige Lektüre von `geometry.ts`, `practice.ts`, `parametric.ts`, `modules.ts` (alle 21 Definitionen), `construction.ts`, `placement.ts`, `industrial.ts`, `fixes.ts`, `project.ts`, `nesting.ts` (Kern + Invarianten), `evaluation.ts`, `export.ts`, `pdf.ts`, `store.ts`, `Properties.tsx`, `Canvas.tsx`.
- **Dynamisch:** 70+ Probe-Testfiles unter `app/.audit/` (nicht im Repo belassen), je `npx vitest run --config .audit/probe.config.ts .audit/probeNN.test.ts`; alle Zahlen dieses Berichts stammen aus diesen Läufen (Default-Parameter, NZ 10, sofern nicht anders angegeben).
- **Grenzen:** Es wurden keine realen Stoffproben genäht; Domänenaussagen (Faltkante, Umschlag, Nahtfeld) beruhen auf der im Repo dokumentierten Praxis (`geometry-engine.md`, `construction-rules.md`, `i18n/de.ts`) und auf Nähkonventionen. Punkte, bei denen die Absicht unklar blieb, sind als SUSPECTED geführt (GP-22 … GP-25).
- **Nicht geprüft:** React-Rendering, Persistenz/IndexedDB, Playwright-Abnahme (kein Browser in der Prüfumgebung), Bundle-Größen.
