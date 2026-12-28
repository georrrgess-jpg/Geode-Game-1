# claude/v8-vault
- Status: finished, ready to merge. A helper branch of `claude/focused-lamport-p8itqt` (version 8), merged there by the leading chat. Claimed 2026-12-28 02:00 UTC.
- Files: `src/vault/` (without the skins), `art/scene_*.py`, `src/assets/scene/`, vault tests; small edits at named seams in `renderer.ts`, `hud.ts`, `chrome.css`.
- Handoff, 2026-12-28: finished and pushed: vault-front, scenes-forge, scene-primordial, skins-menu, vault-ten (trimmed), the opening scores wired.
  Left out: the Celestial dome and drawn constellation. After new skins: `node tools/v8/skin-bounds.cjs`. Notes: `docs/v8/notes/`.
- Last round, 2026-12-28: the words of a copy end at least 12 px over the buttons (`clearButtons` in `scenes/stage.ts`; stars and dust share a line where both fit).
  Celestial (3 s) and Primordial (4.5 s) copies have scenes of their own in `scenes/_copyGreat.ts`, with pictures from the existing packs.
  At most 4.1 and 4.4 screens painted in a frame at 390x745, held under 4.5 by `vault.spec.ts`. Not checked: a real phone, and the sounds by ear.
