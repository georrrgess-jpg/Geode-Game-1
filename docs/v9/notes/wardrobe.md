# Wardrobe: handoff

- **Page** (`src/ui/sheetBuddies.ts`, `buddies.css`): one stage, three parts below it (`buddy-part-all`, `-looks`, `-mastery`), all in one grid cell, so the stage never changes its size. `trying` is the look tried on: undefined for what is worn, null for the own look.
- **Looks**: all twenty as collector cards (`armory.css`, frames of the hammer cards), the looks of whoever was chosen first, then by rarity. The order is set when the part opens, so a tap never moves the cards. A tap tries a look on; `look-wear` and `look-off` in the foot keep it on or take it off.
- **Canvas of the stage** rises 40 px over it, so that raised arms are not cut.
- **Figure** (`src/buddy/portrait.ts`): `trick()` and `strike(effect)` play what a look can do.
- **Strike at the rock** (`src/render/buddyStage.ts`, `drawStrike`): drawn where the first tap met the rock (`mood.met`), clipped above the timing bar and smaller the lower a buddy strikes. Not with reduced motion. Its pictures are warmed by `rehearse`.
- **On the bench** (`buddyStage.ts`): joy over an Epic (two jumps) and a Mythic (four jumps, stars, paper, then his trick; the helpers jump in turn), `PASTIME` at 6.5 and 12.5 s without a tap, asleep from about 20 s. A look shows its own trick without mastery.
- **Capsule**: model in `src/vault/capsule.ts`, scene in `capsuleShow.ts`, badge in `capsuleBadge.ts`. `WardrobeController.deed(feat)` tells how far a deed is.
- **Old saves** that have done a deed already get its look, with its scene, when they open. Tests about something else start with `LOOKS_WON` (`tests/e2e/looks.ts`).
- **Debug**: `grantLook(id, wear)`, `grantCapsule(opens)`, `openCapsule()`, `listLooks()`.
- **Open**: five blurbs lack their full stop (`aurorakit`, `lanternmoth`, `nutcracker`, `solarfox`, `stormwing`). The Floating Isle's strike is the widest and covers half the rock for a moment. The scenes were not tried on a real phone.
