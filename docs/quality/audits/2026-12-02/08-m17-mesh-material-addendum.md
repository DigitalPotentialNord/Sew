# Audit 08 — M17: Netzauswahl erzeugt weiterhin Vinylmaterial

**Repository:** `DigitalPotentialNord/Sew`
**Basis:** `d9c1fb549b5ebed6e7c430b0c1350cf6b9750444`
**Datum:** 2026-12-03 (UTC)
**Issue:** [#123](https://github.com/DigitalPotentialNord/Sew/issues/123)
**Modus:** audit-only; keine Produktions-, Test- oder Bestandsdokuänderung.

## 1. Befund

M17 bietet im Feld `fensterMaterial` ausdrücklich **„Klarsicht-Vinyl“** (`vinyl`) und **„Netzstoff“** (`netz`) an. Die Netzauswahl ändert die sichtbare Modulauslegung und den Verarbeitungshinweis-Schlüssel, nicht aber das tatsächliche Zuschnitt- und Einkaufsmaterial:

- Modulkürzel: `Netz-RV 180 mm`;
- Parametrik: `hw.zipMesh` → „RV + Netzstoff“;
- Schnittteil: `sicht-fenster.noteKey = note.sicht-netz`;
- gleichzeitig: **`sicht-fenster.material = 'vinyl'`**;
- Materialzeile: **`kind='vinyl'`, `spec='vinyl-03mm'`** → sichtbar **„Vinyl (0,3 mm)“**.

Damit kann eine fehlerfreie, exportierbare Konstruktion Netzstoff in der Auslegung versprechen und in Materialliste/Einkaufsliste Vinylfolie anfordern.

## 2. Reproduktion

Buch/Basis 400×300, eine Zeile, NZ 4/10/20, M17:

```ts
{ breite: 180, hoehe: 110, fensterMaterial: 'netz', blendenHoehe: 18, inhaltTiefe: 10 }
```

Die Zustände bei NZ 4 und NZ 10 sind valide: 0 Errors, nur `V-G-10`/warn, Export erlaubt. NZ 20 erzeugt zusätzlich den unabhängigen `V-G-05`-Fehler; die Materialabweichung besteht auch dort.

| Größe | Ergebnis bei `netz`, NZ 10 |
|---|---|
| Modulkürzel | `Netz-RV 180 mm` |
| Parametrische Materialauslegung | `hw.zipMesh` (`RV + Netzstoff`) |
| Sichtfenster | Schnitt 200×94 mm, Netz 180×74 mm |
| `sicht-fenster.material` | **`vinyl`** |
| `sicht-fenster.noteKey` | `note.sicht-netz` |
| Materialzeile | `kind='vinyl'`, `labelKey='mat.vinyl'`, **`spec='vinyl-03mm'`** |
| Spezifikationstext | **`Vinyl (0,3 mm)`** |
| Menge | 0,0188 m², Anzeige `0,12 m Meterware` |
| Export | erlaubt |

## 3. Vinyl-Kontrolle

Dieselbe Konstruktion mit `fensterMaterial: 'vinyl'` liefert bei NZ 4/10:

- Modulkürzel `Vinyl-RV 180 mm`, `hw.zipVinyl`;
- `sicht-fenster.noteKey = note.sicht-vinyl`;
- **identische `material`- und `materials`-Struktur** wie bei `netz`: wieder `material='vinyl'`, `spec='vinyl-03mm'`, gleiche Maße, Fläche, Menge und Materialzeilen.

Die Auswahl ändert somit nur die Bezeichnung der Auslegung und den Hinweisschlüssel. Die Materialidentität bleibt in beiden Fällen Vinyl. Unterschiede in `summary`, `hardwareSummaryKey` und `noteKey` beweisen gerade, dass der Parameter gelesen wird, aber nicht bis zur Materialableitung durchgereicht wird.

## 4. Ursache

- `M17.pieces()` setzt für `sicht-fenster` das Literal `material: 'vinyl'`; nur `noteKey` wird anhand von `fensterMaterial` verzweigt.
- `buildMaterials()` behandelt alle Stücke mit `material === 'vinyl'` gemeinsam und setzt pauschal `spec = 'vinyl-03mm'`.
- `MaterialKind` besitzt keinen eigenen Netztyp; die i18n-Materialbezeichnung `mat.vinyl` lautet zwar „Klarsicht-Vinyl / Netzstoff“, die konkrete Spezifikation `mat.spec.vinyl-03mm` ist jedoch eindeutig „Vinyl (0,3 mm)“.
- `materialSpec()` löst den vorhandenen Schlüssel `mat.spec.vinyl-03mm` auf, sodass der falsche Spezifikationstext auch in der Materialansicht/Kopie ankommt.

Eine gemeinsame technische Kategorie `vinyl` kann eine zulässige Modellentscheidung sein. Sie darf dann aber nicht beide Ausführungen mit der konkreten Vinylfolien-Spezifikation ausweisen.

## 5. Abgrenzung

- **#113:** `note.sicht-netz` erreicht keinen sichtbaren Konsumenten. Das erklärt, warum der korrekte Netzhinweis fehlt, nicht warum die Materialzeile Vinyl verlangt.
- **#96:** Materialansicht/Kopie verlieren vorhandene Berechnungsgrundlagen, Certainty und Provenienz. Hier ist bereits das erzeugte Modell falsch.
- **#58:** Aggregation von Extra-Materialien. Nicht betroffen; die M17-RV-Zeile ist in den Netz-/Vinyl-Fällen gleich.
- **#122/#89/#60:** Kapazitäts-/Geometriewidersprüche anderer Module; kein Zusammenhang mit der Materialart.

## 6. Akzeptanz

- `fensterMaterial='netz'` erzeugt eine netzstoffgerechte Materialidentität/-spezifikation; keine Vinyl-0,3-mm-Anforderung in Materialansicht, Kopie, HTML oder PDF.
- Falls `MaterialKind='vinyl'` als technische Sammelkategorie bestehen bleibt, unterscheiden sich zumindest Spezifikation und sichtbare Bezeichnung nachvollziehbar; die Zeile darf nicht beide Ausführungen als Vinylfolie ausweisen.
- Die `vinyl`-Kontrolle bleibt unverändert korrekt.
- Ein Test vergleicht `netz` gegen `vinyl`: Maße dürfen gleich bleiben, Materialidentität/-spezifikation und sichtbare Bezeichnung müssen der Auswahl folgen; UI-/Exportkonsistenz eingeschlossen.

**Grenze:** Keine physische Prüfung, welcher konkrete Netzstoff konstruktiv geeignet ist. Der Widerspruch zwischen der gewählten und der tatsächlich bestellten Materialart ist davon unabhängig.
