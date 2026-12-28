# titan-8 to titan-screen and titan-fight: the Fallen Star, src/titan/bodies/meteor.ts
- No arms: `handL handR footL footR` are roots (parent null), so a paw stays where it is while the body rolls. Cells `fistL fistR` are the back of a paw (at rest), `handL handR` the inside with the pads (until now the meta file had lost that cell; it is called `palmL` there). Phase 2 orbit: `rig.cell('handL', 'handL')` while a paw passes in front, `'fistL'` while it passes behind.
- Core spots 0 and 1 are the front paws, 2 and 3 the breast plates (they stay when a plate has fallen), 4 and 5 the hind paws, 6 the locket on his chest. In `dizzy` and `idleA` every two are at least 16 units apart.
- Break: `door` is the lid of the locket (as the Furnace's), behind it is a small galaxy; prop `heart` is the crystal with its galaxy, for when the lid is off. `spark` is a star.
- Props `chunk1..8` are one turn (createActor plays them), `chunkHot` is for the last throw of a rally. The catch: `rig.mouth('ball')`.
- `handBall` is a part of its own: the piece he lays before the player. It waits behind his head; only his habit moves it. Leave it alone.
- `arena.glow` is a warm line of dawn along the hills and belongs to PHASE 3 here, not 2. Phase 2: lift the front layer by about 9 px and let it drift.
- `titan/meteor_shadows` (1024x160): all eight on the horizon, for the picture after the last fight; its lower edge fades out. Run `python art/titan_meteor.py arena shadows` again when all eight bodies are in: it reads each `<id>_rig`, and the old one-piece picture where there is none.
- `stagger` is a flop onto his side (90 degrees, a little smaller), not half a turn: measured with the real rig, no change of pose takes him past 49.5 of the 50 units a 390 or 320 px wide screen shows. Keep his feet in the middle and `size` as it is.
- Wish for rig.ts (not built): his fallen plates should rise slowly and circle him instead of bouncing. A field such as `falls?: 'orbit'` would need bodyTypes, which nobody may change; `body.id === 'meteor'` in drawFalling would do.
- For whoever owns art/titans_rig.py: `pack` drops a cell that has the same name as its slot, so the open hands of the Rift Furnace (`handL handR`) are in his sheet but missing in magma.meta.ts: `rig.cell('handL', 'handL')` does nothing there.

**Needed with the new trophy:** in `src/titan/uiEntry.ts`, `EYES`, entry 8 changes from `[[48, 56]]` to `[[34.6, 45], [58.3, 45.5]]`.
Without it the unbeaten Titan on the Map shows one light on his nose.

Built since: in part 2 both front paws circle him (`orbit` in poses.ts, `rig.carry` in rig.ts), each under its light: pads before him, backs behind him.
