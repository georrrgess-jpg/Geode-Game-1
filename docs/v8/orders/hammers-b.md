# hammers-b: The nine special hammers and their forge steps

Batch B2. Heavy render order. Builds on: hammers-a. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 4 and 11 for this job, then this.

**Goal.** Render the nine special hammers at the new level, each with a turntable and three forge parts.

**What the player feels:** "I am saving for that one." Nine hammers that nobody could mix up.

## Measured today
The 14 heads are varied, but each has the same turned handle, the same angle, flat frontal light: they read as badges. `prism` is cut at the top; prism and starfall burn out to white. On the bench the cosmic hammer's purple melts into the purple room. The best of today: `gold` and `brass` (references).

## How
Use `art/turntable.py` and the light of `hammers-a` exactly: 16 frames from -35 to +35 degrees, 384x512 a frame, 1536x2048, at most 300 KB; bench picture 448 px from frame 8; nothing cut; highlights above 245 at most 8 % of the area. Keep ids, prices and names. Three families of haft so that grips differ too.

| id | Haft | Head and idea | Moves in the sway (baked) | Colour rule |
|---|---|---|---|---|
| magnet | leather, copper wire wound | horseshoe of blued steel between two brass jaws, iron filings that stand up like fur, a compass in the cheek | needle lags behind the turn | steel and red enamel |
| guard | carved oak with a lion's foot | a kite shield bent round an oak block, enamel gem field, riveted rim | none | emerald and silver |
| fever | charred wood, brass collar | a small furnace with a mica window, a chimney, a bellows on the back | flame behind mica flickers over 16 frames | black iron, ember |
| prism | white ash, glass beads | a faceted glass block in a brass frame, light split inside into six bands | bands slide | clear glass, walnut, never white |
| lucky | bent cherry wood | a jade four-leaf press between two horseshoe nails, a tiny slot of coins behind glass | coins tilt | jade, gold |
| cosmic | dark steel, leather | an orrery: midnight enamel ball, three brass rings, four gem planets | rings turn a third | navy `#14305C` and brass, no purple |
| drill | hazard-free: canvas grip, steel | a spiral of three hardened cutters on a gearbox with an oil glass | bit turns one flute | steel, ochre enamel |
| ember | basalt, black leather | lava rock held by iron claws, light in the cracks, a drip | light wanders | black, orange |
| starfall | white gold and walnut | a fallen iron star with Widmanstaetten pattern, gold nails, a trail of set diamonds down the neck | glints travel | dark iron and gold |

## Forge steps
Each step is a real part, modelled in the same scene and rendered alone at rest angle into one sheet `hammer/<id>_forge.webp` (3 cells of 448x448, at most 120 KB), laid over the bench picture at the same pivot:
I a collar band with one gem; II inlay on the haft and a sharper face; III a crest or second metal over the head that changes the outline by at least 6 %.
In the shop the steps show at rest frame 8 only, faded out during a turn. Write the order in `hammerSheets.ts`: `forge: { sheet, cells: 3 }`, and draw them on the bench in `hammerDesigns.ts` from `HammerVisual.forge` (`wire`). A step without a picture draws nothing.

## The bench
Check each at 120 px on the benches of places 1, 4, 6 and 8: rim light `#FFF2C4`, 2 px, on the upper left edge; the hammer must be the brightest thing after the rock. Element effects in `hammerElement.ts` stay as they are.

## Look at, to judge
- Row of nine at 60 px in grey: nine shapes. Row of nine at 230 px in the room: which would you buy? If one gets no vote, change its idea, not its shine.
- Steps I to III as a strip: a stranger must see which is higher.
- Each turntable as a strip of 16: no jump.

## If time runs short
Order: cosmic, starfall, ember, magnet, prism, guard, fever, lucky, drill. Hammers that miss a sheet still get the new bench picture. Forge sheets last: the notch alone shows the step until then.

## Files
- Yours: art/hammers_special.py (new), src/assets/hammer/{magnet,guard,fever,prism,lucky,cosmic,drill,ember,starfall}.webp, src/assets/hammer/<id>_turn.webp, src/assets/hammer/<id>_forge.webp, src/render/hammerSheets.ts, src/render/hammerDesigns.ts
- Not yours in this batch: titan-screen: types.ts, engine.ts, debugHook.ts, storage.ts, cloud.ts, main.ts, objective.ts; vault-front: renderer.ts, hud.ts, chrome.css; hammer-shop: kit, drawers.ts, styles.css, icons.ts, celebrate.ts, geode.spec.ts.
- Beside you work: hammer-shop, titan-screen, vault-front, skins-1, buddies-a. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/hammers-b S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-hammers-b --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
