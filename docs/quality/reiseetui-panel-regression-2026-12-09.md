# Reiseetui-Panelregression nach #147 – Freigabe blockiert

Der CI-Korrektur-PR behebt die Bundle- und veralteten Zählungsfehler, ist aber
**keine Freigabe für maßhaltige Reiseetuis**. Die folgende Regression wurde bei
zusätzlichen Tests entdeckt und ist noch nicht behoben.

## Reproduzierbarer Datei-Roundtrip-Fehler

1. `buildTemplate('reise-schmuck-rolle')` erzeugt ein Roll-Etui mit einer
   260 mm breiten Fläche.
2. `addLinearPanelToBase(project.base, 'left')` erzeugt zwei 260 mm breite
   Flächen und setzt `base.widthMm` auf deren Summe, 520 mm.
3. `fromFile(JSON.parse(JSON.stringify(toFile(project))))` lehnt das bearbeitete
   Projekt ab: `Basis-Maß widthMm (520 mm) liegt außerhalb [80, 300] mm.`
   Dasselbe betrifft den strikten Importpfad und das Laden über die Validierung.

`panels.ts` schreibt also eine Gesamtbreite in ein Feld, das `project.ts` anhand
formabhängiger Grenzen als Einzelmaß validiert. Auch das globale Schema begrenzt
`base.widthMm` auf 600 mm, obwohl bis zu fünf Panels mit je 450 mm vorgesehen
sind. Es reicht nicht, die Prüfung zu lockern: Konstruktion und Ausgabe müssen
zuerst dieselbe Bedeutung des Maßes verwenden.

## Widersprüchliche Zuschnittgeometrie

`construct` berechnet `panelLayout` aus `base.panels`, führt aber die eigentliche
Konstruktion über `normalizeBase` und `designView` der älteren Grundformen;
`normalizeBase` übernimmt weder `panels` noch `constructionMode`. Beim oben
bearbeiteten Roll-Etui beträgt die Summe der Panels 520 mm, das Nettomaß des
Außen-Schnittteils aber 1040 mm (`ROLL_UP.design`: `bookW = 2 * widthMm`).
Beim Strick-Falt-Etui mit drei 200-mm-Panels beträgt die Panelsumme 600 mm,
das Außen-Schnittteil hingegen 1240 mm (Buchform inklusive Bund). Ein reiner
Falzkanten-Zähltest bemerkt diesen Widerspruch nicht. Die Zahlen beschreiben den
aktuellen Implementierungszustand, keine fachlich bestätigten Schnittmaße.

## Erforderliche Nacharbeit

Vor Produktionsfreigabe muss der Datenvertrag für Einzel- und Gesamtmaße sowie
für Roll-/Faltkonstruktion fachlich festgelegt und über Editor, Validierung,
Geometrie, Zuschnittteile, Falzkanten, Export/Import und Migration konsistent
umgesetzt werden. Notwendig sind prüfende Regressionstests für exakte Netto-
und Schnittmaße, Modulpositionen, beidseitiges Anfügen/Entfernen, Grenzen,
Datenerhalt und echte Datei-Roundtrips, auch bei Mobilansichten. Eine isolierte
Änderung der Validierungsgrenzen würde das Risiko falscher Schnittmuster
verdecken. Bis dahin: **nicht als produktionsreif freigeben**.

## Festgelegte Produktentscheidungen und erster Sicherungsschritt

- Buch-Cover: kein eigener Buchrücken-Ausschnitt; die Nutzer wählen die Breite
  des Grundrechtecks so, dass es um das gesamte Buch passt.
- Bei mehreren Panels dürfen Module ohne Panelzuordnung nicht automatisch
  verteilt werden; vor dem Export muss der Nutzer die Zuordnung bestätigen.
- Als erster, unabhängiger Sicherungsschritt verweigert der Store das Entfernen
  eines Panels, dem Module explizit zugeordnet sind, statt diese Module still
  zu löschen. Unbekannte oder letzte Panels werden nicht verändert. Der Import
  weist doppelte Panel-IDs und Verweise auf unbekannte Panels zurück.

Diese Sicherungen implementieren **noch nicht** die erforderliche manuelle
Zuordnung, den Export-Gate, die Buch-Cover-Änderung oder die maßhaltige
Panelpipeline. Insbesondere kann ein Projekt ohne bestätigte Zuordnung derzeit
weiterhin eine falsche Konstruktion ausgeben. Der PR bleibt deshalb Entwurf.
