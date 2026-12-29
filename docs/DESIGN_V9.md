# Version 9: the beautiful update

Read `docs/v8/BRIEF.md` (hard rules, machine) and `docs/v8/BUILDER.md` first; both still hold. Older designs hold where this page says nothing.
The player's wishes for this version, in their words, shortened; every line is a promise:
1. Significant improvements to the look of the geodes, the crystals and the hammers.
2. Animations more visually appealing and better.
3. The skins menu becomes a part of the hammers menu; the presentation of the skins significantly better.
4. The Vault drastically better: more appealing, more detailed, premium.
5. Very high quality skins for the buddies, really appealing, with excellent animations: an excellent reward.
Quality before quantity. A thing that is only "a bit better" than version 8 does not count: put before and after side by side, a player must see the
difference at once at 390x745.

## 1. One look
Warm gem workshop as before: glossy 3D, key light upper left, warm rim light right, dark thin contour. New in version 9, for every render:
- **Materials that hold up at three times the size.** No smooth plastic. Stone has grain, pits, chipped edges and dust in the hollows; metal has a cast body,
  polished edges, fine engraving, a darker patina in the grooves; wood has fibre; leather has stitches.
- **Gems are real gems.** Glass with a true index of refraction in Cycles (1.55 to 2.4), coloured by volume absorption and not by paint; bevelled facets that
  catch light; darker heart, bright tips; a few inclusions; a second light behind so that they glow from inside. Never flat colour per facet.
- **Contrast.** Darkest dark next to brightest light at the focal point. One hero, calm surroundings.
- Same frames, pivots, sizes and names as the picture that is replaced, unless your order says otherwise. After new pictures:
  `python art/sprite_bounds.py`; after rocks also `python3 tools/v8/rock-hearts.py`; after hammer skins `node tools/v8/skin-bounds.cjs`.

## 2. Geodes (rock-a, rock-b, break)
Nine rocks, each a mineral one would pick up: Riverbank with real moss fibre, tiny ferns and wet pebbles; Basalt with columns and purple druse; Sandstone with
eroded layers and desert varnish; Amethyst cave rock; blue ice with trapped bubbles and frost; Magma with a crust that glows from below; Royal with inlaid gold and
marble; Meteor with a fusion crust and thumb prints; Lagoon with coral, shells and wet shine. The **cut half and the bowl** are the reward of every single tap: wafer-thin
agate bands with changing colour, a sugar of tiny crystals, then real six-sided crystals of different size pointing to the centre, light deep inside.
**The break** is readable in three beats: the hit (a flash, a ring of dust, the crack runs), the opening (the rock parts in two clean halves that turn their glittering inside to the
player and settle left and right on the cradle, the shell crumbles only at the edge), the gift (the crystal rises out of the light in the middle, turns once, catches the light, stands).
Today splinters cover the rock and the crystal; from now on the find is always free and in front. Each rarity adds something of its own and lasts as long as today.

## 3. Crystals (gem-a, gem-b)
All 54 again as true gems on carved stands that belong to their place, larger pictures (384 px; heroes as they are used today). Each keeps its name, silhouette and main colour, so that nobody
loses "their" crystal. In motion: a light that wanders through the gem, a spark that jumps from facet to facet, caustics on the stand (two or three small shared pictures, no filter).

## 4. Hammers (smith, swing)
The five hammers of Power and the ten for gems again with the finest detail of the game: engraved faces, inlays, worn edges, gems of section 1, a haft one wants to hold; each step of Power visibly
more precious. Their turning sheets stay 16 pictures, sharper. **The swing**: lift with weight, a held breath, a fast smear with the metal's own light, a heavy stop with a small bounce,
sparks in the hammer's own character. Each of the ten gem hammers has one sign of its own on the hit. The tap must feel as quick as today: the moment of contact does not move.

## 5. The Hammers page with Skins (armory)
One page "Hammers" with two parts, **Hammers | Skins**, and one large stage above both that always shows what the player will hold: the hammer in the worn skin.
- The stage: the upper 45 % of the page, a real room with depth. The chosen hammer or skin stands large in a pool of light in its rarity's colour, breathes with its own idle animation, can be turned by a
  drag where a turning sheet exists, and "Try" strikes a small rock right there. Name, rarity and stars stand on a brass plate under it.
- Skins part: large collector cards, two to a row (three from 430 px), the hammer bigger than its frame, a frame and a background of its own for each rarity: Common walnut, Rare blue glass, Epic violet
  gem, Legendary gold with rays, Celestial night sky with moving stars, Primordial red gold with living light. Rare and up have a light that moves over them (only the cards in view).
  Chips to filter: Owned, All, each rarity. Missing skins show as a dark silhouette with a lit edge and the way to get them. One tap shows it on the stage, one button puts it on. The worn one is always first.
- The rack of hammers stays as clear as it is. What a hammer does (perk, gems) and what a skin does (looks only) is said in one short line each.
- The Vault keeps a button "Your skins" that leads here; every "Use it" after an opening still works at once. All other ways into the old page lead here. Dust and crafting live here.
- iPhone rule: a button that holds a picture needs `align-items: stretch` (see "Newest on the link" in `docs/V8_STATUS.md`).

## 6. The Vault (vault-room, vault-show)
A treasure chamber one is proud to enter. **The page**: a rendered deep room in three layers that shift slightly (a carved stone arch and brass columns in front, the round door in the middle, a glimpse of gold light and gems through its
seams, dust in the light). The door: a machine of polished brass, dark steel, emerald enamel and jewels, with rings, bolts, a turning wheel and a keyhole of their own as moving parts; it wakes when keys are there and rests when not.
Below: how many keys, Open 1, Open 10, the next key, the guarantee, the buddy capsule (section 7), all on brass and felt and not on bare brown.
**The opening**: the key flies in and turns, the rings run against each other, the bolts draw back one after the other, the door swings open towards the player with weight, light floods out in the colour of
what is coming, the camera goes in, and the rarity's own scene begins without a cut. 2.5 to 3 s, a tap jumps ahead. Every rarity's scene gets a better entrance and a better last picture: the skin large, on a pedestal in a hall, its card
turning over once. Clear steps upward from Common to Primordial. No canvas made in motion; paint budgets of `docs/V8_STATUS.md` stay.

## 7. Buddy skins (wardrobe, dress-a to dress-d)
Twenty whole new looks for the 17 buddies: new pictures of every part, own colours, own materials, own idle and trick, own strike effect, own unlock scene. Not a recolour: from three metres away one sees another figure, and still knows who it is.
**How they are earned** (no new currency, no change of any odds): the Vault's **buddy capsule**. Each open fills it by one; it is full after 5 opens the first time and after every 20 from then on. A full capsule opens at a tap and
offers three skins; the player picks one. Offered first are skins of buddies one owns; which three is fixed by a seed in the save, no reload changes it. The three Primordial ones never lie in a capsule, they are won by a feat that is
written on their card: 24 Titan stars, all nine places reached, all 54 crystals found. Old saves start with an empty capsule that needs 5 opens. When all are owned the capsule gives 40 gems.
**Wearing**: on the Buddies page the buddy's looks stand under it; one tap puts one on, for free, always. The worn look is seen everywhere: bench, title, portraits, fights, hatch replay stays as it was.

### The seam (made by `wardrobe` first, dress teams may start modelling at once)
```ts
// src/buddy/skins/<id>.ts, default export, found by itself like src/buddy/cast/*.ts
export interface BuddySkin {
  id: string;            // 'pip-royal' is NOT allowed: letters only, no buddy's id, for example 'clockprince'
  buddy: BuddyId;
  name: string; blurb: string;
  rarity: 'EPIC' | 'LEGENDARY' | 'CELESTIAL' | 'PRIMORDIAL';
  feat?: 'stars24' | 'places9' | 'crystals54';
  module: BuddyModule;   // id = the skin's id, pack = 'buddy-<id>', pictures art buddy/<id>_<part>.webp with a <id>_still like every buddy; same foot line, same size, tip and tool grip as the buddy
  /** Drawn at the rock when its tool lands, under 0.7 s, at most one screen of paint. */
  strike?(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, r: number): void;
  /** Its unlock scene, 4 to 7 s, built like a hatch scene. */
  debut: BuddyModule['hatch'];
}
```
`module.hatch` is the same object as `debut`. Pictures of one skin together at most 230 KB.

### The twenty
| Team | Skin | Buddy | Rarity | Idea |
|---|---|---|---|---|
| dress-a | `clockprince` The Clockwork Prince | pip | Legendary | midnight enamel, gold escapement crown, a cape of tiny gears, a ruby heart that ticks |
| dress-a | `firstspark` First Spark | pip | Primordial, stars24 | white gold and living red light, a halo of floating cogs, sparks that draw constellations |
| dress-a | `deepdiver` Deep Diver | sprocket | Epic | brass diving helmet with a lit porthole, bubbles, a small octopus friend |
| dress-a | `rosequartz` Rose Queen | sprite | Celestial | wings of cut rose quartz, petal gown, petals that turn to light |
| dress-a | `sungolem` Sun Temple Golem | golem | Legendary | sandstone and gold plates, a sun disc behind the head, glyphs that light up in turn |
| dress-b | `moonballerina` Moonlight Dancer | button | Legendary | silver music-box figure, moonstone tutu, a pirouette trick |
| dress-b | `mushroomking` Mushroom King | mossy | Epic | red cap crown, velvet moss cloak, glowing spores |
| dress-b | `dragonsmith` Dragon Smith | flint | Legendary | horned mask, scaled apron, breath of embers |
| dress-b | `admiral` Star Admiral | barnaby | Epic | navy coat, epaulettes, a tiny ship that sails around him |
| dress-b | `phantomquill` The Night Writer | quill | Celestial | ink black and starlight, script that floats and fades |
| dress-c | `lanternmoth` Lantern Moth | lamplighter | Epic | paper lantern body, moth wings, warm fireflies |
| dress-c | `stormwing` Stormwing | gearwing | Legendary | thunder blue and copper, wings with lightning in the glass |
| dress-c | `nutcracker` The Grand Marshal | automaton | Epic | lacquered parade uniform, plume, snow of gold leaf |
| dress-c | `solarfox` Solar Fox | prismfox | Celestial | corona tails, eclipse mask, a sunrise on every hit |
| dress-c | `aurorakit` Aurora Kit | frostkit | Legendary | ice clear as glass, aurora ribbons for a tail |
| dress-d | `phoenixpup` Phoenix Pup | emberpup | Celestial | feathered ears and tail of fire, rises from ash |
| dress-d | `crystalmole` Crystal King | delver | Legendary | geode-shell armour, amethyst crown, a cart full of gems |
| dress-d | `worldturtle` The Floating Isle | atlas | Primordial, places9 | an island in the clouds with a waterfall, a temple and a small sun that circles it |
| dress-d | `voidfox` Fox of a Thousand Gems | prismfox | Primordial, crystals54 | a night body full of cut gems, nine tails, each hit a different gem colour |
| dress-d | `snowglobesprocket` Snow Globe | sprocket | Epic | a glass dome with a snowing village inside |

## 8. Files, so that nobody meets
| Team | Owns |
|---|---|
| rock-a | places 1 to 5: `art/geodes9.py` (new), `src/assets/geode/[1-5]-*` |
| rock-b | places 6 to 9: `art/geodes9b.py` (new), `src/assets/geode/[6-9]-*`; may import from rock-a's script once it is pushed |
| break | `src/render/geodeRenderer.ts`, `geodeSprites.ts`, `geodeRarity.ts`, `geodeShell.ts`, `fxBreak.ts`, `fxReveal.ts`, `fxRarity.ts`, `fxShowcase.ts` |
| gem-a | crystals of places 1 to 5: `art/crystals9.py`; `src/render/crystalArt.ts`, `crystalMeta.ts` |
| gem-b | crystals of places 6 to 9: `art/crystals9b.py`; the Crystals page `src/ui/shelfCase.ts`, `sheetShelf.ts`, `shelf.css`, `src/assets/crystal/cabinet_*` |
| smith | `art/hammers9.py`, `src/assets/hammer/*` except `shop_*`, `src/render/hammerDesigns.ts`, `hammerSheets.ts` |
| swing | `src/render/hammerSwing.ts`, `hammerRenderer.ts`, `hammerElement.ts`, `hammerAside.ts`, `fxImpact.ts`, `fxPerk.ts`, `src/ui/evolve.ts`, `forge.ts`, `src/vault/skinFx.ts` |
| armory | `src/ui/sheetShop.ts`, `shop.css`, `hammerStand.ts`, `src/vault/skinsPage.ts`, `tryOut.ts`, `tryFit.ts`, new files `src/ui/armory*`, `src/assets/hammer/shop_*`, `src/assets/vault/frame-*` |
| vault-room | `src/vault/openPage.ts`, `ui.ts`, `vault.css`, `uiArt.ts`, `src/assets/vault/*` except `frame-*` and `roll_*`, `art/vault9.py` |
| vault-show | `src/vault/uiOpening.ts`, `opening.css`, `src/vault/scenes/*`, `src/assets/vault/roll_*`, `src/assets/scene/*`, `art/vault_show9.py` |
| wardrobe | `src/buddy/*.ts`, `src/buddy/skins/types.ts` and `index.ts`, `src/ui/sheetBuddies.ts`, `buddies.css`, `src/render/buddyStage.ts`, `buddyArt.ts`, the capsule (`src/vault/capsule*.ts`), saves (`src/save/`, `src/shared/types.ts`), `src/game/engine.ts` |
| dress-a to d | `src/buddy/skins/<their ids>.ts`, `src/assets/buddy/<their ids>_*`, `art/buddyskin_a.py` to `_d.py` |
Shared files outside the list (`hud.ts`, `chrome.css`, `main.ts`, `sound.ts`, `types.ts`): small edits at the seam, said in the report. New files are welcome where a file would become large.
Limits for all together: 480 files in a build (436 today; the twenty buddy skins take 20), 72 MB (58 today: rocks +2, crystals +2.5, hammers +2, buddy skins +4.5, Vault +1.5), page 6 MB (3.7 today).

## 9. Clock (UTC, 29 December)
First push of anything that is already better by 21:00, further pushes whenever something is finished and green. Joined test 21:15. Critics 21:30. Last push 22:35. Nothing after that comes into this version.
