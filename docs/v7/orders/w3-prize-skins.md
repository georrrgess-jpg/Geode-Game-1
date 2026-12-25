# Work order W3 `prize-skins` (Blender, last in the render queue): four skins that are earned, not drawn

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; `/tmp/claude-0/s/834942362517/scratchpad/v7/orders/w1-skins-1.md` with `w1-skins-1.change.md` and
`/tmp/claude-0/s/834942362517/scratchpad/v7/orders/w2-skins-2.md` (method, owned-file pattern, the three rules, the checks). Look at the
finished wave 1 and 2 skins.
Needs merged first: `skins-2` (so the meta merge pattern exists). The pass and Titan code grant
these by id; you only make them and add catalog rows with their `source`.

## Files you own
`art/skins4.py` (new), `src/vault/skinMeta4.ts` (ask the lead to merge it in `skinArt.ts`),
`src/assets/skins/<id>*.webp` for your four ids, your four entries in `skinArt.ts` and `skinFx.ts`,
four rows appended to `src/vault/catalog.ts` with `source`.

## The four (ids are saved: never change them)
| Id | Name | Rarity | Source | Blurb | Design | Moving part | Impact |
|---|---|---|---|---|---|---|---|
| `compassrose` | Compass Rose | RARE | `pass` | It always points to the next place. | a brass and white enamel compass as the head, a red and blue needle under glass; the haft is a rolled map tied with ribbon | the needle swings and settles after each hit | a ring of compass points and paper scraps |
| `windchime` | Wind Chime | EPIC | `pass` | Every swing plays a different note. | five glass tubes in sea-green and white hanging from a carved wooden ring; the haft is a driftwood branch with a cord | the tubes sway and ring against each other | rings of light, one per tube, in a rising fan |
| `rocketfist` | Rocket Fist | LEGENDARY | `pass` | Three, two, one. | a white and lime toy rocket whose nose is a rounded fist, fins at the back, a porthole; the haft is the launch gantry | boosters fire on the swing and puff smoke at rest | a smoke ring, sparks and a small shock cone |
| `titanfist` | Titan Knuckle | LEGENDARY | `titan` | Given by the Titans to one who beat them all. | a great stone fist set with twelve small jewels in the Titans' colours, cracks glowing gold; the haft is a pillar of stacked rune stones | the jewels light one after another; dust falls from the knuckles | a ground crack with gold light and stone chips |
All original. Order of work: `titanfist`, `rocketfist`, `windchime`, `compassrose`.

## Report
As in the earlier skin orders.
