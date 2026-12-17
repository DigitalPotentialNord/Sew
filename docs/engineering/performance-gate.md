# Drag-Performance: Messung und Folgearbeit

Stand 17.12.2026 · [Issue #158](https://github.com/DigitalPotentialNord/Sew/issues/158)

Der bestehende Test in `app/src/_tests/construction.test.ts` wärmt die Funktion
auf, misst **einen** `evaluateMoveFree`-Aufruf mit `performance.now()` und fordert
weniger als 40 ms für 24 freie Module. Die Wanduhr umfasst Scheduler-Pausen, GC,
JIT- und CPU-Konkurrenz. Ein einmaliger Wert von 57,5 ms bei parallelem Build
beweist deshalb weder eine Code-Regression noch deren Abwesenheit. Isoliert und
in CI bestand der Test. Es gibt keinen validierten Korrekturfaktor, mit dem man
diesen Einzelwert zuverlässig in Nutz- und Wartezeit zerlegen könnte. Das Gate
und seine 40-ms-Schwelle bleiben unverändert.

## Strategie für ein separates Benchmark-Gate

Die Einrichtung repräsentativer Hardware und die Kalibrierung des Vergleichs
sind eigenständige Infrastrukturarbeit, nicht durch ein einzelnes Ergebnis auf
Shared Runnern ersetzbar. Vor einer Änderung des bestehenden Gates:

1. Einen dedizierten, dokumentierten Runner und einen repräsentativen Browser
   bestimmen; CPU, Betriebssystem, Strom-/Thermalzustand, Node/Browser-Versionen,
   Last und Testdaten protokollieren. Vergleich von Basis- und Kandidatencommit
   auf **demselben** Runner, möglichst abwechselnd und ohne konkurrierende Jobs.
2. Nach dokumentierter Aufwärmung mehrere unabhängige Prozesse und Messreihen
   erfassen; Einzelwerte, Verteilung und hohe Perzentile veröffentlichen. Wanduhr
   bleibt maßgeblich für die Interaktion. Prozess-CPU-Zeit und GC-/Systemlast
   dienen zusätzlich der Diagnose, nicht als Ersatz für das Latenzbudget.
3. Auf ausreichend vielen unbelasteten und gezielt belasteten Läufen die
   natürliche Streuung und Fehlalarmrate bestimmen; reproduzierbare künstliche
   Verlangsamungen müssen zuverlässig erkannt werden. Das Test-Harness selbst
   benötigt Tests für Datenerhebung, Grenzfall, Fehler-Exit und Berichterstattung.
4. Erst danach Schwellen, Stichprobengröße, Baseline-Verwaltung und Verhalten bei
   gestörter Messumgebung fachlich festlegen. Ein ungültiger Messlauf darf nicht
   als bestanden gelten. Ein neuer Benchmark darf die bestehende 40-ms-Prüfung
   nicht stillschweigend ersetzen oder lockern.

Da hier keine dedizierte, repräsentative Hardware verfügbar ist, ist diese
Strategie noch nicht kalibriert oder implementiert. Issue #158 bleibt offen.
