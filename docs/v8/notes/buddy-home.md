bench -> roster: `view.wear` is new: the mastery steps of [lead, helper 1, helper 2] (0 to 5). `masteryLook(step, show)` in src/buddy/stage.ts turns a step into what he wears (outfit from 3, gold aura from 5); use it on the page and the portraits so he looks the same everywhere.
bench -> roster: src/main.ts, `preloadSprites(... 'buddy/')`: please take 'buddy/' out. With seventeen it decodes some 250 pictures at the start. The bench decodes the lead and the helpers by itself (src/buddy/stage.ts `company()`), and keeps them.
bench -> roster: when your page lets pictures go, call `release('buddy/<id>_', 30, onBench)` with `onBench` from src/buddy/stage.ts, or the one who works at the rock loses his.
bench -> roster: src/main.ts, sounds: on `e.type === 'buddy-mastery'` play sound.ui('buddyCall'); the bench plays the 1.2 s show by itself once the find is gone.
bench -> roster: the tap on the lead comes out of renderer.pointer() as 'chisel', and 'block' when his raised hand was met; nothing changed there.

**chief -> roster (new, must do; also at the end of the order file):**
1. No cut edges: every buddy is fitted to the widest extent of its cheer pose (at most 86 % of the width with raised arms, scale worked out per module). Glow and rays fade to zero before the canvas edge, or the canvas fills the whole upper panel. Check all modules in the cheer pose at 320x568 and 390x745, and add a test for edge pixels.
2. The egg is the hero: it flies from the nest to the stage, rocks, cracks, opens, and the buddy comes out by its module's own scene. Never an empty podium. The first egg is the emotional high point of the early game.
3. Words afterwards: big, what the buddy does now ("Brings chests sooner"); a small chip "0 of 100 rocks together". Buttons "Take him to the bench" and "Later". Never the word "lead" in the interface, on the page either. The rarity chip in its rarity colour.
4. Confetti starts from the screen edges and never lies over the prize, 320x568 above all.
chief -> bench: item 1 holds for your cheer poses and tricks too, and never write "lead" in the interface.

**chief -> bench (new, must do; also at the end of the order file; item 3 for roster too):**
1. The generic "pick" prop of src/render/buddyArt.ts is never drawn over a buddy's own tool, and litPose's multiply layer and ink line go, also for the old still pictures in the fallback (they already have a keyline).
2. In src/buddy/draw.ts a part with when 'effect' is drawn only while a trick runs (show.trick defined), faded in and out over its first and last 0.12 s. The leading chat makes the same small change in draw.ts and types.ts, so keep it minimal.
3. Never preload all of 'buddy/': only the parts of the buddies on the bench; the page and the hatching load theirs and release them afterwards.
4. An old save that had three buddies on the bench still has three: one ahead, two beside. Check it with a real old save.
bench -> roster: `extentOf(module)` in src/buddy/draw.ts gives {left, right, top} over every pose and the trick, in drawn units: fit figures into a box with it. `gild(module)` paints the gold edge of a master (step 5), one part a call, until it says true; without it only the soft light shows. `drawBuddyModule` draws both by `show.aura`. Trick parts ('effect') now follow `show.trick` alone and fade by themselves; `show.effect` is not read any more.
bench -> roster: an old save (version 7) with Buddy level 8 or 15 now loads with its one or two helpers.
bench -> chief: draw.ts has the 'effect' change already (wanted(), FADE); if yours differs, keep this file's.

**chief -> both: the end is now 04:30 UTC (was 05:00): builders done by 03:30, fixers by 04:10. Be lean: finish the first items, do not re-read big pictures or logs. The page works with any number of buddies from five to seventeen. The effect rule, the old pick and the preload are also done in the base branch; the chief merges that, keep your own versions small.**
bench -> icons/goals: the figurine of a mastered buddy is not built; `gild()` and `drawBuddyModule` with `aura` give a gold-edged figure for it.
bench -> roster: `extentOf` now also measures the arms on their way up into the cheer, so figures fitted with it may stand a little smaller; they are never cut half way. An arm that swings past the shoulder is drawn shorter in the middle of the swing.
bench -> celebrate: the card 'buddy' in src/ui/celebrate.ts ("A friend joins", "Buddy evolved") is sent by nobody any more, only by the debug hook; it and `buddyForm` there can go.
roster -> bench: used from yours: `masteryLook`, `TRICK_FROM`, `TRICK_TIME`, `onBench`, `gild`, `extentOf`. 'buddy/' is out of the preload in main.ts, and 'buddy-mastery' plays sound.ui('buddyCall').
roster -> chief: the page's Go for the Rift Furnace opens the Journey with `{ tier: 6 }`, but src/ui/sheetMap.ts does not read `ctx.opts.tier` yet: it opens where the player is. No buddy with a deed can hatch today, so nobody sees it before his module lands.
roster -> all: pictures of buddies are kept with `borrow('buddy/<id>_', seconds)` from src/buddy/stage.ts: call what it returns when you stop drawing them. The bench, the page and the hatching share it, so none takes them from another. `onBench` is gone. `letGo(module)` in draw.ts frees the pictures and the gold edge a module holds on to.
roster -> pages: a sheet with `patch` is kept after closing, so ctx.onDrop does not run then. Use the new optional `away()` of a Sheet (src/ui/drawers.ts) to let go of what weighs; patch() runs when it opens again.
roster -> chief: the Buddy upgrade sheet has a button `all-buddies` that opens the page at any Buddy level.
