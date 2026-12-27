# skins-2: Skins, lane 2: two Celestial, two Legendary, three Epic, two Rare

Batch B4. Heavy render order. Builds on: registry, skins-1. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 6 and 8 for this job, then this.

**Goal.** Nine new skins, among them a comet deer, a garden on the moon and a griffin.

**What the player feels:** a drawer full of things a master made on his best days, and each one hits differently.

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
| cometstag, Comet Stag, "It has never touched the ground.", Celestial | a leaping stag of white gold with antlers that turn into a comet's tail of glass; the head block is the ring of sky he leaps through | antlers leave star dust; at a Perfect he leaps through the ring, his constellation flashes; ears turn |
| moongarden, Moon Garden, "Water it at midnight.", Celestial | a crescent moon of pearl stone carries a small terraced garden, a pavilion and silver trees; the crescent's back is the face | petals of light drift; one tree blooms at each Perfect; lamps go on one by one |
| griffin, Gilded Griffin, "Loyal to whoever feeds it gems.", Legendary | griffin's head and folded wings in cast gold, sapphire eyes, claw holds the striking block | wings open at a Perfect; feathers of gold fall; he blinks and preens |
| krakenchest, Kraken's Chest, "Eight arms, one chest, no key.", Legendary | an old sea chest whose lid is held by eight bronze arms; pearls and coins inside; one arm is the haft | an arm slams with the blow; ink and coins; the lid peeps open |
| stormglass, Storm in a Bottle, "Forecast: loud.", Epic | a glass demijohn in rope and brass, a small storm with lightning inside, cork as the face | short bolts of pale gold; ring of rain; clouds turn |
| owlclock, Owl Clock, "Who is awake? Who?", Epic | a carved wall clock shaped as an owl, dial in the belly, pendulum tail | gears and numerals fly; eyes tick left and right; at a Perfect a small door opens |
| jellybell, Bell Jelly, "Rings under water too.", Epic | a jellyfish of teal glass as a bell in a brass yoke, tentacles of beads | it rings: two soft rings; tentacles swing late; pulses |
| snowglobe, Winter Globe, "Shake well.", Rare | a glass ball with a tiny cabin and snow, on a turned walnut mallet head | snow whirls at every blow; flakes and a sleigh bell |
| inkwell, Writer's Weight, "Signed with a bang.", Rare | a cut-glass inkwell in a brass and leather block, a quill in the collar | a blot that turns into a word-like squiggle and dries; the quill nods |

## Colours
Celestial: starlight blue-white on `#0B2A5C`, white gold, no pink. Legendary: gold with one strong second colour (sapphire; bronze and sea green). Epic: teal, honey, storm grey; violet only in the frame. Rare: walnut and steel blue.

## Look at, to judge
1. A sheet of the lane's stills at 86 px on wood, in colour and in grey, among six old skins: can each be named by a stranger? Does a higher rarity look richer without reading its frame?
2. Each skin on the bench at rest, mid swing, and +0, +120, +400, +800 ms after a Perfect. The rock must stay visible.
3. Highlights: at most 8 % of pixels above 245. Dark side never black.

## If time runs short
In this order: griffin, cometstag, krakenchest, owlclock, moongarden, stormglass, snowglobe, jellybell, inkwell. A missing module is simply not in the pool.

## Files
- Yours: art/skins6.py (new), and assets, module and meta files of cometstag, moongarden, griffin, krakenchest, stormglass, owlclock, jellybell, snowglobe, inkwell
- Not yours in this batch: goals: types.ts, engine.ts, rewards.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, kit, styles.css, icons.ts, celebrate.ts, geode.spec.ts; rocks: renderer.ts; sound-core: sound.ts, cues.ts.
- Beside you work: goals, skins-menu, sound-core, scene-primordial, rocks. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/skins-2 S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-skins-2 --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
