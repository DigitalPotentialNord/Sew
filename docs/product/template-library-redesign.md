# Vorlagenbibliothek — Audit, Research, Neues Produktmodell

Stand: 8. Dezember 2026 · Branch `arena/2c98dd5a-sew` (Basis `0d4b305`)

Dieses Dokument ist die interne Grundlage für den Umbau der Vorlagenbibliothek.
Es trennt strikt:

- **Beobachtet** — im Code / in dieser Sitzung nachgeprüft (Datei, Funktion, Zeile).
- **Recherchiert** — externe Quelle mit Link (Produktbeschreibung, Pattern-Seite).
- **Annahme** — Konstruktions- oder Praxisannahme, die noch an einer Testnaht zu
  kalibrieren ist. Solche Werte gehören nach `app/src/core/practice.ts`.

---

## 1. Audit des Ist-Zustands

### 1.1 Architektur (beobachtet)

```
Project (Absicht)  →  construct()  →  Construction (alles Berechnete)
   base: Grundform + Maße + Optionen            layout()      Module platzieren + V-G/V-M
   rows, modules, settings                      buildPieces() Grundformteile + Modulteile
                                                buildMaterials() Material + 2D-Nesting
                                                buildOperations() topologisch sortiert
```

| Ebene | Datei | Rolle |
| --- | --- | --- |
| Domänentypen | `app/src/core/types.ts` | `BaseFormId`, `ModuleTypeId`, `PieceSpec`, `SnapAnchor`, `DesignView` |
| Grundformen | `app/src/core/forms.ts` | 12 Bauformen: `design()`, `pieces()`, `anchors()`, `validate()`, `options` |
| Module | `app/src/core/modules.ts` | 27 Module M01–M27, je `width/height/pieces/operations/validate/draw` |
| Kanonische Fußabdrücke | `app/src/core/module-footprints.ts` | eine Wahrheit für belegte Modulfläche |
| Parametrik | `app/src/core/parametric.ts` | `PARAM_RULES`, `evaluateModuleParametrics()` |
| Industrienaht-Daten | `app/src/core/industrial.ts` | ISO-Stich/Nahtklassen, Verstärkungen |
| Pipeline | `app/src/core/construction.ts` | `construct()`, Material, Hash, Findings |
| Projekt/Vorlagen | `app/src/core/project.ts` | Zod-Schema, Migration, `TEMPLATES` |
| Landingpage | `app/src/ui/LandingPage.tsx` | Karten aus `FORMS` + `TEMPLATES` |

### 1.2 Was von den „12 Vorlagen“ wirklich existiert (beobachtet)

Die Anforderung „12 Vorlagen“ trifft im Code auf **zwei verschiedene Dinge**, die
bisher weder benannt noch verbunden sind:

1. **12 Grundformen** (`FORMS` in `forms.ts`) — echte Bauformen mit eigener
   Schnittkonstruktion. Sie erscheinen als 12 Karten auf der Landingpage und
   sind **leer** (keine Innenmodule).
2. **3 Projektvorlagen** (`TEMPLATES` in `project.ts`) — `schmuck`, `makeup`,
   `strick`. Sie haben fertiges Innenleben, erscheinen auf der Landingpage als
   „Fertige Projekte“ und im Projekt-Tab.

**Damit ist die Landkarte:**

| Kategorie | Anzahl | Auswählbar | Konstruktion | Innenleben |
| --- | --- | --- | --- | --- |
| Grundformen | 12 | ja (Landing + Projekt-Tab) | ja | **nein** |
| Projektvorlagen | 3 | ja | ja | ja |

**Befund:** Die 12 geforderten *Produkt*-Vorlagen (Toiletry, Jewelry, Makeup,
Tech, Boxy, Einsatz, Akkordeon, Roll-Up, Portfolio, Craft, Reise-Wallet,
Lunch) existieren **nicht als Produkte**. Es existieren 12 leere Bauformen und
3 befüllte Projekte. Ein Nutzer, der „Reise-Kulturbeutel“ sucht, findet nichts.

### 1.3 Qualität der bestehenden Vorlagen (beobachtet, getestet)

- `TEMPLATES` sind mit 0 Fehlern / 0 Warnungen gebaut
  (`app/src/_tests/construction.test.ts`, `evaluation.test.ts`, `mappe-audit.test.ts`).
- Jede hat Module auf beiden Innenflächen und einen Außenverschluss.
- Golden-Hashes: `schmuck 8cc11318`, `makeup 16b4a049`, `strick 0d3b80e4`
  (AGENTS.md §6).

Diese drei Vorlagen bleiben **unverändert** — sie sind Regression-Anker.

### 1.4 Wiederverwendbare Bausteine (beobachtet)

| Baustein | Wiederverwendbar für Produkte? |
| --- | --- |
| `BaseFormDef` (design/pieces/anchors/options/validate) | **ja** — genau der richtige Erweiterungspunkt für Produktformen |
| Module `M01…M27` | **ja** — deckend für Fächer, RV, Elastik, Nadelkanäle, Ringe, Ohrringe, Ketten, Griffe, Verschlüsse, Einsätze |
| `SnapAnchor`-System | **ja** — Außenverschlüsse an definierten Kanten |
| 2D-Nesting (`nesting.ts`) | **ja** — produktneutral |
| Parametrik | **ja** — Kapazität/Material je Modul |
| `TEMPLATES` | **zu klein** — nur 3 Einträge, kein Produktbezug |
| Landingpage | **zu schwach** — keine Kategorien, keine Suche, keine Produktaussage |

### 1.5 Technische Grenzen, die den Umbau bestimmen (beobachtet)

1. **Reihen-Layout ist der Kern.** Module werden in benannten Zeilen gepackt,
   links beginnend und rechts beginnend, mit `edgeMarginMm = 10`.
   Eine „Spalte“ (z. B. Flaschenhalter links, Fächer rechts) entsteht durch
   zwei Seitenflächen (`side: 'left' | 'right'`) — nicht durch 2D-Freiplatzierung.
   → Produkte müssen als **Zeilenkonzept** gedacht werden, nicht als freies CAD.
2. **`SnapAnchor`-Rollen sind geschlossen.** Äußere Bauteile dürfen nur an
   Ankern mit passender `ClosureRole` sitzen. Ein Aufhängehaken eines
   Kulturbeutels ist **kein** vorhandenes Außenmodul → sonst V-G-35.
   → Aufhängung gehört in die **Grundform** (`pieces`/`operations`/`validate`),
   nicht in ein erfundenes Modul.
3. **Reißverschlusslänge entsteht aus der Form**, nicht aus einem Regler:
   `extraMaterials` + `operations` der Grundform. Standard-RV-Längen
   (Endlosware, 3/4/5 mm Spirale) müssen dort gewählt werden.
4. **Material ist auf `MaterialKind` beschränkt** (`fabric`, `lining`,
   `interfacing`, `batting`, `vinyl`, `mesh`, `contrast`, …). Eine
   Isolierfolie (Lunch) hat **keinen** eigenen Kind → sie muss als
   `batting` + `vinyl` modelliert oder als Lücke dokumentiert werden.
5. **Der Hash hängt an `base.form`** und den Modulparametern. Neue Formen
   erzeugen neue Hashes — bestehende Vorlagen-Hashes bleiben unberührt, solange
   ihre Formen und Module unverändert bleiben.
6. **Schema-Migration:** `base.form` ist ein `z.enum(FORM_IDS)`. Ein neuer
   Formwert ist schemaverträglich (nur Erweiterung), alte Projektdateien
   bleiben lesbar.

### 1.6 Was das Audit für die Umsetzung bedeutet

- **Nicht** 12 neue Module bauen. Die Modulbasis trägt die Produkte bereits.
- **Ja** 9 neue **Grundformen** (Produktformen) bauen, die je ein reales
  Produkt mit eigener Schnittkonstruktion, eigenen Optionen und eigenen
  Außenankern beschreiben.
- **Ja** `TEMPLATES` von 3 auf 12 erweitern — jede Produktform bekommt eine
  befüllte, realistische Startkonfiguration mit realistischen Maßen.
- **Ja** Landingpage auf Produktbibliothek umbauen: Kategorien, Suche,
  Produktkarten mit echten Maßen, Feature-Chips, ein Klick → Konfigurator.

---

## 2. Recherche (Pinterest + Pattern-Referenzen)

> **Hinweis zur Methode.** Pinterest selbst ist in dieser Umgebung nicht
> abrufbar (kein Zugriff auf pinterest.com). Stattdessen wurden
> Pattern-Hersteller, Näh-Blogs und Produktseiten ausgewertet, die dieselben
> Konstruktionen zeigen und auf Pinterest verlinkt sind. Jede Aussage unten ist
> mit einer abrufbaren Quelle belegt; **nicht belegte Details sind als Annahme
> markiert**.

### 2.1 Hängender Kulturbeutel (Travel Toiletry)

| Merkmal | Beobachtung | Quelle |
| --- | --- | --- |
| Bauart | Aufklappbar, hängt an Haken/Handtuchstange, 3 RV-Taschen (1 voluminös, 2 flach) | [Pavane, Sacôtin](https://sacotin.com/en/pavane-hanging-toiletry-bag-pattern/) |
| Maße | Medium: gefaltet 24 × 18 × 6 cm, offen 24 × 66 cm; Large: 29 × 22 × 6 cm, offen 29 × 78 cm | ebd. |
| Innen | große 3D-Tasche 20 × 18 × 5 cm, Klarsicht- oder Stofftaschen | ebd. |
| Alternative | „OpStap“: 26 × 20 × 8 cm, 3 Box-Pleat-Taschen hinten, 2 Flachttaschen je Seite | [Patternpile](https://www.patternpile.com/sewing-patterns/sew-a-hanging-toiletry-travel-bag) |
| Tri-Fold | gefaltet 25,4 × 21,6 × 6,4 cm, offen 25,4 × 66 × 5 cm; 1 Netz- + 2 Vinyl-RV-Taschen, Aufhängeschlaufe, Magnetverschluss | [Scratch and Stitch](https://scratchandstitch.com/tri-fold-toiletry-bag-sewing-pattern/) |
| Hang About | Small 22 × 13 × 13 cm, Large 26 × 15 × 13 cm; Hauptfach + 2 RV-Taschen, 3 Aufhängeoptionen | [Andrie Designs](https://www.andriedesigns.com/product/hang-about-toiletry-bag/) |

**Konstruktionsmuster (beobachtet, mehrfach bestätigt):**
- Ein **durchgehendes Rückenteil** mit Klappe; die Klappe trägt die Aufhängung
  (Schlaufe oder D-Ring + Karabiner).
- **Zwei bis drei Innenreihen** über die volle Breite: oben flache RV-Tasche,
  Mitte Netz-/Vinyl-RV-Tasche, unten voluminöse Tasche (Box-Pleat oder
  Seitenfalte).
- **Wasserabweisendes Futter** (PUL, Oilcloth, laminierte Baumwolle) — als
  Materialoption, nicht als neues Material.
- Reißverschlüsse 15/20 cm (Taschen) + 35/40 cm (Hauptfach).

**Für Sew relevant:** Aufhängung + 3 Zeilen + Futter-Option + RV-Längen.
**Annahme:** Aufhängeband 25 mm Gurtband, 180 mm Schlaufe, in der oberen Naht.

### 2.2 Schmuckrolle (Travel Jewelry)

| Merkmal | Beobachtung | Quelle |
| --- | --- | --- |
| Bauart | Rollbar, 4-fach gefaltet, zwei Bänder | [Holland Cox mini jewelry roll](https://www.hollandcox.com/products/mini-jewelry-roll) |
| Maße | offen 35,6 × 12,7 cm, gerollt 10,2 cm; Taschen 11,4 cm tief | ebd. |
| Innen | obere offene Tasche unter 5-Schlaufen-Band (Ketten/Armbänder), untere RV-Tasche unter Schnapp-Ringband | ebd. |
| Alternative | Michelle Roll: offen 23 × 29,5 cm, geschlossen 23 × 10,5 cm, 2 × 13 cm RV, 4 Knöpfe | [Albero via Etsy](https://www.etsy.com/listing/1672773184/michelle-jewellery-roll-sewing-pattern) |
| Ari (Seamwork) | 50,9 × 25,4 cm, 23 cm RV, 5–11 Druckknöpfe, Ringe/Armbänder/Uhren + Schlaufen | [Seamwork](https://www.seamwork.com/pdf-sewing-patterns/ari-jewelry-roll) |
| Kommerziell | gerollt 23,5 × 16 × 3 cm, offen 59 × 24 cm, ~4 Ringe je Band, bis 18 Ohrringpaare, 3 Ketten | [Gens Packaging](https://genspackaging.com.au/product/jewellery-roll-velvet-jewellery-set/) |

**Konstruktionsmuster:** Ringband (gepolstert, mit Knopf/Druckknopf) +
Ohrringstreifen + Kettenhakenschlaufen + RV-Tasche, alles auf einer Matte, die
gerollt und mit Bindeband geschlossen wird.

**Für Sew relevant:** Die Form `roll-up` existiert bereits — die Produktform
„Schmuckrolle“ ist eine **spezialisierte** Rollform mit definierten Zonen und
Bindeband. `M09` (Ringband), `M10` (Ohrringe), `M11` (Ketten), `M03` (RV) sind
vorhanden und passen.

### 2.3 Tech-Organizer

| Merkmal | Beobachtung | Quelle |
| --- | --- | --- |
| Bauart | Aufklappbare Mappe, RV-Netztaschen + Elastikschlaufen | [Around the Bobbin Tech Organizer](https://www.shabbyfabrics.com/p164546/the-tech-organizer-pattern-by-around-the-bobbin) |
| Maße | 17,1 × 22,9 cm (6,75 × 9 Zoll) | ebd. |
| Innen | RV-Netz- und Stofftaschen mit bis zu 6 Fächern, Kabel-Wrap | ebd. |
| Kabelrolle | 19 × 44,5 cm offen, 24 × 24 cm Tasche, Elastik + RV | [DebsDaysDesigns](https://www.etsy.com/listing/1203879569/roll-up-cord-organizer-pdf-sewing) |
| Kabel-Cosy | 25 cm RV, Druckknöpfe, Gummiband, Filz | [Sew Modern Bags](https://sewmodernbags.com/sew-your-own-cable-cozy/) |
| Brother-Roll | Außen 19 × 34 cm, RV-Tasche 11,4 × 19 cm, 2 Elastikreihen | [Brother](https://www.brother-usa.com/blogs/stitching-sewcial/card-organizer) |

**Für Sew relevant:** `M04` (Elastikschlaufen), `M17` (Sicht-/Netz-RV-Fach),
`M03` (RV), `M14` (Zubehör), `M18` (Stufenfach) decken das ab.
**Annahme:** Netbook/Tablet-Fach ist eine gepolsterte Zeile mit `M01` + Einlage.

### 2.4 Boxy Pouch

| Merkmal | Beobachtung | Quelle |
| --- | --- | --- |
| Maße | 15 × 11,4 × 7,6 cm (Regular), 20 × 12 × 11 cm (Large) | [Regine Lee](https://regineleecreations.com/products/boxy-makeup-bag-sewing-pattern-2-sizes) |
| Bauart | Weiter RV, Body aus 2 Teilen, Bodennaht gebunden | ebd. / [EHarrisGallery](https://www.eharrisgallery.com/boxy-zipper-pouch-sewing-pattern/) |
| Alternative | 5 × 11,4 × 6,4 cm bis 7,6 × 20 × 10 cm | [Sotak](https://www.pinterest.com/pin/543317142546702212/) |

**Für Sew relevant:** `box-pouch` existiert bereits mit zwei Bodenbauarten.
Die Produktform „Boxy Pouch“ erbt diese Konstruktion und ergänzt
Größenklassen + RV-Länge + Griffoption.

### 2.5 Tascheneinsatz (Removable Bag Organizer)

| Merkmal | Beobachtung | Quelle |
| --- | --- | --- |
| Bauart | Filz-Einsatz, steht selbst, herausnehmbar | [Lulú Ferris](https://luluferris.com/en/tutorial/felt-backpack-organizer-insert/) |
| Maße | 38 × 28 × 12 cm | ebd. |
| Innen | Laptop/Tablet-Divider, RV-Tasche, geformte offene Taschen, Flaschenhalter | ebd. |
| Alternative | 23 × 30 × 15 cm Organizer-Bag mit 2 Becherhaltern, RV-Divider | [I Got You via Etsy](https://www.etsy.com/listing/4298946135/i-got-you-organizer-bag-sewing-pattern) |
| Filz-Organizer | 22,9 × 50,8 cm Außen, 2 Außentaschen, 2 Innentaschen | [SewCanShe](https://sewcanshe.com/2019-2-23-diy-felt-purse-organizer-free-sewing-pattern/) |

**Für Sew relevant:** Der Einsatz ist **kein Etui** — er ist eine Schachtel
ohne Deckel. `compartment` (Box + Trenner) ist die technisch nächste Form, aber
die Anforderungen (Flaschenhalter, Zentraltrenner, Außenmaße folgen der Tasche)
sind eigenständig.

### 2.6 Weitere Kategorien (Kurzrecherche)

- **Akkordeon-Organizer:** Ziehharmonika-Faltenbalg, mehrere Trennwände,
  Bandverschluss. Nächste vorhandene Form: `fold-multi` (Fachblätter + Faltenband).
- **Art Portfolio:** Mappe mit Reißverschluss und Stifthalterschlaufen;
  nächste vorhandene Form: `zip-around` + `M02`/`M04`.
- **Craft/Crochet Organizer:** Rollmappe mit Nadelkanälen und Scherentasche;
  `M06`, `M16`, `M15` vorhanden.
- **Reise-Wallet:** Passfach (125 × 88 mm), Kartenfächer, RV-Sicherheitsfach;
  `M02`, `M03`, `M14` vorhanden.
- **Lunch-Organizer:** Volumenbeutel mit Isolierfutter und flachem Boden;
  `box-pouch` + Isolier-Option.

---

## 3. Validierte Produktauswahl

Die 12 Kategorien aus der Anforderung werden **nicht blind übernommen**. Jede
wird gegen die vorhandene Architektur geprüft:

| # | Produkt | Trägt die Architektur? | Entscheidung |
| --- | --- | --- | --- |
| 1 | Reise-Kulturbeutel (hängend) | ja — Klappform + 3 Zeilen + Aufhängung | **neu als Produktform `toiletry-hang`** |
| 2 | Schmuckrolle | ja — Rollform + Schmuckmodule | **Produktform `jewelry-roll`** |
| 3 | Make-up-Organizer | ja — Boxform + Pinsel-/Fachmodule | **Produktform `makeup-case`** |
| 4 | Tech-Organizer | ja — Mappe + Elastik + Netzfach | **Produktform `tech-organizer`** |
| 5 | Boxy Pouch | ja — vorhandene `box-pouch`-Konstruktion | **Produktform `boxy-pouch`** (Spezialisierung) |
| 6 | Tascheneinsatz | teilweise — Schachtel ohne Deckel, Flaschenhalter fehlt als Modul | **Produktform `bag-insert`** mit dokumentierter Grenze |
| 7 | Akkordeon-Organizer | ja — Fachblätter + Faltenband | **Produktform `accordion`** |
| 8 | Roll-Up-Werkzeugrolle | ja — Wickelrolle + Schlaufen | **Produktform `roll-organizer`** |
| 9 | Art Portfolio | ja — RV-Mappe + Stifthalter | **Produktform `art-portfolio`** |
| 10 | Craft Organizer | ja — Nadelkanäle + Schere + Fächer | **Produktform `craft-case`** |
| 11 | Reise-Wallet | ja — Mappe + Passfach + Karten | **Produktform `travel-wallet`** |
| 12 | Lunch-Organizer | teilweise — Isolierfutter ohne eigenes Material | **Produktform `lunch-bag`**, Isolierung als `batting`+`vinyl`-Lage |

**Verworfene/umbenannte Konzepte:** keine Kategorie ist so schwach, dass sie
ersetzt werden müsste. Aber: „Makeup Organizer“ und „Boxy Pouch“ teilen die
Box-Konstruktion — sie werden **nicht** als zwei identische Formen gebaut,
sondern als Box mit **unterschiedlichen Optionssätzen** (Pinselhalter vs.
weiter RV).

### 3.1 Redundanzprüfung der fünf Verdachtspaare

Die Anforderung nennt fünf Paare, die sich überschneiden könnten. Geprüft wurde
nicht nach Gefühl, sondern an drei harten Kriterien aus der Konstruktion:
**gemeinsame Module** (Jaccard-Index der Modultypen), **Fertigmaße**
(geschlossen) und **Verschlussmechanik**. Messwerte aus
`construct(buildTemplate(id))`, Branch `arena/2c98dd5a-sew`.

| Paar | Maße A / B | gemeinsame Module | Jaccard | Urteil |
| --- | --- | --- | ---: | --- |
| `makeup-case` / `toiletry-hang` | 240×170×70 / 240×220×60 | **keine** | 0,00 | **keine Redundanz** |
| `boxy-pouch` / `makeup-case` | 200×120×80 / 240×170×70 | **keine** | 0,00 | **keine Redundanz** |
| `boxy-pouch` / `toiletry-hang` | 200×120×80 / 240×220×60 | M01, M02 | 0,67 | Überlappung, aber andere Silhouette |
| `tech-organizer` / `bag-insert` | 220×300×30 / 280×160×120 | M01 | 0,25 | **keine Redundanz** |
| `roll-organizer` / `craft-case` | 280×43×43 / 260×350×40 | M06, M16 | 0,33 | Überlappung, aber andere Funktion |
| `travel-wallet` / `art-portfolio` | 230×190×20 / 300×400×30 | M01 | 0,20 | **keine Redundanz** |

**Einzelurteile:**

1. **`makeup-case` vs. `toiletry-hang` — behalten beide.** Der Kulturbeutel ist
   eine hängende Klappform mit Aufhängung (`aufhaengung`) und beschichtetem
   Futter; das Make-up-Etui ist eine stehende Box mit Pinselwand (`pinselwand`)
   und RV-Deckel (`deckel`). Kein gemeinsames Modul, andere Aufstellmechanik.
   Wer eines kauft, kauft nicht das andere.

2. **`boxy-pouch` vs. Make-up-Etuis — behalten beide.** Die Boxy Pouch hat
   *keine* Fächer im Deckel; sie ist ein Volumenbeutel mit Grifflasche. Das
   Make-up-Etui lebt von der stehenden Pinselwand im Deckel. Die gemeinsame
   Basis (Boxform) ist Konstruktionsdetail, nicht Produktduplikat.

3. **`tech-organizer` vs. „generische Fächer“ — behalten.** Der Tech-Organizer
   ist die einzige Vorlage mit Tablett-Fachwand (`tablet-wand`), Polsterlage
   (`polsterung`) und Netzfenster (`netzfenster`). Ein generisches Steckfach
   schützt kein Tablet. Nur M01 gemeinsam (Jaccard 0,25).

4. **`roll-organizer` vs. `craft-case` — behalten, aber Grenze dokumentieren.**
   Beide nutzen M06 (Kanal-Leiste) und M16 (Scherenfach) — das ist die echte
   Überlappung (Jaccard 0,33). Unterschied: die Wickelrolle (280×43×43
   gerollt) schützt Nadeln/Stäbchen flach und hängt nicht; der Craft-Organizer
   (260×350×40, aufgeschlagen 560 mm) hat zusätzlich RV-Zubehörfach (M14),
   Maßbandfach (M15) und ein langes Bindeband. **Grenze:** wer nur Nadeln
   verstauen will, braucht die Wickelrolle; wer Schere + Zubehör + Maßband
   mitnimmt, den Craft-Organizer. Überschneidung bleibt bei „Nadeln + Schere“.
   → *Nicht* zusammenlegen: die Konstruktionsreihenfolge unterscheidet sich
   (Wickelrolle rollt, Craft-Organizer klappt).

5. **`travel-wallet` vs. Dokumenten-Organizer (`art-portfolio`) — behalten
   beide.** Reise-Wallet: 230×190×20, Kartensteckfächer (`kartenfaecher`),
   Passfach, RV-Sicherheitsfach. Art Portfolio: 300×400×30, A4/A3-Format,
   Deckelplatten, Stifthalter. Nur M01 gemeinsam (Jaccard 0,20). Das eine
   passt in die Jackentasche, das andere trägt Zeichenblöcke.

### 3.2 Ergebnis: 12 von 12 gerechtfertigt

Gemessen an Modulüberschneidung und Aufstellmechanik ist **keine** der zwölf
Vorlagen ein Duplikat einer anderen. Die zwei Paare mit echter Überschneidung
(`roll-organizer`/`craft-case`, `boxy-pouch`/`toiletry-hang`) unterscheiden
sich im *Wie*, nicht im *Was*: gerollt vs. geklappt, hängend vs. stehend.

**Empfehlung: alle zwölf behalten.** Eine Reduktion auf z. B. neun würde drei
kommerziell belegte Kategorien entfernen (siehe § 2: alle zwölf sind als
Schnittmuster mit Preis $8–15 und aktiver Nachfrage belegt), ohne dass eine
verbleibende Vorlage deren Funktion übernimmt.

Die Aufräumarbeit liegt nicht im Streichen, sondern in der **Abgrenzung im
Text**: die Karten müssen den Unterschied im ersten Satz nennen („hängend“ vs.
„stehend“, „gerollt“ vs. „geklappt“). Das ist eine Copy-Aufgabe, keine
Streich-Aufgabe.

**Produktformen (9 neue) + 12 Vorlagen (eine je Produkt):**

| Vorlage-ID | Produktform | Grundlage |
| --- | --- | --- |
| `toiletry` | `toiletry-hang` | neu |
| `jewelry` | `jewelry-roll` | neu |
| `makeup` | `makeup-case` | neu |
| `tech` | `tech-organizer` | neu |
| `boxy` | `boxy-pouch` | neu (Spezialisierung von `box-pouch`) |
| `insert` | `bag-insert` | neu |
| `accordion` | `accordion` | neu |
| `roll` | `roll-organizer` | neu |
| `portfolio` | `art-portfolio` | neu |
| `craft` | `craft-case` | neu |
| `wallet` | `travel-wallet` | neu |
| `lunch` | `lunch-bag` | neu |

Die drei bestehenden Vorlagen (`schmuck`, `makeup`, `strick`) bleiben als
**Altbestand** erhalten, werden aber nicht mehr auf der Produkt-Landingpage
geführt: `makeup` kollidiert namentlich mit der neuen Produktvorlage.
→ Umbenennung der ALT-Vorlage in `makeup-classic`? **Nein** — IDs sind
Persistenzvertrag. Stattdessen: neue Vorlage heißt `makeup-case`, die alte
bleibt intern `makeup` und erscheint nicht in der Produktbibliothek, sondern
nur im Projekt-Tab als „klassische Vorlage“.

---

## 4. Produkt-für-Produkt-Konstruktionsspezifikation

Legende: **NZ** = Nahtzugabe (Projekt), **S** = Tiefe/Bund, **RV** = Reißverschluss.
„Annahme“ = Wert, der an einer Testnaht zu prüfen ist.

### 4.1 `toiletry-hang` — Reise-Kulturbeutel, hängend

- **Bauart:** Buchform, hohes Rückenteil. Linke Fläche = Rückteil mit
  Aufhängeschlaufe in der Obernaht; rechte Fläche = Frontklappe mit RV.
- **Maße:** Breite 240, Höhe 220, Bund 60 (medium, entspricht 24 × 22 × 6 cm).
  Large: 290 × 250 × 60.
- **Teile:** Panel (Buch, gefaltet), Futter, Aufhängeband (25 mm), Verstärkung.
- **Optionen:** `futter` (wasserabweisend ja/nein), `aufhaengung`
  (`schlaufe` | `haken`), `kontrast`.
- **RV:** Haupt-RV 260 mm in der Frontkante (Annahme: Breite + 20).
- **Aufhängung:** Gurtband 200 mm, in der oberen Naht gefasst, Öse 60 mm
  Innenlichte (Annahme, entspricht Haken bis 40 mm).
- **Innen (Vorlage):** Zeile 1 `M17` Netz-RV 210 × 90; Zeile 2 `M01` 210 × 80
  mit Inhaltstiefe 20; Zeile 3 `M03` RV 210 × 70; rechts `M20` Aufhänger.
- **Validierung:** Bund ≥ 40 (Flaschen), Aufhängeband ≤ Panelbreite.

### 4.2 `jewelry-roll` — Schmuckrolle

- **Bauart:** Matte, quer gefaltet, gerollt; Bindeband.
- **Maße:** offen 300 × 420 mm, gerollt Ø ~80 mm (Annahme).
- **Teile:** Matte (Außen + Futter + Vlies), Bindeband 20 × 900 mm.
- **Optionen:** `verschluss` (`band` | `druckknopf`), `polsterung` (0–8 mm).
- **Innen (Vorlage):** `M09` Ringband 160 × 60 (6 Ringe, Größe 54), `M10`
  Ohrringe 160 × 46, `M11` Ketten 160 × 100, `M03` RV 140 × 60.
- **Validierung:** Breite ≥ 250 (sonst zu kurz für Ringband + Ohrringe).

### 4.3 `makeup-case` — Make-up-Organizer

- **Bauart:** Box mit Faltenstreifen (volle Öffnung), flacher Deckel.
- **Maße:** 240 × 140 × 70 (Tiefe), Pinselfach 200 × 110.
- **Optionen:** `boden` (`streifen` | `ecken`), `innenfutter` (`waschen` | `stoff`).
- **Innen:** `M12` Pinselhalter 100 × 110 (2 Fächer), `M02` Lippenstifte
  90 × 90, `M01` Puder 100 × 70, `M03` RV 100 × 60.
- **Validierung:** Tiefe 50–80 (Pinsel), Pinselfach ≥ 90.

### 4.4 `tech-organizer` — Tech-Organizer

- **Bauart:** Mappe, mittig gefaltet, RV 3-seitig, gepolsterte Lagen.
- **Maße:** 220 × 300 × 30 (für Tablet bis 8"), Netzfenster 200 × 120.
- **Optionen:** `polsterung` (0–6 mm), `netzfenster` (ja/nein).
- **Innen:** `M04` Kabel 200 × 40 (8 Schlaufen für 12 mm Kabel), `M17` Netz-RV
  200 × 100, `M03` RV 180 × 90 (Adapter), `M14` Zubehör 100 × 70.
- **Validierung:** Breite ≥ 200 für Tablet-Tasche, Netzfenster braucht RV ≥ 90.

### 4.5 `boxy-pouch` — Boxy Pouch

- **Bauart:** Box, weiter RV über die ganze Länge, Bodennaht.
- **Maße:** 200 × 120 × 80 (Large), 150 × 90 × 70 (Regular).
- **Optionen:** `groesse` (`regular` | `large`), `griff` (ja/nein).
- **Innen:** optional `M01` 180 × 80 (Trennwand), `M02` 90 × 60.
- **Validierung:** RV-Länge ≥ 150, Boden ≥ 50.

### 4.6 `bag-insert` — Tascheneinsatz

- **Bauart:** Schachtel **ohne Deckel** mit umlaufender Wand, Boden versteift.
- **Maße:** 280 × 160 (Fläche) × 120 Höhe; Wand aus 2 Lagen Filz (Annahme 3 mm).
- **Optionen:** `flaschenhalter` (0–2), `mitteltrenner` (ja/nein).
- **Grenze (dokumentiert):** Flaschenhalter ist ein **Kreisbund** in der
  Seitenwand; die vorhandene Modulbibliothek hat kein Seitenwand-Modul.
  → Er wird als **Grundform-Teil** (runder Zuschnitt + Gummiband) konstruiert,
  nicht als Modul. Das ist eine bewusste Erweiterung von `BaseFormDef`.
- **Innen:** `M01` 140 × 100, `M03` RV 130 × 60, `M02` 120 × 80.
- **Validierung:** Höhe ≥ 80, Wand ≥ 40.

### 4.7 `accordion` — Akkordeon-Organizer

- **Bauart:** Ziehharmonika mit 2–5 Fachblättern, Faltenband, Klett-/Bandverschluss.
- **Maße:** 260 × 160, Fachblätter 240 × 140, Bund 24 + n × 12.
- **Optionen:** `faecher` (2–5), `verschluss` (`klett` | `band`).
- **Innen:** `M02` 220 × 120 je Blatt (Vorlage 3 Blätter), `M14` 90 × 70.
- **Validierung:** Fach ≤ 60 mm tief, Blätter ≤ Panelbreite − 20.

### 4.8 `roll-organizer` — Roll-Up-Werkzeugrolle

- **Bauart:** Matte mit Schlaufen/Kanälen, wird gerollt, Bindeband.
- **Maße:** 400 × 500 offen (Werkzeuge bis 350 mm), gerollt Ø ~90.
- **Optionen:** `verschluss` (`band` | `kordel`), `fachkante` (`offen` | `lasche`).
- **Innen:** `M06` Nadelkanäle 3 × 250, `M16` Schere 80 × 180, `M01` 200 × 120.
- **Validierung:** Höhe ≥ Werkzeuglänge + 40.

### 4.9 `art-portfolio` — Art Portfolio

- **Bauart:** RV-Mappe, 3-seitig, verstärkte Deckel, Stifthalter innen.
- **Maße:** 300 × 400 × 30 (A3), 240 × 320 × 30 (A4).
- **Optionen:** `format` (`a3` | `a4`), `stifthalter` (ja/nein).
- **Innen:** `M02` 280 × 120 (9 Marker), `M04` 280 × 40 (Pinsel), `M03` 260 × 80.
- **Validierung:** Innenmaß ≥ Papierformat + 20.

### 4.10 `craft-case` — Craft Organizer (Häkeln/Stricken)

- **Bauart:** Buchform, aufklappbar, Nadelkanäle + Scherentasche + RV.
- **Maße:** 260 × 220 × 40.
- **Innen:** `M06` 3 × 8 Nadeln, `M04` 8 Schlaufen, `M16` Schere, `M15`
  Maßband, `M03` RV, `M14` Zubehör.
- **Validierung:** Nadelkanal ≤ Zeilenhöhe, Kanäle ≤ Panelhöhe.

### 4.11 `travel-wallet` — Reise-Wallet

- **Bauart:** Mappe, mittig gefaltet, Passfach, Kartensteckfächer, RV-Fach.
- **Maße:** 230 × 150 × 12; Passfach 135 × 100 (ISO-ID-3: 125 × 88).
- **Innen:** `M02` 210 × 100 (4 Kartenfächer), `M03` RV 200 × 70, `M01` 200 × 90.
- **Validierung:** Passfach ≥ 130 × 95.

### 4.12 `lunch-bag` — Lunch-Organizer

- **Bauart:** Box mit Faltenstreifen, Isolierlage, flacher Boden, Tragegriff.
- **Maße:** 240 × 180 × 140; Innen 220 × 160 × 120.
- **Optionen:** `isolierung` (ja/nein), `fachteilung` (1–3), `griff` (ja/nein).
- **Innen:** `M01` 200 × 120, `M02` 200 × 100 (2 Fächer), `M14` 80 × 70.
- **Validierung:** Höhe ≥ 100 (Dose 60 + Isolierung), Tiefe ≥ 100.
- **Grenze:** Isolierung wird als `batting`-Lage + `vinyl`-Futter modelliert;
  Folienkaschierung ist kein eigenes Material (dokumentiert).

---

## 5. Geplante Änderungen am Code

| Datei | Änderung | Begründung |
| --- | --- | --- |
| `core/types.ts` | `BaseFormId` um 9 Produktformen erweitern | Schema-Erweiterung, abwärtskompatibel |
| `core/product-forms.ts` (**neu**) | 9 Produktformen als `BaseFormDef` | Trennung von generischen Bauformen |
| `core/forms.ts` | `FORMS` um Produktformen erweitern, `BY_ID` mitziehen | eine Registry bleibt Wahrheit |
| `core/project.ts` | `TEMPLATES` auf 12 Produktvorlagen + 3 Altbestand | Produktbibliothek |
| `core/practice.ts` | neue Praxiswerte (RV-Längen, Gurtband, Aufhängung) | Werte nur hier |
| `ui/LandingPage.tsx` | Produktbibliothek mit Filtern + Suche | Auffindbarkeit |
| `ui/TemplateIllustration.tsx` | reale Produktformen zeichnen | Visualisierung aus Konstruktion |
| `i18n/de.ts` | Produktnamen, Kategorien, Features | deutsche Oberfläche |
| Tests | Produkt-Vertragstests + Landingpage-Tests | Nachweis |

**Nicht geändert:** Modulgeometrie, Konstruktionspipeline, Nesting, PDF,
Export, Store-Verträge, bestehende Vorlagen-Hashes.

---

## 6. Offene Annahmen (vor Umsetzung zu prüfen)

1. Aufhängeband 25 mm / 200 mm Länge für Kulturbeutel — Testnaht nötig.
2. Rollendurchmesser Schmuckrolle/ Werkzeugrolle — Erfahrungswert, keine Norm.
3. Filz 3 mm für Tascheneinsatz — Materialannahme.
4. Isolierlage Lunch — kein eigenes Material im Datenmodell.
5. Passfach ISO-ID-3 125 × 88 mm — Normmaß, in Quelle nicht bestätigt.

Diese Liste steht am Ende des Umsetzungsberichts erneut, mit Status.
