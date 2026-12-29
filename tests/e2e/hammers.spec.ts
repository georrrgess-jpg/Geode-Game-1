/** The hammer page: one page without scrolling, ten hammers on the rack, one on the stand. */
import { expect, test, type Page } from '@playwright/test';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import { GRID, SPRITE_BOUNDS } from '../../src/render/spriteBounds';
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
        const parts = [...body.querySelectorAll('.hs-stage, .hs-name, .ar-tabs, .hs-facts, .hs-rack, .hs-act')];
        if (parts.length !== 6) out.push(`parts ${parts.length}`);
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

/** The part of a still that is not empty, as shares of its square (art/sprite_bounds.py). */
const PARTS = Object.fromEntries(Object.entries(SPRITE_BOUNDS).filter(([n]) => n.startsWith('hammer/')).map(([n, b]) => [n, b.map((v) => v / GRID)]));

for (const [width, height] of SIZES) {
  test(`the small cards keep their pictures in their tiles at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await shop(page, RICH);
    for (const [id, tiles] of [['standard', 5], ['magnet', 3]] as const) {
      await page.getByTestId(`hammer-card-${id}`).click();
      await page.getByTestId('hammer-notches').click();
      await page.waitForTimeout(500);
      const bad = await page.evaluate(([bounds, n]) => {
        const out: string[] = [];
        const card = document.querySelector<HTMLElement>('.hs-card')!;
        const all = card.getBoundingClientRect();
        if (card.scrollHeight > card.clientHeight + 1 || card.scrollWidth > card.clientWidth + 1 || all.bottom > innerHeight + 1) out.push('the card is cut');
        const looks = ['wood', 'iron', 'brass', 'gold', 'plasma'];
        const list = [...card.querySelectorAll<HTMLElement>('.hs-looks li, .hs-steps li')];
        if (list.length !== n) out.push(`${list.length} tiles`);
        list.forEach((li, i) => {
          const box = li.getBoundingClientRect();
          const pic = li.querySelector('.hs-pic, .hs-step-art')!;
          const p = pic.getBoundingClientRect();
          // a still has empty edges: what counts is the hammer in it
          const [x0, y0, x1, y1] = pic.matches('.hs-pic') ? bounds[`hammer/${looks[i]}`]! : [0, 0, 1, 1];
          const text = document.createRange();
          text.selectNodeContents(li.querySelector('small')!);
          const words = text.getBoundingClientRect();
          if (p.left + p.width * x0! < box.left - 0.5 || p.left + p.width * x1! > box.right + 0.5) out.push(`${i} is wider than its tile`);
          if (p.top + p.height * y0! < box.top - 0.5 || p.top + p.height * y1! > box.bottom + 0.5) out.push(`${i} is higher than its tile`);
          if (words.height && pic.matches('.hs-pic') && p.top + p.height * y1! > words.top) out.push(`${i} stands on its words`);
        });
        return out;
      }, [PARTS, tiles] as const);
      expect(bad, id).toEqual([]);
      await page.getByTestId('hammer-notes-close').click();
      await page.waitForTimeout(250);
    }
  });
}

for (const [width, height] of [[390, 745], [320, 568], [844, 390]] as const) {
  test(`no hammer is cut by the top of the stage at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await shop(page, { ...RICH, ownedHammers: ['magnet', 'guard', 'fever', 'prism', 'lucky', 'cosmic', 'drill', 'ember', 'starfall'], equippedHammer: 'standard' });
    const cut = await page.evaluate(async () => {
      const stage = document.querySelector<HTMLCanvasElement>('.hs-art')!;
      const g = stage.getContext('2d')!;
      const touch: string[] = [];
      let frames = 0;
      const watch = async (what: string): Promise<void> => {
        let worst = 0;
        for (const end = performance.now() + 500; performance.now() < end; frames++) {
          await new Promise(requestAnimationFrame);
          const row = g.getImageData(0, 0, stage.width, 1).data;
          let n = 0;
          for (let i = 3; i < row.length; i += 4) if (row[i]! > 40) n++;
          worst = Math.max(worst, n);
        }
        if (worst) touch.push(`${what}: ${worst} px`);
      };
      for (const id of ['magnet', 'guard', 'fever', 'prism', 'lucky', 'cosmic', 'drill', 'ember', 'starfall', 'standard']) {
        document.querySelector<HTMLElement>(`[data-testid="hammer-card-${id}"]`)!.click();
        await watch(`${id} lands`);
        // and the blow when it is taken in the hand
        document.querySelector<HTMLElement>('[data-testid="hammer-action"]')!.click();
        await watch(`${id} is struck`);
      }
      return { touch, frames };
    });
    expect(cut.touch).toEqual([]);
    expect(cut.frames).toBeGreaterThan(100);
  });
}

test('at most 18 pieces of text besides the ten names on the rack, all prices included', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 745 });
  await shop(page, NEW);
  const texts = await page.evaluate(() => {
    const seen: string[] = [];
    let names = 0;
    const range = document.createRange();
    const walk = document.createTreeWalker(document.querySelector('.sheet-body.hs')!.parentElement!, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      range.selectNodeContents(walk.currentNode);
      const e = walk.currentNode.parentElement!;
      const box = range.getBoundingClientRect();
      if (e.matches('.hs-word')) names++;
      else if (walk.currentNode.textContent!.trim() && box.width > 1 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) seen.push(walk.currentNode.textContent!);
    }
    return { seen, names };
  });
  expect(texts.names).toBe(10);
  expect(texts.seen.length, texts.seen.join(' | ')).toBeLessThanOrEqual(18);
});

for (const [width, height] of [[390, 745], [320, 568], [844, 390]] as const) {
  test(`every hammer on the rack is seen from close by, with its name and price clear of it, at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await shop(page, RICH);
    const bad = await page.evaluate(([bounds, least]) => {
      const out: string[] = [];
      const words = (e: Element): DOMRect => {
        const range = document.createRange();
        range.selectNodeContents(e);
        return range.getBoundingClientRect();
      };
      const cells = [...document.querySelectorAll('.hs-cell')];
      if (cells.length !== 10) out.push(`${cells.length} hammers`);
      for (const cell of cells) {
        const id = (cell as HTMLElement).dataset.testid!.replace('hammer-card-', '');
        const box = cell.getBoundingClientRect();
        const [x0, , x1] = bounds[`hammer/${id === 'standard' ? 'gold' : id}`]!;
        const wide = cell.querySelector('.hs-head')!.getBoundingClientRect().width * (x1! - x0!);
        if (wide < box.width * least || wide > box.width) out.push(`${id} is ${wide.toFixed()} of ${box.width.toFixed()} wide`);
        const name = words(cell.querySelector('.hs-word')!);
        const price = words(cell.querySelector('.hs-tag')!);
        if (parseFloat(getComputedStyle(cell.querySelector('.hs-word')!).fontSize) < 11) out.push(`the name of ${id} is small`);
        if (name.left < box.left || name.right > box.right) out.push(`the name of ${id} is cut`);
        if (price.width && (price.top < name.bottom - 3 || price.bottom > box.bottom + 1 || price.left < box.left || price.right > box.right)) out.push(`the price of ${id} is cut`);
        if (cell.querySelector('.hs-peg')!.getBoundingClientRect().bottom > name.top + 3) out.push(`${id} stands on its name`);
      }
      return out;
    }, [PARTS, height < width ? 0.6 : 0.75] as const);
    expect(bad).toEqual([]);

    // the own hammer shows its five forms, and what Power brings the next one
    await page.getByTestId('hammer-card-standard').click();
    await expect(page.locator('.hs-form')).toHaveCount(5);
    await expect(page.locator('.hs-form.is-next')).toHaveText('Power 40');
    await expect(page.locator('.hs-form.is-now')).toHaveCount(1);
    await page.getByTestId('hammer-card-magnet').click();
    await expect(page.locator('.hs-form')).toHaveCount(0);
  });
}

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

/** Forces a show and says how long it stood in its dark room before it began. */
const waited = (page: Page, kind: string, level?: number): Promise<number> => page.evaluate(([k, l]) => new Promise<number>((done) => {
  const from = performance.now();
  window.__GEODE_DEBUG__!.forceReveal!(k as string, l ? { level: l as number } : {});
  const look = (): void => (document.querySelector('.reveal.is-waiting') ? void requestAnimationFrame(look) : done(performance.now() - from));
  requestAnimationFrame(look);
}), [kind, level] as const);

test('a great show waits for its pictures, but never long', async ({ page }) => {
  // the turntable of the new hammer is still on its way, as on a slow line
  await page.route('**/art/pack/hammer-plasma*', async (route) => {
    await new Promise((go) => setTimeout(go, 9000));
    await route.continue().catch(() => undefined);
  });
  await shop(page, { ...RICH, hammerLevel: 24 });
  const late = await waited(page, 'evolve');
  expect(late).toBeGreaterThan(900);
  expect(late).toBeLessThan(2000);
  await expect(page.getByTestId('reveal')).toBeVisible();
});

test('one Power below a new hammer its pictures are ready', async ({ page }) => {
  await shop(page, { ...RICH, hammerLevel: 39 });
  await page.waitForTimeout(2500);
  expect(await waited(page, 'evolve')).toBeLessThan(400);
});

for (const [width, height] of [[320, 568], [390, 745], [844, 390]] as const) {
  test(`a hammer the road gives for nothing says so before gems are spent at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await shop(page, { ...RICH, artisanLevel: 29, claimedLevels: Array.from({ length: 28 }, (_, i) => i + 2) });
    const main = page.getByTestId('hammer-action');
    const chip = page.getByTestId('hammer-free');
    const buy = page.getByTestId('hammer-buy');
    const fits = async (): Promise<void> => {
      const bad = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.hs-act .kb, .hs-free, .hs-name h3')].filter((e) => e.getClientRects().length).flatMap((e) => {
        const r = e.getBoundingClientRect();
        const line = e.querySelector('.kb-line');
        const act = e.closest('.hs-act')?.getBoundingClientRect();
        const out = (act && (r.top < act.top || r.bottom > act.bottom)) || r.right > innerWidth + 0.5 || e.scrollWidth > e.clientWidth + 1 || (line && line.scrollWidth > line.clientWidth + 1);
        return [...(out ? [`${e.textContent} is cut`] : []), ...(e.tagName === 'BUTTON' && r.height < 44 ? [`${e.textContent} is ${r.height} high`] : [])];
      }));
      expect(bad).toEqual([]);
      const [name, right] = await page.evaluate(() => ['.hs-name h3', '.hs-free'].map((q) => document.querySelector(q)!.getBoundingClientRect()));
      if (right!.width) expect(name!.right).toBeLessThanOrEqual(right!.left);
    };
    // one level away: the road is the main thing, gems the plain second button
    await page.getByTestId('hammer-card-prism').click();
    await expect(main).toContainText('Free at level 30');
    await expect(main).toContainText('1 level to go');
    await expect(buy).toContainText('2,000');
    await expect(chip).toBeHidden();
    await fits();
    // eleven away: buying is the main thing, and the road is told beside the name
    await page.getByTestId('hammer-card-cosmic').click();
    await expect(main).toContainText('5,500');
    await expect(buy).toHaveCount(0);
    await expect(chip).toContainText('Free at level 40');
    await expect(chip).toContainText('11 levels to go');
    await fits();
    // one the road never gives says nothing of the kind
    await page.getByTestId('hammer-card-fever').click();
    await expect(chip).toBeHidden();
    await expect(main).toContainText('1,200');
    // the way there, and the second button still sells
    await page.getByTestId('hammer-card-prism').click();
    await main.click();
    await expect(page.locator('[data-drawer="road"]')).toBeVisible();
    expect((await page.evaluate(() => window.__GEODE_DEBUG__!.gems))).toBe(9000);
  });
}

test('a free hammer that waits on the road is offered there, and buying still works', async ({ page }) => {
  await shop(page, { ...RICH, artisanLevel: 30, claimedLevels: Array.from({ length: 28 }, (_, i) => i + 2) });
  await page.getByTestId('hammer-card-prism').click();
  await expect(page.getByTestId('hammer-action')).toContainText('Free on the road');
  await page.getByTestId('hammer-buy').click();
  await expect.poll(() => page.evaluate(() => window.__GEODE_DEBUG__!.gems)).toBe(7000);
});

const ALL = ['magnet', 'guard', 'fever', 'prism', 'lucky', 'cosmic', 'drill', 'ember', 'starfall'] as const;
test('with every hammer forged, gems buy double coins, three times a day', async ({ page }) => {
  const forge = Object.fromEntries(ALL.map((id) => [id, 3]));
  await shop(page, { ...RICH, gems: 900, ownedHammers: [...ALL], forge: { ...forge, ember: 2 } });
  // one step is still to be had: nothing of the kind is offered
  await expect(page.getByTestId('hammer-action')).toHaveText('In your hand');
  await page.evaluate((key) => {
    const s = JSON.parse(localStorage.getItem(key)!) as SaveState;
    sessionStorage.setItem('next', JSON.stringify({ ...s, forge: { ...s.forge, ember: 3 } }));
  }, SAVE_KEY);
  await page.addInitScript((key) => {
    const next = sessionStorage.getItem('next');
    if (next) localStorage.setItem(key, next);
    sessionStorage.removeItem('next');
  }, SAVE_KEY);
  await page.reload();
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await page.waitForTimeout(700);
  await page.getByTestId('shop-btn').click();
  const action = page.getByTestId('hammer-action');
  for (const left of [3, 2, 1]) {
    await expect(action).toContainText('2x coins, 20 rocks');
    await expect(action).toContainText(`${left} left today`);
    await action.click();
  }
  await expect(action).toHaveText('More double coins tomorrow');
  const s = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!) as SaveState, SAVE_KEY);
  expect([s.gems, s.boostCracks, s.gemBoosts?.n, s.version]).toEqual([150, 60, 3, 2]);
});

test('the rack is there with the page, and room and hammer come up in one step', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 745 });
  await shop(page, RICH);
  await page.getByTestId('drawer-close').click();
  await page.waitForTimeout(5000); // (its pictures have been let go of by now)
  const looks = await page.evaluate(() => new Promise<number[][]>((done) => {
    const key = document.querySelector<HTMLElement>('[data-testid="shop-btn"]')!;
    key.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    const out: number[][] = [];
    const from = performance.now();
    window.setTimeout(() => key.click(), 80);
    const look = (): void => {
      const all = ['.hs-room', '.hs-art', '.hs-wood > *', '.hs-cell .hs-peg'].map((q) => document.querySelector(q)).filter((e) => !!e);
      if (all.length) out.push(all.map((e) => Number(getComputedStyle(e).opacity)));
      if (performance.now() - from < 2500) requestAnimationFrame(look);
      else done(out);
    };
    look();
  }));
  expect(looks.every(([room, art]) => Math.abs(room! - art!) < 0.02)).toBe(true);
  expect(looks.every(([, , wood, peg]) => wood === 1 && peg === 1)).toBe(true);
  expect(looks.at(-1)).toEqual([1, 1, 1, 1]);
});

test('a card that cannot be paid says what is missing and where coins come from, and not at every tap', async ({ page }) => {
  await page.addInitScript(([key, save]) => {
    window.__SKIP_INTRO__ = true;
    localStorage.setItem(key!, save!);
  }, [SAVE_KEY, JSON.stringify({ ...defaultSave(), ...NEW, coins: 0 })]);
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    const w = window as unknown as { __said: number };
    w.__said = 0;
    new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => (n as HTMLElement).classList?.contains('toast-coins') && w.__said++))).observe(document.body, { childList: true, subtree: true });
  });
  const buy = page.locator('.up-buy').first();
  for (let i = 0; i < 3; i++) await buy.click();
  await expect(page.locator('.toast-coins')).toContainText(/\d short/);
  await expect(page.locator('.toast-coins')).toContainText('Crack rocks to earn coins');
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => (window as unknown as { __said: number }).__said)).toBe(1);
});
