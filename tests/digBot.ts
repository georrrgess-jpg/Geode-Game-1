/**
 * How a sensible player digs, using only what the screen shows: follow the cold air, pick up what can be
 * seen, keep enough swings to find the next stairs, and bank when the lamp runs low. Used by the dig tests
 * and by the pacing harness.
 */
import { CELLS, COLS, RELICS, distance, rowOf, sides } from '../src/dig/data';
import type { DigController, DigView } from '../src/dig/types';

export interface BotOptions {
  /** A number in [0,1) for the player's guesses. */
  rng: () => number;
  /** Bank when fewer swings than this would be left for the next floor. */
  nerve?: number;
  /** Bank for certain at this depth. */
  stopAt?: number;
}

/** The cheapest way to `target`: the reachable block to hit first, and the hits the whole way takes. */
function route(v: DigView, target: number): { first: number; cost: number } | null {
  const cost = new Array<number>(CELLS).fill(Infinity);
  const first = new Array<number>(CELLS).fill(-1);
  const todo = new Set<number>();
  v.cells.forEach((c, i) => {
    if (!c.open && c.reach) {
      cost[i] = c.boss ? 8 : c.hp;
      first[i] = i;
      todo.add(i);
    }
  });
  while (todo.size) {
    let at = -1;
    for (const i of todo) if (at < 0 || cost[i]! < cost[at]!) at = i;
    todo.delete(at);
    if (at === target) return { first: first[at]!, cost: cost[at]! };
    if (v.cells[at]!.boss) continue; // there is no way through the boss
    for (const j of sides(at)) {
      const c = v.cells[j]!;
      if (c.open) continue;
      const next = cost[at]! + (c.boss ? 8 : c.hp);
      if (next < cost[j]!) {
        cost[j] = next;
        first[j] = first[at]!;
        todo.add(j);
      }
    }
  }
  return null;
}

const WORTH: Record<string, number> = { coins: 3, crystal: 4, ore: 2.5, gem: 5, swings: 6, tnt: 6, chest: 7 };

/** The block to hit while looking for the stairs or the boss, or -1 if nothing can be hit. */
function hunt(v: DigView, rng: () => number): number {
  const open = v.cells.map((c, i) => ({ c, i })).filter((x) => x.c.open);
  const cold = open.filter((x) => x.c.draught);
  const reachable = v.cells.map((c, i) => ({ c, i })).filter((x) => x.c.reach);
  if (!reachable.length) return -1;

  if (v.boss) {
    if (v.boss.reach) {
      const b = v.boss;
      const weak = b.weak >= 0 && v.cells[b.weak]!.reach ? b.weak : -1;
      if (weak >= 0) return weak;
      const cracked = b.cracked.find((i) => v.cells[i]!.reach);
      if (cracked !== undefined) return cracked;
      // a shut eye is a good moment to pick something else up
      if (b.id === 'eye' && !b.eyeOpen) {
        const loot = reachable.find((x) => !x.c.boss && x.c.show && x.c.hp === 1);
        if (loot) return loot.i;
      }
      const tnt = reachable.find((x) => x.c.show === 'tnt' && sides(x.i).some((j) => v.cells[j]!.boss));
      if (tnt) return tnt.i;
      return reachable.find((x) => x.c.boss)!.i;
    }
    const way = v.boss.cells.map((i) => route(v, i)).filter((r) => r).sort((a, b) => a!.cost - b!.cost)[0];
    return way ? way.first : reachable[0]!.i;
  }

  let best = -1;
  let score = -Infinity;
  for (let i = 0; i < CELLS; i++) {
    const c = v.cells[i]!;
    if (c.open) continue;
    const way = route(v, i);
    if (!way) continue;
    // cold air: a block fits if it is near every cold hole (a player does not reason much past that)
    const fits = cold.length > 0 && cold.every((x) => distance(x.i, i) <= v.draughtReach);
    const stale = open.some((x) => !x.c.draught && distance(x.i, i) <= v.draughtReach);
    const fresh = sides(i).every((j) => !v.cells[j]!.open);
    let value = rowOf(i) * 0.5 + (fresh ? 1 : 0) + rng() * 2.5;
    if (fits && !stale) value += 14;
    else if (fits) value += 6;
    if (c.show && c.show !== 'gas') value += WORTH[c.show] ?? 0;
    if (c.show === 'gas') value -= 8;
    const s = value - way.cost * 2.2;
    if (s > score) {
      score = s;
      best = way.first;
    }
  }
  return best >= 0 ? best : reachable[0]!.i;
}

/** Does the next sensible thing. False when the run is over (or there is none). */
export function botStep(dig: DigController, { rng, nerve = 12, stopAt = 15 }: BotOptions): 'mine' | 'relic' | 'choice' | null {
  const v = dig.view();
  const run = v.save.run;
  if (!run || v.phase === 'over' || v.phase === 'idle') return null;
  if (v.phase === 'relic') {
    const rank = (id: string): number => ['COMMON', 'RARE', 'EPIC'].indexOf(RELICS.find((r) => r.id === id)!.rarity);
    dig.pickRelic([...run.offer].sort((a, b) => rank(b) - rank(a))[0]!);
    return 'relic';
  }
  if (v.stairs !== null) {
    // finds lying close by are worth a swing or two while there are swings to spare
    if (run.swings > nerve + 8) {
      const near = v.cells.findIndex((c) => c.reach && c.hp <= 2 && !!c.show && c.show !== 'gas');
      if (near >= 0) {
        dig.mine(near);
        return 'mine';
      }
    }
    if (run.swings + 3 < nerve || run.floor >= stopAt) dig.bank();
    else dig.descend();
    return 'choice';
  }
  const cell = hunt(v, rng);
  if (cell < 0 || !dig.mine(cell)) throw new Error(`the dig is stuck on floor ${run.floor} (${COLS} wide)`);
  return 'mine';
}
