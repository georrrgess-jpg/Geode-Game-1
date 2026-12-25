# Work order W1 `skins-1`: six new Treasure Vault hammer skins

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`, then `docs/DESIGN_V7.md` section 5.8.
Then study how one existing skin of each kind is made from end to end before writing anything:
`art/skins.py` (header, `head()`, one COMMON such as `copperkettle`, one with moving parts such as
`koilantern` or `phoenix`), `art/skins_lib.py`, `art/hammers_lib.py`, the generated
`src/vault/skinMeta.ts`, and in `src/vault/skinArt.ts` how a skin's parts are animated and how
`drawStageHammer`, `drawSkinImpact` and `drawSkinPortrait` use them; `src/vault/skinFx.ts` for the
per-skin impact effects. Look at the vault picture `/tmp/claude-0/s/834942362517/scratchpad/v7/tour/mid/12-vault.png`
and the audit pictures in `/tmp/claude-0/s/834942362517/scratchpad/v7/audit/vault/` to see the size skins are seen at.

## Goal
The vault grows from 15 to 21 skins in this wave. Each new skin must be as good as the best existing
one of its rarity: a clear silhouette at 60 px, a living detail on the stage, and its own impact.

## Files you own
- `art/skins2.py` (new). It imports `skins_lib`, `hammers_lib` and `rig`. Do NOT edit `art/skins.py`
  or `art/skins_lib.py`; if you need a changed helper, copy it into `skins2.py`.
- `src/vault/skinMeta2.ts` (written by your script; it exists with an empty `SKIN_META_2`, and
  `skinArt.ts` already merges it: keep that export name and the entry shape of `skinMeta.ts`).
- `src/assets/skins/<id>*.webp` for your six ids only.
- Seams: in `src/vault/skinArt.ts` and `src/vault/skinFx.ts` add entries for your six ids only, in the
  same tables and style as the existing skins; in `src/vault/catalog.ts` append six rows after
  `starheart` and correct the comment that says fifteen. Nothing else in those files.
- `tests/vault.test.ts`: only if a test counts skins; change the count, nothing more.

## The six skins (ids are saved: never change them)
| Id | Name | Rarity | Blurb (use as written) | Design | Moving part on stage | Impact |
|---|---|---|---|---|---|---|
| `acorncap` | Acorn Knocker | COMMON | A fat oak nut on a twig. | glossy brown acorn head with a knobbly cap, twig haft with one green leaf | the leaf flutters | a few leaves and bark chips |
| `sandbucket` | Beach Bucket | COMMON | Packed with wet sand. | bright red toy bucket full of sand as the head, striped spade handle as the haft, a tiny shell | none (commons may be still) | a puff of sand and one shell |
| `honeycomb` | Honey Hive | RARE | The bees hum along. | golden hexagon comb block dripping honey, honey-dipper haft | two small bees circle the head | honey drops and a ring of hexagons |
| `paperlantern` | Festival Lantern | RARE | It glows a little brighter on a streak. | round red and cream paper lantern with brass caps and a tassel, bamboo haft | tassel sways, inner glow breathes | paper confetti in red, cream and gold |
| `cactusbloom` | Cactus Bloom | EPIC | Prickly, proud and in flower. | barrel cactus in a terracotta pot as the head, pink flowers on top, rope-bound haft | flowers open and close slowly, one petal falls now and then | pink petals and a green shock ring |
| `dragonkiln` | Dragon Kiln | LEGENDARY | A sleepy clay dragon keeps the fire. | a small round brick kiln as the head with a fat glazed-teal dragon curled round it, tail down the haft, fire glowing in the kiln mouth | the dragon blinks and puffs a small flame, fire flickers | a breath of flame along the strike and glowing brick sparks |

All original designs: no likeness to any character from a game or film. The dragon is a round,
friendly pottery figure of our own.

## Rules for the art
- Same frame, sizes, lighting and finish as the existing skins (take them from `skins_lib`), so the
  new ones sit in the same carousel without looking different. Parts that move are separate renders
  on the shared frame, exactly as the existing animated skins do.
- Rarity must be readable from the object: commons plain and honest, rares with one clever touch,
  the epic with rich material and a moving part, the legendary with a creature and light.
- Each skin's files together stay under 80 KB.
- Blender: `/tmp/claude-0/s/834942362517/scratchpad/bpyenv/bin/python art/skins2.py <id> --samples N`, scratch in
  `/tmp/claude-0/s/834942362517/scratchpad/v7/skins2/` (set `SKIN_SCRATCH`). Up to three builders render at once on
  four cores: iterate with small low-sample previews, final once per skin.
- Order of work: `dragonkiln`, `honeycomb`, `cactusbloom`, `paperlantern`, `acorncap`, `sandbucket`.
  If time runs short, finish fewer skins fully rather than six half done, and leave unfinished ids out
  of the catalog.
- The game must work with a skin's pictures missing: check what the existing skins fall back to and
  make sure yours do the same.

## How to check
- `npx tsc --noEmit` and `npx vitest run tests/vault.test.ts` pass (then the whole `npx vitest run`).
- Look at each finished render yourself at full size and at 60 px.
- Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-skins`, serve it, and for each skin take: the vault
  carousel card, the hammer at rest on the stage, and three frames of a swing with its impact (the
  scripts in `audit/vault/stage.cjs` show how a skin is forced on). Compare with `stage-driftwood.png`
  and `stage-copperkettle.png` beside them for size and brightness.
- The vault odds table still adds to 100% and shows the same rarity odds as before.

## Report
Which skins are finished; file sizes per skin; the picture paths; test results; anything you changed
outside your own files (exact lines); what is left.

---
**The change below came after the order was first given. Where it differs, it wins. If you find work built to the older text, bring it in line.**

# Change to work order `skins-1` (from the director, after the vault review). This replaces the parts named.

Reason: the review measured that 10 of the 15 existing skins are orange-brown on an orange-brown
bench, most are "a barrel or disc on the same wrapped stick", and my list repeated ideas already in
the vault. Whatever you have already modelled, bring it in line with the three rules below before
going on. If `paperlantern` is not finished, drop it.

## 1. The list (replaces the table row for `paperlantern`; the other five ids stay)
`paperlantern` is CUT (a second lantern beside Koi Lantern). Its place is taken by:

| Id | Name | Rarity | Blurb (use as written) | Design | Moving part on stage | Impact |
|---|---|---|---|---|---|---|
| `bubblegum` | Bubblegum Machine | RARE | A penny a ball. Mind the glass. | a round glass dome full of bright gumballs on a hot pink enamel base with a chrome coin slot; the haft is a striped candy stick | the gumballs jostle and settle after each swing | gumballs burst out and bounce, a pink shock ring |

If `paperlantern` is already finished and good, tell the lead instead of deleting it; do not put it
in the catalog.

## 2. Three rules for every skin (add to "Rules for the art")
- **Colour.** No new skin may have its main colour between orange and brown (hue 10 to 40). One
  dominant saturated colour each, from the ones the vault lacks:
  `acorncap` fresh leaf green (a young green acorn with a pale cap, not a brown one);
  `sandbucket` turquoise bucket with a lemon spade (not red: red sits too close to the bench);
  `honeycomb` lemon yellow comb with white wax caps, honey kept to small drips;
  `bubblegum` hot pink; `cactusbloom` deep green with pink flowers in a WHITE glazed pot (not
  terracotta); `dragonkiln` the dragon is the main mass and is glossy teal with a cream belly, the
  kiln is white glazed brick with a small fire mouth.
  Check: average the opaque pixels of the finished body picture; the hue must be outside 10 to 40.
- **Silhouette.** Filled with black at 60 px, the skin must be nameable ("an acorn", "a bucket and
  spade", "a gumball machine", "a cactus in a pot", "a dragon"). Save that black sheet with your
  pictures.
- **Haft.** No stock coil-wound grip with rings and a pointed pommel. The haft belongs to the theme:
  a twig with a leaf, the toy spade's handle, a honey dipper, a candy stick, a knotted rope, the
  dragon's own tail.

## 3. Order of work (replaces the old order)
`dragonkiln`, `honeycomb`, `bubblegum`, `cactusbloom`, `acorncap`, `sandbucket`.
