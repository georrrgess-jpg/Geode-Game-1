# titan-3 (Sphinx) to titan-fight, titan-screen and the lead
- Eyes and seals: parts `gem1..3` (left, middle, right) and `seal1..3` (left paw, chest, right paw), the same order as the swipe answers 0, 1, 2. `rig.cell('gem2', 'gem2Lit')`, `'gem2Wink'` for the lie, `null` for dark; `rig.cell('seal2', 'seal2Lit')`. Eye and seal 1 light green, 2 blue, 3 pink. `rig.where('seal1', out)` gives the place to tap.
- Face: rest is `mouthShut` (the smile). When the order is answered right show `rig.cell('mouth', 'mouthFlat')` with `eyesOpen`: the smile falls.
- Pictures a frame: 30 parts, 32 at the double blow, which is the whole limit of tests/rig.test.ts. Anything drawn on top (outline, heart, rings) must replace something, not come on top of a double blow.
- Phase 2: cell `outline` is made at a third of the sheet's scale and stands over idleA: scale 3 at the feet. rig.draw's alpha counts for props too, so draw her, lay the sand over her, then draw this cell yourself. `sandstone_glow` fits its own right edge: draw it twice side by side and move it sideways, 'lighter'.
- Break: the riddle lock on her belly is part of `body`, unsolved. The rings are cells for `rig.prop`: `ring1`, `ring2`, `ring3`, all at the same place (13.4 units above the joint of `body`), turned 48, -100 and 135 to start; at 0, 0, 0 they make one eye. Then `rig.prop('heart')`: the crystal on its stair, about 25 units high, joint in its middle.
- `sand` is one part with three jobs, written in the poses: a trickle at rest, her breath, sand from an ear when dizzy.
- Her right arm, right headdress slab and right paw are the left pictures with sx = -1 from the pose; keep that sign if you scale them.
- Open palm: cells `handL`, `handR`; the resting paw is `fistL`, `fistR`.
- Pictures again: render, bake (lays lock, tassels and claws on their neighbours), twins, outline, pack, each with scale 1.
