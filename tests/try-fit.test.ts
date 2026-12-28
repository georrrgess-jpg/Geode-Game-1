import { describe, expect, it } from 'vitest';
import { hammerDesign } from '../src/render/hammerRenderer';
import { SKIN_BOUNDS } from '../src/vault/skinBounds';
import { BACK, BLOWS, EDGE, fitSwing, gripX, gripY, HIT, LONG, QUICK, REST, SHORT, swingAt } from '../src/vault/tryFit';

// the stage of the cabinet on the player's phone, on the smallest one, and beside the list on a wide screen
const STAGES = [[390, 210], [320, 152], [354, 246]] as const;

describe('the try-out swing', () => {
  const face = hammerDesign('cosmic').face / 100;
  for (const [w, h] of STAGES) {
    it(`keeps the whole of every skin on a stage of ${w}x${h}`, () => {
      for (const id of [null, ...Object.keys(SKIN_BOUNDS)]) {
        const shape = id ? SKIN_BOUNDS[id]![2] : [-60, -120, 60, -120, 0, 24];
        for (const quick of [true, false]) {
          const fit = fitSwing(id, face, true, quick, w, h);
          // at rest, leant back and on the stone; and it must stay large enough to be worth looking at
          for (const [angle, lift] of [[REST, (HIT - REST) / (HIT - BACK)], [BACK, 1], [HIT, 0]] as const) {
            for (let i = 0; i < shape.length; i += 2) {
              const [px, py] = [shape[i]! / 100, shape[i + 1]! / 100];
              const x = fit.x + (gripX(face, lift) + px * Math.cos(angle) - py * Math.sin(angle)) * fit.length;
              const y = fit.y + (gripY(face, lift) + px * Math.sin(angle) + py * Math.cos(angle)) * fit.length;
              const where = `${id} ${quick ? 'use' : 'try'} at ${angle}`;
              expect(x, where).toBeGreaterThanOrEqual(EDGE - 0.01);
              expect(x, where).toBeLessThanOrEqual(w - EDGE + 0.01);
              expect(y, where).toBeGreaterThanOrEqual(EDGE - 0.01);
              expect(y, where).toBeLessThanOrEqual(h - EDGE + 0.01);
            }
          }
          expect(fit.length, `${id} is drawn too small`).toBeGreaterThan(h * 0.3);
        }
      }
    });
  }

  it('lands every blow when it says, and ends at rest', () => {
    const m = { angle: 0, squash: 1, stretch: 1, flash: 0, lift: 0, n: 0 };
    for (const blows of [BLOWS, QUICK]) {
      blows.forEach((at, i) => expect(swingAt(at + 0.001, blows, false, m)).toMatchObject({ angle: HIT, n: i + 1 }));
      expect(swingAt(blows === BLOWS ? LONG : SHORT, blows, false, m).angle).toBeCloseTo(REST, 5);
    }
  });
});
