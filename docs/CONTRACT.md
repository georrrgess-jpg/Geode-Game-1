# GEODE CRACK: build contract

Read this together with the frozen files:
`src/shared/types.ts`, `src/shared/layout.ts`, `src/shared/theme.ts`, `src/data/catalog.ts`, `src/game/balance.ts`, `src/main.ts`.
Those six are frozen. If one is wrong or missing something, do not edit it: say so in your report.

## Ownership (edit only your files; you may add new files with the listed names or prefix)

| Agent | Files |
| --- | --- |
| 1 Background | `src/render/background.ts`, `src/render/palettes.ts`, `src/render/bg*.ts` |
| 2 Geodes + crystals | `src/render/geodeRenderer.ts`, `src/render/crystalArt.ts`, `src/render/geode*.ts` |
| 3 Hammer, chisel, VFX, renderer facade | `src/render/hammerRenderer.ts`, `src/render/vfx.ts`, `src/render/renderer.ts`, `src/render/hammer*.ts`, `src/render/fx*.ts` |
| 4 Engine + timing bar | `src/game/engine.ts`, `src/game/timingBar.ts`, other new files in `src/game/` except `balance.ts` |
| 5 Audio | `src/audio/*` |
| 6 HUD, drawers, CSS | `src/ui/*`, `src/styles.css` |
| 7 Persistence + tests | `src/save/storage.ts`, `tests/**`, `playwright.config.ts`, `vitest.config.ts` |

Every module currently exists as a compiling stub. Replace the body, keep the exported signatures.

## Rules for everyone
- TypeScript strict. No new npm dependencies, no external assets, no network requests, no emoji anywhere in the UI (draw icons as SVG or canvas).
- `npx tsc --noEmit` must be clean for your files. Other agents edit in parallel, so ignore errors in files you do not own.
- Do not run git. Do not edit other agents' files.
- Economy and timing numbers come from `balance.ts`. Pure animation constants (durations of an effect, particle speeds) may live in your own file.
- Final report: under 15 lines, what you built, how you verified it, and anything another module must know. No code listings.

## Art direction
A warm, sunlit artisan workshop, hand-painted 2D: ink outlines `#1E1B2E` (2-4px, rounded joins), soft cel shading with one warm key light from the upper left, glossy highlights, jewel colours that pop against warm wood. Rich and tactile, never flat circles or plain gradients. UI feels like a premium casual mobile game: chunky, bevelled, hard drop shadows, springy motion. Fonts: `FONT_DISPLAY` (Lilita One) for titles, numbers, buttons; `FONT_BODY` (Nunito 800/900) for small text.

## Screen composition
The canvas fills the whole shell. The HUD is DOM on top. `computeStage(layout)` in `shared/layout.ts` gives every position; do not invent your own. Sizes to hold up: 360x640, 390x844, 430x932, 1280x800 (desktop shows a centred 9:16 card), and short landscape should still not scroll.

Stage overlay reservations (DOM, owned by Agent 6; canvas art must stay readable around them):
- Left rail, x 8..60 from stage top: Shelf, Shop, Prestige buttons.
- Top centre: geode tier chip (max width `w - 2*76`), 40px tall at stage top + 6.
- Top right, within 70px of the right edge: streak badge.
- Under the chip: toasts (must end above `geode.y - geode.r`).
- While an offer is up the timing bar is hidden; the Sell / Re-Cut panel stands over the dock's upgrade cards and CRACK.
- Below the bar: first-time hint, leaving the bottom-right 70px free for the cat.

## Canvas layer order (Agent 3 coordinates)
Background, geode back, crystal core, geode front/split, auto-chisel, hammer, timing bar or re-cut dial, particles, floating text and banners.
- Timing bar: draw `drawTimingBar(ctx, stage.bar, view)` whenever there is no recut dial and no recutOffer. It may stay visible (needle locked) during swing and split.
- Re-cut: `drawRecutDial(ctx, stage.dial, view)` when `view.recut` is set.
- Geode animation ages come from the view: `spawnAge = view.time - view.geode.spawnedAt`, `splitAge = view.split?.t ?? null`, `hitAge = view.hitAge`, `teaser = view.geode.isTeaser ? view.geode.rarity : null`.

## Engine rules (Agent 4 implements; everyone relies on them)
- Start: `storage.load()`, compute offline earnings from `lastSeen`. If at least `OFFLINE_MIN_CLAIM`, phase is `OFFLINE_CLAIM` and `offline-ready` is emitted on the first `update()` (listeners attach after creation). Also emit `spawn` for the first geode then.
- Ready phase is `IDLE`, or `FEVER` while Gold Fever is on. `view.phase` reports that.
- Spawn: `rockCount++`; every `MEGA_EVERY`th rock is a Mega-Geode (never during fever). Rarity is rolled at spawn with `rarityOdds`; teaser if non-common and `rng < teaserChance`. Changing tier or hammer while ready and unhit re-rolls the current geode without counting a new rock.
- `tap()`: ignored when paused, in `OFFLINE_CLAIM`, mid-swing, or before half of `SPAWN_TIME`. In `RECUT` it resolves the dial. With an offer up it does nothing: only `sellOffer()`, `startRecut()` or the offer's timer decide. After 0.45s of a split with no offer, it skips ahead to the next geode. Otherwise it swings.
- Swing: grade locked from the needle at the instant of the tap; `swing` event; impact `SWING_TIME` later.
- Streak (player strikes only): PERFECT/JACKPOT add 1; GOOD/MISS break it unless Streak-Guard saves it (`GUARD_COOLDOWN`). Misses in a row widen the Perfect zone (`zonesFor`). JACKPOT gives gems per hit.
- Mega: 3 hits, needle `MEGA_SPEEDUP` faster each hit, `HIT_RECOVER_TIME` between; payout uses the average grade multiplier of the three hits times `MEGA_BURST`, plus `MEGA_GEMS`.
- Final impact order: record discovery (gems, `new-crystal`, `shelf-complete` when a tier reaches 6/6), mastery (`star-up`), XP (`level-up`, `era-up`), fever charge, `split`, then either `recut-offer` or credit coins and emit `payout`.
- Re-cut offer: player strikes only, non-common crystal, not during fever. Coins are held until sold (auto after `RECUT_OFFER_SECONDS`) or re-cut. Dial win pays x2.5, miss pays x0.5, ignored for `RECUT_TIMEOUT` sells at x1. Held coins are never lost: sell them before tier change, prestige, reset, `onHidden`, `flush` on page hide.
- Fever: every 10 cracks (7 with Fever Crusher), `FEVER_DURATION` seconds, slower needle, doubled Perfect zone, `FEVER_SPLIT_TIME` respawn, x3 payouts, no offers, no megas. Fever cracks do not charge the next one.
- Auto-chisel: from level 1, strikes every `chiselInterval` with grade GOOD, only while ready, not paused, and `CHISEL_PLAYER_GRACE` after the player's last tap. It never touches the streak and never creates offers. Events carry `isAuto`.
- Paused (`setPaused`): only `view.time` advances.
- Saving: autosave every `AUTOSAVE_SECONDS`, immediately after purchase, unlock, claim, prestige, reset. `lastSeen` is stamped on save, except while offline coins are unclaimed.
- Prestige keeps gems, hammers, crystals, shelf claims, mastery, artisan level and lifetime coins; resets coins, hammer, luck, chisel and tiers.
- `claimSecret('cat')` pays `CAT_GEMS` on a `CAT_COOLDOWN` cooldown; other secrets pay nothing. All emit `secret`.
- QA hook: set `window.__GEODE_DEBUG__` (guard for no window) with configurable getters and the `GeodeDebug` methods. `particles` and `audioState` are placeholders that `main.ts` overrides. `forceFever` starts fever now; `forceRecut` makes the current ready geode EPIC and clears fever so the next tap yields an offer; `forceMega` turns the current ready geode into a Mega-Geode.

## Feel and animation (the client cares about this most)
Every unlock, upgrade, button and hidden interaction needs its own satisfying animation.
- Reveal cards (Agent 6, full-screen modal over a dim backdrop: rotating sunburst, confetti, the item drawn large with the art modules' preview functions, spring scale-in, title, name, one line, Continue): new geode tier, special hammer bought, hammer look evolution, new workshop era, Epic/Mythic first discovery, shelf completed/claimed, prestige. Queue them; show passive ones only when `view.phase === 'IDLE'` (never over a swing, offer, dial or fever). Ignore dismiss taps for the first 450ms. `engine.setPaused(true)` while any modal or drawer is open.
- Toasts (Agent 6): Common/Rare first discovery, mastery star, artisan level, streak saved.
- Upgrades: DOM burst and level pop on the card (Agent 6) plus a canvas celebration (Agent 3): hammer spins with sparks, luck swirls clover sparkles round the geode, chisel bursts gears.
- Canvas impact juice (Agent 3): smear arc, squash, chips, crystal shards, star-bursts, screen shake, 45ms hit-stop on PERFECT, 60ms on JACKPOT and Mega finale, coins and gems arcing into the HUD pills, rising grade text, prismatic rays on Mythic, a "GOLD FEVER!" banner with golden rain.
- Hidden delights: tap the lamp (swings, flickers, sheds motes), tap the window (a butterfly crosses), a workshop cat peeks now and then from the bottom-right (tap: purr, hearts, gems), tap the chisel critter (gear spin and jig), leave the game idle 10s (hammer twirls, geode wiggles).
- Respect `prefers-reduced-motion`: no screen shake, shorter effects.

## DOM test ids (Agent 6 creates, Agent 7 tests against)
`coins`, `gems`, `streak`, `artisan`, `mute-btn`, `settings-btn`, `shelf-btn`, `shop-btn`, `prestige-btn`, `tier-chip`, `fever-strip`, `upgrade-hammer`, `upgrade-geode`, `upgrade-luck`, `upgrade-chisel`, `crack-btn`, `recut-sell`, `recut-go`, `offline-modal`, `offline-claim`, `reveal`, `reveal-continue`, `drawer` (the open sheet, with `data-drawer="shelf|shop|tiers|settings|prestige"`), `drawer-close`, `shelf-tab-1`..`shelf-tab-8`, `pedestal`, `shelf-claim`, `hammer-card-<id>`, `tier-row-<n>`, `mute-toggle`, `music-toggle`, `reset-btn`, `prestige-go`.
Behaviour: CRACK fires on `pointerdown` (keyboard activation also works) and HUD controls `stopPropagation()` so they never swing. `upgrade-geode` buys the next tier if affordable, otherwise opens the tiers drawer. Reveal cards can be dismissed with `reveal-continue`.

## Visual checking
`node /tmp/claude-0/s/834942362517/scratchpad/snap.mjs <entry.ts> <out.png> [w] [h] [waitMs]` bundles a harness entry and screenshots it at DPR 2 (see the header of that file). Put your harness in `/tmp/claude-0/s/834942362517/scratchpad/agentN/`, import your module by absolute path, draw on `#c` (call `ctx.scale(2,2)`), then open the PNG with Read and iterate until it looks genuinely good.
