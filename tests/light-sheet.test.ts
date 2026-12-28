import { describe, expect, it } from 'vitest';
import { lightTiles, rockHides, STRUCK, tilesWhere } from '../src/render/lightSheet';
import { ROCK_HEARTS } from '../src/render/rockHearts';

/** Is this point inside one of the tiles? How often? */
const hits = (tiles: number[], x: number, y: number): number => {
  let n = 0;
  for (let i = 0; i < tiles.length; i += 4) {
    if (x >= tiles[i]! && x < tiles[i]! + tiles[i + 2]! && y >= tiles[i + 1]! && y < tiles[i + 1]! + tiles[i + 3]!) n++;
  }
  return n;
};

describe('light painted only where it shows', () => {
  it('covers every full cell once and no empty one', () => {
    const full = (c: number, r: number): boolean => (c * 7 + r * 5) % 3 !== 0 && !(r === 4 && c > 2);
    const tiles = tilesWhere(9, 7, 90, 70, full);
    for (let r = 0; r < 7; r++) for (let c = 0; c < 9; c++) expect(hits(tiles, c * 10 + 5, r * 10 + 5)).toBe(full(c, r) ? 1 : 0);
  });

  it('leaves out only what lies behind the rock, and nothing twice', () => {
    for (const [shell, rows] of Object.entries(ROCK_HEARTS)) {
      const [half, u] = [180, 100];
      const tiles = lightTiles(half * 2, half * 2, [{ x: half, y: half, rx: 170, ry: 170 }], rockHides(shell, half, half, u, 1));
      let left = 0;
      for (let y = 3; y < half * 2; y += 6) {
        for (let x = 3; x < half * 2; x += 6) {
          const n = hits(tiles, x, y);
          expect(n, shell).toBeLessThanOrEqual(1);
          if (n || Math.hypot(x - half, y - half) > 160) continue;
          left++;
          expect(Math.abs(x - half), shell).toBeLessThanOrEqual(rows[Math.floor(((y - half) / u + 1.55) * 10)]!);
        }
      }
      expect(left, shell).toBeGreaterThan(20);
    }
  });

  it('hides less right after a blow, and nothing for a rock without a picture', () => {
    const count = (size: number, shell = 'geode/5-common'): number => {
      let n = 0;
      const hides = rockHides(shell, 0, 0, 100, size);
      for (let y = -150; y < 100; y += 5) for (let x = -100; x < 100; x += 5) if (hides(x, y, x + 5, y + 5)) n++;
      return n;
    };
    expect(count(STRUCK)).toBeLessThan(count(1));
    expect(count(STRUCK)).toBeGreaterThan(0);
    expect(count(1, '')).toBe(0);
  });
});
