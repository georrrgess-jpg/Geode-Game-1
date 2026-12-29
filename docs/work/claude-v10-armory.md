# Version 10: the bench (branch `claude/v9-armory`)
- Status: ready to merge, 29 December
- Does: light and sparks at the counters when a payout lands; gold, ring and sparks when an upgrade is bought; a ribbon for ordinary levels; brass and gloss on the bench's plates
- Files: `src/ui/hud.ts` (level-up, bump), `src/ui/upgradeShow.ts`, `src/ui/upgrade.css`, `src/ui/chrome.css` (pills, `.toast-level`, upgrade cards)
- No new files in the build; no prices, odds or pay touched
- Tests: types, 1234 unit tests, upgrades 39, overlap 27, layout gate 24, newcomer and aims 15, geode (all but 3 seen to pass), paint-budget places and strikes. Not run on the last commit again: layout gate, geode, paint-budget. Not run: goals, journey, rewards, skills in full, a real iPhone
