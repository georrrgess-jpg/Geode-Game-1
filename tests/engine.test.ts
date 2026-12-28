/**
 * Engine behaviour through the public Engine interface only (docs/CONTRACT.md, "Engine rules",
 * as changed by docs/DESIGN_V2.md). The v2 reward loops are covered in rewards.test.ts.
 * Time is driven by update(), randomness by a fixed value and the wall clock by a variable.
 */
import { describe, expect, it } from 'vitest';
import { tooEarly } from '../src/game/dialState';
import { getHammer, getTier, MAX_TIER } from '../src/data/catalog';
import * as B from '../src/game/balance';
import { CUT_ASKED, FIRST_OFFER_SECONDS, OFFER_REVEAL_SECONDS } from '../src/game/engine';
import { defaultSave } from '../src/save/storage';
import type { GameEvent, RenderView, SaveState } from '../src/shared/types';
import { EPIC, FINE, HOUR, T0, crack, isReady, lastPayout, setup, strike, type Harness } from './harness';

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

  it('never sells a level past the Fortune or Buddy cap', () => {
    const h = setup({ coins: 1e15, luckLevel: B.LUCK_MAX, chiselLevel: B.CHISEL_MAX });
    expect(h.engine.buyLuck()).toBe(false);
    expect(h.engine.buyChisel()).toBe(false);
    expect(h.engine.state().coins).toBe(1e15);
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
    // the six crystals are each found once, so they add their bronze stars
    expect(h.engine.coinMultiplier()).toBeCloseTo((1 + B.SHELF_BONUS) * (1 + 6 * B.CRYSTAL_STAR_BONUS));
    expect(h.engine.claimShelf(1)).toBe(false);
    expect(h.engine.claimShelf(2)).toBe(false);
  });

  it('gives a mastery star at 25 cracks on a tier', () => {
    const h = setup({ tierCracks: [24, 0, 0, 0, 0, 0, 0, 0] });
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
  it('makes every MEGA_EVERY-th rock a three-hit Mega-Geode', () => {
    const h = setup();
    const seen: boolean[] = [];
    for (let i = 0; i < B.MEGA_EVERY * 2; i++) {
      h.until(() => isReady(h.engine.view()), 10);
      const geode = h.engine.view().geode;
      seen.push(geode.isMega);
      expect(geode.hitsNeeded).toBe(geode.isMega ? B.MEGA_HITS : 1);
      expect(crack(h).result.isMega).toBe(geode.isMega);
    }
    expect(seen).toEqual(seen.map((_, i) => (i + 1) % B.MEGA_EVERY === 0));
    expect(seen.filter(Boolean)).toHaveLength(2);
  });

  it('splits only on the third hit and pays the Mega gems', () => {
    const h = setup({ rockCount: B.MEGA_EVERY - 1, discovered: { 'chalk-quartz': 1, 'pebble-agate': 1 } });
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
    const h = setup({ rockCount: B.MEGA_EVERY - 1 });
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
    // the needle stands until the weak spots have opened and closed again
    h.until(() => h.engine.view().megaSpots !== null, 1);
    h.until(() => h.engine.view().megaSpots === null, 2);
    h.step(B.HIT_RECOVER_TIME + 0.05);
    expect(speed() / first).toBeCloseTo(B.MEGA_SPEEDUP, 1);
  });
});

describe('Gold Fever', () => {
  const toFever = (h: Harness): void => h.until(() => h.engine.view().feverActive, B.SPLIT_TIME + 1);

  it('starts when the charge is full, runs its time and ends once', () => {
    const h = setup();
    for (let i = 0; i < B.FEVER_EVERY - 1; i++) crack(h);
    expect(h.of('fever-start')).toHaveLength(0);
    expect(h.engine.state().feverCharge).toBe(B.FEVER_EVERY - 1);
    crack(h);
    toFever(h);
    expect(h.of('fever-start')).toHaveLength(1);
    expect(h.engine.view().phase).toBe('FEVER');
    expect(h.engine.view().frenzy).not.toBeNull();
    h.until(() => !h.engine.view().feverActive, B.FEVER_DURATION + 4);
    expect(h.of('fever-end')).toHaveLength(1);
  });

  it('comes every 7 cracks with the Fever Crusher', () => {
    const h = setup({ ownedHammers: ['fever'], equippedHammer: 'fever' });
    for (let i = 0; i < B.FEVER_EVERY_CRUSHER - 1; i++) crack(h);
    expect(h.of('fever-start')).toHaveLength(0);
    crack(h);
    toFever(h);
  });

  it('keeps a Mega that was next, and nothing is cracked, offered or charged while it lasts', () => {
    const h = setup({ feverCharge: B.FEVER_EVERY - 1, rockCount: B.MEGA_EVERY - 2 });
    crack(h);
    h.rng = EPIC;
    toFever(h);
    const { geode } = h.engine.view();
    expect(geode.isMega).toBe(true);
    const cracks = h.engine.state().totalCracks;
    for (let i = 0; i < 20; i++) {
      h.engine.tap();
      h.step(0.2);
    }
    expect(h.engine.state().totalCracks).toBe(cracks);
    expect(h.of('recut-offer')).toHaveLength(0);
    expect(h.engine.state().feverCharge).toBe(0);
    h.until(() => !h.engine.view().feverActive, B.FEVER_DURATION + 4);
    expect(h.engine.view().geode).toMatchObject({ id: geode.id, isMega: true, hitsDone: 0 });
  });
});

describe('Re-Cut offer', () => {
  it.each([[0.001, 'MYTHIC', 1], [0.01, 'EPIC', 1], [0.1, 'RARE', 0]] as const)(
    'is made for Epic and Mythic only (%f is %s)', (roll, rarity, offers) => {
      const h = setup({}, roll);
      expect(h.engine.view().geode.rarity).toBe(rarity);
      crack(h, 'GOOD');
      h.step(0.2);
      expect(h.of('recut-offer')).toHaveLength(offers);
    },
  );

  const offer = (tips: string[] = []): { h: Harness; value: number } => {
    const h = setup({ tips: [B.STUDDED_INTRO_DONE, ...tips] }, EPIC);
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

  it('says when the needle comes up to the green: before that no finger is passed on', () => {
    const { h } = offer();
    for (let round = 0; round < 3; round++) {
      h.engine.startRecut();
      const { windowStart, angle } = h.engine.view().recut!;
      const turn = Math.PI * 2;
      const lead = (windowStart - angle + turn) % turn;
      expect(tooEarly(h.engine.view())).toBe(true);
      let t = 0;
      while (tooEarly(h.engine.view()) && t < 4) {
        h.step(1 / 60);
        t += 1 / 60;
      }
      const speed = B.RECUT_DIAL_SPEED * B.RECUT_STEPS[round]!.speed;
      expect(Math.abs(t - (lead - 0.35) / speed)).toBeLessThan(0.05);
      expect(dialInWindow(h.engine.view()), 'still before the green').toBe(false);
      h.until(() => dialInWindow(h.engine.view()), 3);
      expect(tooEarly(h.engine.view())).toBe(false);
      h.engine.tap();
      expect(h.of('recut-result')).toHaveLength(round + 1);
      if (round < 2) h.until(() => h.engine.view().recutOffer !== null, 4);
    }
  });

  it('holds the coins until the offer is settled', () => {
    const { h, value } = offer();
    expect(value).toBeGreaterThan(0);
    expect(h.engine.state().coins).toBe(0);
    expect(h.engine.view().recutOffer).toBeNull(); // the find is seen first
    h.until(() => h.engine.view().recutOffer !== null, 3);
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

  it('does nothing on tap while the offer is open, so rhythm tapping cannot sell', () => {
    const { h, value } = offer();
    const rock = h.engine.view().geode.id;
    const swings = h.of('swing').length;
    for (let t = 0.1; t < B.RECUT_OFFER_SECONDS - 1; t += 0.4) {
      h.engine.tap();
      h.step(0.4);
    }
    expect(h.engine.state().coins).toBe(0);
    expect(h.engine.view().recutOffer?.value).toBe(value);
    expect(h.engine.view().geode.id).toBe(rock);
    expect(h.of('swing')).toHaveLength(swings);
  });

  it('taps on as usual once the offer is sold', () => {
    const { h } = offer();
    const rock = h.engine.view().geode.id;
    h.engine.sellOffer();
    h.until(() => h.engine.view().geode.id !== rock, B.SPLIT_TIME + 0.5);
    h.until(() => isReady(h.engine.view()), 3);
    h.engine.tap();
    expect(h.of('swing')).toHaveLength(2);
  });

  it('takes its time the first time, and has a clock from the second on', () => {
    const { h } = offer();
    h.step(B.RECUT_OFFER_SECONDS * 2);
    expect(h.engine.view().recutOffer).toMatchObject({ waits: true });
    expect(h.engine.state().tips).toContain(CUT_ASKED);
    h.engine.sellOffer();
    h.until(() => isReady(h.engine.view()), 6);
    crack(h, 'GOOD');
    h.until(() => h.engine.view().recutOffer !== null, 5);
    expect(h.engine.view().recutOffer!.waits).toBeUndefined();
  });

  it('does not hold up a bench left alone', () => {
    const { h, value } = offer();
    h.step(FIRST_OFFER_SECONDS + OFFER_REVEAL_SECONDS + 1);
    expect(h.engine.state().coins).toBe(value);
  });

  it('has a clock at once for a save that has cut or been coached before', () => {
    const { h } = offer(['recut']);
    h.until(() => h.engine.view().recutOffer !== null, 5);
    expect(h.engine.view().recutOffer!.waits).toBeUndefined();
  });

  it('sells itself after RECUT_OFFER_SECONDS, counted from the reveal', () => {
    const { h, value } = offer([CUT_ASKED]);
    h.step(B.RECUT_OFFER_SECONDS);
    expect(h.engine.view().recutOffer).not.toBeNull();
    h.step(OFFER_REVEAL_SECONDS + 0.3);
    expect(h.engine.state().coins).toBe(value);
  });

  it.each([
    ['win', dialInWindow, true, B.RECUT_WIN_MULT],
    ['miss', dialOutside, false, B.RECUT_FAIL_MULT],
  ] as const)('resolves the dial on a %s', (_name, where, success, mult) => {
    const { h, value } = offer();
    (h.engine.state() as { freeCut: boolean }).freeCut = false; // the free first miss has a test of its own
    h.engine.startRecut();
    h.step(0.05);
    expect(h.engine.view().phase).toBe('RECUT');
    // A tap just after the dial opens may be ignored as a double tap, so keep trying.
    h.until(() => {
      if (where(h.engine.view())) h.engine.tap();
      return h.of('recut-result').length > 0;
    }, 6, FINE);
    h.step(B.RECUT_RESULT_TIME + 0.2);
    h.engine.recutBank(); // a win waits to be banked or risked
    const result = h.of('recut-result')[0]!;
    expect(result.success).toBe(success);
    expect(result.coins).toBe(B.niceCoins(value * mult));
    expect(h.engine.state().coins).toBe(result.coins);
  });

  it('gives back the sell price when the very first cut of a save misses, once', () => {
    const { h, value } = offer();
    const cutOnce = (): Extract<GameEvent, { type: 'recut-result' }> => {
      const before = h.of('recut-result').length;
      h.engine.startRecut();
      h.step(0.05);
      h.until(() => {
        if (dialOutside(h.engine.view())) h.engine.tap();
        return h.of('recut-result').length > before;
      }, 6, FINE);
      return h.of('recut-result').at(-1)!;
    };
    expect(h.engine.state().freeCut).toBe(true);
    const first = cutOnce();
    expect(first).toMatchObject({ success: false, coins: value });
    expect(h.engine.state().freeCut).toBe(false);
    h.step(B.RECUT_RESULT_TIME + 0.2);
    expect(h.stored().freeCut).toBe(false);
    // the next one is an ordinary risk again
    const coins = h.engine.state().coins;
    h.until(() => h.engine.view().phase === 'IDLE', 3);
    strike(h, 'GOOD');
    h.until(() => h.engine.view().recutOffer !== null, 4);
    const worth = h.engine.view().recutOffer!.value;
    h.engine.startRecut();
    h.step(0.05);
    expect(h.engine.view().recutStage).toMatchObject({ free: false, lose: B.recutLeft(worth) });
    expect(coins).toBeGreaterThanOrEqual(value);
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
    const h = setup({ coins: 5000 });
    expect(h.engine.costs()).toEqual({
      hammer: B.hammerCost(1), luck: B.luckCost(1), chisel: B.chiselCost(1), nextTier: getTier(2).unlockCost,
    });
    expect(h.engine.buyHammer()).toBe(true);
    expect(h.engine.buyLuck()).toBe(true);
    expect(h.engine.buyChisel()).toBe(true);
    const spent = B.hammerCost(1) + B.luckCost(1) + B.chiselCost(1);
    expect(h.engine.state().coins).toBe(5000 - spent);
    expect(h.stored()).toMatchObject({ coins: 5000 - spent, hammerLevel: 2, luckLevel: 2, chiselLevel: 1 });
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

  it('evolves the hammer look at level 10', () => {
    const h = setup({ coins: B.hammerCost(9), hammerLevel: 9 });
    h.engine.buyHammer();
    expect(h.of('hammer-evolve')).toEqual([{ type: 'hammer-evolve', visual: 'iron' }]);
  });

  it('unlocks and switches tiers without counting a new rock', () => {
    const h = setup({ coins: getTier(2).unlockCost + 500 });
    expect(h.engine.selectTier(2)).toBe(false);
    expect(h.engine.unlockNextTier()).toBe(true);
    expect(h.engine.state().coins).toBe(500);
    expect(h.engine.state().unlockedTier).toBe(2);
    h.engine.selectTier(1);
    h.engine.selectTier(2);
    expect(h.engine.state().selectedTier).toBe(2);
    expect(h.engine.view().geode.tier).toBe(2);
    expect(h.engine.state().rockCount).toBe(1);
  });

  it('has no next tier after the last place', () => {
    expect(setup({ unlockedTier: MAX_TIER }).engine.costs().nextTier).toBeNull();
  });

  it('buys and equips a special hammer with gems', () => {
    const h = setup({ gems: getHammer('magnet').gemCost + 75 });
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

describe('buddy chips', () => {
  it('chips the waiting rock up to a cap and never strikes it', () => {
    const h = setup({ chiselLevel: 1 });
    h.step(B.chiselInterval(1) * 6);
    expect(h.of('buddy-chip').map((e) => [e.chips, e.max])).toEqual([[1, 3], [2, 3], [3, 3]]);
    expect(h.of('buddy-chip').at(-1)!.bonus).toBeCloseTo(B.buddyFullBonus(1));
    expect(h.engine.view()).toMatchObject({ buddyChips: 3, buddyChipMax: 3, chiselProgress: 0 });
    expect(h.engine.view().buddyBonus).toBeCloseTo(0.11);
    expect(h.of('swing')).toHaveLength(0);
    expect(h.of('split')).toHaveLength(0);
    expect(h.engine.state()).toMatchObject({ coins: 0, totalCracks: 0, artisanXp: 0 });
    expect(h.engine.view().streak).toBe(0);
  });

  it('adds the chips to what the player is paid, then starts the next rock clean', () => {
    const plain = crack(setup({ hammerLevel: 30 }), 'GOOD').result.coins;
    const h = setup({ hammerLevel: 30, chiselLevel: 20 });
    h.step(B.chiselInterval(20) * 8);
    expect(h.engine.view().buddyChips).toBe(6);
    expect(crack(h, 'GOOD').result.coins).toBe(B.niceCoins(plain * (1 + B.buddyFullBonus(20))));
    h.until(() => h.of('spawn').length === 2, 3);
    expect(h.engine.view().buddyChips).toBe(0);
  });

  it('has nothing to show without a buddy', () => {
    const h = setup();
    h.step(10);
    expect(h.of('buddy-chip')).toHaveLength(0);
    expect(h.engine.view()).toMatchObject({ buddyChips: 0, buddyChipMax: 0, buddyBonus: 0 });
  });
});

describe('time away', () => {
  it.each([0, 1, 20])('earns nothing with a level %i buddy', (chiselLevel) => {
    const h = setup({ chiselLevel, lastSeen: T0 - 3 * HOUR });
    h.engine.onHidden();
    h.clock += 8 * HOUR;
    h.engine.onVisible();
    h.step(0.1);
    expect(h.of('offline-ready')).toHaveLength(0);
    expect(h.engine.view().phase).toBe('IDLE');
    expect(h.engine.pendingOffline()).toBe(0);
    expect(h.engine.claimOffline()).toBe(0);
    expect(h.engine.state().coins).toBe(0);
    expect(h.stored().lastSeen).toBe(h.clock);
  });
});

describe('Starlight Prestige', () => {
  const veteran: Partial<SaveState> = {
    coins: 999, gems: 50, lifetimeCoins: 256 * B.PRESTIGE_DIVISOR, hammerLevel: 9, luckLevel: 5, chiselLevel: 3,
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
      unlocked: true, eligible: true, shards: 4, totalShards: 0, multiplier: 1, nextMultiplier: 1.8,
      nextShardAt: 625 * B.PRESTIGE_DIVISOR,
    });
  });

  it.each([[13_000_000, 0, 1], [4e11, 0, 13], [4e11, 5, 8]])('keeps the shards an older save had waiting: %d coins, %d owned', (life, owned, waiting) => {
    // undefined is not written, so the stored save lacks the field, as an older one does
    const h = setup({ ...veteran, lifetimeCoins: life, totalShards: owned, shardFloor: undefined });
    const info = h.engine.prestigeInfo();
    expect(info).toMatchObject({ eligible: true, shards: waiting });
    expect(info.nextShardAt).toBe((owned + waiting + 1) ** 4 * B.PRESTIGE_DIVISOR);
    expect(h.engine.prestige()).toBe(true);
    expect(h.stored()).toMatchObject({ totalShards: owned + waiting, shardFloor: owned + waiting });
    // once taken they do not come back
    expect(h.engine.prestigeInfo().shards).toBe(0);
  });

  it('resets the run and keeps the collection', () => {
    const h = setup(veteran);
    expect(h.engine.prestige()).toBe(true);
    expect(h.engine.state()).toMatchObject({
      coins: 0, hammerLevel: 1, luckLevel: 1, chiselLevel: 0, unlockedTier: 1, selectedTier: 1,
      gems: 50, lifetimeCoins: 256 * B.PRESTIGE_DIVISOR, artisanLevel: 7, totalShards: 4, ownedHammers: ['magnet'],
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
    expect(h.of('options').at(-1)).toEqual({
      type: 'options', muted: true, music: false, musicVol: 0.8, sfxVol: 1, haptics: true,
    });
  });

  it('wipes the save on reset', () => {
    const h = setup({ coins: 500, gems: 40, hammerLevel: 6 });
    h.engine.resetSave();
    expect(h.engine.state()).toMatchObject({ coins: 0, gems: 0, hammerLevel: 1 });
    expect(h.stored()).toMatchObject({ coins: 0, gems: 0, hammerLevel: 1 });
    expect(h.of('reset')).toHaveLength(1);
  });

  it('goes on from a loaded save at once, and keeps the sound as it is here', () => {
    const h = setup({ coins: 500, hammerLevel: 6, totalCracks: 90 });
    h.engine.setOption('music', false);
    const next = { ...defaultSave(), coins: 77, hammerLevel: 9, totalCracks: 190, unlockedTier: 3, selectedTier: 3, artisanLevel: 5, tutorial: B.TUTORIAL_DONE };
    h.engine.loadSave(next);
    const want = { coins: 77, hammerLevel: 9, totalCracks: 190, selectedTier: 3, artisanLevel: 5, music: false };
    expect(h.engine.state()).toMatchObject(want);
    expect(h.stored()).toMatchObject(want);
    expect(h.engine.view()).toMatchObject({ selectedTier: 3, hammerLevel: 9, geode: { tier: 3 } });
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
