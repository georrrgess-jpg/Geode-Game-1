import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CUES, renderCue, setStem, STEM_NAMES, topOf, type CueDef, type CueName } from '../src/audio/cues';
import { Arranger, growHall } from '../src/audio/music';
import { createSound, GOLD_HOLD, SPLIT_HOLD, tuned } from '../src/audio/sound';
import { BEATS, beatOf } from '../src/render/fxReveal';
import { standIn } from '../src/audio/standins';
import { lowpass, loudness, RENDER_RATE } from '../src/audio/synth';
import { DEEP, PACKS } from '../src/assets/sfx/packs';
import { CRYSTALS } from '../src/data/catalog';
import type { GameEvent, UiSound } from '../src/shared/types';
import { setWornSkin } from '../src/vault/skinArt';
import { BUDDIES } from '../src/buddy/roster';
import { holdTone, LONGEST_HOLD, speaks } from '../src/audio/speaks';
import { createDuel } from '../src/titan/duel';
import { CALLERS, HURTS, TOOL_OF } from '../src/audio/voices';
import { PLACES } from '../src/assets/sfx/places';

const defs = CUES as Record<CueName, CueDef>;
const names = Object.keys(CUES) as CueName[];

// ---------- A desk of cardboard: it plays nothing and remembers everything ----------

interface Started { at: number; end: number; buffer: FakeBuffer; to: FakeNode[] }

class FakeParam {
  value = 1;
  events: Array<[string, number, number]> = [];
  setValueAtTime(v: number, t: number): void { this.value = v; this.events.push(['set', v, t]); }
  linearRampToValueAtTime(v: number, t: number): void { this.events.push(['ramp', v, t]); }
  setTargetAtTime(v: number, t: number): void { this.events.push(['to', v, t]); }
  cancelScheduledValues(t: number): void { this.events.push(['cancel', 0, t]); }
}
class FakeNode {
  gain = new FakeParam();
  pan = new FakeParam();
  frequency = new FakeParam();
  Q = new FakeParam();
  threshold = new FakeParam(); knee = new FakeParam(); ratio = new FakeParam(); attack = new FakeParam(); release = new FakeParam();
  delayTime = new FakeParam();
  playbackRate = new FakeParam();
  type = '';
  buffer: FakeBuffer | null = null;
  loop = false;
  next: FakeNode[] = [];
  onended: (() => void) | null = null;
  constructor(readonly ctx: FakeContext) {}
  connect(n: FakeNode): FakeNode { this.next.push(n); return n; }
  disconnect(): void {}
  started: Started | null = null;
  start(at = 0): void {
    if (!this.buffer || this.buffer.length < 2) return;
    this.started = { at, end: Infinity, buffer: this.buffer, to: this.next };
    this.ctx.log.push(this.started);
  }
  stop(at = 0): void { if (this.started) this.started.end = Math.min(this.started.end, at); }
}
class FakeBuffer {
  data: Float32Array;
  constructor(public channels: number, public length: number, public sampleRate: number) { this.data = new Float32Array(length); }
  get duration(): number { return this.length / this.sampleRate; }
  getChannelData(): Float32Array { return this.data; }
}
class FakeContext {
  static last: FakeContext | null = null;
  state = 'running';
  sampleRate = 48000;
  currentTime = 10;
  log: Started[] = [];
  destination = new FakeNode(this);
  constructor() { FakeContext.last = this; }
  nodes: FakeNode[] = [];
  private node = (): FakeNode => { const n = new FakeNode(this); this.nodes.push(n); return n; };
  createGain = this.node; createBufferSource = this.node; createBiquadFilter = this.node; createConvolver = this.node;
  createWaveShaper = this.node; createDynamicsCompressor = this.node; createStereoPanner = this.node; createDelay = this.node;
  createBuffer(c: number, n: number, r: number): FakeBuffer { return new FakeBuffer(c, n, r); }
  resume(): Promise<void> { return Promise.resolve(); }
  suspend(): Promise<void> { return Promise.resolve(); }
  decodeAudioData(): Promise<never> { return Promise.reject(new Error('blocked')); }
}

/** A sound system on that desk, with every file blocked: what plays is mixed on the spot. */
async function desk(): Promise<{ sound: ReturnType<typeof createSound>; ctx: FakeContext; go: (s: number) => void }> {
  const listeners = new Map<string, () => void>();
  const target = { addEventListener: (type: string, f: () => void) => listeners.set(type, f) } as unknown as Window;
  vi.stubGlobal('window', { AudioContext: FakeContext, setTimeout: () => 0 });
  vi.stubGlobal('location', { protocol: 'file:' });
  const sound = createSound();
  sound.setHaptics(false);
  sound.setOptions(false, false);
  sound.install(target);
  listeners.get('pointerdown')!();
  await vi.advanceTimersByTimeAsync(2000);
  const ctx = FakeContext.last!;
  ctx.log.length = 0;
  return { sound, ctx, go: (s) => void (ctx.currentTime += s) };
}

const swing: GameEvent = { type: 'swing', grade: 'PERFECT', duration: 0.12, isAuto: false, needle: 0 };
const impact = (streak: number): GameEvent => ({ type: 'impact', grade: 'PERFECT', hit: 1, hitsNeeded: 1, streak, isAuto: false, isMega: false });
const split = (rarity: string, more: object = {}): GameEvent => ({
  type: 'split', result: { rarity, grade: 'PERFECT', isAuto: false, isMega: false, radiant: false, fever: false, jumpedFrom: null, trait: null, ...more },
} as unknown as GameEvent);

/** A voice that gives way fades for 12 ms: that is not a voice more. */
function mostAtOnce(log: Started[]): number {
  return Math.max(0, ...log.map((a) => log.filter((b) => b.at <= a.at + 0.013 && b.end > a.at + 0.013).length));
}

describe('the mix', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] }); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('gives one blow at most five voices, and always the blow itself', async () => {
    const { sound, ctx, go } = await desk();
    for (const rarity of ['COMMON', 'RARE', 'EPIC', 'MYTHIC']) {
      ctx.log.length = 0;
      go(4);
      sound.handle(swing);
      go(0.12);
      const hit = ctx.currentTime;
      sound.handle(impact(4));
      sound.handle(split(rarity, { trait: 'studded' }));
      sound.handle({ type: 'buddy-chip', chips: 1, max: 5 } as unknown as GameEvent);
      for (let i = 0; i < 12; i++) {
        go(0.08);
        sound.pickup('coin');
      }
      expect(ctx.log.some((v) => Math.abs(v.at - hit) < 0.001)).toBe(true);
      expect(ctx.log.length).toBeGreaterThan(4);
      expect(mostAtOnce(ctx.log)).toBeLessThanOrEqual(5);
    }
  });

  it('lets only the first of two floors through', async () => {
    const { sound, ctx, go } = await desk();
    go(4);
    sound.handle(impact(0));
    sound.handle(split('COMMON'));
    const thinned = ctx.log.filter((v) => v.to.some((n) => n.type === 'highpass'));
    expect(DEEP.has('perfect')).toBe(true);
    expect(thinned.length).toBe(DEEP.has('splitStone') ? 1 : 0);
    expect(thinned.every((v) => v.at > ctx.currentTime)).toBe(true);
  });

  it('steps back from what repeats', async () => {
    const { sound, ctx, go } = await desk();
    const levels: number[] = [];
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    for (let i = 0; i < 8; i++) {
      go(0.5);
      sound.ui('tap');
      levels.push(ctx.log.at(-1)!.to[0]!.gain.value);
    }
    vi.restoreAllMocks();
    const down = levels.map((v) => Math.round(20 * Math.log10(v / levels[0]!) * 10) / 10);
    expect(down.slice(0, 4)).toEqual([0, 0, -1.5, -3]);
    expect(Math.min(...down)).toBeCloseTo(-6, 1);
  });

  it('closes everything for 1.2 s before a Primordial', async () => {
    const { sound, ctx } = await desk();
    sound.ui('tap');
    const chain: FakeNode[] = [];
    for (let n: FakeNode | undefined = ctx.log[0]!.to[0]; n; n = n.next[0]) chain.push(n);
    sound.ui('vaultHush');
    const shut = chain.flatMap((n) => n.gain.events).filter(([kind, v]) => kind === 'to' && v === 0);
    const open = chain.flatMap((n) => n.gain.events).filter(([kind, v, t]) => kind === 'to' && v === 1 && t > ctx.currentTime + 1);
    expect(shut).toHaveLength(1);
    expect(open[0]![2]).toBeCloseTo(ctx.currentTime + 1.2, 3);
  });

  /** What a started voice is: every cue here is mixed on the spot, so its buffer tells. */
  const isCue = (v: Started, name: CueName, takes = defs[name].steps ?? defs[name].variants ?? 1): boolean =>
    Array.from({ length: takes }, (_, i) => made.get(`${name}:${i}`)!).some((d) => d.length === v.buffer.length && d.every((x, i) => i % 97 || x === v.buffer.data[i]));
  const made = new Map<string, Float32Array>();
  const learn = (...cues: CueName[]): void => {
    for (const name of cues) for (let i = 0; i < (defs[name].steps ?? defs[name].variants ?? 1); i++) made.set(`${name}:${i}`, renderCue(name, i));
  };
  const jackpot = (streak: number): GameEvent => ({ ...impact(streak), grade: 'JACKPOT' } as GameEvent);
  const progress = { type: 'goal-progress', slot: 0 } as unknown as GameEvent;
  const firstOf = (rarity: string): GameEvent => ({ type: 'new-crystal', crystalId: CRYSTALS.find((c) => c.rarity === rarity)!.id } as GameEvent);
  const LEVEL = { type: 'level-up', level: 5 } as GameEvent;

  it('rings for the choice only when its buttons come, and once for the coins', async () => {
    const { sound, ctx, go } = await desk();
    learn('recutOffer', 'sell', 'recutBank', 'recutWin', 'claim');
    const heard = (e: () => void): CueName[] => {
      go(5);
      ctx.log.length = 0;
      e();
      return (['recutOffer', 'sell', 'recutBank', 'recutWin', 'claim'] as CueName[]).filter((n) => ctx.log.some((v) => isCue(v, n)));
    };
    const paid = (source: string): void => sound.handle({ type: 'payout', coins: 90, gems: 0, source } as GameEvent);
    const cut = (n: number, final: boolean): void => sound.handle({ type: 'recut-result', success: true, coins: 90, cut: n, final } as GameEvent);
    expect(heard(() => sound.handle({ type: 'recut-offer', value: 90, crystalId: CRYSTALS[0]!.id } as GameEvent))).toEqual([]);
    expect(heard(() => sound.ui('recutOffer'))).toEqual(['recutOffer']);
    expect(heard(() => paid('sell'))).toEqual(['sell']);
    cut(1, false);
    expect(heard(() => paid('recut')), 'a win taken home').toEqual(['recutBank']);
    expect(heard(() => { cut(3, true); paid('recut'); }), 'the last cut').toEqual(['recutWin']);
  });

  it('always lets a step of the streak be heard', async () => {
    const { sound, ctx, go } = await desk();
    learn('ladder0', 'ladder1', 'ladder2', 'ladder3');
    let streak = 0;
    for (const [rarity, golden] of [['COMMON', false], ['RARE', false], ['EPIC', true], ['MYTHIC', false]] as const) {
      go(5);
      sound.handle({ type: 'spawn', geode: { tier: 3, rarity, isGolden: golden, isMega: false, trait: 'studded' } } as unknown as GameEvent);
      go(2);
      ctx.log.length = 0;
      sound.handle(swing);
      go(0.12);
      const hit = ctx.currentTime;
      sound.handle(progress);
      sound.handle(jackpot(streak + 1));
      sound.handle(firstOf(rarity));
      sound.handle(LEVEL);
      sound.handle(split(rarity, { trait: 'studded', grade: 'JACKPOT' }));
      const step = ctx.log.find((v) => isCue(v, `ladder${streak}` as CueName));
      expect(step!.end - step!.at, rarity).toBeGreaterThan(0.2);
      expect(step!.at).toBeCloseTo(hit + 0.07, 3);
      expect(mostAtOnce(ctx.log)).toBeLessThanOrEqual(5);
      streak++;
    }
  });

  it('keeps the silence of a Radiant, and tells what else was earned after its chime', async () => {
    const { sound, ctx, go } = await desk();
    learn('radiantChime', 'radiantHush', 'levelUp', 'crystalRare', 'starUp');
    go(4);
    const hit = ctx.currentTime;
    sound.handle(progress);
    sound.handle(jackpot(2));
    sound.handle(firstOf('RARE'));
    sound.handle({ type: 'star-up', tier: 1, stars: 1 } as GameEvent);
    sound.handle(LEVEL);
    sound.handle(split('RARE', { radiant: true, grade: 'JACKPOT' }));
    sound.ui('radiantHush');
    sound.ui('placeSeal');
    go(0.83);
    const rang = ctx.currentTime;
    sound.ui('radiantChime');
    const heard = ctx.log.filter((v) => v.end > v.at);
    // the blow is over before the chime, and nothing begins between the two
    for (const v of heard) if (v.at < rang - 0.001) expect(v.end, 'before the chime').toBeLessThan(isCue(v, 'radiantHush') ? rang : hit + 0.7);
    expect(heard.filter((v) => v.at > hit + 0.1 && v.at < rang + 2.49 && !isCue(v, 'radiantChime') && !isCue(v, 'radiantHush'))).toHaveLength(0);
    // and nothing that was earned is forgotten, or told all at once
    const news = (['crystalRare', 'starUp', 'levelUp'] as CueName[]).map((c) => heard.find((v) => isCue(v, c))!.at);
    expect(news[0]).toBeGreaterThanOrEqual(rang + 2.49);
    expect(news[1]).toBeGreaterThan(news[0]!);
    expect(news[2]).toBeGreaterThanOrEqual(news[1]!);
  });

  it('lets a Mythic or golden find bloom before it says that it is the first', async () => {
    const { sound, ctx, go } = await desk();
    learn('splitMythic', 'splitGold', 'crystalMythic', 'crystalEpic');
    for (const [rarity, golden, find, first] of [['MYTHIC', false, 'splitMythic', 'crystalMythic'], ['EPIC', true, 'splitGold', 'crystalEpic']] as const) {
      go(9);
      sound.handle({ type: 'spawn', geode: { tier: 1, rarity, isGolden: golden, isMega: false } } as unknown as GameEvent);
      go(5);
      ctx.log.length = 0;
      sound.handle(jackpot(1));
      sound.handle(firstOf(rarity));
      sound.handle(split(rarity));
      const heard = ctx.log.filter((v) => v.end > v.at);
      const bloom = heard.find((v) => isCue(v, find))!;
      const told = heard.filter((v) => isCue(v, first));
      expect(told).toHaveLength(1);
      expect(told[0]!.at - bloom.at).toBeGreaterThan(1.9);
    }
  });

  it('never plays a tuned take twice running, however long the chord', () => {
    const chords = [[0, 4, 7], [5, 9, 0], [9, 0, 4], [7, 0, 2], [2, 5, 9], [4, 7, 11], null] as Array<[number, number, number] | null>;
    for (const cue of ['splitCommon', 'splitRare', 'splitEpic', 'gem'] as CueName[]) {
      const tones = defs[cue].tones!;
      expect(tones).toHaveLength(defs[cue].variants!);
      for (const chord of chords) for (const open of [true, false]) for (const semis of cue === 'gem' ? [-5, 0, 2] : [0]) {
        let heard: number[] = [];
        const met = new Set<number>();
        for (let i = 0; i < 60; i++) {
          const pick = tuned(tones, chord, open, semis, heard, Math.floor(Math.random() * tones.length));
          expect(pick).not.toBe(heard[0]);
          if (cue === 'gem') expect([0, 2, 4, 5, 7, 9]).toContain((tones[pick]! + semis) % 12);
          met.add(pick);
          heard = [pick, heard[0] ?? -1];
        }
        expect(met.size, `${cue} over ${chord}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('opens with the shell, as the picture does', () => {
    for (const rarity of ['COMMON', 'RARE', 'EPIC', 'MYTHIC'] as const) expect(SPLIT_HOLD[rarity]).toBeCloseTo(BEATS[rarity].burst / 1000, 3);
    expect(GOLD_HOLD).toBeCloseTo(beatOf({ rarity: 'RARE', golden: true }).burst / 1000, 3);
  });

  it('ends the dark with the first heartbeat of a Primordial', async () => {
    const { sound, ctx, go } = await desk();
    sound.ui('tap');
    const chain: FakeNode[] = [];
    for (let n: FakeNode | undefined = ctx.log[0]!.to[0]; n; n = n.next[0]) chain.push(n);
    sound.ui('vaultHush');
    const shut = chain.find((n) => n.gain.events.some(([kind, v]) => kind === 'to' && v === 0))!;
    go(0.9);
    sound.ui('skinPrimordial');
    expect(shut.gain.events.at(-1)).toEqual(['to', 1, ctx.currentTime]);
    expect(ctx.log.at(-1)!.at).toBeCloseTo(ctx.currentTime, 3);
  });

  it('rolls up to the truth, stops for the scene, and lets ten crates ripple', async () => {
    const { sound, ctx, go } = await desk();
    learn('vaultRoll', 'rollStep', 'skinCommon', 'crateKnock');
    go(5);
    ctx.log.length = 0;
    sound.ui('vaultRoll');
    go(0.75);
    for (let i = 0; i < 3; i++) {
      sound.ui('vaultRoll');
      go(0.15);
    }
    expect(ctx.log.map((v) => v.buffer.length)).toEqual([made.get('vaultRoll:0')!, made.get('rollStep:0')!, made.get('rollStep:1')!, made.get('rollStep:2')!].map((d) => d.length));
    const rolling = ctx.log[0]!;
    sound.ui('skinCommon');
    expect(rolling.end).toBeLessThan(ctx.currentTime + 0.4);
    const before = ctx.log.length;
    for (let i = 0; i < 9; i++) {
      go(0.08);
      sound.ui('skinCommon');
    }
    expect(ctx.log).toHaveLength(before + 9);
    expect(ctx.log.slice(before).every((v) => isCue(v, 'crateKnock'))).toBe(true);
  });

  /** The two gains the dark shuts: the one every effect passes, and the music's. */
  const gates = (sound: ReturnType<typeof createSound>, ctx: FakeContext): { effects: FakeNode; music: FakeNode } => {
    sound.ui('tap');
    const chain: FakeNode[] = [];
    for (let n: FakeNode | undefined = ctx.log.at(-1)!.to[0]; n; n = n.next[0]) chain.push(n);
    const before = new Map(ctx.nodes.map((n) => [n, n.gain.events.length]));
    sound.ui('vaultHush');
    const shut = ctx.nodes.filter((n) => n.gain.events.slice(before.get(n)).some(([kind, v]) => kind === 'to' && v === 0));
    expect(shut).toHaveLength(2);
    return { effects: shut.find((n) => chain.includes(n))!, music: shut.find((n) => !chain.includes(n))! };
  };
  /** What is booked on a gain from now on: a cancel takes back all that was to come. */
  const booked = (n: FakeNode): Array<[string, number, number]> => {
    const last = n.gain.events.map(([kind]) => kind).lastIndexOf('cancel');
    return n.gain.events.slice(last + 1);
  };

  it('starts with the key again, however soon after a skipped scene', async () => {
    const { sound, ctx, go } = await desk();
    learn('vaultRoll', 'rollStep');
    const over: UiSound[][] = [
      ...(['skinCommon', 'skinRare', 'skinEpic', 'skinLegendary', 'skinCelestial', 'skinPrimordial'] as const).map((k): UiSound[] => [k, 'reelStop']),
      ['skinCommon'], ['vaultHush'], ['reelStop'], ['close'],
    ];
    for (const end of over) {
      go(20);
      sound.ui('vaultRoll');
      go(0.4);
      sound.ui('vaultRoll');
      for (const kind of end) {
        go(0.15);
        sound.ui(kind);
      }
      go(0.3);
      ctx.log.length = 0;
      sound.ui('vaultRoll');
      go(0.75);
      sound.ui('vaultRoll');
      expect(ctx.log, end.join()).toHaveLength(2);
      expect(isCue(ctx.log[0]!, 'vaultRoll'), end.join()).toBe(true);
      expect(ctx.log[1]!.buffer.length, end.join()).toBe(made.get('rollStep:0')!.length);
      expect(ctx.log[1]!.buffer.data.every((x, i) => i % 97 || x === made.get('rollStep:0')![i]), end.join()).toBe(true);
    }
  });

  it('gives the music back when an opening is cut short', async () => {
    const { sound, ctx, go } = await desk();
    const { music } = gates(sound, ctx);
    for (const cue of ['vaultRoll', 'skinRare', 'skinEpic', 'skinLegendary', 'skinPrimordial'] as const) {
      for (const by of ['dustPour', 'reelStop', 'close'] as const) {
        if (cue === 'vaultRoll' && by === 'dustPour') continue; // a copy is told after its scene, never in the roll
        go(20);
        ctx.log.length = 0;
        sound.ui(cue);
        go(0.5);
        expect(booked(music).at(-1)![2], `${cue} holds the music`).toBeGreaterThan(ctx.currentTime + 1);
        sound.ui(by);
        const now = ctx.currentTime;
        expect(ctx.log[0]!.end, `${cue}, ${by}`).toBeLessThan(now + 0.2);
        expect(ctx.log.length, by).toBeGreaterThan(1);
        const back = booked(music).at(-1)!;
        expect(back.slice(0, 2), `${cue}, ${by}`).toEqual(['to', 1]);
        // the dust that a copy becomes takes a second of its own
        expect(back[2] - now, `${cue}, ${by}`).toBeCloseTo(by === 'dustPour' ? 1 : 0, 3);
      }
    }
  });

  it('brings the light back when it is skipped in the dark', async () => {
    const { sound, ctx, go } = await desk();
    const { music, effects } = gates(sound, ctx);
    for (const by of ['reelStop', 'close'] as const) {
      go(20);
      sound.ui('vaultRoll');
      go(1);
      const rolling = ctx.log.at(-1)!;
      sound.ui('vaultHush');
      expect(rolling.end).toBeLessThan(ctx.currentTime + 0.2);
      go(0.4);
      sound.ui(by);
      for (const n of [music, effects]) expect(booked(n), by).toEqual([['to', 1, ctx.currentTime]]);
    }
  });

  it('puts the skin under the blow: at Perfects, and from Legendary up at every hit', async () => {
    const { sound, ctx, go } = await desk();
    learn('skinBlow');
    const heard = (grade: string): boolean => {
      go(4);
      ctx.log.length = 0;
      sound.handle({ ...impact(0), grade } as GameEvent);
      return ctx.log.some((v) => isCue(v, 'skinBlow'));
    };
    expect(heard('PERFECT')).toBe(false);
    setWornSkin('bubblegum');
    expect([heard('GOOD'), heard('PERFECT'), heard('MISS')]).toEqual([false, true, false]);
    setWornSkin('dragonkiln');
    expect([heard('GOOD'), heard('PERFECT'), heard('MISS')]).toEqual([true, true, false]);
    setWornSkin(null);
    expect(heard('PERFECT')).toBe(false);
  });

  it('climbs with every rank, and gives each branch its own mastery', async () => {
    const { sound, ctx, go } = await desk();
    learn('skillLearn', 'learnMaster');
    const step = (id: string, rank: number, kind: UiSound | null): number => {
      go(3);
      sound.handle({ type: 'skill-learned', id, rank } as GameEvent);
      go(0.2);
      if (kind) sound.ui(kind);
      const cue = kind === 'learnMaster' ? 'learnMaster' : 'skillLearn';
      const d = ctx.log.at(-1)!.buffer.data;
      return Array.from({ length: 5 }, (_, i) => made.get(`${cue}:${i}`)).findIndex((m) => m?.length === d.length && m.every((x, i) => i % 97 || x === d[i]));
    };
    expect([1, 2, 3, 4, 5].map((r) => step('steady', r, null))).toEqual([0, 1, 2, 3, 4]);
    expect(step('combo', 3, null)).toBe(4);
    expect(['steady', 'keen', 'scholar'].map((id) => step(id, 5, 'learnMaster'))).toEqual([0, 1, 2]);
  });

  it('plays a wind-up as two rising beats, each verb in its own colour, and a feint as one', async () => {
    const { sound, ctx, go } = await desk();
    const { length } = renderCue('duelWindup', 0);
    const beats = (): Array<number | undefined> => ctx.log.filter((x) => x.buffer.length === length).map((x) => x.buffer.data.reduce((n, y) => n + y * y, 0));
    const energy = [0, 1, 2, 3, 4, 5, 6, 7].map((v) => renderCue('duelWindup', v).reduce((n, y) => n + y * y, 0));
    const played = (): number[] => beats().map((e) => energy.findIndex((x) => Math.abs(x - e!) < 1e-6 * x));
    for (const [verb, i] of [['parry', 0], ['dodge', 1], ['hold', 2], ['strike', 3]] as const) {
      go(3);
      ctx.log.length = 0;
      speaks({ verb });
      sound.ui('duelWindup'); // a feint: the second rise never comes
      go(0.5);
      sound.ui('duelWindup');
      go(0.25);
      sound.ui('duelWindup');
      expect(played(), verb).toEqual([i * 2, i * 2, i * 2 + 1]);
    }
  });

  it('holds its breath before the blow that ends a Titan, and saves the motif for the word', async () => {
    const { sound, ctx, go } = await desk();
    speaks({ titan: 6 });
    sound.ui('duelFinish');
    expect(Math.min(...ctx.log.map((x) => x.at)) - ctx.currentTime).toBeGreaterThanOrEqual(0.2);
    go(1.1);
    ctx.log.length = 0;
    sound.ui('titanBreak');
    expect(ctx.log).toHaveLength(1);
    expect(ctx.log[0]!.at).toBeCloseTo(ctx.currentTime, 2);
  });

  it('ends the tone of a Hold as the beam ends, however early, late or slowly it is held', async () => {
    const { sound, ctx, go } = await desk();
    const { length } = renderCue('duelHold', 0);
    let longest = 0;
    for (const rate of [1, 0.5]) {
      for (const early of [0.9, 0.5, 0, -0.14]) {
        // The real duel says whether the thumb counts and when the beam is over.
        const duel = createDuel({ tier: 4, stage: 3, attempt: 1 });
        const v = duel.view();
        const dt = 1 / 60;
        let id = 0;
        let pressed = 0;
        let due = 0;
        let heard = 0;
        go(20);
        ctx.log.length = 0;
        for (let i = 0; i < 60 * 200 && v.flames > 0 && !v.done; i++) {
          duel.update(dt * rate);
          go(dt);
          const m = v.act === 'string' ? v.move : null;
          if (m?.move.verb === 'parry' && !m.answered && m.move.sign !== 'feint' && Math.abs(m.left) < 0.02) duel.press(v.time);
          if (m?.move.verb === 'dodge' && !m.answered && m.left < 0.2) duel.swipe(m.move.blocked ? 'up' : m.move.side === 'left' ? 'right' : 'left', v.time);
          if (m?.move.verb !== 'hold') continue;
          if (pressed !== m.id && m.left <= early) { pressed = m.id; duel.press(v.time); }
          if (!m.held || id === m.id) continue;
          due = ctx.currentTime + (m.left + m.move.beam!) / rate;
          longest = Math.max(longest, m.move.beam!);
          const hold = holdTone(m.left, m.move.beam!, rate);
          if (hold === null) continue;
          id = m.id;
          speaks({ hold });
          sound.ui('duelHold');
          const tone = ctx.log.filter((x) => x.buffer.length === length).at(-1)!;
          expect(Math.abs(tone.end - due), `early ${early}, clock ${rate}`).toBeLessThan(0.02);
          heard++;
        }
        expect(heard, `early ${early}, clock ${rate}`).toBeGreaterThan(0);
      }
    }
    expect(longest).toBeLessThanOrEqual(LONGEST_HOLD);
  });

  it('winds a Dodge up on the side of the blow, and rushes past on the other', async () => {
    const { sound, ctx, go } = await desk();
    /** Where the last sound that moves ended up. */
    const ends = (): number => ctx.nodes.flatMap((n) => n.pan.events.filter((e) => e[0] === 'ramp').map((e) => e[1])).at(-1)!;
    for (const side of [-1, 1]) {
      go(3);
      speaks({ verb: 'dodge', side, beat: 2, away: null });
      sound.ui('duelWindup');
      expect(Math.sign(ends())).toBe(side);
      go(0.3);
      sound.ui('duelDodge');
      expect(ends()).toBeCloseTo(-side * 0.9);
      go(1);
      speaks({ away: 0 }); // both sides are shut: straight up
      sound.ui('duelDodge');
      expect(ends()).toBeCloseTo(0);
    }
    speaks({ beat: 0, away: null });
  });

  it('lets a beaten Titan fall without another cry, and the next one cry again', async () => {
    const { sound, ctx, go } = await desk();
    speaks({ titan: 3 });
    const takes = Array.from({ length: HURTS }, (_, v) => renderCue('titanHurt', 2 * HURTS + v));
    const cries = new Set(takes.map((d) => d.length));
    const energy = (d: Float32Array): number => d.reduce((n, y) => n + y * y, 0);
    const own = takes.map(energy);
    /** Cries that are begun or booked and not taken back before they begin. */
    const cry = (): number => ctx.log.filter((x) => cries.has(x.buffer.length) && x.end > x.at && own.some((e) => Math.abs(e - energy(x.buffer.data)) < 1e-6 * e)).length;
    go(5);
    sound.ui('duelStrike');
    expect(cry()).toBe(1);
    sound.ui('duelFinish'); // the cry of the blow before was only booked: it is taken back
    expect(ctx.log.filter((x) => cries.has(x.buffer.length) && x.end > ctx.currentTime + 0.2 && x.at < ctx.currentTime + 0.15)).toHaveLength(0);
    ctx.log.length = 0;
    for (let i = 0; i < 8; i++) {
      go(0.4);
      sound.ui('duelStrike');
    }
    expect(cry()).toBe(0);
    sound.ui('titanIntro');
    go(0.5);
    sound.ui('duelStrike');
    expect(cry()).toBe(1);
  });

  it('is a breath when a Titan wakes behind the bench, and the next swing ends it', async () => {
    const { sound, ctx, go } = await desk();
    speaks({ titan: 2 });
    go(5);
    sound.ui('titanWake');
    expect(ctx.log).toHaveLength(1);
    expect(ctx.log[0]!.end - ctx.log[0]!.at).toBeLessThan(0.6);
    go(0.1);
    sound.handle(swing);
    expect(ctx.log[0]!.end).toBeLessThan(ctx.currentTime + 0.15);
  });

  it('steps back when upgrades are bought in a row, and never piles them up', async () => {
    const { sound, ctx, go } = await desk();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    go(5);
    for (let i = 0; i < 6; i++) {
      sound.handle({ type: 'upgrade', kind: i % 2 ? 'luck' : 'hammer', level: 2 + i } as unknown as GameEvent);
      go(0.35);
    }
    vi.restoreAllMocks();
    const down = ctx.log.map((v) => 20 * Math.log10(v.to[0]!.gain.value / ctx.log[0]!.to[0]!.gain.value));
    expect(down).toHaveLength(6);
    for (const d of down.slice(1)) expect(d).toBeLessThanOrEqual(-4.9);
    // Each has time for its answer, and is gone soon after the next but one.
    ctx.log.slice(1).forEach((v, i) => expect(ctx.log[i]!.end).toBeGreaterThan(v.at + 0.3));
    ctx.log.slice(2).forEach((v, i) => expect(ctx.log[i]!.end).toBeLessThan(v.at + 0.2));
    expect(defs.upHammer.variants).toBe(3);
    expect(defs.upLuck.variants).toBe(3);
    expect(defs.upChisel.variants).toBe(3);
  });

  it('leaves the call of a buddy to its scene', async () => {
    const { sound, ctx, go } = await desk();
    speaks({ buddy: 'pip' });
    go(5);
    sound.ui('buddyHatch');
    expect(ctx.log).toHaveLength(1);
    go(1.7);
    sound.ui('buddyCall');
    expect(ctx.log).toHaveLength(2);
  });

  it('tells news one by one, and at the end of the queue only one of what is left', async () => {
    const { sound, ctx, go } = await desk();
    go(5);
    const news = [
      { type: 'milestone' }, { type: 'hammer-evolve' }, { type: 'level-up', level: 5 }, { type: 'level-up', level: 6 }, { type: 'unlock-tier', tier: 2 },
      { type: 'crystal-star', stars: 1 }, { type: 'mastery-star' }, { type: 'shelf-complete' }, { type: 'boost-start' }, { type: 'chest-ready' },
    ];
    for (const e of news) sound.handle(e as unknown as GameEvent);
    const at = ctx.log.filter((v) => v.end > v.at).map((v) => v.at).sort((a, b) => a - b);
    expect(at.length).toBeGreaterThan(3);
    at.slice(1).forEach((t, i) => expect(t - at[i]!).toBeGreaterThan(0.35));
  });

  it('gives every buddy its own call, tool and turn', () => {
    expect(CALLERS).toEqual(BUDDIES.map((b) => b.id));
    expect(defs.buddyCall.steps).toBe(BUDDIES.length);
    for (const b of BUDDIES) expect(TOOL_OF[b.id], b.id).toBeDefined();
  });

  it('has air for all nine places and the dig, in two loops that never start over together', () => {
    expect(Object.keys(PLACES)).toHaveLength(10);
    for (const { bytes, loops } of Object.values(PLACES)) {
      expect(bytes[1] - bytes[0]).toBeLessThanOrEqual(110_000);
      expect(Math.abs(loops.a[1] - loops.b[1])).toBeGreaterThan(1);
    }
  });

  it('speaks every name the game can ask for, with no file at all', async () => {
    const { sound, ctx, go } = await desk();
    const { UI_NAMES } = await import('../src/audio/sound');
    for (const kind of UI_NAMES as UiSound[]) {
      if (kind === 'vaultHush') continue;
      go(6);
      ctx.log.length = 0;
      sound.ui(kind);
      expect(ctx.log.length, kind).toBeGreaterThan(0);
    }
  });
});

describe('the cues', () => {
  for (const name of STEM_NAMES) setStem(name, standIn(name));

  it('come in five takes or more where they are heard all the time', () => {
    const often: CueName[] = ['uiTap', 'uiPress', 'uiTick', 'thud', 'whoosh', 'whooshLight', 'whooshHeavy', 'miss', 'good', 'perfect', 'jackpot', 'splitStone', 'splitTail', 'splitCommon', 'splitRare', 'gem', 'buddyChip', 'mineHit', 'mineBreak'];
    for (const name of often) expect(defs[name].variants, name).toBeGreaterThanOrEqual(5);
    expect(defs.coin.steps).toBe(6);
  });

  it('are in the packs, take by take', () => {
    const keys = new Set(Object.values(PACKS).flatMap((p) => Object.keys(p)));
    for (const name of ['good', 'perfect', 'jackpot', 'splitStone', 'splitRare', 'gem', 'coin', 'rockLayer', 'radiantChime'] as CueName[]) {
      for (let v = 0; v < (defs[name].steps ?? defs[name].variants ?? 1); v++) expect(keys.has(`${name}:${v}`), `${name}:${v}`).toBe(true);
    }
  });

  it('keep their top where their kind has it', () => {
    for (const name of names) {
      const def = defs[name];
      expect(topOf(def), name).toBeLessThanOrEqual(13000);
      if (def.bus === 'small' && def.prio === 1 && !def.lp) expect(topOf(def), name).toBeLessThanOrEqual(6000);
    }
  });

  it('keep a blow\'s body on a small speaker, even without a file', () => {
    for (const name of ['good', 'perfect', 'splitStone', 'mineHit', 'mineBreak', 'thud'] as CueName[]) {
      for (let v = 0; v < defs[name].variants!; v++) {
        const d = renderCue(name, v);
        const low = d.slice();
        lowpass(low, 350);
        const power = (x: Float32Array): number => x.reduce((a, b) => a + b * b, 0);
        expect(10 * Math.log10(power(d) / power(d.map((x, i) => x - low[i]!))), `${name} ${v}`).toBeLessThan(7);
        expect(Math.max(...d)).toBeLessThan(0.8);
      }
    }
  }, 20_000);

  it('give every rarity of the Vault its own weight, the greatest last', () => {
    const ladder = (['skinCommon', 'skinRare', 'skinEpic', 'skinLegendary', 'skinCelestial', 'skinPrimordial'] as CueName[]).map((n) => defs[n]);
    expect(ladder.map((d) => d.lufs)).toEqual([-26, -22, -19, -16, -13, -11]);
    for (let i = 1; i < ladder.length; i++) expect(ladder[i]!.dur).toBeGreaterThan(ladder[i - 1]!.dur);
  });

  it('grow louder from Common to Radiant', () => {
    const lufs = ['splitCommon', 'splitRare', 'splitEpic', 'splitMythic', 'radiantChime'].map((n) => defs[n as CueName].lufs as number);
    expect([...lufs].sort((a, b) => a - b)).toEqual(lufs);
    expect(loudness(renderCue('splitCommon', 0))).toBeGreaterThan(-40);
    expect(RENDER_RATE).toBe(32000);
  });
});

describe('the hall of the music', () => {
  it('is raised a slice at a time', () => {
    let rounds = 0;
    while (!growHall(22050, 0) && rounds < 1000) rounds++;
    expect(rounds).toBeGreaterThan(10);
    expect(growHall(22050, 0)).toBe(true);
  });
  it('knows no chord while nothing plays', () => {
    expect(new Arranger().chordAt(0)).toBeNull();
  });
});
