# Version 8: state of the work
Kept by the coordinating chat. Every round adds what is new; times in UTC.
Plan since 02:47: building ends at 04:30, or earlier when the usage plan asks for it; joining until 05:15, then a test version and the revision rounds.

| Branch | Orders | State | Last commit | Open point |
|---|---|---|---|---|
| v8-skins-a | skins-2, skins-3 | finished and merged, 18 skins | 072efaf | none |
| v8-skins-b | skins-4, skins-5 | finished and merged, 17 skins | 56654dd | none |
| v8-titans-a | titan-1, 2, 3 | finished and merged | 0420c12 | none |
| v8-titans-b | titan-4, 5, 7 | finished and merged | 129337d | none |
| v8-icons-lands | icons-a, journey-lands, titan-8, icons-b | finished and merged | 581a065 | none |
| v8-world | rocks, places, chest-gifts (pictures) | finished and merged | 28ff2c9 | none |
| v8-vault | vault-front, scenes-forge, scene-primordial, skins-menu, vault-ten | finished and merged, five orders | d4fcdee | one break-cost test failed at random; v8-break d923b4a answers it |
| v8-menus | skills, hammer-shop, dig-page, crystals-settings | merged, all four orders | c009286 | none |
| v8-sound | sound-core, sound-rare, sound-voices | finished and merged | 9eb6d4a | none |
| v8-duel | titan-screen, titan-more | finished and merged | cbb7169 | the fight test fails under heavy load only |
| v8-journey | journey, goals | finished and merged | 7a639b7 | none |
| v8-break | break-rare | finished and merged | d923b4a | none |
| v8-upgrades | upgrades, chest-gifts (screens) | finished; joined here, not yet in the leading branch | 41e2da1 | clashes in celebrate.ts and sheetGoals.ts are solved in this branch |
| v8-buddies | buddies-b, buddies-c | finished and merged | 0b3933f | none |
| v8-buddy-home | buddy-home | pushed; joined here, not yet in the leading branch; helper still at work | ba6625a | later commits are not in the tested tree |
| v8-moments | rewards, onboarding | finished and merged | e871d4e | prestige button held for 1 s, sound of the level scene, "about N more rocks" line: not built |

## Files where several branches meet
Watched at every joining: `geode.spec.ts`, `kit.ts`, `kit.css`, `styles.css`, `icons.ts`, `drawers.ts` (menus, journey, duel, icons); `types.ts`, `engine.ts`, `main.ts`, `hud.ts`, `chrome.css`
(journey, duel, the leading chat); `renderer.ts` (vault, the leading chat); `src/dig/uiArt.ts` (icons); `src/vault/uiArt.ts` (vault).

## Tests of the joined tree
| Time | Base | Types | Build | Unit | Browser | Open |
|---|---|---|---|---|---|---|
| 02:08 | `0c7f5e6` and claims only | clean | 336 files, 32 MB, page 3.3 MB | 821 of 822 | 64 of 66 | pacing: 18 shards at the first prestige, limit 17; layout gate: place chip under 44 px, streak line cut on the re-cut screen at 390x745, contrast of the goal count (all in the base) |
| 02:21 | `02c6013` and all helpers | clean | 344 files, 33 MB, page 3.2 MB | 830 of 830 | 65 of 66 | layout gate, re-cut screen at 390x745: contrast of the goal count 2.3 (base, `chrome.css` line 271) |
| 02:45 | `d44f399` and all helpers | clean | 414 files, 42 MB, page 3.4 MB | 864 of 864 | next round | files: 66 left under the limit of 480; the 24 old Titan pictures can go once all eight bodies are in |
| 03:12 | `d0c3c52` and 13 branches | clean | 447 files, 51 MB, page 3.4 MB | 938 of 938 | 76 of 77 | journey, menus and vault left out: they clash with the review commit; 24 old Titan pictures can go now; under load `drawers.ts` builds pages ahead during a Titan fight (fight test fails then, passes alone) |
| 03:34 | `46cbf9a` and 12 branches | clean | 438 files, 52 MB, page 3.6 MB | 971 of 972 | next round | emberpup, see above; menus, upgrades, vault and world left out |
| 03:54 | `c2b8e1f` and 13 branches | clean | 446 files, 52 MB, page 3.5 MB | 987 of 987 | 183 of 184 | title holds 130 MB of decoded pictures, limit 120 (new rocks at 640 px, all hammers); journey, moments and upgrades left out (clashes between helpers, not with the base) |
| 04:39 | `b75a47e` and all 16 branches | clean | 456 files, 54 MB, page 3.6 MB | 1011 of 1011 | 230 of 237 | title 130 MB of decoded pictures, limit 120; two upgrade tests, two Vault tests and the Titan hall pass alone on the next tree (load, or repaired there); newcomer, see below |
| 04:50 | `789bee2` and all 16 branches (end of the building phase) | clean | 456 files, 55 MB, page 3.7 MB | 1018 of 1018 | 243 of 245, every size | title, as above; `newcomer.spec.ts` asks for 90 s between two arrivals and gets 89.99 to 92 (`CALM_REST` in `staging.ts`); the buddy tip over an open rock is repaired in this branch |
| 05:29 | `9b26ad7`, leading branch | clean | 456 files, 54 MB | 1082 of 1082 | 264 of 267, every size | Celestial copy makes canvases during its show, dawnbreaker over its paint budget (both repaired later) |
| 06:57 | `740c494`, leading branch | clean | 429 files, 55 MB, page 3.5 MB | not run here | 350 of 356, every size | next-place bar under the hammer, tier sign against the egg line, a skin card cut at the left, the word of a reminder |
| 08:08 | `60bcde3`, leading branch, candidate for the link | clean | 434 files, 56 MB, page 3.6 MB | 1165 of 1165 | 380 of 380, every size | `overlap.spec.ts` "the word of a reminder" needs 2.5 min and ran out of time once under load; passed alone |
| 08:58 | `39c9446`, leading branch | clean | 434 files, 56 MB | 1166 of 1166 | 395 of 395, every size | three tests of `break-cost.spec.ts`: a hit made a canvas; gone on `0021c52` |
| 10:05 | `2ee481d`, leading branch, candidate for the link | clean | 436 files, 56 MB, page 3.6 MB | 1200 of 1200 | 425 of 425, every size, and 22 of 22 timing tests | none |
| 10:16 | `2b486a7`, leading branch | clean | 436 files, 56 MB, page 3.7 MB | 1202 of 1202 | only the 22 timing tests, all passed | the whole suite follows at the freeze |
| 11:12 | `227e3d1`, leading branch, frozen for the last link | clean | 436 files, 56 MB, page 3.7 MB | 1204 of 1204 | 441 of 441, every size, and 24 of 24 timing and smoothness tests | none; not tried: a real phone, the sound by ear |

The findings of the first critics were checked again on `60bcde3`: see "Second look" in `docs/v8/notes/round1.md`.

One hour of `tests/diary.ts` on `227e3d1`, seeds 12345 and 7: place 2 at minute 10, never more than 3 minutes with nothing new, at most 11 and 12 minutes without a reached aim.
