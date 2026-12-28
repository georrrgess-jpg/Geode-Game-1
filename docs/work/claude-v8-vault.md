# claude/v8-vault
- Status: finished, ready to merge. A helper branch of `claude/focused-lamport-p8itqt` (version 8), merged there by the leading chat. Claimed 2026-12-28 02:00 UTC.
- Files: `src/vault/` (without the skins), `art/scene_*.py`, `src/assets/scene/`, vault tests; small edits at named seams in `renderer.ts`, `hud.ts`, `chrome.css`.
- Handoff, 2026-12-28: finished and pushed: vault-front, scenes-forge, scene-primordial, skins-menu, vault-ten (trimmed), the opening scores wired.
  Left out: the Celestial dome and drawn constellation. After new skins: `node tools/v8/skin-bounds.cjs`. Notes: `docs/v8/notes/`.
- Last round, 2026-12-28: the words of a copy end at least 12 px over the buttons (`clearButtons` in `scenes/stage.ts`; stars and dust share a line where both fit).
  Celestial (3 s) and Primordial (4.5 s) copies have scenes of their own in `scenes/_copyGreat.ts`, with pictures from the existing packs.
  At most 4.1 and 4.4 screens painted in a frame at 390x745, held under 4.5 by `vault.spec.ts`. Not checked: a real phone, and the sounds by ear.
- Round 2 (F1, F7, B7), 2026-12-28: a great show stands in its dark, warm room until its pictures are decoded, at most 1.1 s (`onShow` in `src/ui/celebrate.ts`),
  and they are fetched ahead one Power below a new hammer and from 80 percent of the XP bar before a tenth level (`lookAhead`). A picture later than that leaves its spot empty.
  "Open again" fades over the old result; with ten keys "Open 10" is green and "Open 1" wooden. Not checked: a real phone.
- Round 2 (L8), 2026-12-28: the Rare opening has a rendered pool (`python art/scene_front.py pool`: basin, light net, splash crown, three glass drops on one sheet,
  `scene/rare_pool`, which replaces `scene/rare_drop`). `src/vault/scenes/rare.ts` repeats the places on the sheet and draws only soft rings of light itself.
- Round 2 (S1, W7), 2026-12-28: openings keep clear of the notch and the home bar (`--in-t/r/b/l` in `src/vault/opening.css`, `insets()` in `scenes/_shell.ts`; a test in
  `vault.spec.ts` sets the insets). A Primordial is won at 270 units on a foot of its own (`python art/scene_primordial.py foot`, `scene/primordial_foot`: stone above, the light of its
  veins below), a Celestial at 240 (`rank` in `scenes/stage.ts`). A Primordial copy stands at 244, because its landing paints the most. Celestial and Primordial copies paint 4.4 to 4.5
  screens of the 4.5 allowed: anything added there has to save as much. `art/sprite_bounds.py` covers only geode, buddy and hammer pictures, so it had nothing to do.
- Round 3 (art 3, end F7, the two keys), 2026-12-28: `scene/rare_glass` is a sheet now (seen through the glass, its front, six shards; `python art/scene_front.py glass`), and
  the skin's own still turns between the two sides. `scene_front.py` uses `geodes_v7`, because `geodes` no longer has its tools. Dust is written with commas everywhere in the
  vault. `chest/prize_key` is made from the model of `icon/key`.
