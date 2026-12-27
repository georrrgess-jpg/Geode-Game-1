# skins-3: Skins, lane 3: one Celestial, two Legendary, three Epic, two Rare, one Common

Batch B8. Heavy render order. Builds on: registry, skins-1. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 6 and 8 for this job, then this.

**Goal.** Nine new skins, among them an hourglass of worlds, a thunder ram and a jade lion.

**What the player feels:** the drawer is not empty yet, and the next one could be the ram.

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

## The nine
| id, name, blurb, rarity | Design | Trail, impact, habit |
|---|---|---|
| timeglass, Glass of Ages, "It has your name in it. Somewhere.", Celestial | an hourglass of white gold laid across as the head: in one bulb a tiny day, in the other a tiny night; sand of stars runs between; the caps are the faces | the sand turns round at every blow; at a Perfect all of it stops for 200 ms and its constellation shows; a small moon and sun circle |
| thunderram, Thunder Ram, "Knock first. Then thunder.", Legendary | a ram's head in dark bronze with great coiled horns of pale stone, gold bell at the neck; the brow is the face | bolts of pale gold run along the horns; rolling clouds; he snorts, ears twitch |
| jadelion, Jade Lion, "Good luck has teeth.", Legendary | a guardian lion of green jade on a red lacquer block, paw on a gold ball with a gem | the ball rolls out and back; jade chips and a gold ring; mane sways, one eye winks |
| rosewindow, Rose Window, "Morning in nine colours.", Epic | a round window of coloured glass set in a stone hammer head, oak haft with iron | coloured light falls on the bench as a pattern; panes glow in turn; at a Perfect the pattern blooms |
| coralcrown, Reef Crown, "The tide brought it back.", Epic | living coral grown round a brass anchor head, anemones, a pearl, a small fish that hides | fish and bubbles; coral tips glow; anemones close at the blow. It is also the fixed prize of road level 53 |
| gargoyle, Rooftop Gargoyle, "He has seen worse.", Epic | a grumpy stone gargoyle crouched on a gothic block, wings folded, lead gutter as collar | wings half open; slate chips and one bat of dust; yawns, rain drips from his nose |
| gramophone, Parlour Horn, "Requests are ignored.", Rare | a brass horn on a walnut box, needle and disc; the box is the face | notes in brass; horn quivers; disc turns |
| windmill, Old Windmill, "Fair wind, flat stones.", Rare | a small mill of whitewashed boards, sails turn, a brass weather vane | sails spin up at the blow; flour and grain; vane follows the swing |
| cobbler, Cobbler's Boot, "Walks like it talks.", Common | an old leather boot nailed to a wooden last, brass eyelets, red laces | leather scraps and three nails; the sole flaps |

## Colours
Celestial starlight on deep blue, white gold. Legendary: dark bronze and pale gold; jade green and lacquer red. Epic: stained glass, coral and teal, slate with moss. Rare: walnut, whitewash, steel blue. Common: honest leather, no gem.
If `titanfist` or `honeycomb` still look weak next to these (grey mush; a flat plate) and you have 10 minutes left: a new model under the same id, same frame.

## Look at, to judge
1. A sheet of the lane's stills at 86 px on wood, in colour and in grey, among six old skins: can each be named by a stranger? Does a higher rarity look richer without reading its frame?
2. Each skin on the bench at rest, mid swing, and +0, +120, +400, +800 ms after a Perfect. The rock must stay visible.
3. Highlights: at most 8 % of pixels above 245. Dark side never black.

## If time runs short
In this order: thunderram, jadelion, timeglass, coralcrown (a road prize), rosewindow, gargoyle, windmill, gramophone, cobbler.

## Files
- Yours: art/skins7.py (new), and assets, module and meta files of timeglass, thunderram, jadelion, rosewindow, coralcrown, gargoyle, gramophone, windmill, cobbler
- Not yours in this batch: titan-more: types.ts, engine.ts, balance.ts, debugHook.ts, storage.ts, cloud.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, kit, styles.css, geode.spec.ts; dig-page: src/dig/.
- Beside you work: titan-more, titan-7, titan-8, dig-page. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/skins-3 S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-skins-3 --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
