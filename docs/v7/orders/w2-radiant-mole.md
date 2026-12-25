# Work order W2 `radiant-mole`: Radiant crystals, fair pay at old places, and the cart mole

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`; `orders/w2-feel-contract.md` in the v7 scratch
folder (stage layers, `tapAt`, who owns which file this wave); then in
`/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md`, section `# audit:meta`: "As drafted, Radiant rows
cannot be finished", "Going back to an old place costs 60 to 99% of income", "The stage creature will
steal swings and break streaks", and idea 3 "Radiant crystals".

## Goal
Three things that make every ordinary crack worth watching and every old place worth revisiting:
a rare shining version of each crystal that a player can actually complete; old places that pay a
fair share; and a little thief with a cart who crosses the bench carrying a visible prize.

## Files you own
- `src/game/radiant.ts`, `src/game/critter.ts` (new, pure rules)
- `src/render/fxRadiant.ts`, `src/render/fxMole.ts` (stage layers through `src/render/layers.ts`),
  `src/render/crystalRadiant.ts` (the cached shining treatment)
- `src/ui/sheetShelf.ts` (the Crystals sheet)
- `art/critter.py` and `src/assets/critter/mole-0.webp`, `mole-1.webp`, `mole-2.webp`, `cart.webp`
  (Blender: ask the lead for a render slot; four small pictures)
- Seams, targeted lines: `engine.ts` `finalImpact` (one call into `radiant.ts`, after the
  `break-show` builder's lines there; do not reorder his), `claimCritter` and a critter tick in
  `step`; `balance.ts` `crackValue` (local expert); `src/ui/sheetMap.ts` one line on the place card;
  `src/render/layers.ts` if the layer needs a pointer hook (ask the lead: `pointer?(x, y, view,
  stage): 'hit' | 'block' | null`, consulted by `renderer.pointer` before a swing).
Not yours: the break drawing (`fxReveal`, `fxBreak`, `crystalArt.ts`), the meter, `hud.ts`.

## 1. Radiant crystals
Rules (`radiant.ts`; the save fields `radiant` and `radiantDry` and `CrackResult.radiant`,
`isNewRadiant`, the event `radiant` and `engine.radiantInfo()` already exist):
- Opens for a save when its first shelf is full. Only a crystal already found can come out Radiant.
- Chance on the opening hit, by the crystal's rarity: on a Perfect, Common 1 in 120, Rare 1 in 40,
  Epic 1 in 12, Mythic 1 in 3. A Jackpot doubles it, a Good halves it, a Miss gives none.
- Guarantee: after 200 cracks with no Radiant, the next find of any crystal that still lacks its
  Radiant is Radiant. Chances and the counter are printed in the Crystals sheet.
- A Radiant find pays 3 times that crack and never opens the Sell or Re-cut choice by itself. The
  first Radiant of a crystal gives 1 vault key (`KeySource` 'radiant'). A full Radiant row (6) at a
  place gives +10% coins for good, like the shelf, and gilds that place (flag for the Map).
- Unit tests: a full row at one place takes the simulated average player 60 to 100 minutes there
  (use the pacing harness's player); the guarantee always lands on a missing one; old saves load.
Look (`crystalRadiant.ts`, `fxRadiant.ts`): no new renders. Build once per crystal, off the hot
path and cached, a shining copy: white-gold core light, a slow pale sweep across the facets, eight
point glints on its real tips (`crystalMeta.ts`). No violet rainbow. At the break of a Radiant: half
a second of hush (the room dims, sound ducks: cue `radiantHush`), a white-gold flash, then the
shining crystal and the word "Radiant" under its name (cue `radiantChime`). The rock gives no hint
beforehand: rocks already carry rarity, gold, Mega and four traits.
Crystals sheet (`sheetShelf.ts`): each place row gains a second line of six small Radiant slots
("Radiant 2/6"); a found crystal's card shows both versions side by side with its count and best
size; the odds table and the guarantee counter sit behind one "How Radiants work" line. Also fix
here the layout finding "Crystals: the Wanted Today card stops at three quarters of the width".

## 2. Local expert (old places pay fairly)
In `crackValue`: a place pays at least 40% of the base value of the player's best unlocked place,
plus 15% for each mastery star after the first there, so a five-star place pays in full; never less
than its own value. The Map card says "Pays 85% of your best place" (one line in `sheetMap.ts`).
Run the pacing suite: the simulated player stays at the newest place, so the windows must not move;
say so, and add a unit test for the formula.

## 3. The cart mole
A small mole in a miner's cap pushes a little mine cart along the front lip of the bench. His prize
rides in the cart where the player can see it.
- Rules (`critter.ts`): after 2.5 to 4 minutes of active play (time only counts while the player has
  tapped in the last 10 s), never during the tutorial, a Volatile rock, a Mega, Gold Fever or an open
  offer or sheet. One crossing takes 8 s and goes on through breaks. Prize, decided and saved before
  he appears: 60% coins worth 15 cracks at the current place, 20% double coins for 10 cracks, 15% one
  vault key, 5% a golden cart worth one geode chest. The odds are printed in his one-time tip.
  Missing him costs nothing and nothing remarks on it. Fold the cat's gem into him: the cat stays as
  scenery but no longer pays (hand the lead the `CAT_*` line).
- The band he crosses (full width, 72 px high at the bench lip) takes no swings while he is on
  stage: a tap in the band on him is a catch, a tap in the band beside him does nothing, taps
  elsewhere swing as normal. This is the pointer hook above. A streak can never be lost to him.
- Catch: he tips his cap, the cart tips over, the prize flies to its home (wallet, CRACK boost
  badge, VAULT button, chest button), `engine.claimCritter()` pays and emits `critter`. Cues
  `moleRoll` (quiet rattle while crossing), `moleCatch`.
- Art (`art/critter.py`, the `rig` finish, same family as the buddies): `mole-0..2` three walk
  frames 192 x 160 with alpha, `cart` 160 x 128 empty; the prize is drawn into the cart from the
  existing icons; the golden cart is a gold tint of `cart`. Under 10 KB each. Original design: a
  round brown mole, pink nose, brass lamp on a green cap. Missing art falls back to a drawn brown
  oval with a nose pushing a box.
- Layer rules: at most 4 drawImage calls a frame, nothing allocated, not drawn over the meter, the
  rock or the hammer; with reduced motion he slides without bobbing.

## How to check
- `npx tsc --noEmit`, `npx vitest run` with the new unit tests (radiant odds by grade and rarity,
  guarantee, row bonus once; critter schedule, prize shares over 10,000 seeded rolls, no appearance
  in the blocked states; local expert formula).
- Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-radiant`. Pictures at 390 x 745 and 320 x 568: a
  Radiant break (`forceRadiant()`), the Crystals sheet with 2 of 6 Radiants, the mole mid-crossing
  with each prize (`forceCritter()`), a catch. A scripted run: 20 taps on the stage while he crosses,
  none in his band, the streak unbroken; one tap on him pays once.

## Report
Numbers and test results; the minutes a Radiant row took in the simulation; pictures; lines for the
lead; what is left.
