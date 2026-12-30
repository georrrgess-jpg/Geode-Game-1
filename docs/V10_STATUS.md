# Where version 10 stands

Read this first when picking the work up. The rules for working beside other chats are in `CLAUDE.md`, preferences and handoffs in
`docs/HANDOFF.md`, version 9 in `docs/V9_STATUS.md` (its "Rules that must hold" still hold, the Safari ones above all).

## In short
- Version 10, a general update made in one hour on 29 December 2026 (22:55 to 23:51 UTC), on `claude/focused-lamport-p8itqt`, by one leading chat and fifteen helpers.
  The helpers pushed to `claude/v10-*` or, where their session allowed only that, to their old `claude/v9-*` branch. All of it is merged here.
  It was merged into the shared branch on 29 December 2026 on the person's word, with version 9. It is on the game link since 30 December 2026, 01:06 UTC.
- **On the game link since 30 December 2026, 01:06 UTC:** the build of `c4475dc`, updated by account A in one step (161 files sent, 7 old Vault pictures removed).
  All 478 files were compared with the build by checksum; the player's save was untouched, and a real version 8 save opened in this build with nothing lost.
  Before it: type check clean, 1246 of 1246 unit tests, 463 of 471 browser tests with `LAYOUT_FULL=1`, and the bench, Hammers, Skins and Vault looked at
  in WebKitGTK. The person was told of the eight failures and chose to update all the same; they are the first entry under "Open". The link held `5c7a771` (version 8) before.
- A private test copy with separate progress exists on the account that built it. It is not the game link.
- Prices, pay, odds, keys and the pace of the game are as in version 9. Old saves load unchanged; nothing new in the save.
- Design and the teams: `docs/DESIGN_V10.md`.

## What is new
| Area | Version 10 |
|---|---|
| Buddy looks | eight more, 28 in all: Jade Temple Guardian (golem, Epic), Honey Queen (sprite, Legendary), Lighthouse Keeper (Barnaby, Legendary), Gingerbread Cottage (Mossy, Epic), Brass Conductor (automaton, Legendary), Blossom Kit (frost kit, Epic), Comet Pup (Emberpup, Legendary), Moon Miner (Delver, Epic); each with its own idle, trick, strike and unlock scene, one pack each. They come from the capsule like the others |
| Buddies on the bench | a cheer on Epic and better, a celebration with stars and paper on Mythic, small pastimes, asleep after about 20 s without a tap, awake with a start on the next |
| Hammer skins | four more in the Vault: Tide Pool (Rare), Lantern Keep (Epic, id `lighthouse`), Jewel Peacock (Legendary), Orrery (Celestial) |
| The bench | coins of a crack fly to the counter, which rolls up and gives off light; buying an upgrade punches the card with a gold shine and sparks; a level-up banner with a ribbon |
| Timing bar | a brass track with a cut emerald zone that breathes, a comet behind the needle, a Perfect that pops, stars that count the streak and tumble off when it is lost |
| Crystals | the first find of a crystal gets a "New for your shelf" stamp, new ones fly into their niches on the Crystals page, a finished set lights up niche by niche |
| Titans | every hit throws the Titan back, cracks of light in his colour stay, the health bar jolts and drains late, rays and a dark room for plates and the last blow, crystals pour out of him at the end |
| Deep Dig | blocks crack in stages and burst into pieces of their own picture, finds fly to their own counters, a drop to the next floor with a "Floor N" plate on chains, the boss recoils and its bar drains late |
| Journey | the way already walked glows and lights run along it, clouds drift, places ahead dimmed with their price on brass, the pin glows and bobs; the level road has gem steps and prizes in glass cases |
| Goals, Pass, Skills | cards on felt in brass frames, glass tubes that fill with light, collected coins and gems stream to a counter; skill gems in brass sockets that turn once when bought |

## Rules that must hold
- The build is **full**: 480 of 480 files (limit in `vite.art.ts`), about 71 of 72 MB. A new picture or pack must replace an old one, or packs must be joined first.
- A new buddy look is one pack (`buddy-<id>`), with its unlock scene inside; no separate `buddyhatch-<id>` pack.
- Hammer skins and buddy looks may share an id (`lighthouse`): they live in separate folders, packs and save sections.
- The wardrobe's tests count looks from `listLooks()`, never a fixed number.

## How it was checked
- Each team tested its own area (type check, the unit tests, its browser files, pictures at 390x745 and 320x568); their reports name what they left out.
- Ten code reviewers read the change in parts (buddies, hammer skins and bench, pages and timing bar, Deep Dig and crystals, Titans, the new looks,
  Goals and Pass, and the bench where several teams met); their real findings went back to the teams and were fixed, unless named under "Open".
- Visual critics took pictures of the joined build: three agents (bench, menus, buddies and side modes), one for reduced motion and landscape,
  one in WebKitGTK (Safari's engine), and cloud sessions playing as a new player, as a late player, and in WebKitGTK.
- Separate cloud sessions ran the browser tests on the joined build; their results are under "Tests".

## Tests
- On the final commit of the join: type check clean, 1246 of 1246 unit tests, build 478 of 480 files and 71.0 of 72 MB, page 4.5 MB.
- On `6b38b3d`, the first half of the join, in a separate session: break-cost 8, buddies 24, hammers 34, paint-budget 14, smooth 2, vault 28, upgrades 39 passed;
  skins 18 of 19, the one failure being the number of skins written in the test (68), now 72.
- On `7743262`, three quarters of the join: 27 of the paint-budget, buddies, skins and vault tests passed with no failure before the time limit of the run.
- On `6b38b3d`, in separate sessions: geode 25, newcomer 8, journey 25, titan 15, dig 18, goals 8, skills 8, aims 7, intro 12, saves 8, missing 6, shelf 28,
  rewards 16: **184 of 184**. With `LAYOUT_FULL=1`: layout-gate 28 of 28, scroll 10 of 10 (the rest of scroll not reached), overlap 17 failures in 4 tests:
  the light bands on the counters ("no screen cuts what moves"), the Deep Dig's floor plate ("no journey, fight or dig cuts"), the level ribbon on the streak
  at 320x568 ("an evening at place 1"), and the Journey pin on the Great Geode's prize at 390x745. All four were mended by their teams after `6b38b3d`
  (armory, rock-a, armory, vault-room); see below for the check on the final commit.
- On the final join (`a84701f`, the code of this commit): those four overlap tests, at the usual sizes (not `LAYOUT_FULL`): **7 of 7 passed**.
- The other browser tests of the final commit ran in three separate sessions in the last minutes, with three workers, each cut off by its own time limit:
  buddies, skins, hammers, vault and upgrades reached 137 of 144 tests with **one failure**: buddies.spec.ts:217 "early on the Buddy card leads to the page, and closing it
  lets the pictures go", 95.58 where less than 95.38 is allowed (line 239). Some new pictures are kept after the page closes, perhaps the Vault's that are now
  unpacked early, or the new looks; find which, never raise the limit. Geode, goals, rewards, journey, skills, saves and most of titan reached 112 of 123 with no
  failure; dig did not run there (dig.spec passed for its team). The layout files (layout-gate, shelf, newcomer, scroll, overlap up to the evening at place 5; aims, intro and missing not confirmed) reached
  100 of 114 at the usual sizes with no failure.

## Open, for the next round
- **Mended in `5824fb0`: the eight browser tests that failed on `c4475dc`** (full run of 471, `LAYOUT_FULL=1`, 30 December 2026). No test was changed.
  On `5824fb0`: types clean, 1246 of 1246 unit tests, 478 files, 470 of 471 browser tests, the eight among them. The one failure is new:
  `shelf.spec.ts:294` saw the closing page move 2.5 px where more than 10 is asked, with three parts of the suite running at once. Alone it passed
  6 of 6, and so did the build of `c4475dc`: it samples frames, and a busy machine drops them. Not on the game link yet. What the eight were:
  - `overlap.spec.ts:279` at 844x390, places 1, 5 and 8: "Perfect!" or "Jackpot!" stands over the start of "Streak x1.1" for about half a second
    (`src/render/fxGrade.ts`; seen in pictures too).
  - `overlap.spec.ts:50` at 390x844 and 430x932: `.rs-still-part` is cut at the left on the Goals page, in Goals and in Titans (`src/ui/rewards.css`).
  - `overlap.spec.ts:151` at 844x390: `.rs-ring` is cut at the left of the "granted" reward (`src/ui/rewards.css`).
  - `scroll.spec.ts:113`, early player at 390x745: the Goals list on its side is 329 px long, then 328.
  - `buddies.spec.ts:217`: 95.32 where less than 95.11 is allowed after the Buddies page closes (as under "Tests").
  "Sixty strikes" passed in this run.
- **Reduced motion on the bench**: a crack still plays the whole swing, the shards, the streaks of light, and on a golden rock a dark frame and then a
  bright flare (`src/render/renderer.ts`). Older than version 10, but it should go.
- **Reduced motion in the Vault**: an opening may start with about 0.2 s of a large bright disc where the door will be (see the commit log for whether it was fixed).
- **The first minutes** (seen by the new-player critic, all older than version 10): menus that are still locked react to a tap with nothing, no hint;
  "Goal done" and then "Collect" feel like two claims of one goal; the "New crystal!" tip stays in the panel for later cracks; for about 150 ms the Power
  card shows through before it slides in; the "Power up" bubble comes back after every crack and covers the card at 320x568.
- **Landscape 844x390**: the hammer at rest stands very large beside the rock; the Goals columns are uneven; the Hammers name plate touches the bottom;
  the Buddies Looks tab shows one row behind the "Worn" bar.
- **The Hammers page** opens with an empty stand for about 0.3 s the first time, while its pictures load.
- **Unlock scenes of looks** have no paint test of their own; dress-d measured most at 2.7 to 3.0 screens usual, 3.7 to 3.9 worst (limit of hatching
  3 and 3.5), Phoenix Pup 3.8 and 5.2. Trim the light behind them, never a limit.
- **"Sixty strikes"** of `paint-budget.spec.ts` is **not green**: run alone on the crystals team's final commit it failed "late in the streak", 2.63 of 2.53 (version 9 passed
  it alone once); twice more beside other tests (2.477 of 2.460, 6.72 of 6.5). It passed in the run of 14 on `6b38b3d`. Find the cause; never raise the limit.
- **WebKitGTK**: the glow and the pin of the Journey looked still in two pictures 0.8 s apart; the sun and moon of the Floating Isle pass in front of its dome.
- **Debug only**: `forceRarity` with a lower-case name breaks the bench; `forceSkin` seemed to land one opening late for a critic.
- A late-player critic found the "Your find is safe" card on every visit to the Vault: it stays until "Lovely" is pressed, which the script never did;
  check on a phone that it really goes.
