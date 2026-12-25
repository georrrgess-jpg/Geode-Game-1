# Work order W3 `mythics` (Blender, after `places-c`, `rocks` and `crystals` have slots): the eight Mythic crystals as their own sculptures

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; in `/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`, `# audit:art`: "The 48 crystals are about 20
shapes recoloured, including the Mythic prizes", "Crystals carry odd pink, yellow and purple
patches", "Commons fill the frame while Mythics shrink inside their stands". Then `art/crystals.py`
and the sheets `/tmp/claude-0/s/834942362517/scratchpad/v7/audit/art/crystals1.png`, `crystals2.png`.
Needs merged first: nothing. Another builder writes `art/crystals2.py`; you alone edit
`art/crystals.py`.

## Files you own
`art/crystals.py`; `src/assets/crystal/<id>.webp` and `hero/<id>.webp` for the ids you re-render;
`src/render/crystalMeta.ts` (the script rewrites it: entries for crystals you did not touch must
stay byte for byte).

## What to make, in this order
1. The eight Mythics, each a sculpture nobody could mistake for another (today three are one star on
   one gold base and two are one crown): `galaxy-soul` a spiral galaxy held in a glass orb;
   `arctic-nova` an exploding snowflake of ice blades; `dawn-star` a sunrise fan of rays over a
   horizon bar; `solar-crown` a sun disc ringed with flames; `dusk-sovereign` an eclipse ring, deep
   blue-violet with a rose-gold edge (the one place violet belongs); `infernal-core` a cracked molten
   heart; `oasis-heart` a heart with a palm frond and a pool of light; `sovereign-prism` a sceptre
   topped by a prism. Base at most 20% of the height; the crystal fills 95% of the frame with
   floating parts breaking it.
2. The first crystals a player ever sees, cleaned of random facet patches and made to read as their
   names: `chalk-quartz` milky white, `smoky-quartz` brown-black and translucent, `ember-flint` a
   knapped leaf blade, then `moon-quartz` a crescent, `honey-calcite` a dripping comb, `desert-rose`
   petal blades, `gilt-calcite` stepped cubes.
Keep each crystal's catalog colours and its shape family (the live glints use the tips your script
writes). Previews to `/tmp/claude-0/s/834942362517/scratchpad/v7/mythics/`; one final each, small and hero where a hero exists.

## How to check
A before and after sheet at 128 px with black silhouettes: no two Mythics overlap more than 70%.
In the built game (`/tmp/claude-0/s/834942362517/scratchpad/v7/build-mythics`), a forced MYTHIC break at place 1 and place 8: the glints
sit on real tips.

## Report
Files and sizes; the sheet; overlap numbers; what is not finished.
