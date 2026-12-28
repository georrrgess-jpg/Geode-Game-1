stage -> break (please put these in, same batch):
1. bgChips.ts drawTag(): the "+7%" tag has no room any more (the nest hangs over the buddy). Draw nothing there: the pips stand on the lead's own base, drawn by src/render/buddyStage.ts. First line of drawTag: `return;` or drop the call `chips.drawTag(...)` in renderer.ts.
2. renderer.ts: stage.buddies has ONE spot now (the lead); helpers are drawn by buddyStage.ts behind the rock, so drawBuddyAt(view, 1) and (view, 2) draw nothing and can go.
3. dim(level, ms) stands in src/render/stageLight.ts; the next rock brings the light back by itself.
4. view.verdict band: stage.news is y 125..171 at 390x745.
- lead (fxPerk.ts, timingBar.ts are frozen): S/stage/caps-patch.py <tree> puts the hammer's charge as five steps on the meter's right cap (meterArt capPip/capLit) and the pay tag into the meter's free end. Tried in a private build; run it on the repository to land it.
- vault.css (frozen) still holds the old `#hud .streak` rules (margin-top 80/74 px): bench.css overrules them; delete them with the next vault job.
- wire: view.nextPlace.name is the rock's name, not the place's. layout-gate: chest-btn and dig-btn exist on screen only while they have something to give; next-place is new.
- lead: without lanterns the bench has no way into the Deep Dig any more; when a place can be bought the goal bar and the strip say it twice; tutorial/nudge.ts "Open your chest!" covers the chest dish.
