# sound-rare: The bench sings, part 2: rarities, vault, interface

Batch B6. Light on the machine. Builds on: sound-core, vault-ten, scene-primordial. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 12 for this job, then this.

**Goal.** Give each of the six rarities its own instrument and scene music, and the interface the sound of wood and brass.

**What the player feels:** with the phone in the pocket they would know what they won.

## Measured today
- Skin cues: -25.9, -19.7, -15.5, -12.1, -10.3 LUFS and 1.2, 2.2, 3.4, 4.8, 8.0 s: the steps rise in volume and length, not in kind; Celestial peaks at -1.3 dBTP, so nothing above it can be louder. Celestial is Legendary's stab, horns, boom, coins and celesta again.
- `denied` is 98 % below 500 Hz at -32.5 LUFS: lost on a phone. `recutTick` is a bare beep. `buy` is quieter than a claim although it is the main act. `gem` and `splitCommon` are 0.963 alike.

## The vault ladder (times fit the scene files in `src/vault/scenes/`; read their beat tables)
| Rarity | Lead | Course | LUFS |
|---|---|---|---|
| roll | brass track, stone | key clunk, rumble that comes nearer, a note a step: wood, glass, silver, gold, star; the last one stops dead | -26 |
| Common | wood and rope | knock, straw, two notes of a harp | -26 |
| Rare | bowed glass | drop, rim tone that swells, celesta run of four, drops | -22 |
| Epic | harp and low bell | three blows from inside, 200 ms of silence, choirless chord, crystal sparkle | -19 |
| Legendary | horns and anvil | lamps, pour (filtered noise that thickens), three anvil blows in time, steam, horns in C, coins at the back | -16 |
| Celestial | glass harmonica, then choir | dome slides, wind, a bell a ring, a plucked note a star line, 400 ms of nothing, choir opens; no coins, no brass | -13 |
| Primordial | everything, once | 1.2 s of silence with music and room at zero, two heartbeats (55 Hz with a 180 Hz body so that phones speak it), stone groan, a cello alone, then the motif **C F G A** slow and whole, with strings, bells, choir and horns | -11 |
Loudness falls everywhere below today's so that contrast does the work. True peak -2 dBTP. Only Primordial may use every instrument. Render long ones as takes with FluidSynth plus your own layers; Legendary and up are files in the `vault` pack, loaded when the Vault opens; stand-ins synthesised.
Copies: the first second of the cue, then a soft fusing tone and dust (`dustPour`). A ten: Commons as one ripple of ten knocks.
`skinEquip`: by the skin's `voice`: wood, glass, metal, stone, beast, star: six short stamps, and the same six as a layer over the strike while worn, -8 dB under the blow, at Perfects only, from Legendary up at every blow.

## Interface: wood and brass
| Cue | Recipe, length |
|---|---|
| tap, press | wood knock, five takes, finger click 2.5 to 5 kHz, 0.05 s |
| open, close | drawer slides, brass stop; the reverse, 0.22 s |
| tabTick, tick | small brass detent |
| denied | two muted wood knocks at 380 and 300 Hz, -28 LUFS |
| buy, power, fortune, buddy | lever, ratchet, brass stamp at 140 ms, then the answer: anvil; leaf shaker and bell; two whistled notes; about -18 LUFS, louder than a claim |
| learn, learnMaster | gem in its claw: a pluck a rank, rising; mastery: chord in the branch's own instrument (anvil, harp, clockwork) |
| claim, countUp | coin run that ends on the root; number roll in soft clicks that slow down |
| hammerForged | three real anvil notes C F G, hiss |
| roadStep, roadStamp, placeSeal | stone step; wax and brass stamp; seal with horns |
| level up | the motif, all four notes, 1.8 s. Chest: its first two |
| recutTick, needle near the green | cutting wheel tick with grit; its pitch rises within 20 degrees |
| pageTurn, padlock, parcel | paper; brass lock springs; string snaps, paper opens |

## Checks
`sfx/check.py` over everything: 350 Hz loss, roll-off (interface 6 kHz, Rare and up 13), loudness within 1.5 dB, likeness under 0.85 between the six rarities and between all cues of priority 4 and 5. Two cues of one moment must not both carry sub.

## Look at, to judge
One page of spectrograms with the six rarities under each other on one time axis: six different pictures. Lay each over its scene's beat table: peaks fall on the beats within 30 ms.

## If time runs short
Primordial, roll, Epic, Legendary, buy and tap families, Celestial, Rare, the rest.

## Files
- Yours: src/audio/sound.ts, src/audio/cues.ts, src/audio/standins.ts, src/audio/packs.ts, src/audio/files.ts, sfx/render.py, sfx/vault.py (new), sfx/check.py, music/takes.py, src/assets/sfx/, tests/sound.test.ts
- Yours in this batch, shared later: `src/audio/sound.ts`, `src/audio/cues.ts`. Small edits, keep what others wrote.
- Not yours in this batch: onboarding: types.ts, engine.ts, debugHook.ts, storage.ts, main.ts, hud.ts, chrome.css, objective.ts, geode.spec.ts; crystals-settings: kit, drawers.ts, styles.css, icons.ts; chest-gifts: celebrate.ts.
- Beside you work: onboarding, crystals-settings, chest-gifts, buddies-c, titan-5. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
python3 sfx/render.py    # work folder S/sound-rare
node sfx/bake.mjs && python3 sfx/check.py
npx tsc --noEmit && npx vitest run && npx vite build --outDir S/build-sound-rare --emptyOutDir
```
- Original sounds only: your own synthesis and the sound font of the brief. Every file has a synthesised stand-in.
- Play a scripted minute in the browser and log every cue with its time: no silence where a beat is, never more than five effect voices from one blow, no error with blocked files.
- Report: tables before and after, spectrogram pages (paths under S), bytes and files, and plainly that nobody has listened yet: name the ten cues a person should hear first on a phone.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
