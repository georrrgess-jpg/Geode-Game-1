import { describe, expect, it } from 'vitest';
import { STONE_KINDS, stoneKind } from '../src/render/fxImpact';
import { PARTICLE_CAP, Vfx } from '../src/render/vfx';

const FRAME = 1 / 60;

describe('what a blow throws', () => {
  it('brings every coin home before the next rock, and says when the last one lands', () => {
    const vfx = new Vfx();
    const left: number[] = [];
    vfx.onArrive = (_kind, n) => left.push(n);
    vfx.fly('coin', 18, 195, 500, 60, 24, 144, 0, true, 520);
    let t = 0;
    for (; vfx.count() > 0 && left.length < 18 && t < 3; t += FRAME) vfx.update(FRAME);
    expect(left).toHaveLength(18);
    expect(left.at(-1)).toBe(0);
    expect(t).toBeLessThan(0.82);
  });

  it('says so at once when there is no coin left to throw', () => {
    const vfx = new Vfx();
    let told = 0;
    vfx.onArrive = () => told++;
    for (let i = 0; i < 4; i++) vfx.fly('coin', 18, 0, 0, 0, 0, 100);
    expect(told).toBeGreaterThan(0);
  });

  it('never holds more pieces than the cap, however hard it is hit', () => {
    const vfx = new Vfx();
    for (let i = 0; i < 40; i++) {
      vfx.spray('rock', 100, 100, 20, { speed: [200, 500], g: 1250, floor: 140, size: 9 });
      vfx.fly('coin', 18, 100, 100, 20, 20, 100, 0, true, 140);
      vfx.update(FRAME);
      expect(vfx.count()).toBeLessThanOrEqual(PARTICLE_CAP);
    }
  });

  it('keeps a stone the same stone in the air', () => {
    for (let i = 0; i < 200; i++) {
      const kind = stoneKind(3 + i * 0.13, 0.4 + i * 0.01);
      expect(kind).toBeGreaterThanOrEqual(0);
      expect(kind).toBeLessThan(STONE_KINDS);
    }
  });
});
