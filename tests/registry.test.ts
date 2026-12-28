import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { BODIES, bodyFor } from '../src/titan/bodies';
import type { DuelPose } from '../src/titan/bodyTypes';
import { CAST, castIds } from '../src/buddy/cast';
import { drawBuddyModule } from '../src/buddy/draw';
import { POSES, type BuddyModule } from '../src/buddy/types';
import { setSkinMood, setSkinTint, setSkinTitans, setWornSkin } from '../src/vault/skinArt';
import { SKIN_META } from '../src/vault/skinMeta';
import { SKINS, skinById } from '../src/vault/catalog';
import { SCENES, sceneFor, safeLight, type SceneStage, type VaultScene } from '../src/vault/scenes';
import { SKIN_MODULES, skinModule } from '../src/vault/skins';
import { mood } from '../src/vault/skins/_kit';
import { SKIN_RARITIES } from '../src/vault/types';
import { packOf } from '../vite.art';

// No pictures decode in a test: every name counts as arrived, so the walk over a buddy's parts can be followed.
vi.mock('../src/render/sprites', async (real) => ({ ...(await real<object>()), sprite: (name: string) => ({ name }) }));

const ROOT = fileURLToPath(new URL('../src/', import.meta.url));
const files = (dir: string, skip: RegExp): string[] =>
  existsSync(ROOT + dir)
    ? readdirSync(ROOT + dir).filter((n) => n.endsWith('.ts') && !skip.test(n)).map((n) => n.slice(0, -3)).sort()
    : [];
const NOT_ONE = /^(index\.ts|types\.ts|stage\.ts|roll\.ts|_.*)$|\.meta\.ts$/;
const art = (name: string): boolean => existsSync(`${ROOT}assets/${name}.webp`);

/** Pictures a module names that nobody has rendered yet. Add a line with the module, take it out when the art lands. */
const STILL_MISSING: string[] = [];
const wanted = (names: readonly string[]): string[] => names.filter((n) => !art(n) && !STILL_MISSING.includes(n));

/** The 28 skins of version 7. Saves name them: none may ever go or change its rarity's place. */
const FIRST_SKINS = {
  COMMON: ['driftwood', 'copperkettle', 'riverslate', 'rollingpin', 'acorncap', 'sandbucket', 'rubberduck'],
  RARE: ['sapphiretide', 'toadstool', 'clockwork', 'frostpine', 'honeycomb', 'bubblegum', 'boombox'],
  EPIC: ['amethyst', 'koilantern', 'thunderdrum', 'cactusbloom', 'dragonfly'],
  LEGENDARY: ['phoenix', 'leviathan', 'dragonkiln', 'sunscarab', 'rocketfist', 'titanfist'],
  CELESTIAL: ['aurora', 'starheart', 'worldtree'],
};

describe('skins', () => {
  const mods = Object.entries(SKIN_MODULES);

  it('finds every file, under its own name', () => {
    expect(Object.keys(SKIN_MODULES).sort()).toEqual(files('vault/skins', NOT_ONE));
    expect(new Set(SKINS.map((s) => s.name)).size).toBe(SKINS.length);
    for (const [id] of mods) expect(existsSync(`${ROOT}vault/skins/${id}.meta.ts`), id).toBe(true);
  });

  it('keeps the first twenty-eight, in the order an open picks from', () => {
    for (const [rarity, ids] of Object.entries(FIRST_SKINS)) {
      expect(SKINS.filter((s) => s.rarity === rarity).map((s) => s.id).slice(0, ids.length)).toEqual(ids);
    }
    expect(skinById('titanfist')?.source).toBe('titan');
    expect(skinById('nobody')).toBeUndefined();
    const ranks = SKINS.map((s) => SKIN_RARITIES.indexOf(s.rarity));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it.each(mods)('%s is whole', (id, m) => {
    expect(m.def.id).toBe(id);
    expect(m.def.name.length).toBeGreaterThan(2);
    expect(m.def.blurb.length).toBeGreaterThan(2);
    expect(SKIN_RARITIES).toContain(m.def.rarity);
    expect(m.meta.face).toBeGreaterThan(30);
    expect(m.meta.view[2]).toBeGreaterThan(100);
    expect(m.meta.parts.head ?? m.meta.parts.body, 'a part called head or body').toBeTruthy();
    expect(typeof m.draw).toBe('function');
    expect(typeof m.impact).toBe('function');
    const parts = Object.keys(m.meta.parts);
    // the first one-piece skins are a single picture under the skin's own name
    expect(wanted(parts.filter((p) => !(parts.length === 1 && art(`skins/${id}`))).map((p) => `skins/${id}_${p}`))).toEqual([]);
    expect(wanted([`skins/stills_${id}`])).toEqual([]);
    if (m.def.rarity === 'CELESTIAL') {
      expect(m.constellation?.length).toBeGreaterThanOrEqual(12);
      expect(m.constellation!.length).toBeLessThanOrEqual(18);
      for (const [x, y] of m.constellation!) expect(Math.min(x, y) >= 0 && Math.max(x, y) <= 1).toBe(true);
    }
    if (m.def.rarity === 'PRIMORDIAL') expect(m.hues?.length).toBe(8);
  });

  it('packs one skin together and all stills together', () => {
    expect(packOf('skins/phoenix_wing')).toBe('skins-phoenix');
    expect(packOf('skins/driftwood')).toBe('skins-driftwood');
    expect(packOf('skins/stills_phoenix')).toBe('skins-stills');
  });

  it('gives the swing the measures it had, and those of every new skin', () => {
    expect(SKIN_META.phoenix).toBe(skinModule('phoenix')!.meta);
    expect(SKIN_META.titanfist).toBeUndefined(); // see skinMeta.ts
  });

  it('counts blows and Perfects since a skin was put on', () => {
    setWornSkin('driftwood');
    setSkinMood(0, null, 99);
    const strike = (grade: 'PERFECT' | 'GOOD' | 'JACKPOT'): void => {
      for (const since of [0, 0.02, 0.4, 3]) setSkinMood(1, grade, since);
    };
    strike('PERFECT');
    strike('JACKPOT');
    expect([mood.blows, mood.perfects, mood.fine]).toEqual([2, 2, true]);
    strike('GOOD');
    expect([mood.blows, mood.perfects, mood.fine]).toEqual([3, 0, false]);
    setSkinTint('#12ab34');
    setSkinTitans(3);
    expect([mood.tint, mood.titans]).toEqual(['#12ab34', 3]);
    setWornSkin('driftwood');
    expect(mood.blows).toBe(3);
    setWornSkin('phoenix');
    expect(mood.blows).toBe(0);
    setWornSkin(null);
  });
});

describe('vault scenes', () => {
  const throwaway = (rarity: VaultScene['rarity']): VaultScene => ({
    rarity, seconds: 1, skinAt: 0.5, assets: [],
    build(s) {
      let last = -1;
      return {
        frame(t) {
          last = t;
          s.light(1);
          if (t >= 0.5) s.skin.draw(s.w / 2, s.h / 2, 100, t);
        },
        finish: () => void (last = 1),
        dispose: () => s.dom.replaceChildren(String(last)),
      };
    },
  });

  it('finds every file, under its rarity in lower case', () => {
    expect(SCENES.map((s) => s.rarity.toLowerCase()).sort()).toEqual(files('vault/scenes', NOT_ONE));
    for (const s of SCENES) {
      expect(s.skinAt).toBeLessThan(s.seconds);
      expect(s.assets.length).toBeLessThanOrEqual(12);
      expect(wanted(s.assets), s.rarity).toEqual([]);
    }
  });

  it('borrows the nearest scene below a rarity that has none', () => {
    const some = [throwaway('COMMON'), throwaway('EPIC')];
    expect(SKIN_RARITIES.map((r) => sceneFor(r, some)?.rarity)).toEqual(['COMMON', 'COMMON', 'EPIC', 'EPIC', 'EPIC', 'EPIC']);
    expect(sceneFor('RARE', [throwaway('EPIC')])).toBeNull();
  });

  it('plays a scene on a stage', () => {
    const light = safeLight();
    const shown: number[] = [];
    let words = '';
    const stage = {
      w: 390, h: 745, reduced: false, lean: false,
      dom: { replaceChildren: (x: string) => void (words = x) },
      skin: { id: 'phoenix', module: skinModule('phoenix')!, draw: (_x: number, _y: number, _s: number, t: number) => void shown.push(t) },
      sprite: () => null, light: light.set, sound: () => undefined, buzz: () => undefined,
    } as unknown as SceneStage;
    const player = sceneFor('PRIMORDIAL', [throwaway('RARE')])!.build(stage);
    const lit: number[] = [];
    for (let i = 0; i < 20; i++) {
      player.frame(i / 20, 1 / 20);
      lit.push(light.step(1 / 20));
    }
    player.finish();
    player.dispose();
    expect(shown.length).toBe(10);
    expect(words).toBe('1');
    // never above 0.35, and four frames of 50 ms to get there
    expect(Math.max(...lit)).toBeCloseTo(0.35);
    expect(lit[2]).toBeLessThan(0.3);
    expect(light.step(0.05)).toBeGreaterThan(0.2); // asked for no more, it fades instead of going out
  });
});

describe('buddies', () => {
  it('finds every file, under its own name', () => {
    expect([...castIds()].sort()).toEqual(files('buddy/cast', NOT_ONE));
  });

  it.each(Object.entries(CAST).concat([['-', null as never]]))('%s is whole', (id, m) => {
    if (!m) return; // the line that keeps this test alive while the cast is empty
    expect(m.id).toBe(id);
    expect(m.pack).toBe(`buddy-${id}`);
    const names = m.parts.map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
    m.parts.forEach((p, i) => p.parent !== null && expect(names.slice(0, i), `${p.name} after its parent`).toContain(p.parent));
    for (const pose of POSES) for (const part of Object.keys(m.poses[pose])) expect(names, pose).toContain(part);
    const named: string[] = [];
    for (let t = 0; t < 14; t += 0.37) m.live(t, (part) => void named.push(part));
    for (let t = 0; t < 0.8; t += 0.05) m.trick?.(t, (part) => void named.push(part));
    for (const part of new Set(named)) expect(names, 'moved by live or trick').toContain(part);
    expect(m.hatch.seconds).toBeGreaterThan(1);
    expect(wanted([...names.map((n) => `buddy/${id}_${n}`), ...m.hatch.assets])).toEqual([]);
  });

  it('carries a child with its parent and shows extras only when earned', () => {
    const none = { idle: {}, blink: {}, windup: {}, hit: {}, cheer: {} };
    const m: BuddyModule = {
      id: 'stand-in', pack: 'buddy-stand-in', size: 1, tip: [0, 0],
      parts: [
        { name: 'body', box: [-10, -20, 20, 20], joint: [0, 0], parent: null },
        { name: 'arm', box: [0, 0, 4, 4], joint: [10, 0], parent: 'body' },
        { name: 'hat', box: [0, 0, 1, 1], joint: [0, 0], parent: 'body', when: 'outfit' },
      ],
      poses: { ...none, hit: { body: [5, 0, Math.PI / 2] } },
      live: (_t, set) => set('arm', 1, 0, 0),
      hatch: { seconds: 3, assets: [], build: () => ({ frame: () => undefined, finish: () => undefined, dispose: () => undefined }) },
    };
    const seen: [string, number, number][] = [];
    let at = [1, 0, 0, 1, 0, 0];
    const ctx = {
      save: () => undefined, restore: () => undefined, scale: () => undefined,
      transform: (...x: number[]) => void (at = x),
      drawImage: (img: { name: string }) => void seen.push([img.name, Math.round(at[4]!), Math.round(at[5]!)]),
    } as unknown as CanvasRenderingContext2D;
    expect(drawBuddyModule(ctx, m, 'hit', 'idle', 1, 0)).toBe(true);
    // the arm is one to the right in the body's own space, which has turned a quarter: one down
    expect(seen).toEqual([['buddy/stand-in_body', 5, 0], ['buddy/stand-in_arm', 5, 1]]);
    drawBuddyModule(ctx, m, 'idle', 'idle', 1, 0, { outfit: true, still: true });
    expect(seen.slice(2)).toEqual([['buddy/stand-in_body', 0, 0], ['buddy/stand-in_arm', 0, 0], ['buddy/stand-in_hat', 0, 0]]);
  });
});

describe('Titans', () => {
  const DUEL: DuelPose[] = ['idleA', 'idleB', 'windL', 'windR', 'hitL', 'hitR', 'both', 'breath', 'stagger', 'dizzy', 'laugh'];

  it('finds every file, one Titan a place', () => {
    expect(BODIES.map((b) => b.id).sort()).toEqual(files('titan/bodies', NOT_ONE));
    expect(new Set(BODIES.map((b) => b.tier)).size).toBe(BODIES.length);
    expect(bodyFor(99)).toBeNull();
    for (const b of BODIES) expect(bodyFor(b.tier)).toBe(b);
  });

  it.each([...BODIES.map((b) => [b.id, b] as const), ['-', null] as const])('%s is whole', (id, b) => {
    if (!b) return; // the line that keeps this test alive while there are none
    expect(b.sheet).toBe(`titan/${id}_rig`);
    const names = b.parts.map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
    b.parts.forEach((p, i) => p.parent !== null && expect(names.slice(0, i), `${p.name} after its parent`).toContain(p.parent));
    for (const pose of DUEL) for (const part of Object.keys(b.poses[pose])) expect(names, pose).toContain(part);
    expect(b.cores.length).toBeGreaterThanOrEqual(6);
    expect(b.cores.length).toBeLessThanOrEqual(8);
    for (const c of b.cores) expect(names).toContain(c.part);
    expect(b.look.room.length).toBe(3);
    const { back, mid, front, glow } = b.arena;
    expect(wanted([b.sheet, back, front, ...(mid ? [mid] : []), ...(glow ? [glow] : [])])).toEqual([]);
  });
});
