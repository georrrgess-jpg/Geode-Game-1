/** The lit table: opening geode chests, the chest that is filling, the week's parcels. */
import { expect, test, type Page } from '@playwright/test';
import { TUTORIAL_DONE } from '../../src/game/balance';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import type { SaveState } from '../../src/shared/types';

function day(back = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - back);
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

async function boot(page: Page, save: Partial<SaveState>, width = 390, height = 745): Promise<void> {
  await page.setViewportSize({ width, height });
  const json = JSON.stringify({ ...defaultSave(), tutorial: TUTORIAL_DONE, dailyLast: day(), tips: ['vault-intro', 'chest'], ...save });
  await page.addInitScript(([key, value]) => {
    window.__SKIP_INTRO__ = true;
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(key!, value!);
  }, [SAVE_KEY, json]);
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await page.waitForTimeout(500);
}

const readSave = (page: Page): Promise<SaveState> =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!) as SaveState, SAVE_KEY);

/** The purse on the screen still shows what was there before the prizes. */
const keysInPurse = async (page: Page): Promise<number> => Number(await page.locator('.rw-chip b').nth(2).textContent());

/** What of the prizes stands off the table, on another prize, or outside the picture's room. */
const untidy = (page: Page): Promise<string[]> => page.evaluate(() => {
  const out: string[] = [];
  const table = document.querySelector('.rs-table')!.getBoundingClientRect();
  const shell = document.querySelector('#shell')!.getBoundingClientRect();
  const foot = document.querySelector('.rf-foot')!.getBoundingClientRect();
  const beside = foot.left > table.left + 10;
  const tiles = [...document.querySelectorAll('.rw-tile')];
  const boxes = tiles.flatMap((t) => [...t.querySelectorAll('.rs-obj, b, small')].map((e) => ({ t, of: `${t.className} ${e.className || e.textContent}`, thing: e.matches('.rs-obj'), r: e.getBoundingClientRect() })));
  for (const { of, r, thing } of boxes) {
    // a picture has clear air round it, a word has not
    const air = thing ? 0.06 * r.width : 0;
    if (r.left + air < Math.max(table.left, shell.left) || r.right - air > Math.min(table.right, shell.right)) out.push(`${of} is off the table`);
    if (r.top < shell.top || r.bottom > (beside ? shell.bottom : foot.top)) out.push(`${of} is cut`);
  }
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
    if (a.t === b.t) return;
    const air = a.thing && b.thing ? 6 : 1;
    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
    const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (w > air && h > air) out.push(`${a.of} touches ${b.of} by ${w.toFixed(0)}x${h.toFixed(0)}`);
  }));
  return out;
});

for (const [width, height] of [[320, 568], [390, 745], [844, 390], [1280, 800]] as const) {
  test(`a chest with a key says so, and its prizes land on the table at ${width}x${height}`, async ({ page }) => {
    await boot(page, { chestsReady: 1, chestKeys: 1 }, width, height);
    await expect(page.getByTestId('chest-btn')).toHaveClass(/has-key/);
    await page.getByTestId('chest-btn').click();
    await expect(page.locator('.rs-keyhole')).toBeVisible();
    const keys = await keysInPurse(page);
    await expect(page.locator('.rs-lock')).toHaveCount(3);
    await expect(page.getByTestId('chest-claim')).toBeVisible();
    await expect(page.locator('.rs-lock.is-broken')).toHaveCount(3);
    await expect(page.locator('.rw-tile.is-keys')).toHaveCount(1);
    await page.waitForTimeout(400);
    expect(await untidy(page)).toEqual([]);
    await page.getByTestId('chest-claim').click();
    await expect(page.getByTestId('chest-modal')).toBeHidden();
    expect((await readSave(page)).vault.keys).toBe(keys + 1);
  });
}

for (const [width, height] of [[320, 568], [390, 745]] as const) {
  test(`the chest fills the room and throws its treasure at ${width}x${height}`, async ({ page }) => {
    await boot(page, { chestsReady: 1, chestKeys: 1 }, width, height);
    await page.getByTestId('chest-btn').click();
    await page.waitForTimeout(500);
    // shut, it takes two thirds of the width, and its middle is about the middle of the screen
    const box = (await page.locator('.rs-chest').boundingBox())!;
    expect(box.width * 0.71).toBeGreaterThan(width * 0.64);
    const middle = (box.y + box.height * 0.655) / height;
    expect(middle).toBeGreaterThan(0.44);
    expect(middle).toBeLessThan(0.62);
    const flying = await page.waitForFunction(() => {
      const n = [...document.querySelectorAll('.rs-piece')].filter((e) => Number(getComputedStyle(e).opacity) > 0.5).length;
      return n >= 14 && n;
    });
    expect(await flying.jsonValue()).toBeLessThanOrEqual(18);
    await expect(page.getByTestId('chest-claim')).toBeVisible();
    const words = await page.locator('.rw-tile small').evaluateAll((all) => all.map((e) => parseFloat(getComputedStyle(e).fontSize)));
    expect(Math.min(...words)).toBeGreaterThanOrEqual(15);
  });
}

test('a tap breaks a padlock, and three taps open the chest', async ({ page }) => {
  await boot(page, { chestsReady: 1 });
  await page.getByTestId('chest-btn').click();
  const broken = (n: number): Promise<unknown> => page.waitForFunction((k) => document.querySelectorAll('.rs-lock.is-broken').length >= k, n);
  for (let i = 1; i <= 3; i++) {
    await page.evaluate(() => document.querySelector<HTMLElement>('[data-testid="chest-modal"]')!.click());
    await broken(i);
  }
  await expect(page.getByTestId('chest-claim')).toBeVisible({ timeout: 4_000 });
});

for (const [width, height] of [[320, 568], [390, 745]] as const) {
  test(`several chests open one after another onto one table at ${width}x${height}`, async ({ page }) => {
    await boot(page, { chestsReady: 7, chestKeys: 1 }, width, height);
    await page.getByTestId('chest-btn').click();
    await page.getByTestId('chest-all').click();
    await expect(page.getByTestId('chest-claim')).toBeVisible({ timeout: 9_000 });
    await page.waitForTimeout(400);
    expect((await readSave(page)).chestsReady).toBe(0);
    expect(await untidy(page)).toEqual([]);
    // what the table says is what was paid
    const gems = await page.locator('.rw-tile.is-gems b').textContent();
    expect(Number(gems)).toBeLessThanOrEqual((await readSave(page)).gems);
    expect(Number(gems)).toBeGreaterThanOrEqual(21);
  });
}

test('a chest that is filling shows its odds and its key', async ({ page }) => {
  await boot(page, { chestsReady: 0, chestCharge: 5, chestKey: true });
  await page.getByTestId('nav-goals').click();
  await expect(page.getByTestId('goals-chest')).toContainText(/^Chest\s*5 of \d+ rocks$/);
  await page.getByTestId('goals-chest').click();
  await expect(page.locator('.rw-key')).toContainText('This one holds a key!');
  const odds = await page.locator('.rw-odds b').allTextContents();
  expect(odds.reduce((s, t) => s + parseInt(t, 10), 0)).toBe(100);
  await page.getByTestId('chest-back').click();
  await expect(page.getByTestId('chest-modal')).toBeHidden();
  expect((await readSave(page)).chestsReady).toBe(0);
});

test('once the gift is collected, tomorrow can be looked at from the goals', async ({ page }) => {
  await boot(page, { dailyLast: day(), dailyCount: 3 });
  await expect(page.getByTestId('gift-btn')).toBeHidden();
  await page.getByTestId('nav-goals').click();
  await expect(page.getByTestId('goals-gift')).toContainText('Tomorrow');
  await page.getByTestId('goals-gift').click();
  await expect(page.locator('.rf-title')).toHaveText('Tomorrow');
  await expect(page.locator('.rw-day.is-got')).toHaveCount(3);
  await page.getByTestId('daily-tomorrow').click();
  await page.getByTestId('daily-close').click();
  await expect(page.getByTestId('daily-modal')).toBeHidden();
  expect((await readSave(page)).dailyCount).toBe(3);
});

for (const count of [0, 3, 6]) {
  test(`the shelf on day ${count + 1}, and its parcel`, async ({ page }) => {
    await boot(page, { dailyLast: day(1), dailyCount: count }, count === 3 ? 320 : 390, count === 3 ? 568 : 745);
    await expect(page.getByTestId('daily-modal')).toBeVisible();
    await expect(page.locator('.rw-day')).toHaveCount(7);
    await expect(page.locator('.rw-day.is-got')).toHaveCount(count);
    const keys = await keysInPurse(page);
    // the page says what it is and what today brings, and a gold button does what a tap on the parcel does
    await expect(page.locator('.daily-modal .rf-title')).toHaveText('Daily gift');
    await expect(page.locator('.rw-which')).toHaveText(`Day ${count + 1} of 7`);
    await expect(page.locator('.rw-today')).toContainText(/Today:.*key/);
    await page.waitForTimeout(500);
    await page.getByTestId(count === 3 ? 'daily-open' : 'daily-claim').click();
    await expect(page.locator('.rw-tile.is-keys.is-landed')).toBeVisible();
    await page.waitForTimeout(300);
    expect(await untidy(page)).toEqual([]);
    await expect(page.getByTestId('daily-modal')).toBeHidden();
    const save = await readSave(page);
    expect(save.dailyCount).toBe(count + 1);
    expect(save.vault.keys).toBe(keys + 1);
  });
}

test('a gift put off waits in the dish on the bench', async ({ page }) => {
  await boot(page, { dailyLast: day(1), dailyCount: 1 });
  await page.getByTestId('daily-close').click();
  await expect(page.getByTestId('daily-modal')).toBeHidden();
  await page.getByTestId('gift-btn').click();
  await expect(page.locator('.rw-which')).toHaveText('Day 2 of 7');
  await page.getByTestId('daily-claim').click();
  await expect(page.getByTestId('daily-modal')).toBeHidden();
  await expect(page.getByTestId('gift-btn')).toBeHidden();
});

test('the key of a gift is told once: on its page, not again on the bench', async ({ page }) => {
  await boot(page, { dailyLast: day(1), dailyCount: 3 });
  const page1 = page.getByTestId('daily-modal');
  await expect(page1).toBeVisible();
  // the purse, not the seeded save: an old save is given a welcome key as it loads
  const before = await keysInPurse(page);
  const news = page.evaluate(() => new Promise<string[]>((done) => {
    const seen = new Set<string>();
    const watch = new MutationObserver(() => {
      if (document.querySelector('.rw-modal')) return;
      for (const n of document.querySelectorAll('#hud *')) if (!n.children.length && /^\+\d+ keys?$/.test(n.textContent ?? '')) seen.add(n.textContent!);
    });
    watch.observe(document.body, { subtree: true, childList: true, characterData: true });
    window.setTimeout(() => { watch.disconnect(); done([...seen]); }, 9000);
  }));
  await page.locator('.rs-tap').click();
  await expect(page1).toBeHidden({ timeout: 8000 });
  expect(await news).toEqual([]);
  expect((await readSave(page)).vault.keys).toBe(before + 1);
});
