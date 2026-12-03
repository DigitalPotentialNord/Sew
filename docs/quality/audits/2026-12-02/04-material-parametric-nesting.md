# Audit 06.4 — Material, Parametrik und Nesting

**Basis:** `d9c1fb549b5ebed6e7c430b0c1350cf6b9750444` · **Datum:** 2026-12-02
**Umfang:** Materialformeln, Certainty/Provenienz, Kaufmengen, Parametrik-/Kapazitätsmodelle, Stoffbreiten und Nestingverträge.
**Grenze:** Keine physische Stoffzuschnitt-, Dehnungs- oder Nähprobe.

## 1. Kurzfazit

Die Nesting-Engine ist für valide Eingaben wesentlich belastbarer als die umgebenden Verträge. Die kritischen Fehler liegen vor und nach dem Platzieren:

- nicht platzierbare Teile blockieren weder Kaufmenge noch Export;
- Regeln, Anzeige und Parametrik verwenden teilweise verschiedene Modelle;
- Formeln, Texte und Certainty widersprechen sich;
- Aggregation und UI verlieren Herkunft und Kaufentscheidungsinformationen.

**Freigabe: NO-GO** für eine verbindliche Einkaufs-/Zuschnittliste.

## 2. Überbreite Teile und Exportgate — M-02/M-05 / #63 / #53

### 2.1 Entmaskierte Reproduktion

Buch mit zulässigem `spineWidthMm=90`, Stoffbreite 100 mm:

| Größe | Ergebnis |
|---|---:|
| Breite Außenpanel | **710 mm** |
| Breite Futterpanel | **710 mm** |
| Stoffbreite | **100 mm** |
| V-G-12-Fixempfehlung | 750 mm |
| `errorCount` | **0** |
| `canExport.ok` | **true** |

Beide Panels sind nicht auf der gewählten Bahn herstellbar. V-G-12 bleibt dennoch eine Warnung und `fabricPlan.valid` geht nicht in das Exportgate ein.

Die zuvor verwendete 160-mm-Rückenfixture ist für diese Aussage ungeeignet, weil V-G-32 den Export unabhängig blockiert. Die 90-mm-Fixture beweist den eigentlichen Gate-Fehler.

### 2.2 Kaufmenge

Der aktuelle Materialpfad übernimmt `plan.meters`, auch wenn `plan.valid=false`. Im dokumentierten 300×250-mm-Buchbeispiel mit 400-mm-Bahn:

- Panel 620 mm > Bahn 400 mm;
- `fabricPlan.valid=false`;
- angezeigte Meterware 0,33 m;
- Flächenuntergrenze aus 0,1674 m² / 0,4 m = **0,4185 m** vor Reserve;
- V-G-12 nur `warn` und dismissibel.

Die Zahl kann somit nicht nur fachlich bedeutungslos, sondern zusätzlich kleiner als die einfache Flächen-/Breitenuntergrenze sein.

### 2.3 Testfehler P-06

Der Bestandstest vergleicht `material.amount` in m² gegen eine Meter-Untergrenze und toleriert 5 %, statt `material.meters` zu prüfen. Deshalb kann die Suite trotz des Gegenfalls grün sein. Eine Korrektur muss Einheit, Planvalidität und Reserve getrennt prüfen.

### 2.4 Erwarteter Vertrag

1. Teil breiter als volle Bahn: blockierender, nicht dismissibler Fehler.
2. Teil nur breiter als Nutzbreite: mindestens eindeutiger Planfehler/Hinweis und geeigneter Stoffbreitenfix.
3. `plan.valid=false`: keine unverdächtigte Kaufmenge und kein Export.
4. Material-, Zuschnitt- und SVG-Ansicht zeigen denselben Überstand.

## 3. Parametrik und Kapazität — M-08/M-62 / #89

### 3.1 M04-Gegenfall

Für `loops=8`:

| Größe | Wert |
|---|---:|
| `requiredWidthMm` | **134 mm** |
| `usableWidthMm` | **130 mm** |
| `capacity.fits` | **true** |
| Regel | `V-M04-01` / error |
| Export | blockiert |

Die Kapazitätsanzeige und die blockierende Regel beantworten dieselbe Frage gegensätzlich. `fits` prüft nicht die zentrale Bedingung `requiredWidth <= usableWidth`.

### 3.2 Divergente Ableitungen

M07/M08 zeigen zusätzlich, dass `parametric.ts` und `def.width/height` beziehungsweise der tatsächliche Footprint bei partiellen Parametern und Rotation auseinanderlaufen können. Dieselbe fachliche Geometrie ist mehrfach implementiert.

### 3.3 M21-Rotation — M-64 / #90

M21 verwendet ungedrehte Breitenparameter und Panelbreite statt effektivem Footprint und freiem Kanal. Bei 90° kann ein vollständig passendes Rechteck blockiert und der Fix an der falschen Achse angesetzt werden. Umgekehrt kann ein knapp über dem freien Kanal liegender Wert unter der Panelgrenze bleiben.

### 3.4 M02-Steg — M-65 / #92

- `steg=0` und `steg=20` erzeugen identische Zuschnitte.
- Die Validierung berücksichtigt den Steg dagegen.
- `sections=1` erzeugt `fach-teilung` mit `count=0`, während das Modell weiterhin Teilung und Operationen behauptet.

Dies ist sowohl ein Parametrik- als auch ein Materialfehler: Platz-/Regelannahme und tatsächlich einzukaufende Teile stimmen nicht überein.

## 4. Materialformeln und Certainty

### 4.1 Elastik — M-15 / #55

Bei M04, `loops=6`, NZ 10:

- angezeigte Menge: **196 mm**;
- Text: `6 Schlaufen × 26 mm + 20 mm Reserve`;
- Text ergibt: **176 mm**;
- tatsächliche Formel enthält zusätzlich `2×NZ = 20 mm`.

Die Menge ist aus dem Code erklärbar; der sichtbare Rechenweg ist unvollständig.

### 4.2 Gurtband — M-16 / #54

Die Menge verwendet `anzahl × (umfang + 2×NZ)`. Der Basis-Text liest sich dagegen als `anzahl × umfang + 2×NZ`. Klammerung und Text müssen dieselbe Formel beschreiben.

M05 verwendet zusätzlich `certainty='exact'`, obwohl die Länge keine eigenständige Überlappungs-/Vernähzulage enthält. Ob die aktuelle Länge physisch ausreicht, ist eine Nähdomänenfrage (M-52); die widersprüchliche Bezeichnung und Formel ist unabhängig davon offen.

### 4.3 Klett und Zubehörzug

- M07: mehrere Klettstücke (Haken+Flausch) werden mit einer als exact bezeichneten Modellannahme berechnet; Text und Stückzahl erklären die Aggregation nicht vollständig.
- M14: `estimated` wird zusammen mit dem Text **„Exakt aus der Konstruktion“** angezeigt.

Certainty muss sich auf die tatsächliche Formel und ihre Annahmen beziehen, nicht nur darauf, ob ein numerischer Wert deterministisch berechnet wurde.

## 5. Aggregation, Provenienz und sichtbare Kaufdaten

### 5.1 Merge-Verluste — #58

| Kombination | Beobachtung |
|---|---|
| M03 + M17, gleiches RV-Band | Menge summiert, aber nur eine Quelle/Basis des ersten Eintrags |
| M07 + M21 Klett | 6 Stück, Basis beschreibt weiterhin nur M07 `anzahl=2`; Quellen leer |
| M05 + M24 Gurtband | Positiver Vergleich: Stücklistenquellen bleiben erhalten |

Die Summe allein reicht nicht: Jede Herkunft und jede unterschiedliche Certainty muss in der zusammengeführten Erklärung erhalten bleiben.

### 5.2 UI/Kopie — M-09/M-24/M-25/M-26 / #96

Das Modell besitzt Felder für Basiswerte, Certainty, Quellen und Kaufhinweise. Die Materialansicht beziehungsweise kopierte Einkaufsliste gibt sie nicht durchgängig aus:

- kein verlässliches „ca.“/estimated in der Kopie;
- keine durchgängig nachrechenbare Formel;
- fehlende Garn-/Extra-Provenienz;
- unspezifische RV-Kaufhinweise;
- fehlende Rest-/Belegverwertung;
- dokumentierte Gesamtflächen-/Verschnittbilanz fehlt (#102).

**Abnahme:** Derselbe Materialdatensatz muss in UI, Kopie und Export semantisch erhalten bleiben. Tests dürfen `basisKey` nicht als Ersatz für echte Herkunft akzeptieren.

## 6. Flächenbilanz und Rundung — M-50/M-54/M-55 / #102

Drei Verträge sind zu trennen:

1. **Fläche:** Materialberechnung und Plan-Konturfläche verwenden unterschiedliche Definitionen. Bounding Box, echte Kontur, Nahtzugabe und Kopien müssen eindeutig benannt sein.
2. **Übersicht:** Die dokumentierte Gesamtflächen-/Verschnittzusammenfassung ist im Materialtab nicht sichtbar, obwohl Textschlüssel existieren.
3. **Rundung:** `rawMeters` wird auf Zentimeter gerundet und die Reserve als Differenz bereits gerundeter Werte bestimmt. Das entspricht nicht der dokumentierten Berechnungsreihenfolge.

Die Abnahme benötigt Property-Tests je Materialart und eine sichtbare Bilanz, nicht nur einen Vergleich von zwei unterschiedlich definierten Aggregaten.

## 7. Nesting: positive Evidenz und Restfragen

### 7.1 Positive Evidenz aus dem zeitgleichen Audit 04

Am identischen Basiscommit wurden 5.800 unabhängig verifizierte Läufe mit Rechtecken, abgerundeten Rechtecken, konkaven/konvexen Polygonen und Kreisen ausgewertet: keine Überlappungen, Abstands-/Rotations-/Breitenverletzungen und deterministische Ergebnisse für die gültigen Eingaben.

Diese Evidenz wird nicht durch die aktuellen Befunde widerrufen. Sie gilt **nicht** für:

- semantisch falsche Stückzahlen oder Geometrien aus der Konstruktion;
- ungültige Pläne oberhalb der Bahnbreite;
- physische Stoffeigenschaften;
- abweichende UI-/PDF-Darstellung;
- nicht getestete reale Druckmaßhaltigkeit.

Frühere vermeintliche Nestingverstöße waren teilweise Orakel-Artefakte bei Berührung, Sehnenfehlern oder zu grober Kreisapproximation. Solche alten Rohbefunde werden nicht als aktuelle Fehler gezählt.

### 7.2 Monotonie — M-51 / #103

Beim Turnierverfahren kann ein zusätzliches Teil einen anderen, kürzeren Gesamtplan gewinnen lassen und damit `usedHeight/meters` verringern. Das ist nicht automatisch eine Platzierungsverletzung. Offen ist der Vertrag: Entweder Monotonie wird verbindlich gefordert und getestet, oder die UI/Doku beschreibt die Neuberechnung ehrlich als heuristisch und trennt algorithmische Effekte von echter Materialersparnis.

### 7.3 Einlagebreite — M-53 / #110

V-G-20 verwendet 900 mm, während der Einlageplan bei 1000-mm-Bahn und Rändern 882 mm Nutzbreite besitzt. Die Modelllücke ist bestätigt. Ein aktuelles Modul im Intervall 883–900 mm wurde nicht gefunden; deshalb **SUSPECTED/latent**, kein behaupteter gegenwärtiger Exportfehler.

### 7.4 Float-Rundung und Fadenlauf

Die separat offenen Punkte bleiben bestehen:

- #56: Float-Konturpunkte werden im API-Nestingpfad gerundet; Kollision und `worldPolygon` beziehen sich nicht auf die exakte Eingabekontur.
- #57: Modulrotation tauscht Maße/Falzkante, aber nicht den Fadenlauf.

Diese Punkte wurden nicht zu neuen Duplikaten zusammengefasst, weil sie andere Konsumenten und Abnahmetests besitzen.

## 8. Domänenabhängige Restfälle

- **M-52:** Fehlende M05-Überlappung ist modellseitig belegt; physische Mindestlänge und ausreichender Vernähbereich benötigen eine Nähvorgabe oder Prototyp.
- **M-69:** Griff-Sättigung bei 90 mm ist sichtbar, aber die zulässige Geometrie eines gefalteten Bandes muss fachlich entschieden werden.
- **M-70:** M18 erzeugt getrennte Stufenstücke, während der Kommentar eine gemeinsame Bodennaht behauptet. Sollmodell und Arbeitsreihenfolge müssen von der Nähdomäne festgelegt werden.
- **M-71:** NZ kann über Folgefindings den Score ändern. Die alte 89/B→88/C-Fixture ist nicht universell; kein genereller physikalischer Fehler wird daraus abgeleitet.
- **M-72 / #111:** Typkonstanten statt parameterabhängiger Griffhöhe sind belegt; die notwendige ergonomische Freihöhe bleibt fachlich zu bestimmen.

Diese Punkte werden nicht geschlossen, aber auch nicht mit denselben starken Aussagen wie reproduzierte Export-/Geometriefehler versehen.

## 9. Erforderliche Tests vor Freigabe

1. Überbreite Panels: volle Bahn/Nutzbreite, Kaufmenge, Fehler und Export gemeinsam prüfen.
2. P-06 mit korrekten Einheiten und `material.meters`.
3. M04 `loops=1…20`: `fits`, Regel und nutzbare Breite konsistent.
4. M07/M08/M21 rotations- und parameterdivergenzfrei.
5. Formeltext gegen numerische Menge für Elastik, Gurtband, Klett und Zubehörzug.
6. Aggregation ohne Verlust von Quellen/Certainty/Basis.
7. UI/Kopie/PDF gegen dieselben Materialfelder.
8. Flächenbilanz und Rundungsreihenfolge über alle Materialpläne.
9. Nesting-Monotonie entweder erzwingen oder Vertrag ausdrücklich korrigieren.
10. Latente Regeln wie V-G-20 mit direkten, auch außerhalb der UI erzeugten Fixtures testen.
