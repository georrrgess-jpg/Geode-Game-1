/**
 * The part "Skins" of the hammer room: find a skin, try it, use it.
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

async function open(page: Page, vault: Partial<SaveState['vault']> = {}, stay = false): Promise<void> {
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
  // the skins live in the hammer room, and the Vault leads there
  if (!stay) await page.getByTestId('vault-skins-btn').click();
}
const vaultOf = (page: Page): Promise<SaveState['vault']> =>
  page.evaluate((key) => (JSON.parse(localStorage.getItem(key)!) as SaveState).vault, SAVE_KEY);
/** Choose which skins the list shows: the first chip goes from the owned ones to all, a rarity has a chip of its own. */
const show = async (page: Page, which: 'owned' | 'all'): Promise<void> => {
  const chip = page.getByTestId('vault-filter-own');
  const words = which === 'owned' ? 'Owned' : 'All';
  for (let i = 0; i < 2 && !((await chip.textContent())!.startsWith(words) && await chip.getAttribute('aria-pressed') === 'true'); i++) await chip.click();
  await expect(chip).toContainText(words);
};
const listHeight = (page: Page): Promise<number> => page.getByTestId('vault-grid').evaluate((l) => l.scrollHeight);

test('the Vault leads to the skins, and two taps put another one to use', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('vault-page-skins')).toBeVisible();
  await page.getByTestId('vault-card-phoenix').click();
  await expect(page.getByTestId('vault-selected')).toHaveText('Phoenix Forge');
  // it stands on the stage at once, in the light of its rarity, before it is put on
  await expect(page.locator('.ar-light')).toHaveClass(/r-legendary/);
  await expect(page.locator('.ar-stage .hs-art')).toHaveAttribute('aria-label', /Phoenix Forge/);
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
  const cards = page.getByTestId('vault-grid').locator('.ar-card:not(.is-plain)');
  const which = page.getByTestId('vault-filter-own');
  await expect(cards).toHaveCount(Object.keys(OWNED).length);
  await expect(which).toContainText('Owned');
  // a rarity shows all of its skins, the ones owned first; a second tap leads back
  const legendary = page.getByTestId('vault-jump-legendary');
  await legendary.click();
  await expect(legendary).toHaveAttribute('aria-pressed', 'true');
  await expect(which).toHaveAttribute('aria-pressed', 'false');
  expect(await cards.evaluateAll((all) => all.every((c) => c.classList.contains('r-legendary')) && all.map((c) => c.classList.contains('is-locked')).join().replace(/^(false,?)+(true,?)*$/, 'sorted'))).toBe('sorted');
  await legendary.click();
  await expect(cards).toHaveCount(Object.keys(OWNED).length);
  await show(page, 'all');
  await expect(cards).toHaveCount(72);
  await page.waitForTimeout(400);
  await page.getByTestId('drawer-close').click();
  await expect(page.getByTestId('vault-page-skins')).toBeHidden();
  await page.reload();
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await page.getByTestId('shop-btn').click();
  await page.getByTestId('armory-tab-skins').click();
  await expect(which).toContainText('All');
});

for (const [width, height] of [[390, 745], [320, 568]] as const) {
  test(`every rarity has its own chip, and nothing changes its size, at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, { worn: 'phoenix' });
    await show(page, 'all');
    const sizes = (): Promise<string> => page.evaluate(() => ['.ar-stage', '.ar-nameplate', '.ar-chips', '.ar-list'].map((q) => {
      const b = document.querySelector(q)!.getBoundingClientRect();
      return `${b.top} ${b.height}`;
    }).join());
    const before = await sizes();
    for (const rarity of ['common', 'epic', 'primordial', 'rare', 'celestial', 'legendary']) {
      const chip = page.getByTestId(`vault-jump-${rarity}`);
      await chip.click();
      await expect(chip).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.ar-chip[aria-pressed="true"]')).toHaveCount(1);
      expect(await page.locator('.ar-list .ar-card').evaluateAll((all, r) => all.length > 0 && all.every((c) => c.classList.contains(`r-${r}`)), rarity)).toBe(true);
      expect(await page.getByTestId('vault-grid').evaluate((l) => l.scrollTop)).toBe(0);
      expect(await sizes()).toBe(before);
    }
    // the other part of the page has the same stage
    await page.getByTestId('armory-tab-hammers').click();
    expect((await sizes()).split(',').slice(0, 2)).toEqual(before.split(',').slice(0, 2));
  });
}

for (const [width, height] of [[390, 745], [320, 568]] as const) {
  test(`every card says its whole name, and the worn one is the first, at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, { worn: 'rubberduck' });
    for (const which of ['owned', 'all'] as const) {
      await show(page, which);
      expect(await page.locator('.ar-grid .ar-plate > *').evaluateAll((all) => all
        .filter((e) => {
          // not scrollWidth: it is rounded, and a name is cut for a fraction of a pixel
          const text = document.createRange();
          text.selectNodeContents(e);
          const [t, p] = [text.getBoundingClientRect(), e.parentElement!.getBoundingClientRect()];
          return !e.childNodes.length || t.width > p.width - 4 || t.top < p.top || t.bottom > p.bottom + 0.5;
        })
        .map((e) => e.textContent))).toEqual([]);
      await expect(page.locator('.ar-list .ar-card').first()).toHaveAttribute('data-testid', 'vault-card-rubberduck');
      await expect(page.getByTestId('vault-card-plain')).toBeVisible();
    }
  });
}

test('only cards in sight carry a moving light', async ({ page }) => {
  await open(page);
  await show(page, 'all');
  await page.getByTestId('vault-grid').evaluate((list) => (list.scrollTop = 900));
  await page.waitForTimeout(400);
  const lit = await page.evaluate(() => document.getAnimations()
    .map((a) => (a.effect as KeyframeEffect).target?.closest('.ar-card')).filter((card) => !!card)
    .map((card) => card!.classList.contains('is-near')));
  expect(lit.every(Boolean)).toBe(true);
});

test('a missing skin says how to get it, and a note goes with the next tap', async ({ page }) => {
  await open(page, { owned: { titanfist: 1, cobbler: 1 }, worn: null });
  await page.getByTestId('vault-jump-celestial').click();
  const missing = page.locator('.ar-card.is-locked');
  expect(await missing.count()).toBeGreaterThan(3);
  expect(await missing.locator('small').evaluateAll((all) => all.every((s) => s.textContent!.trim().length > 5))).toBe(true);
  // out of dust: the button says so in a note, until the next tap of any kind
  const note = page.getByTestId('vault-note');
  for (const next of ['vault-jump-epic', 'vault-filter-own', 'vault-line']) {
    await page.getByTestId('vault-jump-epic').click();
    await page.locator('.ar-card.is-locked').first().click();
    await page.getByTestId('vault-craft').click({ force: true }); // it is marked as not to be had, and can be tapped
    await expect(note).toHaveText(/Copies of skins/, { timeout: 1000 });
    await page.getByTestId(next).click();
    await expect(note).toBeEmpty({ timeout: 800 });
  }
  // a skin won by a feat stands among the others of its rarity, and is worn like them
  await show(page, 'owned');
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
  await show(page, 'all');
  await page.getByTestId('vault-card-dragonkiln').click();
  await page.getByTestId('vault-try').click();
  await expect(page.locator('.ar-stage')).toHaveClass(/is-trying/);
  await expect(page.locator('.ar-stage')).not.toHaveClass(/is-trying/, { timeout: 15_000 });
  await expect(page.getByTestId('vault-craft')).toContainText('dust short');
  await page.getByTestId('vault-pin').click();
  expect((await vaultOf(page)).pinned).toBe('dragonkiln');
  await page.getByTestId('vault-card-worldtree').click();
  await page.getByTestId('vault-heart').click();
  expect((await vaultOf(page)).favourites).toEqual(['worldtree']);
  // trying is not wearing
  expect((await vaultOf(page)).worn).toBeNull();
  await page.getByTestId('drawer-close').click();
  await page.getByTestId('vault-btn').click();
  await expect(page.getByTestId('vault-goal')).toContainText('Dragon Kiln');
});

test('using a skin is a blow on the stand, and trying one clears the stage', async ({ page }) => {
  await open(page);
  const stage = page.locator('.ar-stage');
  await page.getByTestId('vault-card-worldtree').click();
  await page.getByTestId('vault-wear').click();
  await expect(page.getByTestId('vault-in-use')).toBeVisible();
  await page.getByTestId('vault-try').click();
  await expect(stage).toHaveClass(/is-trying/);
  await expect(page.locator('.ar-tools')).toHaveCSS('opacity', '0');
  await page.getByTestId('vault-card-phoenix').click();
  await expect(stage).not.toHaveClass(/is-trying/);
  await expect(page.locator('.ar-tools')).toHaveCSS('opacity', '1');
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
  test(`the Vault and its skins fit at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, { keys: 12, keysEarned: 12, dust: 2900, dustEarned: 2900, worn: 'phoenix', pinned: 'aurora' }, true);
    await page.waitForTimeout(400);
    await expectClean(page, 'open', { required: ['vault-close', 'vault-open-1', 'vault-skins-btn', 'vault-odds-btn', 'vault-keys-btn'] });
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
    await page.getByTestId('vault-skins-btn').click();
    await page.waitForTimeout(900);
    await expectClean(page, 'owned', { required: ['vault-try', 'vault-heart', 'vault-filter-own', 'vault-jump-primordial', 'vault-jump-common'] });
    await show(page, 'all');
    for (const id of ['crystalorgan', 'sapphiretide', 'titanfist', 'starheart', 'worldheart']) {
      await page.getByTestId(`vault-card-${id}`).evaluate((c: HTMLElement) => c.click());
      await page.waitForTimeout(200);
      await expectClean(page, id, { required: ['vault-try'] });
      // nothing written on the plate may leave it, and the name and the button keep clear of each other
      const out = await page.evaluate(() => {
        const box = document.querySelector('.ar-nameplate')!.getBoundingClientRect();
        const parts = [...document.querySelectorAll('.ar-side.is-skins :is(h2, .ar-sub, .ar-act > *)')].map((n) => {
          const text = document.createRange();
          text.selectNodeContents(n);
          return n.closest('.ar-act') ? n.getBoundingClientRect() : text.getBoundingClientRect();
        }).filter((r) => r.height > 0);
        const act = parts.length > 2 ? parts[2]! : null;
        return parts.filter((r) => r.bottom > box.bottom || r.right > box.right + 1 || r.top < box.top || (act && r !== act && r.right > act.left)).length;
      });
      expect(out, id).toBe(0);
    }
    await page.getByTestId('armory-tab-hammers').click();
    await page.waitForTimeout(300);
    await expectClean(page, 'hammers', { required: ['armory-tab-skins', 'vault-try', 'hammer-action'] });
  });
}
