import { describe, expect, it } from 'vitest';
import { buddyModule, castIds } from '../src/buddy/cast';
import { EGG_ODDS, FEATS } from '../src/buddy/eggs';
import { leftNow } from '../src/buddy/draw';
import { fitCard, fitFigure, reachOf } from '../src/buddy/portrait';
import { BUDDIES, HATCHABLE, type BuddyId } from '../src/buddy/roster';
import type { BuddyModule } from '../src/buddy/types';
import { oddsNow, wayTo } from '../src/ui/sheetBuddies';

describe('the odds the page shows', () => {
  it('are the ones of the eggs while every rarity can hatch', () => {
    for (const kind of ['workshop', 'place'] as const) {
      const shown = oddsNow(kind, () => true);
      const all = Object.values(EGG_ODDS[kind]).reduce((a, b) => a + b, 0);
      for (const { rarity, percent } of shown) expect(percent).toBe(Math.round((EGG_ODDS[kind][rarity as 'RARE'] / all) * 100));
      expect(shown.reduce((sum, o) => sum + o.percent, 0)).toBe(100);
    }
  });
  it('leave out a rarity that nobody can come from', () => {
    const commons = new Set(HATCHABLE.filter((b) => b.rarity === 'COMMON').map((b) => b.id));
    expect(oddsNow('workshop', (id) => commons.has(id))).toEqual([{ rarity: 'COMMON', percent: 100 }]);
  });
});

describe('how somebody missing is met', () => {
  it('is promised only once he can hatch', () => {
    for (const def of BUDDIES) {
      expect(wayTo(def, () => false)).toBe('Not in any egg yet');
      expect(wayTo(def, () => true)).toBe(def.feat ? FEATS[def.feat].line : 'Hatches from eggs');
    }
  });
  it('is said without the word lead', () => {
    for (const def of BUDDIES) expect(`${wayTo(def, () => true)} ${def.perk.line}`).not.toMatch(/\blead/i);
  });
});

describe('the room for a buddy', () => {
  const there = [...castIds()] as BuddyId[];
  // the picture rows of the card and the page's stage, from the smallest phone to the desktop
  const rooms = [[320, 200], [320, 260], [390, 400], [280, 108], [350, 170], [420, 390]] as const;
  it('holds everybody in the cast with his arms up, whichever way he looks', () => {
    expect(there.length).toBeGreaterThan(0);
    for (const id of there) {
      const r = reachOf(buddyModule(id)!);
      for (const [w, h] of rooms) {
        const k = fitFigure(id, w, h, 260) / 100;
        expect(2 * Math.max(r.left, r.right) * k, `${id} at ${w}`).toBeLessThanOrEqual(w * 0.86 + 0.01);
        expect(r.sweep * k, `${id} on the way up at ${w}`).toBeLessThanOrEqual(w / 2);
        expect(r.up * k, `${id} at ${h}`).toBeLessThan(h);
      }
    }
  });
  it('shows nobody tiny because of a part he keeps out of sight', () => {
    for (const id of there) for (const tricks of [false, true]) expect(fitFigure(id, 390, 250, 220, tricks), id).toBeGreaterThan(100);
  });
  it('gives the rarest the largest share of the prize card, and nobody a tiny one', () => {
    // the picture rows of 390x745, 390x664, 325x621, 320x568 and 375x553
    for (const [w, h] of [[390, 427], [390, 349], [325, 307], [320, 255], [375, 240]] as const) {
      const share = (id: BuddyId): number => {
        const r = reachOf(buddyModule(id)!, false);
        return (fitCard(id, w, h, 58) / 100) ** 2 * r.tall * r.wide;
      };
      const rarest = share('atlas');
      for (const id of there) {
        if (id !== 'atlas') expect(share(id), `${id} at ${w}x${h}`).toBeLessThan(rarest);
        expect(share(id), `${id} at ${w}x${h}`).toBeGreaterThan(rarest * 0.55);
      }
    }
  });
  it('is there for somebody without a module too', () => {
    const missing = BUDDIES.find((b) => !buddyModule(b.id));
    if (missing) expect(fitFigure(missing.id, 320, 200, 220)).toBeGreaterThan(80);
  });
});

describe('a part whose size changes while he lives', () => {
  it('is drawn as big as live() has just made it, not as it was at the start', () => {
    const tail: [number, number, number, number, number] = [0, 0, 0, 0, 0];
    const poses = { idle: { tail }, blink: { tail }, windup: { tail }, hit: { tail }, cheer: { tail } };
    const m: BuddyModule = {
      id: 'x', pack: '', size: 1, parts: [{ name: 'tail', box: [-40, -20, 40, 20], joint: [0, 0], parent: null }], poses, tip: [0, 0],
      live: (t) => void (tail[3] = tail[4] = t),
      hatch: { seconds: 1, assets: [], build: () => ({ frame: () => undefined, finish: () => undefined, dispose: () => undefined }) },
    };
    const idle = Float64Array.from([1, 0, 0, 0, 0]);
    expect([0, 0.5, 1].map((t) => leftNow(m, idle, 0, t, {}, 0, 1) + 0)).toEqual([0, -20, -40]);
  });
});
