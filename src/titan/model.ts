/**
 * The Titans over a save: which rank of each can be fought, one fight at a time, what a win pays. The
 * engine hands over what a crack changed and pays the rewards; the fight itself is in fight.ts.
 */
import type { Reward } from '../shared/types';
import {
  type Phase, RANK_COIN_PERCENT, rankPrize, RANKS, SPOT_COUNT, STAR_FLAMES, STAR_GEMS, TITAN_WAKE, titanFor, TITANS,
} from './data';
import { createDuel, type DuelResult } from './duel';
import { createFight } from './fight';
import { lossAt, type StarKind, starBit, titanCode } from './save';
import type {
  DuelPaid, FightResult, TitanController, TitanDef, TitanDuel, TitanEntry, TitanFight, TitanMedal, TitanRank, TitanSave,
} from './types';

export interface TitanDeps {
  data(): TitanSave;
  /** Cracks made at a place. */
  cracks(tier: number): number;
  unlockedTier(): number;
  /** A fight is over and written down: pay, announce and save. */
  finish(tier: number, result: FightResult, newMedal: boolean, rewards: Reward[]): void;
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
}

export function createTitans(deps: TitanDeps): TitanModel {
  let current: TitanFight | TitanDuel | null = null;
  const reached = new Map<number, Phase>(); // how far the last lost duel got, by lossAt()
  let cracked = false; // since the game was loaded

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
      losses: [lost(1), lost(2), lost(3)],
      goOn: [on(1), on(2), on(3)],
    };
  }

  /** The save may have been wiped or replaced under the fight. */
  const stands = (tier: number, rank: TitanRank): boolean =>
    tier <= deps.unlockedTier() && missing(tier, rank) === 0 && beaten(tier) >= rank - 1;

  function settle(tier: number, result: FightResult): void {
    const { won, rank, score } = result;
    if (!stands(tier, rank)) return;
    const save = deps.data();
    const i = tier - 1;
    const newMedal = won && rank > beaten(tier);
    if (newMedal) save.medals[i] = rank;
    save.best[i] = Math.max(save.best[i] ?? 0, score);
    deps.finish(tier, result, newMedal, newMedal ? rankPrize(tier, rank).rewards : []);
  }

  function settleDuel(tier: number, r: DuelResult): DuelPaid | null {
    const { won, stage, counts } = r;
    if (!stands(tier, stage)) return null;
    const save = deps.data();
    const i = tier - 1;
    const n = lossAt(tier, stage);
    const wins = won && counts;
    const newMedal = wins && stage > beaten(tier);
    const newStars: StarKind[] = [];
    if (wins) {
      const earned: StarKind[] = ['win'];
      if (r.flames >= STAR_FLAMES) earned.push('flames');
      if (r.clean) earned.push('clean');
      for (const kind of earned) {
        const bit = starBit(stage, kind);
        if ((save.stars[i] ?? 0) & bit) continue;
        save.stars[i] = (save.stars[i] ?? 0) | bit;
        newStars.push(kind);
      }
      save.losses[n] = 0;
      save.best[i] = Math.max(save.best[i] ?? 0, r.score);
      reached.delete(n);
    } else if (!won) {
      save.losses[n] = Math.min(99, (save.losses[n] ?? 0) + 1);
      reached.set(n, r.reached);
    }
    if (newMedal) save.medals[i] = stage;
    const rewards = newMedal ? rankPrize(tier, stage).rewards : [];
    if (newStars.length > 0) {
      // One chip for all gems: the prize of stage 2 and the stars together.
      const amount = newStars.length * STAR_GEMS;
      const gems = rewards.find((x) => x.kind === 'gems');
      if (gems) gems.amount += amount;
      else rewards.push({ kind: 'gems', amount });
    }
    deps.finish(tier, {
      won, rank: stage, medal: wins ? stage : 0, score: r.score, perfect: r.perfect, good: r.good, glance: 0,
      miss: r.hurt, fooled: r.fooled,
    }, newMedal, rewards);
    return { newMedal, newStars, rewards };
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
    view: () => ({ titans: TITANS.map(entry), coinBonus: coinBonus() }),
    coinBonus,
    crack(tier) {
      const first = !cracked;
      cracked = true;
      for (const def of TITANS) {
        const rank = nextRank(def.tier);
        if (!rank || fights(def.tier) !== rank) continue;
        // The first crack after loading only ever announces the Titan it woke itself.
        if (first && (def.tier !== tier || deps.cracks(tier) !== TITAN_WAKE[rank - 1])) continue;
        if (announce(def.tier, rank)) return { tier: def.tier, rank };
      }
      return null;
    },
    begin(tier) {
      const def = titanFor(tier);
      const rank = def ? fights(tier) : null;
      if (!def || !rank) return null;
      const fight = createFight(def, tier, rank);
      const view = fight.view();
      let counted = false;
      const follow = (): void => {
        if (!counted && view.spots.length + view.spent.length > 0) {
          counted = true;
          const { attempts } = deps.data();
          attempts[tier - 1] = (attempts[tier - 1] ?? 0) + 1;
          // Whoever is fighting it needs no notice any more.
          announce(tier, rank);
        }
        if (!view.done) return;
        current = null;
        settle(tier, view.done);
      };
      // Only the fight begun last goes on: an abandoned one stands still and can no longer pay.
      const mine: TitanFight = {
        view: fight.view,
        update(dt) {
          if (current !== mine) return;
          fight.update(dt);
          follow();
        },
        tap(x, y, late) {
          if (current !== mine) return null;
          const hit = fight.tap(x, y, late);
          if (hit) follow();
          return hit;
        },
      };
      current = mine;
      return mine;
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
      let counted = false;
      let paid: DuelPaid | null = null;
      const follow = (): void => {
        // Leaving during the entrance is no attempt.
        if (!counted && view.act !== 'enter') {
          counted = true;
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

export const RANK_NAMES = ['', 'Rank I', 'Rank II', 'Rank III'] as const;

/** The headline and one line for the end of a fight. */
export function titanText(result: FightResult): { headline: string; line: string } {
  const { won, rank, perfect, good, glance, miss, fooled } = result;
  const taps = perfect + good + glance;
  if (won) {
    const line =
      miss === 0 && perfect === taps ? 'Flawless.'
        : miss === 0 ? 'You never missed a spot.'
        : fooled > 0 && miss === fooled ? (fooled === 1 ? 'Only a false spot fooled you.' : 'Only false spots fooled you.')
          : `${perfect} of ${taps} taps were Perfect.`;
    return { headline: `${RANK_NAMES[rank]} beaten`, line };
  }
  const line =
    fooled >= 3 ? 'Leave the false spots alone.'
      : miss * 2 >= SPOT_COUNT ? 'Tap each spot as its ring meets the edge.'
        : 'Perfect taps break it fastest.';
  return { headline: 'The Titan holds', line };
}
