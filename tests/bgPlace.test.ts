import { describe, expect, it } from 'vitest';
import { MAX_TIER } from '../src/data/catalog';
import { stageGeo } from '../src/render/background';
import { PLACE_LOOKS, SPOTS, placeFit, placeLook, placeMark } from '../src/render/bgPlace';
import { computeStage, stageRects } from '../src/shared/layout';
import type { Layout } from '../src/shared/types';

/** The shell at each supported size, with the heights the header and the dock take there. */
const SHELLS: Array<[name: string, w: number, h: number, top: number, bottom: number]> = [
  ['320x568', 320, 568, 131, 229],
  ['375x667', 375, 667, 137, 275],
  ['390x745', 390, 745, 140, 304],
  ['390x844', 390, 844, 140, 336],
  ['430x932', 430, 932, 140, 336],
  ['844x390', 800, 390, 54, 109],
  ['1280x800', 423, 752, 140, 304],
];

const at = (width: number, height: number, safeTop: number, safeBottom: number) => {
  const none = { x: 0, y: 0 };
  const layout: Layout = { width, height, dpr: 2, safeTop, safeBottom, coinTarget: none, gemTarget: none };
  const stage = computeStage(layout);
  const g = stageGeo(stage, layout, true);
  return { stage, g, f: placeFit(g) };
};

describe('place looks', () => {
  it('has one for every place, in order, and lends the last to any beyond', () => {
    expect(PLACE_LOOKS.length).toBeGreaterThanOrEqual(MAX_TIER);
    PLACE_LOOKS.forEach((look, i) => {
      expect(look.tier).toBe(i + 1);
      expect(look.light).toMatch(/^\d+,\d+,\d+$/);
      expect(look.fallback).toHaveLength(3);
    });
    expect(placeLook(99)).toBe(PLACE_LOOKS[PLACE_LOOKS.length - 1]);
    expect(placeLook(0)).toBe(PLACE_LOOKS[0]);
  });

  it('never gives two neighbouring places the same ambient life', () => {
    PLACE_LOOKS.slice(1).forEach((look, i) => expect(look.ambient).not.toBe(PLACE_LOOKS[i]!.ambient));
  });
});

describe.each(SHELLS)('backdrop fit at %s', (_name, w, h, top, bottom) => {
  const { stage, g, f } = at(w, h, top, bottom);

  it('covers the stage from edge to edge, down past the back of the bench', () => {
    expect(f.x).toBeLessThanOrEqual(0.01);
    expect(f.x + 780 * f.k).toBeGreaterThanOrEqual(w - 0.01);
    expect(f.y).toBeLessThanOrEqual(g.top);
    expect(f.y + 840 * f.k).toBeGreaterThan(g.backY);
  });

  it('hangs the awning from the header and hides the one in the picture behind it', () => {
    expect(f.hem).toBeGreaterThan(g.top + 14);
    expect(f.y + 111 * f.k).toBeLessThanOrEqual(f.hem + 1);
  });

  it('keeps the landmark in view, under the awning and round its tap spot', () => {
    // the middle of the left side, which the pictures keep for it, and the spot of every place
    expect(f.pin - 95 * f.k * 0.85).toBeGreaterThanOrEqual(f.hem);
    expect(f.pin).toBeLessThan(g.backY);
    expect(Math.hypot(f.x + 172 * f.k - stage.window.x, f.pin - stage.window.y)).toBeLessThan(95 * f.k);
    SPOTS.forEach((_, i) => {
      const { x, y, r } = placeMark(f, i + 1);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(w);
      expect(y).toBeGreaterThan(f.hem);
      expect(y - r * 0.5).toBeLessThan(g.backY); // sideways the bench hides its foot
    });
  });

  it('stands the bench on the ground of the picture, not in its sky', () => {
    if (w > g.bottom - g.top + 1 && h < 540) return; // sideways the bench hides the ground
    expect((g.backY - f.y) / f.k).toBeGreaterThan(470);
  });
});

describe.each(SHELLS.filter(([, w]) => w === 390 || w === 430))('landmarks at %s', (_name, w, h, _top, bottom) => {
  // the header is 112 px high on both
  const { stage, f } = at(w, h, 112, bottom);
  const rects = stageRects(stage);

  it.each(SPOTS.map((_, i) => i + 1))('shows the landmark of place %i whole, clear of the round buttons and the rock', (tier) => {
    const { x, y, r } = placeMark(f, tier);
    expect(x - r * 0.5).toBeGreaterThan(0);
    expect(x + r * 0.5).toBeLessThan(w);
    for (const name of ['chest', 'dig', 'nest', 'streak', 'vault'] as const) {
      const b = rects[name]!;
      const off = Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h));
      expect(off, name).toBeGreaterThan(r * 0.4);
    }
    expect(Math.hypot(x - stage.geode.x, y - stage.geode.y)).toBeGreaterThan(stage.geode.r);
  });
});
