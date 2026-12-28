/**
 * Goals: what to do next and what it pays (Now), and the season's shelf of prizes (Pass). A row that is done is its
 * own button; nothing on the page moves or is built again while it is open.
 *
 *   npx playwright test goals
 */
import { expect, test, type Page } from '@playwright/test';
import { HAMMER_LOOK_LEVELS, TUTORIAL_DONE, rewardCoins } from '../../src/game/balance';
import { LADDER, NEW_GAME } from '../../src/game/firstGoals';
import { goalFor, isBigGoal } from '../../src/data/rewards';
import { QUEST_XP, questsFor, seasonOf, XP_PER_LEVEL } from '../../src/pass/data';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import type { GeodeDebug, GoalState, SaveState } from '../../src/shared/types';

const BIG = Array.from({ length: 30 }, (_, i) => i).find(isBigGoal)!;

function today(): string {
  const d = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

async function boot(page: Page, over: Partial<SaveState> = {}): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const save: SaveState = { ...defaultSave(Date.now()), tutorial: TUTORIAL_DONE, dailyLast: today(), tips: ['vault-intro'], ...over };
  await page.addInitScript(([key, value]) => {
    if (!sessionStorage.getItem('seeded')) localStorage.setItem(key!, value!);
    sessionStorage.setItem('seeded', '1');
    (window as unknown as { __SKIP_INTRO__: boolean }).__SKIP_INTRO__ = true;
  }, [SAVE_KEY, JSON.stringify(save)]);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __GEODE_DEBUG__?: GeodeDebug }).__GEODE_DEBUG__?.phase === 'IDLE');
  await page.waitForTimeout(600);
  return errors;
}

const readSave = (page: Page): Promise<SaveState> =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null') as SaveState, SAVE_KEY);
const coins = (page: Page): Promise<number> => page.evaluate(() => (window as unknown as { __GEODE_DEBUG__: GeodeDebug }).__GEODE_DEBUG__.coins);
const press = (page: Page, id: string): Promise<void> => page.getByTestId(id).click({ force: true });

/** Two finished tasks, one big goal that waits, and two prizes of the pass. */
const waitingSave = (): Partial<SaveState> => ({
  artisanLevel: 12, claimedLevels: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], unlockedTier: 3, selectedTier: 3, totalCracks: 400,
  goals: [
    { index: BIG, tier: 3, progress: goalFor(BIG, 3).target }, { index: BIG + 1, tier: 3, progress: 0 }, { index: BIG + 2, tier: 3, progress: 0 },
  ],
  nextGoalIndex: BIG + 3,
  pass: {
    ...defaultSave(Date.now()).pass, season: seasonOf(today()), day: today(), xp: 2 * XP_PER_LEVEL + 10,
    daily: questsFor(today(), () => false).map((q, i) => ({ id: q.id, progress: i < 2 ? q.target : 0, claimed: false })),
  },
});

test('a finished goal pays by itself and is replaced', async ({ page }) => {
  await boot(page, {
    goals: [{ index: 0, tier: 1, progress: goalFor(0, 1).target }, { index: 1, tier: 1, progress: 1 }, { index: 2, tier: 1, progress: 0 }],
    nextGoalIndex: 3,
  });
  await press(page, 'goal-pill');
  await expect(page.getByTestId('drawer')).toHaveAttribute('data-drawer', 'goals');
  await page.waitForTimeout(700);
  await expect(page.getByTestId('goal-claim-1')).toHaveCount(0);
  await expect.poll(() => coins(page)).toBe(rewardCoins(goalFor(0, 1).rewards[0]!.amount, 1));
  await expect.poll(async () => (await readSave(page)).goals[0]!.index).toBe(3);
  await expect(page.getByTestId('goal-claim-0')).toHaveCount(0);
});

test('a goal and a new hammer from one purchase: the scene first, then the bar says what was paid', async ({ page }) => {
  const index = Array.from({ length: 60 }, (_, i) => i).find((i) => i > 10 && !isBigGoal(i) && goalFor(i, 2).type === 'upgrade')!;
  const next = HAMMER_LOOK_LEVELS.find((l) => l.level > 5)!.level;
  const { target } = goalFor(index, 2);
  const errors = await boot(page, {
    coins: 1e9, hammerLevel: next - 1, luckLevel: 5, unlockedTier: 2, selectedTier: 2, artisanLevel: 5, claimedLevels: [2, 3, 4, 5], totalCracks: 190,
    // pinned as the game saves it: without its target an old, lower one would count and pay at once
    goals: [{ index, tier: 2, progress: target - 1, target } as GoalState, { index: BIG + 1, tier: 2, progress: 0 }, { index: BIG + 2, tier: 2, progress: 0 }],
    nextGoalIndex: 60,
  });
  // every frame, as the bar is gold for little more than a second
  await page.evaluate(() => {
    const seen = { text: '', under: 0, gold: 0, late: 0 };
    Object.assign(window, { seen });
    const look = (): void => {
      const scene = !!document.querySelector('[data-testid="reveal"]');
      const paid = document.querySelector<HTMLElement>('.objective.is-paid');
      if (paid && scene) seen.under++;
      if (paid && !scene) {
        seen.gold ||= performance.now();
        seen.text = paid.textContent ?? '';
        seen.late = performance.now();
      }
      requestAnimationFrame(look);
    };
    look();
  });
  type Seen = { text: string; under: number; gold: number; late: number };
  const seen = (): Promise<Seen> => page.evaluate(() => ({ ...(window as unknown as { seen: Seen }).seen }));
  await press(page, 'upgrade-hammer');
  await expect(page.getByTestId('reveal')).toBeVisible();
  await page.waitForTimeout(2_000);
  expect((await seen()).gold).toBe(0);
  // a press during the forging only hurries it along
  await expect(async () => {
    await page.getByTestId('reveal-continue').click({ force: true, timeout: 500 });
    await expect(page.getByTestId('reveal')).toHaveCount(0, { timeout: 500 });
  }).toPass();
  await expect.poll(async () => (await seen()).text).toContain(goalFor(index, 2).title);
  await expect(page.locator('.objective.is-paid')).toHaveCount(0);
  const { under, gold, late } = await seen();
  expect(under).toBe(0);
  expect(late - gold, 'long enough to read').toBeGreaterThan(1_000);
  expect(errors).toEqual([]);
});

test('Now: the finished rows are the buttons, once each, and the list stands still', async ({ page }) => {
  const errors = await boot(page, waitingSave());
  await press(page, 'nav-goals');
  // one button for all of it: it names the sum, stamps first
  const stamps = String(QUEST_XP[0] + QUEST_XP[1]);
  await expect(page.getByTestId('goals-collect')).toHaveText(new RegExp(`^Collect ?${stamps}.+`));
  const at = (): Promise<number[]> => page.evaluate(() => [0, 1, 2].map((i) => document.querySelector<HTMLElement>(`[data-testid="goal-card-${i}"]`)!.offsetTop));
  const before = await at();
  await page.evaluate(() => document.querySelectorAll('[data-testid^="goal-card-"]').forEach((n) => Object.assign(n, { same: true })));

  await press(page, 'goal-claim-0');
  await expect.poll(async () => (await readSave(page)).goals[0]!.index).toBe(BIG + 3);
  await expect(page.locator('.gm-haul')).toHaveCount(0, { timeout: 4_000 });
  await expect(page.getByTestId('goals-collect')).toHaveText(new RegExp(`^Collect ?${stamps}$`));

  const [first] = questsFor(today(), () => false);
  const xp = (await readSave(page)).pass.xp;
  await press(page, `task-claim-${first!.id}`);
  await expect(page.getByTestId(`task-claim-${first!.id}`)).toHaveCount(0);
  await expect.poll(async () => (await readSave(page)).pass.xp).toBe(xp + QUEST_XP[0]);

  await press(page, 'goals-collect');
  await expect.poll(async () => (await readSave(page)).pass.xp).toBe(xp + QUEST_XP[0] + QUEST_XP[1]);
  await expect(page.getByTestId('goals-collect')).toHaveCount(0);
  expect(await at()).toEqual(before);
  expect(await page.evaluate(() => [...document.querySelectorAll('[data-testid^="goal-card-"]')].every((n) => (n as unknown as { same?: boolean }).same))).toBe(true);
  expect(errors).toEqual([]);
});

test('Pass: seven tiles or so, a chosen prize, one button for all that is ready', async ({ page }) => {
  const errors = await boot(page, waitingSave());
  await press(page, 'nav-goals');
  await page.getByTestId('goals-tab-pass').click(); // (waits until the page has slid in)
  await expect(page.getByTestId('pass-chosen')).toBeVisible();
  const tiles = page.locator('.ps-tile');
  expect(await tiles.count()).toBeLessThanOrEqual(9);
  // the far end of the shelf is built as it comes into sight, and what left it is gone
  await page.locator('.ps-shelf').evaluate((n) => {
    const scroller = [n, ...n.querySelectorAll('*')].find((e) => e.scrollWidth > e.clientWidth + 200) as HTMLElement;
    scroller.scrollLeft = scroller.scrollWidth;
  });
  await expect(page.getByTestId('pass-level-30')).toBeVisible();
  expect(await tiles.count()).toBeLessThanOrEqual(9);

  await press(page, 'pass-help');
  await expect(page.getByTestId('pass-note')).toContainText('Ends in');
  await press(page, 'pass-note-ok');
  await expect(page.getByTestId('pass-note')).toHaveCount(0);

  await press(page, 'pass-claim-all');
  await expect.poll(async () => [...(await readSave(page)).pass.claimed].sort()).toEqual([1, 2]);
  await expect(page.getByTestId('pass-claim-all')).toHaveCount(0);
  await expect(page.locator('.gm-haul')).toHaveCount(0, { timeout: 4_000 });
  expect(errors).toEqual([]);
});

test('Pass: the shelf begins at its left edge, and each of the first prizes can be chosen there', async ({ page }) => {
  const errors = await boot(page, { ...waitingSave(), pass: { ...waitingSave().pass!, xp: 0, claimed: [] } });
  await press(page, 'nav-goals');
  await page.getByTestId('goals-tab-pass').click();
  const chosen = page.getByTestId('pass-chosen');
  await expect(chosen).toContainText('3 gems');
  const shelf = (await page.locator('.ps-shelf').boundingBox())!;
  const first = (await page.getByTestId('pass-level-1').boundingBox())!;
  expect(first.x - shelf.x).toBeLessThan(40);
  for (const [level, words] of [[2, 'Double coins'], [1, '3 gems'], [3, '4 gems'], [2, 'Double coins'], [4, 'chest']] as const) {
    await page.getByTestId(`pass-level-${level}`).click();
    await expect(chosen).toContainText(words);
    await expect(page.getByTestId(`pass-level-${level}`)).toHaveClass(/is-middle/);
    await page.waitForTimeout(500); // (it stays chosen when the shelf has come to rest)
    await expect(chosen).toContainText(words);
  }
  expect(errors).toEqual([]);
});

test('the dock lights up for what can be collected, and rests after a visit', async ({ page }) => {
  await boot(page, waitingSave());
  const dot = (): Promise<string | null> => page.evaluate(() => (window as unknown as { __GEODE_DEBUG__: { ask(): { dock: string | null } } }).__GEODE_DEBUG__.ask().dock);
  await expect.poll(dot).toBe('goals');
  await press(page, 'nav-goals');
  await expect(page.getByTestId('goals-collect')).toBeVisible();
  await press(page, 'drawer-close');
  await page.waitForTimeout(700);
  expect(await dot()).not.toBe('goals');
});

test("Pip's egg: one tap takes it, and its card on the page does what the bar does", async ({ page }) => {
  const did = ['crack', 'power', 'perfect', 'streak', 'crystals', 'fortune', 'rare', 'level'].map((id) => `v8-did-${id}`);
  const errors = await boot(page, {
    tips: [NEW_GAME, LADDER, 'v7-show-goals', 'v7-show-map', 'v7-show-crystals', 'v7-show-fortune', 'v7-show-levels', 'v8-now-pip-0', ...did],
    totalCracks: 60, artisanLevel: 3, hammerLevel: 5,
  });
  const card = page.getByTestId('first-goal');
  const egg = (): Promise<number | undefined> => readSave(page).then((s) => s.buddies.eggs[0]?.rocks);
  await expect(page.getByTestId('goal-pill')).toContainText("Claim Pip's egg");
  await press(page, 'nav-goals');
  await expect(card).toContainText("Claim Pip's egg");
  await expect(card.locator('.gw-show i')).toHaveCount(1);
  await press(page, 'first-goal-go');
  // levels 2 and 3 in one hand, the egg among them; keys are explained while there is no Vault
  const hand = page.getByTestId('reveal');
  await expect(hand).toContainText('2 level rewards');
  await expect(hand.locator('.rw-tile.is-buddy img[src]')).toHaveCount(1);
  await expect(hand).toContainText('Keys open the Vault');
  await expect(hand).not.toContainText('skill point');
  await page.getByTestId('reveal-continue').click({ timeout: 9000 });
  await expect(hand).toHaveCount(0);
  await expect(page.getByTestId('goal-pill')).toContainText("Warm Pip's egg");

  // it warms: the page says how, and there is no hand that points at nothing
  await page.getByTestId('nav-goals').click(); // (waits until the reward page has faded)
  await expect(card).toContainText('Crack rocks to warm it');
  await expect(card.locator('.gw-show i')).toHaveCount(0);
  await press(page, 'first-goal-go');
  await expect(page.getByTestId('drawer')).toHaveCount(0);

  // it is ready: the same card hatches it
  await page.evaluate((key) => {
    const s = JSON.parse(localStorage.getItem(key)!) as SaveState;
    s.buddies.eggs[0]!.rocks = s.buddies.eggs[0]!.need;
    localStorage.setItem(key, JSON.stringify(s));
    window.addEventListener('pagehide', () => localStorage.setItem(key, JSON.stringify(s)));
  }, SAVE_KEY);
  await page.reload();
  await page.waitForFunction(() => (window as unknown as { __GEODE_DEBUG__?: GeodeDebug }).__GEODE_DEBUG__?.phase === 'IDLE');
  await expect(page.getByTestId('goal-pill')).toContainText('Hatch your egg');
  await press(page, 'nav-goals');
  await expect(card).toContainText("Hatch Pip's egg");
  await press(page, 'first-goal-go');
  await expect.poll(egg).toBeUndefined();
  expect((await readSave(page)).buddies.lead).toBe('pip');
  expect(errors).toEqual([]);
});

test('the next goal brings the picture of its own prize', async ({ page }) => {
  const kind = (i: number): string => goalFor(i, 3).rewards[0]!.kind;
  const next = Array.from({ length: 60 }, (_, i) => i).find((i) => i > BIG + 2 && kind(i) !== kind(BIG))!;
  // (a big goal waits to be collected; the small ones pay by themselves)
  await boot(page, { ...waitingSave(), nextGoalIndex: next });
  const picture = (): Promise<string> => page.locator('[data-testid="goal-card-0"] .gw-prize > span').innerHTML();
  await press(page, 'nav-goals');
  const before = await picture();
  await press(page, 'goal-claim-0');
  await expect.poll(async () => (await readSave(page)).goals[0]!.index).toBe(next);
  await expect.poll(picture).not.toBe(before);
  // the same as on a page that opens with this goal
  const turned = await picture();
  await page.reload();
  await page.waitForFunction(() => (window as unknown as { __GEODE_DEBUG__?: GeodeDebug }).__GEODE_DEBUG__?.phase === 'IDLE');
  await press(page, 'nav-goals');
  await expect.poll(picture).toBe(turned);
});
