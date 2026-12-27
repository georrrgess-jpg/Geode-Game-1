# buddies-c: Buddies 3: two Epic, three Legendary and Atlas

Batch B6. Heavy render order. Builds on: buddies-a, buddy-home. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 10 for this job, then this.

**Goal.** Make the six buddies people will chase for weeks: the clockwork owl, the ice otter, the three of the feats and the little mountain.

**What the player feels:** I earned this one. Nobody gave him to me.

## How a buddy is made (same for every order)
- Measured today: 256 px pictures, four of five the same egg body with a stub arm and a chisel; three poses that differ only in face and arm; `3-idle` vanishes on light ground.
- **Silhouette first.** Model in black, look at 48 px, only then add materials. Big head, clear hands, one tool that belongs to this one. Never human, never like a known character.
- **Parts:** at least five (body, head, arm, tool, effect), more where they move: ears, tail, lid, wings, lantern. Render each alone at the size of a 448 px figure, limbs run on under the joint, own keyline 1.5 px warm ink. Files `buddy/<id>_<part>.webp`, all parts at most 200 KB, plus `buddy/<id>_still.webp` 320 px for the roster and `<id>_outfit` parts for mastery step 3 (a hat, scarf or apron).
- **Module** `src/buddy/cast/<id>.ts` (the `BuddyModule` of the registry): feet at (0,0), 100 units tall, facing right, `tip` where the tool meets the rock. Poses `idle blink windup hit cheer`; go between them in 90 to 160 ms with 1.08 squash; metal heavy, soft things bounce.
- **Live:** breath of 2 to 3 s, blink every 2 to 5 s, one habit every 8 to 12 s that says who it is. Outfit and gold aura are extra parts switched by `when`.
- **Trick** (mastery step 2): after a Perfect, 0.8 s, on the spot, never in front of the rock.
- **Hatching scene** in the module's `hatch`: its own idea, 3.0 to 4.5 s (feat buddies 6 s), at most 4 extra pictures of the pack `buddyhatch-<id>`, 100 KB, 80 particles, light at most 35 %. Beats: the egg on a cushion of felt, one second of the creature's own trouble inside it, the way out only this one would take, first look at the player, its tool, its cheer. The egg's shell takes on its material from the start, so the scene differs from frame one. Reduced motion: three still moments.
- Reading order on the card afterwards is not yours (`buddy-home`): you deliver figure, scene and one line of text said by nobody: the name and blurb come from the roster.

## The six
| id | Shape in black | Who and how it moves | Tool | Habit | Hatching |
|---|---|---|---|---|---|
| gearwing, Epic | an owl with wings of brass slats, big round eyes that are clock faces | old librarian; head turns all the way round, wings click open slat by slat | a steel talon-chisel | reads the time from his own eyes, is late | night light; the shell is a clock case; it strikes; at the last stroke its doors open, wings unfold over the whole width, close, he adjusts one eye |
| frostkit, Epic | a long otter with a scarf tail, on his back | plays all the time; slides on his belly, spins | an icicle as a pick, breath of frost | juggles three pebbles | frost flowers grow over the egg; it melts from below; he slides out on a tongue of ice, once round the nest, and shakes himself: snow |
| emberpup, Legendary | a stout puppy with a furnace grate in his chest, ears of flame | loyal and too hot; tail is a poker; pounces | his bite, sparks between the teeth | chases a spark, burns the felt, is ashamed | (feat: Magma Titan) a coal from the Titan's belly lies on the bench, dark; three breaths of wind; it glows, crawls, sneezes, and is a dog; the room becomes a forge for a moment |
| delver, Legendary | a wide mole with shovel paws, a miner's lamp, goggles | the mole of the deep dig; digs himself out of anything; bench wood is no obstacle | his paws and a small drill | falls asleep standing, lamp dims | (feat: dig floor 15) no egg: the bench trembles, a hill of earth grows, the lamp first, then he; he brings a lantern as a gift |
| prismfox, Legendary | a fox of clear glass with a split tail | quiet and proud; light bends in her; walks without a sound | her tail tip like a glass cutter | catches a sun spot | (feat: three Radiant rows) three beams of light meet on the egg, the shell goes clear, she is asleep inside; the beams part into colours and she stands up out of them |
| atlas, Celestial | a small mountain with two legs, a face in the cliff, snow on top, trees, a tiny hut with a lit window | the mountain's child; slow, enormous patience; one step makes the bench tremble | a whole pebble with both hands | clouds gather on him, it rains a little, he smiles | (feat: every Titan at stage 3) the window goes dark, eight coloured stones, one a Titan, roll in and pile up; dawn from the left; the pile opens its eyes; snow falls from it; the hut's light goes on. 6 s |

Richness: Epic 8 parts, Legendary 9 to 10, atlas 12 in two depths. Legendary ones light their surroundings: one additive picture, at most 30 %. Colours: gearwing brass and walnut; frostkit ice blue and cream; emberpup black iron and ember; delver earth brown, brass, amber lamp; prismfox clear with soft spectrum edges, never white; atlas slate, green, snow, one warm window.
Only `atlas` may use Celestial starlight; none may use Primordial black and gold.
Feat scenes run 6 s and use up to 5 pictures; Legendary scenes change the room: `s.light` stays under 0.35.

## Look at, to judge
- All figures of this order as 48 px black shapes in one row: name each. Then at 72 px on the benches of places 1, 5 and 8.
- A strip of each hatching, eight frames, without text: could one be mistaken for another? Then it is not done.
- Hit pose: the tool's tip really is on the rock's edge.

## If time runs short
Finish fewer buddies completely. A buddy whose module is missing is simply not in the eggs yet. The outfit may be left out, never the scene.

## Files
- Yours: art/buddies4.py (new), src/assets/buddy/{gearwing,frostkit,emberpup,delver,prismfox,atlas}_*.webp, src/assets/buddyhatch/<id>_*.webp, src/buddy/cast/{gearwing,frostkit,emberpup,delver,prismfox,atlas}.ts
- Not yours in this batch: onboarding: types.ts, engine.ts, debugHook.ts, storage.ts, main.ts, hud.ts, chrome.css, objective.ts, geode.spec.ts; crystals-settings: kit, drawers.ts, styles.css, icons.ts; sound-rare: sound.ts, cues.ts; chest-gifts: celebrate.ts.
- Beside you work: onboarding, crystals-settings, sound-rare, chest-gifts, titan-5. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/buddies-c S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-buddies-c --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
