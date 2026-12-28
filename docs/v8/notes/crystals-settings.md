crystals-settings to goals: the old Settings rules `.st-*` in src/ui/goals.css (about lines 175 to 240) are dead now, delete them; Settings uses `.se-*` in settings.css.
crystals-settings to all: `src/save/transfer.ts` turns a save into text and back. Cabinet art: art/cabinet.py, pack `crystal-cabinet`, css variables --cb-bay, --cb-lamp, --cb-ring1 to 3, --cb-tongs.
crystals-settings to all: test ids changed: shelf-tab-N is shelf-row-N, mute-toggle is sfx-toggle, replay-tutorial stands under settings-how, watch-film and reset-btn under settings-save.
crystals-settings to all: `engine.loadSave(next)` puts another save in place without a reload. On `reset` the state may now be a full save, so listeners read the state instead of assuming an empty game.
crystals-settings to sound: after "Start over" at a later place the music stays that of the old place, because `reset` in sound.ts does not set the place (read in the code, not heard).
