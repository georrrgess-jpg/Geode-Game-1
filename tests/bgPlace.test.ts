import { describe, expect, it } from 'vitest';
import { MAX_TIER } from '../src/data/catalog';
import { stageGeo } from '../src/render/background';
import { PLACE_LOOKS, placeFit, placeLook } from '../src/render/bgPlace';
import { computeStage } from '../src/shared/layout';
import type { Layout } from '../src/shared/types';

/** The shell at each supported size, with the heights the header and the dock take there. */
const SHELLS: Array<[name: string, w: number, h: number, top: number, bottom: number]> = [
  ['320x568', 320, 568, 107, 250],
  ['375x667', 375, 667, 110, 288],
  ['390x745', 390, 745, 117, 327],
  ['390x844', 390, 844, 119, 345],
  ['430x932', 430, 932, 119, 345],
  ['844x390', 800, 390, 54, 109],
  ['1280x800', 423, 752, 117, 327],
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
    expect(f.mark.y - f.mark.r * 0.85).toBeGreaterThanOrEqual(f.hem);
    expect(f.mark.y).toBeLessThan(g.backY);
    const off = Math.hypot(f.mark.x - stage.window.x, f.mark.y - stage.window.y);
    expect(off).toBeLessThan(f.mark.r);
  });

  it('stands the bench on the ground of the picture, not in its sky', () => {
    if (w > g.bottom - g.top + 1 && h < 540) return; // sideways the bench hides the ground
    expect((g.backY - f.y) / f.k).toBeGreaterThan(470);
  });
});
