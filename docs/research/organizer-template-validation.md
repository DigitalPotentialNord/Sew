# Sewing-organizer template validation

**Research snapshot:** 2026-12-08

**Purpose:** propose a first set of 12 *populated project templates* for Organizer Studio, and separate source observations from engineering fit. This is a qualitative pattern/tutorial review, not a market-size or demand study.

**Status:** Research proposal only; it is not user-approved and is not implemented. At this snapshot the app still has three populated project templates and twelve blank base forms.

## Decision

Treat “12” as **12 proposed, pre-populated project templates**, not as a claim that the app currently has twelve templates, twelve finished commercial products, or twelve new base geometries. Retain the three existing projects—jewelry, makeup, and knitting—and add nine distinct organizer examples:

| # | Template concept | Construction evidence observed in public source | Existing app mapping (engineering judgment) | Fit |
|---:|---|---|---|---|
| 1 | Jewelry organizer | A travel organizer reference is reported to use divided necklace pockets, a ring holder, and a tie closure; this source was found via a public search excerpt and those exact details need direct verification. The current project has ring, earring, necklace, and zip-pocket modules. [Real Housemoms](https://realhousemoms.com/diy-travel-jewelry-oraganizer/) *(excerpt-only)* | Existing `schmuck` is a `book` base with M09–M11, M03, and M07 Velcro strap closure. It is not the source's tie closure. | High for the broad organizer; closure differs |
| 2 | Makeup organizer | A compact roll case combines a divided brush pocket, protective brush flap, zip pocket, and tie; water-resistant lining is an optional material choice in the source. [Gathered Seams](https://www.gatheredseams.com/how-to-sew-a-makeup-roll-case-free-pattern/) | Existing `makeup` is a `book` base with M12/M04/M13/M14/M03 plus M08 button closure. It is an organizer, not a full toiletry bag; the source's tie and water-resistant material are not exact matches. | High for the broad organizer; material/closure differ |
| 3 | Knitting-needle organizer | The reference describes a folded roll with needle channels and a separate pocket for circular needles, cable needles, and crochet hooks. [VickyMyersCreations](https://www.vickymyerscreations.co.uk/knitting-needle-case-tutorial/) | Existing `strick` is a `book` base with M06 channels plus M01/M04/M15/M16 accessory modules and M07 Velcro straps; it is book-style rather than the `roll-up` base. | High for needle storage; format differs |
| 4 | Crochet-hook case | Elastic channels should be sized to the tools; the source also includes a zip pocket and stiff interfacing. [Delia Creates](https://www.deliacreates.com/crochet-hook-case-tutorial/) | Proposed `book` project using M06 channels and M03/M17 storage; add a primary closure such as M19 tie or a compatible snap/strap module. | High potential; unbuilt and untested |
| 5 | General tool roll | A tool roll is shown open at roughly 16 × 8.5 in, with tool-specific/angled pockets, a retaining flap, heavier outer fabric, and ties. [WeAllSew](https://weallsew.com/custom-pocket-tool-roll/) | Proposed `roll-up` with M12/M15/M16 and M19 tie. M12 supports a divided pocket with an optional slanted top; M15/M16 are specific holders. The model does not describe arbitrary per-tool pocket geometry or a dedicated retaining flap. | Medium / pocket-geometry limit |
| 6 | Travel jewelry roll | A compact roll reference has two lined pockets, a five-slot necklace strap, a zip pocket, a snap-fastened ring strap, and tie closure. [Holland Cox](https://www.hollandcox.com/products/mini-jewelry-roll) | Proposed `roll-up` using M09–M11, M03, and M19. It is a different format from the existing book-style jewelry organizer; exact slot/lining arrangements still need construction testing. | High potential; unbuilt and untested |
| 7 | Art-supply folio | The reference holds an A5 notebook and pencils, with a flap pocket and a clear pleated zip pocket; it lists a range of stiffener options. [Sew Modern Bags](https://sewmodernbags.com/art-book-sewing-pattern/) | Proposed `book` with M01/M02/M04/M17 plus a primary closure such as M19. M17 supports a zippered vinyl or mesh window and configurable depth, not arbitrary pleating or a validated stiffener specification. | High potential; unbuilt and untested |
| 8 | Travel-document wallet | The source wallet holds two passports/cards/ID and has a coin zip pocket, folded card pockets, interfacing, and an elastic/button closure; it reports about 6 × 4.25 in closed and 6 × 11.25 in open. [Crafty Staci](https://www.craftystaci.com/blog/passport-wallet) | Proposed small `book` with M01/M02/M03/M17 and a compatible closure module (for example M08 or M19). Pocket sizes are generic module geometry, not a dedicated wallet/card-slot construction. | High potential; unbuilt and untested |
| 9 | Tech organizer | A commercial pattern listing describes a roughly 6¾ × 9 in organizer with six mesh slip pockets, a zip pocket, and a main compartment. [Around the Bobbin](https://aroundthebobbin.com/shop/patterns/the-tech-organizer/) | Proposed `book` with M01/M02 and M04; M17 can add a zippered mesh window. The app has no direct six-mesh-slip-pocket module or zip-around main compartment on this base, so the reference layout is only approximate. | Medium / pocket and closure limit |
| 10 | Accordion pouch | A tutorial links multiple fabric/lining/interfacing pocket units, forms an accordion, and closes with a snap; the cited version uses five pockets. [Beginner Sewing Projects](https://beginnersewingprojects.com/diy-accordion-pouch/) | Proposed `fold-multi` with an explicit snap closure such as M22. The current form permits at most four pocket leaves plus the cover, so describe it as a **four-leaf variant**, not an exact five-pocket reproduction. | Medium / explicit limit |
| 11 | Boxy zipper pouch | The tutorial describes two sizes, boxed corners, exterior/lining/stabilizer layers, and a zipper. [AppleGreen Cottage](https://www.applegreencottage.com/zipper-pouch-pattern/) | Proposed `box-pouch`, whose base already models a zipper and supports strip or boxed-corner construction; optional internal pockets can use existing modules. | High potential; unbuilt and untested |
| 12 | Hanging toiletry organizer | The pattern describes one main compartment, two zip pockets, hanging options, and two finished sizes; it also calls for clear plastic or mesh and a lining. [Andrie Designs](https://www.andriedesigns.com/product/hang-about-toiletry-bag/) | Proposed `compartment` with M03/M17 and M20 set to `aufhaenger` (an integrated fabric loop). The app does not model every D-ring/swivel-hook configuration, hanging-load validation, or piping detail. | Medium / hardware and load limit |

“High” means the product’s broad arrangement appears representable with an existing base form and modules; it does **not** mean that a source pattern has been reproduced, or that every sewing step, material property, and accessory is modeled. “High potential” for a new row is a static fit judgment only—not a tested or approved template.

## Fit review against the current repository

Snapshot at HEAD `0d4b305` (2026-12-08): the app contains **12 blank base forms**, **three populated projects** (`schmuck`, `makeup`, `strick`) and **27 reusable modules** (M01–M27). The three current projects are built in `app/src/core/project.ts`; the proposed nine additions are not present.

Code inspection supports these broad mappings:

- `book` is a two-panel folio base with snap-on closure anchors, but no built-in zipper; a populated book-style template needs a compatible closure module or should explicitly remain open.
- `roll-up` is a single mat with wrap anchors that accept strap/tie closures; it does not itself construct a retaining pocket flap.
- `fold-multi` provides 1–4 pocket leaves plus a cover. The four-leaf cap is in the actual form option, so the cited five-pocket accordion layout cannot be reproduced exactly.
- `box-pouch` and `compartment` both include a top zipper in their base construction. `compartment` adds a gusset/divider structure; it is not a general handled tote or insert.
- M06 is a size-derived needle/tool channel; M12 is one divided pocket with an optional slanted top; M17 is a zippered vinyl-or-mesh window pocket with configurable depth; M19 is a tie closure; M20 is a fabric handle/hanging loop. These modules support organizer-like examples, but do not model all product-specific slot layouts or hardware.

The table’s new-template mappings remain proposals. No new project was constructed and tested on this restored tree, so the nine proposed templates have no verified starter dimensions, zero-error construction result, valid material plans, or sewing validation. The current automated suite covers the three existing templates and generic form/module combinations; passing it does not establish that any new assembled template is manufacturable or physically tested.

## Research observations versus engineering assumptions

### Observed in sources

- The selected projects recur around a small set of practical construction ideas: fold/roll covers, size-specific channels, layered pockets, zip pockets, clear/mesh windows, snap/tie closures, and stabilizing layers.
- Sources often distinguish finished dimensions, interior capacity, material layers, and closure hardware. These are useful parameters to expose or explain in a template.
- The sources vary in detail and type (free tutorials, product listings, and paid-pattern descriptions). Their construction summaries support feature discovery, not independent verification of a finished product.

### Engineering judgments

- The mapping column is a proposed fit to the repository's current form and module model, not a fact asserted by the source authors.
- Starter dimensions and module parameters should be conservative, independently selected values that pass `construct()` with no blocking errors. They are not copied pattern dimensions unless explicitly identified above as a finished-size observation.
- A template should be called an organizer “starting point”; it is not a tested sewing pattern, a guarantee of fit to a particular object, or a substitute for a sewing test sample.
- The current construction pipeline can generate cut pieces, material estimates/plans, and sewing operations, but a clean construction result does not certify textile behavior, food safety, thermal performance, or the adequacy of a chosen stabilizer.

## Candidates deferred from this first set

- **Insulated lunch bag:** the Janome tutorial uses a waterproof/medium-heavy outer and lining plus specialized Insul-Fleece, and its assembly includes a bag-shaped base and handles. [Janome](https://www.janome.com/inspire/projects/diy-insulated-lunch-bag-on-the-hd9/) Current material lines label generic batting as `vlies-80g`; they cannot honestly distinguish or promise thermal insulation. The existing base forms also do not model a complete handled tote construction. Revisit after adding a dedicated insulation/material specification and validating the bag geometry.
- **Purse organizer insert:** the reference derives dimensions from the target purse and uses a detachable divider. [Craft Passion](https://www.craftpassion.com/purse-organizer-insert-with-adjustable-divider/) M21 can represent a removable panel, but the app has no open-top insert/bin base with host-bag fit parameters. Do not market a book-style organizer as a purse insert.

These concepts have public construction references; they are deferred for **engineering fit**, not rejected as products.

## Evidence limits and source handling

- Search-engine/Pinterest results were used to discover examples only. No query-volume, engagement, sales, conversion, or trend data was collected; this report makes no “popular” or market-demand claim.
- Sources are linked for attribution and high-level feature validation. Do not reproduce proprietary pattern pieces, exact instructions, or source images in the app.
- The travel-wallet page was selected from a directly inspected tutorial; the art-folio and box-pouch pages were inspected directly; some other feature summaries came from public search excerpts. Where exact details are not available in the source, treat them as hypotheses to verify before claiming support.
