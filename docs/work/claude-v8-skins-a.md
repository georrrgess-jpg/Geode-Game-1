# claude/v8-skins-a
- Status: finished, ready to merge (round 1: findings A4, A5, A14). Chat: a helper of the version 8 update (`claude/focused-lamport-p8itqt`), whose leading chat merges this branch.
- Claimed: 2026-12-28 01:52 UTC. Files: new skins of the orders skins-2 and skins-3 only: `art/skins6*.py`, `art/skins7*.py`, their pictures and modules.
- Touches prices, saves, build or the game link: no
- Done: 18 skins with their pictures and modules. Tests: type check, registry and vault tests, every skin struck at 390x745 and 320x568 (reduced motion). The full unit suite gave 839 of 840: `tests/pacing.test.ts` "makes a first prestige worth a handful of shards" fails (18, limit 17), and helpers saw it fail on the base commit too. Browser tests were not run.
- Round 1, claimed 2026-12-28 04:28 UTC: `fitPic` and `cardNode` in `src/vault/uiArt.ts`, the plain card in `src/vault/skinsPage.ts`, `tools/v8/skin-bounds.cjs`, `src/vault/skinBounds.ts`,
  and the pictures and modules of cometstag, moongarden, timeglass, eclipse, nebulawhale, stormcrown, worldtree, rocketfist, honeycomb, boombox, rubberduck, sandbucket, bubblegum.
- Last step, 2026-12-28: eight older skins with new pictures (toadstool, frostpine, sapphiretide, acorncap, cactusbloom, thunderdrum, titanfist, dragonfly); the Primordial shelf on My skins, three across before a dawn (`uiArt.ts`, a few lines of `vault.css`); size at rest on the bench climbs with rarity (`src/render/hammerSwing.ts`).
