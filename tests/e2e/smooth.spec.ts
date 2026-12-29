/**
 * What makes a phone stumble without painting much: asking the page for its sizes in the middle of a frame, and
 * painting a whole room in one go.
 */
import { expect, test, type Page } from '@playwright/test';
import { TUTORIAL_DONE } from '../../src/game/balance';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import { LOOKS_WON } from './looks';
import type { SaveState } from '../../src/shared/types';

type Counted = Window & { __asked: { on: boolean; sizes: number }; __baked: { on: boolean; now: number; frames: number[] } };

/** Counts how often a frame asks for the size of the screen, the header, the dock or a purse, and what it bakes. */
function watchFrames(): void {
  const w = window as unknown as Counted;
  w.__asked = { on: false, sizes: 0 };
  w.__baked = { on: false, now: 0, frames: [] };
  let inFrame = false;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (run) => raf((t) => {
    inFrame = true;
    try {
      run(t);
    } finally {
      inFrame = false;
    }
  });
  const count = (proto: object, name: string): void => {
    const d = Object.getOwnPropertyDescriptor(proto, name)!;
    Object.defineProperty(proto, name, {
      ...d,
      get(this: Element) {
        if (w.__asked.on && inFrame && this.matches('#hud, .topbar, .dock, .pill-val')) w.__asked.sizes++;
        return d.get!.call(this) as number;
      },
    });
  };
  for (const n of ['clientWidth', 'clientHeight', 'scrollWidth']) count(Element.prototype, n);
  for (const n of ['offsetWidth', 'offsetHeight']) count(HTMLElement.prototype, n);

  const proto = CanvasRenderingContext2D.prototype;
  const draw = proto.drawImage as (...a: unknown[]) => void;
  proto.drawImage = function (this: CanvasRenderingContext2D, ...a: unknown[]) {
    if (w.__baked.on && !this.canvas.isConnected) w.__baked.now++;
    draw.apply(this, a);
  } as typeof proto.drawImage;
  const tick = (): void => {
    if (w.__baked.on) w.__baked.frames.push(w.__baked.now);
    w.__baked.now = 0;
    raf(tick);
  };
  raf(tick);
}

async function open(page: Page, over: Partial<SaveState>): Promise<void> {
  const day = new Date();
  const today = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  const save = { ...defaultSave(), wardrobe: LOOKS_WON, tutorial: TUTORIAL_DONE, dailyLast: today, ...over };
  await page.addInitScript(([key, value]) => {
    window.__SKIP_INTRO__ = true;
    localStorage.setItem(key!, value!);
  }, [SAVE_KEY, JSON.stringify(save)]);
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await page.evaluate(watchFrames);
  await page.waitForTimeout(3000);
}

test('fourteen strikes do not have the screen measured in every frame', async ({ page }) => {
  // early in the game a tip is mostly up, and it is placed by the stage
  await open(page, {
    coins: 48000, gems: 140, lifetimeCoins: 150000, hammerLevel: 9, luckLevel: 5, chiselLevel: 2, unlockedTier: 2, selectedTier: 2,
    artisanLevel: 5, claimedLevels: [2, 3, 4, 5], totalCracks: 190, rockCount: 190, tierCracks: [150, 40], tips: ['vault-intro'],
  });
  const sizes = await page.evaluate(async () => {
    const w = window as unknown as Counted;
    const game = window.__GEODE_DEBUG__!;
    const frame = (): Promise<unknown> => new Promise((r) => requestAnimationFrame(r));
    w.__asked.on = true;
    const before = game.totalCracks;
    let strikes = 0;
    let again = 0;
    const began = performance.now();
    while (strikes < 14 && performance.now() - began < 60_000) {
      await frame();
      if (performance.now() < again || game.phase !== 'IDLE' || Math.abs(game.needle - (game.aim ?? 0.5)) > 0.05) continue;
      const button = document.querySelector('[data-testid="crack-btn"]')!;
      const init = { bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true };
      button.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1 }));
      button.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 }));
      strikes++;
      again = performance.now() + 400;
    }
    w.__asked.on = false;
    return { asked: w.__asked.sizes, strikes, rocks: game.totalCracks - before };
  });
  console.log('sizes asked for inside frames', sizes);
  expect(sizes.strikes).toBe(14);
  expect(sizes.rocks).toBeGreaterThan(2);
  expect(sizes.asked).toBeLessThanOrEqual(20); // it was 76
});

test('a softer picture is painted a part at a time', async ({ page }) => {
  await open(page, { totalCracks: 400, hammerLevel: 30, selectedTier: 3, unlockedTier: 3 });
  const frames = await page.evaluate(async () => {
    const w = window as unknown as Counted;
    Object.defineProperty(window, 'devicePixelRatio', { value: 1.25, configurable: true });
    w.__baked.frames = [];
    w.__baked.on = true;
    await new Promise((r) => setTimeout(r, 2500));
    w.__baked.on = false;
    return w.__baked.frames;
  });
  console.log('pictures laid into hidden sheets, dearest frames', [...frames].sort((a, b) => b - a).slice(0, 8).join(' '));
  // in one go it was about 600, all in the frame that turned softer
  expect(Math.max(...frames)).toBeLessThanOrEqual(400);
  expect(frames.reduce((a, b) => a + b, 0), 'it was painted at all').toBeGreaterThan(400);
});
