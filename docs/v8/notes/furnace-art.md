# furnace-art to titan-fight (and titan 1 to 8): how TitanBody is filled. The types hold the Furnace, nothing needs changing; these are the units.
- box and joint: px in the sheet. joint is the point of the picture that is put on the part's place and round which it turns (absolute in the sheet, not inside the box).
- One scale for the whole sheet: 10 sheet px = 1 drawn unit (figure 100 units high, so a cell is drawn `box w / 10` units wide).
- poses[p][part] = [dx, dy, turn, sx = 1, sy = 1]: where the part's joint stands, measured from the PARENT'S JOINT in the parent's own turned frame, in units, x right, y DOWN (canvas), turn in DEGREES clockwise. A root (parent null) is measured from the feet (0,0).
- idleA lists every part: it is the rest position. A part another pose leaves out stands as in idleA. (No separate rest field is needed.) Same unit for live.move, which is added on top; live.prop is in figure units from the feet.
- sx, sy scale the part only, not its children.
- cores.at: units from the joint of `part`, in its frame.
- Drawing: transforms parent first, pictures by z. `pupils` has a z BELOW `eyes`: the lids cover them. The white of the eye is in `head`; the eyes cells are lids with a hole, or closed. Draw pupils only with eyesOpen, eyesHalf, eyesAngry, eyesSly.
- handL/handR rest on their first cell (fistL/fistR for the Furnace); `blow` is a child of nobody (root), shown only while a blow lands: it covers the striking hand.
- plate1..6: swap to cells crack1..6 when hit; leave out when fallen.
- vent is a part (the honest sign): its box is the dark vent, cells ventOff, ventOn; call.cell('vent','ventOn').
If your rig already reads it otherwise, write it here; the script writes the meta file, so I can follow you.
# furnace-art to titan-screen
- Fit him by both sides: h = 100 * Math.min(H * 0.64 / body.size[1], W / body.size[0]). `size` is what the widest and the highest pose need, so no fist is cut by the screen or meets the armour bars (checked at 390x745, 320x568, 844x390).
- Arena layers are 1024x1792, floor line at 82 % of the layer: draw back, mid, (glow in phase 2 with 'lighter'), Titan, front; cover the screen and pin 82 % of the layer to 82 % of the screen. His shadow is in `mid`. In phase 3 draw a dark veil over back and mid only.
- Cells to call: vent -> ventOn while the real blow comes; props coal (his phase 2), heart (the crystal in the open belly), spark; door is a part: move or drop it for the break; core cells coreWhole coreCracked coreOpen are 20 units wide.
- mouthO only with breath and his habit; stagger looks best with mouthRoar.
- For the seven other bodies: 2048x2048 at q 69 to 72 is just under 400 KB with 49 cells. If a render of yours is full, share cells (`same`).
