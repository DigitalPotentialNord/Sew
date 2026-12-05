# Persistenz-Vertrag (Phase 3)

Stand: 5. Dezember 2026 · gilt für `app/src/core/project.ts`, `app/src/state/store.ts`,
`app/src/ui/App.tsx`

Dieses Dokument ist der verbindliche Vertrag zwischen Projekt, Zustandsspeicher,
Undo/Redo, `localStorage`, Projektbibliothek, Import/Export, Schema-Migration,
Konstruktion und Oberfläche. Wer eine dieser Stellen ändert, muss hier
nachtragen, was sich am Vertrag ändert — und den zugehörigen Test.

---

## 1. Grundsätze

1. **Ein Aktivierungspfad.** Jeder Projektwechsel läuft über
   `applyFreshProject()`. Es gibt keinen zweiten Weg, der ein `Project` in den
   Store schreibt. Fremde oder gespeicherte Daten erreichen diesen Punkt nur
   über `prepareProject()` (Migration, Validierung, vollständige `construct()`,
   Invarianten); Vorlagen stammen aus `buildTemplate()` und sind über die
   Template-Hashes in `AGENTS.md` §6 abgesichert.
2. **Erst prüfen, dann schreiben.** Storage wird nie geschrieben, bevor die
   Daten im Speicher nachweislich gültig sind. Ein abgelehnter Vorgang hinterlässt
   den Speicher **bytegleich**.
3. **Ehrliche Zustände.** „Gespeichert“ heißt: exakt identisch mit einem
   Bibliothekseintrag. Ein wiederhergestellter Arbeitsstand heißt
   „Nicht gespeichert“, auch wenn er technisch in `localStorage` liegt.
4. **Keine blinde Zerstörung.** Beschädigte Daten werden quarantänisiert und
   exportierbar gehalten; Limits lehnen ab, statt still zu löschen.
5. **Keine Erfolgsmeldung ohne Erfolg.** Jeder Storage-Schreibvorgang liefert
   ein `StorageWriteResult`; erst danach entsteht ein Toast und ein
   `saved`/`dirty`-Wechsel.

---

## 2. Lebenszyklus

| Phase | Eintritt | Datenfluss | Garantie |
| --- | --- | --- | --- |
| **Erstellen** | Landingpage-Karte, Vorlagenliste, „Neu“ | `buildTemplate()` / `blankProject()` → `newProject()`/`loadTemplate()` → `applyFreshProject()` → `compute()`; Draft wird verworfen | Vorlage ist immer konstruierbar; `past`/`future` leer; `current` wird geschrieben |
| **Bearbeiten** | jede Store-Aktion | `setPar`/`addModule`/… → `HistoryEntry{project,dismissed}` → `compute(project)` → `draft` (300 ms entprellt) | Ein Schritt = ein History-Eintrag (siehe §6); der Draft ist nur Recovery, nie „gespeichert“ |
| **Validieren** | `compute()` | `construct()` → Findings, Materialplan, Hash, Export-Gate | UI liest ausschließlich `construction`, nie eigene Schattenformeln |
| **Speichern** | „Speichern“ | `saveToLibrary(project)` → bei `ok` zusätzlich `saveCurrent()` → `savedSnapshot = fingerprint`, Draft löschen | Bei `reason: 'limit'`/`'quota'` bleibt alles unverändert, Fehler-Toast, `saved` bleibt `false` |
| **Laden** | Bibliothekseintrag | `loadStored(id)` → Eintrag aus `loadLibraryDetailed()` (dort `prepareProject(mode:'tolerant')`) → `applyFreshProject` (schreibt `current`) | Nicht lesbarer Eintrag: Meldung, kein Wechsel; `dirty`-Guard fragt vorher |
| **Wiederherstellen** | App-Start | `bootstrap()`: `readCurrent()` → `readDraft()` → Fallback-Vorlage | Siehe §7/§8; niemals leerer Bildschirm |
| **Exportieren** | Topbar/Projekt-Tab | `toFile(project)` (normalisiert leeren Namen) | Export ist auch bei Fehlern erlaubt, wenn es der JSON-Export ist; PDF/SVG sind durch das Export-Gate gesperrt |
| **Löschen** | Projekt-Tab | `removeStored(id)` → `deleteFromLibrary` + ggf. `removeKey(current)` | Aktives Projekt: Wechsel auf Vorlage, `current` gelöscht, Meldung „aktives Projekt gelöscht“ |

Schlägt beim Aktivieren das Schreiben von `current` fehl, bleibt der Stand
konservativ `dirty` — ein Reload würde ihn nicht reproduzieren.

**Wichtig:** `os.current.v2` ist **Verbindungszustand** („was war zuletzt offen“),
nicht die Bibliothek. Nur `os.projects.v2` enthält gespeicherte Projekte.

---

## 3. Speicherorte

| Schlüssel | Inhalt | Geschrieben von | Gelesen von |
| --- | --- | --- | --- |
| `os.projects.v2` | Array `{id,name,updatedAt,project}` (max. 30) | `saveToLibrary`, `deleteFromLibrary` | `loadLibraryDetailed` (mit Parse-Cache) |
| `os.current.v2` | `Project` (aktivierter Stand) | `saveCurrent` (Speichern, Laden, Vorlage, Import) | `readCurrent` beim Start |
| `os.draft.v2` | `{savedAt, project}` (Auto-Recovery) | `saveDraft` (entprellt) | `readDraft` beim Start |
| `os.current.v2.quarantine` | bis zu 3 `{at, issues, raw}` | `quarantineCurrent` | Error-Boundary/Diagnose |

Alle Lesevorgänge laufen über `safeRead`/`safeParse` und werfen nicht. Alle
Schreibvorgänge laufen über `writeKey`/`removeKey` und liefern
`StorageWriteResult { ok, reason?: 'quota'|'unavailable'|'limit'|'unknown' }`.

### 3.1 Sitzungs-Komfortdaten (nicht Projektbestand)

Drei Schlüssel liegen bewusst **außerhalb** dieses Vertrags. Sie sind keine
Projektdaten, nicht Teil von Undo/Redo, nicht im JSON-Export und nicht
dirty-relevant:

| Schlüssel | Inhalt | Verhalten bei Fehlern |
| --- | --- | --- |
| `sew:steps-done:<projectId>` | `{version, done:{stepId: fingerprint}}` (#109) | Lesen/Schreiben in `try/catch`, Fehler werden ignoriert |
| `sew:mat-checked:<projectId>` | Array der abgehakten Materialzeilen | dito |
| `sew:notes:<projectId>` | Freitext-Notizen des Projekt-Tabs | dito |

Begründung: Ein Haken oder eine Notiz darf niemals ein Speichern blockieren
oder einen Fehler-Toast erzeugen — der Verlust ist ärgerlich, aber kein
Datenverlust. Preis dieser Entscheidung: Die drei Angaben wandern **nicht** mit
einem JSON-Export auf ein anderes Gerät und werden beim Löschen eines Projekts
nicht aufgeräumt (siehe §12.8).

---

## 4. Identität: gespeichert vs. geändert (#76, #118)

- `canonicalProjectJson(p)` serialisiert mit sortierten Schlüsseln;
- `projectFingerprint(p)` ist ein stabiler Hash darüber;
- `savedSnapshot` = Fingerabdruck des zuletzt gespeicherten/aktivierten Stands;
- `persistedBaseline` = Fingerabdruck dessen, was ein Reload reproduzieren würde
  (Current- oder Draft-Stand);
- `saved = savedSnapshot !== null && savedSnapshot === fingerprint(project)`;
- `dirty = fingerprint(project) !== persistedBaseline`.

Folgen:

| Situation | `saved` | `dirty` | Grund |
| --- | --- | --- | --- |
| Projekt gespeichert, neu geladen | `true` | `false` | Current == Bibliothekseintrag |
| Nur `current` vorhanden (nie gespeichert) | `false` | `false` | Ein Reload reproduziert den Stand |
| Draft ohne ladbaren Current | `false` | `true` | Ein Reload würde den Stand verlieren |
| Umbenennen | `false` | `true` | Name ist Teil des Fingerabdrucks und undo-fähig |

Der Dirty-Guard (`useUnsavedGuard`, `pendingDiscard`) benutzt **nur** `dirty`,
nicht `saved`: ein nie gespeicherter, aber persistierter Stand darf ohne
Rückfrage ersetzt werden.

---

## 5. Import (#67, #86)

`prepareProject(raw, { mode: 'strict', checkInvariants: true })` ist eine
streng gestaffelte Pipeline:

1. **Lesen** — Datei-Text → `JSON.parse` (Fehler → Toast, kein Zustandswechsel);
2. **Struktur** — Objekt, `format`, `schemaVersion` vorhanden;
3. **Schema-Version** — `1 ≤ v ≤ SCHEMA_VERSION`, sonst Abbruch (keine
   „Zukunfts“-Migration);
4. **Migration** — v1→v2→v3→v4, deterministisch, ohne Storage-Zugriff;
5. **Feldprüfung** — Typ, Enum, Ganzzahl, `min`/`max` **als Fehler**; unbekannte
   Schlüssel werden entfernt, nicht toleriert; IDs eindeutig, Zeilen/Sides
   konsistent;
6. **Konstruktion** — vollständiges `construct()`; Wurf = Ablehnung;
7. **Invarianten** — `checkConstructionInvariants()`; Verletzung = Ablehnung;
8. **Aktivieren** — erst jetzt `applyFreshProject()` (schreibt `current`, setzt Historie/Session zurück) + Toast.

**Zwei Modi, bewusst:**

| Modus | Verwendung | `min`/`max`/`step` |
| --- | --- | --- |
| `strict` | Datei-Import | Verletzung = Fehler, Import abgelehnt |
| `tolerant` | eigener Speicher (Current/Draft/Bibliothek) | Verletzung = Hinweis (`notes`), Stand wird geladen |

Grund: Die ausgelieferten Vorlagen verletzen einzelne deklarierte `step`-Werte
(z. B. `M16.laenge 176`, `M08.laschenLaenge 64`). Ein `step` ist deshalb
**kein** Ablehnungskriterium, sondern ein Hinweis. Grenzwerte bleiben Fehler.

Ein abgelehnter Import:

- schreibt **nichts** in `localStorage` (Test: bytegleicher Snapshot),
- erzeugt keinen History-Eintrag, keinen Undo-Schritt,
- lässt Projekt, Findings, Materialplan und Export-Gate unverändert,
- zeigt genau einen Fehler-Toast mit fachlichem Grund.

---

## 6. Undo/Redo

`HistoryEntry = { project, dismissed }` — der komplette fachliche Zustand.
`construction`, `findings`, `materials`, `projectHash`, Export-Gate und
Sichtbarkeit werden daraus **neu berechnet**, nie separat gespeichert.

- Limit: 60 Einträge (`slice(-60)`); älteste fallen weg.
- Neue Änderung leert `future` (Redo-Zweig verworfen).
- Undo/Redo stellt `session.dismissed` mit wieder her (#64): eine Quittung, die
  vor der Änderung gesetzt war, gilt nach dem Undo weiter; eine Quittung, die
  für einen inzwischen behobenen Fehler gesetzt war, verschwindet mit dem Redo.
- Fehler sind **nie** quittierbar (`isDismissible`), unabhängig vom Zustand.

### Transaktionen (ein Undo-Schritt)

| Aktion | `mergeKey` | Fenster |
| --- | --- | --- |
| Umbenennen | `rename:<projectId>` | 900 ms |
| Einstellungs-Regler (Stoffbreite, Nahtzugabe, Teileabstand) | `setting:<key>` | 900 ms |
| Grundmaße | `base:<key>` | 900 ms |
| Parameter-Regler | `param:<moduleId>:<key>` | 900 ms |
| Modul hinzufügen/entfernen/duplizieren/drehen, Zeilen, Fix anwenden | keiner | je Aktion ein Schritt |

Regel: gleicher `mergeKey`, innerhalb von 900 ms und **ohne** zwischenzeitlichen
anderen Schritt → derselbe Eintrag. Ein Wechsel des Reglers, eine Pause oder
ein anderer Schritt beginnt eine neue Transaktion.

Nicht undo-fähig: Auswahl, Zoom, Pan, Ansichtswechsel, Quittieren, Bibliotheks-
aktionen, Speichern/Laden. Diese ändern kein Projekt.

---

## 7. Auto-Recovery und Schutz vor Datenverlust (#77)

Entschieden: **Kombination** aus automatischer Wiederherstellung (Garantie) und
`beforeunload` (Komfort) — nicht nur Warnung.

- Jede Projektänderung plant einen Draft-Schreibvorgang in 300 ms
  (`scheduleDraft`). Schnelles Tippen erzeugt genau einen Schreibvorgang.
- Speichern, Projektwechsel, Löschen und Zurücksetzen **canceln** den geplanten
  Timer (`dropScheduledDraft`) und löschen den Draft. Sonst könnte ein alter
  Timer den gerade gespeicherten Stand wieder als „Recovery“ anbieten.
- Beim Start gilt: Draft gewinnt gegen Current, wenn er sich unterscheidet.
  Der Hinweis „Arbeitsstand wiederhergestellt“ ist sichtbar und bietet
  „Arbeitsstand behalten“ und „Auf Speicherstand zurücksetzen“.
- `beforeunload` wird nur registriert, wenn `dirty === true`, und ruft
  `preventDefault()` + setzt `returnValue`.

**Grenzen von `beforeunload` (bewusst dokumentiert):**

- Der Browser zeigt seinen **eigenen** Text; eigener Text ist nicht erlaubt.
- Neuere Browser ignorieren die Rückfrage ohne vorherige Nutzerinteraktion
  („sticky activation“). Ein Reload direkt nach dem Laden kann also ohne
  Rückfrage durchlaufen — genau deshalb ist der Draft die Garantie.
- Mobil (iOS/Android) wird der Dialog oft gar nicht gezeigt; Tab-Wechsel in
  Safari verwirft die Seite ohne Rückfrage.
- `beforeunload` greift nicht bei Prozessabbruch, Absturz oder Akku-Ende.

Der Guard deckt: Reload (Draft, zusätzlich `pagehide`/`visibilitychange` →
`flushDraft()`), Tab-Schließen (Dialog, soweit der Browser mitspielt),
Projektwechsel/Vorlage/Import/Reset (eigener `pendingDiscard`-Dialog) und die
Landingpage (der Guard hängt an `App`, also auch dort; der Editor ist
ausgetragen, der Draft bleibt). Fehlgeschlagene Speichervorgänge ändern `saved`
nicht und lösen keinen falschen „Gespeichert“-Zustand aus; der letzte Fehlergrund
steht in `storage.lastWriteFailure`.

---

## 8. Beschädigter Speicher (#86)

Ablauf beim Start:

1. `readCurrent()` → `ok` | `empty` | `invalid` (mit `raw` und `issues`).
2. Bei `invalid`: Rohdaten **nicht** löschen. `quarantineCurrent(raw, issues)`
   legt sie (max. 3 Einträge) unter `os.current.v2.quarantine` ab.
3. `storage = { current:'invalid', currentRaw, currentIssues, … }` → Banner
   „Gespeicherter Datensatz ist beschädigt“ auf Landingpage **und** im Editor.
4. Der Editor lädt mit einer gültigen Vorlage; die App bleibt bedienbar.
5. Angebote: „Rohdaten exportieren“ (Download der bytegleichen Rohdaten),
   „Defekten Datensatz verwerfen“ (`discardBrokenCurrent`), oder Draft laden.
6. Ist auch der Draft unlesbar, bleibt es beim Vorlagenstart — ohne Wurf.

Der React-Error-Boundary bietet zusätzlich Reload, Reset und Export der Rohdaten
(`storage.currentRaw`), damit ein unerwarteter Renderfehler nicht in einem
leeren Bildschirm endet.

**Quota / Schreibfehler:** `writeKey` fängt `QuotaExceededError`,
`SecurityError`/gesperrten Speicher und unbekannte Fehler. Ergebnis:

| Fall | Verhalten |
| --- | --- |
| Speichern, Quota voll | Fehler-Toast „Speichern fehlgeschlagen“, `saved` bleibt `false`, Projekt bleibt im Speicher |
| Speichern, 30er-Limit | Fehler-Toast „Bibliothek voll (30)“, nichts wird verdrängt |
| Duplizieren/Laden schlägt fehl | Meldung, Bibliothek unverändert |
| Draft-Schreiben schlägt fehl | still (Recovery ist Komfort, kein Datenversprechen) — kein Erfolgs-Toast |
| Löschen schlägt fehl | Meldung, Eintrag bleibt sichtbar |

---

## 9. Projektbibliothek (#80, #81, #104, #116)

- **Speichern** ist die einzige Aktion, die ein Projekt in die Bibliothek legt.
  Speichern eines vorhandenen Projekts aktualisiert den Eintrag (kein Duplikat).
- **Laden** aktiviert den Eintrag und schreibt `current`.
- **Löschen** entfernt den Eintrag; war es das aktive Projekt, wird zusätzlich
  `current` entfernt und auf eine Vorlage gewechselt. Der Toast sagt, was
  passiert ist („aktives Projekt gelöscht“ vs. „Projekt gelöscht“). Die
  Komfortdaten aus §3.1 bleiben dabei stehen (bewusste Grenze, §12.8).
- **Duplizieren** erzeugt eine neue `id`, schreibt in die Bibliothek und meldet
  Fehler ehrlich; bei Limit wird **nicht** stillschweigend das älteste Projekt
  entfernt.
- **Limit 30:** `saveToLibrary` liefert `reason:'limit'`; die Oberfläche zeigt
  „Bibliothek voll (30 von 30)“ mit dem Hinweis, ein Projekt zu löschen. Es gibt
  keinen automatischen Verdrängungspfad.
- **Unlesbare Einträge** werden gezählt (`storage.skippedLibrary`) und gemeldet,
  nicht verschluckt. Sie bleiben beim nächsten Schreib- oder Löschvorgang
  unverändert in der Datei (`skippedRaw`) und zählen gegen das Limit — ein
  Reparaturversuch darf sie nicht als Kollateralschaden entfernen.

---

## 10. Fortschritt in der Anleitung (#109 / M-42)

Der Haken gehört zum **Inhalt** des Schritts, nicht zu seiner ID:

- `stepFingerprint(phase, label)` — Phase + sichtbarer Text (enthält Maße,
  Material, Seitenzahl);
- `reconcileProgress()` prüft beim Rendern: gleicher Fingerabdruck → Haken
  bleibt; anderer Fingerabdruck → Haken weg und Schritt wird als „veraltet“
  gemeldet (`instr.progressReset`);
- reine Umsortierung verliert keinen Fortschritt;
- altes Format (nackte ID-Liste) wird **einmalig** zurückgesetzt und als
  Reset gemeldet, statt falsche Haken zu behalten.

---

## 11. Nachweise

| Vertragsteil | Test |
| --- | --- |
| Import-Pipeline strikt/tolerant, Ablehnungsfälle, Bytegleichheit | `src/_tests/persistence-contract.test.ts` |
| Undo/Redo-Vollzustand, MergeKeys, saved/dirty, Bibliothek, Quota | `src/_tests/store-integrity.test.ts` |
| 60er-History-Limit, Auswahl-Bereinigung nach Undo, Verwerfen-Rückfrage (`pendingDiscard`) inkl. Bestätigung, `resetToSaved`, „ungültiger Import öffnet keine Rückfrage“ | `src/_tests/store-integrity.test.ts` (Describe „Lebenszyklus-Grenzen“) |
| Start/Recovery/Quarantäne/Draft, defekte Bibliothek, Lesesperre | `src/_tests/store-bootstrap.test.ts` |
| Undo/Redo-Property, willkürliche Storage-Inhalte | `src/_tests/persistence-property.test.ts` |
| Haken-Identität, Stale-Reset, Legacy-Format | `src/_tests/progress.test.ts` |
| Dismiss-Identität, Fehler nie quittierbar | `src/_tests/fixes.test.ts` |
| Echter Reload, Tab-Neustart, Datei-Dialog, `beforeunload`, Löschen des aktiven Projekts | `tests/persistence.spec.ts` (Playwright, 7 Tests) |

Stand 5.12.2026: CI-Läufe grün — PR #128 mit Typecheck, Lint, 755 Unit-Tests
(43 Dateien), Build, Bundle-Budget und Playwright (119 Tests, 0 Fehler); der
Nachtrag (5 weitere Lifecycle-Tests, §3.1/§12.8) hebt den Stand auf 760 Tests.

---

## 12. Bewusste Grenzen (nicht beschönigt)

1. **`beforeunload` ist Best-Effort** (siehe §7) — die Garantie ist der Draft.
2. **Draft ist kein Ersatz für Speichern**: Er überlebt Reload/Neustart im
   selben Browserprofil, nicht aber „Website-Daten löschen“, privates Fenster
   oder ein anderes Gerät.
3. **Parallele Tabs** überschreiben sich im `current`-Slot (letzter Schreiber
   gewinnt). Es gibt bewusst keinen `storage`-Event-Merge: zwei Tabs mit
   unterschiedlichen Ständen sind fachlich nicht zusammenführbar. Der Draft
   jedes Tabs bleibt bis zum nächsten Schreiben erhalten.
4. **`step`-Werte** sind Hinweise, keine Fehler (siehe §5) — Bestandsdaten
   verletzen sie.
5. **Kein Undo über Projektwechsel** — History ist pro aktivem Projekt.
6. **Quarantäne ist auf 3 Einträge begrenzt**; ältere defekte Stände werden
   beim nächsten Defekt verdrängt (nicht die Rohdaten des aktuellen Vorfalls).
   Unlesbare **Bibliotheks**-Einträge werden dagegen unbegrenzt mitgeschrieben —
   nur die Quarantäne des `current`-Slots ist begrenzt.
7. **Keine Konfliktlösung** zwischen Bibliothek und `current`: Ein bewusst
   geladenes Projekt gewinnt gegen den zuletzt offenen Stand (das ist die
   Nutzerabsicht).
8. **Komfortdaten werden beim Löschen nicht aufgeräumt** (§3.1): Notizen,
   Materialhaken und Anleitungs-Fortschritt eines gelöschten Projekts bleiben
   unter ihrer Projekt-ID im Browser. Sie werden nie gelesen, solange keine
   Datei mit derselben ID wieder importiert wird (dann sind sie wieder da —
   für exportierte und erneut importierte Projekte ist das gewollt), belegen
   aber dauerhaft Platz. Ein Aufräum-Pfad wäre eine eigene, kleine Änderung
   an drei UI-Modulen und ist hier bewusst nicht enthalten.
9. **Kein Test für parallele Tabs**: Der Vertrag sagt „letzter Schreiber
   gewinnt“; ein Test würde ein Verhalten festschreiben, das die Spezifikation
   nicht zusichert. Die Unit-Tests decken nur einen Tab ab.
