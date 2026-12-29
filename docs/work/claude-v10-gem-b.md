# claude/v10-gem-b (pushed on claude/v9-gem-b)
- Status: done
- Goal: the title screen, every notice, the first tips and the Settings pages
- Files: `src/intro/{title,logo,intro}.ts`, `src/intro/intro.css`, `src/ui/settings.css`, `src/tutorial/tutorial.css`, `src/ui/chrome.css` (only `.toast*`; `.toast-level` belongs to smith)
- No new files in the build; no prices, odds, pay or saves touched. A slow phone (`lean`) and reduced motion leave the new lights out
- Tested on the merge of 23:22 UTC: type check, 1246 unit tests, 24 browser tests of notices, title, tips and Settings. Not tested: a real phone, Safari's engine
