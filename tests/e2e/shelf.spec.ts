import { expect, test, type Page } from '@playwright/test';
import { CRYSTALS } from '../../src/data/catalog';
import { TUTORIAL_DONE } from '../../src/game/balance';
import { defaultSave, SAVE_KEY } from '../../src/save/storage';
import { saveToText } from '../../src/save/transfer';
import type { SaveState } from '../../src/shared/types';
import { LOOKS_WON } from './looks';

/** The crystal cabinet and Settings: fixed rows, cards that fit, sound, and the save as text. */
const SIZES = [[320, 568], [375, 667], [390, 745], [390, 844], [430, 932], [844, 390], [1280, 800]] as const;

function saveWith(found: number): SaveState {
  const d = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  const ids = CRYSTALS.slice(0, found).map((c) => c.id);
  const places = Math.max(1, Math.min(9, Math.ceil((found + 1) / 6)));
  return {
    ...defaultSave(), tutorial: TUTORIAL_DONE, wardrobe: LOOKS_WON, dailyLast: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`,
    tips: ['vault-intro', 'recut', 'fever', 'chest', 'goal', 'road', 'map', 'hammers', 'hire', 'fortune', 'shelf', 'skills', 'mastery', 'stars', 'dig'],
    totalCracks: 40 + found * 60, rockCount: 40 + found * 60, unlockedTier: places, selectedTier: places, artisanLevel: 5 + Math.floor(found / 2),
    discovered: Object.fromEntries(ids.map((id, i) => [id, [1, 7, 30][i % 3]!])),
    radiant: Object.fromEntries(ids.filter((_, i) => i % 4 === 0).map((id) => [id, 2])),
    records: { bestSize: Object.fromEntries(ids.map((id) => [id, 12_345])), bestFever: 1, bestStreak: 3, bestRecut: 0 },
  };
}

async function start(page: Page, found: number, w = 390, h = 745): Promise<void> {
  await page.setViewportSize({ width: w, height: h });
  await page.addInitScript(([key, value]) => {
    window.__SKIP_INTRO__ = true;
    if (!localStorage.getItem(key!)) localStorage.setItem(key!, value!);
  }, [SAVE_KEY, JSON.stringify(saveWith(found))]);
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await page.waitForTimeout(700);
}
const tap = async (page: Page, id: string, wait = 350): Promise<void> => {
  await page.getByTestId(id).first().evaluate((n: HTMLElement) => n.click());
  await page.waitForTimeout(wait);
};
const stored = (page: Page): Promise<SaveState> => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!) as SaveState, SAVE_KEY);

/** Words cut by their box, buttons under 44 px, or anything that sticks out of `box`. */
const faults = (page: Page, box: string): Promise<string[]> => page.evaluate((box) => {
  const out: string[] = [];
  const root = document.querySelector<HTMLElement>(box)!;
  const r = root.getBoundingClientRect();
  if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(`${box} leaves the screen`);
  for (const b of root.querySelectorAll('button')) {
    const k = b.getBoundingClientRect();
    if (k.width < 43.9 || k.height < 43.9) out.push(`${b.dataset.testid} is ${k.width.toFixed(1)}x${k.height.toFixed(1)}`);
  }
  for (const e of root.querySelectorAll<HTMLElement>('h3, p, q, small, b, span, dt, dd')) {
    if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).display !== 'inline') out.push(`"${e.textContent}" is cut`);
    const k = e.getBoundingClientRect();
    if (k.width && (k.left < r.left - 0.5 || k.right > r.right + 0.5)) out.push(`"${e.textContent}" sticks out`);
  }
  return out;
}, box);

for (const [w, h] of SIZES) {
  test(`the cabinet and its cards fit at ${w}x${h}`, async ({ page }) => {
    await start(page, 23, w, h);
    await tap(page, 'shelf-btn', 700);
    const rows = await page.locator('.cb-row').evaluateAll((all) => all.map((n) => n.getBoundingClientRect().height));
    expect(rows.length).toBe(5);
    expect(new Set(rows)).toEqual(new Set([306]));
    expect(await faults(page, '.sheet-shelf')).toEqual([]);
    const seats = page.getByTestId('shelf-row-1').getByTestId('pedestal');
    await seats.nth(4).evaluate((n: HTMLElement) => n.click());
    await page.waitForTimeout(300);
    for (let i = 0; i < 6; i++) {
      expect(await faults(page, '.cb-card')).toEqual([]);
      await tap(page, 'crystal-next', 60);
    }
    await tap(page, 'crystal-radiant');
    expect(await faults(page, '.cb-card')).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('crystal-card')).toBeHidden();
    await expect(page.getByTestId('drawer')).toBeVisible();
    await tap(page, 'radiant-1');
    expect(await faults(page, '.cb-card')).toEqual([]);
    await tap(page, 'crystal-close');
  });

  test(`Settings and its pages fit at ${w}x${h}`, async ({ page }) => {
    await start(page, 23, w, h);
    await tap(page, 'settings-btn', 600);
    const scrolls = (): Promise<number> => page.locator('.sheet-settings .sheet-body').evaluate((n) => n.scrollHeight - n.clientHeight);
    const look = async (): Promise<void> => {
      expect(await faults(page, '.sheet-settings')).toEqual([]);
      if (h >= 568) expect(await scrolls()).toBeLessThanOrEqual(0);
    };
    await look();
    await expect(page.getByTestId('reset-btn')).toHaveCount(0); // nothing red on the first page
    await tap(page, 'settings-how');
    for (let i = 0; i < 6; i++) {
      await look();
      await tap(page, 'help-next', 60);
    }
    await tap(page, 'settings-record');
    await look();
    await tap(page, 'settings-back');
    await tap(page, 'settings-save');
    await look();
    await tap(page, 'reset-btn');
    await look();
  });
}

for (const found of [0, 5, 54]) {
  test(`a walk down and up the cabinet with ${found} crystals never changes its length`, async ({ page }) => {
    await start(page, found);
    await tap(page, 'shelf-btn', 0);
    const heights = await page.evaluate(async () => {
      const body = document.querySelector<HTMLElement>('.sheet-shelf .sheet-body')!;
      const seen = new Set<number>();
      const wait = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => done()));
      for (let i = 0; i < 20; i++) { await wait(); seen.add(body.scrollHeight); }
      const far = body.scrollHeight - body.clientHeight;
      for (let y = 0; y <= far; y += 60) { body.scrollTop = y; await wait(); seen.add(body.scrollHeight); }
      for (let y = far; y >= 0; y -= 60) { body.scrollTop = y; await wait(); seen.add(body.scrollHeight); }
      return [...seen];
    });
    expect(heights.length).toBe(1);
    // no empty shelf beyond the next place
    expect(await page.locator('.cb-row').count()).toBe(found === 54 ? 9 : 2);
  });
}

test('a card holds the cabinet and the page still while it is open', async ({ page }) => {
  await start(page, 23, 320, 568);
  await tap(page, 'shelf-btn', 600);
  const body = page.locator('.sheet-shelf .sheet-body');
  const now = (): Promise<number[]> => body.evaluate((n) => [n.scrollTop, n.scrollHeight, scrollY]);
  const before = await now();
  await tap(page, 'pedestal');
  await page.mouse.move(160, 300);
  await page.mouse.wheel(0, 2000);
  await page.waitForTimeout(300);
  expect(await now()).toEqual(before);
  await tap(page, 'crystal-close');
  await page.mouse.wheel(0, 2000);
  await expect.poll(async () => (await now())[0]).toBeGreaterThan(100);
  expect((await now())[1]).toBe(before[1]);
});

test('a full shelf pays once, at the foot', async ({ page }) => {
  await start(page, 7);
  await tap(page, 'shelf-btn', 600);
  const gems = (await stored(page)).gems;
  await tap(page, 'shelf-claim', 600);
  const after = await stored(page);
  expect(after.shelfClaimed).toEqual([1]);
  expect(after.gems).toBe(gems + 30);
  await expect(page.getByTestId('shelf-claim')).toHaveCount(0);
});

test('a new find is set down once', async ({ page }) => {
  await start(page, 1);
  await tap(page, 'shelf-btn', 60);
  await expect(page.locator('.cb-tongs')).toHaveCount(1);
  expect(await page.locator('.cb-tongs').evaluate((n) => !!n.closest('.sheet-body')), 'the list would cut them').toBe(false);
  await expect(page.locator('.cb-tongs')).toHaveCount(0, { timeout: 4000 });
  await tap(page, 'drawer-close', 400);
  await tap(page, 'shelf-btn', 100);
  await expect(page.locator('.cb-tongs')).toHaveCount(0);
});

test('a set that a new find completes lights up and gets its ribbon, once', async ({ page }) => {
  await start(page, 6, 320, 568);
  await page.evaluate((ids) => localStorage.setItem('geode_shelf_seen', ids), CRYSTALS.slice(0, 5).map((c) => c.id).join());
  await tap(page, 'shelf-btn', 0);
  const row = page.getByTestId('shelf-row-1');
  await row.scrollIntoViewIfNeeded();
  await expect(row.locator('.cb-ribbon')).toBeVisible({ timeout: 6000 });
  await expect(row.locator('.cb-new')).toHaveCount(1);
  await page.waitForTimeout(700);
  expect(await faults(page, '.sheet-shelf')).toEqual([]);
  expect(await row.evaluate((n) => n.getBoundingClientRect().height)).toBe(306);
  await expect(row.locator('.cb-ribbon')).toHaveCount(0, { timeout: 6000 });
  await expect(page.locator('.cb-flare')).toHaveCount(0);
  await row.locator('.cb-seat').nth(5).evaluate((n: HTMLElement) => n.click());
  await expect(page.locator('.cb-stamp')).toHaveText(/New for\s*your shelf/);
  await page.waitForTimeout(500);
  expect(await faults(page, '.cb-card')).toEqual([]);
  await tap(page, 'crystal-close');
  await tap(page, 'drawer-close', 400);
  await tap(page, 'shelf-btn', 2500);
  await expect(page.locator('.cb-ribbon, .cb-new')).toHaveCount(0);
});

test('music and effects are turned off by their icons and come back as loud as they were', async ({ page }) => {
  await start(page, 5);
  await tap(page, 'settings-btn', 600);
  await page.getByTestId('sfx-volume').fill('40');
  await tap(page, 'sfx-toggle');
  await tap(page, 'music-toggle');
  await expect.poll(async () => { const s = await stored(page); return [s.sfxVol, s.music]; }).toEqual([0, false]);
  await tap(page, 'sfx-toggle');
  await expect.poll(async () => { const s = await stored(page); return [s.sfxVol, s.music]; }).toEqual([0.4, false]);
  // dragged to nothing and back in one go: the knob stays under the finger
  const knob = await page.getByTestId('music-volume').elementHandle();
  await page.getByTestId('music-volume').fill('0');
  await page.getByTestId('music-volume').fill('70');
  await page.waitForTimeout(300);
  expect(await knob!.evaluate((n) => n.isConnected)).toBe(true);
  await expect.poll(async () => { const s = await stored(page); return [s.musicVol, s.music, s.muted]; }).toEqual([0.7, true, false]);
});

test('a save can be carried away as text and brought back', async ({ page }) => {
  await start(page, 23);
  await tap(page, 'settings-btn', 600);
  await tap(page, 'settings-save');
  await tap(page, 'save-load');
  await expect(page.getByRole('status').filter({ hasText: 'Paste a save' })).toBeVisible();
  await tap(page, 'save-copy');
  const text = await page.getByTestId('save-text').inputValue();
  const was = await stored(page);

  // start over: asked twice, and held
  await tap(page, 'reset-btn');
  const hold = (await page.getByTestId('reset-hold').boundingBox())!;
  await page.mouse.move(hold.x + hold.width / 2, hold.y + hold.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
  await page.waitForTimeout(1200);
  expect((await stored(page)).totalCracks, 'let go too early: nothing is lost').toBe(was.totalCracks);
  await page.mouse.down();
  await expect.poll(() => page.evaluate(() => window.__GEODE_DEBUG__!.totalCracks)).toBe(0);
  await page.mouse.up();

  await page.waitForTimeout(500);
  await page.evaluate(() => { document.querySelector<HTMLElement>('[data-testid="settings-btn"]')!.click(); });
  await page.waitForTimeout(600);
  await tap(page, 'settings-save');
  await page.getByTestId('save-text').fill(text);
  await tap(page, 'save-load');
  await tap(page, 'save-yes', 100);
  await expect.poll(() => page.evaluate(() => window.__GEODE_DEBUG__!.totalCracks)).toBe(was.totalCracks);
  await expect(page.getByTestId('drawer')).toBeHidden();
  await page.reload(); // and it is still there tomorrow
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  const now = await stored(page);
  expect({ d: now.discovered, r: now.radiant, l: now.artisanLevel, t: now.totalCracks, p: now.unlockedTier })
    .toEqual({ d: was.discovered, r: was.radiant, l: was.artisanLevel, t: was.totalCracks, p: was.unlockedTier });
});

test('a save is loaded even where the browser keeps nothing', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => {
    window.__SKIP_INTRO__ = true;
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
  });
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await page.waitForTimeout(700);
  const next = saveWith(23);
  await tap(page, 'settings-btn', 600);
  await expect(page.getByTestId('save-status')).toContainText('keeps nothing');
  expect(await faults(page, '.sheet-settings')).toEqual([]);
  await tap(page, 'settings-save');
  await page.getByTestId('save-text').fill(saveToText(next));
  await tap(page, 'save-load');
  await tap(page, 'save-yes', 600);
  expect(await page.evaluate(() => { const g = window.__GEODE_DEBUG__!; return [g.artisanLevel, g.totalCracks, g.tier]; }))
    .toEqual([next.artisanLevel, next.totalCracks, next.selectedTier]);
});

for (const [w, h] of [[320, 568], [390, 745], [844, 390]] as const) {
  test(`a new cabinet shows a door for each place to come at ${w}x${h}`, async ({ page }) => {
    await start(page, 0, w, h);
    await page.evaluate((key) => {
      const s = JSON.parse(localStorage.getItem(key)!) as SaveState;
      sessionStorage.setItem('next', JSON.stringify({ ...s, unlockedTier: 1, selectedTier: 1, discovered: {}, shelfClaimed: [] }));
    }, SAVE_KEY);
    await page.addInitScript((key) => {
      const next = sessionStorage.getItem('next');
      if (next) localStorage.setItem(key, next);
      sessionStorage.removeItem('next');
    }, SAVE_KEY);
    await page.reload();
    await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
    await page.waitForTimeout(700);
    await tap(page, 'shelf-btn', 700);
    await expect(page.locator('.cb-row')).toHaveCount(2);
    await expect(page.locator('.cb-door')).toHaveCount(7);
    await page.locator('.cb-door').last().scrollIntoViewIfNeeded();
    expect(await faults(page, '.sheet-shelf')).toEqual([]);
  });
}

test('a page drops away in under a fifth of a second and the bench counts a tap at once', async ({ page }) => {
  await start(page, 3, 390, 745);
  await tap(page, 'shelf-btn', 700);
  const seen = await page.evaluate(() => new Promise<{ hit: boolean; low: number; gone: number }>((done) => {
    document.querySelector<HTMLElement>('[data-testid="drawer-close"]')!.click();
    const from = performance.now();
    const wrap = document.querySelector<HTMLElement>('.drawer-layer.closing')!;
    const hit = !document.elementFromPoint(195, 350)?.closest('.drawer-layer');
    const sheet = wrap.querySelector('.sheet')!;
    let low = 0;
    const look = (): void => {
      if (!wrap.isConnected) return done({ hit, low, gone: performance.now() - from });
      low = Math.max(low, new DOMMatrix(getComputedStyle(sheet).transform).m42);
      requestAnimationFrame(look);
    };
    look();
  }));
  expect(seen.hit).toBe(true);
  expect(seen.low).toBeGreaterThan(10);
  expect(seen.gone).toBeLessThan(400);
});
