/** One number for what a rock pays: the cards, the sheets and the map say what the engine pays, in every open place. */
import { describe, expect, it, vi } from 'vitest';
import { dailyRewards } from '../src/data/rewards';
import * as B from '../src/game/balance';
import { celebrate, onPayout, type Scene } from '../src/render/fxCelebrations';
import { coinsPerCrack, growsAt, rockPays, upgradeText } from '../src/ui/text';
import { formatNum } from '../src/shared/theme';
import { setup } from './harness';

describe('what a rock pays', () => {
  const tierCracks = [400, 30, 450, 0, 120, 60, 300, 10, 5];
  for (const unlockedTier of [1, 4, 9]) {
    it(`is the same on every screen and in the purse, with ${unlockedTier} open`, () => {
      for (let tier = 1; tier <= unlockedTier; tier++) {
        const h = setup({ hammerLevel: 47, unlockedTier, selectedTier: tier, artisanLevel: 30, tierCracks });
        const said = coinsPerCrack(h.engine, h.engine.state().hammerLevel);
        expect(rockPays(h.engine, tier), `map, place ${tier}`).toBe(said);
        // the engine prices the gift of day 1 at fifty cracks of the place
        expect(dailyRewards(1, tier)[0]!.amount, `paid, place ${tier}`).toBe(B.crackReward(50, said));
      }
    });
  }

  it('counts the share an older place takes from the newest', () => {
    const h = setup({ hammerLevel: 34, unlockedTier: 4, selectedTier: 3, tierCracks });
    const alone = B.crackWorth({ tier: 3, hammerLevel: 34, stars: B.masteryStars(450), globalMult: h.engine.coinMultiplier() });
    expect(coinsPerCrack(h.engine, 34)).toBeGreaterThan(alone);
  });
});

describe('prizes that a page has carried home', () => {
  const fly = vi.fn();
  const at = { x: 100, y: 100 };
  const scene = {
    stage: { geode: { x: 200, y: 300, r: 90 } }, layout: { coinTarget: at, gemTarget: at }, vfx: { fly }, last: {}, opening: false, weak: 1,
  } as unknown as Scene;
  it('do not fly out of the rock again', () => {
    for (const source of ['chest', 'daily'] as const) onPayout(scene, { type: 'payout', coins: 900, gems: 40, source });
    expect(fly).not.toHaveBeenCalled();
    onPayout(scene, { type: 'payout', coins: 900, gems: 40, source: 'shelf' });
    expect(fly).toHaveBeenCalledTimes(2);
  });
  it('set off no burst for a boost out of a chest', () => {
    const ring = vi.fn();
    const quiet = { ...scene, vfx: { ring, emit: vi.fn() }, cheer: vi.fn() } as unknown as Scene;
    celebrate(quiet, { type: 'boost-start', cracks: 15, onPage: true });
    expect(ring).not.toHaveBeenCalled();
    celebrate(quiet, { type: 'boost-start', cracks: 15 });
    expect(ring).toHaveBeenCalled();
  });
});

describe('what the next Power brings', () => {
  it('is never told as the number one has, and is what the engine pays there', () => {
    let small = 0;
    for (let level = 140; level < 260; level++) {
      const h = setup({ hammerLevel: level, unlockedTier: 9, selectedTier: 9, artisanLevel: 60 });
      const t = upgradeText(h.engine, 'hammer');
      if (t.next === null) continue;
      const at = growsAt(h.engine, level);
      expect(t.next, `Power ${level}`).not.toBe(t.now);
      expect(t.next).toBe(formatNum(coinsPerCrack(h.engine, at)));
      expect(t.effect).toBe(at === level + 1 ? 'Coins per crack' : `At level ${at}`);
      if (at > level + 1) small++;
    }
    expect(small, 'levels that pay nothing by themselves').toBeGreaterThan(5);
  });
});
