/**
 * The long aim: once every place is open, one line under the goal bar names the nearest thing still to be reached
 * and leads there. Before that the way to the next place stands in its slot.
 *
 *   npx playwright test aims
 */
import { expect, test, type Page } from '@playwright/test';
import { MAX_TIER, TIERS } from '../../src/data/catalog';
import { TUTORIAL_DONE } from '../../src/game/balance';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import type { GeodeDebug, SaveState } from '../../src/shared/types';

/** Today's gift is taken: nothing opens over the bench. */
function today(): string {
  const d = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

async function boot(page: Page, over: Partial<SaveState>): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const save: SaveState = {
    ...defaultSave(Date.now()), tutorial: TUTORIAL_DONE, artisanLevel: 40, tips: ['vault-intro'], dailyLast: today(),
    tierCracks: TIERS.map((t) => (t.tier === 3 ? 90 : 10)), totalCracks: 4_000, ...over,
  };
  await page.addInitScript(([key, value]) => {
    localStorage.setItem(key!, value!);
    (window as unknown as { __SKIP_INTRO__: boolean }).__SKIP_INTRO__ = true;
  }, [SAVE_KEY, JSON.stringify(save)]);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __GEODE_DEBUG__?: GeodeDebug }).__GEODE_DEBUG__?.phase === 'IDLE');
  await page.waitForTimeout(900);
  return errors;
}

const medals = TIERS.map((t) => (t.tier === 3 ? 1 : 0)) as SaveState['titan']['medals'];

for (const size of [{ width: 390, height: 745 }, { width: 320, height: 568 }]) {
  test(`with every place open one line names the nearest aim and leads there (${size.width}x${size.height})`, async ({ page }) => {
    await page.setViewportSize(size);
    const errors = await boot(page, { unlockedTier: MAX_TIER, selectedTier: 3, titan: { ...defaultSave(0).titan, medals } });
    const aim = page.getByTestId('long-aim');
    await expect(aim).toBeVisible();
    await expect(page.getByTestId('next-place')).toBeHidden();
    await expect(aim).toHaveText('Wake Canyon Sphinx Stone, stage 2: 90/100');
    const fits = await aim.evaluate((node) => {
      const b = node.querySelector('b')!;
      const range = document.createRange();
      range.selectNodeContents(b);
      return range.getBoundingClientRect().width <= b.getBoundingClientRect().width;
    });
    expect(fits, 'its words stay on the track').toBe(true);
    await aim.click();
    await expect(page.getByTestId('place-card')).toContainText(TIERS[2]!.place);
    expect(errors).toEqual([]);
  });
}

test('while there is a next place, the way to it keeps the slot', async ({ page }) => {
  await boot(page, { unlockedTier: 4, selectedTier: 4 });
  await expect(page.getByTestId('next-place')).toBeVisible();
  await expect(page.getByTestId('long-aim')).toBeHidden();
});
