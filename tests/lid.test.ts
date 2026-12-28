import { describe, expect, it } from 'vitest';
import { computeStage, stageRects, type Box } from '../src/shared/layout';
import { LID_REACH, lidPose } from '../src/render/geodeRenderer';
import { rankAt, splitHold } from '../src/render/fxReveal';

const stageOf = (width: number, height: number, safeTop: number, safeBottom: number) => computeStage({
  width, height, dpr: 1, safeTop, safeBottom, coinTarget: { x: 0, y: 0 }, gemTarget: { x: 0, y: 0 },
});
const meet = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('the cap of a rock that opens like a bowl', () => {
  for (const [name, stage] of [['390x745', stageOf(390, 745, 118, 333)], ['320x568', stageOf(320, 568, 106, 262)]] as const) {
    it(`keeps out of the find's rank and of everything on the bench at ${name}`, () => {
      const { x, y, r } = stage.geode;
      const rects = stageRects(stage);
      for (const rarity of ['RARE', 'EPIC', 'MYTHIC'] as const) {
        const hold = splitHold(rarity, false, false, false);
        const word = rankAt({ rarity, golden: false, hold, style: 'lid', twin: null, from: null } as never) - hold;
        for (let t = 0; t < 1.4; t += 0.01) {
          const p = lidPose(t);
          const reach = LID_REACH * p.size * r;
          for (const side of [-1, 1]) {
            const box = { x: x + side * p.x * r - reach, y: y + p.y * r - reach, w: reach * 2, h: reach * 2 };
            if (t >= word) expect(box.y, `${rarity} ${t.toFixed(2)}`).toBeGreaterThanOrEqual(stage.news.y + stage.news.h - 0.5);
            for (const key of ['chest', 'dig', 'streak', 'vault', 'nest']) {
              if (rects[key]) expect(meet(box, rects[key]!), `${key} ${rarity} ${t.toFixed(2)}`).toBe(false);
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
