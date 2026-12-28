/**
 * Nothing overlaps, nothing is cut: looked at in motion, because resting screens never showed it.
 *
 *   npx playwright test overlap -g 390x745 --workers=3   the short form: the player's own phone, a minute and a half
 *   npx playwright test overlap                 two phones
 *   LAYOUT_FULL=1 npx playwright test overlap   every size, and the longer evening
 *   FIT_ONLY=vault,hatch                        only screens and rewards whose name starts like this
 *   FIT_SHOTS=dir                               also saves a picture for every fault
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { computeStage, stageRects } from '../../src/shared/layout';
import { wakeAt } from '../../src/titan/data';
import { BUDDIES } from '../../src/buddy/roster';
import { ALL_SIZES, boot, FULL, player, raise, REWARDS, SCREENS, SOME_SIZES, tap, walk } from './fit';

const SIZES = FULL ? ALL_SIZES : SOME_SIZES;
const ONLY = process.env.FIT_ONLY?.split(',');
const SHOTS = process.env.FIT_SHOTS;
const wanted = (name: string): boolean => !ONLY || ONLY.some((o) => name.startsWith(o));

test.use({ deviceScaleFactor: 1, screenshot: 'off', trace: 'off' });

/** Lets time pass in slices of 60 ms and notes what is cut in each. */
async function step(page: Page, ms: number, slice = 60): Promise<string[]> {
  return page.evaluate(async ([ms, slice]) => {
    const seen = new Map<string, number>();
    let t = 0;
    await window.__clock.run(ms!, () => {
      t += slice!;
      const all = window.__eyes.cuts();
      if (Math.round(t / slice!) % 4 === 0) all.push(...window.__eyes.edges());
      for (const c of all) {
        // the same thing a pixel further on is the same fault
        const key = c.replace(/cut \d+ px/, 'cut').replace(/ \(\d+ %\)/, '');
        if (!seen.has(key)) seen.set(key, t);
      }
    }, 1, slice!);
    return [...seen].map(([c, at]) => `${c} (from ${at} ms)`);
  }, [ms, slice]);
}

async function picture(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

for (const [width, height] of SIZES) {
  test(`no screen cuts what moves on it at ${width}x${height}`, async ({ page }) => {
    test.setTimeout(400_000);
    const found: string[] = [];
    await boot(page, { width, height, save: player('late') });
    for (const s of SCREENS) {
      if (!wanted(s.name)) continue;
      const cut = new Set<string>();
      const missed = await walk(page, s.open, async () => { (await step(page, 720)).forEach((c) => cut.add(c)); });
      if (missed.length) found.push(`${s.name}: no way in over ${missed.join(', ')}`);
      if (cut.size) await picture(page, `${width}-${s.name}`);
      cut.forEach((c) => found.push(`${s.name}: ${c}`));
      await walk(page, s.close, () => page.evaluate(() => window.__clock.run(400)));
    }
    expect(found).toEqual([]);
  });
}

/** Runs in the page: every button and every word that lies under the notch or in the strip of the home bar. */
function covered([top, right, bottom, left]: readonly number[]): string[] {
  const out = new Set<string>();
  const layer = [...document.querySelectorAll('.sheet, .rf, .vault-screen, .tt-screen, .dg-screen')].filter((e) => e.getClientRects().length).pop() ?? document.getElementById('shell')!;
  for (const e of layer.querySelectorAll<HTMLElement>('*')) {
    const button = e.matches('button, a, input');
    const word = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
    if (!button && !word || e.closest('[aria-hidden="true"], .sr-only, .gold-fly')) continue;
    if (!e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const range = document.createRange();
    range.selectNodeContents(e);
    const b = button ? e.getBoundingClientRect() : range.getBoundingClientRect();
    if (b.width < 4 || b.height < 4) continue;
    // what a list can bring into the clear is not covered, and what it has put away is not in sight
    let rolls = false, across = false, away = false;
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p), r = p.getBoundingClientRect();
      if (/auto|scroll/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 1) rolls = true;
      if (/auto|scroll/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1) across = true;
      if (s.overflow !== 'visible' && (b.top >= r.bottom - 1 || b.bottom <= r.top + 1 || b.left >= r.right - 1 || b.right <= r.left + 1)) away = true;
    }
    if (away) continue;
    const name = `${window.__eyes.name(e)} "${e.textContent!.trim().slice(0, 16)}"`;
    if (!across && b.left < left! - 1) out.add(`${name} ${Math.round(left! - b.left)} px under the notch on the left`);
    if (!across && b.right > innerWidth - right! + 1) out.add(`${name} ${Math.round(b.right - innerWidth + right!)} px under the notch on the right`);
    if (!rolls && b.top < top! - 1) out.add(`${name} ${Math.round(top! - b.top)} px under the notch`);
    if (!rolls && b.bottom > innerHeight - bottom! + 1) out.add(`${name} ${Math.round(b.bottom - innerHeight + bottom!)} px in the home bar`);
  }
  return [...out];
}

for (const [how, width, height, edges] of [['sideways', 844, 390, [0, 47, 21, 47]], ['upright', 390, 844, [47, 0, 34, 0]]] as const) {
  test(`the notch and the home bar cover nothing on any screen: ${how}`, async ({ page }) => {
    test.setTimeout(300_000);
    const cdp = await page.context().newCDPSession(page);
    const [top, right, bottom, left] = edges;
    await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top, right, bottom, left } } as never);
    await boot(page, { width, height, save: player('late') });
    const found: string[] = [];
    for (const s of SCREENS) {
      if (!wanted(s.name)) continue;
      await walk(page, s.open, () => page.evaluate(() => window.__clock.run(700)));
      const under = await page.evaluate(covered, edges);
      if (under.length) await picture(page, `notch-${how}-${s.name}`);
      found.push(...under.map((u) => `${s.name}: ${u}`));
      await walk(page, s.close, () => page.evaluate(() => window.__clock.run(400)));
    }
    for (const kind of REWARDS) {
      if (!wanted(kind)) continue;
      await page.evaluate(raise, kind);
      await page.evaluate(() => window.__clock.run(2600));
      const under = await page.evaluate(covered, edges);
      if (under.length) await picture(page, `notch-${how}-${kind}`);
      found.push(...under.map((u) => `${kind}: ${u}`));
      await tap(page, 'reveal-continue');
      await tap(page, 'daily-close');
      await page.evaluate(() => window.__clock.run(400));
    }
    expect(found).toEqual([]);
  });
}

const pass = (page: Page, ms: number): Promise<void> => page.evaluate((t) => window.__clock.run(t), ms);
type Say = (name: string, ms: number) => Promise<void>;
/** Steps through what is up now and writes its faults down under a name. */
const watcher = (page: Page, width: number, found: string[]): Say => async (name, ms) => {
  const cut = await step(page, ms);
  if (cut.length) await picture(page, `${width}-${name.replace(/\W+/g, '-')}`);
  found.push(...cut.map((c) => `${name}: ${c}`));
};
/**
 * Out of what is up, by its own button. Pictures load in real time while the clock of the test runs ahead, so a scene may
 * wait for them a little longer: it is watched for up to twelve seconds more, and then it has to be over.
 */
const leave = async (page: Page, look: Say, name: string, id: string): Promise<boolean> => {
  for (let more = 0; more < 12; more++) {
    if (await tap(page, id)) return true;
    await page.waitForTimeout(100);
    await look(name, 1000);
  }
  return tap(page, id);
};

for (const [width, height] of SIZES) {
  test(`no reward cuts what moves in it at ${width}x${height}`, async ({ page }) => {
    test.setTimeout(400_000);
    const found: string[] = [];
    const look = watcher(page, width, found);
    await boot(page, { width, height, save: player('late') });
    for (const kind of REWARDS) {
      if (!wanted(kind)) continue;
      await page.evaluate(raise, kind);
      await look(kind, 2600);
      await tap(page, 'reveal-continue');
      await tap(page, 'daily-close');
      await look(`${kind} leaving`, 360);
    }
    // the chest is opened by hand
    if (wanted('chest')) {
      await page.evaluate(() => window.__GEODE_DEBUG__!.forceChest());
      await pass(page, 200);
      await tap(page, 'chest-btn');
      await look('chest', 1200);
      await tap(page, 'chest-modal');
      await look('chest opening', 4200);
      await tap(page, 'chest-claim');
      await look('chest leaving', 400);
    }
    expect(found).toEqual([]);
  });

  test(`no opening and no hatching cuts what moves in it at ${width}x${height}`, async ({ page }) => {
    test.setTimeout(500_000);
    const found: string[] = [];
    const look = watcher(page, width, found);
    await boot(page, { width, height, save: player('mid') });
    if (wanted('vault')) {
      await page.evaluate(() => window.__GEODE_DEBUG__!.grant('keys', 60));
      await tap(page, 'vault-btn');
      await pass(page, 600);
      for (const rarity of ['COMMON', 'RARE', 'EPIC', 'LEGENDARY', 'CELESTIAL', 'PRIMORDIAL'] as const) {
        const name = `vault ${rarity.toLowerCase()}`;
        await page.evaluate((r) => window.__GEODE_DEBUG__!.forceRarity6(r), rarity);
        await tap(page, 'vault-open-1');
        await look(name, { COMMON: 4000, RARE: 4500, EPIC: 6000, LEGENDARY: 8000, CELESTIAL: 10_500, PRIMORDIAL: 16_000 }[rarity]);
        if (!await leave(page, look, name, 'vault-done')) found.push(`${name}: it never ended`);
        await look(`${name} leaving`, 500);
      }
      await tap(page, 'vault-open-10');
      await look('vault ten', 20_000);
      await tap(page, 'vault-see-all');
      await look('vault ten, all of them', 1500);
      if (!await leave(page, look, 'vault ten', 'vault-done')) found.push('vault ten: it never ended');
      await pass(page, 500);
      await tap(page, 'vault-close');
      await pass(page, 400);
    }
    for (const b of BUDDIES) {
      if (!wanted(`hatch ${b.id}`)) continue;
      await page.evaluate((id) => window.__GEODE_DEBUG__!.hatch(id), b.id);
      await look(`hatch ${b.id}`, 9000);
      if (!await leave(page, look, `hatch ${b.id}`, 'reveal-continue')) found.push(`hatch ${b.id}: it never ended`);
      await pass(page, 500);
    }
    expect(found).toEqual([]);
  });

  test(`no journey, fight or dig cuts what moves in it at ${width}x${height}`, async ({ page }) => {
    test.setTimeout(400_000);
    const found: string[] = [];
    const look = watcher(page, width, found);
    // three places that were bought and not seen yet: each gets its whole arrival
    const late = player('late');
    await boot(page, { width, height, save: { ...late, tips: [...late.tips!, 'bought-2', 'bought-5', 'bought-9'] } });
    for (const place of wanted('travel') ? [2, 5, 9] : []) {
      await page.evaluate((n) => window.__GEODE_DEBUG__!.setPlace(n), place);
      await look(`travel to ${place}`, 2400);
      await expect(page.locator('.tv-facts')).toHaveCount(1);
      // what the new place brings
      await look(`arrived at ${place}`, 3000);
      await tap(page, 'reveal-continue');
      await pass(page, 400);
    }
    for (const tier of wanted('titan') ? [1, 2, 3, 4, 5, 6, 7, 8] : []) {
      await page.evaluate((t) => window.__GEODE_DEBUG__!.openTitan(t), tier);
      await look(`titan ${tier} card`, 600);
      await tap(page, 'titan-start');
      // nobody answers: the entrance, the first blows and the way a fight is lost
      await look(`titan ${tier} fight`, tier === 1 ? 24_000 : 9_000);
      if (tier === 1) {
        await tap(page, 'titan-pause');
        await look('titan paused', 400);
        await tap(page, 'titan-resume');
        await look('titan lost', 40_000);
      }
      for (const way of ['titan-pause', 'titan-leave', 'titan-back']) {
        await tap(page, way);
        await pass(page, 500);
      }
    }
    if (wanted('dig')) {
      await page.evaluate(() => window.__GEODE_DEBUG__!.openDig(70));
      await pass(page, 100);
      await tap(page, 'dig-btn');
      await pass(page, 500);
      await tap(page, 'dig-start');
      await look('dig start', 2400);
      for (let i = 0; i < 12; i++) {
        await page.evaluate((i) => document.querySelectorAll<HTMLElement>('[data-testid="dig-board"] button')[(i * 7) % 30]?.click(), i);
        await look('dig blow', 420);
      }
      await tap(page, 'dig-leave');
      await look('dig recap', 2600);
    }
    expect(found).toEqual([]);
  });
}

/** The moments that fall together, one after another, all the while somebody plays on. */
const MOMENTS: Array<[string, () => void]> = [
  ['level up with a Mythic', () => { const g = window.__GEODE_DEBUG__!; g.forceRarity('MYTHIC'); g.grantXp(2_000); }],
  ['re-cut', () => window.__GEODE_DEBUG__!.forceRecut()],
  ['egg ready in Fever', () => { const g = window.__GEODE_DEBUG__!; g.forceFever(); g.layEgg('workshop'); }],
  ['chest and golden rock', () => { const g = window.__GEODE_DEBUG__!; g.forceGolden(); g.forceChest(); }],
  ['mole and mega', () => { const g = window.__GEODE_DEBUG__!; g.forceMega(); g.forceCritter('keys'); }],
  ['radiant find with a full perk', () => { const g = window.__GEODE_DEBUG__!; g.forceRadiant(); g.forcePerk(); }],
  ['chest while travelling', () => { const g = window.__GEODE_DEBUG__!; g.setPlace(g.tier > 1 ? g.tier - 1 : 2); g.forceChest(); }],
  ['rich', () => { const g = window.__GEODE_DEBUG__!; g.grantCoins(1e6); g.grant('keys', 3); }],
];

for (const [who, place] of [['early', 1], ['mid', 5], ['late', 8]] as const) {
  for (const [width, height] of SIZES) {
    test(`an evening at place ${place} brings no two things together at ${width}x${height}`, async ({ page }) => {
      test.setTimeout(500_000);
      const save = player(who);
      // the trip in "chest while travelling" is a first arrival
      save.tips = [...save.tips!, `bought-${place > 1 ? place - 1 : 2}`];
      // the Titan of this place wakes in the middle of it, and the player was away for a day
      const cracks = save.tierCracks.slice();
      cracks[place - 1] = wakeAt(place)[1] - 3;
      const titan = { ...save.titan, medals: save.titan.medals.map((m, i) => (i === place - 1 ? 1 : m)) };
      await boot(page, { width, height, save: { ...save, tierCracks: cracks, titan, lastSeen: Date.now() - 26 * 36e5 } });
      const found = new Set<string>();
      const bars = await page.evaluate(() => {
        const box = (q: string): DOMRect => document.querySelector(q)!.getBoundingClientRect();
        return { top: box('.topbar').bottom, foot: innerHeight - box('.dock').top };
      });
      const { rock } = stageRects(computeStage({ width, height, dpr: 1, safeTop: bars.top, safeBottom: bars.foot, coinTarget: { x: 0, y: 0 }, gemTarget: { x: 0, y: 0 } }));
      // ten minutes on the player's own phone, a good minute on the others
      const long = FULL && width === 390 && height === 745 ? 600_000 : 80_000;
      const each = Math.min(25_000, long / MOMENTS.length);
      await page.evaluate(() => window.__clock.paint(false));
      for (let t = 0, i = 0; t < long; t += each, i++) {
        const [name, start] = MOMENTS[i % MOMENTS.length]!;
        await page.evaluate(start);
        const seen = await page.evaluate(async ([ms, rock]) => {
          const seen = new Map<string, number>();
          let last = -9e9;
          let at = 0;
          await window.__clock.run(ms, (now) => {
            at++;
            const g = window.__GEODE_DEBUG__!;
            const hit = (id: string): void => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)?.click();
            // a hand of middling skill, which also closes what stands in its way
            if (now - last > 1500 || (now - last > 700 && Math.abs(g.needle - g.aim) < 0.06)) {
              last = now;
              for (const id of ['offline-collect', 'reveal-continue', 'recut-sell', 'tutorial-skip']) hit(id);
              hit('crack-btn');
            }
            if (at % 5) return;
            for (const m of window.__eyes.meets(rock)) {
              const key = m.replace(/ by \d+x\d+| \d+x\d+/, '');
              seen.set(key, (seen.get(key) ?? 0) + 1);
            }
          }, 1, 1000 / 30);
          // one look is a thing on its way out; what is seen twice, a player sees as well
          return [...seen].filter(([, n]) => n > 1).map(([k, n]) => `${k} (${n} looks)`);
        }, [each, rock] as const);
        for (const s of seen) found.add(`${name}: ${s}`);
        if (seen.length) await page.evaluate(() => window.__clock.paint(true)).then(() => pass(page, 60)).then(() => picture(page, `${width}-evening-${place}-${i}`)).then(() => page.evaluate(() => window.__clock.paint(false)));
      }
      expect([...found]).toEqual([]);
    });
  }
}

test('on the map nothing covers the prize of the Great Geode', async ({ page }) => {
  for (const [width, height] of SIZES) {
    await boot(page, { width, height, save: { ...player('late'), selectedTier: 9 } });
    await tap(page, 'nav-map');
    await pass(page, 900);
    const over = await page.evaluate(() => {
      const plate = document.querySelector('.jp-peak-words')!.getBoundingClientRect();
      return [...document.querySelectorAll('.jp-pin, .jp-label, .jp-medal')].map((e) => ({ n: window.__eyes.name(e), r: e.getBoundingClientRect() }))
        .filter(({ r }) => r.width && Math.min(r.right, plate.right) - Math.max(r.left, plate.left) > 1 && Math.min(r.bottom, plate.bottom) - Math.max(r.top, plate.top) > 1).map(({ n }) => n);
    });
    expect(over, `${width}x${height}`).toEqual([]);
  }
});

test('a level of three digits clears the arrow, and leaves the picture in sight', async ({ page }) => {
  for (const [width, height] of SIZES) {
    await boot(page, { width, height, save: { ...player('late'), hammerLevel: 128, luckLevel: 118, chiselLevel: 108 } });
    await pass(page, 600);
    const over = await page.evaluate(() => {
      const meet = (a: DOMRect, b: DOMRect): number => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      const out: string[] = [];
      const levels = [...document.querySelectorAll('.up-lv')].filter((e) => e.getBoundingClientRect().width);
      if (levels.length !== 3) out.push(`${levels.length} levels in sight`);
      for (const lv of levels) {
        const card = lv.closest('.upcard')!, at = lv.getBoundingClientRect();
        const go = card.querySelector('.up-go')?.getBoundingClientRect();
        if (go?.width && meet(at, go) > 1) out.push(`${lv.textContent} meets the arrow`);
        const ico = card.querySelector('.up-ico')!.getBoundingClientRect();
        const share = meet(at, ico) / (ico.width * ico.height);
        const word = card.querySelector('.up-name')!.getBoundingClientRect();
        if (word.top < at.bottom - 1 && meet(at, word) > 1) out.push(`${lv.textContent} lies on the name ${card.querySelector('.up-name')!.textContent}`);
        if (share > 0.25) out.push(`${lv.textContent} hides ${Math.round(share * 100)} % of its picture`);
      }
      return out;
    });
    expect(over, `${width}x${height}`).toEqual([]);
  }
});

for (const [width, height] of SIZES) {
  test(`the word of a reminder lies on nothing at ${width}x${height}: not on CRACK, a badge, the place sign or the dish it speaks of`, async ({ page }) => {
    test.setTimeout(150_000);
    for (const [what, more] of [['chest', { chestsReady: 1 }], ['skills', { chestsReady: 0, skills: {} }]] as const) {
      await boot(page, { width, height, save: { ...player('early'), claimedLevels: Array.from({ length: 60 }, (_, i) => i + 2), ...more } });
      await expect.poll(async () => {
        await pass(page, 1000);
        return page.getByTestId('nudge').count();
      }, { timeout: 60_000 }).toBeGreaterThan(0);
      await pass(page, 400);
      const over = await page.evaluate(() => {
        const word = document.querySelector<HTMLElement>('.tut-nudge b')!;
        if (word.hidden) return [];
        const a = word.getBoundingClientRect();
        return [...document.querySelectorAll('[data-testid="crack-btn"], .nav-btn .dot, .banner, .chest-ico, .next-strip')]
          .filter((e) => e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))
          .filter((e) => {
            const b = e.getBoundingClientRect();
            return b.width > 0 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
          }).map((e) => window.__eyes.name(e));
      });
      expect(over, `${what} at ${width}x${height}`).toEqual([]);
    }
  });
}

// (a tip is said once, so every size has a save of its own)
for (const [width, height] of SIZES) {
  test(`the mole's card never lies on the sign of the rock's kind at ${width}x${height}`, async ({ page }) => {
    const save = player('late');
    await boot(page, { width, height, save: { ...save, tips: save.tips.filter((tip) => tip !== 'mole') } });
    // past the show of the arrival
    await page.evaluate(() => window.__GEODE_DEBUG__!.setPlace(5));
    await pass(page, 14_000);
    await page.evaluate(() => window.__GEODE_DEBUG__!.forceTrait('armored'));
    await pass(page, 5000);
    const look = (): Promise<{ card: boolean; sign: boolean; over: boolean }> => page.evaluate(() => {
      const box = (s: string): DOMRect | undefined => [...document.querySelectorAll(s)].find((e) => e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))?.getBoundingClientRect();
      const card = box('.tut-card'), sign = box('.trait-sign');
      return { card: !!card, sign: !!sign, over: !!card && !!sign && Math.min(card.right, sign.right) > Math.max(card.left, sign.left) && Math.min(card.bottom, sign.bottom) > Math.max(card.top, sign.top) };
    });
    expect(await look(), `${width}x${height}: the rock wears its sign`).toEqual({ card: false, sign: true, over: false });
    await page.evaluate(() => window.__GEODE_DEBUG__!.forceCritter('keys'));
    let seen = await look();
    for (let i = 0; i < 80 && !seen.card; i++) { await pass(page, 250); seen = await look(); }
    expect([seen.card, seen.over], `${width}x${height}: a card, and not on the sign`).toEqual([true, false]);
  });
}

test('where the nest has given its place to a dish, the greeting itself leads to the eggs', async ({ page }) => {
  await boot(page, { width: 320, height: 568, save: { ...player('early'), chestsReady: 1 } });
  const door = page.getByTestId('toast-door');
  await expect.poll(async () => { await pass(page, 250); return door.count(); }, { timeout: 30_000 }).toBe(1);
  await pass(page, 400);
  await expect(page.getByTestId('nest')).toBeHidden();
  await expect(door).toContainText('Tap to see your');
  expect((await door.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await door.click();
  await pass(page, 600);
  await expect(page.locator('.sheet-buddies')).toBeVisible();
  await expect(door).toHaveCount(0);
});

test('where the nest is in sight, the greeting names it and is no door', async ({ page }) => {
  await boot(page, { width: 390, height: 745, save: player('mid') });
  const line = page.locator('.toast-eggs');
  await expect.poll(async () => { await pass(page, 250); return line.count(); }, { timeout: 30_000 }).toBe(1);
  await pass(page, 400);
  await expect(page.getByTestId('nest')).toBeVisible();
  await expect(line).toContainText('in the nest');
  await expect(page.getByTestId('toast-door')).toHaveCount(0);
});

for (const [width, height] of [[844, 390], [390, 745]] as const) {
  test(`the word about a waiting chest stands beside it at ${width}x${height}`, async ({ page }) => {
    await boot(page, { width, height, save: player('late') });
    const word = page.getByTestId('nudge').locator('b');
    await expect.poll(async () => { await pass(page, 500); return (await word.count()) && (await word.isVisible()) ? await word.textContent() : ''; }, { timeout: 60_000 }).toContain('chest');
    const w = (await word.boundingBox())!;
    for (const id of ['chest-btn', 'dig-btn']) {
      const b = (await page.getByTestId(id).boundingBox())!;
      expect(w.x >= b.x + b.width - 1 || w.y >= b.y + b.height - 1 || w.y + w.height <= b.y + 1, `${id} is free`).toBe(true);
    }
  });
}

test('Gold Fever and the sign of the place never share their words', async ({ page }) => {
  for (const [width, height] of SIZES) {
    await boot(page, { width, height, save: player('late') });
    await pass(page, 1500);
    await page.evaluate(() => window.__GEODE_DEBUG__!.forceFever());
    await pass(page, 100);
    const sign = await page.evaluate(() => Number(getComputedStyle(document.querySelector('.banner')!).opacity));
    expect(sign, `${width}x${height}`).toBe(0);
  }
});
