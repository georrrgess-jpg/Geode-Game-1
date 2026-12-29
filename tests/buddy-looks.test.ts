/** Every look of a buddy is whole; who wears one is drawn in it everywhere; the capsule keeps its word. */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { buddyModule, castIds, castModule, moduleOf } from '../src/buddy/cast';
import { reachOf } from '../src/buddy/portrait';
import { BUDDIES, isBuddyId, type BuddyId } from '../src/buddy/roster';
import { buddySkin, BUDDY_SKINS, lookOf, wearerOf, wearLooks, type BuddySkin } from '../src/buddy/skins';
import { STRIKE_TIME } from '../src/buddy/skins/types';
import { POSES } from '../src/buddy/types';
import {
  blankWardrobe, capsuleOffer, capsuleView, fillCapsule, mergeWardrobe, sanitiseWardrobe, takeSkin, winSkins, type WardrobeSave,
} from '../src/vault/capsule';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const art = (name: string): string => `${SRC}assets/${name}.webp`;
const MOST_BYTES = 230_000;
/** Nobody grows or shrinks by changing clothes: a tall hat or a halo is allowed, another giant is not. */
const SAME = 0.2;

/** A canvas that takes everything and remembers nothing. */
const paper = (): CanvasRenderingContext2D => {
  const soft = { addColorStop: () => undefined };
  return new Proxy({} as Record<string, unknown>, {
    get: (own, key: string) => own[key] ?? (/^create/.test(key) ? () => soft : key === 'getTransform' ? () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) : () => undefined),
    set: (own, key: string, v) => ((own[key] = v), true),
  }) as unknown as CanvasRenderingContext2D;
};

afterEach(() => wearLooks({}));

describe('looks', () => {
  it('finds every file, under its own name', () => {
    const files = readdirSync(`${SRC}buddy/skins`).filter((n) => /\.ts$/.test(n) && !/^(index|types|_.*)\.ts$|\.meta\.ts$/.test(n)).map((n) => n.slice(0, -3));
    expect(BUDDY_SKINS.map((s) => s.id).sort()).toEqual(files.sort());
    expect(new Set(BUDDY_SKINS.map((s) => s.name)).size).toBe(BUDDY_SKINS.length);
    const feats = BUDDY_SKINS.flatMap((s) => s.feat ?? []);
    expect(new Set(feats).size).toBe(feats.length);
  });

  it.each(BUDDY_SKINS.map((s) => [s.id, s] as const).concat([['-', null as never]]))('%s is whole', (id, s) => {
    if (!s) return; // the line that keeps this test alive while there are none
    expect(s.id).toMatch(/^[a-z]+$/);
    expect(castIds().has(id) || isBuddyId(id), 'no buddy is called that').toBe(false);
    expect(isBuddyId(s.buddy)).toBe(true);
    expect(s.name.length).toBeGreaterThan(2);
    expect(s.blurb.length).toBeGreaterThan(2);
    expect(s.blurb.length).toBeLessThanOrEqual(60);
    expect(`${s.name}${s.blurb}`).not.toMatch(/\u2014/);
    expect(['EPIC', 'LEGENDARY', 'CELESTIAL', 'PRIMORDIAL']).toContain(s.rarity);
    expect(!!s.feat, 'a deed wins every Primordial, and only those').toBe(s.rarity === 'PRIMORDIAL');

    const m = s.module;
    expect([m.id, m.pack]).toEqual([id, `buddy-${id}`]);
    const names = m.parts.map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
    m.parts.forEach((p, i) => {
      expect(p.box, `${p.name} has a box`).toHaveLength(4);
      expect(p.joint, `${p.name} has a joint`).toHaveLength(2);
      if (p.parent !== null) expect(names.slice(0, i), `${p.name} after its parent`).toContain(p.parent);
    });
    for (const pose of POSES) for (const part of Object.keys(m.poses[pose])) expect(names, pose).toContain(part);
    const moved = new Set<string>();
    for (let t = 0; t < 14; t += 0.37) m.live(t, (part) => void moved.add(part));
    for (let t = 0; t < 0.8; t += 0.05) m.trick?.(t, (part) => void moved.add(part));
    for (const part of moved) expect(names, 'moved by live or trick').toContain(part);

    const pictures = [...names.map((n) => `buddy/${id}_${n}`), `buddy/${id}_still`];
    expect([...pictures, ...s.debut.assets].filter((n) => !existsSync(art(n))), 'pictures missing').toEqual([]);
    const all = readdirSync(`${SRC}assets/buddy`).filter((n) => n.startsWith(`${id}_`));
    expect(all.reduce((n, f) => n + statSync(`${SRC}assets/buddy/${f}`).size, 0), 'bytes of all its pictures').toBeLessThanOrEqual(MOST_BYTES);

    // as big as the buddy it dresses, and its tool lands where his does
    const own = castModule(s.buddy)!;
    expect(Math.abs(m.size / own.size - 1), 'size').toBeLessThanOrEqual(SAME);
    expect(Math.hypot(m.tip[0] - own.tip[0], m.tip[1] - own.tip[1]), 'tip').toBeLessThanOrEqual(12);
    const [mine, his] = [reachOf(m), reachOf(own)];
    expect(mine.tall * m.size, 'height').toBeGreaterThan(his.tall * own.size * 0.75);
    expect(mine.tall * m.size, 'height').toBeLessThan(his.tall * own.size * 1.5);

    expect(m.hatch, 'the debut is the hatch of the module').toBe(s.debut);
    expect(s.debut.seconds).toBeGreaterThanOrEqual(4);
    expect(s.debut.seconds).toBeLessThanOrEqual(7);
    if (s.strike) for (const age of [0, 0.05, 0.3, STRIKE_TIME, STRIKE_TIME + 1]) s.strike(paper(), 195, 380, age, 90);
  });

  it('is worn by its own buddy only, and nobody is lost without one', () => {
    wearLooks({ pip: 'nobody' });
    expect([lookOf('pip'), buddyModule('pip')]).toEqual(['pip', castModule('pip')]);
    for (const s of BUDDY_SKINS) {
      const other = BUDDIES.find((b) => b.id !== s.buddy)!.id;
      wearLooks({ [s.buddy]: s.id, [other]: s.id });
      expect(buddyModule(s.buddy)).toBe(s.module);
      expect(lookOf(other)).toBe(other);
      expect(wearerOf(s.id)).toBe(s.buddy);
      expect(buddyModule(s.id)).toBe(s.module);
      expect(moduleOf(s.buddy, null)).toBe(castModule(s.buddy));
      expect(moduleOf(s.buddy, s.id)).toBe(buddySkin(s.id)!.module);
    }
  });
});

const look = (id: string, buddy: BuddyId, rarity: BuddySkin['rarity'] = 'EPIC', feat?: BuddySkin['feat']): BuddySkin =>
  ({ id, buddy, name: id, blurb: id, rarity, ...(feat ? { feat } : {}) }) as BuddySkin;
const TEN = [
  look('aa', 'pip'), look('bb', 'pip'), look('cc', 'golem'), look('dd', 'mossy'), look('ee', 'quill'), look('ff', 'atlas'),
  look('xx', 'pip', 'PRIMORDIAL', 'stars24'), look('yy', 'atlas', 'PRIMORDIAL', 'places9'), look('zz', 'prismfox', 'PRIMORDIAL', 'crystals54'),
];
const save = (over: Partial<WardrobeSave> = {}): WardrobeSave => ({ ...blankWardrobe(), seed: 7, ...over });
const nobody = (): boolean => false;

describe('the capsule', () => {
  it('is full after five opens, then after every twenty', () => {
    const w = save();
    const seen: number[] = [];
    for (let n = 1; n <= 65; n++) {
      fillCapsule(w, 1, () => 0.5);
      if (capsuleView(w, TEN).ready) {
        seen.push(n);
        w.taken++;
      }
    }
    expect(seen).toEqual([5, 25, 45, 65]);
    expect(capsuleView(save({ opens: 3 }), TEN)).toMatchObject({ have: 3, need: 5, ready: 0 });
    expect(capsuleView(save({ opens: 12, taken: 1 }), TEN)).toMatchObject({ have: 7, need: 20, ready: 0 });
    expect(capsuleView(save({ opens: 27 }), TEN)).toMatchObject({ have: 5, need: 5, ready: 2 });
  });

  it('offers three, the same after every reload, friends first and a Primordial never', () => {
    const w = save({ opens: 5 });
    const first = capsuleOffer(w, nobody, TEN).map((s) => s.id);
    expect(first).toHaveLength(3);
    expect(capsuleOffer(sanitiseWardrobe(JSON.parse(JSON.stringify(w))), nobody, TEN).map((s) => s.id)).toEqual(first);
    const met = new Set<string>();
    for (let seed = 1; seed < 80; seed++) {
      const offer = capsuleOffer(save({ opens: 5, seed }), (id) => id === 'pip' || id === 'quill', TEN);
      expect(new Set(offer.map((s) => s.buddy)).size).toBe(3);
      expect(offer.slice(0, 2).map((s) => s.buddy).sort()).toEqual(['pip', 'quill']);
      for (const s of offer) met.add(s.id);
      expect(offer.some((s) => s.feat)).toBe(false);
    }
    expect([...met].sort()).toEqual(['aa', 'bb', 'cc', 'dd', 'ee', 'ff']);
    expect(capsuleOffer(save({ opens: 4 }), nobody, TEN)).toEqual([]);
    expect(capsuleOffer(save({ opens: 5, owned: ['aa', 'bb', 'cc', 'dd', 'ee'] }), nobody, TEN).map((s) => s.id)).toEqual(['ff']);
  });

  it('gives gems once all are owned, Primordials aside', () => {
    expect(capsuleView(save({ opens: 5, owned: ['aa', 'bb', 'cc', 'dd', 'ee'] }), TEN).gems).toBe(false);
    expect(capsuleView(save({ opens: 5, owned: ['aa', 'bb', 'cc', 'dd', 'ee', 'ff'] }), TEN)).toMatchObject({ gems: true, ready: 1 });
  });

  it('chooses its seed once', () => {
    const w = blankWardrobe();
    fillCapsule(w, 1, () => 0.25);
    const { seed } = w;
    expect(seed).toBeGreaterThan(0);
    fillCapsule(w, 10, () => 0.75);
    expect([w.seed, w.opens]).toEqual([seed, 11]);
  });

  it('hands a Primordial over for its deed, once, and remembers the deed', () => {
    const w = save();
    const none = { medals: [3, 3, 3, 3, 3, 3, 3, 2, 0], places: 8, crystals: 53 };
    expect(winSkins(w, none, TEN)).toEqual([]);
    expect(winSkins(w, { ...none, medals: [3, 3, 3, 3, 3, 3, 3, 2, 1] }, TEN).map((s) => s.id)).toEqual(['xx']);
    expect(winSkins(w, { medals: [], places: 9, crystals: 0 }, [])).toEqual([]);
    // its look came with a later version, and he stands at place one again
    expect(winSkins(w, { medals: [], places: 1, crystals: 0 }, TEN).map((s) => s.id)).toEqual(['yy']);
    expect(w).toMatchObject({ owned: ['xx', 'yy'], fresh: ['xx', 'yy'], feats: ['stars24', 'places9'] });
  });
});

describe('the wardrobe in a save', () => {
  it('starts empty for an old save and makes sense of anything', () => {
    expect(sanitiseWardrobe(undefined)).toEqual(blankWardrobe());
    for (const junk of [null, 5, 'x', [], { owned: 5, worn: [], opens: -3, taken: 'a', feats: ['x', 'places9'], fresh: ['aaa'] }]) {
      expect(sanitiseWardrobe(junk)).toMatchObject({ owned: [], worn: {}, opens: 0, taken: 0, fresh: [] });
    }
    const w = sanitiseWardrobe({ owned: ['later', 'later', '<b>', 7], worn: { pip: 'later', golem: 'never', who: 'later' }, opens: 6, taken: 9, seed: 3, fresh: ['later'] });
    expect(w).toMatchObject({ owned: ['later'], worn: { pip: 'later' }, opens: 6, taken: 1, seed: 3, fresh: ['later'] });
  });

  it('joins two copies without losing a look or opening a capsule twice', () => {
    const a = save({ opens: 26, taken: 1, owned: ['aaa'], worn: { pip: 'aaa' }, feats: ['stars24'], fresh: ['aaa'] });
    const b = save({ opens: 25, taken: 2, owned: ['aaa', 'ccc'], worn: { golem: 'ccc' }, fresh: ['ccc'] });
    const both = mergeWardrobe(a, b);
    expect(both).toMatchObject({ opens: 26, taken: 2, seed: 7, worn: { pip: 'aaa' }, feats: ['stars24'], fresh: ['ccc'] });
    expect([...both.owned].sort()).toEqual(['aaa', 'ccc']);
    expect(capsuleView(both, TEN).ready).toBe(0);
    expect(mergeWardrobe(both, both)).toEqual(both);
    expect(mergeWardrobe(blankWardrobe(), b)).toEqual(b);
    takeSkin(both, 'aaa');
    expect(both.owned).toHaveLength(2);
  });
});
