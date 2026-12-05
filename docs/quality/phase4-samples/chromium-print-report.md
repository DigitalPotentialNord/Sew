# Chromium print-pagination verification

Run: HeadlessChrome **158.0.8127.0**, Puppeteer print-to-PDF, A4 page size from the generated HTML (`preferCSSPageSize`, backgrounds enabled). For every case the checker compared all three independent counts: rendered `.page` section count, `totalPages(construction, warningCount)`, and PDF page count. The check also ran in print media and rejected section overflow or a physical section height over the A4 content-area bound.

| Case | DOM sections | `totalPages` | Chromium PDF pages | Result |
|---|---:|---:|---:|---|
| `book` | 11 | 11 | 11 | PASS |
| `rect-zip` | 9 | 9 | 9 | PASS |
| `flat-pouch` | 13 | 13 | 13 | PASS |
| `box-pouch` | 19 | 19 | 19 | PASS |
| `round` | 11 | 11 | 11 | PASS |
| `triangle` | 11 | 11 | 11 | PASS |
| `fold-multi` | 17 | 17 | 17 | PASS |
| `roll-up` | 13 | 13 | 13 | PASS |
| `zip-around` | 13 | 13 | 13 | PASS |
| `flap-snap` | 15 | 15 | 15 | PASS |
| `cosmetic` | 17 | 17 | 17 | PASS |
| `compartment` | 23 | 23 | 23 | PASS |
| template `schmuck` | 24 | 24 | 24 | PASS |
| template `makeup` | 37 | 37 | 37 | PASS |
| template `strick` | 43 | 43 | 43 | PASS |
| 24-module project | 73 | 73 | 73 | PASS |
| `schmuck` + 30 long warnings | 28 | 28 | 28 | PASS |

All 17 cases passed. The last case was a regression found by browser testing: before warning pages were separated and capped, it had 24 sections but Chromium emitted 25 physical pages. Warning pages now carry at most 8 complete warning rows each; the 30-warning case uses four dedicated pages. The unit test also asserts that every warning is retained in the generated HTML and that these pages are included in `totalPages`.

This checks Chromium's PDF pagination and layout, not the physical printer's scaling. Always print the calibration square at 100% and measure 50 mm before cutting material.
