/**
 * The Treasure Vault: keys, openings, crafting, and what is left of them after a reload.
 *
 *   npx playwright test vault
 */
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TUTORIAL_DONE } from '../../src/game/balance';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import type { SaveState } from '../../src/shared/types';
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
  await press(page.getByTestId('vault-tab-skins'));
  await press(page.getByTestId('vault-card-phoenix'));
  await press(page.getByTestId('vault-craft'));
  await expect(page.getByTestId('vault-craft-ask')).toBeVisible();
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
  await expect(page.getByTestId('vault-in-use')).toBeVisible();
});
