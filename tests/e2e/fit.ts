/**
 * What overlap.spec.ts, cuts.spec.ts and scroll.spec.ts share: players with something on every shelf, the way to
 * every screen, and the eyes: functions that run in the page and say what is cut and what lies on what.
 */
import type { Page } from '@playwright/test';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUDDIES } from '../../src/buddy/roster';
import { ALL_HAMMERS, CRYSTALS } from '../../src/data/catalog';
import { SKILL_MAX, TUTORIAL_DONE } from '../../src/game/balance';
import { SAVE_KEY, defaultSave } from '../../src/save/storage';
import type { SaveState } from '../../src/shared/types';
import { clock } from './clock';
import { LOOKS_WON } from './looks';

export const ALL_SIZES = [[390, 745], [320, 568], [844, 390], [390, 660], [375, 667], [390, 844], [430, 932], [1280, 800]] as const;
/** The two phones that show a fault first; every size with LAYOUT_FULL. */
export const SOME_SIZES = ALL_SIZES.slice(0, 2);
export const FULL = !!process.env.LAYOUT_FULL;

/** Every skin in the game, by the names of their files (the catalogue itself is put together by Vite). */
export const SKIN_IDS = readdirSync(fileURLToPath(new URL('../../src/vault/skins/', import.meta.url)))
  .flatMap((f) => (/^[a-z]\w*\.meta\.ts$/.test(f) ? [f.split('.')[0]!] : []));

const today = (back = 0): string => {
  const d = new Date(Date.now() - back * 864e5);
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
const upTo = (n: number): number[] => Array.from({ length: Math.max(0, n) }, (_, i) => i + 1);
const LESSONS = [
  'vault-intro', 'recut', 'fever', 'mega', 'golden', 'buddy', 'chest', 'goal', 'road', 'map', 'hammers', 'hire', 'fortune', 'shelf', 'skills', 'mastery',
  'stars', 'epic', 'luck', 'chisel', 'seen-studded', 'seen-volatile', 'seen-armored', 'seen-twin', 'trait-studded', 'trait-volatile', 'trait-armored',
  'trait-twin', 'dig', 'dig-tap', 'dig-air', 'dig-choose', ...['common', 'rare', 'epic', 'legendary', 'celestial', 'primordial'].map((r) => `v8-scene-${r}`),
];

type Save = Partial<SaveState>;
export type Player = 'early' | 'mid' | 'late';

/** Three players: the first evening, the second week, and one who owns nearly everything with the longest numbers. */
export function player(who: Player): SaveState {
  const base = defaultSave();
  const common: Save = { tutorial: TUTORIAL_DONE, dailyLast: today(), dailyCount: 3, tips: LESSONS };
  const crystals = (places: number, n: number): Record<string, number> => Object.fromEntries(CRYSTALS.filter((c) => c.tier <= places).map((c, i) => [c.id, n + i * 7]));
  if (who === 'early') {
    return {
      ...base, ...common, coins: 38_400, gems: 145, lifetimeCoins: 160_000, hammerLevel: 11, luckLevel: 5, chiselLevel: 3, unlockedTier: 1, selectedTier: 1,
      artisanLevel: 6, claimedLevels: [2, 3], totalCracks: 160, rockCount: 160, tierCracks: [160, 0, 0, 0, 0, 0, 0, 0, 0], chestsReady: 1,
      discovered: { 'pebble-agate': 19, 'chalk-quartz': 14, 'milky-opal': 6 },
      vault: { ...base.vault, keys: 3, keysEarned: 6, opens: 3, gifted: true, seed: 4242, owned: { cobbler: 1, acorncap: 2 }, worn: 'cobbler' },
      dig: { ...base.dig, opened: true, lanterns: 1 },
    };
  }
  if (who === 'mid') {
    return {
      ...base, ...common, coins: 9.4e6, gems: 1_900, lifetimeCoins: 9e7, hammerLevel: 34, luckLevel: 18, chiselLevel: 11, unlockedTier: 5, selectedTier: 5,
      artisanLevel: 24, artisanXp: 200, claimedLevels: upTo(20).slice(1), totalCracks: 1_700, rockCount: 1_700, tierCracks: [400, 450, 500, 350, 120, 0, 0, 0, 0],
      ownedHammers: ['magnet', 'guard'], equippedHammer: 'magnet', chestsReady: 2, discovered: crystals(3, 30), skills: { steady: 3, heavy: 2, combo: 1 },
      vault: {
        ...base.vault, keys: 14, keysEarned: 40, opens: 26, gifted: true, seed: 4242, dust: 640, dustEarned: 900,
        owned: Object.fromEntries([...SKIN_IDS.filter((_, i) => i % 3 === 0), 'phoenix'].map((id, i) => [id, 1 + (i % 4)])), worn: 'phoenix',
      },
      dig: { ...base.dig, opened: true, lanterns: 3, ore: 140, bestFloor: 12, runs: 9, fiveWins: 3, milestones: [5, 10] },
      titan: { ...base.titan, medals: [2, 1, 1, 0, 0, 0, 0, 0, 0], stars: [15, 7, 3, 0, 0, 0, 0, 0, 0], woken: base.titan.woken },
    };
  }
  return {
    ...base, ...common, wardrobe: LOOKS_WON, coins: 9.87e14, gems: 98_765, lifetimeCoins: 4e16, hammerLevel: 128, luckLevel: 62, chiselLevel: 28, unlockedTier: 9, selectedTier: 8,
    artisanLevel: 58, artisanXp: 900, claimedLevels: upTo(52).slice(1), totalCracks: 19_500, rockCount: 19_500,
    tierCracks: [2900, 2900, 2100, 2200, 2300, 2300, 2400, 2100, 300], ownedHammers: ALL_HAMMERS.map((h) => h.id), equippedHammer: 'cosmic', chestsReady: 3,
    discovered: crystals(9, 4_321), radiant: Object.fromEntries(CRYSTALS.filter((_, i) => i % 5 === 0).map((c) => [c.id, 1])), skills: { ...SKILL_MAX, trainer: 1 },
    hammerCracks: Object.fromEntries([...ALL_HAMMERS.map((h) => h.id), 'standard'].map((id, i) => [id, 900 + i * 321])), masteryStars: 23, totalShards: 14,
    vault: {
      ...base.vault, keys: 137, keysEarned: 900, opens: 763, gifted: true, seed: 4242, dust: 12_840, dustEarned: 20_000,
      owned: Object.fromEntries(SKIN_IDS.map((id, i) => [id, 1 + (i % 12)])), worn: 'worldheart',
    },
    dig: { ...base.dig, opened: true, lanterns: 3, ore: 12_480, bestFloor: 38, runs: 90, fiveWins: 30, milestones: [5, 10, 15, 20, 25, 30, 35], gear: { picks: 3, lamp: 2, satchel: 3, rope: 1, assay: 2 } },
    titan: { ...base.titan, medals: [3, 3, 3, 3, 3, 2, 2, 1, 0], stars: [511, 511, 255, 127, 63, 31, 15, 7, 0] },
    buddies: {
      ...base.buddies, firstDone: true, seed: 77, laid: 40, lead: 'atlas', helpers: ['prismfox', 'golem'],
      owned: Object.fromEntries(BUDDIES.map((b, i) => [b.id, { rocks: 400 + i * 777, seen: i % 4 !== 0 }])),
    },
  };
}

export interface BootOptions { width: number; height: number; save?: SaveState; calm?: boolean; intro?: boolean; clock?: boolean }

export async function boot(page: Page, o: BootOptions): Promise<void> {
  await page.setViewportSize({ width: o.width, height: o.height });
  await page.emulateMedia({ reducedMotion: o.calm ? 'reduce' : 'no-preference' });
  if (o.clock !== false) await clock(page);
  await page.addInitScript(eyes);
  await page.addInitScript(([key, value, intro]) => {
    if (!intro) window.__SKIP_INTRO__ = true;
    if (sessionStorage.getItem('put')) return;
    sessionStorage.setItem('put', '1');
    if (value) localStorage.setItem(key as string, value as string);
  }, [SAVE_KEY, o.save ? JSON.stringify(o.save) : '', !!o.intro] as const);
  await page.goto('/');
  await page.waitForFunction(() => 'forceReveal' in (window.__GEODE_DEBUG__ ?? {}));
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForTimeout(o.intro ? 100 : 700);
}

/** Straight to the handler: whether a finger can reach it is asked elsewhere (layout-gate.spec.ts). */
export const tap = (page: Page, id: string): Promise<boolean> => page.evaluate((k) => {
  const e = [...document.querySelectorAll<HTMLElement>(`[data-testid="${k}"]`)].find((n) => n.getBoundingClientRect().width > 0);
  e?.click();
  return !!e;
}, id);

/** One screen: what to tap to be there and to be gone again. `?` in front: a step that only some players have. */
export interface Screen {
  name: string;
  open: Array<string | (() => void)>;
  close: Array<string | (() => void)>;
  /** Kept out of the quick run. */
  more?: boolean;
}

const drawer = (name: string, ...open: Screen['open']): Screen => ({ name, open, close: ['drawer-close'] });
export const SCREENS: Screen[] = [
  { name: 'bench', open: [() => undefined], close: [] },
  drawer('places', 'nav-map'),
  { name: 'place-more', open: ['nav-map', 'place-more'], close: ['place-panel-close', 'drawer-close'] },
  { name: 'place-chapter', open: ['nav-map', 'place-chapter'], close: ['place-panel-close', 'drawer-close'] },
  drawer('levels', 'artisan'),
  drawer('hammers', 'shop-btn'),
  { name: 'hammer-notes', open: ['shop-btn', 'hammer-notches'], close: ['hammer-notes-close', 'drawer-close'] },
  drawer('skills', 'nav-skills'),
  { name: 'skills-reset', open: ['nav-skills', 'skills-more', 'skills-reset'], close: ['skills-keep', 'drawer-close'] },
  drawer('crystals', 'shelf-btn'),
  { name: 'crystal-card', open: ['shelf-btn', () => document.querySelector<HTMLElement>('.cb-bay button:not([disabled])')?.click()], close: ['crystal-close', 'drawer-close'] },
  drawer('goals', 'nav-goals', 'goals-tab-now'),
  { name: 'pass', open: ['nav-goals', 'goals-tab-pass'], close: ['goals-tab-now', 'drawer-close'] },
  { name: 'pass-help', open: ['nav-goals', 'goals-tab-pass', 'pass-help'], close: ['pass-note-ok', 'goals-tab-now', 'drawer-close'] },
  drawer('power', 'upgrade-info-hammer'),
  drawer('fortune', 'upgrade-info-luck'),
  drawer('buddy', 'upgrade-info-chisel'),
  { name: 'buddies', open: ['upgrade-info-chisel', '?all-buddies'], close: ['drawer-close'] },
  { name: 'buddy-odds', open: ['upgrade-info-chisel', '?all-buddies', 'buddy-odds-btn'], close: ['buddy-odds-btn', 'drawer-close'] },
  drawer('settings', 'settings-btn'),
  { name: 'settings-help', open: ['settings-btn', 'settings-how'], close: ['settings-back', 'drawer-close'] },
  { name: 'settings-record', open: ['settings-btn', 'settings-record'], close: ['settings-back', 'drawer-close'] },
  { name: 'settings-save', open: ['settings-btn', 'settings-save'], close: ['settings-back', 'drawer-close'] },
  { name: 'vault', open: ['vault-btn'], close: ['vault-close'] },
  { name: 'vault-odds', open: ['vault-btn', 'vault-odds-btn'], close: [() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })), 'vault-close'] },
  { name: 'vault-keys', open: ['vault-btn', 'vault-keys-btn'], close: [() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })), 'vault-close'] },
  { name: 'skins', open: ['vault-btn', 'vault-skins-btn'], close: ['armory-tab-hammers', 'drawer-close'] },
  { name: 'titans', open: ['nav-goals', 'goals-tab-now', 'goals-titans'], close: ['drawer-close'] },
  { name: 'titan-card', open: [() => window.__GEODE_DEBUG__!.openTitan(3)], close: ['drawer-close', 'drawer-close'] },
  { name: 'dig-gear', open: [() => window.__GEODE_DEBUG__!.openDig(70), 'dig-btn'], close: ['dig-close'] },
  { name: 'dig-relics', open: [() => window.__GEODE_DEBUG__!.openDig(70), 'dig-btn', 'dig-tab-relics'], close: ['dig-tab-gear', 'dig-close'] },
];

/** Walks to a screen; `pause` is what passes after each step. Returns the steps that led nowhere. */
export async function walk(page: Page, steps: Screen['open'], pause: () => Promise<unknown>): Promise<string[]> {
  const missed: string[] = [];
  for (const s of steps) {
    if (typeof s === 'string') {
      if (!await tap(page, s.replace('?', '')) && !s.startsWith('?')) missed.push(s);
    } else await page.evaluate(s);
    await pause();
  }
  return missed;
}

/** Every reward: raise() puts it up with the longest words it can carry. */
export const REWARDS = [
  'tier', 'hammer', 'evolve', 'era', 'shelf-complete', 'shelf-claim', 'prestige', 'level10', 'level20', 'level30',
  'hammer-mastery', 'crystal-star', 'mastery-star', 'hatch', 'forge', 'chapter', 'level15', 'level60', 'chapter3', 'place-star', 'granted', 'many', 'daily',
] as const;

/** The hooks of the reward frame (celebrate.ts, hud.ts). */
interface RewardHooks {
  forceReveal(kind: string, o: { longest?: boolean; level?: number }): void;
  forceGranted(title: string, rewards: unknown[]): void;
  forceDaily(): void;
}

/** Runs in the page: puts one reward up, over whatever was there. */
export function raise(kind: string): void {
  const g = window.__GEODE_DEBUG__ as unknown as RewardHooks;
  document.querySelector<HTMLElement>('[data-testid="daily-close"]')?.click();
  const level = /^level(\d+)$/.exec(kind);
  const hammers = ['magnet', 'guard', 'prism'].map((hammer) => ({ kind: 'hammer', amount: 1, hammer }));
  if (kind === 'daily') g.forceDaily();
  else if (kind === 'granted') g.forceGranted('Level 30 reward', [hammers[2], { kind: 'chest', amount: 2 }, { kind: 'coins', amount: 123_456_789 }]);
  else if (kind === 'many') {
    const all = ['coins', 'gems', 'power', 'fortune', 'buddy', 'boost', 'chest', 'fever', 'keys'].map((k) => ({ kind: k, amount: 12 }));
    g.forceGranted('28 level rewards', [...all, ...hammers]);
  } else if (kind === 'chapter3') g.forceReveal('chapter', { longest: true, level: 3 });
  else g.forceReveal(level ? 'level' : kind, { longest: true, level: level ? Number(level[1]) : undefined });
}

// ====================================================================== the eyes
export interface Eyes {
  /** What sticks out of the box that cuts it, now. */
  cuts(): string[];
  /** Pictures drawn on a canvas that end in a straight line at its edge, now. (Slow: not on every frame.) */
  edges(): string[];
  /** Words on words and cards on cards at the bench, now. */
  meets(rock?: { x: number; y: number; w: number; h: number }): string[];
  /** Lists that can be scrolled now, longest first. */
  lists(): HTMLElement[];
  name(e: Element): string;
}
declare global {
  interface Window { __eyes: Eyes }
}

export function eyes(): void {
  type R = { l: number; t: number; r: number; b: number };
  const name = (e: Element): string => {
    const id = (e as HTMLElement).dataset?.testid;
    const cls = (e.getAttribute('class') ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.');
    const own = `${e.tagName.toLowerCase()}${id ? `#${id}` : ''}${cls ? `.${cls}` : ''}`;
    // a bare tag, or an icon, says nothing: name what it stands in as well
    return (id || cls) && !/^(svg|img)$/i.test(e.tagName) || !e.parentElement || e.id === 'shell' ? own : `${name(e.parentElement)} > ${own}`;
  };
  const rect = (e: Element): R => {
    const q = e.getBoundingClientRect();
    return { l: q.left, t: q.top, r: q.right, b: q.bottom };
  };
  const words = (n: Node): R | null => {
    const range = document.createRange();
    range.selectNodeContents(n);
    const all = [...range.getClientRects()].filter((q) => q.width > 1 && q.height > 1);
    return all.length ? {
      l: Math.min(...all.map((q) => q.left)), t: Math.min(...all.map((q) => q.top)), r: Math.max(...all.map((q) => q.right)), b: Math.max(...all.map((q) => q.bottom)),
    } : null;
  };

  /**
   * Light, sky, dust and confetti: soft or endless things that are meant to run past an edge. Everything else is
   * an object, and an object is whole or not there.
   */
  const AIR = new RegExp([
    'scrim', 'veil', 'fog', 'mist', 'cloud', 'sky', 'glow', 'light', 'halo', 'rays?\\b', 'shine', 'sheen', 'glint', 'beam', 'dust', 'spark', 'flash', 'fx-wave', 'ember',
    'wash', 'shade', 'wall', 'bank', 'ground', 'far\\b', 'hill', 'world', 'wood', 'backdrop', '\\bbg', 'sun\\b', 'flare', 'burst', 'boom', 'smoke', 'streaks?-', 'aura', 'motes', 'ht-bit', 'ht-pool', 'puff', 'cone', 'rs-table', 'dg-night', 'mouthart', 'tv-isle', 'star-fly', 'vb-warm',
    // the rooms of version 9, each by its exact name: curtains and back wall of the hammer stage, the stone the buddy's stage ends on, wall and floor of the Vault
    '(^| )hs-room( |$)', '(^| )bd-pedestal( |$)', '(^| )vd-back( |$)', '(^| )vo-floor( |$)',
  ].join('|'));

  /** Where each thing was at the last look: what travels may come in over the edge of the screen and leave over it. */
  const was = new WeakMap<Element, [number, number]>();
  const cuts = (): string[] => {
    const shell = document.getElementById('shell')!;
    const out = new Set<string>();
    const whole = rect(shell);
    const go = (e: Element, clipIn: R, by: string, seenIn: number, moving: boolean, air: boolean): void => {
      if (/^(style|script|defs|symbol|title)$/i.test(e.tagName)) return;
      const s = getComputedStyle(e);
      if (s.display === 'none') return;
      // under a page that covers it (hud.ts), or put away
      if ((e as HTMLElement).inert) return;
      const seen = seenIn * Number(s.opacity);
      if (seen < 0.05) return;
      const cls = e.getAttribute('class') ?? '';
      // the round door of the Vault is an object while it is shut; swung open past sixty degrees it stands beside the way in and may leave the picture
      const ajar = cls === 'vo-swing' && new DOMMatrix(s.transform).m11 < 0.5;
      const soft = air || ajar || AIR.test(cls) || s.mixBlendMode !== 'normal' || (s.maskImage && s.maskImage !== 'none') || false;
      const moves = moving || s.transform !== 'none' || s.translate !== 'none' || s.scale !== 'none' || s.rotate !== 'none';
      const box = rect(e);
      const visible = s.visibility !== 'hidden';
      const old = was.get(e);
      const mid: [number, number] = [(box.l + box.r) / 2, (box.t + box.b) / 2];
      was.set(e, mid);
      const goes = !!old && Math.hypot(mid[0] - old[0], mid[1] - old[1]) > 0.8;
      const say = (what: string, r: R): void => {
        // wholly outside: it has not come in yet, or it has left
        if (r.r <= clipIn.l + 1 || r.l >= clipIn.r - 1 || r.b <= clipIn.t + 1 || r.t >= clipIn.b - 1) return;
        const screen = clipIn.r - clipIn.l >= whole.r - whole.l - 2 && clipIn.b - clipIn.t >= (whole.b - whole.t) * 0.9;
        if (screen && (goes || !old)) return;
        const over = { left: clipIn.l - r.l, right: r.r - clipIn.r, top: clipIn.t - r.t, bottom: r.b - clipIn.b };
        // flush with an edge, or sliding into that place, it is a panel that grows out of it
        const flush = { left: box.l - clipIn.l, right: clipIn.r - box.r, top: box.t - clipIn.t, bottom: clipIn.b - box.b };
        for (const [side, by2] of Object.entries(over)) if (by2 > 1.5 && Math.abs(flush[side as keyof typeof flush]) > (s.transform === 'none' ? 1 : 12)) out.add(`${what} is cut ${Math.round(by2)} px at the ${side} by ${by}`);
      };
      if (visible && !soft && box.r - box.l > 1 && box.b - box.t > 1) {
        const picture = /^(img|canvas|svg)$/i.test(e.tagName);
        const plain = s.backgroundImage === 'none' && /, 0\)$|transparent/.test(s.backgroundColor);
        // the hard rims round a card are painted outside its box
        const rims = [...s.boxShadow.matchAll(/(-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px( inset)?/g)].filter((m) => !m[5] && Number(m[3]) === 0);
        let rim = Math.max(0, ...rims.map((m) => Number(m[4])));
        const full = box.r - box.l >= whole.r - whole.l - 2;
        // the filling of a gauge slides out of its own narrow track
        const gauge = e.tagName === 'I' && !e.textContent && e.parentElement!.clientHeight <= 24 && getComputedStyle(e.parentElement!).overflowX !== 'visible';
        if (gauge) return;
        if ((picture || rim > 0 || (!plain && (moves || e.tagName === 'BUTTON'))) && !full && e !== shell && !/stage-canvas|-fx\b|\bfx\b|canvas/.test(cls)) {
          // an icon has air at its rim, and a turned one has a larger box than its drawing
          if (/\bico\b/.test(cls)) rim = -0.1 * Math.min(box.r - box.l, box.b - box.t);
          // cropped by its own clip-path, and turned: what is seen is well inside its box
          if (s.clipPath.startsWith('inset')) rim = -0.22 * Math.min(box.r - box.l, box.b - box.t);
          say(name(e), { l: box.l - rim, t: box.t - rim, r: box.r + rim, b: box.b + rim });
        }
        for (const n of e.childNodes) {
          if (n.nodeType !== Node.TEXT_NODE || !n.nodeValue!.trim()) continue;
          if ((e as HTMLElement).offsetWidth <= 1) continue;
          const r = words(n);
          // the box of a line is taller than its letters
          if (r) say(`"${n.nodeValue!.trim().slice(0, 28)}" ${name(e)}`, { l: r.l, r: r.r, t: r.t + (r.b - r.t) * 0.16, b: r.b - (r.b - r.t) * 0.16 });
        }
      }
      if (/^svg$/i.test(e.tagName)) return;
      let clip = clipIn;
      let who = by;
      // a page, a bar or a whole tab on its way in or out: what is on it is judged by it, not by what it slides over
      if (moves && box.r - box.l >= whole.r - whole.l - 2) clip = { l: Math.min(clipIn.l, box.l), r: Math.max(clipIn.r, box.r), t: Math.min(clipIn.t, box.t), b: Math.max(clipIn.b, box.b) };
      const x = s.overflowX !== 'visible';
      const y = s.overflowY !== 'visible';
      if (x || y || /paint|strict|content/.test(s.contain)) {
        const paint = /paint|strict|content/.test(s.contain);
        const h = e as HTMLElement;
        const sx = /auto|scroll/.test(s.overflowX) && h.scrollWidth > h.clientWidth + 1;
        const sy = /auto|scroll/.test(s.overflowY) && h.scrollHeight > h.clientHeight + 1;
        clip = {
          l: sx ? -1e6 : x || paint ? Math.max(clip.l, box.l) : clip.l, r: sx ? 1e6 : x || paint ? Math.min(clip.r, box.r) : clip.r,
          t: sy ? -1e6 : y || paint ? Math.max(clip.t, box.t) : clip.t, b: sy ? 1e6 : y || paint ? Math.min(clip.b, box.b) : clip.b,
        };
        who = name(e);
      }
      for (const c of e.children) go(c, clip, who, seen, moves, soft);
    };
    go(shell, whole, 'the screen', 1, false, false);
    return [...out];
  };

  const edges = (): string[] => {
    const out: string[] = [];
    const shell = rect(document.getElementById('shell')!);
    for (const c of document.querySelectorAll<HTMLCanvasElement>('#hud canvas')) {
      // (a face in a round frame is meant to be cropped by it, so is the close look at one part of a hammer, and a room is wallpaper)
      if (c.closest('[inert], .leaving, .closing, .tt-portrait, .tt-room, .hs-room, .hs-step-art') || !c.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || c.width < 24 || c.height < 24) continue;
      // the scene of a hatching fades out behind the card: its light may end where its canvas does
      if (c.matches('.k-hatch.is-card .ht-canvas:not(.is-figure)')) continue;
      const box = rect(c);
      if (box.r <= shell.l || box.l >= shell.r || box.b <= shell.t || box.t >= shell.b) continue;
      const g = c.getContext('2d');
      if (!g) continue;
      const lines = [['left', 0, 0, 1, c.height], ['right', c.width - 1, 0, 1, c.height], ['top', 0, 0, c.width, 1], ['bottom', 0, c.height - 1, c.width, 1]] as const;
      for (const [side, x, y, w, h] of lines) {
        // an edge that lies on the edge of the screen is where every picture ends
        const at = { left: box.l - shell.l, right: shell.r - box.r, top: box.t - shell.t, bottom: shell.b - box.b }[side];
        if (at < 2) continue;
        const d = g.getImageData(x, y, w, h).data;
        let solid = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i]! > 110) solid++;
        const share = solid / (d.length / 4);
        // filled from end to end it is a picture in a frame; here and there it is a thing that was cut
        if (solid > 3 && share < 0.85) out.push(`the picture on ${name(c)} ends at its ${side} edge (${Math.round(share * 100)} %)`);
      }
    }
    return out;
  };

  /** What speaks or stands over the bench: none of these may touch another, nor the rock while the needle runs. */
  const CARDS = '.toast:not(.leaving), .recut, .streak.on:not(.is-lost), .banner:not(.is-away), .chest-btn, [data-testid="dig-btn"], .nest, [data-testid="vault-btn"], .mo:not(.leaving), .fx-label, .fx-stamp, .coach, .tip, .tt-wake, .up-stamp, .up-boom, .tut-nudge';
  const meets: Eyes['meets'] = (rock) => {
    const out: string[] = [];
    const root = document.getElementById('hud')!;
    const shown = (e: Element): boolean => {
      if (!e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
      let o = 1;
      for (let n: Element | null = e; n && n !== document.body; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
      return o > 0.25;
    };
    const sheet = [...document.querySelectorAll('.sheet, .rf, .vault-screen, .tt-screen, .dg-screen')].some((e) => !e.closest('.closing, .leaving') && shown(e));
    // a moment draws a curtain over the whole stage: what lies in the dark under it is no neighbour, what is said over it is
    const moment = [...root.querySelectorAll('.mo:not(.leaving)')].some(shown);
    const under = '.streak, .banner, .chest-btn, .dg-entry, .nest, .vault-btn';
    const cards = [...document.querySelectorAll(CARDS)].filter((e) => shown(e) && !(moment && e.matches(under))).map((e) => ({ n: name(e), r: rect(e.matches('.tut-nudge') ? e.querySelector('b')! : e), e: e as Element | null }));
    const at = document.getElementById('shell')!.getBoundingClientRect();
    // (their pictures have air and a glow above and below the letters)
    if (!sheet && !moment) for (const w of window.__GEODE_DEBUG__!.words) cards.push({ n: `words "${(w as { text?: string }).text ?? ''}"`, r: { l: at.left + w.x, t: at.top + w.y + w.h * 0.18, r: at.left + w.x + w.w, b: at.top + w.y + w.h * 0.82 }, e: null });
    const over = (a: R, b: R): [number, number] => [Math.min(a.r, b.r) - Math.max(a.l, b.l), Math.min(a.b, b.b) - Math.max(a.t, b.t)];
    // the needle runs: the rock and the green are what you look at
    if (rock && !sheet && !moment && window.__GEODE_DEBUG__!.phase === 'IDLE') {
      // (the outermost tip of the crown is air on both sides, and the sum of a crack has its row over the foot of the dish)
      const box = { l: at.left + rock.x, t: at.top + rock.y + rock.h * 0.12, r: at.left + rock.x + rock.w, b: at.top + rock.y + rock.h * 0.62 };
      for (const c of cards) {
        // the row of words is where the crown of a great rock ends (layout.ts, PEAK): its own name as it lands, and the third of a
        // second a grade stands after a blow on it, may touch the crown, not the face
        const own = /^words "(MEGA GEODE!|GOLDEN!|JACKPOT|PERFECT|MISS)"$/.test(c.n);
        const [w, h] = over(c.r, own ? { ...box, t: at.top + rock.y + rock.h * 0.27 } : box);
        if (w > 4 && h > 4) out.push(`${c.n} lies ${Math.round(w)}x${Math.round(h)} on the rock while the needle runs`);
      }
    }
    cards.forEach((a, i) => {
      if (sheet && a.e && /\btoast\b/.test(a.n)) out.push(`${a.n} over a sheet`);
      for (const b of cards.slice(i + 1)) {
        if (a.e && b.e && (a.e.contains(b.e) || b.e.contains(a.e))) continue;
        // the word of a hint is worn like a badge on the dish it points at
        if (/tut-nudge/.test(a.n + b.n) && /chest-btn|dig-btn|nest|vault-btn/.test(a.n + b.n)) continue;
        const [w, h] = over(a.r, b.r);
        if (w > 2 && h > 2) out.push(`${a.n} meets ${b.n} by ${Math.round(w)}x${Math.round(h)}`);
      }
    });
    return out;
  };

  const lists = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('#shell *')].filter((e) => {
    const s = getComputedStyle(e);
    return (/auto|scroll/.test(s.overflowY) && e.scrollHeight > e.clientHeight) || (/auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth);
  }).filter((e) => e.clientHeight > 30 && e.checkVisibility({ checkVisibilityCSS: true }));

  window.__eyes = { cuts, edges, meets, lists, name };
}
