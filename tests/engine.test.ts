/**
 * Engine behaviour through the public Engine interface only (docs/CONTRACT.md, "Engine rules").
 * Time is driven by update(), randomness by a fixed value and the wall clock by a variable.
 * rng 0.99 rolls a COMMON crystal with no teaser; rng 0.02 rolls an EPIC one.
 */
import { describe, expect, it } from 'vitest';
import * as B from '../src/game/balance';
import { createEngine } from '../src/game/engine';
import { SAVE_KEY, createStorage, defaultSave } from '../src/save/storage';
import type { Engine, GameEvent, HitGrade, RenderView, SaveState } from '../src/shared/types';

const T0 = 1_750_000_000_000;
const HOUR = 3_600_000;
const COMMON = 0.99;
const EPIC = 0.02;
const FINE = 1 / 240; // small enough not to step over the jackpot core

type Of<T extends GameEvent['type']> = Extract<GameEvent, { type: T }>;

interface Harness {
  engine: Engine;
  events: GameEvent[];
  rng: number;
  clock: number;
  of<T extends GameEvent['type']>(type: T): Array<Of<T>>;
  stored(): SaveState;
  step(seconds: number, dt?: number): void;
  until(done: () => boolean, maxSeconds?: number, dt?: number): void;
}

function setup(save: Partial<SaveState> = {}, rng: number = COMMON): Harness {
  const data = new Map<string, string>();
  data.set(SAVE_KEY, JSON.stringify({ ...defaultSave(T0), ...save }));
  const storage = createStorage({
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  });
  const events: GameEvent[] = [];
  const h = {
    events,
    rng,
    clock: T0,
    of: <T extends GameEvent['type']>(type: T) => events.filter((e): e is Of<T> => e.type === type),
    stored: () => storage.load(),
    step(seconds: number, dt = 1 / 60) {
      for (let t = 0; t < seconds; t += dt) h.engine.update(dt);
    },
    until(done: () => boolean, maxSeconds = 20, dt = 1 / 60) {
      for (let t = 0; !done(); t += dt) {
        if (t > maxSeconds) throw new Error(`condition not reached within ${maxSeconds}s (phase ${h.engine.view().phase})`);
        h.engine.update(dt);
      }
    },
  } as Harness;
  h.engine = createEngine({ storage, rng: () => h.rng, now: () => h.clock });
  h.engine.on((e) => events.push(e));
  h.engine.update(1 / 60);
  return h;
}

const isReady = (v: RenderView): boolean =>
  (v.phase === 'IDLE' || v.phase === 'FEVER') &&
  !v.swing && !v.split && !v.recutOffer &&
  v.time - v.geode.spawnedAt >= B.SPAWN_TIME &&
  v.geode.hitsDone < v.geode.hitsNeeded;

function needleFits(v: RenderView, grade: HitGrade): boolean {
  const d = Math.abs(v.needle - 0.5);
  const z = v.zones;
  if (grade === 'JACKPOT') return d <= z.jackpotHalf * 0.8;
  if (grade === 'PERFECT') return d > z.jackpotHalf * 1.2 && d <= z.perfectHalf * 0.85;
  if (grade === 'GOOD') return d > z.perfectHalf * 1.15 && d <= z.goodHalf * 0.85;
  return d > z.goodHalf * 1.1;
}

/** Waits for a ready geode and the right needle position, swings once and waits for the impact. */
function strike(h: Harness, grade: HitGrade = 'PERFECT'): Of<'impact'> {
  const swings = h.of('swing').length;
  const impacts = h.of('impact').length;
  h.until(() => {
    const v = h.engine.view();
    if (isReady(v) && needleFits(v, grade)) h.engine.tap();
    return h.of('swing').length > swings;
  }, 30, FINE);
  h.until(() => h.of('impact').length > impacts, 2);
  return h.of('impact')[impacts]!;
}

/** Strikes until the current geode splits, then returns the split. */
function crack(h: Harness, grade: HitGrade = 'PERFECT'): Of<'split'> {
  const splits = h.of('split').length;
  for (let i = 0; i < B.MEGA_HITS && h.of('split').length === splits; i++) strike(h, grade);
  h.until(() => h.of('split').length > splits, 2);
  return h.of('split')[splits]!;
}

const lastPayout = (h: Harness): Of<'payout'> => h.of('payout').at(-1)!;

describe('start and striking', () => {
  it('starts idle with a tier 1 geode announced on the first update', () => {
    const h = setup();
    const v = h.engine.view();
    expect(v.phase).toBe('IDLE');
    expect(v.geode.tier).toBe(1);
    expect(v.geode.hitsNeeded).toBe(1);
    expect(h.of('spawn')).toHaveLength(1);
    expect(h.engine.state().rockCount).toBe(1);
  });

  it('lands the impact SWING_TIME after the tap and ignores taps mid-swing', () => {
    const h = setup();
    h.step(B.SPAWN_TIME + 0.05);
    h.engine.tap();
    h.engine.tap();
    expect(h.of('swing')).toHaveLength(1);
    expect(h.of('impact')).toHaveLength(0);
    h.step(B.SWING_TIME + 0.05);
    expect(h.of('impact')).toHaveLength(1);
  });

  it('ignores taps while the geode is still dropping in', () => {
    const h = setup();
    h.engine.tap();
    expect(h.of('swing')).toHaveLength(0);
  });

  it.each(['MISS', 'GOOD', 'PERFECT', 'JACKPOT'] as const)('grades %s from the needle at the tap', (grade) => {
    const h = setup();
    expect(strike(h, grade).grade).toBe(grade);
    expect(h.of('swing')[0]!.grade).toBe(grade);
  });

  it('credits the coins it announces and spawns the next geode', () => {
    const h = setup();
    const first = h.engine.view().geode.id;
    const split = crack(h, 'GOOD');
    expect(split.result.coins).toBeGreaterThan(0);
    expect(h.engine.state().coins).toBe(split.result.coins);
    expect(h.engine.state().lifetimeCoins).toBe(split.result.coins);
    expect(lastPayout(h)).toMatchObject({ coins: split.result.coins, source: 'crack' });
    expect(h.engine.state().totalCracks).toBe(1);
    expect(h.engine.state().tierCracks[0]).toBe(1);
    h.until(() => h.engine.view().geode.id !== first, B.SPLIT_TIME + 0.5);
  });

  it('pays more for a better grade', () => {
    const miss = crack(setup(), 'MISS').result.coins;
    const good = crack(setup(), 'GOOD').result.coins;
    const perfect = crack(setup(), 'PERFECT').result.coins;
    expect(good).toBeGreaterThan(miss);
    expect(perfect).toBeGreaterThan(good);
  });

  it('builds the streak on PERFECT and JACKPOT and breaks it on GOOD', () => {
    const h = setup();
    crack(h, 'PERFECT');
    crack(h, 'JACKPOT');
    expect(h.engine.view().streak).toBe(2);
    crack(h, 'GOOD');
    expect(h.engine.view().streak).toBe(0);
    expect(h.of('streak-lost')[0]!.from).toBe(2);
  });

  it('lets the Streak-Guard hammer save one broken streak per cooldown', () => {
    const h = setup({ ownedHammers: ['guard'], equippedHammer: 'guard' });
    crack(h, 'PERFECT');
    crack(h, 'PERFECT');
    crack(h, 'GOOD');
    expect(h.engine.view().streak).toBe(2);
    expect(h.of('streak-saved')).toHaveLength(1);
    crack(h, 'GOOD');
    expect(h.engine.view().streak).toBe(0);
  });

  it('widens the Perfect zone after misses in a row', () => {
    const h = setup();
    const before = h.engine.view().zones.perfectHalf;
    for (let i = 0; i < B.MISS_ASSIST_AFTER; i++) crack(h, 'MISS');
    h.until(() => isReady(h.engine.view()), 5);
    expect(h.engine.view().zones.perfectHalf).toBeCloseTo(before + B.MISS_ASSIST_BONUS);
  });

  it('pays gems for a JACKPOT', () => {
    const h = setup({ discovered: { 'chalk-quartz': 1, 'pebble-agate': 1 } });
    const split = crack(h, 'JACKPOT');
    expect(split.result.gems).toBe(B.JACKPOT_GEMS);
    expect(h.engine.state().gems).toBe(B.JACKPOT_GEMS);
  });

  it('freezes everything but time while paused', () => {
    const h = setup();
    h.step(1);
    h.engine.setPaused(true);
    const { needle, time } = h.engine.view();
    h.step(1);
    h.engine.tap();
    expect(h.engine.view().needle).toBe(needle);
    expect(h.engine.view().time).toBeGreaterThan(time);
    expect(h.of('swing')).toHaveLength(0);
    h.engine.setPaused(false);
    h.engine.tap();
    expect(h.of('swing')).toHaveLength(1);
  });
});

describe('progress', () => {
  it('awards a first discovery once', () => {
    const h = setup();
    const split = crack(h, 'GOOD');
    expect(split.result.isNewCrystal).toBe(true);
    expect(h.of('new-crystal')).toHaveLength(1);
    expect(h.engine.state().gems).toBe(B.DISCOVERY_GEMS.COMMON);
    expect(crack(h, 'GOOD').result.isNewCrystal).toBe(false);
    expect(h.engine.state().discovered[split.result.crystalId]).toBe(2);
  });

  it('announces a completed shelf, then pays it on claim', () => {
    const discovered = { 'chalk-quartz': 1, 'milky-opal': 1, 'honey-calcite': 1, 'dew-prism': 1, 'dawn-star': 1 };
    const h = setup({ discovered });
    expect(h.engine.claimShelf(1)).toBe(false);
    expect(h.engine.view().geode.crystalId).toBe('pebble-agate');
    crack(h, 'GOOD');
    expect(h.of('shelf-complete')).toEqual([{ type: 'shelf-complete', tier: 1 }]);
    const gems = h.engine.state().gems;
    expect(h.engine.claimShelf(1)).toBe(true);
    expect(h.engine.state().gems).toBe(gems + B.SHELF_GEMS);
    expect(h.engine.coinMultiplier()).toBeCloseTo(1 + B.SHELF_BONUS);
    expect(h.engine.claimShelf(1)).toBe(false);
    expect(h.engine.claimShelf(2)).toBe(false);
  });

  it('gives a mastery star at 10 cracks on a tier', () => {
    const h = setup({ tierCracks: [9, 0, 0, 0, 0, 0, 0, 0] });
    crack(h);
    expect(h.of('star-up')).toEqual([{ type: 'star-up', tier: 1, stars: 2 }]);
  });

  it('levels the artisan and changes era', () => {
    const h = setup({ artisanLevel: 3, artisanXp: B.xpForLevel(3) - 1 });
    crack(h);
    expect(h.engine.state().artisanLevel).toBe(4);
    expect(h.of('level-up')[0]!.level).toBe(4);
    expect(h.of('era-up')[0]!.era).toBe(1);
    expect(h.engine.view().era).toBe(1);
  });
});

describe('Mega-Geodes', () => {
  it('makes every 5th rock a three-hit Mega-Geode', () => {
    const h = setup();
    const seen: boolean[] = [];
    for (let i = 0; i < 10; i++) {
      h.until(() => isReady(h.engine.view()), 10);
      const geode = h.engine.view().geode;
      seen.push(geode.isMega);
      expect(geode.hitsNeeded).toBe(geode.isMega ? B.MEGA_HITS : 1);
      expect(crack(h).result.isMega).toBe(geode.isMega);
    }
    expect(seen).toEqual([false, false, false, false, true, false, false, false, false, true]);
  });

  it('splits only on the third hit and pays the Mega gems', () => {
    const h = setup({ rockCount: 4, discovered: { 'chalk-quartz': 1, 'pebble-agate': 1 } });
    expect(h.engine.view().geode.isMega).toBe(true);
    for (let hit = 1; hit < B.MEGA_HITS; hit++) {
      strike(h);
      expect(h.engine.view().geode.hitsDone).toBe(hit);
      expect(h.of('split')).toHaveLength(0);
    }
    strike(h);
    h.until(() => h.of('split').length === 1, 2);
    expect(h.of('split')[0]!.result.gems).toBe(B.MEGA_GEMS);
  });

  it('speeds the needle up after each hit', () => {
    const h = setup({ rockCount: 4 });
    const speed = (): number => {
      let top = 0;
      for (let i = 0; i < 300; i++) {
        const before = h.engine.view().needle;
        h.engine.update(FINE);
        top = Math.max(top, Math.abs(h.engine.view().needle - before) / FINE);
      }
      return top;
    };
    h.step(0.5);
    const first = speed();
    strike(h);
    h.step(B.HIT_RECOVER_TIME + 0.05);
    expect(speed() / first).toBeCloseTo(B.MEGA_SPEEDUP, 1);
  });
});

describe('Gold Fever', () => {
  const toFever = (h: Harness): void => h.until(() => h.engine.view().feverActive, B.SPLIT_TIME + 1);

  it('starts on the 10th crack, doubles Perfect, then ends', () => {
    const h = setup();
    const perfect = h.engine.view().zones.perfectHalf;
    for (let i = 0; i < B.FEVER_EVERY - 1; i++) crack(h);
    expect(h.of('fever-start')).toHaveLength(0);
    expect(h.engine.state().feverCharge).toBe(B.FEVER_EVERY - 1);
    crack(h);
    toFever(h);
    h.until(() => isReady(h.engine.view()), 3);
    expect(h.of('fever-start')).toHaveLength(1);
    expect(h.engine.view().phase).toBe('FEVER');
    expect(h.engine.view().zones.perfectHalf).toBeCloseTo(Math.min(B.PERFECT_CAP, perfect * B.FEVER_ZONE_MULT));
    h.until(() => !h.engine.view().feverActive, B.FEVER_DURATION + 3);
    expect(h.of('fever-end')).toHaveLength(1);
  });

  it('comes every 7 cracks with the Fever Crusher', () => {
    const h = setup({ ownedHammers: ['fever'], equippedHammer: 'fever' });
    for (let i = 0; i < B.FEVER_EVERY_CRUSHER - 1; i++) crack(h);
    expect(h.of('fever-start')).toHaveLength(0);
    crack(h);
    toFever(h);
  });

  it('has no megas, no offers and no charging while it lasts', () => {
    const h = setup({ feverCharge: B.FEVER_EVERY - 1, rockCount: 2 });
    crack(h);
    h.rng = EPIC;
    toFever(h);
    for (let i = 0; i < 3; i++) {
      h.until(() => isReady(h.engine.view()), 3);
      expect(h.engine.view().geode.isMega).toBe(false);
      const split = crack(h);
      expect(split.result.fever).toBe(true);
    }
    expect(h.of('recut-offer')).toHaveLength(0);
    expect(h.engine.state().feverCharge).toBe(0);
  });
});

describe('Re-Cut offer', () => {
  const offer = (): { h: Harness; value: number } => {
    const h = setup({}, EPIC);
    crack(h, 'GOOD');
    h.until(() => h.of('recut-offer').length === 1, 2);
    return { h, value: h.of('recut-offer')[0]!.value };
  };

  const dialInWindow = (v: RenderView): boolean => {
    const turn = Math.PI * 2;
    const past = (((v.recut!.angle - v.recut!.windowStart) % turn) + turn) % turn;
    return past > v.recut!.windowSize * 0.2 && past < v.recut!.windowSize * 0.8;
  };

  const dialOutside = (v: RenderView): boolean => {
    const turn = Math.PI * 2;
    const past = (((v.recut!.angle - v.recut!.windowStart) % turn) + turn) % turn;
    return past > v.recut!.windowSize + 0.5 && past < turn - 0.5;
  };

  it('holds the coins until the offer is settled', () => {
    const { h, value } = offer();
    expect(value).toBeGreaterThan(0);
    expect(h.engine.state().coins).toBe(0);
    expect(h.engine.view().recutOffer?.value).toBe(value);
  });

  it('sells at face value', () => {
    const { h, value } = offer();
    h.engine.sellOffer();
    expect(h.engine.state().coins).toBe(value);
    expect(lastPayout(h)).toMatchObject({ coins: value, source: 'sell' });
    expect(h.engine.view().recutOffer).toBeNull();
    h.engine.sellOffer();
    expect(h.engine.state().coins).toBe(value);
  });

  it('ignores the tail of a double tap', () => {
    const { h } = offer();
    h.engine.tap();
    expect(h.engine.state().coins).toBe(0);
    expect(h.engine.view().recutOffer).not.toBeNull();
  });

  it('sells on tap', () => {
    const { h, value } = offer();
    h.step(B.RECUT_OFFER_ARM + 0.05);
    h.engine.tap();
    expect(h.engine.state().coins).toBe(value);
  });

  it('sells itself after RECUT_OFFER_SECONDS', () => {
    const { h, value } = offer();
    h.step(B.RECUT_OFFER_SECONDS + 0.3);
    expect(h.engine.state().coins).toBe(value);
  });

  it.each([
    ['win', dialInWindow, true, B.RECUT_WIN_MULT],
    ['miss', dialOutside, false, B.RECUT_FAIL_MULT],
  ] as const)('resolves the dial on a %s', (_name, where, success, mult) => {
    const { h, value } = offer();
    h.engine.startRecut();
    h.step(0.05);
    expect(h.engine.view().phase).toBe('RECUT');
    // A tap just after the dial opens may be ignored as a double tap, so keep trying.
    h.until(() => {
      if (where(h.engine.view())) h.engine.tap();
      return h.of('recut-result').length > 0;
    }, 6, FINE);
    h.step(B.RECUT_RESULT_TIME + 0.2);
    const result = h.of('recut-result')[0]!;
    expect(result.success).toBe(success);
    expect(Math.abs(result.coins - value * mult)).toBeLessThanOrEqual(1);
    expect(h.engine.state().coins).toBe(result.coins);
  });

  it('sells at x1 when the dial is ignored', () => {
    const { h, value } = offer();
    h.engine.startRecut();
    h.step(B.RECUT_TIMEOUT + B.RECUT_RESULT_TIME + 0.5);
    expect(h.engine.state().coins).toBe(value);
    expect(h.engine.view().phase).toBe('IDLE');
  });

  it('never loses held coins when the page is hidden', () => {
    const { h, value } = offer();
    h.engine.onHidden();
    expect(h.stored().coins).toBe(value);
  });
});

describe('purchases', () => {
  it('buys hammer, luck and chisel levels at the listed price and saves at once', () => {
    const h = setup({ coins: 1000 });
    expect(h.engine.costs()).toEqual({
      hammer: B.hammerCost(1), luck: B.luckCost(1), chisel: B.chiselCost(1), nextTier: 250,
    });
    expect(h.engine.buyHammer()).toBe(true);
    expect(h.engine.buyLuck()).toBe(true);
    expect(h.engine.buyChisel()).toBe(true);
    const spent = B.hammerCost(1) + B.luckCost(1) + B.chiselCost(1);
    expect(h.engine.state().coins).toBe(1000 - spent);
    expect(h.stored()).toMatchObject({ coins: 1000 - spent, hammerLevel: 2, luckLevel: 2, chiselLevel: 1 });
    expect(h.of('upgrade').map((e) => e.kind)).toEqual(['hammer', 'luck', 'chisel']);
  });

  it('refuses what the player cannot afford', () => {
    const h = setup();
    expect(h.engine.buyHammer()).toBe(false);
    expect(h.engine.buyLuck()).toBe(false);
    expect(h.engine.buyChisel()).toBe(false);
    expect(h.engine.unlockNextTier()).toBe(false);
    expect(h.engine.purchaseSpecialHammer('magnet')).toBe(false);
    expect(h.engine.state()).toMatchObject({ coins: 0, hammerLevel: 1, luckLevel: 1, chiselLevel: 0, unlockedTier: 1 });
  });

  it('evolves the hammer look at level 5', () => {
    const h = setup({ coins: 1000, hammerLevel: 4 });
    h.engine.buyHammer();
    expect(h.of('hammer-evolve')).toEqual([{ type: 'hammer-evolve', visual: 'iron' }]);
  });

  it('unlocks and switches tiers without counting a new rock', () => {
    const h = setup({ coins: 1000 });
    expect(h.engine.selectTier(2)).toBe(false);
    expect(h.engine.unlockNextTier()).toBe(true);
    expect(h.engine.state().coins).toBe(750);
    expect(h.engine.state().unlockedTier).toBe(2);
    h.engine.selectTier(1);
    h.engine.selectTier(2);
    expect(h.engine.state().selectedTier).toBe(2);
    expect(h.engine.view().geode.tier).toBe(2);
    expect(h.engine.state().rockCount).toBe(1);
  });

  it('has no next tier after T8', () => {
    expect(setup({ unlockedTier: 8 }).engine.costs().nextTier).toBeNull();
  });

  it('buys and equips a special hammer with gems', () => {
    const h = setup({ gems: 100 });
    expect(h.engine.equipHammer('magnet')).toBe(false);
    expect(h.engine.purchaseSpecialHammer('magnet')).toBe(true);
    expect(h.engine.state().gems).toBe(75);
    expect(h.engine.state().ownedHammers).toEqual(['magnet']);
    expect(h.engine.purchaseSpecialHammer('magnet')).toBe(false);
    h.engine.equipHammer('magnet');
    expect(h.engine.state().equippedHammer).toBe('magnet');
    expect(h.engine.coinMultiplier()).toBeCloseTo(1.25);
    h.engine.equipHammer('standard');
    expect(h.engine.coinMultiplier()).toBeCloseTo(1);
  });
});

describe('Auto-Chisel', () => {
  it('cracks on its own with a GOOD, leaving streak and offers alone', () => {
    const h = setup({ chiselLevel: 1 }, EPIC);
    h.step(B.chiselInterval(1) * 3);
    expect(h.of('swing').length).toBeGreaterThanOrEqual(2);
    expect(h.of('swing').every((e) => e.isAuto && e.grade === 'GOOD')).toBe(true);
    expect(h.of('split').length).toBeGreaterThanOrEqual(1);
    expect(h.of('recut-offer')).toHaveLength(0);
    expect(h.engine.view().streak).toBe(0);
    expect(h.engine.state().coins).toBeGreaterThan(0);
  });
});

describe('offline earnings', () => {
  const away = { chiselLevel: 1, lastSeen: T0 - 3 * HOUR };
  const expected = B.offlineEarnings({
    chiselLevel: 1, elapsedMs: 3 * HOUR, tier: 1, hammerLevel: 1, stars: 1, globalMult: 1,
  });

  it('offers the capped amount and pays it once', () => {
    const h = setup(away);
    expect(h.engine.view().phase).toBe('OFFLINE_CLAIM');
    expect(h.of('offline-ready')).toEqual([{ type: 'offline-ready', coins: expected }]);
    expect(h.engine.pendingOffline()).toBe(expected);
    h.step(1);
    h.engine.tap();
    expect(h.of('swing')).toHaveLength(0);
    expect(h.engine.claimOffline()).toBe(expected);
    expect(h.engine.state().coins).toBe(expected);
    expect(h.engine.view().phase).toBe('IDLE');
    expect(h.engine.pendingOffline()).toBe(0);
    expect(h.engine.claimOffline()).toBe(0);
    expect(h.stored().lastSeen).toBe(T0);
  });

  it('keeps lastSeen until the coins are claimed', () => {
    const h = setup(away);
    h.step(B.AUTOSAVE_SECONDS + 1);
    h.engine.flush();
    expect(h.stored().lastSeen).toBe(T0 - 3 * HOUR);
  });

  it('offers nothing without a chisel', () => {
    const h = setup({ lastSeen: T0 - 3 * HOUR });
    expect(h.engine.view().phase).toBe('IDLE');
    expect(h.engine.pendingOffline()).toBe(0);
  });

  it('computes again when the page comes back', () => {
    const h = setup({ chiselLevel: 1 });
    h.engine.onHidden();
    h.clock += HOUR;
    h.engine.onVisible();
    h.step(0.1);
    expect(h.engine.pendingOffline()).toBeGreaterThan(0);
    expect(h.engine.view().phase).toBe('OFFLINE_CLAIM');
  });
});

describe('Starlight Prestige', () => {
  const veteran: Partial<SaveState> = {
    coins: 999, gems: 50, lifetimeCoins: 4_000_000, hammerLevel: 9, luckLevel: 5, chiselLevel: 3,
    unlockedTier: 6, selectedTier: 6, artisanLevel: 7, tierCracks: [40, 5, 0, 0, 0, 0, 0, 0],
    ownedHammers: ['magnet'], equippedHammer: 'magnet', discovered: { 'chalk-quartz': 4 }, shelfClaimed: [1],
  };

  it('is locked below T6', () => {
    const h = setup({ ...veteran, unlockedTier: 5, selectedTier: 5 });
    expect(h.engine.prestigeInfo()).toMatchObject({ unlocked: false, eligible: false });
    expect(h.engine.prestige()).toBe(false);
  });

  it('projects shards and the new multiplier', () => {
    expect(setup(veteran).engine.prestigeInfo()).toEqual({
      unlocked: true, eligible: true, shards: 4, totalShards: 0, multiplier: 1, nextMultiplier: 3,
      nextShardAt: 25 * B.PRESTIGE_DIVISOR,
    });
  });

  it('resets the run and keeps the collection', () => {
    const h = setup(veteran);
    expect(h.engine.prestige()).toBe(true);
    expect(h.engine.state()).toMatchObject({
      coins: 0, hammerLevel: 1, luckLevel: 1, chiselLevel: 0, unlockedTier: 1, selectedTier: 1,
      gems: 50, lifetimeCoins: 4_000_000, artisanLevel: 7, totalShards: 4, ownedHammers: ['magnet'],
      equippedHammer: 'magnet', discovered: { 'chalk-quartz': 4 }, shelfClaimed: [1],
    });
    expect(h.engine.state().tierCracks[0]).toBe(40);
    expect(h.of('prestige')).toEqual([{ type: 'prestige', shards: 4 }]);
    expect(h.stored().totalShards).toBe(4);
    expect(h.engine.view().geode.tier).toBe(1);
    expect(h.engine.prestige()).toBe(false);
  });
});

describe('secrets, options and reset', () => {
  it('pays the cat on a cooldown and nothing else', () => {
    const h = setup();
    expect(h.engine.claimSecret('lamp')).toBe(0);
    expect(h.engine.claimSecret('window')).toBe(0);
    expect(h.engine.claimSecret('chisel')).toBe(0);
    expect(h.engine.claimSecret('cat')).toBe(B.CAT_GEMS);
    expect(h.engine.claimSecret('cat')).toBe(0);
    h.clock += (B.CAT_COOLDOWN + 1) * 1000;
    h.step(B.CAT_COOLDOWN + 1, 1 / 30);
    expect(h.engine.claimSecret('cat')).toBe(B.CAT_GEMS);
    expect(h.engine.state().gems).toBe(B.CAT_GEMS * 2);
    expect(h.of('secret')).toHaveLength(6);
  });

  it('saves sound options', () => {
    const h = setup();
    h.engine.setOption('muted', true);
    h.engine.setOption('music', false);
    h.engine.flush();
    expect(h.stored()).toMatchObject({ muted: true, music: false });
    expect(h.of('options').at(-1)).toEqual({ type: 'options', muted: true, music: false });
  });

  it('wipes the save on reset', () => {
    const h = setup({ coins: 500, gems: 40, hammerLevel: 6 });
    h.engine.resetSave();
    expect(h.engine.state()).toMatchObject({ coins: 0, gems: 0, hammerLevel: 1 });
    expect(h.stored()).toMatchObject({ coins: 0, gems: 0, hammerLevel: 1 });
    expect(h.of('reset')).toHaveLength(1);
  });

  it('autosaves while playing', () => {
    const h = setup();
    crack(h);
    h.step(B.AUTOSAVE_SECONDS + 0.5);
    expect(h.stored().coins).toBe(h.engine.state().coins);
    expect(h.stored().totalCracks).toBe(1);
  });
});
