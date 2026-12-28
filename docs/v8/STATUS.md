# Version 8: state of the work
Kept by the coordinating chat. Every round adds what is new; times in UTC.
Plan since 02:47: building ends at 04:30, or earlier when the usage plan asks for it; joining until 05:15, then a test version and the revision rounds.

| Branch | Orders | State | Last commit | Open point |
|---|---|---|---|---|
| v8-skins-a | skins-2, skins-3 | finished, 18 skins | 072efaf | none |
| v8-skins-b | skins-4, skins-5 | finished, 17 skins | 56654dd | none |
| v8-titans-a | titan-1, 2, 3 | finished | 0420c12 | none |
| v8-titans-b | titan-4, 5, 7 | finished | 129337d | none |
| v8-icons-lands | icons-a, journey-lands, titan-8, icons-b | finished | 581a065 | the land pictures are read by nobody until journey is in |
| v8-world | rocks, places, chest-gifts (pictures) | rooms and chest pictures in, going on | 026ef25 | none |
| v8-vault | vault-front, scenes-forge, scene-primordial, skins-menu, vault-ten | scenes in work | 345b110 | does not join: 2 places in uiArt.ts, helper merges |
| v8-menus | skills, hammer-shop, dig-page, crystals-settings | skills finished, the rest in work | c050e4b | does not join: 6 places against 958bf17, helper merges |
| v8-sound | sound-core, sound-rare, sound-voices | sound-core finished and merged, going on | 08df126 | none |
| v8-duel | titan-screen, titan-more | new fight screen in, going on | d922183 | none |
| v8-journey | journey, goals | pacing fixed, in work | b60d5d9 | does not join: 20 places in 8 files against 958bf17, helper merges |
| v8-break | break-rare | about 3,000 lines in work | 8d95908 | own work not pushed yet, asked at 03:16 |
| v8-upgrades | upgrades, chest-gifts (screens) | in work | 6217bc7 | own work not pushed yet, asked at 03:16 |
| v8-buddies | buddies-b, buddies-c | Gearwing, Frostkit, Emberpup in, going on | 1bb6677 | none |
| v8-buddy-home | buddy-home | in work | b8dc422 | own work not pushed yet, asked at 03:16 |
| v8-moments | rewards, onboarding | in work | 609b545 | none |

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
