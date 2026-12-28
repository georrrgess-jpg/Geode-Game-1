import { describe, expect, it } from 'vitest';
import { HOLLOWS, hollowOf } from '../src/render/bgChips';
import { CHIP_SPOTS } from '../src/render/chipSpots';

describe('the hollows buddies chip into a rock', () => {
  it('has eight spots for each place: four on each side, off the middle of the face and apart from each other', () => {
    expect(CHIP_SPOTS).toHaveLength(9);
    for (const spots of CHIP_SPOTS) {
      expect(spots).toHaveLength(8);
      spots.forEach(([x, y], i) => {
        expect(i < 4 ? -x : x).toBeGreaterThanOrEqual(0.3);
        expect(Math.hypot(x, y)).toBeLessThan(1);
        for (const [a, b] of spots.slice(0, i)) expect(Math.hypot(a - x, b - y)).toBeGreaterThan(0.22);
      });
    }
  });

  it('never needs a hollow again while it can still be seen, and keeps to the side of the buddy who strikes', () => {
    for (const count of [1, 2, 3]) {
      for (let i = 0; i < 30; i++) {
        const seen = Array.from({ length: HOLLOWS + 1 }, (_, k) => hollowOf(i + k, count));
        expect(seen.length).toBeLessThanOrEqual(4);
        expect(new Set(seen).size).toBe(seen.length);
        // the second buddy stands on the right
        expect(hollowOf(i, count) >= 4).toBe(i % count === 1);
      }
    }
  });
});
