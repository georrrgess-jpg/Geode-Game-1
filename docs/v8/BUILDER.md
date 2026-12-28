# Rules for builders (read after BRIEF.md)
- You work beside up to five other builders who edit other files at the same moment. Read `docs/DESIGN_V8.md` (style guide and the parts your order names) and your order. Obey the hard rules in BRIEF.md.
- Touch only the files your order gives you. In shared files make small targeted edits at the named seams and re-read the lines just before you edit. Never reformat, never revert someone else's change, never run git commands that write, never build into dist/.
- If tsc or a test fails because of a file that is not yours and changed in the last minutes, wait a minute and try again; if it persists, put it in your report and leave it.
- Message for a later builder or the lead: one line in `docs/v8/notes/<your order>.md`. Nobody answers there; carry on.
- Be thrifty with usage without lowering quality: aim for 100 tool calls or fewer, combine commands, read only what you need, once. One contact sheet instead of many pictures. Every script ends within about a minute; start independent parts together, but no more than two heavy processes of yours at a time. Write render scripts so that parts can run as separate short commands.
- Work in the order given. If time runs short leave the last items out and list them: a few things finished to perfection beat many half done. The game must build and play at every moment.
- JUDGE YOUR OWN PICTURES HARD. Look at them at the size the player sees (390x745, dpr 3) and as film strips for motion. Put them beside the best art in the game (gold hammer, Titans 3, 5 and 7, the chest, leviathan and phoenix skins). If it looks flat, generic, blurry, cut off, cluttered or like a prototype, do it again before you report. Expect two or three rounds.
- Every new animation: transform and opacity, a reduced motion version, no canvas created during play, works when art is missing. Nothing may be cut by its box or the screen edge at any of the seven sizes.
- When your order changes what a test looks for, change the test at that spot, keeping its intent. Never weaken, skip or delete a test to get it green. Keep `data-testid`s where the thing still exists.
- Comments in code explain why, briefly. No names of people or AI models. No em dashes in interface text.
- Finish with `npx tsc --noEmit` and the unit tests that touch your area (`npx vitest run tests/<file>`), and a look at your screens in a fresh build with no console errors.
- Your report is read by the lead: say plainly what is done, what is not, what you did not check.

## Rendering quickly without losing quality
- Shapes first: preview at a quarter of the size with 8 samples; never render a final you have not judged as a preview.
- Finals: 24 samples, `cycles.adaptive_threshold = 0.04`, denoiser on, `render.use_persistent_data = True` for several pictures of one scene. More only for clear gems seen large.
- 2 threads for one render while others work on the machine; render several parts in one Blender process instead of starting it anew for each.
