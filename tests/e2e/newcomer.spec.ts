/**
 * The first ten minutes of a new game on a fake clock (docs/v8/orders/onboarding.md): what arrives, when, and what the
 * goal bar says meanwhile. The canvas draws nothing, so ten minutes pass in about half a one.
 */
import { expect, test, type Page } from '@playwright/test';
import { TUTORIAL_DONE } from '../../src/game/balance';
import { LADDER, NEW_GAME } from '../../src/game/firstGoals';
import { defaultSave, SAVE_KEY } from '../../src/save/storage';
import type { SaveState } from '../../src/shared/types';

const STEP = 0.2;
const START = new Date('2026-03-02T10:00:00');

async function boot(page: Page, save?: Partial<SaveState>, eggs = 0): Promise<void> {
  await page.clock.install({ time: START });
  await page.addInitScript(([key, json]) => {
    window.__SKIP_INTRO__ = true;
    const later = window.setTimeout;
    window.requestAnimationFrame = (f) => later(() => f(performance.now()), 50);
    window.cancelAnimationFrame = (i) => window.clearTimeout(i);
    for (const k of ['drawImage', 'fill', 'stroke', 'fillRect', 'fillText', 'strokeText', 'clearRect'] as const) {
      (CanvasRenderingContext2D.prototype as unknown as Record<string, () => void>)[k] = () => undefined;
    }
    if (json) localStorage.setItem(key!, json);
  }, [SAVE_KEY, save ? JSON.stringify({ ...defaultSave(), ...save }) : '']);
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  // as a real old save does, before the first second is over
  await page.evaluate((n) => {
    for (let i = 0; i < n; i++) window.__GEODE_DEBUG__!.layEgg('workshop');
  }, eggs);
  await page.clock.runFor(eggs ? 200 : 1500);
}

interface Look {
  t: number;
  arrived: string[];
  bar: string;
  /** What the bar speaks of: a goal, or something else. */
  kind: string;
  text: string;
  tip: boolean;
  gift: boolean;
  rockOpen: boolean;
}

/** One look at the game, and one deed of a player who knows nothing: strikes near the green, buys what shines, closes what opens. */
const turn = (page: Page, t: number): Promise<Look> => page.evaluate((now) => {
  const g = window.__GEODE_DEBUG__!;
  const w = window as unknown as { n: number; open: number; still: number };
  w.n = (w.n ?? 0) + 1;
  const all = (css: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(css)].filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && !(e as HTMLButtonElement).disabled;
  });
  const id = (name: string): HTMLElement | undefined => all(`[data-testid="${name}"]`)[0];
  const press = (e: HTMLElement): void => {
    const o = { bubbles: true, cancelable: true, button: 0, isPrimary: true, pointerId: 1 };
    e.dispatchEvent(new PointerEvent('pointerdown', o));
    e.dispatchEvent(new PointerEvent('pointerup', o));
    e.click();
  };
  const chip = all('.tut-card.is-chip')[0];
  const leaving = chip && chip.style.pointerEvents === 'none';
  const pill = id('goal-pill');
  const look = {
    t: now,
    arrived: [...document.getElementById('shell')!.classList].filter((c) => c.startsWith('show-')),
    bar: pill?.querySelector('small')?.textContent ?? '',
    kind: pill?.closest<HTMLElement>('.objective')?.dataset.kind ?? '',
    text: pill?.querySelector('.obj-text')?.textContent ?? '',
    tip: !!chip && !leaving,
    gift: !!id('daily-modal') || !!all('[data-testid="goals-gift"]')[0],
    rockOpen: g.phase === 'SPLITTING' || g.phase === 'SWINGING',
  };
  const screen = all('[data-testid="reveal"],[data-testid="chest-modal"],[data-testid="daily-modal"],[data-testid="vault-intro"],[data-testid="drawer"],[data-testid="vault-screen"]').at(-1);
  if (screen) {
    w.open = (w.open ?? 0) + 1;
    if (w.open < 7) return look;
    w.open = 0;
    const buttons = [...screen.querySelectorAll<HTMLElement>('button')].filter((b) => b.getBoundingClientRect().width > 0);
    const does = (words: RegExp): HTMLElement | undefined => buttons.find((b) => words.test(`${b.textContent} ${b.getAttribute('aria-label')} ${b.dataset.testid}`));
    // on the road the prizes come first
    press(does(/claim all/i) ?? does(/continue|\bcollect\b|later/i) ?? does(/close/i) ?? screen);
    return look;
  }
  w.open = 0;
  if (w.n % 15 === 7) {
    const can = all('.upcard [data-testid^="upgrade-"]').find((e) => /^upgrade-(hammer|luck)$/.test(e.dataset.testid!) && g.coins >= 60);
    const before = g.coins;
    const cards = ['upgrade-hammer', 'upgrade-luck'].map(id).filter((e): e is HTMLElement => !!e);
    const card = cards[Math.floor(w.n / 15) % Math.max(1, cards.length)] ?? can;
    if (card && before >= 60) press(card);
  }
  if (w.n % 25 === 20) {
    const act = id('goal-bar-claim');
    if (act) press(act);
  }
  const chest = w.n % 100 === 75 ? id('chest-btn') : undefined;
  if (chest) press(chest);
  if (g.phase === 'IDLE') {
    w.still = (w.still ?? 0) + 1;
    const crack = id('crack-btn');
    if (crack && w.still > 3 && (Math.abs(g.needle - g.aim) < 0.2 || w.still > 15)) {
      w.still = 0;
      press(crack);
    }
  } else if (w.n % 8 === 0) {
    const sell = id('recut-sell');
    if (sell) press(sell);
  }
  return look;
}, t);

test('ten minutes of a new game: one wish at a time', async ({ page }) => {
  test.setTimeout(170_000);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await boot(page);
  const arrivals: Array<{ id: string; at: number }> = [];
  let place2 = Infinity;
  let other = { text: '', seconds: 0 };
  let done = { text: '', seconds: 0 };
  let row = 0;
  for (let t = 0; t < 600; t = Math.round((t + STEP) * 10) / 10) {
    await page.clock.runFor(STEP * 1000);
    const now = await turn(page, t);
    for (const id of now.arrived) if (!arrivals.some((a) => a.id === id)) arrivals.push({ id, at: t });
    expect(now.gift && !now.arrived.includes('show-gift'), `the daily gift is out before its turn at ${t.toFixed(1)} s`).toBe(false);
    if (/Basalt Cliffs/.test(now.text)) place2 = Math.min(place2, t);
    expect(now.tip && now.rockOpen, `a tip stands over an open rock at ${t.toFixed(1)} s`).toBe(false);
    // an egg that knocks, a full crystal row and a place that can be paid for wait for the player; everything else is news
    const goal = ['', 'goal', 'claim', 'egg', 'shelf', 'place'].includes(now.kind);
    // (the row's own button must really clear it)
    row = now.kind === 'shelf' ? row + STEP : 0;
    expect(row, `the full crystal row cannot be collected at ${t.toFixed(1)} s`).toBeLessThan(30);
    other = goal ? { text: '', seconds: 0 } : { text: now.text, seconds: now.text === other.text ? other.seconds + STEP : 0 };
    expect(other.seconds, `"${other.text}" holds the bar at ${t.toFixed(1)} s`).toBeLessThan(6.6);
    // (a second goal that is done meanwhile has a wait of its own)
    done = now.bar === 'Goal done!' ? { text: now.text, seconds: now.text === done.text ? done.seconds + STEP : 0 } : { text: '', seconds: 0 };
    expect(done.seconds, `a finished goal still waits at ${t.toFixed(1)} s`).toBeLessThan(12);
  }
  const list = arrivals.map((a) => `${a.id} ${a.at.toFixed(0)}`).join(', ');
  console.log(list);
  expect(place2, 'the next place has a name').toBeLessThan(75);
  expect(arrivals.length, list).toBeLessThanOrEqual(9);
  expect(arrivals.length, list).toBeGreaterThanOrEqual(6);
  expect(arrivals.some((a) => ['show-dig', 'show-hammers'].includes(a.id)), list).toBe(false);
  arrivals.slice(1).forEach((a, i) => {
    if (a.at > 120) expect(a.at - arrivals[i]!.at, list).toBeGreaterThanOrEqual(90);
  });
  expect(problems).toEqual([]);
});

test('no upgrade card stands on the first bench before Power is taught', async ({ page }) => {
  // looked at in every frame from the first one on, as the bench is seen through the opening title
  await page.addInitScript(() => {
    const w = window as unknown as { __cards: number };
    w.__cards = 0;
    const look = (): void => {
      const cards = document.querySelector('.cards');
      if (cards && getComputedStyle(cards).visibility === 'visible') w.__cards++;
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await page.waitForTimeout(1200);
  await expect(page.locator('#shell')).toHaveClass(/tut-bare/);
  expect(await page.evaluate(() => (window as unknown as { __cards: number }).__cards)).toBe(0);
});

/** Half a minute of play in which nothing may arrive. */
async function nothingArrives(page: Page): Promise<void> {
  const before = await turn(page, 0);
  for (let t = 0; t < 30; t += STEP * 3) {
    await page.clock.runFor(STEP * 3000);
    const now = await turn(page, t);
    expect(now.arrived).toEqual(before.arrived);
    expect(['New', 'Next place']).not.toContain(now.bar);
  }
}

test('a late save has it all at once and is told none of it', async ({ page }) => {
  await boot(page, {
    tutorial: TUTORIAL_DONE, dailyLast: '2026-03-02', tips: ['vault-intro'], totalCracks: 4000, hammerLevel: 40, luckLevel: 12, chiselLevel: 8,
    unlockedTier: 4, selectedTier: 4, artisanLevel: 18, chestsReady: 1,
  });
  await expect(page.locator('#shell')).not.toHaveClass(/is-staged/);
  for (const id of ['nav-map', 'shop-btn', 'nav-skills', 'shelf-btn', 'nav-goals', 'vault-btn', 'chest-btn', 'upgrade-luck', 'upgrade-chisel']) {
    await expect(page.getByTestId(id)).toBeVisible();
  }
  await nothingArrives(page);
});

test('a new game of the version before keeps every button it had', async ({ page }) => {
  const had = ['goals', 'map', 'crystals', 'fortune', 'buddy', 'chest', 'skills', 'dig', 'vault'].map((id) => `v7-show-${id}`);
  await boot(page, {
    tutorial: TUTORIAL_DONE, dailyLast: '2026-03-02', tips: [NEW_GAME, 'vault-intro', 'v8-first-done', ...had], totalCracks: 300, hammerLevel: 14,
    luckLevel: 5, chiselLevel: 3, unlockedTier: 2, selectedTier: 2, artisanLevel: 7, chestsReady: 1,
  });
  await expect(page.locator('#shell')).not.toHaveClass(/is-staged/);
  for (const id of ['shop-btn', 'nav-skills', 'vault-btn', 'upgrade-chisel']) await expect(page.getByTestId(id)).toBeVisible();
  await nothingArrives(page);
  const tips = await page.evaluate((key) => (JSON.parse(localStorage.getItem(key)!) as SaveState).tips, SAVE_KEY);
  expect(tips).not.toContain(LADDER);
});

test('several eggs that old feats lay at the start are told in one line', async ({ page }) => {
  await boot(page, { tutorial: TUTORIAL_DONE, dailyLast: '2026-03-02', tips: ['vault-intro'], totalCracks: 4000, artisanLevel: 18, unlockedTier: 4 });
  await page.evaluate(() => {
    for (let i = 0; i < 3; i++) window.__GEODE_DEBUG__!.layEgg('workshop');
  });
  const said = page.locator('.toast-eggs');
  for (let i = 0; i < 40 && !(await said.count()); i++) await page.clock.runFor(200);
  await expect(said).toContainText('3 eggs wait in the nest');
});

test('the welcome of a returning player is read before the daily gift opens', async ({ page }) => {
  await boot(page, { tutorial: TUTORIAL_DONE, dailyLast: '2026-02-20', tips: ['vault-intro'], totalCracks: 4000, artisanLevel: 18, unlockedTier: 4 }, 3);
  const said = page.locator('.toast-eggs:not(.leaving)');
  const gift = page.getByTestId('daily-modal');
  for (let i = 0; i < 40 && !(await said.count()); i++) await page.clock.runFor(200);
  await expect(said).toContainText('3 eggs wait in the nest');
  // by the page's own clock: it also runs between two looks, the more the busier the machine is
  const since = await page.evaluate(() => Date.now());
  for (;;) {
    await page.clock.runFor(100);
    const look = await page.evaluate(() => ({
      now: Date.now(),
      said: document.querySelectorAll('.toast-eggs:not(.leaving)').length,
      gift: document.querySelectorAll('[data-testid="daily-modal"]').length,
    }));
    const t = (look.now - since) / 1000;
    if (t > 2.8) break;
    expect(look.said, `the line is gone after ${t.toFixed(1)} s`).toBe(1);
    expect(look.gift, `the gift covers it after ${t.toFixed(1)} s`).toBe(0);
  }
  for (let i = 0; i < 40 && !(await gift.count()); i++) await page.clock.runFor(200);
  await expect(gift).toBeVisible();
});
