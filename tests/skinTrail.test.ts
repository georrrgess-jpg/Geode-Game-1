import { afterEach, describe, expect, it } from 'vitest';
import { TAU, type Ctx } from '../src/render/fxMath';
import { drawTrail, setSkinStars, starBurst, starReach, type TrailStyle } from '../src/vault/skinFx';

/** A canvas that only keeps what is filled and stroked on it. */
function paper(): { ctx: Ctx; fills: number; rings: number[] } {
  const seen = { fills: 0, rings: [] as number[] };
  const ctx = new Proxy({ globalAlpha: 1 } as Record<string, unknown>, {
    get: (bag, key: string) => {
      if (key in bag) return bag[key];
      if (key === 'fill') return () => void seen.fills++;
      if (key === 'ellipse') return (_x: number, _y: number, r: number) => void seen.rings.push(r);
      if (key === 'createLinearGradient') return () => ({ addColorStop: () => undefined });
      return () => undefined;
    },
    set: (bag, key: string, value) => ((bag[key] = value), true),
  });
  return Object.assign(seen, { ctx: ctx as unknown as Ctx });
}
const STYLE: TrailStyle = { bands: ['#ff7a12', '#ffd23f'], kind: 'star', flecks: 0, inner: 0.5, outer: 1.1, life: 0.2 };
const FRAME = 1 / 60;

describe('the ribbon behind the hammer', () => {
  it('draws nothing when a twirl ends one whole turn away from its place', () => {
    for (const turns of [-1, 1, 2]) {
      const p = paper();
      // it comes to rest at the end of the twirl, and the next frame it is back at the angle of the hand
      for (let i = 0; i < 6; i++) drawTrail(p.ctx, STYLE, 200, 300, 0.4 + turns * TAU, 90, i * FRAME);
      for (let i = 6; i < 20; i++) drawTrail(p.ctx, STYLE, 200, 300, 0.4, 90, i * FRAME);
      expect(p.fills, `${turns} turns`).toBe(0);
    }
  });
  it('still follows a real swing, also over the place where the angle starts anew', () => {
    const p = paper();
    for (let i = 0; i < 8; i++) drawTrail(p.ctx, STYLE, 200, 300, ((3 + i * 0.2 + Math.PI) % TAU) - Math.PI, 90, i * FRAME);
    expect(p.fills).toBeGreaterThan(0);
  });
});

describe('what the stars add to a blow', () => {
  afterEach(() => setSkinStars(0));
  it('is a short ring that stays small, and no wider burst for the two rarest', () => {
    setSkinStars(4);
    const p = paper();
    for (let age = 0; age < 0.25; age += 0.01) starBurst(p.ctx, age, 1, 4, STYLE);
    expect(p.rings.length).toBeGreaterThan(0);
    expect(Math.max(...p.rings)).toBeLessThanOrEqual(140);
    const late = paper();
    for (let age = 0.25; age < 1.2; age += 0.01) starBurst(late.ctx, age, 1, 4, STYLE);
    expect(late.rings).toEqual([]);
    expect([0, 3, 4, 5].map(starReach)).toEqual([1.2, 1.2, 1, 1]);
  });
});
