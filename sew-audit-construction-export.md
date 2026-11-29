# Audit: Konstruktionskern & Export (Sew / „Organizer Studio")

**Stand:** 2026-11-29 · **Basis:** `DigitalPotentialNord/Sew` @ `b303bf9` (`arena/2baf74b0-sew`) · App-Version 0.1.0
**Umfang:** `src/core/{construction,modules,nesting,export,pdf,fixes,invariants,evaluation,practice,geometry,placement,parametric}.ts`, `src/i18n/de.ts`, Export-/Pattern-/Instructions-UI, zugehörige Tests und die Spezifikationen `docs/engineering/{construction-rules,export-system}.md`.
**Charakter:** reines Lese-Audit. Es wurden **keine** Dateien im Repository geändert (der Bericht selbst liegt als neue, nicht committete Datei im Repo-Root).

---

## 1. Auftrag, Methode, Reproduzierbarkeit

### 1.1 Fragestellungen

1. Stimmen Konstruktionskern (Geometrie, Regeln, Operationsgraph) und Spezifikation überein?
2. Sind die Exporte (SVG, Druck-HTML, PDF) geometrisch maßhaltig, inhaltlich korrekt und konsistent zueinander?
3. Wo weichen Implementierung, deutsche Texte und Dokumentation voneinander ab?
4. Welche Befunde sind belegt (CONFIRMED), welche nur aus dem Code ableitbar (SUSPECTED), welche offen (NOT VERIFIED)?

### 1.2 Vorgehen

- Vollständige Lektüre der oben genannten Kernmodule und der beiden Engineering-Spezifikationen.
- **76 Wegwerf-Sonden** (`zz-probe1…zz-probe74`, jeweils nach Lauf gelöscht) als Vitest-Tests gegen die echten Kernfunktionen: `construct()`, `packFabric()`/`nestPieces()`, `buildPrintHtml()`, `buildPdf()` (inkl. zlib-Inflate der PDF-Objekte, um Text zu prüfen), `checkConstructionInvariants()`, `applyFix()`.
- Prüfmaßstab: die in `export-system.md` definierten Abnahmekriterien **T-X-01…T-X-16** und die Regel-/Graph-Spezifikation in `construction-rules.md` (§4, §5).

### 1.3 Reproduzierbare Kommandos

```bash
cd app
npm install --no-audit --no-fund     # node_modules ist gitignored
npx tsc --noEmit                      # → 0 Fehler
npx eslint .                          # → 0 Fehler
npx vitest run --config vitest.config.ts
# → 532/533 Tests grün; einziger Fehlschlag: src/_tests/nesting.test.ts:473
#   (erwartet 286, tatsächlich 282 — veralteter Benchmark, s. §5.2)
```

**Nicht ausgeführt:** Playwright-E2E (`tests/acceptance.spec.ts`, `editor-redesign.spec.ts`) — im Sandkasten sind keine Browser installiert; die Specs wurden nur gelesen. Ebenso **nicht** ausgeführt: physischer Probedruck (T-X-14) und echtes Browser-Paginating der Druck-CSS.

### 1.4 Statuslegende

| Status | Bedeutung |
|---|---|
| **CONFIRMED** | Durch Sonde/Lauf belegt (Zahlen im Befund). |
| **SUSPECTED** | Aus Code + Doku zwingend ableitbar, aber nicht separat ausgeführt. |
| **NOT VERIFIED** | Offener Punkt, bewusst nicht behauptet. |

Priorität: **P0** = unbrauchbares/falsches Ergebnis oder Datenverlust · **P1** = falsche oder irreführende Nutzerinformation, defekter Reparaturpfad · **P2** = Vertrags-/Dokuverstoß, Robustheit, wichtige Politur · **P3** = Kosmetik, toter Code, Doku-Drift.

---

## 2. Zusammenfassung

**Es wurde kein P0-Befund gefunden.** Der Kern ist erstaunlich solide: Geometrie, Tiling, Naht-/Falzlogik und die Regelabdeckung sind konsistent; alle 104 emittierten Regel-IDs haben deutsche Titel und Detailtexte; ein 40-Modul-Stresstest und ein Modul×Seite×Rotation-Sweep erzeugen **keine** Invariantenverletzung. Die Probleme liegen fast alle an der **Nahtstelle zum Nutzer**: Exporttexte, Reihenfolgen, Zählungen und Reparaturwege.

| Priorität | Anzahl | Kurzfassung |
|---|---|---|
| **P0** | 0 | — |
| **P1** | 7 | Finish-Reihenfolge falsch · Export trotz nicht schneidbarer Teile · Rohschlüssel in Meldungen · `widenBase`-Fix ohne Wirkung · Duplikat-IDs im Zuschnitt · Plan-Labels als Roh-IDs · `noteKey` nirgends gerendert |
| **P2** | 9 | Seitenzahlen divergieren · Teilezahl = Zeilen statt Stück · PDF ignoriert verworfene Warnungen · Bytes nicht deterministisch · Dateinamen · Nahtzugabe am Modulrand · `safe()` zerstört Sonderzeichen · Modulschritte ohne Modulbezug · Parametrik ignoriert Rotation |
| **P3** | 8 | 14-Zeilen-Kappung ohne Ellipse · PDF hart deutsch · HTML-Tabellenkopf · Radius-Klemme · Invarianten-Lücken · HTML-Anleitung ohne Umbruch · toter Code/Verträge · Grammatik |

**Gesamteindruck:** Die „Konstruktionswahrheit" ist belastbar; die **Präsentationsschicht ist die Schwachstelle**. Wer das Audit nur nach einer Zahl liest: Die drei Vorlagen erzeugen 22/35/37 Druckseiten im HTML, aber 21/34/36 im PDF — und genau eine dieser Differenzen (die fehlende Klebematrix) ist ein Spezifikationsbruch, die andere (Anleitungsumbruch) ein Zufall des Layouts.

---

## 3. Befunde

### 3.1 Befundindex

| ID | Prio | Titel | Status |
|---|---|---|---|
| P1-1 | P1 | Finish-Phase: `final-check` liegt **vor** `attach-button`/`attach-snap` | CONFIRMED |
| P1-2 | P1 | Überbreite Teile blockieren den Export nicht; SVG kennzeichnet sie nicht | CONFIRMED |
| P1-3 | P1 | Rohschlüssel `piece.*` in Regeltexten | CONFIRMED |
| P1-4 | P1 | `widenBase`-Fix ist jenseits `LIMITS.baseWidthMm.max` wirkungslos | CONFIRMED |
| P1-5 | P1 | Schnittteil-IDs sind nicht instanz-namespaced → mehrdeutige Zuschnittliste | CONFIRMED |
| P1-6 | P1 | Zuschnittplan (HTML **und** PDF) beschriftet mit Roh-IDs, abgeschnitten | CONFIRMED |
| P1-7 | P1 | `noteKey` wird von keiner Ansicht und keinem Export gerendert | CONFIRMED |
| P2-1 | P2 | Seitenzahl-Vertrag: PDF = `totalPages − 1` bzw. `totalPages + n`; Klebematrix fehlt im PDF | CONFIRMED |
| P2-2 | P2 | Teilezahl = Anzahl Einträge statt Σ`count` (Zuschnitt, Deckblatt, `op.cut`) | CONFIRMED |
| P2-3 | P2 | PDF-Deckblatt zählt verworfene Warnungen; PDF listet gar keine Warnungen | CONFIRMED |
| P2-4 | P2 | PDF-Bytes sind zeitabhängig (T-X-13 verletzt), auch HTML/JSON | CONFIRMED |
| P2-5 | P2 | Dateinamen weichen von `export-system.md` §4 ab | CONFIRMED |
| P2-6 | P2 | `seamAllowanceMm` wirkt nicht auf Modul-Randzugaben (Naht kreuzt Bund) | CONFIRMED |
| P2-7 | P2 | PDF-`safe()` ersetzt `⌀ ≥ ≤ ↔` durch `?` | CONFIRMED |
| P2-8 | P2 | Modulschritte ohne Modulbezug (identische, nicht zuordenbare Zeilen) | CONFIRMED |
| P2-9 | P2 | Parametrische Auslegung ignoriert Rotation (Außenmaß widerspricht dem Teil) | CONFIRMED |
| P3-1 | P3 | PDF-Modultabelle still auf 14 Zeilen gekappt | CONFIRMED |
| P3-2 | P3 | PDF-Texte hart deutsch, `PdfStrings` nur teilweise genutzt | CONFIRMED |
| P3-3 | P3 | HTML-Materialtabelle: leere Spalte, „G" über Grundlagen; „1 Module"/„1 Seiten" | CONFIRMED |
| P3-4 | P3 | Eckenradius > h/2 bleibt im Modell, wird nur beim Rendern geklemmt | CONFIRMED |
| P3-5 | P3 | Invarianten sind bei `errCount > 0` blind; INV-08 prüft `final-check` nicht | CONFIRMED |
| P3-6 | P3 | HTML-Anleitung ist **eine** Section ohne interne Umbrüche | CONFIRMED |
| P3-7 | P3 | Toter Code/Vertragsdrift (`stitchLengthMm`, Modul-`dependsOn`) | CONFIRMED |
| P3-8 | P3 | Grammatik/Plural in Exporttexten | CONFIRMED |

---

### 3.2 P1-Befunde

#### P1-1 · Finish-Phase: Abschlusskontrolle vor Knopf/Druckknopf
**Status:** CONFIRMED · **Ort:** `core/construction.ts:1473–1500`, `core/invariants.ts:129–157`

`buildOperations()` hängt `attach-button`/`attach-snap` korrekt an `op-turn` — aber ein **Phasenschlüssel** entscheidet die Reihenfolge:

```ts
// construction.ts:1499
`${PHASE_ORDER.indexOf(n.phase)...}|${(n.moduleId ?? 'zz').padStart(6, '0')}|${n.seq...}`
```

`'zz'` wird mit `'0'` aufgefüllt, alle Modul-IDs beginnen mit `'m_…'`. `localeCompare('0000zz','m_…') < 0` **und** `'0' < 'm'` in jeder Kollation — modul-lose Operationen gewinnen **immer** innerhalb einer Phase. Ergebnis für ein Projekt mit nur M08 (Knopf):

```text
1 cut · 2 press · 3 insert-strap · 4 close-panel · 5 turn
6 topstitch · 7 final-check · 8 attach-button
```

Die Anleitung sagt also: „Fertigstellung prüfen" **bevor** der Knopf angenäht wird. `op-final` hat zudem eine fest verdrahtete Abhängigkeit nur auf `op-topstitch` (`:1491`) und kennt die Modul-Endschritte nicht. **INV-08 meldet dafür keine Verletzung** (Sonde: `violations: []`), weil es nur `op-close`/`op-turn` gegen `attach-*` prüft.

**Wirkung:** falsche Nähreihenfolge in jeder Anleitung mit Knopf/Druckknopf/Verschluss — und die dokumentierte „Pflicht"-Eigenschaft „Reihenfolge = Graph" (`construction-rules.md` §5.2) ist an dieser Stelle durchbrochen.
**Vorschlag:** Sortierschlüssel auf `(phaseIdx, moduleSeq?)` umstellen, modul-lose Ops hinter Modul-Ops der gleichen Phase einsortieren (z. B. `\uffff` statt `'zz'`), `op-final` an **alle** Ops der Finish-Phase hängen; INV-08 um die Regel „`final-check` nach allen `attach-*`" erweitern.

---

#### P1-2 · Überbreite Teile blockieren den Export nicht — und das SVG schweigt
**Status:** CONFIRMED · **Ort:** `core/construction.ts:1547–1560` (V-G-12 ist `warn`), `core/export.ts:24–32`, `core/export.ts:150–212`

Sonde mit Vorlage „strick" und `fabricWidthMm = 400`:

| Kennzahl | Wert |
|---|---|
| `fabricPlan.valid` | `false` |
| `panel-aussen` | **536 mm** breit, platziert bei `x = 0` |
| SVG-Pfad rechte Kante | **x = 556** (Bahn ist 400 breit) |
| Findings | genau 1× `V-G-12` (`warn`) |
| `errorCount` / `canExport` | 0 / **ok**, Score 89, Note „C" |

Der Export ist also freigegeben, obwohl das Hauptpanel breiter als der Stoff ist. Der 2D-Plan im **Druck-HTML** markiert das Teil immerhin rot (`export.ts:231–232`), aber:

- `toSvg()` zeichnet ausschließlich mit festen Strichen (`STYLE`) und **ignoriert `fitsWidth`** — kein Rot, kein Warnhinweis, das Teil ragt sichtbar über die Bahn hinaus.
- Die einzig sichtbare Meldung ist `V-G-12` — und die zeigt einen Rohschlüssel (P1-3).

**Wirkung:** Ein Nutzer kann ein Muster drucken/exportieren, das sich mit dem eingestellten Stoff **nicht zuschneiden lässt**, ohne dass der Export ihn stoppt oder das SVG es markiert.
**Vorschlag:** Mindestens `error` für Panel/Futter bei Überbreite (oder `canExport` an `fabricPlan.valid` koppeln — Achtung: dann sind viele Bestandsprojekte gesperrt), `fitsWidth` in `toSvg`/`placedPieceSvgGroup` einfärben, Bahnrahmen auf `max(fabricWidth, maxPieceRight)` erweitern **und** kennzeichnen.

---

#### P1-3 · Rohschlüssel in Regeltexten
**Status:** CONFIRMED · **Ort:** `core/construction.ts:1554, 1572, 1586`; `core/i18n/de.ts:1466` (`t()` fällt auf den Schlüssel zurück)

```ts
values: { teil: pc.nameKey, breite: Math.round(pc.w), stoff: p.settings.fabricWidthMm }
```

`t()` ersetzt Platzhalter **einmalig** und rekursiert nicht. Ausgabe im HTML-Export/Panel:

> „Teil **piece.panel-aussen** ist 536 mm breit, dein Stoff 400 mm."

Betroffen: `V-G-12` (Stoffbreite), `V-G-20` (Einlagenbreite), `V-G-18` (Mindestmaß). In der UI fällt es auf, weil dort derselbe Text gerendert wird (`Warnings.tsx:66`, `Properties.tsx:588`); im **PDF** ist es zusätzlich sichtbar, sobald Warnungen gedruckt würden (derzeit nur als Zahl, s. P2-3).
**Vorschlag:** `values: { teil: t(pc.nameKey) }` beim Aufbau der Meldung **oder** `t()` rekursiv auflösen; Test: kein `rule.*.detail`-Ergebnis darf `/[a-z]+\.[a-z-]+/` als Teilstring enthalten.

---

#### P1-4 · `widenBase`-Fix ist oberhalb des Limits wirkungslos
**Status:** CONFIRMED · **Ort:** `core/fixes.ts:62–66`, `core/practice.ts:121` (`baseWidthMm.max = 600`)

Ist die benötigte Breite > 600 mm, clampt `applyFix` auf 600. Beispiel (Kanalfüllung > 100 %, `widenBase` schlägt 1060 mm vor): Projekt bleibt bei 600, **Fehler bleibt bestehen**. Der Store erkennt das als „kein Effekt" (`store.ts:935–937`, Toast `toast.fixNoEffect`) und verwirft den Fix — der Button ist damit eine Sackgasse ohne Erklärung, warum das Modell nicht größer werden darf.

**Wirkung:** Nutzer mit sehr breiten Projekten können den Fehler nicht über den angebotenen Fix lösen; es gibt keinen Hinweis auf das Limit.
**Vorschlag:** Fix-Vorschlag vor dem Anbieten gegen `LIMITS` prüfen; bei Kappung entweder `removeModule`/Teilen anbieten oder den Text „max. 600 mm" nennen. Zusätzlich: `applyFindingFix` sollte bei identischem Ergebnis eine erklärende Meldung zeigen statt nur „keine Wirkung".

---

#### P1-5 · Schnittteil-IDs sind nicht instanz-namespaced
**Status:** CONFIRMED · **Ort:** `core/modules.ts:55` (`base()` setzt `id: key`), `core/construction.ts:959–1130` (keine ID-Namespacing beim `mk()`)

Zwei M01-Instanzen erzeugen zweimal `id = 'fach'` (mit unterschiedlichen Maßen), die Vorlage „strick" erzeugt **sechs** `kanal`-Teile (42/40/40/39/39/38 mm breit). Folgen:

- Zuschnittliste (HTML `export.ts:449–453`, PDF `pdf.ts:429–441`): mehrere Zeilen mit identischem Namen, unterscheidbar nur über die Maße; `data-piece` im SVG ist mehrfach vergeben (die `g id`s werden dedupliziert, die Datenattribute nicht).
- Seitenzuordnung/Klebematrix (`export.ts:461–468`): Zeile „kanal · 40 × 234 mm" ohne Herkunft.
- Materialherleitung (`sources`) und Fix-Zuordnung arbeiten mit derselben ID — Kollisionen sind derzeit nur deshalb folgenlos, weil alle Verbraucher über `sourcePieceIndex` statt ID gehen.

**Wirkung:** Beim Nähen nach Papier ist nicht erkennbar, welches der sechs Kanäle zu welchem Modul gehört; bei zwei gleich großen Teilen ist die Zuordnung gar nicht auflösbar.
**Vorschlag:** Beim `mk()` im Modulkontext `id = `${m.instanceId.split('_').pop()}-${spec.id}`` oder `spec.id` + laufende Instanznummer; gleichzeitig Anzeigename aus `nameKey` + Nummer bilden (hilft auch P1-6). Achtung: IDs stehen in `sources`, Tests und ggf. in gespeicherten Findings-Keys (`rule|kind|id|values`) — Migration nötig.

---

#### P1-6 · Zuschnittplan beschriftet mit Roh-IDs und schneidet Wörter ab
**Status:** CONFIRMED · **Ort:** `core/export.ts:436` (HTML), `core/pdf.ts:340–350` + `:256–262` (PDF)

Der HTML-Plan übergibt `(pl) => c.pieces[pl.sourcePieceIndex]?.id` — also die interne ID statt `nameKey`. Der PDF-Plan nutzt `labelText` aus `FabricPlanVisualModel`, das aus derselben ID gebildet wird. Beobachtete Labels (Sonde):

```text
HTML: '1. panel-aussen' · '2. lasche (1/2)' · '6. ohrring-leiste (1/…' · '7. ring-band'
PDF : '9. fac' · '11. elastik-tr' · '12. panel-aussen'
```

Die Zuschnittliste **darunter** zeigt dagegen korrekt „Panel außen", „Lasche", „Ketten-Panel". Zwei Darstellungen desselben Teils auf derselben Seite widersprechen sich. Die Kürzung geschieht zusätzlich zweimal (Modell `truncateLabel`, dann PDF-`slice`) — deshalb „ohrring-leiste (1/…" und „fac".
**Wirkung:** Der Plan ist die einzige maßstäbliche Orientierung beim Zuschnitt — unlesbare/inkonsistente Labels entwerten ihn.
**Vorschlag:** `resolvePieceName` überall auf `t(nameKey)` umstellen (die UI macht das in `FabricPlanDiagram.tsx:50` bereits richtig); Kürzung nur einmal, mit Ellipse; bei Duplikaten Instanznummer anhängen (P1-5).

---

#### P1-7 · `noteKey` existiert auf jedem Schnittteil — und wird nie angezeigt
**Status:** CONFIRMED · **Ort:** `core/types.ts:60`, `core/modules.ts` (41 Treffer), `core/construction.ts:1019, 1041`

Alle **45** Schnittteile der drei Vorlagen tragen einen `noteKey` (11/11, 13/13, 21/21). In `src/i18n/de.ts` existieren **47** `note.*`-Schlüssel. Konsumenten gibt es **keinen**: weder `PatternView` (Karten, Detail-Modal), noch `buildPrintHtml`, `toSvg` oder `pdf.ts` lesen `noteKey`; nur der i18n-Vollständigkeitstest greift ihn ab.

Beispiele für verlorene Information:
- `note.elastik-laenge`: „Bandlänge exakt gerechnet — nicht kürzen, bevor die Loops liegen."
- `note.teilungsnaehte`: „Teilungsnähte von unten nach oben, oben verriegeln."
- `note.ring-band`, `note.lasche-doppelt`, `note.polster`.

**Wirkung:** Die im Datenmodell teuer gepflegte Nähinformation erreicht den Nutzer nie — ausgerechnet die Hinweise, die Fehlbedienung verhindern („nicht kürzen").
**Vorschlag:** `noteKey` in der Teilekarte (Pattern), im Druck (unter der Zuschnitt-Tabelle oder als Fußnote je Kachel) und im PDF rendern; Test, der für jedes `note.*` einen Renderpfad nachweist.

---

### 3.3 P2-Befunde

#### P2-1 · Seitenzahl-Vertrag: PDF ist `totalPages − 1` — oder mehr
**Status:** CONFIRMED · **Ort:** `core/export.ts:327–334` (`totalPages = 5 + tiles`), `core/pdf.ts:362–472`

| Vorlage | Kacheln | `totalPages` | HTML-Sections | PDF-Seiten |
|---|---|---|---|---|
| schmuck | 17 | 22 | 22 | **21** |
| makeup | 30 | 35 | 35 | **34** |
| strick | 32 | 37 | 37 | **36** |
| 55 Schnittteile / 77 Kacheln | 77 | 82 | 82 | **85** |
| 73 Schnittteile / 86 Kacheln | 86 | 91 | — | **95** |

Ursachen: `totalPages` zählt fünf Kopfseiten (Deckblatt, Material, Zuschnitt, **Klebematrix**, Anleitung). Das PDF hat **keine Klebematrix** (`pdf.ts` kennt nur Deckblatt → Material → Zuschnitt+Plan → Kacheln → Anleitung) → −1. Bei großen Projekten läuft die **Zuschnittliste** über mehrere Seiten und die Anleitung ebenfalls (jede benötigte Seite wird real erzeugt) → PDF > `totalPages`.
Gleichzeitig ist die HTML-Zahl nur ein **DOM-Zähler**: Die Anleitung ist eine einzige `<section>` (P3-6), gedruckt können daraus mehr Seiten werden als 22/35/37.

**Wirkung:** Drei verschiedene „Seitenzahlen" für dasselbe Dokument; die in der Pattern-Ansicht angezeigte Zahl stimmt nie mit dem PDF überein. `export-system.md` §3.2 schreibt die Klebematrix als Seite 4 **verbindlich** vor.
**Vorschlag:** Eine gemeinsame Seitenmodell-Funktion (Abschnitte + Umbruchschätzung), die HTML, PDF und `totalPages` speist; Klebematrix auch im PDF; HTML-Anleitung in mehrere Sections aufteilen (P3-6).

---

#### P2-2 · Teilezahl = Zeilenzahl statt Stückzahl
**Status:** CONFIRMED · **Ort:** `core/construction.ts:1450`, `core/export.ts:397`, `core/pdf.ts:387`

`teile: pieces.filter(p => p.kind === 'cut').length` zählt **Einträge**, nicht `Σ count`. Konkret:

| Stelle | Anzeige | Tatsächlich zu schneiden |
|---|---|---|
| schmuck, `op.cut-pieces` | „Alle **11** Schnittteile" | **14** (`lasche` ×2, `ohrring-einlage` ×2, `ohrring-leiste` ×2) |
| schmuck, Deckblatt (HTML+PDF) | „**11** Teile" | 14 |
| makeup, Deckblatt | „**13** Teile" | 13 |
| strick, Deckblatt | „**21** Teile" | 21 |
| M02 (2 Stege) | „Alle **4**" | 5 |
| 16×M01 | „**34** Teile" | 34 (hier zufällig gleich) |

Die Materialzeilen rechnen dagegen korrekt mit `Σ count` (`construction.ts:1255`), ebenso die Fläche — der Widerspruch steht also im selben Dokument („11 Teile" vs. „14× zuschneiden" in der Tabelle).
**Vorschlag:** Überall `Σ count` verwenden (eine Hilfsfunktion), Text „Schnittteile" ggf. in „Positionen (N Stück)" trennen.

---

#### P2-3 · PDF-Deckblatt zählt verworfene Warnungen — und druckt keine
**Status:** CONFIRMED · **Ort:** `core/pdf.ts:392–400`; `core/ui/App.tsx:620–626`

Der HTML-Pfad filtert korrekt:

```ts
c.findings.filter(f => f.severity === 'warn' && !state.session.dismissed.includes(findingKey(f)))
```

Der PDF-Pfad nutzt `c.findings.filter(f => f.severity === 'warn')` — **ohne** Dismiss-Filter. Sonde: eine per UI verworfene Warnung erscheint im PDF-Deckblatt weiter als „0 Fehler · 1 Hinweise". Umgekehrt enthält das PDF **überhaupt keine Warnungsliste** (nur die Zählzeile), während das HTML sie unter dem Warnblock auflistet.
**Wirkung:** „Verwerfen" wirkt im PDF nicht; gleichzeitig fehlt der inhaltliche Warnhinweis, den die Zahl ankündigt. Nutzer sieht eine Zahl ohne Text.
**Vorschlag:** Dismiss-Filter zentralisieren (eine Funktion `openFindings(c, dismissed)`), PDF-Deckblatt um die Liste (max. n, mit „…") ergänzen, `PdfStrings` um die Warnzeilen erweitern.

---

#### P2-4 · Export-Bytes sind zeitabhängig (T-X-13 verletzt)
**Status:** CONFIRMED · **Ort:** `core/pdf.ts` (Info-Dict/ObjStm), `core/ui/App.tsx:597`, `core/project.ts:353`

- Zwei `buildPdf`-Läufe im **selben** Sekundenfenster sind byte-identisch; mit 2 s Abstand unterscheiden sie sich (erste Differenz bei Byte 18251, Datei 19086 B). Die `CreationDate`/`ModDate` liegen in einem Flate-komprimierten ObjStm (nur per `inflateSync` sichtbar) — ein Byte-Grep nach `CreationDate` täuscht.
- `toFile()` stempelt `exportedAt = nowIso()`; das JSON-Projekt ist damit nie reproduzierbar.
- Der HTML-Footer enthält `new Date().toLocaleDateString('de-DE')`.

`export-system.md` T-X-13 fordert „2 Exporte → identische Bytes (Pfad B)". Das ist heute für **alle drei** Formate falsch; der zugehörige Test prüft nur Seitenzahlen, nicht Bytes.
**Wirkung:** Golden-/Regressionsvergleich unmöglich; „dasselbe Projekt, anderes PDF" ist für Nutzer nicht erklärbar (der Footer suggeriert Determinismus über `projectHash`).
**Vorschlag:** `pdf-lib`-Metadaten auf feste Werte setzen (`modDate`/`creationDate` überschreiben, `updateFieldAppearances: false`), `exportedAt` optional/`--deterministic`, Datum aus dem HTML entfernen oder auf `project.updatedAt` stützen. Test: Byte-Gleichheit über zwei Sekunden.

---

#### P2-5 · Dateinamen weichen von der Spezifikation ab
**Status:** CONFIRMED · **Ort:** `core/export.ts:595–606`

Implementiert: `{slug}_{base}.{ext}` (z. B. `stricknadel-organizer-fuer-oesen_muster.svg`).
Spezifiziert (`export-system.md` §4): `{slug}-{breite}x{hoehe}mm-{grundform}-{yyyy-mm-dd}.{ext}`);
`timestampForFile()` existiert, wird aber **nur als Anzeige** in Pattern/Project-View benutzt, nie im Dateinamen. Der bestehende Test (`export.test.ts:177–187`) **zementiert** die Abweichung.
**Wirkung:** Downloads sind ohne Öffnen nicht unterscheidbar (Größe/Form/Datum fehlen); genau das ist die in der Spec beschriebene Motivation.
**Vorschlag:** Signatur `fileName(project, base, ext)` mit Maßen/Form/Datum; Tests anpassen; `-2`,`-3`-Suffix beim Download ergänzen (heute nicht vorhanden).

---

#### P2-6 · `seamAllowanceMm` wirkt nicht auf Modul-Randzugaben
**Status:** CONFIRMED · **Ort:** `core/construction.ts:698–730` (V-G-24), Modul-Randzugaben in `layout()`

Sonde M06, `seamAllowanceMm = 20`, `nadellaenge 120`, 2 Paare:

| Wert | Beobachtung |
|---|---|
| `edgeAllowances` | oben 10 mm **fix**, rechts/unten/links = nz |
| `seamRect` | `x = −10` (ragt links über das Nähfeld hinaus) |
| Finding | 1× `V-G-24` (`warn`), „Überstand 10" |
| Export | `canExport: ok`, Score 88, Note „C" |

Der Fix (`moveModuleFree` auf x = 20) funktioniert und beseitigt V-G-24 — aber der Zustand selbst ist nur eine Warnung, obwohl die Nahtzugabe des Moduls die Bund-Naht kreuzen würde. INV-19 prüft nur, dass `seamRect` das `rect` umschließt, nicht, dass es im Panel bleibt.
**Wirkung:** Ein Modul kann mit seiner Nahtzugabe in den Bund/Falz ragen; der Export bleibt erlaubt.
**Vorschlag:** Kantenzugaben aus `nz` ableiten (oder Oberkante bewusst als Sonderfall dokumentieren), V-G-24 bei Überschreitung des Bundbereichs auf `error` heben, INV um „`seamRect` innerhalb Panel/`netRect`" ergänzen.

---

#### P2-7 · PDF-`safe()` zerstört Sonderzeichen
**Status:** CONFIRMED · **Ort:** `core/pdf.ts:28–39`

`safe()` ersetzt `⌀ → ?`, `≥ → ?`, `≤ → ?`, `↔ → ?` (nur `→ × · – —` haben echte Ersatzformen). Betroffene Strings (7):

```text
op.attach-button   „Knopf (⌀ 18 mm) …"      → PDF: „Knopf (? 18 mm) …"   [belegt]
basis.knopf        „⌀ {durchmesser} mm"
f.knopf            „Knopf ⌀ {d} mm"
props.swapSides    „↔"
param.alt.reduceStretch / buttonTab / windowZip  (≤ / ≥)
```

Sonde: Der Text steht exakt so im dekomprimierten PDF-Content-Stream.
**Wirkung:** Ausgerechnet die Maßangabe für Knöpfe verliert ihr Symbol; in Anleitungen und Materialgrundlagen erscheint ein Fragezeichen.
**Vorschlag:** Ersatzzeichen definieren (`⌀ → "Ø"` bzw. `"D"`, `≥ → ">="`, `≤ → "<="`, `↔ → "<->"`), Reihenfolge der `replace`-Kette prüfen, Test: kein `?` in PDF-Texten aus `de.ts`.

---

#### P2-8 · Modulschritte sind nicht zuordenbar
**Status:** CONFIRMED · **Ort:** `core/construction.ts:1461` (`values: { ...op.values, modul, nr }`), `src/i18n/de.ts` (kein String enthält `{modul}` oder `{nr}`)

Jede Moduloperation bekommt `modul` (Name-Key) und `nr` (Instanznummer) mit — **kein** deutscher Text verwendet die Platzhalter. Folge in der Anleitung (Sonde):

```text
Verstärkung aufbügeln (214 mm hoch, innerhalb der Nahtzugabe).   ×5
```

Fünf identische Zeilen für fünf verschiedene Kanäle; nichts sagt, welches Modul oder welcher Kanal gemeint ist. Bei mehreren Instanzen desselben Typs ist die Anleitung nicht ausführbar, ohne zu raten.
**Wirkung:** Die im Datenmodell vorhandene Information (Modulname, Nummer) wird verworfen; die Anleitung wird bei realistischen Projekten (M06 wird mehrfach verbaut) mehrdeutig.
**Vorschlag:** `{modul}`/`{nr}` in alle modulbezogenen `op.*`-Texte aufnehmen, z. B. „Verstärkung aufbügeln — Kanal {nr} ({modul}), {hoehe} mm …"; alternativ Instanzname in der UI voranstellen. Test: bei ≥2 Instanzen desselben Typs müssen sich die gerenderten Texte unterscheiden.

---

#### P2-9 · Parametrische Auslegung ignoriert Rotation
**Status:** CONFIRMED · **Ort:** `core/construction.ts:451` (`evaluateModuleParametrics(inst.typeId, inst.params, ctx0)` — ohne `rotation`), Anzeige in `export.ts:388`, `pdf.ts:407–409`, `Properties.tsx:293`

| Fall | platziertes Rect | Parametrik / Exportzeile |
|---|---|---|
| M06 `rot 270` | 314 × 26 | 26 × 314 (Summary „26 × 314 mm") |
| M01 `rot 90` | 66 × 116 | 116 × 66 |

Die Parametrik beschreibt weiterhin die ungedrehte Auslegung. In der Eigenschaften-Karte, der HTML-Modultabelle und der PDF-Deckzeile steht damit ein Außenmaß, das dem gezeichneten Teil widerspricht. Die **Geometrie** ist korrekt (Rotation wird in `buildPieces` sauber transformiert, s. §4.1) — nur die Auslegungsdarstellung nicht.
**Wirkung:** Nutzer liest eine Größe, die nicht zum Muster passt; bei der Platzierungsprüfung (Kanalhöhen) wird die gedrehte Größe dagegen korrekt verwendet.
**Vorschlag:** Rotation in die Anzeige einrechnen (`outerWidth/Height` tauschen bei 90/270) oder explizit „Auslegung (ungedreht)" kennzeichnen.

---

### 3.4 P3-Befunde

#### P3-1 · PDF-Modultabelle still auf 14 Zeilen gekappt
**Status:** CONFIRMED · **Ort:** `core/pdf.ts:405`

`for (const m of c.modules.slice(0, 14))` — 16 Module (Sonde) ergeben 14 Zeilen, **ohne** Ellipse, ohne „+2 weitere", ohne Seitenumbruch. Die HTML-Variante (`export.ts:385`) listet alle. Zusätzlich bricht die Schleife bei Platzmangel ab (`if (y < p.bottom + …) break`), sodass auch < 14 Zeilen unvollständig sein können.
**Vorschlag:** Kappung mit sichtbarem Hinweis oder Überlauf auf eine Folgeseite.

#### P3-2 · PDF-Texte hart deutsch
**Status:** CONFIRMED · **Ort:** `core/pdf.ts` (`'Material'`, `'Zuschnitt'`, `'Anleitung'`, `'Anleitung (Fortsetzung)'`, `'Modul-Auslegung …'`, `'Alle Prüfungen bestanden.'`, `'Klebekante'`, `'Fadenlauf'`)

`PdfStrings` deckt nur Titel/Untertitel/Kalibrierung/Material/Zuschnitt/Anleitung/Footer/Stück ab; Abschnittstitel und Zeilenstatus sind Literale. Das ist heute unkritisch (nur `de.ts` existiert), macht aber jede Lokalisierung zu einer Codeänderung und ist eine Architekturdrift gegenüber `export-system.md` (T-X-15-Kontext: keine externen Requests, aber auch keine doppelten Sprachen).
**Vorschlag:** Abschnittstitel in `PdfStrings` aufnehmen.

#### P3-3 · HTML-Materialtabelle: leere Spalte, falsche Kopfzeile
**Status:** CONFIRMED · **Ort:** `core/export.ts:414–427`

```html
<th>Material</th><th>Masse</th><th></th><th>Fadenlauf</th>
```

Zelle 3 enthält das Zertifikat („exakt"/„geschätzt") — die Spalte hat **keinen** Kopf. Zelle 4 enthält die **Grundlage** („31 Teile · 6,4 dm² · Zuschnitt auf 1400 mm · 22 % Verschnitt") — darüber steht „Fadenlauf". Zusätzlich: `op.close-panel` sagt immer „{module} Module" („1 Module", Sonde), das PDF schreibt „1x - 1 Seiten" (Plural in der App-Formatierung), Deckblatt „1 Hinweise".
**Vorschlag:** `PrintStrings` um `certainty`/`basis` erweitern und korrekt zuordnen; Pluralisierung für 1/≠1.

#### P3-4 · Eckenradius > h/2
**Status:** CONFIRMED · **Ort:** `core/construction.ts` (radius = `cornerRadiusMm`), `core/geometry.ts:148–149` (Rendern clampt)

`cornerRadiusMm = 60` bei einem 80 mm hohen Teil: `roundedRectPath` klemmt auf 40, das Modell behält 60 (`piece.radius`), V-G-03 ist nur eine Warnung. Export/SVG und Vorschau sind dadurch konsistent (beide klemmen), aber die Zahl im Eigenschaften-Panel und im Finding stimmt nicht mit der gerenderten Geometrie.
**Vorschlag:** Radius beim Erzeugen der Teile klemmen und im Finding den effektiven Wert nennen.

#### P3-5 · Invarianten-Lücken
**Status:** CONFIRMED · **Ort:** `core/invariants.ts:200–268`, `:129–157`

- Die 2D-Überlappungs-, Breiten- und Höhenprüfung (INV-15/16/17) ist an `if (errCount === 0)` gekoppelt: sobald **ein** Fehler existiert, prüfen die Invarianten diese Eigenschaften gar nicht mehr. Genau dann wären sie am wertvollsten (stille Zusatzfehler).
- INV-08 prüft `op-close`/`op-turn` gegen `attach-*`, aber **nicht** `final-check` gegen `attach-*` → P1-1 bleibt unbemerkt.
- INV-19 prüft nur „`seamRect` umschließt `rect`", nicht die Lage im Panel (P2-6).
**Vorschlag:** Gating entfernen (oder auf „nur wenn Fehler zu dieser Regelklasse existieren" verfeinern), INV-08 um die Finish-Kante erweitern.

#### P3-6 · HTML-Anleitung ist eine einzige Section
**Status:** CONFIRMED · **Ort:** `core/export.ts:523–531`

Alle Schritte stehen in `<ol class="steps">` **einer** `.page`. Die Seitenzahl (`totalPages`) zählt sie als **eine** Seite, gedruckt werden bei großen Projekten mehrere. Die Druck-CSS (`page-break-after: always` je `.page`) fragmentiert die Section zwar, aber ohne Kopf-/Fußzeile und ohne „Fortsetzung"-Kennzeichnung. Das PDF macht es korrekt (eigene Seiten mit Header).
**Wirkung:** „Druckseiten (A4)"-Anzeige untertreibt, und der Ausdruck hat keine Orientierung auf Folgeseiten.
**Vorschlag:** Schritte in Häppchen à ~40 Zeilen auf mehrere Sections verteilen (gemeinsame Funktion mit dem PDF-Seitenmodell).

#### P3-7 · Toter Code / Vertragsdrift
**Status:** CONFIRMED

- `PRACTICE.stitchLengthMm = 3` wird **nirgends** verwendet; der Garnverbrauch ist rein `Nahtlänge × 3,4` (`construction.ts:1361`). Der Kommentar „Stichlänge für die Garnverbrauchsschätzung" verspricht mehr, als berechnet wird (Basis-String nennt auch nur „Nahtlänge × Faktor").
- `dependsOn` in Moduldefinitionen (63 Vorkommen, alle `[]`) wird von `buildOperations` **ignoriert**: jede Moduloperation bekommt `deps: [cutId]` (`construction.ts:1461`). Die Vertragsklausel „`press → stitch-saum` erzwingt der Graph" gilt für Module also nicht — die Reihenfolge entsteht nur über `seq`.
- `migrate()` lässt `schemaVersion > SCHEMA_VERSION` unverändert durch; `fromFile()` lehnt es sauber ab (verifiziert, **kein** Defekt).

#### P3-8 · Grammatik/Plural in Exporttexten
**Status:** CONFIRMED

`„1 Module"` (op.close-panel), `„1 Seiten"` (PDF-Zuschnitt: `2x - 1 Seiten`), `„1 Hinweise"` (PDF-Deckblatt). Alle drei entstehen, weil Pluralformen fest im String bzw. in der App-Formatierung stehen.

---

## 4. Bereichsbewertung

### 4.1 Konstruktionskern — **gut**

| Aspekt | Bewertung |
|---|---|
| Grundgeometrie (`panelW = 2·width + spine`, `+2·nz`) | konsistent; Sonde: Panel 552 × 240 bei nz 20, `netRect {20,20,512,200}`, Falzlinien x = 294/326 |
| Rotation 90/180/270 | **korrekt**: `netX/netY` und `foldEdge` werden exakt mitgedreht (`construction.ts:1054–1115`). Die scheinbar asymmetrischen Zugaben (z. B. M01 `fach` 96×136 mit Netz 66×116 bei (10,10)) stammen aus einseitigen Saum-/Einschlagkanten und sind **kein** Fehler |
| Tiling | korrekt: Nutzfläche 190×267 mm, Kacheln ≤ 180×250 mm, 10 mm Klebestreifen, Seiten-IDs A1/B2 |
| Naht-/Falzlinien, `seamRect`-Berechnung | plausibel; INV-19 greift |
| Materialherleitung (Fläche, Meterware, 4 Nachkommastellen) | korrekt, stabile Prüfschlüssel (`kind::labelKey::spec`) über Größenänderungen |
| Garnverbrauch | nachvollziehbar (`×3,4`), aber siehe P3-7 |
| Performance | `construct` ≈ 25 ms (24 Module), ≈ 73 ms (20 freie Module, 0 Fehler/22 Warnungen) — unauffällig |

### 4.2 Regelwerk & Fixes — **gut, mit einem Sackgassen-Fix**

- **Abdeckung:** 104 emittierte Regel-IDs, **alle** mit `de`-Titel und -Detailtext (maschinell geprüft, 0 Lücken; 0 verwaiste Textschlüssel).
- **Fix-Sweep:** Alle angebotenen Fixes wurden angewandt; **nur** `widenBase` (P1-4) läuft ins Leere bzw. gegen das Limit. `moveModuleFree` (V-G-24) funktioniert (Sonde: `seamRect.x` −10 → 0, Finding weg).
- **Fixes sind deterministisch** (INV-12: kein Uhrstempel im Kern) — korrekt umgesetzt.
- **Schwäche:** `applyAllFixes` hat 12 Passes mit `seenKeys`, verhindert Endlosschleifen; bei Fixes ohne Wirkung bleibt aber nur ein Toast.

### 4.3 Operationsgraph — **strukturell gut, Sortierung fehlerhaft**

DAG, Kahn mit totalem Schlüssel, Zyklus = Exception: vorbildlich. Aber der Schlüssel selbst ist falsch (P1-1), und Module bringen ihre `dependsOn` nicht ein (P3-7). Bei 8 Rebuilds frisch erzeugter identischer Projekte ergaben sich 6/8/8 verschiedene Op-Reihenfolgen (Modul-IDs sind zufällig, `padStart(6)` neutralisiert sie nicht). Für **dasselbe** Projektobjekt ist die Reihenfolge über 20 Läufe stabil — der Determinismus-Vorwurf betrifft also die Reproduzierbarkeit über Projekt-Neuanlagen, nicht den Laufzeitpfad.

### 4.4 Export (SVG / HTML / PDF) — **maßhaltig, inhaltlich inkonsistent**

**Geometrisch verifiziert:** Kalibrierquadrat 50 mm, Bahnrahmen 1400/1372/350/10, Kachelgrößen, 10-mm-Klebstreifen, SVG-Koordinaten = mm, keine `<g id>`-Duplikate. Alle Seitenlängen und `<g id>`-Dedup korrekt.

**Inhaltlich:** Die drei Ausgabeformen erzählen unterschiedliche Geschichten (P1-6, P2-1, P2-2, P2-3). Besonders sichtbar: gleiche Seite im Druck-HTML enthält Plan (Roh-IDs) und Liste (Klartextnamen) mit widersprüchlichen Bezeichnern.

### 4.5 i18n — **vollständig, aber mit Renderlücken**

Alle `mat.*`, `piece.*`, `op.*`, `rule.*` lösen auf; `t()`-Fallback auf den Schlüssel ist als Sicherheitsnetz richtig, verdeckt aber P1-3. `values` enthalten teils Daten ohne Platzhalter (P2-8) und teils Rohschlüssel (P1-3).

### 4.6 Dokumentation vs. Code — **driftet an vier Stellen**

| Doku-Aussage | Code |
|---|---|
| Klebematrix = Pflichtseite 4 (`export-system.md` §3.2) | fehlt im PDF (P2-1) |
| Dateiname `{slug}-{w}x{h}mm-{form}-{datum}` (§4) | `{slug}_{base}` (P2-5) |
| T-X-13 deterministische Bytes | zeitabhängig (P2-4) |
| „`press → stitch` erzwingt der Graph" (§5.3) | Modul-`dependsOn` ignoriert (P3-7) |

---

## 5. Test- und Tooling-Lage

### 5.1 Positiv

`tsc --noEmit` und `eslint .` laufen fehlerfrei; 533 Tests, davon 532 grün; die Kernmodule sind gut abgedeckt (Invarianten, Geometrie, Tiling, i18n-Vollständigkeit, DAG-Azyklik über Modulkombinationen).

### 5.2 Der rote Test

`src/_tests/nesting.test.ts:473` erwartet 286 mm, bekommt 282 mm (`legacyZeroGap.usedHeightMm`). Der Kommentar darüber beschreibt bereits die neue 2D-Nesting-Wahrheit (220 mm). Das ist ein **veralteter Benchmark**, kein Produktfehler — er sollte aber nicht dauerhaft rot bleiben, sonst verliert die Suite ihre Signalwirkung.

### 5.3 Tests, die Befunde verdecken

| Test | Problem |
|---|---|
| `pdf.test.ts:79` `expect(pages).toBe(tiles + 4)` | zementiert die fehlende Klebematrix (P2-1) |
| `export.test.ts:177–187` | zementiert das abweichende Dateinamensschema (P2-5) |
| „20 Läufe stabil"-Test | nutzt dasselbe Projektobjekt → kann Cross-Creation-Instabilität (P1-1/P3-7) nicht finden |
| keiner | prüft Dismiss-Filter im PDF (P2-3), `noteKey`-Rendering (P1-7), PDF-Sonderzeichen (P2-7), > 14 Module (P3-1), `final-check`-Reihenfolge (P1-1) |

### 5.4 Nicht ausführbar

Playwright-Runner ohne installierte Browser; E2E-Specs (`tests/acceptance.spec.ts`, `tests/editor-redesign.spec.ts`) wurden nur gelesen. Der physische 100-%-Drucktest (T-X-14) ist ohnehin manuell.

---

## 6. Empfohlene Reihenfolge

**Zuerst (klein, hoher Nutzen, je < 1 h):**

1. **P1-1** Sortierschlüssel: modul-lose Ops hinter Modul-Ops derselben Phase; `op-final` an alle Finish-Ops hängen; INV-08 erweitern. *(Eine Zeile Schlüssel + Test.)*
2. **P1-3** `teil: t(pc.nameKey)` an den drei Stellen.
3. **P2-7** Ersatzzeichen in `safe()`.
4. **P1-7** `noteKey` in Teilekarte und Druckfußnote rendern.
5. **P1-4** `widenBase` vor dem Anbieten gegen `LIMITS` prüfen; sonst alternativen Fix anbieten.

**Dann (Struktur, je 0,5–1 Tag):**

6. **P1-6 + P1-5** Anzeigenamen zentral aus `nameKey` (+ Instanznummer) bilden; IDs instanz-namespacing inkl. `sources`/Finding-Keys migrieren.
7. **P1-2** Exportfreigabe an `fabricPlan.valid` koppeln (mit Migrations-/UX-Pfad), `fitsWidth` im SVG kennzeichnen.
8. **P2-1 + P3-6** Gemeinsames Seitenmodell für HTML/PDF/`totalPages`; Klebematrix ins PDF; Anleitung in mehrere Sections.
9. **P2-3 + P2-2** Ein `openFindings`-Helfer; Teilezahl = Σ`count` überall.
10. **P2-4 + P2-5** Deterministische PDF-Metadaten, Dateinamenschema nach Spec, Tests umstellen.
11. **P2-6 + P2-8 + P2-9** Nahtzugabe am Modulrand, Modulbezug in Op-Texten, Rotationsdarstellung.

**Zum Schluss:** P3-Punkte (Kappung, PdfStrings, Tabellenkopf, Radius, Invarianten-Gating, toter Code, Grammatik) — überwiegend Kosmetik mit kleinem Risiko.

---

## 7. Grenzen der Prüfung

- **Kein Browser, kein Druck:** Playwright/E2E und echte CSS-Fragmentierung (`@page`, `page-break-after`) wurden nicht ausgeführt. Aussagen zur HTML-Druckseitenzahl (P3-6) sind aus CSS + DOM abgeleitet, nicht gedruckt.
- **Kein physischer Maßtest:** T-X-14 (100-%-Druck → 50 mm) ist manuell und blieb offen.
- **PDF-Prüfung auf Textebene:** Inhalte wurden über `zlib.inflateSync` der Content-Streams und `Tj`-Extraktion geprüft; Glyphenbreiten/Rendering (Einbettung, Umlaute) wurden **nicht** pixelgenau verifiziert — nur, dass die Strings korrekt im Stream stehen.
- **Performance:** nur Stichproben (`construct` ≈ 25/73 ms), kein Lastprofil, kein Speicherverbrauch.
- **Nicht geprüft:** restliche UI-Ansichten außerhalb des Exportpfads (Canvas-Interaktion, Undo/Redo, Persistenz), A11y über die vorhandenen Tests hinaus, Verhalten bei sehr großen Projekten (> 100 Module) jenseits der Stichproben.
- **Bewusst nicht „behoben":** Der rote `nesting.test.ts`-Benchmark und alle Befunde sind unverändert im Repo belassen; dieser Bericht ist die einzige neue Datei und nicht committet.

---

*Erstellt auf Basis von 76 Sonden gegen `construct()`, `packFabric()`, `buildPrintHtml()` und `buildPdf()`; alle Sonden nach dem Lauf entfernt. Zahlen in §3 sind Sondenausgaben, keine Schätzungen.*
