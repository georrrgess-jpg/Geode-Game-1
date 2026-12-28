# Geode Crack, version 8: design

Newest design. `docs/DESIGN_V7.md` still holds where this file says nothing. Work orders: `docs/v8/orders/`. Numbers marked (test) must be proven by
`tests/pacing.test.ts` on its three seeds before they ship.

## 1. Vision
**Crack geodes, grow stronger, travel to the next place, reach the Great Geode.** The whole game repeats that one sentence.
- One strike is a small show: contact, the shell gives way, the crystal comes. Nothing stands in front of the rock.
- Every rarity, every buddy, every Titan is told apart with the sound off, the text hidden and the colours gone.
- A screen answers one question and has one glowing button.
- Something worth having is always one short session away; at most three things ever ask for attention.
- Everything looks as if a master jeweller had built it from wood, brass, leather, stone and cut gems.

## 2. Style guide: warm gem workshop
**Materials.** Share of an object: 45 % wood or stone, 30 % metal, 20 % gem, 5 % glow. No plain plastic.
| Material | Finish |
|---|---|
| Walnut | satin, roughness 0.38, clear coat 0.5, grain along the part, lighter worn edges |
| Brass | metal 1, roughness 0.22, bright worn edges, dark in the grooves |
| Leather, felt | roughness 0.7, visible stitches |
| Gem | facets in three values, one inner glow, one hard glint |
| Stone | two tones, rounded worn edges, no fine noise |

**Palette** (dark, main, light)
| Use | Hex |
|---|---|
| Walnut, the page | `#5C2F17 #9C5A2A #D8924A`; velvet behind objects `#2A1710` |
| Brass, trim and claims | `#A8620C #FFC53F #FFF0B4` |
| Parchment, facts | `#FFF4DC`, text on it `#2B1A14` |
| Teal felt, quiet surfaces | `#0A4F52 #12857D #2CC4B0` |
| Go green, the one action | `#0E7A3C #22B866 #8CF0B4` |
| Ember, power and Strike | `#A83A08 #F5761F #FFB46B` |
| Ruby, danger | `#E5324A`; sapphire `#2F86F0`; sky, Workshop `#2FB4F0`; emerald, Fortune `#1FCB74` |
| Amethyst | `#9B4DE0`: Epic and Amethyst Grotto only, at most 5 % of any other screen |
| Ink, outlines | `#2A130C` (warm). Never blue-black, never pure black outside Primordial |

**Light.** Key upper left at 45 degrees `#FFEBCC` strength 4, fill 1, cool rim from the right `#8CD6FF` 1.2, warm bounce from below. The sky in `art/rig.py`
starts at `#6B3A1E`, not violet. At most 8 % of a picture's pixels above 245.
**Outline** as shown: 2 px on objects of 120 px or more, 1.5 px from 48 to 120, 1.25 px below; warm ink at 90 %; no second white line.
**Shadow:** 3 % down, blur 2 %, 45 %, tint `(38,18,8)`.
**Picture files.** Shown size in CSS px times 3, at most 768 px. Margin 5.5 % on every side and 8 % below; alpha on the outer 2 px at most 8 of 255.
Three-quarter view for objects, front view for symbols. Movement belongs to code: render parts, not films. One symbol, one model.

**Type.** Lilita One for names, numbers and buttons; Nunito 800 for text. Six sizes only: 11, 13, 16, 20, 26, 38 px. Outlined text only on pictures.
**Shape.** Page corner 0, card 16, button 14, chip 10. One border per object: never a box in a box. Spacing 4, 8, 12, 16, 24.
**Buttons**
| Look | Means |
|---|---|
| Solid green, 56 to 60 px high, one per screen | the action you can do now |
| Solid gold | claim something already earned |
| Slate wood, readable, "300K short" | not yet; a tap says how to earn it and offers Go |
| Plain text with a tick | a state ("In your hand"). A state never has a button's shape |

Label: verb, object, price. No fill inside a button; progress is an 8 px bar below it. Tap targets 44 px or more.

**Motion**
| What | Time and curve |
|---|---|
| Press | 80 ms to 0.95, back in 160 ms over 1.03 |
| Page or sheet in, out | 220 ms `cubic-bezier(.2,.9,.3,1.1)`, 160 ms ease-in |
| Card lands | 240 ms, 24 px down, settle 1.03 |
| Metal | heavy: 180 ms anticipation, then 90 ms strike |
| Gem | rings: 120 ms scale 1.06 |
| Wood | knocks: no overshoot |
| Slam-in word | from at most 1.6, or room divided by width if that is less |
| Number change | rolls 250 ms, ends exactly |

One idle movement per area of the screen, three per screen. Transform and opacity only. Reduced motion: cross-fades, no camera, no shake.
**Light safety.** Never more than 35 % white over the whole screen, at most two brightness changes over a tenth of the screen in a second, fades of 200 ms or
more, shake at most 14 px and 0.4 s, no saturated red flashes.

**The six rarities: colour, metal, shape, motion**
| Rarity | Dark, main, light | Frame | Gems on it | Motion on a card | Scene |
|---|---|---|---|---|---|
| Common | `#4B4038 #B9AFA3 #F1EADF` | plain walnut, square corners | 0 | still | Crate, 0.9 s |
| Rare | `#0C2F72 #3F9DFF #BDE3FF` | steel band, 4 rivets | 1 sapphire | one glint in 4 s | Tide pool, 1.6 s |
| Epic | `#3B1066 #B05CF5 #EBCBFF` | carved wood, silver vines | 3 amethysts | slow inner glow, 2.4 s | Geode, 2.7 s |
| Legendary | `#8A3A06 #FFB62E #FFF0B4` | cast gold, crest breaks the top edge | ruby and 6 | embers rise, sheen every 3 s | Forge, 4.4 s |
| Celestial | `#0B2A5C #7FE6FF #FFFFFF` | glass and white gold, an orbit ring | star sapphire | ring turns in 12 s, two depths | Observatory, 7.0 s |
| **Primordial** | `#120A08 #FF4A3D #FFE9A6` | obsidian split by living gold, breaks all four edges | black-fire opal | three layers, all hues run through the vein, light falls on its neighbours | First light, 12.0 s |

Black belongs to Primordial alone. Rock finds keep Common, Rare, Epic, Mythic and Radiant; Mythic keeps gold `#FFB020`.

## 3. Words
One word, one meaning. **Level** is the player. **Title** is the name a level gives (artisan rank before). **Stars** belong to places and Titan fights.
**Stage 1, 2, 3** for Titans, on I II III plates. **Points** for skills, shown as pips. **Stamps** fill the pass. **Forge I to III** and **notches** for hammers.
**Bronze, silver, gold frame** for crystals. After level 60: "Master level 61". Skins show copies as a number. Prices are said whole: "Double coins for 20 rocks".

## 4. Screens
Full pages with a 56 px header (48 at 568 high): title left, one currency pill, close 44x44 at the right, a 2 px brass line below. Upgrades stay a bottom sheet.
| Screen | The question it answers | One action | Currency shown |
|---|---|---|---|
| Bench | what do I hit now? | Crack | coins, gems |
| Journey, tab Places | where do I dig? | Travel, Unlock or Fight | coins |
| Journey, tab Levels | what do I get for playing on? | Collect | none |
| Hammers | which hammer do I hold? | Equip, Buy or Forge | gems |
| Skills | what do I do with my point? | Learn | points |
| Crystals | what do I own, what is missing? | none | none |
| Goals, tabs Now and Pass | what do I do in the next five minutes? | Collect all | stamps on Pass |
| Vault, tabs Open and My skins | open a skin, wear a skin | Open 1; Use | keys, dust on Craft |
| Buddies | who comes with me? | Bring along | none |
| Titan | how do I win? | Fight | none |
| Deep Dig | how deep today? | Dig | lanterns, ore |
| Settings | sound, help, save | none | none |

**The bench at 390x745** (stage y 118 to 412): rock radius 96 centred at (195, 266), alone in the box x 80 to 310, y 145 to 375. Left column of 48 px dishes: chest and
dig, only when they have something. Right: streak pill 52x30 at the top, Vault dish 48 px with the key count below it. Hammer 120 px at rest, whole inside x 384. One lead
buddy 72 px, two dim helpers of 40 px behind the bench. Words only in the news band y 126 to 172, one at a time, never on the rock.
**Dock:** Journey, Hammers, Skills, Crystals, Goals. **Stage voice:** one queue: verdict, find name, offer, tip, toast. News waits for the next idle rock.
**Three asks:** one bar, one badge on the stage, one gold dot in the dock. Bar order: lesson, ready to travel, Titan awake (6 s, then goal), egg ready, goal, level.

## 5. Progression spine
**Now** is the goal bar: 1 to 4 minutes. **Next** is a 20 px strip under it: a hammer walks to a picture of the next place, "Basalt Cliffs 42%". **One day** is the
Journey: nine places, then the Great Geode.
| When | Opens | Told by |
|---|---|---|
| 0:00 | crack, coins, Power | a hand on Crack |
| 0:20 | goal bar, one goal at a time for the first ten | bar slides in |
| 1:00 | next place strip and Journey | a look out of the window |
| 1:45 | Crystals | the find flies to its button |
| 3:00 | Fortune | the first blue seam |
| 4:30 | Level road, level 3 prize: Pip's egg | the badge opens itself once |
| 6 | Pip hatches after 15 rocks, then the Buddy card | his own scene |
| 8 | chest | it stands on the bench |
| 8 to 12 | place 2, daily gift, then skills with 2 points, then re-cut, then Hammers (earlier if the gems pay for the first one) | travel scene |
| end of place 2 | first Titan, first key, Vault with one sure Rare | shadow at the window |
| place 3 | Mole, five minutes later Deep Dig | gems pill glows |
| place 4 | pass, Radiants, forging | chapter card |
| place 5 on | one new rule each, feat eggs, Titans stage 2 and 3 | "New here" on the Journey |
| place 8 on | Fortune stars, road prizes 42 to 60 | |

An old save keeps everything open that it had open. After minute 2 no two arrivals within 90 s; at most nine new ideas in the first ten minutes.
**Chapters.** Each place has five ticks: six crystals, four stars, Titan stage 1, Titan stage 3, the Radiant row. Three pay the place's bench trophy, five its
hammer stand and an egg. Coral Lagoon has no Titan: its two Titan ticks are 300 cracks and 1,000 cracks there.
**Places** open at about 11, 21, 48, 93, 157, 308, 553 and 705 minutes today; the pacing windows stay as they are.

## 6. Economy
| | Earned by | Buys | Shown |
|---|---|---|---|
| Coins | cracks, digs, goals | Power, Fortune, Buddy, the next place | top bar |
| Gems | Jackpots, gem rocks, goals, chests, Titans | hammers, then forging them | top bar |
| Keys | key meter, Titans, some chests, streaks of 30 | skins | Vault dish and Vault |

**Keys, about 28.7 an hour in the simulated player (85 to 90 before)**; accepted 26 to 31 (test)
| Source | New rule | An hour |
|---|---|---|
| Key meter | 1 per 60 rocks (was 25) | 9.0 |
| Chest | 25 % each and sure on the fourth, so about 1 in 2.7; decided when it starts to fill, shown before it opens | 6.3 |
| Titans | stage 1: 3, stage 3: 5 | 3.4 |
| Streak | x10 pays 2 gems, x30 pays 1 key | 3.7 |
| Dig boss | 1 for the first three a day; floor 10 and deeper always 1 | 0.8 |
| Level road | 1 on every even level, printed on the stop | 1.7 |
| Full shelf 2, daily 1, wanted 2, full Radiant row 3 (once), mole as before | | 3.2 |
| Pass | 1, 2, 4 at 5, 10, 20, then 1 every 5 | 0.7 |

**Skins: 68, of which 67 in the vault**
| | Common | Rare | Epic | Legendary | Celestial | Primordial |
|---|---|---|---|---|---|---|
| Skins (28 old, 40 new) | 11 | 14 | 16 | 15, one from the Titans | 9 | 3 |
| Odds | 50 % | 31 % | 14 % | 4.2 % | 0.7 % | 0.1 % |
| Sure within | | | 10 | 40 | 150 | 600 |
| Dust for a copy | 10 | 25 | 80 | 350 | 1,600 | 6,000 |
| Craft | 50 | 120 | 400 | 1,600 | 6,000 | 20,000 |
| Copies for stars 1, 2, 3, 4 | 2 3 5 8 | 2 3 5 8 | 2 3 5 8 | 2 3 4 6 | 2 3 4 5 | 2 3 4 |

A skin already owned is drawn once more inside its rarity. Simulated so: all 67 after a median of about 900 opens (745 to 1,095), first Celestial near open 90, first Primordial near 400, never past 600. Print "0.1% each open, about 1 in 400
with guarantees". Odds on screen are computed from the real table; a rarity whose pool is still empty is skipped and not shown.
**Forging.** Nine special hammers, three steps at 1,000, 2,500 and 5,000 gems: each a visible part and +1 % coins while held. The road gives an owned hammer's next
forge step and 100 gems instead of a refund. **Fortune** gains ten star levels after 31, each +2 % relative Mythic chance (test).
**Goals:** three at a time. Targets start at 1.9 to 2.7 times the old ones, gems at 2.75 times, coins at 1.6 to 1.8 times, and grow more slowly: a flat 2.5 broke the pacing windows. They pay by
themselves; one toast names goal and prize once the rock lies still, and the purse counts up then. Only the lesson has a Claim button. **Pass:** 300 points a level, no countdown on the front,
unclaimed prizes are paid at the end of the season.

## 7. Breaking a rock
Milliseconds from impact. A tap skips to the coins. The engine's own show and next-rock times stay unless pacing passes.
| Beat | Common | Rare | Epic | Mythic | Radiant |
|---|---|---|---|---|---|
| Contact, still | 50 | 60 | 80 | 110 | 110 |
| Shell answers | one white crack, 90 | two blue cracks race, 160 | net glows, rock lifts 10 px, 340 | room dark, three heartbeats, rock lifts 28 px, 620 | shell turns to glass, sound off, 760 |
| Burst | 180, six stones | 260, ten stones, one ring | 480, still 60, slow 200 | 800, a black outline frame, a column of light | 940, light pours from the seam, no blast |
| Shell alone | 120 | 180 | 260 | 300 | 400 |
| Crystal | 0.9 r | 1.1 r, 2 points | 1.35 r, one turn, 5 points | 1.6 r, to the lens, 9 points | 1.7 r, prism over the room |
| Word | none | Rare, 26 px | Epic, 32 px | letters stamped, 60 apart | written in light |
| Coins | 430 | 650 | 1,050 | 1,700 | 2,000 |

Five break styles differ by what the shell does first: wedge opens like a book; lid flips and lands; shatter crazes then hangs 120 ms; peel in three strips; spin 1.5 turns.

## 8. Vault scenes
Key turns 0.5 s; a rough geode rolls out of the door down a brass track to the player while its seam climbs one colour a step and **stops at the truth**: 1.0, 1.15, 1.3,
1.5, 1.7, 2.0 s in all. No skins that were not won are ever shown. Then the rarity's own scene (table in section 2), each its own module in `src/vault/scenes/`.
Hold to hurry four times; skip after 1.5 s the first time, at once later; the result is saved before anything moves. At most 6 large pictures, 150 particles,
3 screens of paint, no canvas made after the start.

## 9. Titans: read it, turn it, break it
55 to 70 s: entrance 2.5, three phases of about 17 with a 2 s break between, finisher 5. A phase is two rounds of attack string, then opening.
| Verb | Thumb | Sign | Stage 1, 2, 3 |
|---|---|---|---|
| Parry | tap anywhere | white ring closes on the striking hand | wind-up 0.9, 0.78, 0.66 s; Good 150 ms, Perfect 75 (never under 60) |
| Dodge | swipe 32 px | wide red band with stripes and chevrons | 1.0 s |
| Hold | press, let go at the end | blue bar round the thumb | 0.8 s, beam 1.2 to 1.8 |
| Strike | tap gold cores | gold crystal, no ring | opening 3 s, a core every 0.35 s |

Lantern of 5 flames (4 at stage 3); five Good parries light one again. Armour 3 x 100: parry 6, Perfect 10, strike 7, last strike 14, a row of five adds 3 a strike. Out
of flames: go on from the phase reached. Finisher: hold, let go in the green; a miss is one more pass, never a loss.
Prizes: stage 1 three keys and coins worth 6 minutes; stage 2 gems 40 + 10 x place and +5 % coins; stage 3 five keys, +5 % coins, trophy, a place egg. Three stars a fight, 10 gems
each, once. Old medals stay won. One restless Titan a day pays 3 minutes of coins.

**One Titan, one shape of data** (`src/titan/bodyTypes.ts`, built in B0; nobody changes it later)
```ts
export type DuelPose = 'idleA'|'idleB'|'windL'|'windR'|'hitL'|'hitR'|'both'|'breath'|'stagger'|'dizzy'|'laugh';        // eleven
export type Box = readonly [x: number, y: number, w: number, h: number];                                             // in the sheet, px
export interface TitanPart { name: string; box: Box; joint: readonly [number, number]; parent: string | null; z: number }
export interface TitanBody { id: string; tier: number; sheet: string;                  // sheet = 'titan/<id>_rig'
  size: readonly [number, number];                                                    // drawn units; the figure is 100 high, feet at (0,0)
  parts: readonly TitanPart[];                                                        // always drawn, parent to child, z back to front
  cells: Readonly<Record<string, { box: Box; joint: readonly [number, number] }>>;     // swapped or called: eyes, mouths, hands, cores, props
  cores: readonly { part: string; at: readonly [number, number] }[];                  // 6 to 8 places for Strike: hands, shoulders, belly
  poses: Readonly<Record<DuelPose, Partial<Record<string, readonly [dx: number, dy: number, turn: number, sx?: number, sy?: number]>>>>;
  arena: { back: string; mid?: string; front: string; glow?: string };
  look: { gold: string; danger: string; room: readonly [string, string, string] };    // room colour in phases 1, 2, 3
  live?(t: number, call: { move(part: string, dx: number, dy: number, turn: number): void; cell(slot: string, name: string): void;
    prop(name: string, x: number, y: number, turn: number, scale: number, alpha: number): void }): void }
```
Parts, the same names for all eight: `body head crown armUpL armLowL armUpR armLowR plate1..plate6 loose1..loose5`; what a Titan lacks is left out, extra ones get a name of their own.
Slots filled from `cells`: `eyes` (`eyesOpen eyesHalf eyesAngry eyesHurt eyesDizzy eyesShut`, extra `eyesSly`), `pupils`, `mouth` (`mouthShut mouthTalk mouthRoar mouthO`, extra `mouthBall`), `handL handR`
(`handL fistL handR fistR`, extra `point`), `blow`, `core` (`coreWhole coreCracked coreOpen`), `plate1..6` when hit (`crack1..crack6`). Props have free names: `stone1..4`, `pillar`, `chunk1..8`, `icicle`, `vent`.
L and R are the sides **as the player sees them**. A slot is itself an entry in `parts` (after its parent; joint, z) whose box is its resting cell; `blow` is hidden at rest. A missing cell is skipped, never an error.

## 10. Buddies
17: Common pip, sprocket, mossy, button, flint; Rare golem, lamplighter, barnaby, quill; Epic sprite, automaton, gearwing, frostkit; Legendary emberpup, delver,
prismfox; Celestial-class atlas. Each: a black shape readable at 48 px, five or more parts, five poses, its own tool, its own hatching scene, its own call.
**Eggs.** Workshop egg every 400 rocks, hatches after 60 of the player's rocks; Common 55, Rare 32, Epic 13 %, Epic sure after 7 without. Place egg on a full shelf: Rare 65,
Epic 35 %. Feats: Magma Titan stage 1 (emberpup), dig floor 15 (delver), three Radiant rows (prismfox), all Titans at stage 3 (atlas). Five wait in line, more are 40 gems each.
No repeat in a rarity until it is complete; a repeat is 200 mastery. An old save owns the forms its Buddy level had reached.
**Mastery** at 100, 400, 1,000, 2,200, 4,500 rocks: perk at 60 %, a trick, an outfit, perk at 100 %, gold aura and trophy. Only the lead's perk counts. Best perk about 4 % of
income: +4 % opens place 8 at 564 to 597 minutes, +8 % breaks the guard. The Buddy upgrade stays the chip bonus.

## 11. Hammers
All 14 rendered again: three-quarter view, head turned 28 degrees, three families of haft (leather, carved wood, cast metal), key to fill 4:1. Shop sheet: 16 frames of
384x512 from -35 to +35 degrees on one 1536x2048 page. One rendered room with stand and anvil. Forge steps show as real parts.

## 12. Sound: the bench sings
Wood is the interface, brass is progress and purchase, stone is the player's work, crystal is reward. Choir only from Celestial, horns only for titles, places and Titans.
The motif C F G A: whole at a level-up, first two notes at a chest, answered by each buddy, slow and whole at Primordial.
Every blow has snap 2.5 to 6 kHz, body 420 to 1,600 Hz, weight 180 to 240 Hz: at most 5 dB lost through a 350 Hz high-pass. Loudest 400 ms in LUFS: ticks -36, interface
-30, good -22, perfect -17, Common -26, Rare -22, Epic -19, Legendary -16, Celestial -13, Primordial -11 after 1.2 s of silence. At most five voices from one blow.

## 13. Budgets
| What | Limit |
|---|---|
| Screens of paint a frame | bench 4, break 6, fever 4, intro 4, Titan 3, vault scene 3, menus 0 |
| Main task after the title | 30 ms CPU; tap to first movement one frame |
| Decoded pictures, canvases | 120 MB, 45 MB; none made in a break, a fight or an opening |
| Sheets | 1024x1024; larger only for the one live Titan (2048) and at most two hammer sheets (1536x2048) |
| Files | 480 in a build, 60 MB the aim and 72 MB the limit, `index.html` under 6 MB |
| Skin 170 KB (Primordial 320), Titan sheet 400 and arena 160, buddy 200 and hatching 100, hammer sheet 300, scene 600 (Primordial 700) | each, at most |

Art named `<group>/<owner>_<part>.webp` travels as the pack `<group>-<owner>`; await `loadPack` before drawing it. Every pack has a drawn fallback. Names without `_` become
files of their own or sit in `index.html`: use them only where this file or an order says so. Exceptions (`packOf` in `vite.art.ts`): `chest`, `gift`, `intro` and the bench hammers (`hammer-bench`) travel as packs whatever their names.
**Shared seams since B0.** Use these; do not build a second one.
| For | Use |
|---|---|
| Menu page, buttons, states | `page()`, `button()`, `stateLine()`, `meter()` in `src/ui/kit.ts`; `patch()` and `ctx.later()` of a sheet for instant reopening (`drawers.ts`) |
| Any reward or reveal | `rewardFrame()` in `src/ui/frame.ts`, at most three chips; `debug.forceReveal(kind, { longest })` shows it |
| A line over the bench | `voice.say()` in `src/ui/voice.ts`; words that slam in: `slam()` in `src/ui/dom.ts` |
| A picture in the DOM | `spriteImg()`, `spriteHtml()` in `src/ui/art.ts`: they swap the fallback when the pack arrives |
| Pictures of a screen | `keep(group)`, `release(group)` in `src/render/sprites.ts`; what a break needs: `rehearse()` in `src/render/rehearse.ts` |
| Badges and counts | `waitingCounts(state)` in `src/game/waiting.ts` |
| Skins, scenes, buddies, Titans | `src/vault/skins/`, `src/vault/scenes/` (`safeLight()`), `src/buddy/cast.ts` and `draw.ts`, `src/titan/bodies.ts`: one file each, found by itself |
| Hammers on the stand | `src/ui/hammerStand.ts`, `src/render/hammerSheets.ts`; after any new picture in `geode`, `buddy` or `hammer` run `art/sprite_bounds.py` |

Files that saves, rules or rewards import must not import pictures: the browser tests read them in plain Node. Tests that read CSS use `node:fs`; `?raw` is empty there.
**One spelling.** Events are kebab-case as today (`'goal-done'`, `'egg-laid'`, `'chapter-prize'`); sound names are camelCase (`eggLand`).
**Tests move with their screen.** `tests/e2e/geode.spec.ts` holds tests of many screens. The order that rebuilds a screen cuts that screen's blocks out of it into its own spec and changes nothing else there,
even when the file belongs to somebody else in that batch. The same holds for a line about its screen in `layout-gate.spec.ts`.
**Publishing.** One upload carries at most 256 files and 64 MB: art and sound go up first, `index.html` last.

## 14. Acceptance
1. A stranger who sees a screen for two seconds can say what it is for and what to tap. At most 14 pieces of text on a first view.
2. Every pop-up of every kind fits all seven sizes with its longest content, checked by a test that opens each one and steps its animations.
3. Scroll height of every list is the same before, during and after scrolling and after every action.
4. No two cards or words meet over the bench on any frame of a scripted ten minutes.
5. Film strips of the six vault scenes, the five finds and the 17 hatchings can be told apart as grey thumbnails without text.
6. A fight takes 55 to 70 s for a player 120 ms late; from the second Titan on it cannot be won with taps alone.
7. Keys 26 to 31 an hour in the simulated player; the pacing windows hold on all three seeds; no wait over 5 minutes without a reward.
8. Old saves of versions 2 to 7 load, keep every key, skin, star, medal and buddy, and merge without paying twice.
9. The budgets of section 13 hold in `tests/e2e/`, and the game plays through with every picture and sound file blocked.

## 15. Batches, and what goes first when time ends
B0 rules and pipelines. B1 the bench, the break, the duel. B2 to B4 hammers, vault, buddies, skills, goals. B5 to B7 Journey, chests, places, sound, scenes. B8 and B9 the last Titans, skins, icons. **B10 the sweeps.**
The player asked for at least three revisions, no overlaps, no jumping scrolls and a fresh look at everything that seems cheap. The sweeps of B10 are that promise: they run whatever else was cut, on whatever is in the game.
`sweep-fit`, `sweep-look` and `sweep-smooth` run **three times**: list and repair; a fresh pair of eyes that has not seen the first list; and a last pass on the finished build in which nothing new may be added.
**Cut in this order:** the Titan run; new models under old skin ids; `world-b`; icons-b beyond relics and peeks; second idles, cracked twins and middle arena layers; road prizes past 60.
**Never cut:** the 40 new skins, the eight Titans, the sweeps. A lane that ends with skins missing is started again with the rest of its list before the next batch.
