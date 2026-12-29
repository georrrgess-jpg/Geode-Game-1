/**
 * The Journey: Places and Levels on one page. The road has its full length before anything is built and keeps it
 * whatever is collected; it climbs; collecting happens on it. Places: a tap looks, the card's one button acts.
 *
 *   npx playwright test journey
 */
import { expect, test, type Page } from '@playwright/test';
import { PRESTIGE_DIVISOR, TUTORIAL_DONE } from '../../src/game/balance';
import { ERAS, getTier } from '../../src/data/catalog';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import { LOOKS_WON } from './looks';
import type { SaveState } from '../../src/shared/types';

const ROAD = 60 * 104 + 8 * 136 + 230 + 300 + 64;

async function boot(page: Page, over: Partial<SaveState>): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const day = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  const today = `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
  const save = { ...defaultSave(), wardrobe: LOOKS_WON, tutorial: TUTORIAL_DONE, dailyLast: today, ...over, tips: ['vault-intro', ...(over.tips ?? [])] };
  await page.addInitScript(([key, value]) => {
    if (!sessionStorage.getItem('seeded')) localStorage.setItem(key!, value!);
    sessionStorage.setItem('seeded', '1');
  }, [SAVE_KEY, JSON.stringify(save)]);
  await page.addInitScript(() => {
    window.__SKIP_INTRO__ = true;
  });
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await expect(page.getByTestId('crack-btn')).toBeVisible();
  await page.waitForTimeout(600); // the first rock lands
  return errors;
}

const roadHeight = (page: Page): Promise<number> => page.getByTestId('level-road').evaluate((n) => n.scrollHeight);
const top = async (page: Page, id: string): Promise<number> => (await page.getByTestId(id).boundingBox())!.y;

/** Stops standing in the window. One at the very edge counts when its middle is inside. */
const stopsInView = (page: Page): Promise<number> => page.getByTestId('level-road').evaluate((road) => {
  const box = road.getBoundingClientRect();
  return [...road.querySelectorAll('[data-testid^="road-stop-"]')].filter((n) => {
    const r = n.getBoundingClientRect();
    const middle = (r.top + r.bottom) / 2;
    return middle > box.top && middle < box.bottom;
  }).length;
});

// (a stretch with no bridge in the window: a bridge takes the room of most of a stop)
for (const [w, h, least] of [[390, 745, 5], [320, 568, 3]] as const) {
  test(`the road climbs, shows ${least} stops and never changes its height at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const errors = await boot(page, { artisanLevel: 9, tips: ['road-land-3'] });
    await page.getByTestId('artisan').click();
    await expect(page.getByTestId('drawer')).toHaveAttribute('data-drawer', 'road');
    await page.waitForTimeout(700);
    expect(await roadHeight(page)).toBe(ROAD);
    expect(await stopsInView(page)).toBeGreaterThanOrEqual(least);
    expect(await top(page, 'road-stop-10'), 'the next level is higher up').toBeLessThan(await top(page, 'road-stop-9'));

    // one is collected where it stands: the one after it waits, nothing pops up, nothing moves
    const before = await top(page, 'road-stop-8');
    await page.getByTestId('level-claim-9').click();
    await expect(page.getByTestId('level-claim-9')).toHaveCount(0);
    expect(await top(page, 'road-stop-8')).toBeCloseTo(before, 0);
    expect(await roadHeight(page)).toBe(ROAD);
    await expect(page.getByTestId('reveal')).toHaveCount(0);

    // the rest at once: the newest bench and the egg have a page each, then one card
    await page.getByTestId('level-claim-all').click();
    for (const name of [ERAS[2]!.name, "Pip's egg"]) {
      await expect(page.getByTestId('road-prize')).toContainText(name, { timeout: 4_000 });
      await expect(page.getByTestId('reveal')).toHaveCount(0);
      await page.waitForTimeout(500);
      await page.getByTestId('road-prize-ok').click();
    }
    await expect(page.getByTestId('reveal')).toBeVisible({ timeout: 4_000 });
    expect(await roadHeight(page)).toBe(ROAD);
    expect(errors).toEqual([]);
  });
}

test('only the stops near the window exist, and the way back is offered', async ({ page }) => {
  await boot(page, { artisanLevel: 19, claimedLevels: Array.from({ length: 18 }, (_, i) => i + 2), tips: ['road-land-5'] });
  await page.getByTestId('artisan').click();
  await page.waitForTimeout(700);
  const count = (): Promise<number> => page.locator('[data-testid^="road-stop-"]').count();
  expect(await count()).toBeLessThan(26);
  await page.getByTestId('level-road').evaluate((n) => n.scrollTo(0, 0));
  await expect(page.getByTestId('road-stop-60')).toBeVisible();
  await expect(page.getByTestId('road-stop-19')).toHaveCount(0);
  expect(await count()).toBeLessThan(26);
  await page.getByTestId('road-jump').click();
  await expect(page.getByTestId('road-stop-20')).toBeInViewport();
  await page.getByTestId('road-stop-20').click();
  await expect(page.getByTestId('level-road')).toContainText('1 level to go');
});

test('a hammer on the road fills the page once and can be taken in hand there', async ({ page }) => {
  await boot(page, { artisanLevel: 20, claimedLevels: Array.from({ length: 18 }, (_, i) => i + 2), ownedHammers: ['magnet'], equippedHammer: 'magnet', tips: ['road-land-5'] });
  await page.getByTestId('artisan').click();
  await page.waitForTimeout(700);
  await page.getByTestId('level-claim-20').click();
  await expect(page.getByTestId('road-prize')).toBeVisible();
  await expect(page.getByTestId('road-prize-ok')).toHaveText('Equip');
  await page.getByTestId('road-prize-ok').click();
  await expect(page.getByTestId('road-prize')).toHaveCount(0);
  await expect(page.getByTestId('drawer')).toBeVisible();
  await expect(page.getByTestId('reveal')).toHaveCount(0);
});

test('a hammer that was owned already is forged, and tells it on one page', async ({ page }) => {
  await boot(page, { artisanLevel: 20, claimedLevels: Array.from({ length: 18 }, (_, i) => i + 2), ownedHammers: ['guard'], tips: ['road-land-5'] });
  await page.getByTestId('artisan').click();
  await page.waitForTimeout(700);
  await page.getByTestId('level-claim-20').click();
  await expect(page.getByTestId('road-prize')).toContainText('forged to step I.');
  await page.waitForTimeout(600);
  await expect(page.getByTestId('reveal')).toHaveCount(0);
  await page.getByTestId('road-prize-ok').click();
  await page.waitForTimeout(600);
  await expect(page.getByTestId('road-prize')).toHaveCount(0);
  await expect(page.getByTestId('reveal')).toHaveCount(0);
});

test('a finished road offers only the later prizes, and says so when two eggs are collected together', async ({ page }) => {
  const paid = [44, 47, 50, 53, 57, 60];
  await boot(page, { artisanLevel: 60, claimedLevels: Array.from({ length: 59 }, (_, i) => i + 2), roadExtra: { paid, late: [], given: [], past: 0 }, tips: ['road-land-9'] });
  await page.getByTestId('artisan').click();
  await page.waitForTimeout(700);
  // level 55 is in reach of the window: its old chests, gems and title are not promised again
  await expect(page.getByTestId('road-stop-55')).toHaveAttribute('aria-label', 'Level 55: An Epic egg. Collect it.');
  await page.getByTestId('level-claim-all').click();
  await expect(page.getByTestId('reveal')).toContainText('2 eggs are in your nest', { timeout: 6_000 });
});

test('several levels at once: a skin and an egg have a page each with picture and name, the tray holds the rest', async ({ page }) => {
  const due = [42, 43, 44, 45];
  await boot(page, { artisanLevel: 46, claimedLevels: Array.from({ length: 45 }, (_, i) => i + 2).filter((l) => !due.includes(l)), tips: ['road-land-7', 'road-land-8'] });
  await page.getByTestId('artisan').click();
  await page.waitForTimeout(700);
  await page.getByTestId('level-claim-all').click();
  const prize = page.getByTestId('road-prize');
  await expect(prize).toContainText('Pocket Jungle', { timeout: 6_000 });
  await expect(prize.locator('.jl-hero-pic')).toBeVisible();
  await expect(page.getByTestId('reveal')).toHaveCount(0);
  await expect(page.getByTestId('road-prize-ok')).toHaveText('Use it');
  await page.getByTestId('road-prize-ok').click();
  await expect(prize).toContainText('egg', { timeout: 4_000 });
  await expect(page.getByTestId('road-prize-ok')).toHaveText('Continue');
  await page.waitForTimeout(500);
  await page.getByTestId('road-prize-ok').click();
  const tray = page.getByTestId('reveal');
  await expect(tray).toContainText('coins', { timeout: 6_000 });
  await expect(tray).not.toContainText('Jungle');
  await expect(prize).toHaveCount(0);
});

test('Places: a tap looks, the slate says what is short, the summit leads to Prestige', async ({ page }) => {
  const errors = await boot(page, { unlockedTier: 6, selectedTier: 6, coins: 5, lifetimeCoins: 16 * PRESTIGE_DIVISOR });
  await page.getByTestId('nav-map').click();
  await expect(page.getByTestId('place-card')).toContainText(getTier(6).place);
  await page.waitForTimeout(400);
  await page.getByTestId('map-node-5').click();
  await expect(page.getByTestId('place-card')).toContainText(getTier(5).place);
  await expect(page.getByTestId('place-go')).toHaveText('Travel');
  await page.getByTestId('place-chapter').click();
  await expect(page.getByTestId('place-panel-close')).toBeVisible();
  await page.getByTestId('place-panel-close').click();
  await page.getByTestId('map-node-7').click();
  await expect(page.getByTestId('place-go')).toContainText('short');
  await page.getByTestId('place-go').click();
  await expect(page.getByTestId('place-go')).toHaveText('Back to the rock');
  // the two tabs are one page
  await page.getByTestId('journey-levels').click();
  await expect(page.getByTestId('drawer')).toHaveAttribute('data-drawer', 'road');
  await expect(page.getByTestId('level-road')).toBeVisible();
  await page.getByTestId('journey-places').click();
  await page.getByTestId('prestige-btn').click();
  await expect(page.getByTestId('drawer')).toHaveAttribute('data-drawer', 'prestige');
  expect(errors).toEqual([]);
});

const FACTS = ['times more', 'New here', 'Titan'];
const place3 = { coins: getTier(3).unlockCost + 5_000, unlockedTier: 2, selectedTier: 2, totalCracks: 190, tierCracks: [150, 40, 0, 0, 0, 0, 0, 0, 0] };
async function unlock3(page: Page): Promise<void> {
  await page.getByTestId('nav-map').click();
  await page.waitForTimeout(700);
  await page.getByTestId('map-node-3').click();
  await page.getByTestId('place-go').click();
}
/** Notes every page that opens, and every frame in which the rock's rule line can be read over the arrival. */
const spy = (page: Page): Promise<void> => page.evaluate(() => {
  const seen = ((window as unknown as { seen: { reveal: number; rule: number } }).seen = { reveal: 0, rule: 0 });
  const look = (): void => {
    if (document.querySelector('[data-testid="reveal"]')) seen.reveal++;
    const rule = document.querySelector<HTMLElement>('.trait-tag');
    if (document.querySelector('[data-testid="arrival"]') && rule?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && rule.textContent) seen.rule++;
    requestAnimationFrame(look);
  };
  look();
});
const seen = (page: Page): Promise<{ reveal: number; rule: number }> => page.evaluate(() => (window as unknown as { seen: { reveal: number; rule: number } }).seen);

for (const calm of [false, true]) {
  for (const [width, height] of [[390, 745], [320, 568], [844, 390]] as const) {
    test(`a new place is told once, on the way there, at ${width}x${height}${calm ? ' without motion' : ''}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      if (calm) await page.emulateMedia({ reducedMotion: 'reduce' });
      const errors = await boot(page, place3);
      await spy(page);
      await unlock3(page);
      const told = page.getByTestId('arrival').locator('.rf-chip');
      await expect(told).toHaveText(FACTS.map((f) => new RegExp(f)));
      await expect(told.last()).toHaveCSS('opacity', '1');
      await page.waitForTimeout(350);
      // whole, on the screen, and clear of the name and the way on
      const [name, skip, ...tiles] = await page.evaluate(() => ['.tv-name p', '.tv-skip', '.tv-facts .rf-chip:nth-child(1)', '.tv-facts .rf-chip:nth-child(2)', '.tv-facts .rf-chip:nth-child(3)']
        .map((q) => { const { left, right, top, bottom } = document.querySelector(q)!.getBoundingClientRect(); return { left, right, top, bottom }; }));
      for (const t of tiles) {
        expect(t.left).toBeGreaterThanOrEqual(0);
        expect(t.right).toBeLessThanOrEqual(width);
        expect(t.top).toBeGreaterThan(name!.bottom);
        expect(t.bottom).toBeLessThan(skip!.top);
      }
      expect(await page.locator('.tv-facts .rf-chip').evaluateAll((all) => all.every((n) => n.scrollWidth <= n.clientWidth && n.querySelector('i')!.getBoundingClientRect().right <= n.getBoundingClientRect().right))).toBe(true);
      await expect(page.getByTestId('arrival')).toHaveCount(0);
      await page.waitForTimeout(1_200);
      expect(await seen(page)).toEqual({ reveal: 0, rule: 0 });
      expect(errors).toEqual([]);
    });
  }
}

test('the first tap on the way to a place shows what it brings, the next one goes on', async ({ page }) => {
  await boot(page, place3);
  await unlock3(page);
  await page.waitForTimeout(300);
  await page.mouse.click(195, 300);
  await page.mouse.click(195, 300); // the same impatience
  await page.waitForTimeout(600);
  await expect(page.locator('.tv-facts .rf-chip').last()).toHaveCSS('opacity', '1');
  await expect(page.getByTestId('arrival')).not.toHaveClass(/is-over/);
  await page.mouse.click(195, 300);
  await expect(page.getByTestId('arrival')).toHaveCount(0, { timeout: 1_200 });
  await expect(page.getByTestId('reveal')).toHaveCount(0);
});

test('a place whose arrival was cut short by closing the game is shown again, once, and paid once', async ({ page }) => {
  await boot(page, place3);
  await unlock3(page);
  await expect(page.getByTestId('arrival')).toHaveCount(1);
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.getByTestId('arrival').locator('.rf-chip')).toHaveText(FACTS.map((f) => new RegExp(f)));
  await expect(page.getByTestId('arrival')).toHaveCount(0, { timeout: 12_000 });
  const save = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!) as SaveState, SAVE_KEY);
  expect([save.unlockedTier, save.selectedTier]).toEqual([3, 3]);
  expect(save.coins).toBeLessThan(getTier(3).unlockCost);
  await page.reload();
  await expect(page.getByTestId('crack-btn')).toBeVisible();
  await page.waitForTimeout(1_500);
  await expect(page.getByTestId('arrival')).toHaveCount(0);
});

test('an older save in a place it never saw the arrival of starts at the bench', async ({ page }) => {
  await boot(page, { unlockedTier: 4, selectedTier: 4, totalCracks: 900 });
  await page.waitForTimeout(800);
  await expect(page.getByTestId('arrival')).toHaveCount(0);
});

for (const [width, height] of [[390, 745], [320, 568]] as const) {
  test(`the Journey opens on the place whose Titan is awake, with Fight and Travel side by side, at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    // place 1 has woken its Titan; the bench stands at place 2, whose own still sleeps
    await boot(page, { coins: 5, unlockedTier: 2, selectedTier: 2, totalCracks: 610, tierCracks: [600, 10, 0, 0, 0, 0, 0, 0, 0] });
    await page.getByTestId('nav-map').click();
    await expect(page.getByTestId('place-card')).toContainText(getTier(1).place);
    await expect(page.getByTestId('map-node-1')).toContainText('Awake');
    await expect(page.getByTestId('map-node-1')).toBeInViewport({ ratio: 0.9 });
    await expect(page.getByTestId('map-node-2')).not.toContainText('Awake');
    await expect(page.getByTestId('place-go')).toHaveText('Fight');
    await page.waitForTimeout(500);
    const [go, travel] = [(await page.getByTestId('place-go').boundingBox())!, (await page.getByTestId('place-travel').boundingBox())!];
    for (const b of [go, travel]) {
      expect(b.width).toBeGreaterThanOrEqual(44);
      expect(b.height).toBeGreaterThanOrEqual(44);
    }
    expect(Math.abs(go.y - travel.y)).toBeLessThan(2);
    expect(go.x + go.width).toBeLessThanOrEqual(width);
    for (const id of ['place-go', 'place-travel']) expect(await page.getByTestId(id).evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
    // a fight that was looked at no longer calls: the Journey opens where the bench stands
    await page.getByTestId('place-go').click();
    await expect(page.getByTestId('titan-start')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('titan-start')).toBeHidden();
    await page.getByTestId('nav-map').click();
    await expect(page.getByTestId('place-card')).toContainText(getTier(2).place);
    // Travel still goes there
    await page.waitForTimeout(500);
    await page.getByTestId('map-node-1').click();
    await page.getByTestId('place-travel').click();
    await expect.poll(() => page.evaluate((key) => (JSON.parse(localStorage.getItem(key)!) as SaveState).selectedTier, SAVE_KEY)).toBe(1);
  });
}

for (const [width, height] of [[390, 745], [320, 568]] as const) {
  test(`the road behind keeps its prizes, their levels and a small tick at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await boot(page, { artisanLevel: 46, claimedLevels: Array.from({ length: 45 }, (_, i) => i + 2), roadExtra: { paid: [44], late: [], given: [], past: 0 }, tips: ['road-land-7', 'road-land-8', 'road-land-9'] });
    await page.getByTestId('artisan').click();
    await page.waitForTimeout(700);
    const sizes: Record<string, number> = {};
    for (const level of [45, 40, 35, 30, 25, 20, 12, 8]) {
      await page.getByTestId('level-road').evaluate((road, up) => { road.scrollTop = road.scrollHeight - up - road.clientHeight / 2; }, 64 + 52 + (level - 1) * 104 + 136 * Math.floor(level / 8));
      await page.waitForTimeout(120);
      const got = await page.locator('.jl-row.is-collected').evaluateAll((rows) => rows.map((row) => {
        const of = (q: string): DOMRect => row.querySelector(q)!.getBoundingClientRect();
        const num = row.querySelector<HTMLElement>('.jl-num')!;
        return {
          level: Number((row as HTMLElement).dataset.level), kind: row.classList.contains('is-hero') ? 'hero' : row.classList.contains('is-plain') ? 'plain' : 'other',
          prize: of('.jl-prize').width, seen: getComputedStyle(row.querySelector('.jl-prize-box')!).opacity, said: num.textContent, text: parseFloat(getComputedStyle(num).fontSize),
          tick: of('.jl-tick').width, clash: of('.jl-tick').left < of('.jl-num').right - 0.5 && of('.jl-tick').right > of('.jl-num').left + 0.5 && of('.jl-tick').bottom > of('.jl-num').top + 8,
          button: Math.min(of('.jl-stop').width, of('.jl-stop').height),
        };
      }));
      expect(got.length).toBeGreaterThan(3);
      for (const r of got) {
        const at = `level ${r.level}`;
        expect(r.said, at).toBe(String(r.level));
        expect(r.seen, at).toBe('1');
        expect(r.text, at).toBeGreaterThanOrEqual(11);
        expect(r.tick, at).toBeLessThanOrEqual(24.5);
        expect(r.clash, `${at}: the tick lies on the number`).toBe(false);
        expect(r.button, at).toBeGreaterThanOrEqual(44);
        sizes[r.kind] = Math.min(sizes[r.kind] ?? Infinity, r.prize);
      }
    }
    expect(sizes.hero).toBeGreaterThanOrEqual(78);
    expect(sizes.other).toBeGreaterThanOrEqual(38);
    expect(sizes.plain).toBeGreaterThanOrEqual(32);
    expect(sizes.plain).toBeLessThan(sizes.other!);
  });
}

for (const [width, height] of [[390, 745], [320, 568]] as const) {
  test(`the name of a new place comes in whole, and a journey back is short and tells nothing, at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await boot(page, place3);
    await page.evaluate(() => {
      const seen = ((window as unknown as { stamp: { most: number; out: number; frames: number } }).stamp = { most: 0, out: 0, frames: 0 });
      const look = (): void => {
        const h = document.querySelector<HTMLElement>('.tv-name h2');
        if (h && Number(getComputedStyle(h).opacity) > 0) {
          // the letters, without the rim
          const r = h.querySelector('span')!.getBoundingClientRect();
          seen.frames++;
          seen.most = Math.max(seen.most, r.width);
          seen.out = Math.max(seen.out, -r.left, r.right - innerWidth);
        }
        requestAnimationFrame(look);
      };
      look();
    });
    await unlock3(page);
    await expect(page.locator('.tv-facts .rf-chip').last()).toHaveCSS('opacity', '1');
    const name = await page.evaluate(() => (window as unknown as { stamp: { most: number; out: number; frames: number } }).stamp);
    expect(name.frames).toBeGreaterThan(5);
    expect(name.out).toBeLessThanOrEqual(0);
    await expect(page.getByTestId('arrival')).toHaveCount(0, { timeout: 12_000 });
    // Riverbank, where everyone starts, and a place an older save knew before arrivals were kept
    for (const tier of [1, 2]) {
      await page.getByTestId('nav-map').click();
      await page.waitForTimeout(700);
      await page.getByTestId(`map-node-${tier}`).click();
      const away = page.getByTestId('place-travel').or(page.getByTestId('place-go').filter({ hasText: 'Travel' }));
      await away.click();
      await expect(page.locator('.tv.is-swoosh')).toHaveCount(1);
      await expect(page.locator('.tv-name, .tv-facts')).toHaveCount(0);
      await expect(page.getByTestId('arrival')).toHaveCount(0, { timeout: 2_500 });
      expect(await page.evaluate(() => window.__GEODE_DEBUG__!.tier)).toBe(tier);
    }
  });
}

test('what a new place brings is true for this save', async ({ page }) => {
  // five stars at place 3 and two crystals of place 4 found already
  const [a, b] = getTier(4).crystalIds;
  await boot(page, { coins: getTier(4).unlockCost + 5, unlockedTier: 3, selectedTier: 3, totalCracks: 3000, tierCracks: [900, 900, 5000, 0, 0, 0, 0, 0, 0], discovered: { [a!]: 1, [b!]: 2 } });
  await page.getByTestId('nav-map').click();
  await page.waitForTimeout(700);
  await page.getByTestId('map-node-4').click();
  await page.getByTestId('place-go').click();
  const told = page.locator('.tv-facts .rf-chip');
  await expect(told).toHaveCount(3);
  await expect(told.nth(0)).toHaveText(/^(Rocks pay [\d.]+ times more|A rock pays [\d.]+[KMBT]?)$/);
  await expect(told.nth(1)).toHaveText('Four new crystals');
  await expect(told.nth(2)).toHaveText('A Titan sleeps here');
});

test('the master level stands on one line on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await boot(page, { artisanLevel: 100, claimedLevels: Array.from({ length: 58 }, (_, i) => i + 2), tips: ['road-land-9'] });
  await page.getByTestId('artisan').click();
  await page.waitForTimeout(700);
  const word = page.locator('.jl-who b');
  await expect(word).toContainText('Master level');
  const [w, room] = await word.evaluate((n) => { const r = document.createRange(); r.selectNodeContents(n); return [r.getBoundingClientRect(), n.closest('.jl-who')!.getBoundingClientRect()].map((x) => ({ h: x.height, right: x.right })); });
  expect(w!.h).toBeLessThan(28);
  expect(w!.right).toBeLessThanOrEqual(room!.right + 0.5);
});
