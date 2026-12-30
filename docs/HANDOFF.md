# Preferences and handoff

For anyone, on any Claude account, who picks this project up. The rules for branches, claims and merging are in
`CLAUDE.md`. What is done, tested and open is in `docs/V7_STATUS.md`; it is not repeated here.

## What coordination can and cannot do
**Nothing here guarantees that two chats will not collide.** Chats and accounts do not see each other's conversations,
memory, unpushed commits or unsaved files. A claim is a notice that others may miss, and two chats can claim the same
thing in the same minute. It works only as well as:
- a shared source of truth: this repository on GitHub, pushed and fetched often, and
- human communication: a person who tells each chat what the others are doing and decides when they overlap.

Without one of the two, assume other work exists that you cannot see. Each account also needs its own write access to
the repository on GitHub. Without it an account can read and suggest, but not claim or push.

## Project preferences
These come from the player's requests in this project. `docs/v7/BRIEF.md` has the full list and the hard rules.
- Every large update brings all three: new content, better mechanics and better looks.
- Style: a vibrant, glossy, warm gem workshop with rendered 3D art. Not too much purple, nothing generic.
- Smooth play above all, most of all when a geode cracks.
- No overlaps, clipped text or pop-ups that block play. The player is on an iPhone, about 390x745.
- The player must act; no idle income. About 10 hours to reach the last place.
- Keep the coded music. Original content only. No paid services without asking.
- Test everything before the game link changes, and say plainly what was not tested.
- Report in short, plain sentences.

Private preferences do not belong here, because the repository is public. Each account keeps its own in its
Claude settings, or in a `CLAUDE.local.md` in the project folder, which git ignores (it stays on that one copy).

## Deadlines
The stop at 13:00 UTC on 25 December 2026 in the brief and the status file was for that one push. It is over.

## Handing over
Before a chat stops, even in the middle of something:
1. Commit and push. Name unfinished work "Checkpoint (untested)", as before.
2. Fill in the handoff part of your file in `docs/work/`.
3. Update `docs/V7_STATUS.md` when tested work reaches the shared branch or the game link.
4. Tell the person the branch, the last commit and what comes next, so they can pass it to the other chat.

When picking work up: fetch, read the branch's file in `docs/work/`, compare it with `git log` and the code, and trust
the code where they differ. Continue on a branch only when its chat has stopped; otherwise start your own from it.

## Template for `docs/work/<branch>.md`
```markdown
# <branch>
- Status: active | paused | ready to merge | merged | dropped
- Chat: account A, <topic>
- Claimed: <date and time, UTC>. Last update: <date and time, UTC>
- Goal: <one sentence>
- Files: <folders and files, shared files by name>
- Touches prices, saves, build or the game link: no | yes, <which>

## Handoff
- Last commit: <hash>, pushed: yes | no
- Done:
- Not done, and the next step:
- Tests run and their results. Not tested:
- Decisions and why. Questions for the person:
- Watch out for:
```

## Current handoff
On 25 December 2026, 23:30 UTC, no other branch, pull request or claim existed on GitHub, and no work was half built.
Next steps are under "Known and open" and "Later" in `docs/V7_STATUS.md`.

On 28 December 2026 version 8 was finished on `claude/focused-lamport-p8itqt` and merged into the shared branch. It is on the
game link since 14:44 UTC that day (commit `e704a07`). Only the account that owns the link updates it, after looking at the live version first.
Start with `docs/V8_STATUS.md`; the handoff of its chat is in `docs/work/claude-focused-lamport-p8itqt.md`.

On 29 December 2026 version 9 (new looks for rocks, crystals, hammers and the Vault, skins inside the Hammers page, twenty buddy skins) was built on
`claude/focused-lamport-p8itqt`. It was merged into the shared branch together with version 10, and is on the game link since 30 December.
Start with `docs/V9_STATUS.md`. For the link, account A follows "The game link" in `CLAUDE.md`; about 156 paths change against version 8, so one update is enough.

Later that day (22:55 to 23:51 UTC) version 10 was built on top of it on the same branch: eight more buddy looks, four more hammer skins, and more life on the
bench, the timing bar, Titans, the Deep Dig, the Journey, Goals, Pass, Skills, chests, the title and the notices. Both were merged into the shared branch on the person's word; both are on the game link since 30 December 2026, 01:06 UTC (commit `c4475dc`).
Start with `docs/V10_STATUS.md`, whose "Open" list is the next round's work. The build holds 478 of 480 files: join packs before adding pictures.
