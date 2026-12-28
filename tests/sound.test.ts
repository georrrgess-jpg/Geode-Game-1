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
  private node = (): FakeNode => new FakeNode(this);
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
  vi.stubGlobal('window', { AudioContext: FakeContext });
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
