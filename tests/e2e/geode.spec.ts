/**
 * End-to-end verification against the production build (vite preview), driven through the DOM test
 * ids and window.__GEODE_DEBUG__ from docs/CONTRACT.md and docs/DESIGN_V2.md. Writes the review
 * screenshots. Most tests start as a returning player with the title screen skipped.
 */
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HAMMERS, MAX_TIER, getTier } from '../../src/data/catalog';
import { goalFor, levelRewards } from '../../src/data/rewards';
import { TUTORIAL_DONE, hammerCost, luckCost, rewardCoins, FEVER_EVERY, PRESTIGE_DIVISOR } from '../../src/game/balance';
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

/** The local calendar day, as the game writes it in `dailyLast`. */
function today(): string {
  const d = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/**
 * Puts a save in place before the game's first load only, so a later reload keeps real progress.
 * Unless told otherwise the player has finished the tutorial and already had today's gift.
 */
async function seed(page: Page, save: Partial<SaveState>): Promise<void> {
  // the vault's unlock card has had its moment; its own test brings it back
  const json = JSON.stringify({ ...defaultSave(), tutorial: TUTORIAL_DONE, dailyLast: today(), tips: ['vault-intro'], ...save });
  await page.addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem('e2e-seeded')) return;
      sessionStorage.setItem('e2e-seeded', '1');
      localStorage.setItem(key!, value!);
    },
    [SAVE_KEY, json],
  );
}

const skipIntro = (page: Page): Promise<unknown> =>
  page.addInitScript(() => {
    window.__SKIP_INTRO__ = true;
  });

/** Straight to the workbench with a seeded save. */
async function boot(page: Page, save: Partial<SaveState> = {}): Promise<void> {
  await seed(page, save);
  await skipIntro(page);
  await page.goto('/');
  await ready(page);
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

/** Closes whichever modal, sheet, tip or offer is blocking play. */
async function dismissOne(page: Page): Promise<boolean> {
  if (await isShown(page, 'arrival')) {
    // on the way to a place: what the place brings is shown once the trip is over
    await expect(page.getByTestId('arrival')).toBeHidden();
  } else if (await isShown(page, 'chest-modal')) {
    // The chest opens by itself, then offers its Collect button.
    await expect(page.getByTestId('chest-claim')).toBeVisible();
    await press(page.getByTestId('chest-claim'));
  } else if (await isShown(page, 'daily-modal')) {
    const close = page.getByTestId('daily-close');
    await press((await close.isVisible()) ? close : page.getByTestId('daily-claim'));
  } else if (await isShown(page, 'reveal')) {
    await page.waitForTimeout(500); // reveal cards ignore dismiss taps for 450ms
    if (await isShown(page, 'reveal-skip')) {
      await press(page.getByTestId('reveal-skip')); // a hammer is still being forged
      await page.waitForTimeout(1000);
    }
    if (await isShown(page, 'reveal-continue')) await press(page.getByTestId('reveal-continue'));
  } else if (await isShown(page, 'vault-intro')) {
    await press(page.getByTestId('vault-intro-later'));
  } else if (await isShown(page, 'tutorial-next')) {
    await press(page.getByTestId('tutorial-next'));
  } else if (await isShown(page, 'tutorial-skip')) {
    await press(page.getByTestId('tutorial-skip'));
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

/** Waits until nothing blocks input and a rock has stayed ready for a moment. A Gold Fever is played out unless `orFever`. */
async function settle(page: Page, orFever = false): Promise<void> {
  const deadline = Date.now() + 30_000;
  let calm = 0;
  while (Date.now() < deadline) {
    if (await dismissOne(page)) {
      calm = 0;
      continue;
    }
    const phase = await dbg(page, 'phase');
    calm = phase === 'IDLE' || (orFever && phase === 'FEVER') ? calm + 1 : 0;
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
          if (canPlay && (Math.abs(game.needle - game.aim) <= 0.04 || age > 4_000)) {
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
  'coins', 'gems', 'artisan', 'settings-btn', 'tier-chip', 'vault-btn', 'goal-pill', 'next-place',
  'upgrade-hammer', 'upgrade-luck', 'upgrade-chisel', 'crack-btn', 'nav-map', 'shop-btn', 'nav-skills', 'shelf-btn', 'nav-goals',
];
/** The ones on the stage itself. */
const STAGE_IDS = ['tier-chip', 'vault-btn'];
/** fever-strip is not listed: it is the fill inside the CRACK button and is checked separately. */
/** The dishes on the left stand there only while they have something to give. */
const HUD_OPTIONAL = ['streak', 'mute-btn', 'chest-btn', 'dig-btn', 'nest'];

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
        const min = 44;
        // offset sizes ignore transforms, so a pulsing button is measured at rest.
        // An invisible ::before or ::after that reaches past the edges takes the finger too.
        const pads = (['::before', '::after'] as const).map((p) => getComputedStyle(el, p))
          .filter((c) => c.content !== 'none' && c.position === 'absolute' && c.pointerEvents !== 'none');
        const w = Math.max(el.offsetWidth, ...pads.map((c) => parseFloat(c.width) || 0));
        const h = Math.max(el.offsetHeight, ...pads.map((c) => parseFloat(c.height) || 0));
        if (w < min - 0.5 || h < min - 0.5) {
          faults.push(`${name(el)} is only ${Math.round(w)}x${Math.round(h)}px`);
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

/** The resting screen: every control in place, and the fever fill inside the CRACK button. */
async function expectMainHud(page: Page, label: string, ids = HUD_IDS): Promise<void> {
  // the place plate steps out of the news band while the stage is saying something there
  const busy = await page.evaluate(() => document.querySelector('[data-testid="tier-chip"].is-away') !== null ||
    document.getElementById('shell')!.matches('[data-news], [data-toast], [data-trait-up], [data-nudge-under], [data-tip-up]'));
  const required = busy ? ids.filter((id) => id !== 'tier-chip') : ids;
  await expectClean(page, label, { required, optional: HUD_OPTIONAL });
  const button = (await page.getByTestId('crack-btn').boundingBox())!;
  const fill = await page.getByTestId('fever-strip').evaluate((el) => {
    const inside = el.closest('[data-testid="crack-btn"]') !== null;
    const r = el.getBoundingClientRect();
    return { inside, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
  });
  expect.soft(fill.inside, `${label}: fever-strip is part of the CRACK button`).toBe(true);
  expect.soft(
    fill.left >= button.x - 1 && fill.right <= button.x + button.width + 1 &&
    fill.top >= button.y - 1 && fill.bottom <= button.y + button.height + 1,
    `${label}: fever-strip stays within the CRACK button`,
  ).toBe(true);
}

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
      .filter((el) => el.scrollWidth > el.clientWidth + 1 && !/tab|\buw-pan\b/i.test(el.getAttribute('class') ?? '')) // tabs and the milestone road are meant to
      .map((el) => el.getAttribute('class') ?? el.tagName),
  );
  expect.soft(sideways, `${kind} drawer scrolls sideways`).toEqual([]);
  return page.screenshot();
}

async function closeDrawer(page: Page): Promise<void> {
  await press(page.getByTestId('drawer-close').first());
  await expect(page.getByTestId('drawer')).toBeHidden();
}

const SHELF_IDS = ['pedestal', ...Array.from({ length: MAX_TIER }, (_, i) => `shelf-tab-${i + 1}`)];
const SHOP_IDS = HAMMERS.map((h) => `hammer-card-${h.id}`);
const MAP_IDS = [...Array.from({ length: MAX_TIER }, (_, i) => `map-node-${i + 1}`), 'prestige-btn'];
const GOAL_IDS = ['goal-card-0', 'goal-card-1', 'goal-card-2'];
const SETTINGS_IDS = ['mute-toggle', 'music-toggle', 'reset-btn'];

/** Every sheet reachable from the resting screen: opener, data-drawer, what it must hold. */
const SHEETS: Array<[opener: string, kind: string, contents: string[]]> = [
  ['shelf-btn', 'shelf', SHELF_IDS],
  ['shop-btn', 'shop', SHOP_IDS],
  ['nav-map', 'map', MAP_IDS],
  ['nav-goals', 'goals', GOAL_IDS],
  ['artisan', 'road', ['level-road']],
  ['upgrade-info-hammer', 'upgrade', []],
  ['upgrade-info-luck', 'upgrade', []],
  ['upgrade-info-chisel', 'upgrade', []],
  ['settings-btn', 'settings', SETTINGS_IDS],
];

// ---------- the title screen and onboarding ----------

/** Sees the cinematic through with real taps and leaves the title screen by its Play button. */
async function playFromTitle(page: Page): Promise<void> {
  const title = page.getByTestId('title-screen');
  await expect(title).toBeVisible();
  const play = page.getByTestId('title-play');
  const usable = (): Promise<boolean> =>
    play.evaluate((el) => el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }));
  for (let i = 0; i < 40 && !(await usable()); i++) {
    await page.mouse.click(12, 90); // begins the film, then strikes the stone once it is on the bench
    await page.waitForTimeout(500);
  }
  await page.waitForTimeout(500);
  await expectClean(page, 'title screen', { required: ['title-play'] });
  await page.screenshot({ path: shot('00_title.png') });
  await press(play);
  await expect(title).toBeHidden();
}

/** A real mouse press at the middle of a control, so anything covering it receives the tap instead. */
async function tapAt(page: Page, id: string): Promise<void> {
  const box = await page.getByTestId(id).boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.3); // on the geode
}

test('a new player goes through the title screen and the whole tutorial with the real buttons', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
  await page.waitForTimeout(800);
  expect(await dbg(page, 'totalCracks')).toBe(0);
  await playFromTitle(page);
  await expect(page.getByTestId('tutorial')).toBeVisible();
  await expect(page.getByTestId('tutorial-skip')).toBeVisible();
  await page.waitForTimeout(700);
  await expectClean(page, 'tutorial, first step', { required: ['tutorial-skip', 'crack-btn'] });
  await page.screenshot({ path: shot('06_tutorial.png') });

  const deadline = Date.now() + 100_000;
  const stepNow = async (): Promise<number> => (await readSave(page))?.tutorial ?? 0;
  let turn = 0;
  while ((await stepNow()) < TUTORIAL_DONE) {
    expect(Date.now(), `tutorial stuck at step ${await stepNow()}`).toBeLessThan(deadline);
    turn++;
    const save = await readSave(page);
    if (await isShown(page, 'tutorial-next')) await press(page.getByTestId('tutorial-next'));
    else if (await isShown(page, 'reveal-continue')) await press(page.getByTestId('reveal-continue'));
    else if (await isShown(page, 'drawer')) await tapAt(page, 'drawer-close');
    else if ((save?.hammerLevel ?? 1) === 1 && (await dbg(page, 'coins')) >= hammerCost(1) && turn % 2 === 0) {
      await tapAt(page, 'upgrade-hammer');
    } else if (turn % 9 === 0) await tapAt(page, turn % 18 === 0 ? 'nav-goals' : 'artisan');
    else {
      await page.waitForFunction(
        () => Math.abs(window.__GEODE_DEBUG__!.needle - window.__GEODE_DEBUG__!.aim) < 0.08, undefined, { timeout: 5_000 },
      ).catch(() => undefined);
      await tapAt(page, 'crack-btn');
    }
    await page.waitForTimeout(450);
  }
  expect(await dbg(page, 'totalCracks')).toBeGreaterThan(0);
  await settle(page);
  // the other buttons arrive one by one as they come to matter
  await expectMainHud(page, 'after the tutorial', ['coins', 'gems', 'artisan', 'settings-btn', 'goal-pill', 'upgrade-hammer', 'crack-btn', 'nav-goals']);
});

test('the tutorial can be skipped, stays skipped and can be replayed from settings', async ({ page }) => {
  await boot(page, { tutorial: 0, dailyLast: '' });
  await expect(page.getByTestId('tutorial')).toBeVisible();
  await press(page.getByTestId('tutorial-skip'));
  await expect.poll(async () => (await readSave(page)).tutorial).toBe(TUTORIAL_DONE);
  await page.reload();
  await ready(page);
  await settle(page);
  await expect(page.getByTestId('tutorial-skip')).toBeHidden();

  await press(page.getByTestId('settings-btn'));
  await press(page.getByTestId('replay-tutorial'));
  await expect.poll(async () => (await readSave(page)).tutorial).toBeLessThan(TUTORIAL_DONE);
  await expect(page.getByTestId('tutorial')).toBeVisible();
  await press(page.getByTestId('tutorial-skip'));
  await expect.poll(async () => (await readSave(page)).tutorial).toBe(TUTORIAL_DONE);
});

// ---------- rewards ----------

test('the Level Road pays a reached level once', async ({ page }) => {
  await boot(page, { artisanLevel: 3 });
  await press(page.getByTestId('artisan'));
  await expect(page.getByTestId('level-road')).toBeVisible();
  await page.waitForTimeout(700);
  await expectClean(page, 'level road', { required: ['drawer-close', 'level-claim-2'] });
  await page.screenshot({ path: shot('07_level_road.png') });
  await press(page.getByTestId('level-claim-2'));
  const coins = rewardCoins(levelRewards(2)[0]!.amount, 1);
  await expect.poll(() => dbg(page, 'coins')).toBe(coins);
  await expect(page.getByTestId('level-claim-2')).toHaveCount(0);
  await settle(page);
  await page.reload();
  await ready(page);
  expect((await readSave(page)).claimedLevels).toEqual([2]);
  await press(page.getByTestId('artisan'));
  await expect(page.getByTestId('level-claim-3')).toBeVisible();
  await expect(page.getByTestId('level-claim-2')).toHaveCount(0);
  expect(await dbg(page, 'coins')).toBe(coins);
});

test('a finished goal pays by itself and is replaced', async ({ page }) => {
  await boot(page, {
    goals: [{ index: 0, tier: 1, progress: goalFor(0, 1).target }, { index: 1, tier: 1, progress: 1 }, { index: 2, tier: 1, progress: 0 }],
    nextGoalIndex: 3,
  });
  await press(page.getByTestId('goal-pill'));
  await expect(page.getByTestId('drawer')).toHaveAttribute('data-drawer', 'goals');
  await page.waitForTimeout(700);
  await expect(page.getByTestId('goal-claim-1')).toHaveCount(0);
  await expect.poll(() => dbg(page, 'coins')).toBe(rewardCoins(goalFor(0, 1).rewards[0]!.amount, 1));
  await expect.poll(async () => (await readSave(page)).goals[0]!.index).toBe(3);
  await expect(page.getByTestId('goal-claim-0')).toHaveCount(0);
  await closeDrawer(page);
});

test('the Power card shows its picture even when the pack comes after the bench', async ({ page }) => {
  await boot(page, { hammerLevel: 45, luckLevel: 20, chiselLevel: 12, unlockedTier: 6, selectedTier: 6, artisanLevel: 30, totalCracks: 4000 });
  await page.waitForTimeout(3000);
  const art = await page.getByTestId('upgrade-info-hammer').evaluate((node) => {
    const box = node.querySelector('.up-ico')!;
    return { pictures: box.querySelectorAll('img').length, fallbacks: box.querySelectorAll('svg').length };
  });
  expect(art).toEqual({ pictures: 1, fallbacks: 0 });
});

test('a special rock is explained once, and the strike sends the words away', async ({ page }) => {
  await boot(page, { totalCracks: 190, hammerLevel: 9, tips: ['vault-intro', 'chest', 'level', 'stars', 'shelf', 'goals'] });
  await page.evaluate(() => {
    window.__GEODE_DEBUG__!.forceTrait('studded');
    const seen = { both: 0, tip: 0, late: 0 };
    Object.assign(window, { __said: seen });
    let struck = 0;
    const shown = (sel: string): boolean => {
      const n = document.querySelector<HTMLElement>(sel);
      return !!n && n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden' && Number(getComputedStyle(n).opacity) > 0.05;
    };
    const look = (now: number): void => {
      const tip = shown('.tut-card');
      if (tip) seen.tip++;
      if (tip && shown('.trait-tag')) seen.both++;
      if (window.__GEODE_DEBUG__!.phase === 'SPLITTING') struck ||= now;
      if (struck && now - struck > 400 && tip) seen.late++;
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await expect(page.locator('.tut-card')).toContainText('Gem-studded');
  await page.getByTestId('crack-btn').dispatchEvent('pointerdown', { button: 0, isPrimary: true });
  await page.waitForTimeout(1500);
  const said = await page.evaluate(() => (window as unknown as { __said: { both: number; tip: number; late: number } }).__said);
  expect(said.tip).toBeGreaterThan(0);
  expect(said).toMatchObject({ both: 0, late: 0 });
});

test('a ready chest opens into three rewards', async ({ page }) => {
  await boot(page, { chestsReady: 1 });
  await press(page.getByTestId('chest-btn'));
  await expect(page.getByTestId('chest-modal')).toBeVisible();
  await expect(page.getByTestId('chest-claim')).toBeVisible();
  await page.waitForTimeout(500);
  await expectClean(page, 'chest modal', { required: ['chest-claim'] });
  await page.screenshot({ path: shot('08_chest.png') });
  await press(page.getByTestId('chest-claim'));
  await expect(page.getByTestId('chest-modal')).toBeHidden();
  const save = await readSave(page);
  expect(save.chestsReady).toBe(0);
  expect(save.coins).toBeGreaterThanOrEqual(getTier(1).baseValue * 30);
  expect(save.gems).toBeGreaterThanOrEqual(3); // a chest always holds at least three
  await settle(page);
});

test('the bench keeps the dishes for what is ready, and the strip leads to the next place', async ({ page }) => {
  await boot(page, { chestsReady: 0, chestCharge: 5 });
  await settle(page);
  await expect(page.getByTestId('chest-btn')).toBeHidden(); // a chest that is only filling keeps off the stage
  await expect(page.getByTestId('next-place')).toContainText(getTier(2).place);
  await press(page.getByTestId('next-place'));
  await expect(page.getByTestId('drawer')).toHaveAttribute('data-drawer', 'map');
});

test('the daily gift is offered once a day', async ({ page }) => {
  await boot(page, { dailyLast: '' });
  await expect(page.getByTestId('daily-modal')).toBeVisible();
  await page.waitForTimeout(700);
  await expectClean(page, 'daily gift', { required: ['daily-claim'] });
  await press(page.getByTestId('daily-claim'));
  await expect.poll(async () => (await readSave(page)).dailyCount).toBe(1);
  await expect.poll(() => dbg(page, 'coins')).toBeGreaterThan(0);
  await expect(page.getByTestId('daily-modal')).toBeHidden();
  await page.reload();
  await ready(page);
  await page.waitForTimeout(800);
  await expect(page.getByTestId('daily-modal')).toBeHidden();
  expect((await readSave(page)).dailyCount).toBe(1);
});

test('the Map sells the next place and travels between places', async ({ page }) => {
  await boot(page, { coins: getTier(2).unlockCost + 5_000 });
  // a one-time tip may hold the plate's band for a few seconds: a tap closes it
  if (await isShown(page, 'tutorial-next')) await press(page.getByTestId('tutorial-next'));
  // the plate steps aside for a waiting Rare rock
  await page.evaluate(() => window.__GEODE_DEBUG__!.forceRarity('COMMON'));
  await expect(page.getByTestId('tier-chip')).toHaveCSS('opacity', '1');
  await press(page.getByTestId('tier-chip'));
  await expect(page.getByTestId('drawer')).toHaveAttribute('data-drawer', 'map');
  await page.waitForTimeout(700);
  await press(page.getByTestId('map-node-2').locator('button'));
  await expect.poll(async () => (await readSave(page)).unlockedTier).toBe(2);
  expect((await readSave(page)).selectedTier).toBe(2);
  await settle(page); // the new place is celebrated
  expect(await dbg(page, 'coins')).toBe(5_000);
  await press(page.getByTestId('nav-map'));
  await press(page.getByTestId('map-node-1').locator('button'));
  await expect.poll(() => dbg(page, 'tier')).toBe(1);
  await settle(page);
});

// ---------- play and layout ----------

test('the first pointerdown unlocks audio and a tap on the workbench strikes', async ({ page }) => {
  await boot(page);
  expect(await dbg(page, 'audioState')).toBe('none');
  await page.screenshot({ path: shot('01_initial_t1.png') });
  const box = (await page.locator('#shell').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.3); // on the geode
  await expect.poll(() => dbg(page, 'audioState')).toBe('running');
  await expect.poll(() => dbg(page, 'totalCracks')).toBe(1);
});

for (const [width, height] of [[390, 844], [360, 640], [320, 568], [430, 932]] as const) {
  test(`layout holds at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await boot(page, { artisanLevel: 3, chiselLevel: 1 });
    await settle(page);
    await page.evaluate(() => window.__GEODE_DEBUG__!.forceRarity('COMMON')); // a crowned rock sends the place plate away
    // ...and it takes a third of a second to fade back in
    await page.waitForFunction(() => {
      const plate = document.querySelector('[data-testid="tier-chip"]')!;
      return getComputedStyle(plate).opacity === '1' ||
        document.getElementById('shell')!.matches('[data-news], [data-toast], [data-trait-up], [data-nudge-under], [data-tip-up]');
    });
    await expectMainHud(page, 'first screen');
    const crack = (await page.getByTestId('crack-btn').boundingBox())!;
    expect(crack.height).toBeGreaterThanOrEqual(60);

    for (const [opener, kind, contents] of SHEETS) {
      await openDrawer(page, opener, kind, contents);
      if (kind === 'shelf') expect(await page.getByTestId('pedestal').count()).toBe(6);
      await closeDrawer(page);
    }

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
  for (const [opener, kind, contents] of SHEETS) {
    await openDrawer(page, opener, kind, contents);
    await closeDrawer(page);
  }
});

test('a full session: 12+ cracks, Mega-Geode, Fever, upgrades, shelf, shop and reload', async ({ page }) => {
  await boot(page, { feverCharge: FEVER_EVERY - 10 }); // Gold Fever due after ten cracks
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
      await settle(page, true); // a re-cut offer holds back the next rock, and the fever with it
      await expect.poll(() => dbg(page, 'feverActive'), { timeout: 8_000 }).toBe(true);
      sawFever = true;
      await page.waitForTimeout(700); // the gold rocks have landed
      await page.screenshot({ path: shot('03_fever_or_recut.png') });
      // the frenzy has the stage to itself: the place plate and the side buttons step out
      await expectMainHud(page, 'gold fever', HUD_IDS.filter((id) => !STAGE_IDS.includes(id)));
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
  await page.evaluate(() => window.__GEODE_DEBUG__!.grantGems(400));
  await openDrawer(page, 'shop-btn', 'shop', SHOP_IDS);
  const card = page.getByTestId('hammer-card-magnet');
  const buy = card.locator('button');
  await press((await buy.count()) ? buy.first() : card);
  const action = page.getByTestId('hammer-action'); // the card selects, the showcase button buys
  if (await action.isVisible()) await press(action);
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
  await settle(page);
  await press(page.getByTestId('settings-btn'));
  await press(page.getByTestId('mute-toggle'));
  await closeDrawer(page);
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

  // A card just bought from must not ride over the offer (it once hid the Sell button).
  await page.evaluate(() => window.__GEODE_DEBUG__!.grantCoins(100_000));
  await press(page.getByTestId('upgrade-hammer'));
  await page.evaluate(() => window.__GEODE_DEBUG__!.forceRecut());
  coins = await dbg(page, 'coins');
  expect(await swing(page)).toBe(true);
  await expect(page.getByTestId('recut-sell')).toBeVisible();
  await page.waitForTimeout(500);
  const uncovered = await page.getByTestId('recut-sell').evaluate((el) => {
    const r = el.getBoundingClientRect();
    return [0.1, 0.5, 0.9].every((x) => el.contains(document.elementFromPoint(r.left + r.width * x, r.top + r.height / 2)));
  });
  expect(uncovered, 'nothing covers the Sell button').toBe(true);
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

test('nothing is earned while the player is away, even with a buddy', async ({ page }) => {
  await boot(page, { chiselLevel: 3, lastSeen: Date.now() - 2 * 3_600_000 });
  await page.waitForTimeout(1_500);
  await expect(page.getByTestId('offline-modal')).toHaveCount(0);
  expect(await dbg(page, 'coins')).toBe(0);
  expect(await dbg(page, 'phase')).toBe('IDLE');
});

test('prestige waits at the end of the Map once T6 is unlocked and fits the small screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await boot(page, { unlockedTier: 6, selectedTier: 6, lifetimeCoins: 16 * PRESTIGE_DIVISOR, artisanLevel: 26, gems: 500 });
  await settle(page);
  await expectMainHud(page, 'late game');
  await openDrawer(page, 'nav-map', 'map', MAP_IDS);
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
  await skipIntro(page);
  await page.goto('/');
  await ready(page);
  await page.evaluate(() => window.__GEODE_DEBUG__!.skipTutorial());
  await crackOne(page);
  await crackOne(page);
  expect(await dbg(page, 'totalCracks')).toBe(2);
});

// ---------- scrolling ----------

/** A late game, so every menu has as much to show as it ever will. */
const LONG_MENUS: Partial<SaveState> = {
  coins: 5_000_000, gems: 500, lifetimeCoins: 16 * PRESTIGE_DIVISOR, hammerLevel: 12, luckLevel: 6, chiselLevel: 4,
  unlockedTier: 6, selectedTier: 6, artisanLevel: 55, claimedLevels: [2, 3],
  tips: ['recut', 'fever', 'mega', 'golden', 'buddy', 'chest', 'goal', 'road', 'map', 'hammers', 'hire', 'fortune', 'shelf', 'skills', 'mastery', 'stars', 'trait-studded', 'trait-volatile', 'trait-armored', 'trait-twin'],
};

/** Every sheet, by the taps that reach it. */
const SCROLL_PATHS: Array<[name: string, taps: string[]]> = [
  ...SHEETS.map(([opener, kind]): [string, string[]] => [opener.startsWith('upgrade-') ? opener : kind, [opener]]),
  ['prestige', ['nav-map', 'prestige-btn']],
  ['crystal close-up', ['shelf-btn', 'pedestal']],
];

interface ScrollBox {
  height: number;
  max: number;
  top: number;
  sideways: number;
  /** Empty space under the last thing in the list. */
  blank: number;
  x: number;
  y: number;
}

/** The scrolling boxes of the open sheet. */
const scrollBoxes = (page: Page): Promise<ScrollBox[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-testid="drawer"] *')]
      .filter((n) => /(auto|scroll)/.test(getComputedStyle(n).overflowY))
      .map((n) => {
        const box = n.getBoundingClientRect();
        const ends = [...n.querySelectorAll('*')].map((k) => k.getBoundingClientRect()).filter((r) => r.height > 0);
        const last = Math.max(box.top, ...ends.map((r) => r.bottom));
        return {
          height: n.scrollHeight,
          max: n.scrollHeight - n.clientHeight,
          top: n.scrollTop,
          sideways: n.scrollWidth - n.clientWidth,
          blank: n.scrollHeight - (last - box.top + n.scrollTop),
          x: box.left + box.width / 2,
          y: box.top + box.height / 2,
        };
      }),
  );

/** Everything that must never move: the window and the fixed frames around the game. */
const pageOffsets = (page: Page): Promise<number[]> =>
  page.evaluate(() => [
    scrollX,
    scrollY,
    ...['html', 'body', '#app', '#shell', '#hud'].map((s) => document.querySelector(s)!.scrollTop),
    document.documentElement.scrollHeight - innerHeight,
  ]);
const AT_REST = [0, 0, 0, 0, 0, 0, 0, 0];

/** A real finger drag (Playwright's touchscreen only taps). */
async function swipe(page: Page, x: number, fromY: number, toY: number): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number): Promise<unknown> =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x, y }] });
  await touch('touchStart', fromY);
  for (let i = 1; i <= 8; i++) {
    await touch('touchMove', fromY + ((toY - fromY) * i) / 8);
    await page.waitForTimeout(16);
  }
  await touch('touchEnd');
  await cdp.detach();
}

test.describe('scrolling', () => {
  test.use({ hasTouch: true });

  for (const [width, height] of [[320, 568], [844, 390]] as const) {
    test(`every menu has a fixed length, an end, and keeps the page still at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await boot(page, LONG_MENUS);
      await settle(page);

      for (const [name, taps] of SCROLL_PATHS) {
        for (const id of taps) {
          await press(page.getByTestId(id).first());
          await page.waitForTimeout(700); // sheet spring and entrance
        }
        const heights = async (): Promise<number[]> => (await scrollBoxes(page)).map((b) => b.height);
        const first = await heights();
        for (let i = 0; i < 3; i++) {
          await page.waitForTimeout(400);
          expect(await heights(), `${name}: length while idle`).toEqual(first);
        }

        for (const [i, box] of (await scrollBoxes(page)).entries()) {
          const now = async (): Promise<ScrollBox> => (await scrollBoxes(page))[i]!;
          expect(box.sideways, `${name}: sideways`).toBeLessThanOrEqual(1);
          if (box.max <= 1) continue;

          // A finger moves it.
          await swipe(page, box.x, box.y + 40, box.y - 40);
          await expect.poll(async () => (await now()).top, { message: `${name}: swipe` }).toBeGreaterThan(0);
          await page.waitForTimeout(400); // let the fling stop

          // The wheel reaches the end, and pushing on past it changes nothing.
          await page.mouse.move(box.x, box.y);
          await page.mouse.wheel(0, 20_000);
          await expect.poll(async () => (await now()).max - (await now()).top, { message: `${name}: end` }).toBeLessThanOrEqual(1);
          await page.mouse.wheel(0, 2_000);
          await swipe(page, box.x, box.y + 40, box.y - 40);
          await page.waitForTimeout(600);
          const end = await now();
          expect(end.height, `${name}: length after scrolling`).toBe(box.height);
          expect(end.max - end.top, `${name}: stays at the end`).toBeLessThanOrEqual(1);
          expect(end.blank, `${name}: blank tail`).toBeLessThanOrEqual(32);
        }
        expect(await pageOffsets(page), `${name}: the page moved`).toEqual(AT_REST);
        await closeDrawer(page);
      }
    });
  }

  test('wheel and swipes over the game never scroll the page that embeds it', async ({ page, baseURL }) => {
    const host = `<body style="margin:0"><div style="height:200px"></div>
      <iframe src="/" style="display:block;border:0;width:390px;height:700px"></iframe><div style="height:3000px"></div></body>`;
    await page.route(`${baseURL}/embed-host`, (route) => route.fulfill({ contentType: 'text/html', body: host }));
    await seed(page, LONG_MENUS);
    await skipIntro(page);
    await page.goto('/embed-host');
    const game = page.frameLocator('iframe');
    await expect(game.getByTestId('crack-btn')).toBeVisible();
    await page.waitForTimeout(1_000);

    const hostTop = (): Promise<number> => page.evaluate(() => Math.round(scrollY));
    const drag = async (label: string): Promise<void> => {
      // top bar, middle, lower down and the very bottom of the frame
      for (const y of [30, 320, 560, 670]) {
        for (const dir of [1, -1]) {
          await page.evaluate(() => scrollTo(0, 200));
          await page.mouse.move(195, y);
          await page.mouse.wheel(0, 600 * dir);
          await swipe(page, 195, y, Math.max(5, Math.min(695, y - 160 * dir)));
          await page.waitForTimeout(250);
          expect(await hostTop(), `${label}: host moved from y=${y}`).toBe(200);
        }
      }
    };
    await drag('workbench');
    for (const opener of ['nav-goals', 'upgrade-info-luck', 'settings-btn']) {
      await page.evaluate(() => scrollTo(0, 200));
      await game.getByTestId(opener).click({ force: true });
      await page.waitForTimeout(700);
      await drag(opener);
      // a drag on the header may have pulled the sheet down and closed it
      const close = game.getByTestId('drawer-close');
      if (await close.count()) await close.click({ force: true });
      await page.waitForTimeout(300);
    }

    // The host does scroll where the game is not, so the checks above mean something.
    await page.evaluate(() => scrollTo(0, 200));
    await page.mouse.move(195, 780);
    await page.mouse.wheel(0, 300);
    await expect.poll(hostTop).toBeGreaterThan(200);
  });
});

test('short and wide: a compact dock, whole tap targets and a nudge clear of CRACK', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await boot(page, {
    ...LONG_MENUS,
    // goals pay by themselves, so the nudge beside CRACK is the one for the skill points
    claimedLevels: Array.from({ length: 54 }, (_, n) => n + 2),
    roadExtra: { ...defaultSave().roadExtra, paid: Array.from({ length: 54 }, (_, n) => n + 2) },
  });
  await settle(page);
  // the strip to the next place has no height here: the goal bar alone stands in the header
  await expectMainHud(page, 'short and wide', HUD_IDS.filter((id) => id !== 'next-place'));
  const nudge = page.getByTestId('nudge').locator('b');
  await expect(nudge).toHaveText('Skill point!', { timeout: 20_000 });
  await page.waitForTimeout(600);
  const word = (await nudge.boundingBox())!;
  const crack = (await page.getByTestId('crack-btn').boundingBox())!;
  expect(word.y + word.height <= crack.y || word.x + word.width <= crack.x || word.x >= crack.x + crack.width).toBe(true);
});

// ---------- the Treasure Vault ----------

/** A save with keys in the vault and nothing opened yet but the very first. */
const vaultSave = (extra: Partial<SaveState['vault']> = {}): SaveState['vault'] => ({
  ...defaultSave().vault, keys: 12, keysEarned: 12, opens: 1, seed: 4242, gifted: true, ...extra,
});

test('the vault unlocks for a returning player with the welcome keys', async ({ page }) => {
  await boot(page, { tips: [] });
  await expect(page.getByTestId('vault-intro')).toBeVisible();
  await press(page.getByTestId('vault-intro-open'));
  await expect(page.getByTestId('vault-screen')).toBeVisible();
  await expect(page.getByTestId('vault-keys')).toHaveText('1');
  await expect(page.getByTestId('vault-odds')).toContainText('0.7%');
  await expect(page.getByTestId('vault-pity')).toContainText('within 150 keys');
});

test('a key opens a skin that is saved before the show and can be worn', async ({ page }) => {
  await boot(page, { vault: vaultSave() });
  await press(page.getByTestId('vault-btn'));
  await press(page.getByTestId('vault-open-1'));
  // the result is already in the save while the doors are still shut
  const saved = (await readSave(page)).vault;
  expect(saved.keys).toBe(11);
  expect(Object.keys(saved.owned)).toHaveLength(1);
  await press(page.getByTestId('vault-skip'));
  await expect(page.getByTestId('vault-result-name')).toBeVisible();
  await page.screenshot({ path: shot('20_vault_reveal.png') });
  await press(page.getByTestId('vault-wear-won'));
  expect((await readSave(page)).vault.worn).toBe(Object.keys(saved.owned)[0]);
  await expect(page.getByTestId('vault-remove')).toBeVisible();
  await page.reload();
  await ready(page);
  expect((await readSave(page)).vault).toMatchObject({ keys: 11, owned: saved.owned });
});

test('ten keys open ten, summed up at the end', async ({ page }) => {
  await boot(page, { vault: vaultSave() });
  await press(page.getByTestId('vault-btn'));
  await press(page.getByTestId('vault-open-10'));
  await press(page.getByTestId('vault-skip'));
  await expect(page.getByTestId('vault-done')).toBeVisible();
  await expect(page.getByTestId('vault-summary').locator('.vo-slot')).toHaveCount(10);
  await expect(page.getByTestId('vault-summary').locator('.r-epic, .r-legendary, .r-celestial').first()).toBeVisible();
  await page.waitForTimeout(700); // the buttons rise into place
  await expectClean(page, 'ten finds', { required: ['vault-done'] });
  await page.screenshot({ path: shot('22_vault_ten.png') });
  await press(page.getByTestId('vault-done'));
  await expect(page.getByTestId('vault-keys')).toHaveText('2');
  await press(page.getByTestId('vault-close'));
  await expect(page.getByTestId('vault-screen')).toBeHidden();
});

test('crafting asks before it spends dust, then forges the skin', async ({ page }) => {
  await boot(page, { vault: vaultSave({ dust: 2500, dustEarned: 2500 }) });
  await press(page.getByTestId('vault-btn'));
  await press(page.getByTestId('vault-tab-skins'));
  await press(page.getByTestId('vault-card-phoenix'));
  await press(page.getByTestId('vault-craft'));
  await expect(page.getByTestId('vault-craft-ask')).toBeVisible();
  await press(page.getByTestId('vault-craft-cancel'));
  expect((await readSave(page)).vault.dust).toBe(2500);
  await press(page.getByTestId('vault-craft'));
  await press(page.getByTestId('vault-craft-confirm'));
  expect((await readSave(page)).vault).toMatchObject({ dust: 900, owned: { phoenix: 1 } });
  await expect(page.getByTestId('vault-result-name')).toHaveText('Phoenix Forge', { timeout: 15000 });
  await press(page.getByTestId('vault-done'));
  await expect(page.getByTestId('vault-remove').or(page.getByTestId('vault-wear'))).toBeVisible();
});

test('a reload in the middle of an opening still says what was won, once', async ({ page }) => {
  await boot(page, { vault: vaultSave() });
  await press(page.getByTestId('vault-btn'));
  await press(page.getByTestId('vault-open-1'));
  await expect(page.getByTestId('vault-opening')).toBeVisible();
  expect((await readSave(page)).vault.unseen).toHaveLength(1);
  await page.reload();
  await ready(page);
  await expect(page.getByTestId('vault-found')).toBeVisible({ timeout: 20000 });
  await press(page.getByTestId('vault-found-ok'));
  await expect(page.getByTestId('vault-found')).toBeHidden();
  expect((await readSave(page)).vault.unseen).toEqual([]);
});

test('the very first opening offers Skip after a moment', async ({ page }) => {
  await boot(page, { vault: vaultSave({ opens: 0 }) });
  await press(page.getByTestId('vault-btn'));
  await press(page.getByTestId('vault-open-1'));
  await expect(page.getByTestId('vault-skip')).toBeHidden();
  await press(page.getByTestId('vault-skip'));
  await expect(page.getByTestId('vault-done')).toBeVisible();
});

for (const [width, height] of [[320, 568], [390, 844], [430, 932], [844, 390], [1280, 800]] as const) {
  test(`the vault fits at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await boot(page, { vault: vaultSave() });
    await press(page.getByTestId('vault-btn'));
    await expect(page.getByTestId('vault-screen')).toBeVisible();
    await page.waitForTimeout(400);
    await expectClean(page, 'showroom', { required: ['vault-close'] });
    await page.screenshot({ path: shot(`21_vault_${width}x${height}.png`) });
    await press(page.getByTestId('vault-open-1'));
    await press(page.getByTestId('vault-skip'));
    await expect(page.getByTestId('vault-done')).toBeVisible();
    await page.waitForTimeout(800);
    await expectClean(page, 'reveal', { required: ['vault-done', 'vault-again'] });
  });
}
