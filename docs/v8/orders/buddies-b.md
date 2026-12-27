# buddies-b: Buddies 2: six new friends

Batch B3. Heavy render order. Builds on: buddies-a. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 10 for this job, then this.

**Goal.** Make the first six new buddies: three Common, three Rare.

**What the player feels:** who will it be this time? And then: oh, I want to keep this one.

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
| mossy | a low snail with a geode for a shell, two long eyes | calm old gardener; slides, never hurries, hits with a slow swing of the whole shell | the shell itself: it opens a little and has crystals inside | waters a tiny fern on his back | the egg simply starts to move away. It was the shell. He looks back at the empty nest, shrugs with his eyes |
| button | a small mouse with huge round ears and a thimble helmet | brisk tailor; darts, stops, darts; tail draws curves | a needle used as a spear, thread behind it | sews a patch on the bench felt | a needle comes through the shell from inside, stitches round once, she pulls the thread and the shell opens like a coat |
| flint | a spiky ball on four feet, spikes are arrowheads | grumpy with a soft heart; rolls to hit | himself, rolled up | sharpens one spike on the stand | the shell grows a spike, then nine; it pops like a chestnut; he sits there, offended, then sneezes a spark |
| lamplighter | a firefly with a long coat and a lantern on a pole | the night watchman; hovers, sways, warm light around him | the lantern pole | turns his light down when it is quiet | the room dims by itself; a light walks round inside the shell from window to window (three lit cracks); a small door opens and he steps out with his lantern |
| barnaby | a tortoise carrying a whole workbench | master carpenter; heavy steps, everything swings on his back | a mallet from the bench on his back | planes a shaving, blows it away | the shell unfolds into a tiny workshop: legs, vice, lamp, sign; last the head comes out under it |
| quill | a magpie with a long tail and a jeweller's glass | thief and gentleman; hops, tilts the head, snaps | the beak and a loupe | hides a gem, forgets where | the egg is wrapped in stolen things: a ring, a spoon, a coin; the pile shakes; she comes up wearing the ring as a crown and wants your coins too |

Colours: mossy moss and grey-green with an amethyst sliver; button cream and red leather; flint flint-grey, honey tips; lamplighter navy coat, amber light; barnaby olive, walnut, brass; quill black-blue with white and gold.
Rare ones get richer materials than Common: brass fittings, a gem, two more parts, a longer scene (3.8 to 4.5 s against 3.0 to 3.6).

## Look at, to judge
- All figures of this order as 48 px black shapes in one row: name each. Then at 72 px on the benches of places 1, 5 and 8.
- A strip of each hatching, eight frames, without text: could one be mistaken for another? Then it is not done.
- Hit pose: the tool's tip really is on the rock's edge.

## If time runs short
Finish fewer buddies completely. A buddy whose module is missing is simply not in the eggs yet. The outfit may be left out, never the scene.

## Files
- Yours: art/buddies3.py (new), src/assets/buddy/{mossy,button,flint,lamplighter,barnaby,quill}_*.webp, src/assets/buddyhatch/<id>_*.webp, src/buddy/cast/{mossy,button,flint,lamplighter,barnaby,quill}.ts
- Not yours in this batch: buddy-home: types.ts, engine.ts, balance.ts, debugHook.ts, rewards.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, celebrate.ts; break-rare: renderer.ts; skills: kit, styles.css, geode.spec.ts; icons-a: icons.ts.
- Beside you work: skills, buddy-home, break-rare, scenes-forge, icons-a. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/buddies-b S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-buddies-b --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
