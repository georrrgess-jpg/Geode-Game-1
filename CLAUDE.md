# Geode Crack: instructions for every Claude chat

Several Claude accounts and chats may work on this game at the same time. Read this file, then
`docs/HANDOFF.md` (preferences and handoff notes) and `docs/V8_STATUS.md` (what is done, tested and open; `docs/V7_STATUS.md` for version 7, `docs/V9_STATUS.md` and `docs/V10_STATUS.md` for the versions after it).

## Where things are
- `README.md`: how to run, build and test, and the map of the code.
- `docs/DESIGN_V8.md`: the newest design. Older design files still hold where it says nothing.
- `docs/v7/BRIEF.md`: the player's wishes and the hard rules of the game. `docs/v7/orders/`: jobs ready to be picked up.
- `docs/v8/BRIEF.md`, `docs/v8/orders/`, `docs/v8/notes/`: the same for version 8, and what its builders left behind.
- `docs/CONTRACT.md` and the brief tell helper agents not to run git. That is for helpers inside one chat;
  the chat that leads them follows the rules below.

## Before you change anything
```bash
git status --short --branch
```
```bash
git fetch --prune origin
```
```bash
git ls-remote --symref origin HEAD
```
```bash
git branch -r --sort=-committerdate
```
1. The third command names the **shared branch** (the default branch on GitHub). On 25 December 2026 there was no `main`;
   it was `claude/laughing-ramanujan-sbiq91`.
2. If `git status` shows changes you did not make, they belong to someone else. Do not commit, stash, restore, reset or
   clean them. Leave the folder as it is, work in a new worktree, and tell the person.
3. Look at the claims of the other branches (see below) before choosing files.

## One chat, one branch, one folder
- Never let two chats edit the same folder or push to the same branch.
- If your session was given a branch, use it. If that is the shared branch and other chats are active, ask the person
  for a branch of your own. Otherwise start one from the shared branch.
- Cloud chats each have their own copy of the repository. Chats on the same computer need a worktree each:
```bash
git worktree add ../geode-<topic> -b work/<topic> origin/<shared branch>
```
- Run `npm install` in a new worktree. Browser tests in two worktrees need different ports: `E2E_PORT=4318 npm run test:e2e`.
- Remove only worktrees and branches you made, and only once their work is merged or no longer wanted.

## Claim your area
Claims are in `docs/work/`, one file per branch, so they never conflict. The file is the branch name with `/` turned
into `-`, for example `docs/work/work-map-prizes.md`. Copy the template in `docs/HANDOFF.md`, commit the claim and
push it **before** the real work, then fetch and check again that nobody claimed the same files. Read everyone's claims with:
```bash
git for-each-ref --format='%(refname)' refs/remotes/origin | grep -v '/HEAD$' | while read -r b; do
  f="docs/work/$(echo "${b#refs/remotes/origin/}" | tr / -).md"
  git show "$b:$f" 2>/dev/null && echo "--- from $b"
done
```
- If two claims overlap, stop and let the person decide. A claim is a notice, not a lock.
- A claim whose branch has been quiet for a day may be stale. Ask; do not delete or take over someone's branch.
- Nearly every feature touches these files, so claim them by name, keep edits small and push them early:
  `src/ui/hud.ts`, `src/render/renderer.ts`, `src/game/engine.ts`, `src/game/balance.ts`, `src/main.ts`,
  `src/shared/types.ts`, `src/ui/chrome.css`, `src/styles.css`, `src/audio/sound.ts`, `tests/e2e/geode.spec.ts`.

## While you work
- Commit small and push often. Other chats cannot see work that is not pushed.
- Stage the files you mean to commit by name, and read `git diff --staged` first.
- Fetch again before each push. If a push is refused, fetch and merge; do not force it.
- Never use `git push --force`, `git reset --hard`, `git clean`, `git checkout -- .` or `git restore .` to get past a
  problem. Ask the person first.

## Merging
1. Commit your work so the folder is clean, then fetch.
2. Read what came in: `git log --oneline HEAD..origin/<shared branch>` and `git diff HEAD...origin/<shared branch>`.
3. On your own branch run `git merge origin/<shared branch>`.
4. Resolve each conflict by reading both sides and keeping both intentions. Do not take one whole side to save time.
   If you cannot tell what the other chat meant, stop and ask. Generated files are made again, not merged by hand:
   - `src/assets/sfx/pack-*.mp3` and `packs.ts`: `node sfx/bake.mjs`
   - `package-lock.json`: `npm install`
   - pictures in `src/assets`: pick one version, or render again from the script in `art/`
5. Test the merged result, even when there was no conflict. Two good changes can still break each other here: prices,
   pay and dice (`tests/pacing.test.ts`), the save format, and the limit of 512 files in a build.
```bash
npx tsc --noEmit
```
```bash
npx vitest run
```
```bash
LAYOUT_FULL=1 npm run test:e2e
```
6. Review the whole change with `git diff origin/<shared branch>...HEAD`, push your branch, and fill in the handoff.
7. Merge into the shared branch one chat at a time, and only when the person says so. A pull request is the best
   place to review it; open one when the person asks.

## The game link
- The playable game is a Claude artifact called "Geode Crack". It belongs to one Claude account, and only that account
  should update it. Another account would make a second link with separate progress.
- Name one chat as its updater. Update it only from a fully tested commit on the shared branch, check the live version
  first, and record the commit in `docs/V7_STATUS.md`.

## Always
- This repository is public. Never write names, e-mail addresses, account details, private links, keys or AI model
  names in a file. Call accounts "account A", "account B".
- Keep private preferences out of the repository.
- Keep what others wrote in shared documents; add to it, and correct only what you have checked.
