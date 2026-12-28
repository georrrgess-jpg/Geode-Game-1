/**
 * The Titan duel in a real browser: a whole win with real taps, swipes and holds, a loss with its way on,
 * pause and keys, every size, and what a frame of it paints.
 *
 *   npx playwright test titan      about three minutes
 */
import { expect, test as base, type Page } from '@playwright/test';
import { TUTORIAL_DONE } from '../../src/game/balance';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import type { SaveState } from '../../src/shared/types';

const FURNACE = 6;

const test = base.extend<{ cleanRun: void }>({
  cleanRun: [async ({ page }, use) => {
    const problems: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
    page.on('pageerror', (e) => problems.push(e.message));
    await use();
    expect(problems, 'console and page errors').toEqual([]);
  }, { auto: true }],
});

function today(): string {
  const d = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

async function openCard(page: Page, tier = FURNACE, titan: Partial<SaveState['titan']> = {}): Promise<void> {
  const save = {
    // (the gift is taken and the Vault is known: no card opens between two taps)
    ...defaultSave(), dailyLast: today(), tips: ['vault-intro'], unlockedTier: 8, selectedTier: tier, tutorial: TUTORIAL_DONE, coins: 1e9, totalCracks: 3000, rockCount: 3000,
    tierCracks: Array<number>(8).fill(400), titan: { ...defaultSave().titan, ...titan },
  };
  await page.addInitScript(([key, s]) => {
    (window as Window & { __SKIP_INTRO__?: boolean }).__SKIP_INTRO__ = true;
    if (!sessionStorage.getItem('put')) localStorage.setItem(key as string, JSON.stringify(s));
    sessionStorage.setItem('put', '1');
  }, [SAVE_KEY, save] as const);
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await page.evaluate((t) => window.__GEODE_DEBUG__!.openTitan(t), tier);
  await expect(page.getByTestId('titan-intro')).toBeVisible();
}

const probe = (page: Page) => page.evaluate(() => window.__GEODE_DEBUG__!.titanFight);

/** A good player: answers every blow with real pointer events, at the moment the sign asks for it. */
function play(): void {
  const LAG = 0.04;
  const at = (kind: string, x: number, y: number): void => {
    const root = document.querySelector('[data-testid="titan-fight"]');
    const box = root?.getBoundingClientRect();
    if (box) root!.dispatchEvent(new PointerEvent(kind, { bubbles: true, cancelable: true, pointerId: 7, isPrimary: true, clientX: box.left + x, clientY: box.top + y }));
  };
  const tap = (x: number, y: number): void => {
    at('pointerdown', x, y);
    setTimeout(() => at('pointerup', x, y), 40);
  };
  let id = 0;
  let done = false;
  let down = false;
  let last = 0;
  const seen = new Map<number, number>();
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const g = window.__GEODE_DEBUG__!.titanFight;
    const root = document.querySelector('[data-testid="titan-fight"]');
    if (!g || !root) return;
    const x = root.clientWidth / 2;
    const y = root.clientHeight * 0.84;
    const lift = (): void => { if (down) at('pointerup', x, y); down = false; };
    const m = g.move;
    if (m && m.id !== id) { id = m.id; done = false; lift(); }
    if (m && !m.answered && m.real) {
      if (m.verb === 'parry' && !done && m.left <= -LAG + 0.01) { done = true; tap(x, y); }
      if (m.verb === 'dodge' && !done && m.left < 0.3) {
        done = true;
        const [dx, dy] = m.blocked ? [0, -50] : m.side === 'left' ? [50, 0] : [-50, 0];
        at('pointerdown', x, y);
        at('pointermove', x + dx!, y + dy!);
        at('pointerup', x + dx!, y + dy!);
      }
      if (m.verb === 'hold' && !done && m.left < 0.4) { done = down = true; at('pointerdown', x, y); }
      if (m.verb === 'hold' && down && m.left <= -m.beam - LAG) lift();
    }
    if (g.act === 'opening') {
      for (const c of g.cores) {
        if (!seen.has(c.id)) seen.set(c.id, now);
        if (now - seen.get(c.id)! > 200 && now - last > 110) { last = now; tap(c.x, c.y); break; }
      }
    } else seen.clear();
    if (g.act === 'finish' && g.needle !== null) {
      if (!down && g.needle < 40) { down = true; at('pointerdown', x, y); }
      if (down && g.needle >= g.green + 2) lift();
    }
  };
  requestAnimationFrame(frame);
}

test('beats the Furnace: every blow has an answer, and the prize is paid and kept', async ({ page }) => {
  await openCard(page);
  await expect(page.getByTestId('titan-intro')).toContainText('The Rift Furnace');
  await expect(page.getByTestId('titan-stage-2')).toHaveAttribute('aria-disabled', 'true');
  await page.evaluate(play);
  await page.getByTestId('titan-start').click();
  await expect.poll(async () => (await probe(page))?.act).toBe('string');

  // What a frame paints, and that the duel makes no canvas while he fights. The drawers behind it are built
  // ahead in idle time and may: they are held back here.
  await page.evaluate(() => { window.requestIdleCallback = () => 0; });
  await page.waitForTimeout(300);
  const watched = page.evaluate(async () => {
    const live = document.querySelector<HTMLCanvasElement>('.tt-live')!;
    const proto = CanvasRenderingContext2D.prototype;
    const { drawImage, fillRect, getImageData } = proto;
    const make = document.createElement;
    let area = 0;
    const made: string[] = [];
    const frames: number[] = [];
    const note = (c: CanvasRenderingContext2D, w: number, h: number): void => {
      const m = c.getTransform();
      if (c.canvas === live) area += Math.min(live.width * live.height, Math.abs(m.a * m.d - m.b * m.c) * w * h);
    };
    proto.drawImage = function (this: CanvasRenderingContext2D, img: HTMLCanvasElement, ...a: number[]) {
      const [w, h] = a.length === 2 ? [img.width, img.height] : a.slice(-2);
      note(this, w!, h!);
      (drawImage as (...x: unknown[]) => void).call(this, img, ...a);
    } as typeof proto.drawImage;
    proto.fillRect = function (x, y, w, h) { note(this, w, h); fillRect.call(this, x, y, w, h); };
    proto.getImageData = function (this: CanvasRenderingContext2D, ...a: Parameters<typeof getImageData>) { made.push('getImageData'); return getImageData.apply(this, a); } as typeof getImageData;
    document.createElement = function (this: Document, name: string, o?: ElementCreationOptions) {
      if (name === 'canvas') made.push(String(new Error().stack));
      return make.call(this, name, o);
    } as typeof document.createElement;
    await new Promise<void>((end) => {
      const until = performance.now() + 12_000;
      const tick = (): void => {
        frames.push(area / (live.width * live.height));
        area = 0;
        if (performance.now() < until) requestAnimationFrame(tick);
        else end();
      };
      requestAnimationFrame(tick);
    });
    Object.assign(proto, { drawImage, fillRect, getImageData });
    document.createElement = make;
    frames.sort((a, b) => a - b);
    return { made, usual: frames[Math.floor(frames.length / 2)]!, high: frames[Math.floor(frames.length * 0.95)]! };
  });
  const cost = await watched;
  test.info().annotations.push({ type: 'paint', description: JSON.stringify(cost) });
  expect(cost.made, 'canvases made or read during the fight').toEqual([]);
  expect(cost.high, 'screens painted in a busy frame').toBeLessThanOrEqual(3);

  await expect(page.getByTestId('titan-result')).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId('titan-result').locator('.tt-medal')).toBeVisible();
  await expect(page.getByTestId('titan-result').locator('.tt-prize')).not.toHaveCount(0);
  await expect(page.getByTestId('titan-next')).toHaveText('Next stage');
  await page.waitForTimeout(3500); // the prizes have landed
  await page.getByTestId('titan-back').click();
  await expect(page.getByTestId('titan-fight')).toHaveCount(0);
  await expect.poll(() => page.evaluate((key) => (JSON.parse(localStorage.getItem(key)!) as SaveState).titan.medals[5], SAVE_KEY)).toBe(1);
});

test('a loss blames nobody: it shows the way made, offers slower blows, and starts again', async ({ page }) => {
  await openCard(page, FURNACE, { losses: Array.from({ length: 24 }, (_, i) => (i === 15 ? 2 : 0)) });
  await expect(page.getByTestId('titan-slower')).toHaveAttribute('aria-checked', 'false');
  await page.getByTestId('titan-start').click();
  await expect(page.getByTestId('titan-result')).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId('titan-result')).toContainText('Part 1 reached');
  await expect(page.getByTestId('titan-way')).toBeVisible();
  await page.getByTestId('titan-slower').click();
  await expect(page.getByTestId('titan-slower')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('titan-retry').click();
  await expect.poll(async () => (await probe(page))?.act).toBe('string');
  expect((await probe(page))!.flames).toBeGreaterThanOrEqual(4);
});

test('Fight shows at once that it was tapped, and a card closed in the meantime starts nothing', async ({ page }) => {
  await page.route('**/titan-magma*', async (route) => {
    await new Promise((ok) => setTimeout(ok, 6000));
    await route.continue().catch(() => undefined); // the page may be gone by then
  });
  await openCard(page);
  const fight = page.getByTestId('titan-start');
  await fight.click();
  await expect(fight).toBeDisabled();
  await expect(fight).toHaveText('Getting ready');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('titan-fight')).toHaveCount(0);
  await page.evaluate((t) => window.__GEODE_DEBUG__!.openTitan(t), FURNACE);
  await expect(fight).toBeEnabled();
  await page.waitForTimeout(2500); // longer than any start waits for its pictures
  await expect(page.getByTestId('titan-intro')).toBeVisible();
  await expect(fight).toHaveText('Fight');
  // and a tap that is meant does begin
  await fight.click();
  await expect.poll(async () => (await probe(page))?.act, { timeout: 8000 }).toBeTruthy();
});

for (const [width, height] of [[390, 745], [320, 568]] as const) {
  test(`her riddle is answered on the seals she wears as well, ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openCard(page, 3);
    await page.getByTestId('titan-start').click();
    // tapped inside the page: a round trip for each seal would use up her patience
    const told = await page.evaluate(() => new Promise<{ tapped: number; flames: number; asked: number; far: boolean }>((ok) => {
      const root = document.querySelector('[data-testid="titan-fight"]')!;
      let id = 0;
      let asked = 0;
      let next = 0;
      let tapped = 0;
      let far = true;
      const look = (now: number): void => {
        const g = window.__GEODE_DEBUG__!.titanFight;
        if (!g) return void requestAnimationFrame(look); // his pictures are still on their way
        const m = g.move;
        if (id && (!m || m.id !== id || m.answered)) return ok({ tapped, flames: g.flames, asked, far });
        requestAnimationFrame(look);
        if (!m?.order || !m.answer || now < next) return;
        if (!id) { id = m.id; asked = m.order.length; }
        const at = g.seals[m.order[m.tapped]!]!;
        const box = root.getBoundingClientRect();
        far &&= at.y < box.height * 0.76; // on her, not on the stones under the thumb
        next = now + 150;
        tapped++;
        for (const kind of ['pointerdown', 'pointerup']) {
          root.dispatchEvent(new PointerEvent(kind, { bubbles: true, cancelable: true, pointerId: 7, isPrimary: true, clientX: box.left + at.x, clientY: box.top + at.y }));
        }
      };
      requestAnimationFrame(look);
    }));
    expect(told.asked).toBeGreaterThan(1);
    expect(told).toEqual({ tapped: told.asked, asked: told.asked, flames: 5, far: true });
  });
}

test('stops when it should, counts back in, and is played by keys too', async ({ page }) => {
  await openCard(page);
  await page.getByTestId('titan-start').click();
  await expect.poll(async () => (await probe(page))?.act).toBe('string');
  await page.getByTestId('titan-pause').click();
  await expect(page.getByTestId('titan-paused')).toContainText('Paused');
  const { time } = (await probe(page))!;
  await page.waitForTimeout(700);
  expect((await probe(page))!.time).toBe(time);
  await page.getByTestId('titan-resume').click();
  await expect(page.getByTestId('titan-paused')).toContainText('3');
  await expect.poll(async () => (await probe(page))!.time, { timeout: 5000 }).toBeGreaterThan(time);

  // the space bar answers a parry as a finger does
  await page.evaluate(() => {
    const press = (type: string): void => {
      document.querySelector('[data-testid="titan-fight"]')!.dispatchEvent(new KeyboardEvent(type, { bubbles: true, cancelable: true, key: ' ', code: 'Space' }));
    };
    let done = 0;
    const tick = (): void => {
      requestAnimationFrame(tick);
      const m = window.__GEODE_DEBUG__!.titanFight?.move;
      if (m?.verb === 'parry' && !m.answered && m.real && m.id !== done && m.left <= -0.03) { done = m.id; press('keydown'); press('keyup'); }
    };
    tick();
  });
  await expect.poll(async () => (await probe(page))!.armour[0], { timeout: 20_000 }).toBeLessThan(100);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('titan-paused')).toContainText('Paused');
  await page.getByTestId('titan-leave').click();
  await expect(page.getByTestId('titan-fight')).toHaveCount(0);
});

test('leaving the app stops the duel; it goes on by itself only if it had stopped itself', async ({ page }) => {
  await openCard(page);
  await page.getByTestId('titan-start').click();
  await expect.poll(async () => (await probe(page))?.act).toBe('string');
  const app = (state: 'hidden' | 'visible') => page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
  const time = async () => (await probe(page))!.time;

  // away and back in the middle of a blow: it stands still, counts 3, 2, 1 and goes on
  await app('hidden');
  const first = await time();
  await page.waitForTimeout(400);
  expect(await time()).toBe(first);
  await app('visible');
  await expect(page.getByTestId('titan-paused')).toContainText('3');
  expect(await time()).toBe(first);
  // away again while it counts: it counts anew
  await app('hidden');
  await page.waitForTimeout(400);
  expect(await time()).toBe(first);
  await app('visible');
  await expect.poll(time, { timeout: 5000 }).toBeGreaterThan(first);

  // stopped by hand: it waits for the hand
  await page.getByTestId('titan-pause').click();
  const second = await time();
  await app('hidden');
  await app('visible');
  await page.waitForTimeout(3500);
  await expect(page.getByTestId('titan-paused')).toContainText('Paused');
  expect(await time()).toBe(second);
  await page.getByTestId('titan-resume').click();
  await expect.poll(time, { timeout: 5000 }).toBeGreaterThan(second);
});

for (const [width, height] of [[320, 568], [375, 667], [390, 745], [390, 844], [430, 932], [844, 390], [1280, 800]] as const) {
  test(`fits ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    // the longest name of the eight
    await openCard(page, 3);
    const card = await page.evaluate(() => {
      const body = document.querySelector('.tt-card')!;
      return { over: body.scrollHeight - body.clientHeight, small: [...body.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height < 44).length };
    });
    expect(card.over, 'the card fits without scrolling').toBeLessThanOrEqual(1);
    expect(card.small, 'plates under 44 px').toBe(0);
    await page.getByTestId('titan-start').click();
    await expect.poll(async () => (await probe(page))?.act).toBe('string');
    const faults = await page.evaluate(() => {
      const out: string[] = [];
      const shell = document.querySelector('.tt-screen')!.getBoundingClientRect();
      const parts = ['.tt-stage', '.tt-head > b', '.tt-pause', '.tt-lantern', '.tt-armour'].map((q) => [q, document.querySelector(q)!] as const);
      const text = document.createRange();
      const boxes = parts.map(([q, n]) => {
        text.selectNodeContents(n);
        return [q, q.endsWith('b') ? text.getBoundingClientRect() : n.getBoundingClientRect()] as const;
      });
      boxes.forEach(([q, a], i) => {
        if (a.left < shell.left || a.right > shell.right + 0.5 || a.top < shell.top) out.push(`${q} leaves the screen`);
        for (const [p, b] of boxes.slice(i + 1)) {
          if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) out.push(`${q} touches ${p}`);
        }
      });
      return out;
    });
    expect(faults).toEqual([]);
  });
}

test('the hall shows all eight, today\'s restless one and the chest for the stars, and leads back to itself', async ({ page }) => {
  const FULL = 0b111_111_111;
  await openCard(page, FURNACE, { medals: [3, 3, 3, 1, 0, 0, 0, 0, 0], stars: [FULL, FULL, FULL, 1, 0, 0, 0, 0, 0] });
  await page.getByTestId('drawer-close').click();
  await expect(page.getByTestId('titan-fight')).toHaveCount(0);
  await page.getByTestId('nav-map').click();
  await page.getByTestId('titans-open').click();
  const hall = page.getByTestId('titan-hall');
  await expect(hall).toBeVisible();
  await expect(page.getByTestId('titan-star-count')).toHaveText('28 of 72 stars');
  await expect(hall.locator('.th-card')).toHaveCount(8);

  const chests = () => page.evaluate((key) => (JSON.parse(localStorage.getItem(key)!) as SaveState).chestsReady, SAVE_KEY);
  const before = await chests();
  await page.getByTestId('titan-star-chest').click();
  await expect(page.getByTestId('titan-star-chest')).toHaveCount(0);
  await expect.poll(chests).toBe(before + 1);

  await page.getByTestId('titan-restless-go').click();
  await expect(page.getByTestId('titan-intro')).toContainText('Restless today');
  await page.keyboard.press('Escape');
  await expect(hall).toBeVisible();
  for (const [width, height] of [[320, 568], [375, 667], [390, 745], [844, 390], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    const wrong = await hall.evaluate((root) => {
      const bad: string[] = [];
      for (const box of root.querySelectorAll<HTMLElement>('.th-card, .th-restless, .th-mark')) {
        const b = box.getBoundingClientRect();
        for (const n of box.querySelectorAll<HTMLElement>('b, small, p, .th-sleeps, .th-head')) {
          const r = n.getBoundingClientRect();
          if (r.right > b.right + 1 || r.bottom > b.bottom + 1 || r.left < b.left - 1 || r.top < b.top - 1) bad.push(n.textContent || n.className);
        }
      }
      return bad;
    });
    expect(wrong, `${width}x${height}`).toEqual([]);
  }
  await page.getByTestId('drawer-close').click();
  await expect(page.getByTestId('titan-fight')).toHaveCount(0);
});
