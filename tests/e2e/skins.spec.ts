/**
 * The cabinet "My skins": find a skin, try it, use it.
 *   npx playwright test skins
 */
import { expect, test, type Page } from '@playwright/test';
import { TUTORIAL_DONE } from '../../src/game/balance';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import type { SaveState } from '../../src/shared/types';
import { expectClean } from './audit';

const OWNED = { phoenix: 2, amethyst: 1, jadelion: 3, coralcrown: 1, rubberduck: 5, cobbler: 1, worldtree: 1 };
const today = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function open(page: Page, vault: Partial<SaveState['vault']> = {}): Promise<void> {
  const base = defaultSave();
  const save = {
    ...base, tutorial: TUTORIAL_DONE, dailyLast: today(), tips: ['vault-intro'],
    vault: { ...base.vault, opens: 9, seed: 7, gifted: true, owned: OWNED, seen: Object.keys(OWNED), ...vault },
  };
  await page.addInitScript(([key, value]) => {
    window.__SKIP_INTRO__ = true;
    if (!sessionStorage.getItem('e2e-seeded')) {
      sessionStorage.setItem('e2e-seeded', '1');
      localStorage.setItem(key!, value!);
    }
  }, [SAVE_KEY, JSON.stringify(save)]);
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await page.evaluate(() => document.fonts.ready.then(() => 0));
  await page.getByTestId('vault-btn').click();
  // the tests without a key are about the skins: their button stands beside the door
  if (!vault.keys) await page.getByTestId('vault-tab-skins').click();
}
const vaultOf = (page: Page): Promise<SaveState['vault']> =>
  page.evaluate((key) => (JSON.parse(localStorage.getItem(key)!) as SaveState).vault, SAVE_KEY);
/** Choose which skins the cabinet shows: the button before the gems asks, the row answers. */
const show = async (page: Page, which: 'owned' | 'all' | 'missing'): Promise<void> => {
  await page.getByTestId('vault-filter-own').click();
  await page.getByTestId(`vault-filter-${which}`).click();
};
const listHeight = (page: Page): Promise<number> => page.getByTestId('vault-grid').evaluate((l) => l.scrollHeight);

test('the button beside the door leads to the skins, and three taps put another one to use', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('vault-page-skins')).toBeVisible();
  await page.getByTestId('vault-card-phoenix').click();
  await expect(page.getByTestId('vault-selected')).toHaveText('Phoenix Forge');
  await page.getByTestId('vault-wear').click();
  await expect(page.getByTestId('vault-in-use')).toBeVisible();
  expect((await vaultOf(page)).worn).toBe('phoenix');
  // the plain hammer is a card like the others, and a second tap is as good as the button
  await page.getByTestId('vault-card-plain').click();
  await page.getByTestId('vault-card-plain').click();
  await expect(page.getByTestId('vault-in-use')).toBeVisible();
  expect((await vaultOf(page)).worn).toBeNull();
});

test('the filters show what they say, and are remembered', async ({ page }) => {
  await open(page);
  const cards = page.getByTestId('vault-grid').locator('.vk-card:not(.is-plain)');
  const which = page.getByTestId('vault-filter-own');
  await expect(cards).toHaveCount(Object.keys(OWNED).length);
  await expect(which).toContainText('Owned');
  await show(page, 'missing');
  await expect(page.getByTestId('vault-card-phoenix')).toBeHidden();
  await show(page, 'all');
  await which.click();
  await expect(page.getByTestId('vault-filter-all')).toHaveAttribute('aria-pressed', 'true');
  // the one that is on already only closes the row
  await page.getByTestId('vault-filter-all').click();
  await expect(which).toContainText('All');
  await page.waitForTimeout(400);
  await page.getByTestId('vault-close').click();
  await expect(page.getByTestId('vault-page-skins')).toBeHidden();
  await page.getByTestId('vault-btn').click();
  await page.getByTestId('vault-tab-skins').click();
  await expect(which).toContainText('All');
});

for (const [width, height] of [[390, 745], [320, 568]] as const) {
  test(`every gem leads to its own shelf, and nothing changes its size, at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    await show(page, 'all');
    const list = page.getByTestId('vault-grid');
    const sizes = (): Promise<string> => page.evaluate(() => ['.vk-stage', '.vk-filter', '.vk-list'].map((q) => {
      const b = document.querySelector(q)!.getBoundingClientRect();
      return `${b.top} ${b.height}`;
    }).join());
    const before = await sizes();
    for (const rarity of ['common', 'epic', 'primordial', 'rare', 'celestial', 'legendary']) {
      const gem = page.getByTestId(`vault-jump-${rarity}`);
      await gem.click();
      await page.waitForTimeout(120);
      await expect(gem).toHaveAttribute('aria-current', 'true');
      await expect(page.locator('.vk-gem[aria-current="true"]')).toHaveCount(1);
      // at the upper edge, or the list has come to its end
      const off = await list.evaluate((l, r) => {
        const part = l.querySelector(`section.r-${r}`)!.getBoundingClientRect().top - l.getBoundingClientRect().top;
        return l.scrollTop + l.clientHeight >= l.scrollHeight - 2 && part > 0 && part < l.clientHeight ? 0 : Math.abs(part);
      }, rarity);
      expect(off, rarity).toBeLessThanOrEqual(1.5);
      expect(await sizes()).toBe(before);
    }
    // a finger that scrolls on takes the light along
    await list.dispatchEvent('pointerdown');
    await list.evaluate((l) => (l.scrollTop = l.querySelector<HTMLElement>('section.r-epic')!.offsetTop + 20));
    await expect(page.getByTestId('vault-jump-epic')).toHaveAttribute('aria-current', 'true');
  });
}

for (const [width, height] of [[390, 745], [320, 568]] as const) {
  test(`every card says its whole name, and the plain hammer stands at hand, at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    for (const tab of ['owned', 'all', 'missing'] as const) {
      await show(page, tab);
      expect(await page.locator('.vk-grid .vk-name').evaluateAll((all) => all
        .filter((e) => {
          // not scrollWidth: it is rounded, and a name is cut for a fraction of a pixel
          const text = document.createRange();
          text.selectNodeContents(e);
          return (e as HTMLElement).offsetParent && (!e.textContent || text.getBoundingClientRect().width > e.getBoundingClientRect().width);
        })
        .map((e) => e.textContent))).toEqual([]);
      await expect(page.locator('.vk-grid:not(.is-hand) > .is-plain')).toHaveCount(0);
    }
  });
}

test('the gem of a rarity that stands wholly at hand leads there, and a note goes with the next tap', async ({ page }) => {
  await open(page, { owned: { phoenix: 1, amethyst: 1, cobbler: 1 }, worn: 'phoenix', favourites: ['amethyst'] });
  const note = page.getByTestId('vault-note');
  const list = page.getByTestId('vault-grid');
  for (const rarity of ['legendary', 'epic']) {
    const gem = page.getByTestId(`vault-jump-${rarity}`);
    await expect(gem).toHaveAttribute('aria-disabled', 'false');
    await gem.click();
    await expect(gem).toHaveAttribute('aria-current', 'true');
    await expect(note).toBeEmpty();
    expect(await list.evaluate((l) => l.scrollTop)).toBe(0);
  }
  // one that is really not there says so, until the next tap of any kind
  const says = async (): Promise<void> => {
    await page.getByTestId('vault-jump-celestial').click({ force: true }); // it is marked as not to be had, and can be tapped
    await expect(note).toHaveText('No Celestial skin yet.', { timeout: 1000 });
  };
  for (const next of ['vault-jump-epic', 'vault-card-amethyst', 'vault-filter-own']) {
    await says();
    await page.getByTestId(next).click();
    await expect(note).toBeEmpty({ timeout: 800 });
  }
});

test('the only skin of its rarity may be a feat', async ({ page }) => {
  await open(page, { owned: { titanfist: 1, cobbler: 1 }, worn: null });
  const rarity = await page.getByTestId('vault-card-titanfist').evaluate((c) => /r-(\w+)/.exec(c.className)![1]);
  await page.getByTestId(`vault-jump-${rarity}`).click();
  await expect(page.getByTestId('vault-note')).toBeEmpty();
  await expect(page.getByTestId('vault-card-titanfist')).toBeInViewport();
});

test('the cabinet never grows, jumps or slides sideways', async ({ page }) => {
  await open(page);
  await show(page, 'all');
  const list = page.getByTestId('vault-grid');
  const whole = await listHeight(page);
  for (const to of [0.2, 0.5, 0.8, 1, 0.6, 0.3, 0]) {
    await list.evaluate((l, k) => (l.scrollTop = k * l.scrollHeight), to);
    await page.waitForTimeout(80);
    expect(await listHeight(page)).toBe(whole);
  }
  await list.evaluate((l) => (l.scrollTop = 300));
  const at = await list.evaluate((l) => l.scrollTop);
  await page.getByTestId('vault-card-jadelion').evaluate((c: HTMLElement) => c.click()); // tapped where it is
  expect(await listHeight(page)).toBe(whole);
  expect(await list.evaluate((l) => l.scrollTop)).toBe(at);
  expect(await list.evaluate((l) => { l.scrollLeft = 50; return l.scrollLeft; })).toBe(0);
});

test('a missing skin can be tried and made the dust goal; a heart marks one that is owned', async ({ page }) => {
  await open(page, { keys: 1, keysEarned: 1, dust: 100, dustEarned: 100 });
  await page.getByTestId('vault-tab-skins').click();
  await show(page, 'all');
  await page.getByTestId('vault-card-dragonkiln').click();
  await page.getByTestId('vault-try').click();
  await expect(page.locator('.vk-stage')).toHaveClass(/is-trying/);
  await expect(page.locator('.vk-stage')).not.toHaveClass(/is-trying/, { timeout: 15_000 });
  await expect(page.getByTestId('vault-craft')).toContainText('dust short');
  await page.getByTestId('vault-pin').click();
  expect((await vaultOf(page)).pinned).toBe('dragonkiln');
  await page.getByTestId('vault-card-worldtree').click();
  await page.getByTestId('vault-heart').click();
  expect((await vaultOf(page)).favourites).toEqual(['worldtree']);
  // trying is not wearing
  expect((await vaultOf(page)).worn).toBeNull();
  await page.getByTestId('vault-tab-open').click();
  await expect(page.getByTestId('vault-goal')).toContainText('Dragon Kiln');
});

test('using a skin clears the stage for its blow, and the words come back', async ({ page }) => {
  await open(page);
  const stage = page.locator('.vk-stage');
  await page.getByTestId('vault-card-worldtree').click();
  await page.getByTestId('vault-wear').click();
  await expect(stage).toHaveClass(/is-trying/);
  await expect(stage).not.toHaveClass(/is-trying/);
  await expect(page.locator('.vk-words')).toHaveCSS('opacity', '1');
  // another skin in the middle of a blow: its own words are there at once
  await page.getByTestId('vault-try').click();
  await page.getByTestId('vault-card-cobbler').click();
  await expect(stage).not.toHaveClass(/is-trying/, { timeout: 1000 });
  await expect(page.getByTestId('vault-selected')).toHaveText("Cobbler's Boot");
});

test('its opening can be seen again, for nothing', async ({ page }) => {
  await open(page);
  const before = await vaultOf(page);
  await page.getByTestId('vault-card-cobbler').click();
  await page.getByTestId('vault-replay').click();
  await expect(page.getByTestId('vault-opening')).toBeVisible();
  await page.getByTestId('vault-done').click({ timeout: 20_000 });
  await expect(page.getByTestId('vault-opening')).toBeHidden();
  await expect(page.getByTestId('vault-selected')).toBeVisible();
  const after = await vaultOf(page);
  expect([after.keys, after.owned, after.dust]).toEqual([before.keys, before.owned, before.dust]);
});

for (const [width, height] of [[320, 568], [375, 667], [390, 745], [390, 844], [430, 932], [844, 390], [1280, 800]] as const) {
  test(`both tabs fit at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, { keys: 12, keysEarned: 12, dust: 2900, dustEarned: 2900, worn: 'phoenix', pinned: 'aurora' });
    await page.waitForTimeout(400);
    await expectClean(page, 'open', { required: ['vault-close', 'vault-open-1', 'vault-odds-btn', 'vault-keys-btn'] });
    // the odds are in sight without scrolling, a dust goal and ten keys or not
    for (const facts of ['vault-odds-btn', 'vault-keys-btn']) {
      const box = (await page.getByTestId(facts).boundingBox())!;
      expect(box.y + box.height, facts).toBeLessThanOrEqual(height);
    }
    for (const facts of ['vault-odds', 'vault-keys']) {
      await page.getByTestId(`${facts}-btn`).click();
      await page.waitForTimeout(300);
      await expectClean(page, facts, { required: [`${facts}-card-ok`] });
      // its border is 6 px of shadow, so that much stays free
      const card = (await page.locator('.vi-card').boundingBox())!;
      expect(card.x, facts).toBeGreaterThanOrEqual(6);
      expect(card.x + card.width, facts).toBeLessThanOrEqual(width - 6);
      expect(await page.locator('.vi-card .vq').evaluate((q) => q.scrollWidth - q.clientWidth), facts).toBeLessThanOrEqual(0);
      await page.getByTestId(`${facts}-card-ok`).click();
    }
    await page.getByTestId('vault-tab-skins').click();
    await page.waitForTimeout(300);
    await expectClean(page, 'owned', { required: ['vault-try', 'vault-heart', 'vault-filter-own', 'vault-jump-primordial', 'vault-jump-common'] });
    await show(page, 'all');
    for (const id of ['crystalorgan', 'sapphiretide', 'titanfist', 'starheart', 'worldheart']) {
      await page.getByTestId(`vault-card-${id}`).evaluate((c: HTMLElement) => c.click());
      await page.waitForTimeout(200);
      await expectClean(page, id, { required: ['vault-try'] });
      // nothing written on the stage may leave it
      const out = await page.evaluate(() => {
        const box = document.querySelector('.vk-stage')!.getBoundingClientRect();
        const parts = [...document.querySelectorAll('.vk-words > *')].map((n) => n.getBoundingClientRect()).filter((r) => r.height > 0);
        return parts.filter((r, i) => r.bottom > box.bottom || r.right > box.right + 1 || r.top < box.top || (i > 0 && r.top < parts[i - 1]!.bottom - 2)).length;
      });
      expect(out, id).toBe(0);
    }
    await page.getByTestId('vault-filter-own').click();
    await expectClean(page, 'which skins', { required: ['vault-filter-owned', 'vault-filter-all', 'vault-filter-missing'] });
  });
}
