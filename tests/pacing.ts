/**
 * A simulated active player on the real engine, used by pacing.test.ts to guard the economy
 * targets of docs/DESIGN_V3.md and DESIGN_V4.md. The player aims at the bar centre with some spread,
 * claims everything (a full crystal shelf too), spends every skill point, saves up for the next place and
 * buys upgrades that are cheap next to it, as far as the rank maximums allow.
 */
import { getBuddy, type BuddyId, type PerkKind } from '../src/buddy/roster';
import { getTier, HAMMERS } from '../src/data/catalog';
import * as B from '../src/game/balance';
import { createEngine } from '../src/game/engine';
import { createStorage } from '../src/save/storage';
import type { Engine, GameEvent, SkillsInfo, SkillView } from '../src/shared/types';
import { TITAN_WAKE } from '../src/titan/data';
import { botStep } from './digBot';

export interface SimOptions {
  hours: number;
  /** Spread of the player's aim on the bar (average 0.11, skilled 0.06). */
  aim?: number;
  /** An upgrade is bought when it costs at most this share of the next place (Infinity: whenever it can be). */
  thrift?: number;
  seed?: number;
  /** Lanterns are spent on Deep Dig runs as soon as they fill (false: the dig is ignored). */
  digs?: boolean;
  /** The mole is caught this often when he crosses (0: never). */
  catches?: number;
  /** Stay at this place: the next one is never bought (for the Radiant rows). */
  home?: number;
  /** Which buddy leads: the one that earns most, as soon as he hatches, or nobody ever hatches one. */
  company?: 'best' | 'none';
  /** Stop as soon as the Radiant row of this place is full. */
  untilRow?: number;
  /** Somebody who keeps a diary (diary.ts). `tick` comes once a second, between two rocks, and may play on its own: it says how many seconds that took. */
  watch?: { event(e: GameEvent, engine: Engine, minute: number): void; tick(engine: Engine, minute: number): number };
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
  /** The same over the first two hours from the first minute on, counting new crystals and places, not digs. */
  lullFirst2h: number;
  lullFirst2hEndedAt: number;
  /** Longest stretch (min) in which nothing was bought and nothing could be: a wall. */
  longestBroke: number;
  brokeEndedAt: number;
  /** The same, counting only the stretches that ended before the last place opened. */
  brokeBeforeLastPlace: number;
  /** The same, up to hour eleven (the stretch in which the places open). */
  brokeByHour11: number;
  /** Artisan level at the end of each hour. */
  levelByHour: number[];
  /** Upgrades bought and goals claimed in each hour. */
  upgradesByHour: number[];
  goalsByHour: number[];
  /** Power at its rank maximum: minutes in total, the longest stretch, and how many separate times. */
  capped: { total: number; longest: number; times: number };
  skillsMaxedAt: number;
  masteryStars: number;
  hammerMastery: number;
  crystalStars: number;
  traits: Record<string, number>;
  gemsBy: Record<string, number>;
  cracks: number;
  /** How often each step of the streak ladder was paid, and what the coins came from, in cracks' worth. */
  steps: number[];
  worthBy: Record<string, number>;
  mythics: number;
  goldens: number;
  chests: number;
  goals: number;
  gemsEarned: number;
  /** Vault keys by source in each hour. The bench never fights: its Titans fall as they wake, counted under 'titan'. */
  keysByHour: Record<string, number>[];
  /** The longest minutes without any key. */
  keyWait: number;
  passLevel: number;
  /** Minutes at which each Fortune star was bought. */
  fortuneStarAt: number[];
  /** Radiant finds in all, and the minute at which each place's row was full. */
  radiants: number;
  rowAt: Record<number, number>;
  moles: number;
  shardsWhenEligible: number;
  shardsAtEnd: number;
  /** Shards a first prestige would give at hour ten. */
  shardsAtHour10: number;
  dig: { runs: number; banked: number; collapsed: number; bestFloor: number; floors: number; seconds: number; coins: number; gems: number; gearLevels: number };
  end: { level: number; power: number; fortune: number; buddy: number; tier: number; coins: number; lifetime: number };
}

/** A player who spreads points: the learnable skill that is furthest from its maximum. */
export function pickSkill(info: SkillsInfo): SkillView | undefined {
  return info.skills.filter((s) => s.canLearn).sort((a, b) => a.rank / a.max - b.rank / b.max || a.row - b.row)[0];
}

/** The lead that earns most by the perk budget: coins first, then what turns into coins. */
const BEST_LEADS: readonly PerkKind[] = ['coins', 'chipPay', 'golden', 'chest', 'recut', 'feverTime', 'boostTime', 'xp', 'extraChip', 'fever'];

export function simulate({ company = 'best', hours, aim = 0.11, thrift = 0.08, seed = 12345, digs = true, catches = 0.7, home = Infinity, untilRow = 0, watch }: SimOptions): SimReport {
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
  // the dig bot's guesses have their own dice, so they never shift the game's
  let guess = seed + 7;
  const digRng = (): number => (guess = (guess * 16807) % 2147483647) / 2147483647;

  let luck = seed + 99;
  const guessRng = (): number => (luck = (luck * 16807) % 2147483647) / 2147483647;

  let t = 0;
  let lastWorth = 0;
  let lastAffordable = 0;
  const minutes = (): number => t / 60;
  const report: SimReport = {
    tierAt: {}, lifetimeAtTier: {}, levelAt: {}, hammerAt: {}, first5: { upgrades: 0, level: 1 }, longestLull: 0,
    longestBroke: 0, brokeEndedAt: 0, brokeBeforeLastPlace: 0, brokeByHour11: 0, lullFirst2h: 0, lullFirst2hEndedAt: 0,
    levelByHour: [], upgradesByHour: Array<number>(Math.ceil(hours)).fill(0), goalsByHour: Array<number>(Math.ceil(hours)).fill(0),
    capped: { total: 0, longest: 0, times: 0 },
    skillsMaxedAt: 0, masteryStars: 0, hammerMastery: 0, crystalStars: 0, traits: {}, gemsBy: {}, cracks: 0, steps: [], worthBy: {}, mythics: 0, goldens: 0, chests: 0, goals: 0, gemsEarned: 0, keysByHour: Array.from({ length: Math.ceil(hours) }, () => ({})), keyWait: 0, passLevel: 0, fortuneStarAt: [], radiants: 0, rowAt: {}, moles: 0, shardsWhenEligible: 0,
    shardsAtEnd: 0, shardsAtHour10: 0,
    dig: { runs: 0, banked: 0, collapsed: 0, bestFloor: 0, floors: 0, seconds: 0, coins: 0, gems: 0, gearLevels: 0 }, end: { level: 1, power: 1, fortune: 1, buddy: 0, tier: 1, coins: 0, lifetime: 0 },
  };
  const worth = (): void => {
    if (t > 300) report.longestLull = Math.max(report.longestLull, (t - Math.max(300, lastWorth)) / 60);
    lastWorth = t;
  };
  let lastNew = 0;
  const somethingNew = (): void => {
    if (lastNew < 7200 && t - lastNew > report.lullFirst2h * 60) {
      report.lullFirst2h = (t - lastNew) / 60;
      report.lullFirst2hEndedAt = minutes();
    }
    lastNew = t;
  };
  const inHour = (list: number[]): void => {
    const h = Math.min(list.length - 1, Math.floor(t / 3600));
    list[h] = list[h]! + 1;
  };

  let lastKey = 0;
  const countKeys = (source: string, n: number): void => {
    report.keyWait = Math.max(report.keyWait, (t - lastKey) / 60);
    lastKey = t;
    const hour = report.keysByHour[Math.min(report.keysByHour.length - 1, Math.floor(t / 3600))]!;
    hour[source] = (hour[source] ?? 0) + n;
  };
  const beaten = new Set<number>();
  /** Titans wake at these counts and are beaten there and then; stage 1 pays three keys, stage 3 five. */
  const titanKeys = (tier: number): void => {
    const cracks = engine.state().tierCracks[tier - 1] ?? 0;
    for (const [stage, keys] of [[1, 3], [3, 5]] as const) {
      const code = tier * 10 + stage;
      if (tier === 9 || tier >= engine.state().unlockedTier || beaten.has(code) || cracks < TITAN_WAKE[stage - 1]) continue;
      beaten.add(code);
      countKeys('titan', keys);
    }
  };

  if (watch) engine.on((e) => watch.event(e, engine, minutes()));
  engine.on((e: GameEvent) => {
    if (e.type === 'vault-keys') countKeys(e.source, e.amount);
    switch (e.type) {
      case 'spawn':
        if (e.geode.isGolden) report.goldens++;
        break;
      case 'split':
        if (e.result.rarity === 'MYTHIC') report.mythics++;
        if (e.result.trait) report.traits[e.result.trait] = (report.traits[e.result.trait] ?? 0) + 1;
        break;
      case 'radiant':
        report.radiants++;
        engine.radiantInfo().rows.forEach((row, i) => {
          if (row.full) report.rowAt[i + 1] ??= minutes();
        });
        break;
      case 'critter':
        report.moles++;
        break;
      case 'streak-step':
        report.steps[e.step] = (report.steps[e.step] ?? 0) + 1;
        break;
      case 'payout':
        if (e.coins > 0) {
          const st = engine.state();
          const each = B.crackWorth({ tier: st.selectedTier, hammerLevel: st.hammerLevel, stars: 1, globalMult: 1 });
          report.worthBy[e.source] = (report.worthBy[e.source] ?? 0) + e.coins / each;
        }
        report.gemsEarned += e.gems;
        report.gemsBy[e.source] = (report.gemsBy[e.source] ?? 0) + e.gems;
        break;
      case 'unlock-tier':
        report.tierAt[e.tier] = minutes();
        report.lifetimeAtTier[e.tier] = engine.state().lifetimeCoins;
        worth();
        somethingNew();
        break;
      case 'buy-hammer':
        report.hammerAt[e.id] = minutes();
        worth();
        break;
      case 'level-up':
        report.levelAt[e.level] = minutes();
        worth();
        somethingNew();
        break;
      case 'upgrade':
        if (t <= 300) report.first5.upgrades++;
        inHour(report.upgradesByHour);
        worth();
        somethingNew();
        break;
      case 'goal-claimed':
        report.goals++;
        inHour(report.goalsByHour);
        worth();
        somethingNew();
        break;
      case 'chest-opened':
        report.chests++;
        worth();
        somethingNew();
        break;
      case 'new-crystal':
        somethingNew();
        break;
    }
  });

  engine.dig.on((e) => {
    if (e.type === 'floor-clear') report.dig.floors++;
    else if (e.type === 'banked') {
      report.dig.banked++;
      report.dig.coins += e.haul.coins;
      report.dig.gems += e.haul.gems;
      worth();
    } else if (e.type === 'collapse') {
      report.dig.collapsed++;
      report.dig.coins += e.kept.coins;
      report.dig.gems += e.kept.gems;
      worth(); // the share kept, the floors' XP and the milestones are still a reward
    }
  });

  /** One whole run, the time it takes counted as play. */
  const pass = (seconds: number): void => {
    t += seconds;
    clock += seconds * 1000;
    report.dig.seconds += seconds;
  };
  const delve = (): void => {
    for (const g of engine.dig.view().gear) if (g.cost !== null) engine.dig.buyGear(g.id);
    if (!engine.dig.start()) return;
    report.dig.runs++;
    pass(2);
    // about a second a swing, longer over a relic draft or a flight of stairs
    for (let step = botStep(engine.dig, { rng: digRng }); step; step = botStep(engine.dig, { rng: digRng })) {
      pass(step === 'mine' ? 0.9 : 2);
    }
    engine.dig.close();
    pass(2);
  };

  const shop = (): void => {
    if (company === 'best') {
      if (engine.view().egg?.share === 1) engine.hatch();
      const mine = engine.state().buddies;
      const rank = (id: BuddyId): number => (BEST_LEADS.indexOf(getBuddy(id).perk.kind) + 99) % 99;
      const best = (Object.keys(mine.owned) as BuddyId[]).sort((a, b) => rank(a) - rank(b))[0];
      if (best && best !== mine.lead) engine.bring(best, 0);
    }
    for (const level of engine.levelRoad().claimable) engine.claimLevel(level);
    for (let skill = pickSkill(engine.skills()); skill; skill = pickSkill(engine.skills())) engine.learnSkill(skill.id);
    const skills = engine.skills();
    if (!report.skillsMaxedAt && skills.skills.every((k) => k.rank === k.max)) report.skillsMaxedAt = minutes();
    for (const goal of engine.goals()) if (goal.done) engine.claimGoal(goal.slot);
    while (engine.chest().ready > 0) engine.openChest();
    if (engine.daily().claimable) engine.claimDaily();
    for (const task of engine.pass.view().quests) if (task.ready) engine.pass.collect(task.id);
    engine.pass.claimAll();
    const s = engine.state();
    for (let tier = 1; tier <= s.unlockedTier; tier++) titanKeys(tier);
    for (let tier = 1; tier <= s.unlockedTier; tier++) {
      const shelf = !s.shelfClaimed.includes(tier) && getTier(tier).crystalIds.every((id) => (s.discovered[id] ?? 0) > 0);
      if (shelf) engine.claimShelf(tier);
    }
    for (const h of HAMMERS) {
      if (!s.ownedHammers.includes(h.id) && s.gems >= h.gemCost) engine.purchaseSpecialHammer(h.id);
    }
    if (s.ownedHammers.includes('cosmic') && s.equippedHammer !== 'cosmic') engine.equipHammer('cosmic');
    for (;;) {
      const c = engine.costs();
      if (c.nextTier !== null && s.coins >= c.nextTier && s.unlockedTier < home) {
        engine.unlockNextTier();
        lastAffordable = t;
        continue;
      }
      const options = [
        { price: s.hammerLevel < engine.upgradeLimit('hammer').cap ? c.hammer : Infinity, buy: engine.buyHammer },
        { price: s.luckLevel < engine.upgradeLimit('luck').cap ? c.luck : Infinity, buy: engine.buyLuck },
        { price: s.chiselLevel < engine.upgradeLimit('chisel').cap ? c.chisel : Infinity, buy: engine.buyChisel },
      ].sort((a, b) => a.price - b.price);
      const star = engine.fortuneStars();
      if (star.open && star.cost !== null && s.coins >= star.cost && c.nextTier === null) {
        engine.buyFortuneStar();
        report.fortuneStarAt.push(minutes());
        continue;
      }
      const best = options[0]!;
      if (s.coins >= Math.min(best.price, c.nextTier ?? Infinity)) lastAffordable = t;
      const worthIt = c.nextTier === null || best.price <= c.nextTier * thrift;
      if (!worthIt || s.coins < best.price) return;
      best.buy();
    }
  };

  let target = 0.5;
  let spread = 0; // how far off centre the player means to tap next, before the rock has its say
  let wait = 0.5;
  let shopIn = 0;
  let recutWins: boolean | null = null;
  let dialAge = 0;
  let cappedFor = 0; // seconds of the stretch Power has been at its maximum
  const end = hours * 3600;
  let reach = 0; // when he will tap the mole now crossing; Infinity: this one gets away
  while (t < end && !report.rowAt[untilRow]) {
    const v = engine.view();
    if (!v.critter) reach = 0;
    else if (reach === 0) reach = guessRng() < catches ? t + 2 : Infinity;
    else if (t >= reach) engine.claimCritter();
    const ready = (v.phase === 'IDLE' || v.phase === 'FEVER') && wait <= 0;
    // Small steps only while closing in on the chosen needle position, so the run stays fast.
    const dt = ready ? Math.max(0.004, Math.min(0.05, Math.abs(v.needle - target) * 0.8)) : 0.05;
    t += dt;
    clock += dt * 1000;
    wait -= dt;
    shopIn -= dt;
    engine.update(dt);
    dialAge = v.phase === 'RECUT' ? dialAge + dt : 0;
    if (v.frenzy || v.megaSpots) {
      // no needle: five taps a second through a frenzy, and most weak spots found in time
      if (wait <= 0) {
        if (v.frenzy || rng() < 0.7) engine.tap();
        wait = v.frenzy ? 0.2 : 0.4;
      }
    } else if (v.phase === 'RECUT' && v.recutOffer) {
      // a win in hand is banked more often than risked
      recutWins = null;
      dialAge = 0;
      if (rng() < 0.3) engine.startRecut();
      else engine.recutBank();
    } else if (v.phase === 'RECUT') {
      if (v.recut && dialAge > 0.4) {
        // the narrower, faster cuts after the first are hit less often
        recutWins ??= rng() < [0.6, 0.46, 0.33][(v.recutStage?.cut ?? 1) - 1]!;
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
      spread = gauss() * aim;
      target = Math.max(0.02, Math.min(0.98, v.zones.center + spread));
      wait = 0.45 + rng() * 0.3;
    } else if (v.geode.trait === 'volatile') {
      // the same slip in time lands further off on a faster needle
      target = Math.max(0.02, Math.min(0.98, v.zones.center + spread * B.VOLATILE_SPEED));
    } else target = Math.max(0.02, Math.min(0.98, v.zones.center + spread));
    if (shopIn <= 0) {
      shopIn = 1;
      const opened = engine.state().unlockedTier;
      shop();
      const phase = engine.view().phase;
      if (digs && (phase === 'IDLE' || phase === 'FEVER') && !engine.view().recutOffer && engine.dig.view().save.lanterns > 0) delve();
      if (watch && phase === 'IDLE') {
        const spent = watch.tick(engine, minutes());
        t += spent;
        clock += spent * 1000;
      }
      const atCap = engine.state().hammerLevel >= engine.upgradeLimit('hammer').cap;
      if (atCap) {
        if (cappedFor === 0) report.capped.times++;
        cappedFor += 1;
        report.capped.total += 1 / 60;
        report.capped.longest = Math.max(report.capped.longest, cappedFor / 60);
      } else cappedFor = 0;
      if (opened < 8) report.brokeBeforeLastPlace = Math.max(report.brokeBeforeLastPlace, (t - lastAffordable) / 60);
      if ((t - lastAffordable) / 60 > report.longestBroke) {
        report.longestBroke = (t - lastAffordable) / 60;
        report.brokeEndedAt = minutes();
      }
      if (t <= 39_600) report.brokeByHour11 = report.longestBroke;
      const info = engine.prestigeInfo();
      if (info.eligible && report.shardsWhenEligible === 0) report.shardsWhenEligible = info.shards;
      if (t <= 36_000) report.shardsAtHour10 = info.shards;
    }
    if (t <= 300) report.first5.level = engine.state().artisanLevel;
    if (t >= (report.levelByHour.length + 1) * 3600) report.levelByHour.push(engine.state().artisanLevel);
  }

  const s = engine.state();
  report.dig.bestFloor = s.dig.bestFloor;
  report.dig.gearLevels = Object.values(s.dig.gear).reduce((n, l) => n + l, 0);
  report.masteryStars = s.masteryStars;
  report.hammerMastery = engine.hammerMastery(s.equippedHammer).level;
  report.crystalStars = Object.keys(s.discovered).reduce((n, id) => n + engine.crystalStars(id), 0);
  report.cracks = s.totalCracks;
  report.passLevel = engine.pass.view().level;
  report.shardsAtEnd = engine.prestigeInfo().shards;
  report.end = {
    level: s.artisanLevel, power: s.hammerLevel, fortune: s.luckLevel, buddy: s.chiselLevel, tier: s.unlockedTier,
    coins: s.coins, lifetime: s.lifetimeCoins,
  };
  return report;
}
