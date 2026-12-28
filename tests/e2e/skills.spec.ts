/**
 * The Skills page (docs/v8/orders/skills.md): one good stone is chosen on opening, a press learns in place, holding
 * goes on by itself, the big show comes only at the first rank and at a mastery, and starting over asks first.
 *
 *   npx playwright test skills      about a minute
 */
import { expect, test, type Page } from '@playwright/test';
import { TUTORIAL_DONE, streakMult } from '../../src/game/balance';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import type { SaveState } from '../../src/shared/types';

async function start(page: Page, over: Partial<SaveState>): Promise<string[]> {
  const wrong: string[] = [];
  page.on('pageerror', (e) => wrong.push(e.message));
  const day = new Date();
  const today = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  const save = { ...defaultSave(), tutorial: TUTORIAL_DONE, totalCracks: 900, artisanLevel: 24, gems: 500, dailyLast: today, tips: ['vault-intro', 'skills', 'road', 'goal', 'map', 'hammers', 'hire', 'chest'], ...over };
  await page.addInitScript(([key, value]) => {
    window.__SKIP_INTRO__ = true;
    localStorage.setItem(key!, value!);
  }, [SAVE_KEY, JSON.stringify(save)]);
  await page.setViewportSize({ width: 390, height: 745 });
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await page.waitForTimeout(500);
  return wrong;
}
const open = async (page: Page): Promise<void> => {
  await page.evaluate(() => document.querySelector<HTMLElement>('[data-testid="nav-skills"]')!.click());
  await expect(page.getByTestId('skill-steady')).toBeVisible();
  await page.waitForTimeout(300);
};
const points = async (page: Page): Promise<number> => parseInt((await page.getByTestId('skill-points').textContent())!, 10);

test('a good stone is chosen, one press learns it, and only the first rank has a show', async ({ page }) => {
  const wrong = await start(page, { artisanLevel: 6 });
  await open(page);
  await expect(page.getByTestId('skill-steady')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.sg-numbers')).toHaveText('+0%+4%');
  expect(await page.locator('.skills-body').evaluate((n) => n.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length)).toBeLessThanOrEqual(3);

  // the tag that praises it hangs over the card's edge, clear of the title and of the stone
  const flag = page.locator('.sg-flag');
  await expect(flag).toHaveText('Good first pick');
  const under = (await flag.boundingBox())!;
  for (const part of ['.sg-card .sg-title', '.sg-card .sg-art']) expect((await page.locator(part).boundingBox())!.y).toBeGreaterThanOrEqual(under.y + under.height);

  await page.getByTestId('skill-learn').click();
  await expect(page.getByTestId('skill-points')).toHaveText('4 points');
  await expect(flag).toHaveText('Good next pick');
  await expect(page.getByTestId('skill-show')).toBeVisible();
  // a touch ends it at once
  await page.getByTestId('skill-show').dispatchEvent('pointerdown');
  await expect(page.getByTestId('skill-show')).toHaveCount(0);

  await page.getByTestId('skill-learn').click();
  await expect(page.locator('.sg-numbers')).toHaveText('+8%+12%');
  await expect(page.locator('[data-testid="skill-steady"] .sg-dots b.on')).toHaveCount(2);
  await expect(page.getByTestId('skill-show')).toHaveCount(0);

  // a row that is not open says when it opens
  await page.getByTestId('skill-combo').click();
  await expect(page.locator('.sg-locked')).toHaveText('Opens at level 20. You are level 6');
  await expect(page.getByTestId('skill-learn')).toBeHidden();
  expect(wrong).toEqual([]);
});

test('the show stays with its page: closing early leaves the bench free', async ({ page }) => {
  await start(page, { artisanLevel: 6 });
  await open(page);
  const after = await page.evaluate(() => new Promise<{ page: boolean; show: boolean }>((done) => {
    const at = (id: string): HTMLElement | null => document.querySelector(`[data-testid="${id}"]`);
    at('skill-learn')!.click();
    window.setTimeout(() => at('drawer-close')!.click(), 340);
    window.setTimeout(() => done({ page: !!document.querySelector('[data-drawer]'), show: !!at('skill-show') }), 800);
  }));
  expect(after).toEqual({ page: false, show: false });
});

test('Combo Master shows what a streak really pays', async ({ page }) => {
  await start(page, { skills: { combo: 1 } });
  await open(page);
  await page.getByTestId('skill-combo').click();
  await expect(page.locator('.sg-verb')).toHaveText('Streak pay from 12 in a row');
  await expect(page.locator('.sg-numbers')).toHaveText(`x${streakMult(12, 1)}x${streakMult(12, 2)}`);
});

test('holding the button keeps learning and ends at a mastery', async ({ page }) => {
  const wrong = await start(page, { skills: { steady: 1 } });
  await open(page);
  const before = await points(page);
  await page.getByTestId('skill-learn').hover();
  await page.mouse.down();
  // still held over the mastered stone: its show comes, and no other stone is learned
  await expect(page.getByTestId('skill-show')).toBeVisible();
  const left = await points(page);
  // the page opened on Keen Eye, the least learned stone: all five of its ranks, no more
  await expect(page.getByTestId('skill-keen')).toBeVisible();
  expect(left).toBe(before - 5);
  await page.waitForTimeout(900);
  expect(await points(page)).toBe(left);
  await page.mouse.up();
  await page.waitForTimeout(500);
  expect(await points(page)).toBe(left);
  expect(wrong).toEqual([]);
});

test('starting over asks first, says what it costs, and gives every point back', async ({ page }) => {
  await start(page, { skills: { steady: 3, keen: 2 } });
  await open(page);
  await page.getByTestId('skills-more').click();
  await expect(page.locator('.sg-over')).toContainText('All 5 points come back.');
  await page.getByTestId('skills-keep').click();
  await expect(page.getByTestId('skills-reset')).toBeHidden();
  await page.getByTestId('skills-more').click();
  await page.getByTestId('skills-reset').click();
  await expect(page.getByTestId('skill-points')).toHaveText('23 points');
  await expect(page.locator('.sg-dots b.on')).toHaveCount(0);
  await expect(page.getByTestId('skills-more')).toBeHidden();
});

test('without a point the page says where one comes from', async ({ page }) => {
  await start(page, { artisanLevel: 3, skills: { steady: 2 } });
  await open(page);
  await expect(page.getByTestId('skill-road')).toHaveText('Level 4 gives a point');
  await page.getByTestId('skill-road').click();
  await expect(page.locator('[data-drawer="road"]')).toBeVisible();
});

test('it can be played with its pictures missing and in calm mode', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/art/**', (r) => r.abort());
  const wrong = await start(page, { skills: { steady: 4 } });
  await open(page);
  await page.getByTestId('skill-steady').click();
  await page.getByTestId('skill-learn').click();
  await expect(page.getByTestId('skill-show')).toBeVisible();
  await expect(page.getByTestId('skill-show')).toHaveCount(0, { timeout: 4000 });
  // after its show the next good stone is up; the mastered one says so when it is picked
  await expect(page.getByTestId('skill-steady')).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('skill-steady').click();
  await expect(page.locator('.sg-numbers')).toContainText('Mastered: +20%');
  expect(wrong).toEqual([]);
});

test('with many points the button says it can be held, and after a mastery the next good stone is up', async ({ page }) => {
  const wrong = await start(page, { skills: { steady: 5, scholar: 5, keen: 4 } });
  await open(page);
  await expect(page.getByTestId('skill-keen')).toHaveAttribute('aria-pressed', 'true');
  const learn = page.getByTestId('skill-learn');
  await expect(learn.locator('small')).toBeHidden(); // one rank left: nothing to hold for
  await learn.click();
  await expect(page.getByTestId('skill-show')).toBeVisible();
  await expect(page.getByTestId('skill-show')).toHaveCount(0, { timeout: 4000 });
  await expect(page.getByTestId('skill-keen')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.sg-stone[aria-pressed="true"]')).toHaveCount(1);
  await expect(learn).toBeVisible();
  await expect(learn.locator('small')).toHaveText('Hold to learn more');
  await expect(learn.locator('small')).toBeVisible();
  expect(await learn.evaluate((b) => b.scrollHeight <= b.clientHeight + 1)).toBe(true);
  expect(wrong).toEqual([]);
});
