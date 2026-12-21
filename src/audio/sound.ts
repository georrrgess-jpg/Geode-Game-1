/**
 * Procedural Web Audio for GEODE CRACK.
 * Graph: voices -> buses (+ a small room reverb) -> compressor -> master -> destination.
 */
import { getCrystal } from '../data/catalog';
import { RECUT_TIMEOUT } from '../game/balance';
import type { GameEvent, Rarity, SoundSystem, UiSound } from '../shared/types';
import { CUES, renderCue, type BusName, type CueDef, type CueName } from './cues';
import { MusicBox } from './music';
import { RENDER_RATE } from './synth';

export const MAX_VOICES = 14;
const MUSIC_VOICES = 6;
const PICKUP_VOICES = 4;
const MASTER_GAIN = 0.75;
/** The music box sits well underneath the effects. */
const MUSIC_GAIN = 0.5;
const TICK_MS = 100;
const LOOKAHEAD = 0.3;

const BUS_SEND: Record<BusName, number> = { perc: 0.14, chime: 0.3, ui: 0.05, music: 0.42 };

const UI_CUE: Record<UiSound, CueName> = {
  tap: 'uiTap', open: 'uiOpen', close: 'uiClose', denied: 'denied',
  claim: 'claim', buy: 'buy', celebrate: 'celebrate', tick: 'uiTick',
};
const CRYSTAL_CUE: Record<Rarity, CueName> = {
  COMMON: 'crystalCommon', RARE: 'crystalRare', EPIC: 'crystalEpic', MYTHIC: 'crystalMythic',
};
const TEASER_RATE: Record<Rarity, number> = { COMMON: 1, RARE: 1, EPIC: 1.122, MYTHIC: 1.335 };
const LADDER: CueName[] = ['ladder0', 'ladder1', 'ladder2', 'ladder3', 'ladder4', 'ladder5'];
/** Minimum gap between two starts of the same cue (seconds). */
const COOLDOWN: Partial<Record<CueName, number>> = {
  denied: 0.2, uiTap: 0.04, uiTick: 0.05, thud: 0.08, chiselTick: 0.12, claim: 0.15, buy: 0.1, celebrate: 0.4,
};

interface Voice {
  cue: CueName;
  src: AudioBufferSourceNode;
  gain: GainNode;
  prio: number;
  startAt: number;
  endAt: number;
}

interface Graph {
  ctx: AudioContext;
  buses: Record<BusName, GainNode>;
  master: GainNode;
}

interface PlayOpts {
  delay?: number;
  at?: number;
  rate?: number;
  vol?: number;
}

export function createSound(): SoundSystem {
  let graph: Graph | null = null;
  let installed = false;
  let muted = false;
  let music = true;
  let hidden = false;
  let fever = false;
  let resumeAskedAt = -1e9;
  let timer: ReturnType<typeof setInterval> | null = null;
  let recutUntil = 0;
  let recutNext = 0;
  let recutGap = 0.42;
  let nextJingle = 0;
  let lastPickup = -1;
  const lastKind = { coin: -1, gem: -1 };
  let coinRun = 0;
  const voices: Voice[] = [];
  const lastStart = new Map<CueName, number>();
  const cache = new Map<string, AudioBuffer>();
  const musicBox = new MusicBox();

  // ---------- Context ----------

  function build(): Graph | null {
    const w = typeof window === 'undefined' ? undefined : (window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    });
    const Ctor = w?.AudioContext ?? w?.webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor();

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.22;
    const master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_GAIN;
    comp.connect(master);
    master.connect(ctx.destination);

    // A short, dark room tail: warmth without wash.
    let reverb: ConvolverNode | null = null;
    try {
      const length = Math.floor(ctx.sampleRate * 1.1);
      const ir = ctx.createBuffer(2, length, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c);
        let low = 0;
        for (let i = 0; i < length; i++) {
          const t = i / length;
          low += 0.45 * (Math.random() * 2 - 1 - low);
          d[i] = low * Math.pow(1 - t, 3) * (i < 240 ? i / 240 : 1);
        }
      }
      reverb = ctx.createConvolver();
      reverb.buffer = ir;
      const wet = ctx.createGain();
      wet.gain.value = 0.8;
      reverb.connect(wet);
      wet.connect(comp);
    } catch {
      reverb = null;
    }

    const bus = (name: BusName): GainNode => {
      const g = ctx.createGain();
      if (name === 'music') g.gain.value = MUSIC_GAIN;
      g.connect(comp);
      if (reverb) {
        const send = ctx.createGain();
        send.gain.value = BUS_SEND[name];
        g.connect(send);
        send.connect(reverb);
      }
      return g;
    };
    return { ctx, master, buses: { perc: bus('perc'), chime: bus('chime'), ui: bus('ui'), music: bus('music') } };
  }

  /** Called from a user gesture: create the context and ask it to run. */
  function unlock(): void {
    try {
      if (hidden) return;
      const first = !graph;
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
      if (first) prewarm();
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

  function buffer(name: CueName, variant: number): AudioBuffer {
    const key = `${name}:${variant}`;
    let buf = cache.get(key);
    if (!buf) {
      const data = renderCue(name, variant);
      buf = graph!.ctx.createBuffer(1, data.length, RENDER_RATE);
      buf.getChannelData(0).set(data);
      cache.set(key, buf);
    }
    return buf;
  }

  /** Render the remaining cues in small slices so the first use never stutters. */
  function prewarm(): void {
    const queue: Array<[CueName, number]> = [];
    for (const name of Object.keys(CUES) as CueName[]) {
      const def: CueDef = CUES[name];
      for (let v = 0; v < (def.variants ?? 1); v++) queue.push([name, v]);
    }
    const step = (): void => {
      try {
        const start = Date.now();
        while (queue.length && Date.now() - start < 6) buffer(...queue.shift()!);
        if (queue.length) setTimeout(step, 30);
      } catch {
        // Rendering on demand still works.
      }
    };
    setTimeout(step, 60);
  }

  // ---------- Voices ----------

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
  }

  /** Make room for a voice of the given priority, or report that there is none. */
  function claimSlot(cue: CueName, prio: number): boolean {
    prune();
    const bus = CUES[cue].bus;
    if (bus === 'music') {
      if (voices.filter((v) => v.prio === 0).length >= MUSIC_VOICES) return false;
    } else if (cue === 'coin' || cue === 'gem') {
      const same = voices.filter((v) => v.cue === 'coin' || v.cue === 'gem');
      if (same.length >= PICKUP_VOICES) kill(same[0]!);
    }
    if (voices.length < MAX_VOICES) return true;
    let victim: Voice | null = null;
    for (const v of voices) {
      if (!victim || v.prio < victim.prio || (v.prio === victim.prio && v.startAt < victim.startAt)) victim = v;
    }
    if (!victim || victim.prio > prio || prio === 0) return false;
    kill(victim);
    return true;
  }

  function play(cue: CueName, opts: PlayOpts = {}): void {
    if (!live()) return;
    const { ctx, buses } = graph!;
    const def: CueDef = CUES[cue];
    const at = opts.at ?? ctx.currentTime + (opts.delay ?? 0);
    const gap = COOLDOWN[cue] ?? 0.025;
    if (def.prio > 0) {
      const last = lastStart.get(cue);
      if (last !== undefined && Math.abs(at - last) < gap) return;
    }
    if (!claimSlot(cue, def.prio)) return;
    lastStart.set(cue, at);
    const variants = def.variants ?? 1;
    const buf = buffer(cue, variants > 1 ? Math.floor(Math.random() * variants) : 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    let rate = opts.rate ?? 1;
    if (variants > 1) rate *= 0.975 + Math.random() * 0.05;
    src.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = opts.vol ?? 1;
    src.connect(gain);
    gain.connect(buses[def.bus]);
    const voice: Voice = { cue, src, gain, prio: def.prio, startAt: at, endAt: at + buf.duration / rate };
    voices.push(voice);
    src.onended = () => release(voice);
    src.start(at);
    src.stop(voice.endAt + 0.02);
  }

  /** Celebrations that arrive together are played one after another. */
  function jingle(cue: CueName, delay: number): void {
    if (!live()) return;
    const now = graph!.ctx.currentTime;
    const at = Math.min(now + 2.4, Math.max(now + delay, nextJingle));
    nextJingle = at + 0.38;
    play(cue, { at });
  }

  // ---------- Scheduler: music box and re-cut tension ----------

  function syncTimer(): void {
    const wanted = !!graph && !muted && !hidden && (music || recutUntil > 0);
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
      if (music) {
        for (const n of musicBox.schedule(now, now + LOOKAHEAD, fever)) {
          play(n.cue, { at: n.at, rate: n.rate, vol: n.vol });
        }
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

  function stopMusic(fade: number): void {
    for (const v of voices.filter((x) => x.prio === 0)) kill(v, fade);
    musicBox.reset();
  }

  // ---------- Events ----------

  function route(e: GameEvent): void {
    switch (e.type) {
      case 'spawn': {
        const g = e.geode;
        if (g.isMega) play('megaThud', { delay: 0.13 });
        else play('thud', { delay: 0.12, vol: fever ? 0.6 : 1 });
        if (g.isTeaser) play('teaser', { delay: 0.34, rate: TEASER_RATE[g.rarity] });
        break;
      }
      case 'swing':
        if (!e.isAuto) play('whoosh');
        break;
      case 'impact': {
        if (e.isAuto) {
          play('chiselTick');
          break;
        }
        const final = e.hit >= e.hitsNeeded;
        if (e.grade === 'MISS') play('miss');
        else if (e.grade === 'GOOD') play('good');
        else if (e.grade === 'PERFECT') play('perfect', { vol: fever ? 0.85 : 1 });
        else play('jackpot');
        if (!final) play('megaHit', { rate: 1 + 0.13 * (e.hit - 1) });
        if ((e.grade === 'PERFECT' || e.grade === 'JACKPOT') && e.streak > 0) {
          play(LADDER[Math.min(LADDER.length, e.streak) - 1]!, { delay: 0.07 });
        }
        break;
      }
      case 'split': {
        const r = e.result;
        if (r.isAuto) play('splitStone', { delay: 0.02, vol: 0.22 });
        else {
          play(r.isMega ? 'splitBig' : 'splitStone', { delay: 0.03 });
          if (r.rarity !== 'COMMON' && !r.isNewCrystal) play('rareGlint', { delay: 0.18 });
        }
        break;
      }
      case 'payout':
        // A dial that timed out sells without a result event: end the ticking.
        if (recutUntil > 0 && (e.source === 'sell' || e.source === 'recut')) stopRecut();
        if (e.source === 'sell') play('sell');
        else if (e.source === 'offline') play('offline');
        else if (e.source === 'secret' && e.gems > 0) play('gemSpark', { delay: 0.45 });
        break;
      case 'recut-offer':
        play('recutOffer', { delay: 0.45 });
        break;
      case 'recut-start':
        if (graph) {
          recutUntil = graph.ctx.currentTime + RECUT_TIMEOUT;
          recutNext = graph.ctx.currentTime + 0.08;
          recutGap = 0.42;
          play('equipHammer', { vol: 0.6 });
          syncTimer();
        }
        break;
      case 'recut-result':
        stopRecut();
        play(e.success ? 'recutWin' : 'recutFail');
        break;
      case 'fever-start':
        fever = true;
        jingle('feverStart', 0.12);
        break;
      case 'fever-end':
        fever = false;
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
        play(cue, { rate: 1 + Math.min(0.14, e.level * 0.005) });
        break;
      }
      case 'hammer-evolve':
        jingle('hammerEvolve', 0.35);
        break;
      case 'unlock-tier':
        jingle('unlockTier', 0.05);
        break;
      case 'select-tier':
        play('selectTier');
        break;
      case 'buy-hammer':
        jingle('buyHammer', 0);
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
        break;
      case 'era-up':
        jingle('eraUp', 0.7);
        break;
      case 'new-crystal':
        jingle(CRYSTAL_CUE[getCrystal(e.crystalId).rarity], 0.22);
        break;
      case 'shelf-complete':
        jingle('shelfComplete', 0.6);
        break;
      case 'shelf-claim':
        play('shelfClaim');
        break;
      case 'prestige':
        fever = false;
        stopRecut();
        jingle('prestige', 0);
        break;
      case 'secret':
        play(e.id === 'cat' ? 'catPurr' : e.id === 'lamp' ? 'lampClink' : e.id === 'window' ? 'butterfly' : 'gearSpin');
        break;
      case 'denied':
        play('denied');
        break;
      case 'reset':
        fever = false;
        nextJingle = 0;
        stopRecut();
        stopAll();
        musicBox.reset();
        play('reset');
        break;
      default:
        break; // offline-ready waits for the claim; options arrive through setOptions.
    }
  }

  function onVisibility(doc: Document): void {
    try {
      hidden = doc.visibilityState === 'hidden';
      if (hidden) {
        stopAll(0);
        musicBox.reset();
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
          const now = graph.ctx.currentTime;
          graph.master.gain.cancelScheduledValues(now);
          graph.master.gain.setTargetAtTime(muted ? 0 : MASTER_GAIN, now, 0.012);
          if (muteOn) {
            stopAll(0.03);
            musicBox.reset();
            nextJingle = 0;
          } else if (musicOff) {
            stopMusic(0.25);
          }
        }
        syncTimer();
      } catch {
        // Options are still remembered for when audio becomes available.
      }
    },

    ui(kind: UiSound): void {
      try {
        play(UI_CUE[kind]);
      } catch {
        // Ignore.
      }
    },

    pickup(kind: 'coin' | 'gem'): void {
      try {
        if (!live()) return;
        const now = graph!.ctx.currentTime;
        const gap = now - lastPickup;
        if (gap < 0.036 || now - lastKind[kind] < (kind === 'coin' ? 0.048 : 0.085)) return;
        // A fountain of coins climbs the scale, then starts over.
        coinRun = gap > 0.35 ? 0 : coinRun + 1;
        lastPickup = now;
        lastKind[kind] = now;
        const steps = [0, 2, 4, 7, 9, 12];
        const semi = steps[kind === 'coin' ? coinRun % steps.length : coinRun % 3]!;
        play(kind, { rate: Math.pow(2, (kind === 'coin' ? semi - 5 : semi) / 12), vol: 0.85 + Math.random() * 0.15 });
      } catch {
        // Ignore.
      }
    },

    status() {
      prune();
      return { state: graph ? graph.ctx.state : ('none' as const), voices: voices.length };
    },
  };
}
