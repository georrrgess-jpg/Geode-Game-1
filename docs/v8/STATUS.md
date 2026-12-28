# Version 8: state of the work
Kept by the coordinating chat. Every round adds what is new; times in UTC.
Plan since 02:47: building ends at 04:30, or earlier when the usage plan asks for it; joining until 05:15, then a test version and the revision rounds.

| Branch | Orders | State | Last commit | Open point |
|---|---|---|---|---|
| v8-skins-a | skins-2, skins-3 | finished, 18 skins | 072efaf | none |
| v8-skins-b | skins-4, skins-5 | 11 skins or more in, going on | e7703b2 | none |
| v8-titans-a | titan-1, 2, 3 | Titan 2 finished; 1 and 3 drafts, saved, not to be merged yet | d306555 | none |
| v8-titans-b | titan-4, 5, 7 | Titan 5 in, 7 being repaired | cf2840c | none |
| v8-icons-lands | icons-a, journey-lands, titan-8, icons-b | icons-a, journey-lands, titan-8 in | 46da04e | none |
| v8-world | rocks, places, chest-gifts (pictures) | rocks and places working, chest pictures in | 9667ef3 | none |
| v8-vault | vault-front, scenes-forge, scene-primordial, skins-menu, vault-ten | pictures of three scenes in | e52f4aa | stills scale, see above; scene pictures not read yet |
| v8-menus | skills, hammer-shop, dig-page, crystals-settings | skills finished; shop, dig page, crystals saved unfinished | 6b48ca0 | sheetShop.ts: base changed the guard icon, take the new file |
| v8-sound | sound-core, sound-rare, sound-voices | sound-core saved unfinished | 3f32a9d | 3 of 25 sound tests fail until the packs are baked again; not to be merged yet |
| v8-duel | titan-screen, titan-more | first round of the new fight in | 8d34232 | none |
| v8-journey | journey, goals | saved unfinished | 0b57aa1 | not reviewed, not to be merged yet |
| v8-break | break-rare | working | 8d95908 | none |
| v8-upgrades | upgrades, chest-gifts (screens) | working | 6217bc7 | none |
| v8-buddies | buddies-b, buddies-c | working | 31ab1e5 | none |
| v8-buddy-home | buddy-home | working | b8dc422 | none |
| v8-moments | rewards, onboarding | just started | 609b545 | none |

## Files where several branches meet
Watched at every joining: `geode.spec.ts`, `kit.ts`, `kit.css`, `styles.css`, `icons.ts`, `drawers.ts` (menus, journey, duel, icons); `types.ts`, `engine.ts`, `main.ts`, `hud.ts`, `chrome.css`
(journey, duel, the leading chat); `renderer.ts` (vault, the leading chat); `src/dig/uiArt.ts` (icons); `src/vault/uiArt.ts` (vault).

## Tests of the joined tree
| Time | Base | Types | Build | Unit | Browser | Open |
|---|---|---|---|---|---|---|
| 02:08 | `0c7f5e6` and claims only | clean | 336 files, 32 MB, page 3.3 MB | 821 of 822 | 64 of 66 | pacing: 18 shards at the first prestige, limit 17; layout gate: place chip under 44 px, streak line cut on the re-cut screen at 390x745, contrast of the goal count (all in the base) |
| 02:21 | `02c6013` and all helpers | clean | 344 files, 33 MB, page 3.2 MB | 830 of 830 | 65 of 66 | layout gate, re-cut screen at 390x745: contrast of the goal count 2.3 (base, `chrome.css` line 271) |
| 02:45 | `d44f399` and all helpers | clean | 414 files, 42 MB, page 3.4 MB | 864 of 864 | next round | files: 66 left under the limit of 480; the 24 old Titan pictures can go once all eight bodies are in |
