/** Scripted players for the duels: they see what the screen shows and answer late, as people do. */
import { BLINK, DIAL_TURN, tapsOf } from '../src/titan/decks';
import type { Duel, DuelView } from '../src/titan/duel';
import { ARC, PASS_TIME } from '../src/titan/verbs';

export function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 2 ** 32;
  };
}

export interface Bot {
  /** Seconds each answer comes after the right moment. */
  late(): number;
  /** Knows one gesture only: taps when any blow, false or true, seems to land. */
  onlyTaps?: boolean;
}
export const human = (seed: number, late = 0.12, spread = 0.02): Bot => {
  const rand = dice(seed * 7717 + 13);
  return { late: () => late + Math.sqrt(-2 * Math.log(rand() + 1e-9)) * Math.cos(2 * Math.PI * rand()) * spread };
};
export const exact: Bot = { late: () => 0 };

/** Plays until it ends or `limit` seconds have passed, and returns the last view. `bot` null does nothing at all. */
export function playDuel(duel: Duel, bot: Bot | null, dt = 1 / 120, limit = 400, watch?: (v: DuelView) => void): DuelView {
  const v = duel.view();
  let id = 0;
  let plan: Array<{ at: number; do(at: number): void }> = [];
  const struck = new Set<string>();
  let act = v.act;
  let dial = 0;
  let pass = -1;
  const add = (at: number, go: (at: number) => void): void => { plan.push({ at, do: go }); };
  const tap = (at: number, target?: number): void => {
    add(at, (t) => { duel.press(t, target); });
    add(at + 0.05, (t) => { duel.release(t); });
  };
  while (!v.done && v.time < limit) {
    duel.update(dt);
    watch?.(v);
    if (!bot) continue;
    if (v.act !== act) {
      if (act === 'string') plan = plan.filter((p) => p.at < v.time);
      act = v.act;
      dial = 0;
    }
    if (v.move && v.move.id !== id) {
      id = v.move.id;
      const { move, left } = v.move;
      const at = v.time + left;
      const late = bot.late();
      if (bot.onlyTaps) tap(at + late, move.order?.[0]);
      else if (move.sign !== 'feint') {
        if (move.order) {
          let t = v.time + move.order.length * BLINK * (v.slower ? 1.2 : 1) + 0.25;
          for (const eye of tapsOf(move.order, move.lie)) { tap(t + bot.late(), eye); t += 0.3; }
        } else if (move.verb === 'parry') tap(at + late);
        else if (move.verb === 'dodge') {
          const dir = move.blocked ? 'up' : move.side === 'left' ? 'right' : 'left';
          add(at - 0.4 + late, (t) => { duel.press(t); });
          add(at - 0.35 + late, (t) => { duel.swipe(dir, t); });
          add(at - 0.3 + late, (t) => { duel.release(t); });
        } else {
          add(at + late, (t) => { duel.press(t); });
          add(at + move.beam! + bot.late(), (t) => { duel.release(t); });
        }
      }
    }
    if (v.act === 'opening') {
      for (const c of v.cores) {
        const key = `${c.id}:${c.need}:${Math.floor(v.time / 10)}`;
        if (struck.has(key)) continue;
        struck.add(key);
        // one finger: about a fifth of a second to see it, and it comes from the last one
        tap(v.time + (c.age < 0.05 ? 0.2 : 0.1) + bot.late(), c.id);
      }
      if (v.opening === 'dial' && Math.floor(v.since / DIAL_TURN) > dial) {
        dial++;
        tap(v.time + bot.late());
      }
    }
    if (v.act === 'finish' && v.needle !== null && v.passes !== pass) {
      pass = v.passes;
      add(v.time, (t) => { duel.press(t); });
      add(v.time + (v.green / ARC) * PASS_TIME[v.stage - 1]! * (v.slower ? 1.2 : 1) + bot.late(), (t) => { duel.release(t); });
    }
    plan.sort((a, b) => a.at - b.at);
    while (plan.length && plan[0]!.at <= v.time) plan.shift()!.do(v.time);
  }
  return v;
}
