/**
 * Gold Fever as a frenzy: no needle, every tap is a strike, gold rocks pour in.
 *
 * The pay, in "Perfect cracks" (what a Perfect usually pays right now, luck and streak included): a small rock is 0.22 on
 * average and a tap on the giant 0.125, so 22 rocks and 8 taps make 22 x 0.22 + 8 x 0.125 = 5.8.
 * Past 24 rocks and 12 giant taps the rest pay less, and nothing takes a fever past 12. All of it grows
 * with the length of the fever, so a longer one is worth having.
 */
import type { FrenzyRock, FrenzyView } from '../shared/types';
import { FEVER_DURATION, FEVER_ROCKS_PER_GEM } from './balance';

export interface FrenzyDeps {
  rng: () => number;
  duration: number;
  /** What one normal Perfect crack pays right now. */
  worth: number;
  best: number;
  tier: number;
}

export interface FrenzyHit {
  id: number;
  broke: boolean;
  giant: boolean;
  coins: number;
  total: number;
}

/** What the stage shows on top of the shared view. */
export interface FrenzyShow extends FrenzyView {
  phase: 'rush' | 'giant' | 'total';
  /** Seconds since the phase began. */
  phaseAge: number;
  /** Rocks broken in a row without a pause. */
  chain: number;
  /** Found among the gold, shown and paid with the total. */
  gems: number;
  /** Taps the giant has taken. */
  giantHits: number;
}

export interface Frenzy {
  update(dt: number): void;
  /** A strike without a place (the CRACK button, the keyboard): hits the front-most rock. */
  tap(): FrenzyHit | null;
  /** A strike on the stage, in rock units. */
  tapAt(u: number, v: number): FrenzyHit | null;
  view(): FrenzyShow;
  done(): boolean;
}

export const ROCK_PAY = 0.22;
export const GIANT_TAP_PAY = 0.125;
export const FULL_PAY_ROCKS = 24;
export const FULL_PAY_TAPS = 12;
export const LATE_SHARE = 0.35;
export const PAY_CAP = 12;
/** The giant takes the last of the clock, and the clock runs slower for it. */
export const GIANT_TIME = 1.2;
const GIANT_RATE = 0.6;
/** The total counts up for this long, then is held up. */
export const COUNT_TIME = 1.2;
export const TOTAL_TIME = 2;
/** A longer pause between two breaks ends the chain. */
const CHAIN_GAP = 0.6;
/** Where the front and the back row lie at rest. */
export const FRONT_V = 0.35;
export const BACK_V = -0.27;
/** Broken rocks and the drops that replace them. */
const SLOTS = [
  { u: 0, v: FRONT_V, r: 0.64 },
  { u: -1.34, v: FRONT_V, r: 0.62 },
  { u: 1.34, v: FRONT_V, r: 0.62 },
  { u: -0.69, v: BACK_V, r: 0.54 },
  { u: 0.69, v: BACK_V, r: 0.54 },
] as const;
const DROP_FROM = 2.1;
const GRAVITY_TIME = 0.24;
/** A finger is not a needle: a tap this much outside a rock still counts. */
const REACH = 1.3;

/** Seconds a drop takes; a chain hurries it. */
export const dropTime = (chain: number): number => GRAVITY_TIME * (1 - 0.45 * Math.min(1, chain / 12));

const weigh = (roll: number): number => (roll < 0.6 ? 1 : roll < 0.9 ? 2 : 3);

export function createFrenzy({ rng, duration, worth, best }: FrenzyDeps): Frenzy {
  const long = duration / FEVER_DURATION;
  const pool: FrenzyRock[] = SLOTS.map(() => ({ id: 0, u: 0, v: 0, r: 0, hits: 0, hitsNeeded: 1, age: 0, giant: false }));
  /** Seconds until each slot's rock has landed (below 0: how long it has lain there). */
  const air = SLOTS.map((_, i) => 0.1 + i * 0.09);
  const fall = SLOTS.map(() => GRAVITY_TIME);
  const lying: FrenzyRock[] = [];
  const show: FrenzyShow = {
    timeLeft: duration, duration, total: 0, count: 0, best, rocks: lying, phase: 'rush', phaseAge: 0, chain: 0, gems: 0, giantHits: 0,
  };
  let nextId = 1;
  let earned = 0;
  let sinceBreak = 9;

  function drop(i: number, wait: number): void {
    const slot = SLOTS[i]!;
    const rock = pool[i]!;
    rock.id = nextId++;
    rock.u = slot.u + (rng() - 0.5) * 0.14;
    rock.r = slot.r;
    rock.hits = 0;
    rock.hitsNeeded = weigh(rng());
    rock.age = -wait;
    rock.giant = false;
    fall[i] = dropTime(show.chain);
    air[i] = wait + fall[i]!;
    place(i);
    lying.push(rock);
  }

  /** Where a falling rock is, and the small hop as it lands. */
  function place(i: number): void {
    const left = air[i]!;
    const time = fall[i]!;
    const rest = SLOTS[i]!.v;
    if (left > 0) {
      const k = Math.min(1, left / time);
      pool[i]!.v = rest - DROP_FROM * (1 - (1 - k) ** 2);
    } else pool[i]!.v = rest - (left > -0.12 ? Math.sin((-left / 0.12) * Math.PI) * 0.09 : 0);
  }

  function pay(share: number): number {
    const before = Math.floor(earned);
    earned = Math.min(PAY_CAP * long * worth, earned + share * worth);
    show.total = Math.floor(earned);
    return show.total - before;
  }

  function strike(rock: FrenzyRock): FrenzyHit {
    rock.hits++;
    if (rock.giant) {
      show.giantHits = rock.hits;
      const coins = pay(GIANT_TAP_PAY * (rock.hits <= FULL_PAY_TAPS ? 1 : LATE_SHARE));
      return { id: rock.id, broke: false, giant: true, coins, total: show.total };
    }
    const broke = rock.hits >= rock.hitsNeeded;
    let coins = 0;
    if (broke) {
      show.chain = sinceBreak <= CHAIN_GAP ? show.chain + 1 : 1;
      sinceBreak = 0;
      show.count++;
      show.gems = Math.floor(show.count / FEVER_ROCKS_PER_GEM);
      // the tough ones pay a little more, and it evens out at the average of one and a half hits
      coins = pay(ROCK_PAY * (0.7 + 0.2 * rock.hitsNeeded) * (show.count <= FULL_PAY_ROCKS * long ? 1 : LATE_SHARE));
      lying.splice(lying.indexOf(rock), 1);
    }
    const id = rock.id;
    if (broke) drop(pool.indexOf(rock), 0.02);
    return { id, broke, giant: false, coins, total: show.total };
  }

  const inReach = (rock: FrenzyRock): boolean => rock.giant || rock.v > -1;

  /** In front, then nearly broken, then the oldest: a thumb on CRACK finishes what it starts. */
  function frontmost(): FrenzyRock | null {
    let pick: FrenzyRock | null = null;
    for (const r of lying) {
      if (!inReach(r)) continue;
      if (!pick || r.hits > pick.hits || (r.hits === pick.hits && (r.r > pick.r + 0.05 || (r.r > pick.r - 0.05 && r.id < pick.id)))) pick = r;
    }
    return pick;
  }

  function enter(phase: FrenzyShow['phase']): void {
    show.phase = phase;
    show.phaseAge = 0;
    show.chain = 0;
    lying.length = 0;
  }

  for (let i = 0; i < SLOTS.length; i++) drop(i, 0.15 + i * 0.08);

  return {
    update(dt) {
      show.phaseAge += dt;
      if (show.phase === 'total') return;
      show.timeLeft = Math.max(0, show.timeLeft - dt * (show.phase === 'giant' ? GIANT_RATE : 1));
      sinceBreak += dt;
      if (sinceBreak > CHAIN_GAP) show.chain = 0;
      if (show.phase === 'giant') {
        const giant = lying[0]!;
        giant.age += dt;
        const k = Math.max(0, 1 - giant.age / 0.22);
        giant.v = -2.4 * (1 - (1 - k) ** 2);
        if (show.timeLeft <= 0) enter('total');
        return;
      }
      for (let i = 0; i < SLOTS.length; i++) {
        air[i] = air[i]! - dt;
        pool[i]!.age += dt;
        place(i);
      }
      if (show.timeLeft > GIANT_TIME) return;
      enter('giant');
      const giant = pool[0]!;
      giant.id = nextId++;
      giant.u = 0;
      giant.v = -2.5;
      giant.r = 1;
      giant.hits = giant.age = 0;
      giant.hitsNeeded = FULL_PAY_TAPS;
      giant.giant = true;
      lying.push(giant);
    },

    tap() {
      const rock = frontmost();
      return rock && strike(rock);
    },

    tapAt(u, v) {
      let near = Infinity;
      let pick: FrenzyRock | null = null;
      for (const r of lying) {
        const d = Math.hypot(r.u - u, r.v - v) / r.r;
        if (inReach(r) && d < REACH && d < near) {
          near = d;
          pick = r;
        }
      }
      pick ??= frontmost();
      return pick && strike(pick);
    },

    view: () => show,
    done: () => show.phase === 'total' && show.phaseAge >= TOTAL_TIME,
  };
}
