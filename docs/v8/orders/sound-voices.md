# sound-voices: The bench sings, part 3: Titans, buddies, places

Batch B7. Light on the machine. Builds on: sound-core, sound-rare, titan-screen, buddy-home. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 12 for this job, then this.

**Goal.** Give each Titan and each buddy a voice, each place an ambience under the music, and make fights playable by ear.

**What the player feels:** the place breathes, the owl clicks, the furnace roars, and with closed eyes they can parry.

## Measured today
- `titanIntro titanPhase titanHeld bossEnter bossPhase mineBoss` have their centre between 176 and 256 Hz: rumble and little else, and all eight Titans share them (`roar` in `cues.ts`). `titanBreak` and `bossDown` are nearly the same sound as a Mythic.
- `spawnTwin`, `recutOffer`, `titanSpot` are near-sine pings. There is no ambience under the music at all, no buddy has a call.

## Titans: a voice of their own material, two or three notes with formants at 400 to 1,800 Hz
| Titan | Voice | Break: its own material falling for 1.5 s, then the motif |
|---|---|---|
| 1 River Warden | pond bubbles, hollow wood, the frog on the beat | water rushing over stones |
| 2 Basalt Colossus | short pipe notes, stone clack, no vowel | columns falling, one by one, on a beat |
| 3 Canyon Sphinx | sand hiss and a low reed, a teasing rise | sand running out of a glass |
| 4 Grotto Heart | bowed bowl, cave drips, theatrical glide | crystal chandelier |
| 5 Glacier King | cracking ice, wind in a flute, huffing | ice sheet slides off |
| 6 Rift Furnace | bellows, grate, anvil | iron door, coals |
| 7 Crowned Vault | clockwork, court brass with a mute | bolts, coins, a heavy door |
| 8 Fallen Star | falling glass, slowed choir, happy yelp | shooting star going away |
Each: enter 1.5 s, attack grunt x2, hurt x3 (0.35 s), angry, laugh, break. Sum per Titan at most 120 KB, in its own pack, loaded with the fight.

## A fight by ear
A wind-up is three beats: rise, rise, HIT. `duelWindup` plays at -0.50 and -0.25 s with a rising fourth, the blow at 0; the same rhythm for every verb, its own colour: Parry steel, Dodge a whoosh that runs to the hit side in stereo, Hold a tone that swells and stops when to let go, Strike glass pings that climb. Feints lack the second rise. `duelParry` steel ring, `duelPerfect` the same a fifth higher with a bell; `duelHurt` a flame blown out; `duelArmour` stone cracking; `duelFinish` 200 ms of nothing, then the biggest blow in the game except Primordial.

## Buddies: one call each, 0.25 to 0.5 s, two or three notes, an answer to the motif C F G A
pip a clock key and squeak; sprocket a bicycle bell; mossy a wet hum; button two tiny whistles; flint a grumble and flint sparks; golem a tuba made of a pot; lamplighter a soft gas hiss and a chime; barnaby a wooden knock knock; quill a rattle and stolen silver; sprite a glass run; automaton a music box; gearwing two hoots on a clock spring; frostkit a trill of ice; emberpup a bark in a stove; delver a lamp click and hum; prismfox a glass harmonica sigh; atlas a far horn from inside a mountain.
Used at hatching, on a tap, at the trick, and quietly (-12 dB) once every 40 to 60 s. Chips by the tool's material: metal, needle, stone, glass, paw. `buddyHatch` = shell by rarity plus the call at the first look (4.5 s at most); scenes send `eggCrack` and `buddyCall` by name.

## Places: ambience under the music at -40 LUFS
Two loops of 20 s each, mono, 48 kbit/s, at most 110 KB a place, loaded with the place, cross-faded 1.5 s, never both restarting together: 1 river and birds, 2 surf and gulls, 3 wind and sand, 4 drips and hum, 5 wind and ice ticks, 6 rumble and bubbles, 7 clocks and far steps, 8 night wind and star shimmer, 9 surf and bells of coral. The forge breathes under all of them. Off when effects are at 0. They duck with the music. The deep dig and the vault get one loop each.

## Checks
`sfx/check.py` for all; likeness under 0.85 between any two Titans' `enter` and any two buddy calls; 350 Hz loss at most 5 dB for every voice; loops: no click at the seam (compare 20 ms before and after). Total sound size at most 8 MB, at most 14 files.

## Look at, to judge
Spectrogram sheet of eight entrances and one of 17 calls: no two alike. A timeline of one fight: beats of the sounds against `duel.view()`: within 20 ms.

## If time runs short
Fight by ear, Titans 6, 1, 2, buddy calls, ambience of places 1 to 4, the rest.

## Files
- Yours: src/audio/sound.ts, src/audio/cues.ts, src/audio/standins.ts, src/audio/packs.ts, src/audio/files.ts, sfx/render.py, sfx/voices.py, sfx/ambience.py (new), src/assets/sfx/, tests/sound.test.ts
- Yours in this batch, shared later: `src/audio/sound.ts`, `src/audio/cues.ts`. Small edits, keep what others wrote.
- Not yours in this batch: rewards: types.ts, engine.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, kit, styles.css, celebrate.ts, geode.spec.ts; places: renderer.ts.
- Beside you work: rewards, places, titan-3, titan-4. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
python3 sfx/render.py    # work folder S/sound-voices
node sfx/bake.mjs && python3 sfx/check.py
npx tsc --noEmit && npx vitest run && npx vite build --outDir S/build-sound-voices --emptyOutDir
```
- Original sounds only: your own synthesis and the sound font of the brief. Every file has a synthesised stand-in.
- Play a scripted minute in the browser and log every cue with its time: no silence where a beat is, never more than five effect voices from one blow, no error with blocked files.
- Report: tables before and after, spectrogram pages (paths under S), bytes and files, and plainly that nobody has listened yet: name the ten cues a person should hear first on a phone.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
