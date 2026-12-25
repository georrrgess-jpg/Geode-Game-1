/**
 * Place rules: now and then an ordinary rock asks for something other than the middle of the green.
 * A rule never takes anything away. Its prize is paid on top, and only for a mark the meter really
 * showed, so a game that runs without a stage earns exactly what it earned before.
 */
import type { ActiveGeode, HitGrade, Zones } from '../shared/types';

export type PlaceRule = 'seam' | 'charged' | 'sealed' | 'shower' | 'tidal';

export interface RuleDef {
  name: string;
  /** One line under the name, for as long as the rock waits. */
  line: string;
  /** First place it turns up in. */
  place: number;
  /** The colour of its mark, its shell and its name plate. */
  hue: string;
}

/** What a hit on the mark pays: half as much again. */
export const MARK_PAY = 1.5;
/** The seal pays less with every step, while its mark grows. */
export const SEAL_PAY = [2, 1.6, 1.3] as const;
const SEAL_WIDTH = [0.42, 0.7, 1] as const;
/** Passes of the needle between two steps of the seal. */
const SEAL_PASSES = 2;

export const RULES: Record<PlaceRule, RuleDef> = {
  seam: { name: 'Seam rock', line: `Hit the pink mark: ×${MARK_PAY}`, place: 2, hue: '#ff7ad2' },
  charged: { name: 'Charged rock', line: `Strike when they meet: ×${MARK_PAY}`, place: 5, hue: '#74d8ff' },
  sealed: { name: 'Sealed rock', line: `Strike early: up to ×${SEAL_PAY[0]}`, place: 7, hue: '#ffcf4a' },
  shower: { name: 'Star shower', line: 'Break it, catch the stars', place: 8, hue: '#ffe25a' },
  tidal: { name: 'Tidal rock', line: `Hit green under water: ×${MARK_PAY}`, place: 9, hue: '#5fe0ff' },
};
const ORDER = Object.keys(RULES) as PlaceRule[];

/** Share of ordinary rocks that carry a rule at its home place, and at each later one. */
export const HOME_SHARE = 0.14;
export const LATER_SHARE = 0.06;

/** How far out a star can fly, in the units of `starAt`. */
export const STAR_REACH = 1.46;
/** Star pieces of a shower: how many, how long they hang in the air, and what each pays of a crack. */
export const STARS_MIN = 3;
export const STARS_MAX = 5;
export const STAR_WAIT = 0.55;
export const STAR_LIFE = 2.3;
const STAR_GAP = 0.13;
export const STAR_PAY = 0.02;
export const SHOWER_TIME = STAR_WAIT + STAR_LIFE + STAR_GAP * (STARS_MAX - 1);

/** A number of its own from a rock's seed: the game's dice are never touched. */
export function ruleDraw(seed: number, salt: number): number {
  let h = Math.imul(seed ^ Math.imul(salt + 77, 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 0x1_0000_0000;
}

type Rock = Pick<ActiveGeode, 'seed' | 'tier' | 'trait' | 'pattern' | 'isMega' | 'isGolden'>;

export const ordinary = (rock: Rock): boolean => !rock.trait && !rock.isMega && !rock.isGolden && rock.pattern === 'plain';

/** The rule of a rock, from its seed alone. `fresh`: the place's own rule has never been seen, so it comes now. */
export function rollRule(rock: Rock, fresh: (rule: PlaceRule) => boolean = () => false): PlaceRule | null {
  if (!ordinary(rock)) return null;
  let roll = ruleDraw(rock.seed, 1);
  for (const id of ORDER) {
    if (RULES[id].place === rock.tier && fresh(id)) return id;
  }
  for (const id of ORDER) {
    const home = RULES[id].place;
    if (rock.tier < home) continue;
    roll -= rock.tier === home ? HOME_SHARE : LATER_SHARE;
    if (roll < 0) return id;
  }
  return null;
}

/** The seam's mark: a narrow window on the amber, clear of the green. A near miss is still a Good hit. */
export function seamAt(seed: number, z: Zones): number {
  const side = ruleDraw(seed, 2) < 0.5 ? -1 : 1;
  return 0.5 + side * (z.perfectHalf + z.goodHalf) / 2;
}
export const seamHalf = (z: Zones): number => Math.max(0.026, Math.min(0.046, (z.goodHalf - z.perfectHalf) / 2 - 0.012));

/** Where needle and spark meet on this pass: another spot every time, always inside the band that counts. */
export const meetingAt = (seed: number, pass: number, z: Zones): number =>
  0.5 + (ruleDraw(seed, 40 + pass) * 2 - 1) * z.goodHalf * 0.62;
export const sparkHalf = (z: Zones): number => Math.max(0.042, Math.min(0.07, z.perfectHalf * 0.62));
/** The spark runs toward the needle, a little slower than it. */
const SPARK_RUN = 0.9;

export const sealStep = (pass: number): number => Math.min(SEAL_PAY.length, Math.floor(pass / SEAL_PASSES));

/** Where a star piece is, in rock radii from the rock's centre. False before its start and after its end. */
export function starAt(seed: number, i: number, n: number, t: number, out: { u: number; v: number; k: number }): boolean {
  const k = (t - STAR_WAIT - i * STAR_GAP) / STAR_LIFE;
  out.k = k;
  if (k < 0 || k > 1) return false;
  // fanned out evenly, so no two pieces ever hide behind one another
  const lane = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
  const wide = 1.36 + 0.1 * ruleDraw(seed, 20 + i);
  // every other piece hangs lower, so neighbours stay clear of one another on a small phone too
  const high = 1.02 - 0.3 * Math.abs(lane) - (i % 2 ? 0.42 : 0) + 0.1 * ruleDraw(seed, 30 + i);
  // quick out of the rock, a long hang at the top, then down
  const go = 1 - (1 - Math.min(1, k / 0.45)) ** 3;
  out.u = lane * wide * go;
  out.v = -high * go + 1.5 * Math.max(0, k - 0.62) ** 2 * 6;
  return true;
}

// ---------------------------------------------------------------- what the stage has shown

let drawnFor = -1;
/** The meter has painted this rock's mark. A prize is only ever paid for a mark that was in sight. */
export function ruleShown(rockId: number): void {
  drawnFor = rockId;
}

let rigged: PlaceRule | null = null;
/** The next rock gets this rule (tests). */
export function rigRule(rule: PlaceRule): void {
  rigged = rule;
}

export interface Shower {
  seed: number;
  n: number;
  /** Seconds since the shell opened, or -1 while there is no shower. */
  t: number;
  /** Set by the stage as a piece is tapped; the engine pays for it on its next step. */
  caught: boolean[];
  /** Pieces paid so far, and the time of the last one. */
  got: number;
  coins: number;
  full: boolean;
}

export interface RuleView {
  /** The rule of the rock on the bench, or null for an ordinary one. */
  id: PlaceRule | null;
  /** Middle and half-width of the mark on the meter; half is 0 when there is none. */
  center: number;
  half: number;
  /** Where the spark is, 0..1, or -1. */
  spark: number;
  /** What the mark pays right now. */
  pay: number;
  /** Step of the seal, 0 to 3. */
  step: number;
  /** Passes of the needle since the rock came. */
  pass: number;
  /** Null until the strike; then whether it was on the mark. */
  hit: boolean | null;
  /** What was hit, where, and what it paid: kept until the next rock, for the burst. */
  won: { id: PlaceRule; at: number; pay: number };
  /** The player has never hit this rule's mark: the stage points at it. */
  first: boolean;
  shower: Shower;
}

export interface RuleHost {
  /** What an ordinary crack pays right now. */
  worth(): number;
  pay(coins: number, gems: number): void;
  knows(tip: string): boolean;
  learn(tip: string): void;
}

const smooth = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/** Keeps the rule of the waiting rock and the stars in the air. The engine owns one. */
export function createPlaceRules(host: RuleHost) {
  const shower: Shower = { seed: 0, n: 0, t: -1, caught: [], got: 0, coins: 0, full: false };
  const view: RuleView = {
    id: null, center: 0.5, half: 0, spark: -1, pay: 1, step: 0, pass: 0, hit: null, first: false, shower,
    won: { id: 'seam', at: 0.5, pay: 1 },
  };
  let rock = -1;
  let seed = 0;
  let rule: PlaceRule | null = null;
  let half = -1; // which half of its swing the needle was in
  let phase = 0;

  const seenTip = (id: PlaceRule): string => `seen-rule-${id}`;
  const doneTip = (id: PlaceRule): string => `rule-${id}`;
  const live = (): boolean => rock >= 0 && drawnFor === rock;

  function take(geode: ActiveGeode, next: PlaceRule | null): void {
    rock = geode.id;
    seed = geode.seed;
    rule = next;
    half = -1;
    view.pass = view.step = 0;
    view.hit = null;
    view.first = rule !== null && !host.knows(doneTip(rule));
  }

  return {
    /** A new rock on the bench. `open` is false in the lesson, in Gold Fever and for the first rock of a visit. */
    spawn(geode: ActiveGeode, open: boolean): void {
      take(geode, open ? rollRule(geode, (id) => !host.knows(seenTip(id))) : null);
    },

    /** The needle has moved: counts its passes. */
    sweep(needlePhase: number): void {
      phase = needlePhase - Math.floor(needlePhase);
      const now = phase < 0.5 ? 0 : 1;
      if (half >= 0 && now !== half) view.pass++;
      half = now;
    },

    /** Lets the stars fly on and pays for the pieces the stage caught. */
    step(dt: number): void {
      if (shower.t < 0) return;
      shower.t += dt;
      let paid = 0;
      for (let i = 0; i < shower.n; i++) if (shower.caught[i]) paid++;
      for (; shower.got < paid; shower.got++) {
        shower.full = shower.got + 1 === shower.n;
        host.pay(shower.coins, shower.full ? 1 : 0);
        if (shower.full) host.learn(doneTip('shower'));
      }
      if (shower.t > SHOWER_TIME + 0.6) shower.t = -1;
    },

    /** The view for this frame. A rock the tests put on the bench takes the rigged rule. */
    sync(geode: ActiveGeode, z: Zones, waiting: boolean): RuleView {
      if (geode.id !== rock) {
        take(geode, ordinary(geode) ? rigged : null);
        rigged = null;
      }
      const v = view;
      v.id = waiting && rule && ordinary(geode) ? rule : null;
      v.half = 0;
      v.spark = -1;
      v.pay = 1;
      switch (v.id) {
        case 'seam':
          v.center = seamAt(seed, z);
          v.half = seamHalf(z);
          v.pay = MARK_PAY;
          break;
        case 'charged': {
          // the next meeting spot is settled long before the needle gets there
          const into = phase < 0.5 ? phase * 2 : phase * 2 - 1;
          const to = meetingAt(seed, v.pass, z);
          const from = v.pass > 0 ? meetingAt(seed, v.pass - 1, z) : to;
          const needle = phase < 0.5 ? phase * 2 : 2 - phase * 2;
          v.center = from + (to - from) * smooth(into / 0.16);
          v.half = sparkHalf(z);
          v.spark = Math.max(0, Math.min(1, v.center + (v.center - needle) * SPARK_RUN));
          v.pay = MARK_PAY;
          break;
        }
        case 'sealed':
          v.step = sealStep(v.pass);
          v.center = 0.5;
          if (v.step < SEAL_PAY.length) {
            v.half = z.perfectHalf * SEAL_WIDTH[v.step]!;
            v.pay = SEAL_PAY[v.step]!;
          }
          break;
        case 'tidal': {
          // the water stands over one half of the green, and changes sides with every pass
          const side = v.pass % 2 === (ruleDraw(seed, 3) < 0.5 ? 0 : 1) ? 1 : -1;
          v.half = z.perfectHalf / 2;
          v.center = 0.5 + side * v.half;
          v.pay = MARK_PAY;
          break;
        }
      }
      return v;
    },

    /** The strike. On the mark it counts as Perfect at least; everywhere else the grade is what it always was. */
    strike(needle: number, grade: HitGrade): HitGrade {
      if (!rule || !live()) return grade;
      host.learn(seenTip(rule));
      if (rule === 'shower') return grade;
      view.hit = view.half > 0 && Math.abs(needle - view.center) <= view.half;
      if (!view.hit) return grade;
      view.won.id = rule;
      view.won.at = view.center;
      view.won.pay = view.pay;
      host.learn(doneTip(rule));
      return grade === 'JACKPOT' ? grade : 'PERFECT';
    },

    /** What the crack pays on top: 1 unless the mark was hit. */
    bonus: (): number => (view.hit === true && live() ? view.won.pay : 1),

    /** The shell has opened: a star shower lets its pieces go. */
    opened(): void {
      if (rule !== 'shower' || !live()) return;
      shower.seed = seed;
      shower.n = STARS_MIN + Math.floor(ruleDraw(seed, 4) * (STARS_MAX - STARS_MIN + 1));
      shower.t = 0;
      shower.got = 0;
      shower.full = false;
      shower.coins = Math.max(1, Math.round(host.worth() * STAR_PAY));
      for (let i = 0; i < STARS_MAX; i++) shower.caught[i] = false;
    },
  };
}
