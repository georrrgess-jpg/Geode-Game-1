import { describe, expect, it } from 'vitest';
import { RANKS, TITANS } from '../src/titan/data';
import {
  answerTime, blinkAt, CORE_GAP, CORE_SPOTS, coreOrder, deckFor, DECKS, dialAt, drumLine, layString, orbitAt, rallyWindups, tapsOf,
} from '../src/titan/decks';
import { createDuel, type Duel, type DuelView, ENTRANCE, TIRED_AT } from '../src/titan/duel';
import type { TitanRank } from '../src/titan/types';
import {
  dodges, FLAMES, judge, judgeNeedle, type Move, PARRY_WINDUP, PERFECT, STALL, WINDUP_MIN, windupAt, windupOf,
} from '../src/titan/verbs';
import { dice, exact, human, playDuel } from './duelBots';

const TIERS = TITANS.map((t) => t.tier);
const EACH = TIERS.flatMap((tier) => RANKS.map((stage) => [tier, stage] as const));
const LINES = DECKS.flatMap((d) => d.stages.flatMap((phases, s) => phases.flatMap((p, phase) =>
  p.strings.map((text) => ({ tier: d.tier, stage: (s + 1) as TitanRank, phase, text, gap: d.gap[s]!, beat: p.beat })))));
const median = (a: number[]): number => [...a].sort((x, y) => x - y)[a.length >> 1]!;
const blows = (moves: readonly Move[]): number => moves.reduce((n, m) => n + (m.order ? tapsOf(m.order, m.lie).length : 1), 0);

/** Runs until `when` holds; false if it never did. */
function until(duel: Duel, when: (v: DuelView) => boolean, dt = 1 / 240): boolean {
  const v = duel.view();
  for (let i = 0; i < 40_000 && !v.done; i++) {
    if (when(v)) return true;
    duel.update(dt);
  }
  return when(v);
}
/** A duel at the first blow that fits. Every attempt plays other strings. */
function facing(tier: number, stage: TitanRank, fits: (m: Move) => boolean): Duel {
  for (let attempt = 0; attempt < 60; attempt++) {
    const duel = createDuel({ tier, stage, attempt });
    if (until(duel, (v) => v.act !== 'enter' && v.move !== null) && fits(duel.view().move!.move)) return duel;
  }
  throw new Error('no such blow comes first');
}
const landing = (d: Duel): number => d.view().time + d.view().move!.left;

describe('the decks', () => {
  it('have five strings for each phase and stage of all eight, none twice', () => {
    expect(DECKS.map((d) => d.tier)).toEqual(TIERS);
    for (const d of DECKS) {
      for (const p of d.stages.flat()) {
        expect(p.strings).toHaveLength(5);
        expect(new Set(p.strings).size).toBe(5);
      }
      expect(d.trick).toMatch(/^[A-Z][^–—]*\.$/);
    }
  });

  it('ask one question at a time, never with too little warning', () => {
    for (const { tier, stage, text, gap, beat } of LINES) {
      for (const slower of [false, true]) {
        let free = 0;
        for (const m of layString(text, stage, gap, beat, slower).moves) {
          expect(m.windup, `${tier}: ${text}`).toBeGreaterThanOrEqual(WINDUP_MIN);
          expect(m.at - m.windup, `${tier}: ${text}`).toBeGreaterThanOrEqual(free - 1e-6);
          // the late edge of the answer before is over as well
          free = m.at + (m.beam ?? 0) + 0.15;
        }
      }
    }
  });

  it('grow: 3 or 4 blows, then 5 or 6 with a feint, then a verb the Titan borrowed', () => {
    for (const { tier, stage, phase, text, gap, beat } of LINES) {
      const { moves } = layString(text, stage, gap, beat);
      const n = blows(moves);
      if (stage === 1) {
        expect(n, `${tier}: ${text}`).toBeGreaterThanOrEqual(3);
        expect(n, `${tier}: ${text}`).toBeLessThanOrEqual(4);
      } else if (stage === 2) {
        expect(n, `${tier}: ${text}`).toBeGreaterThanOrEqual(5);
        expect(n, `${tier}: ${text}`).toBeLessThanOrEqual(6);
        expect(moves.some((m) => m.sign === 'feint'), `${tier}: ${text}`).toBe(true);
      } else if (phase < 2) expect(new Set(moves.map((m) => m.verb)).size, `${tier}: ${text}`).toBeGreaterThan(1);
    }
  });

  it('give the Glacier King icicles between his breaths from stage 2 on, and pairs only at stage 3', () => {
    const ice = (stage: number): number[] => LINES.filter((l) => l.tier === 5 && l.stage === stage)
      .flatMap((l) => layString(l.text, l.stage, l.gap, l.beat).moves).filter((m) => m.prop === 'icicle').map((m) => m.rally?.[1] ?? 1);
    expect(ice(1)).toEqual([]);
    expect(new Set(ice(2))).toEqual(new Set([1]));
    expect(ice(2).length).toBeGreaterThanOrEqual(12);
    expect(new Set(ice(3))).toEqual(new Set([1, 2]));
  });

  it('land every blow on the beat where the Titan keeps one', () => {
    for (const { tier, stage, text, gap, beat } of LINES) {
      if (!beat) continue;
      for (const m of layString(text, stage, gap, beat).moves) {
        const beats = m.at / beat;
        expect(Math.abs(beats - Math.round(beats)), `${tier}: ${text}`).toBeLessThan(1e-6);
      }
    }
  });

  it('read differently, Titan by Titan', () => {
    for (const s of RANKS) {
      const kinds = DECKS.map((d) => {
        const count: Record<string, number> = {};
        for (const p of d.stages[s - 1]!) {
          for (const t of p.strings) {
            for (const m of layString(t, s, d.gap[s - 1]!, p.beat).moves) {
              const k = m.order ? 'order' : m.sign ?? (m.rally ? 'rally' : m.prop ?? m.verb);
              count[k] = (count[k] ?? 0) + 1;
            }
          }
        }
        return count;
      });
      const all = [...new Set(kinds.flatMap((k) => Object.keys(k)))];
      for (let a = 0; a < 8; a++) {
        for (let b = 0; b < a; b++) {
          const sum = (k: Record<string, number>): number => Object.values(k).reduce((x, y) => x + y, 0);
          const apart = all.reduce((n, k) => n + Math.abs((kinds[a]![k] ?? 0) / sum(kinds[a]!) - (kinds[b]![k] ?? 0) / sum(kinds[b]!)), 0);
          expect(apart, `Titans ${b + 1} and ${a + 1} at stage ${s}`).toBeGreaterThan(0.4);
        }
      }
    }
  });

  it('can be printed for a drummer', () => {
    expect(drumLine(layString('L R~ H', 1, 0.42))).toMatch(/^\.+L\.+~\.+R\.+H={12}$/);
  });
});

describe('the tricks', () => {
  it('Sphinx: shows each eye once and leaves the lie out of the answer', () => {
    expect(tapsOf([0, 2, 1, 1], 1)).toEqual([0, 1, 1]);
    expect(blinkAt([2, 0], 0.1)).toBe(0);
    expect(blinkAt([2, 0], 0.5)).toBe(1);
    expect(blinkAt([2, 0], 0.4)).toBe(-1); // dark between two, or the same eye twice could not be told
    expect(blinkAt([2, 0], 1)).toBe(-1);
    expect(answerTime(4, 3)).toBeGreaterThan(2);
  });
  it('Vault: the notch is up every half second', () => {
    expect(dialAt(0.5)).toBeCloseTo(0);
    expect(dialAt(0.75)).toBeCloseTo(180);
  });
  it('Star: each throw is 8 percent quicker, none too quick', () => {
    const [a, b, c] = rallyWindups(3, 0.9);
    expect(b! / a!).toBeCloseTo(0.92);
    expect(c! / b!).toBeCloseTo(0.92);
    expect(Math.min(...rallyWindups(6, 0.66))).toBe(WINDUP_MIN);
    const l = { x: 0, y: 0, front: false };
    const r = { ...l };
    orbitAt(0, 0.35, l);
    orbitAt(1, 0.35, r);
    expect([l.front, r.front]).toEqual([true, false]);
  });
  it('keeps cores a finger apart', () => {
    for (let seed = 0; seed < 50; seed++) {
      const order = coreOrder(CORE_SPOTS, 8, dice(seed));
      order.forEach((a, i) => {
        for (const b of order.slice(Math.max(0, i - 3), i)) {
          expect(Math.hypot(CORE_SPOTS[a]![0] - CORE_SPOTS[b]![0], CORE_SPOTS[a]![1] - CORE_SPOTS[b]![1])).toBeGreaterThanOrEqual(CORE_GAP);
        }
      });
    }
  });
});

describe('the first Titan teaches', () => {
  it('starts with single slaps on the whole ring and brings one new thing a part', () => {
    const seen = new Set<string>();
    deckFor(1).stages[0]!.forEach((plan, phase) => {
      const fresh = new Set<string>();
      for (const text of plan.strings) {
        for (const m of layString(text, 1, deckFor(1).gap[0], plan.beat).moves) {
          expect(m.verb).toBe('parry');
          expect(m.sign).toBeUndefined();
          const kind = m.prop ? 'stone' : m.limb === 'both' ? 'both hands' : 'slap';
          if (!seen.has(kind)) fresh.add(kind);
        }
      }
      expect([...fresh], `part ${phase + 1}`).toHaveLength(1);
      fresh.forEach((k) => seen.add(k));
    });
  });
});

describe('the verbs', () => {
  it('judge a tap by its distance from the blow', () => {
    expect([0, 0.07, -0.07].map((o) => judge(o))).toEqual(['perfect', 'perfect', 'perfect']);
    expect([0.14, -0.14].map((o) => judge(o))).toEqual(['good', 'good']);
    expect([0.16, -0.16].map((o) => judge(o))).toEqual(['late', 'early']);
    expect(PERFECT).toBeGreaterThanOrEqual(0.06);
    expect(RANKS.map((s) => windupOf('parry', s))).toEqual([...PARRY_WINDUP]);
    expect(windupOf('parry', 1, true)).toBeCloseTo(1.08);
  });
  it('know the way out', () => {
    const m = { verb: 'dodge', limb: 'L', at: 1, windup: 1, pose: 'windL', side: 'left' } as Move;
    expect([dodges(m, 'right'), dodges(m, 'left'), dodges(m, 'up')]).toEqual([true, false, false]);
    expect([dodges({ ...m, blocked: true }, 'right'), dodges({ ...m, blocked: true }, 'up')]).toEqual([false, true]);
  });
  it('stop a delayed fist for 0.3 s', () => {
    const m = { verb: 'parry', limb: 'L', at: 2, windup: 0.9 + STALL, pose: 'windL', sign: 'delay' } as Move;
    expect(windupAt(m, 0.5)).toBeCloseTo(windupAt(m, 0.26));
    expect(windupAt(m, 0.6)).toBeLessThan(windupAt(m, 0.5));
    expect(windupAt(m, 0.1)).toBeGreaterThan(windupAt(m, 0.26));
    for (let left = 1.2; left > 0; left -= 0.01) expect(windupAt(m, left - 0.01)).toBeGreaterThanOrEqual(windupAt(m, left) - 1e-9);
  });
  it('take the finisher in a green of 34 degrees, 12 of them Perfect', () => {
    expect([100, 106, 107, 117, 118, 82].map((d) => judgeNeedle(d, 100))).toEqual(['perfect', 'perfect', 'good', 'good', 'late', 'early']);
  });
});

describe('one blow', () => {
  it('parried: armour goes, a hit later is taken by nobody', () => {
    const d = facing(1, 1, (m) => m.verb === 'parry');
    const at = landing(d);
    until(d, (v) => v.time >= at);
    expect(d.press(at)).toBe('perfect');
    expect(d.view().armour[0]).toBe(90);
    expect(d.press(at)).toBeNull();
    expect(d.view().row).toBe(1);
  });

  it('too early is forgiven once, if there is time', () => {
    const d = facing(1, 1, (m) => m.verb === 'parry');
    const at = landing(d);
    until(d, (v) => v.time >= at - 0.4);
    expect(d.press(at - 0.4)).toBe('soon');
    d.release(at - 0.38);
    until(d, (v) => v.time >= at + 0.1);
    expect(d.press(at + 0.1)).toBe('good');

    const e = facing(1, 1, (m) => m.verb === 'parry');
    const due = landing(e);
    for (const t of [0.5, 0.3]) {
      until(e, (v) => v.time >= due - t);
      expect(e.press(due - t)).toBe('soon');
    }
    until(e, (v) => v.time >= due);
    expect(e.press(due)).toBeNull();
    until(e, (v) => v.act !== 'string');
    expect(e.view()).toMatchObject({ act: 'laugh', flames: 4, row: 0 });
  });

  it('a tap counts from when it was seen, at most 80 ms back', () => {
    const d = facing(1, 1, (m) => m.verb === 'parry');
    const at = landing(d);
    until(d, (v) => v.time >= at + 0.13);
    expect(d.press(at)).toBe('perfect'); // 130 ms after, taken back to 50
    const e = facing(1, 1, (m) => m.verb === 'parry');
    const due = landing(e);
    until(e, (v) => v.time >= due + 0.17);
    expect(e.press(due)).toBe('good'); // never back to 0
  });

  it('dodged by a swipe, whose touch and lift are no tap', () => {
    const d = facing(2, 1, (m) => m.side === 'left');
    until(d, (v) => v.move!.left < 0.6);
    const { time } = d.view();
    expect(d.press(time)).toBeNull();
    expect(d.swipe('right', time)).toBe('good');
    expect(d.release(time)).toBeNull();
    const e = facing(2, 1, (m) => m.side === 'left');
    until(e, (v) => v.move!.left < 0.6);
    expect(e.swipe('left', e.view().time)).toBe('hurt');
    const f = facing(2, 1, (m) => m.side === 'left');
    until(f, (v) => v.move!.left < 0.6);
    f.press(f.view().time);
    expect(f.release(f.view().time)).toBe('hurt');
    expect(f.view().log.at(-1)!.by).toBe('wrong verb');
  });

  it('held until the beam ends; letting go early is a hit', () => {
    for (const [off, word] of [[0, 'perfect'], [0.15, 'good'], [-0.15, 'good'], [-0.5, 'hurt']] as const) {
      const d = facing(5, 1, (m) => m.verb === 'hold');
      const at = landing(d);
      const end = at + d.view().move!.move.beam!;
      until(d, (v) => v.time >= at - 0.2);
      d.press(at - 0.2);
      until(d, (v) => v.time >= end + off);
      expect(d.release(end + off)).toBe(word);
    }
  });

  it('a feint: tapping it hurts, leaving it alone keeps the row', () => {
    const d = facing(7, 1, (m) => m.sign === 'feint');
    until(d, (v) => v.move!.left <= 0);
    expect(d.press(d.view().time)).toBe('hurt');
    expect(d.view().log.at(-1)!.by).toBe('fooled');
    const e = facing(7, 1, (m) => m.sign === 'feint');
    until(e, (v) => v.log.length > 0);
    expect(e.view()).toMatchObject({ flames: 5 });
    expect(e.view().log[0]!.word).toBe('read');
  });

  it('an order is tapped back, and one wrong seal is a hit', () => {
    const d = facing(3, 1, (m) => !!m.order);
    const { order } = d.view().move!.move;
    expect(d.press(d.view().time, order![0])).toBe('soon'); // still showing
    until(d, (v) => v.move!.answer);
    expect(order!.map((eye) => d.press(d.view().time, eye))).toEqual([...order!.slice(1).map(() => 'step'), 'perfect']);
    const e = facing(3, 1, (m) => !!m.order);
    until(e, (v) => v.move!.answer);
    expect(e.press(e.view().time, (e.view().move!.move.order![0]! + 1) % 3)).toBe('hurt');
  });
});

describe('a duel', () => {
  it('plays the same strings for the same attempt, and never one twice running', () => {
    const heard = (attempt: number): string => {
      const out: string[] = [];
      let was = 0;
      playDuel(createDuel({ tier: 4, stage: 2, attempt }), exact, 1 / 60, 400, (v) => {
        if (v.move && v.move.id !== was) { was = v.move.id; out.push(`${v.phase}${v.move.move.verb}${v.move.move.limb}`); }
      });
      return out.join(' ');
    };
    expect(heard(3)).toBe(heard(3));
    expect(heard(3)).not.toBe(heard(4));
  });

  it('gives an opening after every string, hit or not, and lights no core near a blow', () => {
    for (const bot of [exact, null]) {
      const d = createDuel({ tier: 1, stage: 1, attempt: 2 });
      const acts: string[] = [];
      let landed = -9;
      let ended = -9;
      playDuel(d, bot, 1 / 120, 400, (v) => {
        if (acts.at(-1) !== v.act) acts.push(v.act);
        if (v.act === 'string' && v.move) landed = v.time;
        if (v.cores.length) { expect(v.time - landed).toBeGreaterThan(0.35); ended = v.time; }
        if (v.move && v.move.left > 0) expect(v.time + v.move.left - ended).toBeGreaterThan(0.35);
      });
      const text = acts.join(' ');
      expect(text).not.toMatch(/string (string|recover|rest|finish)/);
      expect(text).toMatch(bot ? /stagger opening/ : /laugh opening/);
    }
  });

  it('has two rounds to a phase at least; the last bit of a plate falls to the hammer', () => {
    for (const [tier, stage] of EACH) {
      let rounds = 0;
      const v = playDuel(createDuel({ tier, stage, attempt: 5 }), exact, 1 / 120, 400, (x) => {
        if (x.act === 'opening') rounds = x.round;
        else if (x.act === 'rest' || x.act === 'finish') expect(rounds).toBeGreaterThanOrEqual(1);
      });
      expect(v.log.filter((e) => e.word === 'armour')).toHaveLength(3);
      v.log.forEach((e, i) => { if (e.word === 'armour') expect(['strike', 'last']).toContain(v.log[i - 1]!.word); });
    }
  });

  it('is won by whoever answers exactly, all 24, with a clean break', () => {
    for (const [tier, stage] of EACH) {
      const { done } = playDuel(createDuel({ tier, stage, attempt: 1 }), exact);
      expect(done, `Titan ${tier} stage ${stage}`).toMatchObject({ won: true, hurt: 0, clean: true, flames: FLAMES[stage - 1], counts: true });
    }
  });

  it('takes a player 120 ms late about a minute at stage 1, for fewer than two flames', () => {
    for (const tier of TIERS) {
      const runs = Array.from({ length: 25 }, (_, i) => playDuel(createDuel({ tier, stage: 1, attempt: i }), human(i + 1)).done!);
      expect(runs.every((r) => r.won), `Titan ${tier}`).toBe(true);
      const time = median(runs.map((r) => r.time));
      expect(time, `Titan ${tier}`).toBeGreaterThanOrEqual(55);
      expect(time, `Titan ${tier}`).toBeLessThanOrEqual(70);
      expect(runs.reduce((n, r) => n + r.hurt, 0) / runs.length, `Titan ${tier}`).toBeLessThan(2);
    }
  });

  it('is never won from Titan 2 on by a player who only taps', () => {
    for (const [tier, stage] of EACH) {
      if (tier === 1) continue;
      for (let i = 0; i < 12; i++) {
        const v = playDuel(createDuel({ tier, stage, attempt: i }), { ...human(i + 1, 0, 0.03), onlyTaps: true });
        expect(v.done, `Titan ${tier} stage ${stage}`).toMatchObject({ won: false });
      }
    }
  });

  it('is lost by doing nothing, in 25 to 45 seconds at stage 1', () => {
    for (const [tier, stage] of EACH) {
      const { done } = playDuel(createDuel({ tier, stage, attempt: 7 }), null);
      expect(done).toMatchObject({ won: false, reached: 0, flames: 0, hurt: FLAMES[stage - 1], strikes: 0 });
      expect(done!.time).toBeGreaterThan(stage === 1 ? 25 : 20);
      expect(done!.time).toBeLessThan(45);
    }
  });

  it('ends for whoever parries and never strikes: he tires', () => {
    const d = createDuel({ tier: 1, stage: 1, attempt: 1 });
    const v = d.view();
    let was = 0;
    for (let i = 0; i < 60 * 400 && !v.done; i++) {
      d.update(1 / 60);
      if (v.move && v.move.id !== was && v.move.left <= 0.01) { was = v.move.id; d.press(v.time); d.release(v.time); }
    }
    expect(v.done).toMatchObject({ won: true, clean: false, strikes: 0 });
    expect(v.done!.time).toBeGreaterThan(TIRED_AT);
  });

  it('five right in a row light the hammer and a flame, until a hit', () => {
    const d = createDuel({ tier: 1, stage: 1, attempt: 0 });
    const v = d.view();
    let missed = false;
    let lit = false;
    let was = 0;
    while (!v.done && v.time < 60 && !lit) {
      d.update(1 / 120);
      if (!v.move || v.move.id === was || v.move.left > 0) continue;
      was = v.move.id;
      if (!missed) { missed = true; continue; }
      d.press(v.time);
      d.release(v.time);
      lit = v.lit;
    }
    expect(v).toMatchObject({ row: 5, lit: true, flames: 5 });
    expect(v.log.some((e) => e.word === 'flame')).toBe(true);
    until(d, (x) => x.log.at(-1)!.word === 'hurt');
    expect(v).toMatchObject({ row: 0, lit: false, flames: 4 });
  });

  it('goes on from the phase it was lost in, but then it does not count', () => {
    const d = createDuel({ tier: 1, stage: 1, attempt: 1, from: 2 });
    expect(d.view()).toMatchObject({ phase: 2, armour: [0, 0, 100] });
    expect(playDuel(d, exact).done).toMatchObject({ won: true, counts: false });
  });

  it('blows a fifth slower when asked', () => {
    const windup = (slower: boolean): number => {
      const d = createDuel({ tier: 1, stage: 3, attempt: 1, slower });
      until(d, (v) => v.move?.move.verb === 'parry');
      return d.view().move!.move.windup;
    };
    expect(windup(true) / windup(false)).toBeCloseTo(1.2);
    for (const tier of TIERS) expect(playDuel(createDuel({ tier, stage: 3, attempt: 1, slower: true }), exact).done!.won).toBe(true);
  });

  it('stands still for no time and survives a long hitch', () => {
    const d = createDuel({ tier: 1, stage: 1, attempt: 1 });
    d.update(0);
    d.update(NaN);
    d.update(-1);
    expect(d.view().time).toBe(0);
    d.update(30);
    expect(d.view().time).toBeLessThan(ENTRANCE);
  });

  it('knows a deck for every tier', () => {
    for (const tier of TIERS) expect(deckFor(tier).tier).toBe(tier);
  });
});
