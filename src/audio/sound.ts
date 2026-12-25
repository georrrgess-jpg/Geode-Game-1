/**
 * Web Audio for GEODE CRACK.
 *
 *   music notes -> instrument strips (+ hall) -> tone -> music volume -> duck --\
 *                                                                               > limiter -> mute -> out
 *   effects     -> perc/chime/ui buses (+ room) -> sfx volume -> compressor ---/
 *
 * The effects are layered in cues.ts from the small recorded stems in assets/sfx/; breaks,
 * strikes, the vault and the mine also have recorded takes that rotate without repeating. All of
 * it is fetched from audio/ beside the page (files.ts), with synthesis standing in when it cannot.
 *
 * Long sessions come first: frequent sounds are quiet, varied and rationed; rare moments are
 * loud, full and push the music and the small sounds out of the way.
 */
import { LAYER_INSTRUMENTS } from './score';
import { getCrystal } from '../data/catalog';
import { TAKES } from '../assets/sfx/takes';
import { RECUT_TIMEOUT } from '../game/balance';
import type { GameEvent, Rarity, RockTrait, SoundSystem, UiSound } from '../shared/types';
import { CUES, renderCue, setStem, STEM_NAMES, type BusName, type CueDef, type CueName } from './cues';
import { createBag, createTakeLibrary, decodeAudio, fetchAudio } from './files';
import { INSTRUMENTS, INSTRUMENT_NAMES, renderInstrument, zoneFor, type InstrumentName } from './instruments';
import { Arranger, type Note, type Scene, hallTail } from './music';
import { standIn } from './standins';
import { RENDER_RATE } from './synth';

export const MAX_VOICES = 16;
export const MAX_MUSIC_VOICES = 44;
const PICKUP_VOICES = 4;
const MASTER_GAIN = 0.92;
const MUSIC_GAIN = 0.9;
const SFX_GAIN = 0.8;
const TICK_MS = 80;
const LOOKAHEAD = 0.45;

// The stems carry their own room; the shared one only glues the layers together.
const BUS_SEND: Record<BusName, number> = { perc: 0.09, chime: 0.18, ui: 0.04 };

const UI_CUE: Record<UiSound, CueName> = {
  tap: 'uiTap', open: 'uiOpen', close: 'uiClose', denied: 'denied',
  claim: 'claim', buy: 'buy', celebrate: 'celebrate', tick: 'uiTick',
  press: 'uiPress', chestShake: 'chestShake', chestOpen: 'chestOpen', reward: 'reward',
  step: 'step', introRise: 'introRise', introImpact: 'introImpact', logo: 'logo',
  introDusk: 'introDusk', introFlash: 'introFlash', introSweep: 'introSweep',
  forge: 'buyHammer',
  vaultKey: 'vaultKey', vaultDoor: 'vaultDoor', reelTick: 'reelTick', reelStop: 'reelStop',
  skinCommon: 'skinCommon', skinRare: 'skinRare', skinEpic: 'skinEpic',
  skinLegendary: 'skinLegendary', skinCelestial: 'skinCelestial',
  mineHit: 'mineHit', mineBreak: 'mineBreak', mineFind: 'mineFind', mineStairs: 'mineStairs', mineBoss: 'mineBoss',
};
/** A coin or gem fountain sounds at most this many notes, however many icons fly. */
const PICKUP_NOTES = { coin: 4, gem: 3 } as const;
const PICKUP_GAP = { coin: 0.11, gem: 0.13 } as const;
/** Level of the small sounds while a rare moment is playing. */
const UNDER_FANFARE = 0.45;
const UI_BUZZ: Partial<Record<UiSound, number | number[]>> = {
  press: 9, buy: 14, claim: 12, reward: 14, denied: [12, 50, 12],
  chestShake: [14, 45, 14, 45, 20], chestOpen: [20, 30, 25, 30, 55], introImpact: [45, 35, 70],
  vaultKey: 14, vaultDoor: [20, 60, 25, 60, 45], reelStop: 22, skinRare: 18, skinEpic: [20, 40, 35],
  skinLegendary: [30, 40, 30, 40, 70], skinCelestial: [40, 40, 40, 40, 70, 60, 130],
  mineHit: 10, mineBreak: 16, mineFind: 14, mineStairs: [20, 50, 30], mineBoss: [50, 60, 80],
};
const CRYSTAL_CUE: Record<Rarity, CueName> = {
  COMMON: 'crystalCommon', RARE: 'crystalRare', EPIC: 'crystalEpic', MYTHIC: 'crystalMythic',
};
const SPAWN_CUE: Record<Rarity, CueName | null> = {
  COMMON: null, RARE: 'spawnRare', EPIC: 'spawnEpic', MYTHIC: 'spawnMythic',
};
/** The crystal's bloom over the stone, by rarity. */
const SPLIT_CUE: Record<Rarity, CueName> = {
  COMMON: 'splitCommon', RARE: 'splitRare', EPIC: 'splitEpic', MYTHIC: 'splitMythic',
};
const LADDER: CueName[] = ['ladder0', 'ladder1', 'ladder2', 'ladder3', 'ladder4', 'ladder5'];
const TRAIT_SPAWN: Record<RockTrait, CueName> = {
  studded: 'spawnStudded', volatile: 'spawnVolatile', armored: 'spawnArmored', twin: 'spawnTwin',
};
// Pitch steps are fourths and fifths (or the pentatonic), so tuned layers stay in C / F major.
/** Successive reward reveals climb. */
const REWARD_STEPS = [0, 5, 7, 12];
/** Upgrades bought in quick succession climb too. */
const UPGRADE_STEPS = [0, 5, 7];
const PICKUP_STEPS = { coin: [-7, -4, -2, 0], gem: [-5, 0, 2] } as const;
/** Bronze, silver, gold. */
const STAR_STEPS = [0, 5, 7];
/** Minimum gap between two starts of the same cue (seconds). */
const COOLDOWN: Partial<Record<CueName, number>> = {
  armorBreak: 0.3, crystalStar: 0.3, skillLearn: 0.12, denied: 0.45, uiTap: 0.06, uiPress: 0.07, uiTick: 0.07, thud: 0.1, buddyChip: 0.3, claim: 0.15,
  buy: 0.1, celebrate: 0.4, chestOpen: 1.2, chestShake: 0.2, goalTick: 4, dailyReady: 2,
  chestReady: 1, introRise: 2, introImpact: 0.6, logo: 0.8,
  vaultKey: 0.25, vaultDoor: 1.5, reelTick: 0.028, reelStop: 0.2, mineHit: 0.05, mineBreak: 0.05,
  mineFind: 0.12, mineStairs: 0.8, mineBoss: 1.5,
};
/** Plain button rewards that step aside when the matching game fanfare is playing. */
const GENERIC: ReadonlySet<CueName> = new Set<CueName>(['buy', 'claim', 'celebrate']);
const SPECIFIC: ReadonlySet<CueName> = new Set<CueName>([
  'upHammer', 'upLuck', 'upChisel', 'milestone', 'hammerEvolve', 'unlockTier', 'buyHammer',
  'levelReward', 'goalClaim', 'dailyClaim', 'chestOpen', 'shelfClaim', 'prestige',
  'levelUp', 'eraUp', 'shelfComplete', 'crystalEpic', 'crystalMythic',
  'skillLearn', 'skillsReset', 'masteryUp', 'crystalStar', 'masteryStar',
  'skinCommon', 'skinRare', 'skinEpic', 'skinLegendary', 'skinCelestial',
]);
/** A cue that ends another's build-up: the chest stops rattling, the intro stops rising. */
const CUTS: Partial<Record<CueName, CueName[]>> = {
  chestOpen: ['chestShake'], introImpact: ['introRise'], logo: ['introRise', 'introDusk'],
  // A reveal ends the door that led up to it (a skipped animation must not leave it grinding).
  reelStop: ['vaultDoor'], skinCommon: ['vaultDoor'], skinRare: ['vaultDoor'], skinEpic: ['vaultDoor'],
  skinLegendary: ['vaultDoor'], skinCelestial: ['vaultDoor'],
};
const OWN_FANFARE: CueName[] = ['dailyClaim', 'levelReward', 'goalClaim'];
/** Cues needed in the first seconds are mixed before the rest. */
const FIRST_CUES: CueName[] = [
  'introDusk', 'introFlash', 'introSweep', 'introRise', 'introImpact', 'logo',
  'uiPress', 'uiTap', 'uiOpen', 'uiClose', 'whoosh', 'thud', 'good', 'perfect',
  // slow to mix, and a player who never pauses can meet them within the first few rocks
  'jackpot', 'levelUp', 'crystalEpic', 'crystalMythic',
  'miss', 'splitStone', 'coin', 'buddyChip',
];

interface Voice {
  cue: CueName;
  src: AudioBufferSourceNode;
  gain: GainNode;
  prio: number;
  startAt: number;
  endAt: number;
}

interface MusicVoice {
  src: AudioBufferSourceNode;
  gain: GainNode;
  startAt: number;
  endAt: number;
}

interface Graph {
  ctx: AudioContext;
  buses: Record<BusName, GainNode>;
  strips: Record<InstrumentName, GainNode>;
  musicVol: GainNode;
  duck: GainNode;
  sfxVol: GainNode;
  master: GainNode;
}

interface PlayOpts {
  delay?: number;
  at?: number;
  rate?: number;
  vol?: number;
}

/** Perceptual slider curve. */
const curve = (v: number): number => Math.pow(v, 1.6);
const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/** Transparent up to -2.5 dB, then rounds off: nothing can ever hard-clip. */
function limiterCurve(): Float32Array<ArrayBuffer> {
  const n = 2048;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const a = Math.abs(x);
    out[i] = Math.sign(x) * (a <= 0.75 ? a : 0.75 + 0.22 * Math.tanh((a - 0.75) / 0.22));
  }
  return out;
}

type Mix = Omit<Graph, 'ctx'>;

/** Reverb tails are slow to compute, so each is made once, ahead of the first tap where it can be. */
const tails = new Map<string, Float32Array<ArrayBuffer>[]>();

function tailData(rate: number, seconds: number, damping: number, preDelay: number): Float32Array<ArrayBuffer>[] {
  const key = `${rate}|${seconds}|${damping}|${preDelay}`;
  let pair = tails.get(key);
  if (pair) return pair;
  const length = Math.floor(rate * seconds);
  const skip = Math.floor(rate * preDelay);
  pair = [new Float32Array(length), new Float32Array(length)];
  for (const d of pair) {
    let low = 0;
    for (let i = skip; i < length; i++) {
      const t = (i - skip) / (length - skip);
      // The tail darkens as it dies, like a real room.
      low += damping * (1 - 0.6 * t) * (Math.random() * 2 - 1 - low);
      d[i] = low * Math.pow(1 - t, 3) * Math.min(1, (i - skip) / 300);
    }
  }
  tails.set(key, pair);
  return pair;
}

function impulse(ctx: BaseAudioContext, seconds: number, damping: number, preDelay: number): AudioBuffer {
  const pair = tailData(ctx.sampleRate, seconds, damping, preDelay);
  const ir = ctx.createBuffer(2, pair[0]!.length, ctx.sampleRate);
  pair.forEach((d, c) => ir.getChannelData(c).set(d));
  return ir;
}

/** The room round the effects and the hall round the synthesised band: seconds, damping, pre-delay. */
const ROOM_TAIL = [1.0, 0.45, 0.004] as const;
const HALL_TAIL = [2.4, 0.35, 0.018] as const;
/** What phones run at. Any other rate is computed at the first tap, as needed. */
const LIKELY_RATE = 48000;

type Job = () => void;

/**
 * The mixing desk. Exported so the loudness check can render cues through the real chain.
 * Everything is heard at once, dry; the two reverbs are slow to set up and go through `later`.
 */
export function buildMix(
  ctx: BaseAudioContext, level: { master: number; sfx: number; music: number }, later: (job: Job) => void = (job) => job(),
): Mix {
  const gainNode = (value: number): GainNode => {
    const g = ctx.createGain();
    g.gain.value = value;
    return g;
  };

  const master = gainNode(level.master);
  master.connect(ctx.destination);
  const sum = gainNode(1);
  try {
    const limiter = ctx.createWaveShaper();
    limiter.curve = limiterCurve();
    sum.connect(limiter);
    limiter.connect(master);
  } catch {
    sum.connect(master);
  }

  const comp = ctx.createDynamicsCompressor();
  // Gentle: the loudness ladder between small and rare sounds has to survive it.
  comp.threshold.value = -10;
  comp.knee.value = 8;
  comp.ratio.value = 2.5;
  comp.attack.value = 0.003;
  comp.release.value = 0.2;
  comp.connect(sum);

  const sfxVol = gainNode(level.sfx);
  sfxVol.connect(comp);

  const duck = gainNode(1);
  duck.connect(sum);
  const musicVol = gainNode(level.music);
  musicVol.connect(duck);
  // Rounds off the top end of the synthesised band so hours of listening stay comfortable.
  const soft = ctx.createBiquadFilter();
  soft.type = 'lowpass';
  soft.frequency.value = 8000;
  soft.Q.value = 0.5;
  soft.connect(musicVol);

  const reverb = (seconds: number, damping: number, preDelay: number, wet: number, out: AudioNode): AudioNode | null => {
    try {
      const node = ctx.createConvolver();
      node.buffer = impulse(ctx, seconds, damping, preDelay);
      const g = gainNode(wet);
      node.connect(g);
      g.connect(out);
      return node;
    } catch {
      return null;
    }
  };
  const sendTo = (from: AudioNode, to: AudioNode | null, amount: number): void => {
    if (!to) return;
    const s = gainNode(amount);
    from.connect(s);
    s.connect(to);
  };
  const bus = (name: BusName): GainNode => {
    const g = gainNode(1);
    g.connect(sfxVol);
    return g;
  };
  const buses = { perc: bus('perc'), chime: bus('chime'), ui: bus('ui') };
  const outs: Array<{ out: AudioNode; send: number }> = [];
  const strips = {} as Record<InstrumentName, GainNode>;
  for (const name of INSTRUMENT_NAMES) {
    const inst = INSTRUMENTS[name];
    const g = gainNode(inst.level);
    let out: AudioNode = g;
    if (typeof ctx.createStereoPanner === 'function') {
      const pan = ctx.createStereoPanner();
      pan.pan.value = inst.pan;
      g.connect(pan);
      out = pan;
    }
    out.connect(soft);
    outs.push({ out, send: inst.send });
    strips[name] = g;
  }
  later(() => {
    const room = reverb(...ROOM_TAIL, 0.8, sfxVol);
    for (const name of Object.keys(buses) as BusName[]) sendTo(buses[name], room, BUS_SEND[name]);
  });
  later(() => {
    const hall = reverb(...HALL_TAIL, 0.9, soft);
    for (const { out, send } of outs) sendTo(out, hall, send);
  });
  return { master, musicVol, duck, sfxVol, strips, buses };
}

// ---------- Stems ----------

/** Decoded samples at RENDER_RATE, whatever rate the decoding context runs at. */
function atRenderRate(buf: AudioBuffer): Float32Array {
  const src = buf.getChannelData(0);
  if (buf.sampleRate === RENDER_RATE) return src.slice();
  const step = buf.sampleRate / RENDER_RATE;
  const out = new Float32Array(Math.floor((src.length - 1) / step));
  for (let i = 0; i < out.length; i++) {
    const p = i * step;
    const k = p | 0;
    out[i] = src[k]! + (src[k + 1]! - src[k]!) * (p - k);
  }
  return out;
}

const stemsDone = new Set<string>();
let stemsReady = false;
let stemsLoading: Promise<void> | null = null;
const stemWaiters: Array<() => void> = [];

/**
 * Fetch and decode every stem once. One that cannot be had is synthesised instead, so this always
 * ends with a full set. Safe to call again with another context.
 */
export function loadStems(ctx: BaseAudioContext): Promise<void> {
  stemsLoading ??= Promise.all(STEM_NAMES.map(async (name) => {
    if (stemsDone.has(name)) return;
    try {
      setStem(name, atRenderRate(await decodeAudio(ctx, await fetchAudio(`stems/${name}.mp3`))));
    } catch {
      setStem(name, standIn(name));
    }
    stemsDone.add(name);
  })).then(() => {
    stemsReady = true;
    stemWaiters.splice(0).forEach((fn) => fn());
  });
  return stemsLoading;
}

/** A tap wants the whole machine for itself: nothing is mixed ahead until this long after one (ms). */
const QUIET_AFTER_TAP = 1500;
/** Between two pieces of work, so a frame always fits in between. */
const JOB_GAP = 36;
/** Rarely heard and slow to mix: made when first asked for. */
const ON_DEMAND: ReadonlySet<CueName> = new Set<CueName>(['catPurr', 'introDusk', 'lampClink']);

let setUpJobs = 0;
let lastJobAt = -1e9;

/** Sound is being set up or mixed around now, so a slow frame says nothing about the pictures. */
export function soundBusy(): boolean {
  return setUpJobs > 0 || Date.now() - lastJobAt < 250;
}

export function createSound(): SoundSystem {
  let graph: Graph | null = null;
  let installed = false;
  let muted = false;
  let music = true;
  let musicLevel = 0.8;
  let sfxLevel = 1;
  let haptics = true;
  let gestured = false;
  let lastTap = -1e9;
  /** The recorded music has its room; before that it would fall back to the synthesised band. */
  let bandReady = false;
  let lastBuzz = 0;
  let hidden = false;
  let fever = false;
  let resumeAskedAt = -1e9;
  let timer: ReturnType<typeof setInterval> | null = null;
  let recutUntil = 0;
  let recutNext = 0;
  let recutGap = 0.42;
  let nextJingle = 0;
  let duckUntil = 0;
  let duckLevel = 1;
  let musicHold = 0;
  let benchTrait: RockTrait | null = null;
  let upgradeRun = 0;
  let upgradeAt = -10;
  /** The one cue asked for while the stems were still decoding. */
  let waiting: { cue: CueName; opts: PlayOpts; asked: number } | null = null;
  let lastPickup = -1;
  const lastKind = { coin: -1, gem: -1 };
  const pickupRun = { coin: 0, gem: 0 };
  /** Context time until which a rare moment owns the mix. */
  let fanfareUntil = 0;
  let deniedAt = -10;
  let rewardRun = 0;
  let rewardAt = -10;
  let specificAt = -10;
  let goldenOnBench = false;
  const voices: Voice[] = [];
  let band: MusicVoice[] = [];
  const lastStart = new Map<CueName, number>();
  const cache = new Map<string, AudioBuffer>();
  /** Rendered samples waiting for a context to turn them into buffers. */
  const rendered = new Map<string, Float32Array>();
  const arranger = new Arranger();
  const library = createTakeLibrary();
  /** Round robin over the synthesised takes of a cue. */
  const bags = new Map<CueName, () => number>();
  const variantOf = (cue: CueName, count: number): number => {
    let next = bags.get(cue);
    if (!next) bags.set(cue, next = createBag(count));
    return next();
  };

  // ---------- Context ----------

  function build(): Graph | null {
    const w = typeof window === 'undefined' ? undefined : (window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    });
    const Ctor = w?.AudioContext ?? w?.webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor();
    // This runs inside the first tap, which must answer at once: only the dry desk is made here.
    const jobs: Job[] = [];
    const mix = buildMix(ctx, {
      master: muted ? 0 : MASTER_GAIN,
      sfx: curve(sfxLevel) * SFX_GAIN,
      music: curve(musicLevel) * MUSIC_GAIN,
    }, (job) => jobs.push(job));
    jobs.push(
      () => {
        void loadStems(ctx);
        library.load('core');
      },
      // The recorded soundtrack plays straight into the music volume (it is mastered already).
      () => {
        try {
          arranger.attach(ctx, mix.musicVol);
        } finally {
          bandReady = true; // without the recordings the synthesised band still plays
        }
      },
    );
    // The vault's takes follow once the first seconds are over, so they are in before it is opened.
    setTimeout(() => library.load('vault'), 5000);
    setUpJobs = jobs.length;
    const next = (): void => {
      try {
        jobs.shift()!();
      } catch {
        // That part stays dry.
      }
      lastJobAt = Date.now();
      setUpJobs = jobs.length;
      if (jobs.length) setTimeout(next, JOB_GAP);
    };
    setTimeout(next, JOB_GAP);
    return { ctx, ...mix };
  }

  /** Called from a user gesture: create the context and ask it to run. */
  function unlock(): void {
    gestured = true;
    lastTap = Date.now();
    try {
      if (hidden) return;
      if (!graph) graph = build();
      if (!graph) return;
      const { ctx } = graph;
      if (ctx.state !== 'running' && ctx.state !== 'closed') {
        resumeAskedAt = Date.now();
        void Promise.resolve(ctx.resume()).then(syncTimer, () => {});
        // Older iOS Safari only unlocks once a source has been started inside a gesture.
        const src = ctx.createBufferSource();
        src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        src.connect(ctx.destination);
        src.onended = () => src.disconnect();
        src.start(0);
      }
      syncTimer();
    } catch {
      // Audio is optional; the game must never break because of it.
    }
  }

  /** True when something scheduled now will actually be heard. */
  function live(): boolean {
    if (!graph || muted || hidden) return false;
    const state = graph.ctx.state;
    if (state === 'running') return true;
    return state !== 'closed' && Date.now() - resumeAskedAt < 400;
  }

  // ---------- Buffers ----------

  function buffered(key: string, render: () => Float32Array): AudioBuffer {
    let buf = cache.get(key);
    if (!buf) {
      const data = rendered.get(key) ?? render();
      rendered.delete(key);
      buf = graph!.ctx.createBuffer(1, data.length, RENDER_RATE);
      buf.getChannelData(0).set(data);
      cache.set(key, buf);
    }
    return buf;
  }

  const buffer = (name: CueName, variant: number): AudioBuffer =>
    buffered(`${name}:${variant}`, () => renderCue(name, variant));

  /** Only used by the synthesised band, should the recordings fail to decode. */
  const sample = (name: InstrumentName, zone: number): AudioBuffer =>
    buffered(`@${name}:${zone}`, () => renderInstrument(name, zone));

  /**
   * Decode the stems, then mix every cue one by one, starting before the first gesture and only
   * while nobody is tapping, so neither the first tap nor the first big moment ever stutters.
   */
  function prewarm(): void {
    const queue: Array<() => void> = [];
    const cueJobs = (name: CueName): void => {
      const def: CueDef = CUES[name];
      // Cues with recorded takes are only synthesised if asked for before those arrive, unless
      // the page was opened from disk and they never will.
      if (name in TAKES && typeof location !== 'undefined' && location.protocol !== 'file:') return;
      if (ON_DEMAND.has(name)) return;
      for (let v = 0; v < (def.variants ?? 1); v++) {
        const key = `${name}:${v}`;
        queue.push(() => {
          if (!cache.has(key) && !rendered.has(key)) rendered.set(key, renderCue(name, v));
        });
      }
    };
    queue.push(() => void tailData(LIKELY_RATE, ...ROOM_TAIL));
    queue.push(() => void tailData(LIKELY_RATE, ...HALL_TAIL));
    queue.push(() => void hallTail(LIKELY_RATE));
    FIRST_CUES.forEach(cueJobs);
    // the layer played over the soundtrack would otherwise be rendered in the middle of play
    for (const name of LAYER_INSTRUMENTS) {
      for (const zone of INSTRUMENTS[name].zones) {
        const key = `@${name}:${zone}`;
        queue.push(() => {
          if (!cache.has(key) && !rendered.has(key)) rendered.set(key, renderInstrument(name, zone));
        });
      }
    }
    for (const name of Object.keys(CUES) as CueName[]) if (!FIRST_CUES.includes(name)) cueJobs(name);
    const step = (): void => {
      try {
        const wait = lastTap + QUIET_AFTER_TAP - Date.now();
        if (wait > 0 || setUpJobs > 0) {
          setTimeout(step, Math.max(JOB_GAP, wait));
          return;
        }
        queue.shift()?.();
        lastJobAt = Date.now();
        if (queue.length) setTimeout(step, JOB_GAP);
      } catch {
        // Mixing on demand still works.
      }
    };
    const begin = (): void => {
      const w = waiting;
      waiting = null;
      if (w && Date.now() - w.asked < 700) play(w.cue, w.opts);
      setTimeout(step, 30);
    };
    if (stemsReady) begin();
    else stemWaiters.push(begin);
    try {
      // Fetching and decoding need no gesture on an offline context.
      if (typeof OfflineAudioContext === 'function') {
        void loadStems(new OfflineAudioContext(1, 1, RENDER_RATE));
        library.load('core');
      }
    } catch {
      // The live context decodes them after the first tap instead.
    }
  }

  // ---------- Effect voices ----------

  function release(v: Voice): void {
    const i = voices.indexOf(v);
    if (i >= 0) voices.splice(i, 1);
    v.src.onended = null;
    v.src.disconnect();
    v.gain.disconnect();
  }

  /** Fade a voice out in a few milliseconds; its nodes disconnect when it ends. */
  function kill(v: Voice, fade = 0.012): void {
    const i = voices.indexOf(v);
    if (i >= 0) voices.splice(i, 1);
    try {
      const now = graph!.ctx.currentTime;
      // Not audible yet (or not at all): no fade needed.
      if (graph!.ctx.state !== 'running' || fade <= 0 || v.startAt > now) {
        v.src.stop();
        release(v);
        return;
      }
      v.gain.gain.cancelScheduledValues(now);
      v.gain.gain.setTargetAtTime(0, now, fade / 3);
      v.src.stop(now + fade);
    } catch {
      release(v);
    }
  }

  function stopAll(fade = 0.02): void {
    for (const v of [...voices]) kill(v, fade);
  }

  function prune(): void {
    if (!graph) return;
    const now = graph.ctx.currentTime;
    for (let i = voices.length - 1; i >= 0; i--) {
      if (voices[i]!.endAt < now - 0.02) release(voices[i]!);
    }
    band = band.filter((v) => v.endAt >= now - 0.02);
  }

  /** Make room for a voice of the given priority, or report that there is none. */
  function claimSlot(cue: CueName, prio: number): boolean {
    prune();
    if (cue === 'coin' || cue === 'gem') {
      const same = voices.filter((v) => v.cue === 'coin' || v.cue === 'gem');
      if (same.length >= PICKUP_VOICES) kill(same[0]!);
    }
    if (voices.length < MAX_VOICES) return true;
    let victim: Voice | null = null;
    for (const v of voices) {
      if (!victim || v.prio < victim.prio || (v.prio === victim.prio && v.startAt < victim.startAt)) victim = v;
    }
    if (!victim || victim.prio > prio) return false;
    kill(victim);
    return true;
  }

  function play(cue: CueName, opts: PlayOpts = {}): void {
    if (!live() || sfxLevel <= 0) return;
    const { ctx, buses } = graph!;
    const def: CueDef = CUES[cue];
    const now = ctx.currentTime;
    const at = opts.at ?? now + (opts.delay ?? 0);
    const last = lastStart.get(cue);
    if (last !== undefined && Math.abs(at - last) < (COOLDOWN[cue] ?? 0.025)) return;
    if (GENERIC.has(cue) && now - specificAt < (cue === 'celebrate' ? 1.5 : 0.15)) return;
    // A reveal screen's generic cheer never piles on top of the moment's own fanfare.
    if (cue === 'celebrate' && now < fanfareUntil) return;
    const take = library.pick(cue);
    if (!take && !stemsReady) {
      waiting = { cue, opts, asked: Date.now() };
      return;
    }
    if (!claimSlot(cue, def.prio)) return;
    if (SPECIFIC.has(cue)) {
      specificAt = now;
      for (const v of voices.filter((x) => GENERIC.has(x.cue) && now - x.startAt < 0.15)) kill(v);
    }
    const cut = CUTS[cue];
    if (cut) for (const v of voices.filter((x) => cut.includes(x.cue))) kill(v, 0.16);
    lastStart.set(cue, at);
    const variants = def.variants ?? 1;
    const buf = take ? take.buffer : buffer(cue, variants > 1 ? variantOf(cue, variants) : 0);
    const offset = take ? take.offset : 0;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    let rate = opts.rate ?? 1;
    let vol = opts.vol ?? 1;
    // Repeating sounds never come out twice at quite the same pitch or weight.
    if (take || variants > 1) {
      const spread = def.jitter ?? 0.025;
      rate *= 1 - spread + Math.random() * spread * 2;
      vol *= 0.84 + Math.random() * 0.16;
    }
    src.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(gain);
    gain.connect(buses[def.bus]);
    const voice: Voice = { cue, src, gain, prio: def.prio, startAt: at, endAt: at + (buf.duration - offset) / rate };
    voices.push(voice);
    src.onended = () => release(voice);
    src.start(at, offset);
    src.stop(voice.endAt + 0.02);
    if (def.duck) duck(def.duck, def.duckTo ?? 0.42, at - now);
    if (def.prio >= 5 && def.duck) fanfareUntil = Math.max(fanfareUntil, at + Math.min(1.6, def.dur));
  }

  /** Celebrations that arrive together are played one after another. */
  function jingle(cue: CueName, delay: number, rate = 1): void {
    if (!live()) return;
    const now = graph!.ctx.currentTime;
    const at = Math.min(now + 2.6, Math.max(now + delay, nextJingle));
    nextJingle = at + 0.5;
    play(cue, { at, rate });
  }

  // ---------- Music ----------

  /** Step the music back for a moment so a big sound has room. */
  function duck(seconds: number, level: number, delay = 0): void {
    if (!graph) return;
    const now = graph.ctx.currentTime;
    let until = now + delay + seconds;
    // A shorter duck only matters when it digs deeper; a deeper one in progress is kept.
    const active = now < duckUntil;
    if (active && until < duckUntil && level >= duckLevel) return;
    if (active) {
      until = Math.max(until, duckUntil);
      level = Math.min(level, duckLevel);
    }
    duckUntil = until;
    duckLevel = level;
    const g = graph.duck.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(level, now + delay, 0.07);
    g.setTargetAtTime(1, until, 0.55);
  }

  function playNote(n: Note): void {
    const { ctx, strips } = graph!;
    if (band.length >= MAX_MUSIC_VOICES) return;
    const inst = INSTRUMENTS[n.inst];
    const zone = zoneFor(n.inst, n.midi);
    const buf = sample(n.inst, zone);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const rate = Math.pow(2, (n.midi - zone) / 12);
    src.playbackRate.value = rate;
    const gain = ctx.createGain();
    const g = gain.gain;
    const at = Math.max(n.at, ctx.currentTime);
    let end: number;
    if (inst.loop) {
      src.loop = true;
      const attack = Math.min(inst.attack, n.dur * 0.6);
      g.setValueAtTime(0, at);
      g.linearRampToValueAtTime(n.vel, at + attack);
      g.setValueAtTime(n.vel, at + n.dur);
      g.setTargetAtTime(0, at + n.dur, inst.release / 2);
      end = at + n.dur + inst.release * 3;
    } else {
      end = at + buf.duration / rate;
      g.setValueAtTime(n.vel, at);
      if (inst.release > 0 && at + n.dur < end) {
        g.setTargetAtTime(0, at + n.dur, inst.release / 2);
        end = Math.min(end, at + n.dur + inst.release * 3);
      }
    }
    src.connect(gain);
    gain.connect(strips[n.inst]);
    const voice: MusicVoice = { src, gain, startAt: at, endAt: end };
    band.push(voice);
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
      const i = band.indexOf(voice);
      if (i >= 0) band.splice(i, 1);
    };
    src.start(at);
    src.stop(end);
  }

  /** Let go of every music voice still sounding at `at`. */
  function cutMusic(at: number, fade: number): void {
    if (!graph) return;
    const now = graph.ctx.currentTime;
    const from = Math.max(at, now);
    for (const v of [...band]) {
      try {
        if (v.startAt >= from - 0.001 || graph.ctx.state !== 'running' || fade <= 0) {
          v.src.stop();
          v.src.disconnect();
          v.gain.disconnect();
          band.splice(band.indexOf(v), 1);
          continue;
        }
        if (v.endAt <= from) continue;
        const g = v.gain.gain as AudioParam & { cancelAndHoldAtTime?: (t: number) => void };
        if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(from);
        else g.cancelScheduledValues(from);
        g.setTargetAtTime(0, from, fade / 4);
        v.endAt = Math.min(v.endAt, from + fade);
        v.src.stop(v.endAt);
      } catch {
        // A voice that already ended needs nothing.
      }
    }
  }

  function stopMusic(fade: number): void {
    cutMusic(graph?.ctx.currentTime ?? 0, fade);
    arranger.reset();
  }

  function setFever(on: boolean): void {
    fever = on;
    const from = graph ? graph.ctx.currentTime + 0.08 : 0;
    const at = arranger.setFever(on, from);
    cutMusic(at, 0.25);
  }

  // ---------- Scheduler: music and re-cut tension ----------

  const musicWanted = (): boolean => music && musicLevel > 0;

  function syncTimer(): void {
    const wanted = !!graph && !muted && !hidden && (musicWanted() || recutUntil > 0);
    if (wanted && timer === null) {
      timer = setInterval(tick, TICK_MS);
      tick();
    } else if (!wanted && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  }

  function tick(): void {
    try {
      if (!graph || graph.ctx.state !== 'running' || muted || hidden) return;
      const now = graph.ctx.currentTime;
      if (recutUntil > 0) {
        if (now > recutUntil) {
          recutUntil = 0;
          syncTimer();
        } else {
          while (recutNext < now + LOOKAHEAD) {
            play('recutTick', { at: Math.max(now, recutNext), rate: 1 + (0.42 - recutGap) * 0.9 });
            recutNext = Math.max(now, recutNext) + recutGap;
            recutGap = Math.max(0.19, recutGap * 0.93);
          }
        }
      }
      if (musicWanted() && bandReady && now >= musicHold) {
        prune();
        for (const n of arranger.schedule(now, now + LOOKAHEAD)) playNote(n);
      }
    } catch {
      // Never let the scheduler throw.
    }
  }

  function stopRecut(): void {
    recutUntil = 0;
    for (const v of voices.filter((x) => x.cue === 'recutTick')) kill(v);
    syncTimer();
  }

  // ---------- Haptics ----------

  function buzz(pattern: number | number[] | undefined): void {
    if (!pattern || !haptics || !gestured || hidden) return;
    try {
      const nav = typeof navigator === 'undefined' ? undefined : navigator;
      if (!nav || typeof nav.vibrate !== 'function') return;
      // Chrome refuses (and logs) vibration before a real activation.
      const activation = (nav as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
      if (activation && !activation.hasBeenActive) return;
      const now = Date.now();
      if (now - lastBuzz < 60) return;
      lastBuzz = now;
      nav.vibrate(pattern);
    } catch {
      // Sandboxed frames may forbid it.
    }
  }

  // ---------- Events ----------

  /** Tapping something unaffordable again and again gets quieter, not louder. */
  function denied(): void {
    const now = graph?.ctx.currentTime ?? 0;
    const again = now - deniedAt < 2.5;
    deniedAt = now;
    play('denied', { vol: again ? 0.55 : 1 });
    if (!again) buzz([12, 50, 12]);
  }

  function route(e: GameEvent): void {
    switch (e.type) {
      case 'spawn': {
        const g = e.geode;
        arranger.setPlace(g.tier);
        goldenOnBench = g.isGolden;
        benchTrait = g.trait ?? null;
        if (benchTrait) play(TRAIT_SPAWN[benchTrait], { delay: 0.34, vol: fever ? 0.6 : 1 });
        const soft = fever ? 0.6 : 1;
        if (g.isMega) play('megaThud', { delay: 0.13 });
        else play('thud', { delay: 0.12, vol: soft });
        if (g.isGolden) {
          jingle('spawnGold', 0.28);
          buzz([15, 40, 15, 40, 30]);
        } else {
          const cue = SPAWN_CUE[g.rarity];
          if (cue) play(cue, { delay: 0.3, vol: fever ? 0.6 : 1 });
        }
        break;
      }
      case 'swing':
        if (!e.isAuto) play('whoosh');
        break;
      case 'buddy-chip':
        // Climbs a little as the chips add up; silent under a rare moment.
        if (graph && graph.ctx.currentTime >= fanfareUntil) {
          play('buddyChip', { rate: 1 + 0.22 * Math.min(1, e.chips / Math.max(1, e.max)) });
        }
        break;
      case 'impact': {
        if (e.isAuto) break; // buddies only chip, and that has its own event
        const final = e.hit >= e.hitsNeeded;
        if (e.grade === 'MISS') {
          play('miss');
          buzz(8);
        } else if (e.grade === 'GOOD') {
          play('good');
          buzz(14);
        } else if (e.grade === 'PERFECT') {
          play('perfect', { vol: fever ? 0.85 : 1 });
          buzz(24);
        } else {
          play('jackpot');
          buzz([25, 45, 45]);
        }
        if (!final) {
          if (benchTrait === 'armored') {
            play('armorBreak', { delay: 0.015 });
            buzz([30, 30, 40]);
          } else play('megaHit', { rate: 1 + 0.13 * (e.hit - 1) });
        }
        if ((e.grade === 'PERFECT' || e.grade === 'JACKPOT') && e.streak > 0) {
          // Past the top of the ladder the note stays, but steps back.
          play(LADDER[Math.min(LADDER.length, e.streak) - 1]!, { delay: 0.07, vol: e.streak > LADDER.length ? 0.6 : 1 });
        }
        break;
      }
      case 'split': {
        const r = e.result;
        if (r.isAuto) break;
        // Three layers, each from its own rotation and at its own moment: stone, crystal, pebbles.
        play(r.isMega ? 'splitBig' : 'splitStone', { delay: 0.02 + Math.random() * 0.015 });
        play(goldenOnBench ? 'splitGold' : SPLIT_CUE[r.rarity], {
          delay: 0.09 + Math.random() * 0.04, vol: fever ? 0.75 : 1,
        });
        play('splitTail', { delay: 0.2 + Math.random() * 0.14, vol: fever ? 0.6 : 1 });
        // What the special rock does when it opens.
        if (r.trait === 'volatile') {
          if (r.grade === 'MISS') play('volatileFizz', { delay: 0.14 });
          else if (r.grade !== 'GOOD') {
            play('volatileBlast', { delay: 0.04 });
            buzz([30, 30, 70]);
          }
        } else if (r.trait === 'studded') {
          if (r.grade !== 'MISS') play('studdedBurst', { delay: 0.22 });
        } else if (r.trait === 'twin') play('twinSplit', { delay: 0.3 });
        if (goldenOnBench || r.isMega) buzz([30, 40, 30, 40, 60]);
        break;
      }
      case 'payout':
        // A dial that timed out sells without a result event: end the ticking.
        if (recutUntil > 0 && (e.source === 'sell' || e.source === 'recut')) stopRecut();
        if (e.source === 'sell') play('sell');
        else if (e.source === 'secret' && e.gems > 0) play('gemSpark', { delay: 0.45 });
        break;
      case 'recut-offer':
        play('recutOffer', { delay: 0.6 });
        break;
      case 'recut-start':
        if (graph) {
          recutUntil = graph.ctx.currentTime + RECUT_TIMEOUT;
          recutNext = graph.ctx.currentTime + 0.08;
          recutGap = 0.42;
          play('equipHammer', { vol: 0.6 });
          duck(2.5, 0.5);
          syncTimer();
        }
        break;
      case 'recut-result':
        stopRecut();
        play(e.success ? 'recutWin' : 'recutFail');
        buzz(e.success ? [20, 40, 20, 40, 50] : 20);
        break;
      case 'fever-start':
        setFever(true);
        jingle('feverStart', 0.05);
        buzz([40, 40, 40, 40, 60]);
        break;
      case 'fever-end':
        setFever(false);
        play('feverEnd');
        break;
      case 'streak-saved':
        play('streakSaved', { delay: 0.12 });
        break;
      case 'streak-lost':
        if (e.from >= 2) play('streakLost', { delay: 0.16 });
        break;
      case 'upgrade': {
        const cue: CueName = e.kind === 'hammer' ? 'upHammer' : e.kind === 'luck' ? 'upLuck' : 'upChisel';
        const now = graph?.ctx.currentTime ?? 0;
        upgradeRun = now - upgradeAt < 1.6 ? upgradeRun + 1 : 0;
        upgradeAt = now;
        play(cue, { rate: Math.pow(2, UPGRADE_STEPS[upgradeRun % UPGRADE_STEPS.length]! / 12) });
        buzz(18);
        break;
      }
      case 'milestone':
        jingle('milestone', 0.4);
        buzz([20, 50, 20, 50, 45]);
        break;
      case 'hammer-evolve':
        jingle('hammerEvolve', 0.35);
        break;
      case 'unlock-tier':
        jingle('unlockTier', 0.05);
        buzz([30, 50, 50]);
        break;
      case 'select-tier':
        arranger.setPlace(e.tier);
        play('selectTier');
        break;
      case 'buy-hammer':
        // the fanfare plays when the forging scene reveals the hammer (ui 'forge')
        buzz([20, 40, 40]);
        break;
      case 'equip-hammer': {
        // Buying a hammer equips it too; the purchase fanfare covers both.
        const bought = lastStart.get('buyHammer');
        if (!graph || bought === undefined || graph.ctx.currentTime - bought > 0.3) play('equipHammer');
        break;
      }
      case 'star-up':
        jingle('starUp', 0.4);
        break;
      case 'level-up':
        jingle('levelUp', 0.5);
        buzz([20, 60, 35]);
        break;
      case 'level-reward':
        play('levelReward');
        buzz([15, 40, 30]);
        break;
      case 'era-up':
        jingle('eraUp', 0.7);
        break;
      case 'new-crystal':
        jingle(CRYSTAL_CUE[getCrystal(e.crystalId).rarity], 0.6);
        break;
      case 'shelf-complete':
        jingle('shelfComplete', 0.6);
        break;
      case 'shelf-claim':
        play('shelfClaim');
        break;
      case 'goal-progress':
        play('goalTick', { delay: 0.45 });
        break;
      case 'goal-done':
        jingle('goalDone', 0.6);
        break;
      case 'goal-claimed':
        play('goalClaim');
        buzz(18);
        break;
      case 'chest-ready':
        jingle('chestReady', 0.7);
        break;
      case 'chest-opened':
        // The chest screen may already have played this through ui('chestOpen').
        play('chestOpen');
        buzz([20, 30, 25, 30, 55]);
        break;
      case 'daily-ready':
        jingle('dailyReady', 0.5);
        break;
      case 'daily-claimed':
        play('dailyClaim');
        buzz([15, 40, 30]);
        break;
      case 'boost-start':
        jingle('boostStart', 0.3);
        break;
      case 'boost-end':
        play('boostEnd', { delay: 0.3 });
        break;
      case 'prestige':
        setFever(false);
        stopRecut();
        jingle('prestige', 0);
        break;
      case 'secret':
        play(e.id === 'cat' ? 'catPurr' : e.id === 'lamp' ? 'lampClink' : e.id === 'window' ? 'butterfly' : 'gearSpin');
        break;
      case 'denied':
        denied();
        break;
      case 'skill-learned':
        play('skillLearn');
        buzz(18);
        break;
      case 'skills-reset':
        play('skillsReset');
        break;
      case 'hammer-mastery':
        jingle('masteryUp', 0.7);
        buzz([20, 50, 35]);
        break;
      case 'crystal-star':
        jingle('crystalStar', 0.9, Math.pow(2, STAR_STEPS[Math.min(2, Math.max(0, e.stars - 1))]! / 12));
        break;
      case 'mastery-star':
        jingle('masteryStar', 0.6);
        buzz([20, 60, 20, 60, 45]);
        break;
      case 'reset':
        setFever(false);
        nextJingle = 0;
        fanfareUntil = 0;
        specificAt = -10;
        goldenOnBench = false;
        benchTrait = null;
        stopRecut();
        stopAll();
        play('reset');
        break;
      default:
        break; // options arrive through setOptions.
    }
  }

  function onVisibility(doc: Document): void {
    try {
      hidden = doc.visibilityState === 'hidden';
      if (hidden) {
        stopAll(0);
        stopMusic(0);
        nextJingle = 0;
        syncTimer();
        if (graph && graph.ctx.state === 'running') void graph.ctx.suspend().catch(() => {});
      } else if (graph) {
        resumeAskedAt = Date.now();
        void Promise.resolve(graph.ctx.resume()).then(syncTimer, () => {});
        syncTimer();
      }
    } catch {
      // Ignore: the next gesture will resume.
    }
  }

  function setGain(node: GainNode | undefined, value: number): void {
    if (!node || !graph) return;
    const now = graph.ctx.currentTime;
    node.gain.cancelScheduledValues(now);
    node.gain.setTargetAtTime(value, now, 0.03);
  }

  return {
    install(target: Window): void {
      if (installed) return;
      installed = true;
      try {
        // pointerdown and keydown create the context. Touch browsers only count the
        // release as a user activation, so resume again on the way up.
        for (const type of ['pointerdown', 'keydown', 'pointerup', 'touchend', 'click']) {
          target.addEventListener(type, unlock, { capture: true, passive: true });
        }
        const doc = target.document;
        if (doc) {
          hidden = doc.visibilityState === 'hidden';
          doc.addEventListener('visibilitychange', () => onVisibility(doc));
        }
        // After this turn, so the scene and the saved place are known: the first piece goes first.
        setTimeout(() => {
          if (music && musicLevel > 0 && !muted) arranger.preload();
          prewarm();
        }, 0);
      } catch {
        // No DOM events: stay silent.
      }
    },

    handle(e: GameEvent): void {
      try {
        route(e);
      } catch {
        // Audio must never break the game loop.
      }
    },

    setOptions(nextMuted: boolean, nextMusic: boolean): void {
      const musicOff = music && !nextMusic;
      const muteOn = !muted && nextMuted;
      muted = nextMuted;
      music = nextMusic;
      try {
        if (graph) {
          setGain(graph.master, muted ? 0 : MASTER_GAIN);
          if (muteOn) {
            stopAll(0.03);
            stopMusic(0.05);
            nextJingle = 0;
          } else if (musicOff) {
            stopMusic(0.3);
          }
        }
        syncTimer();
      } catch {
        // Options are still remembered for when audio becomes available.
      }
    },

    setVolumes(nextMusic: number, nextSfx: number): void {
      const silenced = musicLevel > 0 && clamp01(nextMusic) === 0;
      musicLevel = clamp01(nextMusic);
      sfxLevel = clamp01(nextSfx);
      try {
        setGain(graph?.musicVol, curve(musicLevel) * MUSIC_GAIN);
        setGain(graph?.sfxVol, curve(sfxLevel) * SFX_GAIN);
        if (silenced) stopMusic(0.1);
        if (sfxLevel === 0) stopAll(0.03);
        syncTimer();
      } catch {
        // Levels are applied when the context exists.
      }
    },

    setHaptics(on: boolean): void {
      haptics = on;
      try {
        if (!on && gestured && typeof navigator !== 'undefined') navigator.vibrate?.(0);
      } catch {
        // Ignore.
      }
    },

    setScene(scene: Scene): void {
      try {
        if (scene === arranger.scene) return;
        if (scene === 'dig') library.load('mine');
        if (graph) {
          cutMusic(graph.ctx.currentTime, 0.9);
          musicHold = graph.ctx.currentTime + 0.5;
        }
        if (scene === 'title') fever = false;
        arranger.setScene(scene);
      } catch {
        // Ignore.
      }
    },

    ui(kind: UiSound): void {
      try {
        buzz(UI_BUZZ[kind]);
        // Takes for a part of the game are fetched when it is first heard from.
        if (kind.startsWith('mine')) library.load('mine');
        else if (kind.startsWith('vault')) library.load('vault');
        if (!graph) return;
        // Claim screens borrow the chest sound; skip it when that claim has its own fanfare.
        if (kind === 'chestOpen') {
          const now = graph.ctx.currentTime;
          if (OWN_FANFARE.some((c) => now - (lastStart.get(c) ?? -10) < 0.4)) return;
        }
        if (kind === 'denied') {
          denied();
          return;
        }
        let rate = 1;
        if (kind === 'reward') {
          const now = graph.ctx.currentTime;
          rewardRun = now - rewardAt < 1.8 ? rewardRun + 1 : 0;
          rewardAt = now;
          rate = Math.pow(2, REWARD_STEPS[Math.min(rewardRun, REWARD_STEPS.length - 1)]! / 12);
        }
        play(UI_CUE[kind], { rate });
      } catch {
        // Ignore.
      }
    },

    pickup(kind: 'coin' | 'gem'): void {
      try {
        if (!live()) return;
        const now = graph!.ctx.currentTime;
        const gap = now - lastPickup;
        // A fountain is a short rising flourish, not one tick for every icon that lands.
        if (gap > 0.35) pickupRun.coin = pickupRun.gem = 0;
        const run = pickupRun[kind];
        if (run >= PICKUP_NOTES[kind] || gap < 0.05) {
          if (gap <= 0.35) lastPickup = now;
          return;
        }
        if (now - lastKind[kind] < PICKUP_GAP[kind]) return;
        pickupRun[kind] = run + 1;
        lastPickup = now;
        lastKind[kind] = now;
        const steps = PICKUP_STEPS[kind];
        play(kind, {
          rate: Math.pow(2, steps[run % steps.length]! / 12),
          vol: now < fanfareUntil ? UNDER_FANFARE : 1,
        });
      } catch {
        // Ignore.
      }
    },

    status() {
      prune();
      return { state: graph ? graph.ctx.state : ('none' as const), voices: voices.length + band.length };
    },
  };
}
