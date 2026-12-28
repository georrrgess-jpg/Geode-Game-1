/** What the Level Road shows for the later prizes (levels 42 to 60), and that what is collected can be told. */
import { describe, expect, it } from 'vitest';
import { ROAD_STOPS } from '../src/game/roadExtra';
import type { Reward } from '../src/shared/types';
import { mergeRewards, stopOf } from '../src/ui/sheetRoad';
import { rewardTile } from '../src/ui/text';
import { setup } from './harness';

const upTo = (n: number): number[] => Array.from({ length: n - 1 }, (_, i) => i + 2);

describe('later prizes on the road', () => {
  it('stand alone where the ordinary prize was collected before they came', () => {
    const h = setup({ artisanLevel: 60, claimedLevels: upTo(60) });
    expect(h.engine.levelRoad().claimable).toEqual(ROAD_STOPS.map((s) => s.level));
    for (const { level, chests } of ROAD_STOPS) {
      const fresh = stopOf(level, 9, 0);
      const alone = stopOf(level, 9, 0, true);
      // no old prize, no title and nothing unlocked again: only the new thing and the chests that come with it
      expect(alone.more.length, `level ${level}`).toBe(chests ? 1 : 0);
      expect(fresh.more.length, `level ${level}`).toBeGreaterThan(alone.more.length);
      expect(alone.name).not.toBe('');
      expect(alone.art).not.toBe('title');
    }
  });

  it('pay something that can be shown, once', () => {
    const h = setup({ artisanLevel: 60, claimedLevels: upTo(60) });
    for (const { level } of ROAD_STOPS) {
      expect(h.engine.claimLevel(level)?.length, `level ${level}`).toBeGreaterThan(0);
      expect(h.engine.claimLevel(level)).toBeNull();
    }
    expect(h.engine.levelRoad().claimable).toEqual([]);
  });

  it('say egg for an egg', () => {
    for (const level of [42, 55]) {
      expect(stopOf(level, 9, 0, true)).toMatchObject({ art: 'egg', sort: 'egg', hero: true });
      const got = setup({ artisanLevel: 60, claimedLevels: upTo(60) }).engine.claimLevel(level)!;
      expect(got.map((x) => x.kind)).toEqual(['egg']);
    }
  });

  it('have something to say when only eggs are collected together', () => {
    const paid = ROAD_STOPS.map((s) => s.level).filter((l) => l !== 42 && l !== 55);
    const { engine } = setup({ artisanLevel: 60, claimedLevels: upTo(60), roadExtra: { paid, late: [], given: [], past: 0 } });
    expect(engine.levelRoad().claimable).toEqual([42, 55]);
    const card = mergeRewards(engine.levelRoad().claimable.flatMap((l) => engine.claimLevel(l)!));
    expect(card.map((x) => rewardTile(x, 9).short)).toEqual(['Egg', 'Epic egg']);
  });

  it('are kept apart when collected together', () => {
    const list: Reward[] = [
      { kind: 'skin', amount: 1, skin: 'terrarium' }, { kind: 'gems', amount: 5 }, { kind: 'skin', amount: 1, skin: 'coralcrown' },
      { kind: 'gems', amount: 7 }, { kind: 'egg', amount: 1 }, { kind: 'egg', amount: 1, epic: true },
    ];
    expect(mergeRewards(list)).toEqual([
      { kind: 'skin', amount: 1, skin: 'terrarium' }, { kind: 'gems', amount: 12 }, { kind: 'skin', amount: 1, skin: 'coralcrown' },
      { kind: 'egg', amount: 1 }, { kind: 'egg', amount: 1, epic: true },
    ]);
  });
});
