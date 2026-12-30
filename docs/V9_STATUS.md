# Where version 9 stands

Read this first when picking the work up. The rules for working beside other chats are in `CLAUDE.md`, preferences and handoffs in
`docs/HANDOFF.md`, version 8 in `docs/V8_STATUS.md` (its "Rules that must hold" still hold).

## In short
- Version 9, "the beautiful update", was built on 29 December 2026 on `claude/focused-lamport-p8itqt` by one leading chat and sixteen helpers
  on branches `claude/v9-*`. All of them are merged there. It was merged into the shared branch together with version 10 on 29 December 2026. It is on the game link since 30 December 2026, 01:06 UTC.
- A private test copy with separate progress exists on the account that built it. It is not the game link.
- Tests: every browser test ran on `beb94d5` with `LAYOUT_FULL=1` for the layout files: 468 of 470 passed. The two others named the bare back wall of the Vault and of
  the hammer room, which are wider than their frame on purpose; the walls now count as scenery like the front wall and the curtains (`tests/e2e/fit.ts`), and both pass.
  After the last mends (Safari, the wall's name) the type check, 1234 of 1234 unit tests, and the vault, buddies, skins and openings tests passed again; the other
  browser files were not repeated for them.
- Design: `docs/DESIGN_V9.md`. What the builders left behind: `docs/v9/notes/`.
- Prices, pay, odds, keys and the pace of the game are as in version 8. Old saves load unchanged; the save has one new section, `wardrobe`.

## What is new
| Area | Version 9 |
|---|---|
| Geodes | all nine rocks modelled again, each with its golden, epic, mythic and radiant dress, new halves with bands and real six-sided crystals inside |
| The break | cracks run out from the place that was hit, two clean halves part, the find rises free and in front and catches the light |
| Crystals | all 54 again as cut glass gems on carved stands, larger pictures, a light that wanders through them |
| Hammers | the five hammers of Power, the nine for gems and from the mine again with engraving, inlays and gems; a swing with weight, a sign of its own for each |
| Hammers page | the skins live here: **Hammers / Skins** under one large stage that shows what the player holds; collector cards with a frame for each rarity, "Try" strikes a rock on the spot |
| Vault | a rendered chamber with a jewelled door that turns, unbolts and swings open into the rarity's own hall; the won skin fills the scene, its card turns over once |
| Buddy skins | twenty whole new looks for the 17 buddies with own pictures, idle, trick, strike effect and unlock scene |
| How buddy skins are won | the Vault's buddy capsule: full after 5 opens the first time, then after every 20; it offers three, the player keeps one. Three are won by a feat: 24 Titan stars, all nine places, all 54 crystals. No new currency |

## Rules that must hold
- Limits of one build (`vite.art.ts`): 480 files, 72 MB, page 6 MB. Version 9 stands at 466 files, 69 MB, page 4.3 MB, so a new picture has to replace an old one.
  Rocks stay under 420 KB a place, buddy skins under 230 KB.
- After new pictures: `python3 art/sprite_bounds.py`; after rocks also `python3 tools/v8/rock-hearts.py`; after hammer skins `node tools/v8/skin-bounds.cjs`.
- Two branches that both make pictures collide in `geodeMeta.ts`, `crystalMeta.ts`, `chipSpots.ts`, `rockHearts.ts` and `spriteBounds.ts`. The last two are made again; the others
  hold one entry for each rock or crystal, so take each entry from the branch that rendered that picture.
- The moment of contact of a swing does not move; the tap must feel as quick as before.
- A late test save that has reached all nine places has earned The Floating Isle, and its scene opens over the bench. Tests that want the bench use `LOOKS_WON` from `tests/e2e/looks.ts`.
- Pictures of a buddy skin load only when it is worn or shown.
- The big last frames of the Vault's openings are close to their paint limits (Celestial 4.6 screens). Trim the light behind the skin, never the limit.
- **Look at every new page in Safari's engine before it goes on the game link.** Chromium hid three faults of version 9 that every iPhone would have shown.
  `python3 tools/v9/safari.py` takes the pictures (its head says how). What Safari does differently:
  a percentage in an animated `transform` is worked out once, before the picture has a height (centre with `inset: 0; margin: auto` and a known `aspect-ratio`,
  let the animation only turn); two things at the same depth inside `preserve-3d` may swap places (give each its own `translateZ`);
  `text-wrap: pretty` in a very narrow column puts one word on a line (use `wrap` there); a button with a picture needs `align-items: stretch`.

## Known and open
- Nothing was looked at on a real phone, only in Chromium and in WebKitGTK.
- A few last frames are close to their paint limits: Celestial 4.6 of 4.6, Legendary 6.5 of 6.6, Epic 2.9 of 3 screens. On a slow machine the scenes turn "lean" by
  themselves, so a passing test there proves less.
- "Sixty strikes in a row" is measured on a real clock and can exceed its limit on a busy machine; run it alone.
- Rendering places 6 to 9 again with `art/geodes9b.py` gives files a little over 420 KB; the last step was a WebP encoding at quality 73 to 81.
- Old styles `.vk-*`, `.vp-skins` and `.vs-tabs` in `src/vault/vault.css` are no longer used.
