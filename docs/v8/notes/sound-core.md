all: `src/main.ts` got one line after `select-tier`: `sound.handle({ type: 'equip-hammer', id: save.equippedHammer })`, so that the swing has the weight of the saved hammer
hammers: a new hammer picks its swing in `WHOOSH` in `src/audio/sound.ts` (`whooshLight`, `whooshHeavy`; not listed = middling)
sound-rare, sound-voices: `music/takes.py` run in full brings back takes of good, perfect, splits, mineHit, mineBreak and mineFind, which would play INSTEAD of the new cues; render only the groups you need, or delete those entries there first
sound-rare, sound-voices: new fields of a cue: `bus` blow, reward, small or voice; `grand` = 14 dB over everything, never ducked; `tones` = the MIDI note of each take, chosen by the chord that is playing; `lp` only where the family's roll-off does not fit
sound-rare, sound-voices: `DEEP` in packs.ts is measured by the bake; of two deep cues within 90 ms the later plays through a high-pass at 170 Hz
sound-rare: `sound.ui('vaultHush')` silences music and all effects for 1.2 s (`DARK`); start the heartbeats when it ends
sound-rare, sound-voices: when a family is remade, take it out of `WAITING` in `sfx/check.py`; it fails nothing until then
sound-voices: a new duel sound that is a blow belongs in `BLOWS` in sound.ts, or it does not count toward the five voices
all: `npx vitest run` has a failure that is older than this job: tests/pacing.test.ts "makes a first prestige worth a handful of shards" (18, at most 17)
sound-rare, sound-voices: news of something earned goes through `jingle()` in `src/audio/sound.ts`; a `grand` split takes it back and tells it 2 s after its bloom, a Radiant 2.5 s after its chime. Only one `grand` voice leads: a later one puts the earlier 14 dB down
sound-rare, sound-voices: a cue with `tones` needs at least three takes (`tuned` never gives the last one again); takes of one cue may not be the same recording (`sfx/check.py`, over 0.9 alike fails)
rocks, anyone who moves `burst` in BEATS (`src/render/fxReveal.ts`): change `SPLIT_HOLD` and `GOLD_HOLD` in `src/audio/sound.ts` too; tests/sound.test.ts compares them
