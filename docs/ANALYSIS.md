# GEODE CRACK v2: audit of what the request did not mention
Audio director's review, for the lead and reviewer. "Sim" means a scripted player driving the real
engine for 90 minutes (average aim, buys greedily, claims everything), not a human playtest.
"Lead" means a frozen file only the lead may change. P1 = fix before release.

## Pacing and economy (biggest risk in the build)
1. P1 Places are gone at once. Sim: all 8 unlocked by minute 1.3 (skilled: 0.5). Grade x rarity x
   streak x fever income dwarfs `unlockCost`. Owner: `data/catalog.ts` (lead).
   Tested fix: 0, 15K, 400K, 5M, 50M, 400M, 3B, 20B gives T2 0.8 min, T3 2, T4 16, T5 47, T6+ later.
2. P1 Gem hammers are gone by minute 8, then 2,900 gems sit unspent. Owner: `data/catalog.ts` (lead).
   Tested with fix 1: gem costs 250, 600, 1200, 2000, 3000, 5000 gives 4 hammers in 90 min.
3. P1 Prestige runs away: 436+ shards (over x200 coins) after one session. Raise `PRESTIGE_DIVISOR`
   until a first prestige is worth 3 to 10 shards, after fix 1. Owner: `game/balance.ts` (lead).
4. P2 Rewards are so frequent they stop feeling like rewards: a re-cut offer every 18 s, fever every
   30 s, a chest every 50 s. Try `FEVER_EVERY` 25, `CHEST_EVERY` 60, and re-cut offers for Epic and
   Mythic only. Owners: `game/balance.ts` (lead), `game/engine.ts`.
5. P2 Re-run a long simulation after any balance change and assert unlock times in a test, so this
   cannot silently regress. Owner: `tests/**` (ENGINE).

## Interruptions and player wellbeing
6. P2 Daily gift can be the first thing a new player sees after onboarding. Hold it until the second
   session or about 3 minutes in, and never show two pop-ups back to back. Owner: `ui/hud.ts`.
7. P3 Good as built and worth keeping: no expiry timers, daily calendar never resets, no real money.
   Re-cut is a wager (2.5x or half): keep it optional, never default-highlighted over Sell.

## Accessibility
8. P2 Timing is the whole game and has no assist. Add "Relaxed timing" (slower needle, wider Perfect)
   in Settings; store it in the save. Owners: `shared/types.ts` (lead), `game/engine.ts`, `ui/sheetSettings.ts`.
9. P2 Text of 8 to 9.5px (level badge, boost tag, pips, toasts, rarity cells) is unreadable on small
   phones. Use 11px as the floor. Owner: `styles.css`.
10. P2 `index.html` sets `user-scalable=no`, which blocks zoom for low vision. Drop it and rely on
    `touch-action` to stop double-tap zoom. Owner: lead.
11. P3 Motion follows only the OS setting. Add a "Reduce motion and flashes" toggle that the renderers
    read. Owners: `ui/sheetSettings.ts`, `render/*`, lead (save field).
12. P3 Grade, rarity and reward results live on the canvas. Mirror them into one polite live region for
    screen readers, and keep rarity distinct by shape as well as colour. Owners: `ui/hud.ts`, `render/geode*.ts`.

## Settings and robustness
13. P2 Two controls are both labelled "Music" (slider and toggle) plus a "Sound" toggle. Keep the two
    sliders and one "Mute all". Keep the `mute-toggle` and `music-toggle` test ids or update the tests.
    Owner: `ui/sheetSettings.ts`.
14. P3 iOS Safari has no vibration: hide the Vibration row when `navigator.vibrate` is missing.
    Owner: `ui/sheetSettings.ts`.
15. P2 Two open tabs overwrite each other's progress. Listen for the `storage` event, or stop saving in
    the older tab. Owners: `save/storage.ts`, `game/engine.ts`.
16. P2 Progress exists only in `localStorage`, which browsers may evict (Safari after a week unused).
    Offer "Copy save code" and "Restore" in Settings. Owners: `save/storage.ts`, `ui/sheetSettings.ts`.

## Performance
17. P3 Headless Chromium at 390x844 DPR 2: 16.7 ms median frame, 33 ms at the 95th percentile, same
    with a sheet open. Profile on a real low-end phone; skip or halve canvas redraw while a sheet or
    modal covers the stage. Owners: `main.ts` (lead), `render/renderer.ts`.

## Audio (done in `src/audio/*`, notes for others)
18. Browsers keep sound off until the first tap, and the iPhone silent switch mutes it. The title's
    "tap to begin" covers the first; do not remove it. Owner: `intro/*`.
19. Cost: about 24 MB of synthesized samples, about 1 s of CPU sliced from load, up to 40 music voices.
    Levels, silence gaps and clipping were measured; nobody has listened yet. A human listen on a
    phone speaker and headphones is the one check still owed.
