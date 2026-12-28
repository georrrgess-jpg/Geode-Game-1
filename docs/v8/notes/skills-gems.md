skills-gems: every skill has three pictures in the pack `skillgem-gem`: `gem_<id>` (at rest), `gem_lit_<id>` (the same stone alight, without its claw, lies exactly over the first and fades in with the ranks) and `gem_rough_<id>` (rock with a window). `gem_rough` is gone.
skills-gems: a gem shown anywhere else as learned needs both pictures: `gemOf(id)` in sheetSkills.ts makes the pair; the light's box takes the opacity.
skills-gems: `python art/skill_gems.py --out=DIR [names]` makes the set aside (2 minutes in two processes of half the names each); copy it whole. New skill: a line in STONES, a symbol `s_<name>`, a line in GLINT of sheetSkills.ts.
skills-gems: `skill_gems.py` fades every drop shadow out before the edge of the picture and stops if a finished picture shows anything (alpha over 3) in its outermost row or column.
skills-gems: in a locked stone the symbol is dark on a glowing gem, in an open gem it is pale on a deep one. Keep it that way round: it tells the two apart, also in grey.
skills-gems: the folder `skillgem` is 337324 of 337920 bytes (330 KiB). A new picture there needs a smaller old one.
