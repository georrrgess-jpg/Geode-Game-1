# Work order W1 `smooth`: no hitch when a geode cracks, and a picture that stays sharp

Read first: `/tmp/claude-0/s/834942362517/scratchpad/v7/BRIEF.md`, then the section `# audit:perf` of
`/tmp/claude-0/s/834942362517/scratchpad/v7/findings.md` (every finding there names its file and line), and the
measuring scripts in `/tmp/claude-0/s/834942362517/scratchpad/v7/audit/perf/` (`breaks.cjs`, `idle.cjs`, `q.cjs`,
`firsttap.cjs`, `prof.cjs`): reuse them, do not write new harnesses.

## Goal
The player's first complaint for many rounds is lag when a geode cracks. The review found the canvas
renderer itself is fine; frames are lost to work done at the wrong moment. Remove that work from the
moments that matter, and stop the game from going soft for the whole session after a slow start.
This machine is heavily loaded: judge by COUNTS (canvases created, readbacks, long tasks, drawImage
calls), not by milliseconds.

## Files you own
- `src/render/quality.ts`, `blit.ts`, `geodeRenderer.ts`, `geodeSprites.ts`, `geodeUtil.ts`,
  `fxSprites.ts`, `fxBreak.ts`, `fxCelebrations.ts`, `fxReveal.ts`, `fxRarity.ts`, `fxShowcase.ts`,
  `fxBanner.ts`, `fxAtmosphere.ts`, `fxMath.ts`, `vfx.ts`, `renderer.ts`
- `src/audio/sound.ts` (only the prewarm queue, `step`, `build`, `unlock`), and you may read but not
  restructure `cues.ts`, `instruments.ts`, `music.ts`
- a new `src/render/spriteBounds.ts` and the small script that writes it
- Seams: `src/main.ts` only at the `quality.sample` / `quality.settle` lines; `src/render/bgChips.ts`
  only inside the function `drawTag` (another builder owns the rest of the `bg*.ts` files and has been
  told to leave `drawTag` alone).
- `src/ui/chrome.css`, `src/ui/kit.css`, `src/ui/goals.css` (animations and glows only; another
  builder is restyling the place plate, `tier-chip`: leave those selectors alone), `src/ui/dom.ts`
  (`burst` and sparks), `src/ui/dock.ts`, and the looping animations of the Deep Dig and Vault stage
  buttons in `src/dig/dig.css` and `src/vault/vault.css` (not `.vo-back*`).
Not yours: `fxHeadline.ts`, `hammerSwing.ts`, `layout.ts`, `hud.ts`, `sprites.ts`, `index.html`, the
vite configs, the other `bg*.ts` files. The lead is doing page start-up and picture decoding
(`sprites.ts`: a picture is ready only once decoded) himself: leave those out.

## What to do, in this order (finish each before the next; stop where time runs out)
1. **Nothing is created inside a break.** From the final impact to +1.6 s there must be no new
   canvas, no gradient built for a sprite, and no `getImageData`.
   - `boundsOf` (`blit.ts:48-90`) must never read pixels at run time. Compute the trim boxes offline:
     a small script (Pillow in `/tmp/claude-0/s/834942362517/scratchpad/bpyenv/bin/python`, no Blender needed) that
     reads the pictures `boundsOf` is called for and writes `src/render/spriteBounds.ts`; fall back to
     the full picture box for a name that is missing from the table.
   - Extend `prewarm` (`geodeRenderer.ts`, about line 757) so that while a rock WAITS, one item per
     idle frame, everything its break will need is painted: chunks for this tier, glow, flare, shaft,
     splinter and ring sprites in this rock's actual crystal colour, rock bits, orbs, the tinted
     halves. Order by what the break shows first. Allocate `heldRoom` in `setLayout`.
   - Add a debug counter (`window.__GEODE_DEBUG__.perf = { canvases, readbacks }`, counted through the
     one `makeCanvas`-style helper each file already uses) that resets at the final impact, so a test
     can assert both are 0 at +1.6 s. Add that assertion to a unit or e2e test if one fits; otherwise
     give the lead the three lines to add.
2. **The quality ratchet (`quality.ts`, `main.ts:156-165`).** Do not sample until the sound queue is
   empty and the first sprites have decoded, and never in the first 10 s of play. Step down only after
   two bad windows out of three. Turn on `lean` effects first and lower resolution second. Never go
   below 1.5 on a screen of dpr 3 or more. Allow one step back up after 20 s with under 5% late
   frames, applied only while the phase is IDLE. Keep the public shape of `Quality` unless you tell the
   lead exactly what changed.
3. **Sound work off the first seconds (`sound.ts:375-425`, `470-510`).** In the first gesture only
   create the context, resume it and start the silent source; build the mix, reverbs and room in
   following tasks, one per `setTimeout`, dry path first so the first hit still sounds. Run the cue
   and instrument prewarm one job per `setTimeout`, only when at least 1.5 s have passed since the
   last tap, and leave `catPurr`, `introDusk` and `lampClink` (and any job you measure above 20 ms)
   until first needed. Expose `soundBusy(): boolean` for the ratchet. The game must sound the same.
4. **The HUD rests: at most six looping animations at idle** (38 today over 77 layers; see the
   findings "38 endless CSS animations" and "Glowing shadows are animated by repainting them").
   Remove the per-card crest spin, bob and glint (bake the ray wheel into a still), the nav icon
   bobbing and the endless coin and gem turn (play it once when the value changes). Keep one loop on
   the single best next action (the claim bar if something is claimable, else the cheapest affordable
   card) and CRACK's own sweep. Replace `mask-image` spins with a pre-faded picture and `clip-path`
   glints with a small star image. Every pulse that animates `box-shadow` or `filter` (`goal-beckon`,
   `beckon-gold`, `beckon-ring`, `chest-glow`, `fever-glow`, `hot`) paints its glow once on a
   pseudo-element and animates only opacity. Nothing that tells the player "you can do this now" may
   go silent; it becomes a still highlight instead. Reduced motion: no loops at all.
5. **A crack costs at most 12 DOM nodes** (27 to 29 today; `dom.ts:123-168`, `dock.ts:374-405`,
   `516-524`). Reuse a pool of 24 permanent spark nodes, cap a tap at 6 and a Jackpot at 14, no
   `clip-path`, no `void el.offsetWidth` (restart with `element.animate()`), cache the CRACK button's
   rectangle from a ResizeObserver. The button must feel as juicy as today.
6. **The buddy tag (`bgChips.ts` `drawTag`) and `vfx.ts` `drawText` (lines 700-725)**: render each
   label once to a cached canvas keyed on its text, layout and dpr, then `drawImage` it. No
   `measureText` or stroked text per frame.
7. **Per-frame garbage** (`vfx.ts:213-232`, `646-684`; `renderer.ts:719-726`;
   `geodeRenderer.ts:136-157`; `geodeUtil.ts:43-47`): only if time remains.

## Rules
- No visual downgrade: every break must look the same or better. Take before and after pictures of a
  COMMON, an EPIC and a MYTHIC break (three frames each) and compare them yourself.
- Reduced motion and the missing-art fallbacks keep working.
- Places now have their own scenery arriving from another builder; do not bake assumptions about the
  room into the break code.

## How to check
- `npx tsc --noEmit`, `npx vitest run`.
- Build to `/tmp/claude-0/s/834942362517/scratchpad/v7/build-smooth` and run `breaks.cjs` before (on the current
  build) and after: canvases created, gradients, `getImageData` calls and offscreen megapixels in the
  worst frame of a first COMMON break, a first MYTHIC break and a first break at a newly selected
  place. Target: 0 canvases and 0 readbacks between impact and +1.6 s.
- `q.cjs`: the canvas resolution after ten taps on a fresh load must be the starting one on this
  machine's good runs, and must never fall below 1.5 with dpr 3 emulated.
- `firsttap.cjs`: script time inside the first tap's handler, before and after.
- `idle.cjs` on a save with three affordable upgrades, a level prize and the Vault and Dig buttons
  showing: `document.getAnimations().length` 6 or less, layers under 40. `breaks.cjs`: DOM nodes
  created in the worst frame of a COMMON and a MYTHIC break, 12 or less.
- Pictures of the main screen at 390 x 745 and 320 x 568, at rest and during a Jackpot, compared with
  `/tmp/claude-0/s/834942362517/scratchpad/v7/tour/mid/01-main.png`: nothing missing, nothing clipped.

## Report
Before and after counts for each check; what was moved where; anything that changed visually; the
lines you changed in `main.ts` and `drawTag`; what is left of the list.
