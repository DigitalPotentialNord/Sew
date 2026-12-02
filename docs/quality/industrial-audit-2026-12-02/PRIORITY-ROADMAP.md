# PRIORITY-ROADMAP — vom Prototyp zum marktfähigen Produkt

**Basis:** `FINDINGS.json` (44 Befunde, 2026-12-02) · **Commit:** `d9c1fb5`
**Ziel:** Die Freigabe des Produkts („0 Fehler · exportierbar") soll wieder bedeuten, dass der
Schnittzuschnitt physisch ausführbar und das Material ausreichend ist.

Reihenfolge-Prinzip: **zuerst die Messbarkeit, dann die Freigabe, dann die Inhalte, dann die
Oberfläche.** Ohne Schritt 0 lässt sich kein späterer Schritt beweisen.

---

## Schritt 0 · Messbarkeit herstellen (Voraussetzung für alles Weitere)

**Warum zuerst:** 613 Unit-Tests sind grün, während ein P0-Fehler durchläuft. Solange die
Invarianten nichts fangen (IA-12) und 87 Regeln stumm sind (IA-21), ist „alle Tests grün"
kein Qualitätsbeweis.

| Aufgabe | Befunde | Abnahmekriterium |
| --- | --- | --- |
| Regel-Erreichbarkeit als CI-Job: Sweep über 27 Module × Feldgrenzen × Panelgrößen × 12 Formen × 9 Außenmodule, Bericht der stummen Regeln | IA-21, IA-22 | Der Job läuft in CI; die Liste stummer Regeln ist leer oder begründet ausgenommen |
| Invarianten erweitern: pairwise keine Zuschnitt-Überlappung · Fußabdruck ≥ Zuschnitt · `seamRect` im Panel · `spineLines` sortiert · `meters`-Konsistenz | IA-12, IA-01, IA-27, IA-14 | Die vier Fehlerszenarien aus IA-12 liefern je ≥ 1 Verstoß |
| Benchmark-Test mit Schwelle (`construct` ≤ 15 ms bei 24 Modulen) | IA-39 | Test läuft in CI und schlägt bei Überschreitung fehl |
| Doku-Zahlen generieren statt abschreiben (CI-Prüfung gegen Messwerte) | IA-36 | CI scheitert, wenn `AGENTS.md`/`README.md` von den Messwerten abweichen |
| i18n-Vollständigkeit per AST über alle `t()`-Aufrufe | IA-28, IA-20 | Kein `t()`-Aufruf mit unbekanntem Schlüssel; kein Regel-Detail mit `piece.` |

**Aufwand:** klein (3–5 Tage) · **Risiko:** keines (nur Tests/CI)

---

## Schritt 1 · P0: Freigabe wieder wahr machen

| # | Aufgabe | Befund | Abnahmekriterium |
| --- | --- | --- | --- |
| 1.1 | **Eine Quelle für die Modul-Außenmaße.** `parametric.outerWidthMm/outerHeightMm` wird zur einzigen Wahrheit; `ModuleDef.width/height` leitet daraus ab; Rotation wird zentral behandelt | IA-10, IA-01 | Für alle 27 Module × 4 Rotationen: `def.width/height === parametric.outer*`; M07/M08 stimmen überein |
| 1.2 | **Fußabdruck = Zuschnitt.** `occupied()` und `buildPieces()` verwenden denselben Wert; `inhaltTiefe` verbreitert beides | IA-01 | Das Repro-Projekt (2 × M01, `inhaltTiefe 25`) liefert `errorCount > 0`, `canExport.ok === false`; pairwise Schnittfläche aller `cutRects` = 0 |
| 1.3 | **Stoffbreite blockiert die Freigabe.** `canExport` verlangt `fabricPlan.valid === true`; V-G-12 wird bei `oversizedPieceIds` zum Fehler; neuer Fix `splitPanel`/`widenFabric` | IA-02 | Alle drei Vorlagen bei 400 mm: `errorCount > 0`, Freigabe gesperrt, ein anwendbarer Fix vorhanden |
| 1.4 | **Invarianten als harte Sperre** in `construct()` (nicht nur Diagnose) | IA-12 | Ein Projekt mit Invarianten-Verstoß ist nie `canExport.ok` |

**Aufwand:** mittel (1–2 Wochen) · **Risiko:** mittel — 1.1 berührt Geometrie und Zuschnitt
aller 27 Module; die 613 bestehenden Tests sind dabei das Sicherheitsnetz, die Golden-Hashes
(`8cc11318`/`16b4a049`/`02b4ab9d`) müssen bewusst neu gesetzt werden.

---

## Schritt 2 · P1: Produktversprechen einlösen

| # | Aufgabe | Befunde | Abnahmekriterium |
| --- | --- | --- | --- |
| 2.1 | **Fachliche Operationsreihenfolge** (Sub-Phasen-Priorität statt Zufalls-ID) | IA-03 | `index(op.final-check) > max(index(op.attach-*))` für alle Modulkombinationen |
| 2.2 | **Autosave + Warnung beim Schließen** (Debounced auf `revision`, `beforeunload`/`pagehide`, echter „Gespeichert"-Indikator) | IA-04, IA-29 | `setPar` + Debounce ⇒ `loadCurrent()` enthält die Änderung; Neuladen erhält Projekt **und** Anleitungsfortschritt |
| 2.3 | **Undo vollständig** (`dismissed` in den Undo-Stapel) | IA-05 | Nach `dismiss` + `undo` ist die Meldung wieder sichtbar |
| 2.4 | **Fixe mit Nachvalidierung und Alternativen** (`applyFix` → `{project, resolved, remaining}`; Zielwerte auf `LIMITS` klemmen; Fix-Kette bei Unerreichbarkeit) | IA-07, IA-08 | Für jedes Finding mit Fix: entweder entfernt der Fix das Finding, oder die UI meldet es und bietet eine Alternative |
| 2.5 | **Bandware als Länge** statt Rechteck mit Höhe 0; eigener Abschnitt im Zuschnittplan | IA-06 | Kein 0-Fläche-Rechteck im Plan; `rv-band`/`elastik-band`/`kanal-teilung` erscheinen mit Länge |
| 2.6 | **Rollenkompatibilität in der UI** (Bibliothek filtert/sperrt, Drop-Ziele ebenso) | IA-09 | Für jede der 12 Formen sind nur kompatible Außenmodule aktiv; V-G-35 entsteht nicht mehr durch reguläre Bedienung |
| 2.7 | **Bibliothek ohne stillen Datenverlust** (`{ok, evicted}`, Warnung, Kapazität konfigurierbar) | IA-11 | Bei voller Bibliothek: Rückmeldung statt `true`; kein Projekt verschwindet unbemerkt |

**Aufwand:** mittel (2–3 Wochen) · **Risiko:** niedrig — überwiegend Store/UI, durch
`store.test.ts` (37 Tests) abgesichert.

---

## Schritt 3 · P2: Nachvollziehbarkeit der Berechnungen

Das Produktversprechen lautet „jede Berechnung mit Formel". Genau das ist heute an mehreren
Stellen nicht eingelöst.

| # | Aufgabe | Befunde | Abnahmekriterium |
| --- | --- | --- | --- |
| 3.1 | **Basis und Menge aus einer Funktion** je Materialart (Fläche, Packhöhe, Kurzwaren, Garn); `sources` immer gefüllt | IA-14, IA-15, IA-16 | Für jede `MaterialLine` reproduzieren `basisValues` die `display`-Menge (± 1 cm / 1 mm); `sources.length > 0` |
| 3.2 | **Kaufhinweise je Spezifikation** und nur bei Bezug (Mindestabnahme); Einzelpositionen bei Zusammenfassung | IA-17 | Kein Hinweis am falschen Typ; Elastik/Garn haben Hinweise; Merge erhält `sources` |
| 3.3 | **Fachnamen statt interner Keys** in Regeltexten und Zuschnitttabellen; Kapazität mit Klartext | IA-20, IA-25 | Kein Detail/Label enthält `piece.` oder eine rohe Modul-ID; PDF-Tabelle paginiert statt `slice(0,14)` |
| 3.4 | **Stückhinweise sichtbar machen** (`noteKey` in SVG/HTML/PDF) oder entfernen | IA-18 | Entweder enthält jeder Export die Note jedes Teils, oder `noteKey` und die 74 Texte sind entfernt |
| 3.5 | **ISO-Angaben in beide Exporte** (gemeinsame Kompositionsfunktion in `core`) | IA-19 | PDF und HTML enthalten dieselbe ISO-Kennung je Schritt |
| 3.6 | **Bewertung mit Verarbeitungsqualität** (Nahtzugabe-Fenster, Verstärkungen, Stichlänge) + dokumentierte Gewichte | IA-23 | Nahtzugabe 4 und 10 ergeben unterschiedliche Scores |
| 3.7 | **Radius-Bereich dynamisch** und Klemmung im Modell | IA-24, IA-44 | Kein Radius im UI-Bereich erzeugt V-G-05/V-G-15; `piece.radius ≤ min(w,h)/2` |
| 3.8 | **Import klemmt auf Feldgrenzen** mit Warnliste | IA-13 | `saumbreite 5000` wird geklemmt und gemeldet |
| 3.9 | **Wirkungslose Parameter** anbinden oder entfernen (`M02 steg`, `sections ≥ 2`) | IA-26 | Jeder Parameter ändert die Konstruktion; `sections 1` nicht konstruierbar |
| 3.10 | **Falzlinien zentral sortieren** | IA-27 | Jedes `piece.spineLines` ist monoton steigend |
| 3.11 | **Außenmodule sichtbar** (viewBox aus echter Bounding-Box) und Koordinatenfelder passend | IA-30, IA-31 | Jedes `exterior`-Rect liegt im `viewBox`; X/Y-Felder decken den Koordinatenraum ab |
| 3.12 | **Fehlende i18n-Schlüssel** ergänzen | IA-28 | `t()` gibt für keinen verwendeten Schlüssel den Schlüssel zurück |
| 3.13 | **Stumme Regeln** je ID entscheiden (Bedingung korrigieren / Bereich erweitern / entfernen) | IA-21, IA-22 | Nach Schritt 0 berichtet der CI-Job keine unbegründet stumme Regel |

**Aufwand:** groß (3–5 Wochen, parallelisierbar) · **Risiko:** niedrig bis mittel — 3.1 und 3.6
ändern sichtbare Zahlen bzw. Bewertungen und brauchen eine Abstimmung mit der Produktseite.

---

## Schritt 4 · P3: Politur und Belege

| # | Aufgabe | Befunde |
| --- | --- | --- |
| 4.1 | Dateiname mit Zeitstempel; Seitenzahl aus einer Quelle (`totalPages` = HTML = PDF) | IA-33, IA-34 |
| 4.2 | PDF-Zeichensatz: Unicode-Schrift einbetten oder fachliche Ersatztabelle (`⌀`, `·`) | IA-35 |
| 4.3 | `locked` in den Hash; Kommentar `anchors.ts` korrigieren | IA-32, IA-40 |
| 4.4 | CI: `flaky > 0` sichtbar machen und ab Schwelle scheitern lassen | IA-38 |
| 4.5 | Performance: `construct()`-Memo während Drag, rAF-Drosselung | IA-39 |
| 4.6 | Kopierliste mit Genauigkeitskennzeichnung („ca.") | IA-43 |
| 4.7 | Kalibriertabelle für `practice.ts` (Wert, Quelle, Datum, Methode) und Testdruck-Protokoll | IA-37, IA-42 |
| 4.8 | Browser-Verifikation nachholen: E2E in einer Umgebung mit Chromium ausführen und die 11 nicht geprüften Alt-Befunde (M-20, M-26, M-29, M-37, M-38, M-44, M-48, M-54, M-60, M-69, M-70) abschließen | IA-41 |

**Aufwand:** klein bis mittel (1–2 Wochen) · **Risiko:** keines

---

## 5. Abhängigkeiten (kritischer Pfad)

```
Schritt 0 (Messbarkeit)
   └─► IA-12 Invarianten ──► IA-01 (P0) ──► IA-02 Freigabe
                              ▲
        IA-10 eine Maß-Quelle ┘
IA-10 ──► IA-24/IA-44 Radius  ·  IA-36 M21-Regeln
IA-07 ──► IA-08 Fix-Kette     ·  IA-04 ──► IA-29 Fortschritt · IA-11 Bibliothek
IA-14 ──► IA-15 ──► IA-16 ──► IA-17 (Materialkette in dieser Reihenfolge)
IA-20 ──► IA-25 (Label-Auflösung vor Tabellen-Umbau)
IA-18 ──► IA-19 (gemeinsame Export-Komposition)
IA-21 ──► IA-22 ──► IA-23 (Regelbestand bereinigen, bevor die Bewertung umgebaut wird)
```

**Kritischer Pfad:** Schritt 0 → IA-12 → IA-10 → IA-01 → IA-02. Erst danach ist jede weitere
Änderung belegbar.

---

## 6. Definition of Done je Befund

Ein Befund gilt als erledigt, wenn **alle vier** Punkte erfüllt sind:

1. der in `FINDINGS.json` unter `regressionTest` genannte Test existiert und ist grün;
2. die Repro aus `repro` liefert das in `expected` beschriebene Verhalten (nachvollziehbar mit
   einer Vitest-Datei gegen `construct()`);
3. `npx tsc --noEmit`, `npx eslint .`, `npx vitest run`, `npm run build`, `npm run size` sind grün;
4. die betroffenen Doku-Stellen (`AGENTS.md`, `docs/product/*`, `docs/engineering/*`) sind
   angepasst — und die Zahlen werden generiert, nicht abgeschrieben (IA-36).

---

## 7. Reihenfolge für GitHub-Issues

Vorschlag (vor jedem Anlegen Duplikatprüfung: `gh issue list --state all --search "<Stichwort>"`;
Stand 2026-12-02: **0 offene Issues**, 27 PRs, alle geschlossen):

1. ein Issue pro **P0/P1-Befund** (IA-01 … IA-11) — 11 Issues, jeweils mit Repro, Erwartung,
   Regressionstest und den `dependsOn`-Verknüpfungen aus `FINDINGS.json`;
2. ein Sammel-Issue je **Cluster** für P2: „Material-Basis nachrechenbar" (IA-14/15/16/17),
   „Export-Inhalte" (IA-18/19/20/25/34/35), „Regelwerk bereinigen" (IA-21/22/23/24/44),
   „UI-Konsistenz" (IA-26/27/28/29/30/31/43);
3. ein Issue „Doku-Zahlen generieren" (IA-36/40) und eines „Browser-Verifikation nachholen"
   (IA-41/42 + die 11 nicht geprüften Alt-Befunde);
4. `IA-37` (Kalibrierung) als eigenes Issue mit dem Hinweis, dass es eine **Hardware-Aufgabe**
   ist und nicht im Code gelöst werden kann.

Keine bestehenden Issues ändern: Es sind keine offen.
