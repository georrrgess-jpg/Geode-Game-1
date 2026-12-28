/** Buddies and their eggs: odds, order, reloads, old saves and two devices (docs/DESIGN_V8.md, section 10). */
import { describe, expect, it } from 'vitest';
import {
  EGG_ODDS, eggCracks, eggRarity, FEATS, featProgress, FULL_LINE_GEMS, hatchEgg, isReady, layEgg, layFeatEgg, layFirstEgg,
  nestEgg, REPEAT_MASTERY, settleEggs, warmEggs, type EggContext,
} from '../src/buddy/eggs';
import { BUDDIES, getBuddy, HATCHABLE, type BuddyId, type FeatId } from '../src/buddy/roster';
import {
  blankBuddies, bringBuddy, EGG_EVERY, EGG_LINE, mergeBuddies, sanitiseBuddies, type BuddiesSave,
} from '../src/buddy/save';
import { defaultSave } from '../src/save/storage';

const ALL: ReadonlySet<BuddyId> = new Set(BUDDIES.map((b) => b.id));
const OLD_FIVE: ReadonlySet<BuddyId> = new Set<BuddyId>(['pip', 'sprocket', 'golem', 'sprite', 'automaton']);
const dice = (seed: number) => (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
const context = (seed = 4711, available = ALL): EggContext => ({ available, rand: dice(seed) });
const copy = (s: BuddiesSave): BuddiesSave => sanitiseBuddies(JSON.parse(JSON.stringify(s)), 0);
const median = (list: number[]): number => [...list].sort((x, y) => x - y)[Math.floor(list.length / 2)]!;

function hatchAll(s: BuddiesSave, ctx: EggContext): BuddyId[] {
  const out: BuddyId[] = [];
  for (const e of s.eggs) e.rocks = e.need;
  for (let r = hatchEgg(s, ctx); r; r = hatchEgg(s, ctx)) out.push(r.id);
  return out;
}

describe('the roster', () => {
  it('has 17 buddies with short blurbs, 13 of them from eggs and four from feats', () => {
    expect(BUDDIES).toHaveLength(17);
    expect(new Set(BUDDIES.map((b) => b.id)).size).toBe(17);
    expect(new Set(BUDDIES.map((b) => b.perk.kind)).size).toBe(17);
    const of = (r: string): number => HATCHABLE.filter((b) => b.rarity === r).length;
    expect([of('COMMON'), of('RARE'), of('EPIC'), HATCHABLE.length]).toEqual([5, 4, 4, 13]);
    for (const b of BUDDIES) {
      expect(b.blurb.length, b.id).toBeLessThanOrEqual(60);
      expect(b.blurb + b.trick + b.perk.line, b.id).not.toMatch(/\u2014/);
    }
  });
});

describe('laying and warming', () => {
  it('starts with Pip after 15 rocks, once', () => {
    const s = blankBuddies();
    const ctx = context();
    expect(layFirstEgg(s, ctx)).toMatchObject({ holds: 'pip', need: 15 });
    expect(layFirstEgg(s, ctx)).toBeNull();
    for (let i = 0; i < 14; i++) warmEggs(s, ctx);
    expect(hatchEgg(s, ctx)).toBeNull();
    expect(warmEggs(s, ctx)?.ready?.holds).toBe('pip');
    expect(hatchEgg(s, ctx)).toMatchObject({ id: 'pip', repeat: false });
    expect(s.lead).toBe('pip');
  });

  it('lays a workshop egg every 400 rocks, which cracks at 20, 40 and 55 and is ready at 60', () => {
    const s = blankBuddies();
    const ctx = context();
    const laidAt: number[] = [];
    const cracks: number[] = [];
    let ready = 0;
    for (let rock = 1; rock <= 800; rock++) {
      const news = warmEggs(s, ctx);
      if (news?.laid) laidAt.push(rock);
      if (news?.cracked && rock < 800) cracks.push(rock - 400, eggCracks(news.cracked));
      if (news?.ready) ready = rock - 400;
    }
    expect(laidAt).toEqual([EGG_EVERY, 2 * EGG_EVERY]);
    expect(cracks).toEqual([20, 1, 40, 2, 55, 3]);
    expect(ready).toBe(60);
  });

  it('keeps five in line: a further workshop egg is gems, a place or feat egg still waits', () => {
    const s = blankBuddies();
    const ctx = context();
    for (let i = 0; i < EGG_LINE; i++) layEgg(s, { kind: 'workshop' }, ctx);
    s.meter = EGG_EVERY - 1;
    expect(warmEggs(s, ctx)).toMatchObject({ laid: null, gems: FULL_LINE_GEMS });
    expect([s.eggs.length, s.meter]).toEqual([5, 0]);
    expect(layEgg(s, { kind: 'place', from: 'shelf-1' }, ctx)).not.toBeNull();
    expect(layFeatEgg(s, 'deep15', ctx)?.holds).toBe('delver');
    expect(s.eggs).toHaveLength(7);
  });

  it('never lets a ready egg hold up the next, and shows the ready one', () => {
    const s = blankBuddies();
    const ctx = context();
    const first = layEgg(s, { kind: 'workshop' }, ctx)!;
    const second = layEgg(s, { kind: 'workshop' }, ctx)!;
    for (let i = 0; i < 90; i++) warmEggs(s, ctx);
    expect([isReady(first), second.rocks]).toEqual([true, 30]);
    expect(nestEgg(s)).toBe(first);
  });

  it('pays each deed and each feat one egg', () => {
    const s = blankBuddies();
    const ctx = context();
    expect(layEgg(s, { kind: 'place', from: 'shelf-3' }, ctx)).not.toBeNull();
    expect(layEgg(s, { kind: 'place', from: 'shelf-3' }, ctx)).toBeNull();
    expect(layFeatEgg(s, 'furnace', ctx)).not.toBeNull();
    expect(layFeatEgg(s, 'furnace', ctx)).toBeNull();
  });
});

describe('what is inside', () => {
  it('is fixed as the egg is laid: a reload at any rock changes nothing', () => {
    const played = blankBuddies();
    const reloaded = { save: blankBuddies() };
    const ctx = context(99);
    layFirstEgg(played, ctx);
    layFirstEgg(reloaded.save, context(99));
    const a: string[] = [];
    const b: string[] = [];
    for (let rock = 0; rock < 6_000; rock++) {
      reloaded.save = copy(reloaded.save);
      warmEggs(played, ctx);
      warmEggs(reloaded.save, context(rock + 5));
      const x = hatchEgg(played, ctx);
      const y = hatchEgg(reloaded.save, context(7));
      if (x) a.push(x.id);
      if (y) b.push(y.id);
    }
    expect(a.length).toBeGreaterThan(10);
    expect(b).toEqual(a);
  });

  it('follows the odds on show, with an Epic at the latest after seven eggs without', () => {
    for (const kind of ['workshop', 'place'] as const) {
      const counts = { COMMON: 0, RARE: 0, EPIC: 0 };
      let longest = 0;
      const n = 20_000;
      const s = blankBuddies();
      const ctx = context(3);
      for (let i = 0; i < n; i++) {
        longest = Math.max(longest, s.sinceEpic);
        s.sinceEpic = 0; // the plain odds, without the guarantee
        counts[eggRarity(layEgg(s, { kind }, ctx)!) as 'COMMON']++;
        s.eggs = [];
      }
      for (const r of ['COMMON', 'RARE', 'EPIC'] as const) expect(counts[r] / n).toBeCloseTo(EGG_ODDS[kind][r], 1.7);
      let dry = 0;
      let worst = 0;
      s.sinceEpic = 0;
      for (let i = 0; i < 5_000; i++) {
        dry = eggRarity(layEgg(s, { kind }, ctx)!) === 'EPIC' ? 0 : dry + 1;
        worst = Math.max(worst, dry);
        s.eggs = [];
      }
      expect(worst).toBe(7);
    }
  });

  it('never repeats inside a rarity before it is complete, also not among waiting eggs', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const s = blankBuddies();
      const ctx = context(seed * 31);
      for (let i = 0; i < 40; i++) {
        const egg = layEgg(s, { kind: 'workshop' }, ctx)!;
        const { rarity } = getBuddy(egg.holds!);
        const had = new Set([...Object.keys(s.owned), ...s.eggs.slice(0, -1).map((e) => e.holds!)]);
        const left = HATCHABLE.filter((b) => b.rarity === rarity && !had.has(b.id));
        if (left.length > 0) expect(had.has(egg.holds!)).toBe(false);
        if (i % 3 === 2) hatchAll(s, ctx);
      }
    }
  });

  it('turns a repeat into 200 mastery', () => {
    const s = sanitiseBuddies({ owned: Object.fromEntries(HATCHABLE.map((b) => [b.id, { rocks: 10, seen: true }])) }, 0);
    const ctx = context();
    layEgg(s, { kind: 'workshop' }, ctx);
    s.eggs[0]!.rocks = 60;
    const got = hatchEgg(s, ctx)!;
    expect(got).toMatchObject({ repeat: true, mastery: REPEAT_MASTERY, step: 1 });
    expect(s.owned[got.id]!.rocks).toBe(210);
  });

  it('only holds buddies that have a picture', () => {
    const s = blankBuddies();
    const five = context(8, OLD_FIVE);
    for (let i = 0; i < 30; i++) layEgg(s, { kind: i % 2 ? 'place' : 'workshop' }, five);
    for (const e of s.eggs) expect(OLD_FIVE.has(e.holds!)).toBe(true);
    expect(layFeatEgg(s, 'deep15', five)).toBeNull();
    expect(s.feats).toEqual([]); // so the egg is laid on the first load that has him
    const none = context(8, new Set());
    s.eggs = [];
    s.meter = EGG_EVERY - 1;
    for (let i = 0; i < 3; i++) expect(warmEggs(s, none)).toBeNull();
    expect(warmEggs(s, five)?.laid).not.toBeNull();
  });

  it('can be Epic for sure', () => {
    for (let seed = 1; seed < 40; seed++) {
      expect(eggRarity(layEgg(blankBuddies(), { kind: 'workshop', epic: true }, context(seed))!)).toBe('EPIC');
    }
  });
});

describe('feats', () => {
  it('are read from the save', () => {
    const state = defaultSave(1);
    const have = (): boolean[] => (Object.keys(FEATS) as FeatId[]).map((f) => featProgress(state, f).done);
    expect(have()).toEqual([false, false, false, false]);
    state.titan.medals[5] = 1;
    state.dig.bestFloor = 14;
    expect(have()).toEqual([true, false, false, false]);
    expect(featProgress(state, 'deep15')).toEqual({ have: 14, need: 15, done: false });
    state.dig.bestFloor = 22;
    for (let i = 0; i < 8; i++) state.titan.medals[i] = 3;
    expect(have()).toEqual([true, true, false, true]);
  });
});

describe('the save', () => {
  it('gives an old save the forms its Buddy level had reached, and one welcome egg', () => {
    const owned = (level: number): string[] => Object.keys(sanitiseBuddies(undefined, level).owned);
    expect(sanitiseBuddies(undefined, 0)).toEqual(blankBuddies());
    expect(owned(1)).toEqual(['pip']);
    expect(owned(9)).toEqual(['pip', 'sprocket']);
    expect(owned(20)).toEqual(['pip', 'sprocket', 'golem', 'sprite', 'automaton']);
    const s = sanitiseBuddies(undefined, 12);
    expect(s).toMatchObject({ lead: 'golem', firstDone: true, laid: 1 });
    expect(s.eggs).toHaveLength(1);
    expect(eggRarity(s.eggs[0]!)).toBeNull();
    settleEggs(s, context());
    const inside = s.eggs[0]!.holds!;
    expect(s.owned[inside]).toBeUndefined();
    const again = copy(s);
    settleEggs(again, context(1));
    expect(again).toEqual(s);
    expect(layFirstEgg(s, context())).toBeNull();
  });

  it('survives anything', () => {
    const junk: unknown[] = [
      null, 5, 'x', [], {}, { owned: [], eggs: {}, helpers: 'pip', feats: [null, 'nope'], given: [1, '<b>'], seed: NaN, meter: -4 },
      { owned: { pip: { rocks: -9 }, dragon: { rocks: 5 }, golem: 7, sprite: { rocks: 1e99, seen: 'yes' } }, lead: 'dragon', helpers: ['pip', 'pip', 'sprite', 'golem'] },
      { eggs: [null, { kind: 'x' }, { kind: 'feat', holds: 'pip' }, { kind: 'workshop', holds: 'atlas', n: 3, rocks: 999, need: 4 }], laid: 1, meter: 1e9 },
      JSON.parse('{"owned":{"__proto__":{"rocks":3}}}'),
    ];
    for (const raw of junk) {
      const s = sanitiseBuddies(raw, 0);
      expect(copy(s)).toEqual(s);
      expect(Object.keys(s.owned).every((id) => ALL.has(id as BuddyId))).toBe(true);
      expect(s.lead === null).toBe(Object.keys(s.owned).length === 0);
      const ctx = context();
      settleEggs(s, ctx);
      for (let i = 0; i < 500; i++) warmEggs(s, ctx);
      expect(hatchEgg(s, ctx)).not.toBeNull();
    }
    const s = sanitiseBuddies(junk[6], 0);
    expect(s).toMatchObject({ lead: 'sprite', helpers: ['pip'] });
    expect(sanitiseBuddies(junk[7], 0).eggs).toEqual([{ n: 3, kind: 'workshop', holds: null, rocks: 60, need: 60 }]);
  });

  it('comes back whole from storage', () => {
    const s = blankBuddies();
    const ctx = context(12);
    layFirstEgg(s, ctx);
    hatchAll(s, ctx);
    layFeatEgg(s, 'prism3', ctx);
    layEgg(s, { kind: 'place', from: 'chapter-2' }, ctx);
    layEgg(s, { kind: 'workshop' }, ctx);
    expect(copy(s)).toEqual(s);
  });
});

describe('two devices', () => {
  const start = (): { s: BuddiesSave; ctx: EggContext } => {
    const s = blankBuddies();
    const ctx = context(77);
    layFirstEgg(s, ctx);
    layEgg(s, { kind: 'workshop' }, ctx);
    layEgg(s, { kind: 'place', from: 'shelf-1' }, ctx);
    return { s, ctx };
  };

  it('changes nothing when both are the same, and nobody is lost', () => {
    const { s } = start();
    expect(mergeBuddies(s, copy(s))).toEqual(s);
    expect(mergeBuddies(s, blankBuddies())).toEqual(s);
    expect(mergeBuddies(blankBuddies(), s)).toEqual(s);
    const a = sanitiseBuddies({ owned: { pip: { rocks: 50 }, quill: { rocks: 900 } }, lead: 'quill' }, 0);
    const b = sanitiseBuddies({ owned: { pip: { rocks: 700, seen: true }, atlas: { rocks: 0 } }, lead: 'pip', helpers: ['atlas'] }, 0);
    const m = mergeBuddies(a, b);
    expect(m.owned).toEqual({ pip: { rocks: 700, seen: true }, quill: { rocks: 900, seen: false }, atlas: { rocks: 0, seen: false } });
    expect(m.lead).toBe('quill');
    expect(m.feats).toEqual(['titans3']);
  });

  it('never opens an egg twice, whichever copy is behind', () => {
    const { s, ctx } = start();
    const stale = copy(s);
    const born = hatchAll(s, ctx);
    expect(born).toHaveLength(3);
    for (const m of [mergeBuddies(s, stale), mergeBuddies(stale, s)]) {
      expect(m.eggs).toEqual([]);
      expect(Object.keys(m.owned).sort()).toEqual([...born].sort());
    }
    // also after the other copy has laid more
    layEgg(stale, { kind: 'workshop' }, ctx);
    const m = mergeBuddies(stale, s);
    expect(m.eggs.map((e) => e.n)).toEqual([4]);
    expect(mergeBuddies(m, s)).toEqual(m);
  });

  it('keeps the egg of a deed only one of them did, once', () => {
    const { s, ctx } = start();
    const other = copy(s);
    layEgg(s, { kind: 'workshop' }, ctx);
    layEgg(s, { kind: 'workshop' }, ctx);
    layFeatEgg(other, 'furnace', ctx);
    const m = mergeBuddies(s, other);
    expect(m.eggs.filter((e) => e.kind === 'feat')).toHaveLength(1);
    expect(m.eggs).toHaveLength(6);
    expect(mergeBuddies(m, other)).toEqual(m);
    expect(copy(m)).toEqual(m);
    expect(layFeatEgg(m, 'furnace', ctx)).toBeNull();
    expect(hatchAll(m, ctx)).toContain('emberpup');
    expect(mergeBuddies(m, other).eggs).toEqual([]);
  });

  it('gives two old copies one welcome egg', () => {
    const a = sanitiseBuddies(undefined, 7);
    const b = sanitiseBuddies(undefined, 5);
    settleEggs(a, context(5));
    expect(mergeBuddies(a, b).eggs).toHaveLength(1);
    expect(mergeBuddies(b, a).eggs[0]!.holds).toBe(a.eggs[0]!.holds);
    hatchAll(a, context(5));
    expect(mergeBuddies(b, a).eggs).toEqual([]);
  });
});

describe('who comes along', () => {
  it('swaps places and never leaves the bench without a lead', () => {
    const s = sanitiseBuddies({ owned: { pip: {}, golem: {}, sprite: {}, quill: {} }, lead: 'pip' }, 0);
    expect(bringBuddy(s, 'atlas', 0)).toBe(false);
    expect(bringBuddy(s, 'golem', 1) && bringBuddy(s, 'sprite', 2)).toBe(true);
    expect(s).toMatchObject({ lead: 'pip', helpers: ['golem', 'sprite'] });
    bringBuddy(s, 'sprite', 0);
    expect(s).toMatchObject({ lead: 'sprite', helpers: ['golem', 'pip'] });
    bringBuddy(s, 'sprite', 1);
    expect(s).toMatchObject({ lead: 'golem', helpers: ['sprite', 'pip'] });
    bringBuddy(s, 'pip', 1);
    expect(s).toMatchObject({ lead: 'golem', helpers: ['pip', 'sprite'] });
    bringBuddy(s, 'quill', 2);
    expect(s).toMatchObject({ lead: 'golem', helpers: ['pip', 'quill'] });
    s.helpers = [];
    expect(bringBuddy(s, 'golem', 1)).toBe(false);
  });
});

/** Rocks an hour, and the hours at which a player fills the shelves of places 1 to 8 (measured in the pacing runs). */
const PACE = 540;
const SHELVES = [0.45, 0.9, 1.2, 2.0, 3.4, 5.4, 9.4, 12.0];
const FIRST_ROCK = 40;

interface Line { hour: number; text: string }
function play(seed: number, hours: number): { laid: number[]; hatched: number[]; diary: Line[] } {
  const s = blankBuddies();
  const ctx = context(seed);
  const laid: number[] = [];
  const hatched: number[] = [];
  const diary: Line[] = [];
  const met = new Set<string>();
  const land = (hour: number, holds: BuddyId, kind: string): void => {
    if (!met.has(holds)) laid.push(hour);
    met.add(holds);
    diary.push({ hour, text: `${kind} egg lands` });
  };
  let shelf = 0;
  for (let rock = 1; rock <= hours * PACE; rock++) {
    const hour = rock / PACE;
    const news = warmEggs(s, ctx);
    if (news?.laid) land(hour, news.laid.holds!, 'workshop');
    if (rock === FIRST_ROCK) land(hour, layFirstEgg(s, ctx)!.holds!, 'first');
    if (hour >= SHELVES[shelf]!) land(hour, layEgg(s, { kind: 'place', from: `shelf-${++shelf}` }, ctx)!.holds!, 'place');
    const got = hatchEgg(s, ctx);
    if (!got) continue;
    if (!got.repeat) hatched.push(hour);
    diary.push({ hour, text: `${got.repeat ? 'again' : 'NEW'} ${getBuddy(got.id).name} (${getBuddy(got.id).rarity.toLowerCase()})` });
  }
  return { laid, hatched, diary };
}

describe('the first ten hours', () => {
  const runs = Array.from({ length: 300 }, (_, i) => play(1_000 + i * 7_919, 25));
  const met = (key: 'laid' | 'hatched', hour: number): number =>
    runs.reduce((sum, r) => sum + r[key].filter((h) => h <= hour).length, 0) / runs.length;

  it('meets about 4 buddies in an hour, 6.7 in two, 9.6 in four and all 13 around hour 8', () => {
    for (const [hour, want] of [[1, 4], [2, 6.7], [4, 9.6]] as const) {
      expect(met('laid', hour), `hour ${hour}`).toBeGreaterThan(want * 0.85);
      expect(met('laid', hour), `hour ${hour}`).toBeLessThan(want * 1.15);
    }
    expect(runs.every((r) => r.laid.length === 13)).toBe(true);
    const all = median(runs.map((r) => r.laid[12]!));
    expect(all).toBeGreaterThan(8.2 * 0.85);
    expect(all).toBeLessThan(8.2 * 1.15);
  });

  it('never leaves an hour without an egg landing or opening', () => {
    for (const r of runs) {
      let last = 0;
      for (const { hour } of r.diary) {
        expect(hour - last).toBeLessThan(1);
        last = hour;
      }
    }
    // DIARY=1 npx vitest run tests/eggs.test.ts --disable-console-intercept prints one player's first ten hours
    if (process.env.DIARY) {
      console.log([1, 2, 4, 6, 10].map((h) => `h${h}: ${met('laid', h).toFixed(2)} laid, ${met('hatched', h).toFixed(2)} hatched`).join('\n'),
        '\nall', median(runs.map((r) => r.laid[12]!)).toFixed(2), median(runs.map((r) => r.hatched[12] ?? 99)).toFixed(2));
      console.log(play(4_711, 10).diary.map((d) => `${d.hour.toFixed(2).padStart(5)} h  ${d.text}`).join('\n'));
    }
  });
});
