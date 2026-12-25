# Work order W3 `crystals` (Blender, can start as soon as a render slot is free): the 24 crystals of places 9 to 12

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; `/tmp/claude-0/s/834942362517/scratchpad/v7/orders/w3-content.md` (the 24 names, colours and shapes); in
`/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`, `# audit:art`: "The 48 crystals are about 20 shapes recoloured", "Crystals carry
odd pink, yellow and purple patches", "Commons fill the frame while Mythics shrink inside their
stands". Then `art/crystals.py` (how a specimen is built, lit and finished, and how
`src/render/crystalMeta.ts` gets the tip positions) and the sheets `/tmp/claude-0/s/834942362517/scratchpad/v7/audit/art/crystals1.png`
and `crystals2.png`.
Needs merged first: nothing. Another builder (`mythics`) is editing `art/crystals.py` at the same
time: do not edit that file.

## Files you own
`art/crystals2.py` (new; imports what it needs from `crystals.py`, and holds the table of the 24 as
its own data, copied from the content file, because the game's catalog does not list them yet);
`src/assets/crystal/<id>.webp` (256 px) for the 24 and `src/assets/crystal/hero/<id>.webp` (560 px)
for the eight Epic and Mythic ones; `src/render/crystalMeta2.ts` (tip positions, same shape as
`crystalMeta.ts`; `w3-world` merges it).

## What to make
Twenty-four specimens that are 24 different things. The shape column is only the family the game's
live glints expect; within it every crystal gets its own habit: Sea Glass a frosted tumbled shard,
Coral Branch a branching red tree, Pearl Moon a pearl in an open shell, Tide Queen a crown of wave
crests round an aqua heart; Lumen Cap a glowing glass mushroom, Spore Lantern a cluster of hanging
bulbs, Elder Bloom an opening flower of lime crystal petals; Bolt Citrine a zigzag bolt, Thunder
Opal a storm inside a sphere, Tempest Eye a ringed eye of cyan and gold; Pale Spectra a clear point
with a rainbow inside, Twilight Tanzanite a tall blue blade pair, Heart of Light a white faceted
heart with rose fire.
Rules from the review: one mineral, one deep base colour, a lighter tip, one broad highlight, inner
glow, thin bright edges; no random coloured patches on facets (only the opals shift hue); the base
is at most 20% of the picture height; the crystal fills about 60% of the frame for commons, 70%
rares, 80% epics, 95% Mythics with floating parts breaking the frame; an 8% safe margin otherwise.
Order of work: the four Mythics, the four Epics, then rares and commons, place 9 first. Previews to
`/tmp/claude-0/s/834942362517/scratchpad/v7/crystals2/`.

## How to check
A sheet of the 24 at 128 px with black silhouettes beside them: no two outlines overlap more than
80% (the review measured 95 to 100% between old pairs); each file under 45 KB, heroes under 90 KB.

## Report
Files and sizes; the sheet; the overlap numbers; what is not finished.
