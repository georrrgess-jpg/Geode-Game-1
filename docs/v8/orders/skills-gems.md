# skills-gems: the Skills page in full colour

Round 2, finding W11 (`docs/v8/notes/round2.md`). Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2 and 13, `docs/v8/orders/skills.md` with `docs/v8/notes/skills.md`, `docs/v8/notes/crystals-art.md` (the gem material that was praised), then this.

**Goal.** The person asked for "more vibrant colours, high-quality details". Nine jewels, each a small treasure; the page is the most colourful of the game and the state of every skill is seen without reading.

## Why it is pale today
`skills.css` draws every unlearned gem at `opacity: 0.5` over the velvet, so it becomes a washed-out drawing. All locked skills share one grey picture (`gem_rough`), so at level 5 six of nine look alike.

## The four states
| State | What the player sees |
|---|---|
| locked by level | a raw stone of warm walnut-grey rock with a broken window; inside shines THIS skill's own gem: its cut and the colour of its column, its engraved symbol to be guessed. Nine pictures, nine outlines. Clearly not to be had yet: no gold, no glint, but wanted |
| can be learned | the full gem at full colour, polished gold rim, a clear glint; only the pips are empty. Nothing dimmed by opacity |
| learned, ranks 1 and up | the same gem lit from inside, a glow in its colour that grows with the rank, coloured pips. Side by side with "can be learned" the difference is plain at 60 px, also in grey |
| mastered | the jewel of the page: a rich gold mount with small stones, brighter fire, one slow gleam. Clearly above the rest |
Open but no point to spend: full colour, no glint.

## Pictures
- Render again in `art/skill_gems.py` with the quality of the crystals: large clear facets with a light side and a dark side, visible back facets, depth, a bright core, saturated ember, emerald and sky, warm ink outline, warm key light. The symbol engraved and crisp at 56 px. Keep the nine cuts and symbols, names and frames.
- New: nine locked stones, `src/assets/skillgem/gem_rough_<skill>.webp`. Drop `gem_rough` once nobody reads it. A new `gem_claw` as the mount of a mastered one if it is not the best thing on the page.
- All of it stays in the one pack of the folder `skillgem`. Budget: whole folder at most 330 KB, each gem at most 16 KB, each locked stone at most 11 KB. Number of files in a build must not grow.
- `art/sprite_bounds.py` if it covers these pictures; keep only changes that come from this order.

## Page
Another branch owns the course of the page: change in `src/ui/sheetSkills.ts` and `src/ui/skills.css` only what the states need (which picture, opacity, halo, glint, rim, the fallback of a missing picture, the small picture on the card for a locked skill). The velvet of the columns may be deeper so that the gems shine against it, and richer in colour if it stays behind them. The Learn button stays the only green button. No filter, no new motion beyond the brief of `skills.md` (at most 3), nothing painted anew while the page stands still, reduced motion respected, no layout moved.

## Look at, to judge
Levels 3, 5, 20 and 46, each with and without learned skills, one save with every state at once and one all mastered, at 390x745 (dpr 3) and 320x568: old and new side by side on one sheet, in colour and in grey. The build of the old state is in `S/build-sk0`, four pictures of it in `S/sk0/now.png`. Film of learning a first rank, a hold over several ranks and a mastery: the change of state must be a joy, no jump between pictures. Then beside the Crystals page and the hammer shop: it must be their equal.

## Files
- Yours: `art/skill_gems.py`, `src/assets/skillgem/`, the state lines of `src/ui/sheetSkills.ts` and `src/ui/skills.css`, skillgem lines of `src/render/spriteBounds.ts`, `docs/v8/notes/skills-gems.md`; `tests/e2e/skills.spec.ts` only where a test names the old picture, keeping its intent.
- Everything else belongs to others. Need a line there: write it in the report.

## Checks
`npx tsc --noEmit`; `npx vitest run` in two shards side by side; a build into your own folder; browser specs `skills`, `overlap`, `paint-budget`. Start browser specs one after another: two at once collide while building.
