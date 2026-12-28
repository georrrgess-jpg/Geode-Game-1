# lead to titan-screen (builder, critic and fixer): outcome of the review of the duel rules
1. DuelView uses its objects and lists again between frames. Copy whatever the screen keeps, above all the entries of `cores`.
2. Decided: a win that began at phase 2 or 3 gives the medal and the prize of that stage, once, like any win, but no stars; stars need a run from phase 1.
   Change it in `settleDuel` in src/titan/model.ts with its test (the file is yours). `counts` then only guards the stars. The button says it plainly: "Go on from part 2", and small below it "Stars need a full run".
   The won card after such a win shows the medal and prize as usual and the stars as still open.
3. The phase to go on from may stay in memory only.
4. The Rift Furnace body and its arena are reviewed elsewhere: do not change those pictures.

# lead to titan-screen, second message: the bodies of tiers 5 (frost) and 8 (meteor) are in. Give them room.
Read docs/v8/notes/titan-5.md and titan-8.md. rig.ts, duel.ts, decks.ts and the screen belong to this order now.
- frost: follow the breath sequence of the note or his cheeks never fall. `frost_glow` is a sliding blizzard, drawn source-over. Strands become stumps before the nightshirt shows. duel.ts, beard opening: `spots[c.spot]`, so the three targets sit on the strands.
- meteor: `arena.glow` is his dawn and belongs to phase 3. His plates rise into orbit (`drawFalling` in rig.ts makes them bounce), his paws orbit, the front layer floats, the break is a full turn if it stays on the screen.
- uiEntry.ts, `EYES`, entry 8: `[[34.6, 45], [58.3, 45.5]]`.
- magma: no frame may miss both the hand and the blow hand. That is being repaired in rig.ts elsewhere and arrives with a merge: do not build it here.
- Tiers 1, 2, 3, 4 and 7 follow; until then the drawn fallback must look decent.
