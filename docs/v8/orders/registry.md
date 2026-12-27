# registry: Every skin, scene, buddy and Titan in a file of its own

Batch B0. Light on the machine. Needs nothing before it. Read first: the brief, `docs/DESIGN_V8.md` sections 1, 2, 3 and 13 and also 8, 9 and 10 for this job, then this.

**Goal.** Turn skins, vault scenes, buddies and Titans into modules that are found by themselves, so many artists can work at once without touching a shared file.

**What the player feels:** nothing yet. Everything that follows depends on this being simple. Not a single pixel may change.

## Today
`skinArt.ts` holds 28 looks in 2,110 lines; the metadata is spread over four files; `uiOpening.ts` shows every rarity through one function driven by arrays; buddies and Titans are fixed lists in the code.

## Build
1. **Skins.** One file per skin, `src/vault/skins/<id>.ts`, found with `import.meta.glob(['./*.ts', '!./index.ts', '!./_*.ts', '!./*.meta.ts'], { eager: true })` in `src/vault/skins/index.ts`; the same four patterns for `scenes`, `cast` and `bodies`. Split the old looks with a script, not by hand. Shared drawing helpers go to `src/vault/skins/_kit.ts` (files starting with `_` are not skins). Nothing in `skins/` may import the catalog or the DOM.
```ts
export interface SkinModule {
  def: SkinDef;                              // id, name, rarity, blurb, source?
  meta: SkinMeta;                            // written by the art exporter: parts, crop, pivot
  draw(p: Paint): void;                      // as Look.draw today: parts moved by code
  impact(ctx: CanvasRenderingContext2D, seed: number, age: number, unit: number): void;
  trail?: Trail;  half?: boolean;
  motes?: Mote;                              // what drifts in its opening scene: petal, bubble, spark, gear, snow, leaf, star
  voice?: 'wood'|'glass'|'metal'|'stone'|'beast'|'star';   // which strike layer the sound adds
  constellation?: readonly (readonly [number, number])[];  // Celestial: 12 to 18 points, 0 to 1, in drawing order
  hues?: readonly string[];                  // Primordial: eight colours, one a strike
}
export default { ... } satisfies SkinModule;
```
   `catalog.ts` builds `SKINS` from the modules in a fixed order: rarity, then `order` in the module's `def` if given, then id. The saved ids never change. `drawStageHammer`, `drawSkinImpact`, `drawSkinPortrait`, `skinImageUrl` keep their signatures.
   **What a skin may know.** `_kit.ts` exports a read-only `mood: { streak; fine; since; blows; perfects; tint; titans }`, usable in `draw` and in `impact`: `blows` counts strikes since the skin was put on, `perfects` Perfects in a row; both are worked out inside `setSkinMood`, whose signature stays.
   `setSkinTint(color)` (colour of the last crystal found, for `chameleon`) and `setSkinTitans(count)` (Titans beaten at stage 3, for `titanfist`) are exported from `skinArt.ts`; `vault-ten` calls them from the renderer. Until then a warm white and 0. The five skin lanes add nothing to this list.
2. **Stills.** One still per skin for menus: `skins/stills_<id>.webp`, 320 px, all in the pack `skins-stills`. Convert the existing ones. `skinImageUrl` returns '' until the pack is there; `whenStills(): Promise<void>` for the menus. Parts keep `skins/<id>_<part>.webp`, one pack per skin.
3. **Vault scenes**, `src/vault/scenes/<rarity>.ts` in lower case:
```ts
export interface VaultScene { rarity: SkinRarity; seconds: number; skinAt: number; assets: readonly string[]; build(s: SceneStage): ScenePlayer }
export interface SceneStage { ctx: CanvasRenderingContext2D; w: number; h: number; dom: HTMLElement; reduced: boolean; lean: boolean;
  skin: { id: string; module: SkinModule; draw(x: number, y: number, size: number, t: number): void };
  sprite(name: string): CanvasImageSource | null; light(alpha: number): void; sound(kind: UiSound): void; buzz(ms: number | number[]): void }
export interface ScenePlayer { frame(t: number, dt: number): void; finish(): void; dispose(): void }
```
   `light` clamps itself to 0.35 and to fades of 200 ms. `sceneFor(rarity)` falls back to the nearest lower rarity that exists. The opening screen itself is moved onto this by `vault-front`; you only prove it with a throwaway scene in the test.
4. **Buddies**, `src/buddy/cast/<id>.ts` found the same way by `cast.ts`:
```ts
export type Pose = 'idle'|'blink'|'windup'|'hit'|'cheer';
export interface BuddyModule { id: string; pack: string; size: number;            // drawn units: 100 tall, feet at (0,0), facing right
  parts: readonly { name: string; box: readonly [number, number, number, number]; joint: readonly [number, number]; parent: string | null; when?: 'outfit'|'effect'|'aura' }[];
  poses: Record<Pose, Partial<Record<string, readonly [dx: number, dy: number, turn: number, sx?: number, sy?: number]>>>;
  tip: readonly [number, number];                                       // where the tool meets the rock
  live(t: number, set: (part: string, dx: number, dy: number, turn: number) => void): void;   // breath, habit
  trick?(t: number, set: (part: string, dx: number, dy: number, turn: number) => void): void;    // 0.8 s, mastery step 2
  hatch: { seconds: number; assets: readonly string[]; build(s: HatchStage): ScenePlayer } }
```
   `HatchStage` is `SceneStage` with `buddy.draw(x, y, size, pose, t)` in place of `skin`. `castIds(): ReadonlySet<string>`; `drawBuddyModule(ctx, module, pose, from, k, t)` walks the parts parent to child without making objects.
5. **Titans**, `src/titan/bodies/<id>.ts` found by `bodies.ts`. Write `src/titan/bodyTypes.ts` exactly as printed in section 9 of the design ("One Titan, one shape of data"), `DuelPose` included: `titan-fight`, `furnace-art`, `titan-screen` and seven artists import it and none of them changes it. `bodyFor(tier)` returns null when missing.
6. **Exporter.** `art/skins_lib.py` writes `<id>_<part>.webp` and the `meta` block as `src/vault/skins/<id>.meta.ts`, so a render never overwrites hand-written code.
7. **Packing.** Check `vite.art.ts` sends every new name to its pack and add a build line that prints file count, total size and the ten largest packs, warning from 60 MB and failing above 480 files or 72 MB. The checker's estimate for the finished game is 62 to 70 MB, because a pack is base64 text, a third larger than its pictures; report the running total.
   **Keep `index.html` small.** Today every `hammer`, `chest`, `gift` and `intro` picture whose name has no `_` is inlined. Change the list: only `hammer/wood` and what the first two seconds need stay inside; the other bench hammers go to one pack `hammer-bench`; `chest`, `gift` and `intro` to a pack each. A returning player's hammer is loaded while the title stands. Print the size of `index.html` too: over 6 MB fails.

## Tests
Every module has a unique id equal to its file name, six fields filled, poses that name only existing parts, assets that exist or are listed as missing. The catalog has the same 28 ids as before.

## Look at, to judge
Portraits of all 28 skins and five strikes, before and after, as a pixel difference: zero. Time from load to first frame must not grow by more than 10 ms.

## If time runs short
Leave the old looks in one file per rarity instead of one per skin. Never leave out the four interfaces.

## Files
- Yours: src/vault/catalog.ts, src/vault/skinArt.ts, src/vault/skinFx.ts, src/vault/skinMeta.ts to skinMeta4.ts, src/vault/skins/ (new), src/vault/scenes/index.ts and types.ts (new)
- Yours: src/buddy/types.ts and cast.ts (new), src/titan/bodies.ts and bodyTypes.ts (new), vite.config.ts, art/skins_lib.py (exporter only), tests/registry.test.ts (new)
- Yours in this batch, shared later: `vite.art.ts`. Small edits, keep what others wrote.
- Not yours in this batch: rules: types.ts, engine.ts, balance.ts, debugHook.ts, storage.ts, cloud.ts, rewards.ts; kit: kit, drawers.ts, celebrate.ts, styles.css, icons.ts, hud.ts, chrome.css, objective.ts, geode.spec.ts; smooth: main.ts, renderer.ts, sound.ts.
- Beside you work: rules, company, kit, smooth, hammers-a. A shared file nobody owns is frozen. Need a line in somebody's file: write the exact line and place in your report, and work without it until then.

## Checks
```bash
npx tsc --noEmit
npx vitest run
npx vite build --outDir S/build-registry --emptyOutDir
E2E_PORT=4334 npx playwright test <your specs>
```
- See it yourself with `S/lib.cjs` and `S/tour.cjs`: saves new, early, mid, late at 390x745, then 320x568, 375x667, 844x390 and 1280x800. Fix what you do not like before you report.
- Reduced motion, a blocked `art/` folder and muted sound must still give a playable screen. No console errors. Nothing overlaps, is cut, or grows while scrolling.
- Report: what the player sees now, pictures or film strips (paths under S), numbers measured, lines you need from others, what you left out.
- Never run git commands that write. Public repository: no names, addresses, private links or model names in any file. No em dashes in the interface.
