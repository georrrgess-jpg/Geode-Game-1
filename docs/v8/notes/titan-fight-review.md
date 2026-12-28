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

# lead, seen on film (Titans 1, 5, 6, 8, a frame every 240 ms)
1. Finisher: after the last blow he stands frozen for 2 s with "Clean break" across his belly. It must pay off: he reels, plates and crown burst off, the crystal rises out of him into the light, he sits down with a bump. Nothing may stand still, and the word must not cover the crystal.
2. Hold: for the whole beam nothing moves but the bar. He strains and trembles, the beam flickers and grows, the hammer is pushed back and shakes, light pulses faster toward the notch.
3. Furnace dizzy and finisher: the breath mouth (`mouthO`) stays on like a duck bill. The art note says mouthO only with breath; a stagger wants `mouthRoar`.
4. Glacier King finisher: the glowing heart sits under his arm behind the hammer, but the hammer hits the belly. Glow, crystal and blow belong at one place in the middle of the body.
5. Between parts the damage numbers stand on "Its shell is off". Clear the numbers first; no lone "1" for the last bit.
6. Entrance: no Titan name may ever be wider than the screen while it slams in (longest name at 320x568; `slam()` in src/ui/dom.ts has the limit), and no flash above 35 % white: the entrance shows him, it does not cover him. The same limit for the flash of the finisher.
7. Titan 2 (basalt) is in as well: read docs/v8/notes/titan-2.md. In poses.ts and rig.ts:
   - pillars(), right after the last `rig.prop('pillar', ...)`: `rig.prop('pillarLit', s * 20, 5, tip * s, 1, Math.min(1, m.p * 6))`; a body without that prop skips it.
   - while a dodge winds up at Titan 2: `rig.cell('handL','pointL')` or `rig.cell('handR','pointR')`, afterwards `rig.cell(slot, null)`.
   - `rig.shove` throws less when the width sets his size: at 390 px his shoulder passes the edge for 0.26 s.
8. Titans without a body: the plain round balls look like a prototype. Drawn stone fists (knuckles, thumb, light from top left, dark rim), and a dizzy face in openings.
NEW END for this machine: 04:30 UTC, and be thrifty with usage (few big pictures). Order of worth: finisher (1, 4), hold (2), furnace mouth (3), bodies of 2, 5 and 8, numbers (5), fallback (8).

# lead, after filming two whole fights, in this order
A. The win is too quiet. After the last blow: 0.3 s still, he breaks up in light, a big "Victory!" fills the upper half, coins and keys burst towards the player; only then the sheet rises, already filled, never an empty cream panel. "Clean break" is an extra under it.
B. The red and white barrier strip looks pasted on. Danger is painted on the floor in perspective: glowing red ground with cracks and a soft edge, in the light of each arena; the safe side gets a warm glow with the arrows on it. (It must still read by shape, not by colour alone.)
C. His health bar is thin for a boss: twice the height, a solid brass frame, three parts with number or emblem, a white trail that follows each hit, a shake on big ones.
D. Part 3 changes to the eye: warmer or darker light, sparks, faster music (an event for sound), so that one feels the end coming.
E. Titan 3 (canyon) has a body now. In attack(): `rig.pose(m.answer ? 'idleA' : 'idleB', 260)`, since in laugh her paw moves two of the tap seals together.

# duel screen, state after this pass
- Built: finisher (`src/titan/uiFinale.ts` holds the times and what each Titan loses), hold, floor of danger, health bar, look of part 3, wishes A to E, the frog patch of titan-1.
- For sound: part 3 calls the existing cue `titanPhase` once. Faster music in part 3 is still wanted: `showPhase` in src/titan/ui.ts is the place, the music has no call for it yet.
- Not built: orbiting paws and the drifting front layer of the star.
- The one-piece pictures `titan/<n>`, `-hurt`, `-broken` are no longer asked for by src/titan.
