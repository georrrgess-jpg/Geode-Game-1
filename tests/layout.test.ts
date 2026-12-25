import { afterEach, describe, expect, it } from 'vitest';
import {
  ANTICIPATION, headPoint, poseLength, RECOIL_TIME, recoilPose, STREAK_FOOT, swingKeys, swingPose, type Grip,
} from '../src/render/hammerSwing';
import {
  BANNER_TOP, computeStage, CROWN, isShortWide, PEAK, PLATE_FOOT, PLATE_RIM, PLATE_TOP, SIDE_WIDTH, type Stage,
} from '../src/shared/layout';
import { SKINS } from '../src/vault/catalog';
import { setWornSkin } from '../src/vault/skinArt';

interface Box { x0: number; y0: number; x1: number; y1: number }

/** Shell size and the header and dock heights the HUD reports there, measured in the browser. */
const SCREENS: Record<string, [w: number, h: number, top: number, bottom: number]> = {
  '320x568': [320, 568, 107, 250],
  '375x667': [375, 667, 110, 288],
  '390x745': [390, 745, 117, 327],
  '390x844': [390, 844, 119, 345],
  '430x932': [430, 932, 119, 345],
  '844x390': [800, 390, 54, 109],
  '1280x800': [423, 752, 117, 327],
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
  return wide ? { x0: 72, y0, x1: 252, y1: s.y + PLATE_FOOT } : { x0: 67, y0, x1: s.w - 67, y1: s.y + PLATE_FOOT };
};
const chest = (s: Stage): Box => ({ x0: 0, y0: s.y, x1: SIDE_WIDTH, y1: s.y + BANNER_TOP + 62 });
const vault = (s: Stage): Box => ({ x0: s.w - SIDE_WIDTH, y0: s.y, x1: s.w, y1: s.y + BANNER_TOP + 70 });
/** The streak badge below the vault button, 24 px high and 5 px of rim all round, the same at every size. */
const badge = (s: Stage): Box => ({ x0: s.w - 69, y0: s.y + 79, x1: s.w, y1: s.y + 113 });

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
  it.each(names)('%s: the crown clears the place plate, and the tallest one the header', (name) => {
    const s = stageOf(name);
    const { x, y, r } = s.geode;
    const crown: Box = { x0: x - r * 0.7, y0: y - CROWN * r, x1: x + r * 0.7, y1: y };
    expect(hits(crown, plateOf(s))).toBe(false);
    // (the plate is away by then) at least 4 px of air under the header
    expect(y - PEAK * r).toBeGreaterThanOrEqual(s.y + 4 - 0.01);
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

  it.each(names)('%s: waiting, the head is right of the rock and the pommel above the meter', (name) => {
    const s = stageOf(name);
    const keys = swingKeys(s, 0.39, s.w);
    const c = headPoint(keys.rest, keys.length);
    expect(c.x - keys.restLength * 0.39).toBeGreaterThan(s.geode.x + s.geode.r * 0.94);
    expect(keys.rest.y + keys.restLength * 0.2).toBeLessThan(s.bar.y);
  });

  it('knows where the streak badge ends', () => {
    const s = stageOf('390x745');
    expect(s.y + STREAK_FOOT).toBe(badge(s).y1);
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
