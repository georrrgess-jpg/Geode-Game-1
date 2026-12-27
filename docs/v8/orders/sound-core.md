# sound-core: The bench sings, part 1: mix, blows, crystals, coins

Batch B4. Light on the machine. Builds on: smooth. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 12 for this job, then this.

**Goal.** Make the blow land on a phone speaker, give each find its own voice, and make room for them with four buses and firm voice rules.

**What the player feels:** a crunch in the hand, and behind it a room that answers in tune.

## Measured today (nobody here can hear it: measure, and compare spectrograms)
- **The blow has no body on a phone.** Loudest 400 ms before and after a 350 Hz high-pass (a stand-in for a small speaker): good loses 11.3 dB, perfect 8.7, splitStone 10.6, splitBig 15.2, mineHit 12.0, thud 12.3; crystal cues lose only 2.4 to 4.6, so chimes bury the stone. Thud stems hold about 90 % of their energy below 150 Hz.
- **Everything is dull:** over 159 cues the median centroid is 905 Hz, 95 % roll-off 1,812 Hz; energy above 5 kHz about 0.1 %. Three low-passes in a row: per stem (4 to 8.5 kHz), 6,800 Hz in `renderCue`, a master filter; all at 32 kHz with 64 kbit/s packs.
- `introImpact splitBig volatileBlast jackpot titanBreak bossDown crystalMythic` are 0.93 to 0.98 alike: one recipe of boom, timpani, horns, choir, gliss.
- One blow stacks up to eight voices; only music is ever ducked. `coin` is a 0.09 s blip.

## The mix
1. Four effect buses: blow, reward, small, voice. Reward over small -9 dB (attack 10 ms, release 250); blow over music -2 dB for 80 ms; Legendary and better over everything -14 dB; Primordial mutes music for 1.2 s (`vaultHush`).
2. At most five effect voices from one blow; drop order chips, coins, tail, ladder. No two cues with sub energy within 90 ms: the later plays without its low layer (render that layer apart).
3. Variation: five takes for anything heard more than ten times a minute, never the same twice; rate +-3 % for untuned sounds; tuned ones choose another chord note. Fatigue: from the third repeat within 2 s -1.5 dB each, floor -6.
4. Low-passes: ticks and interface 5 to 6 kHz, strikes 10, Rare and better 13. Stems at 48 kHz with sparkle, crack, coin and cymbal up to 14 kHz; packs at 96 kbit/s; total sound size at most 6 MB. Energy above 5 kHz 2 to 6 % in sparkle and rare cues, never over 10.
5. Targets, loudest 400 ms in LUFS: ticks -36, interface -30, good -22, perfect -17, Common -26, Rare -22, Epic -19, Mythic -14, Radiant -13; true peak -2 dBTP. 95 % of the energy over by: ticks 0.08 s, interface 0.25, blows 0.4, claims 1.0.

## Remake
| Cue | Recipe |
|---|---|
| good, perfect, splitStone, mineHit, mineBreak | four layers: snap 2.5 to 6 kHz, 3 to 8 ms; stone body modes 420, 680, 1,050, 1,600 Hz, decay 25 to 60 ms; weight 180 to 240 Hz with tanh'd second and third harmonic; a little sub. Perfect adds glass 2,093, 3,140, 4,710 Hz, decay 0.12 s, 12 ms later. Six takes, at most 0.45 s |
| rock by place | 1 river stone; 2 duller; 3 sandy grit; 4 druse tinkle; 5 ticks at 3 to 6 kHz; 6 hollow with hiss; 7 rings; 8 iron; 9 hollow coral. One layer swapped, not nine sets |
| splitCommon | one glass tap, 0.35 s |
| splitRare | two-note answer of bowed glass, attack 40 ms |
| splitEpic | harp fourth and a low bell |
| splitMythic | 180 ms of nothing, then a chord built upward note by note, 2.4 s |
| Radiant | silence, then one glass harmonica note that opens into the place's chord |
| coin | brass disc, modes 2,350 x (1, 1.47, 2.09, 2.56, 3.4), decay 90 to 160 ms, bounces at 55 and 85 ms; six pitches |
| gem | glass 3,520 Hz with a 1.5 partial, 0.25 s tail |
| jackpot | coins and anvil only; volatile: air sucked in 150 ms, then a dry whump |
| hammer whoosh | by weight: light, middle, heavy, 90 ms before contact |
Tuned layers stay in C and F pentatonic and take the chord of the running piece (`cues.ts` has the place chords): root at rest, fifth or ninth when more is to come. Strike streaks climb as today: keep that.

## Checks in the bake (`sfx/check.py`, under a minute)
Loss through the 350 Hz high-pass at most 5 dB for every blow; roll-off by class; peaks; loudness within 1.5 dB of target; likeness below 0.85 between any two cues of priority 4 and 5 (time by frequency cosine). Fail loudly, print a table, draw one page of spectrograms.

Work folder for renders under S. The synthesised fallbacks must follow the same recipes roughly. Keep `UiSound` names; `sound-rare` and `sound-voices` replace more cues later: leave a comment block for each family.

## Look at, to judge
The table before and after; spectrogram pages: six blows must show a body at 400 to 1,600 Hz; the five finds must be five different pictures.

## If time runs short
Mix rules, blows, coin, the finds, jackpot; rock by place last.

## Files
- Yours: src/audio/sound.ts, src/audio/cues.ts, src/audio/synth.ts, src/audio/standins.ts, src/audio/files.ts, src/audio/packs.ts, sfx/render.py, sfx/bake.mjs, sfx/check.py (new), src/assets/sfx/, tests/sound.test.ts (new)
- Yours in this batch, shared later: `src/audio/sound.ts`, `src/audio/cues.ts`. Small edits, keep what others wrote.
- Not yours in this batch: goals: types.ts, engine.ts, rewards.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, kit, styles.css, icons.ts, celebrate.ts, geode.spec.ts; rocks: renderer.ts.
- Beside you work: goals, skins-menu, scene-primordial, rocks, skins-2. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
python3 sfx/render.py    # work folder S/sound-core
node sfx/bake.mjs && python3 sfx/check.py
npx tsc --noEmit && npx vitest run && npx vite build --outDir S/build-sound-core --emptyOutDir
```
- Original sounds only: your own synthesis and the sound font of the brief. Every file has a synthesised stand-in.
- Play a scripted minute in the browser and log every cue with its time: no silence where a beat is, never more than five effect voices from one blow, no error with blocked files.
- Report: tables before and after, spectrogram pages (paths under S), bytes and files, and plainly that nobody has listened yet: name the ten cues a person should hear first on a phone.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
