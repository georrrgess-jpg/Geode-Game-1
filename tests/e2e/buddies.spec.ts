/** The buddies' page, the egg on the nest and the hatching, at the sizes where something could be cut. */
import { expect, test, type Page } from '@playwright/test';
import { BUDDIES } from '../../src/buddy/roster';
import { getTier } from '../../src/data/catalog';
import { TUTORIAL_DONE } from '../../src/game/balance';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';

const today = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const FIVE = ['pip', 'sprocket', 'golem', 'sprite', 'automaton'];
/** With everybody at home, an egg can only hold a copy. */
const everybody = (rocks: number): object => Object.fromEntries(BUDDIES.map((b) => [b.id, { rocks, seen: true }]));

async function boot(page: Page, buddies: object, size: [number, number] = [390, 745], more: object = {}): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.setViewportSize({ width: size[0], height: size[1] });
  const save = {
    ...defaultSave(), tutorial: TUTORIAL_DONE, coins: 9e6, chiselLevel: 22, hammerLevel: 40, luckLevel: 20, unlockedTier: 6, selectedTier: 5,
    artisanLevel: 30, claimedLevels: Array.from({ length: 29 }, (_, i) => i + 2), totalCracks: 4000, rockCount: 4000, lastSeen: Date.now(), dailyLast: today(), dailyCount: 6,
    buddies: { lead: 'pip', helpers: [], owned: { pip: { rocks: 320, seen: true } }, eggs: [], meter: 257, laid: 3, sinceEpic: 3, seed: 7, feats: [], given: ['welcome'], firstDone: true, wears: null, ...buddies },
    ...more,
  };
  await page.addInitScript(([key, raw]) => {
    window.__SKIP_INTRO__ = true;
    localStorage.setItem(key!, raw!); // booted again in one test, the last save wins
  }, [SAVE_KEY, JSON.stringify(save)]);
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await page.waitForTimeout(700);
  return errors;
}
const ready = (holds: string): object => ({ eggs: [{ n: 4, kind: 'workshop', holds, rocks: 60, need: 60 }] });
const press = (page: Page, id: string): Promise<void> => page.getByTestId(id).evaluate((n) => (n as HTMLElement).click());
const toPage = async (page: Page): Promise<void> => {
  await press(page, 'upgrade-info-chisel');
  await expect(page.locator('.sheet-buddies')).toBeVisible();
  await page.waitForTimeout(500);
};
/** Whether a canvas has anything painted in its outermost column of pixels, left or right. */
const edges = (page: Page, canvas: string): Promise<boolean> => page.locator(canvas).evaluate((n) => {
  const c = n as HTMLCanvasElement;
  const ctx = c.getContext('2d')!;
  for (const x of [0, c.width - 1]) {
    const d = ctx.getImageData(x, 0, 1, c.height).data;
    for (let i = 3; i < d.length; i += 4) if (d[i]! > 24) return true;
  }
  return false;
});

test('a tap chooses, a second one takes him to the bench, a helper finds his place', async ({ page }) => {
  const errors = await boot(page, { owned: Object.fromEntries(FIVE.map((id, i) => [id, { rocks: i * 400, seen: i > 0 }])) });
  await toPage(page);
  await expect(page.getByTestId('buddy-name')).toContainText('Pip the Cogling');
  await press(page, 'buddy-golem');
  await expect(page.getByTestId('buddy-name')).toContainText('Moss Golem');
  await expect(page.getByTestId('buddy-pip')).toHaveClass(/is-lead/);
  await press(page, 'buddy-golem');
  await expect(page.getByTestId('buddy-golem')).toHaveClass(/is-lead/);
  await press(page, 'buddy-sprite');
  await press(page, 'buddy-helper-1');
  await expect(page.locator('.bd-cell.is-helper')).toHaveCount(1);
  await press(page, 'buddy-step-2');
  await expect(page.getByTestId('buddy-perk')).toContainText('Trick');
  await press(page, 'buddy-odds-btn');
  await expect(page.getByTestId('buddy-odds')).toContainText('No repeats');
  expect(await page.locator('.sheet-buddies').innerText()).not.toMatch(/\blead/i);
  expect(errors).toEqual([]);
});

test('whoever has no module is promised to nobody', async ({ page }) => {
  await boot(page, {});
  await toPage(page);
  const cast = await page.evaluate(() => window.__GEODE_DEBUG__!.listBuddies());
  for (const b of cast.filter((x) => !x.owned)) {
    await press(page, `buddy-${b.id}`);
    await expect(page.locator('.bd-foot')).toContainText(b.module ? /Hatches|Beat|Fill|Reach/ : 'Not in any egg yet');
    if (!b.module) await expect(page.getByTestId('buddy-go')).toHaveCount(0);
  }
});

for (const [w, h] of [[320, 568], [375, 667], [390, 745], [430, 932], [844, 390]] as Array<[number, number]>) {
  test(`the page never scrolls and everybody fits at ${w}x${h}`, async ({ page }) => {
    // masters all, so their tricks are looked at too
    await boot(page, { owned: everybody(4600) }, [w, h]);
    await toPage(page);
    const sheet = page.locator('.sheet-buddies');
    expect(await sheet.locator('.sheet-body').evaluate((n) => getComputedStyle(n).overflowY)).toBe('visible');
    const over = await sheet.evaluate((n) => n.querySelector('.bd-next')!.getBoundingClientRect().bottom - n.querySelector('.page-foot')!.getBoundingClientRect().top);
    expect(over, `${w}x${h}`).toBeLessThanOrEqual(1);
    expect((await page.locator('.bd-stage').boundingBox())!.height, `${w}x${h}`).toBeGreaterThan(130);
    const cast = await page.evaluate(() => window.__GEODE_DEBUG__!.listBuddies().filter((b) => b.owned && b.module).map((b) => b.id));
    for (const id of cast) {
      if (id !== 'pip') await press(page, `buddy-${id}`);
      for (let i = 0; i < 4; i++) {
        await page.waitForTimeout(110);
        expect(await edges(page, '.bd-canvas'), `${id} at ${w}`).toBe(false);
      }
    }
  });
}

test('Go leads to the place of the deed, not to where the player stands', async ({ page }) => {
  await boot(page, {}, [390, 745], { selectedTier: 1 });
  await toPage(page);
  await press(page, 'buddy-emberpup');
  await press(page, 'buddy-go');
  await page.waitForTimeout(900);
  const inSight = (tier: number): Promise<boolean> => page.getByTestId(`map-node-${tier}`).evaluate((n) => {
    const spot = n.getBoundingClientRect();
    return spot.top > 0 && spot.bottom < innerHeight;
  });
  expect([await inSight(6), await inSight(1)]).toEqual([true, false]);
});

test('an egg that is ready hatches with its own scene, and he can come along at once', async ({ page }) => {
  const errors = await boot(page, ready('golem'));
  await expect(page.getByTestId('nest')).toHaveClass(/is-ready/);
  await press(page, 'nest');
  await expect(page.locator('.k-hatch.is-scene')).toBeVisible();
  await expect(page.getByTestId('hatch-skip')).toBeHidden();
  await expect(page.getByTestId('hatch-skip')).toBeVisible({ timeout: 6000 });
  await expect(page.locator('.k-hatch.is-card')).toBeVisible({ timeout: 12_000 });
  await expect(page.getByTestId('reveal')).toContainText('0 of 100 rocks together');
  await expect(page.getByTestId('hatch-bring')).toBeEnabled();
  await press(page, 'hatch-bring');
  await expect(page.locator('.reveal')).toHaveCount(0);
  await toPage(page);
  await expect(page.getByTestId('buddy-golem')).toHaveClass(/is-lead/);
  await press(page, 'buddy-again');
  await expect(page.locator('.k-hatch')).toBeVisible();
  await press(page, 'hatch-skip');
  await expect(page.locator('.reveal')).toHaveCount(0);
  await expect(page.locator('.sheet-buddies')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a tap before the Skip button is there counts, the second half of a double tap does not', async ({ page }) => {
  await boot(page, ready('golem'));
  /** Taps the nest, and the picture once the show is `ms` old; is the button there yet? */
  const tapAt = (ms: number): Promise<boolean> => page.evaluate(async (wait) => {
    document.querySelector<HTMLElement>('[data-testid="nest"]')!.click();
    const start = performance.now();
    const frame = (): Promise<number> => new Promise(requestAnimationFrame);
    while (performance.now() - start < wait) await frame();
    const room = document.querySelector('.k-hatch')!;
    const early = room.querySelector<HTMLElement>('.ht-skip')!.hidden;
    room.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return early;
  }, ms);
  expect(await tapAt(60)).toBe(true);
  await page.waitForTimeout(1500);
  await expect(page.locator('.k-hatch.is-scene')).toBeVisible();
  await boot(page, ready('golem'));
  expect(await tapAt(500)).toBe(true);
  await expect(page.locator('.k-hatch.is-card')).toBeVisible({ timeout: 2000 });
  // the tap that skipped has not closed the card as well
  await page.waitForTimeout(700);
  await expect(page.getByTestId('reveal-continue')).toBeEnabled();
});

test('on the card nobody is cut by the edge with his arms up', async ({ page }) => {
  for (const size of [[320, 568], [390, 745]] as Array<[number, number]>) {
    for (const id of [...FIVE.slice(1), 'lamplighter', 'delver', 'atlas'].filter((id, i, all) => all.indexOf(id) === i)) {
      const feat = id === 'delver' || id === 'atlas';
      await boot(page, { eggs: [{ n: 4, kind: feat ? 'feat' : 'workshop', holds: id, rocks: 60, need: 60 }] }, size);
      await press(page, 'nest');
      await page.getByTestId('hatch-skip').click({ timeout: 6000 });
      for (let i = 0; i < 8; i++) {
        await page.waitForTimeout(110);
        expect(await edges(page, '.ht-canvas.is-figure'), `${id} at ${size[0]}`).toBe(false);
      }
    }
  }
});

test('on a low screen he keeps his stage, and nobody covers "See it hatch"', async ({ page }) => {
  for (const size of [[320, 568], [325, 621], [375, 553], [390, 600], [390, 664]] as Array<[number, number]>) {
    await boot(page, { lead: 'pip', helpers: ['golem', 'sprite'], owned: everybody(150) }, size);
    await toPage(page);
    const at = await page.evaluate(() => {
      const box = (q: string): DOMRect => document.querySelector(q)!.getBoundingClientRect();
      const [stage, again, left, right, name, track] = ['.bd-stage', '.bd-again', '.bd-spot.is-left', '.bd-spot.is-right', '.bd-name', '.bd-track'].map(box) as DOMRect[];
      return { high: stage!.height, gap: right!.top - again!.bottom, sides: Math.min(name!.left - left!.right, right!.left - name!.right), below: track!.top - stage!.bottom };
    });
    expect(at.high, `the stage at ${size}`).toBeGreaterThan(150);
    expect(at.gap, `a helper under the button at ${size}`).toBeGreaterThanOrEqual(8);
    expect(at.sides, `the name between the helpers at ${size}`).toBeGreaterThan(0);
    expect(at.below, `the steps under the stage at ${size}`).toBeGreaterThanOrEqual(0);
  }
});

test('a copy plays short and fills the bar', async ({ page }) => {
  await boot(page, { ...ready('sprocket'), owned: everybody(150) });
  await press(page, 'nest');
  await expect(page.locator('.k-hatch.is-card')).toBeVisible({ timeout: 6000 });
  await expect(page.getByTestId('reveal')).toContainText('learned something');
  await expect(page.locator('.ht-bar')).toContainText('350 of 400', { timeout: 3000 });
});

test('the nest egg has gone before the scene plays, where nothing may move too', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // with his pictures his own scene plays; a copy gets the short general one
  for (const owned of [{ pip: { rocks: 320, seen: true } }, everybody(150)]) {
    await boot(page, { ...ready('sprite'), owned });
    await press(page, 'nest');
    await expect(page.locator('.k-hatch.is-scene.is-playing')).toBeVisible({ timeout: 6000 });
    const egg = await page.locator('.k-hatch').evaluate((n) => [n.classList.contains('is-scene'), getComputedStyle(n.querySelector('.ht-travel')!).opacity]);
    expect(egg).toEqual([true, '0']);
    await expect(page.locator('.k-hatch.is-card')).toBeVisible({ timeout: 12_000 });
  }
});

test('early on the Buddy card leads to the page, and closing it lets the pictures go', async ({ page }) => {
  const errors = await boot(page, { owned: Object.fromEntries(FIVE.map((id) => [id, { rocks: 4600, seen: true }])) }, [390, 745], { chiselLevel: 2, tips: ['vault-intro'] });
  await press(page, 'upgrade-info-chisel');
  const way = page.getByTestId('all-buddies');
  await expect(way).toBeVisible();
  const box = (await way.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  await way.click();
  await expect(page.locator('.sheet-buddies')).toBeVisible();
  const weight = (): Promise<number> => page.evaluate(() => {
    const w = (window.__GEODE_DEBUG__ as unknown as { weight: { pictures: number; canvases: number } }).weight;
    return w.pictures;
  });
  await page.waitForTimeout(1500);
  const before = await weight();
  for (const id of FIVE.slice(1)) {
    await press(page, `buddy-${id}`);
    await page.waitForTimeout(500);
  }
  expect(await weight()).toBeGreaterThan(before + 4);
  await page.waitForTimeout(8500);
  // only the one on the page is left of them
  expect(await weight()).toBeLessThan(before + 3);
  await press(page, 'drawer-close');
  await page.waitForTimeout(8800);
  expect(await weight()).toBeLessThan(before + 0.6);
  expect(errors).toEqual([]);
});

test('it is still a hatching without pictures and without motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/art/**', (r) => r.abort());
  await boot(page, ready('golem'));
  await press(page, 'nest');
  await expect(page.locator('.k-hatch.is-card')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('hatch-bring')).toBeEnabled();
  await press(page, 'reveal-continue');
  await toPage(page);
});

test('hello is said once, for four seconds, in the right words, and only for a first buddy', async ({ page }) => {
  const whom = BUDDIES.find((b) => b.whom === 'her' || /\bher\b/i.test(`${b.blurb} ${b.trick}`))!;
  const alone = { lead: whom.id, owned: { [whom.id]: { rocks: 0, seen: true } } };
  const hello = page.getByText('Meet your buddy');
  // every other lesson has been heard, so nothing else can be in its way
  const tips = ['vault-intro', 'recut', 'fever', 'mole', 'mega', 'golden', 'pattern', 'chest', 'goal', 'road', 'map', 'hammers', 'hire', 'fortune', 'shelf',
    'skills', 'mastery', 'stars', 'trait-studded', 'trait-volatile', 'trait-armored', 'trait-twin'];
  await boot(page, alone, [390, 745], { chiselLevel: 3, tips });
  await expect(hello).toBeVisible();
  await expect(page.getByText(/^Her chips pay up to/)).toBeVisible();
  await expect(hello).toBeHidden({ timeout: 6000 });
  await boot(page, { owned: { pip: { rocks: 9, seen: true }, golem: { rocks: 9, seen: true } } }, [390, 745], { chiselLevel: 3, tips });
  await page.waitForTimeout(2000);
  await expect(hello).toBeHidden();
  await boot(page, {}, [390, 745], { chiselLevel: 6, tips });
  await page.waitForTimeout(2000);
  await expect(hello).toBeHidden();
});

for (const [w, h] of [[320, 568], [390, 745], [430, 932]] as const) {
  test(`the hammer on the way to the next place never walks over the words at ${w}x${h}`, async ({ page }) => {
    await boot(page, {}, [w, h], { unlockedTier: 2, selectedTier: 2, coins: 0 });
    const closest = await page.evaluate(async (cost) => {
      const node = document.querySelector<HTMLElement>('.next-strip')!;
      const [words, lane, walker, pic] = ['b', '.ns-lane', '.ns-walker', '.ns-pic'].map((q) => node.querySelector<HTMLElement>(q)!) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement];
      lane.style.transition = 'none';
      let least = Infinity;
      for (let i = 0; i <= 100; i++) {
        if (i) window.__GEODE_DEBUG__!.grantCoins(cost / 100);
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const range = document.createRange();
        range.selectNodeContents(words);
        const [a, b, c] = [range.getBoundingClientRect(), walker.getBoundingClientRect(), pic.getBoundingClientRect()];
        least = Math.min(least, Math.max(b.left - a.right, a.left - b.right), c.left - a.right);
      }
      return least;
    }, getTier(3).unlockCost);
    expect(closest).toBeGreaterThan(1);
  });
}

for (const [w, h] of [[320, 568], [390, 745], [844, 390]] as Array<[number, number]>) {
  test(`the wardrobe: a look is tried on, won and worn at ${w}x${h}`, async ({ page }) => {
    const errors = await boot(page, { owned: everybody(500) }, [w, h], { tips: ['vault-intro'] });
    await toPage(page);
    const [look] = await page.evaluate(() => window.__GEODE_DEBUG__!.listLooks().filter((l) => l.rarity !== 'PRIMORDIAL'));
    await press(page, `buddy-${look!.buddy}`);
    await page.getByTestId('buddy-part-looks').click();
    const card = page.getByTestId(`look-${look!.id}`);
    // not his yet: it can be looked at, and the way to it is told
    await card.click();
    await expect(card).toHaveAttribute('aria-pressed', 'true');
    await expect(card).not.toHaveClass(/is-worn/);
    await expect(page.locator('.bd-foot')).toContainText('buddy capsule');
    await page.getByTestId('look-trick').click();
    const inside = await page.evaluate(() => {
      const foot = document.querySelector('.sheet-buddies .page-foot')!.getBoundingClientRect().top;
      const rack = document.querySelector('.bd-rack')!.getBoundingClientRect();
      const bar = document.querySelector('.bd-tabs')!.getBoundingClientRect();
      const small = [...document.querySelectorAll('.bd-look, .bd-act:not([hidden])')].filter((n) => Math.min(n.clientWidth, n.clientHeight) < 44).length;
      return { foot: foot - rack.bottom, bar: rack.top - bar.bottom, high: rack.height, small };
    });
    expect(inside.foot).toBeGreaterThanOrEqual(0); // (the list scrolls and ends at the foot)
    expect(inside.bar).toBeGreaterThan(-1);
    expect(inside.high).toBeGreaterThan(120);
    expect(inside.small).toBe(0);
    // won: it is worn and taken off again, for nothing
    await page.evaluate((id) => {
      window.__GEODE_DEBUG__!.grantLook(id, false);
    }, look!.id);
    await expect(card).toHaveClass(/is-owned/, { timeout: 4000 });
    await page.evaluate(() => document.querySelectorAll<HTMLElement>('[data-testid="hatch-skip"], [data-testid="reveal-continue"]').forEach((b) => b.click()));
    await expect(page.locator('.k-hatch')).toHaveCount(0, { timeout: 15_000 });
    await press(page, 'look-own');
    await press(page, `look-${look!.id}`);
    await expect(card).not.toHaveClass(/is-worn/);
    await press(page, 'look-wear');
    await expect(card).toHaveClass(/is-worn/);
    await page.getByTestId('look-strike').click();
    await press(page, 'look-off');
    await expect(page.getByTestId('look-own')).toHaveClass(/is-worn/);
    // all of them are there, and a card far down brings its own buddy to the stage without moving the list
    const many = await page.evaluate(() => window.__GEODE_DEBUG__!.listLooks().length);
    await expect(page.locator('.bd-look')).toHaveCount(many + 1);
    await expect(page.locator('.bd-next.is-looks b')).toHaveText(`1 of ${many}`);
    const last = page.locator('.bd-look').last();
    await last.scrollIntoViewIfNeeded();
    const at = await page.locator('.bd-rack').evaluate((n) => n.scrollTop);
    expect(at).toBeGreaterThan(200);
    await last.click();
    await expect(last).toHaveClass(/is-selected/);
    await expect(page.locator('.bd-name b')).toHaveText((await last.locator('.ar-plate b').textContent())!);
    expect(await page.locator('.bd-rack').evaluate((n) => n.scrollTop)).toBe(at);
    expect(errors).toEqual([]);
  });
}

test('a full buddy capsule: three looks, one is kept, shown and worn', async ({ page }) => {
  const errors = await boot(page, { owned: everybody(150) }, [320, 568], { tips: ['vault-intro'] });
  await page.evaluate(() => window.__GEODE_DEBUG__!.grantCapsule(5));
  await toPage(page);
  await page.getByTestId('buddy-part-looks').click();
  await page.getByTestId('buddy-capsule').click();
  await expect(page.getByTestId('capsule-keep')).toBeVisible({ timeout: 8000 });
  await page.waitForTimeout(600);
  await page.getByTestId('capsule-next').click();
  await page.waitForTimeout(700);
  await page.getByTestId('capsule-keep').click();
  await expect(page.locator('.k-hatch')).toBeVisible({ timeout: 5000 });
  const owned = () => page.evaluate(() => window.__GEODE_DEBUG__!.listLooks().filter((l) => l.owned));
  expect(await owned()).toHaveLength(1);
  await expect(page.getByTestId('debut-wear')).toBeEnabled({ timeout: 15_000 });
  await page.getByTestId('debut-wear').click();
  await expect(page.locator('.k-hatch')).toHaveCount(0, { timeout: 5000 });
  expect((await owned())[0]!.worn).toBe(true);
  await expect(page.getByTestId('buddy-capsule')).toBeHidden();
  expect(errors).toEqual([]);
});
