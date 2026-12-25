# Work order W2 `skins-2`: five more vault skins

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`, then the wave 1 order and its change note,
which hold every rule and the whole method: `orders/w1-skins-1.md` and `orders/w1-skins-1.change.md`
in the v7 scratch folder (same owned files, same seams, same checks, same three rules: main colour
outside hue 10 to 40, a silhouette nameable at 60 px, a haft that belongs to the theme). Read the
report of the `skins-1` builder if the lead gives it to you, and look at its finished skins in
`src/assets/skins/` so yours match them in size, light and finish. In
`/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`, `# audit:vault`: "Too much brown and orange", "Almost
every skin is the same shape" and the idea "Skins that react to how you play".

## Files you own
`art/skins3.py` (new; imports `skins_lib`, `hammers_lib`, `rig`; copy what you need from
`art/skins2.py`, do not edit it), `src/vault/skinMeta3.ts` (written by your script; ask the lead to
merge it in `skinArt.ts` beside `skinMeta2.ts`), `src/assets/skins/<id>*.webp` for your five ids,
your five entries in `src/vault/skinArt.ts` and `skinFx.ts`, five rows appended to
`src/vault/catalog.ts`. Blender: ask the lead for a render slot.

## The five skins (ids are saved: never change them)
| Id | Name | Rarity | Blurb (use as written) | Design | Moving part | Impact |
|---|---|---|---|---|---|---|
| `rubberduck` | Rubber Duck | COMMON | Squeaks on every hit. | a fat lemon-yellow bath duck as the head, orange beak forward, on a blue and white striped bath-brush handle | it squashes and wobbles after a swing | a squeak ring and soap bubbles |
| `boombox` | Boombox | RARE | Turn it up. | a hot pink and teal cassette player as the head, two speaker cones facing the strike, a chrome aerial; the haft is a coiled cable grip | the cones pump with the swing; equaliser bars flicker | sound-wave rings and music notes |
| `dragonfly` | Jade Dragonfly | EPIC | Glass wings, bamboo calm. | a jade-green dragonfly with a jewelled body perched across a bamboo haft; four clear glass wings form the head's silhouette | the wings beat slowly at rest and blur on the swing | a green shimmer fan and falling bamboo leaves |
| `sunscarab` | Sun Scarab | LEGENDARY | It opens its wings for a perfect hit. | a turquoise and gold beetle holding a small sun disc; the haft is a column of stacked sand-coloured rings with a turquoise band | the wing cases open on Perfect and Jackpot and close again; the disc glows | a burst of golden sand and a sun flare |
| `worldtree` | World Tree | CELESTIAL | A whole season in every swing. | a small living tree with a round glowing crown of leaves, roots twisting down to form the haft, fireflies in the branches | the crown's leaves turn from spring green to summer, autumn gold and winter white as the streak climbs (four tints of one crown picture), fireflies circle | a ring of leaves in the crown's current colour and a soft green light |
All original designs, no likeness to any character from a game or film.
Order of work: `worldtree`, `sunscarab`, `dragonfly`, `boombox`, `rubberduck`. Finish fewer skins
fully rather than five half done; leave unfinished ids out of the catalog.

## Report
As in the wave 1 order: finished skins, sizes, pictures (carousel card, at rest on the stage, three
swing frames, the 60 px black silhouette sheet), the average hue of each body, tests, lines changed
outside your files.
