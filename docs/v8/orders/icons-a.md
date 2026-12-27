# icons-a: Icons, first half: everything seen on the bench and in the menus

Batch B3. Heavy render order. Builds on: hammers-a. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13, then this.

**Goal.** Redraw the 34 icons a player sees every minute in one style, whole, warm and readable at 24 px.

**What the player feels:** everything looks like it came out of one toolbox.

## Measured today
- 32 of 57 icons touch the bottom of their picture and are cut flat: chest 48 % of the last row is opaque, gift 47, lantern 41, fever 34, coin, moon and replay 31, workshop 30, help and info 29, trophy 28. Cause: `finish()` keeps a 5 px margin, but shadow shift (0.022 of the size) plus blur (0.014) needs 11 px at 211.
- Three sets that do not match: near-black ink with sparks; thin ink without metal; hairline brown. 26 symbols exist twice. The coin shows a diamond in one place and a star in another; the gem is a brilliant here and a flat teal button there; the key has two bows.
- `haptic`, `play`, `close` are flat; `trait-armored` is mud at 40 px. The purple shadow tint `(16, 8, 34)`.

## Rules for the set
- Rendered with the new light of `rig.py`, three-quarter view for objects, front view for symbols. Ink `#2A130C`; shadow tint `(38, 18, 8)`. Margin 5.5 % and 8 % below.
- Size: shown size x 3, at most 192 px. Two values of outline by shown size: 1.5 px at 48 and more, 1.25 below.
- One symbol, one model, in `icons_lib.py`: `coin()`, `gem()`, `key()`, `chest()`, `gift()` and so on, so `icons-b`, dig and chests can call the same mesh.
- At most three materials an icon, one of them brass or walnut. No sparks longer than 18 % of the object, at most two. No purple except Epic things.
- Shape first: test each at 24 px in black.

## The symbols that must agree everywhere
- **Coin:** thick brass gold, milled edge, a cut gem in relief on its face. **Gem:** cyan brilliant with a visible table and crown. **Key:** brass, trefoil bow with a violet-red garnet, two teeth. **Chest:** walnut with brass bands and one ruby. **Gift:** parcel of leather and wood with a gem seal (as in `chest-gifts`).

## The 34
Top bar and rewards: coin, gem, key (new file), chest, gift, lantern, trophy, star, xp, boost, fever, streak, stamp (new). Upgrades: power, fortune, buddy (a cog with two feet).
Dock: map (a folded path with a flag: Journey), hammers, skills (a cut gem in a claw), crystals (three on a shelf), goals (a medal with a tick). Pages: settings, info, help, lock, check, close, play, replay.
Sound: sound-on, sound-off, note, note-off, haptic. That is 34 with the two new ones.
Keep the present file names where they exist (list `src/assets/icon`), so that nothing breaks; add the new names to `icons.ts` with a drawn fallback. Symbols like tick, close, play are carved brass or enamel, not flat paths.

## Check in code (`icon_check.py`)
For every file in `icon/`: alpha on the outer 2 px at most 8 of 255; size and weight (at most 9 KB each, since they are inlined: the set must add less than 120 KB to `index.html`); average luminance between 35 and 75 %; print a contact sheet at 24, 40 and 64 px on wood, felt and parchment, in colour and grey. Run it over the whole folder and list what `icons-b` still has to do.

## Look at, to judge
The contact sheet next to today's. Then the bench, the dock and every page header at 390x745: is any icon still from another world? The five dock icons in black at 34 px must be five shapes.

## If time runs short
Coin, gem, key, the five dock icons and chest first; settings symbols last. A half-done set looks worse than the old one: finish groups that are seen together (top bar, dock, upgrade cards, page headers).

## Files
- Yours: art/icons_lib.py, art/icons.py, art/icon_check.py (new), src/assets/icon/ (the names below), src/ui/icons.ts
- Yours in this batch, shared later: `src/ui/icons.ts`. Small edits, keep what others wrote.
- Not yours in this batch: buddy-home: types.ts, engine.ts, balance.ts, debugHook.ts, rewards.ts, main.ts, hud.ts, chrome.css, drawers.ts, objective.ts, celebrate.ts; break-rare: renderer.ts; skills: kit, styles.css, geode.spec.ts.
- Beside you work: skills, buddy-home, break-rare, scenes-forge, buddies-b. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## A plan for the hour
1. First 5 minutes: look at the old pictures named here and at `docs/DESIGN_V8.md` section 2. Open one finished model in the same script family and copy its set-up.
2. To minute 15: everything blocked out in grey, one contact sheet in black at the size it is shown. Fix shapes now; later is too late.
3. To minute 40: materials, then finals of the first half in the background while you write code or meta files for it.
4. To minute 50: in the game, side by side with the old, corrections. Then the second half in the order given under "If time runs short".
5. Last 5 minutes: sizes, margins, unused files, report. What is not finished is left out cleanly.

## Checks
```bash
GEAR_SCRATCH=S/icons-a S/../bpyenv/bin/python art/<script>.py <name>      # preview small, look, then finals; 2 threads
npx tsc --noEmit && npx vitest run
npx vite build --outDir S/build-icons-a --emptyOutDir
```
- Scripts resume: one name per call, each call under a minute or in the background with a log. Never two renders of your own at once besides one preview.
- Every file: margin 5.5 % and 8 % below, outer 2 px clear, sizes inside the budget of this order; nothing under a name nobody reads.
- See it **in the game** at 390x745 and 320x568, not only as a file. Compare with the old picture side by side. If yours is not clearly better, change the shape or the light, not the shine.
- Report: contact sheet and film strips (paths under S), bytes and files added and removed, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
