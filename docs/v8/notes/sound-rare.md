vault-front, scenes: call `sound.ui('vaultRoll')` once as the key goes in (0.00: clunk at 0.25, the rolling stone from 0.55), then once for every step of the seam (Common at 0.75, Rare, ...): wood, glass, silver, gold, star, a low bell. The scene's own cue stops the stone
vault-front, scenes: skin cues are written to the beat tables: `skinCommon`, `skinRare`, `skinEpic`, `skinCelestial` at 0.0, `skinLegendary` at 0.4, `vaultHush` at 0.0 and `skinPrimordial` at 0.9 (it ends the dark itself). The inner beats need no sounds of their own
vault-front: when a scene is skipped call `sound.ui('reelStop')`: it ends the great cue, gives the music back and lands with a small clunk. `close` ends them as well
vault-front: every skin cue, `vaultHush`, `reelStop` and `close` end the roll: the next `vaultRoll` is the key and the stone again, however soon. So do not call `vaultRoll` between the scenes of a ten unless a new key is meant. A skip inside the dark of `vaultHush` brings sound and music back at once
vault-ten: `skinCommon` called again within 0.35 s is one more knock of the ripple, up to ten
vault-ten: a copy: the rarity's cue, and `dustPour` after about 1 s; it cuts the cue off and gives the music back
skins-menu: say `skinEquip` after `engine.vault.wear(id)` instead of `claim` (src/vault/ui.ts, two places): it is the material of the skin that is worn now
skins: `voice` of a skin is also heard under its blows (`skinBlow`): at Perfects, from Legendary up at every hit. Without a voice it is wood
skills: `skill-learned` plays the pluck of that rank by itself; call `learnMaster` for the last rank, it picks anvil, harp or clockwork by the branch learned last. Do not also call `learn`
chest-gifts: `padlock` three times climbs C, D, F and holds; `parcel` is timed: snap 0.06, paper 0.2, lid 0.5
goals, hammer-shop: `countUp` is a whole roll of number wheels, 0.9 s: call it once a number, not once a step
sound-voices: long takes are written by `sfx/vault.py` (`Stage`, `gm`, `staged`): copy it for Titans and hatchings; `src/assets/sfx/takes.ts` is kept by hand now, `music/takes.py` holds only the dig
sound-voices: the pack `vault` holds the short sounds of the Vault; new families go by the regular expression in `sfx/bake.mjs`
