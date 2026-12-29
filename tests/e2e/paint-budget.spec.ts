/**
 * How many screens of picture the stage paints in one frame. A phone's graphics chip pays by the pixel, so
 * a layer laid over the whole stage costs as much as everything small put together. The budget is in
 * docs/DESIGN_V8.md, section 13: bench 4, break 6, Gold Fever 4, title and film 4, Titan 3, vault scene 3,
 * hatching 3, pages 0.
 *
 *   npx playwright test paint-budget      about two minutes
 */
import { expect, test, type Page } from '@playwright/test';
import { TUTORIAL_DONE } from '../../src/game/balance';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import { LOOKS_WON } from './looks';
import type { DigCell, DigRun } from '../../src/dig/types';
import type { Rarity, SaveState } from '../../src/shared/types';

type Painted = Window & { __paint: { on: boolean; stage: number[]; all: number[]; shown: number[] } };

/**
 * Adds up what each drawImage and fillRect covers of the canvas it lands on, in stage-sized screens. `all`
 * takes in the other whole-stage canvases (a room held still behind a break), and `shown` every canvas on the
 * page except the stage, each by the share of the stage it fills. Small pictures painted ahead
 * for the next rock are left out: they are rationed frame by frame in rehearsal.ts.
 */
function watchPaint(): void {
  const paint = { on: false, stage: [] as number[], all: [] as number[], shown: [] as number[] };
  (window as unknown as Painted).__paint = paint;
  let onStage = 0;
  let everywhere = 0;
  let onShow = 0;
  type P = [number, number];
  const covered = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): number => {
    const m = c.getTransform();
    let shape: P[] = ([[x, y], [x + w, y], [x + w, y + h], [x, y + h]] as P[])
      .map(([a, b]) => [m.a * a + m.c * b + m.e, m.b * a + m.d * b + m.f]);
    // cut the shape along the four edges of the canvas
    for (const [axis, edge, side] of [[0, 0, 1], [0, c.canvas.width, -1], [1, 0, 1], [1, c.canvas.height, -1]] as const) {
      const kept: P[] = [];
      shape.forEach((a, i) => {
        const b = shape[(i + 1) % shape.length]!;
        const from = (a[axis] - edge) * side;
        const to = (b[axis] - edge) * side;
        if (from >= 0) kept.push(a);
        if (from * to < 0) {
          const t = from / (from - to);
          kept.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
      });
      shape = kept;
    }
    let area = 0;
    shape.forEach((a, i) => {
      const b = shape[(i + 1) % shape.length]!;
      area += a[0] * b[1] - b[0] * a[1];
    });
    return Math.abs(area) / 2;
  };
  const stage = document.getElementById('stage-canvas') as HTMLCanvasElement;
  const note = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void => {
    if (!paint.on) return;
    if (c.canvas !== stage && c.canvas.isConnected) {
      onShow += (covered(c, x, y, w, h) / (c.canvas.width * c.canvas.height)) * ((c.canvas.offsetWidth * c.canvas.offsetHeight) / (stage.offsetWidth * stage.offsetHeight));
    }
    if (c.canvas !== stage && c.canvas.width * c.canvas.height < stage.width * stage.height * 0.9) return;
    const screens = covered(c, x, y, w, h) / (stage.width * stage.height);
    everywhere += screens;
    if (c.canvas === stage) onStage += screens;
  };
  const proto = CanvasRenderingContext2D.prototype;
  const draw = proto.drawImage as (...a: unknown[]) => void;
  proto.drawImage = function (this: CanvasRenderingContext2D, img: HTMLCanvasElement, ...a: number[]) {
    if (a.length === 2) note(this, a[0]!, a[1]!, img.width, img.height);
    else {
      const [x, y, w, h] = a.slice(-4) as [number, number, number, number];
      note(this, x, y, w, h);
    }
    draw.call(this, img, ...a);
  } as typeof proto.drawImage;
  const fill = proto.fillRect;
  proto.fillRect = function (x, y, w, h) {
    note(this, x, y, w, h);
    fill.call(this, x, y, w, h);
  };
  const tick = (): void => {
    if (paint.on) {
      paint.stage.push(onStage);
      paint.all.push(everywhere);
      paint.shown.push(onShow);
    }
    onStage = everywhere = onShow = 0;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** Counts for `frames` frames, or for as long as the rock flies apart. */
async function measure(page: Page, what: 'frames' | 'break'): Promise<{ usual: number; worst: number; frames: number }> {
  return page.evaluate((what) => new Promise((resolve) => {
    const { __paint: paint } = window as unknown as Painted;
    paint.stage = [];
    paint.all = [];
    paint.on = true;
    const began = performance.now();
    const look = (): void => {
      const open = window.__GEODE_DEBUG__!.phase === 'SPLITTING';
      const over = what === 'frames' ? paint.all.length >= 60 : !open && paint.all.length > 6;
      if (!over && performance.now() - began < 9000) {
        requestAnimationFrame(look);
        return;
      }
      paint.on = false;
      // a room painted to be held comes in a single frame: it counts in the usual, not in the worst
      const all = paint.all.slice(1).sort((a, b) => a - b);
      resolve({ usual: all[Math.floor(all.length * 0.8)]!, worst: Math.max(...paint.stage.slice(1)), frames: all.length });
    };
    requestAnimationFrame(look);
  }), what);
}

/** Strike near the aim. Settles as the shell gives. */
const strike = (page: Page): Promise<void> =>
  page.evaluate(() => new Promise((resolve, reject) => {
    const game = window.__GEODE_DEBUG__!;
    const began = performance.now();
    const look = (): void => {
      if (performance.now() - began > 40_000) return reject(new Error(`no break, phase ${game.phase}`));
      if (game.phase === 'SPLITTING') return resolve();
      if (game.phase === 'IDLE' && Math.abs(game.needle - (game.aim ?? 0.5)) < 0.08) {
        const button = document.querySelector('[data-testid="crack-btn"]')!;
        const init = { bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true };
        button.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1 }));
        button.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 }));
      }
      requestAnimationFrame(look);
    };
    look();
  }));

/** Counts everything a screen shows for so long. The stage may go on under it: that is paint, too. */
const watch = (page: Page, ms: number): Promise<{ usual: number; worst: number }> =>
  page.evaluate((ms) => new Promise((resolve) => {
    const { __paint: paint } = window as unknown as Painted;
    paint.stage = [];
    paint.all = [];
    paint.shown = [];
    paint.on = true;
    setTimeout(() => {
      paint.on = false;
      const sums = paint.shown.map((n, i) => n + paint.stage[i]!).slice(1).sort((a, b) => a - b);
      // one frame in a hundred may paint something that is kept
      resolve({ usual: sums[Math.floor(sums.length * 0.8)] ?? 0, worst: sums[Math.floor(sums.length * 0.99)] ?? 0 });
    }, ms);
  }), ms);

const today = (): string => {
  const d = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};

// shares of a screen do not depend on its density
test.use({ viewport: { width: 390, height: 745 }, deviceScaleFactor: 1 });

const TIPS = ['vault-intro', 'recut', 'fever', 'mega', 'golden', 'buddy', 'chest', 'goal', 'road', 'map', 'hammers', 'hire',
  'fortune', 'shelf', 'skills', 'mastery', 'stars', 'epic', 'luck', 'chisel', 'dig'];
const LATE: Partial<SaveState> = {
  ...defaultSave(), tutorial: TUTORIAL_DONE, dailyLast: today(), coins: 9e12, gems: 9000, lifetimeCoins: 4e13, hammerLevel: 95, luckLevel: 45, chiselLevel: 22,
  unlockedTier: 9, selectedTier: 8, artisanLevel: 46, totalCracks: 9500, rockCount: 9500, tierCracks: [900, 900, 1100, 1200, 1300, 1300, 1400, 1100, 300],
  ownedHammers: ['magnet', 'guard', 'fever', 'prism', 'lucky', 'cosmic'], equippedHammer: 'cosmic', chestsReady: 2, wardrobe: LOOKS_WON,
  tips: [...TIPS, ...Array.from({ length: 9 }, (_, n) => `arrive-${n + 1}`)],
  // the look all nine places earn is had already: its show would play over everything measured here
  wardrobe: { ...defaultSave().wardrobe, owned: ['worldturtle'], feats: ['places9'] },
};

async function begin(page: Page, save: Partial<SaveState>, title = false): Promise<void> {
  await page.addInitScript(([key, value, skip]) => {
    if (skip) window.__SKIP_INTRO__ = true;
    localStorage.setItem(key!, value!);
  }, [SAVE_KEY, JSON.stringify(save), title ? '' : '1']);
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await page.evaluate(watchPaint);
}

test('the stage keeps to its budget of paint', async ({ page }) => {
  const save: Partial<SaveState> = {
    ...defaultSave(), tutorial: TUTORIAL_DONE, dailyLast: today(), coins: 900, gems: 60, lifetimeCoins: 9e6, hammerLevel: 24, luckLevel: 9, chiselLevel: 11,
    unlockedTier: 4, selectedTier: 4, artisanLevel: 19, totalCracks: 1700, rockCount: 1700, tierCracks: [400, 450, 500, 350, 0, 0, 0, 0],
    tips: ['vault-intro', 'recut', 'fever', 'mega', 'golden', 'buddy', 'chest', 'goal', 'road', 'map', 'hammers', 'hire',
      'fortune', 'shelf', 'skills', 'mastery', 'stars', 'epic', 'luck', 'chisel', 'dig'],
  };
  await page.addInitScript(([key, value]) => {
    window.__SKIP_INTRO__ = true;
    localStorage.setItem(key!, value!);
  }, [SAVE_KEY, JSON.stringify(save)]);
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await page.evaluate(watchPaint);
  await page.waitForTimeout(1500);

  const bench = await measure(page, 'frames');
  expect.soft(bench.usual, 'bench').toBeLessThanOrEqual(4);
  expect.soft(bench.worst, 'bench, worst frame').toBeLessThanOrEqual(4.5);

  for (const rarity of ['MYTHIC', 'EPIC', 'COMMON'] as Rarity[]) {
    await page.evaluate((r) => window.__GEODE_DEBUG__!.forceRarity(r), rarity);
    await strike(page);
    const open = await measure(page, 'break');
    expect.soft(open.usual, `${rarity} break`).toBeLessThanOrEqual(6);
    expect.soft(open.worst, `${rarity} break, worst frame`).toBeLessThanOrEqual(6.5);
  }

  await page.evaluate(() => window.__GEODE_DEBUG__!.forceFever());
  await page.waitForTimeout(700);
  const fever = await measure(page, 'frames');
  expect.soft(fever.usual, 'Gold Fever').toBeLessThanOrEqual(4);
  expect.soft(fever.worst, 'Gold Fever, worst frame').toBeLessThanOrEqual(4);
  expect(bench.frames, 'frames counted').toBeGreaterThan(30);
});

test('the bench of a late save at all nine places', async ({ page }) => {
  await begin(page, LATE);
  for (let place = 1; place <= 9; place++) {
    await page.evaluate((n) => window.__GEODE_DEBUG__!.setPlace(n), place);
    await page.waitForTimeout(2600);
    const bench = await measure(page, 'frames');
    console.log(`place ${place}`, bench.usual.toFixed(2), bench.worst.toFixed(2));
    expect.soft(bench.usual, `place ${place}`).toBeLessThanOrEqual(4);
    expect.soft(bench.worst, `place ${place}, worst frame`).toBeLessThanOrEqual(4.5);
  }
  for (const what of ['forceMega', 'forceRadiant', 'forceGolden'] as const) {
    await page.evaluate((w) => {
      const game = window.__GEODE_DEBUG__!;
      if (w === 'forceMega') game.forceRadiant();
      game[w]();
    }, what);
    await page.waitForTimeout(900);
    await strike(page);
    const open = await measure(page, 'break');
    console.log(what, open.usual.toFixed(2), open.worst.toFixed(2));
    expect.soft(open.usual, `${what} break`).toBeLessThanOrEqual(6);
    expect.soft(open.worst, `${what} break, worst frame`).toBeLessThanOrEqual(6.5);
    await page.waitForFunction(() => window.__GEODE_DEBUG__!.phase === 'IDLE', null, { timeout: 40_000 });
  }
});

/**
 * Sixty strikes in a row with a hot streak, at the place with the widest scenery: what gathers on the stage as a streak
 * grows (fire, embers, the light on the wall) must not cost more the longer it lasts. Each eighth rock is golden, each
 * fifth strike lights the hammer's perk: with half as many, three or four of them were left to judge by.
 */
test('sixty strikes in a row', async ({ page }) => {
  test.setTimeout(330_000);
  await begin(page, { ...LATE, selectedTier: 5 });
  await page.waitForTimeout(2500);
  const rows = await page.evaluate(async () => {
    const { __paint: paint } = window as unknown as Painted;
    const game = window.__GEODE_DEBUG__!;
    const wait = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });
    const frame = (): Promise<number> => new Promise((r) => { requestAnimationFrame(r); });
    const ready = async (): Promise<void> => {
      for (const t0 = performance.now(); game.phase !== 'IDLE' && performance.now() - t0 < 12_000;) {
        const sell = [...document.querySelectorAll<HTMLElement>('[data-testid="recut-sell"]')].find((b) => b.getBoundingClientRect().width > 0);
        sell?.click();
        await frame();
      }
    };
    const rows: Array<{ kind: 'plain' | 'big' | 'golden' | 'perk'; streak: number; rest: number; blow: number }> = [];
    // a Mega-Geode takes several strikes, and is counted by itself
    let big = false;
    for (let i = 1; i <= 60; i++) {
      await ready();
      const before = game.totalCracks;
      const kind = i % 8 === 0 ? 'golden' : i % 5 === 0 ? 'perk' : 'plain';
      if (kind === 'golden') game.forceGolden();
      if (kind === 'perk') game.forcePerk();
      await wait(1300);
      paint.stage = [];
      paint.on = true;
      await wait(350);
      const still = paint.stage.slice(1).sort((a, b) => a - b);
      const t0 = performance.now();
      while (Math.abs(game.needle - game.aim) > 0.03 && performance.now() - t0 < 6000) await frame();
      paint.stage = [];
      const button = document.querySelector('[data-testid="crack-btn"]')!;
      const init = { bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true };
      button.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1 }));
      button.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 }));
      await wait(900);
      paint.on = false;
      const open = game.totalCracks > before;
      rows.push({ kind: big || !open ? 'big' : kind, streak: game.streak, rest: still[still.length >> 1] ?? 0, blow: Math.max(...paint.stage.slice(1)) });
      big = !open;
    }
    return rows;
  });
  const mid = (list: number[]): number => list.sort((a, b) => a - b)[list.length >> 1]!;
  const of = (kind: string): typeof rows => rows.filter((r) => r.kind === kind);
  const all = (kind: string): string => rows.filter((r) => r.kind === kind).map((r) => `${r.streak}: ${r.rest.toFixed(1)}/${r.blow.toFixed(1)}`).join('  ');
  for (const kind of ['plain', 'big', 'golden', 'perk']) {
    console.log(kind, all(kind));
    if (!of(kind).length) continue;
    console.log(kind, 'rest', mid(of(kind).map((r) => r.rest)).toFixed(2), 'strike', mid(of(kind).map((r) => r.blow)).toFixed(2), 'worst', Math.max(...of(kind).map((r) => r.blow)).toFixed(2));
  }
  const usual = (kind: string, what: 'rest' | 'blow', limit: number): void => {
    if (of(kind).length) expect.soft(mid(of(kind).map((r) => r[what])), `${kind}, ${what}`).toBeLessThanOrEqual(limit);
  };
  usual('plain', 'rest', 2.5);
  usual('plain', 'blow', 3.5);
  usual('golden', 'rest', 3);
  usual('golden', 'blow', 4.5);
  usual('perk', 'rest', 3);
  usual('perk', 'blow', 4.5);
  usual('big', 'rest', 3.6);
  usual('big', 'blow', 5);
  // (one single frame, as a Mega-Geode bursts; the usual frames are held above)
  expect.soft(Math.max(...rows.map((r) => r.blow)), 'the dearest frame of all').toBeLessThanOrEqual(6.5);
  // the sixtieth costs no more than the tenth
  const plain = of('plain').map((r) => r.rest);
  expect.soft(mid(plain.slice(-10)), 'late in the streak').toBeLessThanOrEqual(mid(plain.slice(3, 13)) + 0.35);
  expect(of('plain').length).toBeGreaterThan(20);
  expect(Math.max(...rows.map((r) => r.streak)), 'the streak held').toBeGreaterThan(40);
});

test('title, fight, opening and hatching', async ({ page }) => {
  await begin(page, LATE, true);
  await page.waitForTimeout(500);
  const keep = async (name: string, ms: number, limit: number): Promise<void> => {
    const got = await watch(page, ms);
    console.log(name, got.usual.toFixed(2), got.worst.toFixed(2));
    expect.soft(got.usual, name).toBeLessThanOrEqual(limit);
    expect.soft(got.worst, `${name}, worst frame`).toBeLessThanOrEqual(limit + 0.5);
  };
  await keep('title', 4000, 4);
  await page.getByTestId('title-play').click();
  await page.waitForFunction(() => window.__GEODE_DEBUG__!.phase === 'IDLE' && !document.querySelector('.intro'));
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__GEODE_DEBUG__!.openTitan(3));
  await page.waitForTimeout(1200);
  await page.getByTestId('titan-start').click();
  await page.waitForFunction(() => window.__GEODE_DEBUG__!.titanFight?.act === 'string');
  await keep('fight', 9000, 3);
});

/**
 * An opening aims at 3 like the fight. The great scenes are not there yet: while the picture of the room falls apart, or the sky
 * of a Celestial turns, they paint more. These are the numbers they keep to; lower them when a scene gets cheaper.
 */
for (const [id, usual, worst] of [['riverslate', 3, 3.5], ['frostpine', 3.2, 4], ['jellybell', 3, 3.5], ['phoenix', 3.2, 6.6], ['timeglass', 4.4, 4.6], ['dawnbreaker', 4, 6.2]] as const) {
  test(`an opening of the vault: ${id}`, async ({ page }) => {
    await begin(page, LATE);
    await page.evaluate((skin) => {
      window.__GEODE_DEBUG__!.grant('keys', 3);
      window.__GEODE_DEBUG__!.forceSkin(skin);
    }, id);
    await page.getByTestId('vault-btn').click();
    await page.waitForTimeout(1500);
    const [got] = await Promise.all([watch(page, 9000), page.getByTestId('vault-open-1').click()]);
    console.log(id, got.usual.toFixed(2), got.worst.toFixed(2));
    expect.soft(got.usual, id).toBeLessThanOrEqual(usual);
    expect.soft(got.worst, `${id}, worst frame`).toBeLessThanOrEqual(worst);
  });
}

test('a hatching', async ({ page }) => {
  await begin(page, LATE);
  await page.evaluate(() => window.__GEODE_DEBUG__!.hatch(window.__GEODE_DEBUG__!.listBuddies().find((b) => !b.owned)!.id));
  const got = await watch(page, 7000);
  console.log('hatching', got.usual.toFixed(2), got.worst.toFixed(2));
  expect.soft(got.usual, 'hatching').toBeLessThanOrEqual(3);
  expect.soft(got.worst, 'hatching, worst frame').toBeLessThanOrEqual(3.5);
});

const BOSS = [11, 12, 13, 16, 17, 18, 21, 22, 23];
const mine = (n: number, o: Partial<DigRun>, dynamite = false): DigRun => ({
  seed: 7, floor: n, swings: 21, used: 9, boss: null, haul: { coins: 123_456, gems: 4, ore: 26 }, relics: [], offer: [], chain: 0, phase: 'floor',
  hammer: 'standard', spent: [], fresh: false,
  cells: Array.from({ length: 30 }, (_, i): DigCell => {
    if (o.boss && BOSS.includes(i)) return { k: 0, hp: 1 };
    if (i === 2 || i === 7) return { k: 0, hp: 0 };
    if (i === 12 && dynamite) return { k: 0, hp: 1, f: 'tnt', q: 0 };
    return i === 28 && !o.boss ? { k: 0, hp: 1, f: 'stairs' } : { k: 1, hp: 2 };
  }),
  ...o,
});

// the loudest moments down in the mine: its own canvas lies over the whole screen
for (const [name, run, frames] of [
  ['dynamite', mine(2, {}, true), 40],
  ['the last blow on a boss', mine(5, { boss: { hp: 1, max: 20, weak: 12, cracked: [], beat: 3 } }), 90],
  ['a cave-in', mine(12, { swings: 1 }), 110],
] as const) {
  test(`the mine keeps to its budget of paint: ${name}`, async ({ page }) => {
    const base = defaultSave();
    const save: Partial<SaveState> = {
      ...base, tutorial: TUTORIAL_DONE, dailyLast: today(), totalCracks: 900, rockCount: 900, artisanLevel: 12,
      claimedLevels: Array.from({ length: 11 }, (_, i) => i + 2), tips: ['vault-intro', 'dig-tap', 'dig-air', 'dig-choose'],
      dig: { ...base.dig, opened: true, lanterns: 3, ore: 100, bestFloor: 12, runs: 9, fiveWins: 3, milestones: [5, 10], run },
    };
    await page.addInitScript(([key, value]) => {
      window.__SKIP_INTRO__ = true;
      localStorage.setItem(key!, value!);
    }, [SAVE_KEY, JSON.stringify(save)]);
    await page.goto('/');
    await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
    await page.evaluate(() => document.querySelector<HTMLElement>('[data-testid="dig-btn"]')!.click());
    // the pictures of the floor are in, and its glows are made one a frame
    await page.waitForTimeout(2500);
    await page.evaluate(watchPaint);
    const seen = await page.evaluate((frames) => new Promise<{ worst: number; frames: number; made: number }>((resolve) => {
      const { __paint: paint } = window as unknown as Painted;
      let made = 0;
      const create = document.createElement.bind(document) as (tag: string, o?: ElementCreationOptions) => HTMLElement;
      document.createElement = ((tag: string, o?: ElementCreationOptions) => {
        if (tag === 'canvas') made++;
        return create(tag, o);
      }) as typeof document.createElement;
      paint.on = true;
      document.querySelector('[data-testid="dig-cell-12"]')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
      const look = (): void => {
        if (paint.all.length < frames) return void requestAnimationFrame(look);
        paint.on = false;
        resolve({ worst: Math.max(...paint.all), frames: paint.all.length, made });
      };
      requestAnimationFrame(look);
    }), frames);
    expect.soft(seen.worst, 'worst frame').toBeLessThanOrEqual(3);
    expect.soft(seen.worst, 'something was painted').toBeGreaterThan(0.02);
    expect(seen.made, 'canvases made while playing').toBe(0);
  });
}
