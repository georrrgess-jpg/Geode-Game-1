import { describe, expect, it, vi } from 'vitest';
import pebble from '../src/titan/bodies/pebble';
import { createDuel } from '../src/titan/duel';
import { createActor } from '../src/titan/poses';
import { coreSpots, createRig } from '../src/titan/rig';
import { human, playDuel } from './duelBots';

vi.mock('../src/render/sprites', async (real) => ({ ...(await real<object>()), sprite: (name: string) => (name ? { name } : null) }));

/** The frog on the shoulder of Titan 1 teaches the parry: what he shows is read from the pictures that are drawn. */
describe('the frog of the River Warden', () => {
  for (const stage of [1, 2, 3] as const) {
    it(`swells before every real blow and never looks away (stage ${stage})`, () => {
      const drawn = new Set<string>();
      const name = new Map(['frogHide', 'ventOn'].map((n) => [pebble.cells[n]!.box.join(), n]));
      const ctx = new Proxy({ globalAlpha: 1 } as Record<string, unknown>, {
        get: (o, k) => (k in o ? o[k as string] : (_: unknown, ...a: number[]) => {
          if (k === 'drawImage') drawn.add(name.get(a.slice(0, 4).join()) ?? '');
        }),
        set: (o, k, v) => { o[k as string] = v; return true; },
      }) as unknown as CanvasRenderingContext2D;
      const rig = createRig(pebble);
      const actor = createActor(rig);
      const croaks = new Map<string, { n: number; early: boolean }>();
      let blow = '';
      let full = false;
      let hid = 0;
      const duel = createDuel({ tier: 1, stage, attempt: 2, spots: coreSpots(pebble) });
      playDuel(duel, human(4), 1 / 60, 400, (v) => {
        actor.play(v);
        drawn.clear();
        rig.draw(ctx, 200, 700, 400, v.time);
        const m = v.move;
        const on = drawn.has('ventOn');
        if (drawn.has('frogHide') && m && m.left > 0) hid++;
        if (m && m.left > 0 && !m.answered) {
          if (m.move.sign === 'feint') expect(on).toBe(false);
          else {
            blow = `${v.phase} ${(v.time + m.left).toFixed(1)}`;
            const c = croaks.get(blow) ?? { n: 0, early: false };
            if (on && !full) { c.n++; if (m.left > 0.4) c.early = true; }
            croaks.set(blow, c);
          }
        }
        full = on;
      });
      expect(croaks.size).toBeGreaterThan(5);
      expect(hid).toBe(0);
      if (stage === 1) expect([...croaks.values()].filter((c) => !c.early || c.n < 2)).toEqual([]);
      expect([...croaks.values()].filter((c) => c.n < 1)).toEqual([]);
    });
  }
});
