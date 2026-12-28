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
| v8-world | rocks, places, chest-gifts (pictures) | rocks for nine places in | b0af55b | does not join: geodeRenderer.ts, helper merges |
| v8-vault | vault-front, scenes-forge, scene-primordial, skins-menu, vault-ten | vault-ten and scenes in | 87faa7d | renderer.ts: 1 place against break |
| v8-menus | skills, hammer-shop, dig-page, crystals-settings | shop, skills and more in, going on | 10f0ebd | celebrate.ts: imports against upgrades |
| v8-sound | sound-core, sound-rare, sound-voices | core and rarities in, voices going on | 702de91 | none |
| v8-duel | titan-screen, titan-more | victory, danger, bars in, going on | 51cf089 | none |
| v8-journey | journey, goals | merged with the base, journey with its critic | 4159cd6 | none |
| v8-break | break-rare | great finds, re-cut and fever pushed | 679c653 | renderer.ts: 1 place against vault |
| v8-upgrades | upgrades, chest-gifts (screens) | pushed, going on | 5c461c7 | does not join: hud.ts, sheetGoals.ts, helper merges |
| v8-buddies | buddies-b, buddies-c | all twelve in | 0b3933f | none |
| v8-buddy-home | buddy-home | pushed, going on | d5b544f | emberpup reaches 145 to the right, limit 140 (unit test fails in the joined tree) |
| v8-moments | rewards, onboarding | in work | 609b545 | own work not pushed yet, asked at 03:37 |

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
