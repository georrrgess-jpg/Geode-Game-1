# Version 8: state of the work
Kept by the coordinating chat. Every round adds what is new; times in UTC.

| Branch | Orders | State | Last commit | Open point |
|---|---|---|---|---|
| v8-skins-a | skins-2, skins-3 | claimed, working | 2286d08 | none |
| v8-skins-b | skins-4, skins-5 | claimed, working | f162824 | none |
| v8-titans-a | titan-1, 2, 3 | claimed, working | 2398c65 | none |
| v8-titans-b | titan-4, 5, 7 | claimed, working | f17a37a | none |
| v8-icons-lands | icons-a, journey-lands, titan-8, icons-b | claimed, working | e594672 | none |
| v8-world | rocks, places, chest-gifts (pictures) | claimed, working | 2589393 | none |
| v8-vault | vault-front, scenes-forge, scene-primordial, skins-menu, vault-ten | claimed, working | 6a729da | none |
| v8-menus | skills, hammer-shop, dig-page, crystals-settings | claimed, working | 92c798a | none |
| v8-sound | sound-core, sound-rare, sound-voices | claimed, working | 8a2530c | none |
| v8-duel | titan-screen, titan-more | claimed, working | 44e0b61 | none |
| v8-journey | journey, goals | claimed, working | 79b09d7 | none |

## Files where several branches meet
Watched at every joining: `geode.spec.ts`, `kit.ts`, `kit.css`, `styles.css`, `icons.ts`, `drawers.ts` (menus, journey, duel, icons); `types.ts`, `engine.ts`, `main.ts`, `hud.ts`, `chrome.css`
(journey, duel, the leading chat); `renderer.ts` (vault, the leading chat); `src/dig/uiArt.ts` (icons); `src/vault/uiArt.ts` (vault).

## Tests of the joined tree
| Time | Base | Types | Build | Unit | Browser | Open |
|---|---|---|---|---|---|---|
| 02:08 | `0c7f5e6` and claims only | clean | 336 files, 32 MB, page 3.3 MB | 821 of 822 | 64 of 66 | pacing: 18 shards at the first prestige, limit 17; layout gate: place chip under 44 px, streak line cut on the re-cut screen at 390x745, contrast of the goal count (all in the base) |
