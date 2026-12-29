/** Buying Power, Fortune and Buddy: the number, the pile of quick buys, the sheet, and a new hammer. */
import { expect, test, type Page } from '@playwright/test';
import { hammerCost, LUCK_MAX, priceTo } from '../../src/game/balance';
import { goalFor, isBigGoal } from '../../src/data/rewards';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import type { SaveState } from '../../src/shared/types';
import { DEEDS_TOLD } from './looks';

const today = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const KINDS = ['hammer', 'luck', 'chisel'] as const;
const FIELD = { hammer: 'hammerLevel', luck: 'luckLevel', chisel: 'chiselLevel' } as const;

async function bench(page: Page, over: Partial<SaveState> = {}, block = false): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !block) problems.push(m.text()); });
  if (block) await page.route('**/art/**', (r) => r.abort());
  const save = { ...defaultSave(), coins: 9e9, gems: 100, lifetimeCoins: 9e9, totalCracks: 400, rockCount: 400, tutorial: 999, artisanLevel: 19,
    claimedLevels: Array.from({ length: 18 }, (_, i) => i + 2), hammerLevel: 31, luckLevel: 11, chiselLevel: 6, unlockedTier: 3, selectedTier: 3,
    tierCracks: [150, 150, 100], dailyLast: today(), dailyCount: 3, tips: ['vault-intro'], ...over };
  await page.addInitScript(([key, value]) => {
    window.__SKIP_INTRO__ = true;
    if (!localStorage.getItem(key!)) localStorage.setItem(key!, value!);
  }, [SAVE_KEY, JSON.stringify(save)]);
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await page.waitForTimeout(700);
  return problems;
}
const read = (page: Page): Promise<SaveState> => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), SAVE_KEY);
const press = (page: Page, id: string): Promise<void> => page.evaluate((k) => document.querySelector<HTMLElement>(`[data-testid="${k}"]`)!.click(), id);

test('a buy turns the number over in its card and leaves the bench free', async ({ page }) => {
  const problems = await bench(page);
  for (const kind of KINDS) {
    const card = page.locator(`.up-${kind}`);
    const then = await card.locator('.up-vals b').first().textContent();
    const level = (await read(page))[FIELD[kind]];
    await press(page, `upgrade-${kind}`);
    await expect(card).toHaveClass(/is-rolling/);
    expect(await card.locator('.up-roll b').allTextContents().then((t) => t.join(''))).toBe(then);
    await expect(card.locator('.up-gain')).toHaveText(/^\+/);
    await expect(card.locator('.up-name')).toHaveAttribute('data-level', `Level ${level + 1}`);
    expect(await page.evaluate(() => window.__GEODE_DEBUG__!.phase), 'the rock can still be hit').toBe('IDLE');
    await expect(card).not.toHaveClass(/is-rolling/, { timeout: 2000 });
    await expect.poll(async () => (await read(page))[FIELD[kind]]).toBe(level + 1);
  }
  expect(problems).toEqual([]);
});

test('ten quick buys do not pile up, and the number is right at every frame', async ({ page }) => {
  const problems = await bench(page, { luckLevel: 11 });
  const seen = await page.evaluate(async () => {
    const buy = document.querySelector<HTMLElement>('[data-testid="upgrade-luck"]')!;
    const card = document.querySelector<HTMLElement>('.up-luck')!;
    const level = (): number => Number(/\d+/.exec(card.querySelector('.up-lv')!.textContent!)![0]);
    const number = (): number => parseInt([...card.querySelectorAll('.up-roll b')].map((b) => b.textContent).join(''), 10);
    const wrong: string[] = [];
    const flying: number[] = [];
    let live = true;
    const start = level();
    buy.click();
    const base = number() - 1;
    const watch = (): void => {
      if (number() !== base + (level() - start)) wrong.push(`level ${level()} shows ${number()}`);
      flying.push(document.querySelectorAll('.up-coin, .up-spark, .up-gem').length);
      if (live) requestAnimationFrame(watch);
    };
    await new Promise((done) => setTimeout(done, 60));
    watch();
    for (let i = 1; i < 10; i++) {
      buy.click();
      await new Promise((done) => setTimeout(done, 70));
    }
    const gain = card.querySelector('.up-gain')!.textContent;
    await new Promise((done) => setTimeout(done, 1500));
    live = false;
    return { wrong, most: Math.max(...flying), end: flying[flying.length - 1]!, by: level() - start, gain, rolling: card.classList.contains('is-rolling') };
  });
  expect(seen.wrong).toEqual([]);
  expect(seen.by).toBe(10);
  expect(seen.gain, 'the gains add up').toBe('+10% rare');
  expect(seen.most, 'the same few nodes fly again and again').toBeLessThanOrEqual(25);
  expect(seen.rolling).toBe(false);
  expect(problems).toEqual([]);
});

test('holding a card buys on, and stops at the prize of the fifth segment', async ({ page }) => {
  await bench(page, { luckLevel: 10 });
  const box = (await page.getByTestId('upgrade-luck').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(1700);
  await page.mouse.up();
  await page.waitForTimeout(300);
  const { luckLevel, gems } = await read(page);
  expect(luckLevel).toBe(15);
  expect(gems).toBeGreaterThanOrEqual(105);
});

/** Presses, and tells where every gem in sight flew: how many were seen, and which left the screen or lay on `clear`. */
const gemFlight = (page: Page, id: string, clear = ''): Promise<{ seen: number; bad: string[] }> => page.evaluate(([k, spare]) => new Promise((done) => {
  const bad: string[] = [];
  let seen = 0;
  const start = performance.now();
  document.querySelector<HTMLElement>(`[data-testid="${k}"]`)!.click();
  const parked = new Map<Element, { x: number; y: number }>();
  const look = (): void => {
    for (const g of document.querySelectorAll('.up-gem')) {
      if (Number(getComputedStyle(g).opacity) < 0.05) continue;
      seen++;
      const r = g.getBoundingClientRect();
      const at = `${Math.round(r.x)},${Math.round(r.y)}`;
      if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) bad.push(`outside at ${at}`);
      // passing over words is fine, resting on them is not
      const was = parked.get(g);
      parked.set(g, { x: r.x, y: r.y });
      if (!spare || !was || Math.hypot(r.x - was.x, r.y - was.y) > 1) continue;
      for (const n of document.querySelectorAll(spare)) {
        const b = n.getBoundingClientRect();
        if (r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top) bad.push(`rests on ${n.className} at ${at}`);
      }
    }
    if (performance.now() - start < 1500) requestAnimationFrame(look);
    else done({ seen, bad });
  };
  requestAnimationFrame(look);
}), [id, clear] as const);

for (const [w, h] of [[320, 568], [390, 745], [844, 390]] as const) {
  test(`the gems of a full row stay on the screen at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const problems = await bench(page, { hammerLevel: 34, luckLevel: 19, chiselLevel: 19 });
    for (const kind of KINDS) {
      const flight = await gemFlight(page, `upgrade-${kind}`);
      expect(flight.seen, `gems seen for ${kind}`).toBeGreaterThan(5);
      expect(flight.bad, kind).toEqual([]);
    }
    expect(problems).toEqual([]);
  });

  test(`in the sheet the gems rest on no number and reach a purse at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await bench(page, { hammerLevel: 34, luckLevel: 19, chiselLevel: 14 });
    for (const kind of KINDS) {
      await press(page, `upgrade-info-${kind}`);
      await page.waitForTimeout(500);
      const flight = await gemFlight(page, 'detail-buy', '.uw-line, .uw-next, .uw-odds');
      expect(flight.seen, `gems seen for ${kind}`).toBeGreaterThan(5);
      expect(flight.bad, kind).toEqual([]);
      await expect(page.locator('.uw-gems')).toHaveClass(/is-on/);
      await expect(page.locator('.uw-gems')).toBeHidden({ timeout: 3000 });
      await press(page, 'drawer-close');
      await page.waitForTimeout(300);
    }
  });

  test(`the gain can be read on the card at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await bench(page);
    for (const kind of KINDS) {
      await press(page, `upgrade-${kind}`);
      const gain = await page.evaluate((k) => {
        const node = document.querySelector(`.up-${k} .up-gain`)!;
        const range = document.createRange();
        range.selectNodeContents(node);
        const [a, card] = [range.getBoundingClientRect(), node.closest('.upcard')!.getBoundingClientRect()];
        const style = getComputedStyle(node);
        return { seen: style.visibility === 'visible' && a.height > 10, size: parseFloat(style.fontSize), inside: a.left >= card.left && a.right <= card.right && a.top >= card.top };
      }, kind);
      expect(gain, kind).toMatchObject({ seen: true, inside: true });
      expect(gain.size).toBeGreaterThanOrEqual(11);
    }
  });
}

test('the Buddy sheet promises only what the level gives', async ({ page }) => {
  await bench(page, { chiselLevel: 7 });
  const lead = (await read(page)).buddies.lead;
  await press(page, 'upgrade-info-chisel');
  await expect(page.locator('.uw-next')).toContainText('Level 10: one more chip');
  await press(page, 'detail-more');
  await expect(page.locator('.uw-back')).not.toContainText(/look|helper/i);
  await press(page, 'detail-more');
  for (let i = 0; i < 3; i++) await press(page, 'detail-buy');
  await expect(page.getByTestId('detail-level')).toHaveText('Level 10');
  expect((await read(page)).buddies.lead).toBe(lead);
});

for (const [w, h] of [[320, 568], [390, 745], [844, 390]] as const) {
  test(`the sheets are one glance at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const problems = await bench(page);
    for (const kind of KINDS) {
      await press(page, `upgrade-info-${kind}`);
      await page.waitForTimeout(500);
      const sheet = await page.evaluate(() => {
        const node = document.querySelector('.sheet-upgrade')!;
        const body = node.querySelector('.uw-body')!;
        const texts = [...node.querySelectorAll('*')].filter((n) => {
          const r = n.getBoundingClientRect();
          if (!r.width || !r.height || getComputedStyle(n).visibility === 'hidden' || n.closest('.is-behind')) return false;
          if (n.classList.contains('roll')) return !!n.textContent;
          return !n.closest('.roll') && [...n.childNodes].some((c) => c.nodeType === 3 && c.textContent!.trim());
        });
        return { texts: texts.length, grows: body.scrollHeight - body.clientHeight, tall: node.getBoundingClientRect().height };
      });
      expect(sheet.texts, `pieces of text for ${kind}`).toBeLessThanOrEqual(14);
      expect(sheet.grows).toBeLessThanOrEqual(1);
      const level = (await read(page))[FIELD[kind]];
      await press(page, 'detail-buy');
      await expect(page.getByTestId('detail-level')).toHaveText(`Level ${level + 1}`);
      await press(page, 'detail-more');
      await expect(page.locator('.uw-back')).toBeVisible();
      await page.waitForTimeout(900);
      expect(await page.evaluate(() => document.querySelector('.sheet-upgrade')!.getBoundingClientRect().height), 'details do not change the sheet').toBe(sheet.tall);
      await press(page, 'detail-more');
      await expect(page.locator('.uw-back')).toBeHidden();
      await press(page, 'drawer-close');
      await page.waitForTimeout(300);
    }
    expect(problems).toEqual([]);
  });
}

test('from Power 60 one press can buy up to the next surge', async ({ page }) => {
  await bench(page, { hammerLevel: 63, artisanLevel: 40, claimedLevels: Array.from({ length: 39 }, (_, i) => i + 2), coins: 9e12 });
  await press(page, 'upgrade-info-hammer');
  await page.waitForTimeout(400);
  const { coins } = await read(page);
  await press(page, 'bulk-surge');
  await expect(page.getByTestId('detail-buy')).toContainText('To level 70');
  await press(page, 'detail-buy');
  await expect(page.getByTestId('detail-level')).toHaveText('Level 70', { timeout: 4000 });
  await page.waitForTimeout(400);
  const after = await read(page);
  expect(after.hammerLevel).toBe(70);
  expect(coins - after.coins).toBe(priceTo(70, 63));
});

test('at a limit the sheet says so and offers no button', async ({ page }) => {
  // Fortune above its limit (an old save), with its stars not open yet
  await bench(page, { luckLevel: 33 });
  await press(page, 'upgrade-info-luck');
  await expect(page.getByTestId('detail-level')).toHaveText('Level 33, highest');
  await expect(page.locator('.uw-state')).toHaveText('Highest level');
  await expect(page.getByTestId('detail-buy')).toBeHidden();
});

test('a Buddy at his highest level leads to all buddies instead of a sheet with nothing to buy', async ({ page }) => {
  await bench(page, { chiselLevel: 22 });
  await press(page, 'upgrade-info-chisel');
  await expect(page.locator('.sheet-buddies')).toBeVisible();
});

for (const how of ['taps', 'skip', 'alone', 'calm'] as const) {
  test(`a new hammer is forged: ${how}`, async ({ page }) => {
    if (how === 'calm') await page.emulateMedia({ reducedMotion: 'reduce' });
    const problems = await bench(page, { hammerLevel: 9 });
    await press(page, 'upgrade-hammer');
    await expect(page.getByTestId('reveal')).toBeVisible();
    const start = Date.now();
    if (how === 'taps') {
      // impatient, also after the last blow: the new hammer is seen all the same
      for (let i = 0; i < 6; i++) {
        await page.waitForTimeout(i < 3 ? 200 : 300);
        await page.mouse.click(195, 300);
      }
    }
    if (how === 'skip') await press(page, 'reveal-skip');
    const take = page.getByTestId('reveal-continue');
    // the show runs by frames: a busy machine draws it more slowly
    await expect(take).toBeVisible({ timeout: 15_000 });
    if (how === 'skip' || how === 'calm') expect(Date.now() - start, 'at once').toBeLessThan(1500);
    await expect(take).toHaveText('Take it');
    await expect(page.getByTestId('reveal')).toContainText('Iron Pick');
    await page.waitForTimeout(600);
    await take.click();
    await expect(page.getByTestId('reveal')).toBeHidden();
    expect((await read(page)).hammerLevel).toBe(10);
    expect(problems).toEqual([]);
  });
}

test('without its pictures and without motion every upgrade can still be bought', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const problems = await bench(page, { hammerLevel: 3, muted: true }, true);
  const { coins } = await read(page);
  await press(page, 'upgrade-hammer');
  await page.waitForTimeout(700);
  expect((await read(page)).coins).toBeGreaterThanOrEqual(coins - hammerCost(3));
  for (const kind of KINDS) {
    await press(page, `upgrade-info-${kind}`);
    await page.waitForTimeout(400);
    const level = (await read(page))[FIELD[kind]];
    await press(page, 'detail-buy');
    await expect(page.getByTestId('detail-level')).toHaveText(`Level ${level + 1}`);
    await press(page, 'drawer-close');
    await page.waitForTimeout(250);
  }
  expect(problems).toEqual([]);
});

test('Fortune at its top sells its stars on the card, one at a time, and rests when all ten are there', async ({ page }) => {
  const top = { luckLevel: LUCK_MAX, unlockedTier: 6, selectedTier: 6, hammerLevel: 60, artisanLevel: 40, tierCracks: [150, 150, 150, 150, 150, 40] };
  await bench(page, { ...top, coins: 9e15 });
  const card = page.locator('.up-luck');
  const price = card.locator('.up-price');
  const stars = (): Promise<number> => page.evaluate((key) => (JSON.parse(localStorage.getItem(key)!) as SaveState).fortuneStar, SAVE_KEY);
  await expect(card).toHaveClass(/can-buy/);
  await expect(card).not.toHaveClass(/is-max/);
  await expect(card.locator('.up-effect')).toHaveText('0 of 10 stars');
  const first = await price.textContent();
  expect(first).toMatch(/\d/);
  await press(page, 'upgrade-luck');
  await expect(card.locator('.up-gain')).toHaveText('+2% Mythic');
  await expect(card.locator('.up-effect')).toHaveText('1 of 10 stars');
  expect(await stars()).toBe(1);
  for (let i = 1; i < 10; i++) await press(page, 'upgrade-luck');
  await expect(card).toHaveClass(/is-max/);
  await expect(price).toContainText('10 of 10');
  expect(await stars()).toBe(10);
});

test('a Fortune star that costs too much still shows its price', async ({ page }) => {
  await bench(page, { luckLevel: LUCK_MAX, unlockedTier: 6, selectedTier: 6, coins: 5, gems: 0 });
  const card = page.locator('.up-luck');
  await expect(card).not.toHaveClass(/can-buy|is-max/);
  await expect(card.locator('.up-price')).toHaveText(/\d/);
});

for (const [width, height] of [[390, 745], [320, 568], [844, 390]] as const) {
  test(`while the blade runs a tap anywhere on the board buys and opens nothing at ${width}x${height}`, async ({ page }) => {
    const problems = await bench(page, { freeCut: false, chestsReady: 0 });
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(400);
    const places = await page.evaluate(() => {
      const out: Array<[number, number]> = [];
      const crack = document.querySelector('[data-testid="crack-btn"]')!.getBoundingClientRect();
      for (const row of document.querySelectorAll('.dock > :is(.cards, .navbar)')) {
        const r = row.getBoundingClientRect();
        for (let y = r.top - 6; y < r.bottom; y += 17) for (let x = r.left + 3; x < r.right; x += 23) {
          const onCrack = x > crack.left - 8 && x < crack.right + 8 && y > crack.top - 8 && y < crack.bottom + 8;
          if (!onCrack && y > 0 && y < innerHeight) out.push([x, y]);
        }
      }
      // the top bar as well, all but the settings, which stay as a way out
      for (const node of document.querySelectorAll('.topbar > :not([data-testid="settings-btn"])')) {
        const r = node.getBoundingClientRect();
        if (r.width) for (let x = r.left + 8; x < r.right; x += 40) out.push([x, r.top + r.height / 2]);
      }
      return out;
    });
    expect(places.length).toBeGreaterThan(80);
    // several wheels, because one runs for seconds only
    let at = 0;
    for (let round = 0; round < 12 && at < places.length; round++) {
      await expect.poll(() => page.evaluate(() => window.__GEODE_DEBUG__!.phase), { timeout: 9000 }).toBe('IDLE');
      await page.evaluate(() => window.__GEODE_DEBUG__!.forceRecut());
      await page.waitForTimeout(700);
      await page.getByTestId('crack-btn').dispatchEvent('pointerdown', { button: 0, clientX: 1, clientY: 1 });
      await page.getByTestId('crack-btn').dispatchEvent('pointerup');
      await expect(page.getByTestId('recut-go')).toBeVisible({ timeout: 9000 });
      await press(page, 'recut-go');
      await expect(page.locator('.dock')).toHaveAttribute('data-cutting', '');
      const before = await page.evaluate(() => window.__GEODE_DEBUG__!.coins);
      const till = Date.now() + 4500;
      while (at < places.length && Date.now() < till) await page.mouse.click(...places[at++]!);
      expect(await page.evaluate(() => window.__GEODE_DEBUG__!.phase), 'the blade still runs').toBe('RECUT');
      expect(await page.evaluate(() => window.__GEODE_DEBUG__!.coins), 'nothing was bought').toBe(before);
      expect(await page.locator('.sheet').filter({ visible: true }).count(), 'nothing was opened').toBe(0);
      await page.getByTestId('crack-btn').dispatchEvent('pointerdown', { button: 0, clientX: 1, clientY: 1 });
      await page.getByTestId('crack-btn').dispatchEvent('pointerup');
      await page.waitForTimeout(1300);
      const bank = page.getByTestId('recut-sell');
      if (await bank.isVisible()) await press(page, 'recut-sell');
    }
    expect(at, 'every place was tapped').toBe(places.length);
    // and afterwards the board is open again
    await expect.poll(() => page.evaluate(() => window.__GEODE_DEBUG__!.phase), { timeout: 9000 }).toBe('IDLE');
    const level = (await read(page)).luckLevel;
    await page.getByTestId('upgrade-luck').click();
    await expect.poll(async () => (await read(page)).luckLevel).toBe(level + 1);
    expect(problems).toEqual([]);
  });
}

test('the find lies on the wheel however soon the cut is chosen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 745 });
  const problems = await bench(page, { freeCut: false, chestsReady: 0, unlockedTier: 4, selectedTier: 4, tierCracks: [150, 150, 100, 60] });
  // the cut is asked for in the very moment there is one, before the stage has drawn the offer
  await page.evaluate(() => {
    window.__GEODE_DEBUG__!.forceRecut();
    const timer = setInterval(() => {
      if (window.__GEODE_DEBUG__!.phase === 'RECUT') clearInterval(timer);
      else document.querySelector<HTMLElement>('[data-testid="recut-go"]')?.click();
    }, 0);
  });
  await page.waitForTimeout(700);
  await page.getByTestId('crack-btn').dispatchEvent('pointerdown', { button: 0, clientX: 1, clientY: 1 });
  await page.getByTestId('crack-btn').dispatchEvent('pointerup');
  await expect.poll(() => page.evaluate(() => window.__GEODE_DEBUG__!.phase), { timeout: 9000 }).toBe('RECUT');
  await page.waitForTimeout(450);
  // the disc is blue; the finds of this place are violet
  const violet = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="stage-canvas"]')!;
    const k = canvas.width / canvas.clientWidth;
    const { left, top } = canvas.getBoundingClientRect();
    const { data } = canvas.getContext('2d')!.getImageData((150 - left) * k, (205 - top) * k, 90 * k, 80 * k);
    let n = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i]! > 110 && data[i]! > data[i + 1]! * 1.35) n++;
    return n / (data.length / 4);
  });
  expect(violet).toBeGreaterThan(0.12);
  expect(problems).toEqual([]);
});

test('a goal that a purchase finished waits until the purchase has had its answer', async ({ page }) => {
  const index = Array.from({ length: 60 }, (_, i) => i).find((i) => i > 10 && !isBigGoal(i) && goalFor(i, 3).type === 'upgrade')!;
  const other = Array.from({ length: 60 }, (_, i) => i).filter((i) => i > 10 && goalFor(i, 3).type === 'crack');
  const { target } = goalFor(index, 3);
  const problems = await bench(page, {
    chestsReady: 0, nextGoalIndex: 60,
    goals: [{ index, tier: 3, progress: target - 1, target }, { index: other[0]!, tier: 3, progress: 0 }, { index: other[1]!, tier: 3, progress: 0 }] as SaveState['goals'],
  });
  const told = await page.evaluate(async () => {
    const from = performance.now();
    document.querySelector<HTMLElement>('[data-testid="upgrade-luck"]')!.click();
    while (!document.querySelector('.objective.is-paid') && performance.now() - from < 6000) await new Promise(requestAnimationFrame);
    return performance.now() - from;
  });
  expect(told, 'the bar speaks after the card').toBeGreaterThan(800);
  expect(told, 'and it does speak').toBeLessThan(4000);
  expect(problems).toEqual([]);
});

test('the gems of a fifth segment are counted when they land, and the strip tells the sum of the purse', async ({ page }) => {
  const problems = await bench(page, { chestsReady: 0, luckLevel: 14, coins: 3e6, unlockedTier: 4, selectedTier: 4 });
  const seen = await page.evaluate(async () => {
    const gems = (): string => document.querySelector('[data-testid="gems"]')!.textContent!;
    const from = performance.now();
    const start = gems();
    let moved = 0;
    const apart: string[] = [];
    document.querySelector<HTMLElement>('[data-testid="upgrade-luck"]')!.click();
    while (performance.now() - from < 2500) {
      await new Promise(requestAnimationFrame);
      if (!moved && gems() !== start) moved = performance.now() - from;
      const purse = document.querySelector('[data-testid="coins"]')!.textContent!;
      const strip = document.querySelector('.next-strip .ns-track b span:last-child')!.textContent!.split(' / ')[0]!;
      if (strip && strip !== purse) apart.push(`${purse} and ${strip}`);
    }
    return { start, end: gems(), moved, apart };
  });
  expect(seen.end).not.toBe(seen.start);
  expect(seen.moved, 'not before the first gem is home').toBeGreaterThan(900);
  expect(seen.apart.length, seen.apart.slice(0, 5).join(', ')).toBeLessThan(3);
  expect(problems).toEqual([]);
});

test('a new hammer bought on the bench is shown at once', async ({ page }) => {
  const problems = await bench(page, { chestsReady: 0, hammerLevel: 39 });
  const after = await page.evaluate(async () => {
    const from = performance.now();
    document.querySelector<HTMLElement>('[data-testid="upgrade-hammer"]')!.click();
    while (!document.querySelector('[data-testid="reveal"]') && performance.now() - from < 6000) await new Promise(requestAnimationFrame);
    return performance.now() - from;
  });
  expect(after).toBeGreaterThan(350);
  expect(after).toBeLessThan(1100);
  expect(problems).toEqual([]);
});

test('a second tap in the first moment of a re-cut costs nothing, wherever it falls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 745 });
  const problems = await bench(page, { freeCut: false, chestsReady: 0 });
  await page.evaluate(() => window.__GEODE_DEBUG__!.forceRecut());
  await page.waitForTimeout(700);
  await page.getByTestId('crack-btn').dispatchEvent('pointerdown', { button: 0, clientX: 1, clientY: 1 });
  await page.getByTestId('crack-btn').dispatchEvent('pointerup');
  await expect(page.getByTestId('recut-go')).toBeVisible({ timeout: 9000 });
  const seen = await page.evaluate(async () => {
    const dock = document.querySelector('.dock')!;
    const [crack, stage] = ['crack-btn', 'stage-canvas'].map((id) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!);
    document.querySelector<HTMLElement>('[data-testid="recut-go"]')!.click();
    const from = performance.now();
    let taps = 0;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    // three ways to tap, over and over, as long as the button is grey
    while (dock.hasAttribute('data-cut-early') && performance.now() - from < 4000) {
      crack!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 195, clientY: 640 }));
      crack!.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      stage!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 195, clientY: 280 }));
      document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
      taps++;
      if (dock.hasAttribute('data-cut-done')) return { early: performance.now() - from, taps, done: true };
      await new Promise(requestAnimationFrame);
    }
    return { early: performance.now() - from, taps, done: dock.hasAttribute('data-cut-done') };
  });
  expect(seen.done, 'the cut is still open').toBe(false);
  expect(seen.early).toBeGreaterThan(450);
  expect(seen.taps).toBeGreaterThan(5);
  // from now on a tap cuts
  await page.getByTestId('crack-btn').dispatchEvent('pointerdown', { button: 0, clientX: 1, clientY: 1 });
  await expect(page.locator('.dock')).toHaveAttribute('data-cut-done', '');
  expect(problems).toEqual([]);
});

const early = { coins: 40_000, lifetimeCoins: 60_000, artisanLevel: 5, hammerLevel: 16, luckLevel: 4, chiselLevel: 2 };

test('before the second place a dear upgrade can be bought at a tap, but its card does not invite', async ({ page }) => {
  await bench(page, { ...early, unlockedTier: 1, selectedTier: 1, tierCracks: [130] });
  const [power, fortune] = [page.locator('.up-hammer'), page.locator('.up-luck')];
  await expect(fortune).toHaveClass(/can-buy/);
  await expect(power).toHaveClass(/is-dear/);
  await expect(power).not.toHaveClass(/can-buy|is-best|is-max/);
  await expect(power.locator('.up-price')).toHaveText(/\d/);
  const level = await power.locator('.up-lv').textContent();
  await press(page, 'upgrade-hammer');
  await expect(power.locator('.up-lv')).not.toHaveText(level!);
});

test('from the second place on every upgrade that can be paid invites', async ({ page }) => {
  await bench(page, { ...early, unlockedTier: 2, selectedTier: 2, tierCracks: [130, 5] });
  await expect(page.locator('.up-hammer')).toHaveClass(/can-buy/);
  await expect(page.locator('.up-hammer')).not.toHaveClass(/is-dear/);
});

for (const [width, height] of [[320, 568], [667, 375], [390, 745]] as const) {
  test(`a Power that pays only levels later names that level on its card at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const problems = await bench(page, { hammerLevel: 222, artisanLevel: 60, claimedLevels: Array.from({ length: 59 }, (_, i) => i + 2),
      unlockedTier: 9, selectedTier: 9, wardrobe: DEEDS_TOLD(), tierCracks: [0, 0, 0, 0, 0, 0, 0, 0, 0], coins: 9e14, lifetimeCoins: 9e14 });
    const card = page.locator('.up-hammer');
    const told = (): Promise<{ text: string; cut: boolean; high: number }> => card.locator('.up-plate').evaluate((plate) => {
      const vals = plate.querySelector<HTMLElement>('.up-vals')!;
      const box = plate.getBoundingClientRect();
      const parts = [...vals.children].map((c) => c.getBoundingClientRect()).filter((b) => b.width > 0);
      return { text: (plate as HTMLElement).innerText.replace(/\s+/g, ' '), high: vals.getBoundingClientRect().height,
        cut: parts.some((b) => b.left < box.left || b.right > box.right || b.top < box.top - 1 || b.bottom > box.bottom + 1) };
    });
    for (const level of [222, 223]) {
      await expect(card.locator('.up-lv')).toHaveText(`Lv ${level}`);
      await expect(card).not.toHaveClass(/is-rolling/, { timeout: 3000 });
      const seen = await told();
      const small = height <= 600;
      if (level === 222) expect(seen.text).toMatch(small ? /^Lv 224: ?\d+M$/ : /At level 224/i);
      else expect(seen.text, 'one level before, nothing needs to be named').not.toMatch(/224/);
      expect(seen.cut, seen.text).toBe(false);
      if (width === 320) expect(seen.high, 'one line').toBeLessThan(24);
      if (level > 222) continue;
      await press(page, 'upgrade-hammer');
      await expect(card).toHaveClass(/is-rolling/);
      const gain = await card.locator('.up-gain').evaluate((n) => {
        const words = document.createRange();
        words.selectNodeContents(n);
        const [w, c] = [words.getBoundingClientRect(), n.closest('.upcard')!.getBoundingClientRect()];
        return { text: n.textContent, cut: w.left < c.left || w.right > c.right };
      });
      expect(gain, 'what the tap has bought').toEqual({ text: 'More at Lv 224', cut: false });
    }
    expect(problems).toEqual([]);
  });
}
