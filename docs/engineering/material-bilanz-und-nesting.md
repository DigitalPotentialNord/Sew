# Materialbilanz, Herkunft und Zuschnittplanung

## Herkunft und Aggregation

Eine Materialzeile kann mehrere Module zusammenfassen, wenn Materialart und
Spezifikation übereinstimmen. `sources` nennt jede verursachende Instanz; bei
Material, das kein eigenes Schnittteil besitzt (insbesondere Klett), dient die
Modul-ID als Herkunft. Jede zusammengeführte Zeile enthält zusätzlich `parts`:
pro Einzelposten bleiben Menge, Einheit, Genauigkeit, Berechnungsbasis und
Quellen erhalten. Die aggregierte `basisValues`-Angabe ist die Summe über alle
Einzelposten; sie ersetzt deren Detail nicht. Kaufmengen für Klett bleiben als
Stückzahl ausgewiesen, während eine geschätzte Gesamtlänge ergänzend angegeben
werden kann.

Bei längenbasierten Zusatzmaterialien wird ein Schnittteil nur dann als Quelle
verwendet, wenn es die entsprechende Berechnung tatsächlich abbildet. Das
verhindert leere Herkunftsangaben bei rechnerischen Zusatzpositionen.

## Flächenbilanz und Kaufmenge

Für Flächenmaterial werden Konturfläche und Bounding-Box-Fläche getrennt
aufbewahrt. Konturfläche beschreibt das Materialteil; Bounding-Box-Fläche ist
ein Vergleichswert. Die Nestingplanung verwendet unveränderte Konturen und
Maße, respektiert Fadenlauf sowie den physischen Teilabstand und ermittelt die
belegte Stoffhöhe. Der Reservenzuschlag wird einmal auf diese Höhe angewendet;
die Kaufmenge wird anschließend auf volle Zentimeter aufgerundet. Die
Nestinghöhe ist eine deterministische Schätzung der eingesetzten
Platzierungsheuristik und kein globales Optimum.

Eine globale Monotoniegarantie (zusätzliche Teile können niemals weniger
Kaufmeter ergeben) wird ausdrücklich nicht behauptet: Heuristiken können durch
Sortierung, Rotation, Fadenlauf und Platzierungsentscheidungen nicht-monotone
Zwischenresultate erzeugen. Verlässlich sind dagegen die Prüfungen jeder
zurückgegebenen Platzierung auf gültige Grenzen, zulässige Rotation,
Konturabstand, vollständige Teilanzahl sowie die arithmetische Beziehung
`Kaufmenge = ceilCentimeter(belegte Höhe × (1 + Reserve))`. UI und Exporte
verwenden dieselbe berechnete Materialzeile und deren formatierte Menge.

## Grenzen

Die ausgewiesene Reservemenge ist ein pauschaler, im Praxiswert festgelegter
Zuschlag; sie modelliert keinen individuellen Stofffehler, Schrumpf oder
Richtungsrapport. Die heuristische Belegung kann mehr Stoff beanspruchen als
ein optimales Nesting. Vor dem Einkauf sind insbesondere Fadenlauf, Rapport,
Stoffbreite und die tatsächliche Schnittkontur am verwendeten Stoff zu prüfen.
