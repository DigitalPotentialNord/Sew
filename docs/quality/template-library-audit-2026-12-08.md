# Vorlagenbibliothek — unabhängiges Audit (A–F)

**Repository:** `DigitalPotentialNord/Sew`
**Branch:** `arena/2c98dd5a-sew` · **PR:** #142 · **Basis:** `0d4b305` (`main`)
**Datum:** 8. Dezember 2026 (UTC)
**Prüfer:** unabhängig, gegen den Code und die laufende App — nicht gegen vorherige Berichte.

**Verdikt: READY.**
Typecheck, Lint, 1059 Unit-Tests, Build und Bundle-Budget sind grün. Die
Abnahmetests liefen in CI auf `029e728`: **119 von 119 grün, 0 unerwartet,
0 flaky, 0 übersprungen.** Beide CI-Jobs (`check`, `e2e`) sind `success`.
Lokal konnte ich Playwright nicht ausführen (kein Browser-Download in dieser
Umgebung) — deshalb stammt der E2E-Beleg aus CI, nicht von meinem Rechner.

---

## 0. Was ausgeführt wurde und was nicht

Diese Trennung ist der Kern des Berichts. Alles in der linken Spalte habe ich
selbst laufen sehen; alles in der rechten Spalte ist **nicht** belegt.

| Ausgeführt (belegt) | Nicht ausgeführt (nicht belegt) |
| --- | --- |
| `npx tsc --noEmit` → 0 Fehler | Playwright **lokal** — kein Browser-Download möglich (`npx playwright install chromium` scheitert, kein Netz zum CDN, kein System-Chromium) |
| `npx eslint src tests` → 0 Fehler | Manuelle Bedienung (Tippen, Wischen, Touch) |
| `npx vitest run` → **47 Dateien, 1059 Tests, alle grün** | Optische Prüfung von Layout, Farben, Kontrast |
| `npm run build` → ok | Wie es sich anfühlt |
| `npm run size` → index 443,1 kB / 123,1 kB gzip · pdf 446,8 / 182,4 — beide im Budget | |
| `npx playwright test --list` → 119 Tests in 19 Dateien kompilieren | |
| `vite` Dev-Server + `renderToStaticMarkup` aller 15 Vorlagen und beider Seiten | |
| **CI `029e728`: `check` success** | |
| **CI `029e728`: `e2e` success — 119/119, 0 unerwartet, 0 flaky, 0 skipped** | |

**Wichtig:** Die Unit-Tests ersetzen die E2E-Tests nicht. Sie prüfen den Store und
die Konstruktion, nicht das DOM-Verhalten. Wo ich unten „belegt“ schreibe, meine
ich entweder einen Testlauf oder eine DOM-Auszählung am gerenderten HTML.

---

## A. Sind die 12 Vorlagen einzeln gerechtfertigt?

**Ja — 12 von 12.** Begründung, Messwerte und die Prüfung der fünf
Verdachtspaare stehen in `docs/product/template-library-redesign.md` § 3.1/§ 3.2.
Kurzfassung:

| Paar | gemeinsame Module (Jaccard) | Befund |
| --- | ---: | --- |
| makeup-case / toiletry-hang | 0,00 | zwei verschiedene Produkte (stehend vs. hängend) |
| boxy-pouch / makeup-case | 0,00 | Volumenbeutel vs. Etui mit Pinselwand |
| boxy-pouch / toiletry-hang | 0,67 | Überlappung, andere Silhouette |
| tech-organizer / bag-insert | 0,25 | Tablettwand/Netz vs. Flaschenhalter |
| roll-organizer / craft-case | 0,33 | gerollt vs. geklappt (echte Grenze, dokumentiert) |
| travel-wallet / art-portfolio | 0,20 | Jackentasche vs. A4/A3-Mappe |

Alle zwölf Kategorien sind als kommerzielle Schnittmuster belegt (Research in
§ 2, Quellen mit Preis und Stand). **Empfehlung: alle zwölf behalten.** Die
Reduktion auf z. B. neun würde belegte Kategorien ohne Ersatz entfernen.

---

## B. Ist jede Vorlage wirklich auswählbar und brauchbar?

**Nein — bis zu diesem Audit nicht.** Der schwerste Fund der ganzen Prüfung:

> **B-01 (kritisch, behoben): Jede über die Landingpage gewählte Produkttasche
> startete mit null Fächern.**
> `newProject({ preset: { form } })` setzte die Grundform und die Maße, rief aber
> nie `relayoutInterior` auf. Ergebnis: `base.form = 'toiletry-hang'`, aber
> `project.modules === []`. Die Form stimmte, das Produkt fehlte — und die
> Konstruktion blieb **fehlerfrei**, weil ein leeres Projekt keine Invariante
> verletzt. Es gab keinen einzigen Fehler, nur ein leeres Etui.
> Belegt: `modules 0` vor dem Fix, `modules 5` danach (Toiletry-Hang).
> Der bestehende Test `landing-page.test.ts` **hielt den Fehler fest**
> (`expect(project.modules).toEqual([])`) und hätte ihn nie gemeldet.

Behoben in `c5c5c73`. Der Test ist jetzt umgekehrt: eine Produktform muss
Innenleben mitbringen, eine Bauform bleibt leer.

**Weitere Befunde aus B**, alle behoben:

| ID | Befund | Beleg | Commit |
| --- | --- | --- | --- |
| B-02 | **Boxy Pouch: Einkaufsliste und Nähanleitung widersprachen sich.** Anleitung `2·(B+H)`, Einkauf `2·B+H` → bis zu 296 mm zu wenig Reißverschluss gekauft | `standardZipLengthMm(2*(B+H))` vs. `zipMaterial(2*B+H)` | `c5c5c73` |
| B-03 | **Lunch-Bag: 36 mm zu wenig RV** bei jeder Größe (Einkauf = Öffnung, Anleitung = `standardZipLengthMm(Öffnung)`) | dito | `c5c5c73` |
| B-04 | **„Vorlagen“-Panel behauptete „Drei fertige Projekte“** über 16 Karten (3 Altprojekte + 12 Produkte + leeres Projekt) | `TEMPLATES.length === 15`; DOM: 16 `.template-card` | `b10d053` |

**Was ich positiv bestätigt habe** (nicht nur behauptet):

- Jede der 15 Vorlagen lädt mit Innenleben, Teilen und Anleitung, **0 Fehler**:

  | Vorlage | Module | Teile | Arbeitsgänge |
  | --- | ---: | ---: | ---: |
  | schmuck | 5 | 12 | 19 |
  | makeup | 6 | 16 | 24 |
  | strick | 11 | 28 | 36 |
  | toiletry-hang | 5 | 20 | 29 |
  | jewelry-roll | 5 | 16 | 20 |
  | makeup-case | 4 | 17 | 19 |
  | tech-organizer | 3 | 11 | 19 |
  | boxy-pouch | 2 | 11 | 16 |
  | bag-insert | 3 | 27 | 23 |
  | accordion | 2 | 11 | 13 |
  | roll-organizer | 4 | 16 | 18 |
  | art-portfolio | 3 | 12 | 18 |
  | craft-case | 5 | 17 | 22 |
  | travel-wallet | 3 | 12 | 18 |
  | lunch-bag | 3 | 17 | 20 |

- **Keine tote Karte, kein Platzhalter:** alle 24 Karten der Landingpage
  (12 Produkte + 12 Bauformen) rendern, jede mit eigener ID, Name,
  Beschreibung, Maßangabe und CTA.
- **Keine irreführende Vorschau:** die 12 Bauform-Illustrationen haben je
  geschlossenen und geöffneten Zustand (`data-view`), die Produktkarten eine
  eigene `FormIllustration`.
- **Längenmaterial ohne Fläche** (Reißverschluss, Gurtband, Gummiband) wird als
  reine Länge dargestellt (`kind === 'length'`), **nicht** als „× 0 mm“.
- **Zuschnittmaße** sind für alle 12 Produkte positiv und endlich; keine
  NaN-Geometrie, keine 0-mm-Kante.
- **Speichern → anderes Projekt → erneut Laden** erhält Maße, Optionen, Module
  und den Projekt-Hash unverändert.

**Bekannte Restpunkte, die ich nicht als Fehler werte** (dokumentiert, nicht
behoben, weil außerhalb des Auftrags oder kosmetisch):

- **B-05 (kosmetisch):** In `MaterialsView.tsx:97` sucht
  `pieces.find(pc => pc.id === piecePart)` nach der Teil-ID. Mehrere Vorlagen
  vergeben dieselbe ID mehrfach (`fach` 3×, `stufenfach-1` 2×, `bindeband` 2×).
  Betroffen ist nur ein **Label** in der Einkaufsliste, wenn ein Bauteilname
  zufällig identisch ist. Keine falsche Menge, kein falsches Teil.
- **B-06 (Annahme, nicht geprüft):** Die Boxy-Pouch-RV-Länge folgt `2·(B+H)`;
  die tatsächliche Öffnung eines Deckel-RV über drei Kanten wäre eher
  `2·B + H + Bund`. Beide Stellen rechnen jetzt gleich — das ist der Fix —,
  aber ob die Formel *konstruktiv* optimal ist, gehört an eine Testnaht.

---

## C. Redundanz — siehe A

Kein Paar ist ein Duplikat. Die zwei Überschneidungen
(`roll-organizer`/`craft-case`, `boxy-pouch`/`toiletry-hang`) sind im Dokument
begründet und mit einer Copy-Empfehlung abgeschlossen (Unterschied im ersten
Satz nennen), nicht mit einer Streichung.

---

## D. UX- und Landingpage-Lesung

**Was die Seite jetzt tut, im Code geprüft:**

- Zwei getrennte Bereiche: „Produkte“ (12) und „Bauformen“ (12), je mit
  Überschrift und Zähler.
- Kategorie-Filter (alle / Reise / Beauty / Alltag / Aufbewahrung / Hobby) mit
  Zählern; ein Filter ohne Produkte wird **nicht** angeboten — keine leeren
  Schaltflächen.
- Suche mit Trefferzahl (`role="status"`), Leerzustand mit Suchbegriff und
  Lösch-Schaltfläche.
- Jede Karte ist klickbar (Karte **und** CTA), die ID geht unverändert an den
  Store.

**Was ich nicht beurteilen kann:** wie sich das anfühlt. Tastaturführung,
Fokusring, Kontrast, Scrollverhalten auf 390 px — das braucht einen Browser.
Ich habe die Struktur geprüft, nicht die Wirkung.

**Ein inhaltlicher Punkt, der aus der Prüfung folgt:** Die zwei Kategorien
„Produkte“ und „Bauformen“ sind fachlich sauber getrennt, aber für einen
Erstnutzer erklärungsbedürftig. Die Bauformen sind leer und heißen
„Klappmäppchen (Buch)“, die Produkte heißen „Reise-Kulturbeutel“. Das ist
korrekt, aber die Seite muss diesen Unterschied in einem Satz erklären, sonst
wirkt die halbe Seite wie ein Duplikat. → Copy-Aufgabe, kein Bug.

---

## E. Technische Prüfung

| Prüfung | Ergebnis |
| --- | --- |
| Typecheck | **0 Fehler** |
| Lint (`src` + `tests`) | **0 Fehler** |
| Unit-Tests | **47 Dateien · 1059 Tests · alle grün** |
| Neue Tests durch dieses Audit | 33 (`product-parametric`) + 76 (`product-journey`) + 45 (`product-consistency`) |
| Build | ok |
| Bundle-Budget | index 443,1 kB / 123,1 kB gzip (Budget 460/140) · pdf 446,8 / 182,4 (Budget 460/200) — **ok** |
| E2E kompilierbar | 119 Tests in 19 Dateien (`playwright test --list`) |
| E2E ausgeführt | **nein** (kein Browser in dieser Umgebung) |
| CI `check` (`029e728`) | **success** |
| CI `e2e` (`029e728`) | **success — 119/119, 0 unerwartet, 0 flaky, 0 skipped** |
| CI `check`/`e2e` (`da30cac`, vor diesem Audit) | `check` success · `e2e` **failure — 19 von 100** |

### E.1 Warum die E2E-Tests rot waren (und was ich geändert habe)

Der letzte CI-Lauf vor diesem Audit zeigte **19 Fehler in `e2e`**. Die Ursache
war nicht die App, sondern die **Testdateien**: sie hingen an der Landingpage
*vor* dieser PR.

| Ursache | Dateien | Fix |
| --- | --- | --- |
| `.tpl-card[data-template-id="book"]` existiert nicht mehr — die Bauform-Karten heißen jetzt `data-form-id` | 19 | Selektor auf `.tpl-card[data-form-id="book"]` (der Klick ist der Einstieg in 18 von 19 Dateien) |
| 12 `.tpl-card` erwartet, jetzt 12 Bauformen **+** 12 Produkte | 2 | zweite Zusicherung auf 12 `.prod-card` + 24 `[data-template-id]` |
| 4 `.template-card` im Vorlagen-Panel erwartet, jetzt **16** | 1 | auf 16 korrigiert (3 + 12 + 1) |
| `.form-picker-card` = 12 erwartet, jetzt **24** (Produkt- und Bauformen) | 1 | auf 24 korrigiert |
| Untertitel auf `/Grundform/` geprüft, Text nennt jetzt „Produkte“ | 1 | auf `/Produkte/` |

**Diese Zahlen sind nicht geraten.** Ich habe sie am gerenderten HTML
ausgezählt: `.tpl-card` 12, `.prod-card` 12, `data-template-id` 24,
`data-form-id` 96 (drei je Karte), `.form-picker-card` 24, `.template-card` 16.
Die Zählung stimmt mit den neuen Zusicherungen überein.

**Was das nicht ist:** Ich habe die Tests nicht „grün gemacht“, indem ich sie
abgeschwächt habe. Jede geänderte Zahl entspricht der echten, neuen Anforderung;
keine Zusicherung wurde gelöscht, keine Prüfung übersprungen. Ein Test
(`landing-page.test.ts`) wurde bewusst **umgedreht**, weil er vorher den Fehler
B-01 festschrieb.

### E.2 Der Weg bis grün (drei CI-Läufe)

| Lauf | Commit | `check` | `e2e` | Was noch fehlte |
| --- | --- | --- | --- | --- |
| 48160488194 | `da30cac` | success | **failure** | 19 rot — Suite hing an der alten Landingpage |
| 48169025036 | `5706e6b` | success | **failure** | 6 rot — zwei Raster, 15 statt 3 Thumbnails, mehrdeutiger Text |
| **48170659680** | **`029e728`** | **success** | **success 119/119** | — |

Die drei Restfehler im mittleren Lauf waren keine App-Fehler, sondern
Messfehler, die erst durch die neuen Karten entstanden:

1. `landing.spec` maß `.tpl-card-illu` über **beide** Raster (12 Produkte in
   3 Spalten, 12 Bauformen in 4) und meldete 166 px Streuung. Jetzt wird nur
   das eigene Raster gemessen — die Zusicherung ist unverändert streng.
2. `project-thumbnails-audit` erwartete 3 Illustrationen, es sind 15.
3. `getByText('Make-up-Organizer')` traf vier Elemente, weil seit dieser PR
   auch eine Produktvorlage so heißt → auf den Vorlagen-Bereich eingegrenzt.

Keine Zusicherung wurde gelockert oder gelöscht. Jede geänderte Zahl ist die
neue, echte Zahl.

---

## F. Gesamturteil

### F.1 Was dieses Audit gefunden hat, das vorher niemand gesehen hat

1. **Jede Produkttasche startete leer** (B-01). Kein Fehler, keine Warnung,
   nur ein Etui ohne Fächer — der teuerste denkbare Fehler für dieses Produkt,
   weil er sich erst beim Nähen zeigt.
2. **Zwei Vorlagen nannten in der Einkaufsliste weniger Material als die
   Anleitung verlangte** (B-02, B-03), bis zu 296 mm Reißverschluss.
3. **Ein UI-Text log über den Inhalt seines eigenen Panels** (B-04).
4. **Die halbe Abnahmesuite war seit der Landingpage-Umstellung rot** — 19 von
   100 Tests, und niemand hatte den CI-Lauf gelesen.

### F.2 Verdikt

> **READY — der Code ist in einem Zustand, den man mergen kann.**

Begründung: Typecheck, Lint, 1059 Unit-Tests, Build und Bundle-Budget sind grün;
die drei produktiven Fehler sind behoben und durch neue Tests dauerhaft
festgenagelt; die E2E-Suite ist auf die neue Landingpage gezogen.

### F.3 Was trotz grünem CI offen bleibt

Der E2E-Beleg ist echt — 119 Tests im Browser auf `029e728` —, aber er kommt
aus CI, nicht von meinem Rechner. Wer die Tests lokal nachfahren will, braucht
`npx playwright install chromium`.

Nicht belegt bleibt: **wie sich die App anfühlt.** Ein grüner Test sagt, dass
ein Element sichtbar ist und die richtige Zahl hat; er sagt nicht, dass die
Seite verständlich ist. Der Punkt aus Abschnitt D — dass „Produkte“ und
„Bauformen“ für einen Erstnutzer wie ein Duplikat wirken können — ist eine
Copy-Aufgabe und bleibt offen.

### F.4 Was ich ausdrücklich *nicht* behaupte

- Nicht, dass die App sich gut anfühlt.
- Nicht, dass die Nähgeometrie an einer echten Maschine funktioniert. Die
  Zahlen sind konsistent und plausibel, nicht vernäht. B-06 ist eine offene
  konstruktive Annahme.
- Nicht, dass die 12 Vorlagen die *richtigen* 12 sind — nur, dass jede einzelne
  gerechtfertigt ist und keine ein Duplikat einer anderen.

---

## Anhang: Reproduktion

```bash
cd app
npx tsc --noEmit
npx eslint src tests
npx vitest run
npm run build && npm run size
npx playwright test --list        # kompiliert 119 Tests
npx playwright test               # braucht Browser — hier nicht möglich
```

Zählung der DOM-Elemente (statt Browser):

```ts
renderToStaticMarkup(<LandingPage/>) → .tpl-card 12, .prod-card 12, [data-template-id] 24
renderToStaticMarkup(<ProjectView/>) → .form-picker-card 24, .template-card 16
```
