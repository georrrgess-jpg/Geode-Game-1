/**
 * End-to-end verification against the production build (vite preview), driven through the DOM test
 * ids and window.__GEODE_DEBUG__ from docs/CONTRACT.md. Writes the five review screenshots.
 */
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HAMMERS } from '../../src/data/catalog';
import { hammerCost, luckCost } from '../../src/game/balance';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import type { GeodeDebug, SaveState } from '../../src/shared/types';

const SHOTS = fileURLToPath(new URL('../../screenshots/', import.meta.url));
mkdirSync(SHOTS, { recursive: true });
const shot = (name: string): string => `${SHOTS}${name}`;

/** Every test fails on a console error, an uncaught exception or a request leaving the game's origin. */
const test = base.extend<{ cleanRun: void }>({
  cleanRun: [
    async ({ page, baseURL }, use) => {
      const problems: string[] = [];
      page.on('console', (m) => {
        if (m.type() === 'error') problems.push(`console.error: ${m.text()} ${m.location().url}`);
      });
      page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
      page.on('request', (r) => {
        const url = r.url();
        if (!url.startsWith(baseURL!) && !url.startsWith('data:') && !url.startsWith('blob:')) {
          problems.push(`external request: ${url}`);
        }
      });
      await use();
      expect(problems, 'console errors, page errors and external requests').toEqual([]);
    },
    { auto: true },
  ],
});

// ---------- game helpers ----------

const dbg = <K extends keyof GeodeDebug>(page: Page, key: K): Promise<GeodeDebug[K]> =>
  page.evaluate((k) => window.__GEODE_DEBUG__![k], key) as Promise<GeodeDebug[K]>;

const readSave = (page: Page): Promise<SaveState> =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null') as SaveState, SAVE_KEY);

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await expect(page.getByTestId('crack-btn')).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForTimeout(600); // first geode lands, HUD entrance finishes
}

async function boot(page: Page): Promise<void> {
  await page.goto('/');
  await ready(page);
}

/** Puts a save in place before the game's first load only, so a later reload keeps real progress. */
async function seed(page: Page, save: Partial<SaveState>): Promise<void> {
  const json = JSON.stringify({ ...defaultSave(), ...save });
  await page.addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem('e2e-seeded')) return;
      sessionStorage.setItem('e2e-seeded', '1');
      localStorage.setItem(key!, value!);
    },
    [SAVE_KEY, json],
  );
}

const isShown = (page: Page, id: string): Promise<boolean> => page.getByTestId(id).first().isVisible();

/** Click; a control with a never-ending pulse animation is not "stable", so force as a last resort. */
async function press(target: Locator): Promise<void> {
  try {
    await target.click({ timeout: 4_000 });
  } catch {
    await target.click({ force: true, timeout: 4_000 });
  }
}

/** Closes whichever modal, sheet or offer is blocking play. */
async function dismissOne(page: Page): Promise<boolean> {
  if (await isShown(page, 'offline-claim')) {
    await press(page.getByTestId('offline-claim'));
  } else if (await isShown(page, 'reveal')) {
    await page.waitForTimeout(500); // reveal cards ignore dismiss taps for 450ms
    if (await isShown(page, 'reveal-continue')) await press(page.getByTestId('reveal-continue'));
  } else if (await isShown(page, 'drawer')) {
    await press(page.getByTestId('drawer-close').first());
  } else if (await isShown(page, 'recut-sell')) {
    await press(page.getByTestId('recut-sell'));
  } else {
    return false;
  }
  await page.waitForTimeout(400);
  return true;
}

/** Waits until nothing blocks input and the game has stayed ready for a moment. */
async function settle(page: Page): Promise<void> {
  const deadline = Date.now() + 30_000;
  let calm = 0;
  while (Date.now() < deadline) {
    if (await dismissOne(page)) {
      calm = 0;
      continue;
    }
    const phase = await dbg(page, 'phase');
    calm = phase === 'IDLE' || phase === 'FEVER' ? calm + 1 : 0;
    if (calm >= 4) return;
    await page.waitForTimeout(120);
  }
  throw new Error(`the game never became ready (phase ${await dbg(page, 'phase')})`);
}

/**
 * Watches the needle inside the page and presses CRACK on the frame it is near the centre.
 * Returns false if no swing started (something appeared over the game).
 */
function swing(page: Page): Promise<boolean> {
  return page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const started = performance.now();
        const tick = (): void => {
          const game = window.__GEODE_DEBUG__!;
          const age = performance.now() - started;
          const canPlay = game.phase === 'IDLE' || game.phase === 'FEVER';
          // After a few seconds give up on precision and just swing.
          if (canPlay && (Math.abs(game.needle - 0.5) <= 0.04 || age > 4_000)) {
            const button = document.querySelector('[data-testid="crack-btn"]')!;
            const init = { bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true };
            button.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1 }));
            button.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 }));
            // the press changed the phase synchronously; widen the narrowed type
            if ((game.phase as string) === 'SWINGING') return resolve(true);
          }
          if (age > 6_000) return resolve(false);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
}

const impact = (page: Page): Promise<unknown> =>
  page.waitForFunction(() => window.__GEODE_DEBUG__!.phase !== 'SWINGING');

/** Splits one geode and returns how many swings it took (3 for a Mega-Geode). */
async function crackOne(page: Page): Promise<number> {
  await settle(page);
  const before = await dbg(page, 'totalCracks');
  let swings = 0;
  for (let attempt = 0; attempt < 10; attempt++) {
    if (await swing(page)) {
      swings++;
      await impact(page);
    } else {
      await settle(page);
    }
    if ((await dbg(page, 'totalCracks')) > before) return swings;
    await page.waitForTimeout(250);
  }
  throw new Error('the geode never split');
}

// ---------- layout audit ----------

interface AuditOptions {
  /** Test ids that must be on screen, clickable and not overlapping each other. */
  required?: string[];
  /** Test ids checked for overlap only when they happen to be visible. */
  optional?: string[];
  /** Check that every button is at least 44px. */
  touchTargets?: boolean;
}

const HUD_IDS = [
  'coins', 'gems', 'artisan', 'mute-btn', 'settings-btn', 'tier-chip', 'shelf-btn', 'shop-btn',
  'fever-strip', 'upgrade-hammer', 'upgrade-geode', 'upgrade-luck', 'upgrade-chisel', 'crack-btn',
];
const HUD_OPTIONAL = ['streak', 'prestige-btn'];

/** Returns a description of every layout fault currently on screen. */
function audit(page: Page, o: AuditOptions = {}): Promise<string[]> {
  const options = { required: [], optional: [], touchTargets: true, ...o };
  return page.evaluate(({ required, optional, touchTargets }) => {
    const faults: string[] = [];
    const shell = document.getElementById('shell')!.getBoundingClientRect();
    const name = (el: Element): string =>
      (el as HTMLElement).dataset.testid ?? `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''}`;
    const shown = (el: Element): boolean => {
      const r = el.getBoundingClientRect();
      return (
        el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
        r.width > 1 && r.height > 1 &&
        r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight
      );
    };
    const inside = (r: DOMRect, box: DOMRect, slack: number): boolean =>
      r.left >= box.left - slack && r.right <= box.right + slack &&
      r.top >= box.top - slack && r.bottom <= box.bottom + slack;
    /** True when an ancestor scrolls vertically, so content below its fold is not a fault. */
    const scrolled = (el: Element): boolean => {
      for (let p = el.parentElement; p && p.id !== 'shell'; p = p.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return true;
      }
      return false;
    };

    // The page itself must never scroll.
    for (const root of [document.documentElement, document.body]) {
      if (root.scrollWidth > innerWidth + 1) faults.push(`page overflows horizontally (${root.scrollWidth} > ${innerWidth})`);
      if (root.scrollHeight > innerHeight + 1) faults.push(`page overflows vertically (${root.scrollHeight} > ${innerHeight})`);
    }
    window.scrollTo(200, 200);
    if (window.scrollX !== 0 || window.scrollY !== 0) faults.push('page can be scrolled');

    const boxes: Array<{ id: string; r: DOMRect }> = [];
    for (const id of [...required, ...optional]) {
      const el = document.querySelector(`[data-testid="${id}"]`);
      if (!el || !shown(el)) {
        if (required.includes(id)) faults.push(`${id} is not visible`);
        continue;
      }
      const r = el.getBoundingClientRect();
      if (!inside(r, shell, 1)) faults.push(`${id} sticks out of the game area`);
      boxes.push({ id, r });
      if (el instanceof HTMLButtonElement && required.includes(id)) {
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (hit && !el.contains(hit)) faults.push(`${id} is covered by ${name(hit)}`);
      }
    }
    boxes.forEach((a, i) => {
      for (const b of boxes.slice(i + 1)) {
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (w > 1 && h > 1) faults.push(`${a.id} overlaps ${b.id} by ${Math.round(w)}x${Math.round(h)}px`);
      }
    });

    if (touchTargets) {
      for (const el of document.querySelectorAll<HTMLElement>('button, [role="button"]')) {
        if (!shown(el)) continue;
        const min = el.dataset.testid === 'tier-chip' ? 40 : 44; // the contract fixes the chip at 40px tall
        // offset sizes ignore transforms, so a pulsing button is measured at rest.
        if (el.offsetWidth < min - 0.5 || el.offsetHeight < min - 0.5) {
          faults.push(`${name(el)} is only ${el.offsetWidth}x${el.offsetHeight}px`);
        }
      }
    }

    // Text must stay inside the game area and inside its own button.
    const walker = document.createTreeWalker(document.getElementById('shell')!, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement!;
      if (!node.textContent?.trim() || !shown(parent)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.width < 1) continue;
      const text = node.textContent.trim().slice(0, 30);
      if (!scrolled(parent) && !inside(r, shell, 2)) faults.push(`text "${text}" leaves the game area`);
      const button = parent.closest('button');
      if (button && (r.left < button.getBoundingClientRect().left - 2 || r.right > button.getBoundingClientRect().right + 2)) {
        faults.push(`text "${text}" overflows ${name(button)}`);
      }
    }
    return faults;
  }, options);
}

async function expectClean(page: Page, label: string, options: AuditOptions = {}): Promise<void> {
  expect.soft(await audit(page, options), `layout: ${label}`).toEqual([]);
}

const expectMainHud = (page: Page, label: string): Promise<void> =>
  expectClean(page, label, { required: HUD_IDS, optional: HUD_OPTIONAL });

/** Opens a bottom sheet, audits it and returns a screenshot of it. */
async function openDrawer(page: Page, opener: string, kind: string, contents: string[]): Promise<Buffer> {
  await press(page.getByTestId(opener));
  const drawer = page.getByTestId('drawer');
  await expect(drawer).toBeVisible();
  await expect(drawer).toHaveAttribute('data-drawer', kind);
  await page.waitForTimeout(700); // sheet spring
  for (const id of contents) await expect(page.getByTestId(id).first()).toBeAttached();
  await expectClean(page, `${kind} drawer`, { required: ['drawer-close'] });
  const sideways = await drawer.evaluate((root) =>
    [root, ...root.querySelectorAll('*')]
      .filter((el) => /(auto|scroll)/.test(getComputedStyle(el).overflowX))
      .filter((el) => el.scrollWidth > el.clientWidth + 1 && !/tab/i.test(el.getAttribute('class') ?? ''))
      .map((el) => el.getAttribute('class') ?? el.tagName),
  );
  expect.soft(sideways, `${kind} drawer scrolls sideways`).toEqual([]);
  return page.screenshot();
}

async function closeDrawer(page: Page): Promise<void> {
  await press(page.getByTestId('drawer-close').first());
  await expect(page.getByTestId('drawer')).toBeHidden();
}

const SHELF_IDS = ['pedestal', ...Array.from({ length: 8 }, (_, i) => `shelf-tab-${i + 1}`)];
const SHOP_IDS = HAMMERS.map((h) => `hammer-card-${h.id}`);
const TIER_IDS = Array.from({ length: 8 }, (_, i) => `tier-row-${i + 1}`);
const SETTINGS_IDS = ['mute-toggle', 'music-toggle', 'reset-btn'];

// ---------- tests ----------

test('the first pointerdown unlocks audio and a tap on the workbench strikes', async ({ page }) => {
  await boot(page);
  expect(await dbg(page, 'audioState')).toBe('none');
  await page.screenshot({ path: shot('01_initial_t1.png') });
  const box = (await page.locator('#shell').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(() => dbg(page, 'audioState')).toBe('running');
  await expect.poll(() => dbg(page, 'totalCracks')).toBe(1);
});

for (const [width, height] of [[390, 844], [360, 640]] as const) {
  test(`layout holds at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await boot(page);
    await expectMainHud(page, 'first screen');
    const crack = (await page.getByTestId('crack-btn').boundingBox())!;
    expect(crack.height).toBeGreaterThanOrEqual(60);

    await openDrawer(page, 'shelf-btn', 'shelf', SHELF_IDS);
    expect(await page.getByTestId('pedestal').count()).toBe(6);
    await closeDrawer(page);
    await openDrawer(page, 'shop-btn', 'shop', SHOP_IDS);
    await closeDrawer(page);
    await openDrawer(page, 'upgrade-geode', 'tiers', TIER_IDS); // unaffordable, so it opens the list
    await closeDrawer(page);
    await openDrawer(page, 'settings-btn', 'settings', SETTINGS_IDS);
    await closeDrawer(page);

    await crackOne(page);
    await settle(page);
    if (width === 360) await page.screenshot({ path: shot('05_compact_360x640.png') });

    // Re-cut pill over the timing bar.
    await page.evaluate(() => window.__GEODE_DEBUG__!.forceRecut());
    expect(await swing(page)).toBe(true);
    await expect(page.getByTestId('recut-sell')).toBeVisible();
    await page.waitForTimeout(500);
    await expectClean(page, 're-cut offer', { required: ['recut-sell', 'recut-go'] });

    // Huge balances must not push anything out of place.
    await settle(page);
    await page.evaluate(() => {
      window.__GEODE_DEBUG__!.grantCoins(987_654_321_000);
      window.__GEODE_DEBUG__!.grantGems(98_765_432);
    });
    await page.waitForTimeout(1_500);
    await settle(page);
    await expectMainHud(page, 'huge balances');
  });
}

test('desktop shows a centred portrait card and nothing scrolls, even in short landscape', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await boot(page);
  const card = (await page.locator('#shell').boundingBox())!;
  expect(card.width / card.height).toBeLessThan(0.65);
  expect(Math.abs(card.x + card.width / 2 - 640)).toBeLessThan(2);
  await expectMainHud(page, 'desktop');

  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(600);
  await expectClean(page, 'short landscape', { touchTargets: false });
  await expect(page.getByTestId('crack-btn')).toBeInViewport();
});

test('a full session: 12+ cracks, Mega-Geode, Fever, upgrades, shelf, shop and reload', async ({ page }) => {
  await boot(page);
  await press(page.getByTestId('crack-btn')); // a real gesture first, to unlock audio
  await expect.poll(() => dbg(page, 'totalCracks')).toBe(1);

  let mostSwings = 0;
  let sawFever = false;
  let goodAim = false;
  for (let i = 0; i < 20 && (await dbg(page, 'totalCracks')) < 13; i++) {
    mostSwings = Math.max(mostSwings, await crackOne(page));
    const grade = await dbg(page, 'lastGrade');
    if (!goodAim && (grade === 'PERFECT' || grade === 'JACKPOT')) {
      goodAim = true;
      await page.waitForTimeout(350);
      await page.screenshot({ path: shot('02_perfect_split.png') });
    }
    if (!sawFever && (await dbg(page, 'totalCracks')) >= 10) {
      await expect.poll(() => dbg(page, 'feverActive'), { timeout: 8_000 }).toBe(true);
      sawFever = true;
      await page.waitForTimeout(700); // banner and golden rain
      await page.screenshot({ path: shot('03_fever_or_recut.png') });
      await expectMainHud(page, 'gold fever');
    }
  }
  expect(await dbg(page, 'totalCracks')).toBeGreaterThanOrEqual(12);
  expect(goodAim, 'at least one PERFECT or better').toBe(true);
  expect(mostSwings, 'a Mega-Geode needed three swings').toBeGreaterThanOrEqual(3);
  expect(sawFever, 'Gold Fever started naturally').toBe(true);

  // Upgrades: the price leaves the purse and the level sticks.
  await expect.poll(() => dbg(page, 'feverActive'), { timeout: 12_000 }).toBe(false);
  await settle(page);
  await page.evaluate(() => window.__GEODE_DEBUG__!.grantCoins(10_000));
  await page.waitForTimeout(300);
  let coins = await dbg(page, 'coins');
  await press(page.getByTestId('upgrade-hammer'));
  await expect.poll(() => dbg(page, 'coins')).toBe(coins - hammerCost(1));
  coins -= hammerCost(1);
  await settle(page);
  await press(page.getByTestId('upgrade-luck'));
  await expect.poll(() => dbg(page, 'coins')).toBe(coins - luckCost(1));
  await settle(page);
  expect(await readSave(page)).toMatchObject({ hammerLevel: 2, luckLevel: 2 });

  // Shelf and shop, side by side in one review image.
  const shelf = await openDrawer(page, 'shelf-btn', 'shelf', SHELF_IDS);
  await closeDrawer(page);
  await page.evaluate(() => window.__GEODE_DEBUG__!.grantGems(100));
  await openDrawer(page, 'shop-btn', 'shop', SHOP_IDS);
  const card = page.getByTestId('hammer-card-magnet');
  const buy = card.locator('button');
  await press((await buy.count()) ? buy.first() : card);
  await expect.poll(async () => (await readSave(page)).ownedHammers).toContain('magnet');
  await page.waitForTimeout(600);
  if (await isShown(page, 'reveal')) await dismissOne(page);
  if (!(await isShown(page, 'drawer'))) await press(page.getByTestId('shop-btn'));
  await page.waitForTimeout(700);
  const shop = await page.screenshot();

  const sheet = await page.context().newPage();
  await sheet.setViewportSize({ width: 796, height: 844 });
  const img = (png: Buffer): string => `<img width="390" height="844" src="data:image/png;base64,${png.toString('base64')}">`;
  await sheet.setContent(`<body style="margin:0;display:flex;gap:16px;background:#1E1B2E">${img(shelf)}${img(shop)}</body>`);
  await sheet.screenshot({ path: shot('04_shelf_and_shop.png') });
  await sheet.close();
  await settle(page);

  // Persistence across a reload.
  await press(page.getByTestId('mute-btn'));
  const before = {
    coins: await dbg(page, 'coins'),
    gems: await dbg(page, 'gems'),
    totalCracks: await dbg(page, 'totalCracks'),
    artisanLevel: await dbg(page, 'artisanLevel'),
  };
  await page.reload();
  await ready(page);
  expect({
    coins: await dbg(page, 'coins'),
    gems: await dbg(page, 'gems'),
    totalCracks: await dbg(page, 'totalCracks'),
    artisanLevel: await dbg(page, 'artisanLevel'),
  }).toEqual(before);
  const saved = await readSave(page);
  expect(saved).toMatchObject({ hammerLevel: 2, luckLevel: 2, muted: true });
  expect(saved.ownedHammers).toContain('magnet');
  expect(Object.keys(saved.discovered).length).toBeGreaterThan(0);
});

test('re-cut: the dial and the sale both pay and play resumes', async ({ page }) => {
  await boot(page);
  await press(page.getByTestId('crack-btn'));
  await settle(page);

  await page.evaluate(() => window.__GEODE_DEBUG__!.forceRecut());
  let coins = await dbg(page, 'coins');
  expect(await swing(page)).toBe(true);
  await expect(page.getByTestId('recut-go')).toBeVisible();
  await press(page.getByTestId('recut-go'));
  await expect.poll(() => dbg(page, 'phase')).toBe('RECUT');
  await page.waitForTimeout(500);
  await press(page.getByTestId('crack-btn'));
  await expect.poll(() => dbg(page, 'coins')).toBeGreaterThan(coins);
  await settle(page);

  await page.evaluate(() => window.__GEODE_DEBUG__!.forceRecut());
  coins = await dbg(page, 'coins');
  expect(await swing(page)).toBe(true);
  await expect(page.getByTestId('recut-sell')).toBeVisible();
  await press(page.getByTestId('recut-sell'));
  await expect.poll(() => dbg(page, 'coins')).toBeGreaterThan(coins);
  await settle(page);
});

test('a forced Mega-Geode takes three swings and particles stay capped', async ({ page }) => {
  await boot(page);
  await press(page.getByTestId('crack-btn'));
  await settle(page);
  await page.evaluate(() => window.__GEODE_DEBUG__!.forceMega());
  expect(await crackOne(page)).toBe(3);
  await settle(page);
  await page.evaluate(() => window.__GEODE_DEBUG__!.forceFever());
  await expect.poll(() => dbg(page, 'feverActive')).toBe(true);
  let peak = 0;
  for (let i = 0; i < 4; i++) {
    await swing(page);
    await page.waitForTimeout(150);
    peak = Math.max(peak, await dbg(page, 'particles'));
  }
  expect(peak).toBeGreaterThan(0);
  expect(peak).toBeLessThanOrEqual(180);
});

test('offline earnings wait in a chest until claimed', async ({ page }) => {
  await seed(page, { chiselLevel: 3, lastSeen: Date.now() - 2 * 3_600_000 });
  await boot(page);
  await expect(page.getByTestId('offline-modal')).toBeVisible();
  await page.waitForTimeout(700);
  await expectClean(page, 'offline modal', { required: ['offline-claim'] });
  expect(await dbg(page, 'coins')).toBe(0);
  await press(page.getByTestId('offline-claim'));
  await expect(page.getByTestId('offline-modal')).toBeHidden();
  await expect.poll(() => dbg(page, 'coins')).toBeGreaterThan(0);
  await settle(page);
});

test('prestige appears once T6 is unlocked and its sheet fits the small screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await seed(page, { unlockedTier: 6, selectedTier: 6, lifetimeCoins: 4_000_000, artisanLevel: 26, gems: 500 });
  await boot(page);
  await settle(page);
  await expectClean(page, 'late game', { required: [...HUD_IDS, 'prestige-btn'], optional: ['streak'] });
  await openDrawer(page, 'prestige-btn', 'prestige', ['prestige-go']);
  await closeDrawer(page);
});

test('still plays when storage is blocked, as in a sandboxed frame', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });
  await boot(page);
  await crackOne(page);
  await crackOne(page);
  expect(await dbg(page, 'totalCracks')).toBe(2);
});
