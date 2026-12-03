# Audit 07 — Ergänzende Parametrik-Widersprüche und Negativkontrollen

**Repository:** `DigitalPotentialNord/Sew`
**Basis:** `d9c1fb549b5ebed6e7c430b0c1350cf6b9750444`
**Datum:** 2026-12-03 (UTC)
**Modus:** audit-only; keine Änderung an Produktion, bestehenden Tests oder Bestandsdokumentation
**Veröffentlichung:** Ergänzung zu #89 und #122 sowie Kommentar an #60; kein zweites P0-Ticket.

## 1. Ergebnis

Drei unabhängig reproduzierte Befundfamilien werden zusammengeführt:

1. **M02/M12 (#122):** Die Kapazitätsauswertung rundet den Fachpitch und verwendet bei M12 zusätzlich einen anderen Mindestwert als die blockierende Regel. `fits=true` und `V-Mxx-01`/error können deshalb gleichzeitig auftreten.
2. **M01 (#89, Kommentar):** Die Kapazität verwendet für die Einschlaghöhe nur `saumbreite + 16`, die Regel verlangt dagegen `hoehe >= 2 * saumbreite`. Auch hier ist `fits=true` mit einem blockierenden Fehler vereinbar.
3. **M03 (Erweiterung von #60):** `inhaltTiefe` verbreitert `rv-beutel` und `rv-futter`, nicht den Footprint. Zwei valide M03 können deshalb bei null Fehlern und freigegebenem Export um 25 mm überlappen.

Zusätzlich wurde die Netzauswahl von M17 eigenständig als **#123** angelegt; sie gehört nicht in die drei Widerspruchs-/Kollisionsfamilien und wird in Bericht 08 dokumentiert.

Die Ergebnisse sind **keine Freigabe**. Sie ergänzen den NO-GO-Befund aus Audit 06. Insbesondere ist `capacity.fits === false` allein kein Defektnachweis: Mehrere Module verwenden bewusst funktionale Schwellen ohne deckungsgleiche harte Validierungsregel.

## 2. Verifikationsrahmen

- `npm run check`: 36 Testdateien, 613/613 Tests grün; Produktion und Bestandstests unverändert.
- Isolierte Vitest-Proben gegen die echten `construct()`-, `evaluateModuleParametrics()`- und `canExport()`-Pfade; kein UI-Ersatz und keine Mocking-Schicht.
- Reproduktionen verwenden die Standardform `book` mit den Defaultmaßen `240 × 200 mm` (M02/M12/M01) beziehungsweise eine ausdrücklich genannte 400×300-mm-Basis (M03). NZ 10, sofern nicht anders angegeben.
- Kapazitätswerte stammen aus `PlacedModule.parametric` beziehungsweise dem direkten `evaluateModuleParametrics()`-Aufruf; Exportentscheidungen aus `canExport(construct(project))`.
- Die zufälligen T-8-Stichproben und die gezielten systematischen Sweeps sind getrennte Stichproben. Ihre Anzahlen werden nicht addiert.

## 3. #122 — M02/M12: gerundete Kapazität gegen ungerundete Regel

### 3.1 Exakte Reproduktionen

Gemeinsamer Kontext: NZ 10, Buch 240×200, ein Modul. Angegeben sind der tatsächliche Pitch, die Kapazitätsausgabe, die Modulregel und das Gesamtergebnis.

| Fall | Parameter | Tatsächlicher Pitch | Kapazität | Regel | Konstruktion / Export |
|---|---|---|---|---|---|
| M02-A | `{breite:31,hoehe:69,sections:2,steg:2}` | `(31−2)/2 = 14,5 mm` | `slotPitchMm=15`, required `32×35`, usable `23×55`, **`fits=true`** | `V-M02-01` / error | 1 Error, Score 49/F, **blockiert** |
| M02-B | `{breite:58,hoehe:80,sections:4,steg:0}` | `58/4 = 14,5 mm` | `slotPitchMm=15`, required `60×35`, usable `52×66`, **`fits=true`** | `V-M02-01` / error | 1 Error, Score 49/F, **blockiert** |
| M12-A | `{breite:59,hoehe:68,sections:4,schraeg:true}` | `59/4 = 14,75 mm` | `slotPitchMm=15`, required `56×55`, usable `53×49`, **`fits=true`** | `V-M12-01` / error | 1 Error, Score 49/F, **blockiert** |
| M12-B | `{breite:54,hoehe:120,sections:4,schraeg:true}` | `54/4 = 13,5 mm` | `slotPitchMm=14`, required `56×55`, usable `48×86`, **`fits=true`** | `V-M12-01` / error | 1 Error, Score 49/F, **blockiert** |

Die früheren fokussierten Projekthashes dieser vier Fälle waren `000da40c`, `ec3dee0e`, `536d6912` und `cdb896fe`. Die aktuelle Beweisführung hängt nicht an diesen Hashes, sondern an den vollständigen Parametern und Ergebnissen.

### 3.2 Regelgrenzkontrollen

| Kontrolle | Kapazität | Regel / Export |
|---|---|---|
| M02 `{breite:60,hoehe:80,sections:4,steg:0}`: exakter Pitch 15 | `slotPitchMm=15`, required `60×35`, usable `54×66`, `fits=true` | 0 Modulfehler, 0 Errors, 1 Warnung, 89/B, `canExport.ok=true` |
| M12 `{breite:60,hoehe:120,sections:4,schraeg:true}`: exakter Pitch 15 | `slotPitchMm=15`, required `56×55`, usable `54×86`, `fits=true` | 0 Modulfehler, 0 Errors, 1 Warnung, 89/B, `canExport.ok=true` |

Diese Kontrollen belegen die Regelgrenze, **nicht** eine allgemeine Invariante `fits => requiredWidthMm <= usableWidthMm`: Beim gültigen M02-Fall steht required 60 gegen usable 54, beim gültigen M12-Fall required 56 gegen usable 54. Der ursprünglich zu pauschal formulierte M-62-Ansatz wurde deshalb in #122 ausdrücklich korrigiert. Zuerst müssen die beiden Größen auf denselben fachlichen Bezug gebracht oder für diese Kapazitätsart neu definiert werden.

### 3.3 Ursache

- M02-Kapazität: `pitch = round((w − (n−1)·steg)/n)`, danach `fits = pitch >= minSectionMm`.
- M02-Regel: `teil = (w − (n−1)·steg)/sections`; Fehler bei ungerundetem `teil < 15`.
- M12-Kapazität: `pitch = round(w/n)`, `fits = pitch >= 14 && h >= minH`.
- M12-Regel: Fehler bei ungerundetem `w/sections < PRACTICE.minSectionMm` (15).

Damit entscheiden Rundung und bei M12 zwei verschiedene Mindestwerte über dieselbe fachliche Frage. Die Anzeige darf runden; die Entscheidung darf es nicht.

Nebenbefund: M02 verwendet in der Kapazität `steg = num(p.steg, 4)`, in der Regel dagegen `steg = num(p.steg, 0)`. Dieser Defaultunterschied ist vom bereits offenen Zuschnittproblem `steg` (#92) zu trennen: #92 besitzt die Wirkungslosigkeit im Zuschnitt, #122 die widersprüchliche Kapazitäts-/Regelentscheidung.

### 3.4 Systematische Eingrenzung

Gezielter Sweep im festen Regelkontext (`channelFreeMm=480`, `rowHeightMm=480`, NZ 10):

- M02, `steg=0`, Höhe 80, Breite 30–80, `sections=1…12`: **5** Widerspruchszustände — `n=3: w=44`, `n=4: w=58–59`, `n=5: w=73–74`.
- M12, Höhe 120, `schraeg=true`, Breite 30–80, `sections=1…6`: **17** Zustände — `n=3: w=41–44`, `n=4: w=54–59`, `n=5: w=68–74`.

Der feldvalide T-8-Zufallszensus mit Seed `20261205` fand bei 1.200 Samples je Modul `fits=true` plus mindestens einen Regel-Error bei M02 **16** und M12 **14**. Diese Zufallswerte sind nicht mit den Sweep-Zahlen zu addieren.

### 3.5 Akzeptanz

- Eine einzige ungerundete Fachpitch-Ableitung versorgt Kapazität, Regel, Fix und Anzeige.
- M12 verwendet einen begründeten gemeinsamen Mindestwert (14 oder 15 mm).
- `fits=true` ist für M02/M12 nur zulässig, wenn die korrespondierende Breitenregel nicht auslöst und die Höhenbedingung erfüllt ist.
- `requiredWidthMm`/`usableWidthMm` werden semantisch angeglichen oder neu definiert; danach gilt eine dokumentierte Beziehung zu `fits`, auch an der exakten 15-mm-Grenze.
- Grenztests für M02 `sections=1…12`, `steg=0…20` und M12 `sections=1…6`, Pitch unmittelbar unter/auf der Grenze; End-to-end kein `fits=true` mit korrespondierendem Modulfehler.

## 4. #89-Erweiterung — M01: Kapazitätshöhe gegen `V-M01-04`

### 4.1 Reproduktion

Buch 240×200, NZ 10, ein M01:

```ts
{ breite: 24, hoehe: 44, saum: 'einschlag', saumbreite: 25, inhaltTiefe: 4 }
```

- Kapazität: `requiredHeightMm=41`, `usableHeightMm=15`, **`fits=true`**.
- Modulregel: **`V-M01-04` / error** (`saum=25`, `hoehe=44`), zusätzlich `V-G-24` und `V-M01-02` als Warnungen.
- Gesamt: 1 Error, Score 49/F, `canExport.ok=false`; Hash `470c7bfc`.

Ursache: Die Kapazität verlangt für die Einschlagvariante `saumbreite + 16 <= hoehe`, hier `41 <= 44`. `V-M01-04` verlangt dagegen `saumbreite <= hoehe/2`, also `hoehe >= 2*saumbreite = 50`. `fits` prüft diese Regel nicht und `requiredHeightMm` bildet sie nicht ab.

Der T-8-Zensus fand genau einen solchen M01-Fall unter 1.200 Samples (`fitsErr=1`). Das ist ein kleiner, aber realer gültiger Widerspruch; die Zahl der M01-Fälle mit `fits=false` ohne Error (220) ist dagegen kein eigenständiger Defektnachweis.

### 4.2 Kontrollen

- `saumbreite=22` bei `hoehe=44`, sonst wie oben, ist genau `h/2`: kein `V-M01-04`, 0 Errors, Export erlaubt, `fits=true`; Hash `3e113b7f`.
- `{breite:70,hoehe:70,saum:'einschlag',saumbreite:10,inhaltTiefe:4}`: `fits=true`, keine Modul-Findings, 0 Errors, Export erlaubt; Hash `1214acb4`.

Die Akzeptanz von #89 sollte daher auch M01 und die Höhenregel umfassen. Die für M04 formulierte Invariante `fits => required <= usable` ist dabei nicht ungeprüft auf M02/M12 zu übertragen (#122).

## 5. #60-Erweiterung — M03: Tiefe verbreitert das Netz, nicht den Footprint

### 5.1 Exportfreigegebene Überlappung

Zwei M03 in derselben Zeile, Buch/Basis 400×300, `breite=90`, `hoehe=70`, `inhaltTiefe=25`, NZ 10:

- Footprints bleiben `{x:10,w:90}` und `{x:100,w:90}` — 10 mm Luft.
- `rv-beutel` und `rv-futter` haben jeweils Netz **115×70** und Schnitt **135×90** — die Netze überlappen um **25 mm**.
- `errorCount=0`, nur `V-G-10`/warn, Score 89/B, `canExport.ok=true`.

Ursache wie bei M01: `width()` liefert nur `breite`, während `pieces()` `w + inhaltTiefe` erzeugt. Die Tiefe ist nach `docs/engineering/parametric-modules.md` Teil der funktionalen Auslegung, wird aber nicht vom Layout reserviert.

### 5.2 Matrix und Negativkontrollen

Gleiche Grundgeometrie mit zwei M03, Tiefe 0/25, NZ 4/10/20, Breite 90/160:

- Tiefe 25 erzeugt bei NZ 4/10 und beiden Breiten die 25-mm-Netzüberlappung; NZ 20 hat zusätzlich den vorgelagerten `V-G-05`-Fehler, die Geometrieüberlappung bleibt bestehen.
- Tiefe-0-Kontrollen haben Netzbreite gleich Footprintbreite und sind kollisionsfrei.
- NZ 20 blockiert nicht wegen der Kollision, sondern wegen des unabhängigen Eckenradius-/NZ-Befunds; daraus wird keine Kollisionserkennung abgeleitet.
- Eine frühere 70-mm-Variante war breite-invalid und ist kein gültiger Nachweis. Die veröffentlichte Aussage stützt sich auf die feldvaliden 90/160-mm-Fälle.

Damit sollte die Abnahme von #60 zusätzlich M03 `rv-beutel`/`rv-futter` sowie das Feld `inhaltTiefe` über alle taschenartigen Module umfassen.

## 6. Bewusst nicht als neue Defekte gezählt

- `capacity.fits=false` ohne Modulfehler: bei funktionalen Schwellen möglich; nur ein Widerspruch zu einer deckungsgleichen harten Regel ist ein Befund.
- `requiredWidthMm > usableWidthMm` bei gültigen M02/M12-Kontrollen: zeigt zunächst unterschiedliche Bezugsgrößen, nicht automatisch einen Fehler.
- M06 mit fester 10-mm-Oberzugabe und Null-NZ-Vinyl-Etikett: als Konstruktionsentscheidung behandelt, nicht ohne fachlichen Gegenbeweis als Defekt.
- M17 `V-M17-04` bei beengten Blenden: Regel blockiert; kein Export-Widerspruch. Die sechs gespeicherten T-1-Fälle gehören dieser bereits blockierten Klasse an.
- `BOX_POUCH.cutouts`: Metadaten werden nicht separat konsumiert, aber `cutPoly` bildet die Eckausschnitte in SVG/PDF/Nesting ab; kein isolierter Produktionsfehler ohne Gegenevidenz.
- M02/M12-`steg` im Zuschnitt (#92), `V-M01-04`-Fixnachvalidierung (#66), M01/M03-Kollision (#60), M04/M07/M08-Parametrik (#89): bestehende Ownership, keine Duplikate.

## 7. Veröffentlichungen und Ownership

| Ort | Gegenstand |
|---|---|
| #122 | M02/M12 Rundungs-/Schwellenwiderspruch; vollständige Reproduktionen, Kontrollen, Sweeps und korrigierte Breitenakzeptanz |
| #89, Kommentar `7375148134` | M01 `fits=true` + `V-M01-04`, Ursache und Grenzkontrollen |
| #60, Kommentar `7375028915` | M03 `inhaltTiefe`-Überlappung bei gültigem Zustand, Matrix und Kontrollen |
| #123 | separate M17-Netzstoff-Materialabweichung (Bericht 08) |
| #92 | bestehend: M02-`steg` verändert Zuschnitt nicht |
| #66 | bestehend: fehlende Nachvalidierung von Fixes |
| #61 | bestehend: M04 Footprint-/Netzhöhenkollision |

**Grenzen:** keine physische Nähprobe, kein realer Ausdruck und keine Domain-Entscheidung über die fachlich richtige Mindest-Fachbreite. Die Widersprüche zwischen den Softwaremodellen sind davon unabhängig reproduziert.
