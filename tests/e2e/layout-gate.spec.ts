/**
 * The layout gate. Opens the main screen and every sheet, and fails when a player could not read or
 * press something: small text, cut text, words on top of words, a small button, sideways overflow,
 * or words too close in brightness to what is behind them.
 *
 *   npx playwright test layout-gate                 three sizes and the skill tray, two to three minutes
 *   LAYOUT_FULL=1 npx playwright test layout-gate   all seven sizes
 *   LAYOUT_SHOTS=dir                                also saves a picture of every screen
 *   LAYOUT_TIGHT=1                                  lists words under 4.5:1 too, without failing
 *   LAYOUT_ONLY=skills,road                         only the screens whose name starts like this
 */
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { TUTORIAL_DONE } from '../../src/game/balance';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import type { SaveState } from '../../src/shared/types';
import { raise, REWARDS } from './fit';

const CORE = [[320, 568], [390, 745], [844, 390]] as const;
const ALL = [...CORE, [375, 667], [390, 844], [430, 932], [1280, 800]] as const;
const SIZES = process.env.LAYOUT_FULL ? ALL : CORE;
const SHOTS = process.env.LAYOUT_SHOTS;
const TIGHT = !!process.env.LAYOUT_TIGHT;
const ONLY = process.env.LAYOUT_ONLY?.split(',');

/** Smallest type, tap target (a rounding under 44) and contrast the game allows. */
const LIMITS = { text: 10.95, tap: 43, contrast: 3 };

/**
 * Faults that are known and wait for a change elsewhere. Each line says why; delete the line with the fix.
 * Matched against "<size> <screen>: <fault>".
 */
const KNOWN: Array<{ fault: RegExp; why: string }> = [
];

interface Word {
  text: string;
  at: string;
  /** The colour as painted, with every opacity above it multiplied in. */
  color: [number, number, number, number];
  /** Colour of a full outline round the letters, which is what the eye reads them against. */
  outline: [number, number, number] | null;
  box: [number, number, number, number];
  px: number;
}

interface Look {
  faults: string[];
  words: Word[];
}

/** Runs in the page: everything that geometry and styles can tell. */
function inspect(limits: typeof LIMITS): Look {
  const shellNode = document.querySelector('#shell')!;
  const shell = shellNode.getBoundingClientRect();
  const faults = new Set<string>();
  const words: Word[] = [];

  const label = (e: Element): string => {
    const id = (e as HTMLElement).dataset?.testid;
    const cls = (e.getAttribute('class') ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.');
    return `${e.tagName.toLowerCase()}${id ? `#${id}` : ''}${cls ? `.${cls}` : ''}`;
  };
  const path = (e: Element): string => {
    const out: string[] = [];
    for (let n: Element | null = e; n && n !== shellNode && out.length < 3; n = n.parentElement) out.unshift(label(n));
    return out.join(' > ');
  };
  const chain = (e: Element): Element[] => {
    const out: Element[] = [];
    for (let n: Element | null = e; n && n !== document.body; n = n.parentElement) out.push(n);
    return out;
  };
  // the same few elements are asked about hundreds of times, so every answer is kept
  const remember = <K, V>(ask: (k: K) => V): ((k: K) => V) => {
    const known = new Map<K, V>();
    return (k) => {
      if (!known.has(k)) known.set(k, ask(k));
      return known.get(k)!;
    };
  };
  const opacityOf: (e: Element) => number = remember((e: Element) =>
    Number(getComputedStyle(e).opacity) * (e.parentElement && e !== shellNode ? opacityOf(e.parentElement) : 1));
  /** How much the transforms above an element shrink it. */
  const scaleOf: (e: Element) => number = remember((e: Element) => {
    const s = getComputedStyle(e);
    const m = s.transform === 'none' ? null : new DOMMatrix(s.transform);
    const own = (m ? Math.hypot(m.a, m.b) : 1) * (s.scale === 'none' ? 1 : parseFloat(s.scale));
    return own * (e.parentElement && e !== shellNode ? scaleOf(e.parentElement) : 1);
  });
  /** The part of the screen that scrollers and clips above an element leave open to it. */
  const windowOf: (e: Element) => { l: number; t: number; r: number; b: number } = remember((e: Element) => {
    const up = e.parentElement && e !== shellNode ? windowOf(e.parentElement) : { l: shell.left, t: shell.top, r: shell.right, b: shell.bottom };
    const s = getComputedStyle(e);
    if (s.overflowX === 'visible' && s.overflowY === 'visible') return up;
    const r = e.getBoundingClientRect();
    return { l: Math.max(up.l, r.left), t: Math.max(up.t, r.top), r: Math.min(up.r, r.right), b: Math.min(up.b, r.bottom) };
  });
  const shown = (e: Element): boolean =>
    getComputedStyle(e).visibility !== 'hidden' && e.getClientRects().length > 0 && opacityOf(e) > 0.05;
  const scrollerOf = (e: Element): Element | null =>
    chain(e).find((n) => /auto|scroll/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 1) ?? null;
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const rgba = remember((text: string): [number, number, number, number] => {
    // colours arrive as rgb(), color(srgb ...) or oklab(): let the browser turn them into bytes
    const alpha = /\/\s*([\d.]+)\s*\)$/.exec(text)?.[1] ?? /^rgba\(.*,\s*([\d.]+)\)$/.exec(text)?.[1];
    g.fillStyle = text.replace(/\/\s*[\d.]+\s*\)$/, ')').replace(/^rgba\((.*),\s*[\d.]+\)$/, 'rgb($1)');
    g.fillRect(0, 0, 1, 1);
    const d = g.getImageData(0, 0, 1, 1).data;
    return [d[0]!, d[1]!, d[2]!, alpha === undefined ? 1 : Number(alpha)];
  });

  /** The box a parent cuts this element to; a scroller's own edge is not a cut. */
  const cutBox = (e: Element): { l: number; t: number; r: number; b: number; sideways: boolean } => {
    const box = { l: -1e9, t: -1e9, r: 1e9, b: 1e9, sideways: false };
    for (const n of chain(e)) {
      const s = getComputedStyle(n);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const r = n.getBoundingClientRect();
      const x = /auto|scroll/.test(s.overflowX) && n.scrollWidth > n.clientWidth + 1;
      const y = /auto|scroll/.test(s.overflowY) && n.scrollHeight > n.clientHeight + 1;
      if (!x && s.overflowX !== 'visible') [box.l, box.r] = [Math.max(box.l, r.left), Math.min(box.r, r.right)];
      if (!y && s.overflowY !== 'visible') [box.t, box.b] = [Math.max(box.t, r.top), Math.min(box.b, r.bottom)];
      if (x) box.sideways = true;
      if (x || y) break;
    }
    return box;
  };

  // Everything answers to a point while we look, except the layers that only ever carry passing effects.
  const probe = document.createElement('style');
  probe.textContent = '#shell *{pointer-events:auto!important}#shell :is(#stage-canvas,.layer-fx,.layer-fx *,.dg-canvas,.dg-fx,.dg-fx *){pointer-events:none!important}';
  document.head.appendChild(probe);
  const paints = remember((n: Element): boolean => {
    if (/^(img|canvas|svg|path|use|g|circle)$/i.test(n.tagName)) return true;
    const s = getComputedStyle(n);
    return s.backgroundImage !== 'none' || rgba(s.backgroundColor)[3] > 0.4;
  });
  /** What hides this element at a point, or null when it is the thing you see there. */
  const coverAt = (e: Element, x: number, y: number): Element | null => {
    for (const n of document.elementsFromPoint(x, y)) {
      if (n === e || n.contains(e) || e.contains(n)) return null;
      if (opacityOf(n) > 0.5 && paints(n)) return n;
    }
    return null;
  };

  // ---------- words ----------
  type Seen = { e: Element; text: string; r: { left: number; right: number; top: number; bottom: number } };
  const seen: Seen[] = [];
  const walk = document.createTreeWalker(shellNode, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const node = walk.currentNode;
    const text = node.nodeValue!.replace(/\s+/g, ' ').trim();
    const e = node.parentElement;
    if (!text || !e || /^(style|script|title)$/i.test(e.tagName) || !shown(e)) continue;
    // a box of one pixel holds words for screen readers only: nobody sees them, cut or whole
    const own = e as HTMLElement;
    if (own.offsetWidth <= 1 && own.offsetHeight <= 1 && getComputedStyle(e).overflow === 'hidden') continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
    if (!rects.length) continue;
    const r = {
      left: Math.min(...rects.map((q) => q.left)), right: Math.max(...rects.map((q) => q.right)),
      top: Math.min(...rects.map((q) => q.top)), bottom: Math.max(...rects.map((q) => q.bottom)),
    };
    const s = getComputedStyle(e);
    const what = `"${text.slice(0, 40)}" ${path(e)}`;

    const box = e as HTMLElement;
    const px = parseFloat(s.fontSize) * scaleOf(e);
    if (px < limits.text && !e.closest('svg')) faults.add(`small ${px.toFixed(1)}px ${what}`);

    const cut = cutBox(e);
    if (r.left < cut.l - 1.5 || r.right > cut.r + 1.5) faults.add(`cut sideways by ${Math.round(Math.max(cut.l - r.left, r.right - cut.r))} ${what}`);
    if (r.top < cut.t - 3 || r.bottom > cut.b + 3) faults.add(`cut by ${Math.round(Math.max(cut.t - r.top, r.bottom - cut.b))} ${what}`);
    if (!cut.sideways && (r.left < shell.left - 1 || r.right > shell.right + 1)) faults.add(`off the side ${what}`);
    if (s.textOverflow === 'ellipsis' && box.scrollWidth > box.clientWidth + 1) faults.add(`shortened ${what}`);

    // the rest is about words on the screen now: a line half past the edge of a list is only scrolling by
    const open = windowOf(e);
    if (r.top < open.t - 2 || r.bottom > open.b + 2 || r.left > open.r || r.right < open.l) continue;
    const spots = [0.2, 0.5, 0.8].flatMap((x) => [0.3, 0.7].map((y) => [r.left + (r.right - r.left) * x, r.top + (r.bottom - r.top) * y] as const));
    const covers = spots.map(([x, y]) => coverAt(e, x, y)).filter((c) => c !== null);
    if (covers.length) {
      const by = covers[0]!;
      const pinned = chain(by).some((n) => /sticky|fixed/.test(getComputedStyle(n).position));
      // sliding under a pinned bar is how a list scrolls; being half under a neighbour is a fault
      if (covers.length < spots.length && !pinned && scrollerOf(by) === scrollerOf(e)) faults.add(`half under ${label(by)} ${what}`);
      continue;
    }
    seen.push({ e, text, r });

    // the foot of a page shades the last 22 px of a list that goes on below it (.page-foot in kit.css): one flick and the word is clear
    const list = scrollerOf(e);
    const foot = list?.closest('.sheet')?.querySelector('.page-foot');
    if (list && foot && list.scrollTop + list.clientHeight < list.scrollHeight - 22 && r.bottom > foot.getBoundingClientRect().top - 22) continue;

    const color = [...rgba(s.webkitTextFillColor || s.color)] as Word['color'];
    if (color[3] === 0) continue;
    color[3] *= opacityOf(e);
    // four or more unblurred shadows of one colour are an outline
    const shadows = [...s.textShadow.matchAll(/((?:rgba?|color|oklab|oklch)\([^)]*\)) (-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px/g)].filter((m) => Number(m[4]) === 0);
    const ink = shadows.length >= 4 ? rgba(shadows[0]![1]!) : null;
    words.push({
      text: text.slice(0, 40), at: path(e), color, outline: ink && ink[3] > 0.6 ? [ink[0], ink[1], ink[2]] : null,
      box: [Math.max(shell.left, r.left), Math.max(shell.top, r.top), Math.min(shell.right, r.right), Math.min(shell.bottom, r.bottom)], px,
    });
  }

  // ---------- words on words ----------
  for (let i = 0; i < seen.length; i++) {
    for (let j = i + 1; j < seen.length; j++) {
      const [a, b] = [seen[i]!, seen[j]!];
      if (a.e === b.e || a.e.contains(b.e) || b.e.contains(a.e)) continue;
      const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (x > 2 && y > 4) faults.add(`overlap ${Math.round(x)}x${Math.round(y)} "${a.text.slice(0, 24)}" with "${b.text.slice(0, 24)}" ${path(a.e)}`);
    }
  }

  // ---------- things to press ----------
  for (const e of shellNode.querySelectorAll<HTMLElement>('button, a[href], input, [role="button"]')) {
    if (!shown(e) || (e as HTMLButtonElement).disabled) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 2 || (r.width >= limits.tap && r.height >= limits.tap)) continue;
    let [w, h] = [r.width, r.height];
    const [cx, cy] = [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
    if (cx > shell.left && cx < shell.right && cy > shell.top && cy < shell.bottom) {
      if (coverAt(e, cx, cy)) continue;
      // invisible padding counts: walk outwards while the point still belongs to this button
      const mine = (x: number, y: number): boolean => {
        const n = document.elementsFromPoint(x, y).find((k) => k.closest('button, a[href], input, [role="button"]'));
        return !!n && (n === e || e.contains(n));
      };
      const reach = (dx: number, dy: number): number => {
        let k = 0;
        while (k < limits.tap && mine(cx + dx * (k + 1), cy + dy * (k + 1))) k++;
        return k;
      };
      w = Math.max(w, reach(1, 0) + reach(-1, 0) + 1);
      h = Math.max(h, reach(0, 1) + reach(0, -1) + 1);
    }
    if (w < limits.tap || h < limits.tap) {
      faults.add(`tap ${Math.round(w)}x${Math.round(h)} ${path(e)} "${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 30)}"`);
    }
  }

  // ---------- waiting buttons ----------
  // the flat slate face is what says "not yet": a button with a face of its own must not paint over it
  const model = document.body.appendChild(document.createElement('i'));
  model.style.backgroundImage = 'linear-gradient(180deg, #59473c, #443329)';
  const well = getComputedStyle(model).backgroundImage;
  model.remove();
  for (const e of shellNode.querySelectorAll('.btn-wait')) {
    if (shown(e) && !getComputedStyle(e).backgroundImage.includes(well)) faults.add(`looks ready while it waits ${path(e)}`);
  }

  // ---------- sideways ----------
  if (document.documentElement.scrollWidth > innerWidth + 1) faults.add(`the page is ${document.documentElement.scrollWidth} wide`);
  for (const e of shellNode.querySelectorAll('*')) {
    const s = getComputedStyle(e);
    if (/auto|scroll/.test(s.overflowY) && e.clientWidth > 60 && e.scrollWidth > e.clientWidth + 1 && !/auto|scroll/.test(s.overflowX) && shown(e)) {
      faults.add(`sideways: ${e.scrollWidth - e.clientWidth} too wide ${path(e)}`);
    }
  }
  probe.remove();
  return { faults: [...faults], words };
}

/** Runs in the page: reads a picture taken with every word hidden, so the pixels are what lies behind them. */
async function measure({ png, words }: { png: string; words: Word[] }): Promise<Array<{ ratio: number; flat: boolean }>> {
  const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
  const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [image.width, image.height];
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(image, 0, 0);
  const zoom = image.width / innerWidth;
  const line = (v: number): number => (v <= 10.31 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const light = (r: number, gr: number, b: number): number => 0.2126 * line(r) + 0.7152 * line(gr) + 0.0722 * line(b);
  const ratio = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  return words.map(({ color: [r, gr, b, alpha], outline, box }) => {
    const x = Math.round(box[0] * zoom);
    const y = Math.round(box[1] * zoom);
    const w = Math.max(1, Math.round((box[2] - box[0]) * zoom));
    const h = Math.max(1, Math.round((box[3] - box[1]) * zoom));
    const d = g.getImageData(x, y, w, h).data;
    const behind: number[] = [];
    const ratios: number[] = [];
    for (let i = 0; i < d.length; i += 4 * Math.max(1, Math.floor(d.length / 4 / 900))) {
      const [pr, pg, pb] = [d[i]!, d[i + 1]!, d[i + 2]!];
      const at = light(pr, pg, pb);
      behind.push(at);
      ratios.push(ratio(light(pr + (r - pr) * alpha, pg + (gr - pg) * alpha, pb + (b - pb) * alpha), at));
    }
    behind.sort((p, q) => p - q);
    ratios.sort((p, q) => p - q);
    const spread = ratio(behind[Math.floor(behind.length * 0.9)]!, behind[Math.floor(behind.length * 0.1)]!);
    const median = ratios[Math.floor(ratios.length / 2)]!;
    const inked = outline ? ratio(light(r, gr, b), light(...outline)) : 0;
    return { ratio: Math.max(median, inked), flat: spread < 2.6 };
  });
}

/** A player with something waiting on every screen. */
function busySave(): Partial<SaveState> {
  const d = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return {
    tutorial: TUTORIAL_DONE,
    dailyLast: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`,
    tips: [
      'vault-intro', 'recut', 'fever', 'mega', 'golden', 'buddy', 'chest', 'goal', 'road', 'map', 'hammers', 'hire', 'fortune', 'shelf',
      'skills', 'mastery', 'stars', 'epic', 'luck', 'chisel', 'seen-studded', 'seen-volatile', 'seen-armored', 'seen-twin', 'trait-studded',
      'trait-volatile', 'trait-armored', 'trait-twin', 'dig',
    ],
    coins: 38_400, gems: 145, lifetimeCoins: 160_000, hammerLevel: 11, luckLevel: 5, chiselLevel: 3, unlockedTier: 2, selectedTier: 2,
    artisanLevel: 5, claimedLevels: [2, 3], totalCracks: 160, rockCount: 160, tierCracks: [100, 60, 0, 0, 0, 0, 0, 0],
    discovered: { 'pebble-agate': 19, 'chalk-quartz': 14, 'milky-opal': 6 },
  };
}

test.use({ deviceScaleFactor: 1, contextOptions: { reducedMotion: 'reduce' }, screenshot: 'off', trace: 'off' });

for (const [width, height] of SIZES) {
  test(`every screen can be read and pressed at ${width}x${height}`, async ({ page }) => {
    test.setTimeout(240_000);
    const size = `${width}x${height}`;
    const found: string[] = [];
    // paint is the same at every size, and pictures are what takes the time: the usual phone answers for all
    const colours = !!process.env.LAYOUT_FULL || width === 390;
    const wanted = (name: string): boolean => !ONLY || ONLY.some((o) => name.startsWith(o));
    if (SHOTS) mkdirSync(`${SHOTS}/${size}`, { recursive: true });

    await page.setViewportSize({ width, height });
    const save = JSON.stringify({ ...defaultSave(), ...busySave() });
    await page.addInitScript(([key, value]) => {
      window.__SKIP_INTRO__ = true;
      localStorage.setItem(key!, value!);
      // the workbench goes on drawing behind every sheet: a few frames a second are plenty for still pictures
      const paint = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => (document.documentElement.dataset.full ? paint(cb) : window.setTimeout(() => cb(performance.now()), 80));
    }, [SAVE_KEY, save]);
    await page.goto('/');
    await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.waitForTimeout(900);

    const has = (id: string): Promise<boolean> => page.evaluate((k) =>
      [...document.querySelectorAll(`[data-testid="${k}"]`)].some((e) => e.checkVisibility() && e.getBoundingClientRect().width > 0), id);
    /** Straight to the handler: this file tests what a screen looks like, the other one that it can be reached. */
    const click = async (id: string, wait = 260): Promise<void> => {
      const hit = await page.evaluate((k) => {
        const e = [...document.querySelectorAll<HTMLElement>(`[data-testid="${k}"]`)].find((n) => n.getBoundingClientRect().width > 0);
        e?.click();
        return !!e;
      }, id);
      expect(hit, `${id} is on screen at ${size}`).toBe(true);
      await page.waitForTimeout(wait);
    };

    const check = async (name: string): Promise<void> => {
      const began = Date.now();
      const { faults, words } = await page.evaluate(inspect, LIMITS);
      const looked = Date.now() - began;
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${size}/${name}.png` });
      if (colours) {
        await page.evaluate(() => {
          const hide = document.createElement('style');
          hide.id = 'gate-hide';
          hide.textContent = '#shell *,#shell *::before,#shell *::after{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;transition:none!important}';
          document.head.appendChild(hide);
        });
        const png = (await page.screenshot({ scale: 'css' })).toString('base64');
        const results = await page.evaluate(measure, { png, words });
        await page.evaluate(() => document.getElementById('gate-hide')?.remove());
        results.forEach(({ ratio, flat }, i) => {
          const w = words[i]!;
          const line = `contrast ${ratio.toFixed(1)} "${w.text}" ${w.at}`;
          if (flat && ratio < LIMITS.contrast) faults.push(line);
          else if (TIGHT && ratio < (w.px >= 18 ? 3 : 4.5)) console.log(`  tight ${size} ${name}: ${line}${flat ? '' : ' (on a picture)'}`);
        });
      }
      for (const f of new Set(faults)) found.push(`${size} ${name}: ${f}`);
      if (process.env.LAYOUT_TIME) console.log(`  ${size} ${name} ${looked} + ${Date.now() - began - looked} ms`);
    };

    /** The screen as it opens, then further down when it scrolls. The quick run only stops halfway on the usual phone. */
    const checkAll = async (name: string, most = 2): Promise<void> => {
      if (!wanted(name)) return;
      const stops = colours ? most : Math.min(most, 1);
      await check(name);
      for (let i = 1; i <= stops; i++) {
        const more = await page.evaluate(({ i, stops }) => {
          const long = [...document.querySelectorAll('#shell *')].filter((e) =>
            /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 24 && e.clientHeight > 60 && e.checkVisibility())
            .sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
          if (!long) return false;
          const far = long.scrollHeight - long.clientHeight;
          // short lists need only their end
          if (i < stops && far < long.clientHeight * 0.8) return false;
          long.scrollTop = i === stops ? far : (far * i) / stops;
          return true;
        }, { i, stops });
        if (!more) continue;
        await page.waitForTimeout(90);
        await check(`${name}-${i}`);
      }
    };

    // ---------- the workbench ----------
    await checkAll('main', 0);

    // ---------- the sheets ----------
    for (const [name, id, stops] of [
      ['map', 'nav-map', 2], ['hammers', 'shop-btn', 2], ['skills', 'nav-skills', 1], ['crystals', 'shelf-btn', 2], ['goals', 'nav-goals', 2],
      ['road', 'artisan', 2], ['settings', 'settings-btn', 2], ['power', 'upgrade-info-hammer', 2], ['fortune', 'upgrade-info-luck', 1],
      ['buddy', 'upgrade-info-chisel', 1],
    ] as const) {
      if (!wanted(name)) continue;
      await click(id, 420);
      // a sheet that is late, or was never opened, must not pass as the bench behind it
      await expect(page.getByTestId('drawer-close').filter({ visible: true }), `${name} is open`).toHaveCount(1);
      await page.waitForFunction(() => {
        const sheet = document.querySelector('.layer-drawer .sheet:not(.closing)')?.getBoundingClientRect();
        return !!sheet && sheet.top < innerHeight - 100 && sheet.left < innerWidth / 2;
      }, undefined, { timeout: 5000 });
      await checkAll(name, stops);
      if (name === 'goals') {
        await click('goals-tab-pass', 300);
        await checkAll('pass', 2);
      }
      await click('drawer-close', 240);
    }

    if (wanted('vault')) {
      await click('vault-btn', 520);
      await checkAll('vault', 2);
      await click('vault-close', 260);
    }

    // ---------- the Deep Dig ----------
    if (wanted('dig')) {
      await page.evaluate(() => window.__GEODE_DEBUG__!.openDig(70));
      await page.waitForTimeout(500);
      if (!await has('dig-screen')) await click('dig-btn', 420);
      await checkAll('dig-gear', 1);
      await click('dig-tab-relics', 160);
      await checkAll('dig-relics', 1);
      await click('dig-start', 900);
      await checkAll('dig-floor', 0);
      // the two ways out only show once the stairs are found: look at them in one go, with the longest line they can carry
      const air = await page.evaluate(() => {
        const row = document.querySelector('.dg-actions')!;
        const line = row.querySelector('.dg-down small')!;
        const [was, words] = [row.className, line.textContent];
        row.classList.add('is-ready');
        line.textContent = `Floor 12, 29 swings${innerWidth < 360 ? '' : ' left'}`;
        const out = [...row.querySelectorAll<HTMLElement>('.kb')].flatMap((b) => {
          b.style.animation = 'none';
          const r = b.getBoundingClientRect();
          const least = [...b.children].map((e) => {
            const range = document.createRange();
            range.selectNodeContents(e);
            const t = range.getBoundingClientRect();
            // up and down the box of a line is taller than its letters, so less is asked of it
            return Math.min(t.left - r.left, r.right - t.right, t.top - r.top + 3, r.bottom - t.bottom + 3);
          });
          b.style.animation = '';
          return least;
        });
        row.className = was;
        line.textContent = words;
        return Math.min(...out);
      });
      if (air < 5) found.push(`${size} dig-stairs: the words on Bank or Go deeper come within ${air.toFixed(1)} px of the rim`);
      await click('dig-leave', 420);
    }

    // ---------- things that come to you ----------
    if (wanted('chest')) {
      await page.evaluate(() => window.__GEODE_DEBUG__!.forceChest());
      await page.waitForTimeout(250);
      await click('chest-btn', 900);
      await checkAll('chest', 0);
      // a tap opens it; the button comes once everything has flown out
      if (!await has('chest-claim')) await click('chest-modal');
      await expect(page.getByTestId('chest-claim'), `the chest opens at ${size}`).toBeVisible({ timeout: 9000 });
      await page.waitForTimeout(500);
      await checkAll('chest-open', 0);
      const tops = await page.evaluate(() => [...document.querySelectorAll('.chest-modal .rw-tile')].map((e) => Math.round(e.getBoundingClientRect().top)));
      if (tops.length <= 3 && new Set(tops).size !== 1) found.push(`${size} chest-open: ${tops.length} prizes stand in more than one row (${tops.join(', ')})`);
      await click('chest-claim', 500);
    }

    if (wanted('recut')) {
      await page.evaluate(() => new Promise<void>((done) => {
        const g = window.__GEODE_DEBUG__!;
        const start = performance.now();
        document.documentElement.dataset.full = 'yes';
        g.forceRecut();
        // a clean hit when the marker passes the middle, or any hit at all on a machine that drops frames
        const tick = (): void => {
          const age = performance.now() - start;
          if (g.phase === 'IDLE' && (Math.abs(g.needle - 0.5) < 0.05 || age > 4000)) {
            const b = document.querySelector('[data-testid="crack-btn"]')!;
            const how = { bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true };
            b.dispatchEvent(new PointerEvent('pointerdown', { ...how, buttons: 1 }));
            b.dispatchEvent(new PointerEvent('pointerup', { ...how, buttons: 0 }));
          }
          if ((g.phase as string) === 'SWINGING' || age > 6000) done();
          else requestAnimationFrame(tick);
        };
        tick();
      }));
      await expect(page.getByTestId('recut-go'), `the re-cut offer opens at ${size}`).toBeVisible({ timeout: 9000 });
      await page.waitForTimeout(450);
      await checkAll('recut', 0);
    }

    const known = found.filter((f) => KNOWN.some((k) => k.fault.test(f)));
    if (known.length) console.log(`waiting for a fix elsewhere:\n  ${known.join('\n  ')}`);
    expect(found.filter((f) => !known.includes(f)), 'layout faults').toEqual([]);
  });
}

// Every reward, with the longest words it can carry (fit.ts), at every size: the way out is always in sight.
async function bench(page: import('@playwright/test').Page, width: number, height: number, more: object = {}): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.addInitScript(([key, value]) => {
    window.__SKIP_INTRO__ = true;
    localStorage.setItem(key!, value!);
    window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 60);
  }, [SAVE_KEY, JSON.stringify({ ...defaultSave(), ...busySave(), ...more })]);
  await page.goto('/');
  await page.waitForFunction(() => 'forceReveal' in (window.__GEODE_DEBUG__ ?? {}));
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForTimeout(700);
}

/** Runs in the page: what of the reward now on screen is out of the shell, on top of something else, or too small. */
function askew(kind: string): string[] {
  const out: string[] = [];
  const shell = document.querySelector('#shell')!.getBoundingClientRect();
  const frame = [...document.querySelectorAll<HTMLElement>('.rf:not(.leaving), .mo:not(.leaving)')].pop();
  if (!frame) return ['it never came'];
  if (frame.matches('.mo')) {
    // a moment over the bench goes by itself: no button, but its words and its picture are whole and clear of each other
    for (const a of frame.getAnimations({ subtree: true })) if (Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity)) a.finish();
    const box = frame.getBoundingClientRect();
    if (frame.querySelector('button')) out.push('a moment has a button');
    if (box.height < 120) out.push(`it has ${box.height.toFixed(0)} px`);
    const parts = [...frame.querySelectorAll<HTMLElement>('.mo-kick, .mo-word, .mo-pips, .mo-art, .mo-row')];
    if (parts.length < 2) out.push('it shows nothing');
    parts.forEach((e, i) => {
      const r = e.getBoundingClientRect();
      if (r.left < box.left - 0.5 || r.right > box.right + 0.5 || r.top < box.top - 0.5 || r.bottom > box.bottom + 0.5) out.push(`${e.className} "${e.textContent}" is cut`);
      if (e.matches('.mo-word') && e.scrollWidth > e.clientWidth + 1) out.push(`"${e.textContent}" is too wide`);
      for (const other of parts.slice(i + 1)) {
        const o = other.getBoundingClientRect();
        if (Math.min(r.right, o.right) - Math.max(r.left, o.left) > 2 && Math.min(r.bottom, o.bottom) - Math.max(r.top, o.top) > 2) out.push(`${e.className} stands on ${other.className}`);
      }
    });
    return out;
  }
  for (const a of frame.getAnimations({ subtree: true })) if (Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity)) a.finish();
  const part = (q: string): DOMRect => frame.querySelector(q)!.getBoundingClientRect();
  const [head, picture, foot] = [part('.rf-head'), part('.rf-picture'), part('.rf-foot')];
  const buttons = [...frame.querySelectorAll<HTMLElement>('button')].filter((b) => b.checkVisibility());
  if (!buttons.length && !frame.querySelector('.rw-hint')) out.push('no button');
  for (const b of buttons) {
    const r = b.getBoundingClientRect();
    const by = Math.min(r.left - shell.left, r.top - shell.top, shell.right - r.right, shell.bottom - r.bottom);
    // a cross in the corner has air inside its 44 px
    const least = b.dataset.testid === 'daily-close' ? 4 : 8;
    if (by < least) out.push(`"${b.textContent}" comes within ${by.toFixed(0)} px of the edge`);
    if (r.height < 43 || r.width < 43) out.push(`"${b.textContent}" is ${r.width.toFixed(0)}x${r.height.toFixed(0)}`);
  }
  if (head.top < shell.top - 0.5) out.push(`the title starts ${(shell.top - head.top).toFixed(0)} px above the screen`);
  if (foot.bottom > shell.bottom + 0.5) out.push(`the foot ends ${(foot.bottom - shell.bottom).toFixed(0)} px below the screen`);
  if (head.bottom > foot.top + 0.5) out.push(`the title stands ${(head.bottom - foot.top).toFixed(0)} px in the foot`);
  // a heap of twelve prizes may take a little of the picture's room, one reward may not
  if (picture.height < (kind === 'many' ? 80 : 119.5)) out.push(`the picture has ${picture.height.toFixed(0)} px`);
  for (const e of frame.querySelectorAll<HTMLElement>('.rf-title, .rf-line, .rf-chip, .rw-tile b, .rw-tile small, .rw-unlock, .rw-day')) {
    if (!e.checkVisibility()) continue;
    const r = e.getBoundingClientRect();
    if (r.left < shell.left - 0.5 || r.right > shell.right + 0.5 || (e.clientWidth && e.scrollWidth > e.clientWidth + 1)) out.push(`${e.className} "${e.textContent}" is too wide`);
  }
  return out;
}

for (const [width, height] of ALL) {
  test(`every reward fits, with its way out in sight, at ${width}x${height}`, async ({ page }) => {
    test.setTimeout(120_000);
    await bench(page, width, height);
    const found: string[] = [];
    for (const kind of REWARDS) {
      await page.evaluate(raise, kind);
      if (kind === 'hammer' || kind === 'evolve') {
        await page.waitForTimeout(150);
        await page.evaluate(() => document.querySelector<HTMLElement>('[data-testid="reveal-skip"]')?.click());
      }
      // the prizes land first, then the button comes
      if (kind === 'granted' || kind === 'many') await expect(page.getByTestId('reveal-continue'), `${kind} can be collected`).toBeVisible({ timeout: 9000 });
      await page.waitForTimeout(260);
      if (SHOTS) {
        mkdirSync(`${SHOTS}/${width}x${height}`, { recursive: true });
        await page.screenshot({ path: `${SHOTS}/${width}x${height}/reward-${kind}.png` });
      }
      for (const f of await page.evaluate(askew, kind)) found.push(`${kind}: ${f}`);
    }
    expect(found, 'rewards that do not fit').toEqual([]);
  });
}

test.describe('in motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });
  for (const [width, height] of CORE) {
    test(`no reward throws its words out of the picture at ${width}x${height}`, async ({ page }) => {
      test.setTimeout(120_000);
      await bench(page, width, height);
      const found = new Set<string>();
      for (const kind of REWARDS) {
        await page.evaluate(raise, kind);
        const bad = await page.evaluate(async (kind) => {
          document.querySelector<HTMLElement>('[data-testid="reveal-skip"]')?.click();
          await new Promise((done) => setTimeout(done, 90));
          const frame = [...document.querySelectorAll<HTMLElement>('.rf:not(.leaving), .mo:not(.leaving)')].pop()!;
          const moves = document.getAnimations();
          moves.forEach((a) => a.pause());
          const seen = new Set<string>();
          const parts = [...frame.querySelectorAll<HTMLElement>('*')].filter((e) =>
            e.tagName === 'BUTTON' || [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim()));
          const opacity = (e: Element | null): number => (e && e !== document.body ? Number(getComputedStyle(e).opacity) * opacity(e.parentElement) : 1);
          const clip = (e: HTMLElement): Element => {
            for (let n = e.parentElement; n; n = n.parentElement) if (getComputedStyle(n).overflowX !== 'visible') return n;
            return document.documentElement;
          };
          for (let t = 0; t <= 2000; t += 100) {
            for (const a of moves) a.currentTime = t;
            for (const e of parts) {
              if (!e.checkVisibility({ visibilityProperty: true }) || opacity(e) < 0.1) continue;
              const r = e.getBoundingClientRect();
              const c = clip(e).getBoundingClientRect();
              const over = Math.max(c.left - r.left, c.top - r.top, r.right - c.right, r.bottom - c.bottom);
              if (over > 3) seen.add(`${kind} at ${t / 1000} s: "${e.textContent!.trim().slice(0, 24)}" is ${over.toFixed(0)} px out`);
            }
          }
          moves.forEach((a) => a.play());
          return [...seen];
        }, kind);
        bad.forEach((b) => found.add(b));
      }
      expect([...found]).toEqual([]);
    });
  }
});

test.describe('a reward and the hammer', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  for (const [width, height] of CORE) {
    test(`with every hammer forged the foot keeps clear of the rack at ${width}x${height}`, async ({ page }) => {
      const all = ['magnet', 'guard', 'fever', 'prism', 'lucky', 'cosmic', 'drill', 'ember', 'starfall'] as const;
      for (const gems of [98_765, 0]) {
        await bench(page, width, height, { gems, ownedHammers: [...all], equippedHammer: 'cosmic', forge: Object.fromEntries(all.map((id) => [id, 3])) });
        await page.getByTestId('shop-btn').click();
        const action = page.getByTestId('hammer-action');
        await expect(action).toContainText('2x coins, 20 rocks');
        await page.waitForTimeout(400);
        const at = await action.evaluate((b) => {
          const words = [...b.querySelectorAll('*')].filter((e) => !e.children.length && e.textContent!.trim());
          const r = b.getBoundingClientRect();
          const rack = Math.max(...[...document.querySelectorAll('.hs-cell')].filter((c) => c.getBoundingClientRect().left < r.right && c.getBoundingClientRect().right > r.left).map((c) => c.getBoundingClientRect().bottom));
          const lines = words.map((e) => {
            const range = document.createRange();
            range.selectNodeContents(e);
            return new Set([...range.getClientRects()].map((k) => Math.round(k.top))).size;
          });
          return { top: r.top, bottom: r.bottom, rack, lines };
        });
        expect(at.lines.length).toBeGreaterThan(1);
        expect(Math.max(...at.lines), 'words in two lines').toBe(1);
        expect(at.top, 'over the rack').toBeGreaterThanOrEqual(at.rack - 0.5);
        expect(at.bottom).toBeLessThanOrEqual(height);
      }
    });
  }

  // The scene is painted, so no DOM box tells whether the edge of its canvas cuts something.
  for (const [width, height] of [[390, 745], [320, 568], [844, 390]] as const) {
    test(`the hammer and the badge of a tenth level come in whole at ${width}x${height}`, async ({ page }) => {
      for (const hammer of ['magnet', 'cosmic'] as const) {
        await bench(page, width, height, { ownedHammers: ['magnet', 'cosmic'], equippedHammer: hammer });
        await page.evaluate(raise, 'level10');
        const cut = await page.evaluate(async () => {
          const out = new Set<string>();
          let drawn = 0;
          let from = 0;
          // up to the blow: then paper flies, and may leave the screen
          while (!from || performance.now() - from < 440) {
            await new Promise((done) => setTimeout(done, 25));
            for (const name of ['reveal-art', 'reveal-fx']) {
              const c = document.querySelector<HTMLCanvasElement>(`.rf:not(.leaving) .${name}`);
              // 300 wide: not yet laid out
              if (!c || c.width === 300) continue;
              from ||= performance.now();
              const ctx = c.getContext('2d')!;
              const solid = (x: number, y: number, w: number, h: number): boolean =>
                ctx.getImageData(x, y, w, h).data.some((v, i) => i % 4 === 3 && v > 90);
              if (solid(0, 0, c.width, c.height)) drawn++;
              if (solid(0, 0, 1, c.height)) out.add(`${name} left`);
              if (solid(c.width - 1, 0, 1, c.height)) out.add(`${name} right`);
              if (solid(0, 0, c.width, 1)) out.add(`${name} top`);
            }
          }
          return { cut: [...out], drawn };
        });
        expect(cut.cut, `${hammer}: cut by an edge`).toEqual([]);
        expect(cut.drawn).toBeGreaterThan(3);
      }
    });
  }

  test('nothing is struck while a moment hides the timing bar', async ({ page }) => {
    await bench(page, 390, 745);
    const crack = page.getByTestId('crack-btn');
    const moment = page.locator('.mo:not(.leaving)');
    const phase = (): Promise<string> => page.evaluate(() => window.__GEODE_DEBUG__!.phase);
    for (const press of [() => crack.click(), () => page.mouse.click(195, 300), () => page.keyboard.press('Space')]) {
      await expect.poll(phase).toBe('IDLE');
      await page.evaluate(raise, 'era');
      await expect(moment).toBeVisible();
      await page.waitForTimeout(400);
      await press();
      await expect(moment).toHaveCount(0);
      expect(await phase(), 'the first press only sends the cloth away').toBe('IDLE');
    }
    await page.waitForTimeout(300);
    await crack.click();
    await expect.poll(phase, { message: 'the next one strikes' }).not.toBe('IDLE');
  });

  test('every other moment leaves the timing bar in view, and CRACK strikes through it', async ({ page }) => {
    for (const [width, height] of [[390, 745], [320, 568], [844, 390]] as const) {
      await bench(page, width, height);
      await expect.poll(() => page.evaluate(() => window.__GEODE_DEBUG__!.phase)).toBe('IDLE');
      await page.evaluate(raise, 'level15');
      const box = (await page.getByTestId('moment').boundingBox())!;
      const dock = (await page.getByTestId('crack-btn').boundingBox())!;
      expect(dock.y - box.y - box.height, 'room for the bar').toBeGreaterThan(34);
      await page.waitForTimeout(400);
      await page.getByTestId('crack-btn').click();
      await expect(page.locator('.mo:not(.leaving)')).toHaveCount(0);
      expect(await page.evaluate(() => window.__GEODE_DEBUG__!.phase)).not.toBe('IDLE');
    }
  });
});

test('no menu grows or shrinks while it is scrolled', async ({ page }) => {
  test.setTimeout(120_000);
  await bench(page, 390, 745);
  const found: string[] = [];
  for (const id of ['nav-map', 'shop-btn', 'nav-skills', 'shelf-btn', 'nav-goals', 'artisan', 'settings-btn', 'upgrade-info-hammer', 'upgrade-info-luck', 'upgrade-info-chisel']) {
    await page.evaluate((k) => document.querySelector<HTMLElement>(`[data-testid="${k}"]`)!.click(), id);
    await page.waitForTimeout(700);
    const bad = await page.evaluate(async () => {
      const out: string[] = [];
      const wait = (): Promise<void> => new Promise((done) => setTimeout(done, 30));
      const all = [...document.querySelectorAll<HTMLElement>('.sheet *')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > 60);
      for (const e of all) {
        const name = e.className.split(' ')[0];
        const sideways = /auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollHeight <= e.clientHeight + 1;
        if (!sideways && e.scrollWidth !== e.clientWidth) out.push(`${name} is ${e.scrollWidth - e.clientWidth} px too wide`);
        const heights = new Set([e.scrollHeight]);
        const far = e.scrollHeight - e.clientHeight;
        const step = Math.max(120, far / 25);
        for (let y = 0; y < far; y += step) { e.scrollTop = y; await wait(); heights.add(e.scrollHeight); }
        for (let y = far; y > 0; y -= step) { e.scrollTop = y; await wait(); heights.add(e.scrollHeight); }
        if (heights.size > 1) out.push(`${name} was ${[...heights].join(', ')} px high`);
      }
      return out;
    });
    bad.forEach((b) => found.push(`${id}: ${b}`));
    await page.evaluate(() => document.querySelector<HTMLElement>('[data-testid="drawer-close"]')!.click());
    await page.waitForTimeout(300);
  }
  expect(found).toEqual([]);
});

// The nine stones, their card and its button are in sight at once, whatever is learned and whichever stone is picked;
// the page does not scroll. The sizes between the usual ones are phones while the browser shows its bars.
for (const [who, artisanLevel] of [['a new player', 5], ['a late player', 42]] as const) {
  test(`the whole tray of skills is in sight for ${who}`, async ({ page }) => {
    const save = { ...defaultSave(), ...busySave(), artisanLevel };
    await page.addInitScript(([key, value]) => {
      window.__SKIP_INTRO__ = true;
      localStorage.setItem(key!, value!);
    }, [SAVE_KEY, JSON.stringify(save)]);
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/');
    await page.waitForFunction(() => !!window.__GEODE_DEBUG__);
    await page.waitForTimeout(700);
    await page.evaluate(() => document.querySelector<HTMLElement>('[data-testid="nav-skills"]')!.click());
    await expect(page.getByTestId('skill-steady')).toBeVisible();

    const cut: string[] = [];
    for (const [width, height] of [[375, 667], [393, 660], [320, 568], [390, 700], [390, 745], [360, 760], [390, 844], [844, 390]] as const) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(260);
      const wrong = await page.evaluate(() => {
        const out: string[] = [];
        const body = document.querySelector('.skills-body')!;
        const tray = document.querySelector('.sg-tray')!.getBoundingClientRect();
        const room = body.getBoundingClientRect();
        if (body.scrollHeight > body.clientHeight + 1) out.push('the page scrolls');
        for (const stone of document.querySelectorAll<HTMLElement>('.sg-stone')) {
          stone.click();
          const id = stone.dataset.testid;
          const gem = stone.querySelector('.sg-gem')!.getBoundingClientRect();
          const name = stone.querySelector('.sg-name')!.getBoundingClientRect();
          const own = stone.getBoundingClientRect();
          if (gem.width < 40 || Math.abs(gem.width - gem.height) > 1) out.push(`${id} is ${gem.width.toFixed(0)}x${gem.height.toFixed(0)}`);
          if (gem.bottom > name.top + 0.5) out.push(`the gem of ${id} lies on its name`);
          if (name.width > own.width + 0.5 || own.bottom > tray.bottom + 0.5) out.push(`${id} is wider than its place or cut by the tray`);
          for (const part of document.querySelectorAll<HTMLElement>('.sg-card, .sg-card .sg-title, .sg-card .sg-verb, .sg-card .sg-numbers, .sg-card .kb, .sg-locked')) {
            const b = part.getBoundingClientRect();
            if (!b.width) continue;
            const card = document.querySelector('.sg-card')!.getBoundingClientRect();
            if (b.bottom > Math.min(room.bottom, card.bottom) + 0.5 || b.right > card.right + 0.5 || part.scrollWidth > part.clientWidth + 1) out.push(`${part.className} is cut with ${id} picked`);
          }
        }
        return out;
      });
      cut.push(...wrong.map((w) => `${width}x${height}: ${w}`));
    }
    expect(cut).toEqual([]);
  });
}
