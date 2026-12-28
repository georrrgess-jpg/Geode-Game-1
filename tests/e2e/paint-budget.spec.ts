/**
 * How many screens of picture the stage paints in one frame. A phone's graphics chip pays by the pixel, so
 * a layer laid over the whole stage costs as much as everything small put together. The budget is in
 * docs/DESIGN_V8.md, section 13: bench 4, break 6, Gold Fever 4.
 *
 *   npx playwright test paint-budget      about half a minute
 */
import { expect, test, type Page } from '@playwright/test';
import { TUTORIAL_DONE } from '../../src/game/balance';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import type { DigCell, DigRun } from '../../src/dig/types';
import type { Rarity, SaveState } from '../../src/shared/types';

type Painted = Window & { __paint: { on: boolean; stage: number[]; all: number[] } };

/**
 * Adds up what each drawImage and fillRect covers of the canvas it lands on, in stage-sized screens. `all`
 * takes in the other whole-stage canvases (a room held still behind a break). Small pictures painted ahead
 * for the next rock are left out: they are rationed frame by frame in rehearsal.ts.
 */
function watchPaint(): void {
  const paint = { on: false, stage: [] as number[], all: [] as number[] };
  (window as unknown as Painted).__paint = paint;
  let onStage = 0;
  let everywhere = 0;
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
    }
    onStage = everywhere = 0;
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

const today = (): string => {
  const d = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};

// shares of a screen do not depend on its density
test.use({ viewport: { width: 390, height: 745 }, deviceScaleFactor: 1 });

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
