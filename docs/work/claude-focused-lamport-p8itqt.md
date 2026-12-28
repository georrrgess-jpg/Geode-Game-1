# claude/focused-lamport-p8itqt
- Status: ready to merge
- Chat: account C, the version 8 update (every facet of the game)
- Claimed: 2026-12-27 21:03 UTC. Last update: 2026-12-28 11:15 UTC
- Goal: a large update of bosses, breaks, hammers, skins, vault, buddies, menus, icons, sound, intro and smoothness.
- Files: the whole game: `src/`, `art/`, `sfx/`, `music/`, `tests/`, `docs/`, the vite configs. The person confirmed that no
  other chat is changing the game at the moment.
- Helpers: branches `claude/v8-*` belong to this update. Each makes the pictures and modules of the orders it was given (new files only)
  and is merged here by the leading chat. Nobody else should build on them.
- Touches prices, saves, build or the game link: yes, prices, saves (old ones must load unchanged) and build. Not the game link.

## Handoff
- Last commit: the game itself is `227e3d1`; after it only notes and one test. Pushed: yes
- Done: version 8 as described in `docs/V8_STATUS.md`; all `claude/v8-*` branches are merged here.
- Tests: see the table in `docs/v8/STATUS.md` and the last line of `docs/V8_STATUS.md`.
- Open: the list "Left open on purpose" and "Not checked by anybody" in `docs/V8_STATUS.md`.
- Next: the person decides about the merge into the shared branch; the update of the game link belongs to the account that owns it.
