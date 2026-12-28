import { afterEach, describe, expect, it } from 'vitest';
import {
  ANTICIPATION, headPoint, poseLength, RECOIL_TIME, recoilPose, STREAK_FOOT, swingKeys, swingPose, twirl, type Grip,
} from '../src/render/hammerSwing';
import {
  computeStage, isShortWide, KEY_TAIL, PEAK, PERCH, PLATE_FOOT, PLATE_RIM, PLATE_TOP, stageRects, type Box as Rect, type Stage,
} from '../src/shared/layout';
import { SKINS } from '../src/vault/catalog';
import { setWornSkin } from '../src/vault/skinArt';

interface Box { x0: number; y0: number; x1: number; y1: number }

/** Shell size and the header and dock heights the HUD reports there, measured in the browser. */
const SCREENS: Record<string, [w: number, h: number, top: number, bottom: number]> = {
  '320x568': [320, 568, 131, 229],
  '375x667': [375, 667, 137, 275],
  '390x745': [390, 745, 140, 304],
  '390x844': [390, 844, 140, 336],
  '430x932': [430, 932, 140, 336],
  '844x390': [800, 390, 54, 109],
  '1280x800': [423, 752, 140, 304],
};

const stageOf = (name: string): Stage => {
  const [width, height, safeTop, safeBottom] = SCREENS[name]!;
  const none = { x: 0, y: 0 };
  return computeStage({ width, height, dpr: 1, safeTop, safeBottom, coinTarget: none, gemTarget: none });
};

/** On a short wide screen the plate and the news stand beside the rock. */
const wideOf = (s: Stage): boolean => isShortWide(s.w, s.y + s.h);

/** What the HUD lays over the stage. */
const plateOf = (s: Stage): Box => {
  const wide = wideOf(s);
  const y0 = s.y + PLATE_TOP - PLATE_RIM;
  return wide ? { x0: 72, y0, x1: 260, y1: s.y + PLATE_FOOT } : { x0: s.w / 2 - 94, y0, x1: s.w / 2 + 94, y1: s.y + PLATE_FOOT };
};
const of = (r: Rect): Box => ({ x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h });
const chest = (s: Stage): Box => of(s.side.chest);
/** The vault's dish with the key count below it. */
const vault = (s: Stage): Box => of({ ...s.side.vault, h: s.side.vault.h + KEY_TAIL });
const badge = (s: Stage): Box => of(s.side.streak);

const hits = (a: Box, b: Box): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const inside = (x: number, y: number, b: Box): boolean => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
/** The rock without its crown: the art is 1.0 wide and 0.84 high at most, in radii. */
const rockOf = (s: Stage): Box => {
  const { x, y, r } = s.geode;
  return { x0: x - r, y0: y - r * 0.84, x1: x + r, y1: y + r * 0.84 };
};

/** How much of the hammer's head is on the stage and not under a corner button or the badge, 0 to 1. */
function seen(s: Stage, g: Grip, length: number): number {
  const c = headPoint(g, length);
  const [cos, sin] = [Math.cos(g.angle), Math.sin(g.angle)];
  let on = 0;
  let all = 0;
  for (let i = -8; i <= 8; i++) {
    for (let j = -5; j <= 5; j++) {
      const u = (i / 8) * 0.5 * length;
      const v = (j / 5) * 0.28 * length;
      const x = c.x + u * cos - v * sin;
      const y = c.y + u * sin + v * cos;
      all++;
      if (x >= 0 && x <= s.w && y >= s.y && ![chest(s), vault(s), badge(s)].some((b) => inside(x, y, b))) on++;
    }
  }
  return on / all;
}

const names = Object.keys(SCREENS);

describe('the stage at every size', () => {
  it.each(names)('%s: a plain rock clears the ribbon, and the tallest crown the header', (name) => {
    const s = stageOf(name);
    const { x, y, r } = s.geode;
    // (the ribbon is away for every rock with a crown)
    expect(hits({ x0: x - r, y0: y - r * 0.9, x1: x + r, y1: y }, plateOf(s))).toBe(false);
    expect(y - PEAK * r).toBeGreaterThanOrEqual(s.y + 4 - 0.01);
  });

  it.each(names)('%s: nothing at rest lies on the rock or on anything else', (name) => {
    const s = stageOf(name);
    const rects = Object.entries(stageRects(s)).filter(([n]) => n !== 'rock');
    for (const [n, box] of rects) {
      const b = of(box);
      expect(b.x0 >= 0 && b.x1 <= s.w && b.y0 >= s.y && b.y1 <= s.y + s.h, `${n} is on the stage`).toBe(true);
      for (const [other, box2] of rects) if (other > n) expect(hits(b, of(box2)), `${n} on ${other}`).toBe(false);
      // the rock is round: measured at the corner nearest to it
      const { x, y, r } = s.geode;
      const nx = Math.max(b.x0, Math.min(x, b.x1));
      const ny = Math.max(b.y0, Math.min(y, b.y1));
      expect(((nx - x) / r) ** 2 + ((ny - y) / (r * 0.92)) ** 2, `${n} on the rock`).toBeGreaterThan(n === 'hammer' ? 0.86 : 0.98);
    }
  });

  it('gives the rock its place on the phone the game is made for', () => {
    const { geode, y } = stageOf('390x745');
    expect(geode.r).toBeCloseTo(96, 0);
    // (266 on the drawing, whose stage began at 118)
    expect(Math.abs(geode.y - y - 148)).toBeLessThan(4);
  });

  it.each(names)('%s: the meter, the rock and the buddies keep apart', (name) => {
    const s = stageOf(name);
    const rock = rockOf(s);
    const bar: Box = { x0: s.bar.x, y0: s.bar.y, x1: s.bar.x + s.bar.w, y1: s.bar.y + s.bar.h };
    expect(hits(rock, bar)).toBe(false);
    expect(bar.y1).toBeLessThanOrEqual(s.y + s.h);
    s.buddies.forEach((b) => expect(b.y).toBeLessThan(bar.y0));
    const { x, y, r } = s.geode;
    // the main buddy stands beside the stone, which is round
    const near = s.chisel.x + s.chisel.size / 2;
    const mid = s.chisel.y - s.chisel.size / 2;
    if (s.chisel.x > s.chisel.size * 0.5) expect(((near - x) / r) ** 2 + ((mid - y) / (r * 0.84)) ** 2).toBeGreaterThan(0.98);
  });

  it.each(names)('%s: the blow lands in plain sight', (name) => {
    const s = stageOf(name);
    const { x, y } = s.hammer.impact;
    expect(inside(x, y, { x0: 0, y0: s.y, x1: s.w, y1: s.y + s.h })).toBe(true);
    const { news } = s;
    const words: Box = { x0: news.x, y0: news.y, x1: news.x + news.w, y1: news.y + news.h };
    for (const box of [plateOf(s), chest(s), vault(s), words]) expect(inside(x, y, box)).toBe(false);
  });
});

describe('the hammer stays in the picture', () => {
  afterEach(() => setWornSkin(null));

  it.each(names)('%s: plain or in any skin, the head is seen all through the swing', (name) => {
    const s = stageOf(name);
    for (const skin of [null, ...SKINS.map((k) => k.id)]) {
      setWornSkin(skin);
      const keys = swingKeys(s, 0.39, s.w);
      const label = `${name} ${skin ?? 'plain'}`;
      expect(seen(s, keys.rest, keys.restLength), `${label} at rest`).toBeGreaterThan(0.97);
      expect(seen(s, keys.hit, keys.length), `${label} at contact`).toBeGreaterThan(0.8);
      for (let t = 0.1; t <= 1; t += 0.05) {
        const g = swingPose(keys, keys.rest, t);
        expect(seen(s, g, poseLength(keys, g)), `${label} at ${t.toFixed(2)}`).toBeGreaterThan(0.75);
      }
      for (let age = 0.09; age <= RECOIL_TIME + 0.001; age += 0.02) {
        const g = recoilPose(keys, age);
        expect(seen(s, g, poseLength(keys, g)), `${label} ${age.toFixed(2)} s after`).toBeGreaterThan(0.75);
      }
    }
  });

  it.each(names)('%s: a twirl starts and ends as the hammer waits, without a jump, and stays on the stage', (name) => {
    const s = stageOf(name);
    for (const skin of [null, ...SKINS.map((k) => k.id)]) {
      setWornSkin(skin);
      const keys = swingKeys(s, 0.39, s.w);
      const base = { ...keys.rest, squash: 1, stretch: 1, flash: 0 };
      for (const turns of [1, 2]) {
        const label = `${name} ${skin ?? 'plain'} x${turns}`;
        for (const p of [0, 1]) {
          const g = twirl(keys, base, p, turns);
          expect(g.length, label).toBeCloseTo(keys.restLength, 4);
          expect(g.x, label).toBeCloseTo(keys.rest.x, 4);
          expect(g.y, label).toBeCloseTo(keys.rest.y, 4);
          expect(Math.sin(g.angle), label).toBeCloseTo(Math.sin(keys.rest.angle), 4);
        }
        let last = keys.restLength;
        for (let i = 1; i <= 70; i++) {
          const g = twirl(keys, base, i / 70, turns);
          const at = `${label} at ${(i / 70).toFixed(2)}`;
          expect(Math.abs(g.length! - last), at).toBeLessThan(keys.length * 0.05);
          last = g.length!;
          const c = headPoint(g, g.length!);
          const deep = 0.28 * g.length!;
          expect(c.x + deep, at).toBeLessThan(s.w);
          expect(c.y - deep, at).toBeGreaterThan(s.y);
          expect(seen(s, g, g.length!), at).toBeGreaterThan(0.75);
        }
        // a strike in the middle of it goes on from there
        const cut = twirl(keys, base, 0.4, turns);
        const blow = swingPose(keys, cut, 0);
        expect(poseLength(keys, blow), label).toBeCloseTo(cut.length!, 4);
        expect(blow.x, label).toBeCloseTo(cut.x, 4);
        expect(Math.cos(blow.angle), label).toBeCloseTo(Math.cos(cut.angle), 4);
      }
    }
  });

  it.each(names)('%s: waiting, the head is right of the rock and the pommel above the meter', (name) => {
    const s = stageOf(name);
    const keys = swingKeys(s, 0.39, s.w);
    const c = headPoint(keys.rest, keys.length);
    expect(c.x - keys.restLength * 0.39).toBeGreaterThan(s.geode.x + s.geode.r * 0.94);
    expect(keys.rest.y + keys.restLength * 0.2).toBeLessThan(s.bar.y);
  });

  it('knows where the column over the hammer ends', () => {
    const s = stageOf('390x745');
    expect(Math.abs(s.y + STREAK_FOOT - vault(s).y1)).toBeLessThan(6);
  });

  it('strikes at the impact point, and a skin put on later is noticed at the next frame', () => {
    const s = stageOf('390x745');
    const keys = swingKeys(s, 0.39, s.w);
    const face = (): { x: number; y: number } => {
      const c = headPoint(keys.hit, keys.length);
      return { x: c.x - Math.cos(keys.hit.angle) * 0.39 * keys.length, y: c.y - Math.sin(keys.hit.angle) * 0.39 * keys.length };
    };
    expect(face().x).toBeCloseTo(s.hammer.impact.x, 5);
    expect(face().y).toBeCloseTo(s.hammer.impact.y, 5);
    const plain = keys.length;
    setWornSkin('aurora');
    poseLength(keys, keys.rest);
    expect(keys.length).toBeLessThan(plain);
    expect(face().x).toBeCloseTo(s.hammer.impact.x, 5);
    expect(face().y).toBeCloseTo(s.hammer.impact.y, 5);
    expect(ANTICIPATION).toBe(0.5);
  });
});

describe('the two who came along', () => {
  const body = (h: { x: number; y: number; size: number }): Rect => ({ x: h.x - h.size * 0.45, y: h.y - h.size, w: h.size * 0.9, h: h.size + PERCH });
  const overlap = (a: Rect, b: Rect): number =>
    Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

  it.each(Object.keys(SCREENS))('are clear of everything at %s, or not there', (name) => {
    const s = stageOf(name);
    const { rock, ...rest } = stageRects(s);
    // on a wide stage its strip runs to the far wall, but the hammer itself ends at 2.3 radii
    if (wideOf(s)) rest.hammer = { ...rest.hammer!, w: s.geode.r * (2.3 - 0.94) };
    if (name === '320x568') expect(s.helpers).toHaveLength(0);
    if (name.startsWith('390')) expect(s.helpers).toHaveLength(2);
    // the widest rock leans out to 1.12 radii on the left
    const wide = { ...rock!, x: s.geode.x - s.geode.r * 1.12, w: s.geode.r * 2.12 };
    for (const h of s.helpers) {
      const b = body(h);
      expect(overlap(b, wide) / (b.w * b.h), 'behind the rock').toBeLessThan(0.4);
      for (const [what, box] of Object.entries(rest)) expect(overlap(b, box) / (b.w * b.h), what).toBeLessThan(what === 'nest' || what === 'vault' ? 0.12 : 0.01);
    }
  });
});

describe('the shelf with what was won here', () => {
  it.each(Object.keys(SCREENS))('hangs in plain sight at %s, on nobody and on nothing', (name) => {
    const s = stageOf(name);
    if (wideOf(s)) return expect(s.trophy).toBeNull();
    const { x, y, k } = s.trophy!;
    expect(k).toBeGreaterThanOrEqual(0.62);
    // the board is 46 wide, the prize on it 42 high (fxTrophy.ts)
    const shelf: Box = { x0: x - 23 * k, y0: y - 42 * k, x1: x + 23 * k, y1: y + 7 * k };
    const others: Box[] = [plateOf(s), of(s.side.chest), of(s.side.dig), ...(s.side.tight ? [] : [of(s.side.nest)])];
    for (const b of [...s.buddies, ...s.helpers]) others.push({ x0: b.x - b.size / 2, y0: b.y - b.size, x1: b.x + b.size / 2, y1: b.y });
    for (const o of others) expect(Math.min(shelf.x1, o.x1) - Math.max(shelf.x0, o.x0) > 0.5 && Math.min(shelf.y1, o.y1) - Math.max(shelf.y0, o.y0) > 0.5, JSON.stringify([shelf, o])).toBe(false);
  });
});
