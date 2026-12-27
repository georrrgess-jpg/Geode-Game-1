# rocks: The rocks: nine places, each find its own silhouette

Batch B4. Heavy render order. Builds on: break, hammers-a. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 7 for this job, then this.

**Goal.** Render the rocks again so that they belong to the world, stand out from the room, and show by their shape what may be inside.

**What the player feels:** they want to hit it. And when a strange one rolls in, they know before the needle starts.

## Measured today
- The rocks look like photo scans beside toy-like Titans, buddies and islands: noise stone with high local contrast.
- **The rare rocks are stickers:** `*-rare`, `*-epic`, `*-mythic` add the same three crystal clumps at the same places to all nine rocks; `*-golden` is a repaint. After an hour every place looks alike. All half shells are the same grey-violet inside.
- Purple rocks in purple rooms: grey value 114 against 109 beside it at place 8, 158 against 149 at place 5.
- The studded rock wears 11 framed jewels of up to 36 px and hides rock and cracks.

## The rock
Rounded worn edges, two-tone blotches (as `titans_lib.rock()` does), 40 % less small bump, a few large planes that catch the key light. A 3 px warm rim on the upper left baked in; a contact shadow of 1.7 r by 0.28 r at 45 % as its own picture. Values 55 to 75 %. It is drawn at a radius of 96 px, 215 px wide at three times density: render 640 px.
| Place | Stone | Colour rule |
|---|---|---|
| 1 Riverbank | river granite, moss, a white vein | grey-green, warm |
| 2 Basalt Cliffs | columns broken off, hexagon edges | blue-black with rust |
| 3 Sandstone Canyon | layered cake of sand, wind-worn | ochre and rose bands |
| 4 Amethyst Grotto | rough geode skin, violet peeping | grey with violet (the one purple place) |
| 5 Frozen Cavern | blue ice round dark stone | deep blue core, pale edge |
| 6 Magma Rift | black crust, ember seams | black and orange |
| 7 Royal Vault | dark green marble with gold inlay | deep green and gold, not purple |
| 8 Meteor Crater | iron meteorite, thumb-print hollows | midnight steel `#14305C`, ice blue seams |
| 9 Coral Lagoon | reef limestone with coral and shells | cream, coral, teal |

## Shape says rarity (per place, from the same block)
- **Common** whole. **Rare** cracked open a finger wide, blue light in the gap. **Epic** a crown of its crystals grown on one side, breaking the outline. **Mythic** shell plates float a finger off a lit core. **Golden** cast in ingot facets with gold dripping. **Studded** five set gems of 18 px in a belt, cracks stay visible. **Armoured** iron bands with a lock; **twin** two grown together, a waist; **volatile** swollen, hot seams.
- Three or four **scars** per rock as separate overlay pictures for rocks that need more hits.
- **Halves:** outside in the place's stone, inside banded agate and druse in the **place's** colour; real thickness; for the break styles a cap, three peel strips and five shatter pieces from the same rock.

## Files
Per place, pack `geode-<n>` as today (`geode/<n>-<name>.webp`); at most 420 KB a place, place 1 inlined at most 260 KB. Keep names the code reads; list new ones in `geodeMeta.ts` with their pivots. Use 24 samples and the denoiser, 640 px only for whole rocks, 384 for halves, 192 for pieces.
Renderer: replace drawing of the parts only; beats and timing belong to `break`. Rehearse new names. Fallback as today.

## Look at, to judge
- Grid of nine places by five finds at 80 px, in grey: rows and columns both readable? - Each rock on its room: grey difference at the outline 45 or more on three quarters of the edge (measure it).
- Break strips of three styles at two places: halves seem to come out of this very rock.

## If time runs short
What you leave goes to `world-b` in the last batch: list it in your report by file name.
Places 1, 2, 3, 6, 8 first with all finds, then 4, 5, 7, 9. Pieces for peel and shatter last (the drawn ones stay).

## Files
- Yours: art/geodes.py, art/geodes_lib.py (new), src/assets/geode/, src/render/geodeSprites.ts, src/render/geodeMeta.ts, src/render/geodeRenderer.ts, src/render/geodeTraits.ts, src/render/geodeShell.ts
- Yours in this batch, shared later: `src/render/renderer.ts`. Small edits, keep what others wrote.
- Not yours in this batch: goals: types.ts, engine.ts, rewards.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, kit, styles.css, icons.ts, celebrate.ts, geode.spec.ts; sound-core: sound.ts, cues.ts.
- Beside you work: goals, skins-menu, sound-core, scene-primordial, skins-2. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/rocks S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-rocks --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
