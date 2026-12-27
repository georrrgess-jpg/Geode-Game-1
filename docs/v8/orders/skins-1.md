# skins-1: Skins, lane 1: the three Primordial and two Celestial

Batch B2. Heavy render order. Builds on: registry, rules. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 6 and 8 for this job, then this.

**Goal.** Make the three rarest skins of the game and two new Celestial ones: the pieces the whole chase is about.

**What the player feels:** they have never seen anything like this in this game, and they know it in half a second.

## How a skin is made (same for every lane)
- **It is a hammer first.** A striking face, a collar and a haft with brass at both ends, readable at 60 px. Measured today: rubberduck, sandbucket, honeycomb and cactus do not read as hammers; honeycomb is a flat plate.
- **Materials** from the style guide: wood, brass, leather, stone, cut gems, glass. No plain plastic. Share: 45 % wood or stone, 30 % metal, 20 % gem, 5 % glow.
- **Scene code** in the lane's own script, using `skins_lib` helpers and the exporter of `art/skins.py`: parts the game moves are separate renders. Same frame, pivot and light as the old skins, key to fill 4:1.
- **Files:** `src/assets/skins/<id>_<part>.webp`, longest side 512 px at most, all parts of a skin at most 170 KB; a still `stills_<id>.webp`, 320 px, at most 24 KB; `src/vault/skins/<id>.meta.ts` from the exporter; `src/vault/skins/<id>.ts` by hand (the `SkinModule` of the registry). Nothing cut: 5.5 % margin.
- **Moving parts by rarity:** Common 2 parts and one small habit; Rare 3 and a short trail; Epic 4 and a full trail, six small crystals grow at a Perfect and shatter after 400 ms; Legendary 5 to 6, idle movement of its own, a gold ring and embers at a Perfect; Celestial 6 to 8, two depths, an aurora or star trail, its constellation flashes at a Perfect, `constellation` of 12 to 18 points.
- **Impact:** 1.15 s, drawn about the contact point in `unit` (the rock's radius). Its own thing flies: gears, petals, notes, never the white four-point star. At most 24 sprites, no canvas made, light at most 35 % and 0.5 of the rock wide.
- **What a skin may know:** `mood` from `_kit.ts` (`streak fine since blows perfects tint titans`), nothing else. Pick hues, eighth Perfects and flashes from it, in `draw` and in `impact`.
- **Voice:** set `voice` so the strike gets the right layer, `motes` for its opening scene.
- **Order for each skin:** block out, one 256 px picture, look, fix, 60 px and 230 px check, parts, module, next. About 10 minutes each: a good simple idea beats a rich muddled one.

## Primordial is a different kind of thing
- Material: **polished black obsidian, split by veins of living gold**, with every hue travelling through the gold. Only this rarity may use black. Colours `#120A08`, `#FF4A3D`, `#FFE9A6`, white gold `#FFF3D0`.
- Parts: 8 to 10, at least 3 depths. The vein is its own white picture; code slides one 256 px hue ramp through it (multiply on the picture made at load, never per frame). `hues`: eight colours; each strike uses the next; the eighth Perfect in a row shows all of them for 0.9 s, behind the needle bar.
- Alive: three idle movements, one every 6 to 9 s. At rest it is 25 % larger than a Common.
- On impact the light runs into the rock's cracks **before** it opens: 120 ms, drawn from the contact point outwards, then the own burst. No bonus: looks only.
- Budget 320 KB each instead of 170. Two of the ten parts may be 640 px.
- Put shared code (vein, hues, afterglow) into `_primordial.ts`.

| id | Name, blurb | Design |
|---|---|---|
| firstgem | The First Gem. "Older than the mountain that hid it." | Head: a raw black gem the size of a fist, 24 facets, held by nothing: it floats between two obsidian claws and turns slowly. Inside a small sun. Haft: obsidian with the gold vein winding round it, white-gold ends. Idle: facets open a crack and breathe light; tiny gems circle; the claws flex. Strike: the gem flares in the hue of the turn and a ring of facets flies out and returns |
| worldheart | Heart of the Mountain. "Put your ear to it." | Head: a mountain broken open, terraces with pinprick lights, inside a beating heart of molten gold in a ribcage of rock. Haft: a root and a river of gold. Idle: the heart beats at 54 a minute, a bridge of light builds, a stone rolls down. Strike: one deep beat, veins run through the bench's edge |
| dawnbreaker | First Dawn. "The night never got over it." | Head: a black disc like a shut eye, a wing of nine obsidian feathers on each side edged in white gold. Haft: a spear of night with stars in it. Idle: the eye opens a finger and a sunrise shows; feathers ripple; stars drift. Strike: the feathers spread and the first ray sweeps low over the bench |

## Celestial
Glass and white gold, starlight blue-white, no pink: today its pink stands too near Epic's violet.
| id | Name, blurb | Design |
|---|---|---|
| nebulawhale | Star Whale. "It sings one note a year." | A whale of midnight glass with a galaxy inside swims through a white-gold ring; tail is the striking face's counterweight. Fins and tail move on a slow wave; a spout of stars. Trail: a wake of blue light |
| eclipse | The Quiet Eclipse. "Hush. Look up." | A dark moon disc slides over a crystal sun in a white-gold astrolabe frame; the corona is eight glass petals. At rest nearly shut; at a Perfect the discs part and the diamond ring flashes, small and sharp, never white over the screen |

## Look at, to judge
1. A sheet of the lane's stills at 86 px on wood, in colour and in grey, among six old skins: can each be named by a stranger? Does a higher rarity look richer without reading its frame?
2. Each skin on the bench at rest, mid swing, and +0, +120, +400, +800 ms after a Perfect. The rock must stay visible.
3. Highlights: at most 8 % of pixels above 245. Dark side never black.
4. A Primordial next to `starheart` and `worldtree`: a stranger must pick the Primordial as the rarest at once.

## If time runs short
firstgem, worldheart, eclipse, dawnbreaker, nebulawhale, in this order. A rarity with one finished skin works: the vault scales its pool. Never ship a Primordial that is only good.

## Files
- Yours: art/skins5.py (new), src/assets/skins/<id>_*.webp, src/assets/skins/stills_<id>.webp and src/vault/skins/<id>.ts, .meta.ts for firstgem, worldheart, dawnbreaker, nebulawhale, eclipse; src/vault/skins/_primordial.ts (new)
- Not yours in this batch: titan-screen: types.ts, engine.ts, debugHook.ts, storage.ts, cloud.ts, main.ts, objective.ts; vault-front: renderer.ts, hud.ts, chrome.css; hammer-shop: kit, drawers.ts, styles.css, icons.ts, celebrate.ts, geode.spec.ts.
- Beside you work: hammer-shop, titan-screen, vault-front, hammers-b, buddies-a. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/skins-1 S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-skins-1 --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
