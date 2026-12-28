import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { blankBuddies, EGG_ROCKS, type BuddiesSave } from '../src/buddy/save';
import { openCloudBackend, otherCopy, withOther } from '../src/save/cloud';
import { defaultSave, sanitizeSave } from '../src/save/storage';
import type { SaveState } from '../src/shared/types';

const save = (totalCracks: number, lastSeen: number): string => JSON.stringify({ totalCracks, lastSeen });

function host(stored: string | null, delayMs = 0) {
  const writes: string[] = [];
  const doc = {
    get: () => new Promise((done) => setTimeout(() => done({
      exists: stored !== null, data: () => ({ json: stored }), metadata: { fromCache: false },
    }), delayMs)),
    set: async (d: Record<string, unknown>) => { writes.push(d.json as string); },
  };
  const use = async (name: string) =>
    name === 'db' ? { collection: () => ({ doc: () => doc }) } : { id: async () => 'u1' };
  return { claude: { use }, writes };
}

describe('account save', () => {
  let local: string | null;
  beforeEach(() => {
    vi.useFakeTimers();
    local = null;
    vi.stubGlobal('window', {
      setTimeout, clearTimeout,
      localStorage: { getItem: () => local, setItem: (_k: string, v: string) => { local = v; }, removeItem: () => { local = null; } },
    });
    vi.stubGlobal('document', { visibilityState: 'visible' });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const open = async (claude: ReturnType<typeof host>['claude']) => {
    const opening = openCloudBackend(claude, 10_000);
    await vi.advanceTimersByTimeAsync(10_000);
    return opening;
  };

  it('brings progress back to an empty browser', async () => {
    const h = host(save(50, 100));
    const backend = await open(h.claude);
    expect(backend.getItem('k')).toBe(save(50, 100));
  });

  it('writes later progress to the account', async () => {
    const h = host(null);
    const backend = await open(h.claude);
    backend.setItem('k', save(3, 200));
    await vi.advanceTimersByTimeAsync(5000);
    expect(h.writes).toEqual([save(3, 200)]);
  });

  it('never replaces a further account save with a new game after a slow read', async () => {
    const h = host(save(500, 100), 15_000);
    const backend = await open(h.claude);
    backend.setItem('k', save(0, 900));
    await vi.advanceTimersByTimeAsync(20_000);
    backend.setItem('k', save(1, 950));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(h.writes).toEqual([]);
    // and the next visit, which reads it in time, goes on with it, not with the new game written later
    const next = host(save(500, 100));
    const again = await open(next.claude);
    expect(JSON.parse(again.getItem('k')!)).toMatchObject({ totalCracks: 500 });
    await vi.advanceTimersByTimeAsync(5000);
    expect(next.writes).toEqual([]);
  });

  it('goes on with an evening played without the account, and takes the mark off', async () => {
    const away = host(save(500, 100), 1e9);
    const backend = await open(away.claude);
    backend.setItem('k', save(620, 900));
    expect(JSON.parse(local!)).toMatchObject({ totalCracks: 620, apart: true });
    const h = host(save(500, 100));
    const again = await open(h.claude);
    expect(again.getItem('k')).toBe(save(620, 900));
    await vi.advanceTimersByTimeAsync(5000);
    expect(h.writes).toEqual([save(620, 900)]);
    again.setItem('k', save(621, 950));
    expect(local).toBe(save(621, 950));
  });

  it('starting over stays, also on the next visit', async () => {
    const h = host(save(500, 100));
    const backend = await open(h.claude);
    backend.removeItem('k');
    backend.setItem('k', save(0, 900));
    await vi.advanceTimersByTimeAsync(5000);
    const again = await open(host(h.writes.at(-1)!).claude);
    expect(again.getItem('k')).toBe(save(0, 900));
  });

  it('is not led by a clock that ran ahead', async () => {
    vi.setSystemTime(10_000);
    local = save(50, 10_000);
    expect((await open(host(save(40, 1e15)).claude)).getItem('k')).toBe(save(50, 10_000));
  });
});

describe('two devices', () => {
  const buddies = (over: Partial<BuddiesSave>): BuddiesSave => ({ ...blankBuddies(), seed: 5, firstDone: true, given: ['first'], ...over });
  const device = (over: Partial<SaveState>): SaveState => ({ ...defaultSave(1), tutorial: 99, chiselLevel: 1, ...over });
  const desk = device({
    totalCracks: 900, forge: { magnet: 2 }, chapters: { 1: 5 }, roadExtra: { paid: [42, 44], late: [44], given: [], past: 0 },
    buddies: buddies({ owned: { pip: { rocks: 300, seen: true }, golem: { rocks: 10, seen: true } }, lead: 'golem', laid: 4, given: ['first', 'shelf-1', 'road-42'] }),
  });
  const phone = device({
    totalCracks: 950, forge: { magnet: 1, guard: 1 }, chapters: { 1: 3, 2: 3 },
    buddies: buddies({
      owned: { pip: { rocks: 420, seen: true } }, lead: 'pip', laid: 3, given: ['first', 'shelf-1'],
      eggs: [{ n: 2, kind: 'place', holds: 'golem', rocks: 40, need: EGG_ROCKS, from: 'shelf-1' }],
    }),
  });
  phone.titan.medals[0] = 1;
  desk.titan.medals[1] = 2;
  const join = (mine: SaveState, other: SaveState): SaveState =>
    sanitizeSave(JSON.parse(withOther(JSON.stringify(mine), otherCopy(JSON.stringify(other)))!), 2);

  it('lose nothing and are paid nothing twice', () => {
    for (const [mine, other] of [[phone, desk], [desk, phone]] as const) {
      const s = join(mine, other);
      expect(s.coins).toBe(mine.coins);
      expect(s.forge).toEqual({ magnet: 2, guard: 1 });
      expect(s.chapters).toEqual({ 1: 5, 2: 3 });
      expect(s.titan.medals.slice(0, 2)).toEqual([1, 2]);
      expect(s.roadExtra).toEqual({ paid: [42, 44], late: [44], given: [], past: 0 });
      expect(s.buddies.owned).toMatchObject({ pip: { rocks: 420 }, golem: { rocks: 10 } });
      // the egg of the first shelf was opened on one of them, so it does not wait on the other
      expect(s.buddies.eggs).toEqual([]);
      expect([...s.buddies.given].sort()).toEqual(['first', 'road-42', 'shelf-1']);
      expect(s.buddies.lead).toBe(mine.buddies.lead);
      expect(join(s, other)).toEqual(s); // and joining again changes nothing
    }
  });

  it('keep the shards an older save had earned at the old price', () => {
    for (const [lifetimeCoins, shards] of [[16.5e6, 1], [270e6, 2], [1.35e9, 3]] as const) {
      const { forge: _f, chapters: _c, roadExtra: _r, buddies: _b, ...seven } = { ...device({ lifetimeCoins, shardFloor: 0 }) };
      const other = { ...seven, vault: { ...seven.vault, keys: 4 }, titan: phone.titan, buddies: undefined };
      const alone = sanitizeSave(JSON.parse(JSON.stringify(seven)), 2).shardFloor;
      expect(alone).toBe(shards);
      const merged = withOther(JSON.stringify(seven), otherCopy(JSON.stringify(other)))!;
      expect(JSON.parse(merged).forge, 'the merge added the new sections').toBeDefined();
      expect(sanitizeSave(JSON.parse(merged), 2).shardFloor).toBe(shards);
    }
  });

  it('leave a save alone that has nothing to gain', () => {
    const text = JSON.stringify(desk);
    expect(withOther(text, otherCopy(text))).toBe(text);
    expect(withOther(text, null)).toBe(text);
    expect(otherCopy(save(5, 5))).toBeNull();
  });
});
