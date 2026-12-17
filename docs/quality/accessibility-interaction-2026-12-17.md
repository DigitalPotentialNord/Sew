# Accessibility, Eingabe & Interaktion — 17.12.2026

Umsetzung zu [#79](https://github.com/DigitalPotentialNord/Sew/issues/79),
[#82](https://github.com/DigitalPotentialNord/Sew/issues/82),
[#83](https://github.com/DigitalPotentialNord/Sew/issues/83),
[#84](https://github.com/DigitalPotentialNord/Sew/issues/84) und
[#85](https://github.com/DigitalPotentialNord/Sew/issues/85).

## Vorher / nachher

| Thema | Ausgangsbefund | Änderung / überprüfbarer Nachher-Vertrag |
| --- | --- | --- |
| Dialogfokus (#79) | `Button` nahm `ref` als gewöhnliche Prop entgegen; React 18 leitete sie nicht ans DOM weiter. Der Detaildialog im Schnittmuster hatte keinen eigenen Trap. Mehrere gleichzeitig aktive Traps konnten um Fokus konkurrieren. | `Button` nutzt `forwardRef`. Traps teilen einen Stack; nur das oberste Modal behandelt Tab, Shift+Tab, Escape und Fokus außerhalb. `DiscardConfirm` setzt „Abbrechen“ als Startfokus. PatternView-Detaildialog fängt Fokus, schließt mit Escape und stellt den Fokus zum Auslöser zurück. E2E-Assertions prüfen Abbrechen+Enter, Shift+Tab-Zyklus und Rückkehrfokus. |
| NumberField (#82) | Pfeiltasten rechneten mit dem älteren Storewert statt dem sichtbaren Entwurf. Leere/ungültige Eingaben und Bereichskorrekturen wurden kommentarlos zurückgesetzt bzw. geklemmt. | Pfeiltasten lesen den aktuellen Entwurf; Rundung, ungültige Eingaben und Min-/Max-Korrekturen bekommen sichtbare `role=status`-Rückmeldung. E2E prüft Draft+ArrowUp, leeren Wert, Rundung und eine Eingabe oberhalb des Maximums. |
| Kontrast (#83) | Genannte Vorwerte: `.param-pill.ok` 4,09:1 und `derived` 4,3:1. `--ok` und Terracotta-Text lagen ebenfalls unter AA auf ihren Soft-/Flächenfarben. | `.param-pill.ok` nutzt `--ok-ink`: 5,98:1 auf `--ok-soft`. `--ink-3` ist auf `--surface-3` 4,94:1. `--ok` wurde zur AA-Textfarbe abgedunkelt (5,98:1 auf `--ok-soft`), Terracotta-Text nutzt `--terracotta-ink`. Die Farbwelt und Layouts bleiben erhalten. Axe-Suiten scannen jetzt 360 px und 1440 px. |
| Namen/Semantik (#84) | `dt`/`dd` in Properties lagen in `div`- statt `dl`-Containern. Bibliothekskategorien waren als Tabs ausgezeichnet, obwohl sie Toggle-Filter ohne Tabpanel sind. | Alle Properties-Begriff/Wert-Paare liegen in `dl`. Kategorien sind nun `group` + `aria-pressed`; Workspace-Tabpanel und ausgewählter Navigations-Tab sind verknüpft. Beschriftungen der Landingpage-/Canvas-Aktionen bleiben im zugänglichen Namen enthalten. |
| Assertions (#85) | Dirty-State-Test akzeptierte „nicht gespeichert“ **oder** „gespeichert“ ohne Zustandswechsel. Bibliotheksassertion enthielt den nicht existierenden `.lib-row`-Fallback. | Test speichert zuerst, erwartet „Gespeichert“, ändert anschließend ein Modul und erwartet „Nicht gespeichert“. Projektbibliothek prüft die wirkliche Tabellenzeile mit Projektnamen. Es gibt keine Testlockerung. |

Die neuen Axe-Szenarien prüfen Landingpage, Editor/Modul-Auswahl, Properties,
PatternView, Schnittteil-Detail, Assistent, Warnungs-Sheet/-Dialog,
Tastaturkürzel-Dialog und Verwerfen-Rückfrage bei 360 und 1440 px.

## Verifikation

| Befehl | Ergebnis |
| --- | --- |
| `npm ci` | erfolgreich |
| `npm run check` | erfolgreich: TypeScript, ESLint, 1305 Vitest-Tests / 53 Dateien |
| `npm run build:check` | erfolgreich, Bundle-Budgets eingehalten |
| `npm run e2e -- --reporter=line` | **in dieser Umgebung blockiert**: Playwright Chromium ist nicht installiert. Downloadversuch mit `npx playwright install chromium` scheiterte beim Zugriff auf `cdn.playwright.dev` (TLS/Verbindungsreset). Daher konnten weder bestehende noch neue Browser-/Axe-Assertions hier ausgeführt werden. |

Der Axe-Lauf ist als ausführbarer Playwright-Test in `app/tests/accessibility.spec.ts`
committet, nicht als erfolgreich behauptet. Nach Bereitstellung des Playwright-Browsers
sind mindestens `cd app && npm run e2e` sowie die Axe-Tests erneut auszuführen.
