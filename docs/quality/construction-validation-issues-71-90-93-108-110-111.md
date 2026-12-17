# Construction and validation audit — issues #71, #90, #93, #108, #110, #111

Status: review notes for the current `main` baseline plus regression coverage added on this branch. This is not a claim that every finding below has been resolved.

## Findings / implementation checkpoints

- **#71 (V-M07-03, V-M08-02, V-M19-02, V-M20-01):** external placement previously constructed `extCtx.channelFreeMm` as `max(effDim.w, effDim.h, availW)`. That bound included the module's own footprint, making a width-overflow check unreachable by construction. The context now uses the supporting edge's available span (`edgeLimitMm`); V-G-36 and V-G-37 remain separate checks for corner-safe single/grouped anchor fit. Added positive/boundary and negative tests for each validator; verify construction-level behavior for supported anchors as follow-up.
- **#90:** M21 has custom rotated axis checks, and `LayoutContext.rotated` documents the swapped dimensions. Added a construction regression at 0/90/180/270 that checks placed width/height and a boundary-dependent V-M21-03 case. The audit did not find an independent acceptance-criteria record in the checked-out baseline; the regression verifies axis agreement, not undocumented acceptance criteria.
- **#93:** V-G-25 uses each reflected hardware-pair intersection and only suppresses a finding when the protective layer covers that collision area. Construction tests cover no layer, an unrelated layer, and a covering layer. Automatic insertion still needs its own regression asserting the post-insertion state is not silently accepted.
- **#108:** Final cut-piece radius is clamped to available geometry at piece construction and the requested value is surfaced through V-G-05/V-G-05b. A remaining design question is whether imports should reject physically impossible requested radii or preserve-and-warn; silently changing persisted project data is not justified by the present contract.
- **#110:** V-G-20 compares against `matPlan.usableWidthMm`, with the seam allowance included in the required width; it no longer uses a hard-coded 900 mm. Keep testing piece rotation/orientation as the source of `needW` and usable-width boundaries.
- **#111:** V-G-26 consumes `accessClearanceTopMm`, derived from M20 grip type and band geometry. This is a geometry proxy, not an ergonomic standard. No ergonomic minimum is introduced by this audit; product/standards decisions remain explicitly outside the implemented claim.

## Validation run

See the PR validation log for exact commands and environment. E2E requires Playwright's Chromium binary, which is not present in this sandbox by default; do not interpret a launch failure as an application test pass. The template suite also contains a wall-clock performance assertion that is sensitive to noisy CI timing.
