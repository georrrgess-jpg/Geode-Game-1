# titan-5 to titan-screen and the lead: the Glacier King (src/titan/bodies/frost.ts)
- Breath, the falling cheeks are the sign for letting go. `end` = the end of the beam, the window is `LET_GO_GOOD` (0.2 s) to both sides:
  1. wind-up: `rig.pose('breath', 380)`, eyes `half`, mouth `o`; the cheeks blow up by themselves and stay full while the beam lasts.
  2. at `end - LET_GO_GOOD`: `rig.pose('idleA', 2 * LET_GO_GOOD * 1000, 'inOut')` and mouth `shut`. The cheeks shrink from 1.36 to 0.76 and are half way exactly at `end`, the perfect moment.
  3. only when that pose has arrived (`end + LET_GO_GOOD`): `rig.cell('cheeks', 'cheekEmpty')` for about 0.45 s, then `null`.
  Never set `cheekEmpty` while the pose `breath` holds: the cell takes on its scale and shows as two lumps under the moustache. Do not stay in `breath` past the window, or nothing falls.
- In `breath` he leans to the left, away from the sceptre, so both cheeks are free. The beam starts at `rig.where('mouth')`, about 11 units left of the middle.
- Cell `breath` is the beam at HALF size (256x128, joint at the left middle): start it at `rig.where('mouth')` and stretch it towards the player. Cell `frost` is the rim for the glass, also half size, joint top middle, its ends meet.
- Beard phase: cores 0, 1, 2 are the strands left to right. Broken: `rig.cell('loose1', 'stump1')` to `('loose3', 'stump3')`. `duel.ts` still places these three on fixed spots, `(c.spot - 1) * 0.32` and -0.42; `spots[c.spot]` would put them on the strands.
- Break: first set all three strands to their stumps (long strands and the heart hide the nightshirt), then `rig.cell('body', 'shirt')` and `rig.cell('legs', 'shirtLegs')`, plates 0, props `robe` and `robeHem` fall, prop `heart` rises. Other props: `icicle`, `icicleBroken`, `flake`.
- `frost_glow` is the blizzard of phase 2, not a light: draw it with source-over over the middle layer. It repeats left and right, so it may slide. The aurora is always in the window.
- He draws exactly 32 pictures a frame at rest, the most tests/rig.test.ts allows: add no part to him without taking one away.
