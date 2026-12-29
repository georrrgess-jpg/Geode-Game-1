/**
 * A geode must crack without a hitch. Making a canvas or reading pixels back inside the break is what
 * used to cost frames, so everything a break shows is painted while its rock still waits
 * (src/render/rehearsal.ts). This plays a run of good hits, with a goal, a Mythic and Gold Fever among
 * them, and counts at the browser's own doors, so work hidden in any file is found.
 *
 *   npx playwright test break-cost      about two minutes
 */
import { expect, test, type Page } from '@playwright/test';
import { TUTORIAL_DONE } from '../../src/game/balance';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import { LOOKS_WON } from './looks';
import type { GeodeDebug, SaveState } from '../../src/shared/types';

/** A break has this long, in seconds, to show everything before the next rock is prepared. */
const BREAK = 1.6;

type Debug = GeodeDebug & { readonly rehearsed: boolean; throwChips(): void };
type Watched = Window & { __made: string[]; __hit: { name: string; age: number } | null };

/** Counts from the first line of the page on: whatever is made while `__hit` is set and the rock is open. */
function watch(seconds: number): void {
  const w = window as unknown as Watched;
  w.__made = [];
  w.__hit = null;
  const note = (what: string): void => {
    const hit = w.__hit;
    if (!hit || hit.age > seconds || window.__GEODE_DEBUG__?.phase !== 'SPLITTING') return;
    const from = (new Error().stack ?? '').split('\n').slice(3, 9).map((l) => /at (?:new )?([\w$.]+)/.exec(l)?.[1] ?? '?');
    w.__made.push(`${hit.name}: ${what} (${from.join(' < ')})`);
  };
  const create = document.createElement.bind(document) as (tag: string, o?: ElementCreationOptions) => HTMLElement;
  document.createElement = ((tag: string, o?: ElementCreationOptions) => {
    if (tag === 'canvas') note('canvas');
    return create(tag, o);
  }) as typeof document.createElement;
  const read = CanvasRenderingContext2D.prototype.getImageData;
  CanvasRenderingContext2D.prototype.getImageData = function (...a: Parameters<typeof read>) {
    note('readback');
    return read.apply(this, a);
  };
}

const today = (): string => {
  const d = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};

/** Waits for the rock to be ready, strikes it near the aim and watches the break. False: a swing that opened nothing. */
const strike = (page: Page, name: string): Promise<boolean> =>
  page.evaluate(
    ([name, seconds]) =>
      new Promise<boolean>((resolve, reject) => {
        const game = window.__GEODE_DEBUG__ as Debug;
        const w = window as unknown as Watched;
        const before = game.totalCracks;
        let ready = 0;
        let clock = 0;
        let last = performance.now();
        const tick = (now: number): void => {
          // the game's own clock: it gives a late frame no more than this
          const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
          last = now;
          clock += dt;
          const waits = game.phase === 'IDLE' || game.phase === 'FEVER';
          const hit = w.__hit;
          if (clock > 25) return reject(new Error(`${name}: phase ${game.phase}, rehearsed ${game.rehearsed}`));
          if (hit) {
            if (game.phase === 'SPLITTING') hit.age += dt;
            if (waits || hit.age > seconds) {
              w.__hit = null;
              return resolve(game.totalCracks > before);
            }
          } else {
            ready = waits && game.rehearsed ? ready + 1 : 0;
            if (ready > 5 && Math.abs(game.needle - 0.5) <= 0.05) {
              const button = document.querySelector('[data-testid="crack-btn"]')!;
              const init = { bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true };
              button.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1 }));
              button.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 }));
              if ((game.phase as string) === 'SWINGING') w.__hit = { name, age: 0 };
            }
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    [name, BREAK] as const,
  );

// counts do not depend on the size of the picture: a small one keeps a busy machine quick
test.use({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 1 });

/** A bench past its lessons, with a buddy at work. */
async function open(
  page: Page, discovered: SaveState['discovered'] = { 'pebble-agate': 9, 'chalk-quartz': 8, 'milky-opal': 3 }, more: Partial<SaveState> = {},
): Promise<void> {
  const save: Partial<SaveState> = {
    ...defaultSave(), tutorial: TUTORIAL_DONE, dailyLast: today(), coins: 4200, gems: 60, lifetimeCoins: 9000,
    hammerLevel: 6, luckLevel: 3, chiselLevel: 1, artisanLevel: 4, totalCracks: 45, rockCount: 45,
    tierCracks: [45, 0, 0, 0, 0, 0, 0, 0], discovered, wardrobe: LOOKS_WON,
    // every tip has been seen: a tip would pause the run
    tips: ['vault-intro', 'recut', 'fever', 'mega', 'golden', 'buddy', 'chest', 'goal', 'road', 'map', 'hammers', 'hire',
      'fortune', 'shelf', 'skills', 'mastery', 'stars', 'epic', 'luck', 'chisel', 'dig'],
    ...more,
  };
  await page.addInitScript(([key, value]) => {
    window.__SKIP_INTRO__ = true;
    localStorage.setItem(key!, value!);
  }, [SAVE_KEY, JSON.stringify(save)]);
  await page.addInitScript(watch, BREAK);
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
}

test('a break makes no canvas and reads no pixels back', async ({ page }) => {
  await open(page);

  // the first good hits finish a goal; streaks of 3 and 5 charge the hammer and light the fire
  let opened = 0;
  for (let i = 1; i <= 8; i++) {
    const what = i === 7 ? 'fever' : i === 8 ? 'MYTHIC' : 'plain';
    if (what === 'MYTHIC') await page.evaluate(() => window.__GEODE_DEBUG__!.forceRarity('MYTHIC'));
    if (what === 'fever') await page.evaluate(() => window.__GEODE_DEBUG__!.forceFever());
    if (await strike(page, `hit ${i}, ${what}`)) opened++;
  }
  expect(await page.evaluate(() => (window as unknown as Watched).__made)).toEqual([]);
  expect(opened, 'rocks that opened').toBeGreaterThanOrEqual(6);
});

test('the great finds tell their stories from pictures made before', async ({ page }) => {
  await open(page);
  for (const what of ['Radiant', 'Golden', 'twin', 'Mega']) {
    await page.evaluate((kind) => {
      const game = window.__GEODE_DEBUG__!;
      // (an Epic would open the choice to cut it, which paints its own stones while it is up)
      game.forceRarity('COMMON');
      if (kind === 'Radiant') game.forceRadiant();
      else if (kind === 'Golden') game.forceGolden();
      else if (kind === 'twin') game.forceTrait('twin');
      else game.forceMega();
    }, what);
    // a Mega takes three blows, and only the last one opens it
    let open = false;
    for (let blow = 0; blow < 6 && !open; blow++) open = await strike(page, what);
    expect(open, `${what} opened`).toBe(true);
  }
  expect(await page.evaluate(() => (window as unknown as Watched).__made)).toEqual([]);
});

for (const place of [1, 5, 9]) {
  test(`an Epic, a Mythic and the choice to cut them need no new picture, place ${place}`, async ({ page }) => {
    // (an empty shelf: a full one would open its prize over the bench)
    await open(page, {});
    await page.evaluate((t) => window.__GEODE_DEBUG__!.forcePlace(t), place);
    for (const what of ['EPIC', 'MYTHIC', 'twin EPIC', 'Radiant EPIC']) {
      await page.evaluate((kind) => {
        const game = window.__GEODE_DEBUG__!;
        game.forceRarity(kind === 'MYTHIC' ? 'MYTHIC' : 'EPIC');
        if (kind.startsWith('twin')) game.forceTrait('twin');
        if (kind.startsWith('Radiant')) game.forceRadiant();
      }, what);
      let open = false;
      for (let blow = 0; blow < 4 && !open; blow++) open = await strike(page, what);
      expect(open, `${what} opened`).toBe(true);
      // sell it, so that the next rock comes (a Radiant is never offered)
      if (!what.startsWith('Radiant')) await page.getByTestId('recut-sell').dispatchEvent('click');
    }
    expect(await page.evaluate(() => (window as unknown as Watched).__made)).toEqual([]);
  });
}

test('a buddy may chip in any shade and shape of stone', async ({ page }) => {
  // menus are built ahead in idle time (ui/drawers.ts), whenever the browser finds some: a canvas made there is
  // no chip's. What the stage draws, it draws in a frame, and every one of those counts.
  await page.addInitScript(() => {
    const w = window as unknown as { __idle: boolean };
    w.__idle = false;
    const ask = window.requestIdleCallback.bind(window);
    window.requestIdleCallback = (work, o) => ask((left) => {
      w.__idle = true;
      try {
        work(left);
      } finally {
        w.__idle = false;
      }
    }, o);
  });
  await open(page);
  await page.waitForFunction(() => (window.__GEODE_DEBUG__ as Debug).rehearsed, undefined, { timeout: 25_000 });
  const made = await page.evaluate(() => new Promise<number>((resolve) => {
    let canvases = 0;
    const create = document.createElement.bind(document) as (tag: string) => HTMLElement;
    document.createElement = ((tag: string) => {
      if (tag === 'canvas' && !(window as unknown as { __idle: boolean }).__idle) canvases++;
      return create(tag);
    }) as typeof document.createElement;
    (window.__GEODE_DEBUG__ as Debug).throwChips();
    let frames = 0;
    const tick = (): void => {
      if (++frames > 20) return resolve(canvases);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
  expect(made).toBe(0);
});

test('the cutting wheel and a Gold Fever make no canvas either', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __canvases: string[] };
    w.__canvases = [];
    const create = document.createElement.bind(document) as (tag: string, o?: ElementCreationOptions) => HTMLElement;
    document.createElement = ((tag: string, o?: ElementCreationOptions) => {
      const from = tag === 'canvas' ? new Error().stack ?? '' : '';
      // menus are built ahead in idle time, whenever the browser finds some: what the stage draws, it draws in a frame
      if (from && !from.includes('IdleCallback') && !from.includes('IdleDeadline')) {
        w.__canvases.push(from.split('\n').slice(2, 9).map((l) => /at (?:new )?([\w$.]+)/.exec(l)?.[1] ?? '?').join(' < '));
      }
      return create(tag, o);
    }) as typeof document.createElement;
  });
  const made = (): Promise<string[]> => page.evaluate(() => (window as unknown as { __canvases: string[] }).__canvases.splice(0));
  await open(page);
  await page.evaluate(() => window.__GEODE_DEBUG__!.forceRecut());
  expect(await strike(page, 'Epic for the wheel')).toBe(true);
  await expect(page.getByTestId('recut-go')).toBeVisible({ timeout: 9000 });
  await page.waitForTimeout(400);
  await made(); // from here on
  await page.getByTestId('recut-go').click();
  await page.waitForTimeout(700);
  await page.getByTestId('crack-btn').click();
  await page.waitForTimeout(850); // a clean cut and a miss are both over by then, and no new rock has landed
  expect(await made(), 'canvases made while the wheel is up').toEqual([]);

  // the wheel ends in a sale or a miss; the next rock warms the fever's pictures while it waits
  if (await page.getByTestId('recut-sell').isVisible()) await page.getByTestId('recut-sell').click();
  await expect.poll(() => page.evaluate(() => window.__GEODE_DEBUG__!.phase)).toBe('IDLE');
  await page.waitForTimeout(3000);
  await made();
  await page.evaluate(() => window.__GEODE_DEBUG__!.forceFever());
  for (let i = 0; i < 8; i++) {
    await page.getByTestId('crack-btn').click();
    await page.waitForTimeout(150);
  }
  expect(await made(), 'canvases made in a fever').toEqual([]);
});

test('with a Primordial in hand and three buddies at work a break measures no page and makes no canvas', async ({ page }) => {
  await page.addInitScript(() => {
    // asking where something is on the page makes the browser lay it out at once, in the middle of the frame
    const w = window as unknown as Watched & { __read: string[] };
    w.__read = [];
    const note = (what: string): void => {
      if (!w.__hit || w.__hit.age < 0.05 || w.__hit.age > 1.6 || window.__GEODE_DEBUG__?.phase !== 'SPLITTING') return;
      const from = (new Error().stack ?? '').split('\n').slice(3, 9).map((l) => /at (?:new )?([\w$.]+)/.exec(l)?.[1] ?? '?');
      w.__read.push(`${what} (${from.join(' < ')})`);
    };
    for (const name of ['getBoundingClientRect', 'getClientRects'] as const) {
      const own = Element.prototype[name] as () => DOMRect;
      (Element.prototype as unknown as Record<string, unknown>)[name] = function (this: Element) {
        note(name);
        return own.call(this);
      };
    }
    for (const [proto, names] of [[Element.prototype, ['clientWidth', 'clientHeight', 'scrollWidth', 'scrollHeight', 'scrollTop']],
      [HTMLElement.prototype, ['offsetWidth', 'offsetHeight', 'offsetLeft', 'offsetTop']]] as const) {
      for (const name of names) {
        const own = Object.getOwnPropertyDescriptor(proto, name)!;
        Object.defineProperty(proto, name, { ...own, get(this: Element) {
          note(name);
          return own.get!.call(this) as unknown;
        } });
      }
    }
  });
  await open(page, undefined, {
    hammerLevel: 95, luckLevel: 45, chiselLevel: 22, unlockedTier: 9, selectedTier: 5, wardrobe: LOOKS_WON, artisanLevel: 46, totalCracks: 9500, rockCount: 9500,
    tierCracks: [900, 900, 1100, 1200, 1300, 1300, 1400, 1100, 300],
    vault: { ...defaultSave().vault, owned: { dawnbreaker: 1 }, worn: 'dawnbreaker' },
    buddies: undefined, // an old save: its Buddy level brings all three
  });
  for (const what of ['COMMON', 'MYTHIC', 'COMMON', 'EPIC'] as const) {
    await page.evaluate((r) => window.__GEODE_DEBUG__!.forceRarity(r), what);
    let open = false;
    for (let blow = 0; blow < 4 && !open; blow++) open = await strike(page, what);
    expect(open, `${what} opened`).toBe(true);
    if (what !== 'COMMON') {
      const sell = page.getByTestId('recut-sell');
      if (await sell.isVisible()) await sell.dispatchEvent('click');
    }
  }
  const seen = await page.evaluate(() => [(window as unknown as Watched).__made, (window as unknown as { __read: string[] }).__read]);
  expect(seen[0]).toEqual([]);
  // the wallet measures a number that has changed its shape, and that is all: nothing asks frame by frame
  expect(seen[1]!.length, [...new Set(seen[1])].join('\n')).toBeLessThan(60);
});
