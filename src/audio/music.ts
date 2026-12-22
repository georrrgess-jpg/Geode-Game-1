/**
 * The soundtrack player. Four composed pieces (music/compose.py, rendered by music/render.py)
 * are decoded on demand and looped through Web Audio: the title theme, two workshop themes that
 * take turns, and the Gold Fever piece. Changes crossfade, and each theme remembers its place
 * through fever, pauses and the music switch. The eight places (`setPlace`, see score.ts) each
 * order the workshop themes and quiet interludes their own way, colour the room and add a
 * sparse synthesised layer on the recording's chords. If decoding ever fails, the synthesised band in
 * score.ts takes over: `schedule` then returns its notes for the caller to play.
 *
 * The caller owns volume, ducking and mute (the node passed to `attach` and what follows it),
 * calls `schedule` on a short timer while music is wanted and `reset` when it is not.
 */
import { LOOP_START, TRACKS, type TrackId } from '../assets/music/tracks';
import { INSTRUMENTS, renderInstrument, zoneFor, type InstrumentName } from './instruments';
import {
  layerNotes, PLACES, REST, SynthArranger, type Motif, type Note, type Place, type Scene,
} from './score';
import { RENDER_RATE } from './synth';

export type { Note, Scene };

/** Decoding at the files' own rate keeps the buffers a third smaller. */
const DECODE_RATE = 32000;
type PieceId = TrackId | 'rest';
const REST_BARS = REST.chart.split('|').length;
/** Length of an interlude in seconds. */
const REST_LOOP = (REST_BARS * REST.meter * 60) / REST.bpm;
/** Level of each place's synthesised layer against the recordings, evened out by ear-weight. */
const LAYER: Record<Motif, number> = {
  drops: 1.1, drone: 0.7, strum: 2.2, glass: 1.6, frost: 0.65, embers: 1.2, court: 1.55, stars: 0.65,
};
/** Crossfade lengths in seconds. */
const FADE = { resume: 1.2, scene: 1.8, rotate: 4.5, toFever: 0.8, fromFever: 2, stop: 0.25 };

interface Deck {
  id: PieceId;
  /** Null during an interlude, which is all synthesised. */
  src: AudioBufferSourceNode | null;
  gain: GainNode;
  startAt: number;
  /** Position in the loop at `startAt`. */
  offset: number;
  /** When its time towards the current turn started counting. */
  since: number;
  /** Next beat of the piece the place layer has to write. */
  beat: number;
}

/** Tone, hall and echo that the workshop pieces are heard through. */
interface Room {
  input: GainNode;
  low: BiquadFilterNode;
  high: BiquadFilterNode;
  hall: GainNode;
  echo: GainNode;
  delay: DelayNode;
}

function hallImpulse(ctx: BaseAudioContext): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * 2.6);
  const ir = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // The tail darkens as it dies.
      low += (0.45 - 0.3 * t) * (Math.random() * 2 - 1 - low);
      d[i] = low * Math.pow(1 - t, 3) * Math.min(1, i / (ctx.sampleRate * 0.03));
    }
  }
  return ir;
}

function buildRoom(ctx: BaseAudioContext, out: AudioNode): Room {
  const input = ctx.createGain();
  const high = ctx.createBiquadFilter();
  high.type = 'highpass';
  high.Q.value = 0.5;
  high.frequency.value = 20;
  const low = ctx.createBiquadFilter();
  low.type = 'lowpass';
  low.Q.value = 0.5;
  low.frequency.value = 16000;
  input.connect(high);
  high.connect(low);
  low.connect(out);
  const hall = ctx.createGain();
  hall.gain.value = 0;
  const convolver = ctx.createConvolver();
  convolver.buffer = hallImpulse(ctx);
  low.connect(convolver);
  convolver.connect(hall);
  hall.connect(out);
  const delay = ctx.createDelay(2);
  const feedback = ctx.createGain();
  feedback.gain.value = 0.3;
  const echo = ctx.createGain();
  echo.gain.value = 0;
  low.connect(delay);
  delay.connect(feedback);
  feedback.connect(delay);
  delay.connect(echo);
  echo.connect(out);
  return { input, low, high, hall, echo, delay };
}

function bytes(url: string): Promise<ArrayBuffer> {
  // The build inlines the files; fetch() of a data URI may be blocked, atob never is.
  if (!url.startsWith('data:')) return fetch(url).then((r) => r.arrayBuffer());
  return new Promise((resolve) => {
    const text = atob(url.slice(url.indexOf(',') + 1));
    const out = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
    resolve(out.buffer);
  });
}

async function decode(ctx: BaseAudioContext, id: TrackId): Promise<AudioBuffer> {
  const data = await bytes(TRACKS[id].url);
  let decoder: BaseAudioContext = ctx;
  try {
    decoder = new OfflineAudioContext(2, 1, DECODE_RATE);
  } catch {
    // Some browsers refuse the low rate: the live context decodes instead, at its own.
  }
  const buffer = await new Promise<AudioBuffer>((resolve, reject) => {
    // Older Safari only knows the callback form.
    decoder.decodeAudioData(data, resolve, reject)?.catch(reject);
  });
  if (buffer.duration < LOOP_START + TRACKS[id].loop) throw new Error(`short track ${id}`);
  return buffer;
}

export class Arranger {
  scene: Scene = 'game';
  private fever = false;
  private ctx: BaseAudioContext | null = null;
  private out: AudioNode | null = null;
  private deck: Deck | null = null;
  /** Decoded tracks; null while one is being decoded. */
  private readonly buffers = new Map<TrackId, AudioBuffer | null>();
  private readonly positions = new Map<PieceId, number>();
  private failed = false;
  private room: Room | null = null;
  private place = 0;
  /** Which entry of the place's order is playing. */
  private step = 0;
  /** Turns taken so far: it varies the layer from one visit to the next. */
  private turn = 0;
  /** Seconds the current turn has been heard before this deck. */
  private heard = 0;
  private readonly samples = new Map<string, AudioBuffer>();
  private fadeIn = FADE.resume;
  private readonly synth: SynthArranger;

  constructor(rand: () => number = Math.random) {
    this.synth = new SynthArranger(rand);
  }

  /** Give the player its context and the node to play into. Call once per context. */
  attach(ctx: BaseAudioContext, out: AudioNode): void {
    this.ctx = ctx;
    this.out = out;
    this.deck = null;
    this.buffers.clear();
    this.samples.clear();
    try {
      this.room = buildRoom(ctx, out);
      this.colour(ctx.currentTime, 0.01);
    } catch {
      this.room = null; // plays dry
    }
    this.load(this.wanted());
  }

  /** The place (tier 1..8) the player is working in: order, room and layer follow it. */
  setPlace(tier: number): void {
    const place = Math.min(PLACES.length, Math.max(1, Math.round(tier) || 1)) - 1;
    if (place === this.place) return;
    this.place = place;
    this.step = 0;
    this.heard = 0;
    if (this.deck) this.deck.since = this.ctx!.currentTime;
    if (this.scene === 'game' && !this.fever) this.fadeIn = FADE.rotate;
    if (this.ctx) this.colour(this.ctx.currentTime, 4);
  }

  /** Stop (music off, muted or hidden); the next `schedule` picks up where this left off. */
  reset(): void {
    this.synth.reset();
    if (this.ctx) this.stop(this.ctx.currentTime, FADE.stop);
    this.fadeIn = FADE.resume;
  }

  setScene(scene: Scene): void {
    if (scene === this.scene) return;
    if (this.ctx) this.stop(this.ctx.currentTime, FADE.scene + 0.4);
    this.scene = scene;
    this.fever = false;
    this.fadeIn = FADE.scene;
    this.synth.setScene(scene);
    if (scene === 'title') this.positions.delete('title');
    if (this.ctx) this.load(this.wanted());
  }

  /**
   * Switch to or from the fever piece at `from`. Returns the moment the change happens, so the
   * caller can let go of synthesised voices there.
   */
  setFever(on: boolean, from: number): number {
    const at = this.synth.setFever(on, from);
    if (on === this.fever) return from;
    this.fever = on;
    this.positions.delete('fever');
    this.fadeIn = on ? FADE.toFever : FADE.fromFever;
    if (!this.ctx || this.failed) return at;
    // Only a playing soundtrack changes over now; a silent one waits for `schedule`.
    const id = this.wanted();
    if (this.deck && (id === 'rest' || this.buffers.get(id))) {
      this.stop(from, on ? FADE.toFever : FADE.fromFever);
      this.start(id, from);
    }
    return from;
  }

  get sectionId(): string {
    if (this.fever) return 'fever';
    return this.deck?.id ?? this.synth.sectionId;
  }

  /** Keep the right piece playing. Returns notes only when the synthesised band is standing in. */
  schedule(now: number, until: number): Note[] {
    if (!this.ctx || this.failed) return this.synth.schedule(now, until);
    const id = this.wanted();
    if (id !== 'rest' && !this.buffers.get(id)) {
      this.load(id);
    } else if (this.deck?.id !== id) {
      this.stop(now, this.fadeIn);
      this.start(id, now + 0.03);
    } else if (this.scene === 'game' && !this.fever) {
      this.load('fever'); // ready before it is needed
      this.takeTurns(now);
    }
    this.writeLayer(now, until);
    return [];
  }

  private get setting(): Place {
    return PLACES[this.place]!;
  }

  private wanted(): PieceId {
    if (this.fever) return 'fever';
    return this.scene === 'title' ? 'title' : this.setting.order[this.step]![0];
  }

  /** Move on along the place's order once the current turn has had its time. */
  private takeTurns(now: number): void {
    const deck = this.deck!;
    const { order } = this.setting;
    const [id, times] = order[this.step]!;
    const length = times * (id === 'rest' ? REST_LOOP : TRACKS[id].loop);
    const played = this.heard + now - deck.since;
    const after = (this.step + 1) % order.length;
    const next = order[after]![0];
    const soon = next === 'rest' ? order[(after + 1) % order.length]![0] : next;
    if (played > length - 20 && soon !== 'rest') this.load(soon);
    if (played < length - FADE.rotate / 2 || (next !== 'rest' && !this.buffers.get(next))) return;
    this.stop(now, FADE.rotate);
    this.step = after;
    this.turn++;
    this.heard = 0;
    if (next !== 'rest') this.positions.delete(next); // each turn starts from the top
    this.fadeIn = FADE.rotate;
    this.start(next, now);
  }

  /** Set the room for the place (title and fever bypass it). */
  private colour(at: number, seconds: number): void {
    const room = this.room;
    if (!room) return;
    const p = this.setting;
    const to = (param: AudioParam, value: number): void => {
      param.cancelScheduledValues(at);
      param.setTargetAtTime(value, at, seconds / 3);
    };
    to(room.low.frequency, p.lowpass);
    to(room.high.frequency, p.highpass);
    to(room.hall.gain, p.hall);
    to(room.echo.gain, p.echo);
    // Echo time follows the music's pulse (the bench plays at 88 to the minute, the grotto 100).
    to(room.delay.delayTime, (p.echoBeats * 60) / 94);
  }

  private sample(name: InstrumentName, zone: number): AudioBuffer {
    const key = `${name}:${zone}`;
    let buffer = this.samples.get(key);
    if (!buffer) {
      const data = renderInstrument(name, zone);
      buffer = this.ctx!.createBuffer(1, data.length, RENDER_RATE);
      buffer.getChannelData(0).set(data);
      this.samples.set(key, buffer);
    }
    return buffer;
  }

  /** The place's sparse notes, on the beat grid and chords of the piece that is playing. */
  private writeLayer(now: number, until: number): void {
    const deck = this.deck;
    if (!deck || (deck.id !== 'rest' && deck.id !== 'bench' && deck.id !== 'grotto')) return;
    const rest = deck.id === 'rest';
    const track = deck.id === 'rest' ? null : TRACKS[deck.id];
    const chart = (track ? track.chart : REST.chart).split('|');
    const meter = track ? track.meter : REST.meter;
    const loop = track ? track.loop : REST_LOOP;
    const beatLength = loop / (chart.length * meter);
    const position = (t: number): number => deck.offset + t - deck.startAt;
    // After a stalled timer, skip what was missed instead of playing it in a burst.
    deck.beat = Math.max(deck.beat, Math.ceil(position(now) / beatLength));
    for (; deck.beat * beatLength < position(until); deck.beat++) {
      const at = deck.startAt + deck.beat * beatLength - deck.offset;
      const bar = Math.floor(deck.beat / meter) % chart.length;
      const beat = deck.beat % meter;
      const names = chart[bar]!.split(' ');
      const chord = names[Math.floor((beat / meter) * names.length)]!;
      for (const n of layerNotes(this.setting.motif, chord, bar, beat, meter, this.turn, rest)) {
        this.pluck(deck.gain, n.inst, n.midi, at + n.late * beatLength, n.beats * beatLength, n.vel);
      }
    }
  }

  private pluck(out: AudioNode, name: InstrumentName, midi: number, at: number, length: number, vel: number): void {
    const ctx = this.ctx!;
    const inst = INSTRUMENTS[name];
    const zone = zoneFor(name, midi);
    const buffer = this.sample(name, zone);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = !!inst.loop;
    src.playbackRate.value = Math.pow(2, (midi - zone) / 12);
    const gain = ctx.createGain();
    const level = vel * inst.level * LAYER[this.setting.motif];
    const attack = Math.max(0.005, Math.min(inst.attack, length * 0.5));
    const release = Math.max(0.3, inst.release);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + attack);
    gain.gain.setValueAtTime(level, at + Math.max(attack, length));
    gain.gain.setTargetAtTime(0, at + Math.max(attack, length), release / 3);
    src.connect(gain);
    let tail: AudioNode = gain;
    if (typeof ctx.createStereoPanner === 'function') {
      const pan = ctx.createStereoPanner();
      pan.pan.value = inst.pan;
      gain.connect(pan);
      tail = pan;
    }
    tail.connect(out);
    src.onended = () => {
      src.disconnect();
      tail.disconnect();
    };
    src.start(at);
    src.stop(at + Math.max(attack, length) + release * 2);
  }

  private load(id: PieceId): void {
    const ctx = this.ctx;
    if (id === 'rest' || !ctx || this.failed || this.buffers.has(id)) return;
    this.buffers.set(id, null);
    decode(ctx, id).then(
      (buffer) => {
        if (this.ctx === ctx && this.buffers.has(id)) this.buffers.set(id, buffer);
      },
      () => {
        this.stop(ctx.currentTime, FADE.stop);
        this.failed = true;
        this.buffers.clear();
      },
    );
  }

  private start(id: PieceId, at: number): void {
    const ctx = this.ctx!;
    const loop = id === 'rest' ? REST_LOOP : TRACKS[id].loop;
    const offset = (this.positions.get(id) ?? 0) % loop;
    try {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(1, at + this.fadeIn);
      // Title and fever play as mastered; the workshop goes through the place's room.
      const dry = id === 'title' || id === 'fever' || !this.room;
      gain.connect(dry ? this.out! : this.room!.input);
      let src: AudioBufferSourceNode | null = null;
      if (id !== 'rest') {
        src = ctx.createBufferSource();
        src.buffer = this.buffers.get(id)!;
        src.loop = true;
        src.loopStart = LOOP_START;
        src.loopEnd = LOOP_START + loop;
        src.connect(gain);
        const source = src;
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
        };
        source.start(at, LOOP_START + offset);
      }
      this.deck = { id, src, gain, startAt: at, offset, since: at, beat: 0 };
      this.fadeIn = FADE.resume;
      this.trim();
    } catch {
      this.failed = true;
    }
  }

  /** Fade the playing piece out from `at`, remembering where it was. */
  private stop(at: number, fade: number): void {
    const deck = this.deck;
    if (!deck) return;
    this.deck = null;
    const ran = Math.max(0, at - deck.startAt);
    const loop = deck.id === 'rest' ? REST_LOOP : TRACKS[deck.id].loop;
    this.positions.set(deck.id, (deck.offset + ran) % loop);
    if (deck.id === this.setting.order[this.step]![0]) this.heard += Math.max(0, at - deck.since);
    try {
      const g = deck.gain.gain;
      const value = g.value;
      // Anchor the fade here: without an event at `at`, the ramp would start from the last one.
      g.cancelScheduledValues(at);
      g.setValueAtTime(value, at);
      g.linearRampToValueAtTime(0, at + fade);
      deck.src?.stop(at + fade + 0.05);
    } catch {
      // A source that already ended needs nothing.
    }
  }

  /** Decoded audio is large: keep only what is playing or may be needed next. */
  private trim(): void {
    const keep = new Set<PieceId>([this.wanted()]);
    if (this.scene === 'game') {
      keep.add('fever');
      // The recording this turn leads to is kept too.
      const { order } = this.setting;
      for (let i = this.step; i < this.step + order.length; i++) {
        const id = order[i % order.length]![0];
        if (id !== 'rest') {
          keep.add(id);
          break;
        }
      }
    }
    for (const [id, buffer] of this.buffers) if (buffer && !keep.has(id)) this.buffers.delete(id);
  }
}
