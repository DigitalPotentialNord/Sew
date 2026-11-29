# Ringband-Korrektur & Modul-Audit (M01–M21)

Stand: 29.11.2026 · Branch `arena/09ea3840-sew` · Schema 4 · `PRACTICE` 1.4.0

---

## 1. Ringband (M09) — was war falsch, was gilt jetzt

Der Ringhalter war das einzige Modul mit einem **erfundenen Standard**: ein „Ringtyp"
(`schmal` / `standard` / `breit`) ohne reale Entsprechung, dazu eine frei einstellbare
Breite und Höhe. Aus diesen drei Zahlen folgte die Bandbreite — ohne Bezug zur
Ringöffnung. Ein Band konnte damit breiter sein als der Ring, durch den es gefädelt wird.
Außerdem wurde die Modulbreite mit der Bandbreite verwechselt.

**Jetzt gilt (eine Ableitung, eine Quelle — `ringBandMetrics()` in `core/parametric.ts`):**

| Größe | Formel / Quelle |
| --- | --- |
| Ringgröße | Auswahl aus **ISO 8653 / EN 28653**, DE/EU 44–70 (27 ganze Größen). Die Größe **ist** der Innenumfang; Innendurchmesser `d = U/π` auf 0,1 mm. |
| Banddicke | `t = Polsterung + 2 × 0,5 mm` (Außenstoff + Lutter) |
| Bandbreite (Querschnitt) | `b = ⌊√((d − 1,5 mm)² − t²)⌋` — größte Breite, die mit dieser Dicke noch durch den Ring gleitet (1,5 mm Spiel/Toleranz) |
| Ringaußen-Ø | `d + 2 × 1,5 mm` (Profilzuschlag; ISO normt nur den Innenumfang) |
| Teilung | `Ringaußen-Ø + 2 mm` Luft zwischen zwei Ringen |
| Bandlänge | `2 × Endzone + n × Ringaußen-Ø + (n−1) × 2 mm` (Endzone 16 mm Druckknopf / 14 mm Bindeband) |
| Modulfläche | Länge × `⌈Ringaußen-Ø⌉` — die Ringe stehen über das Band hinaus, die Modulhöhe ist **nicht** die Bandbreite |
| Zuschnitt Band | `(Länge + 2 NZ) × (2 × (b + t) + 2 NZ)` — der Schlauch muss den **gesamten** gepolsterten Umfang fassen |

**Nur diese vier Eingaben bleiben:** Ringgröße (Auswahl), Ringzahl (1–16), Polsterung
(0–12 mm), Befestigung (Druckknopf / Bindeband). Breite und Höhe sind berechnet und nur
lesbar; die Größengriffe am Modul sind ausgeblendet.

**Referenzwerte** (Polsterung 6 mm, 6 Ringe):

| Größe | Innen-Ø | Bandbreite | Außen-Ø | Teilung | Länge | max. Ringe | Druckknopf |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 44 | 14,0 | 10 | 17,0 | 19,0 | 144 | 10 | nein (Band < 13,5) |
| 48 | 15,3 | 11 | 18,3 | 20,3 | 152 | 9 | nein |
| 54 | 17,2 | 14 | 20,2 | 22,2 | 163 | 8 | 9,5 mm |
| 58 | 18,5 | 15 | 21,5 | 23,5 | 171 | 8 | 9,5 mm |
| 62 | 19,7 | 16 | 22,7 | 24,7 | 178 | 7 | 12 mm |
| 70 | 22,3 | 19 | 25,3 | 27,3 | 194 | 6 | 12 mm |

Regeln: **V-M09-01** Band länger als der Kanal (Fix: Etui verbreitern), **V-M09-02** Ringzahl
über der Kapazität (Fix: Ringzahl), **V-M09-03** Ring-Ø größer als die Zeilenhöhe (Fix:
Höhe), **V-M09-04** Polsterung passt nicht durch die Ringöffnung (Fix: Polsterung auf das
berechnete Maximum), **V-M09-06** Band zu schmal für die Snap-Kappe (Fix: Bindeband).
V-M09-05 („Band zu lang") ist entfallen — die Kapazitätsgrenze deckt das ab.

## 2. Geprüfte Module

Alle 21 Module wurden gegen die vier Fehlerklassen geprüft — Felder und Rollen
(`PARAM_RULES`), Ableitungen (`width`/`height`/`pieces`), Grenzen und `validate()`,
Platzierung, Industrieprofil, Verwendung in den Vorlagen:

M01 Stofffach · M02 Geteiltes Fach · M03 Reißverschlussfach · M04 Elastikreihe ·
M05 Gurtband-Schlaufe · M06 Nadelkanal · M07 Klettlasche · M08 Knopfverschluss ·
**M09 Ringband** · M10 Ohrringstreifen · M11 Kettenhalter · M12 Werkzeugfach ·
M13 Schutzklappe · M14 Druckknopf-Tasche · M15 Maßbandhalter · M16 Scherenhalter ·
M17 Sicht-RV-Fach · M18 Stufenfach · M19 Bindeband · M20 Tragegriff · M21 Einsatz.

Zusätzlich geprüft: Datenmodell/Migration, Defaults, Vorschau-Proportionen, Zuschnitt- und
Materialmengen, Konfigurator-Darstellung (Feldtypen, Hilfetexte, Lesbarkeit bei 90°) und
die drei Vorlagen (je 0 Fehler / 0 Warnungen).

## 3. Gefundene Defekte und ihre konstruktive Bedeutung

| # | Klasse | Defekt | Konstruktive Bedeutung |
| --- | --- | --- | --- |
| 1 | A | M09: „Ringtyp" schmal/standard/breit ohne Normbezug; Breite/Höhe frei einstellbar | Bandbreite war unabhängig von der Ringöffnung — Ringe konnten nicht über das Band passen |
| 2 | C | M09: Modulhöhe (42/46/48 mm) und Bandbreite waren zwei unabhängige Zahlen | Vorschau und Zuschnitt zeigten ein breites Band, obwohl der Ring nur ~14 mm Durchlass hat |
| 3 | B | M09-Zuschnitt des Schlauchs war `2 × Bandbreite + NZ` | Die 6-mm-Polsterung fehlte im Zuschnitt — das Band ließe sich nicht um die Polsterung wenden |
| 4 | B | M09-Vlieseinlage lief als „zu wendendes Teil" durch V-G-18 | Falscher Fehler „Schnittteil zu klein" für ein eingelegtes Vlies |
| 5 | B | M09-Industrieprofil: Reißverschlussfuß, Box-X nur an einem Ende, QC nur „Snap hält" | Passte nicht zur Mechanik (kein RV), ließ das zweite Bandende unverstärkt, ignorierte das Bindeband |
| 6 | D | M09: Feldbeschriftung tauschte bei 90° „Bandlänge"/„Bandbreite" | Suggerierte, die Bandlänge werde zur Flächenbreite — beides sind intrinsische Maße |
| 7 | D | M09: `breite`/`hoehe` als freie Zahlenfelder editierbar | Direkte Verletzung von „Standard statt Freiheitsgrad" |
| 8 | C | Vorlage „Schmuck": Ringband 163 mm + Ohrringstreifen 106 mm in einer Zeile | Beim Zuklappen trafen die Druckknöpfe aufeinander (V-G-25) — real ein Kratzrisiko |
| 9 | – | Schema v3 speicherte `ringTyp`, `breite`, `hoehe` | Alte Projekte wären nach der Korrektur nicht mehr eindeutig lesbar |
| 10 | D | M09-Feld „Bandbreite" zeigte die **Modulhöhe** (Ringaußen-Ø 21 mm), nicht die Bandbreite (14 mm) | Zwei verschiedene Maße unter einem Namen — genau die Verwechslung, die die Korrektur beheben sollte |
| 11 | D | Auslegungstext zeigte „Ø 17.2 mm" (Punkt) | Deutsche Schreibweise; alle anderen Stellen schreiben „17,2" |

## 4. Durchgeführte Korrekturen

- **`core/ringSizes.ts` (neu):** ISO-8653-Katalog 44–70 als einzige Quelle (Durchmesser
  berechnet, nicht abgeschrieben).
- **`core/parametric.ts`:** `ringBandMetrics()` (Bandbreite, Außen-Ø, Teilung, Endzonen,
  Kapazität, Snap-Auswahl, maximale Polsterung), `minimumRingSizeFor()` für die Migration;
  `PARAM_RULES.M09` neu (Ringgröße `stepped`, Ringe `capacity`, Befestigung `stepped`,
  Polsterung `material` 0–12, Breite/Höhe `dependent`); `resolveParametricChange` begrenzt
  die Ringzahl auf Kanal **und** Durchhängegrenze (Toast mit Grund).
- **`core/modules.ts`:** M09 vollständig neu (Felder, `pieces`, `operations`, `validate`,
  `draw`, `summary`), Zuschnitt mit vollem Schlauchumfang, `derivedDimension()` als
  Anzeigequelle.
- **`core/practice.ts`:** v1.4.0 mit benannten Praxiswerten (Spiel 1,5 mm, Profilzuschlag
  1,5 mm, Ringabstand 2 mm, Mindestbandbreite 10 mm, max. Polsterung 12 mm, Stofflage
  0,5 mm, Snap-Rand 2 mm, Kappen 9,5/12 mm); `ringMaxFunctionalHeightMm` entfernt.
- **`core/project.ts` + `core/construction.ts`:** Schema 4; Migration v3→v4 (Ringzahl,
  Polsterung, Befestigung bleiben; Ringgröße = kleinste physikalisch passende Normgröße;
  alte Breite/Höhe entfallen); Schmuck-Vorlage auf 4 Ringe Größe 54.
- **`core/industrial.ts`:** Steppfuß statt RV-Fuß, Box-X an **beiden** Bandenden,
  QC-Prüfpunkt „Ringband" (Ringe sitzen satt, Verschluss hält), Nahtzugabe an den Bandenden
  je Befestigung, Methodentext neu.
- **UI (`Properties.tsx`, `primitives.tsx`, `styles.css`):** `SelectField` für lange
  normierte Listen (27 Ringgrößen), berechnete Felder nur lesbar, kein Label-Tausch bei
  abgeleiteten Maßen, Polsterung von „erweitert" zu primär (sie erklärt die berechnete
  Bandbreite); abgeleitetes Höhenfeld heißt **„Modulhöhe"** (mit Hilfetext, der gegen die
  Bandbreite abgrenzt).
- **i18n:** Ringgrößen-Optionen mit Durchmesser („Größe 54 · Ø 17,2 mm"), Feld-, Hilfe- und
  Regeltexte, Rollenbegründungen, neue Alternativvorschläge.
- **Tests:** siehe Punkt 7. **Dokumentation:** `docs/engineering/parametric-modules.md`,
  `docs/product/module-library.md`, `docs/ux/interaction-model.md`, `docs/PHASE-3.md`,
  `README.md`, `AGENTS.md` (Hashes, Testzahlen).

## 5. Module ohne Änderung

M01–M08 und M10–M21 bleiben unverändert. Begründung im Einzelnen:

- Ihre Maße hängen an **gemessenen Gegenständen** (M04 Gegenstandsbreite/-dicke, M06
  Nadellänge, M10 Ohrringtyp, M16 Scherenlänge) oder an **Funktionsmaßen** mit echten
  Grenzen (M03 Öffnung, M07 Reichweite, M08 Knopfverhältnis, M11 Hakenabstand, M17
  Fensterhöhe, M18 Stufenversatz, M21 Passform). Kein Modul behauptet einen Standard, den
  es nicht abbildet.
- Abgeleitete Maße sind dort bereits korrekt verdrahtet (M04/M05/M06/M18/M19/M20
  `derivedWidth`/`derivedHeight`, abhängige Breiten bei M10/M11 mit Kapazitätsprüfung).
- Alle 21 Module sind bei Defaults fehlerfrei; die drei Vorlagen bleiben bei 0 Fehlern und
  0 Warnungen.

## 6. Offene technische Fragen

1. **M06 Nadelstärke** ist ein Feld mit 1-mm-Schritt (1–15 mm); 2,5/3,5 mm sind damit nicht
   wählbar. **Bewusst nicht geändert:** das Modell rechnet und zeigt durchgängig ganzzahlige
   Millimeter (`NumberField`/`mm()` runden intern), halbe Millimeter wären eine Änderung am
   gesamten Maßmodell — nicht am Ringband-Auftrag. Wenn gewünscht, als eigenes Vorhaben.
2. **Profilzuschlag 1,5 mm je Seite** für den Ringaußen-Ø ist eine Konstruktionsannahme
   (ISO 8653 normt nur den Innenumfang). Belastbare Herstellerangaben zu Ringschienenstärken
   würden den Wert präzisieren.
3. **Polsterungs-Obergrenze 12 mm** ist eine Designentscheidung, kein Standard; bei
   Ringgröße 44 sind physisch nur 6 mm möglich (wird gemeldet).
4. **Echter Browsertest (Playwright)** war hier nicht möglich (Chromium-Download gesperrt).
   Ersatzweise wurde die Oberfläche mit dem echten Store in einem DOM gerendert und bedient
   (siehe §7): Rollen/Beschriftungen der E2E-Selektoren und der Klickpfad
   „Ringe 10 → 8, Bandlänge 119 → 208" stimmen. Der letzte Beweis bleibt der CI-Lauf.
5. Vorlage „Schmuck": Ringband **4 Ringe** (119 mm). Damit liegt die gefaltete Überdeckung
   mit dem Ohrringstreifen bei **5 mm** — unter der V-G-25-Schwelle von 6 mm, also bewusst
   knapp, aber ohne Warnung; ein Ring mehr löst die (dann richtige) Warnung aus.
6. **`docs/product/module-library.md` §1.3** ist ein Planungsstand; die Tabelle trägt jetzt
   einen Hinweis, dass die IDs in der Implementierung teilweise anders belegt sind.

## 7. Tests und Ergebnisse

| Prüfung | Ergebnis |
| --- | --- |
| `npx tsc --noEmit` | 0 Fehler |
| `npx eslint src` | 0 Fehler |
| `npx vitest run` | **490 Tests / 25 Dateien**, alle grün |
| `npm run verify:templates` | 75 Tests, grün; Vorlagen je 0 Fehler / 0 Warnungen |
| `npm run build` | OK, Editor-Chunk 396,77 kB (gzip 102,36 kB) |
| `PW_NO_SERVER=1 npx playwright test` | **nicht ausführbar** (Chromium-Download blockiert); 53 Tests typgeprüft |
| DOM-Prüfung der Oberfläche (einmalig, jsdom + echter Store) | Ringgrößen-Auswahl (27 Optionen), Felder „Ringe"/„Polsterung"/„Bandlänge (berechnet)"/„Modulhöhe (berechnet)", Eingabe „10" → Speicherwert 8, Bandlänge 119 → 208 mm, Auslegungstext „Ø 17,2 mm · Band 119 × 14 mm" |
| Hashes | schmuck `8cc11318` · makeup `16b4a049` · strick `02b4ab9d` |

**Neue/angepasste Tests:**

- Ringgrößen-Katalog: 27 ganze Größen 44–70 als einzige Optionen, 53,5 ist ungültig,
  Durchmesser 54 → 17,2 mm.
- Ableitung: Bandbreite 14 mm bei Größe 54/Polsterung 6, Zuschnitt `2 × (b + t) + 2 NZ`,
  dickere Polsterung → schmaleres Band, größerer Ring → breiteres Band.
- Unzulässige Kombination (Größe 44 + 12 mm Polsterung) → V-M09-04 mit Fix auf 6 mm.
- Höhe: V-M09-03 als harter Fehler, Fix repariert ihn, Schnittteil wird nicht still
  beschnitten (ersetzt den alten Freihöhen-Test).
- Kopplung: `setParam('ringe', 10/11)` vergrößert die Bandlänge und wird auf die Kapazität
  begrenzt (Toast mit Grund); `resolveParametricChange` liefert die Begründung.
- Migration v3→v4: `ringTyp` + Altmaße → Normgröße, Ringzahl/Polsterung/Befestigung
  erhalten, Nicht-M09-Module unangetastet, migriertes Projekt konstruiert fehlerfrei.
- Vorlagen: 0 Fehler / 0 Warnungen, Rotationskontrakt unverändert (9 Fehler nach Drehung).
- Store-Batch-Test: Paarwahl an die neue Ringbandbreite angepasst (die ersten beiden Module
  der Vorlage passen zusammen nicht mehr auf eine Innenfläche — das ist die korrekte
  Ablehnung, kein Fehler).
