/**
 * Core loop and state machine. Owned by the ENGINE agent.
 *
 * Driven only by update(dt) and the public actions: no timers, and all chance
 * and wall-clock time come from the injected rng/now. Events are queued while an
 * operation mutates state and delivered once the view is consistent again, so a
 * listener may safely call back into the engine.
 */
import { getCrystal, getHammer, getTier, MAX_TIER } from '../data/catalog';
import { chestRewards, dailyRewards, goalFor, levelRewards } from '../data/rewards';
import { MAX_AMOUNT, MAX_BOOST, MAX_CHESTS, MAX_LEVEL } from '../save/storage';
import type {
  ActiveGeode, CrackResult, DailyInfo, Engine, EngineDeps, EquippedHammer, GameEvent, GamePhase, GoalState,
  GoalType, HitGrade, PrestigeInfo, Rarity, RenderView, Reward, SaveState, UpgradeKind,
} from '../shared/types';
import * as B from './balance';
import { installDebugHook } from './debugHook';
import { inArc, TAU, type RecutDialState } from './dialState';

/** A tap this long into a split (with nothing on offer) jumps to the next rock. */
const SKIP_AFTER = 0.45;
/** Dial taps this soon after the dial opens are treated as the tail of a double tap. */
const DIAL_ARM = 0.18;
/** A tap may dismiss the dial result after this long. */
const RESULT_SKIP_AFTER = 0.35;
const EPSILON = 1e-9;
/** Gems paid instead of a reward that cannot be given (an owned hammer pays its full gem price). */
const SPARE_LEVEL_GEMS = 5;
const SPARE_FEVER_GEMS = 20;
const SPARE_CHEST_GEMS = 10;
/** A last daily claim dated further ahead than this means the device clock was wrong then. */
const CLOCK_SLACK_MS = 2 * 86_400_000;

const LEVEL_KEY = { hammer: 'hammerLevel', luck: 'luckLevel', chisel: 'chiselLevel' } as const;
const REWARD_UPGRADE = { power: 'hammer', fortune: 'luck', buddy: 'chisel' } as const;

type Mode = 'ready' | 'swing' | 'split' | 'recut' | 'offline';
type PayoutSource = Extract<GameEvent, { type: 'payout' }>['source'];

const levelCap = (kind: UpgradeKind): number => (kind === 'chisel' ? B.CHISEL_MAX : MAX_LEVEL);

export function createEngine(deps: EngineDeps): Engine {
  const rng = deps.rng ?? Math.random;
  const now = deps.now ?? Date.now;
  const storage = deps.storage;
  const state: SaveState = storage.load();
  state.selectedTier = Math.max(1, Math.min(state.selectedTier, state.unlockedTier));

  const listeners: Array<(e: GameEvent) => void> = [];
  const queue: GameEvent[] = [];
  let dispatching = false;
  let booted = false;

  // ----- clocks -----
  let time = 0; // always advances
  let play = 0; // advances only while unpaused
  let phaseTime = 0;
  let saveTimer = 0;
  const pauses = new Set<string>(); // paused while any reason is set
  let hidden = false; // the page is in the background

  // ----- strike state -----
  let mode: Mode = 'ready';
  let geode: ActiveGeode;
  let nextGeodeId = 1;
  let needlePhase = 0.11;
  let locked: number | null = null;
  let recover = 0; // Mega-Geode pause between hits
  const swing = { t: 0, grade: 'GOOD' as HitGrade, isAuto: false, fever: false };
  let split: { t: number; result: CrackResult; duration: number } | null = null;
  let offer: { value: number; timeLeft: number; duration: number } | null = null;
  let dial: RecutDialState | null = null;
  let dialStart = 0;
  let held = 0; // coins earned but not yet credited (offer or dial)
  let lastGrade: HitGrade | null = null;
  let hitAge: number | null = null;

  // ----- per-geode tallies -----
  let hitGrades: HitGrade[] = [];
  let crackGems = 0; // every gem this geode awarded
  let unpaidGems = 0; // credited but not yet announced with a payout
  let playerStruck = false;

  // ----- session state -----
  let feverActive = false;
  let feverLeft = 0;
  let streak = 0;
  let missStreak = 0;
  let guardReadyAt = 0;
  let chiselTimer = 0;
  let lastTapAt = -Infinity; // play clock
  let catReadyAt = 0; // engine clock
  let pendingOfflineCoins = 0;
  let dailyAnnounced = ''; // the day 'daily-ready' was last sent for
  let lessonRock = 0; // rocks on the bench since the tutorial began
  let lessonRareDone = false;

  const view = {} as RenderView;
  const viewSwing = { t: 0, grade: 'GOOD' as HitGrade, isAuto: false };
  const viewSplit = { t: 0, result: null as unknown as CrackResult };
  const zones = { jackpotHalf: 0, perfectHalf: 0, goodHalf: 0 };

  // ---------------------------------------------------------------- helpers

  const emit = (e: GameEvent): void => {
    queue.push(e);
  };

  const globalMult = (): number =>
    B.globalCoinMult({ shelfCount: state.shelfClaimed.length, totalShards: state.totalShards, hammer: state.equippedHammer });

  const feverNeed = (): number => (state.equippedHammer === 'fever' ? B.FEVER_EVERY_CRUSHER : B.FEVER_EVERY);

  const inTutorial = (): boolean => state.tutorial < B.TUTORIAL_DONE;

  function refreshZones(): void {
    Object.assign(
      zones,
      B.zonesFor({ hammerLevel: state.hammerLevel, hammer: state.equippedHammer, fever: feverActive, missStreak }),
    );
  }

  function sync(): void {
    const phase: GamePhase =
      mode === 'offline' ? 'OFFLINE_CLAIM'
        : mode === 'swing' ? 'SWINGING'
          : mode === 'split' ? 'SPLITTING'
            : mode === 'recut' ? 'RECUT'
              : feverActive ? 'FEVER' : 'IDLE';
    if (phase !== view.phase) phaseTime = 0;
    refreshZones();
    view.time = time;
    view.phase = phase;
    view.phaseTime = phaseTime;
    view.geode = geode;
    view.needle = locked ?? B.needleAt(needlePhase);
    view.zones = zones;
    view.lockedNeedle = locked;
    view.lastGrade = lastGrade;
    view.hitAge = hitAge;
    view.streak = streak;
    view.feverActive = feverActive;
    view.feverTimeLeft = feverLeft;
    view.feverDuration = B.FEVER_DURATION;
    if (mode === 'swing') {
      viewSwing.t = Math.min(1, swing.t);
      viewSwing.grade = swing.grade;
      viewSwing.isAuto = swing.isAuto;
      view.swing = viewSwing;
    } else view.swing = null;
    if (split) {
      viewSplit.t = split.t;
      viewSplit.result = split.result;
      view.split = viewSplit;
    } else view.split = null;
    view.recut = dial;
    view.recutOffer = offer;
    view.hammerLevel = state.hammerLevel;
    view.luckLevel = state.luckLevel;
    view.chiselLevel = state.chiselLevel;
    view.chiselInterval = B.chiselInterval(state.chiselLevel);
    view.chiselProgress = state.chiselLevel > 0 ? Math.min(1, chiselTimer / view.chiselInterval) : 0;
    view.equippedHammer = state.equippedHammer;
    view.artisanLevel = state.artisanLevel;
    view.era = B.eraForLevel(state.artisanLevel);
    view.selectedTier = state.selectedTier;
    view.boostCracks = state.boostCracks;
    view.tutorial = state.tutorial;
    view.buddyForm = B.buddyForm(state.chiselLevel);
    view.buddyCount = B.buddyCount(state.chiselLevel);
  }

  /** Bring the view up to date, then deliver queued events in order. */
  function commit(): void {
    sync();
    if (dispatching) return;
    dispatching = true;
    try {
      for (let i = 0; i < queue.length; i++) {
        const e = queue[i]!;
        for (const fn of listeners.slice()) {
          try {
            fn(e);
          } catch (err) {
            // One broken listener must never leave the game half-updated.
            console.error(err);
          }
        }
      }
    } finally {
      queue.length = 0;
      dispatching = false;
    }
  }

  function op<T>(fn: () => T): T {
    const out = fn();
    commit();
    return out;
  }

  function save(): void {
    saveTimer = 0;
    // While an offline chest is unopened the old timestamp must survive a reload.
    // A hidden page was already stamped when it left the screen; stamping again
    // (say, on closing a background tab) would wipe the time spent away.
    if (pendingOfflineCoins <= 0 && !hidden) state.lastSeen = now();
    // Held coins are written as if sold, so a killed tab cannot lose them.
    const snapshot = held > 0
      ? { ...state, coins: state.coins + held, lifetimeCoins: state.lifetimeCoins + held }
      : state;
    try {
      storage.save(snapshot);
    } catch (err) {
      console.warn('save failed', err);
    }
  }

  /** Credit coins and announce them with gems the caller has already added. */
  function payout(coins: number, gems: number, source: PayoutSource): void {
    const amount = Number.isFinite(coins) && coins > 0 ? Math.floor(coins) : 0;
    state.coins = Math.min(MAX_AMOUNT, state.coins + amount);
    state.lifetimeCoins = Math.min(MAX_AMOUNT, state.lifetimeCoins + amount);
    if (amount > 0 || gems > 0) emit({ type: 'payout', coins: amount, gems, source });
    // Only coins earned by cracking count toward a coin goal, not ones handed out as rewards.
    if (source === 'crack' || source === 'sell' || source === 'recut' || source === 'offline') {
      bumpGoals('coins', amount);
    }
  }

  // ---------------------------------------------------------------- goals

  const newGoal = (): GoalState => ({ index: state.nextGoalIndex++, tier: state.selectedTier, progress: 0 });

  function fillGoals(): void {
    while (state.goals.length < B.GOAL_SLOTS) state.goals.push(newGoal());
  }

  /** Count n toward every unfinished goal of this type; `best` keeps the highest value instead of adding. */
  function bumpGoals(type: GoalType, n: number, best = false): void {
    if (!(n > 0)) return;
    state.goals.forEach((goal, slot) => {
      const def = goalFor(goal.index, goal.tier);
      if (def.type !== type || goal.progress >= def.target) return;
      const next = Math.min(def.target, best ? Math.max(goal.progress, n) : goal.progress + n);
      if (next === goal.progress) return;
      goal.progress = next;
      emit({ type: 'goal-progress', slot });
      if (next >= def.target) emit({ type: 'goal-done', slot });
    });
  }

  // ---------------------------------------------------------------- upgrades, XP and rewards

  /** Add upgrade levels and announce them. Returns the milestone gems added. */
  function raise(kind: UpgradeKind, levels: number): number {
    const key = LEVEL_KEY[kind];
    const from = state[key];
    const to = from + levels;
    if (kind === 'chisel' && from === 0) chiselTimer = 0;
    state[key] = to;
    emit({ type: 'upgrade', kind, level: to });
    if (kind === 'hammer' && B.hammerLookForLevel(to) !== B.hammerLookForLevel(from)) {
      emit({ type: 'hammer-evolve', visual: B.hammerLookForLevel(to) });
    }
    let gems = 0;
    for (let level = from + 1; level <= to; level++) {
      if (!B.isMilestone(level)) continue;
      gems += B.MILESTONE_GEMS;
      emit({ type: 'milestone', kind, level, gems: B.MILESTONE_GEMS });
    }
    state.gems += gems;
    return gems;
  }

  function gainXp(xp: number): void {
    state.artisanXp += xp;
    while (state.artisanLevel < MAX_LEVEL && state.artisanXp >= B.xpForLevel(state.artisanLevel)) {
      state.artisanXp -= B.xpForLevel(state.artisanLevel);
      const era = B.eraForLevel(state.artisanLevel);
      state.artisanLevel++;
      emit({ type: 'level-up', level: state.artisanLevel });
      const nextEra = B.eraForLevel(state.artisanLevel);
      if (nextEra !== era) emit({ type: 'era-up', era: nextEra });
    }
    state.artisanXp = Math.min(state.artisanXp, B.xpForLevel(state.artisanLevel) - 1);
  }

  /**
   * Coin rewards are never tiny: at least 50 cracks' worth of the place the player is at. Applied to
   * what is shown (goals) and what is paid, so the two always agree with the UI's reward tiles.
   */
  const priced = (rewards: Reward[]): Reward[] =>
    rewards.map((r) => (r.kind === 'coins' ? { ...r, amount: B.rewardCoins(r.amount, state.selectedTier) } : r));

  /**
   * Hand out a reward list. Anything that cannot be given turns into gems, so the returned list is
   * what was really paid. `announce` is delivered ahead of the events the rewards cause.
   * The caller has already marked the source as used, and saves afterwards.
   */
  function grant(rewards: Reward[], source: PayoutSource, announce: (paid: Reward[]) => GameEvent): Reward[] {
    const at = queue.length;
    const paid: Reward[] = [];
    let coins = 0;
    let gems = 0; // credited below
    let shown = 0; // already credited by raise()
    const spare = (n: number): void => {
      gems += n;
      paid.push({ kind: 'gems', amount: n });
    };
    for (const reward of rewards) {
      const { kind, amount } = reward;
      switch (kind) {
        case 'coins':
          coins += amount;
          paid.push({ ...reward });
          break;
        case 'gems':
          spare(amount);
          break;
        case 'power':
        case 'fortune':
        case 'buddy': {
          const upgrade = REWARD_UPGRADE[kind];
          const levels = Math.max(0, Math.min(amount, levelCap(upgrade) - state[LEVEL_KEY[upgrade]]));
          if (levels > 0) {
            shown += raise(upgrade, levels);
            paid.push({ kind, amount: levels });
          }
          if (levels < amount) spare((amount - levels) * SPARE_LEVEL_GEMS);
          break;
        }
        case 'boost':
          state.boostCracks = Math.min(MAX_BOOST, state.boostCracks + amount);
          emit({ type: 'boost-start', cracks: state.boostCracks });
          paid.push({ ...reward });
          break;
        case 'chest': {
          const chests = Math.max(0, Math.min(amount, MAX_CHESTS - state.chestsReady));
          if (chests > 0) {
            state.chestsReady += chests;
            emit({ type: 'chest-ready', ready: state.chestsReady });
            paid.push({ kind, amount: chests });
          }
          if (chests < amount) spare((amount - chests) * SPARE_CHEST_GEMS);
          break;
        }
        case 'fever':
          // A full meter ignites on the next ready rock; a second charge cannot be stored.
          if (state.feverCharge >= feverNeed()) spare(SPARE_FEVER_GEMS);
          else {
            state.feverCharge = feverNeed();
            paid.push({ ...reward });
          }
          break;
        case 'hammer': {
          const id = reward.hammer;
          if (!id) break;
          if (state.ownedHammers.includes(id)) spare(getHammer(id).gemCost);
          else {
            state.ownedHammers.push(id);
            emit({ type: 'buy-hammer', id });
            if (state.equippedHammer === 'standard') equip(id);
            paid.push({ ...reward });
          }
          break;
        }
        case 'workshop':
          // Reaching the level already moved the player in; this only celebrates it.
          paid.push({ ...reward });
          break;
      }
    }
    queue.splice(at, 0, announce(paid));
    state.gems += gems;
    payout(coins, gems + shown, source);
    return paid;
  }

  // ---------------------------------------------------------------- daily gift

  /** The player's local calendar day, or '' if the clock is unreadable. */
  function today(): string {
    const d = new Date(now());
    if (Number.isNaN(d.getTime())) return '';
    const two = (n: number): string => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  }

  function daily(): DailyInfo {
    const day = today();
    const last = state.dailyLast;
    const claimable =
      !inTutorial() && day !== '' &&
      (last === '' || day > last || Date.parse(last) - Date.parse(day) > CLOCK_SLACK_MS);
    const count = claimable ? state.dailyCount : Math.max(0, state.dailyCount - 1);
    return { claimable, day: (count % 7) + 1 };
  }

  function announceDaily(): void {
    if (!booted) return;
    const info = daily();
    if (!info.claimable || dailyAnnounced === today()) return;
    dailyAnnounced = today();
    emit({ type: 'daily-ready', day: info.day });
  }

  function deny(): false {
    emit({ type: 'denied' });
    return false;
  }

  // ---------------------------------------------------------------- fever

  function startFever(): void {
    feverActive = true;
    feverLeft = B.FEVER_DURATION;
    state.feverCharge = 0;
    emit({ type: 'fever-start', duration: B.FEVER_DURATION });
    bumpGoals('fever', 1);
  }

  function endFever(): void {
    if (!feverActive) return;
    feverActive = false;
    feverLeft = 0;
    emit({ type: 'fever-end' });
  }

  // ---------------------------------------------------------------- geodes

  const crystalFor = (tier: number, rarity: Rarity, rand: number): string =>
    getTier(tier).crystalIds[B.rollSlot(rarity, rand)]!;

  function makeGeode(tier: number, mega: boolean): ActiveGeode {
    let rarity = B.rollRarity(rng(), B.rarityOdds(state.luckLevel, state.equippedHammer));
    // The tutorial needs one coloured shell to point at, and plain rock before it so it stands out.
    if (inTutorial() && !lessonRareDone) rarity = lessonRock >= B.TUTORIAL_RARE_ROCK ? 'RARE' : 'COMMON';
    const def = getTier(tier);
    const crystalId = crystalFor(def.tier, rarity, rng());
    const isGolden =
      !mega && !inTutorial() && state.rockCount >= B.GOLDEN_AFTER_ROCKS && rng() < B.GOLDEN_CHANCE;
    return {
      id: nextGeodeId++,
      tier: def.tier,
      stars: B.masteryStars(state.tierCracks[def.tier - 1] ?? 0),
      seed: Math.floor(rng() * 0x1_0000_0000) >>> 0,
      crystalId,
      rarity,
      isTeaser: rarity !== 'COMMON',
      isGolden,
      isMega: mega,
      hitsNeeded: mega ? B.MEGA_HITS : 1,
      hitsDone: 0,
      spawnedAt: time,
    };
  }

  function clearStrikeState(): void {
    split = null;
    offer = null;
    dial = null;
    locked = null;
    recover = 0;
    hitAge = null;
    hitGrades = [];
    crackGems = 0;
    unpaidGems = 0;
    playerStruck = false;
  }

  /** Put a brand new rock on the bench. */
  function spawnNext(): void {
    if (held > 0) sellHeldCoins();
    clearStrikeState();
    mode = 'ready';
    state.rockCount++;
    if (inTutorial()) lessonRock++;
    if (booted && !feverActive && state.feverCharge >= feverNeed()) startFever();
    const mega = !feverActive && !inTutorial() && state.rockCount % B.MEGA_EVERY === 0;
    geode = makeGeode(state.selectedTier, mega);
    emit({ type: 'spawn', geode });
  }

  const untouched = (): boolean => (mode === 'ready' || mode === 'offline') && geode.hitsDone === 0;

  /**
   * Swap the untouched rock for one of the current tier. What shows on the shell (rarity, gold,
   * Mega) is kept, so switching places back and forth cannot fish for a better geode.
   */
  function moveToSelectedTier(): void {
    if (!untouched()) return;
    const tier = getTier(state.selectedTier).tier;
    geode = {
      ...geode,
      id: nextGeodeId++,
      tier,
      stars: B.masteryStars(state.tierCracks[tier - 1] ?? 0),
      crystalId: crystalFor(tier, geode.rarity, rng()),
      spawnedAt: time,
    };
    emit({ type: 'spawn', geode });
  }

  // ---------------------------------------------------------------- held coins

  function sellHeldCoins(): void {
    const value = held;
    held = 0;
    offer = null;
    payout(value, 0, 'sell');
  }

  /** Sell anything on offer or on the dial, leaving a valid phase behind. */
  function releaseHeld(): void {
    if (mode === 'recut') {
      if (held > 0) sellHeldCoins();
      spawnNext();
    } else if (held > 0) sellHeldCoins();
  }

  // ---------------------------------------------------------------- strikes

  function startSwing(isAuto: boolean): void {
    refreshZones();
    const needle = B.needleAt(needlePhase);
    swing.t = 0;
    swing.isAuto = isAuto;
    swing.fever = feverActive;
    swing.grade = isAuto ? 'GOOD' : B.gradeForNeedle(needle, zones);
    locked = isAuto ? null : needle;
    recover = 0;
    mode = 'swing';
    emit({ type: 'swing', grade: swing.grade, duration: B.SWING_TIME, isAuto, needle });
  }

  function scoreStreak(grade: HitGrade): void {
    if (grade === 'PERFECT' || grade === 'JACKPOT') {
      streak++;
      missStreak = 0;
      return;
    }
    missStreak = grade === 'MISS' ? missStreak + 1 : 0;
    if (streak === 0) return;
    if (state.equippedHammer === 'guard' && play >= guardReadyAt) {
      guardReadyAt = play + B.GUARD_COOLDOWN;
      emit({ type: 'streak-saved' });
    } else {
      emit({ type: 'streak-lost', from: streak });
      streak = 0;
    }
  }

  function impact(): void {
    const { grade, isAuto, fever } = swing;
    geode.hitsDone++;
    hitAge = 0;
    lastGrade = grade;
    hitGrades.push(grade);
    if (!isAuto) {
      playerStruck = true;
      scoreStreak(grade);
      if (grade === 'PERFECT' || grade === 'JACKPOT') bumpGoals('perfect', 1);
      bumpGoals('streak', streak, true);
      if (grade === 'JACKPOT') {
        bumpGoals('jackpot', 1);
        const gems = B.JACKPOT_GEMS + (state.equippedHammer === 'prism' ? B.PRISM_BONUS_GEMS : 0);
        state.gems += gems;
        crackGems += gems;
        unpaidGems += gems;
      }
    }
    emit({
      type: 'impact', grade, hit: geode.hitsDone, hitsNeeded: geode.hitsNeeded,
      streak, isAuto, isMega: geode.isMega,
    });
    if (geode.hitsDone >= geode.hitsNeeded) finalImpact(grade, isAuto, fever);
    else {
      mode = 'ready';
      recover = B.HIT_RECOVER_TIME;
      payout(0, unpaidGems, 'crack');
      unpaidGems = 0;
    }
  }

  function finalImpact(grade: HitGrade, isAuto: boolean, fever: boolean): void {
    const tier = geode.tier;
    const crystal = getCrystal(geode.crystalId);
    // Averaging the per-hit values is the same as averaging their grade multipliers.
    let sum = 0;
    const boost = state.boostCracks > 0;
    for (const g of hitGrades) {
      sum += B.crackValue({
        tier, hammerLevel: state.hammerLevel, grade: g, rarity: geode.rarity, stars: geode.stars,
        streak: playerStruck ? streak : 0, globalMult: globalMult(), fever, mega: geode.isMega,
        golden: geode.isGolden, boost,
      });
    }
    const value = Math.max(1, B.niceCoins(sum / Math.max(1, hitGrades.length)));
    const gain = (gems: number): void => {
      state.gems += gems;
      crackGems += gems;
      unpaidGems += gems;
    };
    if (geode.isMega) gain(B.MEGA_GEMS);
    state.totalCracks++;

    // 1. discovery
    const seen = state.discovered[crystal.id] ?? 0;
    const isNew = seen <= 0;
    state.discovered[crystal.id] = seen + 1;
    if (isNew) {
      gain(B.DISCOVERY_GEMS[crystal.rarity]);
      emit({ type: 'new-crystal', crystalId: crystal.id });
      if (shelfFull(crystal.tier)) emit({ type: 'shelf-complete', tier: crystal.tier });
    }

    // 2. mastery
    const before = state.tierCracks[tier - 1] ?? 0;
    state.tierCracks[tier - 1] = before + 1;
    const stars = B.masteryStars(before + 1);
    if (stars > B.masteryStars(before)) emit({ type: 'star-up', tier, stars });

    // 3. artisan XP (Level Road rewards are claimed by hand)
    gainXp(hitGrades.reduce((xp, g) => xp + B.GRADE_XP[g], 0));

    // 4. fever charge (a full charge ignites when the next rock lands)
    if (!fever) state.feverCharge = Math.min(feverNeed(), state.feverCharge + 1);

    // chest meter and goals
    state.chestCharge++;
    if (state.chestCharge >= B.CHEST_EVERY) {
      state.chestCharge = 0;
      state.chestsReady = Math.min(MAX_CHESTS, state.chestsReady + 1);
      emit({ type: 'chest-ready', ready: state.chestsReady });
    }
    bumpGoals('crack', 1);
    if (geode.rarity !== 'COMMON') bumpGoals('rare', 1);
    if (geode.isMega) bumpGoals('mega', 1);
    if (inTutorial() && lessonRock >= B.TUTORIAL_RARE_ROCK && geode.rarity !== 'COMMON') lessonRareDone = true;

    // 5. split
    const result: CrackResult = {
      grade, tier, crystalId: crystal.id, rarity: geode.rarity, coins: value, gems: crackGems,
      isMega: geode.isMega, isAuto, isNewCrystal: isNew, streak, fever,
    };
    split = { t: 0, result, duration: fever || feverActive ? B.FEVER_SPLIT_TIME : B.SPLIT_TIME };
    mode = 'split';
    emit({ type: 'split', result });

    // 6. offer or pay
    if (!isAuto && geode.rarity !== 'COMMON' && !fever && !feverActive && !inTutorial()) {
      held = value;
      offer = { value, timeLeft: B.RECUT_OFFER_SECONDS, duration: B.RECUT_OFFER_SECONDS };
      payout(0, unpaidGems, 'crack');
      emit({ type: 'recut-offer', value, crystalId: crystal.id });
    } else payout(value, unpaidGems, 'crack');
    unpaidGems = 0;

    if (boost) {
      state.boostCracks--;
      if (state.boostCracks <= 0) emit({ type: 'boost-end' });
    }
  }

  function shelfFull(tier: number): boolean {
    return getTier(tier).crystalIds.every((id) => (state.discovered[id] ?? 0) > 0);
  }

  function resolveDial(): void {
    if (!dial) return;
    const success = inArc(dial.angle, dial.windowStart, dial.windowSize);
    const coins = Math.max(1, B.niceCoins(held * (success ? B.RECUT_WIN_MULT : B.RECUT_FAIL_MULT)));
    held = 0;
    dial.result = success ? 'win' : 'miss';
    dial.resultT = 0;
    emit({ type: 'recut-result', success, coins });
    payout(coins, 0, 'recut');
    if (success) bumpGoals('recut', 1);
    save();
  }

  // ---------------------------------------------------------------- frame step

  function step(dt: number): void {
    play += dt;
    phaseTime += dt;
    saveTimer += dt;
    if (saveTimer >= B.AUTOSAVE_SECONDS) {
      save();
      announceDaily(); // the date may have rolled over while playing
    }
    if (mode === 'offline') return;
    // A fever charge handed out as a reward starts on the rock already waiting.
    if (
      mode === 'ready' && recover <= 0 && !feverActive && state.feverCharge >= feverNeed() &&
      geode.hitsDone === 0 && !geode.isMega
    ) startFever();

    if (feverActive) {
      feverLeft -= dt;
      if (feverLeft <= 0) endFever();
    }
    if (hitAge !== null) hitAge += dt;
    if (locked === null) {
      const speed =
        B.needleSpeed(geode.tier) *
        Math.pow(B.MEGA_SPEEDUP, Math.min(geode.hitsDone, B.MEGA_HITS - 1)) *
        (feverActive ? B.FEVER_NEEDLE_SPEED : 1) *
        (inTutorial() ? B.TUTORIAL_NEEDLE_SPEED : 1);
      needlePhase = (needlePhase + dt * speed) % 1;
    }
    // Buddies wait out the tutorial so every strike in it is the player's own.
    const interval = inTutorial() ? 0 : B.chiselInterval(state.chiselLevel);
    if (interval > 0) chiselTimer = Math.min(interval, chiselTimer + dt);

    switch (mode) {
      case 'ready':
        if (recover > 0) {
          recover -= dt;
          if (recover <= 0) {
            recover = 0;
            locked = null;
          }
        } else if (
          interval > 0 &&
          chiselTimer >= interval - EPSILON &&
          play - lastTapAt >= B.CHISEL_PLAYER_GRACE &&
          time - geode.spawnedAt >= B.SPAWN_TIME
        ) {
          chiselTimer = 0;
          startSwing(true);
        }
        break;
      case 'swing':
        swing.t += dt / B.SWING_TIME;
        if (swing.t >= 1 - EPSILON) impact();
        break;
      case 'split':
        if (!split) {
          spawnNext();
          break;
        }
        split.t += dt;
        if (offer) {
          offer.timeLeft = Math.max(0, offer.timeLeft - dt);
          if (offer.timeLeft <= 0) {
            sellHeldCoins();
            spawnNext();
          }
        } else if (split.t >= split.duration) spawnNext();
        break;
      case 'recut':
        if (!dial) {
          spawnNext();
          break;
        }
        if (split) split.t += dt;
        if (dial.result === null) {
          dial.t += dt;
          dial.angle = (dialStart + B.RECUT_DIAL_SPEED * dial.t) % TAU;
          // Ignored dial: sell at face value.
          if (dial.t >= B.RECUT_TIMEOUT) spawnNext();
        } else {
          dial.resultT += dt;
          if (dial.resultT >= B.RECUT_RESULT_TIME) spawnNext();
        }
        break;
    }
  }

  // ---------------------------------------------------------------- actions

  function tap(): void {
    if (pauses.size > 0 || mode === 'offline') return;
    lastTapAt = play;
    switch (mode) {
      case 'ready':
        if (recover > 0 || time - geode.spawnedAt < B.SPAWN_TIME / 2) return;
        startSwing(false);
        return;
      case 'split':
        if (!split) return;
        if (offer) {
          // The tail of a fast double tap must not sell an offer nobody has read yet.
          if (split.t < B.RECUT_OFFER_ARM) return;
          sellHeldCoins();
          save();
        }
        if (split.t >= SKIP_AFTER) spawnNext();
        return;
      case 'recut':
        if (!dial) return;
        if (dial.result === null) {
          if (dial.t >= DIAL_ARM) resolveDial();
        } else if (dial.resultT >= RESULT_SKIP_AFTER) spawnNext();
        return;
      default:
        return;
    }
  }

  function spend(cost: number): boolean {
    if (!(state.coins >= cost)) return deny();
    state.coins -= cost;
    return true;
  }

  function buy(kind: UpgradeKind): boolean {
    const level = state[LEVEL_KEY[kind]];
    if (level >= levelCap(kind)) return deny();
    if (!spend(B.upgradeCost(kind, level))) return false;
    payout(0, raise(kind, 1), 'level');
    bumpGoals('upgrade', 1);
    save();
    return true;
  }

  function claimOffline(): number {
    const coins = pendingOfflineCoins;
    if (coins <= 0) return 0;
    pendingOfflineCoins = 0;
    if (mode === 'offline') {
      mode = 'ready';
      lastTapAt = play;
    }
    payout(coins, 0, 'offline');
    save();
    return coins;
  }

  function computeOffline(): number {
    const coins = B.offlineEarnings({
      chiselLevel: state.chiselLevel,
      elapsedMs: now() - state.lastSeen,
      tier: state.selectedTier,
      hammerLevel: state.hammerLevel,
      stars: B.masteryStars(state.tierCracks[state.selectedTier - 1] ?? 0),
      globalMult: globalMult(),
    });
    return Number.isFinite(coins) && coins >= B.OFFLINE_MIN_CLAIM ? coins : 0;
  }

  function prestigeInfo(): PrestigeInfo {
    const unlocked = state.unlockedTier >= B.PRESTIGE_TIER;
    const shards = B.prestigeShards(state.lifetimeCoins, state.totalShards);
    return {
      eligible: unlocked && shards > 0,
      unlocked,
      shards,
      totalShards: state.totalShards,
      multiplier: B.shardMult(state.totalShards),
      nextMultiplier: B.shardMult(state.totalShards + shards),
      nextShardAt: B.nextShardAt(state.lifetimeCoins, state.totalShards),
    };
  }

  function resetSession(): void {
    endFever();
    held = 0;
    streak = 0;
    missStreak = 0;
    guardReadyAt = 0;
    chiselTimer = 0;
    lastGrade = null;
  }

  /** Coin goals handed out at a later place would be out of reach after starting over. */
  function rescaleGoals(): void {
    for (const goal of state.goals) {
      if (goal.progress >= goalFor(goal.index, goal.tier).target) continue;
      goal.tier = 1;
      goal.progress = Math.min(goal.progress, goalFor(goal.index, 1).target - 1);
    }
  }

  function setTutorial(step: number): void {
    if (!Number.isFinite(step)) return;
    const was = inTutorial();
    state.tutorial = Math.max(0, Math.min(B.TUTORIAL_DONE, Math.floor(step)));
    if (!was && inTutorial()) {
      // A replay: count rocks afresh and clear anything the lesson must not show.
      lessonRock = 1;
      lessonRareDone = false;
      if (untouched() && (geode.isMega || geode.isGolden)) rigGeode({ isMega: false, isGolden: false, hitsNeeded: 1 });
    }
    save();
    announceDaily();
  }

  // ---------------------------------------------------------------- QA hook

  /** Get back to an untouched, ready rock. */
  function readyUp(): void {
    claimOffline();
    if (mode === 'swing') impact();
    releaseHeld();
    if (mode !== 'ready') spawnNext();
    lastTapAt = play;
    recover = 0;
    locked = null;
    hitGrades = [];
    playerStruck = false;
  }

  function rigGeode(patch: Partial<ActiveGeode>): void {
    geode = { ...geode, id: nextGeodeId++, hitsDone: 0, spawnedAt: time - B.SPAWN_TIME, ...patch };
    hitAge = null;
    emit({ type: 'spawn', geode });
  }

  function rigRarity(rarity: Rarity): void {
    rigGeode({
      rarity, crystalId: crystalFor(geode.tier, rarity, 0), isTeaser: rarity !== 'COMMON',
      isGolden: false, isMega: false, hitsNeeded: 1,
    });
  }

  installDebugHook({
    phase: () => view.phase,
    coins: () => state.coins,
    gems: () => state.gems,
    streak: () => streak,
    artisanLevel: () => state.artisanLevel,
    tier: () => state.selectedTier,
    feverActive: () => feverActive,
    lastGrade: () => lastGrade,
    particles: () => 0,
    totalCracks: () => state.totalCracks,
    needle: () => view.needle,
    audioState: () => 'none',
    forceFever: () => op(() => {
      claimOffline();
      releaseHeld();
      startFever();
      if (mode === 'ready' && geode.isMega && geode.hitsDone === 0) rigGeode({ isMega: false, hitsNeeded: 1 });
    }),
    forceRecut: () => op(() => {
      readyUp();
      endFever();
      rigRarity('EPIC');
    }),
    forceMega: () => op(() => {
      readyUp();
      endFever();
      rigGeode({ isMega: true, isGolden: false, hitsNeeded: B.MEGA_HITS });
    }),
    forceGolden: () => op(() => {
      readyUp();
      rigGeode({ isGolden: true, isMega: false, hitsNeeded: 1 });
    }),
    forceRarity: (rarity) => op(() => {
      readyUp();
      rigRarity(rarity);
    }),
    forceChest: () => op(() => {
      state.chestsReady = Math.min(MAX_CHESTS, state.chestsReady + 1);
      emit({ type: 'chest-ready', ready: state.chestsReady });
      save();
    }),
    skipTutorial: () => op(() => setTutorial(B.TUTORIAL_DONE)),
    grantXp: (n: number) => op(() => {
      if (!Number.isFinite(n) || n <= 0) return;
      gainXp(Math.floor(n));
      save();
    }),
    grantCoins: (n: number) => op(() => {
      if (!Number.isFinite(n) || n <= 0) return;
      state.coins += n;
      state.lifetimeCoins += n;
      save();
    }),
    grantGems: (n: number) => op(() => {
      if (!Number.isFinite(n) || n <= 0) return;
      state.gems += Math.floor(n);
      save();
    }),
  });

  // ---------------------------------------------------------------- boot

  if (inTutorial()) lessonRock = state.rockCount;
  fillGoals();
  spawnNext();
  pendingOfflineCoins = computeOffline();
  if (pendingOfflineCoins > 0) mode = 'offline';
  queue.length = 0; // nobody is listening yet: the opening events go out with the first unpaused update
  sync();

  return {
    update(dt: number): void {
      const d = dt > 0 ? Math.min(dt, B.MAX_DT) : 0;
      if (!booted && pauses.size === 0) {
        booted = true;
        geode.spawnedAt = time; // drop in now, not behind the title screen
        emit({ type: 'spawn', geode });
        if (pendingOfflineCoins > 0) emit({ type: 'offline-ready', coins: pendingOfflineCoins });
        announceDaily();
        commit();
      }
      time += d;
      if (pauses.size === 0 && d > 0) step(d);
      commit();
    },
    view: () => view,
    state: () => state,
    on(fn) {
      listeners.push(fn);
      return () => {
        const i = listeners.indexOf(fn);
        if (i >= 0) listeners.splice(i, 1);
      };
    },
    tap: () => op(tap),

    buyHammer: () => op(() => buy('hammer')),
    buyLuck: () => op(() => buy('luck')),
    buyChisel: () => op(() => buy('chisel')),

    unlockNextTier: () => op(() => {
      if (state.unlockedTier >= MAX_TIER) return deny();
      const tier = state.unlockedTier + 1;
      const cost = getTier(tier).unlockCost;
      if (!(state.coins >= cost)) return deny();
      const hadOffer = offer !== null || dial !== null;
      releaseHeld();
      state.coins -= cost;
      state.unlockedTier = tier;
      state.selectedTier = tier;
      emit({ type: 'unlock-tier', tier });
      emit({ type: 'select-tier', tier });
      if (hadOffer && mode === 'split') spawnNext();
      else moveToSelectedTier();
      save();
      return true;
    }),

    selectTier: (tier: number) => op(() => {
      if (!Number.isInteger(tier) || tier < 1 || tier > state.unlockedTier) return deny();
      if (tier === state.selectedTier) return true;
      const hadOffer = offer !== null || dial !== null;
      releaseHeld();
      state.selectedTier = tier;
      emit({ type: 'select-tier', tier });
      // releaseHeld already spawned on the new tier if it came off the dial.
      if (hadOffer && mode === 'split') spawnNext();
      else moveToSelectedTier();
      save();
      return true;
    }),

    purchaseSpecialHammer: (id) => op(() => {
      const def = getHammer(id);
      if (!def || state.ownedHammers.includes(id) || !(state.gems >= def.gemCost)) return deny();
      state.gems -= def.gemCost;
      state.ownedHammers.push(id);
      emit({ type: 'buy-hammer', id });
      equip(id);
      save();
      return true;
    }),
    equipHammer: (id) => op(() => {
      if (id !== 'standard' && !state.ownedHammers.includes(id)) return deny();
      if (id === state.equippedHammer) return true;
      equip(id);
      save();
      return true;
    }),

    sellOffer: () => op(() => {
      if (mode !== 'split' || !offer || !split) return;
      lastTapAt = play;
      sellHeldCoins();
      save();
      if (split.t >= SKIP_AFTER) spawnNext();
    }),
    startRecut: () => op(() => {
      if (mode !== 'split' || !offer) return;
      lastTapAt = play;
      offer = null;
      mode = 'recut';
      dialStart = rng() * TAU;
      // The target sits well ahead of the needle so there is time to read it.
      const lead = 1.8 + rng() * (TAU - 1.8 - B.RECUT_WINDOW - 0.4);
      dial = {
        angle: dialStart, windowStart: (dialStart + lead) % TAU, windowSize: B.RECUT_WINDOW,
        t: 0, result: null, resultT: 0,
      };
      emit({ type: 'recut-start' });
    }),

    claimShelf: (tier: number) => op(() => {
      if (
        !Number.isInteger(tier) || tier < 1 || tier > MAX_TIER ||
        state.shelfClaimed.includes(tier) || !shelfFull(tier)
      ) return deny();
      state.shelfClaimed.push(tier);
      state.gems += B.SHELF_GEMS;
      emit({ type: 'shelf-claim', tier });
      payout(0, B.SHELF_GEMS, 'shelf');
      save();
      return true;
    }),

    pendingOffline: () => pendingOfflineCoins,
    claimOffline: () => op(claimOffline),

    prestigeInfo,
    prestige: () => op(() => {
      if (!prestigeInfo().eligible) return deny();
      claimOffline();
      if (held > 0) sellHeldCoins();
      const shards = prestigeInfo().shards; // after the sale, which can only add
      resetSession();
      state.totalShards += shards;
      state.coins = 0;
      state.hammerLevel = 1;
      state.luckLevel = 1;
      state.chiselLevel = 0;
      state.unlockedTier = 1;
      state.selectedTier = 1;
      state.feverCharge = Math.min(state.feverCharge, feverNeed());
      rescaleGoals();
      emit({ type: 'prestige', shards });
      spawnNext();
      save();
      return true;
    }),

    claimSecret: (id) => op(() => {
      emit({ type: 'secret', id });
      if (id !== 'cat' || time < catReadyAt) return 0;
      catReadyAt = time + B.CAT_COOLDOWN;
      state.gems += B.CAT_GEMS;
      payout(0, B.CAT_GEMS, 'secret');
      save();
      return B.CAT_GEMS;
    }),

    costs: () => ({
      hammer: B.hammerCost(state.hammerLevel),
      luck: B.luckCost(state.luckLevel),
      chisel: B.chiselUpgradeCost(state.chiselLevel),
      nextTier: state.unlockedTier >= MAX_TIER ? null : getTier(state.unlockedTier + 1).unlockCost,
    }),
    coinMultiplier: globalMult,

    setPaused(paused: boolean, reason = 'default'): void {
      if (paused) pauses.add(reason);
      else pauses.delete(reason);
    },
    setOption: (key, value) => op(() => {
      state[key] = value;
      announceOptions();
    }),
    setVolume: (key, value) => op(() => {
      if (!Number.isFinite(value)) return;
      state[key] = Math.max(0, Math.min(1, value));
      announceOptions();
    }),

    levelRoad: () => {
      const claimable: number[] = [];
      for (let level = 2; level <= state.artisanLevel; level++) {
        if (!state.claimedLevels.includes(level)) claimable.push(level);
      }
      return {
        level: state.artisanLevel,
        xp: state.artisanXp,
        xpNeeded: B.xpForLevel(state.artisanLevel),
        claimed: [...state.claimedLevels],
        claimable,
      };
    },
    claimLevel: (level: number) => op(() => {
      if (
        !Number.isInteger(level) || level < 2 || level > state.artisanLevel || state.claimedLevels.includes(level)
      ) return refuse();
      state.claimedLevels = [...state.claimedLevels, level].sort((a, b) => a - b);
      const paid = grant(priced(levelRewards(level)), 'level', (list) => ({ type: 'level-reward', level, rewards: list }));
      save();
      return paid;
    }),

    goals: () => state.goals.map((goal, slot) => {
      const def = goalFor(goal.index, goal.tier);
      return { slot, def: { ...def, rewards: priced(def.rewards) }, progress: goal.progress, done: goal.progress >= def.target };
    }),
    claimGoal: (slot: number) => op(() => {
      const goal = state.goals[slot];
      if (!goal) return refuse();
      const def = goalFor(goal.index, goal.tier);
      if (goal.progress < def.target) return refuse();
      state.goals[slot] = newGoal();
      const paid = grant(priced(def.rewards), 'goal', (list) => ({ type: 'goal-claimed', slot, rewards: list }));
      save();
      return paid;
    }),

    chest: () => ({ ready: state.chestsReady, charge: state.chestCharge, need: B.CHEST_EVERY }),
    openChest: () => op(() => {
      if (state.chestsReady <= 0) return refuse();
      state.chestsReady--;
      const rewards = priced(chestRewards(state.selectedTier, [rng(), rng(), rng()]));
      const paid = grant(rewards, 'chest', (list) => ({ type: 'chest-opened', rewards: list }));
      save();
      return paid;
    }),

    daily,
    claimDaily: () => op(() => {
      const info = daily();
      if (!info.claimable) return refuse();
      state.dailyLast = today();
      state.dailyCount++;
      const rewards = priced(dailyRewards(info.day, state.selectedTier));
      const paid = grant(rewards, 'daily', (list) => ({ type: 'daily-claimed', day: info.day, rewards: list }));
      save();
      return paid;
    }),

    setTutorial: (step: number) => op(() => setTutorial(step)),
    markTip: (id: string) => op(() => {
      if (typeof id !== 'string' || !id || state.tips.includes(id)) return;
      state.tips.push(id);
      save();
    }),

    onHidden: () => op(() => {
      if (mode === 'swing') impact(); // the blow already thrown still counts
      releaseHeld();
      save();
      hidden = true;
    }),
    onVisible: () => op(() => {
      hidden = false;
      announceDaily();
      if (mode === 'offline') return;
      const coins = computeOffline();
      if (coins > 0) {
        if (mode === 'swing') impact();
        releaseHeld();
        if (mode === 'split') spawnNext();
        pendingOfflineCoins = coins;
        mode = 'offline';
        if (booted) emit({ type: 'offline-ready', coins }); // else the first update announces it
      } else save();
    }),

    resetSave: () => op(() => {
      if (held > 0) sellHeldCoins();
      const { muted, music, musicVol, sfxVol, haptics } = state;
      resetSession();
      pendingOfflineCoins = 0;
      catReadyAt = 0;
      try {
        storage.clear();
      } catch (err) {
        console.warn('clear failed', err);
      }
      Object.assign(state, storage.load(), { muted, music, musicVol, sfxVol, haptics });
      dailyAnnounced = '';
      lessonRock = 0;
      lessonRareDone = false;
      fillGoals();
      emit({ type: 'reset' });
      spawnNext();
      save();
    }),

    flush: () => op(() => {
      releaseHeld();
      save();
    }),
  };

  /** A claim that cannot be made. */
  function refuse(): null {
    deny();
    return null;
  }

  function announceOptions(): void {
    const { muted, music, musicVol, sfxVol, haptics } = state;
    emit({ type: 'options', muted, music, musicVol, sfxVol, haptics });
    save();
  }

  function equip(id: EquippedHammer): void {
    const full = state.feverCharge >= feverNeed();
    state.equippedHammer = id;
    // A shorter fever threshold must not leave the meter over-full, and a full one stays full.
    state.feverCharge = full ? feverNeed() : Math.min(state.feverCharge, feverNeed() - 1);
    emit({ type: 'equip-hammer', id });
  }
}
