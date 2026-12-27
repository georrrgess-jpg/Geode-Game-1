# skins-4: Skins, lane 4: one Celestial, two Legendary, three Epic, two Rare, one Common

Batch B9. Heavy render order. Builds on: registry, skins-1. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 6 and 8 for this job, then this.

**Goal.** Nine new skins, among them a crown of storms, a sun chariot and a chameleon that takes the bench's colour.

**What the player feels:** every one of them is somebody's favourite.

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
| stormcrown, Crown of Storms, "The weather kneels.", Celestial | a floating crown of glass lightning over a dome of night cloud held in white gold; the dome's two ends are the faces | cloud swirls, lightning walks round the points; at a Perfect the crown spins and its constellation shows; rain falls upward |
| sunchariot, Sun Chariot, "Late for the dawn, again.", Legendary | a golden wheel as the head with a burning rim, two small horses of brass leap from the collar, reins along the haft | the wheel rolls a quarter turn at each blow; flames, gold ring; manes flow |
| clocktower, Midnight Tower, "It only strikes twelve.", Legendary | a whole small clock tower laid on its side as head: roof one face, bell the other; lit windows, moving hands, two bronze bell-ringers | bell-ringers strike when you strike; numerals fly; at midnight (every twelfth blow) all windows light |
| chameleon, Painted Chameleon, "Now you see it.", Epic | a chameleon of enamel scales curled round a branch hammer, one eye on each side, tail winds the haft | scales take the colour of the last crystal found (tint one white part); the tongue snaps to the contact point; eyes turn apart |
| crystalorgan, Crystal Organ, "Plays in the key of quartz.", Epic | a row of crystal pipes in a walnut and brass case, two keys as the collar | pipes light and sound in a run of the place's chord (visual run of five); puffs of light dust |
| moonmoth, Moon Moth, "She follows the lamp.", Epic | a great moth of pale green silk glass on a lantern head, feather feelers | wings open at a Perfect, scales drift like snow; she folds and unfolds; the lantern dims |
| compass, Captain's Compass, "It points at the next rock.", Rare | a big brass compass set in a teak block, rope collar, glass cover | needle spins, then points to the rock; ring of a rose; sea spray |
| chessrook, Black Rook, "Your move.", Rare | a chess rook of ebony and boxwood with a brass band, felt under the foot which is the face | a chequered shock ring; two pawns hop; it leans before a blow |
| logcabin, Little Cabin, "Smoke means supper.", Common | a log cabin with a chimney, one window lit, on a rough haft | shingles and one curl of smoke; the light goes on and off |

## Colours
Celestial: midnight, glass, white gold, no pink. Legendary: sun gold with red leather; dark slate with warm windows. Epic: green enamel that changes; clear quartz with walnut; pale moon green. Rare: teak, brass, navy; ebony and cream. Common: pine and moss.
If time is left, remodel under the same id in this order: `rubberduck` (lacquered wood, brass eyes, wheels), `boombox` (a walnut and brass wireless), `bubblegum` (glass and brass sweet jar).

## Look at, to judge
1. A sheet of the lane's stills at 86 px on wood, in colour and in grey, among six old skins: can each be named by a stranger? Does a higher rarity look richer without reading its frame?
2. Each skin on the bench at rest, mid swing, and +0, +120, +400, +800 ms after a Perfect. The rock must stay visible.
3. Highlights: at most 8 % of pixels above 245. Dark side never black.

## If time runs short
In this order: clocktower, sunchariot, stormcrown, chameleon, moonmoth, compass, crystalorgan, chessrook, logcabin.

## Files
- Yours: art/skins8.py (new), and assets, module and meta files of stormcrown, sunchariot, clocktower, chameleon, crystalorgan, moonmoth, compass, chessrook, logcabin
- Not yours in this batch: icons-b: icons.ts.
- Beside you work: skins-5, icons-b. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/skins-4 S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-skins-4 --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
