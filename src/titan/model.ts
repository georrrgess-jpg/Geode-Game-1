/**
 * The Titans over a save: which rank of each can be fought, one fight at a time, what a win pays. The
 * engine hands over what a crack changed and pays the rewards; the duel itself is in duel.ts.
 */
import type { Reward } from '../shared/types';
import {
  minuteCoins, type Phase, RANK_COIN_PERCENT, rankPrize, RANKS, REPLAY_MINUTES, REPLAYS_PAID, RESTLESS_MINUTES, STAR_FLAMES, STAR_GEMS,
  STAR_PRIZES, TITAN_WAKE, titanFor, TITANS,
} from './data';
import { createDuel, type DuelResult } from './duel';
import { markOf, marksWon, recordTime, timeOf } from './records';
import { lossAt, type StarKind, starBit, starCount, titanCode } from './save';
import type {
  DuelPaid, FightResult, RestlessView, TitanController, TitanDef, TitanDuel, TitanEntry, TitanMedal, TitanRank, TitanSave, TitanView,
} from './types';

export interface TitanDeps {
  data(): TitanSave;
  /** Cracks made at a place. */
  cracks(tier: number): number;
  unlockedTier(): number;
  /** The player's local day, as 2026-01-31, or '' if the clock cannot be read. */
  today(): string;
  /** A fight is over and written down: pay, announce and save. */
  finish(tier: number, result: FightResult, newMedal: boolean, rewards: Reward[]): void;
  /** The chest for the stars is taken by hand: pay, announce and save. */
  chest(rewards: Reward[]): void;
}

export interface TitanWoke {
  tier: number;
  rank: TitanRank;
}

export interface TitanModel extends TitanController {
  /** One crack at a place has been counted. The rank to announce, if any. */
  crack(tier: number): TitanWoke | null;
  /** 0.05 for every rank II and rank III beaten. */
  coinBonus(): number;
  /** Another save lies under it now: nothing the last game did is remembered. */
  reset(): void;
}

/** A clock set back by more than a trip across the world starts a new day after all. */
const CLOCK_SLACK_MS = 2 * 86_400_000;
const dayNumber = (day: string): number => Math.round(Date.parse(day) / 86_400_000);
/** Days in a row land far apart. */
const scatter = (n: number): number => {
  const x = Math.imul(n ^ (n >>> 7), 0x9e3779b1) >>> 0;
  return (x ^ (x >>> 15)) >>> 0;
};
const addTo = (rewards: Reward[], more: Reward): void => {
  const same = rewards.find((x) => x.kind === more.kind);
  if (same) same.amount += more.amount;
  else rewards.push(more);
};

export function createTitans(deps: TitanDeps): TitanModel {
  let current: TitanDuel | null = null;
  const reached = new Map<number, Phase>(); // how far the last lost duel got, by lossAt()
  let cracked = false; // since the game was loaded
  let saves = 0; // counts the saves that lay under it

  const beaten = (tier: number): TitanMedal => (deps.data().medals[tier - 1] ?? 0) as TitanMedal;
  const nextRank = (tier: number): TitanRank | null => RANKS[beaten(tier)] ?? null;

  /** Cracks still missing for a rank, whether or not the one before it is beaten. */
  const missing = (tier: number, rank: TitanRank): number =>
    Math.max(0, TITAN_WAKE[rank - 1]! - deps.cracks(tier));

  /** The rank a fight would be at now. */
  function fights(tier: number): TitanRank | null {
    if (tier > deps.unlockedTier()) return null;
    const next = nextRank(tier);
    if (next && missing(tier, next) === 0) return next;
    return RANKS[beaten(tier) - 1] ?? null;
  }

  function coinBonus(): number {
    let ranks = 0;
    for (const { tier } of TITANS) ranks += Math.max(0, beaten(tier) - 1);
    return (ranks * RANK_COIN_PERCENT) / 100;
  }

  function entry(def: TitanDef): TitanEntry {
    const { tier } = def;
    const save = deps.data();
    const rank = beaten(tier);
    const next = nextRank(tier);
    const at = fights(tier);
    const { losses } = save;
    const lost = (stage: TitanRank): number => losses[lossAt(tier, stage)] ?? 0;
    const on = (stage: TitanRank): Phase => reached.get(lossAt(tier, stage)) ?? 0;
    return {
      tier, def,
      state: tier > deps.unlockedTier() ? 'hidden' : at ? 'awake' : 'asleep',
      rank, medal: rank, nextRank: next,
      cracksToWake: next ? missing(tier, next) : 0,
      fights: at,
      best: save.best[tier - 1] ?? 0,
      attempts: save.attempts[tier - 1] ?? 0,
      trophy: rank === 3,
      stars: save.stars[tier - 1] ?? 0,
      times: [timeOf(save.times, tier, 1), timeOf(save.times, tier, 2), timeOf(save.times, tier, 3)],
      losses: [lost(1), lost(2), lost(3)],
      goOn: [on(1), on(2), on(3)],
    };
  }

  const starsAll = (): number => TITANS.reduce((n, t) => n + starCount(deps.data().stars[t.tier - 1] ?? 0), 0);
  const chestWaits = (): boolean => !deps.data().starChest && starsAll() >= STAR_PRIZES[0];
  const newest = (): number => deps.unlockedTier();

  /**
   * Today's restless Titan: one of those awake, never the one before it. Reading it changes nothing; a crack or a
   * fight writes it down, and then one that wakes during the day changes nothing either. Null on a clock that
   * cannot be read.
   */
  function todays(): Pick<TitanSave, 'restlessDay' | 'restlessTier' | 'restlessPaid' | 'replays'> | null {
    const { restlessDay: last, restlessTier: before, restlessPaid, replays } = deps.data();
    const day = deps.today();
    if (!day) return null;
    const fresh = last === '' || day > last || Date.parse(last) - Date.parse(day) > CLOCK_SLACK_MS;
    if (!fresh && before && fights(before)) return { restlessDay: last, restlessTier: before, restlessPaid, replays };
    const awake = TITANS.map((t) => t.tier).filter((tier) => fights(tier) !== null);
    const pool = awake.length > 1 ? awake.filter((tier) => tier !== before) : awake;
    const restlessDay = fresh ? day : last;
    const restlessTier = pool[scatter(dayNumber(restlessDay)) % pool.length];
    return restlessTier ? { restlessDay, restlessTier, restlessPaid: fresh ? 0 : restlessPaid, replays: fresh ? 0 : replays } : null;
  }
  function keepToday(): boolean {
    const now = todays();
    if (now) Object.assign(deps.data(), now);
    return !!now;
  }
  function restless(): RestlessView | null {
    const now = todays();
    return now && { tier: now.restlessTier, done: now.restlessPaid > 0, coins: minuteCoins(RESTLESS_MINUTES, newest()).amount };
  }

  const replay = (): TitanView['replay'] => ({
    coins: minuteCoins(REPLAY_MINUTES, newest()).amount, left: Math.max(0, REPLAYS_PAID - (todays()?.replays ?? 0)),
  });

  /** The save may have been wiped or replaced under the fight. */
  const stands = (tier: number, rank: TitanRank): boolean =>
    tier <= deps.unlockedTier() && missing(tier, rank) === 0 && beaten(tier) >= rank - 1;

  function settleDuel(tier: number, r: DuelResult): DuelPaid | null {
    const { won, stage, counts } = r;
    if (!stands(tier, stage)) return null;
    const save = deps.data();
    const i = tier - 1;
    const n = lossAt(tier, stage);
    const newMedal = won && stage > beaten(tier);
    const newStars: StarKind[] = [];
    let record: DuelPaid['record'] = null;
    // A win that went on from a later phase is a win; only stars, and the score, need a whole duel.
    if (won) {
      save.losses[n] = 0;
      reached.delete(n);
    } else {
      save.losses[n] = Math.min(99, (save.losses[n] ?? 0) + 1);
      reached.set(n, r.reached);
    }
    if (won && counts) {
      const earned: StarKind[] = ['win'];
      if (r.flames >= STAR_FLAMES) earned.push('flames');
      if (r.clean) earned.push('clean');
      for (const kind of earned) {
        const bit = starBit(stage, kind);
        if ((save.stars[i] ?? 0) & bit) continue;
        save.stars[i] = (save.stars[i] ?? 0) | bit;
        newStars.push(kind);
      }
      save.best[i] = Math.max(save.best[i] ?? 0, r.score);
      const time = recordTime(r);
      const before = timeOf(save.times, tier, stage);
      const isBest = !before || time < before;
      if (isBest) save.times[n] = time;
      record = { time, mark: markOf(tier, stage, time), before, isBest };
    }
    const today = won && keepToday();
    if (newMedal) save.medals[i] = stage;
    const rewards = newMedal ? rankPrize(tier, stage).rewards : [];
    if (newStars.length > 0) {
      // One chip for all gems: the prize of stage 2 and the stars together.
      addTo(rewards, { kind: 'gems', amount: newStars.length * STAR_GEMS });
    }
    let calm = false; // it brought today's coins of the restless one
    let dry = false;
    if (today) {
      if (tier === save.restlessTier && !save.restlessPaid) {
        save.restlessPaid = 1;
        calm = true;
        addTo(rewards, minuteCoins(RESTLESS_MINUTES, newest()));
      } else if (!newMedal) {
        dry = save.replays >= REPLAYS_PAID;
        if (!dry) {
          save.replays++;
          addTo(rewards, minuteCoins(REPLAY_MINUTES, newest()));
        }
      }
    }
    if (won && chestWaits()) {
      save.starChest = 1;
      rewards.push({ kind: 'chest', amount: 1 });
    }
    deps.finish(tier, {
      won, rank: stage, medal: won ? stage : 0, score: r.score, perfect: r.perfect, good: r.good, hurt: r.hurt, fooled: r.fooled,
    }, newMedal, rewards);
    return { newMedal, newStars, rewards, restless: calm, record, dry };
  }

  /** True the first time only. */
  function announce(tier: number, rank: TitanRank): boolean {
    const { woken } = deps.data();
    const code = titanCode(tier, rank);
    if (woken.includes(code)) return false;
    woken.push(code);
    return true;
  }

  return {
    view: () => ({
      titans: TITANS.map(entry), coinBonus: coinBonus(), stars: starsAll(), chestWaits: chestWaits(), restless: restless(),
      replay: replay(), marks: [marksWon(deps.data().times, 1), marksWon(deps.data().times, 2), marksWon(deps.data().times, 3)],
    }),
    takeChest() {
      if (!chestWaits()) return false;
      deps.data().starChest = 1;
      deps.chest([{ kind: 'chest', amount: 1 }]);
      return true;
    },
    coinBonus,
    reset() {
      reached.clear();
      cracked = false;
      saves++;
    },
    crack(tier) {
      const first = !cracked;
      cracked = true;
      keepToday();
      for (const def of TITANS) {
        const rank = nextRank(def.tier);
        if (!rank || fights(def.tier) !== rank) continue;
        // The first crack after loading only ever announces the Titan it woke itself.
        if (first && (def.tier !== tier || deps.cracks(tier) !== TITAN_WAKE[rank - 1])) continue;
        if (announce(def.tier, rank)) return { tier: def.tier, rank };
      }
      return null;
    },
    beginDuel(tier, options = {}) {
      const at = titanFor(tier) ? fights(tier) : null;
      const stage = options.stage ?? at;
      if (!at || !stage || !stands(tier, stage)) return null;
      const { attempts } = deps.data();
      const go = reached.get(lossAt(tier, stage)) ?? 0;
      const from = Math.min(options.from ?? 0, go) as Phase;
      const duel = createDuel({
        tier, stage, attempt: attempts[tier - 1] ?? 0, from, slower: options.slower, spots: options.spots,
      });
      const view = duel.view();
      const born = saves;
      let counted = false;
      let paid: DuelPaid | null = null;
      const follow = (): void => {
        // Begun over another save: it plays to its end, but counts and pays nothing here.
        if (born !== saves) return;
        // Leaving during the entrance is no attempt.
        if (!counted && view.act !== 'enter') {
          counted = true;
          keepToday();
          const { attempts: tries } = deps.data();
          tries[tier - 1] = (tries[tier - 1] ?? 0) + 1;
          announce(tier, stage);
        }
        if (!view.done) return;
        current = null;
        paid = settleDuel(tier, view.done);
      };
      const mine: TitanDuel = {
        view: duel.view,
        paid: () => paid,
        update(dt) {
          if (current !== mine) return;
          duel.update(dt);
          follow();
        },
        press: (when, target) => answer(() => duel.press(when, target)),
        release: (when) => answer(() => duel.release(when)),
        swipe: (dir, when) => answer(() => duel.swipe(dir, when)),
      };
      const answer = <T>(go: () => T | null): T | null => {
        if (current !== mine) return null;
        const word = go();
        if (view.done) follow();
        return word;
      };
      current = mine;
      return mine;
    },
  };
}

export const RANK_NAMES = ['', 'Stage 1', 'Stage 2', 'Stage 3'] as const;
