import { describe, expect, it, vi } from 'vitest';
import { BODIES } from '../src/titan/bodies';
import { boulder } from '../src/titan/boulder';
import type { DuelPose, TitanBody } from '../src/titan/bodyTypes';
import { createDuel } from '../src/titan/duel';
import { createActor } from '../src/titan/poses';
import { coreSpots, createRig, type Rig } from '../src/titan/rig';
import { human, playDuel } from './duelBots';

// The sheet counts as arrived, so a real body is walked too.
vi.mock('../src/render/sprites', async (real) => ({ ...(await real<object>()), sprite: (name: string) => (name ? { name } : null) }));

/** A canvas that counts pictures and swallows the rest. */
function canvas() {
  const seen = { pictures: 0, bad: 0 };
  const ctx = new Proxy({ globalAlpha: 1 } as Record<string, unknown>, {
    get: (o, k) => (k in o ? o[k as string] : (...a: unknown[]) => {
      if (k === 'drawImage') seen.pictures++;
      if (a.some((x) => typeof x === 'number' && !Number.isFinite(x))) seen.bad++;
      return k === 'createRadialGradient' ? { addColorStop() {} } : undefined;
    }),
    set: (o, k, v) => { o[k as string] = v; return true; },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, seen };
}
const cell = { box: [0, 0, 100, 100], joint: [50, 50] } as const;
const poses = (): TitanBody['poses'] => {
  const names: DuelPose[] = ['idleA', 'idleB', 'windL', 'windR', 'hitL', 'hitR', 'both', 'breath', 'stagger', 'dizzy', 'laugh'];
  return Object.fromEntries(names.map((n) => [n, n === 'windL' ? { arm: [10, 0, 90] } : n === 'idleA'
    ? { body: [0, -40, 0], arm: [10, 0, 0], handL: [0, 20, 0] } : {}])) as unknown as TitanBody['poses'];
};
const SMALL: TitanBody = {
  id: 'small', tier: 1, sheet: 'titan/small', size: [80, 100],
  parts: [
    { name: 'body', ...cell, parent: null, z: 1 }, { name: 'arm', ...cell, parent: 'body', z: 2 }, { name: 'handL', ...cell, parent: 'arm', z: 3 },
  ],
  cells: { fistL: cell }, cores: [{ part: 'handL', at: [4, 0] }], poses: poses(), arena: { back: '', front: '' },
  look: { gold: '', danger: '', room: ['', '', ''] },
};
const still = { calm: () => true };
const frame = (rig: Rig, ctx: CanvasRenderingContext2D, t: number): void => rig.draw(ctx, 200, 700, 400, t);

describe('the rig', () => {
  it('carries a child with its parent, about its joint', () => {
    const rig = createRig(SMALL, still);
    const { ctx, seen } = canvas();
    const at = { x: 0, y: 0 };
    frame(rig, ctx, 0);
    expect(seen.pictures).toBe(3);
    expect(rig.where('handL', at)).toBe(true);
    expect([at.x, at.y]).toEqual([10, -20]);
    rig.pose('windL', 200, 'linear');
    frame(rig, ctx, 0);
    frame(rig, ctx, 0.1);
    frame(rig, ctx, 0.3);
    rig.where('handL', at);
    // a quarter turn clockwise: what hung below the shoulder now points left
    expect(at.x).toBeCloseTo(-10);
    expect(at.y).toBeCloseTo(-40);
    rig.where(0, at);
    expect(at.y).toBeCloseTo(-36);
    expect(rig.where('tail', at)).toBe(false);
  });

  it('stands still while the clock does, and may be told the same pose every frame', () => {
    const rig = createRig(SMALL, still);
    const { ctx } = canvas();
    const at = { x: 0, y: 0 };
    frame(rig, ctx, 0);
    for (const t of [0, 0.05, 0.1, 0.1, 0.1]) { rig.pose('windL', 200, 'linear'); frame(rig, ctx, t); }
    rig.where('handL', at);
    const { x } = at;
    frame(rig, ctx, 0.1);
    rig.where('handL', at);
    expect(at.x).toBe(x);
    frame(rig, ctx, 0.2);
    rig.where('handL', at);
    expect(at.x).toBeCloseTo(-10);
  });

  it('skips cells nobody has made', () => {
    const rig = createRig(SMALL, still);
    const { ctx, seen } = canvas();
    rig.eyes('sly'); rig.mouth('ball'); rig.plates(2.5); rig.cell('handL', 'none'); rig.cell('nobody', 'fistL'); rig.blow('L');
    rig.prop('stone1', 0, -20, 0, 1, 1);
    frame(rig, ctx, 0);
    rig.prop('stone1', 0, -20, 0, 1, 1);
    frame(rig, ctx, 0.1);
    expect(seen.bad).toBe(0);
  });

  it('lets a part go for good: it flies as a piece of its own and is gone from him, and a missing one is skipped', () => {
    const rig = createRig(SMALL);
    const { ctx, seen } = canvas();
    frame(rig, ctx, 0);
    rig.fling('handL', 40, -90, 200);
    rig.fling('handL', 40, -90, 200);
    rig.fling('crown', 40, -90, 200);
    seen.pictures = 0;
    frame(rig, ctx, 0.1);
    expect(seen.pictures).toBe(3);
    for (let t = 0.15; t < 4; t += 0.05) frame(rig, ctx, t);
    seen.pictures = 0;
    frame(rig, ctx, 4.05);
    expect(seen.pictures).toBe(2);
    expect(seen.bad).toBe(0);
  });

  it('gives the places of the cores while he rests', () => {
    expect(coreSpots(SMALL)).toEqual([[14 / 80, -20 / 80]]);
    const spots = coreSpots(boulder(1));
    for (const [x, y] of spots) { expect(Math.abs(x)).toBeLessThan(0.6); expect(y).toBeLessThan(0); expect(y).toBeGreaterThan(-0.9); }
  });

  it('plays a whole duel on the boulder and on every body there is, with at most 32 pictures a frame', () => {
    for (const body of [null, ...BODIES]) {
      for (const tier of body ? [body.tier] : [1, 2, 3, 8]) {
        const rig = createRig(body, { tier });
        const actor = createActor(rig);
        const { ctx, seen } = canvas();
        let most = 0;
        playDuel(createDuel({ tier, stage: 3, attempt: 3 }), human(4), 1 / 60, 400, (v) => {
          seen.pictures = 0;
          actor.play(v);
          frame(rig, ctx, v.time);
          most = Math.max(most, seen.pictures);
        });
        expect(seen.bad).toBe(0);
        expect(most, body?.id).toBeLessThanOrEqual(body ? 32 : 0);
      }
    }
  });

  it('carries the paws of the Fallen Star round him, each one under its light', () => {
    const body = BODIES.find((b) => b?.id === 'meteor')!;
    const rig = createRig(body, still);
    const actor = createActor(rig);
    const { ctx, seen } = canvas();
    const at = { x: 0, y: 0 };
    let lit = 0;
    playDuel(createDuel({ tier: 8, stage: 2, attempt: 1 }), human(4), 1 / 60, 400, (v) => {
      seen.pictures = 0;
      actor.play(v);
      frame(rig, ctx, v.time);
      if (v.act !== 'opening' || v.opening !== 'orbit' || v.since < 0.5) return;
      for (const core of v.cores) {
        lit++;
        rig.where(core.spot, at);
        expect(at.x).toBeCloseTo(core.x * body.size[0], 0);
        expect(at.y).toBeCloseTo(core.y * body.size[0], 0);
      }
    });
    expect(lit).toBeGreaterThan(30);
  });

  it('keeps the second icicle hanging from the first sight of the pair until it is struck', () => {
    const body = BODIES.find((b) => b?.id === 'frost')!;
    const rig = createRig(body, still);
    const drawn: string[] = [];
    const { prop } = rig;
    rig.prop = (name, ...at) => { drawn.push(name); prop(name, ...at); };
    const actor = createActor(rig);
    const { ctx } = canvas();
    let pairs = 0;
    let hangs = false;
    playDuel(createDuel({ tier: 5, stage: 3, attempt: 1 }), human(4), 1 / 60, 400, (v) => {
      drawn.length = 0;
      actor.play(v);
      frame(rig, ctx, v.time);
      const m = v.act === 'string' ? v.move : null;
      const turn = m?.move.prop === 'icicle' ? m.move.rally?.[0] : undefined;
      if (turn === 0) { hangs = true; pairs++; }
      if (turn === 1 || v.act !== 'string') hangs = false;
      if (hangs || (turn === 1 && !m!.answered)) expect(drawn, `${v.time}`).toContain('icicle');
    });
    expect(pairs).toBeGreaterThan(30);
  });

  it('never leaves him without a hand, however a blow ends', () => {
    // every picture of this sheet has its own x, so a frame can be read back: which hands, and how solid
    const seen = new Map<number, number>();
    let alpha = 1;
    const stack: number[] = [];
    const ctx = {
      get globalAlpha() { return alpha; }, set globalAlpha(v: number) { alpha = v; },
      save: () => void stack.push(alpha), restore: () => void (alpha = stack.pop() ?? 1),
      translate() {}, scale() {}, rotate() {}, transform() {},
      drawImage: (_: unknown, x: number, y: number) => void seen.set(x * 5000 + y, Math.max(seen.get(x * 5000 + y) ?? 0, alpha)),
    } as unknown as CanvasRenderingContext2D;
    for (const body of BODIES) {
      const boxes = (names: string[]): number[] => [...body.parts.filter((p) => names.includes(p.name)), ...names.flatMap((n) => body.cells[n] ?? [])].map(({ box }) => box[0] * 5000 + box[1]);
      const hand = { L: boxes(['handL', 'fistL']), R: boxes(['handR', 'fistR']) };
      const big = boxes(['blow']);
      for (const end of ['hit', 'parry', 'stagger', 'idle'] as const) {
        for (const after of [0.02, 0.08, 0.15, 0.21, 0.3]) {
          for (const limb of ['L', 'R', 'both'] as const) {
            const rig = createRig(body, still);
            let done = false;
            frame(rig, ctx, 0);
            rig.pose(limb === 'R' ? 'hitR' : 'hitL', 120, 'in');
            rig.blow(limb);
            for (let t = 0; t < 0.7; t += 1 / 60) {
              if (t >= after && !done && end !== 'hit') {
                done = true;
                if (end === 'parry') rig.shove(0.5, 5);
                rig.pose(end === 'idle' ? 'idleA' : 'stagger', 200);
              }
              seen.clear();
              frame(rig, ctx, t);
              const best = (all: number[]): number => Math.max(0, ...all.map((b) => seen.get(b) ?? 0));
              for (const side of ['L', 'R'] as const) {
                expect(Math.max(best(hand[side]), limb === 'both' || limb === side ? best(big) : 0), `${end} ${after} ${limb} ${side} ${t}`).toBe(1);
              }
            }
          }
        }
      }
    }
  });
});
