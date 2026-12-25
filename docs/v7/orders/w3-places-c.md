# Work order W3 `places-c` (Blender, can start as soon as a render slot is free): backdrops for places 9 to 12

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; `docs/DESIGN_V7.md` section 5.2; the wave 1 order
`/tmp/claude-0/s/834942362517/scratchpad/v7/orders/w1-places-a.md` (the whole method and "The look" rules apply to you word for word);
`/tmp/claude-0/s/834942362517/scratchpad/v7/orders/w3-content.md` (your four scenes, landmarks, awnings). Then `art/places_lib.py` and
one finished scene in `art/places_a.py`, and look at the eight finished backs in
`src/assets/place/`: yours must be the same family and as good as the best of them.
Needs merged first: wave 1 `places-a` (the library). Nothing else.

## Files you own
`art/places_c.py` (new, imports `places_lib`; do not edit the library), `src/assets/place/9-back.webp`
.. `12-back.webp` and `9-front.webp` .. `12-front.webp`. No TypeScript.

## What to make
Four backs (780 x 840, at most 110 KB) and four fronts (780 x 260, at most 45 KB) for Coral Lagoon,
Glowcap Hollow, Storm Spire and Prism Sanctum, to the composition contract: awning rows 0 to 110,
landmark at (172, 300) radius 95, quiet zone x 235 to 545 and y 250 to 640, lamp zone (620, 215)
radius 80, horizon y 470 to 520, ground only below y 600, front dressing only in x 0 to 150 and 630
to 780. These are the last places of the game: each should feel more wondrous than the one before,
and none may look like places 1 to 8 (Coral Lagoon is not Riverbank; Glowcap Hollow is not the
Amethyst Grotto: green glow, warm dusk, no violet; Prism Sanctum is bright ivory and rose, the only
light place in the set, so its quiet zone is a shaded wall, value still 25 to 45%).
Order of work: 9, 10, 11, 12. Previews (390 x 420, 12 samples) to `/tmp/claude-0/s/834942362517/scratchpad/v7/places-c/`; one final each.
CHECKPOINT: give the lead the path of your first preview of place 9 and go on.

## How to check
`check(tier)` passes for each; a contact sheet of all twelve backs (the eight existing and your four)
at 195 x 210 saved as `/tmp/claude-0/s/834942362517/scratchpad/v7/places-c/sheet12.png`: twelve different places, one family.

## Report
Files and sizes; the sheet; `check` output; render seconds; what is not finished.
