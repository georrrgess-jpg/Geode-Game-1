/** The hammer page: one page without scrolling, ten hammers on the rack, one on the stand. */
import { expect, test, type Page } from '@playwright/test';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import type { SaveState } from '../../src/shared/types';

const IDS = ['standard', 'magnet', 'guard', 'fever', 'prism', 'lucky', 'cosmic'];
const SIZES = [[320, 568], [375, 667], [390, 745], [390, 844], [430, 932], [844, 390], [1280, 800]] as const;
/** The local calendar day, as the save writes it: today's gift is already taken. */
const today = (d = new Date()): string => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
const RICH: Partial<SaveState> = {
  tutorial: 999, dailyLast: today(), dailyCount: 6, gems: 9000, coins: 9e6, lifetimeCoins: 9e7, hammerLevel: 34, unlockedTier: 4, selectedTier: 4, artisanLevel: 19,
  claimedLevels: Array.from({ length: 18 }, (_, i) => i + 2), totalCracks: 1700, rockCount: 1700, tierCracks: [400, 450, 500, 350],
  ownedHammers: ['magnet', 'guard'], equippedHammer: 'magnet', tips: ['vault-intro'],
};
const NEW: Partial<SaveState> = { tutorial: 999, dailyLast: today(), dailyCount: 6, tips: ['vault-intro'] };

const problems: string[] = [];
test.beforeEach(({ page }) => {
  problems.length = 0;
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text());
  });
});
test.afterEach(() => expect(problems).toEqual([]));

async function shop(page: Page, over: Partial<SaveState>): Promise<void> {
  await page.addInitScript(([key, save]) => {
    window.__SKIP_INTRO__ = true;
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem(key!, save!);
    }
  }, [SAVE_KEY, JSON.stringify({ ...defaultSave(), ...over })]);
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForTimeout(700);
  await page.getByTestId('shop-btn').click();
  await expect(page.getByTestId('hammer-card-standard')).toBeVisible();
  await page.waitForTimeout(600);
}

for (const [width, height] of SIZES) {
  test(`one page, nothing cut or on top of another at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const id of ['magnet', 'standard', 'cosmic', 'guard']) {
      if (id === 'magnet') await shop(page, RICH);
      else await page.getByTestId(`hammer-card-${id}`).click();
      await page.waitForTimeout(400);
      const bad = await page.evaluate(() => {
        const out: string[] = [];
        const body = document.querySelector<HTMLElement>('.sheet-body.hs')!;
        const all = body.getBoundingClientRect();
        if (body.scrollHeight > body.clientHeight + 1 || body.scrollWidth > body.clientWidth + 1) out.push('scrolls');
        if (all.bottom > innerHeight + 1) out.push('runs off the screen');
        const parts = [...body.children].filter((e) => /hs-(stage|name|facts|rack|act)\b/.test(e.className));
        if (parts.length !== 5) out.push(`parts ${parts.length}`);
        const boxes = parts.map((e) => [e.className, e.getBoundingClientRect()] as const);
        boxes.forEach(([a, p], i) => {
          if (p.bottom > all.bottom + 1 || p.right > all.right + 1 || p.height < 20) out.push(`${a} is cut`);
          boxes.slice(i + 1).forEach(([b, q]) => {
            if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) out.push(`${a} on ${b}`);
          });
        });
        const cards = [...body.querySelectorAll('[data-testid^="hammer-card-"]')];
        if (cards.length !== 10) out.push(`${cards.length} hammers`);
        for (const e of [...cards, ...body.querySelectorAll('.hs-act button')]) {
          const r = e.getBoundingClientRect();
          if (r.width < 44 || r.height < 44) out.push(`${(e as HTMLElement).dataset.testid} ${r.width}x${r.height}`);
        }
        // no text runs out of its own part
        for (const [name, box] of boxes) {
          const range = document.createRange();
          for (const e of document.querySelector(`.${name.split(' ')[0]}`)!.querySelectorAll('*')) {
            for (const n of e.childNodes) {
              if (n.nodeType !== 3 || !n.textContent!.trim()) continue;
              range.selectNodeContents(n);
              const r = range.getBoundingClientRect();
              if (r.width && (r.right > box.right + 1 || r.left < box.left - 1 || r.bottom > box.bottom + 2)) out.push(`"${n.textContent}" runs out of ${name}`);
            }
          }
        }
        return out;
      });
      expect(bad, id).toEqual([]);
    }
  });
}

test('at most 18 pieces of text, all prices included', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 745 });
  await shop(page, NEW);
  const texts = await page.evaluate(() => {
    const seen: string[] = [];
    const range = document.createRange();
    const walk = document.createTreeWalker(document.querySelector('.sheet-body.hs')!.parentElement!, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      range.selectNodeContents(walk.currentNode);
      const e = walk.currentNode.parentElement!;
      const box = range.getBoundingClientRect();
      if (walk.currentNode.textContent!.trim() && box.width > 1 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) seen.push(walk.currentNode.textContent!);
    }
    return seen;
  });
  expect(texts.length, texts.join(' | ')).toBeLessThanOrEqual(18);
});

test('looking at another hammer changes only words and one cell', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 745 });
  await shop(page, RICH);
  await page.evaluate(() => {
    const w = window as unknown as { __cells: Element[]; __added: number };
    w.__cells = [...document.querySelectorAll('[data-testid^="hammer-card-"], .sheet-body.hs canvas')];
    w.__added = 0;
    new MutationObserver((l) => l.forEach((m) => (w.__added += m.addedNodes.length))).observe(document.querySelector('.hs-rack')!, { childList: true, subtree: true });
  });
  for (const id of IDS) await page.getByTestId(`hammer-card-${id}`).click();
  const after = await page.evaluate(() => {
    const w = window as unknown as { __cells: Element[]; __added: number };
    return { kept: w.__cells.every((e) => e.isConnected), added: w.__added };
  });
  expect(after.kept).toBe(true);
  expect(after.added).toBe(0);
  await expect(page.locator('.hs-name')).toContainText('Cosmic Breaker');
});

test('buy, equip and forge a hammer', async ({ page }) => {
  await shop(page, RICH);
  const state = (): Promise<{ gems: number; hand: string; owned: string[] }> => page.evaluate((key) => {
    const s = JSON.parse(localStorage.getItem(key)!) as SaveState;
    return { gems: s.gems, hand: s.equippedHammer, owned: s.ownedHammers };
  }, SAVE_KEY);
  const action = page.getByTestId('hammer-action');

  await page.getByTestId('hammer-card-fever').click();
  await expect(action).toContainText('Buy');
  await action.click();
  await expect(page.getByTestId('reveal')).toBeVisible();
  await page.waitForTimeout(3200);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByTestId('reveal')).toHaveCount(0);
  await expect.poll(async () => (await state()).owned).toContain('fever');
  expect((await state()).hand).toBe('fever');
  expect((await state()).gems).toBe(7800);

  await page.getByTestId('hammer-card-magnet').click();
  await expect(action).toContainText('Equip');
  await action.click();
  await expect.poll(async () => (await state()).hand).toBe('magnet');

  await expect(action).toContainText('Forge step 1');
  await action.click();
  await page.waitForTimeout(2400);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect.poll(async () => (await state()).gems).toBe(6800);
  await expect(action).toContainText('Forge step 2');
});

test('a hammer out of reach says what it takes', async ({ page }) => {
  await shop(page, NEW);
  const action = page.getByTestId('hammer-action');
  await page.getByTestId('hammer-card-guard').click();
  await expect(action).toContainText('more gems');
  await action.click();
  await expect(page.getByTestId('hammer-goals')).toBeVisible();
  await page.getByTestId('hammer-notes-close').click();
  await expect(page.getByTestId('hammer-goals')).toBeHidden();
  await page.locator('[data-testid^="hammer-card-"]').last().click();
  await expect(action).toContainText('Reach Deep Dig floor');
});

test('dragging turns the hammer, a swipe takes the next one', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 745 });
  await shop(page, RICH);
  const stage = (await page.locator('.hs-stage').boundingBox())!;
  const y = stage.y + stage.height / 2;
  // slowly: it only turns, and swings back
  await page.mouse.move(280, y);
  await page.mouse.down();
  await page.mouse.move(160, y, { steps: 4 });
  await page.waitForTimeout(600);
  await page.mouse.up();
  await expect(page.locator('.hs-name')).toContainText('Magnet Mallet');
  await page.mouse.move(280, y);
  await page.mouse.down();
  await page.mouse.move(160, y, { steps: 2 });
  await page.mouse.up();
  await expect(page.locator('.hs-name')).toContainText('Streak-Guard');
});
