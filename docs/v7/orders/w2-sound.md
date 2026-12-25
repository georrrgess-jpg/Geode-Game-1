# Work order W2 `sound`: voices for everything new, and no sound work during play

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; in `/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`,
`# audit:perf`: "Sound effects are synthesised on the main thread during the first seconds of play"
and "The first tap builds the whole audio graph", and in `# audit:feel` "No vibration at all on
iPhone". Then `src/audio/cues.ts`, `sound.ts`, `files.ts`, `standins.ts`, `music.ts` (how a place
colours the music), `sfx/render.py` (how stems are rendered to `src/assets/sfx/*.mp3`) and
`vite.config.ts` (how audio ships as files). No paid or online sound service may be used: everything
is made by the code here (numpy synthesis, FluidSynth with the bundled soundfont, ffmpeg).

## Goal
Wave 2 adds Titans, a Gold Fever frenzy, a streak ladder, Mega events, Radiant finds, a rarity jump,
a Re-cut gamble, a cart mole and place travel. Each needs a voice that matches the game's warm,
glossy, musical sound, and none may cost a frame: the review found start-up sound synthesis is one of
the main causes of stutter.

## Files you own
- `src/audio/*` and `sfx/render.py`, `music/*.py`, `src/assets/sfx/*`, `src/assets/music/*`
- `src/shared/types.ts`: only the `UiSound` union (add names) and `SoundSystem.setScene` (add
  `'titan'`), through the lead if he prefers
- `src/ui/sheetSettings.ts`: only the haptics row
Not yours: the screens and layers that call the cues. They call `sound.ui(name)` or rely on
`sound.handle(event)`; names below are the contract with them.

## 1. The cues (each a short layered cue in the house style; pitch steps where noted)
| Trigger | Name or event | Sound |
|---|---|---|
| Titan fight | `titanIntro`, `titanSpot` (a spot opens), `titanPerfect`, `titanGood`, `titanGlance`, `titanTrap`, `titanPhase`, `titanBreak`, `titanHeld`, `titanPrize` | a deep stone drum world: low hit plus a bright ring for Perfect (rising a scale step per Perfect in a row, up to 8), dull thud for Glance, a sour buzz for a trap, a roar made of filtered noise and a low brass swell for the phase, a long shatter and chime bloom for the break, a low chuckle of rocks for a loss |
| Titan music | scene `'titan'` | the place's layer over a driving drum loop made from the existing instruments; 30 to 50 s, loops, ends on `titanBreak` or `titanHeld` |
| Gold Fever frenzy | events `fever-start`, `frenzy-hit`, `frenzy-end` | a fast gold pulse under it; each hit a coin-bell that climbs with the chain (12 steps then holds); the giant rock a rising roll; the total a count-up tick that speeds up and a fanfare, bigger when `isBest` |
| Streak ladder | events `streak-step` (step 1..6), `streak-drop`, `streak-lost` | six rising stingers of growing size; a soft slip; a glassy crack and fall |
| Mega | event `impact` with `isMega` and `hit` 1, 2, 3; `mega-spot` | the same hit a third higher each time; a slam on landing; a quick bright chip for a weak spot |
| Rarity jump | event `split` with `jumpedFrom` | rising notes, one per rarity step, then the true rarity's own cue |
| Radiant | `radiantHush`, `radiantChime` | everything ducks for 0.5 s, then a pure high shimmer |
| Coins landing | `pickup('coin')` already exists | make successive arrivals inside 1 s climb a pentatonic scale (resets after 1 s) |
| Re-cut | events `recut-again`, `recut-result` with `cut` | tension tick that tightens per cut; a clean cut ring per win, higher each cut; a chip crack on a miss |
| Cart mole | `moleRoll`, `moleCatch` | a quiet wooden rattle loop; a squeak and a prize ping |
| Travel | event `select-tier` | a short whoosh into the new place's first chord |
| Meter pattern | event `spawn` with `geode.pattern` not plain | a small two-note "look" ping |
Every cue respects the mute, the sfx volume, and a limit of voices; none may clip when a frenzy
plays 10 hits a second (use a small voice pool with stealing).

## 2. No sound work during play
- Bake at build time: every cue and layer instrument that is still synthesised in the browser is
  rendered to a file by a script (`sfx/render.py` or a node script using the same cue code) and
  shipped under `audio/` like the recorded takes; the browser only decodes. Keep the in-page
  synthesis as the fallback when a file is missing or the page is opened from disk (rule 8).
- Decoding is spread: at most one `decodeAudioData` in flight, started only while the phase is IDLE
  and at least 1.5 s after the last tap; cues needed in the first minute first.
- State the totals before and after: main-thread milliseconds spent in cue and instrument rendering
  during the first 16 s of play (the perf review measured 2,845 ms), and the audio bytes shipped.
  Budget for all audio files together: 14 MB.

## 3. Haptics on iPhone
`navigator.vibrate` does not exist there. Try the hidden switch control (a visually hidden
`<input type="checkbox" switch>` with a label, toggled on impact), which gives a light tick on
recent iOS versions; keep `vibrate` where it exists. It cannot be verified on this machine: build it
behind the existing Haptics setting, make sure it is harmless where unsupported, show the setting on
iPhone too, and say plainly in your report that it needs a check on the player's phone.

## How to check
- `npx tsc --noEmit`, `npx vitest run`.
- A node script that renders every new cue to a wav, measures peak (at most -1 dBFS) and length, and
  writes a spectrogram sheet you look at; list the lengths.
- In the built game (`/tmp/claude-0/s/834942362517/scratchpad/v7/build-sound`): with the debug hook force a
  fever, a Mega, a Radiant, a jump and a streak climb and confirm from `sound.status()` and a console
  trace that each cue fired once per event and voices return to zero.
- The before and after main-thread numbers from `audit/perf/prof.cjs`.

## Report
The cue list with lengths; the before and after numbers; bytes shipped; what could not be checked
by ear or on a phone; any cue whose trigger does not exist yet.
