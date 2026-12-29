# vault-room: the Vault's page
- `art/vault9.py` renders the door (`PARTS`), the chamber (`ROOMS`) and the desk (`DESK`): `VAULT_SCRATCH=<own folder> python art/vault9.py leaf hoard`. `DRAFT=1` is a quick look that writes
  only into the scratch folder. The job `gems` is a test sheet: only with `DRAFT=1`.
- Every door picture is square and stands on the door's axis; widths and holes are in `src/vault/doorParts.ts`. The page and the opening use the same parts, so a new picture must keep name, size and hole.
- The door is meant to be calm: dark rim, plain enamel with four stones, plain steel ring, and the wheel as the brightest thing. Light comes out of one seam, behind the teeth of the first ring (`.vd-seam`).
- `src/vault/vault.css`: everything in the chamber is measured by `--D` (width of the leaf); `--rest` is the height the desk needs, `--tall` the height of the page. If the desk grows, raise `--rest`.
- Class `is-awake` (a key is there) starts the idle life; all of it is transform and opacity. With reduced motion nothing runs.
- Pictures that drift past the edge carry `wall` or `back` in their class, so that `tests/e2e/fit.ts` takes them for scenery.
