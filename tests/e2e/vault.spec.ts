/**
 * The Treasure Vault: keys, openings, crafting, and what is left of them after a reload.
 *
 *   npx playwright test vault
 */
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TUTORIAL_DONE } from '../../src/game/balance';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import type { SaveState } from '../../src/shared/types';
import { STAR_COPIES } from '../../src/vault/stars';
import { SKIN_RARITIES, type SkinRarity } from '../../src/vault/types';
import { expectClean } from './audit';

const SHOTS = fileURLToPath(new URL('../../screenshots/', import.meta.url));
mkdirSync(SHOTS, { recursive: true });
const shot = (name: string): string => `${SHOTS}${name}`;

/** Every test fails on a console error, an uncaught exception or a request leaving the game's origin. */
const test = base.extend<{ cleanRun: void }>({
  cleanRun: [
    async ({ page, baseURL }, use) => {
      const problems: string[] = [];
      page.on('console', (m) => {
        if (m.type() === 'error') problems.push(`console.error: ${m.text()} ${m.location().url}`);
      });
      page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
      page.on('request', (r) => {
        const url = r.url();
        if (!url.startsWith(baseURL!) && !url.startsWith('data:') && !url.startsWith('blob:')) {
          problems.push(`external request: ${url}`);
        }
      });
      await use();
      expect(problems, 'console errors, page errors and external requests').toEqual([]);
    },
    { auto: true },
  ],
});

// ---------- game helpers ----------

const readSave = (page: Page): Promise<SaveState> =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null') as SaveState, SAVE_KEY);

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await expect(page.getByTestId('crack-btn')).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForTimeout(600); // first geode lands, HUD entrance finishes
}

/** The local calendar day, as the game writes it in `dailyLast`. */
function today(): string {
  const d = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/**
 * Puts a save in place before the game's first load only, so a later reload keeps real progress.
 * Unless told otherwise the player has finished the tutorial and already had today's gift.
 */
async function seed(page: Page, save: Partial<SaveState>): Promise<void> {
  // the vault's unlock card has had its moment; its own test brings it back
  const json = JSON.stringify({ ...defaultSave(), tutorial: TUTORIAL_DONE, dailyLast: today(), tips: ['vault-intro'], ...save });
  await page.addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem('e2e-seeded')) return;
      sessionStorage.setItem('e2e-seeded', '1');
      localStorage.setItem(key!, value!);
    },
    [SAVE_KEY, json],
  );
}

const skipIntro = (page: Page): Promise<unknown> =>
  page.addInitScript(() => {
    window.__SKIP_INTRO__ = true;
  });

/** Straight to the workbench with a seeded save. */
async function boot(page: Page, save: Partial<SaveState> = {}): Promise<void> {
  await seed(page, save);
  await skipIntro(page);
  await page.goto('/');
  await ready(page);
}

/** Click; a control with a never-ending pulse animation is not "stable", so force as a last resort. */
async function press(target: Locator): Promise<void> {
  try {
    await target.click({ timeout: 4_000 });
  } catch {
    await target.click({ force: true, timeout: 4_000 });
  }
}

/** A save with keys in the vault and nothing opened yet but the very first. */
const vaultSave = (extra: Partial<SaveState['vault']> = {}): SaveState['vault'] => ({
  ...defaultSave().vault, keys: 12, keysEarned: 12, opens: 1, seed: 4242, gifted: true, ...extra,
});

test('the vault unlocks for a returning player with the welcome keys', async ({ page }) => {
  await boot(page, { tips: [] });
  await expect(page.getByTestId('vault-intro')).toBeVisible();
  await press(page.getByTestId('vault-intro-open'));
  await expect(page.getByTestId('vault-screen')).toBeVisible();
  await expect(page.getByTestId('vault-keys')).toHaveText('1');
  await press(page.getByTestId('vault-odds-btn'));
  await expect(page.getByTestId('vault-odds')).toContainText('0.7%');
  await expect(page.getByTestId('vault-pity')).toContainText('within 150 opens');
});

test('a key opens a skin that is saved before the show and can be worn', async ({ page }) => {
  await boot(page, { vault: vaultSave() });
  await press(page.getByTestId('vault-btn'));
  await press(page.getByTestId('vault-open-1'));
  // the result is already in the save while the doors are still shut
  const saved = (await readSave(page)).vault;
  expect(saved.keys).toBe(11);
  expect(Object.keys(saved.owned)).toHaveLength(1);
  await press(page.getByTestId('vault-skip'));
  await expect(page.getByTestId('vault-result-name')).toBeVisible();
  await page.screenshot({ path: shot('20_vault_reveal.png') });
  await press(page.getByTestId('vault-wear-won'));
  expect((await readSave(page)).vault.worn).toBe(Object.keys(saved.owned)[0]);
  await press(page.getByTestId('vault-skins-btn'));
  await expect(page.getByTestId('vault-in-use')).toBeVisible();
  await page.reload();
  await ready(page);
  expect((await readSave(page)).vault).toMatchObject({ keys: 11, owned: saved.owned });
});

test('ten keys open ten, summed up at the end', async ({ page }) => {
  await boot(page, { vault: vaultSave() });
  await press(page.getByTestId('vault-btn'));
  await press(page.getByTestId('vault-open-10'));
  await press(page.getByTestId('vault-skip'));
  await expect(page.getByTestId('vault-done')).toBeVisible();
  await expect(page.getByTestId('vault-summary').locator('.vo-slot')).toHaveCount(10);
  await expect(page.getByTestId('vault-summary').locator('.r-epic, .r-legendary, .r-celestial').first()).toBeVisible();
  await page.waitForTimeout(700); // the buttons rise into place
  await expectClean(page, 'ten finds', { required: ['vault-done'] });
  await page.screenshot({ path: shot('22_vault_ten.png') });
  await press(page.getByTestId('vault-done'));
  await expect(page.getByTestId('vault-keys')).toHaveText('2');
  await press(page.getByTestId('vault-close'));
  await expect(page.getByTestId('vault-screen')).toBeHidden();
});

test('crafting asks before it spends dust, then forges the skin', async ({ page }) => {
  await boot(page, { vault: vaultSave({ dust: 2500, dustEarned: 2500 }) });
  await press(page.getByTestId('vault-btn'));
  await press(page.getByTestId('vault-skins-btn'));
  await press(page.getByTestId('vault-card-phoenix'));
  await press(page.getByTestId('vault-craft'));
  await expect(page.getByTestId('vault-craft-ask')).toBeVisible();
  // the whole question lies on top: the plate, the tabs and the round buttons are under it
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => {
    const ask = document.querySelector('[data-testid="vault-craft-ask"]')!;
    return [...document.querySelectorAll('.ar-nameplate, .ar-tabs, .ar-tools')].filter((n) => {
      const r = n.getBoundingClientRect();
      return !ask.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }).length;
  })).toBe(0);
  await press(page.getByTestId('vault-craft-cancel'));
  expect((await readSave(page)).vault.dust).toBe(2500);
  await press(page.getByTestId('vault-craft'));
  await press(page.getByTestId('vault-craft-confirm'));
  expect((await readSave(page)).vault).toMatchObject({ dust: 900, owned: { phoenix: 1 } });
  await expect(page.getByTestId('vault-result-name')).toHaveText('Phoenix Forge', { timeout: 15000 });
  await press(page.getByTestId('vault-done'));
  await expect(page.getByTestId('vault-in-use').or(page.getByTestId('vault-wear'))).toBeVisible();
});

test('a reload in the middle of an opening still says what was won, once', async ({ page }) => {
  await boot(page, { vault: vaultSave() });
  await press(page.getByTestId('vault-btn'));
  await press(page.getByTestId('vault-open-1'));
  await expect(page.getByTestId('vault-opening')).toBeVisible();
  expect((await readSave(page)).vault.unseen).toHaveLength(1);
  await page.reload();
  await ready(page);
  await expect(page.getByTestId('vault-found')).toBeVisible({ timeout: 20000 });
  await press(page.getByTestId('vault-found-ok'));
  await expect(page.getByTestId('vault-found')).toBeHidden();
  expect((await readSave(page)).vault.unseen).toEqual([]);
});

test('the very first opening offers Skip after a moment', async ({ page }) => {
  await boot(page, { vault: vaultSave({ opens: 0 }) });
  await press(page.getByTestId('vault-btn'));
  await press(page.getByTestId('vault-open-1'));
  await expect(page.getByTestId('vault-skip')).toBeHidden();
  await press(page.getByTestId('vault-skip'));
  await expect(page.getByTestId('vault-done')).toBeVisible();
});

for (const [width, height] of [[320, 568], [390, 844], [430, 932], [844, 390], [1280, 800]] as const) {
  test(`the vault fits at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await boot(page, { vault: vaultSave() });
    await press(page.getByTestId('vault-btn'));
    await expect(page.getByTestId('vault-screen')).toBeVisible();
    await page.waitForTimeout(400);
    await expectClean(page, 'showroom', { required: ['vault-close'] });
    await page.screenshot({ path: shot(`21_vault_${width}x${height}.png`) });
    await press(page.getByTestId('vault-open-1'));
    await press(page.getByTestId('vault-skip'));
    await expect(page.getByTestId('vault-done')).toBeVisible();
    await page.waitForTimeout(800);
    await expectClean(page, 'reveal', { required: ['vault-done', 'vault-again'] });
  });
}

const open = async (page: Page, vault: Partial<SaveState['vault']> = {}, save: Partial<SaveState> = {}): Promise<void> => {
  await boot(page, { vault: vaultSave(vault), ...save });
  await press(page.getByTestId('vault-btn'));
};
/** Every rarity already met: Skip is there from the first moment. */
const SEEN = ['vault-intro', ...['common', 'rare', 'epic', 'legendary', 'celestial', 'primordial'].map((r) => `v8-scene-${r}`)];

test('every card of the skins stretches its picture, as Safari needs', async ({ page }) => {
  // Safari lays out the inside of a button as a flex column even when the button is a block. With `align-items: center` a face of
  // width 100% then shrinks to nothing and only the name is left. Chromium does not, so the rule itself is looked at.
  await boot(page, { vault: vaultSave() });
  await press(page.getByTestId('vault-btn'));
  await press(page.getByTestId('vault-skins-btn'));
  if ((await page.getByTestId('vault-filter-own').textContent())!.startsWith('Owned')) await press(page.getByTestId('vault-filter-own'));
  await expect(page.locator('.ar-list .ar-card').nth(60)).toBeAttached();
  const squeezed = await page.locator('.ar-list .ar-card').evaluateAll((cards) =>
    cards.filter((c) => getComputedStyle(c).display === 'block' && !/^(normal|stretch)$/.test(getComputedStyle(c).alignItems))
      .map((c) => (c as HTMLElement).dataset.testid));
  expect(squeezed).toEqual([]);
});

test('ten keys are offered only to somebody who has ten', async ({ page }) => {
  await open(page, { keys: 9 });
  await expect(page.getByTestId('vault-open-1')).toBeVisible();
  await expect(page.getByTestId('vault-open-10')).toBeHidden();
  await expect(page.getByTestId('vault-sure')).toContainText('Epic or better');
});

/** Counts the canvases made after `start()` that the opening paints with: there should be none, they stall the show. */
async function watchCanvases(page: Page): Promise<{ start(): Promise<void>; list(): Promise<string[]> }> {
  await page.addInitScript(() => {
    const seen = { on: false, made: [] as string[] };
    (window as unknown as { __opened: typeof seen }).__opened = seen;
    const create = document.createElement.bind(document) as (tag: string, o?: ElementCreationOptions) => HTMLElement;
    const late = new WeakMap<object, string>();
    document.createElement = ((tag: string, o?: ElementCreationOptions) => {
      const node = create(tag, o);
      if (tag === 'canvas' && seen.on) late.set(node, (new Error().stack ?? '').split('\n').slice(2, 6).join(' < '));
      return node;
    }) as typeof document.createElement;
    // the workbench behind may still make its own: only what the opening paints with counts
    const proto = CanvasRenderingContext2D.prototype;
    const draw = proto.drawImage as (...a: unknown[]) => void;
    proto.drawImage = function (this: CanvasRenderingContext2D, img: object, ...a: number[]) {
      const from = this.canvas.classList.contains('vo-canvas') ? late.get(img) : undefined;
      if (from) seen.made.push(from);
      draw.call(this, img, ...a);
    } as typeof proto.drawImage;
  });
  type Seen = { __opened: { on: boolean; made: string[] } };
  return {
    start: () => page.evaluate(() => void ((window as unknown as Seen).__opened.on = true)),
    list: () => page.evaluate(() => (window as unknown as Seen).__opened.made),
  };
}

test('one skin and no other is ever shown, and nothing is made while it plays', async ({ page }) => {
  const made = await watchCanvases(page);
  // the tenth open without an Epic: the vault owes one now
  await open(page, { sinceEpic: 9 }, { tips: SEEN });
  await page.waitForTimeout(1500);
  await press(page.getByTestId('vault-open-1'));
  // by then the key is in the lock and all is built
  await page.waitForTimeout(900);
  await made.start();
  await expect(page.getByTestId('vault-opening').locator('.vc')).toHaveCount(0); // the reel was a row of these
  await expect(page.getByTestId('vault-result-name')).toBeVisible();
  expect(await made.list()).toEqual([]);
});

test('a ten makes nothing while it plays either: not at the break, on the table or in the last scene', async ({ page }) => {
  const made = await watchCanvases(page);
  await open(page, {}, { tips: SEEN });
  await page.waitForTimeout(1500);
  await press(page.getByTestId('vault-open-10'));
  await page.waitForTimeout(900); // the key is in the lock, the cards are not dealt yet
  await expect(page.getByTestId('vault-summary')).toBeHidden();
  await made.start();
  await expect(page.getByTestId('vault-see-all')).toBeVisible({ timeout: 30_000 });
  expect(await made.list()).toEqual([]);
});

test('a finger held anywhere hurries the show', async ({ page }) => {
  // the last 150th open: always a Celestial, the longest scene there is but one
  await open(page, { sinceCelestial: 149 }, { tips: SEEN });
  await page.waitForTimeout(1500);
  const time = async (hold: boolean): Promise<number> => {
    const from = Date.now();
    if (hold) {
      await page.mouse.move(120, 600);
      await page.mouse.down();
    }
    await expect(page.getByTestId('vault-result-name')).toBeVisible({ timeout: 30_000 });
    if (hold) await page.mouse.up();
    return Date.now() - from;
  };
  await press(page.getByTestId('vault-open-1'));
  await expect(page.getByTestId('vault-opening')).toBeVisible();
  expect(await time(true)).toBeLessThan(3800); // six seconds at its own pace
  await expect(page.getByTestId('vault-done')).toBeVisible();
});

test('without motion the skin is simply there', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await press(page.getByTestId('vault-open-1'));
  await expect(page.getByTestId('vault-result-name')).toBeVisible({ timeout: 2500 });
  await expect(page.getByTestId('vault-done')).toBeVisible();
});

test('an opening without its pictures can still be played', async ({ page }) => {
  await page.route('**/art/**', (route) => route.fulfill({ status: 200, contentType: 'text/plain', body: '' }));
  await open(page, {}, { tips: SEEN });
  await press(page.getByTestId('vault-open-1'));
  await expect(page.getByTestId('vault-result-name')).toBeVisible({ timeout: 15_000 });
  await press(page.getByTestId('vault-wear-won'));
  // the skins live in the hammer room: there it says that it is in use
  await press(page.getByTestId('vault-skins-btn'));
  await expect(page.getByTestId('vault-in-use')).toBeVisible();
});

/** Id and rarity of every skin, read from the files: the game's own list needs its bundler. */
const SKIN_DIR = new URL('../../src/vault/skins/', import.meta.url);
const SKINS = readdirSync(SKIN_DIR).filter((f) => f.endsWith('.ts') && !f.endsWith('.meta.ts')).flatMap((f) => {
  const found = /def: \{\s*id: '(\w+)'[^}]*?rarity: '(\w+)'/.exec(readFileSync(new URL(f, SKIN_DIR), 'utf8'));
  return found ? [{ id: found[1]!, rarity: found[2] as SkinRarity }] : [];
});
/** Every skin owned, each with this many copies, but for the one the dust is saved for. */
const ownAll = (copies: (rarity: SkinRarity) => number, pinned: string | null): Partial<SaveState['vault']> => ({
  owned: Object.fromEntries(SKINS.filter((k) => k.id !== pinned).map((k) => [k.id, copies(k.rarity)])),
  pinned, keys: 12, dust: 38_000, dustEarned: 38_000,
});
for (const [width, height] of [[390, 745], [320, 568], [844, 390]] as const) {
  test(`the words of a copy end clear of the buttons at ${width}x${height}`, async ({ context }) => {
    test.setTimeout(90_000);
    expect(SKINS.length).toBeGreaterThan(60);
    const last = (r: SkinRarity): number => STAR_COPIES[r].at(-1)!;
    // the last star with the longest goal, then all stars with the dust on the heap
    for (const [vault, rarities] of [
      [ownAll((r) => last(r) - 1, 'worldheart'), SKIN_RARITIES.slice(0, 5)],
      [ownAll((r) => last(r) - 1, 'eclipse'), SKIN_RARITIES.slice(5)],
      [ownAll((r) => last(r) + 3, null), SKIN_RARITIES],
    ] as const) {
      const tab = await context.newPage();
      await tab.setViewportSize({ width, height });
      await open(tab, vault, { tips: SEEN });
      for (const rarity of rarities) {
        await tab.evaluate((r) => window.__GEODE_DEBUG__!.forceRarity6(r), rarity);
        await tab.getByTestId(rarity === rarities[0] ? 'vault-open-1' : 'vault-again').click();
        await press(tab.getByTestId('vault-skip'));
        await expect(tab.getByTestId('vault-done')).toBeVisible();
        await expect(tab.locator(`.vo-text.r-${rarity.toLowerCase()} .vo-told`)).toBeVisible();
        await tab.waitForTimeout(700);
        const label = `${rarity}, ${vault.pinned ?? 'no goal'}`;
        const [words, told, row] = await Promise.all(['.vo-text', '.vo-told', '.vo-actions'].map((q) => tab.locator(q).boundingBox()));
        expect.soft(row!.y - told!.y - told!.height, `room over the buttons: ${label}`).toBeGreaterThanOrEqual(11);
        expect.soft(words!.y, `inside the screen: ${label}`).toBeGreaterThanOrEqual(0);
        await expectClean(tab, label, { required: ['vault-done', 'vault-again'] });
        if (process.env.COPY_SHOTS) await tab.screenshot({ path: `${process.env.COPY_SHOTS}/${width}_${rarity}_${vault.pinned}.png` });
      }
      await tab.close();
    }
  });
}

for (const [rarity, seconds] of [['CELESTIAL', 3], ['PRIMORDIAL', 4.5]] as const) {
  test(`a ${rarity.toLowerCase()} copy plays its own scene and paints within reason`, async ({ page }) => {
    const made = await watchCanvases(page);
    await page.addInitScript(() => {
      // screens painted a frame on the canvas of the opening: what falls outside it costs nothing
      const seen = { most: 0, area: 0 };
      (window as unknown as { __paint: typeof seen }).__paint = seen;
      const proto = CanvasRenderingContext2D.prototype;
      // a picture may be painted in parts: only what a clipped rectangle lets through counts
      type Cut = { back: DOMMatrix; x: number; y: number; w: number; h: number } | undefined;
      const clips = new WeakMap<object, Cut[]>();
      const paths = new WeakMap<object, Cut>();
      const { save, restore, rect, clip, beginPath, clearRect: clear } = proto;
      const stack = (c: object): Cut[] => clips.get(c) ?? clips.set(c, [undefined]).get(c)!;
      proto.save = function (this: CanvasRenderingContext2D) { stack(this).push(stack(this).at(-1)); save.call(this); };
      proto.restore = function (this: CanvasRenderingContext2D) { if (stack(this).length > 1) stack(this).pop(); restore.call(this); };
      proto.beginPath = function (this: CanvasRenderingContext2D) { paths.delete(this); beginPath.call(this); };
      proto.rect = function (this: CanvasRenderingContext2D, x, y, w, h) { paths.set(this, { back: this.getTransform().inverse(), x, y, w, h }); rect.call(this, x, y, w, h); };
      proto.clip = function (this: CanvasRenderingContext2D, ...a: unknown[]) {
        if (paths.get(this)) stack(this)[stack(this).length - 1] = paths.get(this);
        (clip as (...a: unknown[]) => void).apply(this, a);
      } as typeof proto.clip;
      proto.clearRect = function (this: CanvasRenderingContext2D, ...a) {
        if (this.canvas.classList.contains('vo-canvas')) {
          seen.most = Math.max(seen.most, seen.area);
          seen.area = 0;
        }
        clear.apply(this, a);
      };
      const draw = proto.drawImage as (...a: unknown[]) => void;
      proto.drawImage = function (this: CanvasRenderingContext2D, img: { width: number; height: number }, ...a: number[]) {
        const c = this.canvas;
        if (c.classList.contains('vo-canvas') && this.globalAlpha > 0.004) {
          const [x, y, w, h] = a.length > 4 ? a.slice(4) as [number, number, number, number] : [a[0]!, a[1]!, a[2] ?? img.width, a[3] ?? img.height];
          const m = this.getTransform();
          const cut = clips.get(this)?.at(-1);
          let inside = 0;
          for (let i = 0; i < 100; i++) {
            const [px, py] = [x + w * ((i % 10) + 0.5) / 10, y + h * (Math.floor(i / 10) + 0.5) / 10];
            const [sx, sy] = [m.a * px + m.c * py + m.e, m.b * px + m.d * py + m.f];
            if (sx < 0 || sy < 0 || sx > c.width || sy > c.height) continue;
            const q = cut && cut.back.transformPoint({ x: sx, y: sy });
            if (!q || (q.x >= cut.x && q.y >= cut.y && q.x <= cut.x + cut.w && q.y <= cut.y + cut.h)) inside++;
          }
          seen.area += (inside / 100) * Math.abs(w * h * (m.a * m.d - m.b * m.c)) / (c.width * c.height);
        }
        draw.call(this, img, ...a);
      } as typeof proto.drawImage;
    });
    await page.setViewportSize({ width: 390, height: 745 });
    await open(page, ownAll(() => 2, null), { tips: SEEN });
    // the first one fetches the pictures, the second is looked at
    for (const button of ['vault-open-1', 'vault-again']) {
      await page.evaluate((r) => window.__GEODE_DEBUG__!.forceRarity6(r), rarity);
      await press(page.getByTestId(button));
      if (button === 'vault-again') break;
      await press(page.getByTestId('vault-skip'));
      await expect(page.getByTestId('vault-done')).toBeVisible();
      await page.waitForTimeout(1500);
    }
    await page.waitForTimeout(900);
    await page.evaluate(() => ((window as unknown as { __paint: { most: number } }).__paint.most = 0));
    await made.start();
    const began = Date.now();
    await expect(page.getByTestId('vault-result-name')).toBeVisible({ timeout: 30_000 });
    expect((Date.now() - began) / 1000, 'it takes its time').toBeGreaterThan(seconds - 0.2);
    // a Primordial skin mixes its own colours, one small sheet a frame, wherever it is shown
    if (rarity !== 'PRIMORDIAL') expect(await made.list()).toEqual([]);
    const most = await page.evaluate(() => (window as unknown as { __paint: { most: number } }).__paint.most);
    if (process.env.COPY_SHOTS) console.log(rarity, 'screens', most.toFixed(2));
    expect(most, 'screens painted in one frame').toBeLessThan(4.5);
  });
}

test('no Celestial copy makes a canvas during its show, whichever skin it is', async ({ page }) => {
  test.setTimeout(240_000);
  const made = await watchCanvases(page);
  await page.setViewportSize({ width: 390, height: 745 });
  await open(page, ownAll(() => 2, null), { tips: SEEN });
  const nine = SKINS.filter((s) => s.rarity === (process.env.COPY_OF ?? 'CELESTIAL')).map((s) => s.id);
  for (const [i, id] of nine.entries()) {
    await page.evaluate((s) => window.__GEODE_DEBUG__!.forceSkin(s), id);
    await press(page.getByTestId(i ? 'vault-again' : 'vault-open-1'));
    await page.waitForTimeout(900);
    await made.start();
    await expect(page.getByTestId('vault-done')).toBeVisible({ timeout: 30_000 });
    expect.soft(await made.list(), id).toEqual([]);
    await page.evaluate(() => {
      const seen = (window as unknown as { __opened: { on: boolean; made: string[] } }).__opened;
      seen.on = false;
      seen.made = [];
    });
  }
});

test('with ten keys Open 10 is the green button, and Open again never shows the page in between', async ({ page }) => {
  await open(page, { keys: 11 }, { tips: SEEN });
  await expect(page.getByTestId('vault-open-10')).toHaveClass(/kb-go/);
  await expect(page.getByTestId('vault-open-1')).toHaveClass(/is-wood/);
  await expect(page.getByTestId('vault-open-1')).not.toHaveClass(/kb-go|kb-later/);
  await press(page.getByTestId('vault-open-1'));
  await press(page.getByTestId('vault-skip'));
  await expect(page.getByTestId('vault-again')).toBeVisible();
  await page.waitForTimeout(400);
  const seen = await page.evaluate(() => new Promise<{ page: number; shows: number }>((done) => {
    const body = document.querySelector('.vs-body')!;
    const out = { page: 0, shows: 0 };
    const from = performance.now();
    document.querySelector<HTMLElement>('[data-testid="vault-again"]')!.click();
    const look = (): void => {
      if (getComputedStyle(body).visibility !== 'hidden') out.page++;
      out.shows = document.querySelectorAll('.vo').length;
      if (performance.now() - from < 900) requestAnimationFrame(look);
      else done(out);
    };
    requestAnimationFrame(look);
  }));
  expect(seen).toEqual({ page: 0, shows: 1 });
  await press(page.getByTestId('vault-skip'));
  await press(page.getByTestId('vault-done'));
  await expect(page.getByTestId('vault-open-1')).toHaveClass(/kb-go/); // nine keys: the one green button again
});

for (const [name, width, height, top, right, bottom, left] of [['portrait', 390, 844, 47, 0, 34, 0], ['landscape', 844, 390, 0, 47, 21, 47], ['a low screen', 375, 667, 20, 0, 34, 0]] as const) {
  test(`the notch and the home bar cover nothing of an opening: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top, right, bottom, left } } as never);
    await open(page, { keys: 25 }, { tips: SEEN });
    const under = (): Promise<string[]> => page.evaluate(([t, r, b, l]) => {
      const all = [...document.querySelectorAll<HTMLElement>('.vo .vo-btn, .vo .vo-skip, .vo .vo-hint, .vo .vo-text > *, .vo .vo-total, .vo .vo-slot, .vo .vo-ten-title')].filter((e) => e.getClientRects().length);
      const box = (e: Element): DOMRect => e.getBoundingClientRect();
      const buttons = all.filter((e) => e.matches('.vo-btn'));
      return [
        ...(getComputedStyle(document.querySelector('.vo')!).getPropertyValue('--in-b').trim() === `${b}px` ? [] : ['the insets are not set']),
        ...all.filter((e) => box(e).top < t! || box(e).left < l! || box(e).right > innerWidth - r! || box(e).bottom > innerHeight - b!).map((e) => `${e.className} is covered`),
        ...all.filter((e) => e.closest('.vo-text, .vo-slot, .vo-total') && buttons.some((k) => box(k).top < box(e).bottom && box(k).left < box(e).right && box(k).right > box(e).left)).map((e) => `${e.className} meets a button`),
      ];
    }, [top, right, bottom, left] as const);
    await press(page.getByTestId('vault-open-1'));
    await expect(page.getByTestId('vault-skip')).toBeVisible();
    expect(await under()).toEqual([]);
    await press(page.getByTestId('vault-skip'));
    await expect(page.getByTestId('vault-again')).toBeVisible();
    await page.waitForTimeout(700);
    expect(await under()).toEqual([]);
    await press(page.getByTestId('vault-done'));
    await press(page.getByTestId('vault-open-10'));
    await press(page.getByTestId('vault-skip'));
    await expect(page.getByTestId('vault-done')).toBeVisible();
    await page.waitForTimeout(900);
    expect(await under()).toEqual([]);
  });
}
