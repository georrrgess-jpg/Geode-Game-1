import { describe, expect, it } from 'vitest';
import { computeStage, stageRects, type Box } from '../src/shared/layout';
import { placeOf } from '../src/render/geodeRenderer';
import { FLOOR } from '../src/render/geodeShell';
import { META } from '../src/render/geodeMeta';
import { rankAt, splitHold } from '../src/render/fxReveal';

const stageOf = (width: number, height: number, safeTop: number, safeBottom: number) => computeStage({
  width, height, dpr: 1, safeTop, safeBottom, coinTarget: { x: 0, y: 0 }, gemTarget: { x: 0, y: 0 },
});
const meet = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('the two parts of an opened rock', () => {
  /** The box of a tier's half, in radii from its foot: how far out, how far in and how high. */
  const boxes = Object.values(META.half).map(({ face }) => {
    const ys = face.filter((_, i) => i % 2 === 1);
    return { high: FLOOR - Math.min(...ys) };
  });
  const high = Math.max(...boxes.map((b) => b.high));
  for (const [name, stage] of [['390x745', stageOf(390, 745, 118, 333)], ['320x568', stageOf(320, 568, 106, 262)]] as const) {
    it(`keep out of the find's rank, on the stage and free the middle at ${name}`, () => {
      const { x, y, r } = stage.geode;
      for (const rarity of ['RARE', 'EPIC', 'MYTHIC'] as const) {
        for (const style of ['halves', 'lid', 'shatter', 'peel', 'spin'] as const) {
          const hold = splitHold(rarity, false, false, false);
          const word = rankAt({ rarity, golden: false, hold, style, twin: null, from: null } as never) - hold;
          for (let t = 0; t < 1.4; t += 0.01) {
            for (const side of [-1, 1] as const) {
              const p = placeOf({ style, miss: false }, side, t, style === 'lid');
              const top = y + (FLOOR + p.y - high * p.sy * Math.cos(p.rot)) * r;
              const over = top < stage.news.y + stage.news.h - 0.5;
              // landed, they are below the band; in flight they are at least well to the side of the word
              if (t >= 0.3) expect(over, `${style} ${rarity} ${t.toFixed(2)}`).toBe(false);
              else if (t >= word && over) expect(p.x * side, `${style} ${rarity} ${t.toFixed(2)}`).toBeGreaterThan(0.7);
              expect(Math.abs(p.x), `${style} ${t.toFixed(2)}`).toBeLessThan(x / r);
              // at rest a find 0.9 radii wide stands between them
              if (t > 1) expect(p.x * side, style).toBeGreaterThan(0.9);
            }
          }
        }
      }
    });
  }
});

describe('the sign of a special rock', () => {
  for (const [w, h, top, foot] of [[320, 568, 106, 262], [375, 667, 114, 296], [390, 745, 118, 333], [430, 932, 126, 364], [844, 390, 52, 109]] as const) {
    it(`touches neither the meter, the words nor a button at ${w}x${h}`, () => {
      const stage = stageOf(w, h, top, foot);
      const { x, y, r } = stage.sign;
      const box = { x: x - r - 3, y: y - r - 3, w: r * 2 + 6, h: r * 2 + 6 };
      const rects = stageRects(stage);
      for (const key of ['meter', 'streak', 'vault', 'chest', 'dig', 'ribbon']) expect(meet(box, rects[key]!), key).toBe(false);
      expect(meet(box, stage.news)).toBe(false);
    });
  }
});
