# claude/v10-smith
- Status: ready to merge. Claimed: 29 December 2026, 22:57 UTC
- Goal: four new hammer skins: `tidepool` (RARE), `lighthouse` (EPIC), `peacock` (LEGENDARY), `orrery` (CELESTIAL)
- Files: `src/vault/skins/{tidepool,lighthouse,peacock,orrery}*`, their pictures, `art/skins10.py`, `src/vault/skinBounds.ts`, the number of skins in `tests/vault.test.ts`
- Touches prices, odds, saves or the game link: no
- Handoff: `art/skins10.py` renders the parts (`--px 832 --samples 18`, then `:none --export`), then `node tools/v9/skin-stills.cjs <id>` and `node tools/v8/skin-bounds.cjs`. The order named `rosewindow` and `griffin`; both were in the Vault already, so `lighthouse` and `peacock` took their places
