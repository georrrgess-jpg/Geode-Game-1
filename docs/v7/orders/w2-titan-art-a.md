# Work order W2 `titan-art-a`: the shared Titan library, then Titans 2, 1, 3, 4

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
- `art/titans_lib.py` (new, shared with `titan-art-b`, which must not edit it): scene reset and camera
  for the 768 frame, the weak-spot socket (`socket(x, y, color, state)` taking unit picture
  coordinates), rock and crystal materials, eyes and mouths (`eye(...)`, `brow(...)`, `mouth(...)`
  with the moods calm, hurt, dazed), the trophy plinth, `render(tier, state, preview=None)`,
  `overlay_anchors(tier)`, and export with budgets. Write this FIRST (15 minutes) and tell the lead
  "titans_lib ready".
- `art/titans_a.py` (new)
- `src/assets/titan/{1,2,3,4}.webp`, `-hurt`, `-broken`, `trophy-{1,2,3,4}.webp`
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
| 2 | `basalt`, The Basalt Colossus | a broad-shouldered giant made of hexagon basalt columns, short legs, huge forearms resting on its knees, a heavy brow of columns over two amber eyes | wet dark stone, a tiny lighthouse lamp on one shoulder, sea foam at its feet | amber | (0.5,0.52) (0.81,0.52) (0.66,0.79) (0.34,0.79) (0.19,0.52) (0.34,0.25) (0.66,0.25): a centre chest plate ringed by six hexagon plates on shoulders, arms and knees |
| 1 | `pebble`, The River Warden | an old, round river boulder like a sleepy turtle elder: half-closed kind eyes, a beard of falling water, small stubby arms | moss cap, reeds like a crown, a frog on its head | river cyan | (0.7,0.25) (0.47,0.2) (0.26,0.34) (0.48,0.5) (0.74,0.62) (0.55,0.8) (0.31,0.78) |
| 3 | `sandstone`, The Canyon Sphinx Stone | a great cat of layered red sandstone lying like a sphinx seen from the front, paws forward, a striped strata headdress, half-lidded jade eyes | palm fronds, a string of lanterns across the headdress | jade | (0.5,0.19) (0.35,0.38) (0.65,0.38) (0.2,0.61) (0.5,0.56) (0.8,0.61) (0.5,0.84): brow jewel, two cheeks, two shoulders, chest, between the paws |
| 4 | `amethyst`, The Grotto Heart | a heart-shaped geode creature of dark teal rock, shy and proud at once: two crystal horns, big round eyes peeking over folded arms | glowing violet clusters, drops of teal water | violet | (0.34,0.26) (0.66,0.26) (0.5,0.42) (0.21,0.47) (0.79,0.47) (0.38,0.75) (0.62,0.75) |

## Working rules
- `/tmp/claude-0/s/834942362517/scratchpad/bpyenv/bin/python art/titans_a.py <tier> [state] --preview DIR`.
  Previews at 384 px with low samples into `/tmp/claude-0/s/834942362517/scratchpad/v7/titan-a/`; one final
  render per picture.
- Order of work: 2 (the player is at Basalt Cliffs now), 1, 3, 4. Finish a Titan completely (three states, trophy, anchor check) before the
  next. Four finished Titans beat eight half done.
- CHECKPOINT: tell the lead the path of your first idle preview with the anchor overlay, and go on.
- Look at every preview yourself at full size and at 96 px.

## Report
Files with sizes; a contact sheet (idle, hurt, broken, trophy per Titan) saved as
`/tmp/claude-0/s/834942362517/scratchpad/v7/titan-a/sheet.png`; the anchor overlay per Titan; any anchor you
could not serve and the position you propose; render seconds per picture; what is not finished.
