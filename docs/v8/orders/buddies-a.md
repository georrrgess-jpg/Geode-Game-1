# buddies-a: Buddies 1: the five old friends, made new

Batch B2. Heavy render order. Builds on: registry, company, hammers-a. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 10 for this job, then this.

**Goal.** Replace the five weak buddies with five real characters in parts, each with its own hatching scene.

**What the player feels:** "Is that my old Pip? Look at him!" Nobody lost a friend; all of them grew up.

## How a buddy is made (same for every order)
- Measured today: 256 px pictures, four of five the same egg body with a stub arm and a chisel; three poses that differ only in face and arm; `3-idle` vanishes on light ground.
- **Silhouette first.** Model in black, look at 48 px, only then add materials. Big head, clear hands, one tool that belongs to this one. Never human, never like a known character.
- **Parts:** at least five (body, head, arm, tool, effect), more where they move: ears, tail, lid, wings, lantern. Render each alone at the size of a 448 px figure, limbs run on under the joint, own keyline 1.5 px warm ink. Files `buddy/<id>_<part>.webp`, all parts at most 200 KB, plus `buddy/<id>_still.webp` 320 px for the roster and `<id>_outfit` parts for mastery step 3 (a hat, scarf or apron).
- **Module** `src/buddy/cast/<id>.ts` (the `BuddyModule` of the registry): feet at (0,0), 100 units tall, facing right, `tip` where the tool meets the rock. Poses `idle blink windup hit cheer`; go between them in 90 to 160 ms with 1.08 squash; metal heavy, soft things bounce.
- **Live:** breath of 2 to 3 s, blink every 2 to 5 s, one habit every 8 to 12 s that says who it is. Outfit and gold aura are extra parts switched by `when`.
- **Trick** (mastery step 2): after a Perfect, 0.8 s, on the spot, never in front of the rock.
- **Hatching scene** in the module's `hatch`: its own idea, 3.0 to 4.5 s (feat buddies 6 s), at most 4 extra pictures of the pack `buddyhatch-<id>`, 100 KB, 80 particles, light at most 35 %. Beats: the egg on a cushion of felt, one second of the creature's own trouble inside it, the way out only this one would take, first look at the player, its tool, its cheer. The egg's shell takes on its material from the start, so the scene differs from frame one. Reduced motion: three still moments.
- Reading order on the card afterwards is not yours (`buddy-home`): you deliver figure, scene and one line of text said by nobody: the name and blurb come from the roster.

## The five
| id | Shape in black | Who and how it moves | Tool | Habit | Hatching |
|---|---|---|---|---|---|
| pip | a round cog with two short legs and a sprout of copper wire on top | eager apprentice; everything half a beat too early; bounces | a toffee hammer as long as he is | winds his own key, gets dizzy | the egg is a clockwork ball; it ticks, a cog tooth pokes out, the whole shell turns like a wheel, he falls out on his back, gets up, salutes with the wrong hand |
| sprocket | tall and thin, one wheel, a lamp for a head on a long neck | careful sister; glides, measures twice | a caliper that is also a chisel | measures the rock, shakes her head | four neat screws come out of the shell one by one, the lid is set down exactly, she rolls out and dusts it |
| golem | a wide low arch with tiny legs, arms to the ground | gentle strong man of brass and mossy stone; slow, then one huge blow | bare fists with riveted knuckles | a small bird lands on him, he holds still | the egg is a boulder; it stands up; that was him. He looks for his egg |
| sprite | a kite of four crystal wings with a small body, floats | quick, shy, bright; darts, leaves two after-images | a needle of light | polishes one wing on the other | cracks sing one note after another, light leaks out, the shell becomes glass and turns into the wings |
| automaton | a star-shaped head on a slim navy and brass dancer | proud stage magician of the stars; exact, elegant | a baton with an orbiting star | bows to nobody | the shell opens like a paper lantern in eight ribs, a tiny stage, spotlight, a bow, the baton catches the star |

Colours: pip copper and teal, sprocket brass and red leather, golem stone and moss with brass, sprite sky-blue glass (no violet), automaton navy `#14305C` and brass: today `buddy/4` is purple on a purple rock.

## Swap
Forms 0 to 4 of `buddyArt.ts` map to pip, sprocket, golem, sprite, automaton. Until `buddy-home` draws modules on the bench, also export `buddy/<n>-idle|blink|strike` from the same models at 256 px, so the bench shows the new ones today. Remove nothing that is still read.

## Look at, to judge
- All figures of this order as 48 px black shapes in one row: name each. Then at 72 px on the benches of places 1, 5 and 8.
- A strip of each hatching, eight frames, without text: could one be mistaken for another? Then it is not done.
- Hit pose: the tool's tip really is on the rock's edge.

## If time runs short
Finish fewer buddies completely. A buddy whose module is missing is simply not in the eggs yet. The outfit may be left out, never the scene.

## Files
- Yours: art/buddies2.py (new), src/assets/buddy/{pip,sprocket,golem,sprite,automaton}_*.webp, src/assets/buddyhatch/<id>_*.webp, src/buddy/cast/{pip,sprocket,golem,sprite,automaton}.ts
- Not yours in this batch: titan-screen: types.ts, engine.ts, debugHook.ts, storage.ts, cloud.ts, main.ts, objective.ts; vault-front: renderer.ts, hud.ts, chrome.css; hammer-shop: kit, drawers.ts, styles.css, icons.ts, celebrate.ts, geode.spec.ts.
- Beside you work: hammer-shop, titan-screen, vault-front, hammers-b, skins-1. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/buddies-a S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-buddies-a --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
