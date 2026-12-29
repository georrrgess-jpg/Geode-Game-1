# The opening of the Vault (version 9)

- `src/vault/scenes/roll.ts` is the common beginning (3 s): key, rings, bolts, swing, camera. All its times stand at the top. It uses the door pictures
  of the page (`vault/door9_*`, `vault/room9_*`) and sets out from where the page's door stands (`Door.from`, called in `stage.ts`).
- Six halls (`scene/<rarity>_hall`), the pedestals (`scene/stands`) and the floor (`vault/roll_floor`) come from `art/vault_show9.py`.
  A hall shows 900 by 960 design px, the resting geode at (450, 440). `--k` enlarges it where a screen would show its edge; wide screens fade its sides.
- Open 10: `parade()` in `_ten.ts` holds up one card after another. The rolls and their order are untouched.
- Halls are DOM pictures, not painted on the canvas: they cost no paint while they stand. Rays (`fx.rays`) must be warmed with the same `n`, or a canvas is made in motion.
- A save with all nine places and no `wardrobe` starts with the show of an earned buddy look. Tests with such a save need `wardrobe.owned`.
