import { describe, expect, it, vi } from 'vitest';
import type { GameEvent, Layout, RenderView } from '../src/shared/types';

/** A canvas that draws nothing but refuses numbers that are not numbers. */
let drawn = 0;
const gradient = { addColorStop: () => {} };
const context = (): unknown => new Proxy({} as Record<string, unknown>, {
  get: (own, key: string) => own[key] ?? ((...args: unknown[]) => {
    for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${key}(${args.join()})`);
    if (key === 'drawImage') drawn++;
    return key.startsWith('create') ? gradient : undefined;
  }),
  set: (own, key: string, v) => {
    if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${key} = ${v}`);
    own[key] = v;
    return true;
  },
});
vi.stubGlobal('document', { createElement: () => { const ctx = context(); return { width: 0, height: 0, getContext: () => ctx }; } });

const { PlaceSign, play } = await import('../src/render/bgAlive');
const { stageGeo } = await import('../src/render/background');
const { placeFit } = await import('../src/render/bgPlace');
const { layers } = await import('../src/render/layers');
const { computeStage } = await import('../src/shared/layout');
const { MAX_TIER } = await import('../src/data/catalog');

const none = { x: 0, y: 0 };
const layout: Layout = { width: 390, height: 745, dpr: 2, safeTop: 117, safeBottom: 327, coinTarget: none, gemTarget: none };
const stage = computeStage(layout);
const g = stageGeo(stage, layout, true);
const view = { phase: 'IDLE', needle: 0.8, lockedNeedle: null, geode: { isGolden: false }, frenzy: null, recut: null } as unknown as RenderView;
const say = (e: unknown): void => { for (const l of layers) l.handle?.(e as GameEvent, view, stage); };
const own = layers[layers.length - 1]!;

describe.each(Array.from({ length: MAX_TIER }, (_, i) => i + 1))('the life of place %i', (tier) => {
  const ctx = context() as CanvasRenderingContext2D;
  const sign = new PlaceSign(g, placeFit(g), tier, 2);

  it('moves without a bad number, and stays a small number of pictures', () => {
    for (let t = 0; t < 40; t += 0.37) {
      drawn = 0;
      sign.draw(ctx, t, 1, 3, 1);
      sign.front(ctx, t, 1, 3, g.top + 30);
      expect(drawn).toBeGreaterThan(0);
      expect(drawn).toBeLessThanOrEqual(48);
    }
  });

  it('answers a Perfect and a great find, then settles', () => {
    for (const e of [
      { type: 'impact', grade: 'PERFECT', isAuto: false },
      { type: 'split', result: { isAuto: false, grade: 'PERFECT', rarity: 'MYTHIC', fever: false, radiant: false } },
    ]) {
      own.handle?.(e as unknown as GameEvent, view, stage);
      let most = 0;
      for (let i = 0; i < 300; i++) {
        own.update?.(1 / 60, view, stage);
        drawn = 0;
        own.drawBack?.(ctx, view, stage, layout);
        most = Math.max(most, drawn);
      }
      expect(most).toBeGreaterThan(5);
      expect(drawn).toBe(0);
    }
    expect(play.wind).toBe(0);
    expect(Math.abs(play.shove)).toBeLessThan(0.1);
  });
});
void say;
