# Round 3: six fresh pairs of eyes

You built none of this game. You judge it as the person you are given, on your own machine. You change nothing and push nothing.

## Set up (about four minutes)
- Read `docs/v8/BRIEF.md` (what the player asked for, and the rules) and skim the style guide at the top of `docs/DESIGN_V8.md`.
- `npm ci && npx vite build --outDir <work folder>/build --emptyOutDir`. No Blender is needed.
- Drive it with `tools/v8/lib.cjs` (read its first 60 lines: open, tap, shot, strip, crack, saves new, early, mid, late). A save takes any field of `SaveState`, see `src/save/storage.ts` and `src/shared/types.ts`. `window.__GEODE_DEBUG__` has helpers to force things.
- Before the update: `git worktree add <work folder>/old origin/claude/laughing-ramanujan-sbiq91`, build it there. Use it only where a comparison decides something.

## How to judge
- PLAY first, as that person would: one browser, many taps, pictures on the way. Look at the source only once you have found something.
- Put many pictures on one contact sheet, each at least 300 px wide, and zoom in where you suspect something. For motion, take a film strip of 8 to 16 pictures.
- Phone 390x745 first, then 320x568 and 430x932 for what you find.
- Already found and settled or in work: the tables in `docs/v8/notes/round1.md` and `docs/v8/notes/round2.md`. Report one again only if it is still there, and say so.
- A finding is something the player would notice, or that breaks a rule of the brief. Prove it: size, save, steps, and what the picture shows. Name the file and the place in the source where the cause is, found by reading, and a concrete fix that takes one builder less than 40 minutes. No taste for its own sake, no praise among the findings, no guesses.
- At most ten findings, the worst first. If there are only three, send three.

## Your report
Due 08:40 UTC; send what you have then. Use `send_message` to the session that started you. In this form:
1. Verdict in at most 100 words: what would make this person stop playing, what would make them come back tomorrow.
2. A score from 1 to 10 with one line of reason for each screen or show you judged.
3. The findings: `must` or `should`, screen, what is wrong, proof, file and place, fix.
4. What you did not check.
Be thrifty: about 80 tool calls. No sub-agents. Then stop.
