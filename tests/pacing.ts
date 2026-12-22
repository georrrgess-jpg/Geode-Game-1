/**
 * A simulated active player on the real engine, used by pacing.test.ts to guard the economy
 * targets of docs/DESIGN_V3.md. The player aims at the bar centre with some spread, claims
 * everything, saves up for the next place and buys upgrades that are cheap next to it.
 */
import { HAMMERS } from '../src/data/catalog';
import * as B from '../src/game/balance';
import { createEngine } from '../src/game/engine';
import { createStorage } from '../src/save/storage';
import type { GameEvent } from '../src/shared/types';

export interface SimOptions {
  hours: number;
  /** Spread of the player's aim on the bar (average 0.11, skilled 0.06). */
  aim?: number;
  /** An upgrade is bought when it costs at most this share of the next place. */
  thrift?: number;
  seed?: number;
}

export interface SimReport {
  /** Minutes of play at which each place (2..8) was unlocked. */
  tierAt: Record<number, number>;
  lifetimeAtTier: Record<number, number>;
  levelAt: Record<number, number>;
  hammerAt: Record<string, number>;
  first5: { upgrades: number; level: number };
  /** Longest wait (min) after minute 5 for an upgrade, level, goal or chest. */
  longestLull: number;
  /** Longest stretch (min) in which nothing was bought and nothing could be. */
  longestBroke: number;
  brokeEndedAt: number;
  gemsBy: Record<string, number>;
  cracks: number;
  mythics: number;
  goldens: number;
  chests: number;
  goals: number;
  gemsEarned: number;
  shardsWhenEligible: number;
  shardsAtEnd: number;
  /** Shards a first prestige would give at hour ten. */
  shardsAtHour10: number;
  end: { level: number; power: number; fortune: number; buddy: number; tier: number; coins: number; lifetime: number };
}

export function simulate({ hours, aim = 0.11, thrift = 0.08, seed = 12345 }: SimOptions): SimReport {
  let state = seed;
  const rng = (): number => (state = (state * 16807) % 2147483647) / 2147483647;
  const gauss = (): number => Math.sqrt(-2 * Math.log(rng())) * Math.cos(2 * Math.PI * rng());
  let clock = 1_750_000_000_000;
  let memory: string | null = null;
  const storage = createStorage({
    getItem: () => memory,
    setItem: (_k, v) => void (memory = v),
    removeItem: () => void (memory = null),
  });
  const engine = createEngine({ storage, rng, now: () => clock });
  engine.setTutorial(B.TUTORIAL_DONE);

  let t = 0;
  let lastWorth = 0;
  let lastAffordable = 0;
  const minutes = (): number => t / 60;
  const report: SimReport = {
    tierAt: {}, lifetimeAtTier: {}, levelAt: {}, hammerAt: {}, first5: { upgrades: 0, level: 1 }, longestLull: 0,
    longestBroke: 0, brokeEndedAt: 0, gemsBy: {}, cracks: 0, mythics: 0, goldens: 0, chests: 0, goals: 0, gemsEarned: 0, shardsWhenEligible: 0,
    shardsAtEnd: 0, shardsAtHour10: 0, end: { level: 1, power: 1, fortune: 1, buddy: 0, tier: 1, coins: 0, lifetime: 0 },
  };
  const worth = (): void => {
    if (t > 300) report.longestLull = Math.max(report.longestLull, (t - Math.max(300, lastWorth)) / 60);
    lastWorth = t;
  };

  engine.on((e: GameEvent) => {
    switch (e.type) {
      case 'spawn':
        if (e.geode.isGolden) report.goldens++;
        break;
      case 'split':
        if (e.result.rarity === 'MYTHIC') report.mythics++;
        break;
      case 'payout':
        report.gemsEarned += e.gems;
        report.gemsBy[e.source] = (report.gemsBy[e.source] ?? 0) + e.gems;
        break;
      case 'unlock-tier':
        report.tierAt[e.tier] = minutes();
        report.lifetimeAtTier[e.tier] = engine.state().lifetimeCoins;
        worth();
        break;
      case 'buy-hammer':
        report.hammerAt[e.id] = minutes();
        worth();
        break;
      case 'level-up':
        report.levelAt[e.level] = minutes();
        worth();
        break;
      case 'upgrade':
        if (t <= 300) report.first5.upgrades++;
        worth();
        break;
      case 'goal-claimed':
        report.goals++;
        worth();
        break;
      case 'chest-opened':
        report.chests++;
        worth();
        break;
    }
  });

  const shop = (): void => {
    for (const level of engine.levelRoad().claimable) engine.claimLevel(level);
    for (const goal of engine.goals()) if (goal.done) engine.claimGoal(goal.slot);
    while (engine.chest().ready > 0) engine.openChest();
    if (engine.daily().claimable) engine.claimDaily();
    const s = engine.state();
    for (const h of HAMMERS) {
      if (!s.ownedHammers.includes(h.id) && s.gems >= h.gemCost) engine.purchaseSpecialHammer(h.id);
    }
    if (s.ownedHammers.includes('cosmic') && s.equippedHammer !== 'cosmic') engine.equipHammer('cosmic');
    for (;;) {
      const c = engine.costs();
      if (c.nextTier !== null && s.coins >= c.nextTier) {
        engine.unlockNextTier();
        lastAffordable = t;
        continue;
      }
      const options = [
        { price: c.hammer, buy: engine.buyHammer },
        { price: s.luckLevel < B.LUCK_MAX ? c.luck : Infinity, buy: engine.buyLuck },
        { price: s.chiselLevel < B.CHISEL_MAX ? c.chisel : Infinity, buy: engine.buyChisel },
      ].sort((a, b) => a.price - b.price);
      const best = options[0]!;
      if (s.coins >= Math.min(best.price, c.nextTier ?? Infinity)) lastAffordable = t;
      const worthIt = c.nextTier === null || best.price <= c.nextTier * thrift;
      if (!worthIt || s.coins < best.price) return;
      best.buy();
    }
  };

  let target = 0.5;
  let wait = 0.5;
  let shopIn = 0;
  let recutWins: boolean | null = null;
  let dialAge = 0;
  const end = hours * 3600;
  while (t < end) {
    const v = engine.view();
    const ready = (v.phase === 'IDLE' || v.phase === 'FEVER') && wait <= 0;
    // Small steps only while closing in on the chosen needle position, so the run stays fast.
    const dt = ready ? Math.max(0.004, Math.min(0.05, Math.abs(v.needle - target) * 0.8)) : 0.05;
    t += dt;
    clock += dt * 1000;
    wait -= dt;
    shopIn -= dt;
    engine.update(dt);
    dialAge = v.phase === 'RECUT' ? dialAge + dt : 0;
    if (v.phase === 'RECUT') {
      if (v.recut && dialAge > 0.4) {
        recutWins ??= rng() < 0.6;
        const turn = Math.PI * 2;
        const past = (((v.recut.angle - v.recut.windowStart) % turn) + turn) % turn;
        if (past < v.recut.windowSize === recutWins) engine.tap();
      }
    } else if (v.recutOffer) {
      recutWins = null;
      if (wait <= -1.2) {
        if (rng() < 0.5) engine.startRecut();
        else engine.sellOffer();
        wait = 0.6;
      }
    } else if ((v.phase === 'IDLE' || v.phase === 'FEVER') && wait <= 0 && Math.abs(v.needle - target) < 0.015) {
      engine.tap();
      target = Math.max(0.02, Math.min(0.98, 0.5 + gauss() * aim));
      wait = 0.45 + rng() * 0.3;
    }
    if (shopIn <= 0) {
      shopIn = 1;
      shop();
      if ((t - lastAffordable) / 60 > report.longestBroke) {
        report.longestBroke = (t - lastAffordable) / 60;
        report.brokeEndedAt = minutes();
      }
      const info = engine.prestigeInfo();
      if (info.eligible && report.shardsWhenEligible === 0) report.shardsWhenEligible = info.shards;
      if (t <= 36_000) report.shardsAtHour10 = info.shards;
    }
    if (t <= 300) report.first5.level = engine.state().artisanLevel;
  }

  const s = engine.state();
  report.cracks = s.totalCracks;
  report.shardsAtEnd = engine.prestigeInfo().shards;
  report.end = {
    level: s.artisanLevel, power: s.hammerLevel, fortune: s.luckLevel, buddy: s.chiselLevel, tier: s.unlockedTier,
    coins: s.coins, lifetime: s.lifetimeCoins,
  };
  return report;
}
