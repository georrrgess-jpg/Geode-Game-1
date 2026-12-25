# Work order W2 `titan-art-b`: Titans 5, 6, 7, 8

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`, then `docs/DESIGN_V7.md` section 5.6 and
`/tmp/claude-0/s/834942362517/scratchpad/v7/orders/w1-titan-core.change.md` (a Titan is fought in three ranks).
Then look at `art/dig_bosses.py` and its pictures `src/assets/dig/boss-*.webp` (the nearest thing the
game has: creatures with faces built from rock, several poses from the same seeds), `art/rig.py`, and
`src/titan/data.ts` for the anchors.

## Goal
A Titan is the guardian of a place: a huge living geode with a face, a posture and a temper, wearing
its place. It is the picture a player would show a friend. It is NOT a big rock with eyes stuck on.
You render each Titan in three states plus a trophy. A screen builder will lay closing rings on its
weak spots, crack it open phase by phase and celebrate when it breaks.

Blender is limited to three builders at once on this machine. Start only when the lead says a
render slot is free, and until then build and pose geometry without rendering finals.

## Files you own
- `art/titans_b.py` (new). It imports `art/titans_lib.py`, which `titan-art-a` writes in its first 15
  minutes (scene reset and camera for the 768 frame, `socket(x, y, color, state)`, rock and crystal
  materials, `eye`, `brow`, `mouth` with the moods calm, hurt, dazed, the trophy plinth,
  `render(tier, state, preview=None)`, `overlay_anchors(tier)`). Until the lead says "titans_lib
  ready", model your bodies with your own throwaway camera. Do not edit the library.
- `src/assets/titan/{5,6,7,8}.webp`, `-hurt`, `-broken`, `trophy-{5,6,7,8}.webp`
Nothing else. No TypeScript. New files under `src/assets/titan/` need no registration.

## What to render, per Titan
| File | Size | What |
|---|---|---|
| `titan/<tier>.webp` | 768 x 768, alpha | calm and proud: the idle pose, eyes open, looking at the player |
| `titan/<tier>-hurt.webp` | 768 x 768, alpha | the same body and framing, flinching: eyes squeezed, mouth open, glowing cracks spreading from the weak spots, a few chips knocked loose |
| `titan/<tier>-broken.webp` | 768 x 768, alpha | beaten: the shell split wide, the great crystal heart shining out, the face dazed but friendly (spiral or star eyes, a crooked smile): a good loser, never gore |
| `titan/trophy-<tier>.webp` | 256 x 256, alpha | a small statue of the Titan's head on a round brass and teal plinth, for the Map card and the stage shelf |
Budgets: 110 KB each for the three big pictures, 16 KB a trophy (WebP, lower the quality in steps).
All three states are built from the same seeds and the same camera so they register exactly: the
screen cross-fades between them. Orthographic camera, slight tilt as the other creature renders, key
light warm from the upper left, cool rim on the right, the `rig` finish. The body fills the picture:
it reaches within 6% of the frame on at least three sides and nothing is cut by the frame.

## Weak spots (the contract with the game)
`src/titan/data.ts` gives each Titan seven anchors in unit picture coordinates (x right, y DOWN,
0..1 of the 768 px frame). At EACH anchor the model must have a visible weak spot: a round socket
about 0.11 of the picture width across, holding a cluster of glowing crystal in the place's colour,
set into the body like a jewel in armour. They must read as the same kind of thing on every Titan.
In `-hurt` the sockets are cracked and brighter; in `-broken` they are empty and dark.
The anchors are below. They are frozen: design the body so its anatomy puts something sensible there
(shoulders, belly plates, crown points, knees). If one anchor truly cannot sit on the body, write the
tier, the anchor index and the position you need in your report instead of moving it yourself.
Check: your script overlays seven numbered circles at the anchors on a preview; every circle must
sit on a socket.

## The look
- A character first: big readable eyes (each at least 7% of the picture width), brows, a mouth, and a
  clear posture (arms, fists, shoulders or a seated bulk). Readable as a creature at 96 px.
- Built from its place: the rock, the crystals and the dressing are that place's. The crystal colour
  of the weak spots and the heart is the place accent.
- Glossy, chunky, toy-like, like the game's bosses and buddies. No horror, no skulls, nothing that
  looks like a character from any film or game. Purple only on the Amethyst Titan's crystals.
- Menacing but lovable: the idle pose is proud and a little grumpy, never evil.

## Your Titans
| Tier | Id, name | Character | Place dressing | Accent | Anchors (x, y) |
|---|---|---|---|---|---|
| 5 | `frost`, The Glacier King | a wide, squat king of blue ice with a crown of icicles and a long zigzag beard of frost, small stern eyes under snowy brows, mittened fists on its hips | snow on the shoulders, an aurora glint inside the ice | cyan | (0.19,0.42) (0.29,0.72) (0.39,0.37) (0.5,0.77) (0.61,0.37) (0.71,0.72) (0.81,0.42): a W across the body, shoulders high and beard points low |
| 6 | `magma`, The Rift Furnace | a tall furnace golem of black obsidian plates with a grille mouth full of lava light, one big arm raised with a fist like an anvil, the other on its side | lava seams, smoke curl from a chimney horn, embers | orange | (0.42,0.2) (0.56,0.36) (0.43,0.53) (0.57,0.69) (0.43,0.85) (0.77,0.52) (0.24,0.68): a zigzag of vents down the body from forehead to foot, one on each arm |
| 7 | `royal`, The Crowned Vault | a pot-bellied strongbox monarch: a round vault door for a belly with a dial for a navel, a keyhole nose, a great gold crown, a haughty raised chin, short arms holding a sceptre | white marble and teal enamel with gold bands, coins at its feet | gold | (0.2,0.46) (0.3,0.27) (0.5,0.19) (0.7,0.27) (0.8,0.46) (0.5,0.5) (0.5,0.75): five jewels along the crown arc, the dial, and the belly lock |
| 8 | `meteor`, The Fallen Star | a charcoal iron meteor with one huge curious eye at its centre and a mane of frozen comet tails swept to one side, floating just off the ground with small pebble hands | teal and gold star-glow in the cracks, tiny orbiting stones | cyan and gold | (0.48,0.5) (0.29,0.39) (0.48,0.27) (0.69,0.36) (0.75,0.59) (0.62,0.78) (0.39,0.82): the eye socket rim at the centre, then a spiral outward |

## Working rules
- `/tmp/claude-0/s/834942362517/scratchpad/bpyenv/bin/python art/titans_b.py <tier> [state] --preview DIR`.
  Previews at 384 px with low samples into `/tmp/claude-0/s/834942362517/scratchpad/v7/titan-b/`; one final
  render per picture.
- Order of work: 5, 6, 7, 8. Finish a Titan completely (three states, trophy, anchor check) before the
  next. Four finished Titans beat eight half done.
- CHECKPOINT: tell the lead the path of your first idle preview with the anchor overlay, and go on.
- Look at every preview yourself at full size and at 96 px.
- If `/tmp/claude-0/s/834942362517/scratchpad/v7/titan-a/` already holds a preview, look at it and match its weight, eye style and finish.

## Report
Files with sizes; a contact sheet (idle, hurt, broken, trophy per Titan) saved as
`/tmp/claude-0/s/834942362517/scratchpad/v7/titan-b/sheet.png`; the anchor overlay per Titan; any anchor you
could not serve and the position you propose; render seconds per picture; what is not finished.
