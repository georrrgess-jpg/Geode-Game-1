# skins-5: Skins, lane 5: three Legendary, two Epic, one Rare, two Common

Batch B9. Heavy render order. Builds on: registry, skins-1. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 6 and 8 for this job, then this.

**Goal.** The last eight new skins, and better models for the weakest old ones.

**What the player feels:** 68. A full cabinet, and not one of them a filler.

## How a skin is made (same for every lane)
- **It is a hammer first.** A striking face, a collar and a haft with brass at both ends, readable at 60 px. Measured today: rubberduck, sandbucket, honeycomb and cactus do not read as hammers; honeycomb is a flat plate.
- **Materials** from the style guide: wood, brass, leather, stone, cut gems, glass. No plain plastic. Share: 45 % wood or stone, 30 % metal, 20 % gem, 5 % glow.
- **Scene code** in the lane's own script, using `skins_lib` helpers and the exporter of `art/skins.py`: parts the game moves are separate renders. Same frame, pivot and light as the old skins, key to fill 4:1.
- **Files:** `src/assets/skins/<id>_<part>.webp`, longest side 512 px at most, all parts of a skin at most 170 KB; a still `stills_<id>.webp`, 320 px, at most 24 KB; `src/vault/skins/<id>.meta.ts` from the exporter; `src/vault/skins/<id>.ts` by hand (the `SkinModule` of the registry). Nothing cut: 5.5 % margin.
- **Moving parts by rarity:** Common 2 parts and one small habit; Rare 3 and a short trail; Epic 4 and a full trail, six small crystals grow at a Perfect and shatter after 400 ms; Legendary 5 to 6, idle movement of its own, a gold ring and embers at a Perfect; Celestial 6 to 8, two depths, an aurora or star trail, its constellation flashes at a Perfect, `constellation` of 12 to 18 points.
- **Impact:** 1.15 s, drawn about the contact point in `unit` (the rock's radius). Its own thing flies: gears, petals, notes, never the white four-point star. At most 24 sprites, no canvas made, light at most 35 % and 0.5 of the rock wide.
- **What a skin may know:** `mood` from `_kit.ts` (`streak fine since blows perfects tint titans`), nothing else. Pick hues, eighth Perfects and flashes from it, in `draw` and in `impact`.
- **Voice:** set `voice` so the strike gets the right layer, `motes` for its opening scene.
- **Order for each skin:** block out, one 256 px picture, look, fix, 60 px and 230 px check, parts, module, next. About 10 minutes each: a good simple idea beats a rich muddled one.

## The eight
| id, name, blurb, rarity | Design | Trail, impact, habit |
|---|---|---|
| frostwyrm, Frost Wyrm, "Cold hands, older heart.", Legendary | a small dragon of blue ice coiled round a silver head, wings of frost lace, gold eyes | breath of frost along the seam of the rock; ice shards ring; tail coils, wings fold |
| emberbull, Ember Bull, "Red is a rumour.", Legendary | a bull's head of black iron with glowing seams, gold ring, short thick horns, steam | hooves of sparks in the swing; steam bursts; he snorts, the ring swings |
| goldcarousel, Gilded Carousel, "One more round.", Legendary | a tiny carousel as head: striped roof of enamel, six gold animals on poles, lights | it turns with every blow, faster in a streak; lights chase round; the animals rise and fall |
| geodeturtle, Geode Turtle, "Home is what you carry.", Epic | a turtle whose shell is an open geode, moss legs, brass saddle as collar | head tucks in at the blow; crystals in the shell light in turn; blinks slowly |
| icebear, Bear of the North, "Hugs hurt a little.", Epic | a white bear carved from pale stone, standing on a drum of blue ice, scarf | roar without sound, a ring of snow; paws; shakes himself |
| terrarium, Pocket Jungle, "Do not feed the fern.", Rare | a glass terrarium in a brass frame with ferns and a frog, cork end as the face | drops on the glass; leaves bend; the frog changes place. It is also the fixed prize of road level 44 |
| yarnball, Ball of Yarn, "Handle with kittens.", Common | a big ball of red wool on a wooden mallet, two needles through it | a loose thread draws the swing; it unrolls and rolls up |
| milkchurn, Milk Churn, "Fresh this morning.", Common | a dented tin churn with a brass lid on an ash haft | a splash of milk, the lid hops; it drips once |

## Old ones to model again, same id, same frame, same rarity
Measured as weak: `titanfist` (grey mush: make it a stone fist with one coloured gem per Titan on the knuckles, eight cells that light with the player's stage 3 wins), `honeycomb` (a flat plate: a real skep of straw with depth, two bees), `rollingpin` (turned walnut with brass ends, flour bag as collar), `sapphiretide` (a blob: a wave of cut glass with foam of pearls), `acorncap`, `driftwood`, `sandbucket` (tin and wood, a flag), `rocketfist` (brass and leather instead of plastic).
Nobody loses a skin; stars, favourites and ids stay. Each keeps its colour idea so that owners recognise it.

## Colours
Legendary: ice and silver with gold eyes; black iron and ember; cream, gold and teal enamel. Epic: moss and quartz; pale stone and ice blue. Rare: green and brass. Common: wool red, tin.

## Look at, to judge
1. A sheet of the lane's stills at 86 px on wood, in colour and in grey, among six old skins: can each be named by a stranger? Does a higher rarity look richer without reading its frame?
2. Each skin on the bench at rest, mid swing, and +0, +120, +400, +800 ms after a Perfect. The rock must stay visible.
3. Highlights: at most 8 % of pixels above 245. Dark side never black.

## If time runs short
In this order: frostwyrm, goldcarousel, emberbull, terrarium (a road prize), titanfist, geodeturtle, icebear, honeycomb, rollingpin, yarnball, milkchurn, the rest.

## Files
- Yours: art/skins9.py (new), and assets, module and meta files of frostwyrm, emberbull, goldcarousel, geodeturtle, icebear, terrarium, yarnball, milkchurn; new models under old ids listed below
- Not yours in this batch: icons-b: icons.ts.
- Beside you work: skins-4, icons-b. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/skins-5 S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-skins-5 --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
