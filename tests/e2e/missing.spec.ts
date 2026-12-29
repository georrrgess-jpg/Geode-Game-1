/**
 * The game without its files. Pictures blocked, sounds blocked, packs five seconds late, a browser that
 * refuses to decode ahead, one that refuses sound: each time the title, some strikes, every page, a Titan,
 * a key, an egg and the Deep Dig. Whatever a player can press must show what it is, and nothing may wait
 * for a file that never comes.
 *
 *   npx playwright test missing                       about three minutes
 *   MISSING_SHOTS=<folder> npx playwright test missing    keeps a picture of every stop
 */
import { expect, test, type Page } from '@playwright/test';
import { TUTORIAL_DONE } from '../../src/game/balance';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';

const SHOTS = process.env.MISSING_SHOTS;

const today = (): string => {
  const d = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};

/** Far enough along that every door is open, with a key, a lantern and a chest in hand. */
const save = (): object => {
  const base = defaultSave();
  return {
    ...base, tutorial: TUTORIAL_DONE, coins: 9e6, gems: 1900, lifetimeCoins: 9e7, hammerLevel: 34, luckLevel: 18, chiselLevel: 11,
    unlockedTier: 4, selectedTier: 4, artisanLevel: 19, artisanXp: 200, claimedLevels: Array.from({ length: 15 }, (_, i) => i + 2),
    totalCracks: 1700, rockCount: 1700, tierCracks: [400, 450, 500, 350, 0, 0, 0, 0, 0], ownedHammers: ['magnet', 'guard'], equippedHammer: 'magnet',
    discovered: { 'pebble-agate': 9, 'chalk-quartz': 8, 'milky-opal': 3 }, chestsReady: 1, dailyLast: today(), dailyCount: 6, lastSeen: Date.now(),
    vault: { ...base.vault, keys: 12 },
    dig: { ...base.dig, opened: true, lanterns: 3, ore: 100, bestFloor: 6, runs: 3 },
    buddies: { ...base.buddies, lead: 'pip', owned: { pip: { rocks: 320, seen: true } }, eggs: [], given: ['welcome'], firstDone: true, laid: 3, seed: 7 },
    tips: ['vault-intro', 'dig-tap', 'dig-air', 'dig-choose', 'recut', 'fever', 'mega', 'golden', 'buddy', 'chest', 'goal', 'road', 'map', 'hammers',
      'hire', 'fortune', 'shelf', 'skills', 'mastery', 'stars', 'epic', 'luck', 'chisel', 'dig'],
  };
};

class Visit {
  /** What went wrong, with the stop it was seen at. */
  readonly wrong: string[] = [];
  private stop = 'start';

  constructor(readonly page: Page, private readonly name: string) {
    page.on('pageerror', (e) => this.wrong.push(`${this.stop}: ${e.message}`));
    page.on('console', (m) => {
      // the browser itself notes a file it was refused
      const refused = m.text().startsWith('Failed to load resource') && /\/(art|audio)\//.test(m.location().url);
      if (m.type() === 'error' && !refused) this.wrong.push(`${this.stop}: ${m.text()}`);
    });
  }

  async open(): Promise<void> {
    await this.page.addInitScript(([key, raw]) => localStorage.setItem(key!, raw!), [SAVE_KEY, JSON.stringify(save())]);
    await this.page.goto('/');
    await this.page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  }

  readonly press = (id: string): Promise<void> => this.page.getByTestId(id).first().evaluate((n) => (n as HTMLElement).click());

  /** Every button and picture in sight shows something. What is bare for a moment only is being drawn. */
  async look(stop: string): Promise<void> {
    this.stop = stop;
    let found = await this.bare();
    if (found.length) {
      await this.page.waitForTimeout(400);
      const still = await this.bare();
      found = found.filter((f) => still.includes(f));
    }
    this.wrong.push(...found.map((f) => `${stop}: ${f}`));
    if (SHOTS) await this.page.screenshot({ path: `${SHOTS}/${this.name}-${stop}.png` });
  }

  private bare(): Promise<string[]> {
    return this.page.evaluate(() => {
      const bad = new Set<string>();
      const shell = document.getElementById('shell')!.getBoundingClientRect();
      const seen = (e: Element): boolean => {
        const r = e.getBoundingClientRect();
        return r.width > 2 && r.height > 2 && r.bottom > shell.top && r.top < shell.bottom && r.right > shell.left && r.left < shell.right
          && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      };
      const say = (e: Element): string => `${e.tagName.toLowerCase()}.${String(e.getAttribute('class') ?? '')}[${(e as HTMLElement).dataset?.testid ?? ''}]`;
      const broken = (i: HTMLImageElement): boolean => !i.getAttribute('src') || (i.complete && i.naturalWidth === 0);
      const paper = document.createElement('canvas');
      paper.width = paper.height = 12;
      const ink = paper.getContext('2d', { willReadFrequently: true })!;
      const painted = (c: HTMLCanvasElement): boolean => {
        if (!c.width || !c.height) return false;
        ink.clearRect(0, 0, 12, 12);
        ink.drawImage(c, 0, 0, 12, 12);
        return ink.getImageData(0, 0, 12, 12).data.some((v, i) => i % 4 === 3 && v > 12);
      };
      const paints = (e: Element, part?: string): boolean => {
        const s = getComputedStyle(e, part);
        if (part && (s.content === 'none' || s.content === 'normal')) return false;
        return s.maskImage !== 'none' || /url\("?(data|blob):/.test(s.backgroundImage) || (!!part && /["']\S+["']/.test(s.content));
      };
      for (const b of document.querySelectorAll('button, [role="button"], [role="tab"]')) {
        if (!seen(b)) continue;
        const label = (b as HTMLElement).innerText?.trim();
        // the floor of the mine draws a plain block of the rock's colour by itself; one that was dug away is a hole
        const block = b.matches('.dg-cell') && (b.matches('.is-deep') || getComputedStyle(b, '::before').backgroundImage.includes('gradient'));
        const drawn = !!label || block || [b, ...b.querySelectorAll('*')].some((e) => e instanceof SVGElement || (e instanceof HTMLImageElement && !broken(e))
          || (e instanceof HTMLCanvasElement && painted(e)) || (e !== b && getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)' && seen(e)) || paints(e) || paints(e, '::before') || paints(e, '::after'));
        if (!drawn) bad.add(`nothing on ${say(b)}`);
        if (!label && !b.getAttribute('aria-label') && !b.getAttribute('aria-labelledby') && !b.getAttribute('title') && !b.textContent?.trim()) bad.add(`no name for ${say(b)}`);
      }
      for (const i of document.querySelectorAll('img')) if (seen(i) && i.complete && broken(i) && i.getAttribute('src')) bad.add(`broken picture ${say(i)} in ${say(i.parentElement!)} ${i.getAttribute('src')!.slice(0, 60)}`);
      return [...bad];
    });
  }

  /** Strikes as the needle crosses the green, and waits for the next rock. */
  async strike(times: number): Promise<void> {
    const opened = await this.page.evaluate((times) => new Promise<number>((done) => {
      const g = window.__GEODE_DEBUG__!;
      const before = g.totalCracks;
      const until = performance.now() + times * 9000;
      const tick = (): void => {
        if (g.totalCracks >= before + times || performance.now() > until) return done(g.totalCracks - before);
        if (g.phase === 'IDLE' && Math.abs(g.needle - g.aim) < 0.04) {
          const o = { bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true };
          const b = document.querySelector('[data-testid="crack-btn"]')!;
          b.dispatchEvent(new PointerEvent('pointerdown', { ...o, buttons: 1 }));
          b.dispatchEvent(new PointerEvent('pointerup', { ...o, buttons: 0 }));
        }
        requestAnimationFrame(tick);
      };
      tick();
    }), times);
    if (opened < times) this.wrong.push(`${this.stop}: ${opened} rocks of ${times} opened`);
  }
}

const PAGES: Array<[page: string, door: string]> = [
  ['map', 'nav-map'], ['road', 'artisan'], ['shop', 'shop-btn'], ['skills', 'nav-skills'], ['shelf', 'shelf-btn'], ['goals', 'nav-goals'],
  ['settings', 'settings-btn'], ['power', 'upgrade-info-hammer'], ['fortune', 'upgrade-info-luck'], ['buddies', 'upgrade-info-chisel'],
];

/** Answers a Titan's blows badly and hits what it can: enough to see every part of a fight. */
function spar(): void {
  const root = document.querySelector('[data-testid="titan-fight"]')!;
  const box = root.getBoundingClientRect();
  const at = (kind: string, x: number, y: number): unknown =>
    root.dispatchEvent(new PointerEvent(kind, { bubbles: true, cancelable: true, pointerId: 7, isPrimary: true, clientX: box.left + x, clientY: box.top + y }));
  let last = 0;
  const frame = (now: number): void => {
    const g = window.__GEODE_DEBUG__!.titanFight;
    if (!g || !root.isConnected) return;
    if (now - last > 180) {
      const [x, y] = g.act === 'opening' && g.cores[0] ? [g.cores[0].x, g.cores[0].y] : [box.width / 2, box.height * 0.84];
      if (g.act === 'opening' || (g.move && !g.move.answered && g.move.left < 0.02)) {
        last = now;
        at('pointerdown', x, y);
        setTimeout(() => at('pointerup', x, y), 40);
      }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** `whole`: two strikes and the hatching to its end; the other visits take the short way. */
async function playThrough(page: Page, name: string, whole = false): Promise<void> {
  const v = new Visit(page, name);
  const id = (testid: string) => page.getByTestId(testid).first();
  await v.open();

  await expect(id('title-play')).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(500);
  await v.look('title');
  await v.press('title-play');
  await expect(page.getByTestId('title-screen')).toHaveCount(0, { timeout: 8000 });
  await v.look('bench');
  await v.strike(whole ? 2 : 1);
  await v.look('struck');

  for (const [stop, door] of PAGES) {
    await v.press(door);
    await expect(id('drawer-close')).toBeVisible();
    await page.waitForTimeout(350);
    await v.look(stop);
    await v.press('drawer-close');
    await expect(page.getByTestId('drawer')).toHaveCount(0);
  }

  await v.press('vault-btn');
  await expect(id('vault-open-1')).toBeVisible();
  await page.waitForTimeout(500);
  await v.look('vault');
  await v.press('vault-open-1');
  await page.waitForTimeout(900);
  await v.look('opening');
  await expect(id('vault-result-name')).toBeVisible({ timeout: 20_000 });
  await v.look('won');
  await v.press('vault-done');
  await expect(page.getByTestId('vault-opening')).toHaveCount(0);
  await v.press('vault-skins-btn');
  await page.waitForTimeout(400);
  await v.look('skins');
  await v.press('drawer-close');

  await page.evaluate(() => window.__GEODE_DEBUG__!.layEgg('workshop', 'golem'));
  await expect(id('nest')).toBeVisible();
  await v.press('nest');
  await expect(page.locator('.k-hatch')).toBeVisible();
  await page.waitForTimeout(900);
  await v.look('hatching');
  if (!whole) await v.press('hatch-skip');
  await expect(page.locator('.k-hatch.is-card')).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(400);
  await v.look('hatched');
  await expect(id('hatch-bring')).toBeEnabled();
  await v.press('hatch-bring');
  await expect(page.locator('.k-hatch')).toHaveCount(0);

  await v.press('dig-btn');
  await expect(id('dig-start')).toBeVisible();
  await page.waitForTimeout(400);
  await v.look('camp');
  await v.press('dig-start');
  await expect(id('dig-floor')).toHaveText('Floor 1');
  await page.waitForTimeout(400);
  const left = Number(await id('dig-swings').textContent());
  // (the floor takes no blow while the player climbs down)
  await expect(async () => {
    await page.locator('.dg-cell[data-reach="1"]').first().dispatchEvent('pointerdown', { button: 0 });
    expect(Number(await id('dig-swings').textContent())).toBeLessThan(left);
  }).toPass({ timeout: 10_000 });
  await v.look('floor');
  await v.press('dig-leave');
  await expect(page.getByTestId('dig-screen')).toHaveCount(0);

  await page.evaluate(() => window.__GEODE_DEBUG__!.openTitan(2));
  await expect(id('titan-intro')).toBeVisible();
  await page.waitForTimeout(400);
  await v.look('titan');
  await v.press('titan-start');
  await expect.poll(() => page.evaluate(() => window.__GEODE_DEBUG__!.titanFight?.act)).toBe('string');
  await page.evaluate(spar);
  await page.waitForTimeout(whole ? 3500 : 1500);
  await v.look('fight');

  expect(v.wrong).toEqual([]);
}

// (a press on something that is not there fails at once, not at the end of the test)
test.use({ actionTimeout: 10_000, viewport: { width: 390, height: 745 }, deviceScaleFactor: 1 });

test('every picture beside the page is blocked', async ({ page }) => {
  await page.route('**/art/**', (r) => r.abort());
  await playThrough(page, 'art', true);
});

test('every sound is blocked', async ({ page }) => {
  await page.route('**/audio/**', (r) => r.abort());
  await playThrough(page, 'audio');
});

test('every pack arrives five seconds late', async ({ page }) => {
  await page.route('**/pack/**', async (r) => {
    await new Promise((done) => setTimeout(done, 5000));
    await r.continue().catch(() => undefined); // the test may be over
  });
  await playThrough(page, 'late');
});

test('the browser refuses to decode pictures ahead', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLImageElement.prototype.decode = () => Promise.reject(new DOMException('refused', 'EncodingError'));
  });
  await playThrough(page, 'decode');
});

test('the browser refuses sound', async ({ page }) => {
  await page.addInitScript(() => {
    const refuse = class { constructor() { throw new DOMException('refused', 'NotSupportedError'); } };
    Object.assign(window, { AudioContext: refuse, webkitAudioContext: refuse, OfflineAudioContext: refuse });
  });
  await playThrough(page, 'silent');
});

test('a picture that comes late takes the place of its drawing', async ({ page }) => {
  let down = true;
  await page.route('**/art/{rank,map}/**', (r) => (down ? r.abort() : r.continue()));
  await page.addInitScript(() => (window.__SKIP_INTRO__ = true));
  await new Visit(page, 'heal').open();
  const badge = page.locator('.artisan-art');
  await expect(badge).toHaveAttribute('src', /^data:/);
  down = false;
  await expect(badge).toHaveAttribute('src', /art\/rank\/.*again/, { timeout: 15_000 });
});
