/** The Deep Dig: the camp in one view, a floor whose blocks never move, the draft and the two ends. */
import { expect, test, type Page } from '@playwright/test';
import { TUTORIAL_DONE } from '../../src/game/balance';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import type { DigCell, DigRun, DigSave } from '../../src/dig/types';

const SIZES = [[320, 568], [375, 667], [390, 745], [390, 844], [430, 932], [844, 390], [1280, 800]] as const;
const BOSS = [11, 12, 13, 16, 17, 18, 21, 22, 23];

/** A floor by hand: a shaft of open blocks down the middle, a find or two, the stairs at the bottom. */
function floor(n: number, o: Partial<DigRun> = {}, stairsOpen = false): DigRun {
  const creature = n % 5 === 0 && o.boss?.hp !== 0;
  const cells = Array.from({ length: 30 }, (_, i): DigCell => {
    if (creature && BOSS.includes(i)) return { k: 0, hp: 1 };
    if (i === 28 && !creature) return { k: 0, hp: stairsOpen ? 0 : 1, f: 'stairs' };
    if (i === 2 || i === 7) return { k: 0, hp: 0 };
    return { k: 1, hp: 2, ...(i === 3 ? { f: 'coins' as const, q: 0 } : {}) };
  });
  return {
    seed: 7, floor: n, swings: 21, used: 9, cells, boss: null, haul: { coins: 123_456_789, gems: 14, ore: 236 },
    relics: ['whetstone', 'sieve', 'pendulum', 'echo'], offer: [], chain: 4, phase: 'floor', hammer: 'cosmic', spent: [], fresh: false, ...o,
  };
}

async function openDig(page: Page, dig: Partial<DigSave>, vault: Record<string, unknown> = {}, tips = ['vault-intro', 'dig-tap', 'dig-air', 'dig-choose']): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const base = defaultSave();
  const save = {
    ...base, tutorial: TUTORIAL_DONE, totalCracks: 900, rockCount: 900, artisanLevel: 12,
    claimedLevels: Array.from({ length: 11 }, (_, i) => i + 2), tips,
    dailyLast: await page.evaluate(() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }),
    vault: { ...base.vault, ...vault },
    dig: { ...base.dig, opened: true, lanterns: 3, ore: 100, bestFloor: 12, runs: 9, fiveWins: 3, milestones: [5, 10], ...dig },
  };
  await page.addInitScript(([key, text]) => {
    window.__SKIP_INTRO__ = true;
    if (!sessionStorage.getItem('dig-test')) localStorage.setItem(key!, text!);
    sessionStorage.setItem('dig-test', '1');
  }, [SAVE_KEY, JSON.stringify(save)] as const);
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await page.evaluate(() => document.querySelector<HTMLElement>('[data-testid="dig-btn"]')!.click());
  await expect(page.getByTestId('dig-screen')).toBeVisible();
  await page.waitForTimeout(400);
  return errors;
}

/** What sticks out of the screen, and words wider or taller than their box. */
const badFit = (page: Page, parts: string[]): Promise<string[]> => page.evaluate((sel) => {
  const bad: string[] = [];
  const s = document.querySelector('.dg-screen')!.getBoundingClientRect();
  for (const q of sel) {
    const found = [...document.querySelectorAll<HTMLElement>(q)].filter((e) => e.getClientRects().length);
    if (!found.length) bad.push(`${q} is missing`);
    for (const e of found) {
      const r = e.getBoundingClientRect();
      if (r.left < s.left - 1 || r.right > s.right + 1 || r.top < s.top - 1 || r.bottom > s.bottom + 1) bad.push(`${q} leaves the screen`);
      if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2) bad.push(`${q} is cut: ${e.textContent}`);
    }
  }
  return bad;
}, parts);

test('the camp: one view, one green button, the true words about keys, and a start below a boss', async ({ page }) => {
  await page.goto('/');
  const errors = await openDig(page, {});
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(120);
    expect(await badFit(page, ['.dg-waywords', '.dg-campfoot', '[data-testid="dig-start"]', '.dg-perk', '.dg-best']), `${width}x${height}`).toEqual([]);
    // the plank with the record lies inside the picture, clear of the way below it
    const [plank, way] = await page.evaluate(() => ['.dg-best', '.dg-mouth'].map((q) => document.querySelector(q)!.getBoundingClientRect().bottom));
    expect(plank!, `${width}x${height}: the plank`).toBeLessThanOrEqual(way! + 1);
    expect(await page.locator('.dg-camp .kb-go').count()).toBe(1);
  }
  await page.setViewportSize({ width: 390, height: 745 });

  // a start that was earned is said before anything is tapped, on its stop, in the words and on the button
  const words = page.getByTestId('dig-way-words');
  await expect(words).toContainText('Tap 10 to start at floor 11 with 2 relics');
  await expect(page.getByTestId('dig-stop-10')).toContainText('Start');
  await expect(page.getByTestId('dig-stop-15')).not.toContainText('Start');
  await expect(page.getByTestId('dig-start')).toContainText('Dig from floor 1');
  await page.getByTestId('dig-stop-10').click();
  await expect(words).toContainText('Always a key');
  await expect(page.getByTestId('dig-start')).toContainText('Dig from floor 11');
  await page.getByTestId('dig-stop-15').click();
  await expect(words).toContainText('First win: Starfall hammer');
  await page.getByTestId('dig-stop-5').click();
  await expect(words).toContainText('Key: 3 left today');
  await expect(words).toContainText('Starts at floor 6 with 1 relic');
  await page.getByTestId('dig-start').click();
  await expect(page.getByTestId('dig-relics')).toBeVisible();
  await page.waitForTimeout(500);
  await page.getByTestId('dig-relic-0').click();
  await expect(page.getByTestId('dig-floor')).toHaveText('Floor 6');
  expect(errors).toEqual([]);
});

test('before the first dig the camp says one thing: what digging is for', async ({ page }) => {
  await page.goto('/');
  const errors = await openDig(page, { ore: 0, bestFloor: 0, runs: 0, fiveWins: 0, milestones: [] });
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(120);
    expect(await badFit(page, ['.dg-first', '.dg-campfoot', '[data-testid="dig-start"]']), `${width}x${height}`).toEqual([]);
  }
  await expect(page.getByTestId('dig-first')).toContainText('a new hammer at floor 5');
  for (const later of ['dig-tab-gear', 'dig-way-words', 'dig-perk', 'dig-gear-picks']) await expect(page.getByTestId(later)).toBeHidden();
  await page.getByTestId('dig-start').click();
  await expect(page.getByTestId('dig-floor')).toHaveText('Floor 1');
  expect(errors).toEqual([]);
});

test('the camp: gear tells what it does, and the list keeps its height and its place', async ({ page }) => {
  await page.goto('/');
  await openDig(page, { ore: 70 });
  await page.setViewportSize({ width: 320, height: 568 });
  const body = page.locator('.dg-body');
  const size = (): Promise<number[]> => body.evaluate((b) => [b.scrollHeight, b.scrollTop]);
  await body.evaluate((b) => (b.scrollTop = 60));
  const before = await size();
  // a click by script: the test tool would scroll the list itself to reach a card
  const press = (id: string): Promise<void> => page.getByTestId(id).evaluate((b: HTMLElement) => b.click());
  await press('dig-about-satchel');
  await expect(page.getByTestId('dig-about-satchel')).toContainText('Keep 10% more');
  expect(await size()).toEqual(before);
  // too dear: the card says what is missing; affordable: it is bought
  await press('dig-gear-rope');
  await expect(page.getByTestId('dig-about-rope')).toContainText('130 more ore');
  await press('dig-gear-picks');
  await expect(page.getByTestId('dig-ore')).toHaveText('10');
  expect(await size()).toEqual(before);
});

test('no lantern: the button says how far the next one is and leads back to the bench', async ({ page }) => {
  await page.goto('/');
  await openDig(page, { run: floor(9, { phase: 'over', outcome: 'banked' }, true), lanterns: 0, charge: 7 });
  await expect(page.getByTestId('dig-again')).toHaveCount(0);
  await page.getByTestId('dig-camp').click();
  await expect(page.getByTestId('dig-start')).toContainText('18 rocks to a lantern');
  await page.getByTestId('dig-start').click();
  await expect(page.getByTestId('dig-screen')).toHaveCount(0);
});

for (const [name, run] of [
  ['searching', floor(12)], ['stairs found', floor(12, {}, true)], ['last swings', floor(12, { swings: 3 })],
  ['a boss', floor(20, { boss: { hp: 20, max: 44, weak: 16, cracked: [], beat: 3 } })],
] as const) {
  test(`a floor, ${name}: every line fits and the blocks stand where they always stand`, async ({ page }) => {
    await page.goto('/');
    const errors = await openDig(page, { run });
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(150);
      const boss = run.floor % 5 === 0;
      expect(await badFit(page, ['.dg-haul', boss ? '.dg-bossbar' : '.dg-goal', '.dg-swings', name === 'stairs found' ? '.dg-actions .kb' : '.dg-seek']),
        `${width}x${height}`).toEqual([]);
      const at = await page.evaluate(() => ['.dg-wrap', '.dg-actions'].map((q) => {
        const e = document.querySelector<HTMLElement>(q)!;
        return [e.offsetTop, e.offsetHeight];
      }));
      // the rows above are 48, 44 and 46 px whatever they say (two of them scale with nothing)
      const line = await page.evaluate((q) => document.querySelector<HTMLElement>(q)!.offsetHeight, boss ? '.dg-bossbar' : '.dg-goal');
      expect(line).toBe(44);
      const key = `${width}x${height}`;
      PLACES[key] ??= at;
      expect(at, key).toEqual(PLACES[key]);
    }
    expect(errors).toEqual([]);
  });
}
/** Where the blocks stood in the first of those tests, by size. */
const PLACES: Record<string, number[][]> = {};

test('a hammer won below: the haul stays on one line, and the end card is read before the hammer is shown', async ({ page }) => {
  await page.goto('/');
  const errors = await openDig(page, {
    bestFloor: 4, milestones: [], fiveWins: 0,
    run: floor(5, { boss: { hp: 1, max: 20, weak: 16, cracked: [], beat: 3 }, haul: { coins: 1_320_000, gems: 14, ore: 236 }, relics: [] }),
  });
  await page.locator('.dg-cell.is-under[data-reach="1"]').first().dispatchEvent('pointerdown', { button: 0 });
  await page.getByTestId('dig-boss-chest').dispatchEvent('click');
  await expect(page.getByTestId('dig-relics')).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(500);
  await page.getByTestId('dig-relic-1').click();
  await expect(page.locator('.dg-haul .dg-won')).toBeVisible();
  await expect(page.getByTestId('dig-bank')).toBeEnabled({ timeout: 10_000 });
  for (const [width, height] of [[320, 568], [375, 667], [390, 745]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(250);
    expect(await badFit(page, ['.dg-haul']), `${width}`).toEqual([]);
    const at = await page.evaluate(() => {
      const box = (q: string): DOMRect => document.querySelector(q)!.getBoundingClientRect();
      const mid = [...document.querySelector('.dg-haul')!.children].map((e) => { const r = e.getBoundingClientRect(); return (r.top + r.bottom) / 2; });
      return { tall: box('.dg-haul').height, gap: box('.dg-haul').left - box('.dg-sign').right, first: box('.dg-haul > :first-child').left - box('.dg-haul').left, spread: Math.max(...mid) - Math.min(...mid), parts: mid.length };
    });
    expect(at.parts).toBe(4);
    // what a full line pushes out on the left is not counted as scrolling
    expect(at.first, `${width}`).toBeGreaterThan(5);
    expect(at.tall, `${width}`).toBeLessThan(38);
    expect(at.spread, `${width}`).toBeLessThan(3);
    expect(at.gap, `${width}`).toBeGreaterThan(3);
  }
  // timed inside the page, so a slow test machine changes nothing
  const wait = page.evaluate(() => new Promise<number>((done) => {
    let card = 0;
    const look = (): void => {
      if (!card && document.querySelector('[data-testid="dig-summary"]')) card = performance.now();
      if (document.querySelector('[data-testid="reveal"]')?.getClientRects().length) return done(performance.now() - card);
      requestAnimationFrame(look);
    };
    look();
  }));
  await page.getByTestId('dig-bank').click();
  expect(await wait).toBeGreaterThan(2000);
  expect(errors).toEqual([]);
});

test('the draft: three cards that fit, and the pair with a relic already held is named', async ({ page }) => {
  await page.goto('/');
  await openDig(page, {
    run: floor(10, { boss: { hp: 0, max: 28, weak: 11, cracked: [], beat: 9 }, bossKeys: 1, phase: 'relic', offer: ['purse', 'lens', 'wind'], relics: ['sieve', 'pendulum'] }, true),
  });
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    expect(await badFit(page, ['.dg-relic', '.dg-relic b', '.dg-banner', '.dg-keys']), `${width}x${height}`).toEqual([]);
  }
  await expect(page.getByTestId('dig-relic-1')).toContainText('With Brass Pendulum');
  await page.getByTestId('dig-relic-1').click();
  await expect(page.getByTestId('dig-relics')).toHaveCount(0);
});

test('the end: a cave-in says calmly what stayed below, and its advice opens that card', async ({ page }) => {
  await page.goto('/');
  await openDig(page, {
    ore: 3, run: floor(9, { phase: 'over', outcome: 'collapsed', haul: { coins: 12_345, gems: 2, ore: 26 }, lost: { coins: 98_765_432, gems: 12, ore: 210 } }, true),
  });
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(1300);
    expect(await badFit(page, ['.rf-head', '.rf-foot', '.dg-thing', '.rf-actions .kb', '.dg-advice']), `${width}x${height}`).toEqual([]);
  }
  await expect(page.getByTestId('dig-lost')).toHaveText('Left below: 98.7M coins, 12 gems, 210 ore');
  await expect(page.getByTestId('dig-advice')).toHaveText('47 more ore for the Satchel');
  await page.getByTestId('dig-advice').click();
  await expect(page.getByTestId('dig-about-satchel')).toContainText('Keep 10% more');
  await expect(page.getByTestId('dig-start')).toContainText('Dig');
});

test('it plays without its pictures and with calm motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/art/**', (r) => r.abort());
  await page.goto('/');
  const errors = await openDig(page, { ore: 0 });
  await page.getByTestId('dig-start').click();
  await expect(page.getByTestId('dig-floor')).toHaveText('Floor 1');
  const left = Number(await page.getByTestId('dig-swings').textContent());
  await page.locator('.dg-cell[data-reach="1"]').first().dispatchEvent('pointerdown', { button: 0 });
  await expect(page.getByTestId('dig-swings')).toHaveText(String(left - 1));
  expect(errors).toEqual([]);
});

test('the first lessons: one line that fits, and a button that can be read and hit', async ({ page }) => {
  await page.goto('/');
  await openDig(page, { bestFloor: 0, runs: 0, milestones: [], fiveWins: 0 }, {}, ['vault-intro']);
  await page.getByTestId('dig-start').click();
  await expect(page.locator('.dg-goal')).toContainText('Tap a lit block');
  await page.waitForTimeout(1500);
  await page.locator('.dg-cell[data-reach="1"]').first().dispatchEvent('pointerdown', { button: 0 });
  const ok = page.locator('.dg-goal button');
  await expect(ok).toBeVisible();
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(250);
    expect(await badFit(page, ['.dg-goal', '.dg-goal button']), `${width}x${height}`).toEqual([]);
    const at = await page.evaluate(() => {
      const goal = document.querySelector('.dg-goal')!;
      const plate = goal.querySelector('button')!;
      const r = plate.getBoundingClientRect();
      const press = [0, 21].map((d) => [-d, d].every((y) => plate.contains(document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2 + y))));
      const words = document.createRange();
      words.setStart(goal, 0);
      words.setEndBefore(plate);
      const over = [...words.getClientRects()].filter((w) => w.width > 1 && w.right > r.left + 1 && w.bottom > r.top && w.top < r.bottom);
      return { press, wide: r.width, over: over.length };
    });
    expect(at, `${width}x${height}`).toMatchObject({ press: [true, true], over: 0 });
    expect(at.wide, `${width}x${height}`).toBeGreaterThanOrEqual(44);
  }
  await ok.click();
  await expect(ok).toBeHidden();
});

test('a beaten boss: its fall and its chest are seen before the relics are laid out', async ({ page }) => {
  await page.goto('/');
  await openDig(page, { run: floor(5, { boss: { hp: 1, max: 20, weak: 16, cracked: [], beat: 3 }, relics: [] }) });
  await page.locator('.dg-cell.is-under[data-reach="1"]').first().dispatchEvent('pointerdown', { button: 0 });
  await expect(page.getByTestId('dig-boss-chest')).toBeVisible();
  await page.waitForTimeout(1600);
  await expect(page.getByTestId('dig-relics')).toHaveCount(0);
  await expect(page.locator('.dg-goal')).toContainText('chest');
  await page.getByTestId('dig-boss-chest').dispatchEvent('click');
  await expect(page.getByTestId('dig-relics')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('dig-boss-chest')).toHaveCount(0);
});

test('the end card: the lantern on its button is an icon, and a tap skips the way there', async ({ page }) => {
  await page.goto('/');
  await openDig(page, { bestFloor: 1, run: floor(3, {}, true) });
  await expect(page.getByTestId('dig-bank')).toBeEnabled({ timeout: 10_000 });
  await page.getByTestId('dig-bank').click();
  await page.waitForTimeout(1200);
  await page.mouse.click(195, 400);
  await expect(page.getByTestId('dig-summary')).toBeVisible({ timeout: 1000 });
  await expect(page.locator('.dg-payday')).toHaveCount(0);
  const icon = await page.locator('[data-testid="dig-again"] .ico').first().boundingBox();
  expect(icon!.height).toBeLessThan(36);
  await expect(page.getByTestId('dig-camp')).toBeVisible();
});

test('a quick tapper: more taps on Bank spend no lantern', async ({ page }) => {
  await page.goto('/');
  await openDig(page, { run: floor(3, {}, true) });
  await expect(page.getByTestId('dig-bank')).toBeEnabled({ timeout: 10_000 });
  await page.waitForTimeout(500);
  const at = (await page.getByTestId('dig-bank').boundingBox())!;
  for (let i = 0; i < 6; i++) {
    await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    await page.waitForTimeout(250);
  }
  await expect(page.getByTestId('dig-summary')).toBeVisible();
  await expect(page.getByTestId('dig-screen')).toHaveAttribute('data-stop', 'over');

  await page.evaluate(() => document.querySelector<HTMLElement>('[data-testid="dig-camp"]')!.click());
  await expect(page.getByTestId('dig-screen')).toHaveAttribute('data-stop', 'camp');
});

test('a draft takes no press while its cards come in', async ({ page }) => {
  await page.goto('/');
  await openDig(page, { run: floor(12, { phase: 'relic', offer: ['purse', 'lens', 'wind'], relics: [] }, true) });
  await expect(page.getByTestId('dig-relics')).toBeVisible();
  const press = await page.evaluate(() => {
    const card = document.querySelector('.dg-overlay')!;
    card.classList.add('is-landing');
    const r = document.querySelector('[data-testid="dig-relic-1"]')!.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)!;
    card.classList.remove('is-landing');
    return hit === card;
  });
  expect(press).toBe(true);
  await page.getByTestId('dig-relic-1').click();
  await expect(page.getByTestId('dig-relics')).toHaveCount(0);
});

test('a beaten boss takes nothing back: the haul in the pill only grows, and its bar runs empty', async ({ page }) => {
  await page.goto('/');
  await openDig(page, { run: floor(5, { boss: { hp: 1, max: 20, weak: 16, cracked: [], beat: 3 }, haul: { coins: 100, gems: 4, ore: 26 }, relics: [] }) });
  const seen = page.evaluate(() => new Promise<{ ore: number[]; drained: boolean }>((done) => {
    const ore: number[] = [];
    let drained = false;
    const began = performance.now();
    const look = (): void => {
      const n = Number([...document.querySelectorAll('.dg-haul .dg-amt')].at(-1)?.textContent);
      if (Number.isFinite(n) && n !== ore.at(-1)) ore.push(n);
      const bar = document.querySelector<HTMLElement>('.dg-bossbar')!;
      if (!bar.hidden && bar.querySelector<HTMLElement>('.is-fill')!.style.transform === 'scaleX(0)') drained = true;
      if (performance.now() - began > 5000) return done({ ore, drained });
      requestAnimationFrame(look);
    };
    look();
    document.querySelector('.dg-cell.is-under[data-reach="1"]')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    setTimeout(() => document.querySelector<HTMLElement>('[data-testid="dig-boss-chest"]')?.click(), 2200);
  }));
  const { ore, drained } = await seen;
  expect(ore.length).toBeGreaterThan(1);
  expect(ore).toEqual([...ore].sort((a, b) => a - b));
  expect(drained).toBe(true);
});
