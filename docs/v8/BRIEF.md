# Geode Crack, version 8: brief for everyone working on it

## The game
9:16 mobile web game, Vite 8, strict TypeScript, Canvas 2D stage, DOM HUD,
Web Audio. You time a sweeping needle and strike a geode; it breaks open on a crystal; coins buy Power, Fortune and Buddy. Around it: nine places,
54 crystals, 14 hammer looks, 28 vault skins, a skill tree, Titans (bosses), the Deep Dig, goals and a pass, chests, a daily gift, the Level Road, prestige.
Design so far: `docs/DESIGN_V7.md`, `docs/v7/BRIEF.md`, `docs/V7_STATUS.md`. Map of the code: `README.md`. Pictures of the old screens: build version 7 or use `tools/v8/tour.cjs`
(S = your work folder, see `tools/v8/setup.sh`).
The player is on an iPhone, about 390x745 CSS px, dpr 3.

## What the player asked for now (their words, shortened; every line is a promise)
1. Boss fights drastically better: more entertaining, bosses way more detailed and visually appealing.
2. Skills menu: more intuitive, easy to use, cooler animations, high-quality details, more vibrant colours.
3. Geode breaking animations more visually appealing.
4. A revision for overlapping elements (pop-ups, text), one for cut-off animations and pop-ups (this has kept coming back), one for the "infinite scroll glitch" on every screen and menu.
5. Coin system simple, sensible, not confusing.
6. Many more skins, very high quality. The skins menu more appealing; easier to equip skins and to navigate them.
7. Keys harder to get. The rolling (opening) animation far better, with cooler and specific animations and outcomes for each rarity, each rarity more distinct than the last, the rarest most of all.
8. Natural progression clearer and more sensible.
9. Menus are cluttered: make them intuitive, easy to use and understand, significantly better.
10. Level Road more appealing, easier to navigate and understand; better road icons.
11. Playable for hours without boredom, always something to do and improve, yet never overwhelming or discouraging.
12. Hammers more 3D, more appealing.
13. Fix lag, stutter and frame drops. The intro where you break the geode must be much smoother.
14. Buddies: more of them, rarities or masteries, far more appealing, detailed, epic, worth chasing; replace the weak ones. Unlocking a new buddy gets its own custom animation for each buddy.
15. Re-cut slightly improved. Upgrade animations better.
16. Goals menu, geode chest, gift boxes and daily gift menu: more detailed, better looking.
17. All icons more detailed and appealing.
18. One defined art style and theme so nothing feels out of place.
19. Sound design significantly better and fitting the game.
20. Main menu and intro screen drastically better.
21. The workspace (bench, rock, hammer) easier to see, above all at higher levels when much is going on.
22. The hammer shop: today it is squished, hammers are hard to see, backgrounds are cut off, the anvil and backdrop are flat and undetailed. Make it significantly better, truly 3D and detailed.
23. A round that hunts anything low quality or unprofessional, and fixes it.

## Decided with the player today
- Currencies: THREE main ones. Coins buy upgrades and places, gems buy hammers, keys open skins. Everything else (gilding dust, lanterns, ore, shards, skill points, stars) shows only on the one screen that uses it. Every price says what it buys, and what you lack says how to earn it. Nothing owned is lost.
- Keys about 3x harder to earn than today over an hour of play. Keys already owned stay. Duplicates are worth more, so bad luck still moves you forward.
- Buddies hatch from special geodes earned by playing; the rarest come from named feats (such as beating a Titan). Each has a rarity, a mastery track, its own unlock scene. The player chooses who to bring.
- Art style: WARM GEM WORKSHOP. Polished wood, brass and glowing gems in glossy 3D; bright saturated accents on top; purple only as a small accent.
- 40 NEW skins (28 to 68), and a NEW RARITY above Celestial: extremely rare, with animations of extremely high quality, substantially and noticeably more epic than even the rarest before it. Animations must step up visibly with every rarity.
- Work runs in waves without stopping. Every wave ends tested, pushed and playable.
- Delivery: this branch plus a private test link. The live game link is not ours to change.

## Hard rules
1. Original content only: no characters, names, art or sounds from other games or films.
2. Fair play: everything is earned by playing. Odds are shown. No staged near misses, no fake urgency, nothing is sold for real money.
3. Old saves load unchanged and lose nothing. The save key and `version: 2` stay; new sections get defaults and are sanitised; `src/save/cloud.ts` merges them.
4. No overlap, clipping or truncated text at 320x568, 375x667, 390x745, 390x844, 430x932, 844x390, 1280x800. Tap targets 44 px or more. Text 11 px or more. Nothing animated may be cut by its box, and no list may grow, jump or scroll into empty space.
5. Animate transform and opacity only. No per-frame allocation, layout reads, shadowBlur or filter in hot paths. No canvas created and no getImageData during a break. Respect reduced motion.
6. Plain, short, sentence-case words in the interface. No em dashes.
7. The repository is public: never write a person's name, an e-mail address, an account detail or an AI model's name in any file.
8. The game must work with art and audio files missing or slow (drawn or synthesised fallbacks).
9. The player must act; no idle income. About 10 hours to reach the last place (`tests/pacing*.ts` guards it).
10. Keep the coded music system. No paid services.

## The machine
4 CPU cores and 15 GB RAM shared by everybody. One browser per agent at a time. Every script you write finishes in about a minute; run parts that do not depend on each other at the same time, but never more than two heavy processes of your own.
- Render art: `S/bpyenv/bin/python art/<script>.py` (Blender 5.3 as a module, Cycles on CPU, 2 threads, low samples plus denoiser as the existing scripts do). Preview small, look, then render the finals. Set `GEAR_SCRATCH` and similar scratch variables to a folder of your own under S.
- Sound: `python3 sfx/render.py`, `node sfx/bake.mjs`, FluidSynth and `/usr/share/sounds/sf2/FluidR3_GM.sf2`, ffmpeg. Give scripts a work folder of your own under S.
- Build to look at: `npx vite build --outDir S/build-<yourname> --emptyOutDir` (2 seconds). Never build into `dist/`.
- Play helpers: `tools/v8/lib.cjs` (open a build with a save called new, early, mid or late; tap, screenshot, film strips, strike), `tools/v8/tour.cjs` (a picture of every screen), `tools/v8/sheet.py` (contact sheet). `window.__GEODE_DEBUG__` can force almost anything (`GeodeDebug` in `src/shared/types.ts`).
- Never run `playwright install`, never run git commands that write, stop only programs you started, by pid.
