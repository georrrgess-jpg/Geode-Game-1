import { afterEach, describe, expect, it, vi } from 'vitest';
import { xpForLevel } from '../src/game/balance';
import { SAVE_KEY, createStorage, defaultSave, sanitizeSave } from '../src/save/storage';
import type { SaveState } from '../src/shared/types';

const NOW = 1_750_000_000_000;

function mapBackend(initial?: string) {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(SAVE_KEY, initial);
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

const throwing = () => {
  const fail = (): never => {
    throw new Error('SecurityError: storage is not available');
  };
  return { getItem: fail, setItem: fail, removeItem: fail };
};

const rich = (): SaveState => ({
  ...defaultSave(NOW - 5_000),
  coins: 1234, gems: 56, lifetimeCoins: 9999, hammerLevel: 7, luckLevel: 3, chiselLevel: 2,
  unlockedTier: 4, selectedTier: 3, artisanLevel: 5, artisanXp: 12, tierCracks: [31, 4, 2, 0, 0, 0, 0, 0],
  discovered: { 'chalk-quartz': 3, 'dawn-star': 1 }, shelfClaimed: [1], ownedHammers: ['magnet', 'cosmic'],
  equippedHammer: 'cosmic', totalShards: 2, totalCracks: 37, rockCount: 38, feverCharge: 7,
  muted: true, music: false,
});

afterEach(() => vi.unstubAllGlobals());

describe('sanitizeSave', () => {
  it('keeps a valid save exactly as it is', () => {
    expect(sanitizeSave(rich(), NOW)).toEqual(rich());
  });

  it.each([undefined, null, 0, 'junk', true, [], [1, 2]])('returns defaults for %j', (raw) => {
    expect(sanitizeSave(raw, NOW)).toEqual(defaultSave(NOW));
  });

  it('fills every missing field', () => {
    expect(sanitizeSave({}, NOW)).toEqual(defaultSave(NOW));
    expect(sanitizeSave({ coins: 80 }, NOW)).toEqual({ ...defaultSave(NOW), coins: 80 });
  });

  it('clamps NaN, negative, infinite and wrong-typed numbers', () => {
    const s = sanitizeSave(
      {
        coins: -50, gems: Number.NaN, lifetimeCoins: '1000', hammerLevel: 0, luckLevel: -3, chiselLevel: -1,
        unlockedTier: 99, selectedTier: -2, artisanLevel: Number.POSITIVE_INFINITY, artisanXp: -9,
        totalShards: null, totalCracks: {}, rockCount: 4.9, feverCharge: 500, muted: 'yes', music: 0,
      },
      NOW,
    );
    expect(s).toEqual({ ...defaultSave(NOW), unlockedTier: 8, rockCount: 4, feverCharge: 10 });
  });

  it('keeps levels finite and XP inside the current level', () => {
    const s = sanitizeSave({ hammerLevel: 1e12, artisanLevel: 2, artisanXp: 1e12 }, NOW);
    expect(s.hammerLevel).toBeLessThanOrEqual(999);
    expect(s.artisanXp).toBe(xpForLevel(2) - 1);
  });

  it('never selects a tier above the unlocked one', () => {
    expect(sanitizeSave({ unlockedTier: 2, selectedTier: 7 }, NOW).selectedTier).toBe(2);
  });

  it('keeps tierCracks at length 8', () => {
    expect(sanitizeSave({ tierCracks: [5, -1, 'x', null, 2.7] }, NOW).tierCracks).toEqual([5, 0, 0, 0, 2, 0, 0, 0]);
    expect(sanitizeSave({ tierCracks: Array(20).fill(3) }, NOW).tierCracks).toEqual(Array(8).fill(3));
    expect(sanitizeSave({ tierCracks: 'no' }, NOW).tierCracks).toEqual(Array(8).fill(0));
  });

  it('drops unknown and duplicate ids', () => {
    const s = sanitizeSave(
      JSON.parse(
        '{"discovered":{"chalk-quartz":2,"fake-gem":4,"__proto__":9,"constructor":1,"dawn-star":-1,"dew-prism":"2"},' +
          '"shelfClaimed":[1,1,0,9,2.5,"3",4],"ownedHammers":["magnet","magnet","excalibur",7]}',
      ),
      NOW,
    );
    expect(s.discovered).toEqual({ 'chalk-quartz': 2 });
    expect(Object.getPrototypeOf(s.discovered)).toBe(Object.prototype);
    expect(s.shelfClaimed).toEqual([1, 4]);
    expect(s.ownedHammers).toEqual(['magnet']);
  });

  it('only equips an owned hammer', () => {
    expect(sanitizeSave({ equippedHammer: 'cosmic' }, NOW).equippedHammer).toBe('standard');
    expect(sanitizeSave({ equippedHammer: 'cosmic', ownedHammers: ['cosmic'] }, NOW).equippedHammer).toBe('cosmic');
  });

  it('preserves a past lastSeen and never allows the future', () => {
    expect(sanitizeSave({ lastSeen: NOW - 7_200_000 }, NOW).lastSeen).toBe(NOW - 7_200_000);
    for (const lastSeen of [NOW + 1e9, -4, 0, Number.NaN, 'yesterday', undefined]) {
      expect(sanitizeSave({ lastSeen }, NOW).lastSeen).toBe(NOW);
    }
  });
});

describe('createStorage', () => {
  it('round-trips under the geode_crack_v2 key', () => {
    const backend = mapBackend();
    createStorage(backend).save(rich());
    expect(SAVE_KEY).toBe('geode_crack_v2');
    expect(backend.data.has('geode_crack_v2')).toBe(true);
    expect(createStorage(backend).load()).toEqual(rich());
  });

  it('returns a fresh object on every load', () => {
    const storage = createStorage(mapBackend());
    storage.save(rich());
    storage.load().tierCracks[0] = 999;
    expect(storage.load().tierCracks[0]).toBe(31);
  });

  it.each(['{not json', '"text"', 'null', '[]', '', '{"coins":'])('recovers from a corrupted save %j', (junk) => {
    const s = createStorage(mapBackend(junk)).load();
    expect(s).toEqual({ ...defaultSave(s.lastSeen), lastSeen: s.lastSeen });
  });

  it('salvages the good fields of a half-broken save', () => {
    const s = createStorage(mapBackend('{"coins":500,"gems":-1,"hammerLevel":"9","unlockedTier":3}')).load();
    expect([s.coins, s.gems, s.hammerLevel, s.unlockedTier]).toEqual([500, 0, 1, 3]);
  });

  it('clear() removes the save', () => {
    const backend = mapBackend();
    const storage = createStorage(backend);
    storage.save(rich());
    storage.clear();
    expect(backend.data.size).toBe(0);
    expect(storage.load().coins).toBe(0);
  });

  it('keeps an in-memory copy when every storage call throws', () => {
    const storage = createStorage(throwing());
    expect(storage.load().coins).toBe(0);
    expect(() => storage.save(rich())).not.toThrow();
    expect(storage.load()).toEqual(rich());
    expect(() => storage.clear()).not.toThrow();
    expect(storage.load().coins).toBe(0);
  });

  it('prefers the newer in-memory copy when writes fail but reads work', () => {
    const backend = mapBackend(JSON.stringify({ coins: 1 }));
    const storage = createStorage({
      ...backend,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    });
    expect(storage.load().coins).toBe(1);
    storage.save(rich());
    expect(storage.load().coins).toBe(1234);
  });

  it('survives a window whose localStorage getter throws', () => {
    vi.stubGlobal('window', {
      get localStorage(): Storage {
        throw new Error('SecurityError');
      },
    });
    const storage = createStorage();
    storage.save(rich());
    expect(storage.load()).toEqual(rich());
  });

  it('works with no window at all', () => {
    const storage = createStorage();
    storage.save(rich());
    expect(storage.load()).toEqual(rich());
  });
});
