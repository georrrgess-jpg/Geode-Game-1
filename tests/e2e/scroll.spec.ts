/**
 * No list grows, jumps or runs on into empty space. Every scroller of every screen is found by the test itself, so a new
 * list is watched from its first day: walked down and up, flung with a finger, acted on, turned on its side, walked again.
 *
 *   npx playwright test scroll                 one phone, a late player
 *   LAYOUT_FULL=1 npx playwright test scroll   all sizes and players
 *   FIT_ONLY=pass,vault                        only screens whose name starts like this
 */
import { expect, test, type Page } from '@playwright/test';
import { ALL_SIZES, boot, FULL, player, SCREENS, walk, type Player } from './fit';

const ONLY = process.env.FIT_ONLY?.split(',');
const RUNS: Array<[Player, number, number]> = FULL
  ? [['late', 390, 745], ['mid', 390, 745], ['early', 390, 745], ...ALL_SIZES.slice(1).map(([w, h]): [Player, number, number] => ['late', w, h])]
  : [['late', 390, 745], ['mid', 320, 568]];

test.use({ deviceScaleFactor: 1, screenshot: 'off', trace: 'off', hasTouch: true });

const pass = (page: Page, ms: number): Promise<void> => page.evaluate((t) => window.__clock.run(t), ms);

/** Runs in the page: down in steps of 90 px and up again, watching the length of the list. */
async function stroll(): Promise<string[]> {
  const out: string[] = [];
  const eyes = window.__eyes;
  const wide = document.documentElement;
  if (wide.scrollHeight > innerHeight || wide.scrollWidth > innerWidth || scrollX || scrollY) out.push('the page itself scrolls');
  for (const e of eyes.lists()) {
    const s = getComputedStyle(e);
    const name = eyes.name(e);
    const flat = e.scrollHeight <= e.clientHeight + 1;
    if (!flat && !/auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1) out.push(`${name} is ${e.scrollWidth - e.clientWidth} px too wide`);
    if (!/contain|none/.test(flat ? s.overscrollBehaviorX : s.overscrollBehaviorY)) out.push(`${name} hands its scroll on to the page behind it`);
    const size = (): number => (flat ? e.scrollWidth : e.scrollHeight);
    const far = size() - (flat ? e.clientWidth : e.clientHeight);
    const at = (): number => (flat ? e.scrollLeft : e.scrollTop);
    const go = (v: number): void => { if (flat) e.scrollLeft = v; else e.scrollTop = v; };
    const from = at();
    const long = size();
    const snap = s.scrollSnapType !== 'none';
    // very long roads in longer steps: a few seconds are enough for each
    const step = Math.max(90, far / 60);
    const stops: number[] = [];
    for (let y = 0; y < far; y += step) stops.push(y);
    stops.push(far);
    for (const y of [...stops, ...stops.slice().reverse()]) {
      go(y);
      const set = at();
      await window.__clock.run(34);
      if (size() !== long) { out.push(`${name} was ${long} px long, at ${Math.round(y)} it is ${size()}`); break; }
      if (!snap && Math.abs(at() - set) > 1) { out.push(`${name} went from ${Math.round(set)} to ${Math.round(at())} by itself`); break; }
    }
    // the end: something stands there, not bare wood
    go(far);
    await window.__clock.run(100);
    const box = e.getBoundingClientRect();
    let last = -1e9;
    const seek = (n: Element): void => {
      const c = getComputedStyle(n);
      if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) < 0.05) return;
      const r = n.getBoundingClientRect();
      const own = [...n.childNodes].some((t) => t.nodeType === Node.TEXT_NODE && t.nodeValue!.trim());
      if (r.width && (own || /^(img|svg|canvas|button|input)$/i.test(n.tagName) || c.backgroundImage !== 'none' || !/, 0\)$/.test(c.backgroundColor))) last = Math.max(last, flat ? r.right : r.bottom);
      if (!/^svg$/i.test(n.tagName)) for (const k of n.children) seek(k);
    };
    for (const k of e.children) seek(k);
    const gap = (flat ? box.right : box.bottom) - last;
    // where a chosen thing stands in the middle, the last one does too
    const middle = [...e.querySelectorAll('li')].some((n) => getComputedStyle(n).scrollSnapAlign === 'center');
    if (gap > 24.5 && !middle) out.push(`${name} ends with ${Math.round(gap)} empty px`);
    go(from);
    await window.__clock.run(34);
  }
  return out;
}

/** Runs in the page: taps a few things in the middle of each list and watches that it stays where it is. */
async function act(): Promise<string[]> {
  const out: string[] = [];
  const eyes = window.__eyes;
  const main = eyes.lists().filter((e) => e.scrollHeight > e.clientHeight + 40).sort((a, b) => b.clientHeight - a.clientHeight)[0];
  if (!main) return out;
  const name = eyes.name(main);
  main.scrollTop = (main.scrollHeight - main.clientHeight) / 2;
  await window.__clock.run(100);
  const box = main.getBoundingClientRect();
  const rows = [...main.querySelectorAll<HTMLElement>('button')].filter((b) => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && r.top > box.top + 4 && r.bottom < box.bottom - 4 && !/^(prestige|reset|save|watch|replay|dig-start|place-go|buddy-go)/.test(b.dataset.testid ?? '');
  }).slice(0, 5);
  for (const b of rows) {
    if (!b.isConnected || !main.isConnected) break;
    const what = eyes.name(b);
    const at = main.scrollTop;
    const long = main.scrollHeight;
    const far = long - main.clientHeight;
    b.click();
    const seen = [long];
    let moved = 0;
    await window.__clock.run(900, () => {
      if (!main.isConnected || !main.clientHeight) return;
      if (main.scrollHeight !== seen[seen.length - 1]) seen.push(main.scrollHeight);
      moved = Math.max(moved, Math.abs(main.scrollTop - at));
    }, 1, 60);
    if (!main.isConnected || !main.clientHeight || document.querySelector('#hud .rf:not(.leaving)')) break;
    if (seen.length > 2) out.push(`${name}: a tap on ${what} changed its length ${seen.length - 1} times: ${seen.join(', ')}`);
    // a list that has become shorter may have to give way at its end
    if (moved > 1 && !(main.scrollHeight < long && at > main.scrollHeight - main.clientHeight - 1) && far > 0) out.push(`${name}: a tap on ${what} moved it by ${Math.round(moved)} px`);
  }
  return out;
}

for (const [who, width, height] of RUNS) {
  test(`every list keeps its length: ${who} player at ${width}x${height}`, async ({ page }) => {
    test.setTimeout(500_000);
    const found: string[] = [];
    await boot(page, { width, height, save: player(who) });
    const finger = await page.context().newCDPSession(page);
    for (const s of SCREENS) {
      if (ONLY && !ONLY.some((o) => s.name.startsWith(o))) continue;
      await walk(page, s.open, () => pass(page, 700));
      const note = (list: string[], when: string): void => { for (const f of list) found.push(`${s.name}${when}: ${f}`); };
      const early = await page.evaluate(stroll);
      note(early, '');

      // flung with a finger, up and past both ends
      const spot = await page.evaluate(() => {
        const e = window.__eyes.lists().filter((n) => n.scrollHeight > n.clientHeight + 1).sort((a, b) => b.clientHeight - a.clientHeight)[0];
        if (!e) return null;
        const r = e.getBoundingClientRect();
        return { x: Math.round(r.left + r.width * 0.3), y: Math.round(r.top + r.height / 2), room: Math.round(r.height * 0.4) };
      });
      if (spot) {
        const before = await page.evaluate(() => window.__eyes.lists().map((e) => `${window.__eyes.name(e)} ${e.scrollHeight}`));
        for (const way of [-1, -1, 1, 1, 1]) {
          await finger.send('Input.synthesizeScrollGesture', { x: spot.x, y: spot.y, yDistance: way * spot.room, speed: 4000, gestureSourceType: 'touch', preventFling: false });
          await pass(page, 100);
        }
        const after = await page.evaluate(() => ({
          lists: window.__eyes.lists().map((e) => `${window.__eyes.name(e)} ${e.scrollHeight}`),
          page: [scrollX, scrollY, document.getElementById('shell')!.scrollTop, document.getElementById('hud')!.scrollTop].join(),
        }));
        if (after.lists.join() !== before.join()) note([`a fling left ${after.lists.join(', ')} instead of ${before.join(', ')}`], '');
        if (after.page !== '0,0,0,0') note([`a fling moved the page behind (${after.page})`], '');
      }

      note(await page.evaluate(act), '');

      // turned on its side in the middle, and back: nothing is lost, nothing is added
      if (s.name !== 'bench') {
        const long = (): Promise<string> => page.evaluate(() => window.__eyes.lists().map((e) => `${window.__eyes.name(e)} ${e.scrollHeight}`).join());
        const was = await long();
        await page.setViewportSize({ width: Math.max(844, height), height: 390 });
        await pass(page, 300);
        note(await page.evaluate(stroll), ' on its side');
        await page.setViewportSize({ width, height });
        await pass(page, 300);
        const now = await long();
        if (now !== was) note([`turned and back it is ${now}, it was ${was}`], '');
        note((await page.evaluate(stroll)).filter((f) => !early.includes(f)), ' turned back');
      }
      await walk(page, s.close, () => pass(page, 400));
      // whatever a tap has opened on top of it
      if (await page.evaluate(() => !!document.querySelector('.sheet, .rf, .vault-screen:not([hidden]), .dg-screen, .tt-screen'))) {
        await page.reload();
        await page.waitForFunction(() => 'forceReveal' in (window.__GEODE_DEBUG__ ?? {}));
        await page.waitForTimeout(700);
      }
    }
    expect(found).toEqual([]);
  });
}
