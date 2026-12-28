/** Old saves lose nothing: loaded, played, stored, joined, on odd clocks and in full or forbidden storage. */
import { describe, expect, it, vi } from 'vitest';
import { otherCopy, withOther } from '../src/save/merge';
import { createStorage, sanitizeSave } from '../src/save/storage';
import type { GameEvent, SaveState } from '../src/shared/types';
import { collect, makeSaves, openGame, play, range, type Raw } from './saves';

const NOW = new Date(2026, 0, 14, 12).getTime();
const HOUR = 3_600_000;
const SAVES = makeSaves(NOW);
const NAMES = Object.keys(SAVES);
const clean = (raw: Raw | string): SaveState => sanitizeSave(typeof raw === 'string' ? JSON.parse(raw) : raw, NOW + 90 * 24 * HOUR);

/** Everything a player owns that only a purchase may make smaller, as numbers by name. */
function owned(s: SaveState): Record<string, number> {
  const out: Record<string, number> = {};
  const each = (name: string, v: object): void => {
    for (const [k, n] of Object.entries(v)) if (typeof n === 'number') out[`${name}.${k}`] = n;
  };
  const has = (name: string, list: readonly (string | number)[]): void => list.forEach((k) => void (out[`${name}.${k}`] = 1));
  for (const k of ['coins', 'gems', 'lifetimeCoins', 'hammerLevel', 'luckLevel', 'chiselLevel', 'unlockedTier', 'artisanLevel', 'totalShards', 'shardFloor',
    'totalCracks', 'masteryStars', 'powerCredit', 'highFives', 'fortuneStar', 'dailyCount'] as const) out[k] = s[k];
  each('cracks', s.tierCracks); each('found', s.discovered); each('radiant', s.radiant); each('skill', s.skills); each('hammerCracks', s.hammerCracks);
  each('size', s.records.bestSize); each('records', s.records); each('gear', s.dig.gear);
  each('dig', { ore: s.dig.ore, bestFloor: s.dig.bestFloor, runs: s.dig.runs, lanterns: s.dig.lanterns });
  has('shelf', s.shelfClaimed); has('hammer', s.ownedHammers); has('level', s.claimedLevels); has('tip', s.tips.filter((t) => !t.startsWith('v8-')));
  has('milestone', s.dig.milestones); has('relic', s.dig.relicsSeen);
  once(s, out);
  return out;
}

/** The part of it that two copies share. */
function once(s: SaveState, out: Record<string, number> = {}): Record<string, number> {
  const { vault, titan, buddies } = s;
  for (const k of ['keysEarned', 'keysSpent', 'dustEarned', 'dustSpent', 'opens'] as const) out[`vault.${k}`] = vault[k];
  for (const [id, n] of Object.entries(vault.owned)) out[`skin.${id}`] = n;
  for (const [id, n] of Object.entries(vault.starFloor)) out[`star.${id}`] = n;
  titan.medals.forEach((n, i) => void (out[`medal.${i}`] = n));
  titan.stars.forEach((n, i) => range(9).forEach((b) => void (out[`titanStar.${i}.${b}`] = (n >> (b - 1)) & 1)));
  out.starChest = titan.starChest;
  for (const [id, b] of Object.entries(buddies.owned)) {
    out[`buddy.${id}`] = 1;
    out[`mastery.${id}`] = b.rocks;
  }
  for (const d of [...buddies.given, ...buddies.feats]) out[`deed.${d}`] = 1;
  for (const [id, n] of Object.entries(s.forge)) out[`forge.${id}`] = n ?? 0;
  for (const [id, n] of Object.entries(s.chapters)) out[`chapter.${id}`] = n ?? 0;
  for (const l of s.roadExtra.paid) out[`road.${l}`] = 1;
  out.past = s.roadExtra.past;
  return out;
}

const smaller = (before: Record<string, number>, after: Record<string, number>): string[] =>
  Object.keys(before).filter((k) => (after[k] ?? 0) < before[k]!).map((k) => `${k}: ${before[k]} > ${after[k] ?? 0}`);

const of = <T extends GameEvent['type']>(events: GameEvent[], type: T): Extract<GameEvent, { type: T }>[] =>
  events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
const twice = (list: readonly unknown[]): unknown[] => list.filter((x, i) => list.indexOf(x) !== i);

describe('ten minutes of play', () => {
  it.each(NAMES)('%s: nothing owned is less, nothing is paid or told twice', (name) => {
    const errors = vi.spyOn(console, 'error');
    const before = clean(SAVES[name]!);
    const game = openGame(SAVES[name]!, NOW);
    play(game, 10);
    game.engine.flush();
    const after = clean(game.text());
    expect(smaller(owned(before), owned(after))).toEqual([]);
    expect(after.totalCracks).toBeGreaterThan(before.totalCracks + 60);

    // the prizes of a level, a deed and a crystal come once, and not for what was there
    const levels = of(game.events, 'level-reward').map((e) => e.level).filter((l) => l <= 60);
    expect(levels.filter((l) => before.claimedLevels.includes(l) && ![42, 44, 47, 50, 53, 55, 57, 60].includes(l))).toEqual([]);
    expect(twice(levels)).toEqual([]);
    const deeds = of(game.events, 'egg-laid').flatMap((e) => e.egg.from ?? []);
    expect(twice(deeds)).toEqual([]);
    expect(deeds.filter((d) => d !== 'welcome' && before.buddies.given.includes(d))).toEqual([]);
    expect(of(game.events, 'new-crystal').filter((e) => before.discovered[e.crystalId])).toEqual([]);
    expect(of(game.events, 'buddy-hatched').filter((e) => !e.repeat && before.buddies.owned[e.id])).toEqual([]);

    // an egg is still there or was opened; a dig, and a prize nobody has seen, wait where they were
    const opened = of(game.events, 'buddy-hatched').length;
    const laid = of(game.events, 'egg-laid').filter((e) => e.egg.from !== 'welcome').length;
    expect(after.buddies.eggs.length).toBe(before.buddies.eggs.length + laid - opened);
    expect(after.dig.run).toEqual(before.dig.run?.legacy ? null : before.dig.run); // the old needle dig is paid out
    expect(after.vault.unseen).toEqual(before.vault.unseen);

    // loaded again it is the same, and has nothing more to pay or to tell
    const again = openGame(game.text(), game.clock.now);
    expect(smaller(owned(after), owned(clean(again.text())))).toEqual([]);
    expect(of(again.events, 'egg-laid')).toEqual([]);
    expect(of(again.events, 'level-reward')).toEqual([]);
    expect(of(again.events, 'vault-keys')).toEqual([]);
    expect(again.engine.state().coins).toBe(after.coins);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('a save that is read and written over and over stays as it is', () => {
    for (const name of NAMES) {
      const s = clean(SAVES[name]!);
      expect(clean(JSON.stringify(s)), name).toEqual(s);
    }
  });

  it('the egg an old Buddy level brought is told once, and not in the lesson', () => {
    const told = (raw: Raw | string): [number, string] => {
      const game = openGame(raw, NOW);
      for (let i = 0; i < 120; i++) game.engine.update(1 / 30);
      game.engine.flush();
      return [of(game.events, 'egg-laid').filter((e) => e.egg.from === 'welcome').length, game.text()];
    };
    const [once, text] = told(SAVES['v7 fresh']!);
    expect(once).toBe(1);
    expect(told(text)[0]).toBe(0);
    expect(told({ ...SAVES['v7 fresh']!, tutorial: 2 })[0]).toBe(0);
    // beside eggs of old deeds it comes in the same breath: one line for all
    expect(of(openGame(SAVES.v7!, NOW).events, 'egg-laid').map((e) => e.egg.from)).toContain('welcome');
  });
});

const join = (mine: Raw | string, other: Raw | string): string => {
  const text = (x: Raw | string): string => (typeof x === 'string' ? x : JSON.stringify(x));
  return withOther(text(mine), otherCopy(text(other)))!;
};

describe('any two of them joined', () => {
  /** What must be equal whichever was played. */
  const shared = (s: SaveState): unknown => once(s);

  it.each(NAMES)('%s with every other: the same both ways and a second time, and neither loses', (name) => {
    for (const other of NAMES) {
      const a = SAVES[name]!;
      const b = SAVES[other]!;
      const text = join(a, b);
      const ab = clean(text);
      const label = `${name} + ${other}`;
      expect(join(text, b), `${label} again`).toBe(text);
      expect(clean(join(text, a)), `${label} with itself`).toEqual(ab);
      const played = owned(clean(a));
      delete played['vault.keysEarned']; // checked with the keys in the chests below
      expect(smaller(played, owned(ab)), label).toEqual([]);
      expect(smaller(once(clean(b)), once(ab)).filter((l) => !/keysEarned/.test(l)), label).toEqual([]);
      const keys = (s: SaveState): number => s.vault.keysEarned + s.chestKeys;
      expect(keys(ab), `${label} keys`).toBeGreaterThanOrEqual(keys(clean(a)));
      const ba = clean(join(b, a));
      // what an older pass still owes belongs to the copy it is in
      if (!/^v7/.test(name + other) && !/v7/.test(other)) expect(shared(ab), `${label} the other way`).toEqual(shared(ba));
      expect(twice(ab.buddies.eggs.map((e) => e.from ?? `n${e.n}`)), label).toEqual([]);
    }
  });
});

describe('a prize collected on one device', () => {
  const played = (raw: Raw | string, minutes: number): string => {
    const game = openGame(raw, NOW);
    play(game, minutes, false);
    game.engine.flush();
    return game.text();
  };
  const taken = (raw: Raw | string): string => {
    const game = openGame(raw, NOW);
    collect(game.engine);
    game.engine.flush();
    return game.text();
  };

  /** In the vault, spent, or in a chest that waits. */
  const keys = (s: SaveState): number => s.vault.keysEarned + s.chestKeys;

  it.each(['early', 'mid', 'late', 'v7', 'stars', 'past level 60'])('%s: brings no second key, and the rest of it is still paid', (name) => {
    const start = taken({ ...SAVES[name]!, dailyLast: '2026-01-14', chestsReady: 0, chestKeys: 0, claimedLevels: range(60).slice(1) });
    const s = JSON.parse(start) as SaveState;
    // the same evening on both: open levels, chests with keys, the pass and the gift
    const open = JSON.stringify({ ...s, claimedLevels: s.claimedLevels.filter((l) => l < 4), dailyLast: '2026-01-13', chestsReady: 4, chestKeys: 3, pass: { ...s.pass, claimed: [] } });
    const once1 = clean(taken(open));
    const joined = join(open, taken(open));
    expect(clean(joined).chestsReady).toBe(4);
    const second = clean(taken(joined));
    expect(keys(second)).toBe(keys(once1));
    expect(second.forge).toEqual(once1.forge);
    expect(second.gems).toBeGreaterThan(clean(open).gems);
    // and once more, now that both have everything
    expect(keys(clean(taken(join(JSON.stringify(second), taken(open)))))).toBe(keys(once1));
  });

  it('is still open where only the played copy has earned since', () => {
    const base = clean(SAVES.mid!);
    const other = { ...base, claimedLevels: [...base.claimedLevels, 18], vault: { ...base.vault, keys: 7, keysEarned: 22 } };
    const mine = { ...base, vault: { ...base.vault, keys: 9, keysEarned: 24 } };
    expect(clean(join(JSON.stringify(mine), JSON.stringify(other))).roadExtra.elsewhere).toBeUndefined();
    expect(clean(join(JSON.stringify(base), JSON.stringify(other))).roadExtra.elsewhere).toEqual(['road-18']);
  });

  it('the keys version 7 still owed for its pass come once, though one copy has been opened since', () => {
    const upgraded = clean(SAVES.v7!);
    expect(upgraded.vault.keysEarned).toBeGreaterThan(21);
    expect(clean(join(SAVES.v7!, JSON.stringify(upgraded))).vault.keysEarned).toBe(upgraded.vault.keysEarned);
    expect(clean(join(JSON.stringify(upgraded), SAVES.v7!)).vault.keysEarned).toBe(upgraded.vault.keysEarned);
  });

  it('a spent key and an opened prize stay that way; the one not seen yet is still shown', () => {
    const before = JSON.stringify(SAVES['300 keys']);
    const game = openGame(before, NOW);
    game.engine.vault.open(10);
    const prize = game.engine.state().vault.unseen;
    const stale = clean(join(before, game.text()));
    expect(stale.vault.keys).toBe(290);
    expect(stale.vault.unseen).toEqual(prize);
    // shown on one, it does not come back from the other
    const seen = openGame(game.text(), NOW);
    seen.engine.vault.acknowledge();
    expect(clean(join(seen.text(), game.text())).vault.unseen).toEqual([]);
    // a copy that has opened more has nothing to show: ours still does
    const more = openGame(seen.text(), NOW);
    more.engine.vault.open(1);
    more.engine.vault.acknowledge();
    expect(clean(join(game.text(), more.text())).vault.unseen).toEqual(prize);
  });

  it('an egg in the nest of the played copy stays, once, when the other has laid more', () => {
    const base = clean(SAVES.late!);
    const egg = { kind: 'workshop', rocks: 10, need: 60 } as const;
    const mine = JSON.stringify({ ...base, buddies: { ...base.buddies, laid: 11, eggs: [...base.buddies.eggs, { ...egg, n: 11, holds: 'mossy' }] } });
    const theirs = JSON.stringify({ ...base, buddies: {
      ...base.buddies, laid: 12, given: [...base.buddies.given, 'shelf-6'],
      eggs: [...base.buddies.eggs, { ...egg, kind: 'place', n: 11, holds: 'barnaby', from: 'shelf-6' }, { ...egg, n: 12, holds: 'gearwing' }],
    } });
    const text = join(mine, theirs);
    const eggs = (t: string): unknown[] => clean(t).buddies.eggs.map((e) => e.holds).sort();
    expect(eggs(text)).toEqual(['barnaby', 'emberpup', 'flint', 'gearwing', 'mossy']);
    for (const t of [join(text, theirs), join(text, mine), join(mine, text), join(theirs, text)]) expect(eggs(t)).toEqual(eggs(text));
    // opened, it comes back from neither
    const s = JSON.parse(text) as SaveState;
    for (const e of s.buddies.eggs) s.buddies.owned[e.holds!] = { rocks: 0, seen: true };
    s.buddies.eggs = [];
    for (const t of [join(JSON.stringify(s), mine), join(JSON.stringify(s), theirs), join(theirs, JSON.stringify(s)), join(mine, JSON.stringify(s))]) {
      expect(eggs(t)).toEqual([]);
    }
  });

  it('stays too when the other copy has hatched its egg of that number, and goes when that was the same egg', () => {
    const base = clean(SAVES.late!);
    const mossy = { kind: 'workshop', rocks: 10, need: 60, n: 11, holds: 'mossy' } as const;
    const mine = JSON.stringify({ ...base, buddies: { ...base.buddies, laid: 11, eggs: [...base.buddies.eggs, mossy] } });
    const holds = (t: string): unknown[] => clean(t).buddies.eggs.map((e) => e.holds);
    const other = (friend: string): string => JSON.stringify({ ...base, buddies: {
      ...base.buddies, laid: 12, given: [...base.buddies.given, 'shelf-6'], owned: { ...base.buddies.owned, [friend]: { rocks: 0, seen: true } },
      eggs: [...base.buddies.eggs, { ...mossy, n: 12, holds: 'gearwing' }],
    } });
    const text = join(mine, other('barnaby'));
    expect(holds(text)).toContain('mossy');
    expect(holds(join(text, other('barnaby')))).toEqual(holds(text));
    expect(holds(join(mine, other('mossy')))).not.toContain('mossy');
  });

  it('a third copy brings no second key either', () => {
    const base = JSON.stringify(clean(JSON.stringify({ ...SAVES.mid, chestsReady: 0, chestKeys: 0 })));
    const claim = (t: string): string => {
      const game = openGame(t, NOW);
      game.engine.claimLevel(18);
      game.engine.flush();
      return game.text();
    };
    const one = claim(base);
    expect(clean(one).vault.keysEarned).toBe(clean(base).vault.keysEarned + 1);
    const three = claim(join(base, join(base, one)));
    expect(clean(three).claimedLevels).toContain(18);
    expect(clean(three).vault.keysEarned).toBe(clean(one).vault.keysEarned);
  });

  it('two evenings apart: neither copy loses, and the sum is never paid', () => {
    const a = played(SAVES.mid!, 6);
    const b = played(SAVES.mid!, 3);
    const [x, y, m] = [clean(a), clean(b), clean(join(a, b))];
    expect(m.vault.keysEarned).toBe(Math.max(x.vault.keysEarned, y.vault.keysEarned));
    expect(smaller(owned(x), owned(m))).toEqual([]);
  });
});

describe('odd days and odd browsers', () => {
  it('the day changes, and the clock goes back: one gift a day and nothing lost', () => {
    const game = openGame(SAVES.mid!, NOW);
    play(game, 1);
    const count = (): number => game.engine.state().dailyCount;
    const [first, had] = [count(), owned(clean(game.text()))];
    game.clock.now += 24 * HOUR;
    game.engine.onVisible();
    play(game, 1);
    expect(count()).toBe(first + 1);
    game.clock.now -= 26 * HOUR;
    game.engine.onVisible();
    play(game, 2);
    expect(count()).toBe(first + 1);
    // back by a year, and forward again
    game.clock.now -= 365 * 24 * HOUR;
    play(game, 1);
    expect(count()).toBeLessThanOrEqual(first + 2);
    game.engine.flush();
    expect(smaller(had, owned(clean(game.text())))).toEqual([]);
    const later = openGame(game.text(), NOW + 40 * 24 * HOUR);
    expect(smaller(had, owned(clean(later.text())))).toEqual([]);
  });

  it('a tab forgotten in the background cannot put its old game over the other', () => {
    const one = openGame(SAVES.mid!, NOW);
    const two = openGame('', NOW, one.backend);
    play(one, 5);
    one.engine.vault.open(1);
    one.engine.flush();
    const best = clean(one.text());
    two.clock.now = one.clock.now + 1000;
    two.engine.onHidden();
    two.engine.onVisible();
    two.engine.flush();
    const kept = clean(two.text());
    expect(smaller(owned(best), owned(kept))).toEqual([]);
    expect(kept.vault.keys).toBe(best.vault.keys);
    // both go on writing in turn
    play(one, 1);
    play(two, 1);
    one.engine.flush();
    two.engine.flush();
    expect(smaller(owned(best), owned(clean(two.text())))).toEqual([]);
    // starting over in the one that is being played is still starting over
    one.engine.resetSave();
    expect(clean(one.text()).totalCracks).toBe(0);
    // and stays so when the old tab writes once more
    two.engine.onHidden();
    expect(clean(one.text()).totalCracks).toBe(0);
    play(one, 5);
    one.engine.flush();
    expect(clean(one.text()).totalCracks).toBe(one.engine.state().totalCracks);
    two.engine.flush();
    expect(clean(one.text()).totalCracks).toBe(one.engine.state().totalCracks);
    // so does a save that was loaded, though it is the smaller one
    one.engine.loadSave(clean(SAVES.early!));
    two.engine.flush();
    play(one, 1);
    one.engine.flush();
    expect(clean(one.text()).totalCracks).toBe(one.engine.state().totalCracks);
  });

  it('a write that failed once does not put an old game over the other tab', () => {
    let text: string | null = JSON.stringify(clean(SAVES.mid!));
    let full = false;
    const store = {
      getItem: () => text, removeItem: () => void (text = null),
      setItem: (_: string, v: string) => {
        if (full) throw new Error('QuotaExceededError');
        text = v;
      },
    };
    const [one, two] = [createStorage(store), createStorage(store)];
    const [a, b] = [one.load(), two.load()];
    full = true;
    one.save(a);
    full = false;
    two.save({ ...b, totalCracks: b.totalCracks + 500 });
    one.save(a);
    expect(clean(text).totalCracks).toBe(b.totalCracks + 500);
  });

  it.each([
    ['full', { getItem: true, setItem: false, removeItem: true }], ['forbidden', { getItem: false, setItem: false, removeItem: false }],
  ])('storage that is %s: play goes on', (_name, may) => {
    let text: string | null = JSON.stringify(SAVES.mid);
    const no = (): never => { throw new Error('QuotaExceededError'); };
    const game = openGame('', NOW, {
      getItem: may.getItem ? () => text : no, setItem: no, removeItem: may.removeItem ? () => void (text = null) : no,
    });
    const before = game.engine.state().totalCracks;
    play(game, 3);
    expect(game.engine.state().totalCracks).toBeGreaterThan(before + 15);
    game.engine.resetSave();
    expect(game.engine.state().totalCracks).toBe(0);
  });
});
