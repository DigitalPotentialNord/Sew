# SEW: Produktfokus und kuratierte Etui-Kollektion

Stand: 11. Dezember 2026. Ausgangspunkt: `main` / `b7e754496f69add1e4eb60885ddadec41a2b6877` (zu Beginn identisch mit `origin/main`).

## 1. Ergebnis und Produktentscheidung

**SEW ist ein Gestaltungswerkzeug für individuelle Roll- und Faltetuis.** Keine allgemeine Taschenmanufaktur-Software.

Die neue Bibliothek umfasst fünf echte Projekte statt 48 Einstiegskacheln. Die Unterschiede sind konstruktiv und nicht nur sprachlich: andere Proportionen, eine bzw. zwei Modulreihen sowie eine, zwei, drei oder fünf Flächen. Landingpage, Projektverwaltung und Assistent bieten dieselbe Kollektion an. Neue Bauartwahlen sind auf Roll- und Faltetui begrenzt.

Bestehende Projekte werden nicht migriert, gelöscht oder umgedeutet. Die alten 23 Projektdefinitionen liegen unverändert in `LEGACY_TEMPLATES`; die bisherigen 24 Formdefinitionen bleiben für Import, gespeicherte Projekte und Regressionen erhalten. Nur die aktuelle Altform erscheint bei einem solchen Projekt zusätzlich im Bauartwähler. Es gibt keinen öffentlich angebotenen Altvorlagenkatalog mehr.

## 2. Untersuchung des tatsächlichen Systems

Geprüft wurden Projektstruktur, Registry, Formdefinitionen und Produktformen A/B/C, Innenaufteilung, Modulfelder, Panel-Layout, Konstruktion, Platzierung, Zustandsverwaltung, Persistenz, Exporte, Routing, sämtliche Einstiegsoberflächen, vorhandene Tests und CI-Workflows. Maßgeblich ist der Code, nicht die älteren Konzeptdokumente.

### Konstruktionsvertrag

- `core/panels.ts`: `computeLinearPanelLayout` legt Rechtecke lückenlos entlang X an, alle bei Y = 0. Keine Verzweigung. Faltkanten liegen an den gemeinsamen Grenzen; ihre Höhe ist das Minimum der beiden Nachbarhöhen.
- `PANEL_LIMITS`: höchstens **fünf** Flächen, je **80–450 mm Breite** und **100–450 mm Höhe**.
- Eine Fläche = Roll-Etui; zwei bis fünf Flächen = Falt-Etui. Expliziter `constructionMode` muss dazu passen.
- Nur `book` und `roll-up` unterstützen das lineare Panel-Modell (`formSupportsPanels`). Die weiteren Formen implementieren teilweise eigene, funktionierende Spezialgeometrien. Das macht sie nicht zu zulässigen SEW-Produkten im neuen Produktkern.
- Bei expliziten Panels sind `base.widthMm = Summe der Panelbreiten` und `base.heightMm = maximale Panelhöhe`. Die Breite ist **nicht** nochmals zu verdoppeln.
- `panelId` ist für Module auf mittleren Flächen unverzichtbar. `side` allein unterscheidet dort keine eindeutige Fläche. Alle neuen Instanzen tragen daher eine gültige `panelId`, einschließlich der vorhandenen Verschlussmodule.
- `spineWidthMm` bleibt bei den Faltprojekten ein vorhandener Kapazitäts-/Dickenparameter (40 mm), **kein zusätzliches Rechteck** zwischen den Panels. Die Faltlinien kommen ausschließlich aus den Panelgrenzen.
- Die verwendeten Module sind implementiert: M01 Stofftasche, M03 Reißverschlussfach, M04 Elastikschlaufen, M07 Befestigungslasche, M12 Pinsel-/Werkzeughalter, M19 Bindeband-Verschluss. Zuschnitt, Material und Operationen werden regulär daraus erzeugt.
- Wichtige Feldgrenze: M12 maximal 200 mm breit und sechs Unterteilungen. Das lange Roll-Etui verwendet deshalb **zwei** 150-mm-Halter mit drei bzw. vier Unterteilungen, nicht ein ungültiges 310-mm-Modul mit sieben Unterteilungen. Auch strenger JSON-Import muss funktionieren – nur fehlerfreie Zeichnung reicht nicht.

### Tatsächlicher Ausgangsbestand

Die Oberfläche zeigte nicht nur zwölf Vorlagen:

| Zugang | Anzahl | Datenquelle |
| --- | ---: | --- |
| Projektvorlagen | 23 | 3 klassische + 8 Reiseetuis + 12 Produktprojekte in `project.ts` |
| Produktform-Karten | 12 | `PRODUCT_FORMS_ALL` – erneut dieselben Produktideen wie zwölf der Projektvorlagen |
| Leere Bauform-Karten | 12 | `BASE_FORMS` |
| „Eigene Mappe“ | 1 | separater Dialog mit fest gezeichneter, nicht im Projekt enthaltener Ausstattung |
| **Gesamt** | **48** | ursprünglicher `templateCatalog.ts` und `LandingPage.tsx` |

Die Baseline hatte 1.179 erfolgreiche Unit-/Integrationstests. Sämtliche 23 alten Projektvorlagen erzeugten im ursprünglichen Konstruktionspfad **0 Fehler / 0 Warnungen**. Alle 24 Formauswahlen waren über den echten Store-Pfad konstruierbar. „Entfernen“ bedeutet daher überwiegend Produktentscheidung, **nicht** die Behauptung, der alte Code sei funktionslos.

## 3. Einzel-Audit der bisherigen Projektvorlagen

Leseschlüssel:

- **Öffnen: ja** in jeder folgenden Zeile: vorhandene ID, echter Builder und Store-Pfad; Konstruktion geprüft. Altprojekte bleiben weiterhin ladbar.
- **P** = explizite Panels. **B** = altes Buchmodell: zweimal Innenbreite + Bund. **S** = eigenständige Spezialgeometrie, nicht lineares Panel-Modell.
- Maße in mm, jeweils aufgeschlagen; bei B ist die zugehörige Innenfläche zusätzlich angegeben.
- Bewertet werden Bauart, vollständige Abbildung im verbindlichen Modell, korrekte Anzahl/Anordnung/Maße, tatsächliches Öffnen, Funktionsversprechen sowie eigenständiger Mehrwert/Redundanz.

### 3.1 Klassische Projekte und Reiseetuis – jede der elf Vorlagen

| ID / bisheriger Name | Modell, Flächen und Maße | Öffnen | Produkt-/Darstellungsbefund und Mehrwert | Entscheidung |
| --- | --- | --- | --- | --- |
| `schmuck` – Schmuck-Organizer | B; 2 × 240 × 200 + 32 Bund = 512 × 200; keine explizite Panel-Liste | ja | Faltetui grundsätzlich plausibel; Schmuckmodule existieren tatsächlich. Altes Bundmodell statt expliziter gemeinsamer Kanten; Spezialzweck ergänzt keine neue lineare Konstruktion gegenüber Duo. | **Entfernen** aus Angebot; unveränderte Kompatibilitäts-/Regressionsvorlage. |
| `makeup` – Make-up-Organizer | B; 2 × 280 × 240 + 30 = 590 × 240 | ja | Pinselhalter, Schlaufen, Klappe und Fächer sind reale Module. Als Buch-Etui machbar, aber Spezialzweck und zusätzliche Klappe lenken vom Flächenprinzip ab. Gegenüber Trio kein notwendiger weiterer Konstruktionsfall. | **Entfernen**. |
| `strick` – Stricknadel-Organizer | B; 2 × 240 × 344 + 36 = 516 × 344 | ja | Lange Nadelkanäle und Werkzeughalter funktionieren. Hohe, dichte Zweiflächenvariante; gegenüber Lang und Trio keine zusätzliche Panel-Möglichkeit. | **Entfernen**. |
| `reise-schmuck-rolle` – Schmuck-Roll-Etui | P; 1 × 260 × 220; Roll, 0 Faltkanten | ja | Vollständig mit einer Rollfläche abbildbar. Ring-/Ohrring-/Kettenhalter sind implementiert. Eigenständige Module, aber kaum andere Proportion als Kompakt; nicht nötig, um die Produktbauarten zu erklären. | **Entfernen** als eigenständige Vorlage; Module bleiben verfügbar. |
| `pinsel-rolle` – Pinsel- & Make-up-Rolle | P; 1 × 300 × 220; Roll | ja | Gültige Rollfläche, zwei Modulreihen. Für „lange Pinsel“ zu wenig von Kompakt abgegrenzte Höhe. Halter und RV-Fach real, keine Materialsimulation. | **Überarbeiten** → Roll-Etui Lang: 360 × 340, hohe Halter, echte zweite Schlaufenreihe. |
| `zahnpflege-rolle` – Zahnbürsten- & Pflege-Rolle | P; 1 × 220 × 240; Roll | ja | Zwei Steckfächer und Schlaufen funktionieren. Der Hygienezweck demonstriert keine weitere Bauart; Abdichtung/Hygieneeignung wird vom Konstruktionsmodell nicht nachgewiesen. | **Entfernen**; keine zugesicherte Pflege-/Nassraumeignung bewerben. |
| `kabel-rolle` – Kabel- & Tech-Rolle | P; 1 × 280 × 200; Roll | ja | Schlaufen und RV-Fach vorhanden, geometrisch gültig. Gegenüber Pinselrolle im Wesentlichen andere Bezeichnung und kleine Maßänderung. | **Überarbeiten** → Roll-Etui Kompakt: 280 × 220, klarer Stift-/Werkzeugzweck, Halter plus Schlaufen. |
| `strick-falt-etui` – Stricknadel-Falt-Etui | P; 2 × 200 × 290 = 400 × 290; 1 gemeinsame Faltkante | ja | Korrekte lineare Zweiflächenkonstruktion. Nadelkanäle sind echt. Als eigene hohe Zweiflächenvorlage redundant zum bisherigen Strickprojekt. Gute Basis für einen anderen Flächenfall. | **Überarbeiten** → Trio mit 3 × 180 × 280, explizit belegter Mittelfläche und vielseitiger Modulverteilung. |
| `buch-cover` – Buch-Cover / Buchschutz | P; 160 / 80 / 160 × 220 = 400 × 220; 2 Faltkanten | ja | Technisch gültige lineare Kette; 80-mm-Mitte ist eine echte Fläche, kein 28-mm-Bund. Buchschutz ist aber kein Etui und die schmale Mittelfläche zeigt kaum nutzbare Modulgestaltung. | **Entfernen**; historische Mehrflächenregressionen bleiben mit genau diesen Maßen bestehen. |
| `naehset-etui` – Reise-Nähset-Etui | P; 2 × 180 × 210 = 360 × 210; 1 Faltkante | ja | Reale Scheren-/Maßbandhalter und RV-Fach. Kompakter Faltaufbau ist sinnvoll, die Werkzeug-Spezialisierung für den Einstieg nicht nötig. | **Überarbeiten** → Duo, 2 × 160 × 210, mit allgemein verständlichem Steck- und RV-Fach. |
| `reise-wallet` – Reise-Dokumenten-Wallet | P; 2 × 150 × 210 = 300 × 210; 1 Faltkante | ja | Geometrisch korrekt. Steck- und RV-Fach existieren, aber fast dieselbe Konstruktion wie das Nähset. Kein zusätzlicher Flächen-/Proportionsfall notwendig. | **Entfernen**, durch Duo abgedeckt. |

### 3.2 Zwölf Produktprojekte UND die zwölf zugehörigen Produktform-Karten

Jede Tabellenzeile bewertet **zwei bisher sichtbare Einstiege einzeln benannt**: Projektkarte `T:<ID>` und Produktform-Karte `F:<ID>`. Beide öffnen die zugehörige Spezialform mit ihren Standardmaßen und echtem Innenleben. Sie verdoppeln das Angebot, ohne einen zusätzlichen Produktfall zu eröffnen. Es sind also 24 Entscheidungen, nicht zwölf ausgelassene Karten.

| Projektkarte / Formkarte / bisheriger Name | Modell und tatsächliches Offenmaß | Öffnen T / F | Funktions-/Produktbefund, Redundanz | Entscheidung T / F |
| --- | --- | --- | --- | --- |
| `T:toiletry-hang` / `F:toiletry-hang` – Reise-Kulturbeutel (hängend) | S; 540 × 220; Buchprojektion mit eigener Mittelzone und Aufhängung | ja / ja | Kulturbeutel mit Aufhängung/beschichtetem Futter statt einfacher linearer Etui-Kette. Vorhandene Spezialfunktionen, aber falscher Produktkern; doppelt angeboten. | **Entfernen / Entfernen** |
| `T:jewelry-roll` / `F:jewelry-roll` – Schmuckrolle | S; 520 × 420; Rollsilhouette trotz zweifacher Flächenbreite | ja / ja | Nicht die verbindliche einzelne Rollfläche; 520 mm überschreiten zudem die 450-mm-Panelbreite. Nicht unverändert in die Panel-Engine übertragbar. Schmuckrolle bereits als gültige Reise-Rollvorlage vorhanden. | **Entfernen / Entfernen** |
| `T:makeup-case` / `F:makeup-case` – Make-up-Organizer | S; 550 × 170; Kasten-/Deckelkonstruktion mit 70-mm-Tiefe | ja / ja | Volumenkörper, kein aus einer linearen Rechteckkette erklärtes Faltetui. Kollidiert sprachlich zusätzlich mit `makeup`. | **Entfernen / Entfernen** |
| `T:tech-organizer` / `F:tech-organizer` – Tech-Organizer | S; 470 × 300; flache RV-Form mit Mittelzone | ja / ja | Netzfenster/Polsterung und Spezialform statt expliziter Panelkette. Zweck bereits durch Schlaufen-/Fachmodule der Etuis abgedeckt; kein notwendiger zusätzlicher Produkttyp. | **Entfernen / Entfernen** |
| `T:boxy-pouch` / `F:boxy-pouch` – Boxy Pouch | S; 480 × 120; 80-mm-Boden-/Seitenkonstruktion | ja / ja | Stehende Tasche mit Boden, RV und Griffoption, nicht Roll-/Faltetui. Zusätzliche Körperkonstruktion darf nicht die neue Bibliothek prägen. | **Entfernen / Entfernen** |
| `T:bag-insert` / `F:bag-insert` – Taschen-Einsatz | S; 680 × 160; 120-mm-Tiefe, Trenner und Halter | ja / ja | Offener Taschen-Einsatz mit Volumen und Unterteilungen, eindeutig außerhalb des Produktkerns. | **Entfernen / Entfernen** |
| `T:accordion` / `F:accordion` – Akkordeon-Organizer | S; 550 × 160; Fachblätter/Faltenband, keine Panel-Liste | ja / ja | „Mehrfach“ bedeutet hier zusätzliche Fachblätter, nicht N linear verbundene Grundflächen. Würde das tatsächliche neue Flächenprinzip falsch erklären. | **Entfernen / Entfernen** |
| `T:roll-organizer` / `F:roll-organizer` – Roll-Organizer | S; 560 × 480; Rollsilhouette, doppelte Grundbreite | ja / ja | Überschreitet als einzelne Rollfläche Breiten- und Höhengrenze von je 450 mm. Spezial-Kanalleiste statt derselben Panelkonstruktion. Redundant zum neuen Lang. | **Entfernen / Entfernen** |
| `T:art-portfolio` / `F:art-portfolio` – Art Portfolio | S; 630 × 400; verstärkte RV-Mappe | ja / ja | Papierportfolio mit Umlauf-RV und Normformat-Optionen, kein notwendiges Roll-/Faltetui-Beispiel. | **Entfernen / Entfernen** |
| `T:craft-case` / `F:craft-case` – Craft-Organizer | S; 560 × 350; Buchprojektion mit 40-mm-Mittelzone | ja / ja | Handwerklicher Zweck ist passend; bisher aber nur weiterer hoher Zweiflächen-Organizer. Die eigenständige Möglichkeit wäre eine durchgehend belegte Fünfflächenkette. | **Überarbeiten / Entfernen**: Projektidee → Atelier, separate Spezialform-Karte entfällt. |
| `T:travel-wallet` / `F:travel-wallet` – Reise-Wallet | S; 480 × 190; Buchmodell mit Karten-/Passoptionen | ja / ja | Dritter ähnlicher Dokumenten-/Zweiflächenfall neben `reise-wallet` und Nähset. Eigene Pass-/Kartenversprechen nicht nötig zur Erklärung der Etui-Geometrie. | **Entfernen / Entfernen** |
| `T:lunch-bag` / `F:lunch-bag` – Lunch-Organizer | S; 620 × 200; 140-mm-Boden mit Isolier-/Griffoption | ja / ja | Lunch-Tasche, keine lineare Etui-Konstruktion. Lebensmitteleignung/Isolierwirkung werden nicht als neues SEW-Versprechen übernommen. | **Entfernen / Entfernen** |

### 3.3 Jede der zwölf leeren Bauform-Karten

Alle öffnen tatsächlich ein leeres Projekt. Ohne Innenmodule sind sie keine zusätzlichen startklaren Produktbeispiele.

| ID / bisheriger Name | tatsächliche Grundkonstruktion / Offenmaß | Öffnen | Modell-/Mehrwertprüfung | Entscheidung als Angebot |
| --- | --- | --- | --- | --- |
| `book` – Klappmäppchen (Buch) | 2 × 240 × 200 + 40 Bund = 520 × 200 | ja | Nützliche Falt-Grundlage, ohne Panels noch altes Halbflächenmodell. Keine eigenständige Produktvorlage neben Duo/Trio. | **Überarbeiten**: als „Falt-Etui“ im Bauartwähler behalten, eigene Landing-Karte entfernen. |
| `rect-zip` – Klassisches RV-Federmäppchen | 226 × 220, Bodenfalz/Längs-RV | ja | RV-Körperkonstruktion, nicht die Rollfläche oder Panelkette. | **Entfernen** |
| `flat-pouch` – Flaches Längs-Etui | 440 × 130, zweiteilig mit Oberkanten-RV | ja | Flache Tasche statt linearer Faltkonstruktion. | **Entfernen** |
| `box-pouch` – Volumen-Etui | 490 × 130, Boden-/Seitenstreifen | ja | Zusätzliche Körperteile, nicht zulässige Panelkette. | **Entfernen** |
| `round` – Rundes / Zylindrisches Mäppchen | 220 × 200 Mantel, kreisrunde Seitendeckel | ja | Zylinder ist **keine** aufgerollte Rechteckmatte; runde Teile ausdrücklich nicht Produktkern. | **Entfernen** |
| `triangle` – Dreiecks-Mäppchen (Prisma) | 224 × 200 Mantel, dreieckige Stirnseiten | ja | Dreieckige Körperteile, nicht lineares Rechteck-Etui. | **Entfernen** |
| `fold-multi` – Klappbares Mehrfach-Mäppchen | 430 × 160, Bund/Fachblätter | ja | Trotz passendem Namen keine explizite N-Panel-Kette; zusätzliche Blätter wären falsches Flächenverständnis. | **Entfernen** |
| `roll-up` – Rollmäppchen (Wickelrolle) | 150 × 300, einzelne Matte | ja | Entspricht der Roll-Grundlage, aber leer und als eigene Kachel redundant. | **Überarbeiten**: als „Roll-Etui“ im Bauartwähler behalten; Kompakt/Lang ersetzen die leere Landing-Karte. |
| `zip-around` – Rundum-RV-Etui | 440 × 140, Umlauf-RV | ja | Spezielle RV-Konstruktion statt des Panel-Systems. | **Entfernen** |
| `flap-snap` – Überschlag-Etui | 400 × 140, angeschnittene Klappe | ja | Kuvert-/Klappenform, nicht nur linear verbundene Rechtecke. Unterstützte einzelne Verschlussmodule bleiben unabhängig davon nutzbar. | **Entfernen** |
| `cosmetic` – Kompaktes Kosmetik-/Universaletui | 410 × 110, D-Form mit 50-mm-Seitenstreifen | ja | Räumliche Spezialform; Kosmetikzweck allein ist kein Etui-Bauartenargument. | **Entfernen** |
| `compartment` – Mehrkammer-Etui | 580 × 150, 60-mm-Körper mit Trennwänden | ja | Volumen und zusätzliche Kammerteile, keine lineare Flächenkette. | **Entfernen** |

### 3.4 „Eigene Mappe erstellen“

**Öffnen: ja. Entscheidung: Entfernen als Landing-Kachel.** Der Dialog erzeugte eine leere `book`-Basis mit Einzelbreite 240, Höhe 200 und Bund 40 (offen 520 × 200), ohne explizite Panel-Liste. Die feste Kartenzeichnung zeigte dagegen RV-Fach, unterteilte Taschen und Elastikschlaufen, die nicht angelegt wurden. Das verletzte die Übereinstimmung zwischen Vorschau und Ausgangsprojekt. Eigene Entwürfe bleiben über „Leeres Etui“ bzw. den Assistenten möglich; Maße und Module werden im echten Konfigurator geändert. Der alte Dialog-/Preset-Code wird nicht für ein neues Produktversprechen verwendet und nicht unnötig aus Bestands-/Regressionpfaden herausgelöscht.

## 4. Neue Kollektion – genau fünf Ausgangspunkte

| ID / Name | Zweck und Eigenständigkeit | Explizite Rechtecke / Offenmaß | Tatsächliche Module |
| --- | --- | --- | --- |
| `roll-kompakt` – Roll-Etui Kompakt | Breites, kompaktes Stift-/Werkzeugetui; Halter und Schlaufen nebeneinander in einer Reihe | 1 × 280 × 220; 0 Faltkanten | M12 150 × 130 mit 4 Unterteilungen; M04 90 mm mit 3 Schlaufen; M19 Bindeband |
| `roll-lang` – Roll-Etui Lang | Höhere Utensilien, längere Rollfläche; zwei Innenreihen statt bloß anderer Name | 1 × 360 × 340; 0 Faltkanten | Zwei M12 je 150 × 240 mit 3 + 4 Unterteilungen; M04 280 mm mit 7 Schlaufen in Reihe 2; M19 Bindeband |
| `falt-duo` – Falt-Etui Duo | Kleinster verständlicher Faltfall: offenes und schließbares Fach | 2 × 160 × 210 = 320 × 210; 1 Faltkante | M01 120 × 140 auf Fläche 1; M03 120 × 100 auf Fläche 2; M07 Lasche |
| `falt-trio` – Falt-Etui Trio | Mittlere Fläche als eigener Gestaltungskanal; gemischte Module über drei Flächen | 3 × 180 × 280 = 540 × 280; 2 Faltkanten | M12 140 × 160 auf Fläche 1; M04 140 mm / 4 Schlaufen auf Fläche 2; M03 140 × 100 auf Fläche 3; M07 Lasche |
| `falt-atelier` – Falt-Etui Atelier | Maximale unterstützte Kette; Module auf **allen fünf** Flächen, unterschiedliche Fachhöhen | 5 × 170 × 260 = 850 × 260; 4 Faltkanten | M01 110 × 180; M04 130 mm / 4 Schlaufen; M12 140 × 180 / 4 Fächer; M03 130 × 110; M01 110 × 140; M07 Lasche |

Gemeinsam: rechteckige Konturen (Eckenradius 0), Futter aktiviert, 10 mm bestehende Nahtzugabe, 1.400 mm Stoffbreite, gültige Modul-/Zeilen-/Flächenreferenzen, frische Projekt-/Modul-IDs je Bauvorgang. Verschlüsse sind keine Illustrationsattrappen, sondern die bestehenden regulären Module mit Material-/Schnitt-/Operationsdaten.

### Warum keine sechste Vorlage?

Vier Flächen wären eine sinnvolle Nutzerkonfiguration, aber kein zusätzlicher notwendiger Bibliotheksfall zwischen Trio und Atelier. „Fläche hinzufügen“ bleibt vorhanden und wird einschließlich vier Flächen, fünf-Flächen-Grenze, Einzelflächenmaßen, Modul-Umzug, Entfernen und Wiederherstellen durch die bestehende Mehrflächen-Abnahme geprüft. Weitere Schmuck-, Reise-, Kosmetik- oder Kabelnamen rechtfertigen nicht erneut nahezu identische Konstruktionen.

## 5. Website und Nutzerführung

1. **Marke und Metadaten:** SEW statt Organizer Studio als sichtbare Marke; Produkttyp bereits in Eyebrow, Einleitung, Seitentitel und Meta-Beschreibung. Das bestehende JSON-Dateiformat bleibt absichtlich unverändert.
2. **Landingpage:** zweispaltiger Einstieg mit datenbasierter Trio-Zeichnung, klarer Kollektion-CTA und drei Schritten: wählen → aufteilen → Fertigung vorbereiten.
3. **Katalog:** fünf Karten, Filter „Alle / Roll-Etuis / Falt-Etuis“, ergänzende Suche. Keine Produkt-/Grundform-/Projekt-Dreiteilung und keine allgemeinen Zweckkategorien mehr.
4. **Kartendaten:** Name, Zweck, Bauart, echte Flächenanzahl, echte Modulbezeichnungen und **Offenmaß** statt eines scheinpräzisen fertigen Produktmaßes.
5. **Darstellung:** gleicher zurückhaltender SVG-Stil für Hero, Karten, Projektverwaltung und Assistent. Geöffnete Ansichten verwenden echte Panelkonturen, echte gemeinsame Faltkanten und dieselben Modulprimitive wie der Canvas. Die bisher fehlenden Panelgrenzen sind explizit sichtbar. Keine Foto-/KI-Mockups mit nicht konfigurierten Details.
6. **Ehrliche geschlossene Ansicht:** als „Prinzipansicht“ bezeichnet. Rollwicklung bzw. die Zahl gefalteter Lagen wird schematisch erklärt. Keine behauptete physikalische Falt-/Materialsimulation. Die technische offene Ansicht ist die maßgebliche Vorschau.
7. **Übergabe:** Karten verwenden `selectProjectTemplate` → `loadTemplate` → `buildTemplate` → unveränderte Konstruktion/Persistenz. Die Verwerfen-Rückfrage bleibt wirksam, ebenso Tastatur- und Touch-Auswahl sowie Rückkehr ohne Verlust des aktuellen Projekts.
8. **Konsistenz:** Projekt-Tab und Assistent verwenden dasselbe `TEMPLATES`-Register. Nur zwei Bauarten für neue Formwahlen; alte importierte Formen bleiben bearbeitbar.
9. **Responsive:** geprüft bei 390, 430, 768, 1024 und 1440 px für Raster, Text, SVG-Begrenzung und Touch-Ziele; vollständige Vorlagenreise zusätzlich für jedes Projekt bei 390/768/1440 px. Bestehende Editor-Matrix enthält auch 375 und 1920 px.

## 6. Technische Änderungen und bewusst Unverändertes

### Produktdaten und UI

- `app/src/core/project.ts`: bisheriges Register als `LEGACY_TEMPLATES` erhalten; fünf echte Panel-Projekte und gemeinsamer Builder ergänzt; ID-Auflösung für beide Register.
- `app/src/core/forms.ts`: nur Auswahlmetadaten/-liste `DESIGN_FORMS` / `editableForms` ergänzt. **Keine Änderung an Formgeometrie oder Panel-Layout.**
- `app/src/ui/templateCatalog.ts`: Karten ausschließlich aus dem neuen Register; Offenmaß aus `designView`, Merkmale aus tatsächlichen Konstruktionsmodulen.
- `LandingPage.tsx`: Produktkommunikation, neuer Einstieg, kleine Kollektion, Bauartfilter und direkte Projektauswahl.
- `TemplateIllustration.tsx`: tatsächliche Rechteckkonturen/Faltkanten; schematische Wickel-/Lagenansicht; Platz für Beschriftung ohne Überlagerung.
- `ProjectView.tsx`, `Properties.tsx`, `StartScreen.tsx`: dieselben Vorlagen und produktkonforme Formwahl, historische aktive Form weiter editierbar.
- `Canvas.tsx`: kleine Bildschirmränder und kurze Flächenlabels, damit Atelier auch auf dem Telefon vollständig sichtbar bleibt; keine Maß-/Geometrieänderung.
- `App.tsx`, `i18n/de.ts`, `index.html`, `ui/styles.css`: Marke, Texte, Metadaten und responsive Präsentation.

### Tests

- `curated-templates.test.ts`: neue Abnahme auf Daten-, Render- und Store-Ebene je Vorlage.
- `landing-page.test.ts`, `product-consistency.test.ts`, `ui-forms-closures.test.ts`: bewusst geänderte öffentliche Angebotsverträge (fünf statt 48/23/24 Einträge).
- Die bisherigen Konstruktions-, Bewertungs-, Invarianten-, Material-, Projekt-/Persistenz- und Property-Tests lesen weiterhin **dieselben historischen Fixtures**, jetzt ausdrücklich `LEGACY_TEMPLATES as TEMPLATES`. Ihre mathematischen und fachlichen Erwartungen wurden nicht gelockert.
- `tests/landing.spec.ts`: neue öffentliche Vorlagenreise, Filter/Suche, Tastatur/Maus/Touch, Verlustschutz, Responsive und Assistent.
- `tests/support/projectFixture.ts`: historische Projekte werden über echten gespeicherten Projektbestand in den Browser geladen. So bleiben alte Editorregressionen unverändert inhaltlich prüfbar, ohne entfernte Vorlagen wieder öffentlich anzubieten. Kein Test-Store in Produktionscode. Der echte Reload vermeidet Vite-HMR-Doppelinstanzen beim direkten Store-Import.
- Betroffene bestehende Playwright-Setups verwenden diesen Helfer. Alte Reisevorlagen werden ausdrücklich als weiter ladbare Altprojekte geprüft. Tests für öffentliche Auswahl prüfen stattdessen die neue Kollektion. Kein Test wurde deaktiviert, übersprungen oder mit schwächeren Geometrieerwartungen versehen.

Unverändert: `core/panels.ts`, `construction.ts`, Moduldefinitionen/-grenzen, Platzierungslogik, Export-/PDF-/Nesting-Engine, Store-Aktionen, Storage-Schlüssel und Projektschema. Es gab kein Hindernis, das einen Engine-Umbau erforderlich gemacht hätte.

## 7. Abnahme und Nachweise

Die abschließenden Laufzahlen und CI-Links stehen im begleitenden [QA-Protokoll](../quality/sew-etui-qa.md).

Jede neue Vorlage wird geprüft auf:

- sichtbare Karte mit korrektem Namen, Zweck, Offenmaß, Modulmerkmalen;
- SVG mit exakt N Rechtecken und N−1 Faltlinien;
- echte Auswahl, valide Schema-/Feldwerte, alle Konstruktionsinvarianten;
- 0 Fehler **und** 0 Warnungen;
- Flächenpositionen und plausible Abmessungen;
- Bearbeitung von Flächen- und Modulmaßen, Undo/Redo;
- Speichern und Laden einschließlich striktem JSON-Roundtrip;
- tatsächliche Browser-Neuladung und erneutes Öffnen aus der Projektbibliothek;
- Desktop-/Tablet-/Telefon-Reise ohne horizontalen Überlauf.

Visuelle Nachweise unter `app/docs-shots/19-sew-*-intro.png` und `20-sew-*-collection.png`. Die ursprünglichen Landing-Screenshots `17-landing-catalog-desktop.png` / `18-landing-catalog-phone.png` bleiben als Vorher-Nachweis bestehen.

## 8. Grenzen und offene Punkte

- Die Maßhaltigkeit der **2D-Konstruktion** ist geprüft. Es wurde kein reales Stoffmuster genäht. Physische Faltfolge, belastete Materialdicke, Inhalt und tatsächliche Verschluss-Passform sind kein durch diese Änderung erbrachter Fertigungsversuch.
- Geschlossene Ansichten sind ausdrücklich schematisch. Die bestehende Engine schätzt Roll-Durchmesser und Faltkapazität; sie simuliert keine textile Physik. Karten nennen deshalb belastbare Offenmaße.
- Keine Materialauswahl, wasserdichte Beschichtung, Lebensmittel-/Hygienezertifizierung, neue Reißverschluss-Körperform oder zusätzliche Konstruktionsteile werden durch die neue Kommunikation versprochen.
- Der bestehende direkte Sandbox-Fallback bleibt für Kompatibilität das bisherige gültige Schmuck-Buchprojekt. Der reguläre Einstieg ist die kuratierte Landingpage; kein öffentliches Angebot der 23 Altvorlagen. Ein Wechsel dieses Start-Fallbacks wäre eine separate Änderung des bestehenden Initialisierungs-/Recovery-Vertrags.
- Historische technische Dokumente zu breiteren Produktformen dokumentieren den früheren Stand; dieses Dokument ist die aktuelle Produktentscheidung, kein Anlass zur Löschung funktionierender Altformat-Unterstützung.
- `npm ci` meldet bereits im Ausgangs-Lockfile zwei Sicherheitsbefunde (cross-spawn: kritisch; minimatch: niedrig). Kein Dependency-Update in diesem Produktauftrag. Separat behandeln; Details im QA-Protokoll.

## Abschlussprüfung: alle 27 Module und Einstiegspfade

Die folgende Einzelprüfung bewertet eine **Ergänzung der fünf bestehenden, bereits
belegten Entwürfe**, nicht die generelle Verwendbarkeit im Editor. Ergänzende
isolierte Konstruktionsproben benutzen Roll Lang, Falt Trio und Falt Atelier,
ein Modul je Projekt, 10 mm Rand und bei M09 vier statt sechs Ringe. Sie prüfen
harte Invarianten, Flächenzuordnung, Zuschnitt, Materialherkunft und Anleitung;
sie beweisen weder das freie Zusammenpassen mehrerer Module noch textile Praxis.
Außenmodule werden an Kantenankern statt einem Innenpanel platziert.

| Modul | Einzelfallentscheidung |
| --- | --- |
| M01 Stofftasche | Geeignet und in Duo/Atelier bereits vertreten. |
| M02 Geteiltes Fach | Geeignet; unterteilte Aufnahme wird durch M12 demonstriert. |
| M03 Reißverschlussfach | Geeignet und in Duo/Trio/Atelier vertreten. |
| M04 Elastikschlaufen | Geeignet und in beiden Rollen und zwei Faltetuis vertreten. |
| M05 Einzelschlaufe | Geeignet, aber zusätzlicher einfacher Halter ist neben M04 kein überzeugender neuer Anwendungsfall. |
| M06 Nadelkanal | Für lange Nadeln geeignet (Standard 18 × 214 mm); der individuelle Kanal ist ein echter Spezialfall. In den bestehenden langen Rollen liegen die Stifthalter und die Schlaufenreihe bereits über die nutzbare Fläche verteilt. Ein sinnvoller Kanal erfordert neue Belegung statt einer kleinen Ergänzung; die vorhandenen Halter demonstrieren die Werkzeugaufnahme. |
| M07 Befestigungslasche | Geeignet an passendem Außenanker und in allen Faltetuis vertreten. |
| M08 Knopfverschluss | An Faltetuis mit passendem Anker möglich; Roll-Lang-Probe meldet V-G-35. Verschlussfunktion bereits durch M07/M19 abgedeckt. |
| M09 Ringhalter | Spezialanwendung mit eigenem Nutzen; sechs Standardringe benötigen 163 mm und passen nicht in Trio/Atelier mit 160/150 mm nutzbarer Feldbreite. Vier passen isoliert. Keine der fünf Vorlagen ist ein Schmuck-Etui; Umwidmung oder Verdrängen der bestehenden Nutzung wäre keine kleine Ergänzung. |
| M10 Ohrringhalter | Geometrisch isoliert möglich, jedoch Schmuck-Spezialfall ohne passenden Zweck der fünf Entwürfe. |
| M11 Kettenhalter | Geometrisch isoliert möglich, jedoch Schmuck-Spezialfall ohne passenden Zweck. |
| M12 Pinselhalter | Geeignet und bereits in beiden Rollen, Trio und Atelier vertreten. |
| M13 Abdeckklappe | Isoliert möglich; muss über vorhandenen Inhalten konstruktiv abgestimmt werden. Keine freie Zusatzfläche bzw. kein nachgewiesener Bedarf in den fertigen Entwürfen. |
| M14 Zubehörfach | Geeignet; Kleinteilaufbewahrung ist durch M01/M03 demonstriert. |
| M15 Maßbandhalter | Isoliert möglich, jedoch spezieller Nähbedarf ohne ausgewiesenes Maßband im Entwurf; kein freies sinnvolles Feld. |
| M16 Scherenhalter | Isoliert möglich, aber 180 mm hoch und nicht zusätzlich auf bereits belegten Flächen nachgewiesen; spezifische Bestückung wäre eine Umgestaltung. |
| M17 Sicht-RV-Fach | Geeignet; Zugriffsprinzip bereits durch M03 vertreten, Sichtfenster allein begründet keine zusätzliche Belegung. |
| M18 Stufenfach | Geeignet für Rundstricknadeln/Kabel, aber kein entsprechender Zweck in der Kollektion; geteilte Fächer bereits durch M12 demonstriert. |
| M19 Bindeband | Geeignet und in beiden Rollen vertreten. |
| M20 Tragegriff | In Faltproben möglich, Roll-Lang-Anker wird mit V-G-35 abgelehnt; Griffbedarf bei diesen Etuis nicht belegt. |
| M21 Herausnehmbarer Einsatz | Isoliert berechenbar, benötigt aber reale Befestigung und freie Bewegungsräume; würde die einfache Etui-Belegung konzeptionell verändern. |
| M22 Druckknopf-Lasche | Faltanker möglich, Roll-Lang-Probe V-G-35; alternative Verschlussart, M07 erfüllt bereits die Aufgabe. |
| M23 Magnetverschluss | Faltanker möglich, Roll-Lang-Probe V-G-35; kein nachgewiesener Zusatznutzen gegenüber M07. |
| M24 Steckverschluss | Faltanker möglich, Roll-Lang-Probe V-G-35; keine begründete zusätzliche Hardware. |
| M25 Schnallenriemen | Faltanker möglich, Roll-Lang-Probe V-G-35; keine begründete zusätzliche Hardware. |
| M26 RV-Endlasche | In den drei getesteten Etui-Konfigurationen V-G-35: kein geeigneter Reißverschluss-Endanker für dieses Zubehör. |
| M27 Außentasche | Isoliert konstruktiv möglich; die bestehende Taschenfunktion ist vertreten, zusätzlicher Außenbereich benötigt eine bewusst neue Platzierung und Zweck. |

**Entscheidung:** keine Modulergänzung. M06 und M09 haben echte Spezialnutzen,
aber nicht ohne Verdrängung oder Änderung des Zwecks bzw. der Belegung einer
bestehenden Vorlage. Die getestete isolierte Eignung ist ausdrücklich keine
Zusicherung für die vollständigen, schon bestückten Vorlagen.

**Einstieg:** Landing und Projektverwaltung laden explizit gewählte aktuelle
Vorlagen; deren bewusst leere Karte bleibt ein leeres Faltetui. Der Assistent
wählt jetzt Roll-Etui Kompakt und Vorlagenstart vor. Ohne Storage, bei fehlendem
oder ungültigem Current und beim Zurücksetzen ohne gespeicherten Current wurde
fälschlich der historische Schmuck-Organizer erzeugt; alle drei Pfade verwenden
nun denselben aktuellen Standard. Gültiger Current bzw. wiederherstellbarer Draft
behält Vorrang. Bewusst geöffnete historische Projekte und deren IDs, Inhalte,
Speicherformat und Import bleiben unverändert.
