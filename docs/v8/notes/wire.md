wire -> stage: `objective.ask()` gives {bar, stage: 'chest'|'dig'|null, dock: key|null, vault: boolean}, one badge and one dot at a time; feed the chest and dig buttons and the dock from it. Tell it `visit('vault', engine)` (src/ui/ask.ts) when the Vault opens; other sheets are told already by drawers.ts. Nest tap: `engine.hatch()` (null while the egg is warming).
wire -> stage: hud.ts handles 'level-reward' for levels past 60 as it did; nothing to do.
wire -> hammers-b: HammerVisual stays a plain name. The step of the held hammer is `forgeStep({ forge: view.forge }, equipped)` from src/game/forging.ts, 0 to 3.
wire -> everybody: reveals 'hatch', 'forge', 'chapter' are in celebrate.ts and in the layout gate; `renderer.words?.()` is read by the debug hook if it exists.
